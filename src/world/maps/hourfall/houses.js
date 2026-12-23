import { ngon } from '../skyline/kit.js';
import { LIME, M, PALE, SOOT, TAU, apexOf, brass, circle, gilt, iron, lamp, lancet, lead, slate, stone, wood } from './mason.js';

// Houses of the old town. The street front stands on z = 0 and looks along +z, the ground is y = 0.
const TILE = [0.40, 0.155, 0.085], SLATED = [0.15, 0.16, 0.19];
// Slot 1 lets every copy pick its own colour wash, see masonry.js.
const wash = (k, seed) => k.use(M.PLASTER, { tint: [0.6, 0.5, 0.36], slot: 1, seed });
const panes = (k, seed, w = 2.9, h = 3.9) => k.use(M.WINDOW, { tint: [0.6, 0.5, 0.36], slot: 1, seed, w, h });
const FLOOR = 3.9, GROUND = 5.2;

function dormer(k, x, y, z, seed, tint, detail) {
  k.at(x, y, z, 0, (q) => {
    panes(q, seed, 1.9, 2.3); q.face([-0.95, 0, 0], [0.95, 0, 0], [0.95, 2.3, 0], [-0.95, 2.3, 0]);
    wash(q, seed); q.face([-0.95, 0, -2.6], [-0.95, 0, 0], [-0.95, 2.3, 0], [-0.95, 2.3, -2.6]).face([0.95, 0, 0], [0.95, 0, -2.6], [0.95, 2.3, -2.6], [0.95, 2.3, 0]).face([-0.95, 2.3, 0], [0.95, 2.3, 0], [0, 3.4, 0], [-0.95, 2.3, 0]);
    slate(q, tint, seed); q.face([1.25, 2.1, 0.3], [1.25, 2.1, -3.6], [0, 3.6, -3.6], [0, 3.6, 0.3]).face([-1.25, 2.1, -3.6], [-1.25, 2.1, 0.3], [0, 3.6, 0.3], [0, 3.6, -3.6]);
    if (detail > 1) { stone(q, PALE); q.brick(0, -0.06, 0.12, 2.2, 0.16, 0.3); }
  });
}
function chimney(k, x, y, z, high, detail) {
  stone(k, [0.36, 0.19, 0.13], { w: 0.52, h: 0.19 }); k.brick(x, y + high / 2, z, 1.5, high, 0.95, { skip: 'u' });
  if (!detail) return;
  stone(k, PALE); k.brick(x, y + high + 0.1, z, 1.75, 0.22, 1.2);
  if (detail > 1) for (const s of [-0.42, 0.42]) k.at(x + s, y + high + 0.2, z, 0, (q) => { q.use(M.PLASTER, { tint: [0.42, 0.20, 0.12] }); q.turned([[0.22, 0], [0.17, 0.9], [0.21, 0.95]], 8); });
}

// Outline of a gable that stands on the eaves, w wide.
const GABLES = {
  plain: (w, rise) => [[w / 2, 0], [0, rise], [-w / 2, 0]],
  step: (w, rise) => { const n = 5, right = Array.from({ length: n }, (_, i) => [[(w / 2) * (1 - i / n), (rise * i) / n + 1.0], [(w / 2) * (1 - (i + 1) / n) + 0.02, (rise * i) / n + 1.0]]).flat(); return [[w / 2, 0], ...right.slice(0, -1), [w / 2 / n, rise + 1.4], [-w / 2 / n, rise + 1.4], ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y]), [-w / 2, 0]]; },
  bell: (w, rise) => { const right = [[0.5, 0], [0.5, 0.10], [0.43, 0.16], [0.335, 0.27], [0.30, 0.42], [0.315, 0.50], [0.25, 0.54], [0.205, 0.64], [0.19, 0.78], [0.20, 0.84], [0.14, 0.92], [0.07, 1.05], [0, 1.10]]; return [...right, ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x * w, y * rise]); },
};

