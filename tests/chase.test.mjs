import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { rng } from '../src/core/noise.js';
import { Pilot } from '../src/game/pilot.js';
import { Run, stormAt } from '../src/game/run.js';
import { chaseOf } from '../src/world/chase/index.js';
import book from '../src/world/chase/legs.js';
import { SEEDS, SQUALL, codeOf, draw, seedOf } from '../src/world/chase/plan.js';
import { Storm } from '../src/world/chase/storm.js';
import { COURSE_LIST } from '../src/world/courses.js';
import { showSigns } from '../src/world/waymarks/index.js';
import { readBakes } from '../tools/bakes.mjs';

const bakes = readBakes(), seeds = Array.from({ length: 10 }, (_, i) => (i * 2654435761 + 4321) % SEEDS), chases = seeds.map((seed) => chaseOf(seed, bakes));
const nameOf = (s) => `${s.map}:${s.a}-${s.b} ${s.way?.kind} ${s.way?.turn}`, first = (seed, count) => { const out = []; for (const s of draw(seed, book)) if (s && out.push(s) === count) return out; };
const spot = (v) => v.toArray().map((x) => Math.round(x * 1e6) / 1e6);

test('every seed gives a chase of its own, and always the same one', () => {
  const routeOf = (seed) => first(seed, 60).map(nameOf).join(' ');
  assert.equal(new Set(seeds.map(routeOf)).size, seeds.length);
  assert.equal(routeOf(seeds[3]), routeOf(seeds[3]));
  for (const seed of [0, 1, SEEDS - 1, ...seeds]) assert.equal(seedOf(codeOf(seed)), seed);
  for (const wrong of ['', 'ABC', 'ABCDEF', 'ABCD1', null]) assert.equal(seedOf(wrong), null);
});

test('it goes on for ever through proven stretches of every other map, and never the same map twice in a row', () => {
  const proven = new Set([...book.starts, ...book.legs].map((l) => `${l.map}:${l.a}-${l.b}`)), maps = COURSE_LIST.filter((c) => !c.endless).map((c) => c.id).sort((a, b) => a - b);
  assert.deepEqual([...book.maps].sort((a, b) => a - b), maps);
  for (const seed of seeds) {
    const legs = first(seed, 400), times = Object.fromEntries(maps.map((id) => [id, 0]));
    legs.forEach((s, i) => {
      assert.ok(proven.has(`${s.map}:${s.a}-${s.b}`));
      assert.notEqual(s.map, legs[i - 1]?.map);
      times[s.map]++;
      // Too far from the middle of the world things would begin to tremble on the screen.
      const { x, y, z } = s.end.at;
      assert.ok(Math.hypot(x, z) < 8000 && Math.abs(y) < 1500, `${codeOf(seed)} is at ${Math.round(x)} ${Math.round(y)} ${Math.round(z)} after ${i} stretches`);
    });
    // Each map comes by once before any comes again.
    assert.ok(Math.max(...Object.values(times)) - Math.min(...Object.values(times)) <= 2, JSON.stringify(times));
  }
});

test('the course grows ahead of you, never gets bigger, and is the same when you start over', () => {
  const look = (level, s) => [spot(level.track.at(s)), spot(level.flown(s, new Vector3())), level.lanterns.filter((l) => Math.abs(l.s - s) < 150).map((l) => [l.index, Math.round(l.s * 1e4), l.side, ...spot(l.home)])];
  const level = chaseOf(seeds[1], bakes), slow = chaseOf(seeds[1], bakes), seen = [], most = { points: 0, lanterns: 0 };
  for (let s = 0; s < 40000; s += 37) {
    level.enter(s);
    seen.push(look(level, s));
    assert.ok(level.track.length > s + 1500, 'there is always more of it');
    assert.ok(level.stretches.length > level.leg + 3 && level.stretches[level.leg + 2].to > level.stretches[level.leg + 2].from);
    most.points = Math.max(most.points, level.track.points.length);
    most.lanterns = Math.max(most.lanterns, level.lanterns.length);
  }
  assert.ok(most.points < 4500 && most.lanterns < 130, JSON.stringify(most));
  // Once more from the start, and on another one that works ahead a little with every picture, as the page does.
  const rings = level.gates.length, motes = level.motes.length;
  seen.forEach((was, i) => {
    level.enter(i * 37);
    slow.enter(i * 37);
    for (let k = 0; k < 3; k++) slow.tend();
    assert.deepEqual(look(level, i * 37), was);
    assert.deepEqual(look(slow, i * 37), was);
  });
  assert.deepEqual([level.gates.length, level.motes.length], [rings, motes], 'nothing is there twice');
  for (const list of [level.gates, level.motes]) list.forEach((each, i) => assert.ok(!i || each.s >= list[i - 1].s, 'they come in order'));
});

