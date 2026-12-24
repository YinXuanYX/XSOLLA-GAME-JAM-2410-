// Draws random chases and flies them whole, to check that what holds for each stretch holds for the lot.
// node tools/chase.mjs [--seeds 200] [--jobs 12]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { FLIGHT } from '../src/core/constants.js';
import { Pilot } from '../src/game/pilot.js';
import { Run } from '../src/game/run.js';
import book from '../src/world/chase/legs.js';
import { Chase } from '../src/world/chase/Chase.js';
import { draw } from '../src/world/chase/plan.js';
import { COURSES } from '../src/world/courses.js';
import { readBakes } from './bakes.mjs';

const bakes = readBakes();

// With the storm, as a player meets it, and without, to see that every metre can be passed.
function chase(seed) {
  const t0 = performance.now(), legs = draw(seed, book, bakes), level = new Chase(legs, book, bakes, { seed }), built = performance.now() - t0, out = { seed, built, legs: legs.map((l) => `${l.map}:${l.a}`).join(' '), long: level.track.length, far: {} };
  for (const [name, skill] of [['expert', 1], ['good', 0.7], ['casual', 0.4], ['beginner', 0.1]]) {
    const run = new Run(level), pilot = new Pilot(run, { skill, seed });
    while (run.state !== 'over' && run.state !== 'finished' && run.clock < 600) { run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP)); run.drain(); }
    out.far[name] = [Math.round(run.farthest), run.falls, run.state];
  }
  level.endless = false;
  const run = new Run(level), pilot = new Pilot(run, { skill: 0.7, seed });
  let stuck = 0, far = 0;
  while (run.state !== 'finished' && run.clock < 900 && stuck < 40) { run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP)); run.drain(); if (run.s > far + 5) { far = run.s; stuck = 0; } else stuck += FLIGHT.STEP; }
  out.through = run.state === 'finished';
  out.falls = run.falls;
  out.stuck = through(level, run);
  return out;
}
const through = (level, run) => { if (run.state === 'finished') return null; const s = level.stretches[level.legAt(run.s)]; return `${COURSES[s.map].name} ${s.a}-${s.b} at ${Math.round(run.s - s.at + s.a)}`; };

if (!isMainThread) parentPort.postMessage(workerData.map(chase));
else {
  const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? Number(process.argv[i + 1]) : fallback; };
  const seeds = arg('--seeds', 48), jobs = arg('--jobs', 12), t0 = performance.now(), list = Array.from({ length: seeds }, (_, i) => (i * 2654435761 + 12345) % 32 ** 5);
  const parts = Array.from({ length: jobs }, (_, j) => list.filter((_, i) => i % jobs === j)).filter((p) => p.length);
  const all = (await Promise.all(parts.map((part) => new Promise((resolve, reject) => new Worker(fileURLToPath(import.meta.url), { workerData: part }).once('message', resolve).once('error', reject))))).flat();
  const mid = (values) => values.sort((a, b) => a - b)[values.length >> 1];
  console.log(`${all.length} chases, ${new Set(all.map((c) => c.legs)).size} different, ${Math.round(mid(all.map((c) => c.long)))} m long, planned in ${Math.round(mid(all.map((c) => c.built)))} ms`);
  console.log(`flown to the very end without the storm: ${all.filter((c) => c.through).length} of ${all.length}, ${(all.reduce((n, c) => n + c.falls, 0) / all.length).toFixed(2)} falls each`);
  for (const c of all) if (c.stuck) console.log(`  stuck: seed ${c.seed}, ${c.stuck}`);
  for (const name of ['expert', 'good', 'casual', 'beginner']) { const far = all.map((c) => c.far[name][0]); console.log(`${name.padEnd(9)} median ${mid(far)} m, from ${Math.min(...far)} to ${Math.max(...far)}, falls ${(all.reduce((n, c) => n + c.far[name][1], 0) / all.length).toFixed(2)}, reached the end ${all.filter((c) => c.far[name][2] === 'finished').length}`); }
  console.log(`${((performance.now() - t0) / 1000).toFixed(0)} s`);
}
