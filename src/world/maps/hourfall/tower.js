import { Matrix4, Vector3 } from 'three';
import { rng } from '../../../core/noise.js';
import { ngon } from '../skyline/kit.js';
import { LIME, M, Mason, PALE, SOOT, TAU, apexOf, brass, circle, gilt, iron, lancet, lead, stone, wood } from './mason.js';
import { FACE, S, SHAFT, TOWER, track } from './route.js';

// The clock tower: twelve sides, eleven storeys of tall windows on six arches that stand in the clouds. You come in
// between two of the arches, climb round the axle, leave through a wall that has fallen out because the clockwork fills
// the shaft, fly round the outside past the great dial and come back in through another hole.
export const SIDES = 12, STOREY = 47.4, COUNT = 11, FOOT = 250, IN = SHAFT.radius, OUT = SHAFT.radius + SHAFT.wall;
const STEP = TAU / SIDES, HALF = STEP / 2, WIN = 2 * IN * Math.tan(HALF), WOUT = 2 * OUT * Math.tan(HALF), CORNER = OUT / Math.cos(HALF);
export const TOP = FOOT + STOREY * COUNT;

const angleOf = (p) => Math.atan2(p.x - TOWER.x, p.z - TOWER.z), radius = (p) => Math.hypot(p.x - TOWER.x, p.z - TOWER.z);
// Where the line goes through the wall, in order: in below the arches, out, in again, and off over the top.
const crossings = (() => {
  const out = [], mid = (IN + OUT) / 2;
  let was = null;
  for (let s = S.door - 120; s < S.over; s += 1) { const p = track.at(s), inside = radius(p) < mid; if (was !== null && inside !== was) out.push({ a: angleOf(p), y: p.y, s }); was = inside; }
  return out;
})();
const PHASE = crossings[0].a;
export const EXIT = crossings.at(-1).a;
const bayAt = (a) => ((Math.floor((a - PHASE) / STEP) % SIDES) + SIDES) % SIDES;
const gone = new Set();
for (const { a, y } of crossings.slice(1, 3)) {
  const b = bayAt(a), side = ((a - PHASE) / STEP) - Math.floor((a - PHASE) / STEP) > 0.5 ? 1 : -1;
  for (let i = 0; i < COUNT; i++) { const lo = FOOT + i * STOREY; if (lo + STOREY > y - 30 && lo < y + 30) for (const d of [-1, 0, 1, side * 2]) gone.add(`${(b + d + SIDES) % SIDES}/${i}`); }
}
export const isGone = (b, i) => gone.has(`${((b % SIDES) + SIDES) % SIDES}/${i}`);

const frame = (a, y, r) => new Matrix4().makeRotationY(a).premultiply(new Matrix4().makeTranslation(TOWER.x, y, TOWER.z)).multiply(new Matrix4().makeTranslation(0, 0, r));
const bayFrame = (b, i) => frame(PHASE + HALF + b * STEP, FOOT + i * STOREY, IN);
const cornerFrame = (c, i) => frame(PHASE + c * STEP, FOOT + i * STOREY, CORNER);