test('a stretch of a world turned over is so in a chase too, but nobody is upside down in a squall', () => {
  const over = chases.flatMap((level) => { const out = []; for (let s = 0; s < 30000; s += 20) { level.enter(s); if (level.upAt(s) < 0) out.push([level.biomeAt(s), level.squallAt(s)]); } return out; });
  assert.ok(over.length > 20, `${over.length}`);
  assert.ok(over.every(([biome, squall]) => biome === 'clock' && squall === 0));
});

// tools/legs.mjs lets its bots into every stretch from up to 12 m off the middle of the squall before it. Nobody may get
// there further off than that, or what follows might be out of reach.
test('a squall brings you to its middle from wherever it catches you', () => {
  const r = rng(7), at = new Vector3(), way = new Vector3();
  let carried = 0;
  for (let i = 0; i < 240; i++) {
    const level = chases[i % chases.length], leg = 1 + Math.floor(r() * 27);
    while (level.leg < leg) level.enter(level.stretches[level.leg].to + 1);
    level.enter(level.stretches[leg].from - 200);
    const seam = level.stretches[leg].from, run = new Run(level), pilot = new Pilot(run, { skill: r(), seed: i + 1 });
    level.enter(seam + 1);
    const angle = r() * Math.PI * 2, far = (SQUALL.radius - 4) * Math.sqrt(r()), from = seam - SQUALL.half + 2 + r() * 6;
    run.state = 'running';
    run.nextGate = level.gates.findIndex((g) => g.s > seam);
    run.checkpoint = run.nextGate - 1;
    run.flight.reset(level.track.place(from, Math.cos(angle) * far, Math.sin(angle) * far, at), way.copy(level.track.tangent(from)).multiplyScalar(r.range(20, 90)).add({ x: r.range(-55, 55), y: r.range(-55, 55), z: r.range(-55, 55) }));
    run.s = from;
    level.enter(from);
    let lost = false;
    for (let k = 0; k < 60 * 8 && !lost && run.s < seam; k++) {
      run.wall = -1e9;
      run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
      lost = run.drain().some((e) => e.type === 'die');
    }
    // Whoever it does not reach falls and gets another go.
    if (lost || run.s < seam) continue;
    carried++;
    const off = at.subVectors(run.flight.position, level.track.at(run.s)).length();
    assert.ok(off < 4, `${off.toFixed(1)} m off, thrown in ${far.toFixed(0)} m off before ${level.stretches[leg].map}:${level.stretches[leg].a} of ${codeOf(level.seed)}`);
    assert.ok(run.flight.speed > 88, `${run.flight.speed.toFixed(0)} m/s`);
  }
  assert.ok(carried > 200, `${carried} of 240 carried`);
});

test('the storm gains on you, but never gets faster than a good flight', () => {
  const speeds = Array.from({ length: 4000 }, (_, s) => stormAt(s));
  speeds.forEach((v, i) => assert.ok(!i || v >= speeds[i - 1]));
  assert.ok(speeds[60] > 50 && speeds[600] > 60 && speeds.at(-1) < 74, 'the bots fly 76 m/s through a stretch and 94 in a squall');
  // Ten minutes of good flying, a fall now and then included.
  const level = chaseOf(seeds[5], bakes), run = new Run(level), pilot = new Pilot(run, { skill: 0.8, seed: 3 });
  let next = 60;
  while (run.time < 600 && run.state !== 'over') { run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP)); run.drain(); if (run.time > next) { next += 60; run.reset(); } }
  assert.equal(run.state === 'over', false, `caught after ${Math.round(run.farthest)} m`);
  assert.ok(run.falls >= 9 && run.farthest > 40000, `${run.falls} falls, ${Math.round(run.farthest)} m`);
});

