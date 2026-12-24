import { Matrix4 } from 'three';
import { M, V, arched, rect } from './kit.js';
import { CEILING, CHEST, DOORS, FOOT, GROUND, HALL, HIGH, KITCHEN, LOFT, PARLOUR, ROOF, STEP, UP, WELL, WINDOWS } from './plan.js';

// Walls, floors, ceilings, glass and stairs. Nobody ever sees the house from behind its walls, so they have one side only.
const PALE = [0.80, 0.77, 0.70], CREAM = [0.83, 0.78, 0.66], WHITE = [0.84, 0.83, 0.79], MOSS = [0.115, 0.185, 0.145], SAGE = [0.42, 0.50, 0.40], TEAL = [0.085, 0.20, 0.215];
export const OAK = [0.52, 0.33, 0.165], PINE = [0.62, 0.42, 0.225], WALNUT = [0.19, 0.098, 0.052], BRASS = [0.86, 0.60, 0.27];
const wide = (r) => r.max[0] - r.min[0], long = (r) => r.max[2] - r.min[2], tall = (r) => r.max[1] - r.min[1];
const holesOf = (room, face) => WINDOWS.filter((w) => w.room === room && w.kind !== 'roof' && w.face[0] === face[0] && w.face[2] === face[2]);

// The four walls of a room seen from inside. `at` turns a place along a wall and a height into a point.
const WALLS = {
  north: (r) => ({ face: [0, 0, -1], from: r.min[0], len: wide(r), put: (a, y) => [r.min[0] + a, y, r.min[2]] }),
  south: (r) => ({ face: [0, 0, 1], from: -r.max[0], len: wide(r), put: (a, y) => [r.max[0] - a, y, r.max[2]] }),
  east: (r) => ({ face: [1, 0, 0], from: r.min[2], len: long(r), put: (a, y) => [r.max[0], y, r.min[2] + a] }),
  west: (r) => ({ face: [-1, 0, 0], from: -r.max[2], len: long(r), put: (a, y) => [r.min[0], y, r.max[2] - a] }),
};
// Where a point of the map lies along a wall.
const along = (r, side, x, z) => ({ north: x - r.min[0], south: r.max[0] - x, east: z - r.min[2], west: r.max[2] - z })[side];