export function house(k, { w, d, floors, top, seed, roof = TILE, arcade = false }, detail = 2) {
  const eave = GROUND + floors * FLOOR, half = w / 2, hw = 2.9, cells = Math.max(1, Math.round(w / hw)), cell = w / cells, o = { solid: true };
  // Ground floor of dressed stone: an arcade to walk under, or shops.
  if (detail > 1) {
    const bays = Math.max(2, Math.round(w / 4.6)), bw = w / bays, arches = Array.from({ length: bays }, (_, i) => lancet(bw - 1.3, 0.02, arcade ? 2.4 : 2.7, { sharp: arcade ? 0.52 : 0.6, n: 5, x: -half + (i + 0.5) * bw }));
    stone(k, PALE, { w: 1.5, h: 0.62 }); k.sheet([[-half, 0], [half, 0], [half, GROUND], [-half, GROUND]], arches, (x, y) => [x, y, 0], { solid: false });
    const deep = arcade ? 3.2 : 0.55;
    for (const a of arches) { stone(k, PALE, { w: 1.2, h: 0.62 }); k.reveal(a, a, -deep, 0); }
    k.use(M.WINDOW, { tint: [0.24, 0.14, 0.08], seed: seed + 0.7, w: bw / 2, h: 4.2 }); k.face([-half, 0, -deep], [half, 0, -deep], [half, 4.2, -deep], [-half, 4.2, -deep]);
    k.ghost((q) => q.face([-half, 0, 0], [half, 0, 0], [half, GROUND, 0], [-half, GROUND, 0], o));
  } else { stone(k, PALE, { w: 1.5, h: 0.62 }); k.face([-half, 0, 0], [half, 0, 0], [half, GROUND, 0], [-half, GROUND, 0], o); }
  panes(k, seed); k.wall(-half, 0, half, 0, GROUND, eave, { solid: true }); k.wall(half, -d, -half, -d, 0, eave, { solid: true });
  wash(k, seed); k.face([half, 0, 0], [half, 0, -d], [half, eave, -d], [half, eave, 0], o).face([-half, 0, -d], [-half, 0, 0], [-half, eave, 0], [-half, eave, -d], o);
  if (detail) {
    stone(k, PALE, { w: 1.8, h: 0.5 });
    k.brick(0, GROUND + 0.1, 0.16, w + 0.1, 0.42, 0.34).brick(0, eave - 0.25, 0.34, w + 0.3, 0.6, 0.7);
    if (detail > 1) {
      k.row(Math.round(w / 0.85), -half + 0.5, half - 0.5, (q, x) => q.brick(x, eave - 0.72, 0.22, 0.32, 0.34, 0.42, { skip: 'bt' }));
      for (const s of [-1, 1]) for (let y = GROUND + 0.6, i = 0; y < eave - 1; y += 0.62, i++) k.brick(s * (half - (i % 2 ? 0.28 : 0.42)), y, 0.05, i % 2 ? 0.56 : 0.84, 0.54, 0.12, { skip: 'b' });
      // A sill under every window and a hood over it, straight or pointed by turns.
      for (let f = 0; f < floors; f++) for (let c = 0; c < cells; c++) {
        const x = -half + (c + 0.5) * cell, y = GROUND + f * FLOOR;
        k.brick(x, y + 0.72, 0.15, cell * 0.62, 0.16, 0.34, { skip: 'b' });
        if ((f + Math.round(seed * 10)) % 2) k.brick(x, y + 3.24, 0.17, cell * 0.66, 0.2, 0.38, { skip: 'b' });
        else for (const s of [-1, 1]) k.bar([x + s * cell * 0.34, y + 3.12, 0.16], [x, y + 3.56, 0.16], 0.10);
      }
    }
  }
  const pick = GABLES[top];
  if (pick) {
    const rise = w * 0.62, front = pick(w, rise), line = front.map(([x, y]) => [x, y + eave]);
    for (const [z, flip, shape] of [[0, false, line], [-d, true, GABLES.plain(w, rise).map(([x, y]) => [x, y + eave])]]) { wash(k, seed); k.sheet(shape, [], (x, y) => [x, y, z], { flip }); }
    if (top !== 'plain') { wash(k, seed); k.sheet(line, [], (x, y) => [x, y, -0.7], { flip: true, solid: false }); stone(k, PALE, { w: 0.9, h: 0.4 }); if (detail) k.reveal([...line].reverse(), [...line].reverse(), -0.85, 0.15); }
    if (detail) {
      panes(k, seed + 0.2, 2.6, 3.2);
      for (const [y, n] of [[eave + 0.3, 2], [eave + 3.9, 1]]) if (y + 3.4 < eave + rise * 0.86) k.face([-1.3 * n, y, 0.03], [1.3 * n, y, 0.03], [1.3 * n, y + 3.2, 0.03], [-1.3 * n, y + 3.2, 0.03]);
      if (detail > 1) { stone(k, PALE); k.bead(line, 0.12, 0.17, { n: 5 }); if (top === 'bell') k.at(0, eave + rise * 1.1, -0.3, 0, (q) => q.turned([[0.25, 0], [0.42, 0.4], [0.18, 0.8], [0.4, 1.2], [0.05, 1.9]], 10)); }
    }
    slate(k, roof, seed);
    const e = 0.45;
    k.face([half + e, eave - e * 1.2, -0.7], [half + e, eave - e * 1.2, -d], [0, eave + rise, -d], [0, eave + rise, -0.7], o).face([-half - e, eave - e * 1.2, -d], [-half - e, eave - e * 1.2, -0.7], [0, eave + rise, -0.7], [0, eave + rise, -d], o);
    if (detail) { chimney(k, half * 0.45, eave + rise * 0.45, -d * 0.4, rise * 0.62, detail); chimney(k, -half * 0.5, eave + rise * 0.4, -d * 0.72, rise * 0.62, detail); }
  } else {
    // Eaves to the street. A mansard breaks halfway up and is steep below.
    const steep = top === 'mansard', y1 = eave + (steep ? 4.6 : d * 0.46), in1 = steep ? 1.7 : d / 2, y2 = steep ? y1 + (d / 2 - in1) * 0.34 : y1, e = 0.5;
    slate(k, roof, seed);
    k.face([-half - 0.2, eave - 0.1, e], [half + 0.2, eave - 0.1, e], [half + 0.2, y1, -in1], [-half - 0.2, y1, -in1], o).face([half + 0.2, eave - 0.1, -d - e], [-half - 0.2, eave - 0.1, -d - e], [-half - 0.2, y1, -d + in1], [half + 0.2, y1, -d + in1], o);
    if (steep) k.face([-half - 0.2, y1, -in1], [half + 0.2, y1, -in1], [half + 0.2, y2, -d / 2], [-half - 0.2, y2, -d / 2], o).face([half + 0.2, y1, -d + in1], [-half - 0.2, y1, -d + in1], [-half - 0.2, y2, -d / 2], [half + 0.2, y2, -d / 2], o);
    wash(k, seed);
    for (const s of [-1, 1]) { const p = [[0, eave], [-in1, y1], [-d / 2, y2], [-d + in1, y1], [-d, eave]].map(([z, y]) => [s * half, y, z]); const q = s > 0 ? p : [...p].reverse(); k.face(q[0], q[4], q[3], q[1], o).face(q[1], q[3], q[2], q[1], o); }
    if (detail) {
      for (let c = 0; c < cells; c += steep ? 1 : 2) { const x = -half + (c + (steep || cells < 2 ? 0.5 : 1)) * cell; if (Math.abs(x) < half - 1) dormer(k, x, eave + (steep ? 0.7 : 1.0), steep ? -0.25 : -0.9, seed + c, roof, detail); }
      for (const s of [-1, 1]) chimney(k, s * (half - 1.2), (steep ? y1 : eave + d * 0.2), -d * 0.5 + s, (steep ? 3.4 : d * 0.32), detail);
    }
  }
  return k;
}

