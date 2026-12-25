import * as THREE from 'three';
import { Loft, flip, map, tube } from '../shapes.js';
import { bead, crystal, cut, dice, dome, ellipse, horn, onFlat, onto, panel, rock, rounded, stand } from '../kit.js';
import { CLOTH, PART, SIDE } from '../paint.js';
import { HIP, SHOULDER } from '../skeleton.js';
import { armSkin, bootSkin, hand, launcher, legSkin, scarfWrap, tailSkin, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;
const [SX, , SZ] = SHOULDER, HX = HIP[0];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Slabs of basalt that lie on a body of melt like a dry stone wall, with the fire in the joints between them.
const base = { shell: 0xd2460c, suit: 0x3b3532, trim: 0x57504b, boots: 0x25211f, metal: 0x7d7168, visor: 0xffb52e, core: 0xff7a18 };
const P = {
  hot: [PART.shell, base.shell, 0.7, 0, 0.75, { of: 'lava', twist: 0 }],
  crust: [PART.shell, 0x7a2408, 0.85, 0, 0.25, { of: 'lava', twist: 0.12 }],
  slab: [PART.suit, base.suit, 0.88, 0, 0, { of: 'lava', twist: 0.74 }],
  dark: [PART.suit, 0x2b2725, 0.9, 0, 0, { of: 'lava', twist: 0.86 }],
  pillar: [PART.trim, base.trim, 0.8, 0, 0, { of: 'lava', twist: 0.93 }],
  ash: [PART.trim, 0x6c645d, 0.86, 0, 0, { of: 'lava', twist: 0.94 }],
  hand: [PART.suit, 0x332d2a, 0.88, 0, 0, { of: 'lava', twist: 0.8 }],
  void: [PART.boots, 0x080605, 0.9, 0],
  eye: [PART.visor, base.visor, 0.4, 0, 3.4],
  heart: [PART.core, base.core, 0.5, 0, 1.0, { of: 'lava', twist: 0 }],
  flame: [PART.core, base.core, 0.4, 0, 0, 'flame'],
};
// The hook colours are glass that the heat has made.
const glass = (side, glow = 0.35) => [SIDE[side], new THREE.Color(CLOTH[side]), 0.14, 0, glow, { of: 'lacquer', twist: 0.05 }];

/** Moves as one piece with whatever is under its middle. A stone does not bend. */
const stiff = (skin, at) => { const w = typeof skin === 'string' ? skin : skin(at); return typeof w === 'string' ? w : () => w; };

/**
 * Covers a body with slabs that fit each other: rows from k `from` to `to`, `n` in each, every other row half a slab on.
 * All corners are moved a little, and those that slabs share move together. bare(a, k) leaves the melt open there.
 */
function wall(b, loft, { from, to, rows, n, seed, skin, gap = 0.012, high = [0.014, 0.032], paint = P.slab, bare = () => false, rough = 0.5, arc = [-PI, PI] }) {
  const roll = dice(seed), full = arc[1] - arc[0] > 6.2, wide = (arc[1] - arc[0]) / n, tall = (to - from) / rows, off = Array.from({ length: (rows + 1) * (2 * n + 2) }, () => [roll() - 0.5, roll() - 0.5]);
  const node = (r, h) => { const [x, y] = off[r * (2 * n + 2) + (full ? ((h % (2 * n)) + 2 * n) % (2 * n) : h)], end = r === 0 || r === rows; return [arc[0] + (h / 2 + x * rough * 0.5) * wide, from + (r + y * (end ? 0.12 : rough)) * tall]; };
  for (let r = 0; r < rows; r++) for (let c = 0; c < n; c++) {
    const h = 2 * c + (r % 2), last = full ? 0 : 2 * n;
    const corners = [[r, h], [r, h + 1], [r, h + 2], [r + 1, h + 2], [r + 1, h + 1], [r + 1, h]].map(([q, i]) => node(q, last ? Math.min(i, last) : i));
    const a = corners.reduce((sum, [x]) => sum + x, 0) / 6, k = corners.reduce((sum, [, y]) => sum + y, 0) / 6, size = roll(), tx = (roll() - 0.5) * 0.22, ty = (roll() - 0.5) * 0.22, chips = Array.from({ length: 12 }, () => roll());
    if (bare(a, k)) continue;
    // From the numbers of the loft to metres on it.
    const mid = loft.point(a, k, 0, V()), sx = loft.point(a + 0.06, k, 0, V()).distanceTo(loft.point(a - 0.06, k, 0, V())) / 0.12, sy = loft.point(a, Math.min(loft.k1, k + 0.01), 0, V()).distanceTo(loft.point(a, Math.max(loft.k0, k - 0.01), 0, V())) / 0.02;
    const flat = corners.map(([x, y]) => [(x - a) * sx, (y - k) * sy]), span = Math.max(0.03, Math.min(...flat.map(([x, y]) => Math.hypot(x, y)))), less = Math.max(0.6, 1 - gap / (2 * span));
    // Between two corners the edge has broken a little to one side.
    const shape = flat.flatMap(([x, y], i) => { const [p, q] = flat[(i + 1) % 6], t = 0.35 + 0.3 * chips[i * 2], bend = (chips[i * 2 + 1] - 0.5) * 0.10; return [[x * less, y * less], [(x + (p - x) * t - (q - y) * bend) * less, (y + (q - y) * t + (p - x) * bend) * less]]; });
    const on = onto(loft, a, k), up = high[0] + (high[1] - high[0]) * size, place = (x, y, lift, out) => on(x, y, lift > 0 ? lift + x * tx + y * ty : lift, out);
    b.add(panel(place, shape, { height: up, bevel: Math.min(0.012, up * 0.5), sink: 0.012, dome: 0.004 + 0.010 * roll(), inner: 2, step: 1 }), roll() < 0.22 ? P.dark : paint, stiff(skin, mid));
  }
}

/** A pillar of basalt from `at`: six flat sides, broken off at a slant. */
function pillar(b, at, way, r, high, seed, skin, paint = P.pillar) {
  const roll = dice(seed), sx = (roll() - 0.5) * 0.9, sz = (roll() - 0.5) * 0.9, part = map(cut([[r * 1.04, 0], [r, high * 0.55], [r * 0.97, high - r * 0.1], [r * 0.86, high], [0.0003, high + r * 0.04]], 6, roll() * 2), (v) => { if (v.y > high * 0.8) v.y += v.x * sx + v.z * sz; });
  b.add(stand(part, at, way), paint, stiff(skin, V(...at)));
}
const stone = (b, at, size, seed, skin, paint = P.slab, more = {}) => b.add(map(rock(size, seed, { nu: 12, nv: 8, cuts: 10, depth: 0.66, ...more }), (v) => v.add(V(...at))), paint, stiff(skin, V(...at)));
const shard = (b, at, way, long, r, paint, skin, turn = 0) => b.add(crystal(at, way, long, r, { sides: 5, turn, foot: 0.85 }), paint, stiff(skin, V(...at)));

const TRUNK = new Loft([
  [0.88, 0.13, 0.096, 0.108, 0, 0.004, 2.3],
  [0.98, 0.152, 0.114, 0.124, 0, 0.004, 2.4],
  [1.08, 0.158, 0.122, 0.128, 0, 0.002, 2.4],
  [1.18, 0.184, 0.146, 0.146, 0, 0, 2.5],
  [1.28, 0.216, 0.164, 0.164, 0, 0, 2.6],
  [1.37, 0.226, 0.158, 0.17, 0, 0, 2.6],
  [1.44, 0.2, 0.132, 0.154, 0, 0.004, 2.4],
  [1.49, 0.156, 0.11, 0.13, 0, 0.01, 2.2],
  [1.525, 0.108, 0.092, 0.1, 0, 0.012, 2],
]);
const ARM = new Loft([
  [0.892, 0.05, 0.05, 0.05, SX, SZ],
  [0.93, 0.07, 0.07, 0.07, SX, SZ],
  [1.01, 0.082, 0.082, 0.084, SX, SZ],
  [1.09, 0.078, 0.076, 0.082, SX, SZ],
  [1.15, 0.062, 0.06, 0.066, SX, SZ],
  [1.23, 0.066, 0.066, 0.068, SX, SZ],
  [1.34, 0.076, 0.078, 0.08, SX, SZ],
  [1.44, 0.076, 0.078, 0.08, SX, SZ],
  [1.5, 0.04, 0.042, 0.043, SX, SZ],
  [1.52, 0.005, 0.005, 0.005, SX, SZ],
]);
const LEG = new Loft([
  [0.07, 0.06, 0.064, 0.07, HX, 0.006],
  [0.16, 0.064, 0.064, 0.074, HX, 0.006],
  [0.27, 0.074, 0.072, 0.086, HX, 0.008],
  [0.38, 0.076, 0.072, 0.086, HX, 0.006],
  [0.47, 0.068, 0.07, 0.072, HX, 0.001],
  [0.56, 0.07, 0.078, 0.074, HX, 0],
  [0.68, 0.082, 0.09, 0.09, HX, 0.001],
  [0.82, 0.087, 0.095, 0.1, HX, 0.003],
  [0.93, 0.082, 0.09, 0.1, HX, 0.004],
  [1.0, 0.05, 0.056, 0.062, HX, 0.002],
  [1.02, 0.006, 0.006, 0.006, HX, 0],
]);
const SKULL = new Loft([
  [1.53, 0.07, 0.07, 0.084, 0, 0.004],
  [1.56, 0.088, 0.1, 0.1, 0, 0, 2.2],
  [1.62, 0.1, 0.116, 0.114, 0, -0.002, 2.3],
  [1.69, 0.103, 0.112, 0.124, 0, -0.002, 2.3],
  [1.745, 0.092, 0.096, 0.114, 0, 0, 2.2],
  [1.785, 0.064, 0.066, 0.08, 0, 0.002],
  [1.803, 0.02, 0.02, 0.024, 0, 0.004],
  [1.806, 0.002, 0.002, 0.002, 0, 0.004],
]);

const behind = (a) => Math.abs(Math.abs(a) - PI);   // how far from the middle of the back
const HEART = [0, 1.268, 0.172];

function trunk(b) {
  b.add(TRUNK.mesh(30, 20), P.hot, torsoSkin);
  const seat = new Loft([[0.82, 0.05, 0.05, 0.06], [0.845, 0.112, 0.086, 0.1, 0, 0.002, 2.3], [0.9, 0.138, 0.102, 0.116, 0, 0.004, 2.4]]);
  b.add(seat.mesh(18, 4, { capStart: true }), P.hot, 'hips');
  // The chest is made of few big slabs, the belly of many small ones. Round the heart the melt lies open.
  const heart = (a, k) => Math.hypot(behind(a) * 0.17, k - HEART[1]) < 0.074;
  wall(b, TRUNK, { from: 1.205, to: 1.485, rows: 2, n: 7, seed: 12, skin: torsoSkin, high: [0.03, 0.058], gap: 0.015, bare: heart, rough: 0.42 });
  wall(b, TRUNK, { from: 0.9, to: 1.205, rows: 4, n: 8, seed: 5, skin: torsoSkin, high: [0.012, 0.03], gap: 0.014, bare: (a, k) => behind(a) < 0.9 && k > 0.96 && k < 1.14 });

  // The heart: melt behind a ring of splinters.
  b.add(stand(dome(0.062, 0.03, 20, 5), [HEART[0], HEART[1], HEART[2] - 0.012], [0, 0, 1]), P.heart, 'chest');
  const roll = dice(23);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * PI * 2 + roll() * 0.3, out = 0.062 + roll() * 0.012; shard(b, [Math.cos(a) * out, HEART[1] + Math.sin(a) * out, HEART[2] - 0.012], [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.75 + roll() * 0.4], 0.045 + roll() * 0.032, 0.017 + roll() * 0.007, i % 3 ? P.pillar : P.dark, 'chest', roll()); }

  // Pillars either side of the spine, like the pipes of an organ.
  b.both(() => {
    for (const [x, y, z, r, high, lean, seed] of [[-0.098, 1.365, 0.165, 0.028, 0.19, -0.16, 31], [-0.142, 1.34, 0.15, 0.03, 0.235, -0.24, 32], [-0.186, 1.33, 0.125, 0.027, 0.2, -0.36, 33], [-0.122, 1.33, 0.195, 0.024, 0.125, -0.2, 34], [-0.166, 1.3, 0.176, 0.026, 0.15, -0.3, 35], [-0.092, 1.13, 0.142, 0.021, 0.085, -0.25, 36], [-0.132, 1.1, 0.125, 0.023, 0.10, -0.35, 37]]) pillar(b, [x, y, z], [lean, 1, 0.32], r, high, seed, 'chest', seed % 3 ? P.pillar : P.ash);
  });
}

