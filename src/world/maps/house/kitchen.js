import { rng } from '../../../core/noise.js';
import { M, TAU, pose } from './kit.js';
import { CEILING, KITCHEN, TABLE, TOASTER } from './plan.js';
import { BLUE, GREEN, ORANGE, RED, YELLOW, book, brass, framed, leaves, pot, wood } from './things.js';
import { DRAWINGS } from './art.names.js';

// The kitchen. Breakfast went on until the middle of the afternoon and nobody has cleared the table.
const SAGE = [0.30, 0.37, 0.28], PINEWOOD = [0.60, 0.40, 0.21], CHINA = [0.80, 0.79, 0.74], COPPER = [0.78, 0.36, 0.17], STEEL = [0.62, 0.62, 0.60];
const china = (k, tint = CHINA) => k.use(M.GLOSS, { tint, gloss: 0.92, density: 2 });
const metal = (k, tint = STEEL, gloss = 0.8) => k.use(M.METAL, { tint, gloss, density: 2 });

// ---- on the table ----

export function plate(k, r, tint = CHINA, rim = null) { china(k, tint); k.turned([[0.01, 0.35], [r * 0.52, 0], [r * 0.60, 0.3], [r * 0.95, 1.35], [r, 1.6], [r * 0.93, 1.55], [r * 0.60, 0.72], [0.01, 0.65]], 34, { crease: 1.0 }); if (rim) { china(k, rim); k.turned([[r * 0.985, 1.62], [r * 0.90, 1.46]], 34, { inward: true }); k.turned([[r * 0.90, 1.47], [r * 0.985, 1.63]], 34); } }
export function cup(k, r, h, tint = CHINA, tea = [0.20, 0.075, 0.02], fill = 0.80) {
  china(k, tint); k.turned([[r * 0.55, 0], [r * 0.60, 0.5], [r * 0.92, h * 0.30], [r, h], [r * 0.93, h], [r * 0.86, h * 0.34], [0.01, h * 0.12]], 26, { crease: 1.1 });
  k.tube(Array.from({ length: 11 }, (_, i) => { const a = -0.4 * Math.PI + (i / 10) * 1.0 * Math.PI; return [r * 0.93 + Math.cos(a) * r * 0.62, h * 0.52 + Math.sin(a) * h * 0.32, 0]; }), r * 0.11, 8);
  if (tea) { k.use(M.LACQUER, { tint: tea, density: 3 }); k.at(0, h * fill, 0, 0, () => k.turned([[r * 0.92, 0], [0.01, 0.02]], 22)); }
}
function pitcher(k, r, h, tint) { china(k, tint); k.turned([[0.01, 0.2], [r * 0.62, 0], [r * 0.70, 0.6], [r, h * 0.34], [r * 0.86, h * 0.60], [r * 0.50, h * 0.80], [r * 0.56, h * 0.94], [r * 0.66, h], [r * 0.58, h], [r * 0.44, h * 0.82], [r * 0.5, h * 0.7]], 28, { crease: 1.0 }); k.tube(Array.from({ length: 13 }, (_, i) => { const a = -0.45 * Math.PI + (i / 12) * Math.PI * 0.95; return [r * 0.62 + Math.cos(a) * r * 0.78, h * 0.58 + Math.sin(a) * h * 0.30, 0]; }), r * 0.10, 8); }
export function teapot(k, r, tint) {
  china(k, tint); k.turned([[0.01, 0.2], [r * 0.6, 0], [r * 0.66, 0.6], [r * 0.98, r * 0.55], [r, r * 0.85], [r * 0.80, r * 1.32], [r * 0.46, r * 1.56], [0.01, r * 1.58]], 34, { crease: 1.0 }); k.turned([[r * 0.52, r * 1.52], [r * 0.50, r * 1.64], [r * 0.22, r * 1.80], [0.01, r * 1.82]], 26); k.ball(0, r * 1.95, 0, r * 0.15, 14);
  k.tube([[r * 0.82, r * 0.55, 0], [r * 1.22, r * 0.72, 0], [r * 1.42, r * 1.08, 0], [r * 1.66, r * 1.42, 0]], (t) => r * (0.24 - 0.13 * t), 12);
  k.tube(Array.from({ length: 13 }, (_, i) => { const a = 0.55 * Math.PI + (i / 12) * Math.PI * 0.92; return [-r * 0.72 + Math.cos(a) * r * 0.72, r * 0.88 + Math.sin(a) * r * 0.54, 0]; }), r * 0.085, 8);
}
const jar = (k, r, h, what, lid) => { k.use(M.GLOSS, { tint: what, gloss: 1, density: 2 }); k.turned([[0.01, 0], [r * 0.92, 0], [r, 0.8], [r, h * 0.76], [r * 0.82, h * 0.86], [r * 0.82, h * 0.88]], 24, { crease: 1.0 }); k.use(M.PAPER, { tint: [0.80, 0.75, 0.62], density: 2 }); k.turned([[r * 1.01, h * 0.22], [r * 1.01, h * 0.62]], 20, { from: -0.5, to: 1.9 }); k.use(M.CLOTH, { tint: lid, size: 1, density: 2 }); k.turned([[r * 1.12, h * 0.76], [r * 1.0, h * 0.86], [r * 0.98, h * 0.98], [r * 0.7, h * 1.02], [0.01, h * 1.03]], 24, { crease: 1.4 }); };
function bottle(k, r, h, tint) { k.use(M.GLOSS, { tint, gloss: 1, density: 2 }); k.turned([[0.01, 0.4], [r * 0.9, 0], [r, 1], [r, h * 0.56], [r * 0.82, h * 0.66], [r * 0.40, h * 0.78], [r * 0.36, h * 0.94], [r * 0.44, h * 0.945], [r * 0.44, h * 0.975], [0.01, h * 0.98]], 26, { crease: 1.0 }); k.use(M.PAPER, { tint: [0.78, 0.72, 0.56], density: 2 }); k.turned([[r * 1.01, h * 0.16], [r * 1.01, h * 0.48]], 26); wood(k, [0.66, 0.46, 0.26], 0.1); k.at(0, h * 0.97, 0, 0, () => k.turned([[r * 0.33, 0], [r * 0.36, h * 0.045], [0.01, h * 0.046]], 12)); }
function fork(k, l) { metal(k); const y = 0.35; k.tube([[0, y, l * 0.5], [0, y + 0.15, l * 0.15], [0, y + 0.5, -l * 0.10], [0, y + 0.1, -l * 0.22]], (t) => 0.55 - 0.22 * t, 6); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.62; k.tube([[x * 0.3, y + 0.1, -l * 0.20], [x, y, -l * 0.29], [x, y + 0.2, -l * 0.40], [x, y + 0.7, -l * 0.5]], 0.2, 5); } }
function knife(k, l) { metal(k); k.box(0, 0.1, -l * 0.18, 1.5, 0.22, l * 0.62, { bevel: 0.1 }); k.tube([[0, 0.45, l * 0.12], [0, 0.5, l * 0.5]], 0.72, 8); }
function spoon(k, l) { metal(k); k.tube([[0, 0.3, l * 0.5], [0, 0.5, 0], [0, 0.6, -l * 0.24]], (t) => 0.55 - 0.2 * t, 6); k.at(0, 0.55, -l * 0.36, 0, () => k.within(pose(0, 0, 0, 0, 0, 0, [1.7, 0.5, l * 0.145]), () => k.ball(0, 0, 0, 1, 14))); }