const box = (w, d, floors, top, seed, roof, arcade) => ({ w, d, floors, top, seed, roof, arcade });
export const HOUSES = [
  box(12.5, 15, 3, 'step', 0.11, TILE), box(15, 16, 3, 'bell', 0.23, TILE, true), box(18, 15, 4, 'mansard', 0.37, SLATED), box(11.5, 15, 4, 'plain', 0.41, TILE), box(17.5, 16, 3, 'eaves', 0.53, TILE, true),
  box(14.5, 15, 4, 'bell', 0.67, SLATED), box(20.5, 17, 4, 'mansard', 0.71, SLATED, true), box(13, 15, 2, 'step', 0.83, TILE, true), box(16, 15, 5, 'eaves', 0.93, TILE), box(14, 16, 4, 'step', 1.07, SLATED),
];

// ---- bigger things ----
const spire = (k, r, y, high, sides, tint, detail) => {
  slate(k, tint, 0.4, 0.8, 0.6); k.skin([[r, y], [r * 0.62, y + high * 0.30], [r * 0.30, y + high * 0.66], [0.12, y + high]].map(([a, b]) => ngon(a, sides).map(([x, z]) => [x, b, z]).reverse()), { solid: true });
  if (detail) { gilt(k); k.at(0, y + high, 0, 0, (q) => q.turned([[0.1, 0], [0.8, 0.8], [0.8, 1.5], [0.12, 2.3], [0.05, 5.5]], 12)); }
};
const lights = (k, w, y0, ys, z, detail, x = 0, solid = false) => { const o = lancet(w, y0, ys, { n: detail > 1 ? 6 : 3, x }); lead(k, 0.8); k.sheet(o, [], (u, y) => [u, y, z], { solid }); stone(k, PALE, { w: 1.0, h: 0.8 }); if (detail) { k.bead(o, z + 0.12, 0.34, { n: 5, closed: true }); if (w > 3) k.bar([x, y0, z + 0.1], [x, apexOf(w, ys) - 0.3, z + 0.1], 0.14); } };

