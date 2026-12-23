import { CatmullRomCurve3 } from 'three';
import { clamp, rng } from '../../../core/noise.js';
import { BERRY, COCOA, CRUST, DARK, GILT, GRAPE, LEMON, LIME, M, MILK, MINT, MIX, PINK, ROSE, SPONGE, TAU, V, WAFERY, heart } from './kit.js';
import { COURT, KING } from './route.js';

// King Crumble's court: a cake as wide as a stadium. Whoever he swats off the line lands here, so the middle of it stays
// flat and empty. He himself is drawn by king.js and only stands here as something to hook on to.

// ---- shapes ----

// Where his sceptre stands beside him, and how high he holds it.
export const STAFF = [-80, 34], GRIP = 57;
// Distance functions: two shapes grown together, an egg, and a finger.
export const soft = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)); return Math.min(a, b) - (h * h) / (4 * k); };
export const egg = (x, y, z, a, b, c) => { const p = Math.hypot(x / a, y / b, z / c), q = Math.hypot(x / (a * a), y / (b * b), z / (c * c)); return q < 1e-9 ? -Math.min(a, b, c) : (p * (p - 1)) / q; };
const finger = (x, y, z, [ax, ay, az, r], [bx, by, bz, s]) => { const u = bx - ax, v = by - ay, w = bz - az, t = clamp(((x - ax) * u + (y - ay) * v + (z - az) * w) / (u * u + v * v + w * w), 0, 1); return Math.hypot(x - ax - u * t, y - ay - v * t, z - az - w * t) - (r + (s - r) * t); };
const DIGITS = [[[3.6, 6, 0, 4.4], [19.9, 11.6, 0.4, 5.4]], [[4.4, -2.2, 0, 4.5], [20.9, -0.8, 0.5, 5.5]], [[3.2, -11, 0, 4.3], [18.2, -12.3, 0.4, 5.05]]], THUMB = [[-12.8, 4.4, 0.6, 5.2], [-6.7, 12.6, 0.9, 4.85]];
// His open hand round the middle of the palm: fingers along x, thumb up along y, the palm looks along z.
export function handAt(x, y, z) {
  const a = Math.abs(x + 8) - 8.4, b = Math.abs(y + 3.1) - 6.7, c = Math.abs(z) - 0.3;
  let d = Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - 5.4;
  // Cushions under the thumb, on the heel and below the fingers.
  d = soft(d, Math.min(egg(x + 11.4, y - 3.8, z - 1.9, 8.9, 6, 3.9), egg(x + 12.6, y + 8.8, z - 1.8, 8.3, 5.8, 3.9), egg(x - 1.7, y + 2.7, z - 1.7, 5, 12.2, 3.8)), 1.8);
  for (const [from, to] of DIGITS) d = soft(d, finger(x, y, z, from, to), 1.1);
  return soft(d, finger(x, y, z, ...THUMB), 2.8);
}
// Walks once round the line where `f` has a value in the plane, from somewhere near it.
export function trace(f, level, x, y, step, most) {
  const out = [];
  for (let i = 0; i < most; i++) {
    let gx, gy, l;
    for (let k = 0; k < 4; k++) { gx = (f(x + 0.05, y) - f(x - 0.05, y)) * 10; gy = (f(x, y + 0.05) - f(x, y - 0.05)) * 10; l = gx * gx + gy * gy || 1; const d = (f(x, y) - level) / l; x -= gx * d; y -= gy * d; }
    if (i > 8 && Math.hypot(x - out[0][0], y - out[0][1]) < step * 0.7) break;
    out.push([x, y]); l = Math.sqrt(l); x -= (gy / l) * step; y += (gx / l) * step;
  }
  return out;
}
const palm = (x, y) => handAt(x, y, 0);

// ---- the floor ----