// One wall with its holes, the reveals inside them, and what runs along its foot and its top.
function wall(k, r, side, { gaps = [], stuff, skirt = 14, cornice = 10, panel = null, thick = 16, u = 0 }) {
  const { face, len, put } = WALLS[side](r), y0 = r.min[1], high = tall(r), panes = holesOf(r.name, face).map((w) => { const a = along(r, side, w.at[0], w.at[2]); return { shape: rect(w.w, w.h, a, w.at[1] - w.h / 2 - y0), a, w: w.w, from: w.at[1] - w.h / 2 - y0, to: w.at[1] + w.h / 2 - y0, sill: true }; });
  const doors = gaps.map(({ x, z, w, h }) => ({ shape: rect(w, h, along(r, side, x, z), 0), a: along(r, side, x, z), w, h })), holes = [...panes, ...doors], at = ([a, y], deep = 0) => { const p = put(a, y0 + y); return [p[0] + face[0] * deep, p[1], p[2] + face[2] * deep]; };
  // Doorways reach the floor, so they are notches in the outline and not holes.
  const foot = doors.sort((p, q) => p.a - q.a).flatMap(({ a, w, h }) => [[a - w / 2, 0], [a - w / 2, h], [a + w / 2, h], [a + w / 2, 0]]), base = panel?.high ?? 0;
  stuff(k);
  k.shutter([[-20, -20], ...foot.map(([a, h]) => [a, h || -20]), [len + 20, -20], [len + 20, high + 20], [-20, high + 20]], panes.map((h) => h.shape), (a, y) => at([a, y], 3));
  // A window that reaches down past the rail is a notch in the wall above it and in the panels below.
  const over = panes.filter((p) => p.from < base), above = panes.filter((p) => p.from >= base), notch = (list, h) => list.sort((p, q) => p.a - q.a).flatMap((p) => [[p.a - p.w / 2, base], [p.a - p.w / 2, h(p)], [p.a + p.w / 2, h(p)], [p.a + p.w / 2, base]]);
  const upper = [[0, base], ...notch([...over.map((p) => ({ ...p, top: p.to })), ...doors.map((d) => ({ ...d, top: d.h }))], (p) => p.top), [len, base], [len, high], [0, high]];
  k.firm(() => {
    k.sheet(upper, above.map((h) => h.shape), (a, y) => at([a, y]), { u });
    if (base) {
      panel.stuff(k);
      // Below the rail the wall falls into pieces between the doorways.
      let from = 0;
      for (const { a, w } of [...doors, { a: len + 1, w: 2 }]) { const to = Math.min(len, a - w / 2); if (to > from + 1) k.sheet([[from, 0], [to, 0], [to, base], ...notch(over.filter((p) => p.a > from && p.a < to), (p) => p.from).reverse(), [from, base]], [], (p, y) => at([p, y]), { u }); from = a + w / 2; }
    }
    for (const { shape, sill } of holes) {
      k.use(M.PAINT, { tint: WHITE, gloss: 0.35 });
      const n = shape.length;
      for (let i = sill ? 0 : 1; i < n; i++) { const p = shape[i], q = shape[(i + 1) % n]; k.face(at(p), at(q), at(q, thick), at(p, thick)); }
    }
  });
  if (!k.full) return;
  // Skirting board, rail and cornice, broken at every doorway. Architraves go round those.
  const spans = []; let from = 0; for (const { a, w } of doors) { spans.push([from, a - w / 2 - 9]); from = a + w / 2 + 9; } spans.push([from, len]);
  const back = face.map((c) => -c), run = (outline, y, a, b) => k.mould(outline, at([a, y]), at([b, y]), back);
  k.use(M.PAINT, { tint: WHITE, gloss: 0.45, density: 4 });
  if (skirt) for (const [a, b] of spans) if (b > a + 1) run([[0, 0], [2.0, 0], [2.0, skirt * 0.72], [1.5, skirt * 0.80], [1.3, skirt * 0.92], [0.5, skirt], [0, skirt]], 0, a, b);
  const rails = spans.flatMap(([a, b]) => { const out = []; let s = a; for (const p of over.filter((q) => q.a > a && q.a < b).sort((p, q) => p.a - q.a)) { out.push([s, p.a - p.w / 2 - 9]); s = p.a + p.w / 2 + 9; } out.push([s, b]); return out; });
  if (base) for (const [a, b] of rails) if (b > a + 1) run([[0, 0], [1.2, 0.4], [2.4, 1.6], [2.4, 2.6], [1.0, 3.6], [0, 3.8]], base - 1.6, a, b);
  if (cornice) run([[0, 0], [1.0, 0], [1.4, 1.2], [3.4, 3.2], [6.2, 6.0], [7.4, 8.4], [9, 8.8], [9, 10]], high - 10, 0, len);
  for (const { a, w, from: low, to: up } of panes) for (const [x, y, p, q, d] of [[a - w / 2 - 4.4, low, 8.8, up - low, 1.8], [a + w / 2 + 4.4, low, 8.8, up - low, 1.8], [a, up, w + 17.6, 8.8, 1.8], [a, low - 4.6, w + 22, 4.6, 7]]) { const c = at([x, y]); k.at(c[0] + back[0] * d / 2, c[1], c[2] + back[2] * d / 2, Math.atan2(back[0], back[2]), () => k.box(0, 0, 0, p, q, d, { bevel: 0.5, skip: 'b' })); }
  for (const { a, w, h } of doors) for (const [p, q] of [[[a - w / 2 - 4.4, 0], [a - w / 2 - 4.4, h + 4.4]], [[a + w / 2 + 4.4, 0], [a + w / 2 + 4.4, h + 4.4]], [[a - w / 2 - 8.8, h + 4.4], [a + w / 2 + 8.8, h + 4.4]]]) {
    const across = p[1] === q[1], c = at([(p[0] + q[0]) / 2, across ? h : 0]), size = across ? [w + 17.6, 8.8] : [8.8, h];
    k.at(c[0] + back[0] * 0.9, c[1], c[2] + back[2] * 0.9, Math.atan2(back[0], back[2]), () => { k.box(0, 0, 0, size[0], size[1], 1.8, { bevel: 0.5, skip: 'b' }); k.trim(() => k.box(0, across ? size[1] - 1.8 : 0, 0.9, across ? size[0] : 1.8, across ? 1.8 : h, 2.6, { bevel: 0.5, skip: 'b' })); });
  }
}

