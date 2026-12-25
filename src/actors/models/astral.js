import * as THREE from 'three';
import { Loft, flip, grid, lathe, map, strap, tube } from '../shapes.js';
import { bead, brick, dome, ellipse, face, gem, hoop, join, mirrored, moulding, onBall, onFlat, onto, panel, prism, round, rounded, stand, strip, trim } from '../kit.js';
import { CLOTH, PART, SIDE, accent } from '../paint.js';
import { HIP, SHOULDER } from '../skeleton.js';
import { LEG, SHAFT, TORSO, bootSkin, hand, launcher, legSkin, scarfWrap, torsoSkin } from './parts.js';

const PI = Math.PI;
const { clamp, smoothstep: smooth } = THREE.MathUtils;
const [SX, , SZ] = SHOULDER;
const below = (x, high, low) => 1 - smooth(x, low, high);   // 0 above `high`, 1 under `low`

// A mage in a robe cut from the night sky, with gold to hold it together. In a race the sky takes the racer's colour.
// Its base is lighter than the sky, because everything else that is shell gets as much brighter as it is than the base.
const base = { shell: 0x4c33a6, suit: 0x262c5e, trim: 0x7a4cc4, boots: 0x2c1c5a, metal: 0xecb44c, visor: 0xd8f6ff, core: 0x35c6e8 };
const P = {
  sky: [PART.shell, 0x1c1148, 0.7, 0, 0, 'cosmos'],
  pleat: [PART.shell, 0x3b2594, 0.85, 0, 0, 'cloth'],
  velvet: [PART.suit, base.suit, 0.85, 0, 0, 'cloth'],
  lining: [PART.trim, base.trim, 0.6, 0, 0, { of: 'cloth', twist: 0.6 }],
  dim: [PART.trim, 0x3c2470, 0.8, 0, 0, 'cloth'],
  leather: [PART.boots, base.boots, 0.5, 0, 0, 'leather'],
  gold: [PART.metal, base.metal, 0.28, 0.78, 0.08, 'metal'],
  scroll: [PART.metal, 0xb98434, 0.34, 0.75, 0.08, { of: 'filigree', twist: 0.5 }],
  thread: [PART.metal, 0xe6a844, 0.38, 0.55, 0.15, 'metal'],   // spun gold on cloth, which stays bright in the shade
  orb: [PART.trim, 0x9a62e8, 0.3, 0, 0, 'lacquer'],
  void: [PART.boots, 0x050608, 0.95, 0],
  eye: [PART.visor, base.visor, 0.4, 0, 3.6],
  star: [PART.core, 0x8fe4ff, 0.3, 0, 0.75],
};
// A cut stone is deep at its rim and light in the middle.
const stone = (x, y, r) => { const c = new THREE.Color(), rim = new THREE.Color(0x0a4f9c), heart = new THREE.Color(0x3fd0f4); return [PART.core, (v) => c.copy(heart).lerp(rim, smooth(Math.hypot(v.x - x, v.y - y) / r, 0.25, 0.95)), 0.12, 0, 0.32, 'glass']; };
const enamel = (side, scale = 0.8) => accent(side, scale, 0.34, 0.1, 0, 'lacquer');
const silk = (side, scale = 0.8) => [SIDE[side], new THREE.Color(CLOTH[side]).multiplyScalar(scale), 0.62, 0, 0, { of: 'cloth', twist: 0.6 }];

/** A star of n points. Every second one may be shorter. */
const rays = (n, far, near, other = far) => Array.from({ length: n * 2 }, (_, i) => { const a = (i / n) * PI + PI / 2, r = i % 2 ? near : i % 4 ? other : far; return [Math.cos(a) * r, Math.sin(a) * r]; });
/** A drawing round (0, 0) as a cut jewel: every side of it rises to the middle. */
const spark = (place, points, high = 0.007) => {
  const p = new THREE.Vector3(), pos = [...place(0, 0, high, p).toArray()], idx = [];
  points.forEach(([x, y], i) => { pos.push(...place(x, y, -0.001, p).toArray()); idx.push(0, 1 + ((i + 1) % points.length), 1 + i); });
  return { pos, idx, flat: true };
};
/** What one sees of the moon. shade: -1 when it is full, 0 for half of it, toward 1 for the new one. way: the side that is lit. */
const moon = (r, shade, way = 1, n = 8) => [...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n - 0.5) * PI; return [Math.cos(a) * r * way, Math.sin(a) * r]; }), ...Array.from({ length: n - 1 }, (_, i) => { const a = (0.5 - (i + 1) / n) * PI; return [Math.cos(a) * r * way * shade, Math.sin(a) * r]; })];

// ---- the robe ----

// The rings hang in each other like a compass on a ship: a yoke holds the outer one, and that one holds the inner one.
const AT = [0, 1.14, 0.36];
const rig = { wing0L: ['spine', ...AT], wing1L: ['wing0L', ...AT], rotor0: ['wing0L', ...AT], rotor1: ['wing1L', ...AT] };
// The tails are longer than those of a coat, so their joints lie further apart.
const WAIST = 1.045, ROWS = [1.03, 0.76, 0.5], CHAINS = [0.5, 1.5];
CHAINS.forEach((a, c) => ROWS.forEach((y, r) => { rig[`tail${c}${r}L`] = [r ? `tail${c}${r - 1}L` : 'hips', -Math.sin(a) * 0.17, y, Math.cos(a) * 0.13]; }));

