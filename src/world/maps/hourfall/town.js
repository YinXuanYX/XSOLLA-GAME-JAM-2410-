import { made } from '../../../core/made.js';
import { fbm3, noise3, rng } from '../../../core/noise.js';
import { registerPrefab } from '../../prefabs.js';
import { HOUSES, bridge, church, dome, gate, house, monument } from './houses.js';
import { M, Mason, PALE, stone } from './mason.js';
import { S, circles, track } from './route.js';

// Two pieces of town that hang from the sky, ground up and roofs down. Streets follow the line you fly, `ground` is the
// height of the pavement and `wide` how far the town reaches to either side.
const ZONES = [
  { from: S.over + 8, to: S.under + 4, ground: 868, wide: 168, rows: [35, 60, 86, 112, 138], road: 28 },
  { from: S.flip + 4, to: S.flop - 4, ground: 296, wide: 76, rows: [35, 59], road: 27 },
];
const every = 9, samples = ZONES.map(({ from, to }) => Array.from({ length: Math.ceil((to - from) / every) + 1 }, (_, i) => { const p = track.at(Math.min(to, from + i * every)); return [p.x, p.z]; }));
const reach = (zone, x, z) => { let best = Infinity; for (const [a, b] of samples[zone]) best = Math.min(best, (a - x) ** 2 + (b - z) ** 2); return Math.sqrt(best); };

// ---- plan ----
const corners = (b) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), x = b.w / 2, z = b.d / 2; return [[-x, z], [x, z], [x, -z], [-x, -z]].map(([p, q]) => [b.x + p * c + q * s, b.z - p * s + q * c]); };
const apart = (a, b, room) => {
  if (Math.hypot(a.x - b.x, a.z - b.z) > a.far + b.far + room) return true;
  for (const o of [a, b]) for (const turn of [0, Math.PI / 2]) {
    const x = Math.cos(o.yaw + turn), z = -Math.sin(o.yaw + turn), range = (pts) => pts.map(([p, q]) => p * x + q * z), p = range(a.pts), q = range(b.pts);
    if (Math.min(...p) > Math.max(...q) + room || Math.min(...q) > Math.max(...p) + room) return true;
  }
  return false;
};
// Every building: its kind, where the middle of its front stands and which way that front looks.
const plan = () => {
  const PLACES = [];
  const r = rng(1410);
  ZONES.forEach((zone, z) => {
    const taken = [];
    // `front` is a unit vector on the plan, the building lies behind it.
    const add = (name, x, y, front, w, d, room = 0.6, clear = 32) => {
      if (z === 0 && Math.hypot(x - circles.saturn.center[0], y - circles.saturn.center[2]) < 58) return false;   // the square stays open
      const b = { x: x - front[0] * d / 2, z: y - front[1] * d / 2, yaw: Math.atan2(front[0], front[1]), w, d, far: Math.hypot(w, d) / 2 };
      b.pts = corners(b);
      for (const [px, pz] of samples[z]) { const dx = px - b.x, dz = pz - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = Math.abs(dx * c - dz * s) - w / 2, v = Math.abs(dx * s + dz * c) - d / 2; if (Math.hypot(Math.max(u, 0), Math.max(v, 0)) < clear) return false; }
      if (!taken.every((o) => apart(b, o, room))) return false;
      taken.push(b);
      PLACES.push({ name, zone: z, x, z: y, ground: zone.ground, front, s: track.project({ x, y: zone.ground, z: y }, (zone.from + zone.to) / 2, 900, 900) });
      return true;
    };
    if (z === 0) {
      const [cx, , cz] = circles.saturn.center, a = track.at(circles.saturn.s), b = track.at(circles.saturn.to), ex = cx - (a.x + b.x) / 2, ez = cz - (a.z + b.z) / 2, l = Math.hypot(ex, ez), out = [ex / l, ez / l];
      // The church closes the square, opposite the street you come by.
      add('church', cx + out[0] * 101, cz + out[1] * 101, [-out[0], -out[1]], 40, 62);
      for (const [s, side] of [[circles.saturn.to + 330, 1], [circles.saturn.to + 330, -1], [circles.saturn.to + 420, 1], [circles.saturn.to + 260, -1]]) { const p = track.place(s, side * 42, 0), q = track.right(s); if (add('dome', p.x, p.z, [-q.x * side, -q.z * side], 50, 48)) break; }
    }
    for (const row of zone.rows) for (const side of [-1, 1]) {
      let s = zone.from - 4, pick = Math.floor(r() * HOUSES.length);
      while (s < zone.to + 4) {
        const i = pick % HOUSES.length, h = HOUSES[i], p = track.place(Math.min(s + h.w / 2, zone.to), side * (row + r.range(0, row > 40 ? 3 : 0.8)), 0), q = track.right(Math.min(s + h.w / 2, zone.to)), back = row > 40 && r() < 0.5 ? -1 : 1, f = [-q.x * side * back, -q.z * side * back];
        const done = reach(z, p.x, p.z) > row - 9 && add(`house${i}`, back < 0 ? p.x - f[0] * -h.d : p.x, back < 0 ? p.z - f[1] * -h.d : p.z, f, h.w, h.d, 0.15);
        s += done ? h.w + 0.3 + (r() < 0.06 ? 5 : 0) : 5;
        pick += 1 + Math.floor(r() * 3);
      }
    }
    for (const s of z === 0 ? [zone.from + 16, zone.to - 14] : [zone.from + 10, zone.to - 10]) { const p = track.at(s), t = track.tangent(s), f = [-t.x / Math.hypot(t.x, t.z), -t.z / Math.hypot(t.x, t.z)]; PLACES.push({ name: 'gate', zone: z, x: p.x, z: p.z, ground: zone.ground, front: f, s }); }
  });
  // Bridges over the canal, square to it.
  for (const [zone, s] of [[0, S.over + 128], [0, circles.saturn.to + 96], [0, circles.saturn.to + 236], [0, circles.saturn.to + 372], [0, S.under - 92], [1, S.flip + 96], [1, S.flop - 84]]) { const p = track.at(s), t = track.tangent(s), l = Math.hypot(t.x, t.z); PLACES.push({ name: 'bridge', zone, x: p.x, z: p.z, ground: ZONES[zone].ground, front: [t.x / l, t.z / l], s }); }
  const [mx, my, mz] = circles.saturn.center;
  PLACES.push({ name: 'monument', zone: 0, x: mx, z: mz, ground: ZONES[0].ground, front: [0, 1], s: circles.saturn.s });
  return PLACES;
};

