import { rng, smoothstep } from '../../../core/noise.js';
import { ngon } from '../skyline/kit.js';
import { BREECH, DOORS, GALLERY_END, HANGAR_END, MAW, OVER, beside, track } from './route.js';
import { AMBER, BONE, COAL, CYAN, LIME, MAGENTA, OCHRE, RED, RUSTY, SLATE, STEEL, TAU, TEAL, V, VIOLET, WARM, deck, glow, hazard, hot, metal, panel, plate, pose, screen, vent } from './kit.js';

// The inside of the mothership: a hangar with a flat floor, a long climb between galleries, the reactor chamber and the
// breech that shoots you out of the stern. The hall is ten sided. Its edges, from the floor round to the left:
const FLOOR = 0, WALL = [2, 8], HAUNCH = [3, 7], GUTTER = [1, 9], VAULT = [4, 6], RIDGE = 5;
export const WIDE = 34, DECK_Y = 1, VAULT_Y = 57;
const lineY = (s) => track.at(s).y + OVER;

// Half width, floor and roof at a distance along the line.
export function hall(s) {
  if (s < HANGAR_END) { const lip = smoothstep(MAW + 42, MAW, s); return { w: WIDE + 4 * lip, f: DECK_Y - 3 * lip, c: VAULT_Y + 2 * lip }; }
  if (s < BREECH - 1) return { w: WIDE, f: lineY(s) - 17, c: lineY(s) + 33 };
  // Behind the reactor the beam holds people close to the drawn line, and the way in is a funnel.
  const wide = 26 + 6 * smoothstep(BREECH + 34, BREECH, s), y = track.at(s).y;
  return { w: wide, f: y - wide - 1, c: y + wide };
}
// The outline as [right, height], `d` metres in from the walls and rolled a little, the way the ribs lean into a bend.
export function outline(s, d = 0, roll = 0, { w, f, c } = hall(s)) {
  const W = w - d, F = f + d, C = c - d, mid = (F + C) / 2, a = Math.cos(roll), b = Math.sin(roll);
  return [[-(W - 9), F], [W - 9, F], [W, F + 9], [W, C - 15], [W - 11, C - 4], [8, C], [-8, C], [-(W - 11), C - 4], [-W, C - 15], [-W, F + 9]]
    .map(([x, y]) => [x * a - (y - mid) * b, mid + x * b + (y - mid) * a]);
}
const ring = (s, d, roll, box) => outline(s, d, roll, box).map(([r, y]) => beside(s, r, y));
// How hard the line bends, for the lean of the ribs.
const lean = (s) => { const d = track.yaw(s + 30) - track.yaw(s - 30); return Math.max(-0.12, Math.min(0.12, Math.atan2(Math.sin(d), Math.cos(d)) * 0.5)); };

// The window you see the planet through, in the left wall where the line crests.
export const VIEWPORT = { from: 1768, to: 1840 };
const open = (e, s) => s >= VIEWPORT.from && s < VIEWPORT.to && (e === WALL[1] || e === HAUNCH[1]);

// Faces the point `to`, whichever way round the corners come.
export function facing(k, to, a, b, c, d, options) {
  const p = V(...a), n = V(...c).sub(p).cross(V(...d).sub(V(...b)));
  return n.dot(V(...to).sub(p)) > 0 ? k.face(a, b, c, d, options) : k.face(b, a, d, c, options);
}

function strip(k, from, to, r, y, thick = 0.16, step = 8) {
  for (let s = from; s < to - 0.1; s += step) { const e = Math.min(to, s + step); k.bar(beside(s, r(s), y(s)), beside(e, r(e), y(e)), thick); }
}
const pipe = (k, from, to, r, y, thick) => { const points = []; for (let s = from; s <= to + 0.1; s += 8) points.push(beside(Math.min(s, to), r(s), y(s))); k.tube(points, thick, 6); };