const rows = (y) => { const drop = ROWS[0] - y, low = smooth(drop, 0.12, 0.4), tip = smooth(drop, 0.4, 0.66); return [1 - low, low - tip, tip]; };
const robeSkin = (v) => {
  if (v.y > ROWS[0] - 0.004) return ['hips', 1];
  const across = smooth(Math.atan2(-v.x, v.z), ...CHAINS);
  return rows(v.y).flatMap((w, r) => [`tail0${r}L`, w * (1 - across), `tail1${r}L`, w * across]);
};
const stoleSkin = (v) => (v.y > ROWS[0] - 0.004 ? ['hips', 1] : rows(v.y).flatMap((w, r) => [`tail0${r}L`, w / 2, `tail0${r}R`, w / 2]));
// What hangs before a leg lies round it, or it would stand up like a board when the knee does.
const apronSkin = (v) => { const w = below(v.y, 1.02, 0.95), low = below(v.y, 0.62, 0.42) * 0.8; return ['hips', 1 - w, 'thighL', w * (1 - low), 'shinL', w * low]; };
const apron = (x, y, more, out) => { const d = Math.max(0, 1.03 - y), a = 1.35 - 1.95 * x, r = 0.074 + 0.03 * smooth(d, 0, 0.12) + 0.045 * d + 0.11 * d * d + more; return out.set(HIP[0] - 0.012 - Math.sin(a) * r, y, 0.002 - Math.cos(a) * r); };

// How far the robe stands off the body: a is 0 behind and PI in front. Narrow at the hips, wide at the hem.
function robe(a, y, more, out) {
  const d = Math.max(0, WAIST - y), hip = smooth(d, 0, 0.18), s = Math.sin(a), c = Math.cos(a), round = 1 + 0.16 * Math.min(1, d / 0.3) * (2 * s * c) ** 2;
  return out.set(-s * (0.156 + 0.03 * hip + 0.05 * d + 0.13 * d * d + more) * round, y, 0.002 + c * ((c > 0 ? 0.124 + 0.026 * hip + 0.05 * d + 0.07 * d * d : 0.12 + 0.02 * hip + 0.05 * d) + more) * round);
}

// A cloth as a place for drawings: x runs over it from the back to the front and y from the hem to the waist, both from 0 to 1.
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _n = new THREE.Vector3();
const drape = (at) => (x, y, lift, out) => {
  const e = 2e-3;
  _p.copy(at(Math.min(1, x + e), y, _n)).sub(at(Math.max(0, x - e), y, _q));
  at(x, Math.min(1, y + e), _n).sub(at(x, Math.max(0, y - e), _q));
  _n.cross(_p).normalize();
  _p.copy(_n);
  return at(x, y, out).addScaledVector(_p, lift);
};
const span = (place, [x0, y0], [x1, y1], n = 12) => { let far = 0; for (let i = 0; i <= n; i++) { const t = i / n; place(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0, _a); if (i) far += _a.distanceTo(_b); _b.copy(_a); } return far; };
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
/** A drawing in metres on such a cloth, with its middle at (x0, y0). */
const sewn = (place, x0, y0) => { const w = span(place, [0, y0], [1, y0]), h = span(place, [x0, 0], [x0, 1]); return (x, y, lift, out) => place(x0 + x / w, y0 + y / h, lift, out); };

const CROWN = 0.74;   // how much of a fold is its round outside. The rest is the pleat between two of them
const wave = (s) => { const c = s - Math.floor(s); return c < CROWN ? Math.sin((c / CROWN) * PI) ** 0.7 : -0.55 * Math.sin(((c - CROWN) / (1 - CROWN)) * PI); };

/** One tail: folds of sky with a pleat between them, a lining, and gold round its edge. */
function tail(b, { on, folds, hem, skin, top = WAIST, deep = 0.034, lining = P.lining, edge = 0.024, foot = 0.044, nv = 10 }) {
  const n = folds - 1 + CROWN, place = drape((x, y, out) => on(x, hem(x) + (top - hem(x)) * y, (0.003 + deep * (1 - y) ** 1.2) * wave(x * n), out));
  for (let i = 0; i < folds; i++) {
    b.add(strip(place, [i / n, (i + CROWN) / n], [0, 1], [0], 5, nv), P.sky, skin);
    if (i < folds - 1) b.add(strip(place, [(i + CROWN) / n, (i + 1) / n], [0, 1], [0], 2, nv), P.pleat, skin);
    const spot = sewn(place, (i + CROWN / 2) / n, 0.15);
    b.add(spark(spot, rays(4, 0.027, 0.0075, 0.018)), P.thread, skin);
  }
  b.add(flip(strip(place, [0, 1], [0, 1], [-0.004], folds * 5, nv - 2)), lining, skin);
  b.add(border(place, edge, foot, folds * 5, nv), P.thread, skin);
}

/** A flat border down one side of a cloth, along its hem and up the other side. */
function border(place, edge, foot, nu, nv, rise = 0.006) {
  const path = [], profile = [[0, -0.005], [0, rise * 0.6], [0.1, rise], [0.94, rise], [1, -0.005]];
  for (let i = nv; i > 0; i--) path.push([0, i / nv]);
  for (let i = 0; i <= nu; i++) path.push([i / nu, 0]);
  for (let i = 1; i <= nv; i++) path.push([1, i / nv]);
  const inner = path.map(([x, y]) => { const side = edge / span(place, [0, y], [1, y]); return [clamp(x, side, 1 - side), Math.max(y, foot / span(place, [x, 0], [x, 1]))]; });
  return grid(path.length - 1, profile.length - 1, (u, v, out) => { const i = Math.round(u * (path.length - 1)), [f, lift] = profile[Math.round(v * (profile.length - 1))]; return place(path[i][0] + (inner[i][0] - path[i][0]) * f, path[i][1] + (inner[i][1] - path[i][1]) * f, lift, out); });
}