const RIM = COURT.radius, RAIL = RIM - 9, HOME = [KING.x - COURT.x, KING.z - COURT.z];
// The rail leaves the way in, the way out and the throne open. Angles go round from the side people come from.
const OPEN = (Math.PI / 180) * 24, SHUT = (Math.PI / 180) * 151, RAILS = [[OPEN, SHUT], [(Math.PI / 180) * 220, (Math.PI / 180) * 346]];
const RUG = [[16, 169], [15, 120], [8, 66], [-6, 16], [-24, -30], [-36, -66], [HOME[0], HOME[1] + 57]];
const rim = (a, r, y = 0) => [Math.sin(a) * r, y, Math.cos(a) * r];

function court(k) {
  k.paint(M.CAKE, SPONGE).lathe([[0, -46], [RIM - 34, -43], [RIM - 8, -22], [RIM - 4, -19]], { solid: true, sides: 72 });
  k.paint(M.CREAM, ROSE).lathe([[RIM - 6, -20], [RIM - 1.5, -18], [RIM - 1.5, -14], [RIM - 6, -12]], { sides: 72 });
  k.paint(M.CAKE, SPONGE).lathe([[RIM - 5, -13], [RIM - 1, -12], [RIM - 1, 0]], { solid: true, sides: 72 });
  // The floor comes in rings, because Low works out light and haze at the corners.
  const spokes = k.cuts(60, 24), rings = k.full ? 5 : 1, tile = (i, j) => rim((i / spokes) * TAU, (RIM - 1) * (1 - j / rings));
  k.paint(M.TILE, [0.80, 0.20, 0.38]).sheet(spokes, rings, tile, { wrap: true, solid: true, uv: (i, j) => { const [x, , z] = tile(i, j); return [x / 11, z / 11]; } });
  k.paint(M.CREAM, MILK).skirt(RIM - 0.5, 0, { long: 21, lap: 9, thick: 2.6, drops: 30, seed: 11 });
  const loop = (r, y, thick, sides, around) => k.tube(Array.from({ length: 24 }, (_, i) => rim((i / 24) * TAU, r, y)), thick, { closed: true, steps: around, sides });
  loop(RIM - 21, 0.1, 1.2, 6, 150);
  // The great swirl in the middle, and a carpet of strawberry lace up to the throne.
  const n = k.cuts(56, 20), curve = new CatmullRomCurve3(RUG.map(([x, z]) => V(x, 0, z)), false, 'centripetal'), run = k.cuts(54, 16), rows = Array.from({ length: run + 1 }, (_, j) => { const p = curve.getPointAt(j / run), t = curve.getTangentAt(j / run); return (across, y) => [p.x - t.z * across, y, p.z + t.x * across]; });
  k.paint(M.SWIRL, PINK).sheet(n, 1, (i, j) => rim((i / n) * TAU, j ? 0 : 33, 0.12), { wrap: true, uv: (i, j) => (j ? [0, 0] : [Math.sin((i / n) * TAU), Math.cos((i / n) * TAU)]) });
  k.paint(M.CREAM, MILK); loop(33, 0.2, 1.5, 6, 70);
  k.paint(M.JELLY, [0.74, 0.05, 0.20]).sheet(2, run, (i, j) => rows[j]((1 - i) * -11, 0.24));
  for (const e of [-1, 1]) k.paint(M.CREAM, MILK).tube(rows.filter((_, j) => j % 3 === 0 || j === run).map((at) => at(e * 11.4, 0.4)), 1.1, { steps: 60, sides: 6 });
  if (k.detail) for (const e of [-1, 1]) k.paint(M.GLAZE, [0.90, 0.20, 0.36]).tube(rows.map((at, j) => at(e * (j % 2 ? 9 : -9), 0.35)), 0.55, { steps: 120, sides: 5 });
  // Candy canes and whipped cream round the rim.
  const each = k.q < 0.5 ? 4.4 : 2.9;
  for (const [from, to] of RAILS) {
    const count = Math.round(((to - from) * 180) / Math.PI / each), at = (i, y) => rim(from + ((to - from) * i) / count, RAIL, y);
    for (let i = 0; i <= count; i++) {
      k.cane([at(i, -0.4), at(i, 8)], 1.15, { tint: BERRY, pitch: 4.4, straight: true, ends: '', sides: 8 });
      if (i % 4 === 0) { const [x, y, z] = at(i, 8.4); k.paint(M.CREAM, i % 8 ? ROSE : MILK).at(x, y, z, {}, () => (k.q < 0.5 ? k.gumdrop(2.5, 4, { sides: 9 }) : k.rosette(2.7, 4.4, { lobes: 5 }))); }
    }
    k.paint(M.CREAM, MILK).tube(Array.from({ length: 13 }, (_, i) => at((count * i) / 12, 8.2)), 1.35, { steps: 90, sides: 7 });
    k.ghost(() => k.lathe([[RAIL - 1.4, 0], [RAIL - 1.4, 9.4], [RAIL + 1.4, 9.4], [RAIL + 1.4, 0]], { solid: true, sides: 60, from, arc: to - from }));
  }
}

