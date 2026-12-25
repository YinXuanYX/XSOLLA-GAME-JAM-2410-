// How the bot's time spreads over each course, so that a run can be told on its way which medal it is heading for.
// node tools/pace.mjs   writes src/world/pace.js: thousandths of the whole time at each 32nd of the way
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { FLIGHT } from '../src/core/constants.js';
import { Pilot } from '../src/game/pilot.js';
import { Run } from '../src/game/run.js';
import { Racer } from '../src/race/Racer.js';
import { COURSES, COURSE_LIST } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from './bakes.mjs';

const PARTS = 32, SEEDS = [1, 2, 3, 4, 5, 6];

// When a bot first came by each mark, or null for a run with a fall in it.
function fly(level, seed) {
  const run = level.course.race ? new Racer(level, { slot: seed % 8, solo: true }) : new Run(level), pilot = new Pilot(run, { skill: 1, seed }), marks = [0];
  run.begin?.();
  while (run.state !== 'finished') {
    if (run.time > 240 || run.falls) return null;
    run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    run.drain();
    while (marks.length < PARTS && run.s >= (marks.length / PARTS) * level.track.length) marks.push(run.time);
  }
  while (marks.length <= PARTS) marks.push(run.time);
  return marks.map((t) => t / run.time);
}

if (!isMainThread) {
  const { id, baked } = workerData, level = new Level(COURSES[id], baked), runs = SEEDS.map((seed) => fly(level, seed)).filter(Boolean);
  if (!runs.length) throw new Error(`no bot got home on map ${id} without a fall`);
  parentPort.postMessage({ id, runs: runs.length, marks: Array.from({ length: PARTS + 1 }, (_, i) => Math.round(runs.reduce((sum, r) => sum + r[i], 0) / runs.length * 1000)) });
} else {
  const bakes = readBakes(), ids = COURSE_LIST.filter((c) => !c.endless).map((c) => c.id), out = {};
  const work = async () => {
    for (let id; (id = ids.shift());) {
      const said = await new Promise((done, fail) => new Worker(fileURLToPath(import.meta.url), { workerData: { id, baked: bakes[id] } }).once('message', done).once('error', fail));
      out[id] = said.marks;
      console.log(`${id} ${COURSES[id].name}: ${said.runs} of ${SEEDS.length} runs, half way after ${said.marks[PARTS / 2] / 10}% of the time`);
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  const lines = Object.entries(out).map(([id, marks]) => `  ${id}: [${marks.join(', ')}],\n`).join('');
  writeFileSync(new URL('../src/world/pace.js', import.meta.url), `// Made by tools/pace.mjs. Run it again when a route has changed.\nexport default {\n${lines}};\n`);
}
