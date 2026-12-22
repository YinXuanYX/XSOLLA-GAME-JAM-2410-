import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { prefab } from '../src/world/prefabs.js';

const course = COURSES[6], baked = JSON.parse(readFileSync(new URL('../src/world/maps/caldera/baked.json', import.meta.url), 'utf8'));
const level = new Level(course, baked);

test('red and blue lanterns take turns the whole way', () => {
  level.lanterns.forEach((l, i, all) => i && assert.notEqual(l.side, all[i - 1].side, `two ${l.side} lanterns in a row at ${l.s} m`));
});

test('nothing solid crowds the line between the start pad and the finish', () => {
  for (const [i, p] of level.line.entries()) if (level.lineS[i] > 60) assert.ok(level.solids.nearest(p, 9) === Infinity, `something is within 9 m at ${level.lineS[i].toFixed(0)} m`);
});

test('scenery that cannot be hit stays out of reach', () => {
  for (const [name, x, , z, scale] of course.distant) {
    const reach = prefab(name).geometry.boundingSphere.radius * scale * 0.5;
    const near = Math.min(...level.track.points.map((p) => Math.hypot(p.x - x, p.z - z)));
    assert.ok(near > reach + 90, `${name} at ${x}, ${z} is ${near.toFixed(0)} m from the line`);
  }
});

test('a vent throws you clear and never into a wall straight above it', () => {
  const hit = { point: new Vector3(), normal: new Vector3() }, up = new Vector3(0, 1, 0);
  for (const pad of level.pads) assert.equal(level.solids.raycast(pad.position.clone().setY(course.deathY + 4), up, 70, hit), null, `rock over the vent at ${pad.s} m`);
});

test('relics are not hidden by gates', () => {
  for (const r of level.relics) for (const g of level.gates) assert.ok(Math.abs(r.s - g.s) >= 25, `relic at ${r.s} m sits on the gate at ${g.s} m`);
});
