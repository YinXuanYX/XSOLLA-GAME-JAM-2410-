import { rng } from '../../../core/noise.js';
import { M, TAU, V, pose } from './kit.js';
import { RADIUS, pointAt } from './marbles.js';
import { LOFT, UP, WELL } from './plan.js';
import { BEECH, BLUE, CARD, GREEN, IVORY, ORANGE, PAINTS, RED, ROSE, TEAL, YELLOW, baluster, carton, newel, pencil, pile, row, shelves, wood } from './things.js';

// Everything that stands in the loft. It belongs to somebody who has better things to do than tidy up.
const paint = (k, tint, seed = 0) => k.use(M.WOOD, { tint, gloss: tint === BEECH ? 0.4 : 0.55, seed, size: tint === BEECH ? 0 : 1, density: 2 });

// ---- the castle ----

const block = (k, x, y, z, w, h, d, tint, seed = 0) => { paint(k, tint, seed); k.box(x, y, z, w, h, d, { bevel: 0.55 }); };
const roof = (k, x, y, z, r, h, tint) => { paint(k, tint, 0.3); k.at(x, y, z, 0, () => k.turned([[0.01, 0], [r, 0], [r, 1.2], [0.3, h], [0.01, h]], 24)); };
const drum = (k, x, y, z, r, h, tint) => { paint(k, tint, 0.6); k.at(x, y, z, 0, () => k.turned([[0.01, 0], [r - 0.5, 0], [r, 0.5], [r, h - 0.5], [r - 0.5, h], [0.01, h]], 24)); };
// A flag on a pin.
function flag(k, x, y, z, high, tint) { wood(k); k.at(x, y, z, 0, () => { k.turned([[0.28, 0], [0.28, high], [0.01, high + 0.3]], 8); k.use(M.CLOTH, { tint, density: 2 }); k.patch([0, 1].map((j) => Array.from({ length: 6 }, (_, i) => [0.2 + i * 1.7, high - 6 + j * 5.6 * (1 - i * 0.1) + (1 - j) * i * 0.34, Math.sin(i * 1.3) * 0.7])), { twoSided: true }); }); }

// Two towers and a bridge, square over the way at z. The gate is 130 wide and 120 high, so there is room for a crowd.
export function castle(k) {
  const z = -262, y = UP, S = 15, r = rng(5), tints = [BEECH, BEECH, RED, BEECH, YELLOW, BLUE, BEECH, GREEN];
  k.firm(() => {
    for (const s of [-1, 1]) {
      const x = s * 80 + 2;
      for (let j = 0; j < 7; j++) for (const [a, b] of j % 2 ? [[-0.5, 0], [0.5, 0]] : [[0, -0.5], [0, 0.5]]) k.at(x, y + j * S, z, r.range(-0.03, 0.03), () => block(k, a * S, 0, b * S, j % 2 ? S : S * 2, S, j % 2 ? S * 2 : S, r.pick(tints), r()));
      // Side walls with an arch in them.
      for (const [q, h] of [[-1, 2], [1, 3]]) { const zz = z + q * 34; for (let j = 0; j < h; j++) block(k, x + s * 4, y + j * S, zz, S, S, S * 1.6, r.pick(tints), r()); roof(k, x + s * 4, y + h * S, zz, 11, 14, r.pick([RED, BLUE, ORANGE])); }
      drum(k, x, y + 7 * S, z, 9, 17, s < 0 ? ORANGE : TEAL); roof(k, x, y + 7 * S + 23, z, 14, 23, s < 0 ? BLUE : RED); flag(k, x, y + 7 * S + 45, z, 13, s < 0 ? YELLOW : GREEN);
    }
    // The bridge between them, with battlements.
    block(k, 2, y + 122, z, 192, 6, S * 1.7, BEECH, 0.2);
    for (let i = 0; i < 9; i++) if (i !== 0 && i !== 8) block(k, 2 + (i - 4) * 17, y + 128, z, 9, 9, 9, PAINTS[i % 6], i * 0.13);
  });
  // What did not make it into the castle.
  k.firm(() => { for (const [x, zz, a, t, h] of [[-118, -190, 0.5, RED, 15], [-126, -232, 1.2, BEECH, 15], [132, -204, 0.3, YELLOW, 15], [140, -244, 0.9, GREEN, 15], [110, -184, 0.1, BLUE, 15], [138, -224, 0.4, BEECH, 30], [-74, -338, 0.7, YELLOW, 15], [-58, -322, 0.2, TEAL, 15]]) k.at(x, y, zz, a, () => block(k, 0, 0, 0, S, S, h, t, a)); });
}