function skirts(b) {
  b.apart(3, () => {
    b.both((side) => {
      tail(b, { on: (x, y, more, out) => robe(0.98 + 1.2 * x, y, more - 0.006 + 0.022 * smooth(x, 0.6, 1) * below(y, 1.0, 0.8), out), folds: 3, hem: (x) => 0.17 + 0.22 * x * x, skin: robeSkin, lining: silk(side) });
      tail(b, { on: (x, y, more, out) => robe(0.03 + 1.05 * x, y, more + 0.004, out), folds: 3, hem: (x) => 0.27 - 0.14 * x ** 1.4, skin: robeSkin });
      tail(b, { on: apron, top: 1.03, folds: 3, hem: (x) => 0.37 + 0.08 * x, skin: apronSkin, deep: 0.016, lining: P.dim });
    });
    // A short tongue before the legs, half of it on each.
    const flap = drape((x, y, out) => { const h = 0.62 + 0.05 * Math.abs(2 * x - 1) + (1.03 - 0.62 - 0.05 * Math.abs(2 * x - 1)) * y, d = 1.03 - h; return out.set((2 * x - 1) * (0.04 + 0.05 * d), h, -0.112 - 0.05 * smooth(d, 0, 0.1) * 0.5 - 0.03 * d); });
    const flapSkin = (v) => { const w = below(v.y, 1.01, 0.9) * 0.45; return ['hips', 1 - 2 * w, 'thighL', w, 'thighR', w]; };
    b.add(strip(flap, [0, 1], [0, 1], [0], 4, 6), P.velvet, flapSkin);
    b.add(flip(strip(flap, [0, 1], [0, 1], [-0.004], 4, 5)), P.dim, flapSkin);
    b.add(border(flap, 0.014, 0.02, 6, 6), P.thread, flapSkin);
    b.add(spark(sewn(flap, 0.5, 0.3), rays(8, 0.056, 0.014, 0.03).map(([x, y]) => [x * 0.62, y])), P.thread, flapSkin);
    // A stole down the middle of the back with the moon on it, from new to full and back.
    const high = 1.022, wide = (h) => 0.054 + 0.03 * (high - h) / 0.7, low = (x) => 0.36 - 0.06 * (1 - Math.abs(2 * x - 1));
    const on = (x, h, out) => { robe(0, h, 0.018 + 0.024 * (high - h), out); out.x = x; return out; }, place = drape((x, y, out) => { const h = low(x) + (high - low(x)) * y; return on((1 - 2 * x) * wide(h), h, out); });
    b.add(strip(place, [0, 1], [0, 1], [0], 4, 10), P.velvet, stoleSkin);
    b.add(flip(strip(place, [0, 1], [0, 1], [-0.004], 4, 10)), P.lining, stoleSkin);
    b.add(border(place, 0.018, 0.026, 6, 10), P.thread, stoleSkin);
    for (const [h, r, shade, way] of [[0.92, 0.022, 0.45, -1], [0.8, 0.027, 0, -1], [0.66, 0.036, -1, 1], [0.525, 0.03, 0, 1], [0.415, 0.026, 0.45, 1]]) {
      const spot = (x, y, lift, out) => { on(-x, h + y, out).z += lift; return out; };
      b.add(panel(spot, moon(r, shade, way), { height: 0.008, bevel: 0.0025, sink: 0.002, inner: 1 }), P.thread, stoleSkin);
      if (shade > -1) b.add(trim(spot, ellipse(r + 0.001, r + 0.001, 16), { width: 0.004, height: 0.005, step: 1 }), P.thread, stoleSkin);
    }
  });
}

// ---- the body ----

const GIRDLE = new Loft([[0.98, 0.186, 0.148, 0.156, 0, 0.002, 2.2], [1.03, 0.174, 0.135, 0.143, 0, 0.002, 2.2], [1.08, 0.158, 0.123, 0.128, 0, 0.002, 2.2]]);
const YOKE = new Loft([
  [1.12, 0.15, 0.114, 0.112, 0, 0, 2.3],
  [1.2, 0.162, 0.128, 0.126, 0, 0, 2.35],
  [1.3, 0.184, 0.14, 0.145, 0, 0, 2.4],
  [1.38, 0.192, 0.137, 0.15, 0, 0.003, 2.4],
  [1.42, 0.18, 0.121, 0.14, 0, 0.007, 2.3],
  [1.455, 0.152, 0.103, 0.122, 0, 0.012, 2.1],
  [1.485, 0.117, 0.088, 0.102, 0, 0.016, 2],
]);