const floor = (k, r, o = {}) => k.firm(() => k.sheet([[r.min[0], -r.max[2]], [r.max[0], -r.max[2]], [r.max[0], -r.min[2]], [r.min[0], -r.min[2]]], o.holes ?? [], (x, z) => [x, r.min[1], -z], { sideways: o.sideways }));
const lid = (k, r, y = r.max[1]) => k.shutter([[r.min[0] - 20, r.min[2] - 20], [r.max[0] + 20, r.min[2] - 20], [r.max[0] + 20, r.max[2] + 20], [r.min[0] - 20, r.max[2] + 20]], [], (x, z) => [x, y + 3, z]).firm(() => k.sheet([[r.min[0], r.min[2]], [r.max[0], r.min[2]], [r.max[0], r.max[2]], [r.min[0], r.max[2]]], [], (x, z) => [x, y, z]));
const paint = (tint, o = {}) => (k) => k.use(M.PAINT, { tint, density: 4, ...o });

for (const [name, r] of Object.entries({ loft: LOFT, hall: HALL, kitchen: KITCHEN, parlour: PARLOUR })) r.name = name;

// ---- glass ----

// The bars that cut a window into panes, and its frame. The glass itself can be touched but stays out of the light.
export function sash(k, w) {
  const out = V(...w.face), yaw = Math.atan2(-out.x, -out.z), wood = (tint, gloss) => k.use(M.PAINT, { tint, gloss, density: 3 });
  const set = w.kind === 'roof' ? 5 : 7;
  k.at(w.at[0] + out.x * set, w.at[1] + out.y * set, w.at[2] + out.z * set, yaw, () => {
    const lean = w.kind === 'roof' ? Math.asin(out.y) : 0;
    k.within(tilt(lean), () => {
      const a = w.w / 2, b = w.h / 2, bar = w.kind === 'roof' ? 1.4 : 1.1;
      k.ghost(() => k.face([-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0]));
      if (!k.full) return;
      wood(w.kind === 'roof' ? PINE : WHITE, 0.4);
      for (const [x, y, p, q] of [[-a + 2.2, -b, 4.4, w.h], [a - 2.2, -b, 4.4, w.h], [0, -b, w.w, 5.2], [0, b - 4.4, w.w, 4.4]]) k.box(x, y, 0.8, p, q, 3.6, { bevel: 0.5 });
      for (let i = 1; i < w.x; i++) k.box(-a + (w.w * i) / w.x, -b, 0.3, bar * 2, w.h, 2.4, { bevel: 0.4 });
      for (let j = 1; j < w.y; j++) k.box(0, -b + (w.h * j) / w.y - bar, 0.3, w.w, bar * 2, 2.4, { bevel: 0.4 });
    });
  });
}
const tilt = (a) => new Matrix4().makeRotationX(a);

// ---- the loft ----

