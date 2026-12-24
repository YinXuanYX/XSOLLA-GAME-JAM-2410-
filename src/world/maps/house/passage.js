import { rng } from '../../../core/noise.js';
import { M, TAU, V, pose } from './kit.js';
import { CEILING, HALL, LOFT, STAR, STEP, UP, WELL } from './plan.js';
import { BLUE, IVORY, RED, TEAL, YELLOW, book, brass, framed, leaves, pot, wood } from './things.js';

// The stairs and the hall. Coats, boots, a lamp somebody left on, and pictures of places far away.
const MAHOGANY = [0.24, 0.10, 0.048];

export function carpet(k) {
  const w = 27, { count, rise, run } = STEP, LONG = 108; let v = 0;
  const strip = (a, b, c, d, l) => { k.patch([[a, b], [d, c]], { uv: (i, j) => [i, (v + j * l) / LONG] }); v += l; };
  k.use(M.RUG, { size: 2, density: 2 });
  // Over the top edge, then riser and tread by turns.
  strip([-w, UP + 0.5, WELL.from + 26], [w, UP + 0.5, WELL.from + 26], [w, UP + 0.5, WELL.from - 0.5], [-w, UP + 0.5, WELL.from - 0.5], 26.5);
  for (let i = 0; i < count; i++) {
    const z = WELL.from - run * i, y = UP - rise * i, low = y - rise, last = i === count - 1;
    k.patch([[[w, y + 0.5, z - 0.5], [-w, y + 0.5, z - 0.5]], [[w, low + 0.5, z - 0.5], [-w, low + 0.5, z - 0.5]]].map((r) => r.reverse()).reverse(), { uv: (a, b) => [a, (v + (1 - b) * rise) / LONG] }); v += rise;
    if (!last) strip([-w, low + 0.5, z - 0.5], [w, low + 0.5, z - 0.5], [w, low + 0.5, z - run - 1.9], [-w, low + 0.5, z - run - 1.9], run);
  }
  k.trim(() => { brass(k); for (let i = 1; i < count; i++) { const z = WELL.from - run * i + 0.6, y = UP - rise * (i + 1) + 1.1; k.tube([[-w - 3, y, z - 1.2], [w + 3, y, z - 1.2]], 0.55, 8); for (const s of [-1, 1]) k.ball(s * (w + 3.2), y, z - 1.2, 1.1, 10); } });
}

export function handrails(k) {
  const x = WELL.x - 6, lift = 62, a = [0, UP + lift, WELL.from + 8], b = [0, lift + 6, WELL.from - STEP.run * STEP.count + 6];
  for (const s of [-1, 1]) {
    wood(k, MAHOGANY, 0.8);
    k.firm(() => k.tube([[s * x, a[1], a[2] + 10], [s * x, a[1], a[2]], [s * x, b[1], b[2]], [s * x, b[1], b[2] - 12]], 2.3, 12));
    k.trim(() => { brass(k); for (let i = 0; i < 5; i++) { const t = (i + 0.3) / 5, p = [s * x, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; k.tube([[p[0], p[1] - 2, p[2]], [p[0], p[1] - 5.5, p[2]], [s * (WELL.x - 0.4), p[1] - 7, p[2]]], 0.7, 6); k.within(pose(s * (WELL.x - 0.5), p[1] - 7, p[2], 0, 0, s * Math.PI / 2), () => k.turned([[0.01, 0], [2.2, 0], [1.6, 0.9], [0.01, 1.1]], 12)); } });
  }
  // Windows onto the other places this game goes to.
  const spots = [[-1, -606, 262, 0, 40, 40], [-1, -668, 210, 3, 36, 36], [-1, -728, 160, 5, 40, 40], [-1, -794, 104, 7, 34, 34], [1, -620, 250, 4, 38, 38], [1, -684, 198, 6, 40, 40], [1, -748, 144, 2, 36, 36], [1, -808, 96, 1, 34, 34]];
  spots.forEach(([s, z, y, n, w, h], i) => k.at(s * (WELL.x - 0.4), y + 8, z, -s * Math.PI / 2, () => framed(k, w, h, n, { metal: i % 3 === 0, tint: i % 2 ? [0.12, 0.09, 0.07] : [0.42, 0.26, 0.11], wide: 3.4, mat: 4 })));
}

// ---- the hall ----

// A strip of carpet flat on the floor from a to b, `w` wide.
export function lay(k, a, b, y, w) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-t[1], t[0]], at = (p, s) => [p[0] + n[0] * s * w / 2, y, p[1] + n[1] * s * w / 2];
  k.use(M.RUG, { size: 2, density: 2 });
  k.patch([[at(a, -1), at(a, 1)], [at(b, -1), at(b, 1)]], { uv: (i, j) => [i, (j * l) / (w * 2)], round: () => [0, 1, 0] });
  k.use(M.CLOTH, { tint: IVORY, density: 3 });
  k.trim(() => { for (const [p, s] of [[a, -1], [b, 1]]) for (let i = 0; i < 40; i++) { const o = (i + 0.5) / 40 - 0.5, q = [p[0] + n[0] * o * w, p[1] + n[1] * o * w], e = 2.6 + Math.sin(i * 7.7) * 0.7; k.face([q[0] - n[0] * 0.24, y * 0.6, q[1] - n[1] * 0.24], [q[0] + n[0] * 0.24, y * 0.6, q[1] + n[1] * 0.24], [q[0] + t[0] * s * e + n[0] * 0.2, 0.15, q[1] + t[1] * s * e + n[1] * 0.2], [q[0] + t[0] * s * e - n[0] * 0.2, 0.15, q[1] + t[1] * s * e - n[1] * 0.2], { twoSided: true }); } });
}