// ---- books, boxes and the rest ----

export function library(k) {
  // Low shelves all along the left wall.
  k.at(-LOFT.max[0] + 15, UP, -150, Math.PI / 2, () => shelves(k, 300, 84, 26, [29, 57], { posts: 4, tint: [0.76, 0.74, 0.67], fill: (a, b, h, d, i, j) => {
    const n = i * 3 + j, r = rng(n * 17 + 3);
    if (n === 4 || n === 11) { k.at((a + b) / 2, 0, 0, 0, () => k.firm(() => { k.use(M.PAPER, { tint: n === 4 ? [0.10, 0.24, 0.26] : [0.40, 0.12, 0.09], density: 2 }); k.box(0, 0, 0, b - a - 4, h * 0.72, d - 2, { bevel: 0.4 }); k.box(0, h * 0.60, 0.3, b - a - 3, h * 0.16, d - 1.2, { bevel: 0.3 }); })); return; }
    if (n === 7) { k.at(a + 12, 0, 1, 0.3, () => pile(k, [[15, 19, 3.2], [14, 18, 2.4], [12, 16, 3], [11, 14, 2]], 9)); row(k, a + 26, b - 1, h, d, 31); return; }
    row(k, a + 0.4, b - (r() < 0.4 ? r.range(4, 16) : 1), Math.min(h, 23), d, n * 13 + 1);
  } }));
  // On top of them.
  k.at(-212, UP + 84, -60, 0.4, () => k.firm(() => pile(k, [[20, 26, 4.4], [19, 24, 3.2], [17, 21, 4.8], [15, 20, 2.6]], 4)));
  k.at(-212, UP + 84, -262, -0.2, () => k.firm(() => pile(k, [[18, 24, 3], [20, 25, 3.8], [14, 19, 3]], 12)));
}

export function cartons(k) {
  const y = UP;
  for (const [x, yy, z, a, w, h, d, o] of [[182, 0, -30, 0.05, 62, 44, 50, {}], [186, 44, -34, -0.12, 46, 34, 40, { seed: 0.3 }], [176, 0, -96, 0.2, 54, 40, 46, { open: true, seed: 0.6 }], [188, 0, -372, -0.06, 58, 52, 52, { seed: 0.8 }], [182, 0, -436, 0.14, 50, 36, 44, { open: true, seed: 0.1 }], [-190, 0, -372, 0.08, 56, 46, 48, { seed: 0.45 }], [-186, 46, -370, 0.3, 40, 26, 34, { seed: 0.7 }], [-192, 0, -440, -0.1, 48, 34, 44, { open: true, seed: 0.25 }], [186, 0, -660, 0.1, 60, 48, 52, { seed: 0.5 }], [-184, 0, -700, -0.12, 64, 40, 50, { seed: 0.9 }], [-180, 40, -704, 0.2, 44, 34, 38, { seed: 0.35 }]]) k.at(x, y + yy, z, a, () => carton(k, w, h, d, { tint: CARD.map((c) => c * (0.85 + 0.35 * (o.seed ?? 0.5))), ...o }));
}

// A round rug, plaited from rings of rag.
export function braid(k) {
  const rings = [[0, 16, ROSE], [16, 28, IVORY], [28, 42, TEAL], [42, 54, IVORY], [54, 68, YELLOW], [68, 78, IVORY], [78, 92, [0.30, 0.10, 0.09]]];
  k.at(6, UP, -118, 0, () => { for (const [a, b, tint] of rings) { k.use(M.RUG, { tint, density: 3 }); k.turned([[b, 0.05], [b - 0.8, 1.15], [a + 0.8, 1.25], [Math.max(0.01, a), 0.9]], 44, { crease: 9 }); } });
}