// A church with two towers, after the one on the square in Prague.
export function church(k, detail = 2) {
  const o = { solid: true }, W = 17, T = 11.5, H = 58;
  stone(k, SOOT, { w: 1.8, h: 0.9 }); k.box(0, 0, -34, W * 2, 27, 44, o);
  slate(k, SLATED, 0.2); k.face([W + 0.7, 26.4, -12], [W + 0.7, 26.4, -56], [0, 51, -56], [0, 51, -12], o).face([-W - 0.7, 26.4, -56], [-W - 0.7, 26.4, -12], [0, 51, -12], [0, 51, -56], o);
  stone(k, LIME, { w: 1.8, h: 0.9 }); k.sheet([[-W, 27], [W, 27], [0, 52]], [], (x, y) => [x, y, -11.9]).sheet([[-W, 27], [W, 27], [0, 52]], [], (x, y) => [x, y, -56], { flip: true });
  lights(k, 8, 10, 24, -11.8, detail); k.at(0, 0, -11.7, 0, (q) => lights(q, 5, 33, 37, 0, detail));
  for (const s of [-1, 1]) {
    for (let z = -18; z > -56; z -= 8.5) k.at(s * (W + 0.02), 0, z, s * Math.PI / 2, (q) => { lights(q, 3.6, 6, 17, 0.02, detail); stone(q, LIME, { w: 1.4, h: 0.8 }); q.brick(4.2, 11, 1.0, 1.6, 22, 2.2, { solid: true }); });
    k.at(s * (W - T / 2 + 2.6), 0, -6.2, 0, (q) => {
      stone(q, LIME, { w: 1.8, h: 0.9 }); q.box(0, 0, 0, T, H, T, o);
      stone(q, PALE); if (detail) for (const y of [16, 33, 45, H - 0.6]) q.brick(0, y, 0, T + 1, 0.8, T + 1);
      for (let i = 0; i < 4; i++) q.at(0, 0, 0, (i * Math.PI) / 2, (p) => { lights(p, 2.6, 20, 27, T / 2 + 0.03, detail); for (const x of [-2.2, 2.2]) lights(p, 2.2, 47, 52, T / 2 + 0.03, detail, x); });
      spire(q, 5.6, H, 30, 8, [0.075, 0.078, 0.092], detail);
      for (const x of [-1, 1]) for (const z of [-1, 1]) q.at((x * T) / 2, H - 2, (z * T) / 2, 0, (p) => { stone(p, PALE); p.box(0, 0, 0, 1.8, 6, 1.8); spire(p, 1.5, 6, 11, 6, [0.075, 0.078, 0.092], detail); });
      if (detail > 1) for (let i = 0; i < 4; i++) q.at(0, H + 7, 0, (i * Math.PI) / 2, (p) => { p.at(0, 0, 4.1, 0, (u) => { stone(u, PALE); u.box(0, 0, 0, 1.3, 3, 1.3); spire(u, 1.1, 3, 6.5, 6, [0.075, 0.078, 0.092], 1); }); });
    });
  }
  return k;
}