const leg = (k, h, r, tint) => { wood(k, tint, 0.7); k.turned([[r * 0.55, 0], [r * 0.7, h * 0.03], [r * 0.45, h * 0.10], [r * 0.85, h * 0.42], [r * 0.95, h * 0.62], [r * 0.5, h * 0.70], [r * 0.9, h * 0.74], [r * 0.9, h * 0.76]], 12, { crease: 1.2 }); k.box(0, h * 0.76, 0, r * 1.9, h * 0.24, r * 1.9, { bevel: 0.3, skip: 'tu' }); };

// A lamp with a pleated shade. It is on.
export function lamp(k, h, { shade = [0.86, 0.66, 0.38], base = TEAL, power = 1, r = 13 } = {}) {
  k.use(M.GLOSS, { tint: base, gloss: 0.85, density: 2 }); k.turned([[0.01, 0], [5.4, 0], [5.8, 0.8], [4.6, 1.8], [3.2, 3], [6.4, h * 0.20], [7.0, h * 0.30], [5.2, h * 0.42], [2.0, h * 0.50], [1.6, h * 0.54]], 24, { crease: 1.0 });
  brass(k); k.turned([[1.0, h * 0.53], [1.0, h * 0.66], [2.2, h * 0.665], [2.2, h * 0.70], [0.5, h * 0.71]], 12);
  k.use(M.GLOW, { tint: [1.0, 0.62, 0.30], size: 26 }); k.ball(0, h * 0.78, 0, 2.6, 12);
  const n = 48, ring = (R, y) => Array.from({ length: n }, (_, i) => { const a = -(i / n) * TAU, q = R * (i % 2 ? 1 : 0.955); return [Math.cos(a) * q, y, Math.sin(a) * q]; });
  k.use(M.GLOW, { tint: shade.map((c) => c * 0.62), size: 5 }); k.skin([ring(r, h * 0.62), ring(r * 0.62, h)], { crease: 9 }); k.skin([ring(r * 0.97, h * 0.62), ring(r * 0.60, h)], { crease: 9, inward: true });
  k.lamp(0, h * 0.80, 0, r * 0.7, [1.0, 0.62, 0.32], 900 * power);
}