// Crayons, pencils and what was drawn with them.
export function scribbles(k) {
  const y = UP + 1.3, r = rng(77);
  for (const [x, z, a, w, h, n] of [[-34, -92, 0.3, 34, 24, 10], [70, -128, -0.5, 30, 22, 11], [2, -160, 0.1, 30, 21, 12]]) k.at(x, y, z, a, () => { k.use(M.ART, { tint: [1, 1, 1], size: n, density: 3 }); k.patch([[[-w / 2, 0.1, h / 2], [w / 2, 0.25, h / 2]], [[-w / 2, 0.3, -h / 2], [w / 2, 0.1, -h / 2]]], { uv: (i, j) => [i, j] }); });
  for (let i = 0; i < 13; i++) k.within(pose(r.range(-58, 64), y + 0.75, r.range(-172, -76), r() * TAU), () => pencil(k, r.range(9, 15), 0.75, PAINTS[i % 6], i % 3 > 0));
  // The big pencil somebody brought home from a museum shop.
  k.firm(() => k.within(pose(92, UP + 2.3, -70, 2.2), () => pencil(k, 78, 2.6, YELLOW)));
}

// The drum you can bounce on, and a ball.
export const DRUM = { x: 40, z: -170, r: 17, h: 19 };
export function tin(k) {
  k.at(DRUM.x, UP, DRUM.z, 0, () => {
    const { r, h } = DRUM;
    k.firm(() => { k.use(M.GLOSS, { tint: RED, gloss: 0.6, density: 2 }); k.turned([[r, 1.4], [r, h - 1.4]], 40); k.use(M.WOOD, { tint: [0.80, 0.56, 0.16], gloss: 0.5, density: 2 }); for (const y of [0, h - 2.6]) k.turned([[r + 0.1, y], [r + 1, y + 0.2], [r + 1, y + 2.4], [r + 0.1, y + 2.6]], 40); k.use(M.PAPER, { tint: [0.82, 0.76, 0.62], gloss: 0.3, density: 2 }); k.turned([[r + 0.2, h - 0.2], [r - 1, h + 0.1], [0.01, h]], 40, { crease: 9 }); });
    k.use(M.CLOTH, { tint: IVORY, density: 3 });
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, b = ((i + 0.5) / 20) * TAU, up = i % 2; k.tube([[Math.cos(a) * (r + 0.7), up ? 2.4 : h - 2.4, Math.sin(a) * (r + 0.7)], [Math.cos((a + b) / 2) * (r + 0.7), h / 2, Math.sin((a + b) / 2) * (r + 0.7)], [Math.cos(a + TAU / 20) * (r + 0.7), up ? h - 2.4 : 2.4, Math.sin(a + TAU / 20) * (r + 0.7)]], 0.32, 5); }
  });
  k.firm(() => { k.use(M.GLOSS, { tint: ORANGE, gloss: 0.35, density: 2 }); k.ball(-96, UP + 13, -56, 13, 30); });
}

