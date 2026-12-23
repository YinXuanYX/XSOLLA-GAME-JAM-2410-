import { CatmullRomCurve3 } from 'three';
import { rng } from '../../../core/noise.js';
import { BERRY, COCOA, DARK, GINGER, LEMON, LILAC, LIME, M, MILK, MINT, PINK, ROSE, SPONGE, TANGERINE, TAU, V, VANILLA, WAFERY, WARM, gingerman } from './kit.js';
import { beside } from './route.js';

// The great cake and the falls that pour from its far edge. All of it is built where it stands, so the numbers are places
// on the map. Angles run like on the kit's lathe: 0 looks back at whoever arrives, 90 to the right, 180 ahead.
const HERE = { world: [0, 0, 0], fixed: true }, RAD = Math.PI / 180;
const FRONT = { x: 42, z: -1078 }, SIDE = { x: 68, z: -1150 }, TALL = { x: 112, z: -1318 };
const TOP = 107, FOOT = -40; // of the falls
const FINGER = [0.95, 0.68, 0.36], COFFEE = [0.60, 0.36, 0.22], PALE = [0.50, 0.88, 0.70], BROWN = [0.40, 0.18, 0.085];
export const AMBER = [0.76, 0.31, 0.05];

const smooth = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
// Draws with fewer or more cuts than asked for at the moment.
export const cut = (k, by, draw) => { const q = k.q; k.q = q * by; draw(k); k.q = q; };
// `n` things along a part of a ring, each with its +z outward.
export const ring = (k, R, y, n, from, arc, draw) => { for (let i = 0; i < n; i++) { const a = from + ((i + 0.5) / n) * arc; k.at(Math.sin(a) * R, y, Math.cos(a) * R, { yaw: a }, (k) => draw(k, i)); } };

// ---- what cakes are made of ----

// Sponge in `n` layers, with jam and cream squeezed out between them.
function sponge(k, R, y0, y1, n, { from = 0, arc = TAU, sides = 48, gap = 3.2, jam = BERRY } = {}) {
  if (!k.full) return;
  const h = (y1 - y0 - gap * (n - 1)) / n, fine = k.q > 0.6, m = k.cuts(sides * 1.3, 8);
  const band = (y, tall, out, seed) => k.sheet(m, fine ? 3 : 2, (i, j) => {
    const a = from + (i / m) * arc, w = R * a, bulge = out * (0.8 + 0.35 * Math.sin(w * 0.13 + seed) * Math.sin(w * 0.047 + seed * 2)), t = fine ? [-0.05, 0.25, 0.78, 1.05][j] : j / 2, r = R + (fine ? [-0.6, bulge, bulge, -0.6] : [-0.3, bulge, -0.3])[j];
    return [Math.sin(a) * r, y + tall * t, Math.cos(a) * r];
  });
  for (let i = 0; i < n; i++) {
    const y = y0 + i * (h + gap);
    k.paint(M.CAKE, SPONGE).lathe(fine ? [[R - 0.7, y], [R, y + 1.4], [R, y + h - 1.4], [R - 0.7, y + h]] : [[R, y], [R, y + h]], { sides, from, arc });
    if (i === n - 1) break;
    if (k.q > 0.35) { k.paint(M.GLAZE, jam); band(y + h, gap * 0.42, 0.7, i + 1); }
    k.paint(M.CREAM, MILK); band(y + h + gap * 0.36, gap * 0.64, 1.25, i + 5);
  }
}

// Icing that ran over the edge of a round tier, in drops of every length, about one for each `every` metres.
export function icing(k, R, y, { long = 11, lap = 7, thick = 1.5, every = 13, from = 0, arc = TAU, seed = 1 } = {}) {
  if (!k.full) return;
  if (k.q < 0.35) every *= 1.4;
  const whole = arc > TAU - 0.01, r = rng(seed), n = Math.max(3, Math.round((R * arc) / every)), per = k.cuts(8, 3), cols = n * per, fine = k.q > 0.6;
  const drops = Array.from({ length: n + 3 }, () => [(r() - 0.5) * 0.44, 0.20 + 0.11 * r(), 0.30 + 0.70 * r() ** 1.3]);
  const hang = (x) => { let h = 0; for (let i = Math.floor(x); i < Math.floor(x) + 3; i++) { const [off, w, l] = drops[whole ? i % n : i], d = Math.abs(x - i + 0.5 - off) / w; if (d < 2.6) h = Math.max(h, l * Math.exp(-(d ** 3) * 0.55)); } return long * (0.15 + 0.85 * h); };
  const rows = fine ? [(h) => [-0.2, -h - 0.25 * thick], (h) => [thick * 0.62, -h - 0.74 * thick], (h) => [thick * 1.24, -h - 0.05 * thick], (h) => [thick * 1.2, -h * 0.78], (h) => [thick * 0.96, -h * 0.36], () => [thick * 0.84, thick * 0.3], () => [thick * 0.1, thick * 0.94], () => [-lap * 0.94, thick * 0.74], () => [-lap, -0.1]]
    : [(h) => [-0.2, -h - 0.5 * thick], (h) => [thick * 1.15, -h * 0.9], () => [thick, 0], () => [-1, thick], () => [-lap, -0.1]];
  k.sheet(cols, rows.length - 1, (i, j) => { const a = from + (i / cols) * arc, [o, h] = rows[j](hang(i / per)); return [Math.sin(a) * (R + o), y + h, Math.cos(a) * (R + o)]; }, { wrap: whole, uv: (i, j) => [(i / cols) * arc * R, j] });
}

// A round tier with its lid. `from` and `arc` in degrees is what people fly past, the rest of it is cut coarsely.
function tier(k, R, y0, y1, { from = 0, arc = 360, wall, lid = PINK, kind = M.CREAM, ...o }) {
  const a = from * RAD, b = arc * RAD;
  k.ghost((k) => k.lathe([[R, y0], [R, y1], [0, y1]], { sides: 64, solid: true }));
  if (!k.full) return;
  wall(a, b);
  k.paint(kind, lid).lathe([[R - 1, y1], [0, y1]], { sides: 48 });
  icing(k, R, y1, { from: a, arc: b, ...o });
  if (b < TAU - 0.01) cut(k, 0.4, (k) => { icing(k, R, y1, { from: a + b, arc: TAU - b, ...o, every: 22 }); k.paint(M.CAKE, SPONGE).lathe([[R, y0], [R, y1]], { from: a + b, arc: TAU - b }); });
}

