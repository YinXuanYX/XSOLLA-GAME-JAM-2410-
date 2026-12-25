import * as THREE from 'three';
import { Loft, flip, grid, lathe, map, strap, tube } from '../shapes.js';
import { bead, blob, crescent, crystal, dome, ellipse, face, gem, hoop, horn, join, mirrored, moulding, onBall, onto, panel, prism, round, rounded, stand, strip, studs, trim } from '../kit.js';
import { CLOTH, PART, SIDE, accent } from '../paint.js';
import { HIP, SHOULDER } from '../skeleton.js';
import { LEG, SHAFT, TORSO, bootSkin, hand, launcher, legSkin, scarfWrap, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;
const [SX, , SZ] = SHOULDER;

// A mage in a robe cut from the night sky, with gold to hold it together. In a race the sky takes the racer's colour.
const base = { shell: 0x1b1450, suit: 0x232a5e, trim: 0x6b3fb0, boots: 0x2b1d5e, metal: 0xe6ae45, visor: 0xd8f6ff, core: 0x7fe9ff };
const P = {
  sky: [PART.shell, base.shell, 0.7, 0, 0, 'cosmos'],
  pleat: [PART.shell, 0x35248a, 0.85, 0, 0, 'cloth'],
  velvet: [PART.suit, base.suit, 0.85, 0, 0, 'cloth'],
  lining: [PART.trim, base.trim, 0.6, 0, 0, { of: 'cloth', twist: 0.6 }],
  leather: [PART.boots, base.boots, 0.5, 0, 0, 'leather'],
  gold: [PART.metal, base.metal, 0.26, 1, 0, 'metal'],
  scroll: [PART.metal, base.metal, 0.3, 1, 0, 'filigree'],
  void: [PART.boots, 0x050608, 0.95, 0],
  eye: [PART.visor, base.visor, 0.4, 0, 3.6],
  star: [PART.core, base.core, 0.3, 0, 1.2],
};
const enamel = (side, scale = 0.8) => accent(side, scale, 0.34, 0.1, 0, 'lacquer');
const silk = (side, scale = 0.8) => [SIDE[side], new THREE.Color(CLOTH[side]).multiplyScalar(scale), 0.62, 0, 0, { of: 'cloth', twist: 0.6 }];

// ---- the robe ----

// Its tails are longer than those of a coat, so their joints lie further apart.
const WAIST = 1.045, ROWS = [1.03, 0.79, 0.55], CHAINS = [0.5, 1.5];
const rig = {
  // The rings hang in each other like a compass on a ship: a yoke holds the outer one, and that one holds the inner one.
  wing0L: ['chest', 0, 1.25, 0.36], wing1L: ['wing0L', 0, 1.25, 0.36], rotor0: ['wing0L', 0, 1.25, 0.36], rotor1: ['wing1L', 0, 1.25, 0.36],
};
CHAINS.forEach((a, c) => ROWS.forEach((y, r) => { rig[`tail${c}${r}L`] = [r ? `tail${c}${r - 1}L` : 'hips', -Math.sin(a) * 0.17, y, Math.cos(a) * 0.13]; }));

const rows = (y) => { const drop = ROWS[0] - y, low = smooth(drop, 0.1, 0.36), tip = smooth(drop, 0.36, 0.6); return [1 - low, low - tip, tip]; };
const robeSkin = (v) => {
  if (v.y > ROWS[0] - 0.004) return ['hips', 1];
  const across = smooth(Math.atan2(-v.x, v.z), ...CHAINS);
  return rows(v.y).flatMap((w, r) => [`tail0${r}L`, w * (1 - across), `tail1${r}L`, w * across]);
};
const stoleSkin = (v) => (v.y > ROWS[0] - 0.004 ? ['hips', 1] : rows(v.y).flatMap((w, r) => [`tail0${r}L`, w / 2, `tail0${r}R`, w / 2]));
const thighSkin = (v) => { const w = smooth(v.y, 1.03, 0.88) * 0.86; return ['hips', 1 - w, 'thighL', w]; };

// How far the robe stands off the body: a is 0 behind and PI in front.
function robe(a, y, more, out) {
  const d = WAIST - y, hip = smooth(d, 0, 0.16), s = Math.sin(a), c = Math.cos(a), round = 1 + 0.16 * Math.min(1, d / 0.3) * (2 * s * c) ** 2;
  return out.set(-s * (0.158 + 0.034 * hip + 0.15 * d + more) * round, y, 0.002 + c * ((c > 0 ? 0.124 + 0.03 * hip + 0.11 * d : 0.12 + 0.02 * hip + 0.06 * d) + more) * round);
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
const span = (place, from, to, n = 12) => { let far = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(); for (let i = 0; i < n; i++) { const t = i / n, u = (i + 1) / n; place(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, 0, a); place(from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, 0, b); far += a.distanceTo(b); } return far; };

const CROWN = 0.74;   // how much of a fold is its round outside. The rest is the pleat between two of them
const wave = (s) => { const c = s - Math.floor(s); return c < CROWN ? Math.sin((c / CROWN) * PI) ** 0.7 : -0.55 * Math.sin(((c - CROWN) / (1 - CROWN)) * PI); };

/** One tail: folds of sky with a pleat between them, a lining, and gold round its edge. */
function tail(b, { from, to, folds, hem, skin, off = 0, deep = 0.03, lining = P.lining, edge = 0.019, foot = 0.036, nv = 9 }) {
  const n = folds - 1 + CROWN, place = drape((x, y, out) => robe(from + (to - from) * x, hem(x) + (WAIST - hem(x)) * y, off + (0.003 + deep * (1 - y) ** 1.2) * wave(x * n), out));
  for (let i = 0; i < folds; i++) {
    b.add(strip(place, [i / n, (i + CROWN) / n], [0, 1], [0], 5, nv), P.sky, skin);
    if (i < folds - 1) b.add(strip(place, [(i + CROWN) / n, (i + 1) / n], [0, 1], [0], 2, nv), P.pleat, skin);
  }
  b.add(flip(strip(place, [0, 1], [0, 1], [-0.004], folds * 4, nv)), lining, skin);
  b.add(border(place, edge, foot, folds * 5, nv), P.gold, skin);
  return place;
}

/** A flat border down one side of a cloth, along its hem and up the other side. */
function border(place, edge, foot, nu, nv, rise = 0.006) {
  const path = [];
  for (let i = nv; i > 0; i--) path.push([0, i / nv]);
  for (let i = 0; i <= nu; i++) path.push([i / nu, 0]);
  for (let i = 1; i <= nv; i++) path.push([1, i / nv]);
  const rowsOf = [[0, -0.005], [0, rise * 0.6], [0.1, rise], [0.9, rise], [1, -0.002]], clamp = THREE.MathUtils.clamp;
  const inner = path.map(([x, y]) => { const side = edge / span(place, [0, y], [1, y]), up = foot / span(place, [x, 0], [x, 1]); return [clamp(x, side, 1 - side), Math.max(y, up)]; });
  return grid(path.length - 1, rowsOf.length - 1, (u, v, out) => { const i = Math.round(u * (path.length - 1)), [f, lift] = rowsOf[Math.round(v * (rowsOf.length - 1))]; return place(path[i][0] + (inner[i][0] - path[i][0]) * f, path[i][1] + (inner[i][1] - path[i][1]) * f, lift, out); });
}

function skirts(b) {
  b.apart(3, () => {
    b.both((side) => {
      tail(b, { from: 0.98, to: 1.95, folds: 3, hem: (x) => 0.24 + 0.2 * x * x, skin: robeSkin, off: -0.006, lining: silk(side) });
      tail(b, { from: 0.03, to: 1.08, folds: 3, hem: (x) => 0.33 - 0.13 * x ** 1.4, skin: robeSkin, off: 0.004 });
      tail(b, { from: 2.12, to: 2.98, folds: 2, hem: (x) => 0.6 + 0.05 * x, skin: thighSkin, deep: 0.02, nv: 6 });
    });
    // A stole down the middle of the back.
    const place = drape((x, y, out) => { const low = 0.4 - 0.05 * (1 - Math.abs(2 * x - 1)), h = low + (WAIST - low) * y, wide = 0.05 + 0.025 * (1 - y); robe(0, h, 0.02 + 0.012 * (1 - y), out); out.x = (1 - 2 * x) * wide; return out; });
    b.add(strip(place, [0, 1], [0, 1], [0], 4, 10), P.velvet, stoleSkin);
    b.add(flip(strip(place, [0, 1], [0, 1], [-0.004], 4, 10)), P.lining, stoleSkin);
    b.add(border(place, 0.016, 0.02, 6, 10), P.gold, stoleSkin);
  });
}

// ---- the body ----

const GIRDLE = new Loft([[0.98, 0.182, 0.144, 0.15, 0, 0.002, 2.2], [1.03, 0.168, 0.13, 0.135, 0, 0.002, 2.2], [1.08, 0.152, 0.118, 0.121, 0, 0.002, 2.2]]);
const YOKE = new Loft([
  [1.24, 0.17, 0.134, 0.136, 0, 0, 2.4],
  [1.32, 0.186, 0.142, 0.148, 0, 0, 2.4],
  [1.38, 0.19, 0.136, 0.148, 0, 0.003, 2.4],
  [1.42, 0.178, 0.12, 0.138, 0, 0.007, 2.3],
  [1.455, 0.15, 0.102, 0.12, 0, 0.012, 2.1],
  [1.485, 0.115, 0.086, 0.1, 0, 0.016, 2],
]);

function body(b) {
  b.add(TORSO.mesh(28, 14, { k0: 1.0, k1: 1.49, offset: 0.006 }), P.sky, torsoSkin);
  const seat = new Loft([[0.835, 0.05, 0.05, 0.06], [0.86, 0.11, 0.082, 0.094, 0, 0.002, 2.3], [0.91, 0.158, 0.096, 0.112, 0, 0.004, 2.5], [0.97, 0.158, 0.106, 0.116, 0, 0.002, 2.4], [1.04, 0.145, 0.105, 0.11, 0, 0, 2.2]]);
  b.add(seat.mesh(20, 5, { capStart: true }), P.velvet, 'hips');
  b.add(strap(GIRDLE, [[-PI, 1.032], [-PI / 2, 1.032], [0, 1.022], [PI / 2, 1.032], [PI, 1.032]], 0.05, 0.01, 36), P.gold, 'hips');
  // The breastplate.
  const chest = onto(YOKE, 0, 1.33), front = rounded(mirrored([[0, 0.085], [0.06, 0.09], [0.115, 0.075], [0.13, 0.0], [0.09, -0.07], [0, -0.13]]), 0.012);
  b.add(panel(chest, front, { height: 0.014, bevel: 0.005, dome: 0.004 }), P.scroll, 'chest');
  b.add(trim(chest, front, { width: 0.008, height: 0.02 }), P.gold, 'chest');
  b.add(gem([0, 1.33, -0.152], [0, 0.1, -1], 0.036), P.star, 'chest');
  // The mantle behind.
  const nape = onto(YOKE, PI, 1.38), back = rounded(mirrored([[0, 0.08], [0.07, 0.076], [0.125, 0.05], [0.15, 0], [0.1, -0.045], [0.055, -0.06], [0, -0.115]]), 0.01);
  b.add(panel(nape, back, { height: 0.014, bevel: 0.005 }), P.scroll, 'chest');
  b.add(trim(nape, back, { width: 0.008, height: 0.02 }), P.gold, 'chest');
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
  const hem = (a) => 1.05 - 0.04 * smooth(-Math.cos(a), -0.4, 1), sleeve = (a, y, lift, out) => BELL.point(a, hem(a) + (1.5 - hem(a)) * y, lift + 0.007 * (1 - y) ** 3 * Math.sin(a * 7), out);
  b.add(strip(sleeve, [-PI, PI], [0, 1], [0], 28, 14, true), P.sky, sleeveSkin);
  b.add(flip(strip(sleeve, [-PI, PI], [0, 0.4], [-0.005], 28, 4, true)), silk(side), sleeveSkin);
  b.add(moulding(sleeve, [-PI, PI], [[0, -0.005], [-0.004, 0.004], [0.004, 0.008], [0.05, 0.007], [0.056, 0]], 28, true), P.gold, sleeveSkin);
  b.add(GAUNTLET.mesh(16, 8), P.leather, (v) => (v.y > 1.12 ? sleeveSkin(v) : ['foreL', 1]));
  launcher(b, side);
  hand(b, { glove: P.leather, back: P.gold });
  // Three tiers over the shoulder.
  const tier = (r, size, shift, paint) => {
    const ball = onBall([SX + 0.012, 1.405, SZ], [r + 0.008, r, r + 0.014], [-0.8, 0.6, 0], [0.6, 0.8, 0]), flare = (x, y, lift, out) => ball(x, y + shift, lift + 0.3 * Math.max(0, -y - 0.02) ** 1.5 * 2, out);
    const shape = rounded(mirrored([[0, 0.055], [0.062, 0.048], [0.1, 0], [0.078, -0.052], [0.034, -0.075], [0, -0.118]].map(([x, y]) => [x * size, y * size])), 0.008);
    b.add(panel(flare, shape, { height: 0.011, bevel: 0.004, inner: 2, step: 0.016 }), paint, 'padL');
    b.add(trim(flare, shape, { width: 0.008, height: 0.016, step: 0.016 }), P.gold, 'padL');
  };
  tier(0.088, 1.08, -0.008, P.scroll);
  tier(0.102, 0.82, 0.006, enamel(side));
  tier(0.116, 0.54, 0.02, P.scroll);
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
  const shin = onto(SHAFT, 0, 0.25), greave = rounded(mirrored([[0, 0.15], [0.034, 0.11], [0.066, 0.1], [0.07, -0.05], [0.05, -0.11], [0, -0.13]]), 0.01);
  b.add(panel(shin, greave, { height: 0.013, bevel: 0.005, inner: 2 }), P.scroll, 'shinL');
  b.add(trim(shin, greave, { width: 0.007, height: 0.018 }), P.gold, 'shinL');
  b.add(SHOE.mesh(14, 13), P.leather, 'footL');
  const sole = mirrored([[0, 0.226], [0.02, 0.196], [0.04, 0.15], [0.05, 0.1], [0.046, 0.04], [0.037, -0.01], [0.037, -0.06], [0.028, -0.09], [0, -0.1]]);
  const under = (x, y, lift, out) => out.set(HIP[0] - 0.002 + x, 0.014 + 0.05 * smooth(y, 0.12, 0.24) ** 1.6 - lift, -y);
  b.add(panel(under, sole, { height: 0.014, bevel: 0.004, inner: 2, step: 0.03 }), P.lining, 'footL');
  b.add(trim(under, sole, { width: 0.007, height: 0.017, step: 0.03 }), P.gold, 'footL');
}

// ---- the head ----

const HOOD = new Loft([
  [1.545, 0.118, 0.112, 0.132, 0, 0.004, 2.1],
  [1.6, 0.134, 0.144, 0.146, 0, 0.002, 2.2],
  [1.67, 0.141, 0.162, 0.155, 0, 0, 2.3],
  [1.735, 0.133, 0.166, 0.154, 0, 0.004, 2.2],
  [1.785, 0.111, 0.148, 0.14, 0, 0.012, 2.1],
  [1.825, 0.081, 0.108, 0.114, 0, 0.032, 2],
  [1.858, 0.052, 0.062, 0.08, 0, 0.064, 2],
  [1.884, 0.03, 0.034, 0.046, 0, 0.1, 2],
  [1.903, 0.012, 0.014, 0.018, 0, 0.13, 2],
  [1.909, 0.001, 0.001, 0.001, 0, 0.14, 2],
]);
// Half of the opening of the hood, as an angle, at a height.
const gap = (y) => 0.5 + 0.2 * smooth(y, 1.55, 1.64) - 0.7 * smooth(y, 1.68, 1.79) ** 1.4;

function hood(b) {
  const cloth = (x, y, lift, out) => { const k = 1.545 + (1.909 - 1.545) * y, g = Math.max(0.001, gap(k)); return HOOD.point(g + (2 * PI - 2 * g) * x, k, lift, out); };
  b.add(strip(cloth, [0, 1], [0, 1], [0], 30, 22), P.sky, 'head');
  b.add(flip(strip(cloth, [0, 1], [0, 0.72], [-0.008], 24, 8)), P.void, 'head');
  b.both(() => { b.add(strap(HOOD, Array.from({ length: 11 }, (_, i) => { const k = 1.548 + (i / 10) * 0.246; return [-Math.max(0, gap(k)) - 0.03, k]; }), 0.016, 0.007, 22), P.gold, 'head'); });
  b.add(new Loft([[1.52, 0.08, 0.05, 0.09], [1.6, 0.105, 0.05, 0.12], [1.7, 0.108, 0.06, 0.12], [1.78, 0.08, 0.06, 0.09], [1.8, 0.01, 0.01, 0.01]]).mesh(16, 8), P.void, 'head');
  b.both(() => { b.add(stand(dome(0.012, 0.006, 10, 3), [-0.038, 1.672, -0.075], [0, 0, -1]), P.eye, 'head'); });
}

// ---- the rings ----

const AT = [0, 1.25, 0.36];
/** A ring round AT. On Low its two edges would melt into one, so they are held apart by bones: the simplifier keeps those. */
function orbit(b, r, wide, thick, spin, hold) {
  const skin = (v) => (Math.hypot(v.x, v.y - AT[1]) > r ? [hold, 2e-4, spin, 1] : [spin, 1]);
  b.add(stand(hoop(r + wide / 2, r - wide / 2, thick, 48), AT, [0, 0, 1]), P.gold, skin);
}

function rings(b) {
  b.apart(4, () => {
    orbit(b, 0.3, 0.016, 0.009, 'rotor0', 'wing0L');
    orbit(b, 0.235, 0.013, 0.008, 'rotor1', 'wing1L');
    b.add(stand(dome(0.024, 0.024, 14, 5), [0.3, 1.25, 0.36], [0, 0, 1]), P.star, 'rotor0');
    b.both(() => { b.add(tube([[-0.13, 1.4, 0.13], [-0.2, 1.37, 0.2], [-0.28, 1.31, 0.29], [-0.3, 1.25, 0.36]], (t) => [0.0085 - 0.003 * t, 0.0085 - 0.003 * t], { sides: 6, steps: 10 }), P.gold, 'chest'); });
  });
}

export default {
  base,
  skins: {
    astral: { wash: 0.85, fx: [0x7a3cff, 0x2fd6d0] },
    'astral-aurora': { shell: [0x06323a], wash: 0.85, fx: [0x1fd07a, 0x9fe8ff] },
    'astral-solar': { shell: [0x2a0508], wash: 0.85, fx: [0xd01a2a, 0xffa040] },
  },
  fit: { size: 1.27, shift: [0, 0.01, 0.006] },
  rig,
  moves: {
    wings: { fold: [[0.18, 0, 0], [0.1, 0.55, 0], [0, 0, 0]], sweep: [[0.5, 0, 0], [0.1, 0.4, 0], [0, 0, 0]], open: [[0.3, 0, 0], [0.2, 1, 0], [0, 0, 0]], beat: [0, 0, 0] },
    rotors: [{ axis: 'z', idle: 0.25, fast: 1.6 }, { axis: 'z', idle: -0.4, fast: -2.6 }],
    tails: { lift: 0.28, gain: 1 },
  },

  build(b) {
    body(b);
    scarfWrap(b);
    skirts(b);
    b.both((side) => { leg(b); arm(b, side); });
    hood(b);
    rings(b);
  },

  // Rays of a star round the hood.
  crest(b) {
    const at = (a, r = 0) => [Math.sin(a) * (0.142 + r), 1.685 + Math.cos(a) * (0.152 + r), 0.03 + 0.05 * Math.cos(a)];
    for (let i = -4; i <= 4; i++) { const a = i * 0.5; b.add(crystal(at(a), [Math.sin(a), Math.cos(a), 0.2], i % 2 ? 0.1 : 0.17 - Math.abs(i) * 0.008, 0.013, { sides: 4, foot: 1 }), P.gold, 'head'); }
    b.add(tube(Array.from({ length: 13 }, (_, i) => at(-2.1 + i * 0.35)), 0.008, { sides: 6, steps: 32 }), P.gold, 'head');
  },
};
