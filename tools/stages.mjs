// Where a map is hard and where it is dull: time, falls and what happened in each stage, for four skill levels.
// node tools/stages.mjs [--runs 12] [--json] [--bare]
import { FLIGHT } from '../src/core/constants.js';
import { Pilot } from '../src/game/pilot.js';
import { Racer } from '../src/race/Racer.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { S } from '../src/world/maps/hourfall/route.js';
import { readBakes } from './bakes.mjs';

const args = process.argv.slice(2), runs = args.includes('--runs') ? Number(args[args.indexOf('--runs') + 1]) : 12;
const STAGES = [['Along', 0], ['Around', S.orrery - 70], ['Up', S.door], ['Over', S.over], ['Down', S.under], ['Home', S.face]];
const level = new Level(COURSES[12], readBakes()[12], { props: !args.includes('--bare') }), out = {};
for (const [name, skill] of [['expert', 1], ['good', 0.7], ['casual', 0.4], ['beginner', 0.1]]) {
  const rows = STAGES.map(([stage]) => ({ stage, time: 0, falls: 0, bats: 0, clean: 0, perfect: 0, snapped: 0, early: 0, rings: 0, dial: 0, bell: 0, hooks: 0, missed: 0 })), totals = [];
  for (let i = 0; i < runs; i++) {
    const run = new Racer(level, { slot: i % 8 }), pilot = new Pilot(run, { skill, seed: i * 97 + 5 });
    for (let k = 0; k < 120; k++) run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    run.begin();
    while (run.time < 240 && run.state !== 'finished') {
      run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
      const row = rows[STAGES.findLastIndex(([, s]) => run.farthest >= s)];
      row.time += FLIGHT.STEP / runs;
      for (const e of run.drain()) {
        if (e.type === 'die') row.falls += 1 / runs;
        if (e.type === 'bat') row.bats += 1 / runs;
        if (e.type === 'fling') row[e.kind] += 1 / runs;
        if (e.type === 'pad') row.rings += 1 / runs;
        if (e.type === 'shortcut') row.dial += 1 / runs;
        if (e.type === 'surf') row.bell += 1 / runs;
        if (e.type === 'hook') row.hooks += 1 / runs;
        if (e.type === 'gate' && !e.hit) row.missed += 1 / runs;
      }
    }
    totals.push(run.state === 'finished' ? run.time : Infinity);
  }
  totals.sort((a, b) => a - b);
  out[name] = { best: totals[0], median: totals[runs >> 1], worst: totals.at(-1), rows };
}
if (args.includes('--json')) console.log(JSON.stringify(out));
else for (const [name, { best, median, worst, rows }] of Object.entries(out)) {
  console.log(`\n${name}: median ${median.toFixed(1)} s, best ${best.toFixed(1)}, worst ${worst.toFixed(1)}`);
  for (const r of rows) console.log(`  ${r.stage.padEnd(7)} ${r.time.toFixed(1).padStart(5)} s  falls ${r.falls.toFixed(2)}  hooks ${r.hooks.toFixed(1).padStart(4)}  rings missed ${r.missed.toFixed(1)}${['perfect', 'clean', 'early', 'snapped', 'rings', 'dial', 'bell', 'bats'].filter((k) => r[k]).map((k) => `  ${k} ${r[k].toFixed(1)}`).join('')}`);
}
