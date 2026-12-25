import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { quickest } from '../server/Race.js';
import { Bot, castBots } from '../server/bots.js';
import { rng } from '../src/core/noise.js';
import { FLIGHT } from '../src/core/constants.js';
import { Run } from '../src/game/run.js';
import { Racer } from '../src/race/Racer.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from '../tools/bakes.mjs';

const level = new Level(COURSES[12], readBakes()[12]), { track } = level;
const still = () => ({ yaw: 0, moveX: 0, moveZ: 0, eye: new Vector3(), aim: new Vector3(0, 0, -1) });
const runAt = (s, speed = 75) => { const run = new Run(level); run.state = 'running'; run.s = s; run.flight.reset(track.at(s), track.tangent(s).multiplyScalar(speed)); return run; };
const swing = level.lanterns.find((l) => l.swing);
// Holds on to the first planet for as long as `hold` says.
const whirl = (hold) => {
  const run = runAt(swing.s - 60), input = { ...still(), left: true };
  input.eye.copy(run.flight.position); input.aim.subVectors(swing.home, input.eye).normalize();
  run.step(FLIGHT.STEP, input);
  assert.equal(run.flight.hooks.left.lantern, swing, 'the hook does not take hold of the planet');
  const seen = [];
  while (hold(run) && run.clock < 8 && run.flight.hooks.left.active) { run.step(FLIGHT.STEP, input); seen.push(...run.drain()); }
  run.step(FLIGHT.STEP, { ...input, left: false });
  return { run, kind: [...seen, ...run.drain()].find((e) => e.type === 'fling')?.kind };
};

test('a swing takes you round its planet at the same distance and never into it', () => {
  const { run } = whirl((r) => r.s < (swing.s + swing.to) / 2), p = run.flight.position;
  assert.ok(Math.abs(Math.hypot(p.x - swing.home.x, p.z - swing.home.z) - swing.swing.radius) < 4);
  assert.ok(run.flight.speed > 80, `only ${run.flight.speed.toFixed(0)} m/s`);
});

test('the later you let go the harder you are thrown, until the rope snaps', () => {
  const early = whirl((r) => r.s < swing.to - 60), clean = whirl((r) => r.strain() < 0.15), perfect = whirl((r) => r.strain() < r.daring(swing) + 0.02), snapped = whirl(() => true);
  assert.deepEqual([early, clean, perfect, snapped].map((w) => w.kind), ['early', 'clean', 'perfect', 'snapped']);
  assert.ok(clean.run.flight.speed > early.run.flight.speed + 3 && perfect.run.flight.speed > clean.run.flight.speed + 3 && snapped.run.flight.speed < clean.run.flight.speed, [early, clean, perfect, snapped].map((w) => w.run.flight.speed.toFixed(0)).join(' '));
  assert.ok(perfect.run.charges > clean.run.charges, 'the perfect one gives no Burst');
  assert.ok(snapped.run.flow < clean.run.flow, 'snapping costs nothing');
});

test('inside a turnover everything falls up, and falling too far up ends the run', () => {
  const { from } = level.course.turnovers[0], run = runAt(from + 100, 0), y = run.flight.position.y;
  for (let i = 0; i < 60; i++) run.step(FLIGHT.STEP, still());
  assert.ok(run.flight.position.y > y + 2, 'it fell down');
  run.flight.position.y = track.at(run.s).y + level.fall + 20;
  run.step(FLIGHT.STEP, still());
  assert.equal(run.state, 'dead');
});

test('nothing beyond the hourglass shows while you fall, and nothing before it once you are through', () => {
  const [leap] = track.leaps, after = level.gates.find((g) => g.s > leap.s), before = level.gates.findLast((g) => g.s < leap.s);
  assert.ok(level.hidden(after.s, leap.s - 40) && !level.hidden(before.s, leap.s - 200));
  assert.ok(level.hidden(before.s, leap.s + 40) && !level.hidden(after.s, leap.s + 40));
});

test('the dial turns the speed you fall with into speed ahead', () => {
  const [leap] = track.leaps, run = runAt(leap.s - 20, 85);
  let fell = 0;
  for (let i = 0; i < 60 && run.s < leap.s; i++) { fell = -run.flight.velocity.y; run.step(FLIGHT.STEP, still()); }
  assert.ok(run.s > leap.s && fell > 70, 'it did not go through');
  assert.ok(run.flight.velocity.dot(track.tangent(run.s)) > fell - 3, 'it lost its speed');
  assert.ok(run.flight.position.distanceTo(track.at(run.s)) < 14, 'it came out somewhere else');
});

// Straight at a point, at the speed of a good flyer.
const thrownAt = (Kind, target, from, s, speed = 80) => { const run = new Kind(level); run.state = 'running'; run.s = s; run.flight.reset(from.clone(), target.clone().sub(from).setLength(speed)); return run; };

