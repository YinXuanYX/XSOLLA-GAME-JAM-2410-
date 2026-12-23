import { CatmullRomCurve3 } from 'three';
import { rng } from '../../../core/noise.js';
import { BERRY, CARAMEL, COCOA, DARK, GILT, GINGER, LEMON, LILAC, M, MILK, MINT, MIX, PINK, ROSE, SPONGE, TANGERINE, TAU, TEAL, V, VANILLA, WAFERY, WARM, circle, fluted, heart } from './kit.js';
import { beside, track } from './route.js';

// The home straight and the sugar castle at its end. The castle stands on a cake of its own whose front court is a lake of
// chocolate that runs over the edge, and the podium floats above the lake between the castle's arms.

// ---- shapes that several pieces share ----

// How far icing hangs at each place round an edge, from a fifth between two drops to all of it in one.
const drops = (count, seed) => {
  const r = rng(seed), list = Array.from({ length: count }, (_, i) => [(i + 0.5 + (r() - 0.5) * 0.6) / count, (0.22 + 0.13 * r()) / count, 0.4 + 0.6 * r()]);
  return (u) => { let h = 0; for (const [at, w, l] of list) { const d = Math.abs((((u - at) % 1) + 1.5) % 1 - 0.5) / w; if (d < 2.4) h = Math.max(h, l * Math.exp(-(d ** 3) * 0.55)); } return 0.2 + 0.8 * h; };
};

// An edge that is not round, as a function of 0 to 1: a point [x, z] and which way is out. Seen from outside it runs right.
function rim(points, closed = false) {
  const line = new CatmullRomCurve3(points.map(([x, z]) => V(x, 0, z)), closed, 'centripetal').getSpacedPoints(400);
  return (u) => { const f = Math.min(1, Math.max(0, u)) * 400, i = Math.min(399, Math.floor(f)), a = line[i], b = line[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return [a.x + dx * (f - i), a.z + dz * (f - i), -dz / l, dx / l]; };
}

// Icing that has run over such an edge, like the kit's `skirt`.
function drape(k, edge, y, { long = 6, lap = 3, thick = 0.9, count = 20, seed = 1, wrap = false }) {
  if (!k.full) return;
  const n = k.cuts(count * 6.5, count * 2), hang = drops(count, seed), fine = k.q > 0.6, down = fine ? 5 : 2;
  const rows = [...(fine ? [[-lap, -0.02], [-lap * 0.9, 0.75], [-lap * 0.4, 1], [0.1, 0.95], [0.75, 0.55], [1, -0.1]] : [[-lap, 0.1], [0, 1], [1, -0.1]]).map(([out, up]) => () => [out < 0 ? out : out * thick, up * thick]),
    ...Array.from({ length: down }, (_, j) => (h) => { const t = (j + 1) / down; return [thick * (0.85 + 0.35 * t * t * h), -thick * 0.1 - long * h * t]; }), (h) => [thick * 0.45, -long * h - thick * 0.75], (h) => [-0.05, -long * h - thick * 0.35]];
  k.sheet(n, rows.length - 1, (i, j) => { const [x, z, a, b] = edge(i / n), [out, up] = rows[rows.length - 1 - j](hang(i / n)); return [x + a * out, y + up, z + b * out]; }, { wrap });
}

// An outline from its right half, listed from the bottom to the top.
const both = (half) => [...half, ...[...half].reverse().filter(([x]) => x > 0).map(([x, y]) => [-x, y])];
const arch = (w, h, n) => [[-w / 2, 0], [w / 2, 0], ...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [(Math.cos(a) * w) / 2, h - w / 2 + (Math.sin(a) * w) / 2]; })];
// Biscuit with a rope of icing round the rim of its front.
const iced = (k, outline, deep, rope) => { k.cutout(outline, deep, { round: deep * 0.16, solid: true }); if (!k.full) return; k.paint(M.CREAM, MILK).tube(outline.map(([x, y]) => [x, y, deep * 0.42]), rope, { closed: true, sides: 7, steps: outline.length * 3 }); };

// Phones get by without rounded edges and with fewer of the small things.
const soft = (k, r) => (k.q > 0.35 ? r : 0), few = (k, n, less) => (k.q > 0.35 ? n : less);

// A lit window that looks out of the wall behind it.
function pane(k, w, h, frame) {
  if (!k.full) return;
  if (k.q > 0.35) k.paint(M.CREAM, frame).at(0, -w * 0.18, 0, (k) => k.cutout(arch(w * 1.45, h + w * 0.42, k.cuts(9, 4)), w * 0.3, { back: false, round: k.detail && w > 3.5 ? 0.25 : 0 }));
  k.paint(M.GLOW, WARM, 2).cutout(arch(w, h, k.cuts(8, 3)), w * 0.42, { back: false });
  if (k.detail && w > 2.6) k.paint(M.CREAM, MILK).at(0, h * 0.45, w * 0.22, (k) => k.brick(w, w * 0.09, w * 0.08).brick(w * 0.09, h * 0.86, w * 0.08));
}