export function loft(k) {
  const { min, max, knee, flat } = LOFT, [x0, y0, z0] = min, [x1, y1, z1] = max, ridge = y0 + knee;
  // Boards run the way you fly. The hole is the well of the stairs.
  k.use(M.BOARDS, { tint: OAK, gloss: 0.62, size: 11, density: 3 });
  floor(k, LOFT, { sideways: true, holes: [[[-WELL.x, -WELL.from], [WELL.x, -WELL.from], [WELL.x, -z0 - 0.01], [-WELL.x, -z0 - 0.01]]] });
  const panel = (kk) => kk.use(M.PANEL, { tint: PALE, gloss: 0.34, size: 9, density: 4 });
  k.firm(() => {
    panel(k);
    k.face([x0, y0, z1], [x0, y0, z0], [x0, ridge, z0], [x0, ridge, z1]); k.face([x1, y0, z0], [x1, y0, z1], [x1, ridge, z1], [x1, ridge, z0]);
    // The slopes. The right one has the skylights in it.
    const rise = y1 - ridge, run = x1 - flat, s = Math.hypot(rise, run), slant = (side) => (a, b) => [side * (x1 - (run * b) / s), ridge + (rise * b) / s, side > 0 ? z0 + a : z1 - a];
    k.sheet([[0, 0], [z1 - z0, 0], [z1 - z0, s], [0, s]], [], slant(-1));
    k.sheet([[0, 0], [z1 - z0, 0], [z1 - z0, s], [0, s]], WINDOWS.filter((w) => w.kind === 'roof').map((w) => rect(w.w, w.h, w.at[2] - z0, s / 2 - w.h / 2)), slant(1));
    k.use(M.PAINT, { tint: WHITE, density: 4 });
    k.sheet([[-flat, z0], [flat, z0], [flat, z1], [-flat, z1]], [], (x, z) => [x, y1, z]);
    k.shutter([[-flat - 20, z0 - 20], [flat + 20, z0 - 20], [flat + 20, z1 + 20], [-flat - 20, z1 + 20]], [], (x, z) => [x, y1 + 3, z]);
    for (const side of [-1, 1]) { const out = (a, b) => slant(side)(a, b).map((v, i) => v + [side * ROOF[0], ROOF[1], 0][i] * 3), l = z1 - z0; k.shutter([[-20, -8], [l + 20, -8], [l + 20, s + 8], [-20, s + 8]], side > 0 ? WINDOWS.filter((w) => w.kind === 'roof').map((w) => rect(w.w, w.h, w.at[2] - z0, s / 2 - w.h / 2)) : [], out); k.shutter([[z0 - 20, y0 - 30], [z1 + 20, y0 - 30], [z1 + 20, ridge + 6], [z0 - 20, ridge + 6]], [], (z, y) => [side * (x1 + 3), y, z]); }
    for (const w of WINDOWS.filter((q) => q.kind === 'roof')) {
      // Linings of the skylights, square to the glass.
      const c = [[-w.w / 2, -w.h / 2], [w.w / 2, -w.h / 2], [w.w / 2, w.h / 2], [-w.w / 2, w.h / 2]].map(([a, b]) => slant(1)(w.at[2] - z0 + a, s / 2 + b)), out = c.map((p) => p.map((v, i) => v + w.face[i] * 13));
      k.use(M.PAINT, { tint: WHITE, gloss: 0.3, density: 3 });
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.face(c[i], c[j], out[j], out[i]); }
    }
    // Gables: a plain one behind the start, and the one with the great window over the stairs.
    const gable = [[-x1, 0], [x1, 0], [x1, knee], [flat, y1 - y0], [-flat, y1 - y0], [-x1, knee]], w = WINDOWS.find((q) => q.kind === 'stained');
    panel(k);
    k.sheet(gable, [], (x, y) => [-x, y0 + y, z1]);
    k.shutter([[-x1 - 10, -30], [x1 + 10, -30], [x1 + 10, y1 - y0 + 20], [-x1 - 10, y1 - y0 + 20]], [], (x, y) => [x, y0 + y, z1 + 3]);
    k.shutter([[-x1 - 10, CEILING - y0 - 6], [-w.w / 2, CEILING - y0 - 6], ...arched(w.w, w.h, 0, w.at[1] - w.h / 2 - y0, 22).slice(2).reverse(), [w.w / 2, CEILING - y0 - 6], [x1 + 10, CEILING - y0 - 6], [x1 + 10, y1 - y0 + 20], [-x1 - 10, y1 - y0 + 20]], [], (x, y) => [x, y0 + y, z0 - 3]);
    // Under the floor of the loft the same wall goes on down to the hall.
    k.use(M.PAINT, { tint: CREAM, density: 3 });
    const round = arched(w.w, w.h, 0, w.at[1] - w.h / 2 - y0, 22).slice(2).reverse(), low = CEILING - y0;
    k.sheet([[-x1, 0], [-WELL.x, 0], [-WELL.x, low], [-w.w / 2, low], ...round, [w.w / 2, low], [WELL.x, low], [WELL.x, 0], [x1, 0], [x1, knee], [flat, y1 - y0], [-flat, y1 - y0], [-x1, knee]], [], (x, y) => [x, y0 + y, z0]);
  });
  // Rafters and tie beams.
  k.use(M.WOOD, { tint: WALNUT.map((c) => c * 1.7), gloss: 0.25, density: 4 });
  k.firm(() => {
    for (let z = z1 - 40; z > z0 + 30; z -= 160) {
      k.box(0, y1 - 11, z, flat * 2 + 26, 11, 13, { bevel: 0.7, skip: 't' });
      for (const s of [-1, 1]) { const a = [s * (x1 - 3), y0 + knee - 6], b = [s * (flat - 2), y1 - 6], len = Math.hypot(b[0] - a[0], b[1] - a[1]); k.within(beam((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, Math.atan2(b[1] - a[1], b[0] - a[0])), () => k.box(0, -4.5, 0, len + 10, 9, 11, { bevel: 0.6 })); k.box(s * (x1 - 3.4), y0, z, 6.8, knee + 6, 11, { bevel: 0.6 }); }
    }
  });
  k.use(M.PAINT, { tint: WHITE, gloss: 0.45, density: 4 });
  for (const s of [-1, 1]) k.mould([[0, 0], [2, 0], [2, 10], [1.2, 12], [0, 12]], [s * x1, y0, z0], [s * x1, y0, z1], [-s, 0, 0]);
  for (const w of WINDOWS) if (w.room === 'loft' && w.kind === 'roof') sash(k, w);
}
const beam = (x, y, z, roll) => new Matrix4().makeRotationZ(roll).setPosition(x, y, z);

