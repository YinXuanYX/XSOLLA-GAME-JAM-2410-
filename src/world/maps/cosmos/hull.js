import { rng } from '../../../core/noise.js';
import { facing, hall, outline } from './hall.js';
import { BOW, DOORS, MAW, STERN, beside } from './route.js';
import { AMBER, BONE, COAL, CYAN, MAGENTA, OCHRE, RED, SLATE, STEEL, TEAL, V, WARM, deck, glow, hazard, hot, metal, plate, pose, vent, windows } from './kit.js';

// The dreadnought from outside, a kilometre of it. Sixteen sides, widest amidships, with a dark trench of windows along
// its waist. Drawn in world space: x across, y up, and the bow toward the way you come from.
const LINES = [ // z, half width, top, bottom
  [BOW, 84, 88, -16], [-1250, 104, 98, -24], [-1400, 116, 104, -28], [-1600, 124, 110, -30], [-1800, 128, 118, -32], [-2000, 128, 120, -32], [-2120, 122, 116, -28], [STERN, 108, 108, -20],
];
const WAIST = [26, 46], MID = 36;
export function lines(z) {
  let i = 0;
  while (i < LINES.length - 2 && z < LINES[i + 1][0]) i++;
  const [a, b] = [LINES[i], LINES[i + 1]], t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])));
  return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
}
function section(z) {
  const [w, top, low] = lines(z), half = [[0.16 * w, low - 5], [0.55 * w, low], [0.80 * w, low + 0.38 * (MID - low)], [w, WAIST[0]], [w, WAIST[1]], [0.80 * w, MID + 0.62 * (top - MID)], [0.5 * w, top], [0.14 * w, top + 6]];
  return [...half, ...half.map(([x, y]) => [-x, y]).reverse()];
}
const TRENCH = [3, 11], DORSAL = 7, KEEL = 15;

// Armour in courses along one side of the hull. Some plates are missing, and what is under them shows.
function armour(k, from, to, seed) {
  const r = rng(seed), a = section(from), b = section(to), x = V(0, 0, -1);
  for (let e = 0; e < 16; e++) {
    if (TRENCH.includes(e)) continue;
    const f = (e + 1) % 16, p = V(...a[e], from), q = V(...a[f], from), n = V(...b[e], to).sub(p).cross(q.clone().sub(p)).normalize(), wide = p.distanceTo(q), rows = Math.max(1, Math.round(wide / 24));
    for (let row = 0; row < rows; row++) for (let z = from - r.range(0, 8); z > to + 8;) {
      const long = Math.min(z - to, r.range(16, 44)), h = r.range(0.7, 2.4), t = (row + 0.5) / rows, u = (z - long / 2 - from) / (to - from), s0 = V(a[e][0] + (b[e][0] - a[e][0]) * u, a[e][1] + (b[e][1] - a[e][1]) * u, z - long / 2), s1 = V(a[f][0] + (b[f][0] - a[f][0]) * u, a[f][1] + (b[f][1] - a[f][1]) * u, z - long / 2);
      if (r() < 0.84) {
        plate(k, r() < 0.16 ? SLATE : r() < 0.12 ? [0.30, 0.24, 0.20] : STEEL.map((v) => v * r.range(0.82, 1.22)), r());
        k.slab(s0.clone().lerp(s1, t), x, n, long - 1.1, (s0.distanceTo(s1) / rows) - 1.1, h, { cut: h * 0.8 });
      } else if (k.detail) { const o = s0.clone().lerp(s1, t); for (let i = 0; i < 9; i++) { metal(k, r() < 0.3 ? TEAL : COAL, r()); k.slab(o.clone().add(V(0, 0, r.range(-0.5, 0.5) * (long - 4))).addScaledVector(s1.clone().sub(s0).normalize(), r.range(-0.4, 0.4) * (wide / rows)), x, n, r.range(1.5, 5), r.range(1.5, 4), r.range(0.4, 1.6), { cut: 0.1 }); } }
      z -= long;
    }
  }
}

