import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { COURSES, COURSE_LIST } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { grownAt } from '../src/world/waymarks/index.js';
import { readBakes } from '../tools/bakes.mjs';

const baked = readBakes(), up = new Vector3(0, 1, 0);

for (const { id, name } of COURSE_LIST.filter((c) => c.id !== 2 && !c.endless)) {   // a chase has the signs of the maps it is cut from
  const level = new Level(COURSES[id], baked[id]), arrows = level.waymarks.filter((w) => w.name.endsWith('_arrow')), long = level.track.length;
  const line = (s) => level.flown(Math.max(0, Math.min(long, s)), new Vector3());

  test(`${name} has regular signs within the marked stretch`, () => {
    const end = level.course.waymarksUntil ?? long;
    assert.ok(arrows.every(a => a.s <= end));
    // A rope that whirls you round and rings strung down a fall lead you by themselves.
    const led = [...level.lanterns.filter((l) => l.swing).map((l) => l.to), ...level.pads.filter((p) => p.dive).map((p) => p.s)];
    const stops = [0, ...arrows.map((a) => a.s), ...led, end].sort((a, b) => a - b), [from, to] = level.course.walled ?? [0, 0];
    const widest = Math.max(...stops.slice(1).map((s, i) => s - stops[i] - Math.max(0, Math.min(s, to) - Math.max(stops[i], from))));
    assert.ok(widest < (level.endless ? 1300 : 640), `${widest.toFixed(0)} m without a sign`);
  });

  test(`${name} only shows the signs of the stretch you are on`, () => {
    for (let s = 0; s < long; s += 25) for (const a of arrows) {
      const there = grownAt(level, a, s), ahead = a.s - s;
      if (level.sight === Infinity) assert.equal(there, 1);
      else if (ahead < -40 || ahead > level.sight || level.track.leaps.some((l) => l.s > s && l.s < a.s)) assert.equal(there, 0, `at ${s} the sign at ${a.s} points somewhere else`);
      // From where a sign is made to be read, all of it is there.
      else if (ahead >= 0 && ahead <= 150) assert.equal(there, 1, `at ${s} the sign at ${a.s} is not there yet`);
    }
  });

  test(`every sign on ${name} can be read on the way in and points where the course goes`, () => {
    for (const { s, position, yaw, roll } of arrows) {
      const gate = level.gates.find((g) => Math.abs(g.s - 25 - s) < 2), right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      let seen = 0;
      for (const back of [150, 120, 90, 60]) {
        const eye = line(s - back).add(new Vector3(0, 1.4, 0));
        if (level.solids.blocked(eye, position, 26)) continue;
        seen++;
        const look = position.clone().sub(eye).normalize(), goal = (gate ? gate.position.clone() : line(s + 115)).sub(eye), off = goal.addScaledVector(look, -goal.dot(look));
        const turn = Math.atan2(off.dot(up), off.dot(right)) - roll, wrong = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * 57.3;
        assert.ok(wrong < 50, `the sign at ${s} is ${wrong.toFixed(0)} degrees off from ${back} m`);
      }
      assert.ok(seen >= 2, `the sign at ${s} is hidden`);
    }
  });

  test(`no sign on ${name} stands in the way of the line, a lantern or a ring`, () => {
    const spots = [...Array.from({ length: Math.floor(long / 6) }, (_, i) => ({ p: line(i * 6), room: 7, what: `the line at ${i * 6}` })), ...level.lanterns.map((l) => ({ p: l.home, room: 5, what: `the lantern at ${l.s}` })), ...level.gates.map((g) => ({ p: g.position, room: g.radius, what: `the ring at ${g.s}` }))];
    for (const { name: piece, item, s } of level.waymarks) for (const { p, room, what } of spots) {
      if (p.distanceTo(item.sphere.center) > item.sphere.radius + room) continue;
      const hit = item.prefab.bvh.closestPointToPoint(p.clone().applyMatrix4(item.inverse));
      assert.ok(hit.distance * item.scale > room, `${piece} at ${s} is ${(hit.distance * item.scale).toFixed(1)} m from ${what}`);
    }
  });
}
