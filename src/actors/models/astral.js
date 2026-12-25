import * as THREE from 'three';
import { Loft, flip, grid, lathe, map, strap, tube } from '../shapes.js';
import { bead, blob, brick, crystal, curl, dome, ellipse, face, gem, hoop, join, mirrored, moulding, onBall, onto, panel, prism, round, rounded, shifted, stand, strip, studs, trim } from '../kit.js';
import { CLOTH, PART, SIDE, accent } from '../paint.js';
import { HIP, SHOULDER } from '../skeleton.js';
import { LEG, SHAFT, TORSO, bootSkin, hand, launcher, legSkin, scarfWrap, torsoSkin } from './parts.js';

const PI = Math.PI;
const { clamp, smoothstep: smooth } = THREE.MathUtils;
const [SX, , SZ] = SHOULDER;

// A mage in a robe cut from the night sky, with gold to hold it together. In a race the sky takes the racer's colour.
const base = { shell: 0x1c1148, suit: 0x1b2046, trim: 0x7a4cc4, boots: 0x2c1c5a, metal: 0xecb44c, visor: 0xd8f6ff, core: 0x35c6e8 };
const P = {
  sky: [PART.shell, base.shell, 0.7, 0, 0, 'cosmos'],
  pleat: [PART.shell, 0x3b2594, 0.85, 0, 0, 'cloth'],
  velvet: [PART.suit, base.suit, 0.85, 0, 0, 'cloth'],
  lining: [PART.trim, base.trim, 0.6, 0, 0, { of: 'cloth', twist: 0.6 }],
  leather: [PART.boots, base.boots, 0.5, 0, 0, 'leather'],
  gold: [PART.metal, base.metal, 0.28, 0.88, 0, 'metal'],
  scroll: [PART.metal, 0xa8752a, 0.34, 0.88, 0, { of: 'filigree', twist: 0.5 }],
  void: [PART.boots, 0x050608, 0.95, 0],
  eye: [PART.visor, base.visor, 0.4, 0, 3.6],
  stone: [PART.core, base.core, 0.1, 0, 0.55, 'glass'],
  star: [PART.core, 0x9deaff, 0.3, 0, 1.1],
};
const enamel = (side, scale = 0.8) => accent(side, scale, 0.34, 0.1, 0, 'lacquer');
const silk = (side, scale = 0.8) => [SIDE[side], new THREE.Color(CLOTH[side]).multiplyScalar(scale), 0.62, 0, 0, { of: 'cloth', twist: 0.6 }];

/** A star of n points. Every second one may be shorter. */
const rays = (n, far, near, other = far) => Array.from({ length: n * 2 }, (_, i) => { const a = (i / n) * PI + PI / 2, r = i % 2 ? near : i % 4 ? other : far; return [Math.cos(a) * r, Math.sin(a) * r]; });
/** What one sees of the moon. shade: -1 when it is full, 0 for half of it, toward 1 for the new one. way: the side that is lit. */
const moon = (r, shade, way = 1, n = 8) => [...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n - 0.5) * PI; return [Math.cos(a) * r * way, Math.sin(a) * r]; }), ...Array.from({ length: n - 1 }, (_, i) => { const a = (0.5 - (i + 1) / n) * PI; return [Math.cos(a) * r * way * shade, Math.sin(a) * r]; })];

// ---- the robe ----