function belt(k, from, to, seed) {
  const n = Math.max(1, Math.round((from - to) / 50)), at = (i) => from + ((to - from) * i) / n, r = rng(seed), rings = Array.from({ length: n + 1 }, (_, i) => section(at(i)).map(([x, y]) => [x, y, at(i)]));
  k.skin(rings, { pick: (e) => { if (TRENCH.includes(e)) windows(k, COAL, 0.3, 3.0, 4.0); else if (e === DORSAL || e === KEEL) metal(k, COAL, 0.4); else metal(k, SLATE, e * 0.13); return true; } });
  armour(k, from, to, seed);
  for (const e of [-1, 1]) {
    // Lips above and below the trench, and lights in it.
    for (const [y, out] of [[WAIST[0] - 0.4, 2.6], [WAIST[1] + 0.4, 2.6]]) { plate(k, STEEL, 0.4); for (let i = 0; i < n; i++) { const [w0] = lines(at(i)), [w1] = lines(at(i + 1)), a = [e * w0, y - 1.2, at(i)], b = [e * w1, y - 1.2, at(i + 1)], up = (p, d, h) => [p[0] + e * d, p[1] + h, p[2]], q = [[a, b, up(b, out, 0), up(a, out, 0)], [up(a, out, 0), up(b, out, 0), up(b, out, 2.4), up(a, out, 2.4)], [up(a, out, 2.4), up(b, out, 2.4), up(b, 0, 2.4), up(a, 0, 2.4)]]; for (const c of q) if (e > 0) k.face(...c); else k.face(...[...c].reverse()); glow(k, AMBER, 1.6); k.bar(up(a, out + 0.1, 1.2), up(b, out + 0.1, 1.2), 0.22); plate(k, STEEL, 0.4); } }
    for (let z = from - 12; z > to; z -= 38) k.lamp(e * (lines(z)[0] + 5), 36, z, 20, z % 3 ? WARM : AMBER, 0.55);
    // Guns.
    for (let z = from - 40; z > to + 20; z -= 76) for (const top of [true, false]) {
      const [w, t, low] = lines(z), y = top ? t + 1 : low - 1;
      k.within(pose(e * 0.34 * w, y + (top ? 2.4 : -2.4), z, 0, 0, top ? 0 : Math.PI), () => {
        plate(k, SLATE, 0.2).turned([[9, -3], [9, 1.2], [7.4, 2.6], [0, 2.6]], 12, { smooth: false }); plate(k, STEEL, 0.6).brick(0, 5, 1, 9, 5, 11); metal(k, COAL); for (const s of [-2.2, 2.2]) k.tube([[s, 5.4, -4], [s, 6.6, -20]], 0.8, 8).tube([[s, 6.4, -17], [s, 6.7, -21]], 1.15, 8);
      });
    }
  }
  // The spine: a cut full of machinery with a run of lights.
  metal(k, COAL, 0.1);
  if (k.detail) for (let z = from - 6; z > to + 4; z -= r.range(6, 13)) { const [w, t] = lines(z); metal(k, r() < 0.4 ? TEAL : r() < 0.3 ? OCHRE : SLATE, r()); k.brick(r.range(-0.09, 0.09) * w, t + 7, z, r.range(4, 14), r.range(3, 8), r.range(4, 11)); if (r() < 0.3) { vent(k).brick(r.range(-0.1, 0.1) * w, t + 8, z, 6, 7, 6); } }
  glow(k, CYAN, 1.7, 60); for (const e of [-1, 1]) for (let i = 0; i < n; i++) k.bar([e * 0.14 * lines(at(i))[0], lines(at(i))[1] + 6.4, at(i)], [e * 0.14 * lines(at(i + 1))[0], lines(at(i + 1))[1] + 6.4, at(i + 1)], 0.26);
}

// A face across the ship with the hall opening in it. The hall meets it at a slight angle, so its rim keeps its own depth.
function endWall(k, z, s, flip) {
  const rim = outline(s, 0, 0, hall(s)).map(([r, y]) => beside(s, r, y)), depth = new Map(rim.map((p) => [`${p[0].toFixed(3)},${p[1].toFixed(3)}`, p[2]]));
  plate(k, SLATE, 0.3); k.sheet(section(z), [rim.map(([x, y]) => [Number(x.toFixed(3)), Number(y.toFixed(3))])], (x, y) => [x, y, depth.get(`${x.toFixed(3)},${y.toFixed(3)}`) ?? z], { flip });
  return rim;
}