// A stretch of the hall: skin, ribs, pipes, the lamps of the roof.
const WALLS = BONE.map((v) => v * 0.68);
function stretch(k, from, to, { bay = 23, tone = WALLS, line = CYAN, lamp = WARM, power = 1 } = {}) {
  const n = Math.max(1, Math.round((to - from) / 8)), at = (i) => from + ((to - from) * i) / n, rings = Array.from({ length: n + 1 }, (_, i) => ring(at(i)));
  k.skin(rings, {
    inward: true,
    pick: (e, i) => {
      if (open(e, at(i) + 0.5)) return false;
      if (e === FLOOR) deck(k, SLATE, hall(at(i)).w - 9);
      else if (GUTTER.includes(e)) metal(k, COAL, 0.3);
      else if (WALL.includes(e)) panel(k, tone, 0.1);
      else if (HAUNCH.includes(e)) panel(k, tone.map((v) => v * 0.55), 0.6);
      else metal(k, e === RIDGE ? SLATE : COAL, 0.8);
      return true;
    },
  });
  // Ribs lean into the bend, each with a line of light on the side you come from.
  const ribs = Math.max(1, Math.round((to - from) / bay));
  for (let i = 0; i < ribs; i++) {
    const s = from + ((i + 0.5) * (to - from)) / ribs, roll = lean(s), box = hall(s), outer = [s - 1.6, s + 1.6].map((q) => ring(q, -0.6, 0, box)), inner = [s - 1.2, s + 1.2].map((q) => ring(q, 2.3, roll, box));
    for (let e = 0; e < 10; e++) {
      if (e === FLOOR || open(e, s)) continue;
      const f = (e + 1) % 10, o = { solid: true };
      plate(k, SLATE, 0.2);
      k.face(outer[0][e], outer[0][f], inner[0][f], inner[0][e], o).face(outer[1][f], outer[1][e], inner[1][e], inner[1][f], o).face(inner[0][e], inner[0][f], inner[1][f], inner[1][e], o);
      if (HAUNCH.includes(e) || WALL.includes(e)) { const mid = (a, b, t) => a.map((v, j) => v + (b[j] - v) * t); glow(k, line, 1.5); k.bar(mid(inner[0][e], outer[0][e], 0.3), mid(inner[0][f], outer[0][f], 0.3), 0.13); }
    }
    // Between two ribs a great lamp hangs from the ridge.
    const q = Math.min(to - 3, s + bay / 2), { c } = hall(q), yaw = track.yaw(q), [x, , z] = beside(q, 0, 0);
    k.within(pose(x, c, z, yaw), () => {
      metal(k, STEEL).brick(0, -1.2, 0, 9, 1.4, 6); glow(k, lamp, 2.6).brick(0, -2.0, 0, 7.4, 0.3, 4.6, { skip: 't' });
      if (k.detail) { metal(k, COAL); for (const e of [-1, 1]) k.brick(e * 5.2, -1.1, 0, 0.7, 1.8, 7).brick(e * 2.4, -1.95, 0, 0.3, 0.5, 5); }
    });
    k.lamp(x, c - 7, z, 30, lamp, 0.62 * power);
    k.lamp(...beside(q, hall(q).w - 4, hall(q).f + 11), 11, line, 0.55 * power); k.lamp(...beside(q, 4 - hall(q).w, hall(q).f + 11), 11, line, 0.55 * power);
  }
  const w = (s) => hall(s).w, f = (s) => hall(s).f, c = (s) => hall(s).c;
  for (const e of [-1, 1]) {
    glow(k, line, 1.7); strip(k, from, to, (s) => e * (w(s) - 9.2), (s) => f(s) + 0.12);
    glow(k, AMBER, 1.1); strip(k, from, to, (s) => e * (w(s) - 0.3), (s) => c(s) - 15.4, 0.12);
    // Girders along both haunches carry the cables.
    metal(k, STEEL);
    for (let s = from; s < to - 1; s += 23) k.truss(beside(s, e * (w(s) - 9), c(s) - 9.5), beside(Math.min(to, s + 23), e * (w(s) - 9), c(Math.min(to, s + 23)) - 9.5), 2.2);
    if (!k.detail) continue;
    metal(k, RUSTY, 0.4); pipe(k, from, to, (s) => e * (w(s) - 5.4), (s) => f(s) + 5.0, 0.75);
    metal(k, TEAL, 0.5); pipe(k, from, to, (s) => e * (w(s) - 3.6), (s) => f(s) + 6.6, 0.5);
    metal(k, STEEL, 0.6); pipe(k, from, to, (s) => e * (w(s) - 7.4), (s) => f(s) + 3.3, 0.45); pipe(k, from, to, (s) => e * (w(s) - 13), (s) => c(s) - 5.2, 0.6);
    metal(k, COAL, 0.7); pipe(k, from, to, (s) => e * 11, (s) => c(s) - 2.3, 0.8);
  }
}