// The rings hang in each other like a compass on a ship: a yoke holds the outer one, and that one holds the inner one.
const AT = [0, 1.14, 0.335];
const rig = { wing0L: ['chest', ...AT], wing1L: ['wing0L', ...AT], rotor0: ['wing0L', ...AT], rotor1: ['wing1L', ...AT] };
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
// What hangs before the legs follows them, down to the knee and below.
const apronSkin = (v) => { const w = smooth(v.y, 1.03, 0.88) * 0.9, low = smooth(v.y, 0.6, 0.44) * 0.75; return ['hips', 1 - w, 'thighL', w * (1 - low), 'shinL', w * low]; };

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
function tail(b, { from, to, folds, hem, skin, off = 0, deep = 0.034, lining = P.lining, edge = 0.024, foot = 0.044, nv = 10 }) {
  const n = folds - 1 + CROWN, place = drape((x, y, out) => robe(from + (to - from) * x, hem(x) + (WAIST - hem(x)) * y, off + (0.003 + deep * (1 - y) ** 1.2) * wave(x * n), out));
  for (let i = 0; i < folds; i++) {
    b.add(strip(place, [i / n, (i + CROWN) / n], [0, 1], [0], 5, nv), P.sky, skin);
    if (i < folds - 1) b.add(strip(place, [(i + CROWN) / n, (i + 1) / n], [0, 1], [0], 2, nv), P.pleat, skin);
    const spot = sewn(place, (i + CROWN / 2) / n, 0.15);
    b.add(panel(spot, rays(4, 0.024, 0.0065, 0.016), { height: 0.0055, bevel: 0.0015, sink: 0.002, inner: 1, step: 1 }), P.gold, skin);
  }
  b.add(flip(strip(place, [0, 1], [0, 1], [-0.004], folds * 4, nv)), lining, skin);
  b.add(border(place, edge, foot, folds * 5, nv), P.gold, skin);
}

/** A flat border down one side of a cloth, along its hem and up the other side. */
function border(place, edge, foot, nu, nv, rise = 0.006) {
  const path = [], profile = [[0, -0.005], [0, rise * 0.6], [0.1, rise], [0.9, rise], [1, -0.002]];
  for (let i = nv; i > 0; i--) path.push([0, i / nv]);
  for (let i = 0; i <= nu; i++) path.push([i / nu, 0]);
  for (let i = 1; i <= nv; i++) path.push([1, i / nv]);
  const inner = path.map(([x, y]) => { const side = edge / span(place, [0, y], [1, y]); return [clamp(x, side, 1 - side), Math.max(y, foot / span(place, [x, 0], [x, 1]))]; });
  return grid(path.length - 1, profile.length - 1, (u, v, out) => { const i = Math.round(u * (path.length - 1)), [f, lift] = profile[Math.round(v * (profile.length - 1))]; return place(path[i][0] + (inner[i][0] - path[i][0]) * f, path[i][1] + (inner[i][1] - path[i][1]) * f, lift, out); });
}

function skirts(b) {
  b.apart(3, () => {
    b.both((side) => {
      tail(b, { from: 0.98, to: 2.02, folds: 3, hem: (x) => 0.17 + 0.2 * x * x, skin: robeSkin, off: -0.006, lining: silk(side) });
      tail(b, { from: 0.03, to: 1.08, folds: 3, hem: (x) => 0.27 - 0.14 * x ** 1.4, skin: robeSkin, off: 0.004 });
      tail(b, { from: 2.04, to: 2.98, folds: 2, hem: (x) => 0.36 + 0.1 * x, skin: apronSkin, deep: 0.02 });
    });
    // A stole down the middle of the back with the moon on it, from new to full and back.
    const low = (x) => 0.36 - 0.06 * (1 - Math.abs(2 * x - 1)), place = drape((x, y, out) => { const h = low(x) + (WAIST - low(x)) * y; robe(0, h, 0.016 + 0.014 * (1 - y), out); out.x = (1 - 2 * x) * (0.054 + 0.026 * (1 - y)); return out; });
    b.add(strip(place, [0, 1], [0, 1], [0], 4, 10), P.velvet, stoleSkin);
    b.add(flip(strip(place, [0, 1], [0, 1], [-0.004], 4, 10)), P.lining, stoleSkin);
    b.add(border(place, 0.018, 0.026, 6, 10), P.gold, stoleSkin);
    for (const [y, r, shade, way] of [[0.84, 0.021, 0.45, -1], [0.69, 0.025, 0, -1], [0.51, 0.034, -1, 1], [0.32, 0.028, 0, 1], [0.165, 0.025, 0.45, 1]]) {
      const spot = sewn(place, 0.5, y);
      b.add(panel(spot, moon(r, shade, way), { height: 0.008, bevel: 0.0025, sink: 0.002, inner: 1 }), P.gold, stoleSkin);
      if (shade > -1) b.add(trim(spot, ellipse(r + 0.001, r + 0.001, 16), { width: 0.004, height: 0.005, step: 1 }), P.gold, stoleSkin);
    }
  });
}