function bow(k) {
  const rim = endWall(k, BOW, MAW, false), n = rim.length, mid = rim.reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n], [0, 0]), r = rng(3), o = { solid: true };
  // Lips round the maw, lit so that nobody misses it, and rows of light that lead in from the edge of the hull.
  for (let e = 0; e < n; e++) {
    const a = rim[e], b = rim[(e + 1) % n], out = (p, d, dz) => { const l = Math.hypot(p[0] - mid[0], p[1] - mid[1]); return [p[0] + ((p[0] - mid[0]) / l) * d, p[1] + ((p[1] - mid[1]) / l) * d, p[2] + dz]; };
    plate(k, BONE, 0.2); k.face(out(a, 7, 0), out(b, 7, 0), out(b, 5, 6), out(a, 5, 6), o).face(out(a, 5, 6), out(b, 5, 6), out(b, 1.5, 6), out(a, 1.5, 6), o); hazard(k).face(out(a, 1.5, 6), out(b, 1.5, 6), b, a, o);
    glow(k, AMBER, 3.4); k.bar(out(a, 1.4, 6.2), out(b, 1.4, 6.2), 0.42); glow(k, CYAN, 2.4); k.bar(out(a, 7.4, 0.4), out(b, 7.4, 0.4), 0.3);
    k.lamp(...out(a, 3, 8), 26, AMBER, 1.0);
  }
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { glow(k, i % 2 ? CYAN : AMBER, 3, 0); const x = mid[0] + e * (52 + i * 8), y = mid[1]; if (Math.abs(x) < 82) k.bar([x + e * 6, y + 15, BOW + 1], [x, y, BOW + 1], 0.7).bar([x + e * 6, y - 15, BOW + 1], [x, y, BOW + 1], 0.7); }
  // The upper jaw reaches out over your head, the lower one is a landing lip.
  const jaw = (list) => list.map(([z, w, y0, y1, c]) => [[-(w - c), y0, z], [w - c, y0, z], [w, y0 + c, z], [w, y1 - c, z], [w - c * 1.6, y1, z], [-(w - c * 1.6), y1, z], [-w, y1 - c, z], [-w, y0 + c, z]]);
  const upper = jaw([[-1093, 20, 72, 80, 2.5], [-1118, 40, 66, 86, 5], [BOW, 64, 60, 94, 8]]), lower = jaw([[-1128, 30, -14, -8, 1.8], [-1146, 44, -18, -6.5, 3], [BOW, 56, -22, -5, 4]]), pick = (e) => { if (e === 0) metal(k, COAL, 0.2); else plate(k, e % 2 ? STEEL : SLATE, e * 0.17); return true; };
  k.skin(upper, { pick }); plate(k, STEEL); k.face(upper[0][0], upper[0][1], upper[0][2], upper[0][7], o).face(upper[0][7], upper[0][2], upper[0][3], upper[0][6], o).face(upper[0][6], upper[0][3], upper[0][4], upper[0][5], o);
  k.skin(lower, { pick: (e) => { if (e === 4) deck(k, SLATE); else metal(k, COAL, e * 0.1); return true; } }); plate(k, STEEL); k.face(lower[0][0], lower[0][1], lower[0][2], lower[0][7], o).face(lower[0][7], lower[0][2], lower[0][3], lower[0][6], o).face(lower[0][6], lower[0][3], lower[0][4], lower[0][5], o);
  // Mandibles either side.
  for (const e of [-1, 1]) {
    const tusk = [[-1108, 5, 30, 42], [-1140, 9, 22, 48], [BOW, 13, 14, 56]].map(([z, w, y0, y1]) => [[-w, y0], [w, y0], [w, y1], [-w, y1]].map(([x, y]) => [e * 78 + x, y, z]));
    k.skin(tusk, { pick: (i) => { plate(k, i % 2 ? STEEL : SLATE, i * 0.2); return true; } }); plate(k, BONE, 0.5).face(...tusk[0], o); glow(k, RED, 2.6); k.brick(e * 78, 36, -1107.6, 6.4, 1.1, 0.8).brick(e * 78, 32.4, -1107.6, 4.2, 0.7, 0.8).brick(e * 78, 39.6, -1107.6, 4.2, 0.7, 0.8); glow(k, AMBER, 2.4, 30); k.bar([e * 78 - e * 9.3, 35, -1140], [e * 78 - e * 13.3, 35, BOW], 0.35);
    k.lamp(e * 78, 36, -1104, 13, RED, 1.2, 1.7);
    glow(k, CYAN, 2.4, 24); k.bar([e * 20, -7.6, -1128], [e * 34, -4.6, BOW], 0.3); k.bar([e * 16, 71, -1095], [e * 50, 59, BOW], 0.3);
  }
  for (let i = 0; i < 5; i++) { const z = -1104 - i * 17, y = 71 - i * 2.4; metal(k, STEEL).brick(0, y - 1, z, 16 + i * 6, 1.6, 4); glow(k, WARM, 3).brick(0, y - 1.95, z, 13 + i * 5, 0.3, 2.6, { skip: 't' }); k.lamp(0, y - 7, z, 32, WARM, 0.75); }
  for (const x of [-60, 60, 0]) k.lamp(x, x ? 88 : 82, x ? BOW + 2 : -1093, 12, RED, 1.4, 1.3);
  // The maw sits a little to the left. Beside it there is room for decks between courses of armour.
  const x0 = mid[0] + 47, x1 = 64;
  for (let i = 0; i < 4; i++) {
    const y = 4 + i * 16;
    plate(k, i % 2 ? STEEL : STEEL.map((v) => v * 1.25), i * 0.17); k.slab(V((x0 + x1) / 2, y, BOW), V(1, 0, 0), V(0, 0, 1), x1 - x0, 11, 3 + (i % 2) * 1.6, { cut: 2.2 });
    windows(k, COAL, 0.2 + i * 0.13, 2.6, 2.3).face([x0, y + 5.7, BOW + 0.6], [x1, y + 5.7, BOW + 0.6], [x1, y + 10.3, BOW + 0.6], [x0, y + 10.3, BOW + 0.6]);
  }
  for (const e of [-1, 1]) {
    // Floodlights of her own.
    for (const [x, y] of [[64, 4], [66, 40], [62, 74], [30, 92]]) k.lamp(e * x, y, BOW + 24, 24, y > 70 ? CYAN : WARM, 0.62);
    // Edges of the great jaw, drawn in light.
    glow(k, AMBER, 2.4); k.bar([e * 17.5, 72, -1092.6], [e * 35, 66, -1117.6], 0.34).bar([e * 35, 66, -1117.6], [e * 56, 60, BOW], 0.34); glow(k, CYAN, 2.0); k.bar([e * 16, 80.2, -1092.6], [e * 32, 86.2, -1118], 0.26).bar([e * 32, 86.2, -1118], [e * 51, 94.2, BOW], 0.26);
    plate(k, BONE, 0.3); for (const [z, x, y, w] of [[-1132, 30, 89, 18], [-1152, 38, 91.6, 22], [-1168, 18, 93.4, 24]]) k.slab(V(e * x, y, z), V(1, 0, 0), V(0, 0.97, 0.24).normalize(), w, 13, 2.6, { cut: 1.6 });
  }
  if (k.detail) for (let i = 0; i < 46; i++) { const x = r.range(-76, 76), y = r.range(-12, 86); if (Math.abs(x - mid[0]) < 50 && y > -8 && y < 64) continue; metal(k, r() < 0.3 ? OCHRE : r() < 0.4 ? TEAL : COAL, r()).brick(x, y, BOW + 1, r.range(2, 8), r.range(2, 6), r.range(1, 4), { skip: 'b' }); }
}