// Whipped cream, wound up to a tip in a few turns.
export function dollop(k, r, h, { turns = 3, sides = 13 } = {}) {
  if (!k.full) return;
  const n = k.cuts(sides, 6), m = k.cuts(turns * 4, sides > 20 ? 8 : k.q > 0.35 ? 6 : 3), spins = Math.min(turns, Math.floor(m / 3)), deep = m < 6 ? 0 : 0.16;
  k.sheet(n, m, (i, j) => { const t = j / m, a = (i / n) * TAU, p = (spins * t - i / n) * TAU, w = r * (1 - t) ** 0.76 * (1 + deep * Math.cos(p)); return [Math.sin(a) * w, h * (t ** 0.94 + (deep * 0.55 * Math.sin(p) * t * (1 - t) * 4) / spins), Math.cos(a) * w]; }, { wrap: true });
}

// A strawberry `r` thick, its tip in the cream and its leaves on top.
function strawberry(k, r, { solid = true, seeds = true } = {}) {
  const fine = k.q > 0.6, top = 2.05 * r, line = (t) => [r * Math.max(0, Math.sin(Math.PI * t ** 1.35)) ** 0.65 * (0.74 + 0.34 * t), (2.5 * t - 0.45) * r];
  k.ghost((k) => solid && k.lathe([[0, -0.45 * r], [r * 0.9, r * 0.8], [r * 0.8, r * 1.5], [0, top]], { sides: 16, solid: true }));
  if (!k.full) return;
  const n = fine ? 10 : 5;
  k.paint(M.GLAZE, BERRY).lathe(Array.from({ length: n + 1 }, (_, i) => (i % n ? line(i / n) : [0, line(i / n)[1]])), { sides: 18 });
  k.paint(M.GLAZE, [0.13, 0.44, 0.07]).sheet(14, fine ? 2 : 1, (i, j) => { const a = (i / 14) * TAU, [l, y] = (i % 2 ? [[1.06, -0.52], [0.66, -0.05], [0.1, 0.05]] : [[0.40, -0.02], [0.30, 0.03], [0.1, 0.05]])[j && !fine ? 2 : j]; return [Math.sin(a) * l * r, top + y * r, Math.cos(a) * l * r]; }, { wrap: true });
  if (fine) k.tube([[0, top, 0], [r * 0.05, top + r * 0.32, 0], [r * 0.22, top + r * 0.58, 0]], r * 0.075, { sides: 6, steps: 6 });
  if (!k.detail || !seeds) return;
  // Seeds in one go, a little pyramid each.
  const pts = [], nor = [], index = [];
  for (let i = 0; i < 46; i++) {
    const t = 0.24 + (i / 46) * 0.60, a = i * 2.39996, [R, y] = line(t), [R2, y2] = line(t + 0.02), l = Math.hypot(R2 - R, y2 - y), up = [(Math.sin(a) * (R2 - R)) / l, (y2 - y) / l, (Math.cos(a) * (R2 - R)) / l], side = [Math.cos(a), 0, -Math.sin(a)], out = [(Math.sin(a) * (y2 - y)) / l, -(R2 - R) / l, (Math.cos(a) * (y2 - y)) / l], o = [Math.sin(a) * R, y, Math.cos(a) * R], base = pts.length / 3;
    for (const [s, u, w] of [[0.036, 0, 0], [0, 0.066, 0], [-0.036, 0, 0], [0, -0.066, 0], [0, 0, 0.04]]) for (let c = 0; c < 3; c++) { pts.push(o[c] + r * (side[c] * s + up[c] * u + out[c] * w)); nor.push(out[c] + side[c] * s * 9 + up[c] * u * 5); }
    for (let c = 0; c < 4; c++) index.push(base + c, base + ((c + 1) % 4), base + 4);
  }
  k.paint(M.GLAZE, LEMON).mesh(pts, nor, null, index);
}

const cherry = (k, r) => { k.paint(M.GLAZE, BERRY).ball(r, { sides: 14, rows: 8 }); if (k.detail) k.paint(M.GLAZE, [0.20, 0.42, 0.08]).tube([[0, r * 0.8, 0], [r * 0.3, r * 2, 0], [r * 1.1, r * 2.9, 0]], r * 0.09, { sides: 5, steps: 8 }); };
// A piped garland on a round wall between two angles, hanging `dip` deep.
const swag = (k, R, a, b, y, dip, r) => k.tube(Array.from({ length: 7 }, (_, i) => { const t = i / 6, c = a + (b - a) * t; return [Math.sin(c) * R, y - dip * 4 * t * (1 - t), Math.cos(c) * R]; }), (t) => r * (0.4 + 0.75 * Math.sin(Math.PI * t)), { sides: 7, steps: 12, ends: '' });
// Something round stuck on a wall.
const stud = (k, R, y, a, r, tint) => k.at(Math.sin(a) * R, y, Math.cos(a) * R, { yaw: a, pitch: Math.PI / 2 }, (k) => k.paint(M.SUGAR, tint).lathe([[r, -0.2], [r * 0.9, r * 0.45], [r * 0.52, r * 0.82], [0, r * 0.95]], { sides: 9 }));
const flame = (k, x, y, h) => k.at(x, y, 0, (k) => { k.paint(M.GLOW, [1.0, 0.52, 0.13], 5).lathe([[0, 0], [h * 0.17, h * 0.09], [h * 0.25, h * 0.26], [h * 0.19, h * 0.5], [h * 0.08, h * 0.78], [0, h]], { sides: 12 }); k.lamp(0, h * 0.35, 0, h * 2.2, WARM, 0.7); });

function candle(k, h, tint, second = 0, r = 1.9) {
  k.cane([[0, 0, 0], [0, h, 0]], r, { tint, extra: second, pitch: 8, ends: 'flat', solid: true });
  if (!k.full) return;
  k.paint(M.CREAM, MILK).lathe([[r, h - 3.4], [r * 1.3, h - 2.4], [r * 1.26, h], [r * 0.8, h + 0.5], [0, h + 0.3]], { sides: 12 });
  if (k.detail) k.paint(M.CHOC, COCOA).tube([[0, h, 0], [0, h + 2, 0]], 0.2, { sides: 5, ends: '' });
  flame(k, 0, h + 1.4, 5.6);
}

// ---- the digits on top ----

// An outline moved outward by `d`.
const swell = (line, d) => line.map(([x, y], i) => { const n = line.length, [ax, ay] = line[(i + n - 1) % n], [bx, by] = line[(i + 1) % n], a = Math.hypot(x - ax, y - ay), b = Math.hypot(bx - x, by - y), nx = (y - ay) / a + (by - y) / b, ny = -(x - ax) / a - (bx - x) / b, l = nx * nx + ny * ny; return [x + (2 * d * nx) / l, y + (2 * d * ny) / l]; });
const oval = (a, b) => Array.from({ length: 30 }, (_, i) => [Math.cos((i / 30) * TAU) * a, 3.3 + Math.sin((i / 30) * TAU) * b]);
const ONE = [[-1.6, 0], [1.6, 0], [1.6, 1.2], [0.8, 1.2], [0.8, 6.6], [-0.35, 6.6], [-1.8, 5.35], [-1.8, 4.0], [-0.6, 4.75], [-0.6, 1.2], [-1.6, 1.2]];