// What stands against the walls between the ribs.
function clutter(k, from, to, seed, taken) {
  if (!k.detail) return;
  const r = rng(seed);
  for (let s = from + 3; s < to - 3; s += r.range(5, 9)) for (const e of [-1, 1]) {
    if (taken.some(([a, b, side]) => side === e && s > a - 4 && s < b + 4)) continue;
    const { w, f, c } = hall(s), [x, , z] = beside(s, e * (w - 0.2), 0), yaw = track.yaw(s) - (e * Math.PI) / 2;
    k.within(pose(x, 0, z, yaw), () => {
      const y = f + r.range(10, 24), kind = r();
      if (kind < 0.3) { vent(k).brick(0, y, 0.3, r.range(2.5, 4.5), r.range(2, 5), 0.6, { skip: 'b' }); metal(k, STEEL).brick(0, y + 3, 0.5, 4.8, 0.3, 1.0, { skip: 'b' }); } else if (kind < 0.55) {
        metal(k, [TEAL, OCHRE, SLATE][r.int(0, 2)], r()).brick(0, y, 0.8, 2.6, 3.4, 1.6, { skip: 'b' }); glow(k, r() < 0.5 ? LIME : AMBER, 2).brick(0.8, y + 1.1, 1.63, 0.25, 0.25, 0.06); screen(k, CYAN, r()).face([-1, y - 0.6, 1.63], [0.4, y - 0.6, 1.63], [0.4, y + 0.6, 1.63], [-1, y + 0.6, 1.63]);
      } else if (kind < 0.8) { metal(k, STEEL, r()); const h = Math.min(c - 17, y + r.range(6, 14)); for (let i = 0; i < 3; i++) k.tube([[i * 0.9 - 0.9, f + 9.5, 0.6], [i * 0.9 - 0.9, h - i * 1.6, 0.6], [r.range(-3, 3), h + 2 - i, 0.4]], 0.24, 5); } else { hazard(k).face([-1.4, y - 2, 0.12], [1.4, y - 2, 0.12], [1.4, y + 2.6, 0.12], [-1.4, y + 2.6, 0.12]); metal(k, COAL).face([-1.1, y - 2, 0.2], [1.1, y - 2, 0.2], [1.1, y + 2.2, 0.2], [-1.1, y + 2.2, 0.2]); }
    });
  }
}

// A wall across the hall with an opening in it, and light all round the edge you aim for.
function bulkhead(k, s, hole, slot, thick = 5) {
  const outer = outline(s, 0, 0, { w: WIDE + 3, f: hole.f - 6, c: hole.c + 9 }), inner = outline(s, 0, 0, hole), put = (q, p) => p.map(([r, y]) => beside(q, r, y)), [a, b, c, d] = [put(s, outer), put(s, inner), put(s + thick, outer), put(s + thick, inner)], o = { solid: true };
  for (let e = 0; e < 10; e++) {
    const f = (e + 1) % 10;
    plate(k, STEEL, 0.4); k.face(a[e], a[f], b[f], b[e], o).face(c[f], c[e], d[e], d[f], o);
    hazard(k).face(b[e], b[f], d[f], d[e], o);
    glow(k, slot, 2.6); k.bar(b[e].map((v, i) => v + (b[f][i] - v) * 0.02 + (i === 2 ? 0.3 : 0)), b[f].map((v, i) => (i === 2 ? v + 0.3 : v)), 0.28);
  }
  for (const e of [2, 4, 5, 7, 9]) k.lamp(...b[e], 15, slot, 0.8);
}

// A balcony that stands out from the wall, with slanted ends so that you look into it as you come. With `glass` it has
// a roof and panes. Returns where people can stand on it: along it 0 to 1, and out from the wall 0 to 1.
export const BAYS = {
  vent: { from: 1474, to: 1512, side: -1, up: 11, deep: 10, slot: AMBER },
  desk: { from: 1540, to: 1592, side: 1, up: 12, deep: 9, slot: WARM },
  watch: { from: 1642, to: 1722, side: 1, up: 12, deep: 8, slot: CYAN, glass: 10 },
  cryoLeft: { from: 1640, to: 1740, side: -1, up: 7, deep: 8, slot: VIOLET },
  cryoRight: { from: 1762, to: 1856, side: 1, up: 7, deep: 8, slot: VIOLET },
  court: { from: 1862, to: 1946, side: -1, up: 12, deep: 8, slot: MAGENTA, glass: 10 },
  lounge: { from: 1880, to: 1938, side: 1, up: 11, deep: 8, slot: LIME },
};
export const standing = ({ from, to, side, up, deep }, along, out) => { const s = from + 7 + (to - from - 14) * along; return { s, at: beside(s, side * (WIDE - 1 - (deep - 2) * out), hall(from + (to - from) / 2).f + up + (hall(s).f - hall((from + to) / 2).f)) }; };

