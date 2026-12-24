import { rng } from '../../../../core/noise.js';
import { M, TAU, V, pose, rect } from '../kit.js';
import { cup, plate, teapot } from '../kitchen.js';
import { BLUE, GREEN, IVORY, RED, TEAL, YELLOW, book, brass, wood } from '../things.js';
import { BELLS, BRIDGE, HUT, LAWN, LOG, PICNIC, RING, SPRINKLER, STOOLS, WATER, landAt } from './plan.js';

// What people have left in the garden, and the few things that grow in the shape of furniture. Built with the same kit as
// the house. The light out here is worked out as you look, so these need no place in the light picture.
const SILVER = [0.44, 0.40, 0.34], WARM = [0.52, 0.35, 0.19], STAIN = [0.20, 0.30, 0.27];
const plank = (k, tint, i, gloss = 0.12) => wood(k, tint.map((c, j) => c * (0.82 + 0.34 * (((i * 7.31 + j * 0.02) % 1 + 1) % 1))), gloss, (i * 0.377) % 1);
const metal = (k, tint, gloss = 0.5) => k.use(M.METAL, { tint, gloss, density: 3 });
const rope = (k, points, r = 0.9) => { k.use(M.CLOTH, { tint: [0.56, 0.44, 0.26], density: 3 }); k.tube(points, r, 7); };
const sag = (a, b, deep, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * deep * t * (1 - t), a[2] + (b[2] - a[2]) * t]; });

// ---- the hollow log ----

export function log(k) {
  const [x0, z0] = LOG.from, [x1, z1] = LOG.to, long = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(x1 - x0), -(z1 - z0)), n = 34, S = 14;
  // Along -z from its near end. The rim is torn, and the inside is worn smooth in long flutes.
  const ring = (r, t, end, deep) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, torn = end * (4 * Math.sin(a * 3 + end * 2) + 2.4 * Math.sin(a * 7 + 1)), q = r * (1 + deep * (0.05 * Math.sin(a * 9 + t * 5) + 0.035 * Math.sin(a * 4 - t * 7 + 2)) + 0.05 * Math.sin(t * 6 + a)); return [Math.cos(a) * q, Math.sin(a) * q * 0.96, -t * long + torn]; });
  k.at(x0, LOG.y, z0, yaw, () => {
    const rows = (r, deep) => Array.from({ length: S + 1 }, (_, j) => { const t = j / S; return ring(r, t, j === 0 ? 1 : j === S ? -1 : 0, deep); });
    k.ghost(() => k.skin(rows(LOG.r, 1).map((r) => [...r].reverse()), { crease: 9 }));
    k.firm(() => { k.use(M.WOOD, { tint: [0.40, 0.25, 0.13], gloss: 0.05, density: 4 }); k.skin(rows(LOG.hole, 1), { crease: 9 }); });
    // The broken ends, with the rings of its years.
    for (const [t, end] of [[0, 1], [1, -1]]) { k.use(M.WOOD, { tint: [0.56, 0.40, 0.23], gloss: 0.05, density: 4 }); const a = ring(LOG.r, t, end, 1), b = ring(LOG.hole, t, end, 1); k.skin(end > 0 ? [b, a] : [a, b], { crease: 9 }); }
  });
}

// ---- the tree house ----

