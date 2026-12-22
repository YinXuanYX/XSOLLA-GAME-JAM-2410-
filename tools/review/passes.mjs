// Where places change, and whether the end is still open. Eight mixed bots, real server rules.
// node tools/review/passes.mjs 5 6 7 [--races 16]
import { castBots } from '../../server/bots.js';
import { Levels } from '../../server/levels.js';
import { Race } from '../../server/Race.js';
import { rng } from '../../src/core/noise.js';
const args = process.argv.slice(2), at = args.indexOf('--races'), N = at >= 0 ? Number(args[at + 1]) : 16, levels = new Levels({ log() {} });
await levels.warm();
for (const map of args.filter((a, i) => at < 0 || (i !== at && i !== at + 1)).map(Number)) {
  const level = levels.get(map), bins = new Map(), gaps = [], spread = {}; let last = 0, falls = 0;
  for (let k = 0; k < N; k++) {
    const random = rng(k + 11), race = new Race({ level, racers: castBots('mixed', 8, random).map((character, id) => ({ id, slot: id, character })), startAt: 0, limit: 240000, now: 0, random, emit() {}, tell() {} });
    let now = 0, before = null, lead6 = null; const len = level.track.length;
    while (!race.over && now < 200000) {
      now += 50; race.step(now); if (now % 200 || now < 3000) continue;
      const order = race.standings();
      if (before) order.forEach((e, i) => { const was = before.indexOf(e.id); if (was > i && e.time === null) { const s = Math.round(e.s / 200) * 200; bins.set(s, (bins.get(s) ?? 0) + was - i); } });
      if (!lead6 && order[0].s > len - 480) lead6 = order[0].id;
      const lap = Math.floor(order[0].s / 800) * 800; if (order[0].time === null) (spread[lap] ??= []).push(order[0].s - order[3].s);
      before = order.map((e) => e.id);
    }
    const r = race.results(); gaps.push(r[1].time - r[0].time); if (r[0].id !== lead6) last++;
  }
  const m = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`${map} ${level.course.name}: passes per race by 200 m: ${[...bins].sort((a, b) => a[0] - b[0]).map(([s, n]) => `${s}:${(n / N).toFixed(1)}`).join(' ')}\n   leader 480 m out loses ${Math.round(100 * last / N)}%, winner by ${m(gaps).toFixed(2)} s, first to fourth: ${Object.entries(spread).map(([s, a]) => `${s}+ ${m(a).toFixed(0)} m`).join('  ')}`);
}
