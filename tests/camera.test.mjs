import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { ChaseCamera, fovFor } from '../src/game/camera.js';

const across = (fov, aspect) => 2 * Math.atan(Math.tan(fov * Math.PI / 360) * aspect) * 180 / Math.PI;

test('landscape keeps the field of view setting exactly', () => {
  for (const aspect of [1, 4 / 3, 16 / 9, 21 / 9]) for (const fov of [60, 68, 97.3, 138]) assert.equal(fovFor(fov, aspect), fov);
});

test('a tall screen sees about 50 degrees across, joins landscape without a jump and stays under the cap', () => {
  assert.ok(Math.abs(across(fovFor(68, 0.46), 0.46) - 50) < 2);
  for (const fov of [60, 68, 96, 138]) {
    assert.ok(Math.abs(fovFor(fov, 0.9999) - fov) < 0.01);
    assert.ok(fovFor(fov, 0.46) <= Math.max(112, fov));
  }
});

test('the chase camera settles on the wider view in portrait and on the setting in landscape', () => {
  const open = { raycast: () => null };
  const settle = (aspect) => {
    const chase = new ChaseCamera(new PerspectiveCamera(75, aspect));
    for (let i = 0; i < 300; i++) chase.update(1 / 60, new Vector3(), new Vector3(), open, 0);
    return chase.camera.fov;
  };
  assert.ok(Math.abs(settle(16 / 9) - 68) < 0.01);
  assert.ok(across(settle(0.5), 0.5) > 48);
});

test('a drag looks right and up, and Invert Y flips only the vertical', () => {
  const chase = new ChaseCamera(new PerspectiveCamera());
  chase.look(100, -50, 0.0075);
  assert.ok(Math.abs(chase.yaw + 0.75) < 1e-9 && Math.abs(chase.pitch - 0.375) < 1e-9);
  chase.settings.invertY = true;
  chase.look(100, -50, 0.0075);
  assert.ok(Math.abs(chase.yaw + 1.5) < 1e-9 && Math.abs(chase.pitch) < 1e-9);
});

test('the picture rolls over with a world turned upside down, or stays level for who asks for that', () => {
  for (const [steady, up] of [[false, -1], [true, 1]]) {
    const chase = new ChaseCamera(new PerspectiveCamera()), open = { raycast: () => null };
    chase.settings.steady = steady;
    chase.up = -1;
    for (let i = 0; i < 240; i++) chase.update(1 / 60, new Vector3(), new Vector3(0, 0, -40), open, 0);
    assert.ok(Math.abs(new Vector3(0, 1, 0).applyQuaternion(chase.camera.quaternion).y - up) < 0.1);
    assert.ok(chase.tipped > 0.99, 'the flyer has to turn over either way');
  }
});
