import { rng } from '../../../core/noise.js';
import { M, TAU, pose } from './kit.js';
import { DOORS, GROUND, HIGH, PARLOUR, PERCH, WINDOWS } from './plan.js';
import { lamp } from './passage.js';
import { piano, stool } from './piano.js';
import { GREEN, IVORY, PLUM, ROSE, TEAL, YELLOW, brass, framed, leaves, pile, pot, row, shelves, wood } from './things.js';
import { cup, plate } from './kitchen.js';

// The parlour and the garden outside it.
const MUSTARD = [0.62, 0.34, 0.055], WALNUT = [0.26, 0.135, 0.065];

// ---- soft things ----

// The rug, 218 by 300, with a fringe at both ends.
export function rug(k) {
  k.at(-706, 0.6, -1700, Math.PI / 2 + 0.03, () => {
    const a = 109, b = 150; k.use(M.RUG, { tint: [1, 1, 1], size: 1, density: 2 });
    k.patch([[[-a, 0.8, b], [a, 0.8, b]], [[-a, 0.8, -b], [a, 0.8, -b]]], { uv: (i, j) => [i, j], round: () => [0, 1, 0] });
    k.use(M.CLOTH, { tint: [0.30, 0.06, 0.05], density: 4 }); for (const s of [-1, 1]) k.face([s * a, -0.6, s * b], [s * a, -0.6, -s * b], [s * a, 0.8, -s * b], [s * a, 0.8, s * b]);
    k.trim(() => { k.use(M.CLOTH, { tint: IVORY, density: 4 }); for (const s of [-1, 1]) for (let i = 0; i < 96; i++) { const x = -a + 1 + i * 2.27, l = 6 + Math.sin(i * 5.1) * 1.2, o = Math.sin(i * 2.7) * 0.8; k.face([x, 0.6, s * b], [x + 0.9, 0.6, s * b], [x + 0.6 + o, -0.4, s * (b + l)], [x + 0.2 + o, -0.4, s * (b + l)], { twoSided: true }); } });
  });
}

const seat = (k, w, tint, pillows) => {
  // Something to sit on, `w` wide: base, arms, back and cushions, on turned feet.
  const n = Math.max(1, Math.round(w / 56)), d = 74, each = (w - 26) / n, stuff = (t = tint) => k.use(M.CLOTH, { tint: t, density: 2 });
  k.firm(() => {
    stuff(tint.map((c) => c * 0.86)); k.cushion(0, 10, 2, w - 6, 18, d - 6, 0.12, 8);
    stuff(); k.within(pose(0, 14, -d / 2 + 9, 0, -0.14), () => k.cushion(0, 0, 0, w - 8, 58, 17, 0.25, 9));
    for (const s of [-1, 1]) { k.cushion(s * (w / 2 - 7), 10, 2, 15, 38, d - 4, 0.28, 9); k.within(pose(s * (w / 2 - 7), 46, 2, 0, Math.PI / 2, 0), () => k.turned([[0.01, -d / 2 + 2.6], [6, -d / 2 + 2.4], [8.4, -d / 2 + 5], [8.8, 0], [8.4, d / 2 - 5], [6, d / 2 - 2.4], [0.01, d / 2 - 2.6]], 18, { crease: 9 })); }
    for (let i = 0; i < n; i++) { const x = -(w - 26) / 2 + each * (i + 0.5); k.cushion(x, 26, 6, each - 0.6, 13, d - 22, 0.42, 9); k.within(pose(x, 36, -d / 2 + 23, 0, -0.22), () => k.cushion(0, 0, 0, each - 0.8, 32, 13, 0.55, 9)); }
  });
  wood(k, WALNUT, 0.6); for (const a of [-1, 1]) for (const b of [-1, 1]) k.at(a * (w / 2 - 9), 0, b * (d / 2 - 9) + 2, 0, () => k.turned([[1.6, 0], [2.0, 1], [3.2, 9], [3.4, 11]], 12));
  for (const [x, z, a, b, t, s] of pillows) { stuff(t); k.firm(() => k.within(pose(x, 38, z, a, b, 0.06), () => k.cushion(0, 0, 0, s, s, 9, 0.9, 9))); }
};
export const SOFA = { x: -640, z: -1882, w: 186, yaw: 0.06 };
export function sofas(k) {
  k.at(SOFA.x, 0, SOFA.z, SOFA.yaw, () => {
    seat(k, SOFA.w, MUSTARD, [[-66, -6, 0.35, -0.36, TEAL, 28], [68, -4, -0.4, -0.34, ROSE, 26], [48, -8, 0.1, -0.30, IVORY, 24]]);
    // A blanket thrown over one arm.
    k.use(M.CLOTH, { tint: [0.60, 0.56, 0.46], density: 2 }); const n = 14; k.patch(Array.from({ length: 19 }, (_, j) => { const t = j / 18, a = (t - 0.5) * 3.7, r = 10.4; return Array.from({ length: n + 1 }, (_, i) => { const u = i / n, z = -14 + u * 34 + Math.sin(t * 5 + u * 2) * 1.6, wave = Math.sin(u * 14 + t * 2) * 0.9 * Math.abs(a), low = Math.max(0, Math.abs(a) - 1.35) * 17; return [-(SOFA.w / 2 - 7) - Math.sin(Math.max(-1.57, Math.min(1.57, a))) * (r + wave * 0.4) - Math.sign(a) * Math.min(1, low / 20) * 1.6, 46 + Math.cos(Math.max(-1.57, Math.min(1.57, a))) * r - low, z]; }); }), { twoSided: true });
  });
  k.at(-468, 0, -1640, -1.75, () => seat(k, 84, [0.10, 0.22, 0.25], [[0, -4, 0.1, -0.3, MUSTARD, 24]]));
}

