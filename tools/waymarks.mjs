// Decides where the signs that show the way stand, and writes src/world/waymarks/spots.js.
// Run it after `npm run bake`: signs stand beside the flown line. One worker for each course.
// node tools/waymarks.mjs [ids] [--dry]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { SETS, setAt } from '../src/world/waymarks/index.js';
import { readBakes } from './bakes.mjs';

const FILE = new URL('../src/world/waymarks/spots.js', import.meta.url);
const UP = new Vector3(0, 1, 0), DEG = Math.PI / 180;
// Every course but Stormcrown, which has its marquee arrows.
const IDS = Object.keys(COURSES).map(Number).filter(id => id !== 2);
const HALF = 13.8, HIGH = 9.8;   // from the middle of an arrow to its tip, and to the corner of its head
const VIEWS = [150, 120, 90, 60];  // metres before the bend from which a sign is judged
const LONG = 600;                 // metres without a sign that are too many
// Rings that people miss most, from docs/RACE-LOG.md. They get a sign first.
const MISSED = { 5: [3180, 2950], 7: [1330, 1520], 9: [445] };

function survey(id, baked) {
  const level = new Level(COURSES[id], baked, { waymarks: false }), { track, solids } = level, long = track.length;
  const line = (s) => level.flown(Math.max(0, Math.min(long, s)), new Vector3());
  const points = [], lights = level.lanterns, rings = level.gates;
  for (let s = 0; s <= long; s += 5) points.push({ s, p: line(s) }, { s, p: track.at(s, new Vector3()) });
  const rides = level.rides.flatMap(({ from, to, r = 0, u = 0 }) => Array.from({ length: Math.ceil((to - from) / 8) }, (_, i) => track.place(from + i * 8, r, u, new Vector3())));
  // Where a giant's hand and arm go in one cycle. His open hand reaches 24 m from its middle.
  const sweeps = level.slaps.flatMap((plan) => plan.sweep?.() ?? []), HAND = 24;
  const green = level.placements.filter((p) => p.prefab.green), down = new Vector3(0, -1, 0), hit = { point: new Vector3(), normal: new Vector3() };
  // Trees stand up to 13 m high on anything green and are not solid, so rays do not meet them.
  const leafy = (from, to) => {
    const far = from.distanceTo(to), near = green.filter(({ item: { sphere } }) => { const dir = to.clone().sub(from).normalize(), t = Math.max(0, Math.min(far, sphere.center.clone().sub(from).dot(dir))); return from.clone().addScaledVector(dir, t).distanceTo(sphere.center) < sphere.radius + 13; });
    if (!near.length) return false;
    for (let d = 6; d < far; d += 4) { const p = from.clone().lerp(to, d / far); if (near.some((n) => p.distanceTo(n.item.sphere.center) < n.item.sphere.radius + 13) && solids.raycast(p, down, 13, hit)?.item.prefab.green) return true; }
    return false;
  };
  const wants = [];

  // Bends, measured on the way people really fly.
  const turns = [];
  for (let s = 90; s < long - 90; s += 10) {
    const a = line(s).sub(line(s - 70)).normalize(), b = line(s + 110).sub(line(s)).normalize();
    turns.push({ s, angle: a.angleTo(b) / DEG });
  }
  turns.forEach((t, i) => { const near = turns.slice(Math.max(0, i - 8), i + 9); if (t.angle > (level.endless ? 30 : 19) && t.angle === Math.max(...near.map((n) => n.angle))) wants.push({ s: t.s, weight: t.angle, to: (s) => line(s + 115), kind: 'bend' }); });
  rings.forEach((g, i) => { if (g.s < 90 || (g.finish && SETS[setAt(level.course, g.s)].finish === false)) return; wants.push({ s: g.s - 25, weight: MISSED[id]?.includes(g.s) ? 200 : g.finish ? 60 : 8, ring: g, to: () => g.position.clone(), kind: 'ring' }); });
  wants.sort((a, b) => b.weight - a.weight);

  const spacing = level.endless ? 420 : 185, filler = level.endless ? 900 : 300, done = [];
  for (const want of wants) {
    if (want.s > (level.course.waymarksUntil ?? Infinity)) continue;
    if (want.s < (level.course.signsFrom ?? 0)) continue;   // some places are best seen without a sign in front
    const gap = Math.min(...done.map((d) => Math.abs(d.s - want.s)), Infinity);
    if (gap < (want.weight < 10 ? filler : spacing) || (level.endless && want.weight < 10)) continue;
    const spot = place(want);
    if (spot) done.push(spot);
  }
  // Where nobody would see a sign for too long, a ring gets one even if the next sign is a little close.
  for (const want of level.endless ? [] : wants) {
    const before = Math.max(0, ...done.map((d) => d.s).filter((s) => s <= want.s)), after = Math.min(long, ...done.map((d) => d.s).filter((s) => s >= want.s));
    if (!want.ring || after - before < LONG || Math.min(want.s - before, after - want.s) < spacing || want.s > (level.course.waymarksUntil ?? Infinity) || want.s < (level.course.signsFrom ?? 0)) continue;
    const spot = place(want);
    if (spot) done.push(spot);
  }
  return done.sort((a, b) => a.s - b.s);

  function place(want) {
    const eyes = VIEWS.map((v) => ({ v, eye: line(want.s - v).add(new Vector3(0, 1.4, 0)), way: line(want.s - v + 45).sub(line(want.s - v)).normalize() }));
    const face = eyes[2].eye, ahead = line(want.s).sub(line(want.s - 70)).normalize(), flat = ahead.clone().setY(0).normalize(), right = new Vector3().crossVectors(flat, UP).normalize();
    const base = want.ring ? want.ring.position.clone() : line(want.s), kind = SETS[setAt(level.course, want.s)], set = base.y > (kind.floats ?? Infinity) ? { ...kind, slim: 0, air: 0, ground: null, room: 26 } : kind;
    let best = null;
    const inLeaves = (spot) => { const at = new Vector3(spot.x, spot.y, spot.z), side = new Vector3(Math.cos(spot.yaw), 0, -Math.sin(spot.yaw)); return eyes.slice(0, 4).filter(({ eye }) => [0, -0.7, 0.7].some((k) => leafy(eye, at.clone().addScaledVector(side, k * HALF * spot.scale).add(new Vector3(0, -5 * spot.scale, 0))))).length; };
    for (const scale of set.scales ?? [2.0, 1.65, 1.3, 1.0]) {
      const all = [];
      for (const d of want.ring ? [0, 18, 36] : [25, 40, 55, 75, 95, 120]) for (let r = -56; r <= 56; r += 8) for (let u = -12; u <= 42; u += 9) {
        const at = base.clone().addScaledVector(ahead, d).addScaledVector(right, r); at.y += u;
        const found = judge(at, scale);
        if (found) all.push(found);
      }
      // Only the best few are worth the walk through the trees.
      for (const spot of all.sort((a, b) => b.score - a.score).slice(0, 24)) { spot.score -= inLeaves(spot) * 0.22; if (spot.score > 0.16 && (!best || spot.score > best.score)) best = spot; }
      if (best && best.score > 0.5) break;
    }
    return best && { s: Math.round(want.s), kind: want.kind, weight: want.weight, ...best };

    function judge(at, scale) {
      const reach = HALF * scale, clear = HIGH * scale + (set.room ?? 9);   // the ball round the middle; the tips come later
      // Cheap tests first. The pole must miss the line as well as the arrow.
      const back = new Vector3().subVectors(face, at).setY(0).normalize(), foot = at.clone().addScaledVector(back, set.back * scale), slim = set.slim * scale;
      for (const { p, s } of points) {
        if (Math.abs(p.x - at.x) > 90 || Math.abs(p.z - at.z) > 90) continue;
        if (p.distanceToSquared(at) < clear * clear) return null;
        if (slim && p.y < at.y + 8 * scale && Math.hypot(p.x - foot.x, p.z - foot.z) < slim + 9) return null;
        if (set.ground && Math.hypot(p.x - foot.x, p.z - foot.z) < 15 * scale + 11 && p.y < at.y + set.ground.y * scale + 10 && p.y > at.y + (set.ground.y - 32) * scale - 10) return null;
      }
      for (const l of lights) if (Math.abs(l.s - want.s) < 260 && (l.home.distanceTo(at) < clear || (slim && l.home.y < at.y + 8 && Math.hypot(l.home.x - foot.x, l.home.z - foot.z) < slim + 6))) return null;
      for (const g of rings) for (const o of [g, ...g.also]) if (o.position.distanceTo(at) < HIGH * scale + o.radius + 2 || (slim && o.position.y - o.radius < at.y && Math.hypot(o.position.x - foot.x, o.position.z - foot.z) < slim + o.radius + 3)) return null;
      for (const p of rides) if (p.distanceTo(at) < reach + 9 || (slim && p.y < at.y + 8 && Math.hypot(p.x - foot.x, p.z - foot.z) < slim + 9)) return null;
      for (const p of level.pads) if (Math.hypot(p.position.x - at.x, p.position.z - at.z) < reach + p.radius + 4) return null;
      if (level.deathY > -30 && at.y - reach < level.deathY + 2) return null;
      if (solids.nearest(at, HIGH * scale * 0.8) !== Infinity) return null;
      if (set.air && solids.nearest(foot, set.air * scale) !== Infinity) return null;

      const yaw = Math.atan2(back.x, back.z), side = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), rolls = [];
      // Balloons and the like that stand out from behind the arrow keep clear by themselves.
      const balls = (set.balls ?? []).map(([x, y, z, r]) => ({ p: at.clone().addScaledVector(side, x * scale).addScaledVector(back, z * scale).setY(at.y + y * scale), r: r * scale }));
      for (const { p, r } of balls) if (solids.nearest(p, r + 3) !== Infinity || points.some((o) => o.p.distanceTo(p) < r + 10) || sweeps.some((o) => o.distanceTo(p) < r + HAND) || rides.some((o) => o.distanceTo(p) < r + 9) || lights.some((l) => l.home.distanceTo(p) < r + 7) || rings.some((g) => [g, ...g.also].some((o) => o.position.distanceTo(p) < r + o.radius + 3))) return null;
      let score = 0, seen = 0;
      for (const { v, eye, way } of eyes) {
        const look = new Vector3().subVectors(at, eye), far = look.length(); look.divideScalar(far);
        // How far from the middle of the view, across and up.
        const across = new Vector3().crossVectors(way, UP).normalize(), over = new Vector3().crossVectors(across, way), f = look.dot(way);
        const x = Math.atan2(look.dot(across), f) / DEG, y = Math.atan2(look.dot(over), f) / DEG;
        const open = [0, -0.6, 0.6].filter((k) => !solids.blocked(eye, at.clone().addScaledVector(side, k * reach).addScaledVector(back, 2), 3)).length / 3;
        if (open < 0.6) continue;
        const shown = Math.max(0, 1 - Math.abs(x) / 40) * Math.max(0, 1 - Math.abs(y - 4) / 26);
        seen += shown > 0.12;
        score += shown * open * Math.min(1, (reach * 2) / far / 0.27);
        // Never in front of a lantern or a ring that is still ahead.
        const wide = Math.atan(reach / far);
        for (const o of [...lights.filter((l) => l.s > want.s - v + 12 && l.s < want.s - v + 300).map((l) => ({ p: l.home, near: l.s < want.s - v + 170 })), ...rings.filter((g) => g.s > want.s - v + 12 && g.s < want.s - v + 260).map((g) => ({ p: g.position, near: true }))]) {
          const to = new Vector3().subVectors(o.p, eye), d = to.length();
          if (d > far - 5 && to.divideScalar(d).angleTo(look) < wide * 0.9) score -= o.near ? 0.55 : 0.18;
          for (const { p, r } of balls) { const reaches = p.distanceTo(eye); if (d > reaches && o.p.clone().sub(eye).angleTo(p.clone().sub(eye)) < Math.atan(r / reaches)) score -= o.near ? 0.3 : 0.1; }
        }
        const goal = want.to(want.s).sub(eye), off = goal.clone().addScaledVector(look, -goal.dot(look));
        if (goal.dot(look) > 0 && off.length() / goal.dot(look) < 0.14) return null;   // no telling which way it means
        rolls.push(Math.atan2(off.y, off.dot(side)));
      }
      if (seen < 3 || rolls.length < 3) return null;
      const mean = Math.atan2(rolls.reduce((t, a) => t + Math.sin(a), 0), rolls.reduce((t, a) => t + Math.cos(a), 0)), spread = Math.max(...rolls.map((a) => Math.abs(Math.atan2(Math.sin(a - mean), Math.cos(a - mean)))));
      if (spread > 32 * DEG) return null;
      // Nearly level or nearly upright looks like a mistake, so those are set straight.
      const square = Math.round(mean / (Math.PI / 2)) * (Math.PI / 2), roll = Math.abs(mean - square) < 13 * DEG ? square : mean;
      score = score / eyes.length - spread * 0.35;
      if (score < 0.14) return null;
      // Now that its way is known: nothing within reach of the whole length of it.
      const along = side.clone().multiplyScalar(Math.cos(roll)).add(new Vector3(0, Math.sin(roll), 0)), half = 11.5 * scale, slab = 7 * scale + 9;
      const off2 = (p) => { const d = new Vector3().subVectors(p, at), t = Math.max(-half, Math.min(half, d.dot(along))); return d.addScaledVector(along, -t).length(); };
      for (const { p } of points) if (Math.abs(p.x - at.x) < 90 && Math.abs(p.z - at.z) < 90 && off2(p) < slab) return null;
      if (lights.some((l) => off2(l.home) < slab - 1) || rings.some((g) => [g, ...g.also].some((o) => off2(o.position) < 7 * scale + o.radius + 2)) || rides.some((p) => off2(p) < slab) || sweeps.some((p) => off2(p) < 7 * scale + HAND)) return null;
      for (const k of [-0.95, -0.5, 0.5, 0.95]) if (solids.nearest(at.clone().addScaledVector(along, k * half), 7 * scale) !== Infinity) return null;
      return { score, scale, x: at.x, y: at.y, z: at.z, yaw, roll };
    }
  }
}