function balcony(k, b) {
  const { from, to, side, deep, slot, glass } = b, r = rng(from), W = WIDE, n = Math.max(3, Math.round((to - from - 12) / 8)), o = { solid: true };
  const y = (s) => hall(s).f + b.up, cuts = [from, ...Array.from({ length: n + 1 }, (_, i) => from + 6 + ((to - from - 12) * i) / n), to];
  const rim = (s) => (s === from || s === to ? W : W - deep), p = (s, q, up) => beside(s, side * q, y(s) + up), middle = beside((from + to) / 2, 0, y((from + to) / 2));
  for (let i = 0; i < cuts.length - 1; i++) {
    const s = cuts[i], e = cuts[i + 1], up = beside(s, side * W, 999), low = beside(s, side * W, -999);
    deck(k, STEEL); facing(k, up, p(s, W, 0), p(e, W, 0), p(e, rim(e), 0), p(s, rim(s), 0), o);
    metal(k, COAL); facing(k, low, p(s, W, -1.4), p(e, W, -1.4), p(e, rim(e), -1.4), p(s, rim(s), -1.4), o);
    plate(k, STEEL, 0.7); facing(k, middle, p(s, rim(s), -1.4), p(e, rim(e), -1.4), p(e, rim(e), 0), p(s, rim(s), 0), o);
    glow(k, slot, 2.2); k.bar(p(s, rim(s) - 0.1, -0.7), p(e, rim(e) - 0.1, -0.7), 0.17);
    // The lit wall behind makes everybody on it stand out.
    panel(k, glass ? [0.40, 0.44, 0.50] : [0.105, 0.125, 0.165], 0.9); facing(k, middle, p(s, W - 0.3, 0), p(e, W - 0.3, 0), p(e, W - 0.3, glass ?? 9), p(s, W - 0.3, glass ?? 9));
    glow(k, slot, 0.85); for (const h of [2.4, 6.6]) k.bar(p(s, W - 0.5, h), p(e, W - 0.5, h), 0.22);
    metal(k, STEEL); if (i && i < cuts.length - 1) k.bar(p(s, W - 0.5, -8), p(s, rim(s) + 0.6, -1.4), 0.38);
    if (glass) {
      // Roof, posts and panes. Nobody falls through the glass.
      plate(k, SLATE, 0.3); facing(k, up, p(s, W, glass + 1.2), p(e, W, glass + 1.2), p(e, rim(e), glass + 1.2), p(s, rim(s), glass + 1.2), o); metal(k, COAL); facing(k, low, p(s, W, glass), p(e, W, glass), p(e, rim(e), glass), p(s, rim(s), glass), o);
      facing(k, middle, p(s, rim(s), glass), p(e, rim(e), glass), p(e, rim(e), glass + 1.2), p(s, rim(s), glass + 1.2), o); metal(k, STEEL); k.bar(p(s, rim(s), 0), p(s, rim(s), glass), 0.26); glow(k, slot, 1.8); k.bar(p(s, rim(s) - 0.1, glass + 0.6), p(e, rim(e) - 0.1, glass + 0.6), 0.14);
      glow(k, WARM, 1.6); k.bar(p(s, W - 3, glass - 0.15), p(e, W - 3, glass - 0.15), 0.2);
      k.ghost(() => facing(k, middle, p(s, rim(s), 0), p(e, rim(e), 0), p(e, rim(e), glass), p(s, rim(s), glass), o));
    } else if (k.detail) { metal(k, BONE); for (const h of [0.7, 1.3]) k.bar(p(s, rim(s) + 0.2, h), p(e, rim(e) + 0.2, h), 0.07); k.bar(p(s, rim(s) + 0.2, 0), p(s, rim(s) + 0.2, 1.3), 0.08); }
    k.lamp(...p((s + e) / 2, W - deep * 0.55, 5.4), 13, i % 2 ? slot : WARM, glass ? 0.80 : 0.62);
  }
  if (k.detail && !glass) for (let i = 0; i < 5; i++) { const s = r.range(from + 8, to - 8), [x, h, z] = p(s, W - 1.4, 0); k.within(pose(x, h, z, track.yaw(s)), () => { metal(k, r() < 0.5 ? OCHRE : TEAL, r()).brick(0, r.range(0.7, 1.1), 0, 1.7, 1.8, 2.2); }); }
}

