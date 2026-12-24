import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Pilot } from '../src/game/pilot.js';
import { Racer, onBeat } from '../src/race/Racer.js';
import { resolveQuality } from '../src/render/quality.js';
import { COURSES, COURSE_LIST, RACE_LIST } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { LOG, OAK, SODS, WATER, WILLOW, YARD, depthAt, landAt } from '../src/world/maps/house/garden/plan.js';
import { barked, trees } from '../src/world/maps/house/garden/trees.js';
import { front } from '../src/world/maps/house/garden/view.js';
import { Wings } from '../src/world/maps/house/garden/wings.js';
import { house, stampOf } from '../src/world/maps/house/rooms.js';
import { MARBLES, PACE } from '../src/world/maps/house/marbles.js';
import { DOORS, KITCHEN, OPEN, PARLOUR, SEEN, WINDOWS } from '../src/world/maps/house/plan.js';
import { lineOf } from '../src/world/maps/house/strings.js';
import '../src/world/maps/looks.js';
import { readBakes } from '../tools/bakes.mjs';

const bakes = readBakes(), level = new Level(COURSES[13], bakes[13]), { course, track, solids } = level;
const down = new Vector3(0, -1, 0), hit = { point: new Vector3(), normal: new Vector3() }, { STEP } = FLIGHT;
const idle = () => ({ yaw: 0, moveX: 0, moveZ: 0, left: false, right: false, burst: false, eye: new Vector3(), aim: new Vector3(0, 0, -1) });
const hung = (l) => course.strings.some((s) => Math.abs(s.s - l.s) < 1);

test('Small Wonder is open to solo flights, votes, cups and bots', () => {
  assert.deepEqual([course.id, course.name, course.biome, course.race, course.endless], [13, 'Small Wonder', 'home', true, false]);
  assert.ok(COURSE_LIST.includes(course) && RACE_LIST.includes(course));
  assert.ok(track.length > 8500 && track.length < 9300, `${track.length.toFixed(0)} m`);
  assert.doesNotThrow(() => structuredClone(course), 'a course is plain data');
});

test('lanterns take turns, hang in the open and can be seen from the line', () => {
  const plain = level.lanterns.filter((l) => !hung(l));
  assert.equal(level.lanterns.length - plain.length, course.strings.length);
  plain.forEach((l, i, all) => { if (i) assert.notEqual(l.side, all[i - 1].side, `two ${l.side} lanterns in a row at ${l.s}`); });
  // The one that whirls you round the oak hangs inside of it, for either hand.
  for (const l of level.lanterns.filter((l) => !l.swing)) {
    assert.ok(solids.nearest(l.home, 4) >= 4, `lantern at ${l.s} is ${solids.nearest(l.home, 4).toFixed(1)} m from something`);
    if (l.s > 60) assert.equal(solids.blocked(level.flown(l.s - 45, new Vector3()), l.home, 4), false, `lantern at ${l.s} is hidden`);
  }
});

test('eight racers stand on the lid of the chest with nothing in their way', () => {
  for (let slot = 0; slot < 8; slot++) {
    const p = level.gridAt(slot), floor = solids.raycast(p, down, 8, hit);
    assert.ok(floor && Math.abs(p.y - 1 - hit.point.y) < 0.25, `slot ${slot} stands ${floor ? (p.y - 1 - hit.point.y).toFixed(2) : 'nowhere'}`);
    p.y += 1.5;
    assert.equal(solids.nearest(p, 2.2), Infinity, `something is in the way of slot ${slot}`);
  }
});