function body(b) {
  b.add(TORSO.mesh(28, 14, { k0: 1.0, k1: 1.49, offset: 0.006 }), P.sky, torsoSkin);
  const seat = new Loft([[0.835, 0.05, 0.05, 0.06], [0.86, 0.11, 0.082, 0.094, 0, 0.002, 2.3], [0.91, 0.158, 0.096, 0.112, 0, 0.004, 2.5], [0.97, 0.158, 0.106, 0.116, 0, 0.002, 2.4], [1.04, 0.145, 0.105, 0.11, 0, 0, 2.2]]);
  b.add(seat.mesh(20, 5, { capStart: true }), P.velvet, 'hips');

  // A sash, and over it the girdle with a compass for a buckle.
  b.add(new Loft([[1.045, 0.16, 0.125, 0.127, 0, 0.001, 2.25], [1.09, 0.151, 0.118, 0.117, 0, 0, 2.2], [1.13, 0.153, 0.119, 0.117, 0, 0, 2.2], [1.14, 0.143, 0.108, 0.107, 0, 0, 2.2]], { relief: (a, k) => 0.0045 * Math.sin(k * 210 + Math.sin(a * 2 + 0.6) * 1.9) }).mesh(28, 11), P.lining, torsoSkin);
  const belt = (n, y = 0) => Array.from({ length: n }, (_, i) => { const a = (i / 20) * PI * 2 - PI; return [a, 1.034 - 0.01 * smooth(Math.cos(a), 0, 1) + y]; });
  b.add(strap(GIRDLE, belt(21), 0.052, 0.009, 36), P.leather, 'hips');
  for (const y of [-0.024, 0.024]) b.add(bead(round(GIRDLE), belt(20, y), 0.0055, { closed: true, lift: 0.007, steps: 40 }), P.gold, 'hips');
  const buckle = onto(GIRDLE, 0, 1.026);
  b.add(panel(buckle, ellipse(0.046, 0.046, 24), { height: 0.016, bevel: 0.004, inner: 1, step: 1 }), P.velvet, 'hips');
  b.add(trim(buckle, ellipse(0.05, 0.05, 24), { width: 0.009, height: 0.024, step: 1 }), P.gold, 'hips');
  b.add(spark((x, y, lift, out) => buckle(x, y, lift + 0.0165, out), rays(8, 0.041, 0.011, 0.026), 0.012), P.thread, 'hips');
  b.both(() => { for (const a of [-0.62, -1.12, -1.62, -2.12, -2.62]) { const spot = onto(GIRDLE, a, 1.03 + 0.004 * smooth(-a, 0, 1.5)); b.add(spark((x, y, lift, out) => spot(x, y, Math.max(0.0095, lift), out), rays(4, 0.021, 0.008), 0.017), P.thread, 'hips'); } });
}

const PETAL = rounded(mirrored([[0, 0.05], [0.034, 0.05], [0.041, 0.012, 0.02], [0.027, -0.032, 0.016], [0, -0.07]]), 0, 2);
/** The mantle on the chest: a broad collar, and petals of gold and enamel that hang from it before and behind. */
function mantle(b) {
  const place = (x, y, lift, out) => YOKE.point(x, 1.392 + 0.014 * Math.abs(Math.sin(x)) + y, lift, out);
  for (const [from, to] of [[-1.1, 1.1], [PI - 1.1, PI + 1.1]]) {
    b.add(moulding(place, [from, to], [[-0.02, 0], [-0.02, 0.014], [-0.014, 0.018], [-0.006, 0.018], [-0.002, 0.013], [0.036, 0.013], [0.04, 0.018], [0.05, 0.016], [0.054, 0.006], [0.084, 0.008], [0.086, -0.004]], 22), P.scroll, 'chest');
    for (const y of [-0.014, 0.045]) b.add(bead(place, Array.from({ length: 9 }, (_, i) => [from + ((to - from) * i) / 8, y]), 0.0055, { lift: 0.015, steps: 22, sides: 5 }), P.gold, 'chest');
  }
  b.both((side) => {
    for (const [a, k, size, paint, off] of [[-0.52, 1.33, 0.92, enamel(side), 0], [-0.82, 1.335, 0.96, P.scroll, 0.005], [-1.12, 1.338, 0.94, enamel(side), 0], [-2.68, 1.325, 1.02, enamel(side), 0], [-2.32, 1.33, 1.02, P.scroll, 0.005], [-1.99, 1.335, 0.96, enamel(side), 0]]) {
      const spot = onto(YOKE, a, k), raised = (x, y, lift, out) => spot(x, y, lift + off, out), shape = PETAL.map(([x, y]) => [x * size, y * size]);
      b.add(panel(raised, shape, { height: 0.009, bevel: 0.0035, inner: 1, step: 0.03, dome: 0.004 }), paint, 'chest');
      b.add(trim(raised, shape, { width: 0.0062, height: 0.0135, step: 0.03 }), P.gold, 'chest');
    }
  });
  // The breastplate: a stone in the middle of a sun.
  const chest = onto(YOKE, 0, 1.29), plate = rounded(mirrored([[0, 0.092], [0.05, 0.09], [0.08, 0.055], [0.08, 0.01], [0.055, -0.05], [0.026, -0.105], [0, -0.165]]), 0.012), sun = (x, y, lift, out) => chest(x, y + 0.018, lift, out);
  b.add(panel(chest, plate, { height: 0.016, bevel: 0.005, dome: 0.003 }), P.scroll, 'chest');
  b.add(trim(chest, plate, { width: 0.008, height: 0.022 }), P.gold, 'chest');
  b.add(spark((x, y, lift, out) => sun(x, y, lift + 0.0175, out), rays(12, 0.07, 0.036, 0.055), 0.016), P.thread, 'chest');
  b.add(panel(sun, ellipse(0.0415, 0.0415, 24), { height: 0.028, bevel: 0.004, inner: 1, step: 1 }), P.velvet, 'chest');
  b.add(trim(sun, ellipse(0.043, 0.043, 24), { width: 0.007, height: 0.033, step: 1 }), P.gold, 'chest');
  b.add(gem([0, 1.309, -0.1715], [0, 0.02, -1], 0.035, { sides: 10, high: 0.02 }), stone(0, 1.309, 0.035), 'chest');
  // Behind there is a smaller one, which also holds the yoke of the rings.
  const nape = onto(YOKE, PI, 1.27), shield = rounded(mirrored([[0, 0.12], [0.036, 0.115], [0.054, 0.03], [0.044, -0.03], [0, -0.1]]), 0.01);
  b.add(panel(nape, shield, { height: 0.016, bevel: 0.005 }), P.scroll, 'chest');
  b.add(trim(nape, shield, { width: 0.0075, height: 0.022 }), P.gold, 'chest');
  b.add(spark((x, y, lift, out) => nape(x, y + 0.012, lift + 0.0165, out), rays(8, 0.072, 0.016, 0.036).map(([x, y]) => [x * 0.62, y]), 0.01), P.thread, 'chest');
}

