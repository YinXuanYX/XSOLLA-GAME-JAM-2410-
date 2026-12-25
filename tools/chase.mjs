// Flies random chases as far as you like, to check that what holds for each stretch holds for the lot.
// node tools/chase.mjs [--seeds 24] [--from 0] [--legs 40] [--minutes 12] [--jobs 12]. Other chases with another --from.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Pilot } from '../src/game/pilot.js';
import { Run } from '../src/game/run.js';
import { chaseOf } from '../src/world/chase/index.js';
import { COURSES } from '../src/world/courses.js';
import { readBakes } from './bakes.mjs';

const bakes = readBakes(), SKILLS = [['expert', 1], ['good', 0.7], ['casual', 0.4], ['beginner', 0.1]], _v = new Vector3();
// How far off its line anybody may be in the middle of a squall. tools/legs.mjs has flown every stretch from as far as this.
const MOST = { side: 12, high: 10, slow: 90 };

// With the storm, as a player meets it, and without, to see that every metre can be passed.
function chase({ seed, legs, minutes }) {
  const t0 = performance.now(), level = chaseOf(seed, bakes), built = performance.now() - t0, out = { seed, built, far: {}, side: 0, high: 0, slow: Infinity, crossings: 0, stuck: [], kept: 0 };
  const fly = (skill, limit, storm) => {
    const run = new Run(level), pilot = new Pilot(run, { skill, seed });
    let leg = 0, stuck = 0, far = 0;
    while (run.state !== 'over' && run.clock < limit && stuck < 40 && (storm || leg < legs)) {
      if (!storm) run.wall = -1e9;
      run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
      run.drain();
      if (run.s > far + 5) { far = run.s; stuck = 0; } else stuck += FLIGHT.STEP;
      if (run.s >= level.stretches[leg + 1].from && run.state === 'running') {
        leg++;
        const off = _v.subVectors(run.flight.position, level.track.at(run.s)), right = level.track.right(run.s);
        out.side = Math.max(out.side, Math.abs(off.dot(right)));
        out.high = Math.max(out.high, Math.abs(off.y));
        out.slow = Math.min(out.slow, run.flight.speed);
        out.kept = Math.max(out.kept, level.track.points.length);
        out.crossings++;
      }
    }
    return Object.assign(run, { leg });
  };
  for (const [name, skill] of SKILLS) { const run = fly(skill, minutes * 60, true); out.far[name] = [Math.round(run.farthest), run.falls, run.state, run.time]; }
  for (const skill of [0.7, 0.1]) {
    const run = fly(skill, legs * 60, false), s = level.stretches[level.legAt(run.s)];
    if (run.leg < legs) out.stuck.push(`skill ${skill} in ${COURSES[s.map].name} ${s.a}-${s.b} at ${Math.round(run.s - s.at + s.a)}, ${run.leg} stretches in`);
  }
  out.legs = level.stretches.slice(0, legs).map((l) => `${l.map}:${l.a}`).join(' ');
  out.long = level.stretches[legs].from;
  return out;
}

if (!isMainThread) parentPort.postMessage(workerData.map(chase));
else {
  const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? Number(process.argv[i + 1]) : fallback; };
  const seeds = arg('--seeds', 24), from = arg('--from', 0), legs = arg('--legs', 40), minutes = arg('--minutes', 12), jobs = arg('--jobs', 12), t0 = performance.now(), list = Array.from({ length: seeds }, (_, i) => ({ seed: ((from + i) * 2654435761 + 12345) % 32 ** 5, legs, minutes }));
  const parts = Array.from({ length: jobs }, (_, j) => list.filter((_, i) => i % jobs === j)).filter((p) => p.length);
  const all = (await Promise.all(parts.map((part) => new Promise((resolve, reject) => new Worker(fileURLToPath(import.meta.url), { workerData: part }).once('message', resolve).once('error', reject))))).flat();
  const mid = (values) => values.sort((a, b) => a - b)[values.length >> 1], worst = (key, pick) => pick(...all.map((c) => c[key])), stuck = all.flatMap((c) => c.stuck.map((where) => `  stuck: seed ${c.seed}, ${where}`));
  console.log(`${all.length} chases, ${new Set(all.map((c) => c.legs)).size} different, begun in ${Math.round(mid(all.map((c) => c.built)))} ms, never more than ${Math.round(worst('kept', Math.max) * 2)} m of line kept`);
  console.log(`flown for ${legs} stretches, about ${Math.round(mid(all.map((c) => c.long)) / 1000)} km, without the storm by a good and a clumsy bot: ${all.length * 2 - stuck.length} of ${all.length * 2}`);
  for (const line of stuck) console.log(line);
  const side = worst('side', Math.max), high = worst('high', Math.max), slow = worst('slow', Math.min), fine = side < MOST.side && high < MOST.high && slow > MOST.slow;
  console.log(`${all.reduce((n, c) => n + c.crossings, 0)} squalls: in the middle they were at most ${side.toFixed(1)} m to the side, ${high.toFixed(1)} m high or low, and never under ${slow.toFixed(0)} m/s, ${fine ? 'well within' : 'BEYOND'} what was proven`);
  console.log(`with the storm, for ${minutes} minutes at most:`);
  for (const [name] of SKILLS) { const far = all.map((c) => c.far[name][0]); console.log(`${name.padEnd(9)} median ${mid(far)} m, from ${Math.min(...far)} to ${Math.max(...far)}, ${Math.round(mid(all.map((c) => c.far[name][3])))} s, falls ${(all.reduce((n, c) => n + c.far[name][1], 0) / all.length).toFixed(2)}, still flying ${all.filter((c) => c.far[name][2] !== 'over').length} of ${all.length}`); }
  console.log(`${((performance.now() - t0) / 1000).toFixed(0)} s`);
  if (stuck.length || !fine) process.exitCode = 1;
}