// Slabs that hang from the hips and knock against each other.
function skirt(b) {
  const front = (v) => { const w = smooth(v.y, 1.0, 0.86) * 0.85; return ['hips', 1 - w, 'thighL', w]; };
  const HEM = new Loft([[0.7, 0.225, 0.17, 0.2, 0, 0.004, 2.3], [0.86, 0.196, 0.146, 0.166, 0, 0.004, 2.3], [1.0, 0.172, 0.13, 0.14, 0, 0.004, 2.4]]);
  b.apart(3, () => b.both(() => {
    for (const [a, w, long, skin, seed] of [[-0.42, 0.052, 0.17, front, 1], [-1.02, 0.056, 0.22, front, 2], [-1.62, 0.058, 0.25, tailSkin, 3], [-2.2, 0.056, 0.24, tailSkin, 4], [-2.76, 0.05, 0.19, tailSkin, 5]]) {
      const roll = dice(seed * 7), place = onto(HEM, a, 0.985 - long / 2), j = () => (roll() - 0.5) * 0.02, shape = [[w * 0.9 + j(), long / 2], [w + j(), 0.02 + j()], [w * 0.75 + j(), -long * 0.32], [w * 0.1 + j(), -long / 2 - 0.012], [-w * 0.6 + j(), -long * 0.36], [-w + j(), 0.01 + j()], [-w * 0.92, long / 2]];
      b.add(panel(place, shape, { height: 0.022, bevel: 0.009, sink: 0.008, dome: 0.008, inner: 2, step: 0.05 }), seed % 2 ? P.slab : P.dark, skin);
      b.add(flip(panel((x, y, lift, out) => place(x, y, -lift - 0.006, out), shape, { height: 0.004, bevel: 0.002, inner: 1, step: 0.05 })), P.crust, skin);
      // A seam of melt runs down it.
      b.add(bead(place, [[w * 0.3, long * 0.42], [w * 0.05 + j(), long * 0.2], [w * 0.3 + j(), 0], [-w * 0.1 + j(), -long * 0.2], [w * 0.05, -long * 0.42]], 0.0052, { lift: 0.0285, sides: 4, steps: 8 }), P.heart, skin);
    }
  }));
}