// ---- his throne ----

const BACK = [[-41, 2], [-44, 60], [-45, 104], [-38, 128], [-22, 139], [-9, 143], [0, 152], [9, 143], [22, 139], [38, 128], [45, 104], [44, 60], [41, 2]];
function throne(k) {
  // The tier he sits in. It leans back into the court on all sides, so nobody gets stuck at its foot.
  k.paint(M.CAKE, [0.50, 0.20, 0.10]).lathe([[0, -46], [36, -42], [54, -16], [57, -2], [55, 2.6], [51.5, 3.4]], { solid: true, sides: 48 });
  k.paint(M.GLAZE, [0.88, 0.30, 0.46]).lathe([[52, 3.2], [50.4, 6.4], [48, 7.6], [0, 7.6]], { solid: true, sides: 48 });
  k.paint(M.CREAM, MILK).skirt(52, 3.6, { long: 6, lap: 1.5, thick: 1.3, drops: 22, seed: 5 });
  // Whipped cream where he has squeezed himself in.
  const seat = (i, all, y = 8, out = 0) => { const a = (i / all) * TAU; return [Math.sin(a) * (45 + out), y, -4 + Math.cos(a) * (20 + out)]; };
  k.paint(M.CREAM, MILK).tube(Array.from({ length: 20 }, (_, i) => seat(i, 20)), 4.6, { closed: true, steps: 64, sides: 10 });
  if (k.q > 0.4) for (let i = 0; i < 16; i++) k.paint(M.CREAM, i % 2 ? ROSE : MILK).at(...seat(i + 0.5, 16, 7.6, 5.4), {}, () => k.rosette(4.2, 6, { lobes: 5 }));
  // Wafer in a chocolate frame, high enough for a crown.
  const frame = new CatmullRomCurve3(BACK.map(([x, y]) => V(x, y, 0)), false, 'centripetal').getPoints(k.cuts(40, 12)).map((p) => [p.x, p.y]);
  k.at(0, 0, -47, {}, () => {
    k.paint(M.WAFER, WAFERY).at(0, 0, 0, { scale: 6 }, () => k.cutout(frame.map(([x, y]) => [x / 6, y / 6]), 1, {}));
    k.paint(M.CHOC, COCOA).tube(frame.map(([x, y]) => [x, y, 0]), 4.4, { steps: 60, sides: 10 });
    k.ghost(() => k.at(0, 66, 0, {}, () => k.brick(92, 130, 8, { solid: true })));
    k.paint(M.GLAZE, PINK).at(0, 156, 3, {}, () => k.cutout(heart(15, k.cuts(30, 12)), 7, { round: 2.6 }));
    for (const e of [-1, 1]) k.paint(M.GOLD, GILT).at(e * 24, 142, 1, {}, () => k.ball(4.4, { sides: 16, rows: 10 }));
  });
  for (const e of [-1, 1]) k.at(e * 51, 0, -42, {}, () => {
    // Rolled wafers dipped in chocolate, with a swirl on top.
    k.paint(M.STRIPE, WAFERY, 5).tube([[0, 0, 0], [0, 112, 0]], 5.4, { straight: true, ends: '', sides: 16, pitch: 9, solid: true });
    k.paint(M.CHOC, COCOA).lathe([[5.6, 84], [6.7, 82], [6.9, 90], [6.9, 112], [5, 114], [0, 114]], { sides: 16 });
    k.paint(M.CREAM, MILK).at(0, 113, 0, {}, () => k.rosette(8, 14, { lobes: 6 }));
    k.paint(M.SUGAR, e > 0 ? MINT : LEMON).at(0, 128, 0, {}, () => k.ball(2.9, { sides: 14, rows: 9 }));
  });
  // The arms of the throne end in rolled biscuits.
  for (const e of [-1, 1]) k.at(e * 55, 7, 0, {}, () => {
    k.paint(M.WAFER, WAFERY).at(0, 8, -16, { scale: 3 }, () => k.brick(3, 17 / 3, 46 / 3, { round: 0.25, solid: true }));
    k.paint(M.CHOC, COCOA).at(0, 18, -14, {}, () => k.brick(12, 4.6, 50, { round: 1.6 }));
    k.at(0, 17.6, 11.6, {}, () => { k.paint(M.COOKIE, CRUST).hoop(5.4, 1.9, { around: 26, sides: 9 }); k.paint(M.SWIRL, BERRY); const n = k.cuts(24, 10); k.sheet(n, 1, (i, j) => { const a = (i / n) * TAU, r = j ? 0 : 5.4; return [Math.cos(a) * r, Math.sin(a) * r, 0.8]; }, { wrap: true, uv: (i, j) => (j ? [0, 0] : [Math.cos((i / n) * TAU), Math.sin((i / n) * TAU)]) }); });
  });
  // What there is to touch of him: body, shoulders, head and crown, the arm that rests, and the sceptre.
  k.ghost(() => {
    const lump = (x, y, z, a, b, c) => k.at(x, y, z, { scale: [a, b, c] }, () => k.ball(1, { solid: true, sides: 26, rows: 14 }));
    lump(0, 46, -4, 46, 52, 18); lump(0, 122, 0, 31, 31, 23); lump(42, 86, 10, 13, 13, 13); lump(-42, 86, 8, 13, 13, 13); lump(STAFF[0], GRIP + 8, STAFF[1], 11, 12, 11);
    k.at(0, 143, -3, {}, () => k.drum(20, 20, { solid: true }));
    k.tube([[-42, 86, 8], [-55, 48, -4], [STAFF[0] + 5, GRIP + 6, STAFF[1] - 9]], 8, { straight: true, solid: true });
    const [x, z] = STAFF; k.tube([[x, 0, z], [x, 108, z], [x - 5, 122, z], [x - 14, 124, z], [x - 23, 116, z], [x - 25, 106, z]], 4.8, { straight: true, solid: true });
  });
}