// ---- one bay, one storey: x along the wall, z out through it ----
const W = 17, SILL = 7, SPRING = 27;
const DEPTH = SHAFT.wall;
export function bay(k, detail = 2) {
  const n = detail > 1 ? 7 : detail ? 4 : 2, inner = lancet(W, SILL, SPRING, { n }), outer = lancet(W + 3.6, SILL - 1.2, SPRING, { n, sharp: 0.96 });
  const half = WIN / 2, wide = WOUT / 2, niches = detail > 1 ? Array.from({ length: 7 }, (_, i) => lancet(2.9, 40.9, 43.2, { n: 3, x: (i - 3) * 4.1 })) : [];
  stone(k, LIME);
  k.sheet([[-half, 0], [half, 0], [half, STOREY], [-half, STOREY]], [inner], (x, y) => [x, y, 0], { flip: true });
  k.sheet([[-wide, 0], [wide, 0], [wide, STOREY], [-wide, STOREY]], [outer, ...niches], (x, y) => [x, y, DEPTH]);
  if (!detail) { k.reveal(inner, outer, 0, DEPTH, { solid: true }); return k; }
  // The opening narrows inward in two steps, the way a mason would cut it.
  const middle = lancet(W + 0.9, SILL - 0.3, SPRING, { n, sharp: 0.99 });
  stone(k, PALE, { w: 1.7, h: 1.15 });
  k.reveal(middle, outer, 5.0, DEPTH, { solid: true }).reveal(inner, middle, 0, 5.0, { solid: true });
  k.brick(0, 0.7, DEPTH + 0.55, WOUT + 0.3, 1.4, 1.1).brick(0, 40.2, DEPTH + 0.32, WOUT, 0.7, 0.64).brick(0, STOREY - 1.0, DEPTH + 0.75, WOUT + 0.4, 1.1, 1.5);
  if (detail > 1) {
    for (const hole of niches) { stone(k, SOOT); k.sheet(hole, [], (x, y) => [x, y, DEPTH - 0.9], { solid: false }); stone(k, PALE); k.reveal(hole, hole, DEPTH - 0.9, DEPTH); }
    k.row(15, -wide + 1.4, wide - 1.4, (q, x) => q.brick(x, STOREY - 2.1, DEPTH + 0.5, 1.0, 1.1, 1.0, { skip: 'bt' }));
    // Mouldings round the arch, outside and in.
    const arch = outer.slice(2, -1);
    k.bead(lancet(W + 5.2, SPRING - 1, SPRING, { n: 9, sharp: 0.95 }).slice(1), DEPTH + 0.25, 0.42).bead(arch.length ? outer.slice(1) : outer, DEPTH, 0.30).bead(middle.slice(1), 5.0, 0.26);
    k.bead(lancet(W + 1.6, SPRING - 1, SPRING, { n: 9 }).slice(1), -0.1, 0.34);
  }
  // Tracery: three lights with pointed heads under a rose.
  const plane = 3.4, light = W / 3, r = detail > 1 ? 0.36 : 0.42, m = detail > 1 ? 6 : 4;
  stone(k, PALE, { w: 1.2, h: 2.4 });
  for (const x of [-light / 2, light / 2]) { k.bar([x, SILL, plane], [x, SPRING + 1.5, plane], 0.40, { solid: true }); if (detail > 1) k.tube([[x, SILL, plane + 0.4], [x, SPRING + 1, plane + 0.4]], 0.2, 6); }
  for (const x of [-light, 0, light]) k.bead(lancet(light, SPRING - 3, SPRING - 1.5, { n: detail > 1 ? 5 : 3, x }).slice(2, -1), plane, r, { n: m });
  const rose = SPRING + 6.4, R = 3.1;
  k.bead(circle(R, 0, rose, detail > 1 ? 22 : 12), plane, r * 1.15, { n: m, closed: true });
  if (detail > 1) {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.bead(circle(1.02, Math.cos(a) * 1.9, rose + Math.sin(a) * 1.9, 9), plane, 0.17, { n: 5, closed: true }); }
    for (const s of [-1, 1]) k.bead(circle(1.35, s * 4.35, SPRING + 3.9, 11), plane, 0.24, { n: 5, closed: true });
  }
  // Coloured glass fills the head. The lights below it have long been open.
  lead(k, 0.3);
  const head = lancet(W, SPRING + 2.4, SPRING + 2.4, { n, sharp: 1 }), cut = inner.filter(([, y]) => y >= SPRING + 2.4), low = [[cut.at(-1)[0], SPRING + 2.4], [cut[0][0], SPRING + 2.4]];
  if (head) for (const flip of [true, false]) k.sheet([...low, ...cut], [], (x, y) => [x, y, plane + (flip ? -0.06 : 0.06)], { flip });
  // A gallery runs round the inside at every floor.
  stone(k, PALE, { w: 3.2, h: 0.9 });
  k.brick(0, 0.5, -0.9, WIN - 0.4, 0.9, 1.9, { solid: true, skip: 'f' });
  if (detail > 1) {
    k.row(9, -half + 1.6, half - 1.6, (q, x) => q.brick(x, -0.5, -0.5, 0.7, 1.2, 1.1, { skip: 'ft' }));
    iron(k);
    k.bar([-half + 0.5, 2.15, -1.7], [half - 0.5, 2.15, -1.7], 0.075).bar([-half + 0.5, 1.15, -1.7], [half - 0.5, 1.15, -1.7], 0.05);
    k.row(17, -half + 0.6, half - 0.6, (q, x) => q.bar([x, 0.95, -1.7], [x, 2.15, -1.7], 0.05));
  }
  return k;
}