export function console_(k) {
  k.at(-262, 0, HALL.max[2] - 13, Math.PI, () => {
    const w = 84, h = 62, d = 23;
    k.firm(() => { wood(k, MAHOGANY, 0.82); k.box(0, h - 2.6, 0, w + 5, 2.6, d + 3, { bevel: 0.8 }); k.box(0, h - 12, 0, w - 2, 9.4, d - 2, { bevel: 0.3, skip: 'tu' }); k.box(0, 9, 0, w - 4, 1.8, d - 3, { bevel: 0.4 }); });
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.firm(() => k.at(x * (w / 2 - 4), 0, z * (d / 2 - 3.4), 0, () => leg(k, h - 2.6, 2.6, MAHOGANY)));
    k.trim(() => { brass(k); for (const x of [-20, 20]) { k.ball(x, h - 7.2, d / 2 - 0.2, 1.3, 12); } wood(k, MAHOGANY.map((c) => c * 0.7), 0.8); for (const x of [-20, 20]) k.box(x, h - 11, d / 2 - 1, 34, 7.4, 0.5, { bevel: 0.2 }); });
    k.at(-26, h, -1, 0, () => k.firm(() => lamp(k, 44, { base: [0.10, 0.22, 0.42] })));
    // A bowl for keys, letters nobody opened, and something to read.
    k.at(8, h, 2, 0, () => { k.use(M.GLOSS, { tint: [0.76, 0.74, 0.66], gloss: 0.9, density: 2 }); k.turned([[0.01, 0.2], [4, 0], [4.6, 0.8], [8.6, 4.6], [8.2, 4.8], [4.0, 1.4], [0.01, 1.1]], 26, { crease: 1.0 }); brass(k); for (let i = 0; i < 4; i++) k.within(pose(i - 1.5, 1.8 + i * 0.35, Math.sin(i * 2) * 2, i * 1.3, 0.2, 0.15), () => { k.tube(Array.from({ length: 9 }, (_, j) => { const a = (j / 8) * TAU; return [Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0]; }), 0.22, 6); k.box(2.4, -0.2, 0, 3, 0.4, 0.5); k.box(3.4, -0.2, 0.6, 0.6, 0.4, 0.9); }); });
    k.use(M.PAPER, { tint: [0.80, 0.77, 0.69], density: 2 }); k.at(26, h + 0.1, 3, 0.3, () => k.box(0, 0, 0, 17, 0.35, 9)); k.use(M.PAPER, { tint: [0.60, 0.68, 0.74], density: 2 }); k.at(27, h + 0.5, 2, -0.2, () => k.box(0, 0, 0, 16, 0.3, 8.6));
    k.at(-4, 10.8, 0, 0.1, () => { let y = 0; for (const [a, b, c, s] of [[24, 17, 3, 0.2], [22, 16, 2.4, 0.7], [20, 15, 3.4, 0.4]]) { k.at(0, y, 0, s - 0.4, () => book(k, a, b, c, { seed: s })); y += c; } });
  });
  // The mirror over it.
  k.at(-262, 126, HALL.max[2] - 0.6, Math.PI, () => {
    const a = 27, b = 38, n = 40, ring = (g, z) => Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU; return [Math.cos(t) * (a + g), Math.sin(t) * (b + g), z]; });
    k.use(M.METAL, { tint: [0.86, 0.62, 0.28], gloss: 0.55, density: 2 }); k.skin([ring(7, 0.2), ring(7, 2), ring(5, 3.6), ring(2.6, 2.4), ring(1.4, 3.0), ring(0, 1.4)]);
    k.use(M.METAL, { tint: [0.80, 0.82, 0.82], gloss: 1, size: 1, density: 4 }); k.patch([ring(0, 1.0), Array.from({ length: n }, () => [0, 0, 1.0])].map((r) => [...r, r[0]]), { round: () => [0, 0, 1] });
  });
}