// ---- things that stand about ----

// A banner with his mark on it. The pole is slim enough to fly past.
function banner(k) {
  k.cane([[0, 0, 0], [0, 48, 0]], 0.95, { tint: PINK, pitch: 7, straight: true, sides: 9, solid: true });
  k.paint(M.GOLD, GILT).at(0, 49, 0, {}, () => k.ball(2, { sides: 14, rows: 9 }));
  k.paint(M.GOLD, GILT).tube([[-7.6, 44, 1.2], [7.6, 44, 1.2]], 0.5, { sides: 7 });
  const n = k.cuts(12, 4), m = k.cuts(16, 5), cloth = (i, j, back) => { const u = (2 * i) / n - 1, v = j / m, x = back ? -u : u, tip = (1 - v) * 4.5 * (1 - Math.abs(x)); return [x * 6.8, 43.6 - 25 * (1 - v) - tip, 1.4 + Math.sin(x * 2.4 + v * 5) * 0.9 * (1 - v) + (back ? -0.12 : 0)]; };
  k.paint(M.CREAM, [0.50, 0.030, 0.13]).sheet(n, m, (i, j) => cloth(i, j)); k.sheet(n, m, (i, j) => cloth(i, j, true));
  k.paint(M.CREAM, MILK).tube([[-6.8, 18.8, 1.8], [0, 14.4, 1.9], [6.8, 18.8, 1.8]], 0.55, { straight: true, sides: 6 });
  const mark = trace(palm, 0, -16, -15, k.detail ? 2.1 : 5, 110);
  k.paint(M.GOLD, GILT).at(0.6, 30, 3.1, { roll: Math.PI / 2, scale: 0.26 }, () => k.cutout(mark, 2, { back: false }));
  k.paint(M.CREAM, MILK).at(0, 0, 0, {}, () => k.gumdrop(3.4, 3, { sides: 14, solid: true }));
}