// Glass tubes with something alive in them stand on the violet balconies.
export const TUBE = { radius: 3.0, height: 13 };
export const tubes = ['cryoLeft', 'cryoRight'].flatMap((name) => [0.06, 0.28, 0.5, 0.72, 0.94].map((along) => ({ bay: name, ...standing(BAYS[name], along, 0.55) })));
function cryo(k, { at: [x, y, z] }) {
  k.within(pose(x, y, z), () => {
    const { radius: R, height: H } = TUBE;
    k.ghost(() => k.prism(ngon(R, 8), 0, H, { solid: true }));
    metal(k, STEEL).turned([[R + 0.9, 0], [R + 0.9, 0.9], [R + 0.4, 1.5], [R + 0.4, 1.9], [0, 1.9]], 18); glow(k, VIOLET, 2.4).turned([[R + 0.95, 0.95], [R + 0.95, 1.25]], 18);
    metal(k, STEEL).turned([[0, H - 1.6], [R + 0.4, H - 1.6], [R + 0.7, H - 1], [R + 0.7, H], [R * 0.6, H + 1.2], [0, H + 1.2]], 18); glow(k, CYAN, 2).turned([[R + 0.45, H - 1.5], [R + 0.6, H - 1.1]], 18);
    if (k.detail) { metal(k, COAL); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.bar([Math.cos(a) * (R + 0.35), 1.8, Math.sin(a) * (R + 0.35)], [Math.cos(a) * (R + 0.35), H - 1.5, Math.sin(a) * (R + 0.35)], 0.12); } metal(k, TEAL).tube([[R, H + 0.6, 0], [R + 1.6, H + 2.4, 0], [R + 1.6, H + 6, 0]], 0.35, 6); }
    k.lamp(0, H * 0.5, 0, 12, VIOLET, 0.6);
  });
}

// The desks where the little crew works, with screens toward the wall.
export const DESKS = [0.16, 0.5, 0.84].map((along) => standing(BAYS.desk, along, 0.35));
// The round hatch in the floor that somebody keeps looking out of.
export const HATCH = standing(BAYS.vent, 0.5, 0.62);

// A shaft under the vent balcony, wide enough for one, and the rim of its hatch. The lid moves, so the crew brings it.
export const SHAFT = 2.5;
function hatch(k) {
  const { s, at: [x, y, z] } = HATCH;
  k.within(pose(x, y, z, track.yaw(s)), () => {
    metal(k, STEEL, 0.4).turned([[SHAFT + 0.95, 0.02], [SHAFT + 0.75, 0.34], [SHAFT + 0.1, 0.34], [SHAFT, 0.02]], 20); hazard(k).turned([[SHAFT + 1.7, 0.03], [SHAFT + 0.95, 0.03]], 20); glow(k, RED, 2.2).turned([[SHAFT + 0.42, 0.36], [SHAFT + 0.3, 0.42], [SHAFT + 0.12, 0.36]], 20);
    metal(k, COAL, 0.1).turned([[SHAFT, 0.05], [0, 0.05]], 20);
    metal(k, STEEL, 0.7).turned([[0, -7.4], [SHAFT - 0.4, -7.4], [SHAFT + 0.2, -6.6], [SHAFT + 0.2, -1.3]], 14); vent(k).turned([[SHAFT + 0.3, -5.6], [SHAFT + 0.3, -2.4]], 14); glow(k, AMBER, 1.8).turned([[SHAFT + 0.36, -6.2], [SHAFT + 0.36, -6.0]], 14);
    k.lamp(0, 6.5, 0, 12, WARM, 0.9); k.lamp(0, 2, 3, 7, RED, 0.8, 2.3);
  });
}

function desk(k, { s, at: [x, y, z] }, i) {
  k.within(pose(x, y, z, track.yaw(s) - Math.PI / 2), () => {
    metal(k, SLATE, 0.2).brick(0, 0.9, 0, 5.4, 1.8, 1.5, { solid: true }); panel(k, BONE).brick(0, 1.95, 0, 5.8, 0.3, 2.0);
    screen(k, i % 2 ? AMBER : CYAN, i * 0.3 + 0.1); k.leaf([-2.4, 2.4, -0.6], [2.4, 2.4, -0.6], [2.4, 4.6, -1.2], [-2.4, 4.6, -1.2]); metal(k, COAL).bar([0, 2, -0.7], [0, 3.4, -1.0], 0.16);
    glow(k, LIME, 2); for (let j = 0; j < 5; j++) k.brick(-1.8 + j * 0.9, 2.15, 0.5, 0.45, 0.14, 0.35);
    k.lamp(0, 3.6, 0.6, 7, i % 2 ? AMBER : CYAN, 0.8);
  });
}