// A loaf somebody has started on, and slices leaning on it.
function loaf(k) {
  const shape = (s, z, n = 20) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, x = Math.cos(a), y = Math.sin(a), flat = y < 0 ? 0.55 : 1; return [Math.sign(x) * Math.abs(x) ** 0.72 * 7.4 * s, 6.2 + Math.sign(y) * Math.abs(y) ** 0.8 * 6.6 * flat * s, z]; });
  k.use(M.PAPER, { tint: [0.44, 0.20, 0.065], gloss: 0.08, density: 2 }); k.skin([shape(0.55, -17), shape(0.90, -15.4), shape(1, -11), shape(1.02, 0), shape(1, 7)], { crease: 9 });
  // Where the knife went in before it was baked, the crust burst open and stayed pale.
  k.use(M.PAPER, { tint: [0.74, 0.50, 0.24], gloss: 0.05, density: 2 }); for (const z of [-11.5, -6.5, -1.5, 3.5]) k.tube([[-5.2, 11.0, z - 1.6], [-2.4, 12.35, z - 0.7], [1.2, 12.5, z + 0.5], [4.8, 11.2, z + 1.7]], (t) => 0.2 + 1.5 * Math.sin(Math.PI * t) * 0.55, 7);
  const slice = (z, lean, x = 0) => k.within(pose(x, 0, z, 0, lean, 0), () => { k.use(M.PAPER, { tint: [0.80, 0.66, 0.42], density: 2 }); const f = shape(0.97, 0), g = shape(0.97, 1.6); k.sheet(f, [], (a, b) => [a, b, 1.6]); k.sheet(g, [], (a, b) => [-a, b, 0]); k.use(M.PAPER, { tint: [0.42, 0.19, 0.055], gloss: 0.08, density: 2 }); k.skin([shape(1, 0), shape(1, 1.6)]); });
  slice(7, 0); slice(10.4, 0.34); slice(14.4, 0.62); k.within(pose(1, -0.2, 26, 0.2, 1.52, 0), () => slice(0, 0));
}
function flowers(k) {
  const r = rng(12);
  china(k, [0.13, 0.25, 0.46]); k.firm(() => k.turned([[0.01, 0.2], [4.2, 0], [4.8, 0.6], [6.2, 6], [5.6, 12], [3.2, 17], [3.4, 20], [4.6, 21.6], [4.1, 21.6], [2.6, 18]], 28, { crease: 1.0 }));
  k.trim(() => leaves(k, 16, 4, { long: 15, wide: 3.4, rise: 1.5, droop: 0.9, from: 19, tint: [0.16, 0.30, 0.09] }));
  // Daisies and poppies, each a ring of petals round a button.
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, out = 3 + 9.5 * Math.sqrt((i + 0.5) / 15), y = 40 - out * 0.85 + r.range(-2, 2), top = [Math.cos(a) * out, y, Math.sin(a) * out], tint = i % 3 === 0 ? [0.78, 0.10, 0.05] : i % 3 === 1 ? [0.84, 0.82, 0.76] : [0.86, 0.48, 0.10], size = r.range(3.2, 4.6);
    k.use(M.LEAF, { tint: [0.15, 0.27, 0.08], density: 4 }); k.tube([[0, 18, 0], [top[0] * 0.4, y * 0.72, top[2] * 0.4], top], 0.24, 5);
    k.within(pose(...top, -a + Math.PI / 2, out * 0.075, 0), () => { k.use(M.PAPER, { tint, gloss: 0.3, density: 3 }); const n = 11; for (let j = 0; j < n; j++) { const b = (j / n) * TAU, c = Math.cos(b), s = Math.sin(b), w = size * 0.26, at = (q, o, h) => [c * q - s * o, h, s * q + c * o]; k.patch([[at(size * 0.2, -w * 0.5, 0.1), at(size * 0.2, w * 0.5, 0.1)], [at(size * 0.65, -w, 0.9), at(size * 0.65, w, 0.9)], [at(size, -w * 0.5, 0.5), at(size, w * 0.5, 0.5)]], { twoSided: true }); } k.use(M.RUG, { tint: [0.76, 0.46, 0.04], density: 3 }); k.ball(0, 0.4, 0, size * 0.27, 10, { squash: 0.7 }); });
  }
}
const apple = (k, r, tint) => { k.use(M.GLOSS, { tint, gloss: 0.75, density: 2 }); k.turned([[0.01, r * 0.20], [r * 0.42, r * 0.06], [r * 0.86, r * 0.55], [r, r * 1.05], [r * 0.80, r * 1.62], [r * 0.34, r * 1.78], [0.01, r * 1.56]], 22, { crease: 9 }); wood(k, [0.22, 0.12, 0.05], 0.1); k.tube([[0, r * 1.52, 0], [r * 0.1, r * 1.8, 0], [r * 0.28, r * 2.05, 0]], r * 0.055, 5); };

