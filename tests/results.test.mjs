import assert from 'node:assert/strict';
import test from 'node:test';
import { review, shareAt } from '../src/game/pace.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { medalsOf } from '../src/world/medals.js';
import { chartOf, headline, partText } from '../src/ui/results-logic.js';
import { readBakes } from '../tools/bakes.mjs';

const bakes = readBakes(), level = new Level(COURSES[1], bakes[1], { props: false });
level.course = { ...level.course, medals: medalsOf(bakes[1].time) };
const { medals } = level.course, count = level.gates.length, plain = (html) => html.replace(/<[^>]+>/g, '');
const even = Array.from({ length: count }, (_, i) => (i + 1) * 4), late = (from, by) => even.map((t, i) => (i >= from ? t + by : t));
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} is not ${b}`);

test('a run is held against the best one before it, part by part', () => {
  const { against, parts } = review(level, late(5, 1.32), { splits: even }, [5]);
  assert.equal(against, 'best');
  assert.equal(parts.length, count);
  near(parts[5].lost, 1.32, 'the part with the fall');
  assert.equal(parts[5].falls, 1);
  for (const [i, p] of parts.entries()) if (i !== 5) near(p.lost, 0, `part ${i}`);
  near(parts.reduce((sum, p) => sum + p.lost, 0), parts.at(-1).delta, 'the parts add up to the whole');
});

test('without a best run it is held against the next medal, to the hundredth', () => {
  for (const [time, goal] of [[medals.bronze + 5, 'bronze'], [medals.bronze - 1, 'silver'], [medals.gold - 0.1, 'author'], [medals.author - 1, 'author']]) {
    const splits = level.gates.map((g) => shareAt(1, g.s / level.track.length) * time), { against, parts } = review(level, [...splits.slice(0, -1), time], null);
    assert.equal(against, goal, `${time} s`);
    near(parts.at(-1).delta, time - medals[goal], 'the last gate says how much is missing to the medal');
  }
  // A record from before gate times were kept, or from another layout of the course.
  assert.notEqual(review(level, even, { splits: [] }).against, 'best');
});

test('the headline names what cost the most, and falls with it', () => {
  const said = (splits, falls) => plain(headline(review(level, splits, { splits: even }, falls)));
  assert.equal(said(late(5, 1.32), [5]), 'Most time lost before gate 6: +1.32 with a fall');
  assert.equal(said(late(2, 3), [2, 2]), 'Most time lost before gate 3: +3.00 with two falls');
  assert.equal(said(late(count - 1, 0.4), []), 'Most time lost before the finish: +0.40');
  assert.equal(said(late(3, -0.62), []), 'Most time won before gate 4: \u22120.62');
  assert.equal(said(late(3, 0.04), []), 'Level with your best run all the way');
});

test('a bar says when its gate was reached and what the part took', () => {
  const run = review(level, late(5, 1.32), { splits: even }, [5]);
  assert.equal(plain(partText(run, 5)), 'Gate 6 at 0:25.32. This part +1.32 with a fall');
  assert.equal(plain(partText(run, count - 1)), `The finish at 0:${(count * 4 + 1.32).toFixed(2)}. This part +0.00`);
});

test('the chart keeps small differences small and has room for the large ones', () => {
  const small = chartOf(review(level, late(4, 0.06), { splits: even })), large = chartOf(review(level, late(4, 4), { splits: even })), both = chartOf(review(level, even.map((t, i) => (i === 4 ? t - 1 : t)), { splits: even }));
  assert.ok(Math.max(...small.bars) <= 0.11 && small.worst === -1);
  assert.ok(Math.abs(large.bars[4] - 1) < 1e-9 && large.worst === 4 && large.zero === 0, 'nothing won, so the line is at the top');
  assert.ok(Math.abs(both.zero - 0.5) < 1e-6 && both.worst === 5, 'a second won and lost again, so it is in the middle');
  for (const chart of [small, large, both]) assert.ok(chart.zero >= 0 && chart.zero <= 1 && chart.bars.every((h) => h >= 0 && h <= 1));
});
