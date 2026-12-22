import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { onBeat } from '../src/race/Racer.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from '../tools/bakes.mjs';

const course = COURSES[7], from = performance.now(), level = new Level(course, readBakes()[7]), built = performance.now() - from;

test('the race server can build the bay quickly', () => assert.ok(built < 2500, `took ${built.toFixed(0)} ms`));

test('eight racers fit on the start court with nothing near them', () => {
  for (let slot = 0; slot < 8; slot++) {
    const p = level.gridAt(slot), hit = { point: new Vector3(), normal: new Vector3() };
    const floor = level.solids.raycast(p, new Vector3(0, -1, 0), 5, hit);
    assert.ok(floor && Math.abs(p.y - 1 - hit.point.y) < 0.25, `slot ${slot} stands ${floor ? (p.y - 1 - hit.point.y).toFixed(2) : 'nowhere'}`);
    p.y += 1.5;
    assert.equal(level.solids.nearest(p, 2.2), Infinity, `something is in the way of slot ${slot}`);
  }
});

test('lanterns take turns, hang in the open and can be seen from the line', () => {
  level.lanterns.forEach((l, i, all) => {
    if (i) assert.notEqual(l.side, all[i - 1].side, `two ${l.side} lanterns in a row at ${l.s}`);
    assert.ok(level.solids.nearest(l.home, 4) > 3.5, `lantern at ${l.s} is stuck in something`);
    if (l.s > 60) assert.equal(level.solids.blocked(level.flown(l.s - 45, new Vector3()), l.home, 4), false, `lantern at ${l.s} is hidden`);
  });
});

test('nobody who falls is seen under the water, and every beach can be stood on', () => {
  assert.ok(level.deathY > 1);
  const down = new Vector3(0, -1, 0), hit = { point: new Vector3(), normal: new Vector3() };
  let dry = 0;
  for (let s = 240; s < level.track.length; s += 6) for (const r of [-12, -6, 0, 6, 12]) {
    const p = level.track.place(s, r, 0, new Vector3()).setY(6), sand = level.solids.raycast(p, down, 8, hit);
    if (sand?.item.prefab.name.startsWith('shoal') && hit.point.y > 1.6) dry++;
  }
  assert.ok(dry > 200, `only ${dry} dry places under the line`);
});

test('blowholes are clear of rock where they throw you, and each one rests between breaths', () => {
  assert.ok(level.pads.length >= 6);
  for (const pad of level.pads) {
    assert.equal(level.solids.nearest(pad.position.clone().setY(9), 4), Infinity, `blowhole at ${pad.s} is walled in`);
    let on = 0;
    for (let t = 0; t < 60; t += 0.1) on += onBeat(pad.beat, t);
    assert.ok(on > 150 && on < 450);
  }
});

test('what you can ride stays over water the whole way', () => {
  const down = new Vector3(0, -1, 0), hit = { point: new Vector3(), normal: new Vector3() };
  for (const ride of level.rides) for (let s = ride.from; s < ride.to; s += 8) {
    const p = level.track.place(s, ride.r, ride.u, new Vector3());
    assert.equal(level.solids.nearest(p, 2.5), Infinity, `${ride.kind} runs into something at ${s}`);
    p.y = 12;
    assert.ok(!level.solids.raycast(p, down, 11.4, hit), `${ride.kind} runs aground at ${s} on ${hit.item?.prefab.name}`);
  }
});