// Between two bays: a buttress outside that steps back as it climbs, a bundle of shafts inside.
export function corner(k, detail = 2) {
  const deep = [[0, 20, 7.4], [20, 38, 5.8], [38, STOREY, 4.4]];
  for (const [y0, y1, d] of deep) {
    stone(k, LIME, { w: 2.2, h: 1.15 });
    k.brick(0, (y0 + y1) / 2, d / 2 - 1, 5.4, y1 - y0, d + 2, { solid: true, skip: 'btu' });
    if (!detail) { k.face([-2.7, y1, d], [2.7, y1, d], [2.7, y1, -2], [-2.7, y1, -2]); continue; }
    stone(k, PALE, { w: 1.6, h: 0.8 });
    // Sloping cap that throws the rain off.
    const next = y1 === STOREY ? 3.6 : d - 1.6;
    k.face([-2.9, y1 - 0.3, d + 0.25], [2.9, y1 - 0.3, d + 0.25], [2.7, y1 + 1.9, next], [-2.7, y1 + 1.9, next]).brick(0, y1 - 0.6, d / 2, 5.9, 0.7, d + 0.7, { skip: 'b' });
    for (const s of [-1, 1]) k.face(...(s > 0 ? [[2.7, y1 - 0.3, d], [2.7, y1 - 0.3, next], [2.7, y1 + 1.9, next], [2.7, y1 - 0.3, d]] : [[-2.7, y1 - 0.3, next], [-2.7, y1 - 0.3, d], [-2.7, y1 - 0.3, d], [-2.7, y1 + 1.9, next]]));
    if (detail < 2) continue;
    // A blind panel on the face of each step.
    const niche = lancet(2.5, y0 + 3, y1 - 5.6, { n: 4 });
    stone(k, SOOT); k.sheet(niche, [], (x, y) => [x, y, d + 0.012], { solid: false });
    stone(k, PALE); k.bead(niche, d + 0.06, 0.20, { n: 5, closed: true });
  }
  const back = -(CORNER - IN / Math.cos(HALF));
  if (detail > 1) {
    stone(k, PALE, { w: 1.4, h: 1.6 });
    for (const [x, z, r] of [[0, back - 0.5, 0.72], [-1.15, back - 0.05, 0.46], [1.15, back - 0.05, 0.46]]) k.at(x, 0, z, 0, (q) => q.turned([[r, 1], [r, STOREY - 4]], 10).turned([[r * 1.7, 0], [r * 1.7, 0.5], [r * 1.25, 1.1], [r, 1.4]], 10).turned([[r, STOREY - 4.2], [r * 1.35, STOREY - 3.7], [r * 1.1, STOREY - 3.3], [r * 1.9, STOREY - 1.6], [r * 2.0, STOREY - 0.9]], 10).turned([[r, 24], [r * 1.35, 24.3], [r * 1.35, 24.7], [r, 25]], 10));
  } else if (detail) { stone(k, PALE, { w: 1.4, h: 1.6 }); k.brick(0, STOREY / 2, back - 0.1, 1.7, STOREY, 1.4, { skip: 'btu' }); }
  return k;
}

// ---- pieces that stand once ----

// What is left at the edge of a hole: stones that still hold on, course by course, and a heap of those that did not.
export function torn(k) {
  const r = rng(77);
  for (const key of gone) {
    const [b, i] = key.split('/').map(Number);
    k.within(bayFrame(b, i), (q) => {
      for (const side of [-1, 1]) if (!isGone(b + side, i)) for (let y = 0; y < STOREY; y += 2.3) {
        let z = 0;
        while (z < DEPTH - 0.2) {
          const d = Math.min(DEPTH - z, r.range(1.8, 3.6)), out = Math.max(0.4, r.range(-1, 6.5) + 1.8 * Math.sin(y * 0.4 + b)), edge = WIN / 2 + ((WOUT - WIN) / 2) * ((z + d / 2) / DEPTH);
          stone(q, r() < 0.3 ? SOOT : LIME, { w: 2.2, h: 1.15, seed: r() });
          q.brick(side * (edge - out / 2 + 0.3), y + 1.15, z + d / 2, out + 0.6, 2.3, d - 0.05, { solid: true });
          z += d;
        }
      }
      if (i > 0 && !isGone(b, i - 1)) for (let x = -WOUT / 2; x < WOUT / 2; x += 1.9) for (let z = 0.6; z < DEPTH; z += 2.2) {
        let y = 0;
        const high = Math.max(0, r.range(-2, 5.5));
        while (y < high) { const h = r.range(0.9, 1.7); stone(q, LIME, { w: 2.2, h: 1.15, seed: r() }); q.at(x + r.range(-0.4, 0.4), y + h / 2 - 0.1, z + r.range(-0.4, 0.4), r.range(-0.5, 0.5), (p) => p.brick(0, 0, 0, r.range(1.3, 2.4), h, r.range(1.3, 2.2), { solid: y === 0 })); y += h * 0.85; }
      }
      if (i < COUNT - 1 && !isGone(b, i + 1)) for (let x = -WOUT / 2 + 0.8; x < WOUT / 2; x += 1.7) for (let z = 1; z < DEPTH; z += 2.6) { const h = Math.max(0, r.range(-1.6, 3.8)); if (h > 0.4) { stone(q, LIME, { w: 2.2, h: 1.15, seed: r() }); q.brick(x, STOREY - h / 2, z, 1.65, h, 2.5, { skip: 't' }); } }
    });
  }
  return k;
}

