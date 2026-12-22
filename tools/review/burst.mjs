// What Flow buys: the same pilot with and without spending Burst, and how many charges each source pays for.
// node tools/review/burst.mjs 5 6 7
import { Pilot, flyTo, levelOf, mean, start, DT } from './kit.mjs';
class Spender extends Pilot { step(dt) { const i = super.step(dt), r = this.run, v = r.flight.velocity; if (r.state === 'running' && r.charges >= 1 && !r.inCurrent && r.flight.overdrive < 6 && r.time > 1.5 && r.flight.speed > 40) { const l = this.goal ?? null, w = r.level.track.tangent(r.s, this._t ??= v.clone()); if (i.aim.dot(w) > 0.93 && r.flight.position.y > r.level.flown(r.s).y - 6) i.burst = true; } return i; } }
for (const id of process.argv.slice(2).map(Number)) for (const skill of [0.4, 0.8]) {
  const level = levelOf(id), out = {};
  for (const make of [Pilot, Spender]) { const rs = Array.from({ length: 16 }, (_, i) => { const it = start(level, { make, skill, seed: i * 17 + 3 }); let waste = 0, paid = 0; const g = it.run.gain; const q = flyTo(it, 1e9, { limit: 120, each: (r) => { if (r.charges === 3) waste += DT; } }); return { t: it.run.time, b: q.count('burst'), f: it.run.falls, w: waste / it.run.time, c: q.count('charge') }; }); out[make.name] = rs; }
  console.log(`${id} hands ${skill}: ` + Object.entries(out).map(([k, r]) => `${k} ${mean(r.map((x) => x.t)).toFixed(2)} s, bursts ${mean(r.map((x) => x.b)).toFixed(1)}, charges earned ${mean(r.map((x) => x.c)).toFixed(1)}, bar full ${(100 * mean(r.map((x) => x.w))).toFixed(0)}% of the time, falls ${mean(r.map((x) => x.f)).toFixed(2)}`).join('   |   '));
}