// A round church under a copper dome.
export function dome(k, detail = 2) {
  const o = { solid: true }, n = detail > 1 ? 24 : 12, R = 17;
  stone(k, PALE, { w: 2.0, h: 1.0 }); k.box(0, 0, -20, 46, 24, 40, o); k.brick(0, 24.4, -20, 48, 1.3, 42).brick(0, 5, -20, 47, 0.8, 41);
  k.at(0, 24, -20, 0, (q) => {
    stone(q, LIME, { w: 1.8, h: 0.9 }); q.turned([[R, 0], [R, 15]], n, { solid: true, smooth: true }); stone(q, PALE); q.turned([[R, 14.4], [R + 1.4, 15.2], [R + 1.4, 16.4], [R - 0.4, 16.8]], n);
    q.use(M.COPPER); q.turned(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 0.46; return [Math.cos(a) * (R - 0.5), 16.6 + Math.sin(a) * 19]; }), n, { solid: true });
    stone(q, PALE); q.at(0, 35.0, 0, 0, (p) => { p.turned([[3.0, 0], [3.0, 5.6], [3.7, 6.0], [3.7, 6.7]], 12, { solid: true }); p.use(M.COPPER); p.turned([[3.3, 6.7], [2.8, 8.8], [1.1, 10.6], [0.2, 13.5]], 12); gilt(p); p.at(0, 13.4, 0, 0, (u) => u.turned([[0.1, 0], [0.7, 0.7], [0.7, 1.3], [0.1, 2], [0.05, 5]], 10)); });
    for (let i = 0; i < 12; i++) q.at(0, 0, 0, (i / 12) * TAU, (p) => { if (i % 2) lights(p, 3.0, 3, 9.5, R + 0.05, detail); else { stone(p, PALE); p.brick(0, 7.2, R + 0.5, 1.5, 14.4, 1.4); } });
  });
  // The front: six columns under a pediment.
  stone(k, PALE, { w: 2, h: 1 }); for (let i = 0; i < 6; i++) k.at(-12.5 + i * 5, 0, 5, 0, (q) => q.turned([[1.6, 0], [1.6, 0.8], [1.15, 1.4], [1.0, 15], [1.5, 16.2], [1.6, 17]], detail > 1 ? 14 : 8, { solid: true }));
  k.brick(0, 18.2, 3, 30, 2.4, 9, { solid: true }).sheet([[-15.5, 19.4], [15.5, 19.4], [0, 27]], [], (x, y) => [x, y, 7.3]); k.use(M.COPPER); k.face([15.8, 19.3, 7.6], [15.8, 19.3, -2], [0, 27.4, -2], [0, 27.4, 7.6], o).face([-15.8, 19.3, -2], [-15.8, 19.3, 7.6], [0, 27.4, 7.6], [0, 27.4, -2], o);
  if (detail) for (const x of [-9, 0, 9]) lights(k, 3.6, 1.5, 9, 0.06, detail, x);
  return k;
}