// Six piers in the clouds and the arches between them.
export function feet(k, detail = 2) {
  const spring = 178, crown = FOOT - 5, n = detail ? 10 : 4;
  for (let b = 0; b < SIDES; b++) k.within(frame(PHASE + HALF + b * STEP, 0, IN), (q) => {
    // Odd corners carry a pier, so every bay is half an arch and the next one its mirror.
    const pier = b % 2 ? -1 : 1, curve = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [t, spring + (crown - spring) * Math.sqrt(1 - (1 - t) ** 2.1)]; });
    const line = (half) => curve.map(([t, y]) => [pier * (half - t * 2 * half), y]);
    const inn = line(WIN / 2), out = line(WOUT / 2);
    stone(q, LIME);
    for (let i = 0; i < n; i++) {
      const [a, b2] = pier > 0 ? [i + 1, i] : [i, i + 1], strip = (l, z, flip) => { const [x0, y0] = l[a], [x1, y1] = l[b2], p = [[x0, y0, z], [x1, y1, z], [x1, FOOT, z], [x0, FOOT, z]], uv = p.map(([x, y]) => [x, y]); q.quad(flip ? [p[1], p[0], p[3], p[2]] : p, flip ? [uv[1], uv[0], uv[3], uv[2]] : uv, { solid: true }); };
      strip(out, DEPTH, false); strip(inn, 0, true);
      stone(q, PALE, { w: 1.8, h: 1.3 });
      q.face([out[a][0], out[a][1], DEPTH], [inn[a][0], inn[a][1], 0], [inn[b2][0], inn[b2][1], 0], [out[b2][0], out[b2][1], DEPTH], { solid: true });
      stone(q, LIME);
    }
    if (detail > 1) { stone(q, PALE); for (const [l, z, r] of [[out, DEPTH + 0.2, 0.55], [inn, -0.2, 0.5]]) q.tube(l.map(([x, y]) => [x, y, z]), r, 7); q.tube(out.map(([x, y]) => [x, y + 2.2, DEPTH + 0.3]), 0.4, 6); }
  });
  for (let c = 1; c < SIDES; c += 2) k.within(frame(PHASE + c * STEP, 0, CORNER - 4), (q) => {
    for (const [y0, y1, w, d] of [[-95, -10, 21, 25], [-10, 72, 17, 21], [72, 140, 14, 17.5], [140, 182, 12, 15], [182, FOOT, 9.5, 13]]) {
      stone(q, LIME, { w: 3.4, h: 1.5 });
      q.brick(0, (y0 + y1) / 2, 0, w, y1 - y0, d, { solid: true, skip: 'u' });
      if (!detail) continue;
      stone(q, PALE, { w: 2.4, h: 1.0 });
      q.brick(0, y1 - 0.8, 0, w + 1.6, 1.6, d + 1.6).brick(0, y1 - 2.4, 0, w + 0.8, 1.6, d + 0.8, { skip: 't' });
      if (detail > 1) for (const [a, half, reach] of [[0, w, d / 2], [Math.PI, w, d / 2], [Math.PI / 2, d, w / 2], [-Math.PI / 2, d, w / 2]]) q.at(0, 0, 0, a, (p) => {
        for (const x of [-half / 4, half / 4]) { const panel = lancet(half * 0.3, y0 + 5, y1 - 9, { n: 4, x }); if (panel[2][1] < y0 + 8) continue; stone(p, SOOT); p.sheet(panel, [], (u, y) => [u, y, reach + 0.02], { solid: false }); stone(p, PALE); p.bead(panel, reach + 0.1, 0.32, { n: 6, closed: true }); }
      });
    }
  });
  return k;
}

