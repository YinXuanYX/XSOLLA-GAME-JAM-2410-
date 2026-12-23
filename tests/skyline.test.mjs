import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Vector3 } from 'three';
import course, { EXPRESS } from '../src/world/maps/skyline/course.js';
import { Racer } from '../src/race/Racer.js';
import { Level } from '../src/world/level.js';

const baked = JSON.parse(readFileSync(new URL('../src/world/maps/skyline/baked.json', import.meta.url), 'utf8'));
const level = new Level(course, baked), { track, solids } = level;

test('the course is the promised length and red and blue take turns', () => {
  assert.ok(track.length > 3000 && track.length < 3410, `${track.length} m`);
  level.lanterns.forEach((l, i, all) => i && assert.notEqual(l.side, all[i - 1].side, `two ${l.side} lanterns at ${l.s} m`));
});

test('eight racers stand on a flat, empty roof', () => {
  const hit = { point: new Vector3(), normal: new Vector3() }, heights = [];
  for (let slot = 0; slot < 8; slot++) {
    const p = level.gridAt(slot);
    assert.equal(solids.nearest(p, 1.5), Infinity, `slot ${slot} touches something`);
    assert.ok(solids.raycast(p, new Vector3(0, -1, 0), 8, hit), `nothing under slot ${slot}`);
    heights.push(hit.point.y);
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) < 0.01);
});

test('every ring hangs in open air and off the safe line', () => {
  for (const pad of level.pads) {
    assert.ok(solids.nearest(pad.position, pad.radius) >= pad.radius, `ring at ${pad.s} touches a wall`);
    if (pad.beat) continue;
    const near = Math.min(...level.line.map((p) => p.distanceTo(pad.position)));
    assert.ok(near > pad.radius, `the safe line goes through the ring at ${pad.s}, ${near.toFixed(1)} m from its middle`);
  }
});

test('rides leave before the next one enters and never touch a wall', () => {
  const p = new Vector3();
  for (const { from, to, r, u, speed, every, kind } of level.rides) {
    assert.ok(every * speed > to - from, `${kind} at ${from} jumps back while someone may be hooked`);
    for (let s = from; s <= to; s += 6) assert.ok(solids.nearest(track.place(s, r, u, p), 2.5) === Infinity, `${kind} hits a wall at ${s}`);
  }
});

test('the night express comes once, fills the last straight while the field arrives, and is gone', () => {
  const run = new Racer(level), hooks = (time) => { run.time = time; run.carry(); return run.rides.filter((r) => r.plan.kind === 'express' && !r.out).map((r) => r.s); };
  const { from, to, first, hooks: n, gap, speed } = EXPRESS, last = first + ((n - 1) * gap) / speed;
  assert.deepEqual(hooks(first - 1), []);
  assert.deepEqual(hooks(last + (to - from) / speed + 1), []);
  assert.deepEqual(hooks(first + 200), []);
  // Wherever you are on the straight, a hook hangs within reach ahead or is about to overtake you.
  for (let t = first + (to - from) / speed; t < last; t += 0.37) {
    const s = hooks(t).sort((a, b) => a - b);
    assert.ok(s.length >= 3, `${s.length} hooks at ${t.toFixed(1)} s`);
    s.forEach((v, i) => i && assert.ok(Math.abs(v - s[i - 1] - gap) < 0.5));
  }
});

test('relics keep clear of gates and walls, and the podium has room', () => {
  for (const { s, position } of level.relics) {
    for (const g of level.gates) assert.ok(Math.abs(g.s - s) >= 25, `relics at ${s} sit on the gate at ${g.s}`);
    assert.equal(solids.nearest(position, 4), Infinity, `relic at ${s} is in a wall`);
  }
  const forward = track.tangent(track.length, new Vector3()).setY(0).normalize(), stage = track.place(track.length, 0, 3).clone().addScaledVector(forward, 46);
  assert.equal(solids.nearest(stage, 14), Infinity, 'something stands where the podium appears');
});