function leg(b, side) {
  b.add(LEG.mesh(18, 22), P.hot, legSkin);
  const s = side === 'L' ? 0 : 100;
  // Open at the back of the thigh and from the hollow of the knee down, where one looks in flight.
  const open = (a, k) => behind(a) < 0.72 && ((k > 0.60 && k < 0.84) || (k > 0.33 && k < 0.545));
  wall(b, LEG, { from: 0.6, to: 0.965, rows: 3, n: 5, seed: 41 + s, skin: legSkin, high: [0.018, 0.038], gap: 0.013, bare: open, rough: 0.42 });
  wall(b, LEG, { from: 0.1, to: 0.455, rows: 3, n: 5, seed: 52 + s, skin: bootSkin, high: [0.02, 0.044], gap: 0.013, bare: open, rough: 0.42 });
  // The knee is one big stone, with smaller ones wedged in beside it.
  stone(b, [HX, 0.53, -0.066], [0.076, 0.078, 0.05], 61 + s, legSkin, P.pillar, { nu: 16, nv: 10 });
  for (const [x, y, z, q, k] of [[-0.066, 0.558, 0.004, 0.036, 1], [0.052, 0.5, 0.004, 0.032, 2], [-0.056, 0.492, 0.02, 0.03, 3], [0.056, 0.566, -0.008, 0.028, 4]]) stone(b, [HX + x, y, z], [q * 0.8, q, q * 1.05], 62 + k + s, legSkin, k % 2 ? P.dark : P.slab, { nu: 9, nv: 7 });
  shard(b, [HX - 0.052, 0.4, 0.02], [-0.8, 0.55, 0.3], 0.11, 0.026, P.pillar, 'shinL', 0.3);
  shard(b, [HX - 0.03, 0.36, 0.06], [-0.45, 0.6, 0.7], 0.095, 0.022, P.ash, 'shinL', 0.9);
}

