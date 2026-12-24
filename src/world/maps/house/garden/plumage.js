import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { lerp, noise3, smoothstep } from '../../../../core/noise.js';
import { lit } from './shade.js';

// Small birds. One shape serves every kind. Their coats are painted once, a sheet of a picture for each, and the wings are
// feathers on an arm that the graphics card opens, beats and folds. The body looks along -z and is about one long.
export const KINDS = ['tit', 'robin', 'finch', 'sparrow', 'swallow'];
export const [TIT, ROBIN, FINCH, SPARROW, SWALLOW] = [0, 1, 2, 3, 4];
// How each is built: girth, head, arm and hand feathers, then tail, how deep its fork is, and the beak's length and strength.
const BUILD = [[1.02, 1.04, 1.0, 1.0], [1.10, 1.02, 1.02, 0.98], [0.95, 0.98, 1.05, 1.16], [1.08, 1.05, 0.98, 0.92], [0.88, 0.94, 1.02, 2.0]];
const TRIM = [[0.95, 0.03, 0.78, 0.92], [1.0, 0.0, 1.0, 0.82], [0.92, 0.16, 1.12, 1.12], [1.0, 0.02, 0.98, 1.38], [0.92, 1.9, 0.60, 0.95]];
const LEGS = [[0.13, 0.17, 0.23], [0.25, 0.13, 0.08], [0.40, 0.22, 0.17], [0.42, 0.24, 0.16], [0.08, 0.05, 0.04]];
const TAU = Math.PI * 2, BODY = 0, EYE = 1, BEAK = 2, QUILL = 3, COVERT = 4, TAIL = 5, LEG = 6, CORD = 7;

// ---- the shape ----

// Rows from the face to the root of the tail: how far back, how high its middle is, how wide, and how far up and down it goes.
const ROWS = [[-0.394, 0.020, 0.016, 0.015, 0.016], [-0.382, 0.025, 0.040, 0.034, 0.038], [-0.357, 0.034, 0.063, 0.057, 0.058], [-0.322, 0.041, 0.080, 0.071, 0.072], [-0.282, 0.041, 0.088, 0.075, 0.080], [-0.242, 0.034, 0.089, 0.075, 0.088], [-0.200, 0.023, 0.096, 0.081, 0.100], [-0.150, 0.011, 0.111, 0.092, 0.121], [-0.090, 0.002, 0.125, 0.103, 0.138], [-0.020, -0.002, 0.130, 0.106, 0.142], [0.050, 0.000, 0.121, 0.099, 0.131], [0.120, 0.006, 0.101, 0.083, 0.106], [0.180, 0.012, 0.077, 0.064, 0.078], [0.235, 0.018, 0.053, 0.045, 0.053], [0.285, 0.022, 0.031, 0.026, 0.032], [0.330, 0.024, 0.006, 0.006, 0.006]];
const rowAt = (t) => { const f = t * (ROWS.length - 1), i = Math.min(ROWS.length - 2, Math.floor(f)), k = f - i, [a, b, c, d] = [Math.max(0, i - 1), i, i + 1, Math.min(ROWS.length - 1, i + 2)].map((j) => ROWS[j]); return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * k + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * k * k + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * k ** 3)); };

// The picture of one kind: the body on top, from beak to tail and from back to belly, twice as fine on the head. Under it
// the long feathers of the wing side by side, then those of the tail and the small ones that cover the arm.
const SIZE = 512, HALF = 256, CELL = 28, QUILLS = 18, NECK = -0.20, FRONT = -0.475, REAR = 0.34;
const zToX = (z) => (z < NECK ? ((z - FRONT) / (NECK - FRONT)) * 288 : 288 + ((z - NECK) / (REAR - NECK)) * 224);
const xToZ = (x) => (x < 288 ? FRONT + (x / 288) * (NECK - FRONT) : NECK + ((x - 288) / 224) * (REAR - NECK));

// `fine` is what you see close up, `plain` the same with fewer corners for Low, `far` is for the flocks.
const DETAIL = { fine: { rows: 30, around: 22, quills: 18, tail: 10, steps: 8, coverts: [13, 6], eye: [10, 6], legs: true }, plain: { rows: 18, around: 12, quills: 12, tail: 6, steps: 4, coverts: [8, 3], eye: [6, 3], legs: true }, far: { rows: 9, around: 7, quills: 7, tail: 3, steps: 2, coverts: [4, 1], eye: null, legs: false } };