// ---- the horseshoe ----

// A way over the map in plan. `at(d)` gives the place after d metres and the direction to its left hand side turned out
// of the wall: whoever looks at the wall sees d grow to the right.
export function road(points) {
  const curve = new CatmullRomCurve3(points, false, 'centripetal'), n = 240, list = curve.getSpacedPoints(n), long = curve.getLength();
  const way = list.map((_, i) => { const a = list[Math.max(0, i - 1)], b = list[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); return [-(b.z - a.z) / l, (b.x - a.x) / l]; });
  return { long, at(d) { const f = Math.min(n - 0.001, Math.max(0, (d / long) * n)), i = Math.floor(f), t = f - i, mix = (a, b) => a + (b - a) * t; return { x: mix(list[i].x, list[i + 1].x), z: mix(list[i].z, list[i + 1].z), nx: mix(way[i][0], way[i + 1][0]), nz: mix(way[i][1], way[i + 1][1]) }; } };
}
const NOSE = { x: 60, z: -1497, r: 8 }, BAY = { x: 106, z: -1428, r: 76 }, OUTER = { x: 118, z: -1416, r: 104, from: 44 * RAD, arc: 172 * RAD };
const on = ({ x, z, r }, a) => V(x + Math.sin(a * RAD) * r, 0, z + Math.cos(a * RAD) * r);
// The rim the falls pour over: round the nose beside the line, along the far wall, and back to the cake.
const RIM = road([...[152, 184, 215, 243, 270, 298, 326].map((a) => on(NOSE, a)), ...Array.from({ length: 14 }, (_, i) => on(BAY, 208 - i * 12))]);

// Frosting that wells up behind a rim, rolls over it and drops into the clouds, `a` to `b` metres along the way `path`.
// It falls in `ropes`. On each of its `steps` [y, reach] it lands on a round shelf and pours over the edge of that. A stone
// [d, y, size] parts it: the stream heaps up above and closes again further down.
function curtain(k, path, a, b, { top = TOP, foot = FOOT, back = 13, out = 0.8, tint = PINK, speed = 12, ropes = Math.round((b - a) / 4.4), seed = 1, stones = [], steps = [], mid = 0.5 } = {}) {
  const wide = b - a, r = rng(seed), per = k.cuts(6, 2), cols = ropes * per + 4, fine = k.q > 0.6, fat = Array.from({ length: ropes }, () => (1.0 + 1.7 * r()) * (wide / ropes / 4.4)), way = [], run = [0], lands = [];
  // How far a shelf sticks out here, 1 in its middle.
  const shelf = (u) => { const v = u < mid ? (mid - u) / mid : (u - mid) / (1 - mid); return Math.max(0, 1 - v * v) ** 1.2; };
  // Rows down the stream: metres out from the rim, metres more in the middle of a shelf, height, and which way it is thick.
  for (const t of fine ? [0, 0.4, 0.8] : [0]) way.push([-back + t * (back - 3), 0, top + 1.5, 0, 1]);
  const lip = (o, more, y) => { for (const t of fine ? [0, 0.3, 0.6, 0.85] : [0, 0.6]) { const s = Math.sin((t * Math.PI) / 2), c = Math.cos((t * Math.PI) / 2); way.push([o + s * 4.5, more, y - (1 - c) * 4.5, s, c]); } };
  const fall = (o, more, y, end) => { const n = Math.max(2, Math.round((k.cuts(25, 8) * (y - end)) / (top - foot))); for (let i = 0; i <= n; i++) { const h = 4.5 + (y - 4.5 - end) * (i / n) ** 1.45; way.push([o + out * (Math.sqrt(h) - 2.12), more, y - h, 1, 0]); } return way.at(-1)[0]; };
  let from = [1.5, 0, top + 1.5];
  lip(-3, 0, top + 1.5);
  for (const [y, reach] of steps) {
    const o = fall(...from, y + 1.6), more = from[1];
    lands.push([o, more, y]);
    for (const t of fine ? [0.25, 0.6, 0.92] : [0.6]) way.push([o + 1, more + reach * t, y + 1.4, 0, 1]);
    lip(o + 1, more + reach, y + 1.4);
    from = [o + 5.5, more + reach, y + 1.4];
  }
  fall(...from, foot);
  for (let i = 1; i < way.length; i++) run.push(run[i - 1] + Math.hypot(way[i][0] + way[i][1] - way[i - 1][0] - way[i - 1][1], way[i][2] - way[i - 1][2]));
  k.ghost((k) => k.sheet(8, way.length - 1, (i, j) => { const [o, more, y, s] = way[way.length - 1 - j], u = i / 8, p = path.at(a + u * wide), f = o + more * shelf(u) + 1.8 * s; return [p.x + p.nx * f, y, p.z + p.nz * f]; }, { solid: true }));
  if (!k.full) return;
  k.paint(M.FLOW, tint, speed).sheet(cols, way.length - 1, (i, j) => {
    const w = way.length - 1 - j, [base, more, y, no, ny] = way[w], v = run[w], grow = smooth((top - y - 1) / 24), c = Math.min(ropes, Math.max(0, (i - 2) / per)), u = c / ropes, rope = Math.min(ropes - 1, Math.floor(c)), f = c - rope, free = Math.min(1, 5 * u, 5 * (1 - u));
    let x = a + u * wide + free * grow * (1.2 * Math.sin(v * 0.05 + c * 0.9 + seed) + 0.7 * Math.sin(v * 0.12 + c * 1.7));
    let deep = (0.25 + 0.75 * grow) * fat[rope] * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2)) + grow * (2.4 * Math.sqrt(Math.max(0, Math.sin(Math.PI * u))) + free * (1.5 * Math.sin(c * 0.8 + v * 0.022 + seed) + 0.9 * Math.sin(c * 0.33 - v * 0.05)));
    let gone = 0;
    for (const [d, sy, s] of stones) {
      const q = (x - d) / s, narrow = 1 - 0.9 * Math.min(1, Math.max(0, (sy + 0.3 * s - y) / (3.4 * s))), here = smooth((sy + 1.6 * s - y) / (0.7 * s)) * (1 - smooth((sy - 1.4 * s - y) / (2.2 * s)));
      deep += 0.9 * s * Math.exp(-q * q * 0.9 - ((y - sy - 1.7 * s) / (1.0 * s)) ** 2);
      gone = Math.max(gone, here * Math.exp(-((q / (0.96 * narrow)) ** 4)));
      x += 0.9 * s * q * Math.exp(-q * q * 0.8) * here;
    }
    // Close to where the rim begins there is less room behind it.
    const edge = i === 0 || i === cols ? 1 : i === 1 || i === cols - 1 ? 0.45 : gone, p = path.at(x), o = Math.max(base, -5 - x * 0.32) + more * shelf(u), far = o + no * deep, reach = far + (Math.min(far, -1.4) - far) * edge;
    return [p.x + p.nx * reach, y + ny * (deep - 2 * edge), p.z + p.nz * reach];
  }, { uv: (i, j) => [((i / per) * wide) / ropes, run[way.length - 1 - j]] });
  // Froth where it lands on a shelf.
  if (k.q > 0.35) for (const [o, more, y] of lands) for (let i = 0; i < 9; i++) { const u = (i + 0.3 + 0.4 * r()) / 9, p = path.at(a + u * wide), f = o + more * shelf(u) + 2.5 + 2 * r(), s = 2.4 + 1.9 * r(); k.paint(M.CREAM, MILK).at(p.x + p.nx * f, y + 1.6, p.z + p.nz * f, { scale: [1.15, 0.8, 1.15] }, (k) => k.ball(s, { sides: 10, rows: 7 })); }
}