// Where he hit the floor and nobody was there any more.
function print(k) {
  const step = k.detail ? 2 : 3, random = rng(9), burnt = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU, r = 1 + 0.10 * Math.sin(a * 5 + 1) + 0.07 * Math.sin(a * 11); return [Math.cos(a) * 34 * r, Math.sin(a) * 26 * r]; }), mark = trace(palm, -0.3, -16, -14, step, 130);
  k.paint(M.COOKIE, [0.42, 0.20, 0.075]).floor(burnt, 0.14); k.paint(M.CHOC, [0.075, 0.028, 0.014]).floor(mark.map(([x, y]) => [x, -y]), 0.26);
  k.paint(M.CREAM, MILK).tube(burnt.map(([x, z]) => [x, 0.2, z]), (t) => 1.2 + 0.5 * Math.sin(t * 71), { closed: true, steps: 90, sides: 6 });
  if (!k.detail) return;
  for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU + random() * 0.3, r = 26 + random() * 3, l = 10 + random() * 14, p = (s, w) => [Math.cos(a + w) * s * 1.25, Math.sin(a + w) * s], mid = p(r + l * 0.5, 0.05); k.paint(M.CHOC, DARK).floor([p(r, -0.05), [mid[0] - Math.sin(a) * 0.5, mid[1] + Math.cos(a) * 0.5], p(r + l, 0.02), [mid[0] + Math.sin(a) * 0.4, mid[1] - Math.cos(a) * 0.4], p(r, 0.05)], 0.18); }
  for (let i = 0; i < 26; i++) { const a = random() * TAU, r = 27 + random() * 14, s = 0.6 + random() * 1.3; k.paint(random() < 0.4 ? M.CREAM : M.COOKIE, random() < 0.4 ? MILK : CRUST).at(Math.cos(a) * r * 1.2, s * 0.4, Math.sin(a) * r, { yaw: a * 3, pitch: r }, () => k.brick(s * 1.5, s, s * 1.2, { round: 0.2 })); }
}

// The guard: a gummy bear with a candy cane for a halberd. He looks along z.
const guard = (tint) => (k) => {
  const gum = () => k.paint(M.JELLY, tint), lump = (x, y, z, a, b, c, o) => k.at(x, y, z, { scale: [a, b, c] }, () => k.ball(1, { sides: 20, rows: 12, ...o }));
  gum(); lump(0, 6.6, 0, 4.7, 5.6, 4.1, { solid: true }); lump(0, 14, 0.2, 4, 3.8, 3.7, { solid: true });
  for (const e of [-1, 1]) { gum(); lump(e * 3, 17.2, 0, 1.6, 1.7, 1.2, { sides: 12, rows: 8 }); lump(e * 2.7, 1.7, 1.6, 2.3, 2.1, 3.2, { sides: 14, rows: 8 }); lump(e * 4.7, 8.6, 1.9, 1.7, 1.7, 3.1, { sides: 12, rows: 8 }); if (k.q > 0.35) { k.paint(M.CHOC, DARK); lump(e * 1.4, 14.7, 3.5, 0.55, 0.7, 0.4, { sides: 8, rows: 6 }); } }
  gum(); lump(0, 12.9, 3.3, 1.9, 1.5, 1.4, { sides: 12, rows: 8 });
  k.paint(M.GOLD, GILT).at(0, 17.2, 0, {}, () => k.lathe([[2.5, 0], [2.7, 2.2], [2.4, 2.2], [2.3, 0.4]], { sides: 14 }));
  k.cane([[5.4, 0, 3.8], [5.4, 9, 3.8], [5.4, 21, 3.8], [5.4, 24, 3.8]], 0.55, { tint: BERRY, pitch: 3, sides: 7, steps: 10 });
  k.paint(M.GLAZE, PINK).at(5.4, 25.6, 3.8, { roll: Math.PI }, () => k.cutout(heart(2.6, k.cuts(22, 9)), 0.9, { round: 0.3 }));
};