// ---- the stairs ----

export function stairs(k) {
  const { count, rise, run } = STEP, w = WELL.x, top = WELL.from;
  k.firm(() => {
    // The walls of the well, down to the hall.
    k.use(M.PAINT, { tint: CREAM, density: 3 });
    const side = [[0, UP], ...Array.from({ length: count }, (_, i) => [[run * i, UP - rise * (i + 1)], [run * (i + 1), UP - rise * (i + 1)]]).flat().slice(0, -1), [top - HALL.max[2], 0], [top - HALL.max[2], CEILING], [top - LOFT.min[2], CEILING], [top - LOFT.min[2], UP]];
    k.sheet(side.map(([a, y]) => [a, y]), [], (a, y) => [w, y, top - a], { flip: true });
    k.sheet(side, [], (a, y) => [-w, y, top - a]);
    k.use(M.PAINT, { tint: WHITE, gloss: 0.4, density: 3 });
    for (let i = 0; i < count; i++) { const z = top - run * i, y = UP - rise * (i + 1); k.face([-w, y, z], [w, y, z], [w, y + rise, z], [-w, y + rise, z]); }
    // The floor of the hall reaches in as far as the lowest step.
    k.use(M.TILE, { tint: [0.62, 0.55, 0.45], gloss: 0.72, size: 1, density: 3 });
    k.sheet([[-w, -HALL.max[2]], [w, -HALL.max[2]], [w, -FOOT], [-w, -FOOT]], [], (x, z) => [x, 0, -z]);
    k.use(M.WOOD, { tint: OAK.map((c) => c * 0.8), gloss: 0.55, density: 3 });
    for (let i = 0; i < count - 1; i++) { const z = top - run * i, y = UP - rise * (i + 1); k.box(0, y - 1.6, z - run / 2 - 0.7, w * 2, 1.6, run + 1.4, { skip: 'ulrf', grain: 'x' }); k.face([-w, y - 1.6, z - run - 1.4], [-w, y, z - run - 1.4], [w, y, z - run - 1.4], [w, y - 1.6, z - run - 1.4]); }
  });
}

