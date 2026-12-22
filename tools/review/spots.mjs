// Where people fall, crash, stall and miss, and what each spot costs. Also how each respawn goes.
// node tools/review/spots.mjs 5 [--runs 40]
import { Newcomer, Pilot, flyTo, levelOf, mean, start, DT } from './kit.mjs';
const args = process.argv.slice(2), id = Number(args[0]), at = args.indexOf('--runs'), N = at > 0 ? Number(args[at + 1]) : 30;
const level = levelOf(id), BIN = 40, KINDS = [['newcomer', Newcomer, 0.25], ['beginner', Pilot, 0.1], ['casual', Pilot, 0.4], ['good', Pilot, 0.7], ['expert', Pilot, 1]];
const solidAt = (run) => run.level.solids.touched?.prefab.name ?? '';
console.log(`${id} ${level.course.name}`);
for (const [name, make, skill] of KINDS) {
  const spots = new Map(), times = [], falls = [], slow = new Map(), pads = {}, lost = new Map(); let skim = 0, repeat = 0, still = 0, charges = 0, full = 0, ticks = 0, twice = new Map();
  for (let i = 0; i < N; i++) {
    const it = start(level, { skill, seed: i * 97 + 5, slot: i % 8, make }), { run } = it; let touched = '', lastDie = null, lastGate = -1;
    const r = flyTo(it, 1e9, { limit: 170, each: (q) => {
      const n = solidAt(q); if (n) touched = n; ticks++;
      if (q.skim === 1) skim += DT; if (q.charges === 3) full++;
      if (q.state === 'running' && q.flight.speed < 30 && q.time > 2) { const k = Math.round(q.s / BIN) * BIN; slow.set(k, (slow.get(k) ?? 0) + DT); still += DT; }
      const e = q.events.at(-1); if (e && (e.type === 'crash' || e.type === 'die')) e.on = e.cause === 'fall' ? 'fall' : n || touched;
    } });
    times.push(run.time); falls.push(run.falls);
    for (const e of r.events) {
      const key = e.type === 'crash' ? `hit ${e.on}` : e.type === 'die' ? e.cause : e.type === 'gate' && !e.hit ? 'miss' : null;
      if (e.type === 'die') { if (lastDie === lastGate) { repeat++; twice.set(lastGate, (twice.get(lastGate) ?? 0) + 1); } lastDie = lastGate; }
      if (e.type === 'gate') lastGate = e.index;
      if (e.type === 'pad') pads[Math.round(e.pad.s)] = (pads[Math.round(e.pad.s)] ?? 0) + 1;
      if (key) { const k = `${Math.round((e.type === 'gate' ? e.gate.s : e.at) / BIN) * BIN} ${key}`; spots.set(k, (spots.get(k) ?? 0) + 1); }
    }
    for (const s of it.pilot.lostAt ?? []) { const k = Math.round(s / BIN) * BIN; lost.set(k, (lost.get(k) ?? 0) + DT); }
  }
  const top = (m, n, f) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(f).join('  ');
  times.sort((a, b) => a - b);
  console.log(`\n${name}: time ${mean(times).toFixed(1)} (${times[0].toFixed(1)} to ${times.at(-1).toFixed(1)})  falls ${mean(falls).toFixed(2)}, again before the next gate ${repeat / N}  under 30 m/s ${(still / N).toFixed(1)} s  skim ${(skim / N).toFixed(1)} s  Burst full ${(100 * full / ticks).toFixed(0)}%`);
  console.log('  per 100 runs: ' + top(spots, 16, ([k, v]) => `${k} ${Math.round(100 * v / N)}`));
  console.log('  slow s per run: ' + top(slow, 8, ([k, v]) => `${k}: ${(v / N).toFixed(2)}`) + (lost.size ? '\n  nothing to aim at, s per run: ' + top(lost, 8, ([k, v]) => `${k}: ${(v / N).toFixed(2)}`) : '') + (twice.size ? `\n  fell twice after gate: ${top(twice, 6, ([k, v]) => `${k} x${v}`)}` : ''));
  console.log('  pads by accident, % of runs: ' + (Object.entries(pads).map(([k, v]) => `${k}: ${Math.round(100 * v / N)}`).join('  ') || 'none'));
}