function shape(name) {
  const d = DETAIL[name], pos = [], nor = [], uv = [], part = [], idx = [], count = () => pos.length / 3;
  const put = (p, n, u, v, ...q) => { pos.push(...p); nor.push(...n); uv.push(u / SIZE, v / SIZE); part.push(...q); return count() - 1; };
  const grid = (first, w, h, loop = false) => { for (let j = 0; j < h - 1; j++) for (let i = 0; i < (loop ? w : w - 1); i++) { const a = first + j * w + i, b = first + j * w + ((i + 1) % w), c = a + w, e = b + w; idx.push(a, c, b, b, c, e); } };
  // A round thing given by its points, with normals worked out from them.
  const blob = (kind, w, h, at, map, side = 0) => {
    const first = count(), P = (i, j) => new THREE.Vector3(...at(((i % w) + w) % w, Math.min(h - 1, Math.max(0, j)))), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { a.subVectors(P(i + 1, j), P(i - 1, j)); b.subVectors(P(i, j + 1), P(i, j - 1)); if (a.lengthSq() < 1e-9) a.subVectors(P(i + 1, j + (j ? -1 : 1)), P(i - 1, j + (j ? -1 : 1))); put(at(i, j), b.cross(a).normalize().toArray(), ...map(i, j), kind, 0, side, 0); }
    grid(first, w, h, true);
  };
  const flip = (i, n) => { const t = i / n; return t <= 0.5 ? t * 2 : 2 - t * 2; };
  const skin = (i, j) => { const [z, y, w, up, down] = rowAt(j / (d.rows - 1)), a = (i / d.around) * TAU, c = Math.cos(a); return [Math.sin(a) * w, y + c * (c > 0 ? up : down), z]; };
  blob(BODY, d.around, d.rows, skin, (i, j) => [zToX(rowAt(j / (d.rows - 1))[0]), 3 + flip(i, d.around) * (HALF - 6)]);
  // The beak: two halves that meet in a dark line, the upper one a little longer and bent.
  const thick = name === 'far' ? 4 : 10, long = name === 'far' ? 2 : 6;
  blob(BEAK, thick, long, (i, j) => { const u = j / (long - 1), a = (i / thick) * TAU, r = 0.021 * (1 - u) ** 0.72 + 0.0012, c = Math.cos(a); return [Math.sin(a) * r * 0.86, 0.017 + c * r * (c > 0 ? 1 : 0.82) - 0.010 * u * u, -0.383 - u * 0.082]; }, (i, j) => [zToX(-0.392 - (j / (long - 1)) * 0.075), 3 + flip(i, thick) * (HALF - 6)]);
  if (d.eye) for (const s of [-1, 1]) blob(EYE, d.eye[0], d.eye[1], (i, j) => { const a = s * (i / d.eye[0]) * TAU, t = (j / (d.eye[1] - 1)) * 1.5, r = 0.0170; return [s * (0.0670 + Math.cos(t) * r * 0.62), 0.052 + Math.sin(a) * Math.sin(t) * r, -0.330 + Math.cos(a) * Math.sin(t) * r + (Math.cos(t) - 1) * 0.004]; }, () => [4, 4], s);

  // A long feather lies along x from its root, y across it, and z says which one it is. Its tip is round.
  const vane = (u, tip) => smoothstep(-0.10, 0.16, u) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - tip) / (1 - tip)) ** 2));
  const steps = (tip) => Array.from({ length: d.steps + 1 }, (_, j) => { const n = Math.ceil(d.steps * 0.4); return d.steps < 4 ? j / d.steps : j <= n ? (j / n) * tip : tip + (1 - tip) * Math.sin((((j - n) / (d.steps - n)) * Math.PI) / 2); });
  const feather = (kind, t, side, half, x0, y0, tip) => {
    const first = count(), list = steps(tip);
    for (const u of list) for (const v of [-1, 0, 1]) { const w = d.steps < 4 ? Math.max(0.42, vane(u, 0.72)) : Math.max(0.05, vane(u, tip)); put([u, v * half * w, half], [0, v, 0], x0 + v * w * (CELL / 2 - 2), y0 + 4 + u * 118, kind, t, side, v); }
    grid(first, 3, list.length);
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < d.quills; i++) { const t = i / (d.quills - 1); feather(QUILL, t, s, (0.62 / d.quills) * (t > 0.5 ? 0.92 : 0.86) + 0.008, 14 + Math.round(t * (QUILLS - 1)) * CELL, HALF, t > 0.5 ? 0.80 : 0.86); }
    // Small feathers cover the arm above and below.
    const [w, h] = d.coverts;
    for (const top of [1, -1]) { const first = count(); for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const u = j / h, t = i / w; put([u, 0, top * (0.030 * Math.sqrt(u) * (1.12 - u) ** 1.2 + 0.002)], [0, top, u], 182 + t * 326, (top > 0 ? 387 : 451) + u * 58, COVERT, t, s, top); } grid(first, w + 1, h + 1); }
  }
  for (let i = 0; i < d.tail; i++) { const t = (i / (d.tail - 1)) * 2 - 1; feather(TAIL, t, 0, name === 'far' ? 0.036 : 0.021, 14 + Math.round(Math.abs(t) * 5) * CELL, 384, 0.84); }
  if (d.legs) for (const s of [-1, 1]) {
    // A shank and four toes with claws, standing. The first stretch is still in feathers.
    const tube = (points, radii, k, n = 5) => blob(LEG, n, points.length, (i, j) => { const a = (i / n) * TAU, p = points[j], q = points[Math.min(points.length - 1, j + 1)], o = points[Math.max(0, j - 1)], flat = Math.abs(q[1] - o[1]) < Math.abs(q[2] - o[2]); return flat ? [p[0] + Math.cos(a) * radii[j], p[1] + Math.sin(a) * radii[j], p[2]] : [p[0] + Math.sin(a) * radii[j], p[1], p[2] + Math.cos(a) * radii[j]]; }, () => [k, 0], s);
    tube([[0, 0.045, 0], [0, 0.010, 0.006], [0, -0.022, 0.012], [0, -0.040, 0.014]], [0.034, 0.026, 0.013, 0.006], 360);
    tube([[0, -0.030, 0.014], [0, -0.085, 0.004], [0, -0.136, -0.004]], [0.0062, 0.0050, 0.0068], 0);
    for (const [a, l] of [[-0.42, 0.052], [0, 0.064], [0.42, 0.052], [Math.PI, 0.046]]) { const x = Math.sin(a), z = -Math.cos(a); tube([[0, -0.137, -0.004], [x * l * 0.55, -0.134, -0.004 + z * l * 0.55], [x * l, -0.140, -0.004 + z * l], [x * l * 1.28, -0.154, -0.004 + z * l * 1.28]], [0.0062, 0.0056, 0.0046, 0.0008], 0, 4); }
  }
  // What a bird carries hangs from this: a cord as long as you say.
  if (d.legs) blob(CORD, 5, 2, (i, j) => [Math.cos((i / 5) * TAU), j, Math.sin((i / 5) * TAU)], () => [4, 4]);
  return { position: Float32Array.from(pos), normal: Float32Array.from(nor), uv: Float32Array.from(uv), aPart: Float32Array.from(part), index: Uint16Array.from(idx) };
}