// One stream falling free from [x, z], round and twisted. It drifts by `drift` metres on its way down.
function stream(k, x, z, r, { top, foot = FOOT, drift = [0, 0], tint = AMBER, speed = 9, ropes = 6, seed = 1 }) {
  k.ghost((k) => k.tube([[x, top, z], [x + drift[0], foot, z + drift[1]]], r, { solid: true }));
  if (!k.full) return;
  const per = k.cuts(6, 2), cols = ropes * per, n = k.cuts(24, 7);
  k.paint(M.FLOW, tint, speed).sheet(cols, n, (i, j) => {
    const t = 1 - j / n, h = t ** 1.4, v = h * (top - foot), a = (i / cols) * TAU + v * 0.012 + 0.25 * Math.sin(v * 0.05 + seed), f = (i / per) % 1, w = r * (0.78 + 0.34 * Math.sqrt(1 - (2 * f - 1) ** 2) + 0.10 * Math.sin(v * 0.09 + i)) * (0.8 + 0.35 * h) * Math.min(1, 0.1 + t * 9), m = Math.sqrt(h);
    return [x + drift[0] * m + Math.sin(a) * w, top - v, z + drift[1] * m + Math.cos(a) * w];
  }, { wrap: true, uv: (i, j) => [(i / cols) * TAU * r, (1 - j / n) ** 1.4 * (top - foot)] });
}

// Foam where a stream lands. `spots` are [x, z, spread].
export function foam(k, spots, tint, seed, { y = FOOT, size = 9 } = {}) {
  const r = rng(seed);
  spots.forEach(([x, z, spread], i) => {
    const a = r() * TAU, d = r() * spread, R = size * (0.6 + 0.75 * r()), up = r() * 5, white = r() < 0.6;
    if (k.q > 0.6 || i % 2 === 0) k.paint(M.CREAM, white ? MILK : tint).at(x + Math.sin(a) * d, y + up, z + Math.cos(a) * d, { scale: [1, 0.82, 1] }, (k) => k.ball(R, { sides: 13, rows: 8 }));
  });
}
const landing = (a, b, n) => Array.from({ length: n }, (_, i) => { const p = RIM.at(a + ((i + 0.5) / n) * (b - a)), o = 16 + (i % 4) * 7; return [p.x + p.nx * o, p.z + p.nz * o, 5]; });
// A strawberry stuck in the falls.
const stone = (k, [d, y, s]) => { const p = RIM.at(d); k.at(p.x + p.nx * s * 0.5, y - s * 1.1, p.z + p.nz * s * 0.5, { yaw: Math.atan2(p.nx, p.nz), pitch: 0.35 }, (k) => strawberry(k, s)); };
const PARTED = { pink: [36, 86, 6.5], cocoa: [130, 92, 6] };

// Somebody who has taken to the river on a wafer, and has just seen where it goes.
function sailor(k) {
  const p = RIM.at(93);
  k.at(p.x + p.nx * 0.4, TOP + 3.6, p.z + p.nz * 0.4, { yaw: Math.atan2(p.nx, p.nz) - 0.2, pitch: 0.34 }, (k) => {
    k.paint(M.WAFER, WAFERY).brick(9, 1.5, 14, { round: k.q > 0.6 ? 0.3 : 0 });
    k.at(0, 6.6, -1.5, { pitch: -0.42, scale: 6 }, (k) => {
      k.paint(M.COOKIE, GINGER).cutout(gingerman(k.q > 0.6 ? 7 : 4), 0.26, { round: 0.08 });
      if (k.q < 0.35) return;
      for (const s of [-1, 1]) {
        k.paint(M.GLAZE, DARK).at(s * 0.12, 0.74, 0.13, (k) => k.ball(0.055, { sides: 10, rows: 6 }));
        k.paint(M.CREAM, MILK).tube([[s * 0.60, 0.29, 0.12], [s * 0.65, 0.18, 0.14], [s * 0.60, 0.06, 0.12]], 0.03, { sides: 5, steps: 6 });
      }
      k.paint(M.GLAZE, DARK).at(0, 0.56, 0.12, { scale: [1, 1.3, 0.6] }, (k) => k.ball(0.07, { sides: 10, rows: 6 }));
      for (const y of [0.12, -0.12]) k.paint(M.GLAZE, PINK).at(0, y, 0.12, (k) => k.ball(0.075, { sides: 10, rows: 6 }));
    });
  });
}

// ---- pieces ----