export const ENGINES = [[-62, 36, 25], [-34, 84, 16], [-36, -1, 14], [84, 36, 19], [62, 84, 16], [68, -4, 14]];
const bell = (k, R, slot) => {
  metal(k, STEEL, 0.3).turned([[R * 0.62, -6], [R * 0.74, 0], [R * 0.92, 8], [R, 16], [R * 0.94, 16.4], [R * 0.84, 8], [R * 0.6, 1]], 22); hot(k, slot, 2.6).turned([[R * 0.62, 1], [0, 1.6]], 22);
  if (k.detail) { metal(k, COAL); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); k.bar([c * R * 0.76, 0, s * R * 0.76], [c * R * 1.01, 15, s * R * 1.01], 0.4); } }
};
function stern(k) {
  const rim = endWall(k, STERN, DOORS, true), n = rim.length, mid = rim.reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n], [0, 0]), o = { solid: true }, r = rng(14);
  for (const [x, y, R] of ENGINES) { k.within(pose(x, y, STERN, 0, -Math.PI / 2), () => { k.ghost(() => k.turned([[R, -2], [R, 16], [0, 16.2]], 10, { solid: true, smooth: false })); bell(k, R, CYAN); }); k.lamp(x, y, STERN - 18, R * 2.1, CYAN, 1.0); }
  // Six petals of the airlock, folded back round the way out.
  for (let e = 0; e < n; e++) {
    const a = rim[e], b = rim[(e + 1) % n], out = (p, d, dz) => { const l = Math.hypot(p[0] - mid[0], p[1] - mid[1]); return [p[0] + ((p[0] - mid[0]) / l) * d, p[1] + ((p[1] - mid[1]) / l) * d, p[2] + dz]; };
    hazard(k).face(a, b, out(b, 2, -5), out(a, 2, -5), o); plate(k, BONE, 0.3); k.face(out(a, 2, -5), out(b, 2, -5), out(b, 9, -13), out(a, 9, -13), o).face(out(b, 2.6, -3), out(a, 2.6, -3), out(a, 10, -11.5), out(b, 10, -11.5), o);
    glow(k, MAGENTA, 3.4); k.bar(out(a, 1.6, -5.2), out(b, 1.6, -5.2), 0.45); glow(k, CYAN, 2.6); k.bar(out(a, 9.4, -13.2), out(b, 9.4, -13.2), 0.32); k.lamp(...out(a, 4, -8), 20, MAGENTA, 0.9);
  }
  if (k.detail) for (let i = 0; i < 40; i++) { const x = r.range(-98, 98), y = r.range(-14, 104); if (ENGINES.some(([a, b, R]) => Math.hypot(x - a, y - b) < R + 5) || Math.hypot(x - mid[0], y - mid[1]) < 40) continue; metal(k, r() < 0.4 ? TEAL : COAL, r()).brick(x, y, STERN - 1, r.range(2, 9), r.range(2, 7), r.range(1, 5), { skip: 'f' }); }
}