// Feet like boulders, and soles that glow through their cracks.
function foot(b, side) {
  const s = side === 'L' ? 0 : 50;
  stone(b, [HX, 0.064, -0.012], [0.078, 0.066, 0.098], 71 + s, 'footL', P.slab, { nu: 16, nv: 10 });
  stone(b, [HX - 0.036, 0.05, -0.13], [0.036, 0.046, 0.062], 72 + s, 'footL', P.pillar);
  stone(b, [HX + 0.006, 0.054, -0.146], [0.034, 0.05, 0.068], 73 + s, 'footL', P.slab);
  stone(b, [HX + 0.045, 0.05, -0.128], [0.032, 0.045, 0.058], 74 + s, 'footL', P.pillar);
  stone(b, [HX, 0.05, 0.082], [0.05, 0.047, 0.036], 75 + s, 'footL', P.dark);
  const under = (x, y, lift, out) => out.set(HX + x, 0.007 - lift, -y), roll = dice(80 + s);
  b.add(panel(under, rounded([[0.07, -0.085], [0.074, 0.09], [0.05, 0.19], [0.0, 0.208], [-0.05, 0.19], [-0.074, 0.09], [-0.07, -0.085], [0, -0.11]], 0.03, 3), { height: 0.004, bevel: 0.002, sink: 0.03, inner: 2, step: 0.04 }), P.hot, 'footL');
  for (const [x, y, w, h] of [[0.036, -0.056, 0.032, 0.036], [-0.034, -0.05, 0.032, 0.04], [0.002, 0.026, 0.06, 0.03], [0.038, 0.102, 0.028, 0.036], [-0.032, 0.106, 0.034, 0.034], [0.004, 0.17, 0.034, 0.024]]) { const j = () => (roll() - 0.5) * 0.012; b.add(panel((p, q, lift, out) => under(x + p, y + q, lift, out), [[w + j(), -h * 0.4], [w * 0.8 + j(), h * 0.7], [0 + j(), h + j() * 0.4], [-w * 0.8 + j(), h * 0.8], [-w + j(), -h * 0.2], [-w * 0.4 + j(), -h], [w * 0.5 + j(), -h]], { height: 0.012, bevel: 0.004, sink: 0.002, inner: 1, step: 1 }), P.dark, 'footL'); }
}