const BOARD = 9;
// A wall of upright boards of uneven length with one opening. x runs along it, and it faces +z.
function wall(k, wide, high, hole, seed, gable = 0) {
  const r = rng(seed), n = Math.round(wide / BOARD), w = wide / n, [hx, hy, hw, hh] = hole;
  for (let i = 0; i < n; i++) {
    const x = -wide / 2 + (i + 0.5) * w, top = high + gable * (1 - Math.abs(x) / (wide / 2)) + r.range(-0.8, 0.8), thick = 2.6 + r() * 0.8, cut = Math.abs(x - hx) < hw / 2 + w * 0.3;
    plank(k, WARM, i + seed);
    const piece = (y0, y1) => { if (y1 - y0 > 1) k.box(x, y0, 0, w - 0.5, y1 - y0, thick, { bevel: 0.35, grain: 'y' }); };
    if (cut) { piece(0, hy); piece(hy + hh, top); } else piece(0, top);
  }
  // A frame round the opening, painted once.
  k.use(M.WOOD, { tint: STAIN, gloss: 0.25, density: 3 });
  for (const s of [-1, 1]) k.box(hx + s * (hw / 2 + 1.6), hy - 3, 0.6, 4, hh + 6, 5.4, { bevel: 0.5, grain: 'y' });
  k.box(hx, hy + hh, 0.6, hw + 10, 4.4, 5.6, { bevel: 0.5 }); k.box(hx, hy - 4.4, 1.6, hw + 12, 4.4, 8, { bevel: 0.5 });
}
export function hut(k) {
  const { x, y, z, w, h, d } = HUT, eaves = h - 26;
  // Its front looks the way you come from, so you fly in through one end and out through the other.
  k.at(x, y, z, Math.PI / 2 + HUT.yaw, () => {
    k.firm(() => {
      for (let i = 0; i < 16; i++) { plank(k, SILVER, i + 3); k.box(-w / 2 - 14 + (i + 0.5) * ((w + 28) / 16), -4, 0, (w + 28) / 16 - 0.6, 3.6, d + 58, { bevel: 0.4, grain: 'z' }); }
      for (const s of [-1, 1]) { plank(k, WARM, s + 9); k.box(0, -12, s * (d / 2 + 12), w + 24, 8, 6, { bevel: 0.6 }); k.box(s * (w / 2 - 6), -19, 0, 7, 8, d + 40, { bevel: 0.6 }); }
      for (const s of [-1, 1]) k.at(0, 0, (s * d) / 2, s > 0 ? 0 : Math.PI, () => wall(k, w, eaves, [0, 14, 62, 62], 5 + s, 26));
      for (const s of [-1, 1]) k.at((s * w) / 2, 0, 0, (s * Math.PI) / 2, () => wall(k, d, eaves, [s * 8, 26, 34, 28], 20 + s));
      // Two slopes of shingles that nobody measured.
      const r = rng(8), run = w / 2 + 14, up = 30, slope = Math.hypot(run, up + 4), tilt = Math.atan2(up + 4, run);
      for (const s of [-1, 1]) k.within(pose(0, h + 5, 0, 0, 0, s * -tilt), () => { plank(k, WARM, 2); k.box((s * slope) / 2, -2.4, 0, slope, 2.2, d + 30, { bevel: 0.4 }); for (let row = 0; row < 7; row++) for (let i = 0; i < 12; i++) { plank(k, [0.36, 0.33, 0.28], row * 12 + i + s); k.box(s * (slope - (row + 0.5) * (slope / 7)), -0.4 + row * 0.05, -d / 2 - 15 + (i + 0.5 + (row % 2) * 0.4) * ((d + 26) / 12), slope / 7 + 3 + r() * 1.6, 1.3, (d + 26) / 12 - 0.6, { bevel: 0.3, grain: 'x' }); } });
      wood(k, WARM, 0.15, 0.3); k.box(0, h + 3, 0, 5, 4, d + 34, { bevel: 0.6 });
      // Braces down to the limb it sits on.
      for (const a of [-1, 1]) for (const b of [-1, 1]) { wood(k, SILVER, 0.1, a * 0.2 + 0.5); k.tube([[a * (w / 2 - 6), -14, b * (d / 2 - 4)], [a * 12, -52, b * 14]], 3.2, 8); }
    });
    // The rail along the deck, the ladder, a lamp and a flag.
    k.firm(() => { for (const s of [-1, 1]) { rope(k, sag([s * (w / 2 + 11), 26, d / 2 + 26], [s * (w / 2 + 11), 26, -d / 2 - 26], 4), 1); for (let i = 0; i < 5; i++) { wood(k, SILVER, 0.1, i * 0.17); k.tube([[s * (w / 2 + 11), -3, d / 2 + 26 - i * ((d + 52) / 4)], [s * (w / 2 + 11), 29, d / 2 + 26 - i * ((d + 52) / 4)]], 1.7, 8); } } });
    k.trim(() => {
      const lx = w / 2 + 16, lz = d / 2 - 6; rope(k, [[lx, 26, lz], [lx, -120, lz], [lx + 3, -330, lz + 2]], 0.9); rope(k, [[lx, 26, lz - 22], [lx, -120, lz - 22], [lx + 3, -330, lz - 20]], 0.9);
      for (let i = 0; i < 20; i++) { plank(k, SILVER, i); k.box(lx, 14 - i * 17, lz - 11, 2, 2, 27, { bevel: 0.4 }); }
      wood(k, SILVER, 0.1); k.tube([[0, h + 6, -d / 2 - 12], [0, h + 62, -d / 2 - 12]], 1.2, 8); k.use(M.CLOTH, { tint: RED, density: 3 });
      k.patch(Array.from({ length: 5 }, (_, j) => Array.from({ length: 12 }, (_, i) => { const u = i / 11; return [Math.sin(u * 7) * 2.4 * u, h + 60 - j * 6 * (1 - u * 0.75), -d / 2 - 12 - u * 40]; })).reverse(), { twoSided: true });
      brass(k, 0.7); k.at(0, eaves + 14, d / 2 + 12, 0, () => { k.tube([[0, 4, -10], [0, 4, 0], [0, 0, 0]], 0.5, 6); k.turned([[4, -12], [4.4, -11], [4.4, -1.6], [2, 0.4], [0.01, 0.8]], 10); k.use(M.GLOW, { tint: [1.0, 0.62, 0.26], size: 9 }); k.turned([[0.01, -10.8], [3.0, -10.6], [3.0, -2.4], [0.01, -2.2]], 10); });
      // What the club keeps in there.
      k.at(-w / 2 + 18, 0, -8, 0.3, () => { book(k, 22, 28, 4, { seed: 0.3 }); k.at(1, 4, 1, 0.5, () => book(k, 18, 24, 3, { seed: 0.8 })); }); k.at(w / 2 - 17, 0, 14, 0, () => { k.use(M.GLOSS, { tint: RED, gloss: 0.8 }); k.ball(0, 9, 0, 9, 18); });
    });
  });
}