export function breakfast(k) {
  const { x, z, w, d, top } = TABLE;
  k.at(x, 0, z, 0, () => {
    k.firm(() => { wood(k, PINEWOOD, 0.5); k.box(0, top - 3.4, 0, w, 3.4, d, { bevel: 0.9 }); k.box(0, top - 12, 0, w - 12, 8.6, d - 12, { bevel: 0.3, skip: 't' }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.at(a * (w / 2 - 7), 0, b * (d / 2 - 8), 0, () => k.turned([[2.6, 0], [3.2, 2], [2.4, 7], [4.0, 28], [4.5, 38], [3.0, 44], [4.3, 47], [4.3, 49]], 14, { crease: 1.2 })); });
    // The cloth hangs down on every side and is a little crooked.
    k.at(0, top + 0.15, 6, 0.05, () => { const a = w / 2 - 2, b = 58; k.use(M.CLOTH, { tint: [1, 1, 1], size: 1, density: 3 }); k.face([-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b]); });
    k.at(0, top + 0.35, 0, 0, () => {
      for (const [sx, sz, a, tint, rim] of [[-26, 46, Math.PI / 2, CHINA, BLUE], [26, 30, -Math.PI / 2, CHINA, BLUE], [-26, -8, Math.PI / 2, CHINA, BLUE], [26, -34, -Math.PI / 2, CHINA, BLUE]]) k.at(sx, 0, sz, a, () => { k.firm(() => plate(k, 10.5, tint, rim)); k.at(-14, 0, 0, 0.06, () => fork(k, 16)); k.at(13.6, 0, 0, -0.04, () => knife(k, 17)); k.at(12, 0, -13.5, 0.7, () => { plate(k, 6, tint, rim); k.at(0, 0.8, 0, 0.5, () => k.firm(() => cup(k, 3.7, 5.8, tint, sx > 0 ? [0.20, 0.075, 0.02] : [0.60, 0.42, 0.26]))); }); });
      // What is left on the plates.
      k.at(-27, 1.3, 47, 0.4, () => { k.use(M.RUG, { tint: [0.74, 0.58, 0.34], density: 2 }); k.box(0, 0, 0, 8.6, 1.4, 7.8, { bevel: 0.5 }); k.use(M.GLOSS, { tint: [0.62, 0.05, 0.03], gloss: 0.9 }); k.cushion(0.3, 1.1, 0.2, 7.0, 1.0, 6.0, 0.7, 6); });
      k.at(25, 1.2, 31, 1, () => { k.use(M.GLOSS, { tint: CHINA, gloss: 0.7 }); k.cushion(0, 0, 0, 11, 1.1, 9.6, 0.95, 6); k.use(M.GLOSS, { tint: [0.92, 0.46, 0.03], gloss: 0.95 }); k.ball(0.8, 0.7, 0.4, 2.3, 16, { squash: 0.62 }); });
      k.at(4, 0, -66, 0.5, () => k.firm(() => teapot(k, 9.6, [0.12, 0.33, 0.33])));
      k.at(-21, 0, -66, 2.2, () => k.firm(() => pitcher(k, 6.2, 17, [0.78, 0.74, 0.62])));
      k.at(-6, 0, 12, 0, () => flowers(k));
      k.at(7, 0, -22, 0, () => k.firm(() => jar(k, 4.4, 11.5, [0.50, 0.035, 0.025], RED))); k.at(-6, 0, -30, 0, () => k.firm(() => jar(k, 4.0, 10, [0.80, 0.36, 0.03], YELLOW)));
      k.at(18, 0, 66, 0.2, () => { wood(k, [0.52, 0.32, 0.15], 0.35); k.firm(() => { k.box(0, 0, 0, 27, 1.7, 40, { bevel: 0.7 }); k.at(0, 1.7, 2, 0, () => loaf(k)); }); metal(k); k.at(-10.4, 1.8, 2, 0.06, () => { k.box(0, 0.1, -5, 2.4, 0.3, 20, { bevel: 0.12 }); wood(k, [0.16, 0.08, 0.04], 0.6); k.box(0, 0, 11, 2.4, 1.5, 11, { bevel: 0.5 }); }); });
      // The fruit bowl.
      k.at(-14, 0, -88, 0, () => { wood(k, [0.42, 0.22, 0.10], 0.6); k.firm(() => k.turned([[0.01, 0.6], [6, 0], [6.6, 0.8], [11, 5], [13.5, 9.6], [12.6, 9.8], [9.8, 5.6], [0.01, 2]], 30, { crease: 1.0 })); for (const [a, b, c, r, t] of [[-4, 4.6, 3, 4, RED], [4.6, 4.8, 2.4, 4.2, [0.40, 0.46, 0.06]], [0.4, 4.6, -5, 4, ORANGE], [0.6, 10.6, 0.8, 4, [0.62, 0.10, 0.04]]]) k.at(a, b, c, a, () => k.firm(() => apple(k, r, t))); });
      k.at(33, 0, -44, 0, () => k.firm(() => bottle(k, 3.9, 27, [0.045, 0.095, 0.035])));
      k.at(-33, 0, 78, 0.3, () => { k.use(M.PAPER, { tint: [0.72, 0.70, 0.62], density: 2 }); k.box(0, 0, 0, 19, 0.7, 27, { bevel: 0.2 }); k.use(M.PAPER, { tint: [0.10, 0.10, 0.10], density: 3 }); for (let i = 0; i < 9; i++) k.box((i % 2) * 4.4 - 2.2, 0.72, -9 + i * 2.2, 7.4, 0.04, 0.7); });
      for (const [a, b, c] of [[10, 4, 1], [12.6, 7, 2], [8.4, 8.6, 0.3], [-14, 24, 0.6], [15, 54, 2.2]]) k.at(a, 0, b, c, () => { k.use(M.RUG, { tint: [0.66, 0.48, 0.26], density: 3 }); k.box(0, 0, 0, 0.7, 0.45, 0.6, { bevel: 0.15 }); });
    });
  });
}

// A ladder-back chair with a rush seat.
export function chair(k, tint = PINEWOOD) {
  const w = 34, d = 33, seat = 36, back = 76;
  k.firm(() => {
    wood(k, tint, 0.55);
    for (const s of [-1, 1]) { k.at(s * (w / 2 - 2), 0, d / 2 - 2, 0, () => k.turned([[1.4, 0], [1.8, 3], [1.5, 8], [1.9, 24], [1.7, seat]], 10, { crease: 9 })); k.tube([[s * (w / 2 - 3), 0, -d / 2 + 2], [s * (w / 2 - 3), seat, -d / 2 + 2], [s * (w / 2 - 3), back, -d / 2 - 3.5]], 1.7, 10); k.ball(s * (w / 2 - 3), back + 1.4, -d / 2 - 3.8, 2.1, 10); for (const y of [10, 19]) k.tube([[s * (w / 2 - 2.4), y, d / 2 - 2], [s * (w / 2 - 2.8), y, -d / 2 + 2]], 1.0, 8); }
    for (const y of [12, 22]) k.tube([[-w / 2 + 2, y, d / 2 - 2], [w / 2 - 2, y, d / 2 - 2]], 1.0, 8);
    for (const y of [47, 57, 67]) { const z = -d / 2 + 2 - ((y - seat) / (back - seat)) * 5.5; k.patch([0, 1].map((j) => Array.from({ length: 7 }, (_, i) => { const u = i / 3 - 1; return [u * (w / 2 - 3), y + j * (5.4 - u * u * 1.4), z - (1 - u * u) * 1.6]; })), { twoSided: true }); }
    k.use(M.CLOTH, { tint: [0.56, 0.40, 0.20], density: 2 }); k.cushion(0, seat - 1.5, 0, w - 1, 4, d - 1, 0.35, 6);
  });
}

export function chairs(k) {
  const { x, z } = TABLE;
  for (const [a, b, t] of [[-61, 44, Math.PI / 2 + 0.12], [-58, -12, Math.PI / 2 - 0.06], [60, 28, -Math.PI / 2 - 0.1], [63, -38, -Math.PI / 2 + 0.2]]) k.at(x + a, 0, z + b, t, () => chair(k));
}

// ---- along the walls ----

// A run of cupboards: doors and drawers under a worktop. `cells` says what each stretch is.
function cupboards(k, cells, d, h) {
  let x = 0; const w = cells.reduce((s, c) => s + c[1], 0);
  k.firm(() => { k.use(M.PAINT, { tint: [0.05, 0.05, 0.045], density: 4 }); k.box(w / 2, 0, -1.6, w, 6, d - 5, { skip: 'tu' }); k.use(M.PAINT, { tint: SAGE, gloss: 0.45, density: 3 }); k.box(w / 2, 6, 0, w, h - 6, d - 1.6, { skip: 'tu' }); k.use(M.WOOD, { tint: [0.50, 0.30, 0.14], gloss: 0.45, density: 2 }); k.box(w / 2, h, 0.6, w + 1, 3, d + 1.4, { bevel: 0.6 }); });
  if (!k.full) return;
  const front = d / 2 - 0.8, door = (a, y, wide, high) => { k.use(M.PAINT, { tint: SAGE, gloss: 0.45, density: 3 }); k.box(a, y, front + 0.6, wide - 1, high - 1, 1.2, { bevel: 0.35, skip: 'b' }); k.trim(() => { for (const [p, q, r, s] of [[0, high - 5, wide - 1, 4], [0, 0, wide - 1, 4], [-(wide - 5) / 2, 4, 4, high - 9], [(wide - 5) / 2, 4, 4, high - 9]]) k.box(a + p, y + q, front + 1.4, r, s, 0.7, { bevel: 0.25, skip: 'b' }); }); };
  for (const [what, wide] of cells) {
    const a = x + wide / 2;
    if (what === 'door') { door(a, 7, wide, h - 8); k.trim(() => { brass(k); k.ball(a + wide / 2 - 5, h - 18, front + 3.2, 1.4, 10); }); }
    if (what === 'drawers') for (let i = 0; i < 3; i++) { const high = (h - 8) / 3; door(a, 7 + i * high, wide, high); k.trim(() => { brass(k); k.tube([[a - 4, 7 + (i + 0.6) * high, front + 1.6], [a - 3.4, 7 + (i + 0.5) * high, front + 3.4], [a + 3.4, 7 + (i + 0.5) * high, front + 3.4], [a + 4, 7 + (i + 0.6) * high, front + 1.6]], 0.45, 6); }); }
    x += wide;
  }
}

function pan(k, r, h, tint) { metal(k, tint, 0.75); k.turned([[0.01, 0], [r * 0.94, 0], [r, 0.8], [r, h], [r * 0.95, h], [r * 0.93, 1.2], [0.01, 0.8]], 28, { crease: 1.0 }); k.use(M.METAL, { tint: [0.10, 0.10, 0.10], gloss: 0.4 }); k.tube([[r * 0.96, h * 0.72, 0], [r * 1.5, h * 0.90, 0], [r * 2.7, h * 0.95, 0]], 0.85, 8); }

export function counters(k) {
  const east = KITCHEN.max[0], west = KITCHEN.min[0], h = 70, d = 48;
  // Under the windows: the sink, a tap that drips, herbs in the light.
  k.at(east - d / 2, 0, -1434, -Math.PI / 2, () => {
    cupboards(k, [['door', 44], ['drawers', 40], ['door', 46], ['door', 46], ['drawers', 40], ['door', 46], ['door', 46], ['drawers', 44], ['door', 44]], d, h);
    k.at(118, h + 3, 0, 0, () => { china(k); k.firm(() => { for (const [x, z, w, q] of [[0, 15.4, 56, 3], [0, -15.4, 56, 3], [-26.5, 0, 3, 28], [26.5, 0, 3, 28]]) k.box(x, 0, z, w, 2.4, q, { bevel: 0.9, skip: 'u' }); }); metal(k); k.box(0, 0.05, 0, 51, 0.1, 28); brass(k, 0.9); k.firm(() => { k.turned([[0.01, 2.4], [2.4, 2.4], [2.4, 3.4], [1.3, 4.4], [1.3, 18]]  , 14); }); k.at(0, 0, -17, 0, () => { k.turned([[2.8, 0], [2.8, 1.2], [1.4, 2.4], [1.4, 15]], 14); k.tube([[0, 14, 0], [0, 25, 0.6], [0, 30, 4], [0, 31, 9], [0, 28.6, 13], [0, 25.6, 13.6]], 1.25, 12); for (const s of [-1, 1]) { k.tube([[0, 7, 0], [s * 8, 7, 0]], 1.0, 8); k.ball(s * 8.6, 7.4, 0, 1.9, 10); } }); });
    for (const [x, tint, s] of [[62, [0.56, 0.26, 0.14], 3], [178, [0.56, 0.26, 0.14], 8], [262, [0.62, 0.58, 0.50], 17], [312, [0.56, 0.26, 0.14], 23]]) k.at(x, h + 3, -14, 0, () => { pot(k, 6.4, 9.5, tint); k.at(0, 8, 0, 0, () => k.trim(() => leaves(k, 30, s, { long: 13, wide: 3.4, rise: 1.45, droop: 0.9, tint: [0.13, 0.33, 0.08] }))); });
    k.at(214, h + 3, 2, 0.2, () => { wood(k, [0.56, 0.36, 0.18], 0.4); k.firm(() => k.box(0, 0, 0, 34, 1.8, 24, { bevel: 0.7 })); for (const [x, z, s] of [[-6, 3, 1], [-1, 5, 0.8], [6, -4, 1.1]]) k.at(x, 1.8, z, x, () => { k.use(M.GLOSS, { tint: [0.76, 0.07, 0.035], gloss: 0.9 }); k.ball(0, 2.7 * s, 0, 2.9 * s, 16, { squash: 0.86 }); }); });
  });
  // Across the room: the stove, the pans over it, shelves of plates, the fridge.
  k.at(west + d / 2, 0, -1036, Math.PI / 2, () => {
    k.at(300, 0, 0, 0, () => cupboards(k, [['drawers', 40], ['door', 56]], d, h)); k.at(118, 0, 0, 0, () => cupboards(k, [['door', 46], ['drawers', 44], ['door', 0.01]], d, h));
    k.at(254, 0, 0, 0, () => k.firm(() => {
      k.use(M.GLOSS, { tint: [0.06, 0.13, 0.15], gloss: 0.85, density: 2 }); k.box(0, 4, 0, 90, h - 2, d, { bevel: 1.2 }); metal(k); k.box(0, h + 2, 0, 90, 1.2, d, { bevel: 0.4 }); k.use(M.METAL, { tint: [0.04, 0.04, 0.045], gloss: 0.4 });
      for (const x of [-22, 22]) for (const z of [-11, 11]) { k.at(x, h + 3.2, z, 0, () => { k.turned([[7.6, 0], [8, 0.9], [7, 1.2], [6.6, 0]], 20); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.box(Math.cos(a) * 5, 0.5, Math.sin(a) * 5, 1, 1.2, 1); } }); }
      k.use(M.LACQUER, { tint: [0.012, 0.012, 0.014] }); for (const x of [-22, 22]) k.box(x, 20, d / 2 + 0.2, 34, 28, 0.8, { bevel: 0.3, skip: 'b' }); brass(k, 0.85); for (const x of [-22, 22]) k.tube([[x - 15, 53, d / 2], [x - 15, 53, d / 2 + 3.4], [x + 15, 53, d / 2 + 3.4], [x + 15, 53, d / 2]], 0.9, 8); for (let i = 0; i < 6; i++) k.within(pose(-32 + i * 12.8, 62, d / 2, 0, Math.PI / 2, 0), () => k.turned([[2.4, 0], [2.4, 2], [1.8, 2.6], [0.01, 2.7]], 14));
    }));
    // The kettle.
    k.at(232, h + 4.4, -11, 0.7, () => { k.use(M.GLOSS, { tint: [0.62, 0.10, 0.05], gloss: 0.95, density: 2 }); k.firm(() => { k.turned([[0.01, 0], [9, 0], [10, 1.4], [9.2, 9], [6, 14], [3.4, 15.4], [0.01, 15.6]], 30, { crease: 1.0 }); k.tube([[8, 6, 0], [12.4, 9, 0], [14.6, 13.4, 0]], (t) => 2.3 - 1.1 * t, 10); }); k.use(M.LACQUER, { tint: [0.012, 0.012, 0.014] }); k.ball(0, 16.6, 0, 1.5, 10); k.tube([[-6, 13, 0], [-6.4, 22, 0], [0, 26, 0], [6.4, 22, 0], [6, 13, 0]], 0.9, 8); });
    k.at(276, h + 4.4, 11, -0.4, () => k.firm(() => pan(k, 9, 8, COPPER)));
    // A rail of copper pans.
    k.at(254, 148, -d / 2 + 5, 0, () => { metal(k, [0.12, 0.12, 0.12], 0.4); k.tube([[-46, 0, 0], [46, 0, 0]], 0.9, 8); for (const s of [-44, 44]) k.tube([[s, 0, 0], [s, 0, -5]], 0.8, 6); for (const [x, r] of [[-34, 10.5], [-10, 8.6], [12, 7.2], [32, 9.4]]) k.within(pose(x, -r * 2.5 - 2, 1.4, 0, 0, Math.PI / 2).multiply(pose(0, 0, 0, 0, Math.PI / 2, 0)), () => k.firm(() => pan(k, r, r * 0.62, COPPER))); });
    // Plates on a rack, mugs, storage jars.
    k.at(162, 112, -d / 2 + 9, 0, () => { wood(k, PINEWOOD, 0.45); k.firm(() => { for (const y of [0, 28]) k.box(0, y, 0, 84, 2, 17, { bevel: 0.5 }); for (const s of [-41, 41]) k.box(s, -6, -1, 2, 44, 15, { bevel: 0.4 }); }); for (let i = 0; i < 6; i++) k.within(pose(-33 + i * 5.4, 11.8, 0, 0, 0, Math.PI / 2 - 0.12), () => plate(k, 9.8, CHINA, BLUE)); for (const [x, tint] of [[9, [0.72, 0.16, 0.10]], [20, [0.82, 0.62, 0.22]], [31, [0.18, 0.36, 0.40]]]) k.at(x, 2, 1, 2.4, () => cup(k, 4, 7.6, tint, null)); for (const [x, tint] of [[-31, [0.72, 0.56, 0.32]], [-17, [0.44, 0.22, 0.10]], [-3, [0.78, 0.74, 0.62]], [12, [0.30, 0.13, 0.05]], [27, [0.62, 0.40, 0.14]]]) k.at(x, 30, 0, 0, () => jar(k, 5.4, 14, tint, x < 0 ? RED : GREEN)); });
    // The fridge, with a list nobody reads.
    k.at(52, 0, 4, 0, () => { k.use(M.GLOSS, { tint: [0.76, 0.72, 0.58], gloss: 0.85, density: 2 }); k.firm(() => { k.box(0, 3, 0, 62, 50, 54, { bevel: 3.4 }); k.box(0, 53.6, 0, 62, 90, 54, { bevel: 3.4 }); }); metal(k); for (const y of [30, 72]) k.tube([[25, y, 27], [25, y + 1.5, 30], [25, y + 19, 30], [25, y + 20.5, 27]], 1.2, 8); for (const [x, y, n, a, s] of [[-12, 106, DRAWINGS.note, 0.08, 18], [7, 112, DRAWINGS.house, -0.12, 20], [-3, 82, DRAWINGS.flyer, 0.05, 21]]) k.within(pose(x, y, 27.3, 0, 0, a), () => { k.use(M.ART, { tint: [1, 1, 1], size: n, density: 3 }); k.patch([[[-s / 2, -s / 2, 0], [s / 2, -s / 2, 0.5]], [[-s / 2, s / 2, 0], [s / 2, s / 2, 0]]], { uv: (i, j) => [i, j] }); k.use(M.GLOSS, { tint: [RED, YELLOW, BLUE][n % 3], gloss: 0.8 }); k.ball(0, s / 2 - 2, 0.4, 1.3, 10, { squash: 0.8 }); }); });
    k.at(52, 144, 0, 0.2, () => { let y = 0; for (const [a, b, c, s] of [[22, 30, 4, 0.3], [20, 27, 3.4, 0.8]]) { k.at(0, y, 0, s, () => book(k, a, b, c, { seed: s })); y += c; } });
  });
}