// A coat on a hook: rings of cloth from collar to hem, with folds that deepen on the way down.
function coat(k, tint, high, wide, seed, collar = null) {
  const r = rng(seed), n = 26, S = 9, phase = r() * 6, rows = Array.from({ length: S + 1 }, (_, j) => { const t = j / S, w = wide * (0.32 + 0.62 * Math.min(1, t * 5) ** 0.6 + 0.10 * t), d = wide * (0.16 + 0.20 * Math.min(1, t * 4)), fold = 0.03 + 0.16 * t; return Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, f = 1 + fold * Math.sin(a * 6 + phase + t * 0.8) + fold * 0.5 * Math.sin(a * 11 + phase * 2); return [Math.cos(a) * w * 0.5 * f, -t * high + Math.sin(a * 3 + phase) * t * 0.8, Math.sin(a) * d * f + d * 0.5]; }); });
  k.use(M.CLOTH, { tint, density: 3 }); k.skin(rows.reverse(), { crease: 9 });
  for (const s of [-1, 1]) k.tube(Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [s * wide * (0.30 + 0.17 * Math.sin(Math.min(1, t * 1.6) * 1.4) + 0.02 * t), -high * (0.07 + 0.60 * t), wide * (0.17 + 0.05 * Math.sin(t * 4 + seed))]; }), (t) => wide * (0.125 - 0.03 * t) * (1 + 0.08 * Math.sin(t * 22 + seed)), 10);
  if (collar) { k.use(M.CLOTH, { tint: collar, density: 3 }); k.tube(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [Math.sin(t * 6) * wide * 0.05 - wide * 0.12, 2 - high * 0.72 * t, wide * 0.42 + Math.sin(t * 9) * 0.8]; }), (t) => 2.4 + 0.5 * Math.sin(t * 17), 9); }
}

export function coats(k) {
  k.at(-448, 134, HALL.max[2] - 0.2, Math.PI, () => {
    wood(k, MAHOGANY, 0.7); k.firm(() => k.box(0, -4, 1.2, 132, 9, 2.4, { bevel: 0.6, skip: 'b' }));
    const what = [[-52, [0.10, 0.13, 0.20], 78, 34, 3, null], [-18, [0.44, 0.13, 0.08], 64, 30, 8, [0.72, 0.62, 0.40]], [18, [0.20, 0.23, 0.13], 84, 35, 14, null], [52, YELLOW, 46, 24, 21, null]];
    for (const [x, tint, h, w, s, c] of what) { k.trim(() => { brass(k); k.tube([[x, 0, 2.4], [x, 0.6, 5.2], [x, 3.4, 6.2]], 0.8, 8); k.ball(x, 4, 6.3, 1.4, 10); }); k.at(x, 0.6, 2.8, 0, () => k.firm(() => coat(k, tint, h, w, s, c))); }
  });
}

// Wellingtons: a tall pair and a short one.
function boot(k, tint, s) {
  const path = [[0, 28, -1.5], [0, 22, -1.6], [0, 14, -1.4], [0, 8, -1.0], [0, 4.6, 0.8], [0, 3.4, 5.2], [0, 3.0, 9.6], [0, 2.8, 12.2]].map((p) => p.map((v) => v * s)), size = [4.7, 4.5, 3.9, 3.8, 3.9, 3.4, 3.3, 1.6];
  k.use(M.GLOSS, { tint, gloss: 0.6, density: 2 }); k.tube(path, (t) => size[Math.round(t * 7)] * s, 16); k.use(M.GLOSS, { tint: [0.03, 0.03, 0.03], gloss: 0.1, density: 2 }); k.box(0, 0, 4.6 * s, 7.0 * s, 1.5 * s, 17 * s, { bevel: 0.6 });
  k.within(pose(0, 27.6 * s, -1.5 * s), () => { k.use(M.GLOSS, { tint: tint.map((c) => c * 0.7), gloss: 0.4, density: 2 }); k.turned([[4.5 * s, 0], [5.0 * s, 0.3], [5.0 * s, 1.6], [4.4 * s, 1.8]], 16); k.use(M.CLOTH, { tint: [0.10, 0.09, 0.08] }); k.turned([[4.4 * s, 1.7], [3.8 * s, -4]], 16, { inward: false }); });
}
export function boots(k) {
  const z = HALL.max[2] - 16;
  for (const [x, a, tint, s] of [[-398, 2.9, [0.07, 0.15, 0.09], 1.05], [-385, 3.3, [0.07, 0.15, 0.09], 1.05], [-512, 3.05, RED, 0.72], [-502, 3.5, RED, 0.72]]) k.at(x, 0, z, a, () => k.firm(() => boot(k, tint, s)));
  // The umbrella stand.
  k.at(-362, 0, z + 3, 0, () => k.firm(() => {
    brass(k, 0.5); k.turned([[0.01, 0.4], [8.4, 0], [9, 0.8], [8.6, 2], [8.6, 34], [9.4, 35], [9.2, 36.4], [8.2, 36], [8.2, 3], [0.01, 2.4]], 26, { crease: 1.0 });
    for (const [x, zz, lean, tint] of [[-2, 1, 0.13, [0.03, 0.035, 0.05]], [3, -2, -0.16, BLUE]]) k.within(pose(x, 3, zz, 0.6, lean * 0.6, lean), () => { k.use(M.CLOTH, { tint, density: 3 }); k.turned([[0.5, 2], [2.2, 14], [3.4, 38], [2.6, 44], [0.7, 47]], 12, { crease: 9 }); wood(k, [0.36, 0.20, 0.09], 0.7); k.tube([[0, 0, 0], [0, 58, 0], [0.6, 63, 0], [3.4, 65.4, 0], [6.2, 63, 0], [6.6, 59, 0]], 0.9, 9); });
  }));
}