// ---- the body ----

const GIRDLE = new Loft([[0.98, 0.182, 0.144, 0.15, 0, 0.002, 2.2], [1.03, 0.168, 0.13, 0.135, 0, 0.002, 2.2], [1.08, 0.152, 0.118, 0.121, 0, 0.002, 2.2]]);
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

  // The girdle, with a compass for a buckle.
  b.add(strap(GIRDLE, [[-PI, 1.034], [-PI / 2, 1.034], [0, 1.024], [PI / 2, 1.034], [PI, 1.034]], 0.052, 0.009, 36), P.leather, 'hips');
  for (const y of [-0.024, 0.024]) b.add(bead(round(GIRDLE), [[-PI, 1.034 + y], [-PI / 2, 1.034 + y], [0, 1.024 + y], [PI / 2, 1.034 + y], [PI, 1.034 + y]], 0.006, { lift: 0.008, steps: 40, sides: 6 }), P.gold, 'hips');
  const buckle = onto(GIRDLE, 0, 1.026);
  b.add(panel(buckle, ellipse(0.046, 0.046, 24), { height: 0.016, bevel: 0.004, inner: 1, step: 1 }), P.velvet, 'hips');
  b.add(trim(buckle, ellipse(0.05, 0.05, 24), { width: 0.009, height: 0.024, step: 1 }), P.gold, 'hips');
  b.add(panel(buckle, rays(8, 0.041, 0.011, 0.026), { height: 0.022, bevel: 0.004, inner: 1, step: 1, dome: 0.004 }), P.gold, 'hips');
  b.both(() => { for (const a of [-0.62, -1.12, -1.62, -2.12, -2.62]) b.add(panel(onto(GIRDLE, a, 1.03 + 0.004 * smooth(-a, 0, 1.5)), rays(4, 0.022, 0.008, 0.022), { height: 0.013, bevel: 0.003, inner: 1, step: 1 }), P.gold, 'hips'); });
}

const LAPPET = rounded(mirrored([[0, 0.052], [0.026, 0.05], [0.034, 0.02], [0.028, -0.03], [0, -0.066]]), 0.007);
/** The mantle on the chest: a broad collar, and tongues of enamel that hang from it before and behind. */
function mantle(b) {
  const collar = (a) => { const s = Math.abs(Math.sin(a)); return 1.392 + 0.014 * s; };
  const place = (x, y, lift, out) => YOKE.point(x, collar(x) + y, lift, out);
  for (const [from, to] of [[-1.02, 1.02], [PI - 1.02, PI + 1.02]]) {
    b.add(moulding(place, [from, to], [[-0.02, 0], [-0.02, 0.014], [-0.014, 0.018], [-0.006, 0.018], [-0.002, 0.013], [0.036, 0.013], [0.04, 0.018], [0.05, 0.016], [0.054, 0.006], [0.084, 0.008], [0.086, -0.004]], 24), P.scroll, 'chest');
    for (const y of [-0.014, 0.045]) b.add(bead(place, Array.from({ length: 9 }, (_, i) => [from + ((to - from) * i) / 8, y]), 0.0052, { lift: 0.015, steps: 24, sides: 5 }), P.gold, 'chest');
  }
  b.both((side) => {
    for (const [a, k, size, paint] of [[-0.62, 1.335, 0.9, enamel(side)], [-1.0, 1.338, 0.95, P.scroll], [-2.72, 1.325, 1.02, enamel(side)], [-2.27, 1.332, 1, P.scroll]]) {
      const spot = onto(YOKE, a, k), shape = LAPPET.map(([x, y]) => [x * size, y * size]);
      b.add(panel(spot, shape, { height: 0.01, bevel: 0.0035, inner: 1, step: 0.018 }), paint, 'chest');
      b.add(trim(spot, shape, { width: 0.0062, height: 0.0145, step: 0.018 }), P.gold, 'chest');
    }
  });
  // The breastplate and its stone.
  const chest = onto(YOKE, 0, 1.3), plate = rounded(mirrored([[0, 0.075], [0.05, 0.07], [0.062, 0.02], [0.05, -0.05], [0, -0.13]]), 0.01);
  b.add(panel(chest, plate, { height: 0.016, bevel: 0.005, dome: 0.004 }), P.scroll, 'chest');
  b.add(trim(chest, plate, { width: 0.008, height: 0.022 }), P.gold, 'chest');
  b.add(stand(hoop(0.041, 0.03, 0.02, 24), [0, 1.316, -0.158], [0, 0.03, -1]), P.gold, 'chest');
  b.add(gem([0, 1.316, -0.16], [0, 0.03, -1], 0.033, { high: 0.02 }), P.stone, 'chest');
  // Behind it is a star, which also holds the yoke of the rings.
  const nape = onto(YOKE, PI, 1.27), shield = rounded(mirrored([[0, 0.12], [0.036, 0.115], [0.05, 0.03], [0.044, -0.03], [0, -0.095]]), 0.01);
  b.add(panel(nape, shield, { height: 0.014, bevel: 0.005 }), P.scroll, 'chest');
  b.add(trim(nape, shield, { width: 0.0075, height: 0.02 }), P.gold, 'chest');
}

