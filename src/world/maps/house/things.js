import { rng } from '../../../core/noise.js';
import { M, TAU, V, ngon, pose } from './kit.js';

// Things that turn up in more than one room. Everything stands on y = 0 with its front towards +z.
export const RED = [0.62, 0.055, 0.045], ORANGE = [0.78, 0.25, 0.035], YELLOW = [0.84, 0.54, 0.055], GREEN = [0.10, 0.36, 0.13], TEAL = [0.035, 0.30, 0.31], BLUE = [0.055, 0.16, 0.50], PLUM = [0.27, 0.07, 0.24], ROSE = [0.72, 0.26, 0.28], IVORY = [0.78, 0.72, 0.58], INK = [0.035, 0.04, 0.06], BEECH = [0.70, 0.49, 0.27], CARD = [0.52, 0.35, 0.19];
export const PAINTS = [RED, YELLOW, GREEN, BLUE, ORANGE, TEAL];
const COVERS = [[0.33, 0.045, 0.045], [0.05, 0.13, 0.24], [0.08, 0.20, 0.11], [0.46, 0.30, 0.10], [0.22, 0.09, 0.055], [0.52, 0.46, 0.34], [0.10, 0.10, 0.12], [0.36, 0.13, 0.05], [0.04, 0.22, 0.23], [0.28, 0.06, 0.17]];

export const wood = (k, tint = BEECH, gloss = 0.42, seed = 0) => k.use(M.WOOD, { tint, gloss, seed, density: 2 });
export const brass = (k, gloss = 0.72) => k.use(M.METAL, { tint: [0.86, 0.60, 0.27], gloss, density: 2 });

// A book lying on its back: `w` across the page, `h` from head to foot, `d` thick. Its spine is on the left.
export function book(k, w, h, d, { tint = null, seed = 0, bands = true } = {}) {
  const r = rng(Math.floor(seed * 9973) + 7), cover = tint ?? r.pick(COVERS), t = Math.min(0.42, d * 0.12), gold = [0.80, 0.55, 0.20];
  k.use(M.PAPER, { tint: cover, gloss: 0.35 + 0.4 * r(), seed, density: 3 });
  k.box(0, 0, 0, w, t, h, { bevel: 0.12 }); k.box(0, d - t, 0, w, t, h, { bevel: 0.12 });
  // The spine is a shallow arch over the pages.
  const arc = Array.from({ length: 5 }, (_, i) => { const a = (i / 4) * Math.PI; return [-w / 2 - Math.sin(a) * d * 0.16, d / 2 - (Math.cos(a) * d) / 2]; });
  k.patch(arc.map(([x, y]) => [[x, y, -h / 2], [x, y, h / 2]]));
  k.use(M.PAPER, { tint: [0.76, 0.70, 0.56], size: 1, seed, density: 3 });
  const x0 = -w / 2 + t, x1 = w / 2 - 0.55, z = h / 2 - 0.45, a = t, b = d - t;
  k.face([x0, a, z], [x1, a, z], [x1, b, z], [x0, b, z]).face([x1, a, -z], [x0, a, -z], [x0, b, -z], [x1, b, -z]).face([x1, a, z], [x1, a, -z], [x1, b, -z], [x1, b, z]);
  if (!bands || !k.full) return;
  k.trim(() => {
    k.use(M.METAL, { tint: gold, gloss: 0.5, density: 4 });
    const y = d / 2, at = -w / 2 - d * 0.165, band = (from, to, high) => k.face([at, y - high / 2, from], [at, y - high / 2, to], [at, y + high / 2, to], [at, y + high / 2, from]);
    for (const q of [-0.40, -0.34, 0.30, 0.38]) if (r() < 0.75) band(h * q, h * q + 0.28, d * 0.86);
    k.use(M.PAPER, { tint: r() < 0.5 ? [0.72, 0.60, 0.38] : cover.map((c) => c * 0.45), gloss: 0.3, seed, density: 4 }); band(-h * 0.24, -h * (0.02 + 0.08 * r()), d * 0.72);
  });
}