// ---- the bridge over the brook ----

export function bridge(k) {
  const { x, z, long, wide, rise, yaw } = BRIDGE, n = 26, arch = (t) => LAWN - 2 + rise * Math.sin(Math.PI * t) ** 0.9;
  k.at(x, 0, z, yaw, () => k.firm(() => {
    const at = (i) => { const t = i / n; return [(t - 0.5) * long, arch(t)]; };
    for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); plank(k, SILVER, i); k.within(pose((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])), () => k.box(0, 0, 0, long / n - 0.7, 3, wide, { bevel: 0.4, grain: 'z' })); }
    for (const s of [-1, 1]) {
      wood(k, WARM, 0.12, 0.2); k.tube(Array.from({ length: 15 }, (_, i) => { const [px, py] = at((i / 14) * n); return [px, py - 5, s * (wide / 2 - 5)]; }), 4, 8);
      k.tube(Array.from({ length: 15 }, (_, i) => { const [px, py] = at((i / 14) * n); return [px, py + 34, s * (wide / 2 - 3)]; }), 2.2, 8);
      for (let i = 1; i < 12; i++) { const [px, py] = at((i / 12) * n); wood(k, SILVER, 0.1, i * 0.21); k.tube([[px, py, s * (wide / 2 - 3)], [px, py + 34, s * (wide / 2 - 3)]], 1.5, 7); }
    }
  }));
}

// ---- toadstools ----

