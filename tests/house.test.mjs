import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Pilot } from '../src/game/pilot.js';
import { Racer, onBeat } from '../src/race/Racer.js';
import { COURSES, COURSE_LIST, RACE_LIST } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { house, stampOf } from '../src/world/maps/house/rooms.js';
import { MARBLES, PACE } from '../src/world/maps/house/marbles.js';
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
  assert.ok(track.length > 3000 && track.length < 3500, `${track.length.toFixed(0)} m`);
  assert.doesNotThrow(() => structuredClone(course), 'a course is plain data');
});

test('lanterns take turns, hang in the open and can be seen from the line', () => {
  const plain = level.lanterns.filter((l) => !hung(l));
  assert.equal(level.lanterns.length - plain.length, course.strings.length);
  plain.forEach((l, i, all) => { if (i) assert.notEqual(l.side, all[i - 1].side, `two ${l.side} lanterns in a row at ${l.s}`); });
  for (const l of level.lanterns) {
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
  assert.equal(course.relics.length, 8);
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
    for (const r of run.rides) if (r.plan.kind === 'marble' && home[r.plan.which] === undefined && r.position.z < end.position.z) home[r.plan.which] = time;
  }
  for (const which of MARBLES) assert.ok(Math.abs(home[which] - PACE[which]) < 0.25, `the ${which} marble is home at ${home[which]?.toFixed(2)}, its medal is ${PACE[which]}`);
});

test('marbles are in the same place for everybody, never jump and never roll through anything', () => {
  const mine = new Racer(level, { slot: 0 }), yours = new Racer(level, { slot: 7 }), last = [];
  for (let t = 0.02, i = 0; t < 60; t += 0.02, i++) {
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
  for (let i = 0; i < 6 / STEP; i++) {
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
    // The last one ends behind the finish line.
    if (i === course.strings.length - 1) assert.equal(long.run.state, 'finished', 'the last string stops short of the line');
    else { assert.equal(long.of('fling').length, 1, `string ${i} does not throw you`); assert.equal(long.run.zip, null); }
    assert.ok(Math.max(...long.pace) > 85, `string ${i} pulls at ${Math.max(...long.pace).toFixed(0)} m/s`);
    assert.equal(short.of('fling').length, 0, 'a short pull is worth as much as a ride');
  }
});

test('good bots ride the strings, and a race is over sooner for it', () => {
  const flown = (skill, seed, bare) => {
    const run = new Racer(level, { slot: seed % 8 }), pilot = new Pilot(run, { skill, seed: seed * 97 + 5 }); let rides = 0;
    if (bare) run.rules = { ...run.rules, skips: (l) => hung(l) };
    run.begin();
    while (run.time < 110 && run.state !== 'finished') { run.step(STEP, pilot.step(STEP)); for (const e of run.drain()) rides += e.type === 'zip' ? 1 : 0; }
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
    while (run.time < 110 && run.state !== 'finished') run.step(STEP, pilot.step(STEP));
    assert.equal(run.state, 'finished', `skill ${skill}, seed ${i} is stuck at ${run.s.toFixed(0)}`);
    assert.ok(run.time < PACE.bronze, `skill ${skill} takes ${run.time.toFixed(0)} s`);
  }
});

// ---- things that throw you ----

test('the drum, the toaster and the strings of the piano throw you into open air', () => {
  assert.deepEqual([...new Set(level.pads.map((p) => p.kind))].sort(), ['drum', 'strings', 'toaster']);
  for (const pad of level.pads) for (const y of pad.kind === 'toaster' ? [10, 24, 40] : [6, 12]) assert.equal(solids.nearest(pad.position.clone().setY(pad.position.y + y), 4), Infinity, `the ${pad.kind} at ${pad.s.toFixed(0)} is walled in ${y} m up`);
  const { beat } = level.pads.find((p) => p.kind === 'toaster');
  let on = 0;
  for (let t = 0; t < 60; t += 0.1) on += onBeat(beat, t);
  assert.ok(on > 120 && on < 420, `the toaster is up ${on / 10} of 60 s`);
  const notes = level.pads.filter((p) => p.kind === 'strings');
  notes.forEach((p, i) => { assert.equal(p.note, i); if (i) assert.ok(p.s > notes[i - 1].s, 'the piano plays backwards'); });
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