test('a fall costs no more of your lead than it should, wherever the last ring was', () => {
  const level = chaseOf(seeds[2], bakes), run = new Run(level), pilot = new Pilot(run, { skill: 1, seed: 3 });
  // Before the first ring it is a fresh start.
  while (run.s < 60) { run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP)); run.drain(); }
  assert.equal(run.checkpoint, -1);
  run.reset();
  while (run.state === 'dead') run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
  assert.deepEqual([run.s, run.wall], [0, -220]);
  // Two rings can be 500 m apart, so there is time to get to the next one in between.
  for (let tried = 0; tried < 24; tried++) {
    for (let k = 0; k < 1100 + tried * 37 || run.state !== 'running'; k++) { run.wall = run.s - 330; run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP)); run.drain(); }
    const lead = 200 + (tried % 3) * 60;
    run.wall = run.s - lead;
    run.reset();
    while (run.state === 'dead') { run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP)); run.drain(); }
    const left = run.s - run.wall;
    assert.ok(run.state === 'running' && left >= lead - 181 && left <= lead + 1, `${lead} m of lead became ${Math.round(left)}`);
  }
});

test('a stretch brings the signs that stand on it, and one that does not point your way is not there at all', () => {
  const isSign = ([name]) => name.startsWith('way_'), chase = chases[0];
  // Those of Stormcrown are made to measure and stay at home.
  for (const id of book.maps) assert.equal(book.props[id].some(isSign), id !== 2, `map ${id}`);
  for (const stretch of [...book.starts, ...book.legs]) for (const [, from, to] of chase.rowsOf(stretch).filter(isSign)) {
    const s = (from + to) / 2;
    assert.ok(s > stretch.a + 90 && s < stretch.b - 90, `${stretch.map}:${stretch.a}-${stretch.b} brings a sign from ${s}`);
  }
  const drawn = {}, part = { items: [drawn], light: null }, solid = {}, sign = { part, solid, matrix: new Matrix4(), s: 500 }, level = { sight: 420, hidden: () => false };
  for (const [s, there] of [[0, false], [75, false], [100, true], [500, true], [535, true], [545, false], [300, true]]) {
    showSigns(level, [sign], s);
    assert.equal(part.off, !there);
    assert.equal(solid.off, !there, 'what you cannot see, you cannot bump into');
  }
  assert.deepEqual(drawn.data, sign.matrix.elements);
});

test('the storm comes from behind you, however the way winds, and is never nearer than the bar says', () => {
  for (const seed of seeds.slice(0, 2)) for (const lead of [120, 320]) {
    const level = chaseOf(seed, bakes, { props: false }), storm = new Storm(), gap = new Vector3();
    for (let s = lead + 10, n = 0; level.legAt(s) < 26; s += 80 / 60, n++) {
      level.enter(s);
      const you = level.track.at(s), way = level.track.tangent(s).clone(), { uAt, uWay } = storm.uniforms;
      storm.update(1 / 60, level.track, s - lead, 0.5, you, s);
      if (n < 60 || Math.abs(way.y) > 0.85) continue;
      const where = `${level.stretches[level.leg].map} at ${Math.round(s - level.stretches[level.leg].at + level.stretches[level.leg].a)} with ${lead} m`;
      assert.ok(gap.subVectors(you, uAt.value).setY(0).dot(uWay.value) > lead * 0.8, `too near on map ${where}`);
      assert.ok(way.setY(0).normalize().dot(uWay.value) > 0, `in front on map ${where}`);
    }
  }
});
