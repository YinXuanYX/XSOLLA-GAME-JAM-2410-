import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judge, levelOf } from '../server/referee.js';
import { Ghost, Recorder } from '../src/game/save.js';
import { COURSE_LIST } from '../src/world/courses.js';
import { flights, fly } from './flights.mjs';

const RATE = 12;
const flown = new Map(COURSE_LIST.map(({ id }) => [id, flights(id)]));
const good = async (id) => (await flown.get(id)).find((f) => f.skill === 0.7);   // the one to tamper with
const courseOf = async (id) => levelOf(id, (await flown.get(id))[0].seed);

const pointsOf = (ghost) => new Ghost(ghost).points;
const ghostOf = (points) => { const recorder = new Recorder(); points.forEach(([x, y, z], i) => recorder.sample(i / RATE + 1e-6, { x, y, z })); return recorder.data; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// The same way flown `by` times as fast, as the page would record it.
function faster({ value, splits, ghost, ...rest }, by) {
  const from = pointsOf(ghost), count = Math.floor((from.length - 1) / by) + 1;
  const points = Array.from({ length: count }, (_, i) => { const f = i * by, k = Math.floor(f); return mix(from[k], from[Math.min(k + 1, from.length - 1)], f - k); });
  return { ...rest, value: value / by, splits: splits.map((t) => t / by), ghost: ghostOf(points) };
}
// Points along a way at a fair speed, and the time they take.
function walk(way, speed = 60) {
  const points = [way[0]];
  for (let i = 1; i < way.length; i++) {
    const from = points.at(-1), length = Math.hypot(...way[i].map((v, k) => v - from[k])), n = Math.max(1, Math.round((length / speed) * RATE));
    for (let k = 1; k <= n; k++) points.push(mix(from, way[i], k / n));
  }
  return { points, value: (points.length - 0.4) / RATE };
}

for (const course of COURSE_LIST) test(`${course.name}: honest flights pass at every skill, falls and all`, async () => {
  const all = await flown.get(course.id), level = await courseOf(course.id);
  for (const flight of all) {
    if (!course.endless) assert.ok(flight.done, `the bot got home at ${flight.skill}`);
    assert.equal(judge(level, flight), null, `skill ${flight.skill}, ${flight.falls} falls, ${flight.value}`);
  }
  assert.ok(all.some((f) => f.falls > 2) && all.some((f) => !f.falls), 'some fell and some did not');
  assert.equal(new Set(all.map((f) => f.skill)).size, 4);
});

for (const course of COURSE_LIST) test(`${course.name}: every kind of tampering is caught`, async () => {
  const level = await courseOf(course.id), flight = await good(course.id), { value, splits, ghost } = flight, points = pointsOf(ghost), middle = Math.floor(points.length / 2);
  const caught = (claim, why, what) => assert.equal(judge(level, { value, splits, ghost, ...claim }), why, what);
  assert.equal(judge(level, flight), null);

  if (course.endless) caught({ value: value + 100 }, 'distance', 'a longer flight than was flown');
  else {
    caught({ value: value * 0.9, splits: splits.map((t) => t * 0.9) }, 'clock', 'a better time over the same ghost');
    caught({ value: value - 1 }, 'clock', 'a second taken off');
    const short = points.toSpliced(middle, 12);
    caught({ value: value - 1, splits: splits.map((t) => Math.min(t, value - 1)), ghost: ghostOf(short) }, 'jump', 'a second cut out of the ghost as well');
    caught({ splits: splits.slice(1) }, 'splits', 'a gate time missing');
    caught({ splits: [...splits.slice(0, -1), value - 2] }, 'splits', 'the last gate time is not the result');
  }
  assert.equal(judge(level, faster(flight, 1.6)), course.clash ? 'jump' : 'speed', 'a clock that ran slow');
  caught({ ghost: ghostOf(points.toSpliced(middle, 8)) }, course.endless ? 'jump' : 'clock', 'points dropped');
  caught({ ghost: ghostOf(points.map((p, i) => (i < middle ? p : [p[0], p[1] + 45, p[2]]))) }, 'jump', 'a teleport');
  caught({ ghost: ghostOf(points.map((p) => [p[0], p[1], p[2] - 30])) }, 'start', 'a flight from somewhere else');
  caught({ ghost: [] }, 'start', 'no ghost at all');

  // A teleport dressed up as a fall, to a gate that was never reached.
  const gate = level.gates[4], home = level.flown(gate.s + 4).toArray(), early = points.findIndex((p) => Math.abs(p[2] - level.gates[1].position.z) < 15);
  caught({ ghost: ghostOf([...points.slice(0, early), home, home, home, ...points.slice(early + 3)]) }, 'jump', 'a fall that goes forward');

  for (const { id } of COURSE_LIST) if (id !== course.id) assert.ok(judge(level, await good(id)), `the ghost of course ${id} passed`);
});

test('the clash on Atlantis throws a racer once, and only once its wave is there', async () => {
  const level = await levelOf(10), flight = await good(10), points = pointsOf(flight.ghost);
  const far = (i) => Math.hypot(...points[i].map((v, k) => v - points[i - 1][k])), thrown = points.findIndex((p, i) => i && far(i) > 20);
  assert.ok(far(thrown) > 30, 'the ghost holds the throw');
  for (const at of [thrown - 60, thrown - 12, thrown + 30, thrown + 60]) {
    const again = points.map((p, i) => (i < at ? p : [p[0], p[1] + 45, p[2]]));
    assert.equal(judge(level, { ...flight, ghost: ghostOf(again) }), 'jump', `45 m at point ${at}, the wave came at ${thrown}`);
  }
});

test('a way that leaves out the tower does not count, however fast it is', async () => {
  const level = await levelOf(2), way = [level.spawn.toArray(), ...level.gates.slice(0, 2).map((g) => g.position.toArray()), ...level.gates.slice(8).map((g) => g.position.toArray())];
  const { points, value } = walk(way);
  assert.equal(judge(level, { value, splits: level.gates.map(() => value), ghost: ghostOf(points) }), 'gates');
});

test('a flight that turns back before the last gate, or stops short of the line, is not finished', async () => {
  for (const course of COURSE_LIST.filter((c) => !c.endless)) {
    const level = await levelOf(course.id), way = [level.spawn.toArray()];
    for (let s = 20; s < level.gates.at(-2).s - 80; s += 20) way.push(level.flown(s).toArray());
    const { points, value } = walk([...way, ...way.slice(-8).reverse()]);
    assert.equal(judge(level, { value, splits: level.gates.map(() => value), ghost: ghostOf(points) }), 'gates', course.name);
    const flight = await good(course.id), short = pointsOf(flight.ghost).slice(0, -12);
    assert.equal(judge(level, { value: flight.value - 1, splits: flight.splits.map((t) => Math.min(t, flight.value - 1)), ghost: ghostOf(short) }), 'gates', `${course.name}, a second before the line`);
  }
});

test('a chase is judged a hundred times as fast as it was flown, and its course is only built as far as that went', async () => {
  const level = await levelOf(4, 4711), flight = [1, 0.7, 0.4].map((skill) => fly(level, { skill, seed: 1 })).sort((a, b) => b.ghost.length - a.ghost.length)[0], fresh = await levelOf(4, 4711);
  assert.ok(flight.ghost.length / 3 > 2400, `${flight.ghost.length / 3} points`);
  assert.ok(fresh.stretches.length < 8);
  const took = Array.from({ length: 5 }, () => { const start = performance.now(); assert.equal(judge(fresh, flight), null); return performance.now() - start; });
  assert.ok(Math.min(...took) < (flight.ghost.length / 3 / RATE) * 10, `took ${Math.min(...took).toFixed(1)} ms`);
  assert.ok(fresh.stretches.length < flight.value / 800 + 8 && fresh.track.points.length < 4500, 'and no more than a few stretches of it are kept');
});
