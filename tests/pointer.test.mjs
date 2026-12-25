import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera } from 'three';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from '../tools/bakes.mjs';
import { Pointer } from '../src/world/waymarks/pointer.js';
import '../src/world/waymarks/surfaces.js';

const level = new Level(COURSES[1], null, { props: false }), camera = new PerspectiveCamera(68, 16 / 9, 0.3, 6000);
// Stands on the line at `s`, turned `degrees` to the left of the way on, for a second.
function look(degrees, { s = 300, state = 'running', on = true } = {}) {
  const pointer = new Pointer(level), run = { s, state, nextGate: level.gates.findIndex((g) => g.s > s), clock: 0 };
  camera.position.copy(level.track.at(s)).y += 1.35;
  camera.rotation.set(0, level.track.yaw(s + 40) + (degrees * Math.PI) / 180, 0, 'YXZ');
  for (let i = 0; i < 60; i++) pointer.update(1 / 60, run, camera, { light: true }, on);
  return { shown: pointer.root.visible, x: Math.cos(pointer.roll), y: Math.sin(pointer.roll) };
}

test('no arrow while the way on is in view', () => { for (const turn of [0, 15, -15]) assert.equal(look(turn).shown, false, `${turn} degrees`); });

test('turned away, the arrow says which way to turn back', () => {
  for (const turn of [90, 120, 150, 165]) {
    const left = look(turn), right = look(-turn);
    assert.ok(left.shown && right.shown);
    assert.ok(left.x > 0.85, `turned ${turn} to the left it must point right, not (${left.x.toFixed(2)}, ${left.y.toFixed(2)})`);
    assert.ok(right.x < -0.85, `turned ${turn} to the right it must point left, not (${right.x.toFixed(2)}, ${right.y.toFixed(2)})`);
  }
  assert.ok(Math.abs(look(180).x) > 0.85, 'straight behind means turn round, never up');
});

test('at the end of a fall the arrow never points past the dial you leap through', () => {
  const clock = new Level(COURSES[12], readBakes()[12], { props: false }), [leap] = clock.track.leaps, down = clock.track.tangent(leap.s - 30).clone();
  for (const back of [80, 50, 20]) {
    const s = leap.s - back, pointer = new Pointer(clock), run = { s, state: 'running', nextGate: clock.gates.findIndex((g) => g.s > s), clock: 0 };
    camera.position.copy(clock.track.at(s)).addScaledVector(down, -6);
    camera.lookAt(clock.track.at(leap.s));
    for (let i = 0; i < 60; i++) pointer.update(1 / 60, run, camera, { light: true }, true);
    assert.equal(pointer.root.visible, false, `${back} m above the dial, looking at it, the arrow points somewhere else`);
  }
});

test('the arrow stays away on the grid, in the menu and after the finish', () => {
  assert.equal(look(180, { state: 'grid' }).shown, false);
  assert.equal(look(180, { on: false }).shown, false);
  assert.equal(look(180, { state: 'finished' }).shown, false);
});