// Lamp posts along both kerbs, and round the square.
const lampPosts = () => ZONES.flatMap(({ from, to, ground, road }, z) => {
  const out = [];
  for (let s = from + 24; s < to - 20; s += 27) for (const side of [-1, 1]) { const p = track.place(s, side * (road + 1.5), 0); if (reach(z, p.x, p.z) > road - 2) out.push({ x: p.x, z: p.z, ground, yaw: track.yaw(s) }); }
  return out;
});

// Lindens along the quays and boats on the water: x, z, the way it is turned, and its size.
const CANAL = 13;
const greens = (PLACES) => {
  const r2 = rng(88), TREES = [], BOATS = [];
  ZONES.forEach(({ from, to, ground }, z) => {
  const far = (s, r) => { const p = track.place(s, r, 0); return { x: p.x, z: p.z, clear: reach(z, p.x, p.z) }; }, bridges = PLACES.filter((p) => p.name === 'bridge' && p.zone === z);
  for (let s = from + 40; s < to - 34; s += 11.5) for (const side of [-1, 1]) {
    const p = far(s, side * 18.2);
    if (p.clear > 16.5 && !bridges.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 11) && r2() > 0.08) TREES.push({ ...p, ground, yaw: r2() * 6.3, size: r2.range(0.78, 1.12), kind: Math.floor(r2() * 3) });
    const q = far(s + 5, side * (CANAL - 2.2));
    if (q.clear > 10 && r2() < 0.34 && !bridges.some((b) => Math.hypot(b.x - q.x, b.z - q.z) < 12)) BOATS.push({ ...q, ground, yaw: track.yaw(s + 5) + r2.range(-0.12, 0.12) + (r2() < 0.5 ? Math.PI : 0) });
  }
});
  return { trees: TREES, boats: BOATS };
};

