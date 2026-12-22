// Is a pad worth it? Tries many ways to fly a set of pads on purpose, keeps the best, and compares it with the lantern line from the same moment.
// node tools/review/lines.mjs 5 0,1,2 [--tries 250] [--from s] [--to s] [--skill 0.7]
import { rng } from '../../src/core/noise.js';
import { Brave, copy, flyTo, levelOf, mean, onBeat, start } from './kit.mjs';
const args = process.argv.slice(2), opt = (n, d = 0) => { const i = args.indexOf(`--${n}`); return i > 0 ? Number(args[i + 1]) : d; };
const id = Number(args[0]), pads = args[1].split(',').map(Number), level = levelOf(id, (c) => {
  // What if: `--r 14` puts these pads that far out, `--on 2` makes them blow that long, `--calm 1` stills gentle wind, `--radius 12`.
  for (const i of pads) { const p = c.pads[i]; if (opt('r')) p.r = Math.sign(p.r) * opt('r'); if (opt('on')) p.beat.on = opt('on'); if (opt('radius')) p.radius = opt('radius'); }
  if (opt('calm')) c.currents = c.currents.filter((w) => w.speed > 61);
  return c;
}), P = pads.map((i) => level.pads[i]);
const from = opt('from', P[0].s - 130), to = Math.min(opt('to', P.at(-1).s + 260), level.track.length - 16), tries = opt('tries', 250), skill = opt('skill', 0.7);
const near = level.lanterns.filter((l) => l.s > P[0].s - 100 && l.s < P.at(-1).s + 75).map((l) => Math.round(l.s)), r = rng(opt('seed', 3));
const entries = [1, 2, 3, 4, 5, 6].map((seed) => { const it = start(level, { skill, seed, slot: seed }); flyTo(it, from); return it; });
const every = P[0].beat?.every, SHIFTS = every ? Array.from({ length: 6 }, (_, i) => (i * every) / 6) : [0];
const safe = entries.flatMap((e, n) => SHIFTS.map((shift) => flyTo(copy(e, { shift, seed: n + 9, skill }), to)));
const fly = (plan, k = 1, sk = skill) => entries.slice(0, Math.ceil(entries.length * k)).flatMap((e, n) => SHIFTS.map((shift, j) => { const q = flyTo(copy(e, { shift, seed: n + 9, skill: sk, make: Brave, plan }), to, { limit: 30 }), b = safe[n * SHIFTS.length + j]; return { gain: b.time - q.time, dv: q.speed - b.speed, pads: q.events.filter((x) => x.type === 'pad').map((x) => level.pads.indexOf(x.pad.position ? x.pad : null)).filter((i) => pads.includes(i)), falls: q.count('die'), hits: q.count('crash'), miss: q.events.filter((x) => x.type === 'gate' && !x.hit).length, q }; }));
const score = (set) => mean(set.map((x) => x.gain));
const plans = [];
for (let i = 0; i < tries; i++) {
  const skip = near.filter(() => r() < 0.35), plan = { from: Math.max(from, P[0].s - r.range(40, 125)), skip, cut: r() < 0.3 ? 0 : r.range(10, 60), steerOnRope: r() < 0.5, pads: pads.filter(() => r() < 0.8) };
  if (!plan.pads.length) continue;
  const few = fly(plan, 0.5);
  plans.push({ plan, score: score(few), hit: mean(few.map((x) => x.pads.length)) });
}
const show = (set) => `gain ${score(set).toFixed(2)} s (${Math.min(...set.map((x) => x.gain)).toFixed(2)} to ${Math.max(...set.map((x) => x.gain)).toFixed(2)}), exit speed ${mean(set.map((x) => x.dv)) > 0 ? '+' : ''}${mean(set.map((x) => x.dv)).toFixed(0)}, pads ${mean(set.map((x) => x.pads.length)).toFixed(1)}/${pads.length}, falls ${mean(set.map((x) => x.falls)).toFixed(2)}, hits ${mean(set.map((x) => x.hits)).toFixed(2)}, gates missed ${mean(set.map((x) => x.miss)).toFixed(1)}`;
console.log(`\n${id} pads ${P.map((p) => Math.round(p.s)).join(' ')}: safe ${mean(safe.map((x) => x.time)).toFixed(2)} s from ${Math.round(from)} to ${Math.round(to)}, pads met anyway ${mean(safe.map((x) => x.events.filter((e) => e.type === 'pad').length)).toFixed(2)}`);
const text = (p) => `skip ${p.skip.join(',') || '-'} cut ${p.cut.toFixed(0)} from ${p.from.toFixed(0)}${p.steerOnRope ? ' steer on rope' : ''} for ${p.pads.map((i) => Math.round(level.pads[i].s)).join(' ')}`;
const best = plans.sort((a, b) => b.score - a.score).slice(0, 8).map((p) => ({ ...p, set: fly(p.plan) })).sort((a, b) => score(b.set) - score(a.set))[0];
console.log(`  fastest: ${text(best.plan)}\n    ${show(best.set)}`);
const full = plans.sort((a, b) => b.hit - a.hit || b.score - a.score).slice(0, 8).map((p) => ({ ...p, set: fly(p.plan) })).sort((a, b) => score(b.set) - score(a.set))[0];
console.log(`  most pads: ${text(full.plan)}\n    ${show(full.set)}`);
for (const sk of [1, 0.4]) console.log(`    same by hands of ${sk}: ${show(fly(full.plan, 1, sk))}`);
if (every) { const hit = full.set.filter((x) => x.pads.length), dry = full.set.filter((x) => !x.pads.length); console.log(`    with a pad ${hit.length ? show(hit) : '-'}\n    without    ${dry.length ? show(dry) : '-'}`); }
