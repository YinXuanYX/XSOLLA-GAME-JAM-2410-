import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { assist } from '../src/game/assist.js';
import { Pilot, eyeFor } from '../src/game/pilot.js';
import { Run } from '../src/game/run.js';
import baked from '../src/world/baked.json' with { type: 'json' };
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';

const DEG = Math.PI / 180;
const level = new Level(COURSES[1], baked[1]);
const eye = new Vector3(), aim = new Vector3();

function angleTo(run, view, l) {
  eyeFor(run.flight.position, view.yaw, view.pitch, eye, aim);
  return aim.angleTo(level.lanternAt(l, run.clock).clone().sub(eye)) / DEG;
}
function facing(run, l, yawOff = 0) {
  const view = { yaw: 0, pitch: 0 };
  for (let i = 0; i < 6; i++) {
    eyeFor(run.flight.position, view.yaw, view.pitch, eye, aim);
    const d = level.lanternAt(l, run.clock).clone().sub(eye);
    view.yaw = Math.atan2(-d.x, -d.z);
    view.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  }
  view.yaw += yawOff * DEG;
  return view;
}
// Holds still for `seconds` and returns the angle to the lantern after every frame.
function rest(run, view, l, { seconds = 1, hz = 60, strength = 0.5, calm = { time: 1, goal: l } } = {}) {
  const seen = [angleTo(run, view, l)];
  for (let i = 0; i < Math.round(seconds * hz); i++) {
    eyeFor(run.flight.position, view.yaw, view.pitch, eye, aim);
    assist(view, run, eye, 1 / hz, strength, calm);
    seen.push(angleTo(run, view, l));
  }
  return seen;
}

test('a resting view closes in on the next lantern and never swings past it', () => {
  for (const strength of [0.5, 1]) for (const off of [-28, 28]) {
    const run = new Run(level), first = level.lanterns[0], view = facing(run, first, off);
    const seen = rest(run, view, first, { seconds: 6, strength });
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i] <= seen[i - 1] + 1e-3, `turned away at frame ${i}`);
    assert.ok(seen.at(-1) < 1.5, `ended ${seen.at(-1)} degrees off`);
    assert.ok((view.yaw - facing(run, first).yaw) * Math.sign(off) > -1e-6, 'crossed to the other side');
  }
});

test('half strength helps but leaves most of a quick turn to the player', () => {
  const run = new Run(level), first = level.lanterns[0];
  const left = (strength) => rest(run, facing(run, first, 25), first, { seconds: 0.4, strength }).at(-1);
  const from = angleTo(run, facing(run, first, 25), first);
  assert.ok(left(0.5) < from * 0.9 && left(0.5) > from * 0.5, `${from} to ${left(0.5)}`);
  assert.ok(left(1) < left(0.5));
  assert.equal(left(0), from);
});

test('the pull fades out for lanterns far from where the player looks', () => {
  const run = new Run(level), first = level.lanterns[0];
  const moved = (off) => { const seen = rest(run, facing(run, first, off), first, { seconds: 1 / 60 }); return (seen[0] - seen[1]) / seen[0]; };
  const full = moved(15), some = moved(55), none = moved(100);
  assert.ok(some > 0 && some < full * 0.6, `${some} of ${full}`);
  assert.equal(none, 0);
});

test('every frame rate turns the view the same way', () => {
  const run = new Run(level), first = level.lanterns[0];
  const ends = [30, 60, 120, 165].map((hz) => rest(run, facing(run, first, 40), first, { seconds: 0.8, hz, calm: { time: 0, goal: first } }).at(-1));
  assert.ok(Math.max(...ends) - Math.min(...ends) < 0.8, ends.map((v) => v.toFixed(2)).join(' '));
});

test('a moving thumb has the view to itself, and help fades back in once it rests', () => {
  const run = new Run(level), first = level.lanterns[0], view = facing(run, first, 25), calm = { time: 1, goal: first };
  const before = view.yaw;
  for (let i = 0; i < 60; i++) { calm.time = 0; eyeFor(run.flight.position, view.yaw, view.pitch, eye, aim); assist(view, run, eye, 1 / 60, 0.5, calm); }
  assert.ok(Math.abs(view.yaw - before) < 0.6 * DEG, `fought the thumb by ${(view.yaw - before) / DEG} degrees`);
  const seen = rest(run, view, first, { seconds: 0.5, calm }), speed = seen.slice(1).map((v, i) => (seen[i] - v) * 60);
  assert.ok(speed[1] < speed[14] * 0.25, 'came back at once');
  assert.ok(speed[14] > 10, 'still absent after a quarter second');
});

test('it looks past the lantern on a hook and the one just used', () => {
  const run = new Run(level), [first, second] = level.lanterns, view = facing(run, first);
  const input = { yaw: view.yaw, moveX: 0, moveZ: 0, left: true, right: false, burst: false, eye: new Vector3(), aim: new Vector3() };
  const step = () => { eyeFor(run.flight.position, view.yaw, view.pitch, input.eye, input.aim); run.step(FLIGHT.STEP, input); };
  const goal = () => { const calm = { time: 0, goal: null }; assist({ ...view }, run, input.eye, FLIGHT.STEP, 0.5, calm); return calm.goal; };
  eyeFor(run.flight.position, view.yaw, view.pitch, input.eye, input.aim);
  assert.equal(goal(), first);
  for (let i = 0; i < 20; i++) step();
  assert.equal(run.flight.hooks.left.lantern, first);
  assert.equal(goal(), second);
  input.left = false;
  step();
  assert.equal(run.flight.hooks.left.active, false);
  assert.equal(goal(), second);
});

test('over a whole course it turns smoothly, stops at full pitch and never touches the run', () => {
  const fly = (strength) => {
    const run = new Run(level), pilot = new Pilot(run, { skill: 0.7, seed: 3 }), calm = { time: 0, goal: null };
    const view = { yaw: level.spawnYaw, pitch: 0.2 };
    let top = 0, jerk = 0, last = 0, turned = 0;
    for (let i = 0; i < 120 * 90 && run.state !== 'finished'; i++) {
      run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
      eyeFor(run.flight.position, view.yaw, view.pitch, eye, aim);
      const from = aim.clone();
      assist(view, run, eye, FLIGHT.STEP, strength, calm);
      eyeFor(run.flight.position, view.yaw, view.pitch, eye, aim);
      const speed = from.angleTo(aim) / DEG / FLIGHT.STEP;
      top = Math.max(top, speed);
      turned += speed * FLIGHT.STEP;
      if (calm.time > FLIGHT.STEP * 1.5) jerk = Math.max(jerk, Math.abs(speed - last));
      last = speed;
      assert.ok(Math.abs(view.pitch) < Math.PI / 2);
    }
    return { time: run.time, falls: run.falls, top, jerk, turned };
  };
  const off = fly(0), on = fly(1);
  assert.equal(on.time, off.time);
  assert.equal(on.falls, off.falls);
  assert.equal(off.turned, 0);
  assert.ok(on.turned > 90, `only turned ${on.turned} degrees`);
  assert.ok(on.top < 110, `${on.top} degrees a second`);
  assert.ok(on.jerk < 12, `speed jumped by ${on.jerk} degrees a second in one step`);
});