// The gate you fly in by: two round towers and an arch over the road. `gap` is the road's width.
export function gate(k, detail = 2, gap = 50) {
  const o = { solid: true }, n = detail > 1 ? 18 : 10, H = 62, spring = 40;
  const arch = lancet(gap, 0, spring, { n: detail > 1 ? 9 : 5, sharp: 0.62 }), top = apexOf(gap, spring, 0.62) + 7;
  for (const [z, flip] of [[4, false], [-4, true]]) { stone(k, LIME, { w: 2.4, h: 1.1 }); k.sheet([[-gap / 2 - 6, 0], [gap / 2 + 6, 0], [gap / 2 + 6, top], [-gap / 2 - 6, top]], [arch], (x, y) => [x, y, z], { flip }); }
  stone(k, PALE, { w: 1.6, h: 1.1 }); k.reveal(arch, arch, -4, 4, o); k.brick(0, top + 0.4, 0, gap + 6, 1.2, 9.6, o);
  if (detail) { k.bead(arch.slice(1), 4.2, 0.6).bead(arch.slice(1), -4.2, 0.6); stone(k, LIME, { w: 1.4, h: 0.8 }); for (const z of [-4.3, 4.3]) k.row(15, -gap / 2 + 1, gap / 2 - 1, (q, x) => q.brick(x, top + 2.4, z, 1.9, 2.8, 0.9)); }
  for (const s of [-1, 1]) k.at(s * (gap / 2 + 9), 0, 0, 0, (q) => {
    stone(q, LIME, { w: 2.2, h: 1.1 }); q.turned([[11, 0], [9.6, 8], [9.2, H]], n, { solid: true }); stone(q, PALE); q.turned([[9.2, H - 1], [10.8, H + 1.5], [10.8, H + 5], [9.8, H + 5]], n); if (detail) q.turned([[9.9, 7.4], [10.3, 8], [9.6, 8.8]], n).turned([[9.25, 34], [9.8, 34.5], [9.25, 35.2]], n);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; if (detail) { q.at(0, 0, 0, a, (p) => { stone(p, LIME, { w: 1.4, h: 0.8 }); p.brick(0, H + 6.4, 10.3, 2.8, 2.8, 0.9); if (i % 3 === 1) { stone(p, SOOT); const slit = lancet(1.3, 44, 48, { n: 3 }); p.sheet(slit, [], (x, y) => [x, y, 9.35], { solid: false }); } }); } }
    spire(q, 9.4, H + 5, 27, 12, [0.13, 0.14, 0.17], detail);
  });
  return k;
}

// A lamp post with two lanterns.
export function post(k) {
  iron(k, [0.045, 0.055, 0.050]);
  k.turned([[0.42, 0], [0.42, 0.5], [0.24, 0.9], [0.14, 1.4], [0.09, 5.6], [0.16, 5.8], [0.07, 6.0], [0.05, 7.4]], 8).bar([-1.2, 6.2, 0], [1.2, 6.2, 0], 0.05);
  for (const x of [-1.2, 1.2]) k.at(x, 5.2, 0, 0, (q) => { iron(q, [0.045, 0.055, 0.050]); q.turned([[0.05, 1.3], [0.42, 0.95], [0.42, 0.88]].reverse(), 6); lamp(q, 6.0); q.turned([[0.16, 0], [0.32, 0.85]], 6); });
  return k;
}

// In the middle of the square: steps, a drum with statues' niches, and the column that holds a planet up. `high` is
// where its cradle sits.
export function monument(k, detail = 2, high = 22) {
  const n = detail > 1 ? 32 : 12;
  stone(k, PALE, { w: 1.8, h: 0.5 }); for (let i = 0; i < 4; i++) k.turned([[13 - i * 1.4, i * 0.5], [13 - i * 1.4, i * 0.5 + 0.5], [11.6 - i * 1.4, i * 0.5 + 0.5]], n, { solid: true, smooth: false });
  stone(k, LIME, { w: 1.4, h: 0.8 }); k.turned([[6.4, 2], [6.4, 2.8], [5.6, 3.4], [5.4, 9], [6.2, 9.8], [6.2, 10.8], [3.4, 11.6]], n, { solid: true });
  if (detail) for (let i = 0; i < 8; i++) k.at(0, 0, 0, (i / 8) * TAU, (q) => { const o = lancet(2.2, 4, 6.4, { n: 4, sharp: 0.55 }); stone(q, SOOT); q.sheet(o, [], (x, y) => [x, y, 5.62], { solid: false }); stone(q, PALE); q.bead(o, 5.7, 0.16, { n: 5, closed: true }); });
  brass(k, [0.62, 0.42, 0.20]); k.turned([[2.6, 11.4], [1.9, 12.4], [1.4, 13.4], [1.25, high - 4], [1.9, high - 3], [1.5, high - 2.2], [2.8, high - 1.0], [2.8, high]], 20, { solid: true });
  return k;
}
export { circle };

