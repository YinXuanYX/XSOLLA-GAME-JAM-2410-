// How much air there is round the flown line, how the respawns go, and whether anything can hold you.
// node tools/review/room.mjs 5 [--tight 14]
import { Vector3 } from 'three';
import { Newcomer, Pilot, Racer, flyTo, levelOf, mean, start, DT } from './kit.mjs';
const args = process.argv.slice(2), id = Number(args[0]), at = args.indexOf('--tight'), TIGHT = at > 0 ? Number(args[at + 1]) : 14;
const level = levelOf(id), { track, solids } = level, hit = { point: new Vector3(), normal: new Vector3() }, a = new Vector3(), d = new Vector3();
console.log(`${id} ${level.course.name}: places with under ${TIGHT} m of air to one side (s: left right up down, what)`);
const rows = [];
for (let s = 60; s < track.length - 20; s += 10) {
  level.flown(s, a); const right = track.right(s, new Vector3()), out = {}, who = new Set();
  for (const [k, x, y] of [['left', -1, 0], ['right', 1, 0], ['up', 0, 1], ['down', 0, -1]]) { const h = solids.raycast(a, d.copy(right).multiplyScalar(x).setY(y).normalize(), 60, hit); out[k] = h ? h.distance : 60; if (h && h.distance < TIGHT) who.add(h.item.prefab.name); }
  out.down = Math.min(out.down, a.y - level.deathY);
  if (Math.min(out.left, out.right) < TIGHT || out.up < 8 || out.down < 8) rows.push(`${s}: ${Object.values(out).map((v) => (v >= 60 ? '-' : v.toFixed(0))).join(' ')} ${[...who].join(',') || 'floor'}`);
}
console.log('  ' + rows.join('\n  '));
console.log('respawns: gate, seconds to the next gate and falls on the way by hands of newcomer / 0.1 / 0.7, and the same flown through without a fall');
for (let g = 0; g < level.gates.length - 1; g++) {
  const line = [];
  for (const [make, skill] of [[Newcomer, 0.25], [Pilot, 0.1], [Pilot, 0.7]]) {
    const res = Array.from({ length: 16 }, (_, i) => { const it = start(level, { make, skill, seed: i * 31 + 7 }); it.run.resume(g + 1); it.pilot.yaw = it.run.yaw; it.pilot.pitch = 0.12; it.pilot.wait = 0.3; const q = flyTo(it, level.gates[g + 1].s, { limit: 40 }); return { t: q.time, falls: q.count('die'), hits: q.count('crash') }; });
    line.push(`${mean(res.map((r) => r.t)).toFixed(1)}s ${mean(res.map((r) => r.falls)).toFixed(2)}f ${mean(res.map((r) => r.hits)).toFixed(1)}h`);
  }
  const free = track.length; console.log(`  ${String(Math.round(level.gates[g].s)).padStart(5)} (${Math.round(level.gates[g + 1].s - level.gates[g].s)} m): ${line.join('  |  ')}`);
}
