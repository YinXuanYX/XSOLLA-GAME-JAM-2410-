// Can a newcomer see where to go? Looks from the flown line, from typical errors and from each respawn.
// node tools/review/find.mjs 5 6 7 [--step 60]
import { Vector3 } from 'three';
import { Level } from '../../src/world/level.js';
import { COURSES } from '../../src/world/courses.js';
import { eyeFor } from '../../src/game/pilot.js';
import { readBakes } from '../bakes.mjs';

const args = process.argv.slice(2), at = args.indexOf('--step'), STEP = at >= 0 ? Number(args[at + 1]) : 60;
const baked = readBakes(), deg = 180 / Math.PI;
const HALF_V = 38, HALF_H = 53; // half the picture at speed, 16:9
const FROM = { line: [0, 0], left: [-15, 0], right: [15, 0], high: [0, 14], low: [0, -14] };

for (const id of args.filter((a, i) => COURSES[a] && (at < 0 || i !== at + 1)).map(Number)) {
  const level = new Level(COURSES[id], baked[id]), { track, solids } = level, bad = [], tally = {};
  const look = (name, s, p, dir) => {
    if (solids.nearest(p, 1.2) < 1.2 || p.y < level.deathY + 2) return;
    const yaw = Math.atan2(-dir.x, -dir.z), pitch = Math.max(-0.7, Math.min(0.9, Math.atan2(dir.y, Math.hypot(dir.x, dir.z)))), eye = new Vector3(), aim = new Vector3(), q = new Vector3();
    eyeFor(p, yaw, pitch, eye, aim);
    const wind = level.currents.some((c) => s >= c.from && s <= c.to - 20 && level.flown(s + 6, q).distanceTo(p) < c.radius && c.speed > 80);
    let best = null;
    for (const l of level.lanterns) {
      if (l.s < s + 9 || l.s > s + 230) continue;
      const pos = level.lanternAt(l, 0), far = pos.distanceTo(p), d = q.subVectors(pos, eye);
      const h = Math.abs(Math.atan2(Math.sin(Math.atan2(-d.x, -d.z) - yaw), Math.cos(Math.atan2(-d.x, -d.z) - yaw))) * deg, v = Math.abs(Math.atan2(d.y, Math.hypot(d.x, d.z)) - pitch) * deg;
      const seen = h < HALF_H && v < HALF_V, clear = !solids.blocked(p, pos, 4), shown = !solids.blocked(eye, pos, 4), reach = far < 104;
      const c = { l: l.s, far: Math.round(far), h: Math.round(h), v: Math.round(v), seen, clear, shown, reach, ok: seen && clear && shown && reach };
      if (!best) best = c;
      else if (c.ok && !best.ok) { best.alt = c.l; break; }
    }
    const gate = level.gates.find((g) => g.s > s + 5);
    const gd = q.subVectors(gate.position, eye), gh = Math.abs(Math.atan2(Math.sin(Math.atan2(-gd.x, -gd.z) - yaw), Math.cos(Math.atan2(-gd.x, -gd.z) - yaw))) * deg;
    const ring = gh < HALF_H && !solids.blocked(eye, gate.position, 4);
    const t = tally[name] ??= { n: 0, lost: 0 };
    t.n++;
    if (best?.ok || best?.alt) return;
    t.lost++;
    const why = !best ? 'none within 230 m' : [!best.seen && `out of view (${best.h}° side, ${best.v}° up/down)`, !best.reach && `${best.far} m away`, !best.clear && 'rope blocked', !best.shown && 'hidden'].filter(Boolean).join(', ');
    bad.push({ name, s: Math.round(s), why: `${best ? `lantern ${Math.round(best.l)}: ` : ''}${why}${wind ? ' [wind carries]' : ''}${ring ? '' : ' [gate not in view either]'}` });
  };
  const a = new Vector3(), b = new Vector3();
  for (let s = 20; s < track.length - 60; s += STEP) {
    level.flown(s, a); level.flown(s + 14, b).sub(a).normalize();
    for (const [name, [r, u]] of Object.entries(FROM)) look(name, s, a.clone().addScaledVector(track.right(s, new Vector3()), r).setY(a.y + u), b);
  }
  for (const g of level.gates.slice(0, -1)) {
    const s = g.s + 4, yaw = track.yaw(s + 30); level.flown(s, a);
    look('respawn', s, a.clone(), new Vector3(-Math.sin(yaw), 0.1, -Math.cos(yaw)));
  }
  console.log(`\n${id} ${level.course.name}  lost: ${Object.entries(tally).map(([k, t]) => `${k} ${t.lost}/${t.n}`).join('  ')}`);
  for (const e of bad) console.log(`  ${String(e.s).padStart(5)} ${e.name.padEnd(8)} ${e.why}`);
}