// Battlements and pinnacles round the open top. None stands where you fly out.
export function crown(k, detail = 2) {
  const away = (a) => Math.abs(Math.atan2(Math.sin(a - EXIT), Math.cos(a - EXIT)));
  for (let b = 0; b < SIDES; b++) k.within(frame(PHASE + HALF + b * STEP, TOP, IN), (q) => {
    stone(q, PALE);
    q.brick(0, 0.8, DEPTH / 2 + 0.6, WOUT + 1.6, 1.6, DEPTH + 3.2, { solid: true });
    stone(q, LIME, { w: 1.8, h: 0.9 });
    const low = away(PHASE + HALF + b * STEP) < 0.5;
    if (low) { q.brick(0, 2.4, DEPTH + 1.2, WOUT, 1.8, 1.1, { solid: true }); return; }
    q.brick(0, 3.2, DEPTH + 1.2, WOUT, 3.4, 1.1, { solid: true });
    q.row(7, -WOUT / 2 + 2.4, WOUT / 2 - 2.4, (p, x) => { p.brick(x, 6.2, DEPTH + 1.2, 2.5, 2.8, 1.1, { skip: 'u' }); if (detail) { stone(p, PALE); p.brick(x, 7.75, DEPTH + 1.2, 2.9, 0.4, 1.5); stone(p, LIME, { w: 1.8, h: 0.9 }); } });
  });
  for (let c = 0; c < SIDES; c++) {
    if (away(PHASE + c * STEP) < 0.42) continue;
    k.within(frame(PHASE + c * STEP, TOP, CORNER), (q) => {
      stone(q, LIME, { w: 1.6, h: 0.9 });
      q.brick(0, 6, 0.5, 5, 12, 5, { solid: true, skip: 'u' });
      stone(q, PALE);
      for (const a of [0, 1, 2, 3]) q.at(0, 0, 0.5, (a * Math.PI) / 2, (p) => { p.face([-3, 11, 2.7], [3, 11, 2.7], [0, 17.5, 2.7], [-3, 11, 2.7]); if (detail > 1) { const n = lancet(2.2, 2.5, 7, { n: 4 }); stone(p, SOOT); p.sheet(n, [], (x, y) => [x, y, 2.52], { solid: false }); stone(p, PALE); p.bead(n, 2.6, 0.18, { n: 5, closed: true }); } });
      q.at(0, 0, 0.5, 0, (p) => { p.skin([[2.5, 12], [1.7, 18], [0.9, 26], [0.25, 34]].map(([r, y]) => ngon(r * 1.25, 8).map(([x, z]) => [x, y, z]).reverse()), { solid: true }); if (detail > 1) for (let y = 14; y < 32; y += 2.6) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8, r = 3.0 - (y - 12) * 0.122; p.brick(Math.cos(a) * r, y, Math.sin(a) * r, 0.7, 0.7, 0.7); } });
      gilt(q); q.at(0, 34, 0.5, 0, (p) => p.turned([[0.2, 0], [0.75, 0.7], [0.75, 1.3], [0.15, 2.0], [0.02, 5]], 10));
    });
  }
  return k;
}

// The hands sweep across the shaft at these heights, each the other way from the last.
export const HANDS = [track.at(S.door).y + 58, track.at(S.door).y + 112, ...[44, 88, 130, 172, 212].map((d) => track.at(S.in).y + d)].map((y, i) => ({
  center: [TOWER.x, y, TOWER.z], length: IN - 4, width: 5, arms: i % 2 ? 3 : 2, speed: i % 2 ? -0.9 : 0.9, phase: i * 1.1,
}));

// The axle you climb round, and the bearings that hold it. A bearing's arms leave the way you fly free.
export const HOLD = [crossings[1].y + 34, crossings[2].y - 34];
export function axle(k, hubs) {
  const from = FOOT + 22, to = TOP + 4;
  k.within(new Matrix4().makeTranslation(TOWER.x, 0, TOWER.z), (q) => {
    brass(q, [0.80, 0.54, 0.24]);
    q.turned([[0.05, from - 6], [1.6, from - 4], [2.4, from], [2.4, to], [1.4, to + 3], [0.05, to + 9]], 20, { solid: true });
    for (let y = from + 12; y < to - 4; y += 24.5) q.turned([[2.4, y], [3.3, y + 0.5], [3.3, y + 1.3], [2.8, y + 1.7], [3.3, y + 2.1], [3.3, y + 2.9], [2.4, y + 3.4]], 20);
    iron(q, [0.07, 0.075, 0.09]);
    for (const y of hubs) q.turned([[2.4, y - 3.4], [4.4, y - 2.4], [4.8, y], [4.4, y + 2.4], [2.4, y + 3.4]], 20, { solid: true });
  });
  return k;
}