function arm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  const s = side === 'L' ? 0 : 200;
  b.add(ARM.mesh(18, 22), P.hot, armSkin);
  wall(b, ARM, { from: 1.195, to: 1.44, rows: 2, n: 5, seed: 81 + s, skin: 'upperL', high: [0.016, 0.034], gap: 0.013, rough: 0.42 });
  // Forearms heavier than they have to be.
  wall(b, ARM, { from: 0.915, to: 1.13, rows: 2, n: 5, seed: 92 + s, skin: 'foreL', high: [0.026, 0.05], gap: 0.014, bare: (a) => Math.abs(a + PI / 2) < 0.42, rough: 0.42 });
  for (const [y, z, way, long, r] of [[0.985, 0, [-0.62, 0.85, 0.05], 0.15, 0.03], [1.0, -0.034, [-0.72, 0.6, -0.45], 0.115, 0.024], [0.995, 0.036, [-0.7, 0.62, 0.45], 0.12, 0.025], [0.955, 0.012, [-0.95, 0.2, 0.15], 0.085, 0.022]]) shard(b, [SX - 0.062, y, SZ + z], way, long, r, glass(side), 'foreL', y * 9);
  // The elbow drips.
  shard(b, [SX, 1.15, SZ + 0.05], [0, -0.35, 1], 0.09, 0.03, P.pillar, armSkin, 0.4);
  for (const [x, z, long] of [[-0.012, 0.074, 0.075], [0.022, 0.064, 0.05]]) b.add(horn([[SX + x, 1.12, SZ + z], [SX + x * 1.1, 1.12 - long * 0.5, SZ + z + 0.008], [SX + x, 1.12 - long, SZ + z + 0.004]], 0.012, { sides: 6, steps: 6 }), P.heart, 'foreL');
  launcher(b, side);
  hand(b, { glove: P.hand, back: P.slab });
  for (let i = 0; i < 4; i++) stone(b, [SX - 0.017, 0.822, SZ - 0.031 + i * 0.0205], [0.013, 0.015, 0.0115], 101 + i + s, 'handL', i % 2 ? P.pillar : P.slab, { nu: 8, nv: 6 });

  // Shoulders: a boulder with a cluster of pillars growing out of it, and glass in its joints.
  const at = [SX - 0.034, 1.462, SZ + 0.006];
  b.add(map(rock([0.118, 0.096, 0.118], 111 + s, { nu: 20, nv: 13, cuts: 14, depth: 0.7 }), (v) => v.add(V(...at))), P.slab, 'padL');
  b.add(map(rock([0.1, 0.05, 0.104], 113 + s, { nu: 14, nv: 8, cuts: 9, depth: 0.7 }), (v) => v.add(V(SX - 0.052, 1.372, SZ + 0.004))), P.dark, 'padL');
  for (const [x, z, r, high, lx, lz, k] of [[-0.02, 0.0, 0.034, 0.165, -0.32, 0.05, 1], [-0.068, -0.012, 0.03, 0.14, -0.62, -0.05, 2], [0.026, 0.028, 0.028, 0.125, -0.08, 0.22, 3], [-0.036, 0.052, 0.029, 0.145, -0.38, 0.42, 4], [-0.03, -0.054, 0.028, 0.12, -0.34, -0.42, 5], [-0.088, 0.034, 0.024, 0.10, -0.85, 0.3, 6]]) pillar(b, [at[0] + x, at[1] + 0.052, at[2] + z], [lx, 1, lz], r, high, 120 + k + s, 'padL', k % 3 ? P.pillar : P.ash);
  for (const [x, z, way, long] of [[-0.004, -0.03, [-0.1, 1, -0.3], 0.13], [-0.052, 0.022, [-0.55, 1, 0.12], 0.15], [0.008, 0.062, [-0.1, 0.8, 0.6], 0.12]]) shard(b, [at[0] + x, at[1] + 0.062, at[2] + z], way, long, 0.021, glass(side, 0.45), 'padL', x * 40);
  b.group = 0;
}