test('relics keep clear of rings and walls, rings fit in their doors, and the podium has room', () => {
  assert.equal(course.relics.length, 17);
  for (const { s, position } of level.relics) {
    for (const g of level.gates) assert.ok(Math.abs(g.s - s) >= 25, `relics at ${s} sit on the ring at ${g.s}`);
    assert.equal(solids.nearest(position, 4), Infinity, `relic at ${s} is in a wall`);
  }
  for (const g of level.gates) for (const { position, radius } of [g, ...g.also]) {
    const side = new Vector3(0, 1, 0).cross(g.normal).normalize(), high = new Vector3().crossVectors(g.normal, side);
    for (let a = 0; a < 6.28; a += 0.3) { const p = position.clone().addScaledVector(side, Math.cos(a) * radius).addScaledVector(high, Math.sin(a) * radius); assert.equal(solids.nearest(p, 1), Infinity, `the ring at ${g.s.toFixed(0)} is stuck in something`); }
  }
  const forward = track.tangent(track.length, new Vector3()).setY(0).normalize(), { ahead, r } = course.podium, stage = track.place(track.length, r, 3).clone().addScaledVector(forward, ahead);
  assert.equal(solids.nearest(stage, 14), Infinity, 'something stands where the podium appears');
});

test('the whole flown line is open, down the stairs, through the doors and under the lid of the piano', () => {
  for (let s = 45; s < track.length - 10; s += 5) { const p = level.flown(s, new Vector3()); assert.equal(solids.nearest(p, 7), Infinity, `the line passes ${solids.nearest(p, 7).toFixed(1)} m from something at ${s}`); }
});

// ---- the marbles ----

test('each marble rolls home on the time of its medal, and those are the medals the game gives', () => {
  const round = (v) => Math.round(v * 10) / 10, t = bakes[13].time;
  assert.deepEqual(PACE, { author: round(t * 1.05), gold: round(t * 1.22), silver: round(t * 1.55), bronze: round(t * 2.3) }, 'the flown line was recorded again: write these into marbles.js');
  const run = new Racer(level, { solo: true }), end = level.gates.at(-1), home = {};
  for (let time = 0; time < PACE.bronze + 1; time += STEP) {
    run.time = time; run.carry();
    for (const r of run.rides) if (r.plan.kind === 'marble' && home[r.plan.which] === undefined && r.s > track.length * 0.9 && r.position.clone().sub(end.position).dot(end.normal) > 0) home[r.plan.which] = time;
  }
  for (const which of MARBLES) assert.ok(Math.abs(home[which] - PACE[which]) < 0.25, `the ${which} marble is home at ${home[which]?.toFixed(2)}, its medal is ${PACE[which]}`);
});

test('marbles are in the same place for everybody, never jump and never roll through anything', () => {
  const mine = new Racer(level, { slot: 0 }), yours = new Racer(level, { slot: 7 }), last = [];
  for (let t = 0.02, i = 0; t < 130; t += 0.02, i++) {
    mine.time = t; mine.carry();
    if (i % 90 === 0) { yours.time = t; yours.carry(); yours.rides.forEach((r, k) => assert.ok(r.position.distanceTo(mine.rides[k].position) < 1e-6)); }
    mine.rides.forEach((r, k) => {
      if (r.plan.kind !== 'marble') return;
      if (last[k]) assert.ok(r.position.distanceTo(last[k]) < 3.2, `the ${r.plan.which} marble jumps ${r.position.distanceTo(last[k]).toFixed(1)} m at ${t.toFixed(2)}`);
      last[k] = r.position.clone();
    });
  }
});

// ---- the strings ----

// Hangs somebody on a string at speed and has them hold on for `seconds`.
function ride(string, seconds) {
  const lantern = level.lanterns.find((l) => Math.abs(l.s - string.s) < 1), run = new Racer(level, { solo: true }), input = idle(), way = track.tangent(string.s, new Vector3()), heard = [], pace = [];
  run.state = 'running'; run.time = 10; run.s = lantern.s - 24;
  run.flight.reset(lantern.home.clone().addScaledVector(way, -30).add(new Vector3(0, -10, 0)), way.clone().multiplyScalar(58));
  for (let i = 0; i < 16 / STEP; i++) {
    input.eye.copy(run.flight.position); input.aim.copy(lantern.home).sub(input.eye).normalize();
    input[lantern.side] = !heard.some((e) => e.type === 'zip') || (run.zip !== null && run.zip.time < seconds);
    run.step(STEP, input);
    heard.push(...run.drain());
    if (run.zip) pace.push(run.flight.velocity.length());
    if (heard.some((e) => e.type === 'crash')) break;
    if (heard.some((e) => e.type === 'zip') && !run.zip) break;
  }
  return { run, heard, pace, of: (type) => heard.filter((e) => e.type === type) };
}