function tower(k) {
  // Far enough forward to look out over the bow.
  const z = -1436, y = lines(z)[1] + 4, o = { solid: true };
  for (const [w, d, h0, h1, back] of [[64, 190, 0, 20, 0], [46, 136, 20, 42, 6], [30, 84, 42, 60, 12]]) { windows(k, STEEL, h0 * 0.1, 3.4, 4.6).prism([[-w / 2, z + back + d / 2 - 12], [-w / 2 + 12, z + back + d / 2], [w / 2 - 12, z + back + d / 2], [w / 2, z + back + d / 2 - 12], [w / 2, z + back - d / 2], [-w / 2, z + back - d / 2]], y + h0, y + h1, o); plate(k, SLATE, 0.5).cap([[-w / 2, z + back + d / 2 - 12], [-w / 2 + 12, z + back + d / 2], [w / 2 - 12, z + back + d / 2], [w / 2, z + back + d / 2 - 12], [w / 2, z + back - d / 2], [-w / 2, z + back - d / 2]], y + h1, o); }
  // The bridge, a wing across the top with a long window toward the bow.
  plate(k, BONE, 0.7).brick(0, y + 66, z + 20, 96, 12, 24, o); windows(k, COAL, 0.4, 2.4, 3).brick(0, y + 68, z + 32.3, 90, 5, 0.6, { skip: 'btulr' }); glow(k, WARM, 1.6).brick(0, y + 67, z + 32.7, 86, 0.6, 0.3); for (const e of [-1, 1]) { plate(k, STEEL, 0.1).brick(e * 50, y + 66, z + 22, 6, 20, 32, o); k.lamp(e * 50, y + 78, z + 22, 12, RED, 1.6, 1.9); }
  metal(k, STEEL); k.truss([0, y + 72, z], [0, y + 128, z], 4); k.bar([0, y + 128, z], [0, y + 158, z], 0.5); for (const h of [96, 112]) k.bar([-16, y + h, z], [16, y + h, z], 0.4); k.lamp(0, y + 160, z, 14, RED, 1.8, 1.4); k.lamp(0, y + 66, z + 36, 40, WARM, 0.5);
  if (k.detail) for (const [x, q, s] of [[-14, 30, 9], [16, 44, 7]]) k.within(pose(x, y + 74, z - q + 40, 0.5, 0.9), () => { metal(k, BONE).turned([[s * 0.2, 0], [s * 0.7, 1], [s, 2.6], [s * 0.96, 2.7], [s * 0.66, 1.4], [0, 0.8]], 18); metal(k, COAL).bar([0, 0.5, 0], [0, 6, 0], 0.2); });
}