const cherry = (k, y, r) => k.paint(M.GLAZE, BERRY).at(0, y + r * 0.8, 0, (k) => { k.ball(r, { sides: 20, rows: 12 }); if (k.detail) k.paint(M.CHOC, COCOA).tube([[0, r * 0.9, 0], [r * 0.25, r * 2, 0], [r * 0.9, r * 2.9, 0]], r * 0.09, { sides: 5, steps: 8 }); });
const flag = (k, y, size, tint) => { k.paint(M.GOLD, GILT).tube([[0, y - size * 0.2, 0], [0, y + size * 1.25, 0]], size * 0.05, { sides: 6, ends: '' }); if (k.q > 0.35) k.at(0, y + size * 1.3, 0, (k) => k.ball(size * 0.11, { sides: 8, rows: 5 })); k.paint(M.GLAZE, tint).at(0, y + size * 0.86, 0, { yaw: 0.5 }, (k) => k.cutout([[0, -size * 0.34], [size * 0.5, -size * 0.20], [size * 1.35, -size * 0.06], [size * 0.8, size * 0.10], [size * 1.25, size * 0.26], [size * 0.5, size * 0.27], [0, size * 0.34]], size * 0.05)); };

// Soft ice in two flavours, wound up to a tip.
function softIce(k, y, r, h, [a, b]) {
  k.at(0, y, 0, (k) => { k.paint(M.CREAM, a).rosette(r, h, { lobes: 6, turns: 1.15, solid: true }); if (k.full) k.paint(M.CREAM, b).at(0, 0, 0, { yaw: Math.PI / 6 }, (k) => k.rosette(r * 0.99, h * 0.985, { lobes: 6, turns: 1.15 })); });
}

// An ice-cream cone the wrong way up, with icing poured over its tip.
function cone(k, y, R, h, icing, seed) {
  const wide = (t) => R * ((1 - t) * 0.78 + 0.22 * (1 - t) ** 3), cells = Math.round((TAU * R) / 2.3), poured = drops(8, seed), n = k.cuts(60, 14), m = k.q > 0.6 ? 6 : 3, thick = R * 0.055;
  k.paint(M.WAFER, WAFERY).lathe([[R * 0.72, y + h * 0.02], [R, y - h * 0.01], ...few(k, [0, 0.16, 0.36, 0.6, 0.82, 1], [0, 0.4, 1]).map((t) => [Math.max(0.02, wide(t)), y + h * t])], { sides: 38, solid: true, uv: (u, a) => [u * cells, a / 2.3] });
  if (!k.full) return;
  k.paint(M.CREAM, icing).sheet(n, m, (i, j) => {
    const a = (i / n) * TAU, low = 1 - 0.34 - 0.36 * poured(i / n), t = j ? low + (1 - low) * ((j - 1) / (m - 1)) : low - 0.012, r = wide(t) + (j ? thick * (j === 1 ? 1.35 : 1) : -0.05);
    return [Math.sin(a) * r, y + h * t + (j ? thick * 0.3 : 0), Math.cos(a) * r];
  }, { wrap: true });
}

// The walls of a round tower on y = 0, with lit windows to the front and icing that runs down from its brim. `twist` winds
// a stripe round it.
function barrel(k, { r, h, twist = null, tint = MILK, icing = PINK, seed = 1, rows = 3, foot = true, brim = 1.22, drip = true }) {
  k.paint(twist ? M.STRIPE : M.CREAM, twist ?? tint).lathe([...(foot ? [[r * 1.16, 0], [r * 1.16, h * 0.05], [r, h * 0.10]] : [[r, 0]]), [r, h * 0.92], [r * brim, h]], { sides: 38, solid: true, uv: twist ? (u, a) => [a / (r * 1.3), u * 2] : null });
  // Phones make do with every other row.
  for (let j = 0; j < rows; j += k.q > 0.35 ? 1 : 2) for (const a of j % 2 ? [-1.35, -0.45, 0.45, 1.35] : [-0.9, 0, 0.9]) k.at(Math.sin(a) * r * 0.99, h * (0.17 + (0.55 * j) / Math.max(1, rows - 1)), Math.cos(a) * r * 0.99, { yaw: a }, (k) => pane(k, r * 0.32, r * 0.62, icing));
  if (drip) k.paint(M.CREAM, icing).skirt(r * brim, h, { long: r * 0.8, lap: r * 0.35, thick: r * 0.10, seed, drops: few(k, 7, 4) });
}
function tower(k, { r, top, h, dome = null, icing = PINK, seed = 1, pennant = null, ...o }) {
  barrel(k, { r, h, icing, seed, ...o });
  if (dome) { if (k.q > 0.35) k.paint(M.CREAM, MILK).at(0, h + r * 0.16, 0, { pitch: Math.PI / 2 }, (k) => k.hoop(r * 1.2, r * 0.2, { around: 34, sides: 8 })); softIce(k, h + r * 0.15, r * 1.34, top, dome); cherry(k, h + top * 0.96, r * 0.24); return; }
  cone(k, h + r * 0.05, r * 1.55, top, icing, seed + 3);
  if (pennant) flag(k, h + top, r * 0.62, pennant); else cherry(k, h + top * 0.95, r * 0.22);
}

// ---- the castle ----

// The cake it stands on. Its rim from the right end of the falls round the back to the left end, then the shore of the lake.
const RIM = [[54, 104], [64, 112], [92, 116], [118, 97], [129, 50], [130, 0], [118, -55], [84, -98], [30, -118], [-30, -118], [-84, -98], [-118, -55], [-130, 0], [-129, 50], [-118, 97], [-92, 116], [-64, 112], [-54, 104]];
const SHORE = [[-54, 104], [-50, 70], [-46, 36], [-39, 28], [39, 28], [46, 36], [50, 70], [54, 104]];
const LAKE = -7, DEEP = -104, RICH = [0.235, 0.098, 0.046], RASPBERRY = [0.86, 0.13, 0.35], VIOLET = [0.50, 0.27, 0.84], lip = (x) => 104 - 14 * (1 - (x / 54) ** 2);
const GABLE = both([[20, 0], [20, 46], [22.5, 49], [20.5, 53], [15, 54.5], [14, 62], [16, 65], [13.5, 68.5], [8.5, 69.5], [5.5, 76], [0, 80]]);
const FRONT = both([[17, 0], [17, 21], [19, 23.5], [16.5, 27], [11, 28], [9.5, 32.5], [4.5, 34], [0, 38]]);