/** What a stargazer carries: phials of starlight on the left and an astrolabe on the right, before the thighs. */
function tools(b, side) {
  const cord = (x, y) => b.add(tube([[x, 1.022, -0.128], [x - 0.002, 0.985, -0.135], [x - 0.004, y, -0.128]], 0.0032, { sides: 4, steps: 5 }), P.leather, apronSkin);
  if (side === 'L') return [[-0.118, 0.94], [-0.152, 0.905]].forEach(([x, y], i) => {
    const at = [x - 0.004, y - 0.062, -0.127 + i * 0.012];
    cord(x, y);
    b.add(stand(lathe([[0, 0], [0.011, 0.002], [0.0155, 0.011], [0.0155, 0.032], [0.008, 0.043], [0.007, 0.05]], 10), at, [0, 1, 0]), i ? P.star : P.orb, apronSkin);
    b.add(stand(lathe([[0.0095, 0.046], [0.0105, 0.049], [0.0105, 0.059], [0.006, 0.064], [0, 0.065]], 10), at, [0, 1, 0]), P.gold, apronSkin);
    b.add(stand(hoop(0.0172, 0.0148, 0.0045, 12), [at[0], at[1] + 0.02, at[2]], [0, 1, 0]), P.gold, apronSkin);
  });
  const at = [-0.137, 0.895, -0.13], way = [-0.42, 0.06, -1], disc = (part, off = 0) => b.add(face(part, [at[0] - 0.39 * off, at[1], at[2] - 0.92 * off], way), P.gold, apronSkin);
  cord(-0.128, 0.935);
  b.add(face(prism(ellipse(0.036, 0.036, 22), 0.007, { bevel: 0.002 }), at, way), P.velvet, apronSkin);
  disc(prism(ellipse(0.041, 0.041, 22), 0.01, { bevel: 0.002, holes: [ellipse(0.033, 0.033, 22)] }));
  disc(prism(ellipse(0.02, 0.02, 16), 0.005, { bevel: 0.0015, holes: [ellipse(0.0155, 0.0155, 16)] }), 0.006);
  disc(prism(rays(4, 0.034, 0.005, 0.034), 0.004, { bevel: 0.001 }), 0.0075);
}

// ---- arms and legs ----

const sleeveSkin = (v) => { const w = smooth(v.y, 1.03, 1.24); return ['upperL', w, 'foreL', 1 - w]; };
const GAUNTLET = new Loft([
  [0.9, 0.034, 0.034, 0.034, SX, SZ], [0.95, 0.042, 0.043, 0.043, SX, SZ], [1.05, 0.05, 0.05, 0.052, SX, SZ], [1.12, 0.052, 0.051, 0.054, SX, SZ], [1.2, 0.05, 0.05, 0.052, SX, SZ],
]);
const BELL = new Loft([
  [1.0, 0.1, 0.092, 0.124, SX, SZ + 0.01],
  [1.08, 0.088, 0.083, 0.102, SX, SZ + 0.005],
  [1.16, 0.076, 0.074, 0.082, SX, SZ],
  [1.26, 0.068, 0.07, 0.072, SX, SZ],
  [1.38, 0.068, 0.07, 0.071, SX, SZ],
  [1.45, 0.058, 0.06, 0.062, SX, SZ],
  [1.485, 0.036, 0.038, 0.04, SX, SZ],
  [1.5, 0.004, 0.004, 0.004, SX, SZ],
]);

function arm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  const hem = (a) => 1.05 - 0.045 * smooth(-Math.cos(a), -0.4, 1), sleeve = (a, y, lift, out) => BELL.point(a, hem(a) + (1.5 - hem(a)) * y, lift + 0.008 * (1 - y) ** 3 * Math.sin(a * 7), out);
  b.add(strip(sleeve, [-PI, PI], [0, 1], [0], 26, 12, true), P.sky, sleeveSkin);
  b.add(flip(strip(sleeve, [-PI, PI], [0, 0.4], [-0.005], 26, 4, true)), silk(side), sleeveSkin);
  b.add(moulding(sleeve, [-PI, PI], [[0, -0.005], [-0.004, 0.004], [0.004, 0.008], [0.05, 0.007], [0.056, 0]], 26, true), P.gold, sleeveSkin);
  b.add(moulding(sleeve, [-PI, PI], [[0.07, 0], [0.072, 0.004], [0.115, 0.004], [0.117, 0]], 26, true), silk(side), sleeveSkin);
  // The gauntlet.
  b.add(GAUNTLET.mesh(16, 8), P.leather, (v) => (v.y > 1.12 ? sleeveSkin(v) : ['foreL', 1]));
  const guard = onto(GAUNTLET, -PI / 2, 1.005), shape = rounded(mirrored([[0, 0.085], [0.036, 0.07], [0.052, 0.02], [0.044, -0.07], [0, -0.076]]), 0.01);
  b.add(panel(guard, shape, { height: 0.012, bevel: 0.0045, inner: 2 }), P.scroll, 'foreL');
  b.add(trim(guard, shape, { width: 0.0065, height: 0.017 }), P.gold, 'foreL');
  b.add(strap(GAUNTLET, [[-PI, 0.922], [-PI / 2, 0.922], [0, 0.922], [PI / 2, 0.922], [PI, 0.922]], 0.014, 0.008, 18), P.gold, 'foreL');
  launcher(b, side);
  hand(b, { glove: P.leather, back: P.gold });

  // Three tiers over the shoulder, the points of which turn up.
  const tier = (r, size, shift, paint, under) => {
    const ball = onBall([SX + 0.012, 1.4, SZ], [r + 0.008, r, r + 0.018], [-0.78, 0.63, 0], [0.63, 0.78, 0]), flare = (x, y, lift, out) => ball(x, y + shift, lift + 1.1 * Math.max(0, -y - 0.02) ** 1.5 + 1.2 * Math.max(0, Math.abs(x) - 0.06) ** 1.5, out);
    const shape = rounded(mirrored([[0, 0.06], [0.07, 0.05], [0.118, 0.006], [0.088, -0.048], [0.04, -0.074], [0, -0.135]].map(([x, y]) => [x * size, y * size])), 0.008);
    b.add(panel(flare, shape, { height: 0.011, bevel: 0.004, inner: 2, step: 0.024 }), paint, 'padL');
    b.add(trim(flare, shape, { width: 0.009, height: 0.017, step: 0.024 }), P.gold, 'padL');
    b.add(flip(panel((x, y, lift, out) => flare(x, y, -lift - 0.003, out), shape, { height: 0.002, bevel: 0.001, sink: 0.003, inner: 1, step: 0.03 })), under, 'padL');
  };
  // In flight they are seen from below.
  tier(0.088, 1.1, -0.012, P.scroll, enamel(side));
  tier(0.104, 0.9, 0.004, enamel(side), P.dim);
  tier(0.119, 0.58, 0.02, P.scroll, P.dim);
  b.group = 0;
}