function head(b) {
  b.add(new Loft([[1.47, 0.104, 0.092, 0.098, 0, 0.01], [1.54, 0.084, 0.08, 0.086, 0, 0.004], [1.62, 0.08, 0.08, 0.086]]).mesh(14, 4), P.hot, (v) => { const w = smooth(v.y, 1.49, 1.56); return ['chest', 1 - w, 'neck', w]; });
  b.add(SKULL.mesh(20, 12), P.crust, 'head');
  wall(b, SKULL, { from: 1.655, to: 1.792, rows: 2, n: 7, seed: 131, skin: 'head', high: [0.016, 0.03], gap: 0.01, bare: (a, k) => Math.abs(a) < 0.62 && k < 1.72 });
  wall(b, SKULL, { from: 1.555, to: 1.655, rows: 1, n: 5, seed: 139, skin: 'head', high: [0.012, 0.022], gap: 0.01, arc: [0.95, PI * 2 - 0.95] });
  wall(b, SKULL, { from: 1.622, to: 1.71, rows: 1, n: 4, seed: 138, skin: 'head', high: [0.010, 0.018], gap: 0.008, arc: [-1.05, 1.05] });
  // A brow that hangs over the eyes, cheeks, and a jaw that grinds.
  b.add(map(rock([0.092, 0.03, 0.044], 141, { nu: 18, nv: 9, cuts: 12, depth: 0.7 }), (v) => v.set(v.x, v.y + 1.706 - Math.abs(v.x) * 0.1, v.z - 0.108 + Math.abs(v.x) * 0.32)), P.slab, 'head');
  stone(b, [0, 1.655, -0.128], [0.018, 0.034, 0.022], 142, 'head', P.dark, { nu: 9, nv: 7 });
  b.add(map(rock([0.09, 0.036, 0.052], 143, { nu: 18, nv: 9, cuts: 12, depth: 0.72 }), (v) => v.set(v.x, v.y + 1.574, v.z - 0.094 + Math.abs(v.x) * 0.34)), P.slab, 'head');
  b.both(() => {
    stone(b, [-0.062, 1.628, -0.09], [0.034, 0.028, 0.03], 144, 'head', P.dark, { nu: 10, nv: 7 });
    stone(b, [-0.102, 1.655, 0.004], [0.026, 0.044, 0.044], 146, 'head', P.pillar);
    const eye = onFlat([-0.045, 1.674, -0.1285], [-0.3, 0.06, -1], [0.16, 1, 0]);
    b.add(panel(eye, ellipse(0.034, 0.02, 14), { height: 0.002, bevel: 0.001, inner: 1, step: 1 }), P.void, 'head');
    b.add(panel(eye, [[0.026, -0.002], [0.010, 0.0085], [-0.024, 0.0045], [-0.022, -0.006], [0.004, -0.009]], { height: 0.006, bevel: 0.002, inner: 1, step: 1 }), P.eye, 'head');
    // Tusks of slag.
    b.add(horn([[-0.046, 1.588, -0.122], [-0.054, 1.61, -0.142], [-0.05, 1.636, -0.146]], 0.0105, { sides: 6, steps: 6 }), P.ash, 'head');
  });
  // The crack of a mouth.
  const mouth = onFlat([0, 1.609, -0.146], [0, -0.04, -1], [0, 1, 0], 6.5), jag = [[0.07, 0.004], [0.052, -0.006], [0.036, 0.007], [0.019, -0.005], [0.003, 0.008], [-0.015, -0.005], [-0.033, 0.006], [-0.05, -0.007], [-0.07, 0.003], [-0.052, -0.017], [-0.034, -0.004], [-0.016, -0.018], [0.001, -0.005], [0.018, -0.017], [0.035, -0.004], [0.053, -0.016]];
  b.add(panel(mouth, jag, { height: 0.004, bevel: 0.0015, sink: 0.012, inner: 1, step: 1, spine: [[-0.055, -0.004], [0.055, -0.004]] }), P.heart, 'head');
}