// A row of books along x from a to b on a shelf, spines to the front. They lean where there is room.
export function row(k, a, b, high, deep, seed, { tint = null } = {}) {
  const r = rng(seed); let x = a;
  while (x < b - 1.4) {
    const d = Math.min(b - x, r.range(1.5, 4.6)), h = Math.min(high, high * r.range(0.68, 0.98)), w = Math.min(deep, h * r.range(0.62, 0.78)), lean = b - x - d < 6 && x > a + 8 ? -0.16 : 0;
    k.within(pose(x + d / 2, 0, deep / 2 - w / 2 - r.range(0.2, 1.4), 0, 0, lean), () => k.within(pose(0, h / 2, 0).multiply(pose(0, 0, 0, 0, Math.PI / 2, 0)).multiply(pose(0, 0, 0, Math.PI / 2, 0, 0)).multiply(pose(-0, 0, 0, 0, 0, 0)), () => k.within(pose(0, 0, 0, 0, 0, Math.PI / 2).multiply(pose(0, -d / 2, 0)), () => book(k, w, h, d, { seed: r(), tint }))));
    x += d + 0.12 + (r() < 0.06 ? r.range(1, 3) : 0);
  }
}

// A few books piled up, each turned a little.
export function pile(k, sizes, seed) { const r = rng(seed); let y = 0; for (const [w, h, d] of sizes) { k.at(r.range(-1, 1), y, r.range(-1, 1), r.range(-0.35, 0.35), () => book(k, w, h, d, { seed: r() })); y += d + 0.05; } return y; }

// Shelves in a frame: `w` wide, `h` high, `d` deep, open at the front. `fill` puts things on each board.
export function shelves(k, w, h, d, boards, { tint = [0.80, 0.78, 0.72], gloss = 0.4, kind = M.PAINT, posts = 0, back = true, fill = null } = {}) {
  const t = 2.0, stuff = () => k.use(kind, { tint, gloss, density: 2 });
  stuff();
  k.firm(() => {
    for (const s of [-1, 1]) k.box(s * (w / 2 - t / 2), 0, 0, t, h, d, { bevel: 0.3 });
    k.box(0, h - t, 0, w + 2, t, d + 1.4, { bevel: 0.4 }); k.box(0, 0, -0.6, w - t * 2, 4.5, d - 2, { skip: 'lru' });
    if (back) k.face([-w / 2 + t, 4, -d / 2 + 0.4], [w / 2 - t, 4, -d / 2 + 0.4], [w / 2 - t, h - t, -d / 2 + 0.4], [-w / 2 + t, h - t, -d / 2 + 0.4]);
    for (let i = 1; i <= posts; i++) k.box(-w / 2 + (w * i) / (posts + 1), 4.5, -0.3, 1.6, h - 4.5 - t, d - 1.2, { bevel: 0.25, skip: 'tu' });
    for (const y of boards) k.box(0, y, -0.2, w - t * 2, 1.7, d - 0.8, { bevel: 0.25, skip: 'lr' });
  });
  if (!fill) return;
  const cells = posts + 1, wide = w / cells, tops = [4.5, ...boards.map((y) => y + 1.7)], lids = [...boards, h - t];
  tops.forEach((y, j) => { for (let i = 0; i < cells; i++) k.at(0, y, 0, 0, () => fill(-w / 2 + wide * i + t, -w / 2 + wide * (i + 1) - t * 0.6, lids[j] - y - 0.4, d - 3, i, j)); });
}

// Turned wooden post for stairs. `r` is its thickest place, `h` its height.
export function baluster(k, h, r, sides = 10) {
  k.box(0, 0, 0, r * 1.9, h * 0.13, r * 1.9, { bevel: 0.25, skip: 'u' });
  k.turned([[r * 0.95, 0.13], [r * 0.62, 0.15], [r * 0.95, 0.175], [r * 0.55, 0.20], [r * 0.80, 0.27], [r * 0.98, 0.34], [r * 0.80, 0.42], [r * 0.52, 0.56], [r * 0.46, 0.68], [r * 0.70, 0.74], [r * 0.48, 0.77], [r * 0.80, 0.80], [r * 0.90, 0.82]].map(([a, y]) => [a, y * h]), sides, { crease: 1.1 });
  k.box(0, h * 0.82, 0, r * 1.8, h * 0.18, r * 1.8, { bevel: 0.25, skip: 'tu' });
}
export function newel(k, h, r) {
  k.box(0, 0, 0, r * 2.4, h * 0.16, r * 2.4, { bevel: 0.6, skip: 'u' }); k.box(0, h * 0.16, 0, r * 2, h * 0.66, r * 2, { bevel: 0.5, skip: 'tu' });
  k.box(0, h * 0.82, 0, r * 2.5, h * 0.035, r * 2.5, { bevel: 0.4 }); k.box(0, h * 0.855, 0, r * 2, h * 0.06, r * 2, { bevel: 0.4 });
  k.turned([[r * 0.95, h * 0.915], [r * 0.6, h * 0.93], [r * 0.6, h * 0.945]], 18); k.ball(0, h * 0.945 + r * 1.12, 0, r * 1.25, 22);
}