// The works between the two holes: a floor of girders below, one above, and what stands still between them.
export function works(k) {
  const [lo, hi] = HOLD, beams = 8;
  k.within(new Matrix4().makeTranslation(TOWER.x, 0, TOWER.z), (q) => {
    for (const y of [lo, hi]) {
      iron(q, [0.085, 0.080, 0.078], 0.4);
      for (let i = 0; i < beams; i++) { const a = (i / beams) * TAU; q.truss([Math.sin(a) * 6, y, Math.cos(a) * 6], [Math.sin(a) * (IN + 1), y, Math.cos(a) * (IN + 1)], 3.2); }
      q.within(new Matrix4().makeTranslation(0, y, 0).multiply(new Matrix4().makeRotationX(Math.PI / 2)), (p) => { p.hoop(20, 0.7, 3.2, { n: 40 }).hoop(38, 0.7, 3.2, { n: 56 }).hoop(54, 0.7, 3.2, { n: 72 }); });
      wood(q, [0.20, 0.12, 0.07]);
      // Planks, with gaps to see through.
      for (let i = 0; i < beams; i++) { const a = ((i + 0.5) / beams) * TAU; q.at(0, y + 1.7, 0, a, (p) => { for (const z of [12, 16, 24, 29, 34, 42, 47, 53, 58]) p.brick(0, 0, z, z * 0.72, 0.25, 3.2, { skip: '' }); }); }
      q.ghost((p) => p.cap(ngon(IN + 1, 20), y - 1.6, { up: false }).cap(ngon(IN + 1, 20), y + 1.8));
    }
    iron(q, [0.085, 0.080, 0.078], 0.4);
    for (let i = 0; i < 6; i++) { const a = ((i + 0.3) / 6) * TAU; q.truss([Math.sin(a) * 33, lo, Math.cos(a) * 33], [Math.sin(a) * 33, hi, Math.cos(a) * 33], 2.8); }
  });
  return k;
}
// Wheels of the works: where, how big, which way up and how fast. `lie` 0 is flat.
export const WHEELS = (() => {
  const [lo, hi] = HOLD, mid = (lo + hi) / 2, out = [[0, lo + 14, 0, 34, 70, 3.2, 0, 0, 0.10], [0, mid + 6, 0, 18, 38, 2.6, 0, 0, -0.22], [0, hi - 16, 0, 31, 64, 3.0, 0, 0, 0.13]];
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; out.push([Math.sin(a) * 43.6, lo + 14, Math.cos(a) * 43.6, 10.2, 21, 2.6, 0, 0, -0.10 * (70 / 21)], [Math.sin(a + 0.8) * 34, mid + 6, Math.cos(a + 0.8) * 34, 16.4, 34, 2.4, 0, 0, 0.22 * (38 / 34)]); }
  for (let i = 0; i < 3; i++) { const a = i * 2.09 + 1.3; out.push([Math.sin(a) * 50, mid + (i - 1) * 24, Math.cos(a) * 50, 13, 28, 2.2, Math.PI / 2, a, 0.3 * (i % 2 ? -1 : 1)]); }
  return out.map(([x, y, z, R, teeth, thick, lie, yaw, speed]) => ({ at: new Vector3(TOWER.x + x, y, TOWER.z + z), R, teeth, thick, lie, yaw, speed }));
})();

// ---- the great dial ----
export const DIAL = 40, FACING = (20 * Math.PI) / 180;
export const faceFrame = (a = FACING, y = FACE.y) => frame(a, y, FACE.out - 5);
const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const STROKES = { I: [[0, 0, 0, 1]], V: [[-0.42, 1, 0, 0], [0.42, 1, 0, 0]], X: [[-0.42, 0, 0.42, 1], [-0.42, 1, 0.42, 0]] }, ADVANCE = { I: 0.42, V: 0.98, X: 0.98 };

