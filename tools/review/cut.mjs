// The two ways round the block in Neon Meridian, by hands of different skill. In the Cut the pilot hooks bare walls where a person would.
// node tools/review/cut.mjs
import { Vector3 } from 'three';
import { Pilot, flyTo, levelOf, mean, start, copy } from './kit.mjs';
const A = new Vector3(-46, 0, -2556), W = new Vector3(43, 0, -394).normalize(), R = new Vector3(-W.z, 0, W.x), FROM = 2560, TO = 3330, SPLIT = Number(process.argv[2] ?? 2800);
const right = levelOf(5), left = levelOf(5), t = left.track;
for (const [lead, H] of [[14, 12], [14, 16], [20, 14]]) {
  const spots = Array.from({ length: 7 }, (_, k) => { const along = 20 + k * 58, side = k % 2 ? 'left' : 'right', y = -22 + H + Math.max(0, along) * 0.105 + lead; return { side, home: A.clone().addScaledVector(W, along).addScaledVector(R, side === 'left' ? -9.6 : 9.6).setY(y) }; });
  let hint = 2700;
  const walls = spots.map((p) => ({ ...p, s: (hint = t.project(p.home, hint, 10, 260)), sway: 0, position: new Vector3() }));
  left.lanterns = [...right.lanterns.filter((l) => l.s < SPLIT), ...walls.filter((w) => w.s > SPLIT), ...right.lanterns.filter((l) => l.s > walls.at(-1).s + 30)].map((l, index) => ({ ...l, index }));
  for (const skill of [0.1, 0.4, 0.7, 1]) {
    const res = [left, right].map((level) => Array.from({ length: 16 }, (_, i) => { const it = start(level, { skill, seed: i * 13 + 3, slot: i % 8 }); flyTo(it, FROM); const q = flyTo(it, TO, { limit: 40 }); return { t: q.time, falls: q.count('die'), hits: q.count('crash'), pads: q.events.filter((e) => e.type === 'pad').length, v: q.speed }; }));
    console.log(`walls at +${lead + H}  hands ${skill}: ` + ['the Cut', 'right  '].map((n, k) => `${n} ${mean(res[k].map((x) => x.t)).toFixed(2)} s (best ${Math.min(...res[k].map((x) => x.t)).toFixed(2)}, worst ${Math.max(...res[k].map((x) => x.t)).toFixed(2)}) falls ${mean(res[k].map((x) => x.falls)).toFixed(2)} hits ${mean(res[k].map((x) => x.hits)).toFixed(1)} rings ${mean(res[k].map((x) => x.pads)).toFixed(1)}`).join('   |   '));
  }
}