// ---- the hall ----

export function hall(k) {
  const r = HALL, green = { stuff: paint(CREAM), panel: { high: 74, stuff: (kk) => kk.use(M.PANEL, { tint: MOSS, gloss: 0.5, size: 30, density: 3 }) } };
  k.use(M.TILE, { tint: [0.62, 0.55, 0.45], gloss: 0.72, size: 1, density: 3 });
  floor(k, r);
  k.use(M.PAINT, { tint: WHITE, density: 4 });
  // The ceiling leaves the well open.
  for (const [a, b] of [[r.min[0] - 20, -WELL.x], [WELL.x, r.max[0] + 20]]) k.shutter([[a, r.min[2] - 20], [b, r.min[2] - 20], [b, r.max[2] + 20], [a, r.max[2] + 20]], [], (x, z) => [x, r.max[1] + 3, z]);
  k.firm(() => { for (const [a, b] of [[r.min[0], -WELL.x], [WELL.x, r.max[0]]]) k.sheet([[a, r.min[2]], [b, r.min[2]], [b, r.max[2]], [a, r.max[2]]], [], (x, z) => [x, r.max[1], z]); });
  const w = WINDOWS.find((q) => q.kind === 'stained');
  k.firm(() => {
    // North wall by hand, because the great window runs up out of it.
    paint(CREAM)(k);
    const y = w.at[1] - w.h / 2, small = holesOf('hall', [0, 0, -1]).map((q) => rect(q.w, q.h, q.at[0], q.at[1] - q.h / 2)), d = DOORS.kitchen;
    k.sheet([[r.min[0], 74], [d.x - d.w / 2, 74], [d.x - d.w / 2, d.h], [d.x + d.w / 2, d.h], [d.x + d.w / 2, 74], [r.max[0], 74], [r.max[0], CEILING], [w.w / 2, CEILING], [w.w / 2, y], [-w.w / 2, y], [-w.w / 2, CEILING], [r.min[0], CEILING]], small, (x, h) => [x, h, r.min[2]]);
    k.shutter([[r.min[0] - 20, -20], [d.x - d.w / 2, -20], [d.x - d.w / 2, d.h], [d.x + d.w / 2, d.h], [d.x + d.w / 2, -20], [r.max[0] + 20, -20], [r.max[0] + 20, CEILING + 24], [w.w / 2, CEILING + 24], [w.w / 2, y], [-w.w / 2, y], [-w.w / 2, CEILING + 24], [r.min[0] - 20, CEILING + 24]], small, (x, h) => [x, h, r.min[2] - 3]);
    green.panel.stuff(k);
    for (const [a, b] of [[r.min[0], d.x - d.w / 2], [d.x + d.w / 2, r.max[0]]]) k.sheet([[a, 0], [b, 0], [b, 74], [a, 74]], [], (x, h) => [x, h, r.min[2]]);
    k.use(M.PAINT, { tint: WHITE, gloss: 0.35 });
    for (const shape of [...small, arched(w.w, w.h, 0, y, 22)]) shape.forEach((p, i) => { const q = shape[(i + 1) % shape.length]; k.face([p[0], p[1], r.min[2]], [q[0], q[1], r.min[2]], [q[0], q[1], r.min[2] - 16], [p[0], p[1], r.min[2] - 16]); });
    // The way through to the kitchen, as thick as the wall between them.
    for (const [a, b] of [[[d.x - d.w / 2, 0], [d.x - d.w / 2, d.h]], [[d.x - d.w / 2, d.h], [d.x + d.w / 2, d.h]], [[d.x + d.w / 2, d.h], [d.x + d.w / 2, 0]]]) k.face([b[0], b[1], r.min[2]], [a[0], a[1], r.min[2]], [a[0], a[1], KITCHEN.max[2]], [b[0], b[1], KITCHEN.max[2]]);
    k.use(M.WOOD, { tint: OAK, gloss: 0.5 }); k.face([d.x - d.w / 2, 0.1, r.min[2]], [d.x + d.w / 2, 0.1, r.min[2]], [d.x + d.w / 2, 0.1, KITCHEN.max[2]], [d.x - d.w / 2, 0.1, KITCHEN.max[2]]);
  });
  if (k.full) {
    const d = DOORS.kitchen, rail = [[0, 0], [1.2, 0.4], [2.4, 1.6], [2.4, 2.6], [1.0, 3.6], [0, 3.8]], foot = [[0, 0], [2.0, 0], [2.0, 12], [1.3, 14.6], [0.5, 16], [0, 16]], top = [[0, 0], [1.0, 0], [1.4, 1.2], [3.4, 3.2], [6.2, 6.0], [7.4, 8.4], [9, 8.8], [9, 10]];
    k.use(M.PAINT, { tint: MOSS, gloss: 0.5, density: 4 });
    for (const [a, b] of [[r.min[0], d.x - d.w / 2 - 9], [d.x + d.w / 2 + 9, r.max[0]]]) { k.mould(foot, [a, 0, r.min[2]], [b, 0, r.min[2]], [0, 0, 1]); k.mould(rail, [a, 72.4, r.min[2]], [b, 72.4, r.min[2]], [0, 0, 1]); }
    k.use(M.PAINT, { tint: WHITE, gloss: 0.4, density: 4 });
    for (const [a, b] of [[r.min[0], -WELL.x], [WELL.x, r.max[0]]]) k.mould(top, [a, CEILING - 10, r.min[2]], [b, CEILING - 10, r.min[2]], [0, 0, 1]);
    for (const [x, y, p, q] of [[d.x - d.w / 2 - 4.4, 0, 8.8, d.h], [d.x + d.w / 2 + 4.4, 0, 8.8, d.h], [d.x, d.h, d.w + 17.6, 8.8]]) k.box(x, y, r.min[2] + 0.9, p, q, 1.8, { bevel: 0.5, skip: 'b' });
  }
  const south = { min: r.min, max: r.max, name: 'hall' };
  wall(k, south, 'south', { ...green, gaps: [{ x: 0, w: WELL.x * 2, h: CEILING - 0.01 }], thick: 0.5, skirt: 16 });
  wall(k, r, 'west', { ...green, skirt: 16 });
  wall(k, r, 'east', { ...green, skirt: 16, gaps: [] });
  for (const q of WINDOWS) if (q.room === 'hall') sash(k, q);
}