// ---- the coats ----

const hex = (h) => [16, 8, 0].map((s) => (((h >> s) & 255) / 255) ** 2.2);
const INK = hex(0x14161c), WHITE = hex(0xf3f1ea), SLATE = hex(0x3d4654);
const set = (o, c) => { o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; }, lay = (o, c, k) => { k = Math.min(1, Math.max(0, k)); for (let i = 0; i < 3; i++) o[i] += (c[i] - o[i]) * k; };
const between = (a, b, soft, v) => smoothstep(a - soft, a + soft, v) * smoothstep(b + soft, b - soft, v);
// How close a place on the head is to the line from one to another. Round the head counts as far as along it.
const near = (x, a, [x0, a0], [x1, a1]) => { const q = 0.26, dx = x1 - x0, da = (a1 - a0) * q, t = Math.min(1, Math.max(0, ((x - x0) * dx + (a - a0) * q * da) / (dx * dx + da * da))); return Math.hypot(x - x0 - t * dx, (a - a0) * q - t * da); };

// `x` is how far back and `a` how far round from the back, 0, to the belly, 1. The eye sits at -0.33 and 0.45.
const [COBALT, MOSS, SULPHUR, NAVY] = [0x3f78c9, 0x7f9450, 0xf2d234, 0x161f3d].map(hex), [OLIVE, FLAME, ASH, BUFF, CREAM] = [0x74613f, 0xdd6a28, 0x8f9ba4, 0xb99a6a, 0xf0eada].map(hex);
const [CRIMSON, TAWNY, GOLD] = [0xc4161a, 0xa87846, 0xffc814].map(hex), [CROWN, CHESTNUT, DOVE, CHEEK] = [0x6f6c69, 0x7d4320, 0xb3aa9c, 0xd2cdc2].map(hex), [STEEL, RUST] = [0x16244f, 0x97310f].map(hex);
const COAT = [
  (x, a, o) => {
    set(o, SULPHUR); lay(o, WHITE, smoothstep(0.13, 0.27, x) * 0.6 + smoothstep(0.90, 1.0, a) * smoothstep(-0.02, 0.10, x) * 0.6); lay(o, SLATE, smoothstep(0.945, 0.985, a) * between(-0.10, 0.10, 0.03, x) * 0.8);
    lay(o, MOSS, smoothstep(0.53, 0.42, a)); lay(o, hex(0x9fb04c), between(0.40, 0.52, 0.03, a) * 0.4); lay(o, COBALT, smoothstep(0.22, 0.29, x) * smoothstep(0.5, 0.4, a) * 0.8);
    const head = smoothstep(-0.208, -0.226, x); lay(o, WHITE, head);
    lay(o, hex(0xa9c2d6), smoothstep(-0.246, -0.236, x) * smoothstep(-0.200, -0.214, x) * smoothstep(0.24, 0.14, a));
    lay(o, COBALT, smoothstep(0.285, 0.255, a) * between(-0.368, -0.250, 0.006, x));
    lay(o, NAVY, smoothstep(0.0125, 0.0085, near(x, a, [-0.392, 0.50], [-0.325, 0.45]))); lay(o, NAVY, smoothstep(0.0130, 0.0085, near(x, a, [-0.325, 0.45], [-0.226, 0.37])));
    // The collar runs from the bib round the white cheek and up to the nape.
    lay(o, NAVY, smoothstep(0.0150, 0.0100, Math.min(near(x, a, [-0.222, 0.30], [-0.212, 0.50]), near(x, a, [-0.212, 0.50], [-0.232, 0.74]), near(x, a, [-0.232, 0.74], [-0.290, 0.90]))));
    lay(o, NAVY, smoothstep(0.80, 0.86, a) * smoothstep(-0.262, -0.285, x));
  },
  (x, a, o) => {
    set(o, CREAM); lay(o, WHITE, smoothstep(0.8, 1, a) * smoothstep(0.0, 0.1, x)); lay(o, BUFF, between(0.44, 0.74, 0.06, a) * smoothstep(-0.05, 0.05, x) * 0.85); lay(o, OLIVE, smoothstep(0.52, 0.42, a)); lay(o, hex(0x8d5a2c), smoothstep(0.20, 0.30, x) * smoothstep(0.55, 0.45, a) * 0.7);
    // Its breast is the colour of the fire, with a band of ash round it.
    const top = x < -0.30 ? lerp(0.20, 0.36, smoothstep(-0.385, -0.315, x)) : lerp(0.36, 0.50, smoothstep(-0.30, -0.19, x)), k = smoothstep(top - 0.015, top + 0.02, a), end = smoothstep(0.004, -0.018, x - 0.03 * Math.sin((a - 0.5) * 3.0));
    lay(o, ASH, smoothstep(top - 0.13, top - 0.05, a) * smoothstep(0.035, 0.0, x - 0.02) * smoothstep(-0.36, -0.31, x) * 0.92); lay(o, FLAME, k * end);
  },
  (x, a, o) => {
    set(o, WHITE); lay(o, TAWNY, between(0.44, 0.78, 0.07, a) * between(-0.19, 0.02, 0.05, x) * 0.92); lay(o, BUFF, between(0.44, 0.70, 0.07, a) * smoothstep(0, 0.1, x) * 0.6); lay(o, TAWNY, smoothstep(0.52, 0.42, a)); lay(o, WHITE, smoothstep(0.20, 0.26, x) * 0.9);
    const head = smoothstep(-0.205, -0.225, x); lay(o, WHITE, head); lay(o, hex(0xd9b98a), head * smoothstep(-0.262, -0.235, x) * 0.55);
    lay(o, INK, smoothstep(0.31, 0.27, a) * between(-0.345, -0.236, 0.006, x)); lay(o, INK, smoothstep(0.017, 0.011, near(x, a, [-0.250, 0.24], [-0.238, 0.62])));
    lay(o, CRIMSON, smoothstep(-0.312, -0.324, x + 0.02 * Math.cos((a - 0.5) * 4)) * smoothstep(0.05, 0.12, a + 0.1)); lay(o, INK, smoothstep(0.0125, 0.008, near(x, a, [-0.392, 0.50], [-0.345, 0.46])));
  },
  (x, a, o) => {
    set(o, DOVE); lay(o, CHEEK, smoothstep(0.75, 1, a) * smoothstep(-0.12, 0.0, x)); lay(o, CHESTNUT, smoothstep(0.52, 0.42, a) * smoothstep(0.20, 0.10, x)); lay(o, CROWN, smoothstep(0.10, 0.20, x) * smoothstep(0.54, 0.44, a));
    // Dark streaks run down its back.
    lay(o, hex(0x2a1a10), between(-0.17, 0.13, 0.03, x) * smoothstep(0.42, 0.34, a) * smoothstep(0.25, 0.75, Math.cos(a * 46) * 0.5 + 0.5 + 0.5 * noise3(x * 40, a * 30, 2)) * 0.85);
    const head = smoothstep(-0.205, -0.225, x); lay(o, CHEEK, head); lay(o, CHESTNUT, head * between(0.26, 0.47, 0.02, a) * smoothstep(-0.345, -0.325, x) + between(-0.245, -0.18, 0.02, x) * smoothstep(0.52, 0.47, a) * 0.9); lay(o, CROWN, head * smoothstep(0.30, 0.26, a));
    lay(o, INK, smoothstep(0.016, 0.010, near(x, a, [-0.392, 0.50], [-0.322, 0.46]))); lay(o, INK, smoothstep(0.70, 0.76, a + smoothstep(-0.30, -0.18, x) * -0.06) * smoothstep(-0.150, -0.185, x));
  },
  (x, a, o) => {
    set(o, CREAM); lay(o, hex(0xe2b98c), smoothstep(0.5, 0.9, a) * smoothstep(0.05, 0.25, x) * 0.5); lay(o, STEEL, smoothstep(0.545, 0.50, a)); lay(o, STEEL, smoothstep(-0.140, -0.158, x - 0.02 * Math.sin(a * 5))); lay(o, RUST, smoothstep(0.57, 0.62, a) * smoothstep(-0.215, -0.232, x)); lay(o, RUST, smoothstep(-0.352, -0.364, x) * smoothstep(0.50, 0.42, a));
  },
];
const HORN = [0x34363c, 0x3a3029, 0xe9d3b4, 0x46413c, 0x17171b].map(hex);