// Engine pod. Its own middle is the origin, its intake looks toward the bow.
const POD = 170;
function nacelle(k) {
  k.ghost(() => k.within(pose(0, 0, 0, 0, Math.PI / 2), () => k.turned([[14, -POD], [27, -POD + 40], [27, POD - 50], [20, POD]], 10, { solid: true, smooth: false })));
  k.within(pose(0, 0, 0, 0, Math.PI / 2), () => {
    plate(k, STEEL, 0.2).turned([[17, -POD], [22, -POD + 16], [28, -POD + 50], [28, -40], [26, -36], [26, -10], [28, -6], [28, POD - 70], [24, POD - 60], [24, POD - 40], [27, POD - 34], [25, POD - 6], [20, POD], [16, POD], [13, POD - 16]], 20, { smooth: false }); hot(k, AMBER, 1.6).turned([[13.4, POD - 16], [0, POD - 6]], 20);
    metal(k, COAL, 0.5); for (let i = 0; i < 9; i++) k.turned([[26.6, -34 + i * 2.8], [27.4, -33 + i * 2.8], [26.6, -32 + i * 2.8]], 20, { smooth: false });
    glow(k, CYAN, 2.4).turned([[28.2, -4], [28.2, -2.6]], 20).turned([[24.3, POD - 52], [24.3, POD - 50]], 20);
    k.within(pose(0, -POD + 2, 0, 0, Math.PI), () => bell(k, 22, CYAN));
  });
  if (k.detail) { const r = rng(9); for (let i = 0; i < 26; i++) k.within(pose(0, 0, 0, 0, 0, r() * 6.28), () => { plate(k, r() < 0.3 ? SLATE : STEEL.map((v) => v * r.range(0.85, 1.2)), r()).brick(0, 27.6, r.range(-POD + 80, POD - 80), r.range(8, 15), 2.6, r.range(14, 40)); }); }
  k.lamp(0, 0, -POD - 18, 46, CYAN, 0.9); k.lamp(0, 29, POD - 80, 12, RED, 1.4, 2.1); k.lamp(0, 0, POD + 4, 34, AMBER, 0.5);
}
export const NACELLES = [-1, 1].map((e) => [e * 216, 34, -1490]), POD_SIZE = 1.22;
// The pods hang on arms swept forward, two a side, so that they stand either side of the bow as you come in.
function pylons(k) {
  const o = { solid: true };
  for (const e of [-1, 1]) {
    for (const [z0, z1, y0, y1, deep, seed] of [[-1500, -1398, 52, 42, 62, 0.3], [-1664, -1560, 22, 28, 52, 0.7]]) {
      const x0 = e * (lines(z0)[0] - 6), x1 = e * 186, cut = (x, y, z, h, d) => (e > 0 ? [[x, y - h, z + d], [x, y + h, z + d], [x, y + h, z - d], [x, y - h, z - d]] : [[x, y - h, z - d], [x, y + h, z - d], [x, y + h, z + d], [x, y - h, z + d]]);
      const mid = [(x0 + x1) / 2, (y0 + y1) / 2 + 3, (z0 + z1) / 2 - 6];
      k.skin([cut(x0, y0, z0, 11, deep / 2), cut(...mid, 7.5, deep * 0.40), cut(x1, y1, z1, 6, deep * 0.36)], { pick: (i) => { if (i === 1 || i === 3) plate(k, i === 1 ? STEEL : SLATE, seed); else windows(k, SLATE, seed, 3, 3.4); return true; }, ...o });
      glow(k, AMBER, 2.2, 24); k.bar([x0, y0, z0 + deep / 2 + 0.4], [mid[0], mid[1], mid[2] + deep * 0.40 + 0.4], 0.5).bar([mid[0], mid[1], mid[2] + deep * 0.40 + 0.4], [x1, y1, z1 + deep * 0.36 + 0.4], 0.5); k.lamp(mid[0], mid[1] + 10, mid[2] + deep * 0.5, 22, AMBER, 0.7);
      if (k.detail) { metal(k, TEAL, 0.4); for (const d of [-0.22, 0.06]) k.tube([[x0, y0 + 11.6, z0 + deep * d], [mid[0], mid[1] + 8.4, mid[2] + deep * d], [x1, y1 + 6.6, z1 + deep * d]], 1.3, 8); }
    }
  }
}