function toadstool(k, x, z, high, r, seed) {
  const q = rng(seed), y = landAt(x, z) - 2, lean = q.range(-0.09, 0.09);
  k.within(pose(x, y, z, q() * TAU, lean, 0), () => {
    k.use(M.PAPER, { tint: [0.80, 0.74, 0.62], gloss: 0.15, density: 3 }); k.turned([[r * 0.34, 0], [r * 0.40, high * 0.10], [r * 0.27, high * 0.30], [r * 0.22, high * 0.62], [r * 0.24, high * 0.9]], 18, { crease: 9 });
    // The torn skirt, the pale gills and the cap, red with what is left of its veil.
    k.turned([[r * 0.24, high * 0.70], [r * 0.46, high * 0.58], [r * 0.45, high * 0.56], [r * 0.22, high * 0.66]], 20);
    k.use(M.PAPER, { tint: [0.84, 0.78, 0.66], size: 1, density: 3 }); k.turned([[r * 0.98, high * 0.80], [r * 0.5, high * 0.84], [r * 0.2, high * 0.88]], 26, { inward: false });
    const cap = [[r * 0.98, high * 0.79], [r * 1.03, high * 0.83], [r * 0.99, high * 0.93], [r * 0.82, high * 1.06], [r * 0.52, high * 1.15], [r * 0.22, high * 1.19], [0.01, high * 1.2]];
    k.firm(() => { k.use(M.GLOSS, { tint: [0.60, 0.045, 0.022], gloss: 0.72, density: 2 }); k.turned(cap, 34, { crease: 9 }); });
    k.trim(() => { k.use(M.PAPER, { tint: [0.86, 0.82, 0.72], density: 3 }); for (let i = 0; i < 34; i++) { const a = i * 2.4 + q(), t = Math.sqrt((i + 0.5) / 34), out = r * t * 0.96, up = high * (1.2 - 0.30 * t ** 2.6 - 0.015), s = r * q.range(0.05, 0.125) * (1.1 - 0.4 * t); k.at(Math.cos(a) * out, up, Math.sin(a) * out, a, () => { k.cushion(0, -s * 0.4, 0, s * 2, s * 1.1, s * 1.6, 0.7, 3); }); } });
  });
}
export function stools(k) { [...STOOLS, ...RING].forEach(([x, z, high, r], i) => toadstool(k, x, z, high / 1.2, r, i + 40)); }

// ---- the border ----

// A tall bellflower that leans over the way with one great bell on it, and smaller ones up its stem.
// `mouth` is where you pass under it.
export const mouth = (i) => { const [x, z, side] = BELLS[i]; return [x, landAt(x, z) + 58 + (i % 2) * 3, z, side]; };
export function bells(k) {
  BELLS.forEach(([x, z, side], i) => {
    const y = landAt(x, z), top = mouth(i)[1] + 17, foot = side * 44, tint = [[0.26, 0.16, 0.62], [0.50, 0.20, 0.58], [0.20, 0.28, 0.70]][i % 3];
    const bell = (r, lit) => { k.use(M.PAPER, { tint, gloss: 0.12, density: 3 }); const n = 30, ring = (q, h, wave) => Array.from({ length: n }, (_, j) => { const a = (j / n) * TAU, f = 1 + wave * Math.cos(a * 5); return [Math.cos(a) * q * f, h - wave * r * 0.7 * Math.cos(a * 5), Math.sin(a) * q * f]; }); const rows = [ring(r * 1.34, -r * 0.92, 0.16), ring(r * 1.02, -r * 0.74, 0.08), ring(r * 0.86, -r * 0.40, 0.02), ring(r * 0.80, -r * 0.1, 0), ring(r * 0.78, r * 0.42, 0), ring(r * 0.58, r * 0.82, 0), ring(r * 0.12, r * 1.02, 0)]; k.skin(rows, { crease: 9 }); k.skin(rows.map((q) => q.map((p) => [p[0] * 0.97, p[1], p[2] * 0.97])), { crease: 9, inward: true }); if (lit) { k.use(M.PAPER, { tint: [0.90, 0.78, 0.32], density: 3 }); k.tube([[0, r * 0.6, 0], [0, -r * 0.7, 0]], r * 0.07, 6); k.ball(0, -r * 0.75, 0, r * 0.14, 8); } };
    k.at(x, 0, z, 0, () => {
      k.use(M.LEAF, { tint: [0.13, 0.27, 0.07], density: 4 });
      const stem = [[0, y - 3, foot], [0, y + 40, foot * 1.02], [0, y + 78, foot * 0.92], [0, top + 24, foot * 0.6], [0, top + 30, foot * 0.26], [0, top + 18, 0], [0, top + 8, 0]]; k.tube(stem, (t) => 2.1 - 1.2 * t, 8);
      // Loose, so that you fly through and it rings.
      k.at(0, top, 0, 0, () => bell(8.5, true));
      k.trim(() => { for (let j = 0; j < 6; j++) { const t = 0.30 + j * 0.10, a = j * 2.4, py = y + (top + 20 - y) * t; k.within(pose(Math.sin(a) * 6, py, foot * (1.02 - 0.1 * t) + Math.cos(a) * 6, a, 0.5, 0), () => bell(4.6 - j * 0.3, false)); } for (let j = 0; j < 9; j++) { const a = j * 2.4, l = 26 - j * 1.4; k.use(M.LEAF, { tint: [0.14, 0.29, 0.08], density: 4 }); const c = Math.cos(a), s = Math.sin(a), py = y + 2 + j * 6; k.patch(Array.from({ length: 6 }, (_, q) => { const t = q / 5, wd = 5 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)) ** 0.8; return [-1, 0, 1].map((o) => [c * l * t - s * o * wd, py + 12 * t - 15 * t * t + Math.abs(o) * 0.8, foot + s * l * t + c * o * wd]); }), { twoSided: true }); } });
    });
  });
}