// The long feathers: `t` is 0 at the body and 1 at the tip of the wing, `v` 1 at the edge that meets the air.
const FLIGHT = [
  (t, u, v, o) => { set(o, SLATE); lay(o, hex(0x5d92cf), smoothstep(0.10, 0.34, v)); if (t < 0.18) lay(o, hex(0x5b7d8c), 0.8); lay(o, WHITE, smoothstep(0.93, 0.97, u) * (t < 0.5 ? 0.9 : 0.25) + between(0.35, 0.8, 0.1, u) * smoothstep(0.75, 0.95, v) * smoothstep(0.6, 0.8, t) * 0.7); },
  (t, u, v, o) => { set(o, hex(0x4d4030)); lay(o, hex(0x857044), smoothstep(0.15, 0.6, v)); },
  (t, u, v, o) => { set(o, hex(0x101013)); lay(o, GOLD, smoothstep(0.60, 0.545, u) * smoothstep(0.02, 0.10, t)); lay(o, WHITE, smoothstep(0.925, 0.955, u)); },
  (t, u, v, o) => { set(o, hex(0x3a2c22)); lay(o, hex(0xa9743f), smoothstep(t < 0.4 ? 0.2 : 0.6, 0.85, Math.abs(v))); lay(o, BUFF, smoothstep(0.93, 0.97, u) * 0.7); },
  (t, u, v, o) => { set(o, hex(0x11151f)); lay(o, STEEL, smoothstep(-0.1, 0.5, v) * 0.8); },
];
// Those that cover the arm, from its edge, 0, to their tips over the long ones.
const COVER = [
  (t, u, o) => { set(o, hex(0x4a84cd)); lay(o, MOSS, smoothstep(0.10, 0.0, t) * 0.5); lay(o, WHITE, smoothstep(0.87, 0.90, u) * smoothstep(0.62, 0.52, t)); },
  (t, u, o) => { set(o, hex(0x776342)); lay(o, BUFF, smoothstep(0.90, 0.95, u) * 0.5); },
  (t, u, o) => { set(o, hex(0x131316)); lay(o, TAWNY, smoothstep(0.10, 0.0, t) * 0.8); lay(o, GOLD, smoothstep(0.66, 0.72, u) * smoothstep(0.02, 0.10, t)); },
  (t, u, o) => { set(o, CHESTNUT); lay(o, hex(0x3a2c22), smoothstep(0.55, 0.75, u) * 0.8); lay(o, WHITE, between(0.46, 0.53, 0.015, u) * smoothstep(0.7, 0.5, t)); lay(o, hex(0xa9743f), smoothstep(0.90, 0.95, u)); },
  (t, u, o) => { set(o, STEEL); },
];
const TAILS = [
  (t, u, v, o) => { set(o, hex(0x4d80bf)); lay(o, SLATE, smoothstep(0.1, -0.4, v) * 0.7); if (t > 0.9) lay(o, WHITE, smoothstep(0.4, 0.6, v)); },
  (t, u, v, o) => { set(o, hex(0x5e4c31)); lay(o, hex(0x7d6440), smoothstep(0.1, 0.6, v)); },
  (t, u, v, o) => { set(o, hex(0x101013)); lay(o, WHITE, smoothstep(0.93, 0.96, u) + (t > 0.7 ? between(0.55, 0.80, 0.03, u) * smoothstep(0.35, 0.2, v) : 0)); },
  (t, u, v, o) => { set(o, hex(0x45352a)); lay(o, hex(0x8f7150), smoothstep(0.55, 0.9, Math.abs(v))); },
  (t, u, v, o) => { set(o, hex(0x0f1420)); lay(o, STEEL, smoothstep(0, 0.6, v) * 0.6); if (t < 0.95) lay(o, WHITE, between(0.66, 0.76, 0.03, u) * smoothstep(0.4, 0.2, v)); },
];
const LINING = [0xc9cfd2, 0xc9b99a, 0xd9d4c8, 0xbfb5a6, 0xd9c7a8].map(hex);
// How much a coat shines: a swallow is polished steel, the others are soft.
const POLISH = [0.16, 0.08, 0.12, 0.08, 0.62];