// ---- kitchen ----

export function kitchen(k) {
  const r = KITCHEN, d = DOORS.kitchen, a = DOORS.arch, tiles = { stuff: paint([0.80, 0.80, 0.72]), panel: { high: 100, stuff: (kk) => kk.use(M.TILE, { tint: [0.74, 0.77, 0.70], gloss: 0.85, size: 0, density: 3 }) }, skirt: 10 };
  k.use(M.TILE, { tint: [0.78, 0.74, 0.66], gloss: 0.78, size: 2, density: 3 });
  floor(k, r);
  k.use(M.PAINT, { tint: WHITE, density: 4 });
  lid(k, r);
  wall(k, r, 'south', { ...tiles, gaps: [{ x: d.x, w: d.w, h: d.h }], thick: 0.5 });
  wall(k, r, 'north', { ...tiles, gaps: [{ x: a.x, w: a.w, h: a.h }], thick: PARLOUR.max[2] - r.min[2] === 0 ? 1 : r.min[2] - PARLOUR.max[2] });
  wall(k, r, 'east', tiles);
  wall(k, r, 'west', tiles);
  k.use(M.WOOD, { tint: OAK, gloss: 0.5 });
  k.firm(() => k.face([a.x - a.w / 2, 0.1, r.min[2]], [a.x + a.w / 2, 0.1, r.min[2]], [a.x + a.w / 2, 0.1, PARLOUR.max[2]], [a.x - a.w / 2, 0.1, PARLOUR.max[2]]));
  for (const q of WINDOWS) if (q.room === 'kitchen') sash(k, q);
}

// ---- parlour ----

