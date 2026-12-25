import assert from 'node:assert/strict';
import test from 'node:test';
import { FLIGHT } from '../src/core/constants.js';
import { Guide, Pace, shareAt } from '../src/game/pace.js';
import { Pilot } from '../src/game/pilot.js';
import { Run } from '../src/game/run.js';
import { Ghost, Recorder, medalFor } from '../src/game/save.js';
import { COURSES, COURSE_LIST } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { medalsOf } from '../src/world/medals.js';
import { readBakes } from '../tools/bakes.mjs';
import shares from '../src/world/pace.js';

const bakes = readBakes(), level = new Level(COURSES[1], bakes[1]);
level.course = { ...level.course, medals: medalsOf(bakes[1].time) };

// A bot's run, with where it was at every step.
function fly(skill = 1, seed = 3) {
  const run = new Run(level), pilot = new Pilot(run, { skill, seed }), recorder = new Recorder(), steps = [];
  while (run.state !== 'finished' && run.time < 200) {
    run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    run.drain();
    if (run.state === 'running') { recorder.sample(run.time, run.flight.position); steps.push({ s: run.s, time: run.time, state: run.state }); }
  }
  return { steps, time: run.time, falls: run.falls, ghost: new Ghost(recorder.data) };
}
const best = fly();

test('every course with a clock has a table that only ever rises', () => {
  for (const { id, endless, name } of COURSE_LIST) {
    if (endless) { assert.equal(shares[id], undefined); continue; }
    assert.ok(shares[id], name);
    assert.equal(shares[id].at(-1), 1000);
    assert.ok(shares[id].every((v, i, all) => !i || v > all[i - 1]), name);
  }
  assert.equal(shareAt(1, -1), 0);
  assert.equal(shareAt(1, 2), 1);
});

test('a run is found again in its ghost, by time and by place', () => {
  const pace = new Pace(best.ghost, level.track, best.time, level.gates.at(-1).s);
  for (const { s, time } of best.steps.filter((_, i) => i % 40 === 0)) {
    const at = pace.at(time);
    if (at !== null) assert.ok(Math.abs(at - s) < 2.5, `${at} is not ${s} at ${time}`);
    assert.ok(Math.abs(pace.when(s) - time) < 0.06, `${pace.when(s)} is not ${time} at ${s}`);
  }
  assert.equal(pace.at(best.time + 1), null);
  assert.equal(pace.when(level.track.length + 50), best.time);
  assert.equal(pace.when(0), 0);
});

test('the same run again is level with itself all the way', () => {
  const guide = new Guide(level, { best: best.time }, best.ghost);
  for (const step of best.steps) { const { gap, medal } = guide.read(step, 'best'); assert.equal(medal, null); if (gap !== null) assert.ok(Math.abs(gap) < 0.06, `${gap} at ${step.s}`); }
});

test('two seconds late is two seconds behind, wherever you are', () => {
  const guide = new Guide(level, { best: best.time }, best.ghost);
  for (const { s, time } of best.steps.filter(({ s }) => s > 300)) assert.ok(Math.abs(guide.read({ s, time: time + 2, state: 'running' }, 'best').gap - 2) < 0.06);
});

test('a first run hears which medal it is good for, and no numbers', () => {
  for (const [skill, seed] of [[1, 2], [0.7, 4], [0.4, 9]]) {
    const run = fly(skill, seed), guide = new Guide(level, null, null);
    const said = run.steps.map((step) => ({ ...guide.read(step, 'best'), step }));
    assert.ok(said.every(({ gap, ghost }) => gap === null && ghost === null));
    assert.ok(said.filter(({ step }) => step.s < level.track.length * 0.05).every(({ medal }) => medal === null), 'too early to tell');
    const end = said.at(-1).medal ?? 'none';
    assert.equal(end, medalFor(level.course, run.time), `${run.time} s with ${run.falls} falls`);
  }
});

test('the medal does not flicker on the edge between two', () => {
  const guide = new Guide(level, null, null), { gold } = level.course.medals, seen = [];
  // On the line for gold, half a tenth over and under it by turns.
  for (let i = 40; i < 400; i++) {
    const part = i / 400, time = shareAt(1, part) * gold + (i % 2 ? 0.05 : -0.05) * part;
    seen.push(guide.read({ s: part * level.track.length, time, state: 'running' }, 'best').medal);
  }
  assert.ok(seen.filter((m, i) => i && m !== seen[i - 1]).length <= 1, 'it changes at most once');
});

test('the next medal can be the goal, with the time to it', () => {
  const { medals } = level.course, silver = { best: medals.silver - 0.1 }, half = { s: level.track.length / 2, time: 20, state: 'running' };
  const guide = new Guide(level, silver, best.ghost), now = guide.read(half, 'medal');
  assert.equal(now.medal, 'gold');
  assert.ok(Math.abs(now.gap - (20 - shareAt(1, 0.5) * medals.gold)) < 1e-9);
  assert.equal(new Guide(level, null, null).read(half, 'medal').medal, 'bronze');
  assert.equal(new Guide(level, { best: 1 }, null).read(half, 'medal').medal, 'author', 'whoever has them all is held against the best one');
});

test('nothing is said before the clock runs or when it is turned off', () => {
  const guide = new Guide(level, { best: best.time }, best.ghost);
  assert.equal(guide.read({ s: 900, time: 0, state: 'ready' }, 'best').gap, null);
  const off = guide.read({ s: 900, time: 12, state: 'running' }, 'off');
  assert.ok(off.gap === null && off.medal === null && off.along > 0 && off.ghost > 0, 'the course bar stays');
});
