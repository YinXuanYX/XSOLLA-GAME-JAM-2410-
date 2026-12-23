import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { quickest } from '../server/Race.js';
import { Bot, castBots } from '../server/bots.js';
import { rng } from '../src/core/noise.js';
import { FLIGHT } from '../src/core/constants.js';
import { Run } from '../src/game/run.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from '../tools/bakes.mjs';

const level = new Level(COURSES[12], readBakes()[12]), { track } = level;
const still = () => ({ yaw: 0, moveX: 0, moveZ: 0, eye: new Vector3(), aim: new Vector3(0, 0, -1) });
const runAt = (s, speed = 75) => { const run = new Run(level); run.state = 'running'; run.s = s; run.flight.reset(track.at(s), track.tangent(s).multiplyScalar(speed)); return run; };
const swing = level.lanterns.find((l) => l.swing);
const whirl = (until) => {
  const run = runAt(swing.s - 60), input = { ...still(), left: true };
  input.eye.copy(run.flight.position); input.aim.subVectors(swing.home, input.eye).normalize();
  run.step(FLIGHT.STEP, input);
  assert.equal(run.flight.hooks.left.lantern, swing, 'the hook does not take hold of the planet');
  while (run.s < until && run.clock < 8 && run.flight.hooks.left.active) run.step(FLIGHT.STEP, input);
  run.drain();
  run.step(FLIGHT.STEP, { ...input, left: false });
  return { run, fling: run.drain().find((e) => e.type === 'fling') };
};

test('a swing takes you round its planet at the same distance and never into it', () => {
  const { run } = whirl((swing.s + swing.to) / 2), p = run.flight.position;
  assert.ok(Math.abs(Math.hypot(p.x - swing.home.x, p.z - swing.home.z) - swing.swing.radius) < 4);
  assert.ok(run.flight.speed > 80, `only ${run.flight.speed.toFixed(0)} m/s`);
});

test('letting go on time throws you, letting go early does not', () => {
  assert.equal(whirl(swing.to - 5).fling.clean, true);
  assert.equal(whirl(swing.to - 60).fling.clean, false);
});

test('inside a turnover everything falls up, and falling too far up ends the run', () => {
  const { from } = level.course.turnovers[0], run = runAt(from + 100, 0), y = run.flight.position.y;
  for (let i = 0; i < 60; i++) run.step(FLIGHT.STEP, still());
  assert.ok(run.flight.position.y > y + 2, 'it fell down');
  run.flight.position.y = track.at(run.s).y + level.fall + 20;
  run.step(FLIGHT.STEP, still());
  assert.equal(run.state, 'dead');
});

test('the dial turns the speed you fall with into speed ahead', () => {
  const [leap] = track.leaps, run = runAt(leap.s - 20, 96);
  for (let i = 0; i < 40; i++) run.step(FLIGHT.STEP, still());
  assert.ok(run.s > leap.s, 'it did not go through');
  assert.ok(run.flight.velocity.dot(track.tangent(run.s)) > 90, 'it lost its speed');
  assert.ok(run.flight.position.distanceTo(track.at(run.s)) < 14, 'it came out somewhere else');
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