// A frame on a wall with something in it: `w` by `h` inside.
export function framed(k, w, h, picture, { tint = [0.45, 0.28, 0.10], metal = false, wide = 4, mat = 5 } = {}) {
  const stuff = () => (metal ? k.use(M.METAL, { tint: [0.82, 0.58, 0.26], gloss: 0.5, density: 2 }) : k.use(M.WOOD, { tint, gloss: 0.5, density: 2 })), a = w / 2 + mat, b = h / 2 + mat, edge = [[0, 0], [0.4, 1.6], [wide * 0.35, 2.4], [wide * 0.6, 1.7], [wide * 0.8, 2.1], [wide, 1.2], [wide, 0]];
  stuff();
  const c = [[-a, -b], [a, -b], [a, b], [-a, b]];
  // Four mitred sides, each a strip along the outline of the moulding.
  for (let i = 0; i < 4; i++) {
    const p = c[i], q = c[(i + 1) % 4], grow = ([x, y], o) => [x + Math.sign(x) * o, y + Math.sign(y) * o];
    for (let j = 0; j < edge.length - 1; j++) { const [o0, z0] = edge[j], [o1, z1] = edge[j + 1], A = grow(q, o0), B = grow(p, o0), C = grow(p, o1), D = grow(q, o1); k.face([A[0], A[1], z0], [B[0], B[1], z0], [C[0], C[1], z1], [D[0], D[1], z1]); }
  }
  if (mat) { k.use(M.PAPER, { tint: [0.80, 0.77, 0.68], density: 3 }); k.sheet(c, [[[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]], (x, y) => [x, y, 0.5]); }
  k.use(M.ART, { tint: [1, 1, 1], size: picture, gloss: 0.5, density: 3 });
  k.patch([[[-w / 2, -h / 2, 0.35], [w / 2, -h / 2, 0.35]], [[-w / 2, h / 2, 0.35], [w / 2, h / 2, 0.35]]], { uv: (i, j) => [i, j] });
}

// Pencils and crayons lie along x. A hexagon, a cone of bare wood and a point.
export function pencil(k, long, r, tint, crayon = false) {
  const ring = (x, s, n = 6) => ngon(r * s, n, 0.5).map(([a, b]) => [x, a, b]);
  if (crayon) { k.use(M.PAPER, { tint, seed: tint[0], density: 2 }); k.skin([ring(0, 1, 10), ring(long * 0.80, 1, 10)]); k.use(M.GLOSS, { tint, gloss: 0.25, density: 2 }); k.skin([ring(long * 0.80, 0.9, 10), ring(long * 0.86, 0.9, 10), ring(long, 0.34, 10), ring(long + 0.05, 0.001, 10)]); k.skin([ring(-0.02, 0.001, 10), ring(0, 0.9, 10), ring(long * 0.06, 0.9, 10)]); return; }
  k.use(M.GLOSS, { tint, gloss: 0.6, density: 2 }); k.skin([ring(long * 0.10, 1), ring(long * 0.90, 1)], { crease: 9 });
  k.use(M.WOOD, { tint: BEECH, gloss: 0.1, density: 2 }); k.skin([ring(long * 0.90, 1), ring(long * 0.975, 0.28)]);
  k.use(M.GLOSS, { tint: tint.map((c) => c * 0.6), gloss: 0.3, density: 2 }); k.skin([ring(long * 0.975, 0.28), ring(long, 0.01)]);
  k.use(M.METAL, { tint: [0.80, 0.62, 0.34], gloss: 0.6, density: 2 }); k.skin([ring(long * 0.045, 1.02, 10), ring(long * 0.10, 1.02, 10)]);
  k.use(M.GLOSS, { tint: [0.74, 0.30, 0.30], gloss: 0.1, density: 2 }); k.skin([ring(-0.02, 0.01, 10), ring(0, 0.85, 10), ring(long * 0.045, 0.92, 10)]);
}

// A cardboard box with its flaps open or taped shut.
export function carton(k, w, h, d, { open = false, tint = CARD, seed = 0 } = {}) {
  const stuff = () => k.use(M.PAPER, { tint, seed, density: 3 });
  stuff();
  k.firm(() => {
    if (!open) return void k.box(0, 0, 0, w, h, d, { bevel: 0.3, skip: 'u' });
    const a = w / 2, b = d / 2;
    for (const q of [[[-a, 0, b], [a, 0, b], [a, h, b], [-a, h, b]], [[a, 0, -b], [-a, 0, -b], [-a, h, -b], [a, h, -b]], [[a, 0, b], [a, 0, -b], [a, h, -b], [a, h, b]], [[-a, 0, -b], [-a, 0, b], [-a, h, b], [-a, h, -b]]]) k.face(...q, { twoSided: true });
    k.face([-a, 0.2, b], [a, 0.2, b], [a, 0.2, -b], [-a, 0.2, -b]);
    // Flaps fall outwards by different amounts.
    const f = d * 0.46, flap = (p, q, out, drop) => k.face(p, q, [q[0] + out[0], q[1] - drop, q[2] + out[2]], [p[0] + out[0], p[1] - drop, p[2] + out[2]], { twoSided: true });
    flap([a, h, b], [-a, h, b], [0, 0, f * 0.86], f * 0.4); flap([-a, h, -b], [a, h, -b], [0, 0, -f * 0.7], f * 0.62); flap([a, h, -b], [a, h, b], [f * 0.62, 0, 0], f * 0.7); flap([-a, h, b], [-a, h, -b], [-f * 0.9, 0, 0], f * 0.15);
  });
  if (!open) { k.use(M.GLOSS, { tint: [0.62, 0.46, 0.26], gloss: 0.5, density: 3 }); k.face([-1.9, h + 0.06, d / 2], [1.9, h + 0.06, d / 2], [1.9, h + 0.06, -d / 2], [-1.9, h + 0.06, -d / 2]); k.face([-1.9, h * 0.74, d / 2 + 0.06], [1.9, h * 0.74, d / 2 + 0.06], [1.9, h, d / 2 + 0.06], [-1.9, h, d / 2 + 0.06]); }
}

// A plant in a pot. Each leaf is a bent blade.
export function leaves(k, n, seed, { long = 30, wide = 7, rise = 1.0, droop = 0.8, tint = [0.10, 0.24, 0.07], from = 0, spread = 1 } = {}) {
  const r = rng(seed);
  k.use(M.LEAF, { tint, gloss: 0.5, density: 3 });
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r.range(-0.3, 0.3), l = long * r.range(0.65, 1.1), up = rise * r.range(0.6, 1.2), w = wide * r.range(0.75, 1.15), rows = [], S = 6;
    for (let j = 0; j <= S; j++) { const t = j / S, out = (0.10 + t * 0.95 * spread) * l, y = from + l * (up * t - droop * t * t), half = w * Math.sin(Math.min(1, t * 1.06 + 0.04) * Math.PI) ** 0.7 * 0.5 + 0.05, x = V(Math.cos(a), 0, Math.sin(a)), s = V(-Math.sin(a), 0, Math.cos(a)); rows.push([-1, 0, 1].map((e) => [x.x * out + s.x * e * half, y + Math.abs(e) * half * 0.35, x.z * out + s.z * e * half])); }
    k.patch(rows, { uv: (p, q) => [p / 2, q / S], twoSided: true });
  }
}
export function pot(k, r, h, tint = [0.52, 0.22, 0.12], gloss = 0) {
  k.use(gloss ? M.GLOSS : M.STONE, { tint, gloss, density: 2 });
  k.firm(() => k.turned([[r * 0.62, 0], [r * 0.66, 0], [r * 0.90, h * 0.80], [r, h * 0.80], [r, h], [r * 0.88, h], [r * 0.84, h * 0.82]], 24));
  k.use(M.RUG, { tint: [0.10, 0.06, 0.035], density: 3 }); k.at(0, h * 0.86, 0, 0, () => k.turned([[r * 0.86, 0], [r * 0.4, 0.5], [0.001, 0.8]], 14));
}
export { COVERS, TAU };
