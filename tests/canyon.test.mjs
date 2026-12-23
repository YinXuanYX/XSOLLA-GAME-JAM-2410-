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

// Lets go over the river and, `hookAfter` seconds into the ride, takes hold of the next lantern in reach.
const drop = ({ s = 2900, y = 13, time = 60, speed = 85, aside = 0, down = -20, hookAfter = Infinity, held = false, seconds = 3 } = {}) => {
  const run = racerAt(s, y, time), { flight } = run, input = still(), seen = [];
  flight.position.addScaledVector(track.right(s, new Vector3()), aside);
  flight.velocity.copy(track.tangent(s, new Vector3()).setY(0).normalize().multiplyScalar(speed)).setY(down);
  run.drain();
  let ride = 0;
  for (let t = 0; t < seconds; t += FLIGHT.STEP) {
    input.yaw = track.yaw(run.s + 20);
    if (held) { input.left = run.held.left = true; flight.attach('left', track.place(run.s + 60, 0, -14, new Vector3())); }
    if (run.rapid > 0) ride += FLIGHT.STEP;
    const l = ride > hookAfter && level.lanterns.find((l) => l.s > run.s + 25);
    if (l) { input.eye.copy(flight.position); input.aim.subVectors(l.home, flight.position).normalize(); input.left = true; }
    run.step(FLIGHT.STEP, input);
    for (const e of run.drain()) seen.push({ type: e.type, y: flight.position.y, up: flight.velocity.y, pace: Math.hypot(flight.velocity.x, flight.velocity.z), ride });
  }
  return { run, ride, seen, types: seen.map((e) => e.type), first: (type) => seen.find((e) => e.type === type) };
};

test('letting go over the flood is a ride, and it takes speed, free hooks and high water', () => {
  const { rapids } = level.course, { ride, types, run } = drop();
  assert.ok(types.includes('rapid') && !types.includes('toss') && !types.includes('die'), `a clean dive gave ${types}`);
  assert.ok(Math.abs(ride - rapids.seconds) < 0.05, `the ride took ${ride.toFixed(2)} s`);
  assert.equal(types.filter((t) => t === 'rapid').length, 1, 'one dive gave more than one ride');
  assert.equal(run.rapid, 0);
  assert.ok(!drop({ time: 10 }).types.includes('rapid'), 'rode a river that has not flooded');
  assert.ok(!drop({ held: true, seconds: 0.4 }).types.includes('rapid'), 'rode with a hook on');
  assert.ok(drop({ speed: 25, y: 9 }).types.includes('toss'), 'a slow fall should be thrown back up');
  assert.ok(!drop({ s: 1000, y: 13 }).types.includes('rapid'), 'rode where there is no river');
});

test('the river carries a rider round the bend and keeps them on the water', () => {
  for (const s of [2200, 2300, 2450, 2600, 2950, 3100]) for (const aside of [-18, 0, 18]) {
    const { run, ride, types } = drop({ s, aside, seconds: 1.55 }), off = run.flight.position.clone().sub(track.at(run.s)).dot(track.right(run.s, new Vector3()));
    assert.ok(ride > 1.25 && !types.includes('crash') && !types.includes('die'), `from ${s}, ${aside} m aside: ${ride.toFixed(2)} s, ${types}`);
    assert.ok(Math.abs(off) < level.course.rapids.width, `drifted ${off.toFixed(0)} m off the river from ${s}`);
    assert.ok(run.s - s > 105, `only ${(run.s - s).toFixed(0)} m from ${s}`);
  }
});

test('a hook during the ride vaults out, faster and higher than waiting for it to end', () => {
  const out = drop({ hookAfter: 0.5, seconds: 1.6 }), waited = drop(), vault = out.first('vault');
  assert.ok(vault && vault.up > 25 && vault.pace > 95, `the vault gave ${vault?.up.toFixed(0)} up and ${vault?.pace.toFixed(0)} m/s`);
  assert.ok(out.run.flow > 0.12, 'the vault earned no Flow');
  assert.ok(!waited.types.includes('vault') && !waited.types.includes('toss'), `waiting it out gave ${waited.types}`);
  assert.equal(out.run.rapid, 0);
});

test('a low ring stands on the water under the high one and opens the same checkpoint', () => {
  const split = level.gates.filter((g) => g.also.length), top = Math.max(...level.waves.map((w) => w.y + w.depth));
  assert.deepEqual(split.map((g) => g.s), [2360, 3046]);
  for (const g of split) {
    const [low] = g.also, index = level.gates.indexOf(g);
    assert.ok(low.position.y - low.radius < top && low.position.y > top + 5, `the low ring at ${g.s} hangs at ${low.position.y.toFixed(0)}`);
    assert.equal(level.solids.nearest(low.position, low.radius), Infinity, `something stands in the low ring at ${g.s}`);
    assert.ok(g.position.y - g.radius - (low.position.y + low.radius) < 6, `a vault can slip between the rings at ${g.s}`);
    for (const ring of [g, low]) {
      const run = racerAt(g.s, 24, 60);
      run.nextGate = index;
      run.flight.reset(ring.position.clone().addScaledVector(g.normal, -3), g.normal.clone().multiplyScalar(80));
      let gate = null;
      for (let i = 0; i < 20 && !gate; i++) { run.step(FLIGHT.STEP, still()); gate = run.drain().find((e) => e.type === 'gate'); }
      assert.ok(gate?.hit && gate.index === index && run.checkpoint === index, `a ring at ${g.s} did not count`);
    }
  }
});

test('bots fly both routes clean, and the low one is the faster', () => {
  const fly = (skill, seed) => {
    const run = new Racer(level, { slot: seed % 8 }), pilot = new Pilot(run, { skill, seed }), rings = [];
    let vaults = 0;
    for (let i = 0; i < 120; i++) run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    run.begin();
    while (run.time < 150 && run.state !== 'finished') {
      run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
      for (const e of run.drain()) {
        if (e.type === 'vault') vaults++;
        if (e.type === 'gate' && e.gate.also.length) rings.push(!e.hit ? 'missed' : run.flight.position.distanceTo(e.gate.also[0].position) < e.gate.also[0].radius + 1 ? 'low' : 'high');
      }
    }
    return { rings, vaults, time: run.time };
  };
  for (const skill of [1, 0.7, 0.4]) {
    const low = [5, 199, 393].map((seed) => fly(skill, seed)), high = [102, 296, 490].map((seed) => fly(skill, seed)), mean = (a) => a.reduce((sum, r) => sum + r.time, 0) / a.length;
    for (const r of low) assert.deepEqual(r.rings, ['low', 'low'], `skill ${skill} dived and got ${r.rings}`);
    for (const r of high) assert.deepEqual([r.rings, r.vaults], [['high', 'high'], 0], `skill ${skill} stayed high and got ${r.rings}`);
    if (skill >= 0.7) assert.ok(mean(low) < mean(high) - 0.3, `skill ${skill}: low ${mean(low).toFixed(1)} s, high ${mean(high).toFixed(1)} s`);
  }
});
