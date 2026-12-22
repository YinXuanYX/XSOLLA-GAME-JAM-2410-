// Which gates people miss, and how far off and to which side they pass. node tools/review/gates.mjs 5 6 7
import { Vector3 } from 'three';
import { Newcomer, Pilot, flyTo, levelOf, start } from './kit.mjs';
for (const id of process.argv.slice(2).map(Number)) {
  const level = levelOf(id), rows = level.gates.map(() => ({}));
  for (const [name, make, skill] of [['new', Newcomer, 0.25], ['casual', Pilot, 0.4], ['good', Pilot, 0.7]]) for (let i = 0; i < 24; i++) {
    const it = start(level, { make, skill, seed: i * 97 + 5, slot: i % 8 }); let g = 0;
    flyTo(it, 1e9, { limit: 150, each: (r) => { while (g < r.nextGate) { const q = level.gates[g], d = r.flight.position.clone().sub(q.position); (rows[g][name] ??= []).push([d.dot(level.track.right(q.s, new Vector3())), d.y, d.length() > q.radius]); g++; } } });
  }
  const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  console.log(`\n${id} ${level.course.name}: missed % (middle offset right, up)`);
  level.gates.forEach((q, g) => console.log(`  ${String(Math.round(q.s)).padStart(5)} r${q.radius}: ` + Object.entries(rows[g]).map(([k, a]) => `${k} ${Math.round(100 * a.filter((x) => x[2]).length / a.length)}% (${mid(a.map((x) => x[0])).toFixed(0)}, ${mid(a.map((x) => x[1])).toFixed(0)})`).join('   ')));
}