export function sprinkler(k) {
  const { x, z } = SPRINKLER, y = landAt(x, z);
  k.at(x, y, z, 0.4, () => k.firm(() => { metal(k, [0.72, 0.55, 0.26], 0.7); k.turned([[0.01, 0], [13, 0], [14, 1.4], [6, 3.4], [2.6, 5], [2.2, 14], [3.4, 15], [3.4, 18], [0.01, 19]], 24); for (const a of [0, 1, 2]) k.within(pose(0, 16.5, 0, (a / 3) * TAU), () => k.tube([[0, 0, 0], [9, 1, 0], [12, 4, 3]], 1.1, 8)); }));
  // The hose lies in the grass where somebody dropped it.
  const hose = Array.from({ length: 40 }, (_, i) => { const t = i / 39, px = x - 14 - t * 190 + Math.sin(t * 9) * 26, pz = z + 40 * Math.sin(t * 6) + t * 60; return [px, landAt(px, pz) + 1.6, pz]; });
  k.use(M.GLOSS, { tint: [0.055, 0.22, 0.11], gloss: 0.6, density: 4 }); k.tube(hose, 2.1, 8);
}

// ---- the picnic ----

export function picnic(k) {
  const y = landAt(PICNIC.x, PICNIC.z) + 0.6, r = rng(77);
  k.at(PICNIC.x, y, PICNIC.z, PICNIC.yaw, () => {
    k.firm(() => { k.use(M.CLOTH, { tint: [1, 1, 1], size: 1, density: 6 }); const n = 22; k.patch(Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n - 0.5, v = 0.5 - j / n, edge = Math.max(Math.abs(u), Math.abs(v)); return [u * 290, 1.2 * Math.sin(u * 13 + v * 5) * Math.sin(v * 11) + (edge > 0.47 ? -1.4 : 0) + 1.4, v * 230]; }))); });
    // A hamper with its lid open.
    k.at(92, 2, -62, -0.4, () => k.firm(() => { const w = 74, d = 48, h = 36; for (let j = 0; j < 9; j++) for (const [s, a] of [[1, 0], [-1, 0], [1, 1], [-1, 1]]) { wood(k, [0.54 - 0.08 * (j % 2), 0.36 - 0.06 * (j % 2), 0.18], 0.25, j * 0.1); if (a) k.box((s * w) / 2, j * 4, 0, 2.6 + (j % 2), 3.7, d, { bevel: 0.9 }); else k.box(0, j * 4, (s * d) / 2, w, 3.7, 2.6 + (j % 2), { bevel: 0.9 }); } wood(k, WARM); k.box(0, 0, 0, w, 1.4, d); k.within(pose(0, h + 1, -d / 2, 0, -1.9, 0), () => { wood(k, [0.52, 0.34, 0.17], 0.25); k.box(0, 0, d / 2, w + 3, 3, d + 2, { bevel: 1 }); }); k.use(M.CLOTH, { tint: IVORY }); k.cushion(-8, 14, 2, 56, 24, 36, 0.6); }));
    k.at(-58, 2.4, 30, 0.2, () => plate(k, 19)); k.at(34, 2.4, 62, 0, () => plate(k, 17)); k.at(-24, 2, -40, 0.7, () => k.firm(() => teapot(k, 13, [0.10, 0.30, 0.34]))); k.at(6, 2, -14, 0, () => cup(k, 7, 9)); k.at(-86, 2, -20, 1.9, () => cup(k, 7, 9));
    // Strawberries, and what is left of a cake.
    k.at(34, 3, 62, 0, () => { for (let i = 0; i < 9; i++) { const a = i * 2.4, o = 2.5 + i * 1.1; k.within(pose(Math.cos(a) * o, 2.4, Math.sin(a) * o, a, r.range(1.2, 1.9), 0), () => { k.use(M.GLOSS, { tint: [0.66, 0.035, 0.03], gloss: 0.7 }); k.turned([[0.01, -4], [1.7, -2], [2.7, 0.6], [2.2, 2], [0.01, 2.4]], 12, { crease: 9 }); k.use(M.LEAF, { tint: [0.16, 0.34, 0.08] }); k.turned([[2.4, 2.2], [0.01, 3]], 6); }); } });
    k.at(-58, 3.6, 30, 0.4, () => k.firm(() => { k.use(M.RUG, { tint: [0.66, 0.46, 0.22] }); for (const [h0, h1] of [[0, 5], [6.4, 11.4]]) k.turned([[0.01, h0], [13, h0], [13.4, h0 + 0.8], [13.4, h1 - 0.6], [12.8, h1], [0.01, h1]], 28, { from: 0.2, to: 4.9 }); k.use(M.GLOSS, { tint: [0.52, 0.02, 0.05], gloss: 0.8 }); k.turned([[0.01, 5], [13.6, 5], [13.8, 5.8], [13.4, 6.4], [0.01, 6.4]], 28, { from: 0.2, to: 4.9 }); }));
    k.trim(() => { k.at(-92, 2, 66, 0.5, () => book(k, 26, 34, 5, { seed: 0.62 })); k.at(74, 2, 40, 0.8, () => { k.use(M.GLOSS, { tint: [0.60, 0.05, 0.05], gloss: 1 }); k.turned([[0.01, 0], [6.4, 0], [7, 1], [7, 13], [5.6, 15], [5.6, 16]], 22, { crease: 1 }); k.use(M.CLOTH, { tint: [0.80, 0.86, 0.90], size: 0 }); k.turned([[7, 14], [6.2, 17.4], [0.01, 18]], 18); }); });
  });
}