test('nothing is in the way of anybody who rides a string to its end', () => {
  for (const [i, string] of course.strings.entries()) {
    const line = lineOf(string), p = new Vector3();
    for (let d = string.along; d < line.length - 24; d += 4) { line.at(d, p); p.y -= string.drop + 14; assert.equal(solids.nearest(p, 5), Infinity, `string ${i} drags you into something ${d.toFixed(0)} m along`); }
  }
});

test('a string carries you faster than you can fly, throws you on at its end, and only pays if you hold on', () => {
  for (const [i, string] of course.strings.entries()) {
    const long = ride(string, 99), short = ride(string, 0.3);
    assert.equal(long.of('zip').length, 1, `string ${i} does not take a hook`);
    assert.equal(long.of('crash').length, 0, `string ${i} ends in a wall`);
    assert.equal(long.of('fling').length, 1, `string ${i} does not throw you`); assert.equal(long.run.zip, null);
    assert.ok(Math.max(...long.pace) > 85, `string ${i} pulls at ${Math.max(...long.pace).toFixed(0)} m/s`);
    assert.equal(short.of('fling').length, 0, 'a short pull is worth as much as a ride');
  }
});

test('good bots ride the strings, and a race is over sooner for it', () => {
  const flown = (skill, seed, bare) => {
    const run = new Racer(level, { slot: seed % 8 }), pilot = new Pilot(run, { skill, seed: seed * 97 + 5 }); let rides = 0;
    if (bare) run.rules = { ...run.rules, skips: (l) => hung(l) };
    run.begin();
    while (run.time < 200 && run.state !== 'finished') { run.step(STEP, pilot.step(STEP)); for (const e of run.drain()) rides += e.type === 'zip' ? 1 : 0; }
    return { rides, time: run.time };
  };
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length, seeds = [0, 1, 2, 3], best = seeds.map((i) => flown(1, i)), without = seeds.map((i) => flown(1, i, true));
  assert.ok(best.every((r) => r.rides === course.strings.length), `rides ${best.map((r) => r.rides)}`);
  assert.ok(without.every((r) => r.rides === 0));
  assert.ok(mean(best.map((r) => r.time)) < mean(without.map((r) => r.time)) - 0.5, 'strings are not worth it');
});

test('everybody gets home, whatever their skill', () => {
  for (const skill of [1, 0.7, 0.4, 0.1]) for (let i = 0; i < 4; i++) {
    const run = new Racer(level, { slot: i }), pilot = new Pilot(run, { skill, seed: i * 31 + 7 });
    run.begin();
    while (run.time < 200 && run.state !== 'finished') run.step(STEP, pilot.step(STEP));
    assert.equal(run.state, 'finished', `skill ${skill}, seed ${i} is stuck at ${run.s.toFixed(0)}`);
    assert.ok(run.time < PACE.bronze, `skill ${skill} takes ${run.time.toFixed(0)} s`);
  }
});

// ---- things that throw you ----