function gantry(k, s) {
  const y = VAULT_Y - 6, half = WIDE - 6;
  metal(k, OCHRE, 0.3); k.truss(beside(s, -half, y), beside(s, half, y), 3.2, { solid: true }); hazard(k); for (const e of [-1, 1]) { const [x, , z] = beside(s, e * half, y); k.within(pose(x, y, z, track.yaw(s)), () => k.brick(0, 0, 0, 3, 4.6, 7, { solid: true })); }
  const [x, , z] = beside(s, 14, y);
  k.within(pose(x, y, z, track.yaw(s)), () => {
    metal(k, STEEL, 0.6).brick(0, -0.6, 0, 6, 3.4, 5.6, { solid: true }); glow(k, AMBER, 3).brick(0, -2.4, 0, 1, 0.5, 1); k.lamp(0, -3, 0, 14, AMBER, 1.2, 1.6);
    metal(k, COAL); for (const [a, b] of [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]]) k.bar([a, -2, b], [a, -8, b], 0.08); metal(k, TEAL, 0.2).brick(0, -10, 0, 5, 4, 9); hazard(k).brick(0, -8, 0, 5.2, 0.4, 9.2);
  });
}

// Frame round the great window, and glass you can touch.
function viewport(k) {
  const { from, to } = VIEWPORT, n = 9, o = { solid: true }, at = (i) => from + ((to - from) * i) / n, mid = beside((from + to) / 2, 0, lineY((from + to) / 2));
  for (let i = 0; i <= n; i++) {
    const s = at(i), a = ring(s), b = ring(s, 1.6), thick = i % 3 ? 0.24 : 0.62;
    metal(k, STEEL, 0.2); k.bar(a[8], a[9], thick).bar(a[7], a[8], thick);
    if (i === n) break;
    const e = at(i + 1), c = ring(e), d = ring(e, 1.6);
    k.ghost(() => { facing(k, mid, a[8], c[8], c[9], a[9], o); facing(k, mid, a[7], c[7], c[8], a[8], o); });
    for (const j of [7, 8, 9]) { metal(k, STEEL, 0.4); k.bar(a[j], c[j], 0.7); glow(k, CYAN, 1.8); k.bar(b[j], d[j], 0.14); }
  }
}

// ---- the reactor ----

const corner = (s, r) => { const p = track.place(s, r, 0); return [p.x, p.z]; };
// Plan of the chamber, from the right of the way in round to its left, so that its walls are seen from inside.
const PLAN = [corner(GALLERY_END, 44), [52, -1888], [70, -1940], [70, -2026], corner(BREECH, 38), corner(BREECH, -96), [-96, -2026], [-114, -1964], [-106, -1906], corner(GALLERY_END, -44)];
export const CORE = { x: -48, z: -1976, low: -4, high: 98, bottom: 27, top: 67, radius: 13 };