const SHOE = new Loft([
  [-0.236, 0.003, 0.003, 0.003, HIP[0], 0.064, 2],
  [-0.222, 0.012, 0.011, 0.01, HIP[0], 0.053, 2],
  [-0.19, 0.027, 0.022, 0.018, HIP[0], 0.038, 2.2],
  [-0.14, 0.042, 0.034, 0.022, HIP[0] - 0.002, 0.031, 2.4],
  [-0.09, 0.047, 0.046, 0.024, HIP[0] - 0.003, 0.033, 2.4],
  [-0.03, 0.043, 0.067, 0.026, HIP[0], 0.036, 2.3],
  [0.03, 0.039, 0.075, 0.028, HIP[0], 0.038, 2.2],
  [0.065, 0.037, 0.063, 0.028, HIP[0], 0.038, 2.2],
  [0.088, 0.025, 0.041, 0.022, HIP[0], 0.038, 2.1],
  [0.094, 0.004, 0.006, 0.006, HIP[0], 0.038, 2],
], { axis: 'z' });

function leg(b) {
  b.add(LEG.mesh(14, 11), P.velvet, legSkin);
  b.add(SHAFT.mesh(14, 6, { offset: 0.002 }), P.leather, bootSkin);
  // Greaves before and behind, which is what one sees of the legs in flight.
  for (const [a, k, shape] of [
    [0, 0.25, mirrored([[0, 0.17], [0.034, 0.12], [0.07, 0.1], [0.072, -0.05], [0.05, -0.11], [0, -0.135]])],
    [PI, 0.235, mirrored([[0, 0.11], [0.05, 0.14], [0.084, 0.12], [0.08, -0.04], [0.05, -0.1], [0, -0.13]])],
  ]) {
    const place = onto(SHAFT, a, k), cut = rounded(shape, 0.01, 1);
    b.add(panel(place, cut, { height: 0.013, bevel: 0.005, inner: 2, step: 0.024 }), P.scroll, 'shinL');
    b.add(trim(place, cut, { width: 0.008, height: 0.018, step: 0.024 }), P.gold, 'shinL');
  }
  b.add(SHOE.mesh(14, 13), P.leather, 'footL');
  // A star on each sole and the moon under each heel.
  const sole = mirrored([[0, 0.226], [0.02, 0.196], [0.04, 0.15], [0.05, 0.1], [0.046, 0.04], [0.037, -0.01], [0.037, -0.06], [0.028, -0.09], [0, -0.1]]);
  const under = (x, y, lift, out) => out.set(HIP[0] - 0.002 + x, 0.014 + 0.05 * smooth(y, 0.12, 0.24) ** 1.6 - lift, -y);
  b.add(panel(under, sole, { height: 0.014, bevel: 0.004, inner: 2, step: 0.03 }), P.lining, 'footL');
  b.add(trim(under, sole, { width: 0.009, height: 0.018, step: 0.03 }), P.thread, 'footL');
  // Gold on the toe and round the ankle.
  const shoe = round(SHOE);
  b.add(moulding(shoe, [-1.75, 1.75], [[-0.236, 0.001], [-0.2, 0.004], [-0.165, 0.004], [-0.16, 0]], 10), P.scroll, 'footL');
  b.add(bead(shoe, [[-1.75, -0.162], [-0.9, -0.158], [0, -0.135], [0.9, -0.158], [1.75, -0.162]], 0.0042, { lift: 0.003, steps: 14, sides: 5 }), P.gold, 'footL');
  b.add(strap(SHAFT, [[-PI, 0.105], [-PI / 2, 0.098], [0, 0.092], [PI / 2, 0.098], [PI, 0.105]], 0.016, 0.009, 18), P.gold, bootSkin);
  b.add(spark((x, y, lift, out) => under(x, y + 0.095, lift + 0.0145, out), rays(8, 0.066, 0.013, 0.032).map(([x, y]) => [x * 0.62, y])), P.thread, 'footL');
  b.add(panel((x, y, lift, out) => under(-y, -0.056 + x, lift, out), moon(0.026, 0.3, -1), { height: 0.0185, bevel: 0.003, inner: 1 }), P.thread, 'footL');
}

// ---- the head ----