export function face(k, detail = 2) {
  const R = DIAL, W2 = 46, H0 = -58, H1 = 56, back = -(FACE.out - 5 - OUT + 6), sides = detail ? 64 : 28;
  // A house of stone for it, with a gable.
  stone(k, LIME, { w: 3.0, h: 1.3 });
  const ring = circle(R + 5, 0, 0, sides), wall = [[-W2, H0], [W2, H0], [W2, H1], [0, H1 + 44], [-W2, H1]];
  k.sheet(wall, [ring], (x, y) => [x, y, 0]);
  for (const s of [-1, 1]) k.face(...(s > 0 ? [[W2, H0, 0], [W2, H0, back], [W2, H1, back], [W2, H1, 0]] : [[-W2, H0, back], [-W2, H0, 0], [-W2, H1, 0], [-W2, H1, back]]), { solid: true });
  k.face([-W2, H0, back], [W2, H0, back], [W2, H0, 0], [-W2, H0, 0], { solid: true });
  k.use(M.SLATE, { tint: [0.17, 0.18, 0.21], w: 1.1, h: 0.8 });
  for (const s of [-1, 1]) { const a = [0, H1 + 44.6, 1.5], b = [s * (W2 + 2), H1 - 1.6, 1.5]; k.face(...(s > 0 ? [b, [b[0], b[1], back], [0, a[1], back], a] : [[b[0], b[1], back], b, a, [0, a[1], back]]), { solid: true }); }
  stone(k, PALE, { w: 2.0, h: 1.0 });
  k.reveal(circle(R + 2.4, 0, 0, sides), ring, -3.2, 0, { solid: true });
  if (detail) {
    // Corner piers with a panel on every stage, string courses, a moulded gable.
    for (const s of [-1, 1]) {
      for (const [y0, y1, w] of [[H0 - 6, -20, 10], [-20, 18, 9], [18, H1 + 6, 8]]) {
        stone(k, LIME, { w: 2.2, h: 1.15 }); k.brick(s * W2, (y0 + y1) / 2, 1.0, w, y1 - y0, 8, { solid: true });
        stone(k, PALE); k.brick(s * W2, y1 - 0.8, 1.2, w + 1.4, 1.6, 9.2);
        if (detail > 1) for (const x of [-w / 4, w / 4]) { const n = lancet(w * 0.3, y0 + 4, y1 - 8, { n: 4, x: s * W2 + x }); stone(k, SOOT); k.sheet(n, [], (u, y) => [u, y, 5.03], { solid: false }); stone(k, PALE); k.bead(n, 5.1, 0.22, { n: 5, closed: true }); }
      }
      k.at(s * W2, H1 + 6, 1.0, 0, (q) => { stone(q, PALE); q.skin([[5.2, 0], [4.2, 4], [2.4, 15], [0.5, 30]].map(([r, y]) => ngon(r, 8).map(([x, z]) => [x, y, z]).reverse()), { solid: true }); gilt(q); q.at(0, 30, 0, 0, (p) => p.turned([[0.4, 0], [1.2, 1.2], [1.2, 2.2], [0.2, 3.2], [0.03, 8]], 12)); });
      stone(k, PALE); k.bar([s * (W2 + 1), H1, 1.4], [0, H1 + 45.5, 1.4], 1.3, { solid: true });
      if (detail > 1) for (let i = 1; i < 10; i++) k.brick(s * (W2 - (i / 10) * W2), H1 + i * 4.5 + 2.6, 1.4, 1.7, 2.0, 1.7);
    }
    stone(k, PALE); k.brick(0, H0 - 1, 1.4, W2 * 2 + 4, 2.4, 6).brick(0, H1 - 1.2, 0.9, W2 * 2, 1.6, 2.2).brick(0, -R - 9.5, 0.6, W2 * 2, 1.0, 1.6);
    if (detail > 1) {
      // Three small windows and a rose in the gable, a blind arcade under the dial.
      for (const x of [-9, 0, 9]) { const o = lancet(5, H1 + 5, H1 + 13 + (x ? 0 : 3), { n: 5, x }); lead(k, 0.6); k.sheet(o, [], (u, y) => [u, y, 0.05], { solid: false }); stone(k, PALE); k.bead(o, 0.3, 0.45, { closed: true }); }
      for (let x = -W2 + 9; x <= W2 - 9; x += 5.75) { const o = lancet(3.8, H0 + 2.5, H0 + 6.5, { n: 4, x }); stone(k, SOOT); k.sheet(o, [], (u, y) => [u, y, 0.03], { solid: false }); stone(k, PALE); k.bead(o, 0.15, 0.3, { n: 5, closed: true }); }
    }
  }
  // Rings of gilt round white enamel.
  k.within(new Matrix4().makeRotationX(Math.PI / 2), (q) => {
    gilt(q);
    q.turned([[R + 2.6, -3.0], [R + 3.0, -1.6], [R + 1.9, -0.6], [R + 0.9, -1.4], [R + 0.2, -2.2]], sides, { solid: true });
    q.turned([[R * 0.70 + 0.5, -2.4], [R * 0.70 + 0.35, -1.9], [R * 0.70 - 0.35, -1.9], [R * 0.70 - 0.5, -2.4]].reverse().map(([r, y]) => [r, y]).reverse(), sides);
    q.turned([[15.6, -2.4], [16.4, -0.9], [14.6, -0.2], [13.2, -0.9], [13.0, -2.6]], 48, { solid: true });
  });
  k.use(M.ENAMEL, { tint: [0.86, 0.83, 0.76] });
  k.sheet(circle(R + 1, 0, 0, sides), [], (x, y) => [x, y, -2.5]);
  // A blue sky with gilt stars in the middle, as old clocks have it.
  k.use(M.ENAMEL, { tint: [0.030, 0.075, 0.20], seed: 1 });
  k.sheet(circle(R * 0.70, 0, 0, sides), [], (x, y) => [x, y, -2.42], { solid: false });
  if (!detail) return k;
  gilt(k);
  const r = rng(5);
  if (detail > 1) for (let i = 0; i < 46; i++) { const a = r() * TAU, d = 17.5 + Math.sqrt(r()) * 9, s = 0.35 + r() * 0.5; for (const t of [0, Math.PI / 2]) k.within(new Matrix4().makeTranslation(Math.cos(a) * d, Math.sin(a) * d, -2.36).multiply(new Matrix4().makeRotationZ(t)), (q) => q.face([-s, -s * 0.16, 0], [s, -s * 0.16, 0], [s, s * 0.16, 0], [-s, s * 0.16, 0])); }
  iron(k, [0.018, 0.020, 0.030]);
  for (let i = 0; i < 60; i++) k.within(new Matrix4().makeRotationZ(-(i / 60) * TAU), (q) => q.brick(0, R - (i % 5 ? 1.7 : 2.4), -2.35, i % 5 ? 0.35 : 0.8, i % 5 ? 1.6 : 3.0, 0.25));
  ROMAN.forEach((word, i) => k.within(new Matrix4().makeRotationZ(-(i / 12) * TAU).multiply(new Matrix4().makeTranslation(0, R * 0.745, -2.3)), (q) => {
    const size = 6.4, wide = [...word].reduce((sum, c) => sum + ADVANCE[c], 0) * size;
    let x = -wide / 2;
    for (const c of word) { const mid = x + (ADVANCE[c] * size) / 2; STROKES[c].forEach(([x0, y0, x1, y1], n) => q.bar([mid + x0 * size, y0 * size, 0], [mid + x1 * size, y1 * size, 0], (c === 'X' && n === 0) || (c === 'V' && n === 1) ? 0.26 : 0.62)); x += ADVANCE[c] * size; }
    q.brick(0, 0, 0, wide, 0.42, 0.5).brick(0, size, 0, wide, 0.42, 0.5);
  }));
  return k;
}