export const PIECES = {
  // The two tiers in front: mint over sponge, and a white one with pink garlands.
  cakeFront: { draw(k) {
    k.at(FRONT.x, 0, FRONT.z, (k) => {
      tier(k, 130, -52, 14, { from: 200, arc: 235, lid: PALE, long: 13, every: 21, lap: 9, thick: 2, seed: 3, wall: (from, arc) => sponge(k, 130, -52, 13, 3, { from, arc, gap: 4 }) });
      tier(k, 92, 14, 50, { from: 200, arc: 235, lid: PINK, long: 12, seed: 8, wall: (from, arc) => k.paint(M.CREAM, VANILLA).lathe([[92.6, 14], [92, 18], [92, 50]], { sides: 64, from, arc }) });
      if (!k.full) return;
      const n = 13, a0 = 208 * RAD, w = (218 * RAD) / n, tints = [LEMON, MINT, LILAC];
      for (let i = 0; i < n; i++) {
        k.paint(M.CREAM, PINK); swag(k, 92.4, a0 + i * w, a0 + (i + 1) * w, 34, 7.5, 1.7);
        if (k.q > 0.6) { k.paint(M.CREAM, MILK); swag(k, 92.3, a0 + i * w, a0 + (i + 1) * w, 31, 8.5, 1.0); }
        if (k.q > 0.35) { stud(k, 92.6, 34.4, a0 + i * w, 2.7, tints[i % 3]); stud(k, 92, 21, a0 + (i + 0.5) * w, 1.8, tints[(i + 1) % 3]); }
      }
      k.paint(M.CREAM, MILK);
      if (k.q > 0.35) ring(k, 93.5, 13.6, 26, a0, 218 * RAD, (k) => cut(k, 0.5, (k) => k.ball(2.6, { sides: 14, rows: 8 }))); // pearls round the foot of the wall
      ring(k, 85, 51, 15, a0, 218 * RAD, (k, i) => { k.paint(M.CREAM, MILK); dollop(k, 4.6, 5.4); if (i % 2) k.at(0, 5.6, 0, (k) => cherry(k, 2.4)); });
      ring(k, 121, 15.5, 11, a0, 218 * RAD, (k) => { k.paint(M.CREAM, MILK); cut(k, 0.8, (k) => dollop(k, 7, 8.5)); });
      // The fourth place stays empty: a pad hangs over it.
      ring(k, 107, 14.5, 9, a0 + 0.12, 200 * RAD, (k, i) => i !== 3 && (i % 3 === 1 ? k.paint(M.SUGAR, [LEMON, LIME, TANGERINE][(i / 3) | 0]).gumdrop(8, 11) : k.at(0, 0, 0, { yaw: i, pitch: 0.12 }, (k) => strawberry(k, 6.4, { solid: false, seeds: false }))));
    });
  } },
  // A charlotte: sponge fingers all round, held by a ribbon, with strawberries heaped on top.
  cakeSide: { draw(k) {
    k.at(SIDE.x, 0, SIDE.z, (k) => {
      const from = 175 * RAD, arc = 245 * RAD, n = k.q > 0.6 ? 46 : 24, r = rng(12), fat = ((84 * arc) / n) * 0.53;
      k.ghost((k) => k.lathe([[83, -52], [84, 80], [66, 85], [0, 99]], { sides: 60, solid: true }));
      if (!k.full) return;
      sponge(k, 82, -52, 28, 3, { from, arc, gap: 3.6 });
      k.paint(M.CAKE, SPONGE); cut(k, 0.5, (k) => k.lathe([[82, -52], [82, 80]], { from: from + arc, arc: TAU - arc }));
      k.paint(M.SUGAR, FINGER);
      ring(k, 81, 24, n, from, arc, (k) => { const h = 57 + r() * 6; k.at(0, 0, 0, { roll: (r() - 0.5) * 0.03 }, (k) => k.lathe([[fat, 0], [fat, h - fat], [fat * 0.84, h - fat * 0.42], [fat * 0.45, h - fat * 0.08], [0, h]], { sides: 9, from: -2.1, arc: 4.2 })); });
      k.paint(M.GLAZE, PINK).lathe([[84.4, 45], [85.4, 46.2], [85.4, 55.8], [84.4, 57]], { sides: 60, from, arc });
      ring(k, 86, 51, 1, -56 * RAD, 0, (k) => {
        const loop = [[0, 0], [5, 4.2], [12, 7.6], [18, 7.2], [20, 2], [18.4, -3.6], [12, -5], [5, -3]], tail = [[-2.4, 0], [2.4, 0], [6.4, -20], [2.2, -18], [-1.6, -21.5]];
        for (const s of [-1, 1]) k.at(0, 0, 1.6, { yaw: -s * 0.26, scale: [s, 1, 1] }, (k) => {
          k.paint(M.GLAZE, PINK).cutout(loop, 3.4, { round: 1.2, holes: [[[8.5, 2.6], [15.6, 4], [16.2, -0.6], [9, -1.6]]] });
          k.at(1.6, -1, -1, { roll: 0.22 }, (k) => k.cutout(tail, 1.6, { round: 0.6 }));
        });
        k.paint(M.GLAZE, ROSE).at(0, 0, 2.4, { scale: [1, 1.15, 0.8] }, (k) => k.ball(3.4, { sides: 16, rows: 9 }));
      });
      k.paint(M.CREAM, MILK).lathe([[80, 79], [76, 84], [62, 88], [40, 95], [18, 98.5], [0, 99]], { sides: 36 });
      ring(k, 66, 86, 10, 190 * RAD, 220 * RAD, (k, i) => k.at(0, 0, 0, { yaw: i * 2, pitch: 0.24 }, (k) => strawberry(k, 6.2 + (i % 3) * 0.7, { seeds: i < 7 })));
      ring(k, 44, 93, 6, 175 * RAD, 235 * RAD, (k, i) => k.at(0, 0, 0, { yaw: i, pitch: 0.18 }, (k) => strawberry(k, 7.4, { seeds: false })));
      k.at(0, 97, 0, (k) => strawberry(k, 9.5, { seeds: false }));
    });
  } },
  // The tall one, four tiers up to the candles.
  cakeTall: { draw(k) {
    k.at(TALL.x, 0, TALL.z, (k) => {
      tier(k, 118, -52, 30, { from: 200, arc: 240, lid: MILK, long: 12, every: 22, lap: 9, thick: 2, seed: 21, wall: (from, arc) => sponge(k, 118, -52, 29, 3, { from, arc, gap: 4 }) });
      tier(k, 100, 30, 78, { from: 185, arc: 250, lid: BROWN, kind: M.CHOC, long: 17, every: 15, thick: 1.7, seed: 5, wall: (from, arc) => k.paint(M.CREAM, VANILLA).lathe([[100, 30], [100, 78]], { sides: 64, from, arc }) });
      tier(k, 84, 78, 111, { from: 175, arc: 265, lid: PINK, long: 12, seed: 14, wall: (from, arc) => sponge(k, 84, 78, 110, 3, { from, arc, gap: 3, sides: 56 }) });
      k.at(12, 0, -8, (k) => tier(k, 40, 111, 126, { lid: PALE, long: 8, every: 12, lap: 5, thick: 1.2, seed: 30, wall: () => k.paint(M.CREAM, VANILLA).lathe([[40, 111], [40, 126]], { sides: 44 }) }));
      if (!k.full) return;
      const n = 14, a0 = 190 * RAD, w = (240 * RAD) / n;
      for (let i = 0; i < n; i++) {
        k.paint(M.CREAM, ROSE); swag(k, 100.4, a0 + i * w, a0 + (i + 1) * w, 52, 9.5, 2.0);
        if (k.q > 0.35) { stud(k, 100.6, 52.4, a0 + i * w, 3, [LEMON, LILAC][i % 2]); stud(k, 100, 36, a0 + (i + 0.5) * w, 2, [MINT, TANGERINE][i % 2]); }
      }
      ring(k, 92, 79.4, 16, a0, 235 * RAD, (k, i) => { k.paint(M.CREAM, i % 2 ? ROSE : MILK); dollop(k, 5, 6.6); });
      ring(k, 77, 112, 17, 170 * RAD, 250 * RAD, (k, i) => { k.paint(M.CREAM, MILK); dollop(k, 4.4, 5.2); if (i % 2 === 0) k.at(0, 5.4, 0, (k) => cherry(k, 2.5)); });
      k.at(12, 0, -8, (k) => { k.paint(M.CREAM, PINK); if (k.q > 0.35) ring(k, 41.4, 111.4, 22, 170 * RAD, 250 * RAD, (k) => cut(k, 0.5, (k) => k.ball(2, { sides: 12, rows: 7 }))); });
    });
  } },
  // Ten candles' worth: a "1" and a "0" among striped ones.
  candles: { draw(k) {
    k.at(TALL.x + 12, 126, TALL.z - 8, { yaw: -0.66 }, (k) => {
      for (const [x, line, hole, tint] of [[-12, ONE, null, PINK], [11, oval(2.15, 3.3), oval(0.85, 1.9), TANGERINE]]) k.at(x, 0, 12, { scale: 5.2 }, (k) => {
        k.paint(M.GLAZE, MILK).cutout(swell(line, 0.26), 1.0, { round: 0.16, holes: hole ? [swell(hole, -0.24)] : [], solid: true });
        k.paint(M.SPRINKLE, tint).cutout(line, 1.36, { round: 0.14, holes: hole ? [hole] : [] });
        if (k.detail) k.paint(M.CHOC, COCOA).tube([[0.1, 6.7, 0], [0.1, 7.5, 0]], 0.07, { sides: 5, ends: '' });
        flame(k, 0.1, 7.1, 2.1);
      });
    });
    k.at(TALL.x, 111, TALL.z, (k) => { const look = [LILAC, MINT, LEMON, PINK]; [198, 217, 236, 255, 274, 352, 10, 28].forEach((a, i) => ring(k, 64, 0, 1, a * RAD, 0, (k) => candle(k, 17 + ((i * 7) % 5) * 1.6, look[i % 4]))); });
  } },
  // What the falls pour from: the far wall of the cake, bent like a horseshoe round a bay.
  cliff: { draw(k) {
    const { x, z, r: R, from, arc } = OUTER;
    k.ghost((k) => { k.at(x, 0, z, (k) => k.lathe([[R, -52], [R, TOP]], { sides: 44, from, arc, solid: true })); k.sheet(16, 1, (i, j) => { const p = RIM.at((i / 16) * RIM.long); return [p.x, j ? TOP : -52, p.z]; }, { solid: true }); });
    const inner = Array.from({ length: 33 }, (_, i) => { const p = RIM.at((i / 32) * RIM.long); return [p.x, p.z]; }), back = Array.from({ length: 25 }, (_, i) => { const a = from + (i / 24) * arc; return [x + Math.sin(a) * R, z + Math.cos(a) * R]; });
    k.paint(M.CREAM, ROSE).floor([...inner, ...back], TOP - 0.3, { solid: true });
    if (!k.full) return;
    k.at(NOSE.x, 0, NOSE.z, (k) => { k.paint(M.CAKE, SPONGE).lathe([[7.4, -52], [7.4, TOP - 1.6]], { sides: 20 }); k.paint(M.CREAM, PINK).lathe([[7.4, TOP - 1.6], [5.6, TOP - 0.2], [4, TOP + 1.2], [0, TOP + 1.8]], { sides: 20 }); });
    const m = k.cuts(56, 16), band = (y0, y1, o) => k.sheet(m, 2, (i, j) => { const p = RIM.at((i / m) * RIM.long), e = j === 1 ? o : 0; return [p.x + p.nx * e, y0 + ((y1 - y0) * j) / 2, p.z + p.nz * e]; });
    for (const [y0, y1] of [[-52, 4], [10, 55], [61, TOP - 1.6]]) { k.paint(M.CAKE, SPONGE); band(y0, y1, 0.4); }
    for (const y of [4, 55]) { k.paint(M.GLAZE, BERRY); band(y - 0.2, y + 2.4, 0.8); k.paint(M.CREAM, MILK); band(y + 2.2, y + 6.2, 1.6); }
    k.at(x, 0, z, (k) => {
      cut(k, 0.7, (k) => { sponge(k, R, -52, TOP - 1, 3, { from, arc, gap: 6 }); k.paint(M.CREAM, PINK); icing(k, R, TOP, { from, arc, long: 15, every: 18, lap: 6, thick: 2, seed: 41 }); });
      ring(k, R - 5, TOP + 1.5, 19, 76 * RAD, 138 * RAD, (k, i) => { k.paint(M.CREAM, MILK); dollop(k, 5, 6.4); if (i % 3 === 1) k.at(0, 6, 0, (k) => cherry(k, 3)); });
      for (const [a, s] of [[205, 7.5], [171, 9], [128, 8]]) k.at(Math.sin(a * RAD) * (R - 14), TOP + 1, Math.cos(a * RAD) * (R - 14), { yaw: a, pitch: 0.15 }, (k) => strawberry(k, s, { seeds: false }));
    });
    // Sticks of rock between the streams.
    for (const d of PILLARS) { const p = RIM.at(d); k.at(p.x + p.nx * 2.4, 0, p.z + p.nz * 2.4, (k) => { k.cane([[0, -52, 0], [0, TOP + 5, 0]], 3, { tint: MINT, pitch: 15, ends: '' }); k.paint(M.GLAZE, LEMON).at(0, TOP + 8.4, 0, (k) => k.ball(4.6, { sides: 18, rows: 10 })); }); }
  } },
  // The two streams beside the line.
  fallsNear: { draw(k) {
    curtain(k, RIM, 1, 73, { tint: PINK, seed: 4, stones: [PARTED.pink], steps: [[52, 13], [4, 11]], mid: 0.7 });
    curtain(k, RIM, 80, 106, { tint: MILK, seed: 9, steps: [[26, 9]] });
    if (k.full) { sailor(k); stone(k, PARTED.pink); foam(k, landing(10, 106, 30), ROSE, 6, { size: 11 }); }
  } },
  fallsFar: { draw(k) {
    curtain(k, RIM, 113, 158, { tint: BROWN, speed: 10, ropes: 7, seed: 13, stones: [PARTED.cocoa], steps: [[62, 12], [12, 13]] });
    curtain(k, RIM, 165, 205, { tint: AMBER, speed: 10, ropes: 7, seed: 17, steps: [[38, 14]] });
    cut(k, 0.62, (k) => curtain(k, RIM, 212, RIM.long - 2, { tint: PINK, seed: 23 }));
    if (k.full) { stone(k, PARTED.cocoa); foam(k, landing(113, RIM.long, 26), COFFEE, 8, { size: 11 }); }
  } },
  // A milk jug on three balloons, tipped over the edge of nothing.
  jug: { draw(k) {
    const lip = [-9, 119, -1478], tilt = -1.12, shape = [[0, 0], [8.5, 0], [9.4, 1.2], [8.6, 3], [11.6, 8], [13.6, 14], [13.2, 20], [10.2, 26], [8.6, 30], [9.2, 34], [10.6, 37]];
    // The rim is drawn out into a spout on the side it leans to.
    const wall = (thick) => (i, j, n) => { const [r, y] = shape[j], a = (i / n) * TAU, d = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))), up = smooth((y - 26) / 11), w = Math.max(0, r - thick) + up * (7 * Math.exp(-((d / 0.42) ** 2)) - 0.8 * Math.exp(-(((d - 1) / 0.4) ** 2))); return [Math.sin(a) * w, y + up * 1.6 * Math.exp(-((d / 0.42) ** 2)), Math.cos(a) * w]; };
    const spout = V(17.6, 38.6, 0), c = Math.cos(tilt), s = Math.sin(tilt), at = [lip[0] - (spout.x * c - spout.y * s), lip[1] - (spout.x * s + spout.y * c), lip[2]];
    k.at(...at, { roll: tilt }, (k) => {
      k.ghost((k) => k.lathe([[0, 0], [9, 0], [13.6, 14], [9, 29], [11, 37], [0, 37]], { sides: 24, solid: true }));
      if (!k.full) return;
      const n = k.cuts(40, 14), m = shape.length - 1, outside = wall(0), inside = wall(0.9);
      k.paint(M.GLAZE, MILK).sheet(n, m, (i, j) => outside(i, j, n), { wrap: true });
      k.paint(M.GLAZE, ROSE).sheet(n, 4, (i, j) => inside(n - i, m - 4 + j, n), { wrap: true });
      k.paint(M.GLAZE, PINK).sheet(n, 1, (i, j) => (j ? inside : outside)(i, m, n), { wrap: true });
      k.paint(M.TILE, PINK).lathe([[12.95, 10.6], [13.85, 14], [13.55, 18.4]], { sides: 40, uv: (u, v) => [u * 36, v / 2.4] });
      k.paint(M.GLAZE, PINK).tube([[-10, 33, 0], [-16, 34, 0], [-21, 28, 0], [-20.5, 19, 0], [-16, 13.5, 0], [-12.6, 12, 0]], 1.5, { sides: 12, steps: 24 });
      k.paint(M.FLOW, AMBER, 4).sheet(10, 1, (i, j) => [-6 + 24 * (i / 10), 24 + 13.6 * (i / 10), (j ? -1 : 1) * 8.2 * Math.sqrt(Math.max(0.03, 1 - ((i - 4.6) / 5.6) ** 2))], { uv: (i, j) => [j * 14, i * 2.4] });
    });
    // Out of the spout and down.
    if (k.full) k.paint(M.FLOW, AMBER, 12).sheet(8, 6, (i, j) => { const t = 1 - j / 6, a = ((i / 8) - 0.5) * Math.PI, w = 4.4 + 1.2 * t, x = lip[0] - 7 + 9.5 * Math.sin((t * Math.PI) / 2), y = lip[1] + 1.6 + 1.6 * (1 - t) - 9 * t ** 2.4; return [x + Math.cos(a) * (0.8 + 4.4 * t), y + Math.cos(a) * 1.2 * (1 - t), lip[2] - Math.sin(a) * w]; }, { uv: (i, j) => [i * 1.6, 10 - j * 1.8] });
    stream(k, lip[0] + 2.4, lip[2], 5.6, { top: lip[1] - 3, drift: [6, 0], ropes: 7, seed: 3 });
    if (k.full) foam(k, Array.from({ length: 9 }, () => [lip[0] + 8, lip[2], 14]), VANILLA, 31, { size: 8 });
    const hold = [at[0] - 21 * c - 27 * s, at[1] - 21 * s + 27 * c, lip[2]];
    for (const [x, y, z, r, tint] of [[-17, 30, -5, 10, LEMON], [3, 38, 6, 11, LILAC], [-2, 24, -14, 8.5, MINT]]) {
      const p = [hold[0] + x, hold[1] + y, hold[2] + z];
      if (k.full) { k.paint(M.CREAM, MILK).tube([hold, [hold[0] + x * 0.62, hold[1] + y * 0.45, hold[2] + z * 0.62], [p[0], p[1] - r, p[2]]], 0.22, { sides: 5, steps: 10, ends: '' }); }
      k.paint(M.GLAZE, tint).at(...p, (k) => { k.lathe([[0, -r * 1.22], [r * 0.12, -r * 1.2], [r * 0.10, -r * 1.08], [r * 0.52, -r * 0.82], [r * 0.88, -r * 0.42], [r, r * 0.08], [r * 0.88, r * 0.55], [r * 0.52, r * 0.90], [0, r * 1.02]], { sides: 24, solid: true }); });
    }
  } },
  // Beside the climb: three cupcakes on top of each other.
  cupcakes: { draw(k) {
    const cake = (R, H, y, cup, cream, top) => k.at(0, y, 0, (k) => {
      k.ghost((k) => k.lathe([[R * 0.76, 0], [R, H], [R * 1.06, H + 4], [0, H * 1.9]], { sides: 22, solid: true }));
      if (!k.full) return;
      const n = k.q > 0.6 ? 52 : k.cuts(56, 16);
      k.paint(M.CREAM, cup).sheet(n, 1, (i, j) => { const a = (i / n) * TAU, r = R * (j ? 1 : 0.76) * (i % 2 ? 1.035 : 0.965); return [Math.sin(a) * r, j * H, Math.cos(a) * r]; }, { wrap: true });
      k.paint(M.CAKE, SPONGE).lathe([[R * 0.97, H - 0.6], [R * 1.08, H + 1.4], [R * 1.06, H + 3.6], [R * 0.9, H + 5]], { sides: 30 });
      k.paint(M.CREAM, cream).at(0, H + 3.4, 0, (k) => dollop(k, R * 1.0, H * 0.96, { turns: 4, sides: 40 }));
      top?.(k);
    });
    cake(23, 34, 0, PINK, MILK); cake(17, 27, 53, MINT, ROSE); cake(12.5, 20, 96, LILAC, MILK, (k) => k.at(0, 39, 0, (k) => cherry(k, 5)));
  } },
  whisk: { draw(k) {
    k.ghost((k) => { k.tube([[0, 0, 0], [0, 78, 0]], 3.6, { solid: true }); k.lathe([[2.5, 76], [11, 96], [15, 116], [9, 133], [0, 138]], { sides: 18, solid: true }); });
    if (!k.full) return;
    k.paint(M.GLAZE, TANGERINE).lathe([[2.6, 0], [3.8, 40], [3.2, 62], [2.6, 70]], { sides: 16 });
    k.paint(M.GLAZE, MILK).lathe([[2.7, 69], [3.4, 70], [3.4, 77], [2.2, 79]], { sides: 16 });
    k.paint(M.GLAZE, [0.80, 0.76, 0.86]);
    for (let i = 0; i < 5; i++) k.at(0, 0, 0, { yaw: (i / 5) * Math.PI }, (k) => k.tube([[1.6, 77, 0], [6, 86, 0], [12, 101, 0], [15, 116, 0], [11, 130, 0], [0, 136, 0], [-11, 130, 0], [-15, 116, 0], [-12, 101, 0], [-6, 86, 0], [-1.6, 77, 0]], 0.62, { sides: 6, steps: 34, ends: '' }));
    // It has just been in the cream.
    k.paint(M.CREAM, ROSE).lathe([[0, 104], [3.4, 106], [9, 111.5], [13, 118], [13.4, 124], [10.6, 131], [5, 137], [2, 142], [0, 146]], { sides: 22 });
    if (k.q > 0.6) for (const [a, y, r] of [[0.4, 104, 2.6], [2.6, 100, 2], [4.4, 107, 2.4]]) k.at(Math.sin(a) * 6, y, Math.cos(a) * 6, { scale: [1, 1.9, 1] }, (k) => cut(k, 0.6, (k) => k.ball(r)));
  } },
  wafers: { draw(k) {
    const r = rng(5);
    for (let i = 0, y = 0; i < 13; i++, y += 8.4) k.at((r() - 0.5) * 4, y, (r() - 0.5) * 4, { yaw: (i % 2) * 0.5 * Math.PI + (r() - 0.5) * 0.3, scale: 2.2 }, (k) => {
      k.paint(M.WAFER, WAFERY).at(0, 1.35, 0, (k) => k.brick(14, 2.7, 7.4, { round: k.q > 0.6 ? 0.2 : 0, solid: true }));
      k.paint(i % 2 ? M.CREAM : M.CHOC, i % 2 ? ROSE : COCOA).at(0, 3.25, 0, (k) => k.brick(13, 1.2, 6.6, { round: k.q > 0.6 ? 0.5 : 0 }));
    });
    k.at(0, 109, 0, { yaw: 0.4 }, (k) => strawberry(k, 8));
  } },
  // A piece of cake adrift. Its tip looks along the course, its crust back.
  slice: { draw(k) {
    const R = 34, H = 20, w = 0.42, layers = [[0, 5.2, M.CAKE, SPONGE, 0], [5.2, 6.2, M.GLAZE, BERRY, 0.3], [6.2, 8, M.CREAM, MILK, 0.5], [8, 13, M.CAKE, SPONGE, 0], [13, 14, M.GLAZE, BERRY, 0.3], [14, 15.8, M.CREAM, MILK, 0.5], [15.8, 20, M.CAKE, SPONGE, 0], [20, 22, M.CREAM, PINK, 0.35]];
    k.ghost((k) => { k.lathe([[0, 0], [R, 0], [R, H + 2], [0, H + 2]], { sides: 30, from: -w, arc: 2 * w, solid: true }); for (const s of [-1, 1]) k.sheet(1, 1, (i, j) => [Math.sin(s * w) * R * i, j * (H + 2), Math.cos(w) * R * i], { solid: true }); });
    if (!k.full) return;
    for (const [y0, y1, kind, tint, o] of layers) {
      k.paint(kind, tint);
      for (const s of [-1, 1]) k.at(0, 0, 0, { yaw: s * w }, (k) => k.sheet(4, o ? 2 : 1, (i, j) => { const t = (s > 0 ? 1 - i / 4 : i / 4) * R, e = o && j === 1 ? o * (1 + 0.4 * Math.sin(i * 2 + y0)) : 0; return [s * e, y0 + ((y1 - y0) * j) / (o ? 2 : 1), t]; }));
    }
    k.paint(M.CREAM, PINK).lathe([[R + 0.4, 0], [R + 0.4, H + 1]], { sides: 60, from: -w, arc: 2 * w }).lathe([[R, H + 2], [0, H + 2]], { sides: 60, from: -w, arc: 2 * w });
    k.paint(M.CREAM, MILK); icing(k, R, H + 1.6, { long: 9, lap: 8, every: 5.6, thick: 1.1, from: -w, arc: 2 * w, seed: 6 });
    k.paint(M.CAKE, SPONGE).lathe([[0, 0], [R, 0]], { sides: 40, from: -w, arc: 2 * w });
    k.at(0, H + 2.6, 24, (k) => { k.paint(M.CREAM, MILK); dollop(k, 5.6, 5); k.at(0, 3.4, 0, { yaw: 1, pitch: 0.2 }, (k) => strawberry(k, 4.6)); });
  } },
};
const PILLARS = [76.5, 109.5, 161.5, 208.5];

