// How fast could the best player alive fly from one distance to another? Searches hooks on lanterns, on rock and on rides, with A and D.
// Run with and without the pads and rides to see what they are worth at most.
// node tools/review/ace.mjs 6 --from 1250 --to 1640 [--off pads,rides] [--beam 110] [--shift 0] [--path ..] [--only 2] [--lanterns]
import { Vector3 } from 'three';
import { Track } from '../../src/world/track.js';
import { copy, DT, flyTo, levelOf, start } from './kit.mjs';
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i > 0 ? args[i + 1] : d; };
const id = Number(args[0]), from = Number(opt('from')), to = Number(opt('to')), off = opt('off', '').split(','), WIDE = Number(opt('beam', 110)), road = opt('path', null) && new Track(opt('path').split(';').map((q) => q.split(',').map(Number)));
const level = levelOf(id, (c) => ({ ...c, rides: off.includes('rides') ? [] : c.rides, pads: off.includes('pads') ? [] : c.pads })), only = opt('only', null);
const SLICE = 0.25, STEPS = Math.round(SLICE / DT), rock = !args.includes('--lanterns');
const seed = start(level, { skill: 0.9, seed: 2 }); flyTo(seed, from);
const exit = level.flown(to), way = level.track.tangent(to), _d = new Vector3(), hit = { point: new Vector3(), normal: new Vector3() };
const base = copy(seed, { shift: Number(opt('shift', 0)) }).run;
if (only) level.pads.forEach((p, i) => { if (!only.split(',').includes(String(i))) base.padAt[i] = 1e9; });
// `--path x,y,z;x,y,z` measures progress along another way round instead of the line.
const along = (r) => road.project(r.flight.position, r.road ?? 0);
const worth = (r) => (road ? (r.road = along(r)) + 0.35 * r.flight.velocity.dot(road.tangent(r.road, _d)) - 0.3 * Math.max(0, r.flight.position.distanceTo(road.at(r.road, _d)) - 12) : r.s + 0.35 * r.flight.velocity.dot(level.track.tangent(r.s, _d)));
const IDLE = { yaw: 0, pitch: 0, wait: 0, side: null, goal: null, held: 0, input: { left: false, right: false } };
let front = [{ run: base, hold: null, log: [] }], best = null;
for (let layer = 0; layer < 60 && !best; layer++) {
  const next = [];
  for (const node of front) {
    const { run } = node, p = run.flight.position, ropes = [null];
    if (node.hold && run.flight.hooks[node.hold.side].active) ropes.push(node.hold);
    for (const l of level.lanterns) if (l.s > run.s + 5 && l.s < run.s + 200 && l.home.distanceTo(p) < 103 && l !== node.hold?.lantern) ropes.push({ side: l.side, at: l.home, lantern: l, name: `L${Math.round(l.s)}` });
    for (const ride of run.rides) if (!ride.out && ride.position.distanceTo(p) < 103) ropes.push({ side: 'right', ride, name: 'ride' });
    if (rock) { const yaw = Math.atan2(-run.flight.velocity.x, -run.flight.velocity.z); for (let k = 0; k < 3; k++) { const y = yaw + (Math.random() - 0.5) * 2.4, u = Math.random() * 1.2 - 0.15; _d.set(-Math.sin(y) * Math.cos(u), Math.sin(u), -Math.cos(y) * Math.cos(u)); const h = level.solids.raycast(p, _d, 84, hit); if (h && !h.item.lethal && h.item.hookable && h.distance > 18) ropes.push({ side: 'left', at: h.point.clone(), name: `rock(${h.item.prefab.name})` }); } }
    for (const rope of ropes) for (const move of [0, -1, 1]) {
      const it = copy({ run, pilot: IDLE }), q = it.run; q.road = run.road; q.padAt.set(run.padAt); for (const s of ['left', 'right']) q.tow[s] = null;
      const tow = run.tow?.right ?? null; if (rope && rope === node.hold && tow) q.tow.right = { rival: q.rides.find((x) => x.plan === tow.rival.plan) };
      let done = false, pads = [], bad = false, t = 0;
      for (let i = 0; i < STEPS; i++) {
        const input = q._in ??= { yaw: 0, pitch: 0, moveX: 0, moveZ: 1, left: false, right: false, burst: false, eye: new Vector3(), aim: new Vector3() }, target = rope && (rope.ride ? q.rides.find((x) => x.plan === rope.ride.plan).position : rope.at);
        input.eye.copy(q.flight.position);
        if (target) input.aim.subVectors(target, q.flight.position).normalize(); else input.aim.copy(q.flight.velocity).normalize();
        const v = q.flight.velocity; input.yaw = Math.atan2(-v.x, -v.z); input.moveX = move; input.moveZ = move ? 0 : 1; input.left = rope?.side === 'left'; input.right = rope?.side === 'right';
        if (i === 0 && rope && rope !== node.hold) q.held[rope.side] = false;
        q.step(DT, input); t += DT;
        for (const e of q.drain()) { if (e.type === 'pad') pads.push(Math.round(e.pad.s)); if (e.type === 'die' || e.type === 'crash') bad = true; }
        if (bad) break;
        if (q.s >= to && _d.subVectors(q.flight.position, exit).dot(way) >= 0 && q.flight.position.distanceTo(exit) < 70) { done = true; break; }
      }
      if (bad) continue;
      const got = { run: q, hold: rope && q.flight.hooks[rope.side].active ? rope : null, log: [...node.log, { s: Math.round(run.s), rope: rope?.name ?? '-', move, pads, y: Math.round(p.y) }], clock: q.clock, score: worth(q) };
      if (done) { if (!best || got.clock - 0.004 * q.flight.speed < best.clock - 0.004 * best.run.flight.speed) best = got; } else next.push(got);
    }
  }
  next.sort((a, b) => b.score - a.score);
  const bins = new Map(); front = [];
  for (const n of next) { const f = n.run.flight.position, k = `${Math.round(f.x / 10)} ${Math.round(f.y / 10)} ${Math.round(f.z / 30)}`, c = bins.get(k) ?? 0; if (c >= 2) continue; bins.set(k, c + 1); front.push(n); if (front.length >= WIDE) break; }
  if (!front.length) break;
}

if (!best) console.log(`${id} ${from}-${to} ${off}: no way found`);
else console.log(`${id} ${from}-${to} off[${off}] shift ${opt('shift', 0)} only ${only}: ${(best.clock - base.clock).toFixed(2)} s, exit ${best.run.flight.speed.toFixed(0)} m/s, pads ${best.log.flatMap((l) => l.pads).join(' ') || 'none'}\n   ${best.log.map((l) => `${l.s}/${l.y}:${l.rope}${l.move ? (l.move > 0 ? '>' : '<') : ''}${l.pads.length ? '*' : ''}`).join(' ')}`);