export const PIECES = {
  castleCake: { clear: 14, draw(k) {
    const edge = rim(RIM), shore = rim(SHORE), n = k.cuts(150, 44), bands = [[0, 0, -17, 0.5, M.CAKE, SPONGE], [-17, 1.6, -22, 1.6, M.CREAM, PINK], [-22, 0.5, -45, 0.5, M.CAKE, [0.80, 0.42, 0.44]], [-45, 1.6, -50, 1.6, M.CREAM, MILK], [-50, 0.5, DEEP, -2, M.CAKE, [0.30, 0.13, 0.06]]];
    const wall = (path, m, [y1, o1, y0, o0, kind, tint], solid = false) => k.paint(kind, tint).sheet(m, 1, (i, j) => { const [x, z, a, b] = path(i / m), o = j ? o1 : o0; return [x + a * o, j ? y1 : y0, z + b * o]; }, { solid });
    if (k.full) for (const b of bands) wall(edge, n, b); else wall(edge, 40, [0, 0.5, DEEP, 0, M.CAKE, SPONGE], true);
    k.paint(M.TILE, [0.94, 0.60, 0.70]).floor([...Array.from({ length: 41 }, (_, i) => edge(i / 40).slice(0, 2)), ...Array.from({ length: 13 }, (_, i) => shore((i + 1) / 14).slice(0, 2))], 0, { solid: true, uv: (x, z) => [x / 7, z / 7] });
    wall(shore, k.cuts(46, 16), [0, 0, LAKE - 3, 0, M.CREAM, ROSE], true);
    k.paint(M.CREAM, PINK); drape(k, edge, 0.2, { long: 15, lap: 5, thick: 2.0, count: few(k, 46, 26), seed: 7 });
    k.paint(M.CREAM, MILK); drape(k, shore, 0.2, { long: 5, lap: 2.4, thick: 0.9, count: few(k, 24, 10), seed: 11 });
    // The lake lies still up to its edge and runs over it.
    const w = k.cuts(26, 7), h = k.cuts(12, 4), side = (z) => Math.abs(shore(0.5 * Math.min(1, Math.max(0, (104 - z) / 76)) * 0.68)[0]);
    k.paint(M.CHOC, RICH).sheet(w, h, (i, j) => { const x = (i / w) * 2 - 1, z = lip(x * 54) + (28 - lip(x * 54)) * (j / h); return [x * (side(z) + 1), LAKE, z]; }, { solid: true });
    // Thick folds, so its pattern is drawn more than twice as big as life.
    const fall = (x0, x1, m, out, tint, solid) => { const rows = k.cuts(14, 5); k.paint(M.FLOW, tint, 4).sheet(m, rows, (i, j) => { const x = x0 + ((x1 - x0) * i) / m, t = 1 - j / rows, e = (i / m) * 2 - 1; return [x, LAKE + (DEEP - LAKE) * t * t, lip(x) + out + (9 + out) * t - (out ? e * e * 1.6 : 0)]; }, { solid, uv: (i, j) => { const x = x0 + ((x1 - x0) * i) / m, t = 1 - j / rows; return [x * 0.42, (lip(x) + 97 * t * t) * 0.42]; } }); };
    fall(-55, 55, k.cuts(34, 9), 0, [0.42, 0.20, 0.098], true);
    for (const [x, wide] of [[-41, 9], [-17, 13], [12, 8], [36, 12]]) fall(x - wide / 2, x + wide / 2, k.cuts(8, 3), 1.8, [0.50, 0.26, 0.125], false);
    // Marshmallows part the stream at the edge, and cream and cherries go round the arms.
    for (const [x, r] of [[-54, 6.5], [-29, 3.4], [-3, 4.2], [24, 3.6], [54, 6.5]]) k.paint(M.CREAM, r > 6 ? PINK : MILK).at(x, LAKE - 2.6, lip(x) - 1, (k) => k.drum(r, r * 1.5, { rim: r * 0.4, sides: 22, solid: r > 6 }));
    for (let i = 0; i < 20; i++) { const [x, z, a, b] = edge(0.03 + (i / 19) * 0.94), r = i % 2 ? 3.4 : 4.6; k.at(x - a * 6, 0.8, z - b * 6, (k) => { k.paint(M.CREAM, i % 2 ? ROSE : MILK); if (k.q > 0.35) k.rosette(r, r * 1.15, { lobes: 6 }); else k.lathe([[r, 0], [r * 0.62, r * 0.5], [0, r * 1.1]], { sides: 18 }); if (i % 2 === 0 && k.q > 0.35) cherry(k, r * 0.92, 1.5); }); }
  } },

  castleKeep: { clear: 14, draw(k) {
    const hall = Array.from({ length: 24 }, (_, i) => { const e = Math.floor(i / 6), j = i % 6, sx = [1, 1, -1, -1][e], sz = [1, -1, -1, 1][e], a = Math.PI / 2 - (e * Math.PI) / 2 - ((j < 4 ? j : 3) / 3) * (Math.PI / 2); return j < 4 ? [sx * 29 + Math.cos(a) * 4, sz * 18 + Math.sin(a) * 4] : [[33, 6 - (j - 4) * 12], [10 - (j - 4) * 20, -22], [-33, -6 + (j - 4) * 12], [-10 + (j - 4) * 20, 22]][e]; });
    k.paint(M.CREAM, MILK).at(0, 26, 0, (k) => k.brick(66, 52, 44, { round: 4, solid: true }));
    k.paint(M.CREAM, PINK); drape(k, rim(hall, true), 52, { long: 9, lap: 5, thick: 1.6, count: few(k, 22, 14), seed: 3, wrap: true });
    // Two rows of windows between peppermint pillars, either side of the gable.
    for (const e of [-1, 1]) for (const y of [10, 30]) k.at(e * 26.4, y, 22, (k) => pane(k, 4.4, 9.5, PINK));
    // The gable is one great biscuit with a heart for a window.
    k.at(0, 0, 23.5, (k) => {
      k.paint(M.COOKIE, GINGER); iced(k, GABLE, 5, 1.0);
      k.paint(M.CREAM, MILK).at(0, 57.5, 2.6, (k) => k.cutout(heart(12, k.cuts(36, 16)), 1.8, { round: 0.6 })).paint(M.GLOW, [1.0, 0.30, 0.46], 3).at(0, 57.5, 3.3, (k) => k.cutout(heart(9.6, k.cuts(36, 16)), 1.8, { back: false }));
      k.lamp(0, 57, 6, 20, [1.0, 0.42, 0.5], 1.1);
      for (const x of [-11, 0, 11]) k.at(x, x ? 30 : 31.5, 2.5, (k) => pane(k, 5.4, x ? 11 : 13, MILK));
      k.paint(M.CREAM, PINK).at(0, 27.2, 4.4, (k) => k.brick(34, 1.8, 5.4, { round: 0.8 })); k.paint(M.CREAM, MILK).at(0, 30.6, 6.2, (k) => k.brick(34, 0.8, 0.9, { round: 0.35 }));
      if (k.detail) { for (let i = 0; i < 9; i++) k.at((i - 4) * 4, 28.1, 6.2, (k) => k.lathe([[0.5, 0], [0.75, 0.9], [0.35, 2.3]], { sides: 10 })); GABLE.slice(2, -2).forEach(([x, y], i) => i % 2 && k.paint(M.SUGAR, MIX[i % 7]).at(x * 0.86, y - 3.0, 2.4, { pitch: Math.PI / 2 }, (k) => k.gumdrop(1.15, 1.6, { sides: 14 }))); }
    });
    // The high tower, wound like a stick of rock, with a gallery half way up.
    k.at(0, 50, -4, (k) => barrel(k, { r: 15, h: 46, twist: PINK, icing: MILK, seed: 5, rows: 3, foot: false }));
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; k.paint(M.CREAM, i % 2 ? PINK : MILK).at(Math.sin(a) * 17.2, 96.8, Math.cos(a) * 17.2 - 4, { yaw: a }, (k) => k.brick(4.4, 4.2, 2.4, { round: soft(k, 0.9) })); }
    k.at(0, 96, -4, (k) => tower(k, { r: 11, h: 24, top: 42, icing: RASPBERRY, seed: 9, rows: 2, foot: false }));
    if (k.q > 0.35 || !k.full) for (const a of [-1.0, 1.0]) k.at(Math.sin(a) * 17.5, 78, Math.cos(a) * 17.5 - 4, { yaw: a }, (k) => { k.paint(M.CREAM, ROSE).lathe([[0.3, -7], [2.4, -4], [4.2, 0]], { sides: 20 }); tower(k, { r: 4.2, h: 14, top: 15, icing: MILK, seed: 13, rows: 1, foot: false, drip: false }); });
    // Domes of soft ice in front, tall slim towers behind, and candy canes that lean in between.
    for (const e of [-1, 1]) {
      k.at(e * 34, 0, 13, { yaw: e * 0.25 }, (k) => tower(k, { r: 9.5, h: 62, top: 24, dome: [[0.46, 0.86, 0.70], MILK], tint: [0.96, 0.72, 0.78], icing: MILK, seed: 21 + e, rows: 4 }));
      k.cane([[e * 32, 58, 9], [e * 29, 72, 6], [e * 22, 82, 2], [e * 13.5, 85, -2]], 1.4, { tint: PINK, steps: 24, sides: 9, pitch: 6, solid: false });
    }
    k.at(25, 0, -20, (k) => tower(k, { r: 8.5, h: 116, top: 36, icing: VIOLET, seed: 31, rows: 6, pennant: PINK, brim: 1.3 }));
    k.at(-24, 0, -18, (k) => tower(k, { r: 8, h: 90, top: 32, twist: MINT, icing: MILK, seed: 37, rows: 4, pennant: TEAL, brim: 1.3 }));
  } },

  // Two kinds of tower that stand all over the place, by scale and turn.
  castleTower: { clear: 14, draw(k) { tower(k, { r: 10, h: 62, top: 36, icing: RASPBERRY, seed: 41, rows: 4, pennant: PINK }); k.paint(M.CREAM, ROSE).at(0, 27, 0, { pitch: Math.PI / 2 }, (k) => k.hoop(10.2, 0.9, { around: 36, sides: 7 })); } },
  castleSwirl: { clear: 14, draw(k) { tower(k, { r: 11, h: 44, top: 27, twist: LILAC, dome: [PINK, MILK], icing: MILK, seed: 47, rows: 3 }); } },

  // A length of wall, 44 m, looking to +z.
  castleWall: { clear: 14, draw(k) {
    k.paint(M.CHOC, COCOA).at(0, 1.6, 0, (k) => k.brick(45, 3.2, 8.6, { round: soft(k, 0.6) })).paint(M.CREAM, MILK).at(0, 11, 0, (k) => k.brick(44, 20, 7, { round: soft(k, 0.6), solid: true }));
    k.paint(M.CREAM, PINK); drape(k, (u) => [(u - 0.5) * 44.6, 3.4, 0, 1], 21, { long: 5, lap: 6, thick: 1.0, count: 9, seed: 17 });
    for (let i = 0; i < 7; i++) k.paint(M.CREAM, i % 2 ? PINK : MILK).at((i - 3) * 6.3, 21.4, 0, (k) => k.drum(2.3, 4.2, { rim: soft(k, 0.9), sides: 18 }));
    for (let i = 0; i < 4; i++) k.at((i - 1.5) * 10.6, 6, 3.5, (k) => pane(k, 3.6, 7.6, [0.46, 0.86, 0.70]));
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 10.6; k.cane([[x, 1, 5.0], [x, 23.5, 5.0]], 0.95, { tint: PINK, sides: 9, pitch: 4.2 }); if (k.q > 0.35) k.paint(M.GLAZE, LEMON).at(x, 25, 5, (k) => k.ball(1.7, { sides: 14, rows: 9 })); }
  } },

  // The biscuit gate at the back of the lake. A river of chocolate comes out under it and wafers float up to the podium.
  castleGate: { clear: 12, draw(k) {
    k.paint(M.COOKIE, GINGER); iced(k, [...FRONT, [-10, 0], ...arch(20, 22, k.cuts(14, 6)).slice(2).reverse(), [10, 0]], 7, 0.85);
    for (let i = -2; i <= 2; i++) k.cane([[i * 3.7, 23, 0], [i * 3.7, 12.5 + Math.abs(i) * 0.8, 0]], 0.65, { tint: PINK, sides: 8, pitch: 2.6 });
    k.paint(M.CREAM, MILK).at(0, 28.6, 3.8, (k) => k.cutout(heart(4.4, k.cuts(28, 12)), 1.0, { round: 0.35 })).paint(M.GLAZE, PINK).at(0, 28.6, 4.2, (k) => k.cutout(heart(3.4, k.cuts(28, 12)), 1.3, { round: 0.5 }));
    if (k.detail) for (let i = 0; i < 11; i++) { const a = (i / 10) * Math.PI; k.paint(M.SUGAR, MIX[i % 7]).at(Math.cos(a) * 12.6, 12 + Math.sin(a) * 12.6, 3.4, { pitch: Math.PI / 2 }, (k) => k.gumdrop(0.95, 1.4, { sides: 9 })); }
    for (const e of [-1, 1]) { k.at(e * 24.5, 0, 0, { yaw: e * -0.2 }, (k) => tower(k, { r: 7.4, h: 27, top: 19, twist: PINK, icing: MILK, seed: 53 + e, rows: 2, pennant: e > 0 ? TEAL : PINK })); k.paint(M.GLOW, WARM, 4).at(e * 14, 9, 5, (k) => k.ball(1.4, { sides: 12, rows: 8 })); k.paint(M.CHOC, COCOA).tube([[e * 14, 13, 3], [e * 14, 13, 5], [e * 14, 10.4, 5]], 0.24, { sides: 6 }); k.lamp(e * 14, 9, 6, 9, WARM, 1.2); }
    const w = k.cuts(8, 3);
    k.paint(M.CHOC, RICH).sheet(w, 5, (i, j) => { const [y, z] = [[LAKE - 1, 9.6], [LAKE + 2.5, 9.0], [-1.4, 7.6], [0.4, 5], [0.6, -4], [0.6, -14]][j]; return [((i / w) * 2 - 1) * (11.6 - j * 0.36), y, z]; });
    // Cream froths up where it falls into the lake.
    if (k.q > 0.35) for (let i = 0; i < 7; i++) { const x = (i - 3) * 3.9; k.paint(M.CREAM, i % 3 ? MILK : ROSE).at(x, LAKE + 0.2, 10.6 + (i % 2) * 1.3, { scale: [1.2, 0.75, 1] }, (k) => k.ball(2.2 + 0.7 * Math.sin(i * 2.7), { sides: 16, rows: 9 })); }
    k.paint(M.WAFER, WAFERY); for (let i = 0; i < 8; i++) k.at(Math.sin(i * 1.7) * 0.5, 3.2 + i * 1.75, 11 + i * 2.35, { yaw: Math.sin(i * 2.6) * 0.05, roll: Math.sin(i * 1.9) * 0.03 }, (k) => k.brick(13 - i * 0.5, 0.9, 3.0, { round: soft(k, 0.2), solid: true }));
  } },

  // ---- the home straight ----

  // A tower of macarons, 100 m from the clouds up.
  macarons: { clear: 15, draw(k) {
    const r = rng(8), taste = [PINK, [0.42, 0.84, 0.62], LEMON, LILAC, [0.98, 0.52, 0.28], [0.30, 0.13, 0.055], [0.42, 0.84, 0.62], PINK], fill = [MILK, PINK, MILK, BERRY, MILK, ROSE, LEMON, MILK];
    let y = 0;
    taste.forEach((tint, i) => {
      const R = 15.5 - i * 0.6, h = 13 - i * 0.12, fine = k.q > 0.6, x = (r() - 0.5) * 4.2, z = (r() - 0.5) * 4.2;
      k.at(x, y, z, { pitch: (r() - 0.5) * 0.07, roll: (r() - 0.5) * 0.09 }, (k) => {
        const dome = fine ? [[0.965, 0.60], [1, 0.70], [0.965, 0.82], [0.84, 0.92], [0.55, 0.985], [0, 1]] : k.q > 0.35 ? [[1, 0.60], [0.95, 0.84], [0.62, 0.97], [0, 1]] : [[1, 0.60], [0.86, 0.90], [0, 1]];
        k.paint(M.CREAM, tint).lathe(dome.map(([a, b]) => [a * R, b * h]), { sides: 34 }).lathe([...dome].reverse().map(([a, b]) => [a * R, (1 - b) * h]), { sides: 34 });
        k.paint(M.CREAM, fill[i]).lathe(few(k, [[R * 0.9, h * 0.38], [R * 0.95, h * 0.5], [R * 0.9, h * 0.62]], [[R * 0.92, h * 0.38], [R * 0.92, h * 0.62]]), { sides: 34 });
        // The crinkled feet that make it one.
        if (k.q > 0.35) for (const f of [0.38, 0.62]) { const n = k.cuts(50, 21), m = k.cuts(3, 2); k.paint(M.CAKE, tint.map((c) => c * 0.94 + 0.03)).sheet(n, m, (a, b) => { const t = (a / n) * TAU, q = (b / m) * Math.PI - Math.PI / 2, w = R * (0.93 + 0.085 * Math.cos(q) * (1 + 0.28 * Math.sin(t * 17 + i))); return [Math.sin(t) * w, h * f + Math.sin(q) * h * 0.075, Math.cos(t) * w]; }, { wrap: true }); }
        k.ghost((k) => k.drum(R, h, { sides: 24, solid: true }));
      });
      y += h * 0.985;
    });
    k.at(0, y, 0, (k) => { k.paint(M.CREAM, MILK).rosette(6.5, 7.5, { lobes: 6 }); cherry(k, 6.3, 2.6); });
  } },

  // A cupcake on its stand, 104 m with the clouds' share.
  cupcake: { clear: 15, draw(k) {
    k.paint(M.CREAM, [0.52, 0.86, 0.74]).lathe(few(k, [[15, 0], [13, 2], [4.4, 9], [3.4, 24], [4.6, 42], [9, 46.5], [23, 48.5], [24, 50], [23, 51.4], [0, 51.4]], [[15, 0], [4, 9], [4.4, 42], [23.4, 49], [23, 51.4], [0, 51.4]]), { sides: 40, solid: true });
    k.paint(M.CREAM, MILK).skirt(23.4, 51.2, { long: 4.5, lap: 5, thick: 0.9, seed: 19, drops: few(k, 16, 5) });
    const n = k.cuts(120, 28), fold = k.q > 0.35 ? 0.045 : 0, m = 30;
    k.paint(M.GLAZE, LILAC).sheet(n, 2, (i, j) => { const a = (i / n) * TAU, r = [14, 17.4, 20.6][j] * (1 + fold * Math.cos(a * m)); return [Math.sin(a) * r, 51.4 + j * 11, Math.cos(a) * r]; }, { wrap: true }).ghost((k) => k.lathe([[14, 51.4], [20.6, 73.4], [0, 73.4]], { sides: 24, solid: true }));
    k.paint(M.CAKE, SPONGE).lathe([[20, 72], [21.4, 75], [19, 79], [0, 80]], { sides: 36 });
    softIce(k, 75.5, 20.5, 30, [ROSE, MILK]);
    cherry(k, 103, 3.4);
    if (k.detail) { const r = rng(4); for (let i = 0; i < 46; i++) { const t = 0.08 + r() * 0.66, a = r() * TAU, w = 20.5 * (1 - t) ** 0.72 * 1.09; k.paint(M.GLAZE, MIX[i % 7]).at(Math.sin(a) * w, 75.5 + 30 * t ** 0.86, Math.cos(a) * w, { yaw: r() * 6, roll: r() * 3 }, (k) => k.tube([[-0.9, 0, 0], [0.9, 0, 0]], 0.32, { sides: 6 })); } }
    k.paint(M.WAFER, WAFERY).at(9, 92, 3, { roll: -0.45 }, (k) => k.tube([[0, -8, 0], [0, 13, 0]], 1.9, { sides: 12, ends: 'flat' }));
  } },

  // A sundae in a tall glass.
  sundae: { clear: 15, draw(k) {
    const glass = [0.62, 0.86, 0.94];
    k.paint(M.CRYSTAL, glass).lathe([[14, 0], [13, 1.6], [3.4, 7], [2.6, 24], [4.4, 34], [9.5, 40]], { sides: 32, solid: true });
    for (const [a, r0, b, r1, kind, tint] of [[40, 9.5, 50, 13.6, M.JELLY, [0.84, 0.14, 0.36]], [50, 13.6, 57, 15.6, M.CREAM, MILK], [57, 15.6, 67, 17.6, M.CREAM, PINK], [67, 17.6, 74, 18.6, M.CREAM, VANILLA]]) k.paint(kind, tint).lathe([[r0, a], [(r0 + r1) / 2 + 0.25, (a + b) / 2], [r1, b]], { sides: 36, solid: true });
    if (k.q > 0.35) k.paint(M.CRYSTAL, glass).at(0, 74.6, 0, { pitch: Math.PI / 2 }, (k) => k.hoop(18.8, 0.9, { around: 40, sides: 7 }));
    for (const [x, z, y, r, kind, tint] of [[-7.5, 4, 78, 9.6, M.CREAM, PINK], [7.5, 5, 78, 9.4, M.SPRINKLE, VANILLA], [0, -7, 79, 9.8, M.CHOC, [0.24, 0.10, 0.045]], [0, 1, 90, 9.2, M.CREAM, [0.46, 0.86, 0.66]]]) k.paint(kind, tint).at(x, y, z, (k) => k.ball(r, { sides: 28, rows: 15, solid: true }));
    k.paint(M.CHOC, COCOA).at(0, 90, 1, (k) => k.skirt(6.6, 6.4, { long: 5.5, lap: 6.4, thick: 1.0, seed: 23, drops: few(k, 8, 4) }));
    k.at(0, 97, 1, (k) => { k.paint(M.CREAM, MILK).rosette(4.6, 5, { lobes: 6 }); cherry(k, 4.4, 2.3); });
    k.paint(M.WAFER, WAFERY).at(-12, 84, -5, { roll: 0.42, yaw: 0.3 }, (k) => k.cutout([[-1.5, -6], [1.5, -6], [8, 17], [3, 19.6], [-3, 19.6], [-8, 17]], 1.3, { round: 0.3 }));
    k.cane([[12, 70, -4], [17, 101, -8], [21, 106, -9], [27, 106.5, -10]], 1.15, { tint: TANGERINE, steps: 14, sides: 9, pitch: 5 });
  } },

  // Hearts on sticks line the last few hundred metres.
  heartLolly: { clear: 9, draw(k) {
    k.paint(M.CREAM, MILK).tube([[0, -95, 0], [0, -4, 0]], 0.85, { sides: 9, ends: 'flat' });
    k.paint(M.GLAZE, PINK).cutout(heart(9.5, k.cuts(44, 16)), 3.4, { round: soft(k, 1.3) }).ghost((k) => k.at(0, -0.4, 0, (k) => k.cutout(heart(9.5, 12), 3.4, { solid: true })));
    if (k.q > 0.35) { k.paint(M.CREAM, MILK); for (const e of [-1, 1]) k.tube(heart(6.7, k.cuts(30, 14)).map(([x, y]) => [x, y + 0.2, e * 1.75]), 0.5, { closed: true, sides: 6, steps: 44 }); }
    k.paint(M.CREAM, [0.46, 0.86, 0.70]); if (k.q > 0.35) for (const e of [-1, 1]) k.at(e * 2.3, -10.0, 1.0, { roll: e * 0.4, scale: [1.25, 0.85, 1] }, (k) => k.hoop(1.35, 0.72, { around: 18, sides: 7, deep: 1.3 })).tube([[e * 0.4, -10.6, 1.2], [e * 1.7, -14.6, 1.6]], (t) => 0.5 + 0.3 * t, { sides: 6, ends: 'flat' }); k.at(0, -10.2, 1.0, (k) => k.ball(1.1, { sides: 12, rows: 8 }));
  } },

  // A bar of chocolate across the way on two piles of its own pieces, half out of its paper. The way goes through its middle.
  chocBridge: { clear: 12, draw(k) {
    const bite = [[62, 46], [58.5, 46.6], [56.8, 49], [54, 49.4], [52.4, 52], [49.6, 52.6], [48.6, 55.6], [46, 56.6], [45.2, 60]], choc = [0.20, 0.078, 0.034];
    k.paint(M.CHOC, choc).cutout([[-62, 40], [62, 40], ...bite, [-62, 60]], 7, { round: 0.8, solid: true });
    for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) if (i < 7 || !j) for (const e of k.q > 0.6 ? [-1, 1] : [1]) k.paint(M.CHOC, [0.25, 0.10, 0.045]).at(-22 + i * 10, 45.2 + j * 9.6, e * 3.6, (k) => k.brick(8.6, 8.2, 1.8, { round: soft(k, 0.8) }));
    // Its paper and foil.
    k.paint(M.GLAZE, [0.86, 0.90, 0.94]).at(0, 50, 0, (k) => k.cutout([[-64, -10.8], [-29, -10.8], [-26.5, -8], [-29, -5], [-26, -2], [-28.5, 1.5], [-25.5, 4.5], [-28.6, 7.6], [-27, 10.8], [-64, 10.8]], 8.4, { round: 0.3 }));
    k.paint(M.CREAM, LILAC).at(-49, 50, 0, (k) => k.brick(31, 22.6, 9.4, { round: 0.6 })); k.paint(M.CREAM, MILK).at(-49, 50, 0, (k) => k.brick(31.2, 9, 9.8, { round: 0.4 }));
    k.paint(M.GLAZE, PINK).at(-49, 50.4, 5.0, (k) => k.cutout(heart(3.8, k.cuts(26, 12)), 0.8, { round: 0.3 }));
    k.paint(M.FLOW, CARAMEL, 1); for (const e of [-1, 1]) drape(k, (u) => [18.5 + e * (u - 0.5) * 85, e * 3.4, 0, e], 41.2, { long: 9, lap: 3.3, thick: 0.9, count: few(k, 13, 7), seed: 29 + e });
    // A core keeps the sky from showing between the pieces of the piles.
    for (const e of [-1, 1]) k.paint(M.CHOC, DARK).at(e * 52.5, -30, 0, (k) => k.brick(11.5, 139, 11.5));
    for (const e of [-1, 1]) for (let i = 0; i < 9; i++) k.paint(M.CHOC, i % 3 === 1 ? [0.80, 0.62, 0.44] : i % 2 ? choc : [0.33, 0.14, 0.06]).at(e * (52.5 + Math.sin(i * 2.1 + e) * 0.9), 40 - 7.9 - i * 15.6, Math.sin(i * 1.4) * 0.8, { yaw: Math.sin(i * 3.1 + e) * 0.10 }, (k) => k.brick(14 + i * 0.5, 15.2, 14 + i * 0.5, { round: soft(k, 1.4), solid: true }));
  } },

  // A biscuit ring 104 m across, held up by two candy canes. You, the finish and the express all pass through it.
  biscuitRing: { clear: 12, draw(k) {
    const R = 47;
    k.paint(M.COOKIE, GINGER).cutout(fluted(52.5, 28, 0.05, k.cuts(4, 2)), 8, { round: soft(k, 1.6), holes: [circle(41, k.cuts(72, 26))] }).ghost((k) => k.hoop(R, 5.6, { around: 48, sides: 12, deep: 0.75, solid: true }));
    if (!k.full) { for (const e of [-1, 1]) k.tube([[e * 33, -36, 0], [e * 35, -150, 0]], 2.4, { sides: 9, solid: true }); return; }
    for (const e of k.q > 0.6 ? [-1, 1] : [1]) k.paint(M.CREAM, MILK).tube(Array.from({ length: 84 }, (_, i) => { const a = (i / 84) * TAU, r = R + 2.6 * Math.sin(a * 14); return [Math.cos(a) * r, Math.sin(a) * r, e * 4.2]; }), 0.85, { closed: true, sides: 5, steps: 140 });
    for (let i = 0, n = few(k, 24, 14); i < n; i++) { const a = ((i + 0.5) / n) * TAU, r = R + (i % 2 ? 1.9 : -1.9), size = 2.1; k.paint(M.SUGAR, MIX[(i * 3) % 7]).at(Math.cos(a) * r, Math.sin(a) * r, 3.9, { pitch: Math.PI / 2 }, (k) => (k.q > 0.35 ? k.gumdrop(size, 2.7, { sides: 10 }) : k.lathe([[size, 0], [size * 0.8, 1.6], [0, 2.7]], { sides: 18 }))); }
    for (const e of [-1, 1]) k.cane([[e * 33, -37, 0], [e * 34, -90, 0], [e * 35, -150, 0]], 2.4, { tint: PINK, steps: 10, sides: 12, pitch: 13 });
    k.paint(M.CREAM, PINK).at(0, 48.5, 4.6, (k) => k.cutout(heart(7.4, k.cuts(34, 14)), 2.6, { round: 0.9 })).paint(M.CREAM, MILK).at(0, 48.5, 5.4, (k) => k.cutout(heart(5.2, k.cuts(34, 14)), 2.4, { round: 0.7 }));
  } },
};