// One hand of the great dial, pointing up from its hub: blued steel with an open heart.
export function pointer(k, long, wide) {
  iron(k, [0.020, 0.045, 0.115]);
  const shape = [[-wide * 0.35, -long * 0.22], [wide * 0.35, -long * 0.22], [wide * 0.22, 0], [wide * 0.34, long * 0.45], [wide, long * 0.62], [wide * 0.72, long * 0.74], [wide * 0.16, long * 0.80], [0.05, long], [-0.05, long], [-wide * 0.16, long * 0.80], [-wide * 0.72, long * 0.74], [-wide, long * 0.62], [-wide * 0.34, long * 0.45], [-wide * 0.22, 0]];
  const heart = circle(wide * 0.42, 0, long * 0.64, 14);
  k.sheet(shape, [heart], (x, y) => [x, y, 0.35]).sheet(shape, [heart], (x, y) => [x, y, -0.35], { flip: true });
  k.reveal([...shape].reverse(), [...shape].reverse(), -0.35, 0.35).reveal(heart, heart, -0.35, 0.35);
  return k;
}

// ---- everything together ----
export const bays = [], corners = [], everyBay = [], towerAt = TOWER;
for (let i = 0; i < COUNT; i++) for (let b = 0; b < SIDES; b++) {
  everyBay.push(bayFrame(b, i));
  if (!isGone(b, i)) bays.push(bayFrame(b, i));
  if (!isGone(b, i) || !isGone(b - 1, i)) corners.push(cornerFrame(b, i));
}
// The bare masses, for flying into and hooking.
export function solid(hubs) {
  const k = new Mason(false);
  for (const m of bays) k.within(m, (q) => bay(q, 1));
  for (const m of corners) k.within(m, (q) => corner(q, 1));
  torn(k); feet(k, 1); crown(k, 1); axle(k, hubs); works(k);
  k.within(faceFrame(), (q) => face(q, 1));
  return k.collision();
}