test('everything that throws you does so into open air', () => {
  assert.deepEqual([...new Set(level.pads.map((p) => p.kind))].sort(), ['bell', 'bubble', 'drum', 'seed', 'sprinkler', 'stool', 'strings', 'toaster']);
  for (const pad of level.pads) for (const y of { toaster: [10, 24, 40], sprinkler: [10, 30, 50], bubble: [0], seed: [0], bell: [0, -6] }[pad.kind] ?? [6, 12]) assert.equal(solids.nearest(pad.position.clone().setY(pad.position.y + y), 4), Infinity, `the ${pad.kind} at ${pad.s.toFixed(0)} is walled in ${y} m up`);
  const { beat } = level.pads.find((p) => p.kind === 'toaster');
  let on = 0;
  for (let t = 0; t < 60; t += 0.1) on += onBeat(beat, t);
  assert.ok(on > 120 && on < 420, `the toaster is up ${on / 10} of 60 s`);
  const notes = level.pads.filter((p) => p.kind === 'strings');
  notes.forEach((p, i) => { assert.equal(p.note, i); if (i) assert.ok(p.s > notes[i - 1].s, 'the piano plays backwards'); });
});

// ---- the garden ----

test('the wind down the stairs and to the pond takes everybody who lets go, whatever their skill', () => {
  for (const { from, to } of course.currents) for (const skill of [1, 0.4, 0.1]) for (let seed = 0; seed < 3; seed++) {
    const run = new Racer(level, { slot: seed }), pilot = new Pilot(run, { skill, seed: seed * 53 + 11 }); let hits = 0, inside = 0;
    run.begin();
    while (run.time < 200 && run.s < to + 20) { run.step(STEP, pilot.step(STEP)); const on = run.s > from && run.s < to; inside += on ? STEP : 0; for (const e of run.drain()) hits += on && (e.type === 'crash' || e.type === 'die') ? 1 : 0; }
    assert.equal(hits, 0, `skill ${skill} bumps into something between ${from.toFixed(0)} and ${to.toFixed(0)}`);
    assert.ok(inside > 3 && inside < 14, `skill ${skill} is ${inside.toFixed(1)} s in the wind from ${from.toFixed(0)}`);
  }
});

test('you skip over the pond like a flat stone, lower every time, and never crash on it', () => {
  const run = new Racer(level, { solo: true }), s = track.project(new Vector3(-1340, WATER, -4552), 7500, 400, 400), heard = [], tops = [];
  run.state = 'running'; run.time = 90; run.s = s;
  run.flight.reset(track.at(s).clone().setY(WATER + 14), track.tangent(s, new Vector3()).setY(0).normalize().multiplyScalar(62).setY(-34));
  let up = false;
  for (let i = 0; i < 3 / STEP; i++) { run.step(STEP, idle()); heard.push(...run.drain()); const rising = run.flight.velocity.y > 0; if (up && !rising) tops.push(run.flight.position.y - WATER); up = rising; if (depthAt(run.flight.position.x, run.flight.position.z) < 8) break; }
  const skips = heard.filter((e) => e.type === 'pad' && e.pad.kind === 'pond');
  assert.ok(skips.length >= 2, `${skips.length} skips`);
  assert.deepEqual(skips.map((e) => e.pad.note), skips.map((_, i) => i));
  assert.equal(heard.filter((e) => e.type === 'crash').length, 0, 'the water is as hard as stone');
  tops.forEach((y, i) => { assert.ok(y > 1.5 && y < 20, `a skip ${y.toFixed(1)} m high`); if (i) assert.ok(y < tops[i - 1] + 0.1, 'the skips get higher'); });
  // Slow, or straight down beside the water, it is just ground.
  assert.ok(depthAt(-884, -2430) < 0 && depthAt(-1340, -4552) > 20);
});

// ---- the oak, and nobody stuck at it ----

const swing = level.lanterns.find((l) => l.swing), TAU = Math.PI * 2;
// Somebody at a place, looking at the lantern on the oak. Whether a hook would hold.
const reaches = (p, s) => { const run = new Racer(level, { solo: true }), aim = swing.home.clone().sub(p).normalize(); run.state = 'running'; run.s = s; run.flight.reset(p); run.aimAt(p, aim); return run.targets.left.lantern === swing && run.targets.right.lantern === swing; };