export function hallThings(k) {
  lay(k, [-66, -940], [-452, -940], 0.7, 58);
  // Pictures between the windows and at the far end.
  for (const [x, y, n, w] of [[-120, 128, 3, 38], [-276, 130, 5, 54], [-430, 128, 6, 44]]) k.at(x, y, HALL.min[2] + 0.4, 0, () => framed(k, w, w, n, { metal: x === -276, wide: 4.4, mat: 6 }));
  k.at(HALL.min[0] + 0.4, 128, -940, Math.PI / 2, () => framed(k, 62, 62, 4, { metal: true, wide: 6, mat: 7 }));
  // An iron radiator under each window.
  for (const x of [-196, -356]) k.at(x, 0, HALL.min[2] + 8, 0, () => { k.use(M.PAINT, { tint: [0.66, 0.65, 0.60], gloss: 0.5, density: 2 }); k.firm(() => { for (let i = 0; i < 12; i++) { const a = (i - 5.5) * 4.6; k.tube([[a, 4, -2.6], [a, 6, -3.6], [a, 44, -3.6], [a, 47, -1.8], [a, 47, 1.8], [a, 44, 3.6], [a, 6, 3.6], [a, 4, 2.6]], 1.55, 8); } }); k.tube([[-29, 8, 0], [29, 8, 0]], 1.4, 8); k.tube([[-29, 42, 0], [29, 42, 0]], 1.4, 8); brass(k); k.at(31, 8, 0, 0, () => { k.turned([[1.6, -8], [1.6, 2], [2.4, 2.2], [2.4, 6], [0.01, 6.4]], 12); }); });
  // A fern on a stand where the hall ends.
  k.at(-612, 0, -896, 0, () => { wood(k, MAHOGANY, 0.7); k.firm(() => k.turned([[11, 0], [11, 1.6], [3, 4], [2.2, 20], [3.4, 40], [2.4, 52], [10, 55], [10.4, 57], [0.01, 57]], 20)); k.at(0, 57, 0, 0, () => { pot(k, 11, 15, [0.16, 0.30, 0.34], 0.8); k.at(0, 13, 0, 0, () => leaves(k, 26, 5, { long: 40, wide: 5.5, rise: 0.9, droop: 1.35, tint: [0.12, 0.27, 0.08] })); }); });
  // The lamp that is always left on.
  k.at(-316, CEILING, -940, 0, () => { brass(k); k.turned([[0.01, -3], [6, -2.4], [7, 0]], 18); k.tube([[0, 0, 0], [0, -34, 0]], 0.5, 6); k.turned([[2, -38], [4.6, -36.6], [4.8, -34.4], [1, -33]], 18); k.use(M.GLOW, { tint: [1.0, 0.72, 0.42], size: 13 }); k.ball(0, -46, 0, 9.4, 24); k.lamp(0, -46, 0, 9.4, [1.0, 0.66, 0.36], 2200); });
  // The front door, behind you as you come down.
  k.at(HALL.max[0] - 0.4, 0, -940, -Math.PI / 2, () => {
    k.use(M.WOOD, { tint: [0.035, 0.12, 0.13], size: 1, gloss: 0.75, density: 2 }); k.box(0, 0, 1, 76, 168, 2, { bevel: 0.4, skip: 'bu' });
    for (const [x, y, w, h] of [[-18, 12, 27, 44], [18, 12, 27, 44], [-18, 66, 27, 22], [18, 66, 27, 22]]) k.box(x, y, 2.2, w, h, 1.6, { bevel: 0.7, skip: 'b' });
    for (const [x, tint] of [[-18, [0.9, 0.62, 0.24]], [18, [0.9, 0.62, 0.24]]]) { k.use(M.GLOW, { tint, size: 5 }); k.box(x, 98, 1.6, 26, 56, 1, { skip: 'b' }); k.use(M.WOOD, { tint: [0.035, 0.12, 0.13], size: 1, gloss: 0.75 }); for (const yy of [116, 134]) k.box(x, yy, 2.4, 27, 1.2, 1.2); k.box(x, 98, 2.4, 1.2, 56, 1.2); }
    brass(k); k.box(0, 84, 3, 24, 7, 1.4, { bevel: 0.5 }); k.at(32, 80, 4, 0, () => k.ball(0, 0, 2.4, 3, 16)); k.use(M.PAINT, { tint: [0.84, 0.83, 0.79], gloss: 0.4 }); for (const [x, y, w, h] of [[-43, 0, 9, 178], [43, 0, 9, 178], [0, 169, 78, 9]]) k.box(x, y, 1.4, w, h, 2.8, { bevel: 0.6, skip: 'b' });
  });
  k.use(M.RUG, { tint: [0.30, 0.19, 0.09], density: 3 }); k.box(66, 0, -940, 38, 1.3, 62, { bevel: 0.4 });
}

