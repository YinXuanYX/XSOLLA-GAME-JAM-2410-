import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { prefab } from '../src/world/prefabs.js';
import { Save } from '../src/game/save.js';

const baked = JSON.parse(readFileSync(new URL('../src/world/baked.json', import.meta.url), 'utf8'));
const level = new Level(COURSES[2], baked[2]);
const steel = /^(arrow_|gantry|posts|brackets|sling|portal|sign)/;

test('no course doubles back on itself', () => {
  for (const id of [1, 2, 3]) {
    const { track } = new Level(COURSES[id], null, { props: false });
    for (let s = 50; s < track.length; s += 10) {
      const a = track.tangent(s - 50, new Vector3()).setY(0).normalize(), b = track.tangent(s, new Vector3()).setY(0).normalize();
      assert.ok(a.angleTo(b) < 1.05, `course ${id} turns ${((a.angleTo(b) * 180) / Math.PI).toFixed(0)} degrees near ${s} m`);
    }
  }
});

test('red and blue lanterns always take turns', () => {
  level.lanterns.forEach((l, i, all) => i && assert.notEqual(l.side, all[i - 1].side, `two ${l.side} lanterns in a row at ${l.s} m`));
});

test('the tower stays on the left for the whole climb', () => {
  const spire = level.placements.find((p) => p.name === 'spire').position, side = new Vector3();
  for (let s = 560; s < 1600; s += 10) {
    side.subVectors(spire, level.track.at(s)).setY(0);
    assert.ok(side.dot(level.track.right(s)) < -60, `tower is not on the left at ${s} m`);
  }
});

test('every sign is in clear view on the way in and clear of the line', () => {
  assert.ok(level.signs.length >= 10);
  for (const sign of level.signs) {
    const eye = level.flown(Math.max(0, sign.s - 90)), from = eye.clone(), way = new Vector3().subVectors(sign.position, eye);
    const far = way.length() - 24 * sign.scale, hit = { point: new Vector3(), normal: new Vector3() };
    const wall = level.solids.raycast(from, way.normalize(), far, hit);
    assert.ok(!wall || steel.test(wall.item.prefab.name), `${wall?.item.prefab.name} hides the sign at ${sign.s}`);
    const facing = new Vector3(0, 0, 1).transformDirection(sign.placement.matrix);
    assert.ok(facing.dot(way) < -0.6, `the sign at ${sign.s} faces away`);
  }
  for (const item of level.solids.items.filter((i) => steel.test(i.prefab.name))) for (const p of level.line) {
    if (p.distanceTo(item.sphere.center) > item.sphere.radius + 10) continue;
    const hit = item.prefab.bvh.closestPointToPoint(p.clone().applyMatrix4(item.inverse));
    assert.ok(hit.distance * item.scale > 9, `${item.prefab.name} is ${(hit.distance * item.scale).toFixed(1)} m from the line`);
  }
});

test('lap arrows point left, the way the course turns', () => {
  const laps = level.signs.filter((s) => s.mount === 'gantry');
  assert.equal(laps.length, 4);
  for (const { roll, s } of laps) assert.ok(Math.cos(roll) < -0.85, `arrow at ${s} is off by ${roll}`);
});

test('distant scenery never swallows the line', () => {
  for (const id of [1, 2, 3]) {
    const course = COURSES[id], { track, line } = new Level(course, baked[id]);
    for (const [name, s, r, u, scale = 3] of course.vistas) {
      const at = track.place(Math.min(s, track.length), r, u).clone().addScaledVector(track.tangent(track.length), Math.max(0, s - track.length));
      const wide = girth(prefab(name).geometry);
      const near = Math.min(...[track.at(0), ...line].map((p) => Math.hypot(p.x - at.x, p.z - at.z)));
      assert.ok(near > wide * scale + 25, `course ${id}: ${name} at ${s} is ${near.toFixed(0)} m away and ${(wide * scale).toFixed(0)} m wide`);
    }
  }
});

function girth(geometry) {
  const p = geometry.attributes.position;
  let best = 0;
  for (let i = 0; i < p.count; i++) best = Math.max(best, Math.hypot(p.getX(i), p.getZ(i)));
  return best;
}

test('a redrawn course starts a fresh record and keeps the old one', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => (previous ? Object.defineProperty(globalThis, 'localStorage', previous) : delete globalThis.localStorage));
  let saved = JSON.stringify({ records: { 2: { best: 30, medal: 'gold', splits: [], ghost: [] } } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => saved, setItem: (_, v) => { saved = v; } } });
  const save = new Save(), { better, old } = save.submit(COURSES[2], 50, [], []);
  assert.equal(old, undefined);
  assert.equal(better, true);
  assert.equal(JSON.parse(saved).records[2].best, 30);
});