// Three steps of cake for whoever comes to watch. People stand on the steps, 4, 8 and 12 m up, and look along z.
function stand(k) {
  [SPONGE, [0.92, 0.50, 0.56], SPONGE].forEach((dough, i) => {
    const high = 4 * (i + 1), z = -9 * i;
    k.paint(M.CAKE, dough).at(0, high / 2, z, {}, () => k.brick(54, high, 9, { round: 0.5, solid: true }));
    k.paint(M.CREAM, i % 2 ? ROSE : MILK).at(0, high, z, {}, () => k.brick(55, 0.9, 9.4, { round: 0.4 }));
    k.paint(M.CREAM, i % 2 ? ROSE : MILK).tube([[-27, high - 0.2, z + 4.7], [0, high - 0.2, z + 4.7], [27, high - 0.2, z + 4.7]], (t) => 0.75 + 0.3 * Math.sin(t * 90), { straight: k.q < 0.6, sides: 6, steps: 70 });
  });
  for (let i = 0; i < 5; i++) { const x = -22 + i * 11; k.paint(M.CREAM, MILK).tube([[x, 0, -24], [x, 21, -24]], 0.6, { straight: true, ends: '', sides: 6 }); k.at(x, 25, -24, {}, () => { k.paint(M.SWIRL, MIX[(i * 3) % 7]); const n = k.cuts(26, 10); for (const e of [1, -1]) k.at(0, 0, 0, { yaw: e > 0 ? 0 : Math.PI }, () => k.sheet(n, 2, (u, v) => { const a = (u / n) * TAU, r = [5, 4.6, 0][v]; return [Math.cos(a) * r, Math.sin(a) * r, [0, 0.8, 1.2][v]]; }, { wrap: true, uv: (u, v) => { const a = (u / n) * TAU, r = [1, 0.92, 0][v]; return [Math.cos(a) * r, Math.sin(a) * r]; } })); }); }
  for (const e of [-1, 1]) { k.cane([[e * 28, 0, 3], [e * 28, 16, -9], [e * 28, 22, -23]], 0.9, { tint: PINK, pitch: 5, sides: 8, steps: 12 }); k.paint(M.CREAM, MILK).at(e * 28, 0, 3, {}, () => k.rosette(2.6, 4.4, { lobes: 5 })); }
}

export const PIECES = {
  court: { draw: court }, courtThrone: { draw: throne }, courtBanner: { draw: banner }, courtPrint: { draw: print }, courtStand: { draw: stand },
  courtGuard: { draw: guard(LIME) }, courtGrape: { draw: guard(GRAPE) },
};

const on = (name, x, z, o = {}) => [`cd_${name}`, 2000, 0, 0, { world: [x, COURT.y, z], ...o }];
const deg = Math.PI / 180;
export const PROPS = [
  on('court', COURT.x, COURT.z), on('courtThrone', KING.x, KING.z),
  on('courtBanner', -40, -1796, { yaw: 0.1 }), on('courtBanner', 42, -1800, { yaw: -0.1 }),
  on('courtPrint', 26, -1984, { yaw: 1.3 }), on('courtPrint', -98, -1978, { yaw: 1.9 }),
  // Stands along both sides, for the crowd.
  ...[44, 72, 100, 128, 236, 264, 292, 320].map((a) => on('courtStand', COURT.x + Math.sin(a * deg) * 134, COURT.z + Math.cos(a * deg) * 134, { yaw: a * deg + Math.PI })),
  ...[-1826, -1886, -1946].flatMap((z, i) => [on(i % 2 ? 'courtGrape' : 'courtGuard', 66, z, { yaw: -1.1 }), on(i % 2 ? 'courtGuard' : 'courtGrape', -74, z, { yaw: 1.1 })]),
];