const HOOD = new Loft([
  [1.545, 0.118, 0.112, 0.132, 0, 0.004, 2.1],
  [1.6, 0.134, 0.144, 0.146, 0, 0.002, 2.2],
  [1.67, 0.141, 0.162, 0.155, 0, 0, 2.3],
  [1.735, 0.133, 0.166, 0.154, 0, 0.004, 2.2],
  [1.785, 0.111, 0.148, 0.14, 0, 0.012, 2.1],
  [1.822, 0.081, 0.108, 0.114, 0, 0.034, 2],
  [1.85, 0.052, 0.062, 0.08, 0, 0.07, 2],
  [1.87, 0.03, 0.034, 0.046, 0, 0.11, 2],
  [1.884, 0.012, 0.014, 0.018, 0, 0.145, 2],
  [1.888, 0.001, 0.001, 0.001, 0, 0.155, 2],
]), TOP = HOOD.k1;
// Half of the opening of the hood, as an angle, at a height.
const gap = (y) => 0.5 + 0.2 * smooth(y, 1.55, 1.64) - 0.7 * smooth(y, 1.68, 1.79) ** 1.4;

function hood(b) {
  // Below it lies on the shoulders, and gives way when the head tips back.
  const skin = (v) => { const w = below(v.y, 1.72, 1.545) * smooth(v.z, 0, 0.13) * 0.4; return ['head', 1 - w, 'neck', w * 0.6, 'chest', w * 0.4]; };
  // On Low the two edges of so thin a band would melt into one. Points of different bones are kept apart there, so one edge names another bone first.
  const seam = (v) => { const list = skin(v); return v.x > 0 ? ['neck', Math.max(2e-4, list[3]), 'head', list[1], 'chest', list[5]] : list; };
  const cloth = (x, y, lift, out) => { const k = 1.545 + (TOP - 1.545) * y, g = Math.max(0.001, gap(k)); return HOOD.point(g + (2 * PI - 2 * g) * x, k, lift, out); };
  b.add(strip(cloth, [0, 1], [0, 1], [0], 30, 24), P.sky, skin);
  b.add(flip(strip(cloth, [0, 1], [0, 0.76], [-0.008], 24, 8)), P.void, skin);
  b.both(() => { b.add(strap(HOOD, Array.from({ length: 11 }, (_, i) => { const k = 1.548 + (i / 10) * 0.246; return [-Math.max(0, gap(k)) - 0.03, k]; }), 0.018, 0.008, 22), P.gold, 'head'); });
  // A band from the brow over the crown to the nape, and a cap on the peak.
  for (const [a, ks] of [[0, [1.795, 1.81, 1.83, 1.85, 1.868]], [PI, [1.55, 1.6, 1.66, 1.72, 1.77, 1.81, 1.845, 1.866, 1.88]]]) b.add(strap(HOOD, ks.map((k) => [a, k]), 0.022, 0.006, 26), P.gold, seam);
  b.add(stand(lathe([[0.0004, -0.006], [0.029, -0.006], [0.032, 0], [0.027, 0.01], [0.018, 0.028], [0.0004, 0.064]], 12), [0, 1.866, 0.114], [0, 0.42, 1]), P.gold, 'head');
  // Nobody is in there. Two stars look out, and a few more hang where a face would be.
  b.add(new Loft([[1.52, 0.08, 0.05, 0.09], [1.6, 0.105, 0.05, 0.12], [1.7, 0.108, 0.06, 0.12], [1.78, 0.08, 0.06, 0.09], [1.8, 0.01, 0.01, 0.01]]).mesh(16, 8), P.void, 'head');
  b.both(() => { b.add(face(prism(rays(4, 0.0125, 0.0055, 0.034).map(([x, y]) => [x, y + Math.max(0, x) * 0.1]), 0.006, { bevel: 0.002 }), [-0.038, 1.676, -0.08], [-0.12, 0, -1]), P.eye, 'head'); });
  const chart = [[-0.066, 1.735], [-0.03, 1.752], [0.012, 1.733], [0.055, 1.745], [0.0, 1.7], [0.012, 1.645], [-0.014, 1.622], [0.034, 1.605], [-0.052, 1.612]], z = -0.098;
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [5, 6], [5, 7], [6, 8]]) b.add(tube([[...chart[i], z], [...chart[j], z]], 0.0011, { sides: 3, steps: 1, caps: false }), P.gold, 'head');
  chart.forEach(([x, y], i) => b.add(stand(dome(0.0032 + 0.0018 * (i % 3 === 2), 0.004, 7, 2), [x, y, z], [0, 0, -1]), P.gold, 'head'));
}

// ---- the rings ----

/** A ring round AT with marks on it, its outer edge kept apart like the seam of the hood. */
function orbit(b, r, wide, thick, marks, spin, hold) {
  const skin = (v) => (Math.hypot(v.x, v.y - AT[1]) > r ? [hold, 2e-4, spin, 1] : [spin, 1]);
  b.add(map(prism(ellipse(r + wide / 2, r + wide / 2, 44), thick, { bevel: 0.0025, holes: [ellipse(r - wide / 2, r - wide / 2, 44)] }), (v) => v.set(v.x + AT[0], v.y + AT[1], v.z + AT[2])), P.thread, skin);
  for (let i = 0; i < marks; i++) { const a = (i / marks) * PI * 2; b.add(face(brick([wide * 1.25, 0.006, thick + 0.007], { bevel: 0.0015 }), [AT[0] + Math.cos(a) * r, AT[1] + Math.sin(a) * r, AT[2]], [0, 0, 1], [-Math.sin(a), Math.cos(a), 0]), P.gold, spin); }
}
const planet = (b, a, r, size, paint, spin) => b.add(map(lathe(Array.from({ length: 9 }, (_, i) => { const t = (i / 8 - 0.5) * PI; return [Math.max(0.0002, Math.cos(t) * size), Math.sin(t) * size]; }), 14), (v) => v.add(_a.set(AT[0] + Math.cos(a) * r, AT[1] + Math.sin(a) * r, AT[2]))), paint, spin);

