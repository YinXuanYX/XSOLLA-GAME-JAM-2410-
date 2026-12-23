import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Pilot } from '../src/game/pilot.js';
import { Racer, onBeat } from '../src/race/Racer.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from '../tools/bakes.mjs';

const level = new Level(COURSES[9], readBakes()[9]), { track } = level;
const down = new Vector3(0, -1, 0), hit = { point: new Vector3(), normal: new Vector3() };

test('eight racers fit on the overlook with nothing near them', () => {
  for (let slot = 0; slot < 8; slot++) {
    const p = level.gridAt(slot), floor = level.solids.raycast(p, down, 5, hit);
    assert.ok(floor && Math.abs(p.y - 1 - hit.point.y) < 0.35, `slot ${slot} stands ${floor ? (p.y - 1 - hit.point.y).toFixed(2) : 'nowhere'}`);
    p.y += 1.6;
    assert.equal(level.solids.nearest(p, 2.2), Infinity, `something is in the way of slot ${slot}`);
  }
});

test('lanterns take turns, hang in the open and can be seen from the line', () => {
  level.lanterns.forEach((l, i, all) => {
    if (i) assert.notEqual(l.side, all[i - 1].side, `two ${l.side} lanterns in a row at ${l.s}`);
    assert.ok(level.solids.nearest(l.home, 3.5) > 3, `lantern at ${l.s} is stuck in something`);
    if (l.s > 60) assert.equal(level.solids.blocked(level.flown(l.s - 45, new Vector3()), l.home, 4), false, `lantern at ${l.s} is hidden`);
  });
});

test('the whole line is open, from the mesa through the slot and out under the arch', () => {
  for (let s = 45; s < track.length - 10; s += 5) assert.equal(level.solids.nearest(level.flown(s, new Vector3()), 4.5), Infinity, `the line scrapes something at ${s}`);
});

test('planes fly clear of the rock and dust devils stand on open ground', () => {
  for (const ride of level.rides) for (let s = ride.from; s < ride.to; s += 6) assert.equal(level.solids.nearest(track.place(s, ride.r, ride.u, new Vector3()), 5), Infinity, `a plane meets something at ${s}`);
  for (const pad of level.pads) {
    const p = pad.position.clone();
    for (const y of [14, 26, 38]) assert.equal(level.solids.nearest(p.clone().setY(p.y + y), 3), Infinity, `the ${pad.kind} at ${pad.s} is walled in`);
    let on = 0;
    for (let t = 0; t < 70; t += 0.1) on += onBeat(pad.beat, t);
    assert.ok(on > 200 && on < 500, `the ${pad.kind} at ${pad.s} never rests`);
  }
});

const still = () => ({ yaw: 0, moveX: 0, moveZ: 0, eye: new Vector3(), aim: new Vector3(0, 0, -1) });
const racerAt = (s, y, time) => {
  const run = new Racer(level, { slot: 0 });
  run.begin();
  run.state = 'running'; run.time = time; run.s = s;
  run.flight.reset(track.at(s, new Vector3()).setY(y), track.tangent(s, new Vector3()).multiplyScalar(60));
  return run;
};

test('the flood carries whoever is low on its front, and leaves the water higher behind it', () => {
  const [wave] = level.waves, s = 2900, there = wave.at + (s - 25 - wave.from) / wave.speed;
  const speedAfter = (y) => { const run = racerAt(s, y, there); for (let i = 0; i < 60; i++) run.step(FLIGHT.STEP, still()); return Math.hypot(run.flight.velocity.x, run.flight.velocity.z); };
  assert.ok(speedAfter(24) > speedAfter(wave.high + 25) + 5, 'the front does not carry anybody');
  assert.equal(racerAt(s, 24, wave.at - 1).water, -Infinity);
  assert.equal(racerAt(s, 24, there + 3).water, wave.depth, 'the water has not risen');
  assert.equal(racerAt(800, 90, 60).water, -Infinity, 'the flood climbed into the slot');
});

test('whoever falls into the flood is thrown back out, and before it comes the river still ends the run', () => {
  const fall = (time) => { const run = racerAt(2900, 12, time), seen = []; run.flight.velocity.set(0, -30, 0); for (let i = 0; i < 90; i++) { run.step(FLIGHT.STEP, still()); seen.push(...run.drain().map((e) => e.type)); } return seen; };
  assert.ok(fall(10).includes('die') && !fall(10).includes('toss'));
  assert.ok(fall(60).includes('toss') && !fall(60).includes('die'));
});

// The first version of the flood gave the leaders a lift and drowned the people behind them.
test('the flood helps the slow at least as much as the fast', () => {
  const finish = (skill, waves) => {
    const wet = { ...level, waves, gridAt: (...a) => level.gridAt(...a), lanternAt: (...a) => level.lanternAt(...a), lanternsNear: (...a) => level.lanternsNear(...a), flown: (...a) => level.flown(...a) };
    let sum = 0;
    for (let seed = 0; seed < 14; seed++) {
      const run = new Racer(wet, { slot: seed % 8 }), pilot = new Pilot(run, { skill, seed: seed * 61 + 3 });
      for (let i = 0; i < 120; i++) run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
      run.begin();
      while (run.time < 150 && run.state !== 'finished') run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
      sum += run.time;
    }
    return sum / 14;
  };
  const gain = (skill) => finish(skill, []) - finish(skill, level.waves), expert = gain(1), beginner = gain(0.1);
  assert.ok(expert > 0.5 && beginner > 0.5, `expert gains ${expert.toFixed(1)} s, beginner ${beginner.toFixed(1)} s`);
  assert.ok(beginner > expert - 0.5, `the flood is for the leaders: ${expert.toFixed(1)} s against ${beginner.toFixed(1)} s`);
});

test('the line stays well above the flood', () => {
  const top = Math.max(...level.waves.map((w) => w.y + w.depth));
  for (let s = 1600; s < track.length; s += 10) assert.ok(level.flown(s, new Vector3()).y > top + 12, `only ${(level.flown(s, new Vector3()).y - top).toFixed(0)} m of air at ${s}`);
});