// A blade between a root and a tip, each given front and back, 	 thick at the foot and a third of that at the top.
function blade(k, [a, b], [c, d], n, t, pick, o) {
  const at = (p, h) => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h], far = (s) => at(a, s * 9999), T = t / 6;
  for (const s of [1, -1]) { pick(s); facing(k, far(s), at(a, s * t / 2), at(b, s * t / 2), at(d, s * T), at(c, s * T), o); }
  plate(k, BONE, 0.2); facing(k, [a[0], a[1], 9999], at(a, t / 2), at(a, -t / 2), at(c, -T), at(c, T), o); facing(k, [a[0], a[1], -99999], at(b, t / 2), at(b, -t / 2), at(d, -T), at(d, T), o); facing(k, [c[0], c[1] > a[1] ? 9999 : -9999, c[2]], at(c, T), at(c, -T), at(d, -T), at(d, T), o);
}
// Four great fins, two up and two down. They are what you see of her first.
function fins(k) {
  const o = { solid: true };
  for (const e of [-1, 1]) for (const [root, tip, t, slot, gain] of [
    [[[e * 62, 104, -1640], [e * 62, 108, -1930]], [[e * 132, 292, -1930], [e * 132, 286, -2020]], 15, CYAN, 2.6],
    [[[e * 74, -22, -1470], [e * 74, -24, -1690]], [[e * 124, -146, -1660], [e * 124, -142, -1730]], 12, MAGENTA, 2.4],
  ]) {
    const [a, b] = root, [c, d] = tip, up = [c[0] - a[0], c[1] - a[1]], l = Math.hypot(...up), n = [up[1] / l, -up[0] / l, 0], mix = (p, q, u) => p.map((v, i) => v + (q[i] - v) * u);
    blade(k, root, tip, n, t, () => plate(k, SLATE, 0.45), o);
    // A lit leading edge, windows where people live, and plates over the root.
    glow(k, slot, gain, 60); const lead = (p, dz) => [p[0], p[1], p[2] + dz]; for (let i = 0; i < 6; i++) k.bar(lead(mix(a, c, i / 6), 1.2), lead(mix(a, c, (i + 1) / 6), 1.2), 0.75);
    for (const s of [-1, 1]) {
      const p = (u, v, h) => mix(mix(a, b, v), mix(c, d, v), u).map((q, i) => q + n[i] * s * (t * (0.5 - 0.333 * u) + h)), far = p(0, 0, 9999);
      for (const [u, w] of [[0.16, 0.05], [0.36, 0.04], [0.55, 0.03]]) { windows(k, COAL, u, 3, 3.4); facing(k, far, p(u, 0.2, 0.3), p(u, 0.82, 0.3), p(u + w, 0.82, 0.3), p(u + w, 0.2, 0.3)); }
      plate(k, STEEL, 0.8); facing(k, far, p(0, 0.08, 1.8), p(0, 0.94, 1.8), p(0.12, 0.90, 1.4), p(0.12, 0.12, 1.4)); facing(k, far, p(0.68, 0.1, 0.8), p(0.68, 0.9, 0.8), p(0.94, 0.9, 0.6), p(0.94, 0.1, 0.6));
      hazard(k); facing(k, far, p(0.60, 0.06, 0.5), p(0.60, 0.94, 0.5), p(0.63, 0.94, 0.5), p(0.63, 0.06, 0.5));
    }
    k.lamp(...mix(c, d, 0.3), 17, RED, 1.7, 1.6); k.lamp(...lead(mix(a, c, 0.35), 8), 30, slot, 0.5); k.lamp(...lead(mix(a, c, 0.75), 8), 24, slot, 0.5);
  }
}

const CUTS = [BOW, -1384, -1588, -1792, -1996, STERN];
export const SHELL = {
  bow, stern, tower, pylons, fins,
  ...Object.fromEntries(CUTS.slice(1).map((to, i) => [`belt${i + 1}`, (k) => belt(k, CUTS[i], to, 40 + i)])),
};
export { nacelle };
