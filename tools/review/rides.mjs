// What a ride is worth: from many moments, hook it on purpose or fly past it. Also how often one is on the screen at all.
// node tools/review/rides.mjs 5
import { Hitcher, Pilot, copy, flyTo, levelOf, mean, start } from './kit.mjs';
const id = Number(process.argv[2]), level = levelOf(id), kinds = new Map();
for (const r of level.rides) { const k = `${r.from}-${r.to} r${r.r}`; kinds.has(k) ? kinds.get(k).push(r) : kinds.set(k, [r]); }
for (const [name, rides] of kinds) {
  const p = rides[0], every = p.every, to = Math.min(p.to + 160, level.track.length - 16), begin = Math.max(60, p.from - 40);
  for (const skill of [0.4, 0.8]) {
    const out = [];
    for (const seed of [1, 2, 3]) { const it = start(level, { skill, seed, slot: seed }); flyTo(it, begin);
      for (let i = 0; i < 6; i++) { const shift = (i * every) / 6; let seen = 0, n = 0, first = 0;
        const safe = flyTo(copy(it, { shift, seed, skill }), to, { each: (q) => { if (q.s > p.to) return; n++; const o = q.rides.find((r) => rides.includes(r.plan) && !r.out && r.s > q.s + 5 && r.position.distanceTo(q.flight.position) < 104); if (o) { seen++; first ||= q.s; } } });
        for (const from of [0, 0.2, 0.4, 0.6]) { const plan = { rides, from: begin + from * (p.to - begin) }, me = copy(it, { shift, seed, skill, make: Hitcher, plan }), q = flyTo(me, to); out.push({ from, seen: seen / n, first, got: q.count('tow'), paid: q.count('slingshot'), gain: safe.time - q.time, falls: q.count('die'), hits: q.count('crash'), miss: q.events.filter((e) => e.type === 'gate' && !e.hit).length - safe.events.filter((e) => e.type === 'gate' && !e.hit).length }); } } }
    const hit = out.filter((o) => o.paid), no = out.filter((o) => !o.paid);
    const show = (s) => (s.length ? `${mean(s.map((o) => o.gain)).toFixed(2)} s (${Math.min(...s.map((o) => o.gain)).toFixed(2)} to ${Math.max(...s.map((o) => o.gain)).toFixed(2)}), falls ${mean(s.map((o) => o.falls)).toFixed(2)}, hits ${mean(s.map((o) => o.hits)).toFixed(2)}, extra gates missed ${mean(s.map((o) => o.miss)).toFixed(1)}` : '-');
    console.log(`${id} ride ${name} ${p.speed} m/s x${rides.length}, hands ${skill}: in reach and ahead ${(100 * mean(out.map((o) => o.seen))).toFixed(0)}% of the stretch, tries that paid ${(100 * hit.length / out.length).toFixed(0)}%\n    paid:   ${show(hit)}\n    failed: ${show(no)}`);
  }
}
