import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Level } from '../src/world/level.js';
import course from '../src/world/maps/atlantis/course.js';
import { MOUTH, EXIT } from '../src/world/maps/atlantis/cavern.js';
import { Caves } from '../src/world/maps/atlantis/caves.js';

const bake = JSON.parse(readFileSync(new URL('../src/world/maps/atlantis/baked.json', import.meta.url)));
const level = new Level(course, bake);

test('the glowing cave leaves room for the racing line and a hook on either side', () => {
  const hit = { point: new Vector3(), normal: new Vector3() };
  for (let s = MOUTH + 50; s <= EXIT - 50; s += 5) {
    assert.ok(level.solids.nearest(level.flown(s), 10) === Infinity, `obstruction at ${s}`);
    for (const side of [-1, 1]) {
      const p = level.track.at(s), dir = level.track.right(s).multiplyScalar(side);
      const result = level.solids.raycast(p, dir, FLIGHT.SURFACE_RANGE, hit);
      assert.ok(result?.item.hookable, `missing wall at ${s}, side ${side}`);
    }
  }
});

test('cave walls render on the same geometry the hooks hit, including around bends', () => {
  const caves = new Caves(level);
  try {
    const walls = level.placements.filter(p => p.prefab.cavern);
    assert.ok(walls.length);
    for (const { prefab } of walls) {
      const mesh = caves.root.children.find(m => m.geometry === prefab.geometry);
      assert.ok(mesh);
      caves.update(prefab.geometry.boundingSphere.center);
      assert.ok(mesh.visible);
      caves.update(level.spawn);
      assert.ok(!mesh.visible);
    }
  } finally {
    caves.dispose();
  }
});
