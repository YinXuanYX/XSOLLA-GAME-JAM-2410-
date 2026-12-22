// What skimming pays: the same stretch on the lantern line and hugging the floor, in seconds and in Burst earned.
// node tools/review/skim.mjs
import { Pilot, copy, flyTo, levelOf, mean, start, DT } from './kit.mjs';
class Low extends Pilot {
  constructor(r, o) { super(r, o); this.plan = o.plan; }
  step(dt) {
    const { run } = this, f = run.flight, floor = run.level.skim.y, input = super.step(dt), side = this.side, h = f.position.y - floor;
    // Let go once you climb, and do not hook again before you are down near the top of the band.
    if (side && f.velocity.y > this.plan.up && this.held > 0.12) { input[side] = false; this.side = null; this.wait = this.reaction * 0.6; }
    if (!this.side) { const sink = h + f.velocity.y * this.plan.ahead - 12 * this.plan.ahead ** 2; if (sink > this.plan.floor) this.wait = Math.max(this.wait, 0.02); }
    return input;
  }
}
for (const [id, from, to] of [[7, 215, 450], [7, 1985, 2960], [7, 2960, 3290], [6, 470, 880], [6, 2850, 3300]]) {
  const level = levelOf(id), res = {};
  for (const skill of [0.4, 0.8]) {
    const rows = []; const starts = [1, 2, 3, 4, 5, 6].map((seed) => { const it = start(level, { skill, seed, slot: seed }); flyTo(it, from); return it; });
    const go = (make, plan) => starts.map((s, i) => { let skim = 0; const it = copy(s, { skill, seed: i, make, plan }), c0 = it.run.charges + it.run.charge; let n = 0; const q = flyTo(it, to, { limit: 40, each: (r) => { if (r.skim === 1) skim += DT; } }); return { t: q.time, skim, earned: q.count('charge') + it.run.charge, f: q.count('die'), low: 0 }; });
    const safe = go(Pilot), t0 = mean(safe.map((x) => x.t));
    for (const up of [0, 6, 12]) for (const floor of [3, 5, 7, 9]) for (const ahead of [0.3, 0.45, 0.6]) { const r = go(Low, { up, floor, ahead }); rows.push({ up, floor, ahead, gain: t0 - mean(r.map((x) => x.t)), skim: mean(r.map((x) => x.skim)), f: mean(r.map((x) => x.f)) }); }
    const best = rows.filter((r) => r.f === 0).sort((a, b) => b.skim - a.skim)[0], line = (r) => r ? `skims ${r.skim.toFixed(1)} s, ${r.gain.toFixed(2)} s against the line, falls ${r.f.toFixed(2)}` : 'nobody survives it';
    const quick = rows.filter((r) => r.f === 0 && r.skim > mean(safe.map((x) => x.skim)) + 0.3).sort((a, b) => b.gain - a.gain)[0];
    console.log(`${id} ${from}-${to} hands ${skill}: line ${t0.toFixed(2)} s skims ${mean(safe.map((x) => x.skim)).toFixed(1)} s | longest without a fall: ${line(best)} | quickest: ${line(quick)} | any try fell in ${(100 * mean(rows.map((r) => (r.f > 0 ? 1 : 0)))).toFixed(0)}% of plans`);
  }
}
