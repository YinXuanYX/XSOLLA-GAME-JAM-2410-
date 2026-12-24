// Flies every course with bots of different skill, one worker per course, and reports where they fail.
// node tools/pilot.mjs [courseId...] [--runs 10] [--bake]
// --bake first records a clean line through an empty course, then builds the level around it.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { FLIGHT } from '../src/core/constants.js';
import { Run } from '../src/game/run.js';
import { Racer } from '../src/race/Racer.js';
import { Pilot } from '../src/game/pilot.js';
import { chaseOf } from '../src/world/chase/index.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes, writeBake } from './bakes.mjs';

const SKILLS = [['expert', 1], ['good', 0.7], ['casual', 0.4], ['beginner', 0.1]];

// `race` flies by race rules, so a map's pads and rides are tested too.
export function fly(level, options, { limit = level.track.length > 5000 ? 240 : 150, race = Boolean(level.course.race) } = {}) {
  const run = race ? new Racer(level, { slot: options.seed % 8 }) : new Run(level), pilot = new Pilot(run, options);
  const line = [], deaths = [], crashes = [], missed = [];
  let gatesHit = 0, syncs = 0, last = null, burst = 0, near = 0, motes = 0;
  if (level.endless) limit = 420;
  if (race) {
    for (let i = 0; i < 120; i++) run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    run.begin();
  }
  while (run.time < limit && run.clock < limit + 5 && run.state !== 'finished' && run.state !== 'over') {
    run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    const p = run.flight.position;
    if (!last || last.distanceTo(p) > 7) { last = p.clone(); line.push(p.toArray().map((v) => Number(v.toFixed(1)))); }
    for (const e of run.drain()) {
      if (e.type === 'die') deaths.push(`${e.cause}@${run.s}`);
      else if (e.type === 'crash') crashes.push(`hit@${run.s}`);
      else if (e.type === 'gate') e.hit ? gatesHit++ : missed.push(`miss@${e.gate.s}`);
      else if (e.type === 'hook' && e.sync) syncs++;
      else if (e.type === 'burst') burst++;
      else if (e.type === 'near') near++;
      else if (e.type === 'mote') motes++;
    }
  }
  return { line, deaths, crashes, missed, gatesHit, syncs, burst, near, motes, top: run.topSpeed, time: run.time, done: run.state === 'finished', distance: run.farthest };
}

function cleanLine(course, baked, props) {
  const level = new Level(course, baked, { props });
  // Where vents and the like throw you along the line, the line is what they make of it.
  const tries = [1, 2, 3, 4].map((seed) => fly(level, { skill: 1, seed }, { race: Boolean(course.bakedByRace) }));
  tries.sort((a, b) => a.deaths.length - b.deaths.length || b.done - a.done || a.crashes.length - b.crashes.length || b.gatesHit - a.gatesHit || a.time - b.time);
  const { time, line } = tries[0];
  return { time: Number(time.toFixed(2)), line };
}

function work({ id, runs, bake, baked }) {
  const course = COURSES[id], bakes = course.endless && readBakes();
  if (bake && !bakes) {
    baked = cleanLine(course, null, false);
    baked = cleanLine(course, baked, true);
  }
  const t0 = performance.now(), level = bakes ? chaseOf(0, bakes) : new Level(course, baked);
  const lines = [`\n${id} ${course.name}: ${level.track.length.toFixed(0)} m, ${level.lanterns.length} lanterns, ${level.gates.length} gates, ${level.motes.length} motes, ${level.placements.length} props, built in ${(performance.now() - t0).toFixed(0)} ms`];
  const summary = {};
  for (const [label, skill] of SKILLS) {
    const n = level.endless ? Math.ceil(runs / 3) : runs;
    // Every chase is flown on a course of its own.
    const results = Array.from({ length: n }, (_, i) => fly(bakes ? chaseOf(i * 7919 + 1, bakes) : level, { skill, seed: i * 97 + 5 }));
    const mean = (f) => results.reduce((s, r) => s + f(r), 0) / n;
    const spots = {};
    for (const e of results.flatMap((r) => [...r.deaths, ...r.crashes, ...r.missed])) {
      const [kind, s] = e.split('@'), key = `${kind}@${Math.round(s / 30) * 30}`;
      spots[key] = (spots[key] ?? 0) + 1;
    }
    summary[label] = { finished: results.filter((r) => r.done).length / n, falls: mean((r) => r.deaths.length), time: mean((r) => r.time), distance: mean((r) => r.distance) };
    lines.push(`  ${label.padEnd(8)} done ${results.filter((r) => r.done).length}/${n} time ${mean((r) => r.time).toFixed(1)} (best ${Math.min(...results.map((r) => r.time)).toFixed(1)}) falls ${mean((r) => r.deaths.length).toFixed(2)} gates ${mean((r) => r.gatesHit).toFixed(1)}/${level.gates.length} sync ${mean((r) => r.syncs).toFixed(0)} near ${mean((r) => r.near).toFixed(1)} motes ${mean((r) => r.motes).toFixed(0)} burst ${mean((r) => r.burst).toFixed(1)} top ${mean((r) => r.top).toFixed(0)} dist ${mean((r) => r.distance).toFixed(0)}  ${Object.entries(spots).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}x${v}`).join(' ')}`);
  }
  return { id, text: lines.join('\n'), baked, summary };
}

if (!isMainThread) parentPort.postMessage(work(workerData));

export async function flyAll({ ids = Object.keys(COURSES).map(Number), runs = 10, bake = false } = {}) {
  const baked = readBakes();
  const results = await Promise.all(ids.map((id) => new Promise((resolve, reject) => {
    new Worker(fileURLToPath(import.meta.url), { workerData: { id, runs, bake, baked: baked[id] ?? null } }).once('message', resolve).once('error', reject);
  })));
  if (bake) for (const r of results) if (!COURSES[r.id].endless) writeBake(r.id, r.baked);
  return results;
}

if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf('--runs');
  const ids = args.filter((a, i) => COURSES[a] && i !== at + 1).map(Number);
  const results = await flyAll({ ids: ids.length ? ids : undefined, runs: at >= 0 ? Number(args[at + 1]) : 10, bake: args.includes('--bake') });
  console.log(results.map((r) => r.text).join('\n'));
}