test('the oak can be hooked from the last lantern before it, all the way round and from the ground at its foot', () => {
  const last = level.lanterns.filter((l) => !l.swing && l.s < swing.s).at(-1), step = 12;
  for (let s = last.s - 4; s < swing.until; s += step) assert.ok(reaches(level.flown(s, new Vector3()), s), `out of reach ${s.toFixed(0)} m down the line, ${level.flown(s, new Vector3()).distanceTo(swing.home).toFixed(0)} m from it`);
  let held = 0, all = 0;
  for (let a = 0; a < TAU; a += 0.1) for (const far of [120, 150, 180]) {
    const x = OAK.x + Math.cos(a) * far, z = OAK.z + Math.sin(a) * far, floor = solids.raycast(new Vector3(x, 80, z), down, 120, hit);
    all++; held += reaches(new Vector3(x, (floor ? hit.point.y : landAt(x, z)) + 1.1, z), swing.s + 60);
  }
  assert.ok(held > all * 0.9, `only ${held} of ${all} places at the foot of the oak have a rope to get away by`);
});

test('whoever falls off the climb round the oak is back at the last ring within seconds, and nobody else is thrown back', () => {
  const drop = (s) => { const run = new Racer(level, { solo: true }), ring = level.gates.findLastIndex((g) => g.s < s); run.state = 'running'; run.nextGate = ring + 1; run.checkpoint = ring; run.s = s; run.flight.reset(level.flown(s, new Vector3())); const heard = []; for (let i = 0; i < 6 / STEP; i++) { run.step(STEP, idle()); heard.push(...run.drain()); if (heard.some((e) => e.type === 'respawn')) return { fell: true, run, ring, after: i * STEP }; } return { fell: false, run, ring }; };
  for (const s of [swing.to + 120, swing.to + 300, swing.to + 480, swing.to + 700]) {
    const { fell, run, ring, after } = drop(s);
    assert.ok(fell && after < 5, `${s.toFixed(0)}: ${fell ? `it takes ${after.toFixed(1)} s` : 'left lying at the foot of the oak'}`);
    assert.ok(run.flight.position.distanceTo(level.flown(level.gates[ring].s + 4, new Vector3())) < 12);
  }
  // Everywhere the floor is near enough to hook your way up again.
  for (let s = 60; s < track.length - 60; s += 90) if (level.flown(s, new Vector3()).y < 104 || s < 640) assert.equal(drop(s).fell, false, `whoever lands on the floor at ${s} is taken away from there`);
});

test('nobody gets into a root, or into the wall of the hollow log', () => {
  const oak = trees()[0], fly = (from, way, s, seconds, check) => { const run = new Racer(level, { solo: true }), input = idle(); run.state = 'running'; run.s = s; run.flight.reset(from, way); for (let i = 0; i < seconds / STEP; i++) { run.step(STEP, input); run.drain(); if (i % 6 === 0) check(run.flight.position); } };
  // Straight at the tip of every root, low over the ground.
  for (const [n, l] of oak.limbs.entries()) {
    if (!l.root || l.hollow) continue;
    const tip = l.points.at(-1), back = l.points.at(-4), way = back.clone().sub(tip).setY(0).normalize();
    for (const aside of [-3, 0, 3]) for (const up of [1.2, 3]) {
      const from = tip.clone().addScaledVector(way, -14); from.x += -way.z * aside; from.z += way.x * aside; from.y = landAt(from.x, from.z) + up;
      fly(from, way.clone().multiplyScalar(45), 4900, 2.5, (p) => { for (let i = 1; i < l.points.length; i++) { const a = l.points[i - 1], b = l.points[i], t = Math.min(1, Math.max(0, p.clone().sub(a).dot(b.clone().sub(a)) / b.distanceToSquared(a))), off = a.clone().lerp(b, t).distanceTo(p); assert.ok(off > (l.radii[i - 1] + (l.radii[i] - l.radii[i - 1]) * t) * 0.62, `inside root ${n}, ${off.toFixed(1)} m from its middle`); } });
    }
  }
  // At the torn rim of the log, from both sides. Between its wood and its bark there is room for a racer.
  const [ax, az] = LOG.from, [bx, bz] = LOG.to, long = Math.hypot(bx - ax, bz - az), along = new Vector3(bx - ax, 0, bz - az).divideScalar(long), across = new Vector3(-along.z, 0, along.x);
  for (const end of [0, 1]) for (let a = 0; a < TAU; a += TAU / 40) for (const r of [37, 40, 43, 46]) {
    const way = along.clone().multiplyScalar(end ? -1 : 1), from = new Vector3(end ? bx : ax, LOG.y + Math.sin(a) * r, end ? bz : az).addScaledVector(across, Math.cos(a) * r).addScaledVector(way, -24);
    if (from.y < landAt(from.x, from.z) + 1.5) continue;
    fly(from, way.multiplyScalar(75), end ? 4470 : 4150, 1.2, (p) => { const d = p.clone().sub(new Vector3(ax, LOG.y, az)), t = d.dot(along), off = Math.hypot(d.dot(across), d.y); assert.ok(t < 9 || t > long - 9 || off < 40.5 || off > 42.5, `in the wall of the log, ${t.toFixed(0)} m along`); });
  }
});