// A star of brass and glass on a chain from the roof.
export function star(k) {
  k.at(STAR.x, STAR.y, STAR.z, 0.3, () => {
    brass(k, 0.8); const top = LOFT.max[1] - STAR.y; k.tube([[0, 17, 0], [0, top, 0]], 0.5, 6); k.at(0, top - 4, 0, 0, () => k.turned([[0.01, 0], [6, 0.8], [7, 4]], 16)); k.turned([[1.6, 13], [2.6, 15], [0.8, 18]], 12);
    // Twelve points round a ball, each a slim pyramid of lit glass between brass edges.
    const gold = (1 + Math.sqrt(5)) / 2, tips = [[0, 1, gold], [0, -1, gold], [0, 1, -gold], [0, -1, -gold], [1, gold, 0], [-1, gold, 0], [1, -gold, 0], [-1, -gold, 0], [gold, 0, 1], [-gold, 0, 1], [gold, 0, -1], [-gold, 0, -1]].map((p) => V(...p).normalize());
    k.firm(() => tips.forEach((t) => { const x = V().crossVectors(t, Math.abs(t.y) > 0.8 ? V(1) : V(0, 1)).normalize(), y = V().crossVectors(t, x), base = [0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * TAU; return t.clone().multiplyScalar(5.4).addScaledVector(x, Math.cos(a) * 4.2).addScaledVector(y, Math.sin(a) * 4.2).toArray(); }), tip = t.clone().multiplyScalar(19).toArray(); k.use(M.GLOW, { tint: [1.0, 0.70, 0.34], size: 7, density: 4 }); for (let i = 0; i < 5; i++) { const p = base[i], q = base[(i + 1) % 5]; k.patch([[p, q], [tip, tip]]); } }));
    k.trim(() => tips.forEach((t) => { brass(k, 0.8); const x = V().crossVectors(t, Math.abs(t.y) > 0.8 ? V(1) : V(0, 1)).normalize(), y = V().crossVectors(t, x); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; k.tube([t.clone().multiplyScalar(5.4).addScaledVector(x, Math.cos(a) * 4.3).addScaledVector(y, Math.sin(a) * 4.3).toArray(), t.clone().multiplyScalar(19.2).toArray()], 0.28, 4); } }));
    k.lamp(0, 0, 0, 15, [1.0, 0.70, 0.40], 2600);
  });
}

export const STAIR_THINGS = [carpet, handrails, star], HALL_THINGS = [console_, coats, boots, hallThings];
export { MAHOGANY, V, leg };