// The rails of the train, laid in a ring round the castle: two grooves in a wooden strip.
export const LOOP = Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * TAU, c = Math.cos(a), s = Math.sin(a), n = 5; return [4 + Math.sign(c) * Math.abs(c) ** (2 / n) * 112, UP, -308 + Math.sign(s) * Math.abs(s) ** (2 / n) * 110]; });
export function rails(k) {
  const n = LOOP.length, at = (i, o, y) => { const p = LOOP[(i + n) % n], a = LOOP[(i - 1 + n) % n], b = LOOP[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return [p[0] - ((b[2] - a[2]) / l) * o, UP + y, p[2] + ((b[0] - a[0]) / l) * o]; };
  const cut = [[-4.6, 0], [-4.6, 1.5], [-3.0, 1.5], [-3.0, 0.7], [-2.0, 0.7], [-2.0, 1.5], [2.0, 1.5], [2.0, 0.7], [3.0, 0.7], [3.0, 1.5], [4.6, 1.5], [4.6, 0]];
  k.use(M.WOOD, { tint: BEECH, gloss: 0.3, density: 3 });
  // Each piece of track is six steps long, with a hairline between it and the next.
  for (let i = 0; i < n; i += 6) for (let j = 0; j < cut.length - 1; j++) k.patch([cut[j + 1], cut[j]].map(([o, y]) => Array.from({ length: 7 }, (_, q) => at(i + q, o, y))));
}

// The marble run: a groove on trestles, from the chest to the top of the stairs. It follows the way the marbles take.
export function groove(k) {
  const p = V(), q = V(), spots = []; for (let i = 0; pointAt(i, p).z > WELL.from + 3; i += k.full ? 7 : 14) { pointAt(i + 2, q); const l = Math.hypot(q.x - p.x, q.z - p.z) || 1; spots.push([p.x, p.y - RADIUS, p.z, -(q.z - p.z) / l, (q.x - p.x) / l]); }
  const n = k.full ? 9 : 5, inner = Array.from({ length: n }, (_, i) => { const a = (i / (n - 1) - 0.5) * 2.5; return [Math.sin(a) * 6.9, 6.9 - Math.cos(a) * 6.9]; }), top = inner.at(-1), at = ([x, y, z, rx, rz], [o, u]) => [x + rx * o, y + u, z + rz * o];
  const strip = (line) => k.patch(line.map((c) => spots.map((s) => at(s, c))).reverse());
  k.firm(() => {
    k.use(M.WOOD, { tint: BEECH, gloss: 0.5, density: 3 }); strip(inner);
    strip([top, [top[0] + 1.7, top[1]]]); strip([[-top[0] - 1.7, top[1]], [-top[0], top[1]]]); strip([[top[0] + 1.7, top[1]], [top[0] + 1.7, top[1] - 2.2], [4.4, -1.8], [-4.4, -1.8], [-top[0] - 1.7, top[1] - 2.2], [-top[0] - 1.7, top[1]]]);
  });
  // Trestles, each foot painted another colour, and a funnel to start from.
  let last = 60, c = 0;
  for (const [x, y, z, rx, rz] of spots) {
    if (last - z < 47 || (z < -196 && z > -226) || (z < -400 && z > -428) || y < UP + 12) continue; last = z; const low = z > 14 ? UP + 56 : UP, high = y - 1.6 - low, tint = PAINTS[c++ % 6];
    k.firm(() => { for (const s of [-1, 1]) { k.use(M.WOOD, { tint: BEECH, gloss: 0.4, density: 3 }); k.tube([[x + rx * s * 8.4, low + 5, z + rz * s * 8.4], [x + rx * s * 4.2, y - 1.8, z + rz * s * 4.2]], 1.15, 8); paint(k, tint); k.at(x + rx * s * 8.9, low, z + rz * s * 8.9, 0, () => k.turned([[2.6, 0], [2.8, 0.6], [2.2, 5.2], [1.2, 6]], 14)); } k.use(M.WOOD, { tint: BEECH, gloss: 0.4, density: 3 }); if (high > 22) k.tube([[x - rx * 6.6, low + high * 0.42, z - rz * 6.6], [x + rx * 6.6, low + high * 0.42, z + rz * 6.6]], 0.9, 6); });
  }
}

// ---- in the air ----

export function kite(k) {
  // Pinned to the slope on the left.
  k.within(pose(-172, UP + 153, -96, Math.PI / 2, 0, 0).multiply(pose(0, 0, 0, 0, -0.83, 0.5)), () => {
    const p = [[0, -34], [21, 6], [0, 26], [-21, 6]], c = [0, 6];
    [RED, YELLOW, TEAL, ORANGE].forEach((tint, i) => { const a = p[i], b = p[(i + 1) % 4]; k.use(M.CLOTH, { tint, density: 3 }); k.sheet([c, a, b], [], (x, y) => [x, y, 1.4]); });
    wood(k); k.box(0, -34, 1.5, 0.7, 60, 0.5); k.box(0, 5.7, 1.6, 42, 0.7, 0.5);
    k.use(M.CLOTH, { tint: IVORY, density: 4 }); const tail = Array.from({ length: 14 }, (_, i) => [Math.sin(i * 0.8) * 5 + i * 1.5, -34 - i * 4, 1.4]); k.tube(tail, 0.3, 4);
    tail.forEach(([x, y], i) => { if (i % 2) { k.use(M.CLOTH, { tint: PAINTS[i % 6], density: 3 }); for (const s of [-1, 1]) k.patch([[[x, y, 1.6], [x + s * 4, y + 2, 1.8]], [[x, y + 0.4, 1.6], [x + s * 4, y - 2, 1.8]]], { twoSided: true }); } });
  });
}

// Little flags on a cord, slung between two rafters.
export function bunting(k, a, b, sag, n, seed = 0) {
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], cord = Array.from({ length: 25 }, (_, i) => at(i / 24));
  k.use(M.CLOTH, { tint: IVORY, density: 4 }); k.tube(cord, 0.35, 4);
  const t0 = V(b[0] - a[0], 0, b[2] - a[2]).normalize();
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, p = at(t), h = 5.4, sway = Math.sin(i * 2.1 + seed) * 1.8;
    k.use(M.CLOTH, { tint: PAINTS[(i + seed) % 6], density: 3 });
    k.patch([[[p[0], p[1] - 14, p[2] + sway], [p[0], p[1] - 14, p[2] + sway]], [[p[0] - t0.x * h, p[1], p[2] - t0.z * h], [p[0] + t0.x * h, p[1], p[2] + t0.z * h]]], { twoSided: true });
  }
}
export function flags(k) {
  bunting(k, [-196, UP + 146, -190], [196, UP + 146, -190], 26, 19); bunting(k, [-196, UP + 146, -350], [196, UP + 146, -350], 24, 19, 3); bunting(k, [-196, UP + 146, -510], [196, UP + 146, -510], 26, 19, 1);
}