// A stone bridge over the canal, its road rising to the middle. It spans x, the water runs along z.
export function bridge(k, detail = 2, half = 13) {
  const wide = 4.4, n = detail > 1 ? 14 : 6, m = detail > 1 ? 10 : 4, reach = half + 6, high = (x) => 0.35 + 4.3 * Math.max(0, 1 - (x / reach) ** 2) ** 1.2, line = Array.from({ length: n + 1 }, (_, i) => { const x = -reach + (2 * reach * i) / n; return [x, high(x)]; });
  const holes = [[-half * 0.62, half * 0.52], [0, half * 0.62], [half * 0.62, half * 0.52]].map(([x, w]) => Array.from({ length: m + 1 }, (_, i) => { const t = (i / m) * Math.PI; return [x + Math.cos(t) * w * 0.5, Math.sin(t) * w * (x ? 0.42 : 0.52)]; }));
  for (const [z, flip] of [[wide, false], [-wide, true]]) { stone(k, LIME, { w: 1.3, h: 0.55 }); k.sheet([[-reach, 0], [reach, 0], ...[...line].reverse()], detail ? holes : [], (x, y) => [x, y, z], { flip }); }
  k.use(M.COBBLE, { tint: [0.30, 0.265, 0.225], w: 0.5, h: 0.34 });
  for (let i = 0; i < n; i++) { const [a, ya] = line[i], [b, yb] = line[i + 1]; k.face([a, ya, wide], [b, yb, wide], [b, yb, -wide], [a, ya, -wide], { solid: true }); }
  if (!detail) return k;
  stone(k, PALE, { w: 1.1, h: 0.5 });
  for (const hole of holes) k.reveal([...hole], [...hole], -wide, wide);
  for (const z of [-wide, wide]) for (let i = 0; i < n; i++) { const [a, ya] = line[i], [b, yb] = line[i + 1], t = 0.28, h = 1.05; for (const s of [-1, 1]) { const q = [[a, ya, z + s * t], [b, yb, z + s * t], [b, yb + h, z + s * t], [a, ya + h, z + s * t]]; k.face(...(s > 0 ? q : [q[1], q[0], q[3], q[2]])); } k.face([a, ya + h, z + t], [b, yb + h, z + t], [b, yb + h, z - t], [a, ya + h, z - t]); }
  if (detail > 1) for (const z of [-wide, wide]) for (const x of [-half * 0.5, half * 0.5]) k.at(x, high(x) + 1.0, z, 0, (q) => { stone(q, PALE); q.brick(0, 0.4, 0, 1.2, 0.9, 1.0); q.turned([[0.42, 0.85], [0.36, 1.3], [0.52, 1.9], [0.30, 2.5], [0.24, 2.7], [0.34, 3.0], [0.30, 3.35], [0.02, 3.5]], 10); });
  return k;
}

// A boat at its mooring, bow along +z.
export function boat(k) {
  const hull = (z, w, d) => [[-w, 0.95], [-w * 0.86, 0.25], [-w * 0.35, -d], [w * 0.35, -d], [w * 0.86, 0.25], [w, 0.95]].map(([x, y]) => [x, y + Math.max(0, Math.abs(z) - 2.2) * 0.22, z]);
  const ribs = [[-4.2, 0.55, 0.2], [-3, 1.0, 0.35], [0, 1.25, 0.4], [2.6, 1.0, 0.35], [4.6, 0.12, 0.1]].map(([z, w, d]) => hull(z, w, d));
  wood(k, [0.17, 0.085, 0.045], 0.4);
  for (let i = 0; i < ribs.length - 1; i++) for (let j = 0; j < 5; j++) k.leaf(ribs[i][j], ribs[i][j + 1], ribs[i + 1][j + 1], ribs[i + 1][j]);
  k.leaf(ribs[0][0], ribs[0][5], ribs[0][3], ribs[0][2]);
  wood(k, [0.34, 0.20, 0.10]); for (const z of [-2.6, 0, 2.2]) k.brick(0, 0.62, z, 1.9, 0.08, 0.4);
  iron(k); k.bar([0, 0.6, -3.6], [0, 2.6, -3.6], 0.04); lamp(k, 2.6); k.at(0, 2.5, -3.6, 0, (q) => q.turned([[0.02, -0.1], [0.2, 0.05], [0.2, 0.3], [0.02, 0.45]], 8));
  return k;
}
