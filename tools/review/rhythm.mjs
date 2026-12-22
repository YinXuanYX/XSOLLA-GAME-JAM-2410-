// What a good player does in every window of a run. node tools/review/rhythm.mjs 5 [--every 5]
import { Vector3 } from 'three';
import { DT, flyTo, levelOf, start } from './kit.mjs';
const args = process.argv.slice(2), i5 = args.indexOf('--every'), EVERY = i5 > 0 ? Number(args[i5 + 1]) : 5;
for (const id of args.filter((a, i) => i !== i5 && (i5 < 0 || i !== i5 + 1)).map(Number)) {
  const level = levelOf(id), it = start(level, { skill: 0.8, seed: 3 }), rows = []; let w = null, prev = null;
  flyTo(it, 1e9, { limit: 120, each: (r) => {
    const k = Math.floor(r.time / EVERY), v = r.flight.velocity, flat = new Vector3(v.x, 0, v.z).normalize();
    if (w?.k !== k) { w = { k, s: r.s, y0: r.flight.position.y, lo: 1e9, hi: -1e9, turn: 0, close: 0, wind: 0, hooks: 0, tight: 60, n: 0 }; rows.push(w); }
    if (prev) w.turn += prev.cross(flat).y * 57.3; prev = flat; w.n++;
    w.lo = Math.min(w.lo, r.flight.position.y); w.hi = Math.max(w.hi, r.flight.position.y); w.wind += r.inCurrent ? 1 : 0; w.end = r.s;
    if (w.n % 12 === 0) { const d = level.solids.nearest(r.flight.position, 40); w.tight = Math.min(w.tight, d === Infinity ? 40 : d); if (d < 16) w.close++; }
  } });
  const run = it.run; console.log(`\n${id} ${level.course.name}, ${run.time.toFixed(1)} s`);
  for (const q of rows) { const between = (list) => list.filter((x) => x.s >= q.s && x.s < q.end).length; console.log(`  ${String(q.k * EVERY).padStart(3)} s  ${Math.round(q.s)}-${Math.round(q.end)}  lanterns ${between(level.lanterns)}  gates ${between(level.gates)}  pads ${between(level.pads)}  relic rows ${between(level.relics) / 3}  rides ${level.rides.filter((r) => r.from < q.end && r.to > q.s).length}  turn ${q.turn.toFixed(0).padStart(4)}  height ${Math.round(q.lo)}..${Math.round(q.hi)}  nearest wall ${q.tight.toFixed(0)}${q.wind / q.n > 0.3 ? '  wind' : ''}`); }
}