test('what people stand on is what they see: the ground and the bark', () => {
  const [x0, z0] = YARD.min, [x1, z1] = YARD.max, p = new Vector3();
  // The corners of the ground in land.js. In between both are the same flat pieces.
  for (let k = 0; k < 900; k++) { const i = 1 + ((k * 37) % (SODS - 1)), j = 1 + ((k * 61) % (SODS - 1)), x = x0 + ((x1 - x0) * i) / SODS, z = z0 + ((z1 - z0) * j) / SODS, y = landAt(x, z); assert.ok(solids.raycast(p.set(x, y + 0.6, z), down, 2, hit) === null || Math.abs(hit.point.y - y) < 0.05 || hit.point.y > y, `the ground at ${x.toFixed(0)}, ${z.toFixed(0)} lies ${(y - hit.point.y).toFixed(1)} m lower than it looks`); }
  // The bark as it is drawn from close by, where people get to it.
  for (const [n, tree] of trees().slice(0, 2).entries()) for (const [own, l] of tree.limbs.entries()) {
    if (l.level > 1) continue;
    const skin = barked(tree, own);
    if (!skin.old) continue;
    for (const ring of skin.rings.filter((_, i) => i % 2)) for (let s = 0; s < skin.sides; s += 3) { skin.corner(ring, (s / skin.sides) * TAU, p); if (p.y > landAt(p.x, p.z) && p.y < 420) assert.ok(solids.nearest(p, 5) < (l.level === 0 || l.root || l.walked ? 0.6 : 2.6), `tree ${n}, limb ${own}: bark ${solids.nearest(p, 9).toFixed(1)} m away from anything solid`); }
  }
});

test('birds keep clear of you, of the trunks and of the ground', () => {
  const wings = new Wings(level), run = new Racer(level, { solo: true }), pilot = new Pilot(run, { skill: 1, seed: 3 }), eye = new PerspectiveCamera(70, 16 / 9, 0.1, 6000), p = new Vector3(), way = new Vector3();
  wings.setQuality(resolveQuality({ quality: 'high' })); run.begin(); let seen = 0;
  for (let i = 0; run.time < 200 && run.state !== 'finished'; i++) {
    run.step(STEP, pilot.step(STEP)); run.drain();
    if (i % 4 || run.s < 2900) continue;
    track.tangent(run.s, way); eye.position.copy(run.flight.position).addScaledVector(way, -9); eye.lookAt(run.flight.position); eye.updateMatrixWorld(); wings.update(run.time, STEP * 4, run, eye);
    for (const { data: [{ array }], geometry } of Object.values(wings.flights)) for (let k = 0; k < geometry.instanceCount * 4; k += 4) {
      p.fromArray(array, k); seen++;
      assert.ok(Number.isFinite(p.x + p.y + p.z), 'a bird is nowhere');
      assert.ok(p.distanceTo(run.flight.position) > 14, `a bird is in your face at ${run.s.toFixed(0)}`);
      for (const t of [OAK, WILLOW]) assert.ok(Math.hypot(p.x - t.x, p.z - t.z) > t.girth, 'a bird flies through a tree');
      if (i % 40 === 0) assert.ok(p.y > Math.max(WATER, landAt(p.x, p.z)), `a bird is under the ground at ${p.toArray().map(Math.round)}`);
    }
  }
  assert.ok(seen > 5000, `only ${seen} birds were ever drawn`);
});