export const PROPS = [
  ...[['cakeFront', 1080], ['cakeSide', 1200], ['cakeTall', 1330], ['candles', 1380], ['cliff', 1540], ['fallsNear', 1560], ['fallsFar', 1580], ['jug', 1550]].map(([name, s]) => [`cd_${name}`, s, 0, 0, HERE]),
  ['cd_cupcakes', 1035, -44, 0, { world: beside(1040, -53, -54), fixed: true, yaw: 0.3 }],
  ['cd_cupcakes', 1300, -66, 0, { world: beside(1300, -66, -56), fixed: true, yaw: 1.4, scale: 0.85 }],
  ['cd_wafers', 1105, -58, 0, { world: beside(1105, -58, -54), fixed: true, yaw: 0.5, tilt: 0.05 }],
  ['cd_whisk', 1180, -40, 0, { world: beside(1180, -40, -52), fixed: true, tilt: -0.09 }],
  ['cd_slice', 1000, -78, 0, { world: beside(1000, -78, 52), fixed: true, yaw: 1.9, tilt: 0.12 }],
  ['cd_slice', 1262, -46, 0, { world: beside(1262, -46, 74), fixed: true, yaw: 2.3, tilt: -0.10, pitch: 0.08 }],
  ['cd_slice', 1405, -74, 0, { world: beside(1410, -104, 84), fixed: true, yaw: 1.5, tilt: 0.16, scale: 1.25 }],
];