export function toaster(k) {
  k.at(TOASTER.x, TOASTER.y, TOASTER.z, 1.35, () => {
    k.firm(() => { metal(k, [0.80, 0.80, 0.78], 0.95); k.cushion(0, 1, 0, 25, 14.6, 14, 0.12, 9); });
    k.use(M.LACQUER, { tint: [0.012, 0.012, 0.014] }); k.box(0, 0, 0, 25.6, 1.8, 14.6, { bevel: 0.7 }); for (const z of [-2.6, 2.6]) k.box(0, 15.0, z, 17, 0.8, 2.5, { bevel: 0.2 }); k.box(12.9, 8.4, 0, 1.6, 1.8, 4.4, { bevel: 0.5 }); k.at(12.8, 4, 0, 0, () => k.within(pose(0, 0, 0, 0, 0, -Math.PI / 2), () => k.turned([[2.2, 0], [2.0, 1.4], [0.01, 1.5]], 16)));
  });
}

export function kitchenThings(k) {
  // A lamp with an enamel shade hangs low over the table.
  k.at(TABLE.x, CEILING, TABLE.z, 0, () => { brass(k); k.turned([[0.01, -3], [6, -2.4], [7, 0]], 18); k.tube([[0, 0, 0], [0, -36, 0]], 0.6, 6); const e = [[3, -34], [4, -37], [8, -40], [24, -52], [25, -53.4]]; k.use(M.GLOSS, { tint: [0.10, 0.24, 0.20], gloss: 0.9, density: 2 }); k.firm(() => k.turned([...e].reverse(), 36, { crease: 9 })); k.use(M.GLOW, { tint: [0.95, 0.80, 0.56], size: 4 }); k.turned(e.map(([r, y]) => [r * 0.985, y - 0.4]).reverse(), 36, { crease: 9, inward: true }); k.use(M.GLOW, { tint: [1.0, 0.74, 0.44], size: 25 }); k.ball(0, -47, 0, 4.4, 16); k.lamp(0, -54, 0, 9, [1.0, 0.72, 0.42], 1500); });
  for (const [z, n, w] of [[-1100, 7, 40], [-1364, 1, 40]]) k.at(KITCHEN.min[0] + 0.4, 158, z, Math.PI / 2, () => framed(k, w, w, n, { tint: [0.20, 0.12, 0.07], mat: 5 }));
  // Crumbs the size of bricks, a spoon somebody dropped, and a marble that got away.
  const r = rng(6); k.trim(() => { k.use(M.RUG, { tint: [0.62, 0.44, 0.24], density: 3 }); for (let i = 0; i < 26; i++) k.at(TABLE.x + r.range(-60, 60), 0, TABLE.z + r.range(-90, 100), r() * 6, () => k.box(0, 0, 0, r.range(0.7, 1.9), r.range(0.5, 1.2), r.range(0.6, 1.6), { bevel: 0.2 })); });
  k.at(TABLE.x + 24, 0, TABLE.z + 116, 0.8, () => k.firm(() => spoon(k, 17)));
}

export const KITCHEN_THINGS = [breakfast, chairs, counters, toaster, kitchenThings];