test('nobody looks through the house from the garden', () => {
  const wall = PARLOUR.min[2], holes = [...WINDOWS, ...OPEN].filter((w) => w.room === 'parlour' && w.at[2] === wall), stand = new Mesh(front(), new MeshBasicMaterial({ side: DoubleSide }));
  const eye = new Vector3(), way = new Vector3(), look = new Raycaster(), found = new Set();
  const passes = (x, y, w, h, z) => { const t = (z - eye.z) / way.z; return Math.abs(eye.x + way.x * t - x) < w / 2 && Math.abs(eye.y + way.y * t - y) < h / 2; }, door = ({ x, w, h }, z) => passes(x, h / 2, w, h, z);
  assert.equal(holes.length, 3);
  for (let s = 2900; s < track.length; s += 20) {
    if (level.flown(s, eye).z > wall - 60) continue;
    for (const { at: [x, y, z], w, h } of holes) for (let i = 0; i < 49; i++) {
      way.set(x + ((i % 7) / 6 - 0.5) * w * 0.98, y + (Math.floor(i / 7) / 6 - 0.5) * h * 0.98, z).sub(eye).normalize();
      // The wall is 16 thick, so what comes in at a slant may end at its side.
      if (!passes(x, y, w, h, z - 16)) continue;
      const rooms = ['parlour']; if (door(DOORS.arch, PARLOUR.max[2])) rooms.push('kitchen', ...(door(DOORS.kitchen, KITCHEN.max[2]) ? ['hall'] : []));
      for (const room of rooms) { found.add(room); assert.ok(SEEN.garden.includes(room), `from ${s} m one looks into the ${room}, which is not drawn`); }
      look.set(eye, way);
      assert.ok(eye.z > wall - 700 || look.intersectObject(stand).length, `from ${s} m Low shows a gap in the front of the house`);
    }
  }
  assert.deepEqual([...found], ['parlour', 'kitchen', 'hall']);
});

// ---- what it costs ----

test('the house is six meshes in one light picture, light enough for a phone', () => {
  const built = house(), rooms = Object.entries(built.rooms), bytes = rooms.reduce((n, [, g]) => n + g.index.array.byteLength + Object.values(g.attributes).reduce((m, a) => m + a.array.byteLength, 0), built.blind.byteLength);
  assert.deepEqual(rooms.map(([name]) => name), ['loft', 'stairs', 'hall', 'kitchen', 'parlour', 'garden']);
  for (const [name, g] of rooms) {
    assert.ok(g.attributes.position.array.every(Number.isFinite), `${name} has broken corners`);
    assert.ok(g.userData.main / 3 < 200000, `${name} draws ${(g.userData.main / 3e3).toFixed(0)}k triangles on a phone`);
  }
  assert.ok(bytes < 24e6, `${(bytes / 1e6).toFixed(1)} MB of geometry`);
  assert.ok(built.wide <= 2048 && built.high <= 2048);
});

test('the light in the picture was baked for the house as it stands', () => {
  const file = new URL('../src/world/maps/house/light.json', import.meta.url);
  assert.ok(existsSync(file) && JSON.parse(readFileSync(file)).stamp === stampOf(house()), 'something moved: run node tools/house-light.mjs');
});