export function table(k) {
  // The low table: a tray, books, a cup that has gone cold, a candle.
  k.at(-690, 0, -1776, 0.05, () => {
    wood(k, WALNUT, 0.72); k.firm(() => { k.box(0, 30, 0, 104, 2.6, 52, { bevel: 0.8 }); k.box(0, 9, 0, 92, 1.8, 42, { bevel: 0.5 }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.tube([[a * 46, 30, b * 20], [a * 49, 0, b * 22.5]], 1.9, 10); });
    k.at(-28, 32.6, -4, 0.3, () => k.firm(() => pile(k, [[25, 33, 3.4], [23, 30, 2.6], [20, 26, 3]], 41))); k.at(30, 32.6, 6, 0.8, () => k.firm(() => { plate(k, 6.4, IVORY, TEAL); k.at(0, 0.8, 0, 0, () => cup(k, 4, 6.4, [0.16, 0.30, 0.34])); }));
    k.at(8, 32.6, -10, 0, () => { brass(k); k.firm(() => k.turned([[0.01, 0], [7, 0], [7.6, 0.8], [2, 1.6], [1.4, 9], [2.6, 10], [2.6, 12]], 22)); k.use(M.PAPER, { tint: [0.80, 0.74, 0.58], gloss: 0.6 }); k.turned([[2.1, 11], [2.1, 27], [1.7, 27.6], [0.01, 26.8]], 14); });
    k.at(34, 10.8, 0, 0.1, () => pile(k, [[24, 31, 1.2], [24, 31, 1.0], [22, 29, 1.4], [23, 30, 1.0]], 8));
  });
}

// ---- the fire and the shelves ----

export const HEARTH = { x: PARLOUR.min[0], z: -1770 };
export function hearth(k) {
  k.at(HEARTH.x, 0, HEARTH.z, Math.PI / 2, () => {
    const marble = (g = 0.7) => k.use(M.STONE, { tint: [0.74, 0.71, 0.65], gloss: g, density: 2 });
    k.firm(() => {
      // The breast, the opening and what is in it.
      k.use(M.PANEL, { tint: [0.085, 0.20, 0.215], gloss: 0.12, size: 200, density: 4 }); k.box(0, 0, 14, 156, HIGH, 28, { skip: 'bfut' });
      k.sheet([[-78, 0], [-37, 0], [-37, 66], [37, 66], [37, 0], [78, 0], [78, HIGH], [-78, HIGH]], [], (x, y) => [x, y, 28]);
      k.use(M.BRICK, { tint: [0.17, 0.10, 0.07], density: 3 }); k.face([-37, 0, 28], [-28, 0, 4], [-28, 66, 4], [-37, 66, 28]); k.face([-28, 0, 4], [28, 0, 4], [28, 66, 4], [-28, 66, 4]); k.face([28, 0, 4], [37, 0, 28], [37, 66, 28], [28, 66, 4]);
      marble(); for (const s of [-1, 1]) { k.box(s * 45, 0, 30, 16, 66, 5, { bevel: 0.7, skip: 'b' }); k.box(s * 45, 0, 31, 19, 8, 6, { bevel: 0.7 }); k.box(s * 45, 58, 31, 18, 8, 6, { bevel: 0.7 }); } k.box(0, 66, 30.5, 108, 15, 6, { bevel: 0.7 }); k.box(0, 81, 33, 126, 4.4, 20, { bevel: 1.4 }); k.box(0, 0, 48, 128, 2.4, 40, { bevel: 0.9 });
    });
    // Logs that have burnt down to a glow.
    k.at(0, 2.4, 17, 0, () => { k.use(M.METAL, { tint: [0.05, 0.05, 0.05], gloss: 0.3 }); for (let i = 0; i < 7; i++) k.box(-18 + i * 6, 4, 0, 1.2, 1.4, 18); for (const s of [-1, 1]) k.tube([[s * 20, 0, 9], [s * 20, 5, 9], [s * 20, 15, 10]], 1, 8); for (const [x, y, z, a, l, hot] of [[-3, 8.6, 1, 0.12, 38, 3], [4, 8.4, -5, -0.2, 36, 0], [0, 13.6, -2, 0.42, 34, 5]]) k.within(pose(x, y, z, a), () => { k.use(M.WOOD, { tint: [0.055, 0.035, 0.025], density: 3 }); k.within(pose(0, 0, 0, 0, 0, Math.PI / 2), () => k.turned([[0.01, -l / 2], [2.8, -l / 2], [3.3, 0], [2.9, l / 2], [0.01, l / 2]], 11)); if (hot) { k.use(M.GLOW, { tint: [1.0, 0.24, 0.035], size: hot }); k.box(0, -3.1, 0.6, l * 0.7, 0.8, 2.4, { bevel: 0.3 }); } }); k.use(M.GLOW, { tint: [1.0, 0.22, 0.03], size: 5 }); const r = rng(4); for (let i = 0; i < 26; i++) k.box(r.range(-19, 19), 0.2, r.range(-8, 9), r.range(1, 3.2), r.range(0.6, 1.8), r.range(1, 3), { bevel: 0.4 }); });
    k.lamp(0, 14, 24, 8, [1.0, 0.34, 0.08], 1500);
    // On the mantelpiece.
    k.at(0, 85.4, 33, 0, () => {
      for (const x of [-52, 52]) k.at(x, 0, 0, 0, () => k.firm(() => { brass(k); k.turned([[0.01, 0], [5, 0], [5.4, 1], [1.4, 3], [1.8, 8], [1, 10], [1.4, 18], [2.8, 19.6], [2.8, 21]], 18); k.use(M.PAPER, { tint: [0.80, 0.74, 0.58], gloss: 0.6 }); k.turned([[1.6, 20], [1.6, 36], [0.01, 36]], 12); }));
      k.at(-28, 0, 0, 0, () => { k.use(M.GLOSS, { tint: PLUM, gloss: 0.9 }); k.turned([[0.01, 0], [4, 0], [7, 8], [6, 15], [2.4, 19], [3.2, 23], [2.7, 23]], 24, { crease: 1.0 }); }); k.at(26, 0, 0, -0.2, () => { k.use(M.GLOSS, { tint: GREEN, gloss: 0.9 }); k.turned([[0.01, 0], [3.4, 0], [4.4, 1], [3, 10], [5.4, 18], [5.0, 18]], 22, { crease: 1.0 }); leaves(k, 12, 9, { long: 16, wide: 3, rise: 1.4, droop: 1.0, from: 17, tint: [0.26, 0.30, 0.16] }); }); k.at(4, 0, 2, 0.1, () => k.within(pose(0, 13, 0, 0, -0.12), () => framed(k, 17, 17, 12, { wide: 2.6, mat: 1.6 })));
    });
    k.at(0, 158, 28.4, 0, () => k.firm(() => framed(k, 78, 78, 2, { metal: true, wide: 8, mat: 0 })));
  });
  // Shelves to the ceiling on both sides of it.
  for (const [z, w, s] of [[-1588, 196, 100], [-1950, 184, 200]]) k.at(PARLOUR.min[0] + 14.5, 0, z, Math.PI / 2, () => shelves(k, w, 214, 26, [50, 82, 112, 142, 172], { posts: 2, tint: [0.78, 0.76, 0.69], fill: (a, b, h, d, i, j) => {
    const r = rng(s + i * 7 + j * 3), pick = (i * 5 + j * 3 + s / 100) % 9;
    if (!j) { k.firm(() => { k.use(M.PAINT, { tint: [0.78, 0.76, 0.69], gloss: 0.45, density: 3 }); k.box((a + b) / 2, 0.2, d / 2 - 1, b - a - 1, h - 1, 1.6, { bevel: 0.4 }); }); brass(k); k.ball(b - 6, h * 0.6, d / 2 + 0.9, 1.3, 10); return; }
    if (pick === 4) { k.at((a + b) / 2, 0, 0, 0, () => { k.use(M.GLOSS, { tint: r.pick([TEAL, ROSE, YELLOW]), gloss: 0.9 }); k.turned([[0.01, 0], [5, 0], [8, 7], [7, 14], [3, 18], [3.8, 21], [3.2, 21]], 22, { crease: 1.0 }); }); row(k, a + 0.4, (a + b) / 2 - 10, Math.min(h, 25), d, s + i + j); row(k, (a + b) / 2 + 11, b - 0.6, Math.min(h, 25), d, s + i + j + 50); return; }
    if (pick === 7) { k.at(a + 16, 0, 0, 0.1, () => pile(k, [[18, 23, 3], [17, 22, 4], [15, 20, 2.6], [14, 18, 3]], s + j)); row(k, a + 32, b - 1, Math.min(h, 26), d, s * 3 + j); return; }
    row(k, a + 0.4, b - 1, Math.min(h, 27), d, s + i * 31 + j * 11);
  } }));
}

// ---- windows ----

// A curtain drawn aside, hanging from y in folds. `side` says which way it is gathered.
function curtain(k, w, high, side, tint, puff = 0) {
  const n = 56, S = 12; k.use(M.CLOTH, { tint, density: 2 });
  k.patch(Array.from({ length: S + 1 }, (_, j) => { const t = 1 - j / S, tie = Math.exp(-(((t - 0.62) / 0.16) ** 2)), wide = w * (1 - 0.52 * tie + 0.10 * Math.max(0, t - 0.7)); return Array.from({ length: n + 1 }, (_, i) => { const u = i / n, a = u * TAU * 7.5, deep = (2.6 + 1.6 * t) * (1 - 0.35 * tie); return [side * (u * wide - w * 0.5 + (w - wide) * 0.06), high * (1 - t) - 0.2, Math.sin(a + Math.sin(u * 9) * 0.8) * deep + puff * Math.sin(t * 2.6) * (1 - u) * 26 + 5]; }); }), { twoSided: true });
  k.trim(() => { brass(k); k.tube(Array.from({ length: 12 }, (_, i) => { const a = (i / 11) * Math.PI; return [side * (-w * 0.5 + Math.sin(a) * 1 + (i / 11) * w * 0.52), high * 0.38, 5 + Math.sin(a) * 7]; }), 0.7, 6); });
}
export function drapes(k) {
  const z = PARLOUR.min[2], top = 224;
  for (const [x, w, h] of [...WINDOWS.filter((q) => q.room === 'parlour').map((q) => [q.at[0], q.w, 1]), [DOORS.garden.x, DOORS.garden.w, 2]]) k.at(x, 0, z, 0, () => {
    k.firm(() => { brass(k, 0.8); k.tube([[-w / 2 - 40, top + 2, 8], [w / 2 + 40, top + 2, 8]], 1.8, 12); for (const s of [-1, 1]) { k.ball(s * (w / 2 + 42), top + 2, 8, 3.6, 16); } });
    for (const s of [-1, 1]) { k.at(s * (w / 2 + 18), 0, 0, 0, () => curtain(k, 42, top, -s, [0.40, 0.085, 0.065], 0)); k.trim(() => { brass(k); for (let i = 0; i < 9; i++) k.at(s * (w / 2 + 18) - 20 + i * 5, top + 2, 8, 0, () => k.within(pose(0, 0, 0, Math.PI / 2, Math.PI / 2, 0), () => k.tube(Array.from({ length: 10 }, (_, q) => { const a = (q / 10) * TAU; return [Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7]; }), 0.35, 5, { closed: true }))); }); }
    // The leaves of the door are folded back outside.
    if (h === 2) for (const s of [-1, 1]) k.within(pose(s * (w / 2 + 2), 0, -17, s * 1.32), () => { k.use(M.PAINT, { tint: [0.82, 0.80, 0.74], gloss: 0.5, density: 3 }); const l = w / 2 - 2, H = DOORS.garden.h - 2; k.firm(() => { for (const [a, y, p, q] of [[4, 0, 8, H], [l - 4, 0, 8, H], [l / 2, 0, l, 36], [l / 2, H - 9, l, 9]]) k.box(s * a, y, 0, p, q, 3.2, { bevel: 0.5 }); }); for (let i = 1; i < 5; i++) k.box(s * l / 2, 36 + ((H - 45) * i) / 5, 0, l - 14, 1.6, 2.2); k.box(s * l / 2, 36, 0, 1.6, H - 45, 2.2); });
  });
}

export function parlourThings(k) {
  k.at(-452, 0, -1990, 0, () => { wood(k, WALNUT, 0.7); k.firm(() => { k.turned([[12, 0], [12, 1.4], [2.4, 3.4], [2, 40], [13, 42], [15, 43], [15, 45], [0.01, 45]], 24); }); k.at(0, 45, 0, 0, () => lamp(k, 46, { base: [0.46, 0.13, 0.07], r: 15 })); });
  // A plant that has been here longer than the people.
  k.at(-1130, 0, -2000, 0, () => { pot(k, 21, 32, [0.60, 0.57, 0.50]); k.at(0, 26, 0, 0, () => k.firm(() => leaves(k, 34, 3, { long: 92, wide: 21, rise: 1.75, droop: 1.15, tint: [0.055, 0.17, 0.045] }))); });
  k.at(-430, 0, -1490, 0, () => { pot(k, 15, 24, [0.12, 0.25, 0.28], 0.8); k.at(0, 20, 0, 0, () => k.firm(() => leaves(k, 30, 14, { long: 78, wide: 9, rise: 2.1, droop: 1.0, spread: 0.7, tint: [0.10, 0.22, 0.05] }))); });
  // Wool for the cat.
  for (const [x, z, r, t] of [[-812, -1716, 6.4, ROSE], [-836, -1742, 5, TEAL]]) k.at(x, r + 1.2, z, 0, () => { k.use(M.RUG, { tint: t, density: 2 }); k.firm(() => k.ball(0, 0, 0, r, 18)); k.trim(() => { k.use(M.CLOTH, { tint: t.map((c) => c * 1.15), density: 3 }); for (let i = 0; i < 9; i++) k.within(pose(0, 0, 0, i * 1.9, i * 0.9, 0), () => k.tube(Array.from({ length: 18 }, (_, q) => { const a = (q / 18) * TAU, o = ((i % 3) - 1) * r * 0.42; return [Math.cos(a) * Math.sqrt(r * r - o * o) * 1.01, o, Math.sin(a) * Math.sqrt(r * r - o * o) * 1.01]; }), 0.42, 5, { closed: true })); }); });
  // Pictures.
  for (const [x, y, n, w] of [[-790, 158, 0, 58], [-884, 146, 3, 40], [-884, 196, 6, 36], [-1010, 158, 5, 64]]) k.at(x, y, PARLOUR.max[2] - 0.4, Math.PI, () => framed(k, w, w, n, { metal: w > 60, wide: 5, mat: 6 }));
  k.at(PARLOUR.max[0] - 0.4, 156, -1760, -Math.PI / 2, () => framed(k, 70, 70, 7, { wide: 6, mat: 8 }));
  chandelier(k);
}
function chandelier(k) {
  k.at(-676, HIGH, -1712, 0, () => {
    brass(k, 0.85); k.turned([[0.01, -4], [8, -3], [9, 0]], 20); for (let i = 0; i < 9; i++) k.within(pose(0, -8 - i * 5, 0, (i % 2) * Math.PI / 2, 0, 0), () => k.tube(Array.from({ length: 10 }, (_, q) => { const a = (q / 10) * TAU; return [Math.cos(a) * 1.5, Math.sin(a) * 3.1, 0]; }), 0.45, 5, { closed: true }));
    k.firm(() => { k.turned([[0.01, -74], [1.6, -73], [3.8, -70], [2, -66], [5, -61], [2.4, -56], [1.6, -50], [0.01, -49]], 20, { crease: 1.0 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c = Math.cos(a), s = Math.sin(a); k.tube([[c * 3, -61, s * 3], [c * 13, -70, s * 13], [c * 25, -66, s * 25], [c * 29, -56, s * 29]], 0.9, 8); k.at(c * 29, -56, s * 29, 0, () => { k.turned([[0.01, 0], [4.4, 0.6], [4.6, 1.4], [1.7, 1.6], [1.7, 3]], 14); }); } });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.at(Math.cos(a) * 29, -53, Math.sin(a) * 29, 0, () => { k.use(M.PAPER, { tint: [0.80, 0.74, 0.58], gloss: 0.5 }); k.turned([[1.4, 0], [1.4, 9], [0.01, 9]], 10); k.use(M.GLOW, { tint: [1.0, 0.70, 0.36], size: 25 }); k.at(0, 9, 0, 0, () => k.turned([[0.01, 0], [1.5, 1.6], [1.7, 3], [0.9, 5.4], [0.01, 7]], 10, { crease: 9 })); }); }
    k.lamp(0, -46, 0, 24, [1.0, 0.68, 0.38], 1800);
  });
}

export const PARLOUR_THINGS = [rug, sofas, table, hearth, drapes, parlourThings, piano, stool];

// ---- outside ----

export function terrace(k) {
  const z = PARLOUR.min[2], r = rng(21);
  k.firm(() => {
    // The lawn, as far as the hedge.
    k.use(M.RUG, { tint: [0.085, 0.150, 0.026], density: 12 }); k.face([-2700, GROUND - 1, z - 330], [1300, GROUND - 1, z - 330], [1300, GROUND - 1, z - 1500], [-2700, GROUND - 1, z - 1500]);
    k.use(M.STONE, { tint: [0.46, 0.43, 0.37], density: 5 }); k.box(-900, GROUND - 6, z - 333, 1220, 8, 12, { bevel: 1.2 });
  });
  // Pots of lavender and geraniums along the edge.
  for (const [x, zz, R, h, kind] of [[-1010, -60, 17, 26, 0], [-770, -62, 17, 26, 1], [-1040, -150, 21, 24, 1], [-742, -156, 20, 28, 0], [-1056, -270, 18, 24, 0], [-700, -286, 22, 26, 1], [-1160, -210, 24, 30, 1], [-610, -200, 24, 30, 0]]) k.at(x, GROUND, z + zz, r() * 6, () => {
    pot(k, R, h); k.at(0, h - 3, 0, 0, () => { k.firm(() => leaves(k, kind ? 34 : 44, 60 + Math.round(R + zz), kind ? { long: R * 1.35, wide: R * 0.42, rise: 1.25, droop: 0.9, tint: [0.13, 0.28, 0.07] } : { long: R * 1.7, wide: 1.8, rise: 1.7, droop: 0.65, spread: 0.6, tint: [0.24, 0.30, 0.20] })); k.trim(() => { for (let i = 0; i < 20; i++) { const a = i * 2.4, o = R * (0.25 + 0.75 * Math.sqrt(i / 20)), y = kind ? R * (0.95 - 0.02 * i) + r.range(-2, 3) : R * 1.35 - o * 0.35 + r.range(-3, 3); if (kind) { k.use(M.PAPER, { tint: i % 4 ? [0.80, 0.07, 0.06] : [0.84, 0.24, 0.20], gloss: 0.3, density: 4 }); for (let j = 0; j < 5; j++) k.ball(Math.cos(a) * o + Math.cos(j * 1.26) * 1.9, y + Math.sin(j * 2.1), Math.sin(a) * o + Math.sin(j * 1.26) * 1.9, 1.9, 6, { squash: 0.7 }); } else { k.use(M.PAPER, { tint: [0.30, 0.20, 0.58], density: 4 }); k.tube([[Math.cos(a) * o, y - 5, Math.sin(a) * o], [Math.cos(a) * o * 1.08, y + 5, Math.sin(a) * o * 1.08]], (t) => 1.3 - 0.8 * Math.abs(t - 0.35), 6); } } }); });
  });
  // A watering can somebody left out.
  k.at(-950, GROUND, z - 196, 0.7, () => k.firm(() => { k.use(M.METAL, { tint: [0.44, 0.52, 0.50], gloss: 0.45 }); k.turned([[0.01, 0.4], [11, 0], [11.4, 0.8], [10.6, 1.6], [10.6, 20], [11.2, 21]], 28, { crease: 1.0 }); k.tube([[9, 4, 0], [18, 10, 0], [27, 24, 0]], (t) => 2.6 - 1.2 * t, 10); k.within(pose(28, 25, 0, 0, 0, -0.86), () => k.turned([[1.2, -1], [4.6, 4], [0.01, 4.6]], 16)); k.tube([[-10, 5, 0], [-18, 10, 0], [-17, 20, 0], [-10, 19, 0]], 1.0, 8); k.tube([[-7, 21, 0], [-5, 30, 0], [5, 30, 0], [8, 21, 0]], 1.0, 8); }));
  // The bird table by the finish, with a roof of slates and something to eat.
  k.at(PERCH.x, GROUND, PERCH.z, 0.12, () => k.firm(() => {
    wood(k, [0.40, 0.25, 0.13], 0.15); k.box(0, 0, 0, 5.4, 92, 5.4, { bevel: 0.6 }); for (const a of [0, 1, 2, 3]) k.within(pose(0, 0, 0, (a * Math.PI) / 2), () => k.tube([[0, 26, 0], [22, 1, 0]], 1.9, 6)); for (const a of [0, 1]) k.within(pose(0, 78, 0, (a * Math.PI) / 2), () => { k.tube([[0, -4, 0], [17, 12, 0]], 1.5, 6); k.tube([[0, -4, 0], [-17, 12, 0]], 1.5, 6); });
    k.box(0, 91, 0, 62, 3, 48, { bevel: 0.6 }); for (const s of [-1, 1]) { k.box(0, 94, s * 23, 62, 4, 2, { bevel: 0.4 }); k.box(s * 30, 94, 0, 2, 4, 44, { bevel: 0.4 }); } for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * 27, 94, b * 19, 3, 34, 3, { bevel: 0.4, skip: 'tu' });
    for (const s of [-1, 1]) k.within(pose(0, 142, 0, 0, s * 0.72, 0), () => { k.box(0, -1.4, s * 21, 74, 1.4, 44, { bevel: 0.3 }); k.use(M.STONE, { tint: [0.20, 0.24, 0.29], gloss: 0.35, density: 2 }); for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) k.box(-33 + i * 8.3 + (j % 2) * 2, 0.4 + j * 0.02, s * (39 - j * 8.6), 7.8, 0.8, 10, { bevel: 0.25, skip: 'u' }); wood(k, [0.40, 0.25, 0.13], 0.15); });
    // A pole on the ridge, with a swallow that turns in the wind and the end of the fairy lights.
    k.at(0, 142, 0, 0.5, () => { k.use(M.METAL, { tint: [0.10, 0.10, 0.11], gloss: 0.4, density: 2 }); k.tube([[0, -4, 0], [0, 34, 0]], 0.9, 8); k.ball(0, 35, 0, 1.6, 12); k.box(0, 24, 0, 26, 0.7, 0.7); k.sheet([[-13, 21], [-9, 24.6], [-13, 28], [-6, 25.6], [2, 25.8], [9, 33], [6, 25.4], [13, 24.6], [6, 23.6], [2, 23.4], [-6, 23.6]], [], (x, y) => [x, y, 0.3]); k.sheet([[-13, 21], [-9, 24.6], [-13, 28], [-6, 25.6], [2, 25.8], [9, 33], [6, 25.4], [13, 24.6], [6, 23.6], [2, 23.4], [-6, 23.6]], [], (x, y) => [x, y, -0.3], { flip: true }); });
    k.use(M.RUG, { tint: [0.52, 0.36, 0.16], density: 3 }); const q = rng(3); for (let i = 0; i < 46; i++) k.ball(q.range(-25, 25), 94.6, q.range(-18, 18), q.range(0.7, 1.3), 6, { squash: 0.7 }); 
  }));
}
// What closes the garden off: hedges cut square, and behind them the painted trees.
export function hedges(k) {
  const z = PARLOUR.min[2] - 1500; k.use(M.RUG, { tint: [0.045, 0.105, 0.022], density: 14 });
  const n = 60, line = (a, b, h, deep) => k.patch([[0, 0], [1, 0], [1, deep]].map(([y, o], j) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = Math.sin(i * 1.7) * 7 + Math.sin(i * 0.61) * 9; return [a[0] + (b[0] - a[0]) * t, GROUND + y * (h + w * 0.8), a[1] + (b[1] - a[1]) * t - o + (j < 2 ? w : 0)]; })));
  line([-2700, z], [1300, z], 150, 90);
}

export const GARDEN_THINGS = [terrace, hedges];