function chamber(k) {
  const { x, z, low, high, bottom, top } = CORE, o = { solid: true }, n = PLAN.length, r = rng(8), mid = [x + 34, 45, z];
  const doorway = (s, half, flip, box) => { const [a, b] = half; plate(k, SLATE, 0.5); k.sheet([[a, low], [b, low], [b, high], [a, high]], [outline(s, 2.4, 0, box)], (q, y) => beside(s, q, y), { flip }); };
  doorway(GALLERY_END, [-44, 44], true, hall(GALLERY_END - 1)); doorway(BREECH, [-96, 38], false, hall(BREECH + 1));
  for (let i = 0; i < n - 1; i++) {
    if (i === 4) continue; // the way out
    const [a, b] = [PLAN[i], PLAN[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (t, y, d = 0) => { const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len, side = nx * (mid[0] - p[0]) + nz * (mid[2] - p[1]) > 0 ? 1 : -1; return [p[0] + nx * d * side, y, p[1] + nz * d * side]; };
    const tiers = [low, 22, 48, 74, high];
    for (let j = 0; j < 4; j++) {
      panel(k, j % 2 ? BONE.map((v) => v * 0.7) : STEEL, i * 0.1 + j * 0.2); facing(k, mid, at(0, tiers[j]), at(1, tiers[j]), at(1, tiers[j + 1]), at(0, tiers[j + 1]), o);
      if (!j) continue;
      // Catwalks run all the way round.
      const y = tiers[j]; deck(k, STEEL); facing(k, [mid[0], 999, mid[2]], at(0, y + 0.6), at(1, y + 0.6), at(1, y + 0.6, 5), at(0, y + 0.6, 5), o); metal(k, COAL); facing(k, [mid[0], -999, mid[2]], at(0, y - 0.6), at(1, y - 0.6), at(1, y - 0.6, 5), at(0, y - 0.6, 5), o);
      plate(k, STEEL, 0.5); facing(k, mid, at(0, y - 0.6, 5), at(1, y - 0.6, 5), at(1, y + 0.6, 5), at(0, y + 0.6, 5), o); glow(k, j === 2 ? MAGENTA : CYAN, 2.2); k.bar(at(0, y, 5.1), at(1, y, 5.1), 0.18);
      if (k.detail) { metal(k, BONE); k.bar(at(0, y + 1.9, 4.8), at(1, y + 1.9, 4.8), 0.08); for (let t = 0; t < 1; t += 5 / len) k.bar(at(t, y + 0.6, 4.8), at(t, y + 1.9, 4.8), 0.07); }
      k.lamp(...at(0.25, y - 4, 5), 14, j === 2 ? MAGENTA : CYAN, 0.7); k.lamp(...at(0.75, y - 4, 5), 14, j === 2 ? MAGENTA : CYAN, 0.7);
    }
    // Buttresses with a hot seam climb the walls.
    const posts = Math.max(1, Math.round(len / 24));
    for (let q = 0; q < posts; q++) { const t = (q + 0.5) / posts, w = 2.2 / len; plate(k, SLATE, 0.3); for (const [p0, p1, d0, d1] of [[t - w, t - w, 0, 6.6], [t - w, t + w, 6.6, 6.6], [t + w, t + w, 6.6, 0]]) facing(k, p0 === p1 ? at(p0 + (p0 < t ? -1 : 1), 45, 3) : mid, at(p0, low, d0), at(p1, low, d1), at(p1, high, d1 && d1 + 3), at(p0, high, d0 && d0 + 3), o); glow(k, VIOLET, 2, 26); k.bar(at(t, low + 4, 6.9), at(t, high - 8, 9.6), 0.3); }
  }
  plate(k, SLATE, 0.2); k.sheet(PLAN, [], (a, b) => [a, high, b], { flip: false }); deck(k, STEEL); k.sheet(PLAN, [], (a, b) => [a, low, b], { flip: true });
  // Housings at both ends of the plasma, and a cage of six ribs between them.
  k.within(pose(x, 0, z), () => {
    k.ghost(() => k.prism(ngon(CORE.radius, 12), low, high, { solid: true }));
    plate(k, STEEL, 0.1).turned([[34, low], [34, low + 3], [27, low + 7], [27, 10], [21, 14], [21, 19], [15, 23], [15, bottom - 1], [9, bottom], [0, bottom]], 28, { smooth: false }); plate(k, STEEL, 0.1).turned([[0, top], [9, top], [15, top + 1], [15, top + 5], [21, top + 9], [21, 82], [28, 87], [28, high]], 28, { smooth: false });
    glow(k, CYAN, 2.6).turned([[27.2, 7], [27.2, 7.9]], 28).turned([[21.2, 17], [21.2, 17.7]], 28).turned([[21.2, 78], [21.2, 78.7]], 28); glow(k, MAGENTA, 3).turned([[15.2, bottom - 3], [15.2, bottom - 2.2]], 28).turned([[15.2, top + 2.2], [15.2, top + 3]], 28);
    for (let i = 0; i < 6; i++) k.within(pose(0, 0, 0, (i / 6) * TAU), () => { metal(k, STEEL, 0.3); const p = [[14, bottom - 2, 0], [18, bottom + 7, 0], [19, (bottom + top) / 2, 0], [18, top - 7, 0], [14, top + 2, 0]]; for (let j = 0; j < 4; j++) k.bar(p[j], p[j + 1], 0.9); hot(k, MAGENTA, 2).brick(18.0, (bottom + top) / 2, 0, 0.5, 9, 1.1); });
    if (k.detail) for (let i = 0; i < 12; i++) k.within(pose(0, 0, 0, (i / 12) * TAU + 0.13), () => { metal(k, r() < 0.5 ? RUSTY : TEAL, r()); k.tube([[24, 10, 0], [30, 8, 0], [33, low, 0]], 0.8, 6); vent(k).brick(27.2, 2.6, 0, 0.5, 5, 4.4); });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.lamp(Math.cos(a) * 18, bottom + 3, Math.sin(a) * 18, 20, i % 2 ? CYAN : MAGENTA, 0.9); k.lamp(Math.cos(a) * 18, top - 3, Math.sin(a) * 18, 20, i % 2 ? MAGENTA : CYAN, 0.9); }
  });
}

// The last stretch squeezes in and fires you out: a coil every twelve metres, pulses running aft.
function breech(k) {
  const from = BREECH, to = DOORS, n = Math.round((to - from) / 6), at = (i) => from + ((to - from) * i) / n;
  k.skin(Array.from({ length: n + 1 }, (_, i) => ring(at(i), 0, 0, hall(Math.max(from, at(i))))), { inward: true, pick: (e) => { if (WALL.includes(e)) panel(k, SLATE, 0.2); else metal(k, COAL, e * 0.1); return true; } });
  for (let s = from + 7, i = 0; s < to - 4; s += 12, i++) {
    const box = hall(s), [a, b, c, d] = [ring(s - 1.5, -0.4, 0, box), ring(s - 0.9, 1.9, 0, box), ring(s + 0.9, 1.9, 0, box), ring(s + 1.5, -0.4, 0, box)], o = { solid: true };
    for (let e = 0; e < 10; e++) { const f = (e + 1) % 10; plate(k, STEEL, 0.6); k.face(a[e], a[f], b[f], b[e], o).face(d[f], d[e], c[e], c[f], o); glow(k, i % 2 ? CYAN : MAGENTA, 3.0, 48); k.face(b[e], b[f], c[f], c[e], o); }
    for (const e of [1, 3, 5, 7, 9]) k.lamp(...b[e], 13, i % 2 ? CYAN : MAGENTA, 0.75);
  }
  if (k.detail) { metal(k, RUSTY, 0.1); for (const e of [-1, 1]) for (const [d, u, t] of [[4.6, 5.4, 0.8], [3.0, 7, 0.5]]) pipe(k, from, to, (s) => e * (hall(Math.max(s, from)).w - d), (s) => hall(Math.max(s, from)).f + u, t); }
}

// One entry for each piece the course puts up. All of them are drawn in world space.
const bays = (k, ...names) => { for (const name of names) balcony(k, BAYS[name]); };
const taken = Object.values(BAYS).map(({ from, to, side }) => [from, to, side]);
export const HALL = {
  hangar1: (k) => { stretch(k, MAW, 1452, { line: AMBER, power: 1.1 }); gantry(k, 1398); clutter(k, MAW + 30, 1452, 5, taken); },
  hangar2: (k) => { stretch(k, 1452, HANGAR_END, { line: AMBER, power: 1.1 }); gantry(k, 1524); bays(k, 'vent', 'desk'); DESKS.forEach((d, i) => desk(k, d, i)); hatch(k); clutter(k, 1452, HANGAR_END, 6, taken); bulkhead(k, HANGAR_END - 2, { w: 29, f: DECK_Y + 1, c: VAULT_Y - 2 }, AMBER); },
  gallery1: (k) => { stretch(k, HANGAR_END, 1740, { line: CYAN, tone: [0.25, 0.31, 0.35], power: 0.8 }); bays(k, 'watch', 'cryoLeft'); for (const t of tubes.slice(0, 5)) cryo(k, t); clutter(k, HANGAR_END + 8, 1740, 7, taken); },
  gallery2: (k) => { stretch(k, 1740, 1860, { line: VIOLET, tone: [0.25, 0.27, 0.36], power: 0.7 }); viewport(k); bays(k, 'cryoRight'); for (const t of tubes.slice(5)) cryo(k, t); clutter(k, 1740, 1860, 8, [...taken, [VIEWPORT.from, VIEWPORT.to, -1]]); },
  gallery3: (k) => { stretch(k, 1860, GALLERY_END, { line: MAGENTA, tone: [0.28, 0.27, 0.35], power: 0.8 }); bays(k, 'court', 'lounge'); clutter(k, 1860, GALLERY_END, 9, taken); },
  reactor: chamber,
  breech,
};