const OUTER = 0.226, INNER = 0.166;
function rings(b) {
  b.apart(4, () => {
    orbit(b, OUTER, 0.022, 0.01, 24, 'rotor0', 'wing0L');
    orbit(b, INNER, 0.017, 0.009, 0, 'rotor1', 'wing1L');
    planet(b, 1.2, OUTER, 0.025, P.star, 'rotor0');
    b.add(stand(hoop(0.04, 0.031, 0.003, 22, 0.001), [Math.cos(1.2) * OUTER, AT[1] + Math.sin(1.2) * OUTER, AT[2]], [0.45, 0.35, 1]), P.gold, 'rotor0');
    planet(b, 3.9, OUTER, 0.019, P.orb, 'rotor0');
    planet(b, 0.4, INNER, 0.021, P.orb, 'rotor1');
    for (const y of [1, -1]) b.add(tube([[0, AT[1] + y * (INNER - 0.002), AT[2]], [0, AT[1] + y * (OUTER + 0.002), AT[2]]], 0.006, { sides: 6, steps: 2 }), P.gold, 'wing0L');
    b.both(() => {
      b.add(tube([[-0.02, 1.145, 0.13], [-0.08, 1.12, 0.165], [-0.16, 1.085, 0.225], [-0.222, 1.09, 0.3], [-OUTER - 0.012, AT[1], AT[2]]], (t) => [0.0105 - 0.003 * t, 0.0105 - 0.003 * t], { sides: 6, steps: 12 }), P.gold, 'spine');
      b.add(stand(lathe([[0, -0.016], [0.013, -0.013], [0.016, 0], [0.013, 0.013], [0, 0.016]], 10), [-OUTER - 0.012, AT[1], AT[2]], [1, 0, 0]), P.gold, 'spine');
    });
    b.add(stand(prism(ellipse(0.034, 0.034, 20), 0.018, { bevel: 0.004 }), [0, 1.145, 0.132], [0, 1, 0]), P.gold, 'spine');
  });
}

export default {
  base,
  skins: {
    astral: { wash: 1, fx: [0xa24dff, 0x35e6dc] },
    'astral-aurora': { shell: [0x176b79], suit: [0x17414c], trim: [0x93d6bd], boots: [0x1b4d56], metal: [0xccd8e2, 0.85], visor: [0xd2ffe8], core: [0x74ffc0], wash: 1, fx: [0x16dc82, 0x9ce8ff] },
    'astral-solar': { shell: [0x711820], suit: [0x33141a], trim: [0xd4651c], boots: [0x431016], metal: [0xf8d284, 0.9], visor: [0xfff0c4], core: [0xffae42], wash: 1, fx: [0xe01c30, 0xffa02e] },
  },
  fit: { size: 1.27, shift: [0, 0.01, 0.006] },
  rig,
  moves: {
    // In a fall the robe flies up toward them, so they lean away from it.
    wings: { fold: [[0.12, 0, 0], [0.1, 0.55, 0], [0, 0, 0]], sweep: [[0.06, 0, 0], [0, 0.55, 0], [0, 0, 0]], open: [[-0.3, 0, 0], [0.1, 0.9, 0], [0, 0, 0]], beat: [0, 0, 0] },
    rotors: [{ axis: 'z', idle: 0.25, fast: 1.6 }, { axis: 'z', idle: -0.4, fast: -2.6 }],
    tails: { lift: 0.16, gain: 0.58 },
  },

  build(b) {
    body(b);
    mantle(b);
    scarfWrap(b);
    skirts(b);
    b.both((side) => { leg(b); arm(b, side); tools(b, side); });
    hood(b);
    rings(b);
  },

  // The rays of a star, on a hoop that stands off the hood.
  crest(b) {
    const mid = [0, 1.7, 0.05], way = new THREE.Vector3(0, -0.3, 1).normalize(), up = new THREE.Vector3(0, 1, 0.3).normalize();
    const arc = (r, from = -1.95, to = 1.95, n = 26) => [...Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [Math.sin(-a) * (r + 0.009), Math.cos(a) * (r + 0.009)]; }), ...Array.from({ length: n + 1 }, (_, i) => { const a = to - ((to - from) * i) / n; return [Math.sin(-a) * (r - 0.009), Math.cos(a) * (r - 0.009)]; })];
    b.add(face(prism(arc(0.182), 0.012, { bevel: 0.003 }), mid, way.toArray()), P.thread, 'head');
    b.both(() => { b.add(tube([[-0.122, 1.7, 0.05], [-0.178, 1.7, 0.05]], 0.0055, { sides: 6, steps: 2 }), P.gold, 'head'); });
    for (let i = -6; i <= 6; i++) {
      // Each ray is ground to an edge along its middle, before and behind.
      const a = i * 0.3, long = i % 2 ? 0.06 : 0.145 - Math.abs(i) * 0.007, wide = i % 2 ? 0.013 : 0.017, edge = [[0, long * 0.8], [-wide, -long * 0.2], [wide, -long * 0.2]], at = [mid[0] + Math.sin(a) * (0.186 + long * 0.2), mid[1] + Math.cos(a) * (0.186 + long * 0.2) * up.y, mid[2] + Math.cos(a) * (0.186 + long * 0.2) * up.z];
      for (const side of [1, -1]) b.add(spark(onFlat(at, way.clone().multiplyScalar(side).toArray(), [Math.sin(a), Math.cos(a) * up.y, Math.cos(a) * up.z]), edge, 0.009), P.thread, 'head');
    }
  },
};