export function parlour(k) {
  const r = PARLOUR, a = DOORS.arch, g = DOORS.garden, blue = { stuff: (kk) => kk.use(M.PANEL, { tint: TEAL, gloss: 0.12, size: 200, density: 4 }), panel: { high: 66, stuff: (kk) => kk.use(M.PANEL, { tint: WHITE, gloss: 0.42, size: 40, density: 4 }) }, skirt: 18, cornice: 10 };
  k.use(M.BOARDS, { tint: WALNUT.map((c) => c * 1.9), gloss: 0.78, size: 8, density: 3 });
  floor(k, r, { sideways: true });
  k.use(M.PAINT, { tint: WHITE, density: 4 });
  lid(k, r);
  wall(k, r, 'south', { ...blue, gaps: [{ x: a.x, w: a.w, h: a.h }], thick: 0.5 });
  wall(k, r, 'north', { ...blue, gaps: [{ x: g.x, w: g.w, h: g.h }] });
  wall(k, r, 'east', blue);
  wall(k, r, 'west', blue);
  for (const q of WINDOWS) if (q.room === 'parlour') sash(k, q);
}

// ---- outside ----

export function garden(k) {
  const z = PARLOUR.min[2], g = DOORS.garden;
  k.firm(() => {
    k.use(M.STONE, { tint: [0.52, 0.47, 0.40], gloss: 0.1, size: 1, density: 6 });
    k.face([-1500, GROUND, z - 16], [-300, GROUND, z - 16], [-300, GROUND, z - 330], [-1500, GROUND, z - 330]);
    k.use(M.STONE, { tint: [0.60, 0.56, 0.49], gloss: 0.15, size: 0, density: 4 });
    k.box(g.x, GROUND, z - 40, g.w + 60, -GROUND - 1, 48, { bevel: 0.8, skip: 'u' });
    k.box(g.x, GROUND, z - 74, g.w + 90, (-GROUND - 1) / 2, 40, { bevel: 0.8, skip: 'u' });
    // The outside of the house, seen when you look back.
    k.use(M.BRICK, { tint: [0.46, 0.22, 0.14], density: 6 });
    const holes = WINDOWS.filter((w) => w.room === 'parlour' && w.face[2] < 0).map((w) => rect(w.w, w.h, -w.at[0], w.at[1] - w.h / 2));
    k.sheet([[300, GROUND], [-g.x - g.w / 2, GROUND], [-g.x - g.w / 2, g.h], [-g.x + g.w / 2, g.h], [-g.x + g.w / 2, GROUND], [1500, GROUND], [1500, 560], [300, 560]], holes, (x, y) => [-x, y, z - 16]);
    // The side of the kitchen, seen through the windows of the hall.
    const e = KITCHEN.max[0] + 16; k.sheet([[-HALL.min[2], GROUND], [-z + 16, GROUND], [-z + 16, 560], [-HALL.min[2], 560]], WINDOWS.filter((w) => w.room === 'kitchen').map((w) => rect(w.w, w.h, -w.at[2], w.at[1] - w.h / 2)), (a, y) => [e, y, -a]);
  });
}

// ---- the start ----

export function chest(k) {
  const { x, z, w, d, top } = CHEST, h = top - UP;
  k.use(M.WOOD, { tint: PINE, gloss: 0.45, density: 2 });
  k.firm(() => { k.box(x, UP, z, w - 5, h - 5, d - 5, { bevel: 0.8, skip: 'tu' }); k.box(x, top - 5, z, w, 5, d, { bevel: 1.2, skip: 'u' }); });
  if (!k.full) return;
  k.use(M.METAL, { tint: BRASS, gloss: 0.7, density: 2 });
  for (const s of [-1, 1]) for (const f of [-1, 1]) k.box(x + s * (w / 2 - 2), UP, z + f * (d / 2 - 2), 5, 7, 5, { bevel: 0.6 });
  k.box(x, top - 13, z - d / 2 + 1.6, 9, 9, 1.8, { bevel: 0.6 });
}
export { FOOT, HIGH };