// The whole plan. It takes a moment, so it is drawn when somebody first asks for it.
export const town = () => made('hf town', () => { const places = plan(); return { places, posts: lampPosts(), ...greens(places) }; });

const HIGH = ZONES[0].ground - circles.saturn.center[1] - 25;
export const BUILD = {
  ...Object.fromEntries(HOUSES.map((h, i) => [`house${i}`, (k, detail) => house(k, h, detail)])),
  church, dome, gate, bridge, monument: (k, detail) => monument(k, detail, HIGH),
};
for (const [name, build] of Object.entries(BUILD)) registerPrefab(`hf_${name}`, () => { const k = new Mason(false); build(k, name.startsWith('house') ? 1 : 1); return { meshes: [], geometry: k.collision() }; });

// Turned over: a half turn about x, then about y until the front looks the right way.
export const townProps = () => town().places.map(({ name, x, z, ground, front, s }) => [`hf_${name}`, s, 0, 0, { world: [x, ground, z], yaw: Math.atan2(-front[0], -front[1]), pitch: Math.PI, frame: false, fixed: true }]);

// ---- the rock ----
const CELL = 13;
// Pavement below and bare rock above, on one grid. `full` leaves out what only the eye needs.
export function rock(k, zone) {
  const { ground, wide, from, to, road } = ZONES[zone], pts = samples[zone], xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), pad = wide + 50;
  const x0 = Math.min(...xs) - pad, z0 = Math.min(...zs) - pad, nx = Math.ceil((Math.max(...xs) + pad - x0) / CELL), nz = Math.ceil((Math.max(...zs) + pad - z0) / CELL), at = (i, j) => j * (nx + 1) + i;
  // How far inside the edge each corner of the grid lies.
  const deep = new Float32Array((nx + 1) * (nz + 1)), px = new Float32Array(deep.length), pz = new Float32Array(deep.length), top = new Float32Array(deep.length);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const n = at(i, j), x = x0 + i * CELL, z = z0 + j * CELL;
    px[n] = x + noise3(x * 0.05, z * 0.05, 3) * 6; pz[n] = z + noise3(x * 0.05, z * 0.05, 9) * 6;
    deep[n] = wide - reach(zone, x, z) + fbm3(x * 0.011, z * 0.011, 5, 3) * 46;
    const h = Math.max(0, deep[n]);
    top[n] = ground + 5 + Math.min(1, h / 90) ** 0.62 * wide * 0.52 + (0.5 + fbm3(x * 0.020, z * 0.020, 1, 4)) * Math.min(h, 60) * 0.75;
  }
  const inside = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && deep[at(i, j)] > 0 && deep[at(i + 1, j)] > 0 && deep[at(i, j + 1)] > 0 && deep[at(i + 1, j + 1)] > 0;
  const low = (n) => [px[n], ground, pz[n]], up = (n) => [px[n], top[n], pz[n]];
  const slope = (n) => { const w = nx + 1, l = top[n - 1] ?? top[n], r = top[n + 1] ?? top[n], b = top[n - w] ?? top[n], f = top[n + w] ?? top[n], s = 1 / (2 * CELL); return [(l - r) * s, 1, (b - f) * s]; };
  // Halfway up a cliff the rock swells outwards, the same way for every face that meets there, so no corner gapes.
  const waist = (n) => { const w = nx + 1, gx = (deep[n - 1] ?? deep[n]) - (deep[n + 1] ?? deep[n]), gz = (deep[n - w] ?? deep[n]) - (deep[n + w] ?? deep[n]), l = 3.5 / (Math.hypot(gx, gz) || 1); return [px[n] + gx * l, (ground + top[n]) / 2 + 3, pz[n] + gz * l]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!inside(i, j)) continue;
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), q = [a, b, c, d].map(low), uv = q.map((p) => [p[0], p[2]]);
    k.use(M.COBBLE, { tint: [0.175, 0.160, 0.145], w: 0.62, h: 0.44, seed: 0.3 });
    k.quad(q, uv, { solid: true });
    if (!k.full) continue;
    k.use(M.RUBBLE, { tint: [0.27, 0.235, 0.20], seed: 0.7 });
    k.quad([d, c, b, a].map(up), [d, c, b, a].map((n) => [px[n], pz[n]]), { normals: [d, c, b, a].map(slope) });
    // Cliffs where it ends.
    for (const [di, dj, m, n] of [[0, -1, a, b], [1, 0, b, c], [0, 1, c, d], [-1, 0, d, a]]) if (!inside(i + di, j + dj)) {
      const mid = [m, n].map(waist);
      k.quad([low(m), low(n), mid[1], mid[0]].reverse(), [[0, 0], [CELL, 0], [CELL, 8], [0, 8]].reverse()).quad([mid[0], mid[1], up(n), up(m)].reverse(), [[0, 8], [CELL, 8], [CELL, 16], [0, 16]].reverse());
    }
  }
  if (!k.full) return k;
  // The road, its kerbs and a strip of paler setts down the middle, a hand's breadth proud of the ground.
  const strip = (l, r, y, s, e) => { const A = track.place(s, l, 0).clone(), B = track.place(s, r, 0).clone(), C = track.place(e, r, 0).clone(), D = track.place(e, l, 0).clone(), g = ground - y; return [[A, s, l], [B, s, r], [C, e, r], [D, e, l]].map(([p, u, v]) => ({ p: [p.x, g, p.z], uv: [v, u] })); };
  for (let s = from; s < to; s += 8) {
    const e = Math.min(to, s + 8), lift = 0.10 + ((s - from) / (to - from)) * 0.10;
    for (const [l, r, kind, y] of [[-road, road, 0, lift], [-road - 4.5, -road, 1, lift + 0.22], [road, road + 4.5, 1, lift + 0.22], [-CANAL, CANAL, 2, lift + 0.03], [-CANAL - 0.9, -CANAL, 3, lift + 0.42], [CANAL, CANAL + 0.9, 3, lift + 0.42]]) {
      if (kind === 1 && (reach(zone, track.place(s, l, 0).x, track.place(s, l, 0).z) < road - 1 || reach(zone, track.place(e, r, 0).x, track.place(e, r, 0).z) < road - 1)) continue;
      // Where the canal meets itself its banks stop.
      if (kind === 3) { const m = track.place(s, (l + r) / 2, 0), x = m.x, y2 = m.z, w = track.place(e, (l + r) / 2, 0); if (reach(zone, x, y2) < CANAL - 0.6 || reach(zone, w.x, w.z) < CANAL - 0.6) continue; }
      if (kind === 0) k.use(M.COBBLE, { tint: [0.30, 0.265, 0.225], w: 0.50, h: 0.34, seed: 0.1 }); else if (kind === 2) k.use(M.WATER, { tint: [0.02, 0.05, 0.045] }); else stone(k, PALE, { w: 1.5, h: 1.1 });
      const q = strip(l, r, y, s, e);
      k.quad(q.map((c) => c.p).reverse(), q.map((c) => c.uv).reverse());
      if (kind === 3) for (const x of [l, r]) { const a = track.place(s, x, 0).clone(), b = track.place(e, x, 0).clone(), g = ground - y, w = [[a.x, ground, a.z], [b.x, ground, b.z], [b.x, g, b.z], [a.x, g, a.z]]; k.quad(x === r ? [...w].reverse() : w, [[0, 0], [8, 0], [8, 0.5], [0, 0.5]]); }
      if (kind === 1) { const x = l < 0 ? r : l, a = track.place(s, x, 0).clone(), b = track.place(e, x, 0).clone(), g = ground - y, h = ground; const w = [[a.x, h, a.z], [b.x, h, b.z], [b.x, g, b.z], [a.x, g, a.z]]; k.quad(l < 0 ? w : w.reverse(), [[0, 0], [8, 0], [8, 0.3], [0, 0.3]]); }
    }
  }
  return k;
}
export const zones = ZONES;
for (const z of [0, 1]) registerPrefab(`hf_rock${z}`, () => ({ meshes: [], geometry: rock(new Mason(false), z).collision() }));
export const rockProps = [0, 1].map((z) => [`hf_rock${z}`, ZONES[z].from, 0, 0, { world: [0, 0, 0], fixed: true, frame: false }]);
