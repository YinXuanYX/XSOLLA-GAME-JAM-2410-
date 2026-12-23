import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DataTexture, Vector3 } from 'three';
import { made, packed, receive } from '../src/core/made.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from '../tools/bakes.mjs';

const travel = () => { const { things, buffers } = packed(); return structuredClone(things, { transfer: buffers }); };
const hit = () => ({ point: new Vector3(), normal: new Vector3(), distance: 0 });

test('a map that was made elsewhere is as solid as one made here', () => {
  const course = COURSES[6], baked = readBakes()[6], own = new Level(course, baked);
  const rays = [];
  for (let s = 40; s < own.track.length; s += 90) for (const side of [-1, 1]) {
    const from = own.track.at(s).clone(), way = own.track.right(s).clone().multiplyScalar(side).add(new Vector3(0, -0.3, 0)).normalize(), out = hit();
    rays.push({ from, way, found: Boolean(own.solids.raycast(from, way, 220, out)), out });
  }
  assert.ok(rays.filter((r) => r.found).length > 20);
  const things = travel();
  assert.ok(things.length > 20);
  receive(things);
  const handed = new Level(course, baked);
  assert.notEqual(handed.placements[0].prefab, own.placements[0].prefab);
  for (const { from, way, found, out } of rays) {
    const now = hit();
    assert.equal(Boolean(handed.solids.raycast(from, way, 220, now)), found);
    if (found) { assert.equal(now.distance, out.distance); assert.ok(now.point.equals(out.point) && now.normal.equals(out.normal)); }
  }
});

test('what cannot travel stays, and what it shares with others still arrives whole', () => {
  const pixels = new Uint8Array(16).fill(7), spot = new Vector3(1, 2, 3);
  const stays = made('stays', () => ({ pixels, build() { return 5; } }));
  made('goes', () => ({ map: new DataTexture(pixels.slice(), 2, 2), twice: [spot, spot], table: new Map([['a', 1]]) }));
  receive(travel());
  assert.equal(made('stays', () => assert.fail('it was still here')), stays);
  assert.equal(stays.pixels[0], 7);
  const { map, twice, table } = made('goes', () => assert.fail('it was handed over'));
  assert.ok(map.isDataTexture && map.image.width === 2 && map.image.data[3] === 7);
  assert.ok(twice[0].isVector3 && twice[0] === twice[1] && twice[0].z === 3);
  assert.equal(table.get('a'), 1);
});