// ---- where they stand ----

const GROUND = 46, CAKE_Z = -3350, FOOT = -52;
const stand = (name, x, z, o = {}) => [`cd_${name}`, 3398, 0, 0, { world: [x, GROUND, z], ...o }];
const pair = (name, x, z, { yaw = 0, ...o } = {}) => [stand(name, x, z, { yaw, ...o }), stand(name, -x, z, { yaw: -yaw, ...o })];
// Something that rises out of the clouds beside the line and looks at whoever comes.
const rise = (name, s, r, { yaw = 0, y = FOOT, ...o } = {}) => [`cd_${name}`, s, r, 0, { world: beside(s, r, y), yaw: track.yaw(s) + yaw, ...o }];

export const PROPS = [
  stand('castleCake', 0, CAKE_Z), stand('castleKeep', 0, -3390), stand('castleGate', 0, -3320),
  // The front, then the arms that come forward round the podium.
  ...pair('castleWall', 51, -3324, { yaw: -0.10 }), ...pair('castleSwirl', 77, -3318, { yaw: -0.4 }), ...pair('castleWall', 90, -3288, { yaw: -1.10 }), ...pair('castleTower', 102, -3256, { yaw: -0.6, scale: 1.05 }),
  // More of it behind, so that the skyline climbs to the middle.
  ...pair('castleTower', 63, -3376, { yaw: 0.2, scale: 1.3 }), ...pair('castleSwirl', 99, -3352, { yaw: -0.3, scale: 0.92 }), stand('castleTower', 44, -3432, { scale: 1.45 }), stand('castleSwirl', -47, -3430, { scale: 1.55 }),

  // Macarons, sundaes and cupcakes. The way swings out to the right here, and what stands on the left keeps well back, so
  // that the castle is in plain view over the clouds all the way from the King's shoulder.
  rise('cupcake', 2880, -56, { yaw: 0.4 }), rise('macarons', 2898, 50, { yaw: 0.6, y: -66 }), ['cd_chocBridge', 2934, 0, 0, { frame: true }],
  rise('sundae', 2990, -104, { yaw: 0.5, y: -48 }), rise('cupcake', 3022, 60, { yaw: -0.5, y: -48 }), rise('macarons', 3066, -122, { yaw: 3.4, y: -44 }), rise('sundae', 3060, 138, { yaw: -0.9, y: -44 }),
  rise('macarons', 3152, 56, { yaw: 1.2, y: -38 }), rise('cupcake', 3170, -124, { yaw: 0.9, y: -38 }), rise('macarons', 3218, 62, { yaw: 4.4, y: -34, scale: 0.95 }),
  ['cd_biscuitRing', 3248, 0, 9, { frame: true }], ['cd_biscuitRing', 3322, 0, 9, { frame: true }],
  // The avenue of hearts.
  ...[3196, 3272, 3296, 3346, 3370].flatMap((s, i) => [-1, 1].map((e) => [`cd_heartLolly`, s, e * (31 + (i % 2) * 2), 9 + (i % 2) * 3, { yaw: e * -0.25, tilt: e * 0.04 }])),
];