// Letters as thick as a fist, propped against the knee wall.
const LETTERS = {
  S: [[[2, 0], [18, 0], [22, 4], [22, 14], [18, 18], [8, 18], [8, 24], [22, 24], [22, 30], [18, 34], [4, 34], [0, 30], [0, 16], [4, 12], [14, 12], [14, 6], [2, 6]]], O: [[[4, 0], [20, 0], [24, 4], [24, 30], [20, 34], [4, 34], [0, 30], [0, 4]], [[8, 7], [8, 27], [16, 27], [16, 7]]],
  A: [[[0, 0], [8, 0], [9.6, 8], [15.4, 8], [17, 0], [25, 0], [17, 34], [8, 34]], [[10.8, 14], [12.5, 24], [14.2, 14]]], R: [[[0, 0], [8, 0], [8, 11], [10, 11], [16, 0], [25, 0], [18, 13], [23, 17], [23, 30], [19, 34], [0, 34]], [[8, 18], [8, 27], [15, 27], [15, 18]]],
};
export function letters(k) {
  const y = UP;
  'SOAR'.split('').forEach((c, i) => k.within(pose(216, y, -285 + i * 33, -Math.PI / 2, -0.13), () => {
    const [shape, ...holes] = LETTERS[c], d = 6; paint(k, [RED, YELLOW, TEAL, ORANGE][i], i * 0.2);
    k.firm(() => { k.sheet(shape, holes, (x, h) => [x - 12, h * 1.25, d]); for (const o of [shape, ...holes]) for (let j = 0; j < o.length; j++) { const p = o[j], q = o[(j + 1) % o.length], inner = o !== shape; const A = [p[0] - 12, p[1] * 1.25], B = [q[0] - 12, q[1] * 1.25]; const area = o.reduce((s, m, n) => { const w = o[(n + 1) % o.length]; return s + m[0] * w[1] - w[0] * m[1]; }, 0); if ((area > 0) !== inner) k.face([A[0], A[1], 0], [B[0], B[1], 0], [B[0], B[1], d], [A[0], A[1], d] ); else k.face([B[0], B[1], 0], [A[0], A[1], 0], [A[0], A[1], d], [B[0], B[1], d]); } });
  }));
}

// ---- the balustrade round the stairs ----

export function banister(k) {
  const h = 74, x = WELL.x + 7, rail = [[-3.4, 0], [-3.4, 1.6], [-2.6, 3.4], [-1.4, 4.6], [0, 5], [1.4, 4.6], [2.6, 3.4], [3.4, 1.6], [3.4, 0]], from = WELL.from + 4, to = WELL.to + 6;
  for (const s of [-1, 1]) {
    k.use(M.PAINT, { tint: [0.82, 0.80, 0.74], gloss: 0.5, density: 2 });
    const n = 24; for (let i = 0; i < n; i++) k.at(s * x, UP, from - 12 - ((from - to - 20) * i) / (n - 1), 0, () => baluster(k, h, 2.5, 9));
    wood(k, [0.24, 0.115, 0.055], 0.75);
    k.patch(rail.map(([a, y]) => (s > 0 ? [[s * x + a, UP + h + y, from], [s * x + a, UP + h + y, to]] : [[s * x - a, UP + h + y, to], [s * x - a, UP + h + y, from]])).reverse());
    k.firm(() => k.at(s * x, UP, from, 0, () => newel(k, 86, 5)));
    k.ghost(() => k.box(s * x, UP, (from + to) / 2, 5, h + 5, from - to));
  }
}

export const LOFT_THINGS = [castle, library, cartons, braid, scribbles, tin, rails, groove, kite, flags, letters, banister];