// ---- arms and legs ----

const sleeveSkin = (v) => { const w = smooth(v.y, 1.03, 1.24); return ['upperL', w, 'foreL', 1 - w]; };
const GAUNTLET = new Loft([
  [0.9, 0.034, 0.034, 0.034, SX, SZ], [0.95, 0.042, 0.043, 0.043, SX, SZ], [1.05, 0.05, 0.05, 0.052, SX, SZ], [1.12, 0.052, 0.051, 0.054, SX, SZ], [1.2, 0.05, 0.05, 0.052, SX, SZ],
]);
const BELL = new Loft([
  [1.0, 0.108, 0.094, 0.13, SX, SZ + 0.012],
  [1.08, 0.092, 0.084, 0.106, SX, SZ + 0.006],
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
  b.add(strip(sleeve, [-PI, PI], [0, 1], [0], 28, 14, true), P.sky, sleeveSkin);
  b.add(flip(strip(sleeve, [-PI, PI], [0, 0.4], [-0.005], 28, 4, true)), silk(side), sleeveSkin);
  b.add(moulding(sleeve, [-PI, PI], [[0, -0.005], [-0.004, 0.004], [0.004, 0.008], [0.05, 0.007], [0.056, 0]], 28, true), P.gold, sleeveSkin);
  b.add(moulding(sleeve, [-PI, PI], [[0.07, 0], [0.072, 0.004], [0.115, 0.004], [0.117, 0]], 28, true), silk(side), sleeveSkin);
  // The gauntlet.
  b.add(GAUNTLET.mesh(16, 8), P.leather, (v) => (v.y > 1.12 ? sleeveSkin(v) : ['foreL', 1]));
  const guard = onto(GAUNTLET, -PI / 2, 1.005), shape = rounded(mirrored([[0, 0.085], [0.036, 0.07], [0.052, 0.02], [0.044, -0.07], [0, -0.076]]), 0.01);
  b.add(panel(guard, shape, { height: 0.012, bevel: 0.0045, inner: 2 }), P.scroll, 'foreL');
  b.add(trim(guard, shape, { width: 0.0065, height: 0.017 }), P.gold, 'foreL');
  b.add(strap(GAUNTLET, [[-PI, 0.922], [-PI / 2, 0.922], [0, 0.922], [PI / 2, 0.922], [PI, 0.922]], 0.014, 0.008, 18), P.gold, 'foreL');
  launcher(b, side);
  hand(b, { glove: P.leather, back: P.gold });

  // Three tiers over the shoulder, the points of which turn up.
  const tier = (r, size, shift, paint) => {
    const ball = onBall([SX + 0.012, 1.4, SZ], [r + 0.008, r, r + 0.018], [-0.78, 0.63, 0], [0.63, 0.78, 0]), flare = (x, y, lift, out) => ball(x, y + shift, lift + 1.1 * Math.max(0, -y - 0.02) ** 1.5 + 1.2 * Math.max(0, Math.abs(x) - 0.06) ** 1.5, out);
    const shape = rounded(mirrored([[0, 0.06], [0.07, 0.05], [0.118, 0.006], [0.088, -0.048], [0.04, -0.074], [0, -0.135]].map(([x, y]) => [x * size, y * size])), 0.008);
    b.add(panel(flare, shape, { height: 0.011, bevel: 0.004, inner: 2, step: 0.018 }), paint, 'padL');
    b.add(trim(flare, shape, { width: 0.009, height: 0.017, step: 0.018 }), P.gold, 'padL');
    b.add(flip(panel((x, y, lift, out) => flare(x, y, -lift - 0.003, out), shape, { height: 0.002, bevel: 0.001, sink: 0.003, inner: 1, step: 0.03 })), P.velvet, 'padL');
  };
  tier(0.088, 1.1, -0.012, P.scroll);
  tier(0.104, 0.9, 0.004, enamel(side));
  tier(0.119, 0.58, 0.02, P.scroll);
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
  b.add(LEG.mesh(16, 16), P.velvet, legSkin);
  b.add(SHAFT.mesh(16, 7, { offset: 0.002 }), P.leather, bootSkin);
  // Greaves before and behind, which is what one sees of the legs in flight.
  for (const [a, k, shape] of [
    [0, 0.25, mirrored([[0, 0.17], [0.034, 0.12], [0.07, 0.1], [0.072, -0.05], [0.05, -0.11], [0, -0.135]])],
    [PI, 0.235, mirrored([[0, 0.11], [0.05, 0.14], [0.084, 0.12], [0.08, -0.04], [0.05, -0.1], [0, -0.13]])],
  ]) {
    const place = onto(SHAFT, a, k), cut = rounded(shape, 0.01);
    b.add(panel(place, cut, { height: 0.013, bevel: 0.005, inner: 2 }), P.scroll, 'shinL');
    b.add(trim(place, cut, { width: 0.008, height: 0.018 }), P.gold, 'shinL');
  }
  b.add(SHOE.mesh(14, 13), P.leather, 'footL');
  // A star on each sole and the moon under each heel.
  const sole = mirrored([[0, 0.226], [0.02, 0.196], [0.04, 0.15], [0.05, 0.1], [0.046, 0.04], [0.037, -0.01], [0.037, -0.06], [0.028, -0.09], [0, -0.1]]);
  const under = (x, y, lift, out) => out.set(HIP[0] - 0.002 + x, 0.014 + 0.05 * smooth(y, 0.12, 0.24) ** 1.6 - lift, -y);
  b.add(panel(under, sole, { height: 0.014, bevel: 0.004, inner: 2, step: 0.03 }), P.lining, 'footL');
  b.add(trim(under, sole, { width: 0.009, height: 0.018, step: 0.03 }), P.gold, 'footL');
  b.add(panel((x, y, lift, out) => under(x, y + 0.095, lift, out), rays(8, 0.062, 0.012, 0.03), { height: 0.0185, bevel: 0.003, inner: 1, step: 1 }), P.gold, 'footL');
  b.add(panel((x, y, lift, out) => under(y, -0.058 - x, lift, out), moon(0.027, 0.3), { height: 0.0185, bevel: 0.003, inner: 1 }), P.gold, 'footL');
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
  const skin = (v) => { const w = smooth(v.y, 1.62, 1.545) * smooth(v.z, 0, 0.12) * 0.5; return ['head', 1 - w, 'neck', w * 0.6, 'chest', w * 0.4]; };
  const cloth = (x, y, lift, out) => { const k = 1.545 + (TOP - 1.545) * y, g = Math.max(0.001, gap(k)); return HOOD.point(g + (2 * PI - 2 * g) * x, k, lift, out); };
  b.add(strip(cloth, [0, 1], [0, 1], [0], 30, 24), P.sky, skin);
  b.add(flip(strip(cloth, [0, 1], [0, 0.76], [-0.008], 24, 8)), P.void, skin);
  b.both(() => { b.add(strap(HOOD, Array.from({ length: 11 }, (_, i) => { const k = 1.548 + (i / 10) * 0.246; return [-Math.max(0, gap(k)) - 0.03, k]; }), 0.018, 0.008, 22), P.gold, 'head'); });
  // A band from the brow over the crown to the nape, and a cap on the peak.
  for (const [a, ks] of [[0, [1.795, 1.81, 1.83, 1.85, 1.868]], [PI, [1.55, 1.6, 1.66, 1.72, 1.77, 1.81, 1.845, 1.866]]]) b.add(strap(HOOD, ks.map((k) => [a, k]), 0.022, 0.006, 16), P.gold, skin);
  b.add(stand(lathe([[0.034, -0.004], [0.036, 0], [0.03, 0.01], [0.02, 0.028], [0.0004, 0.064]], 12), [0, 1.868, 0.112], [0, 0.42, 1]), P.gold, 'head');
  // Nobody is in there. Two stars look out, and a few more hang where a face would be.
  b.add(new Loft([[1.52, 0.08, 0.05, 0.09], [1.6, 0.105, 0.05, 0.12], [1.7, 0.108, 0.06, 0.12], [1.78, 0.08, 0.06, 0.09], [1.8, 0.01, 0.01, 0.01]]).mesh(16, 8), P.void, 'head');
  b.both(() => {
    b.add(face(prism(blob([[-0.021, 0.006], [0, 0.0095], [0.02, -0.002], [0.004, -0.0075]], 3), 0.006, { bevel: 0.002 }), [-0.038, 1.676, -0.08], [-0.1, 0, -1]), P.eye, 'head');
  });
}

// ---- the rings ----

/** A ring round AT with marks on it. On Low its two edges would melt into one. Points of different bones are kept apart there, so the outer edge names a second one. */
function orbit(b, r, wide, thick, marks, spin, hold) {
  const skin = (v) => (Math.hypot(v.x, v.y - AT[1]) > r ? [hold, 2e-4, spin, 1] : [spin, 1]);
  b.add(stand(hoop(r + wide / 2, r - wide / 2, thick, 44), AT, [0, 0, 1]), P.gold, skin);
  for (let i = 0; i < marks; i++) { const a = (i / marks) * PI * 2; b.add(face(brick([wide * 1.25, 0.006, thick + 0.007], { bevel: 0.0015 }), [AT[0] + Math.cos(a) * r, AT[1] + Math.sin(a) * r, AT[2]], [0, 0, 1], [-Math.sin(a), Math.cos(a), 0]), P.gold, spin); }
}
const planet = (b, a, r, size, paint, spin) => b.add(map(lathe(Array.from({ length: 9 }, (_, i) => { const t = (i / 8 - 0.5) * PI; return [Math.max(0.0002, Math.cos(t) * size), Math.sin(t) * size]; }), 14), (v) => v.add(_a.set(AT[0] + Math.cos(a) * r, AT[1] + Math.sin(a) * r, AT[2]))), paint, spin);

const OUTER = 0.25, INNER = 0.185;
function rings(b) {
  b.apart(4, () => {
    orbit(b, OUTER, 0.022, 0.01, 24, 'rotor0', 'wing0L');
    orbit(b, INNER, 0.017, 0.009, 0, 'rotor1', 'wing1L');
    planet(b, 1.2, OUTER, 0.026, P.star, 'rotor0');
    planet(b, 3.9, OUTER, 0.018, P.lining, 'rotor0');
    planet(b, 0.4, INNER, 0.02, P.lining, 'rotor1');
    for (const y of [1, -1]) b.add(tube([[0, AT[1] + y * (INNER - 0.002), AT[2]], [0, AT[1] + y * (OUTER + 0.002), AT[2]]], 0.006, { sides: 6, steps: 2 }), P.gold, 'wing0L');
    b.both(() => {
      b.add(tube([[-0.02, 1.215, 0.135], [-0.09, 1.185, 0.17], [-0.18, 1.14, 0.225], [-0.245, 1.12, 0.29], [-OUTER - 0.012, AT[1], AT[2]]], (t) => [0.0105 - 0.003 * t, 0.0105 - 0.003 * t], { sides: 6, steps: 14 }), P.gold, 'chest');
      b.add(stand(lathe([[0, -0.016], [0.013, -0.013], [0.016, 0], [0.013, 0.013], [0, 0.016]], 10), [-OUTER - 0.012, AT[1], AT[2]], [1, 0, 0]), P.gold, 'chest');
    });
    b.add(stand(prism(ellipse(0.034, 0.034, 20), 0.018, { bevel: 0.004 }), [0, 1.215, 0.146], [0, 1, 0]), P.gold, 'chest');
  });
}

export default {
  base,
  skins: {
    astral: { wash: 0.85, fx: [0xa24dff, 0x35e6dc] },
    'astral-aurora': { shell: [0x06323a], wash: 0.85, fx: [0x1fd07a, 0x9fe8ff] },
    'astral-solar': { shell: [0x2a0508], wash: 0.85, fx: [0xd01a2a, 0xffa040] },
  },
  fit: { size: 1.27, shift: [0, 0.01, 0.006] },
  rig,
  moves: {
    wings: { fold: [[0.12, 0, 0], [0.1, 0.55, 0], [0, 0, 0]], sweep: [[0.48, 0, 0], [0.1, 0.5, 0], [0, 0, 0]], open: [[0.3, 0, 0], [0.2, 1.05, 0], [0, 0, 0]], beat: [0, 0, 0] },
    rotors: [{ axis: 'z', idle: 0.25, fast: 1.6 }, { axis: 'z', idle: -0.4, fast: -2.6 }],
    tails: { lift: 0.18, gain: 0.62 },
  },

  build(b) {
    body(b);
    mantle(b);
    scarfWrap(b);
    skirts(b);
    b.both((side) => { leg(b); arm(b, side); });
    hood(b);
    rings(b);
  },

  // The rays of a star, on a hoop that stands off the hood.
  crest(b) {
    const mid = [0, 1.7, 0.05], way = new THREE.Vector3(0, -0.3, 1).normalize(), up = new THREE.Vector3(0, 1, 0.3).normalize();
    const at = (a, r) => [mid[0] + Math.sin(a) * r, mid[1] + Math.cos(a) * r * up.y, mid[2] + Math.cos(a) * r * up.z];
    const arc = (r, from = -1.95, to = 1.95, n = 26) => [...Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [Math.sin(-a) * (r + 0.009), Math.cos(a) * (r + 0.009)]; }), ...Array.from({ length: n + 1 }, (_, i) => { const a = to - ((to - from) * i) / n; return [Math.sin(-a) * (r - 0.009), Math.cos(a) * (r - 0.009)]; })];
    b.add(face(prism(arc(0.182), 0.012, { bevel: 0.003 }), mid, way.toArray()), P.gold, 'head');
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.3, long = i % 2 ? 0.055 : 0.135 - Math.abs(i) * 0.007, ray = [Math.sin(a), Math.cos(a) * up.y, Math.cos(a) * up.z];
      b.add(face(prism([[0.013, -0.006], [0.015, long * 0.25], [0, long], [-0.015, long * 0.25], [-0.013, -0.006]], 0.01, { bevel: 0.0035 }), at(a, 0.186), way.toArray(), ray), P.gold, 'head');
    }
  },
};