// Body feathers lie like tiles, each over the next one back. Gives how far along the one on top a place is, or how close to its edge.
function tile(x, a, long, wide) {
  const row = x / long, j = Math.floor(row);
  for (let k = j - 2; k <= j; k++) { const u = (row - k) / 2.6, c = a * wide + (((k % 2) + 2) % 2) * 0.5, v = (c - Math.floor(c) - 0.5) * 1.7, edge = 1 - (Math.max(0, (u - 0.45) / 0.55) ** 2 + v * v); if (edge > 0) return [u, edge]; }
  return [1, 0];
}

// `size` is how many texels a sheet is across. Low makes do with half of what they were drawn for.
export const coats = (size = SIZE) => made(`garden coats ${size}`, () => {
  const data = new Uint8Array(size * size * 4 * KINDS.length), o = [0, 0, 0], step = SIZE / size, spot = (i) => (i + 0.5) * step - 0.5;
  KINDS.forEach((_, kind) => {
    const save = (x, y, shine) => { const i = ((kind * size + y) * size + x) * 4; for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.max(0, Math.sqrt(Math.max(0, o[c])) * 255)); data[i + 3] = shine * 255; }, tone = (k) => { for (let c = 0; c < 3; c++) o[c] *= k; };
    for (let Y = 0; Y < size / 2; Y++) for (let X = 0; X < size; X++) {
      const x = spot(X), y = spot(Y), z = xToZ(x + 0.5), a = Math.min(1, Math.max(0, (y - 2.5) / (HALF - 6)));
      if (z < -0.394) { set(o, HORN[kind]); tone(1 + 0.25 * noise3(x * 0.2, y * 0.05, 3)); lay(o, INK, smoothstep(0.035, 0.015, Math.abs(a - 0.53 - (z + 0.394) * 0.6)) * 0.85); if (kind === FINCH) lay(o, SLATE, smoothstep(-0.448, -0.466, z) * 0.7); save(X, Y, 0.55); continue; }
      // Edges between two colours are as ragged as feathers are.
      const head = smoothstep(-0.16, -0.24, z), long = lerp(0.021, 0.0075, head), [u, edge] = tile(z, a, long, lerp(17, 26, head)), rag = noise3(z * 60, a * 34, 5 + kind), hair = noise3(z * 46, a * 170, 9);
      COAT[kind](z - (u - 0.5) * long * 0.9 + rag * 0.0045, a + rag * 0.014, o);
      // On the back you can tell them apart. Below they are down, loose and soft as fur.
      const deep = lerp(1, 0.4, head) * lerp(1, 0.22, smoothstep(0.40, 0.56, a)); tone((1 - 0.20 * deep * (1 - u)) * (1 - 0.26 * deep * smoothstep(0.24, 0.0, edge)) * (1 + 0.20 * hair + 0.17 * noise3(z * 19, a * 62 + rag * 0.6, 6) + 0.09 * noise3(z * 14, a * 9, 1)));
      save(X, Y, POLISH[kind] * (kind === SWALLOW ? smoothstep(0.62, 0.5, a) : 1));
    }
    for (let Y = size / 2; Y < size; Y++) for (let X = 0; X < size; X++) {
      const x = spot(X), y = spot(Y), tail = y >= 384;
      if (tail && x >= 6 * CELL) {
        const t = Math.min(1, Math.max(0, (x - 181.5) / 326)), top = y < 448, u = Math.min(1, Math.max(0, (y - (top ? 386.5 : 450.5)) / 58));
        // Three rows of them, the last one long.
        const row = u < 0.24 ? 0 : u < 0.5 ? 1 : 2, r = row === 0 ? u / 0.24 : row === 1 ? (u - 0.24) / 0.26 : (u - 0.5) / 0.5, c = t * [30, 22, 17][row], v = Math.abs(c - Math.floor(c) - 0.5) * 2;
        if (top) COVER[kind](t, u + 0.03 * noise3(t * 60, u * 8, 4), o); else { set(o, LINING[kind]); if (kind === TIT || kind === FINCH) lay(o, SULPHUR, 0.25); }
        tone((0.80 + 0.26 * r) * (1 - 0.34 * smoothstep(0.66, 1, v)) * (1 + 0.12 * noise3(t * 220, u * 14, 7))); save(X, Y, POLISH[kind]); continue;
      }
      const i = Math.floor(x / CELL), v = ((x + 0.5 - i * CELL) - CELL / 2) / (CELL / 2 - 2), u = Math.min(1, Math.max(0, (y - (tail ? 388 : 260) + 0.5) / 118)), w = Math.min(1, Math.max(-1, v)), shaft = 0.32;
      if (tail) TAILS[kind](i / 5, u, w, o); else FLIGHT[kind](Math.min(1, i / (QUILLS - 1)), u, w, o);
      // Barbs slant away from the shaft, which is pale, and here and there they have come apart.
      const slant = u * 118 - Math.abs(w - shaft) * 11, barb = noise3(slant * 0.75, i * 7.7, 3), torn = smoothstep(0.42, 0.62, noise3(slant * 0.13, i * 3.1 + (w > shaft ? 5 : 0), 8));
      tone((1 + 0.24 * barb) * (1 - 0.30 * torn) * (1 - 0.32 * smoothstep(0.72, 1.0, Math.abs(w)))); lay(o, hex(0x8a7a66), smoothstep(0.13, 0.05, Math.abs(w - shaft)) * 0.42 * (1 - u * 0.8)); save(X, Y, POLISH[kind]);
    }
  });
  return Object.assign(new THREE.DataArrayTexture(data, size, size, KINDS.length), { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
});

// ---- drawing them ----

const list = (v) => ({ value: v.map((c) => new THREE.Vector4(...c)) });
const VERTEX = /* glsl */ `
attribute vec4 aPart, aAt, aTurn, aBeat, aPose, aMore; uniform vec4 uBuild[5], uTrim[5]; uniform vec3 uLeg[5];
varying vec3 vP, vN; varying vec2 vUv; varying vec4 vIs, vTint;
vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
// Lays something flat (out, back, up) along a line that bends at the wrist.
vec3 bend(vec3 q, float p1, float p2, float at, out float end) {
  float x = 0.0, y = 0.0, s = q.x * 0.25; for (int i = 0; i < 4; i++) { float p = mix(p1, p2, smoothstep(at * 0.35, at * 1.7, (float(i) + 0.5) * s)); x += cos(p) * s; y += sin(p) * s; }
  end = mix(p1, p2, smoothstep(at * 0.35, at * 1.7, q.x)); return vec3(x - sin(end) * q.z, y + cos(end) * q.z, q.y);
}
void main() {
  float kind = aPart.x, t = aPart.y, side = aPart.z, size = aAt.w, species = floor(aPose.x), puff = aMore.w; int who = int(species + 0.5); vec4 build = uBuild[who], trim = uTrim[who];
  vec3 p = position, n = normal; vUv = uv; vIs = vec4(species, 0.0, 0.0, fract(aPose.x)); vTint = vec4(0.0);
  vec3 down = spin(vec4(-aTurn.xyz, aTurn.w), vec3(0.0, -1.0, 0.0));
  if (kind < 2.5) {
    float head = 1.0 - smoothstep(-0.29, -0.11, p.z); if (kind > 0.5) head = 1.0;
    if (kind > 1.5) { p.z = -0.383 + (p.z + 0.383) * trim.z; p.xy = vec2(0.0, 0.017) + (p.xy - vec2(0.0, 0.017)) * trim.w; }
    float girth = mix(build.x * (1.0 + 0.13 * puff), build.y, head); p.xy = vec2(0.0, 0.01) + (p.xy - vec2(0.0, 0.01)) * girth;
    // The neck turns the head and leaves the shoulders where they are.
    const vec3 NECK = vec3(0.0, 0.0, -0.17); p -= NECK; mat2 nod = rot(aPose.z * head), look = rot(aPose.y * head); p.yz = nod * p.yz; n.yz = nod * n.yz; p.xz = look * p.xz; n.xz = look * n.xz; p += NECK;
    p.z += 0.045 * puff * head; if (kind > 0.5 && kind < 1.5) vTint = vec4(0.0045, 0.0035, 0.003, 1.0);
  } else if (kind < 4.5) {
    // A wing: feathers fan out from an arm of three bones. Shut, they lie on top of each other along the flank.
    float beat = aBeat.x, strong = aBeat.y, up = max(0.0, -sin(beat)) * smoothstep(0.1, 0.5, strong), shut = smoothstep(0.55, 1.0, aBeat.z), f = clamp(aBeat.z + up * 0.50, 0.0, 1.0), hand = smoothstep(0.36, 0.66, t), u = position.x, h2 = max(t * 2.0 - 1.0, 0.0);
    vec2 wrist = mix(vec2(0.27 * build.z, -0.050), vec2(0.052, -0.040), f), tip = wrist + mix(vec2(0.115 * build.z, 0.038), vec2(0.034, 0.090), f), root = t < 0.5 ? mix(vec2(0.0), wrist, t * 2.0) : mix(wrist, tip, h2);
    float turn = mix(mix(1.80, 1.50, min(t * 2.0, 1.0)) - 1.10 * h2, mix(1.76, 1.71, t), f), reach = mix(mix(0.225, 0.275, min(t * 2.0, 1.0)) + 0.165 * sin(min(h2 * 1.75, 1.5708)) - 0.05 * smoothstep(0.75, 1.0, h2) * step(build.w, 1.5), 1.0, 0.0) * mix(1.0, build.w, hand * (0.35 + 0.65 * h2)) * mix(1.0, 0.86, shut);
    vec2 dir = vec2(cos(turn), sin(turn)), lead = vec2(dir.y, -dir.x); float flex = aBeat.y * sin(beat) * 0.10 * hand;
    vec2 q; float h, slope, tilt = 0.0;
    if (kind < 3.5) {
      float across = position.y * mix(1.0, 1.0 + 0.22 * (build.w - 1.0), hand) * mix(1.0, 0.92, shut); q = root + dir * (u * reach) + lead * across; tilt = 0.20; h = across * tilt + (1.0 - t) * 0.012 * mix(0.4, 1.0, shut) - 0.018 * u * u * (1.0 - hand) + flex * u * u; slope = 2.0 * u * flex / reach; vIs.y = 1.0; vUv.x += 0.0;
    } else {
      float cover = mix(0.62, 0.42, hand) * reach; q = root + dir * (mix(-0.022, 1.0, u) * cover) + lead * 0.008 * sin(t * 3.14); h = position.z * mix(1.0, 0.62, hand) + (normal.y > 0.0 ? 0.012 * u : -0.004) + 0.006 * shut; slope = normal.y * mix(0.9, -0.22, min(1.0, normal.z * 1.6)) * (1.0 - 0.5 * hand); vIs.y = normal.y > 0.0 ? 0.35 : 0.5;
    }
    // The hand lags behind the arm, and twists so that it bites the air on the way down and slips through it on the way up.
    float twist = strong * (0.10 + 0.34 * hand) * sin(beat) * (1.0 - shut), a = strong * cos(beat), b = strong * (cos(beat - 0.62) * 1.12 - 0.40 * up); h += (q.y + 0.03) * twist;
    float p1 = mix(aBeat.w + a, -0.72, shut), p2 = mix(aBeat.w * 0.55 + b, -1.62, shut), end; vec3 w = bend(vec3(q, h), p1, p2, mix(0.25 * build.z, 0.075, f), end);
    vec3 up3 = vec3(-dot(vec2(0.0, 1.0), vec2(0.0)), 0.0, 0.0); float da = -(dir.x * -slope) - lead.x * tilt, db = -(dir.y * -slope) - lead.y * tilt - twist; up3 = normalize(vec3(da * cos(end) - sin(end), da * sin(end) + cos(end), db));
    n = kind > 3.5 ? up3 * normal.y : up3; w.x *= 1.0 - 0.34 * shut * smoothstep(0.12, 0.50, w.z);
    p = mix(vec3(0.074, 0.054, -0.150), vec3(0.094 * build.x * (1.0 + 0.13 * puff), 0.074, -0.150), shut) + w; p.x *= side; n.x *= side;
  } else if (kind < 5.5) {
    float far = abs(t), u = position.x, fork = trim.y, streamer = pow(far, 9.0) * step(1.0, fork), reach = 0.34 * trim.x * (1.0 + (fork < 1.0 ? fork * far * far : 0.55 * far * far + 1.35 * streamer)), fan = t * (0.055 + aMore.x * 0.62), across = position.y * (1.0 + 0.7 * aMore.x) * mix(1.0, 1.0 - 0.72 * u, streamer);
    vec2 dir = vec2(sin(fan), cos(fan)); p = vec3(t * 0.017 + dir.x * u * reach + dir.y * across, -0.010 * far + across * sign(t) * -0.10 + 0.010, dir.y * u * reach - dir.x * across); n = normalize(vec3(-t * 0.22, 1.0, 0.0));
    mat2 cock = rot(-aMore.y); p.yz = cock * p.yz; n.yz = cock * n.yz; p += vec3(0.0, 0.016, 0.225); vIs.y = 1.0;
  } else if (kind < 6.5) {
    // Legs hang straight down whichever way the body leans. In flight they are drawn up into the feathers.
    float out1 = aPose.w; mat2 hang = rot(atan(down.z, -down.y) * -1.0 - (1.0 - out1) * 1.5); p *= mix(0.35, 1.0, out1); p.x *= side; p.yz = hang * p.yz; n.yz = hang * n.yz; n.x *= side; p += vec3(side * 0.046 * build.x, -0.088 * build.x - 0.01 * puff, 0.025); p.y += (1.0 - out1) * 0.05;
    vTint = vec4(uLeg[who], uv.x > 0.5 ? 0.0 : 1.0); if (uv.x > 0.5) vUv = vec2(0.74, 0.46); if (out1 < 0.02) p = vec3(0.0);
  } else { p = vec3(0.0); if (aMore.z > 0.0) { p = vec3(0.0, -0.088 * build.x, 0.025) + down * 0.10; } vTint = vec4(0.20, 0.12, 0.055, 1.0); }
  vec3 w = aAt.xyz + spin(aTurn, p) * size; n = spin(aTurn, n);
  if (kind > 6.5 && aMore.z > 0.0) { float r = 0.16; w += vec3(position.x * r, -position.y * aMore.z, position.z * r); n = vec3(position.x, 0.0, position.z); }
  // How much sky a place on the belly or under the wing sees.
  vIs.z = kind < 0.5 ? 0.72 + 0.28 * smoothstep(-0.10, 0.06, position.y) : 1.0; vP = w; vN = n; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const FRAGMENT = /* glsl */ `
precision highp sampler2DArray; uniform sampler2DArray tCoat; varying vec3 vP, vN; varying vec2 vUv; varying vec4 vIs, vTint;
void main() {
  vec3 v = normalize(vP - cameraPosition), n = normalize(vN); float under = step(0.0, dot(n, v)); n *= 1.0 - 2.0 * under;
  vec4 coat = texture(tCoat, vec3(vUv, floor(vIs.x + 0.5))); vec3 c = coat.rgb * coat.rgb; float gloss = coat.a, thin = vIs.y, sun = yardSun(vP), open = vIs.z;
  // From below feathers are pale and greyish.
  c = mix(c, mix(vec3(dot(c, vec3(0.3, 0.5, 0.2))), c, 0.55) * 0.7 + 0.085, under * step(0.9, thin)); c *= 0.90 + 0.20 * vIs.w; c = mix(c, vTint.rgb, vTint.a); gloss = mix(gloss, vTint.r < 0.01 ? 1.0 : 0.3, vTint.a);
  float nl = dot(n, SUN_DIR), soft = mix(0.22, 0.05, thin), day = max(0.0, (nl + soft) / (1.0 + soft)); vec3 light = SUN_E * day * sun + skyLight(n, open);
  float facing = clamp(-dot(n, v), 0.0, 1.0), rim = pow(1.0 - facing, 3.0); vec3 h = normalize(SUN_DIR - v);
  vec3 col = c * light / PI + c * through(v, n, sun) * thin * 0.95 / PI;
  // Down at the edge of the body catches the light from behind.
  col += (c * 0.6 + 0.10) * rim * (1.0 - vTint.a) * (1.0 - thin) * (SUN_E * sun * (0.035 + 0.16 * pow(max(dot(v, SUN_DIR), 0.0), 3.0)) + 0.05 * skyLight(n, 1.0));
  float sharp = mix(14.0, 260.0, step(0.9, gloss)), nh = max(dot(n, h), 0.0); col += SUN_E * sun * max(nl, 0.0) * gloss * gloss * (0.05 + 0.5 * pow(1.0 - max(dot(h, -v), 0.0), 5.0)) * pow(nh, sharp) * (sharp + 2.0) * 0.16;
  col += (gloss > 0.9 ? 1.0 : 0.30 * gloss) * skyLight(reflect(v, n), 1.0) * (0.035 + 0.6 * rim) / PI * mix(vec3(1.0), vec3(0.45, 0.75, 1.6), step(0.5, gloss) * step(gloss, 0.9) * step(3.5, vIs.x));
  gl_FragColor = vec4(air(col, vP), 1.0);
}`;

export const feathered = () => lit({ side: THREE.DoubleSide, uniforms: { tCoat: { value: null }, uBuild: list(BUILD), uTrim: list(TRIM), uLeg: { value: LEGS.map((c) => new THREE.Vector3(...c)) } }, vertex: VERTEX, fragment: FRAGMENT });

// As many birds as `most` in one mesh. `write` puts one in the next place.
const EACH = ['aAt', 'aTurn', 'aBeat', 'aPose', 'aMore'];
export class Flight {
  constructor(name, most, material) {
    const g = this.geometry = new THREE.InstancedBufferGeometry(), s = made(`garden bird ${name}`, () => shape(name));
    for (const [key, size] of [['position', 3], ['normal', 3], ['uv', 2], ['aPart', 4]]) g.setAttribute(key, new THREE.BufferAttribute(s[key], size));
    g.setIndex(new THREE.BufferAttribute(s.index, 1)); this.data = EACH.map((key) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(key, a); return a; });
    this.most = most; g.instanceCount = 0; this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
  }

  begin() { this.geometry.instanceCount = 0; }

  write(b) {
    const g = this.geometry, i = g.instanceCount; if (i >= this.most) return;
    const [at, turn, beat, pose, more] = this.data; g.instanceCount++;
    at.setXYZW(i, b.p.x, b.p.y, b.p.z, b.size); turn.setXYZW(i, b.q.x, b.q.y, b.q.z, b.q.w); beat.setXYZW(i, b.beat, b.strong, b.shut, b.rise);
    pose.setXYZW(i, b.kind + b.tone, b.look, b.nod, b.legs); more.setXYZW(i, b.fan, b.cock, b.cord, b.puff);
  }

  end() { this.mesh.visible = this.geometry.instanceCount > 0; for (const a of this.data) a.needsUpdate = true; }
}
// One bird, at rest until somebody moves it. `size` is how many units one of its lengths is.
export const bird = (kind, size, tone = 0.5) => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), kind, size, tone: Math.min(0.99, tone), beat: 0, strong: 0, shut: 0, rise: 0, look: 0, nod: 0, legs: 0, fan: 0, cock: 0, cord: 0, puff: 0 });
// Their size in the world: beak to tail nine for a blue tit, eleven for a robin.
export const LONG = [9.0, 11.0, 9.4, 11.4, 9.6];