// Stones that will not come down circle round the heart.
const RING = [0, 1.262, 0.315];
function ring(b) {
  const roll = dice(151);
  b.apart(5, () => { for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 + (roll() - 0.5) * 0.2, r = 0.345 + (roll() - 0.5) * 0.03, q = 0.02 + roll() * 0.02; b.add(map(rock([q * 1.25, q, q * 0.9], 160 + i, { nu: 9, nv: 6, cuts: 9, depth: 0.62 }), (v) => v.applyAxisAngle(V(0, 0, 1), a).add(V(RING[0] + Math.cos(a) * r, RING[1] + Math.sin(a) * r, RING[2] + (roll() - 0.5) * 0.002 + 0.02 * Math.sin(i * 2.4)))), i % 3 === 1 ? P.heart : i % 2 ? P.slab : P.pillar, 'rotor0'); } });
}

export default {
  base,
  skins: {
    molten: { wash: 0.92, fx: [0xff5a0c, 0xffd23c] },
    'molten-soul': { shell: [0x1668b8], suit: [0x39434f], trim: [0x56626f], boots: [0x1c2229], metal: [0x7a8896], visor: [0xa8f4ff, 1, 0, 0.8], core: [0x3cc4ff], wash: 0.92, fx: [0x2a7dff, 0x9af6ff] },
    'molten-venom': { shell: [0x5e9a08], suit: [0x28332a], trim: [0x46543f], boots: [0x171d17], metal: [0x748062], visor: [0xf4ff5a], core: [0xa4f01c], wash: 0.92, fx: [0x74d414, 0xf2ff56] },
  },
  fit: { size: 1.02, shift: [0, 0.012, 0] },
  rig: { rotor0: ['chest', ...RING] },
  bumps: [['chest', 0, 0.09, 0.105, 0.185]],
  moves: { rotors: [{ axis: 'z', idle: 0.45, fast: 3.2 }] },

  build(b) {
    trunk(b);
    scarfWrap(b, { wide: 0.03, y: 0.034, fat: 1.05 });
    skirt(b);
    b.both((side) => { leg(b, side); foot(b, side); arm(b, side); });
    head(b);
    ring(b);
  },

  // A crown of splinters with a fire in it.
  crest(b) {
    const roll = dice(171);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2 + 0.2, high = i % 2 ? 0.115 : 0.17; shard(b, [Math.sin(a) * 0.066, 1.772 - 0.012 * Math.abs(Math.sin(a)), -Math.cos(a) * 0.076 + 0.004], [Math.sin(a) * 0.36, 1, -Math.cos(a) * 0.36], high + roll() * 0.03, 0.02 + roll() * 0.005, i % 3 ? P.pillar : P.dark, 'head', roll()); }
    for (const [x, z, high, r, turn] of [[0, 0.004, 0.25, 0.05, 0], [-0.03, -0.012, 0.17, 0.032, 2], [0.03, 0.02, 0.185, 0.034, 4]]) b.add(tube([0, 0.3, 0.6, 0.85, 1].map((t) => [x + 0.018 * Math.sin(t * 5 + turn) * t, 1.775 + high * t, z + 0.014 * Math.cos(t * 4 + turn) * t]), (t) => { const q = r * (0.55 + 1.5 * t * (1 - t)) * Math.sqrt(Math.max(0.0015, 1 - t ** 1.5)); return [q, q]; }, { sides: 8, steps: 10, caps: false }), P.flame, 'head');
  },
};
