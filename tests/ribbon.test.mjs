import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSE_LIST } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { Ribbon, ribbonLine } from '../src/world/ribbon.js';
import { readBakes } from '../tools/bakes.mjs';

const bakes = readBakes();

for (const course of COURSE_LIST.filter((c) => c.ribbon)) {
  const level = new Level(course, bakes[course.id]), { track } = level, line = ribbonLine(level), shown = ({ s }) => course.ribbon.spans.some(([from, to]) => s >= from && s <= to);
  const run = (s, state = 'running') => ({ s, state }), drawn = (ribbon) => { const { start, count } = ribbon.mesh.geometry.drawRange; return [(start / 6) * 5, ((start + count) / 6) * 5]; };

  test(`the band of light on ${course.name} leads through every ring on its way`, () => {
    for (const g of level.gates.filter((g) => shown(g))) {
      const off = Math.min(...[g, ...g.also].map(({ position, radius }) => Math.min(...line.map(({ at }) => at.distanceTo(position))) - radius));
      assert.ok(off < -4, `it passes the ring at ${g.s.toFixed(0)} by ${off.toFixed(1)} m`);
    }
  });

  test(`the band of light on ${course.name} never jumps, and nothing hides it but what hides the way itself`, () => {
    let buried = 0, all = 0;
    line.forEach(({ s, at, leg }, i) => {
      if (i && leg === line[i - 1].leg) assert.ok(at.distanceTo(line[i - 1].at) < 9, `it jumps ${at.distanceTo(line[i - 1].at).toFixed(1)} m at ${s}`);
      if (s < 40 || s > track.length - 20 || !shown({ s })) return;
      all++; buried += level.solids.nearest(at, 1.6) !== Infinity;
    });
    assert.ok(buried < all * 0.01, `${buried} of ${all} places on it are inside of something`);
  });

  test(`the band of light on ${course.name} runs ahead of whoever flies, up to a leap and never past it`, () => {
    const ribbon = new Ribbon(level), wake = (s, state, on = true) => { for (let i = 0; i < 90; i++) ribbon.update(1 / 60, run(s, state), on); return ribbon.mesh.visible; };
    // The first frames of a map come before anybody has said whether somebody flies.
    ribbon.update(1 / 60, run(0), undefined);
    const [from] = course.ribbon.spans[0], s = from + 60;
    assert.equal(wake(s), true);
    const [a, b] = drawn(ribbon);
    assert.ok(a <= s && a > s - 6 && b >= s + 200 && b < s + 260, `at ${s.toFixed(0)} it is drawn from ${a} to ${b}`);
    for (const leap of track.leaps) { wake(leap.s - 60); assert.ok(drawn(ribbon)[1] < leap.s + 6, 'it shows the way in a place nobody can get to yet'); }
    assert.equal(wake(s, 'running', false), false, 'nobody flies');
    assert.equal(wake(s, 'finished'), false);
  });

  test(`the colours of the band on ${course.name} stand out from each other`, () => {
    const bright = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b, [x, y] = [course.ribbon.ink, course.ribbon.band].map(bright).sort((p, q) => q - p);
    assert.ok((x + 0.05) / (y + 0.05) > 4.5);
  });
}