// ---- forgotten toys ----

export function toys(k) {
  // A beach ball by the terrace, a bucket and spade, and a kite that the oak has kept.
  k.at(-1070, landAt(-1070, -2540) + 34, -2540, 0.6, () => k.firm(() => { const S = 6; for (let i = 0; i < S; i++) { k.use(M.GLOSS, { tint: [IVORY, RED, IVORY, BLUE, IVORY, YELLOW][i], gloss: 0.55, density: 3 }); k.turned(Array.from({ length: 15 }, (_, j) => { const a = -Math.PI / 2 + (Math.PI * j) / 14; return [Math.cos(a) * 34, Math.sin(a) * 34]; }), 8, { from: (i / S) * TAU, to: ((i + 1) / S) * TAU, crease: 9 }); } }));
  k.at(-812, landAt(-812, -2580), -2580, 0.4, () => k.firm(() => { k.within(pose(0, 9, 0, 0, 0, 1.35), () => { k.use(M.GLOSS, { tint: BLUE, gloss: 0.6 }); k.turned([[0.01, 0], [13, 0], [17, 26], [18.4, 26], [18.4, 27.4], [16.6, 27.4], [12.4, 1.4], [0.01, 1.4]], 26); metal(k, SILVER); k.tube(Array.from({ length: 12 }, (_, i) => { const a = (i / 11) * Math.PI; return [Math.cos(a) * 17.6, 27 + Math.sin(a) * 6, Math.sin(a) * 15]; }), 0.7, 6); }); k.at(-36, 1, 14, 0.8, () => { k.use(M.GLOSS, { tint: YELLOW, gloss: 0.5 }); k.box(0, 0, 0, 13, 1.6, 17, { bevel: 0.7 }); k.box(0, 0.6, 22, 3, 2.4, 30, { bevel: 0.9 }); k.box(0, 0.6, 37, 12, 2.6, 3, { bevel: 0.9 }); }); }));
  k.at(-344, 470, -3476, 0.7, () => k.within(pose(0, 0, 0, 0, 0.5, 0.5), () => { k.use(M.CLOTH, { tint: [0.80, 0.20, 0.14], density: 3 }); const c = [0, 6, 7]; for (const [a, b] of [[[0, 44, 0], [-30, 8, 0]], [[-30, 8, 0], [0, -40, 0]], [[0, -40, 0], [30, 8, 0]], [[30, 8, 0], [0, 44, 0]]]) { k.use(M.CLOTH, { tint: a[1] + b[1] > 20 === a[0] + b[0] > 0 ? [0.80, 0.20, 0.14] : [0.90, 0.66, 0.20], density: 3 }); k.patch([[a, b], [c, c]], { twoSided: true }); } wood(k); k.tube([[0, 44, 0], [0, 6, 6], [0, -40, 0]], 0.7, 6); k.tube([[-30, 8, 0], [0, 6, 6], [30, 8, 0]], 0.7, 6); k.use(M.CLOTH, { tint: BLUE, density: 3 }); k.tube(Array.from({ length: 24 }, (_, i) => [Math.sin(i * 0.6) * 8, -40 - i * 5, Math.cos(i * 0.4) * 6]), 0.6, 5); for (let i = 1; i < 6; i++) k.at(Math.sin(i * 2.4) * 8, -40 - i * 20, Math.cos(i * 1.6) * 6, i, () => k.box(0, 0, 0, 13, 5, 0.6)); }));
  // A paper boat went to sea and a painted one is still out there.
  k.at(-1252, WATER + 1.5, -4520, 2.2, () => k.firm(() => { const hull = (s, y) => Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU, c = Math.cos(a), q = Math.sin(a); return [q * 15 * s * (1 - 0.35 * Math.max(0, c) ** 2), y, c * 34 * s * (c > 0 ? 1.15 : 0.9)]; }); k.use(M.WOOD, { tint: [0.62, 0.07, 0.045], gloss: 0.6, size: 1 }); k.skin([hull(0.42, -7), hull(0.8, -1), hull(1, 8)], { crease: 9 }); wood(k, [0.74, 0.54, 0.31], 0.5); k.sheet(hull(1, 0).map(([a, , b]) => [a, b]), [], (a, b) => [a, 8, -b]); k.tube([[0, 8, -2], [0, 92, -2]], 1.4, 8); k.tube([[0, 20, -2], [0, 18, -34]], 1, 6); for (const [pts, tint] of [[[[0, 22, -4], [0, 19, -33], [0, 88, -3]], IVORY], [[[0, 16, 36], [0, 20, 1], [0, 84, 0]], [0.80, 0.24, 0.16]]]) { k.use(M.CLOTH, { tint, density: 3 }); const [a, b, c] = pts; k.patch(Array.from({ length: 7 }, (_, j) => Array.from({ length: 7 }, (_, i) => { const u = i / 6, v = j / 6, p = [0, 1, 2].map((q) => (a[q] + (b[q] - a[q]) * u) * (1 - v) + c[q] * v); return [p[0] + 9 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v + 0.15)) * (1 - v * 0.5), p[1], p[2]]; })), { twoSided: true }); } }));
}

export const THINGS = { log, hut, bridge, stools, bells, sprinkler, picnic, toys };
export { GREEN, TEAL, V, rect };