test('the second dial skips the Earth, and only for who flies through it', () => {
  const [dial] = level.dials, moon = level.lanterns.filter((l) => l.swing).at(-2);
  assert.ok(dial.to > moon.to && track.at(dial.s).distanceTo(dial.position) > 60, 'it hangs in the way of everybody');
  const from = dial.position.clone().addScaledVector(dial.normal, -20);
  for (const [miss, through] of [[0, true], [dial.radius + 4, false]]) {
    const aside = new Vector3().crossVectors(dial.normal, new Vector3(0, 1, 0)).setLength(miss), run = thrownAt(Run, dial.position.clone().add(aside), from.clone().add(aside), dial.s - 20);
    for (let i = 0; i < 40; i++) run.step(FLIGHT.STEP, still());
    assert.equal(run.drain().some((e) => e.type === 'shortcut'), through);
    assert.equal(run.s >= dial.to, through, `at ${run.s.toFixed(0)} m`);
  }
});

test('each ring of sand you thread down the glass throws you on', () => {
  const rings = level.pads.filter((p) => p.kind === 'sand'), ring = rings[3];
  assert.equal(rings.length, 7);
  const fall = (aside) => { const at = ring.position.clone().add(new Vector3(aside, 0, 0)), run = thrownAt(Racer, at, at.clone().add(new Vector3(0, 25, 0)), ring.s - 25, 85); for (let i = 0; i < 60; i++) run.step(FLIGHT.STEP, still()); return run; };
  const hit = fall(0), missed = fall(ring.radius + 6);
  assert.ok(hit.drain().some((e) => e.type === 'pad') && !missed.drain().some((e) => e.type === 'pad'));
  assert.ok(hit.flight.speed > missed.flight.speed + 6, `${hit.flight.speed.toFixed(0)} against ${missed.flight.speed.toFixed(0)}`);
});

test('the bell strikes on time, and its sound carries whoever is in front of it', () => {
  const [bell] = level.course.waves, s = bell.from + 60;
  const ride = (time) => { const run = new Racer(level); run.state = 'running'; run.time = time; run.s = s; run.flight.reset(track.at(s), track.tangent(s).multiplyScalar(75)); const seen = []; for (let i = 0; i < 100; i++) { run.step(FLIGHT.STEP, still()); seen.push(...run.drain().map((e) => e.type)); } return { seen, speed: run.flight.speed }; };
  const before = ride(bell.at - 5), struck = ride(bell.at - 0.05);
  assert.ok(!before.seen.includes('toll') && !before.seen.includes('surf'));
  assert.ok(struck.seen.includes('toll') && struck.seen.includes('surf'), struck.seen.join());
  assert.ok(struck.speed > before.speed + 5, `${struck.speed.toFixed(0)} against ${before.speed.toFixed(0)}`);
});

test('the race server believes who takes the second dial', () => {
  const least = quickest(level), [dial] = level.dials, before = level.gates.findLastIndex((g) => g.s < dial.s), after = level.gates.findIndex((g) => g.s > dial.to);
  const way = level.gates[before].position.distanceTo(dial.position) + track.at(dial.to).distanceTo(level.gates[after].position);
  assert.ok(least[after] - least[before] <= way / 100, `it wants ${(least[after] - least[before]).toFixed(1)} s for ${way.toFixed(0)} m`);
});

test('the race server counts no distance for the leap', () => {
  const least = quickest(level), after = level.gates.findIndex((g) => g.s > track.leaps[0].s);
  assert.ok(least[after] - least[after - 1] < 3, `it wants ${(least[after] - least[after - 1]).toFixed(1)} s between the rings on both sides`);
});

// They let go of ropes early to keep their pace. On a swing that once threw every one of them off, 28 falls in a race.
test('server bots of every level ride the swings out and get home', () => {
  const random = rng(7);
  for (const kind of ['easy', 'mixed', 'hard']) for (const [slot, character] of castBots(kind, 3, random).entries()) {
    const bot = new Bot({ level, slot, rivals: [], character, random });
    let falls = 0;
    for (let i = 0; i < 120; i++) bot.step(FLIGHT.STEP);
    bot.racer.begin();
    for (let i = 0; bot.racer.time < 150 && bot.racer.state !== 'finished'; i++) {
      if (i % 30 === 0) bot.think({ people: null, length: track.length, targets: () => [] });
      bot.step(FLIGHT.STEP);
      falls += bot.racer.drain().filter((e) => e.type === 'die').length;
    }
    assert.equal(bot.racer.state, 'finished', `a ${kind} bot is still at ${bot.racer.s.toFixed(0)} m`);
    assert.ok(falls < 5, `a ${kind} bot fell ${falls} times`);
  }
});