if (!isMainThread) parentPort.postMessage(survey(workerData.id, workerData.baked));
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), dry = args.includes('--dry'), ids = args.filter((a) => /^\d+$/.test(a)).map(Number), baked = readBakes();
  const { default: old } = await import(FILE);
  const out = { ...old };
  await Promise.all((ids.length ? ids : IDS).map((id) => new Promise((resolve, reject) => {
    const start = performance.now();
    new Worker(fileURLToPath(import.meta.url), { workerData: { id, baked: baked[id] ?? null } }).once('error', reject).once('message', (spots) => {
      out[id] = spots.map(({ s, x, y, z, yaw, roll, scale }) => [s, ...[x, y, z].map((v) => Number(v.toFixed(1))), Number(yaw.toFixed(3)), Number(roll.toFixed(3)), scale]);
      console.log(`${id} ${COURSES[id].name}: ${spots.length} signs in ${((performance.now() - start) / 1000).toFixed(1)} s\n  ${spots.map((p) => `${p.s} ${p.kind}${p.kind === 'bend' ? ` ${p.weight.toFixed(0)}°` : ''} -> ${(p.roll / DEG).toFixed(0)}° x${p.scale} (${p.score.toFixed(2)})`).join('\n  ')}`);
      resolve();
    });
  })));
  if (!dry) writeFileSync(FILE, `// Written by tools/waymarks.mjs. s, x, y, z, yaw, roll, scale.\nexport default {\n${Object.entries(out).map(([id, spots]) => `  ${id}: [\n${spots.map((p) => `    ${JSON.stringify(p).replaceAll(',', ', ')},`).join('\n')}\n  ],`).join('\n')}\n};\n`);
}
