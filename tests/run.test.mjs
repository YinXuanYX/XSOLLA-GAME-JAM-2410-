import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { FLIGHT, DEATH_Y } from '../src/core/constants.js';
import { Run } from '../src/game/run.js';
import { Pilot, eyeFor } from '../src/game/pilot.js';
import { Level } from '../src/world/level.js';

const course = {
  id: 9, name: 'Test', biome: 'dawn', endless: false, props: [['plateau', 0, 0, -4.4]],
  path: [[0, 3, 0], [0, 10, -100], [0, 10, -200], [0, 10, -300], [0, 10, -400], [0, 10, -500]],
  lanterns: [{ s: 60, side: 'left' }, { s: 130, side: 'right' }, { s: 200, side: 'left' }, { s: 270, side: 'right' }, { s: 340, side: 'left' }, { s: 410, side: 'right' }],
  gates: [{ s: 170 }, { s: 300 }, { s: -14, finish: true, radius: 20 }],
};
const make = (over = {}) => new Run(new Level({ ...course, ...over }));
const idle = () => ({ yaw: 0, moveX: 0, moveZ: 0, left: false, right: false, burst: false, eye: new Vector3(), aim: new Vector3(0, 0, -1) });

function lookAt(run, input, target) {
  const p = run.flight.position;
  let yaw = 0, pitch = 0;
  for (let i = 0; i < 4; i++) {
    eyeFor(p, yaw, pitch, input.eye, input.aim);
    const d = target.clone().sub(input.eye);
    yaw = Math.atan2(-d.x, -d.z);
    pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  }
  input.yaw = yaw;
  eyeFor(p, yaw, pitch, input.eye, input.aim);
}
const steps = (run, input, n) => { const seen = []; for (let i = 0; i < n; i++) { run.step(FLIGHT.STEP, input); seen.push(...run.drain()); input.burst = false; } return seen; };

function hookFirst(side) {
  const run = make(), input = idle();
  lookAt(run, input, run.level.lanterns[0].home);
  input[side] = true;
  return { run, events: steps(run, input, 6) };
}

test('the clock starts with the first hook, not before', () => {
  const run = make();
  steps(run, idle(), 60);
  assert.equal(run.time, 0);
  const { run: hooked } = hookFirst('left');
  assert.equal(hooked.state, 'running');
  assert.ok(hooked.time > 0);
});

test('matching the lantern colour is a sync and earns more flow', () => {
  const match = hookFirst('left'), cross = hookFirst('right');
  assert.equal(match.events.find((e) => e.type === 'hook').sync, true);
  assert.equal(cross.events.find((e) => e.type === 'hook').sync, false);
  assert.ok(match.run.flow > cross.run.flow);
});

test('burst spends a charge, sends you where you look, and refuses when empty', () => {
  const run = make(), input = idle();
  run.flight.reset(new Vector3(0, 60, -40), new Vector3(0, -30, 0));
  input.burst = true;
  assert.ok(steps(run, input, 1).some((e) => e.type === 'burst'));
  assert.equal(run.charges, 0);
  assert.ok(run.flight.velocity.z < -45, 'flies forward');
  steps(run, input, 60);
  input.burst = true;
  const again = steps(run, input, 1);
  assert.ok(again.some((e) => e.type === 'empty') && !again.some((e) => e.type === 'burst'));
});

test('falling returns you to the last gate you passed, flying, with the clock still running', () => {
  const run = make(), pilot = new Pilot(run, { skill: 1 });
  while (run.nextGate < 1) run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
  const before = run.time;
  run.flight.reset(new Vector3(0, DEATH_Y - 1, -190));
  steps(run, idle(), 120);
  assert.equal(run.falls, 1);
  assert.equal(run.state, 'running');
  assert.ok(Math.abs(run.s - run.level.gates[0].s) < 40, `respawned at ${run.s}`);
  assert.ok(run.flight.speed > 30, 'already moving');
  assert.ok(run.time > before + 0.5);
});

test('missing a ring still counts as reaching it', () => {
  const run = make();
  run.state = 'running';
  run.s = 160;
  run.flight.reset(new Vector3(40, 12, -160), new Vector3(0, 0, -60));
  const gate = steps(run, idle(), 60).find((e) => e.type === 'gate');
  assert.equal(gate.hit, false);
  assert.equal(run.checkpoint, 0);
});

test('the endless storm ends a run that stops moving', () => {
  const run = make({ endless: false });
  run.level.endless = true;
  run.restart();
  run.state = 'running';
  const seen = steps(run, idle(), 120 * 12);
  assert.ok(seen.some((e) => e.type === 'caught'));
  assert.equal(run.state, 'over');
});
