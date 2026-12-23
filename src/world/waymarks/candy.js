import * as THREE from 'three';
import { Kit, BERRY, DARK, GINGER, M, MILK, MINT, TAU, WAFERY } from '../maps/candy/kit.js';
import { join } from '../shapes.js';
import { rod } from '../signs.js';
import { ARROW, V, box, chevrons, face, inset, plain, plate } from './kit.js';

// Frosting Falls: raspberry sugar glass on a bar of dark chocolate, with a rim of peppermint, a border of piped cream
// and chevrons of lemon icing. Two balloons hold it up, so it can hang anywhere over the clouds.
const EDGE = -0.85, GLASS = [0.46, 0.008, 0.10], LEMON = [1.0, 0.76, 0.13];
// The balloons: where each one is widest, and how wide.
const BALLOONS = [[-7.4, 12.4, -6.2, 4.9], [7.6, 13.6, -7.2, 4.5]];

// An outline with its corners rounded off, cut into even steps of about `gap`.
function soft(points, round, gap) {
  const n = points.length, path = new THREE.Path(), toward = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(round, l * 0.45) / l; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
  points.forEach((p, i) => { const a = toward(p, points[(i + n - 1) % n]), b = toward(p, points[(i + 1) % n]); if (i) path.lineTo(...a); else path.moveTo(...a); path.quadraticCurveTo(...p, ...b); });
  path.closePath();
  const steps = Math.round(path.getLength() / gap);
  return path.getSpacedPoints(steps).slice(0, steps).map((p) => [p.x, p.y]);
}
const around = (list, z) => list.map(([x, y]) => [x, y, z]);
const length = (list) => list.reduce((sum, [x, y], i) => sum + Math.hypot(x - list.at(i - 1)[0], y - list.at(i - 1)[1]), 0);

function sugar(q) {
  const k = new Kit({ q }), rim = soft(inset(ARROW, 0.4), 1.5, 0.95), long = length(rim);
  k.paint(M.CHOC, DARK).at(0, 0, -1.05, (k) => k.cutout(soft(inset(ARROW, EDGE), 1.7, q < 1 ? 5 : 1.9), 1.6, { round: 0.3 }));
  k.paint(M.JELLY, GLASS).at(0, 0, -0.1, (k) => k.cutout(inset(ARROW, 0.4), 1.0, { back: false }));
  // Whole turns only, so that the stripes meet where the stick bites its tail.
  k.paint(M.STRIPE, BERRY).tube(around(rim, 0.25), 0.86, { sides: 12, steps: rim.length, closed: true, pitch: long / Math.round(long / 2.7) });
  k.paint(M.CREAM, MILK).piping(around(soft(inset(ARROW, 1.46), 0.8, 1.2), 0.5), 0.36, { gap: 1.15, closed: true });
  for (const c of chevrons(2.25, inset(ARROW, 2.0))) k.paint(M.GLAZE, LEMON).at(0, 0, 0.6, (k) => k.cutout(c, 0.7, { round: 0.24, back: false }));
  const g = k.geometry(), { position: p, uv, color } = g.attributes;
  // Glass and icing know their place on the arrow, because light runs through both.
  for (let i = 0; i < p.count; i++) if ([M.JELLY, M.GLAZE].includes(color.array[i * 4 + 3] >> 4)) uv.setXY(i, p.getX(i), p.getY(i));
  return g;
}

// For phones: flat colours, the rim cut into blocks of white and berry.
function blocks(tone, gap) {
  const outer = inset(ARROW, -0.3), inner = inset(ARROW, 1.5), out = [];
  let k = 0;
  outer.forEach((a, i) => {
    const j = (i + 1) % outer.length, b = outer[j], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap)), on = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let s = 0; s < n; s++, k++) if (k % 2 === tone) out.push(face([on(a, b, s / n), on(a, b, (s + 1) / n), on(inner[i], inner[j], (s + 1) / n), on(inner[i], inner[j], s / n)], 0.3));
  });
  return out;
}

export function arrow() {
  return {
    meshes: [{ kind: 'waySweet', geometry: sugar(1) }], far: [sugar(0.4)],
    geometry: join([plate(inset(ARROW, EDGE), null, 2.8, -1.8)]),
    light: { kind: 'wayPlain', geometry: plain({ choco: [plate(inset(ARROW, EDGE), null, 1.4, -1.5)], sugar: [face(inset(ARROW, 1.4), 0.05)], icing: blocks(0, 1.7), berry: blocks(1, 1.7), lemon: chevrons(2.35, inset(ARROW, 2.1)).map((c) => face(c, 0.4)) }) },
  };
}

// A balloon about its widest place: half a ball on top, drawn in to a mouth below.
const shape = (r, n) => [...Array.from({ length: n }, (_, i) => { const a = (1 - i / n) * (Math.PI / 2); return [r * (0.15 + 0.85 * Math.cos(a) ** 1.25), -1.36 * r * Math.sin(a)]; }), ...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * (Math.PI / 2); return [i < n ? r * Math.cos(a) : 0, r * Math.sin(a)]; })];
// How far down from its crown the icing has run, all the way round.
const run = (a) => 0.60 + 0.20 * Math.abs(Math.cos(a * 3.5 + 0.4)) ** 3 + 0.34 * Math.max(0, Math.cos(a * 5 + 1.3)) ** 4;

function float(q) {
  const k = new Kit({ q });
  for (const [x, y, z, r] of BALLOONS) k.at(x, y, z, (k) => {
    k.paint(M.STRIPE, MINT).lathe(shape(r, k.cuts(9, 4)), { sides: 32, uv: (u) => [u * 9, 0] });
    const n = k.cuts(56, 20), m = k.cuts(7, 3);
    k.paint(M.CREAM, MILK).sheet(n, m, (i, j) => { const a = (i / n) * TAU, t = 1 - j / m, b = t * run(a), l = r * (1.075 - 0.09 * t ** 9); return [Math.sin(a) * Math.sin(b) * l, Math.cos(b) * l, Math.cos(a) * Math.sin(b) * l]; }, { wrap: true });
    k.paint(M.GLAZE, BERRY).at(0, r * 1.08, 0, (k) => k.ball(r * 0.17, { sides: 14, rows: 8 }));
    k.paint(M.CHOC, DARK).at(0, -1.45 * r, 0, (k) => k.drum(r * 0.2, r * 0.13, { sides: 14 }));
    for (const [dx, dz] of [[-2.4, 0.4], [2.4, 0.4], [0, -0.3]]) k.tube([[dx * 0.2, -1.4 * r, 0], [dx, 1.9 - y, -4.8 - z + dz]], 0.13, { sides: 5, straight: true, ends: '' });
  });
  // The wafer they carry, and the biscuit the arrow turns on.
  k.paint(M.WAFER, WAFERY).at(0, 1.2, -4.8, (k) => k.brick(21, 1.6, 1.3, { round: 0.12 }));
  k.paint(M.CHOC, DARK); for (const x of [-10.2, 10.2]) k.at(x, 1.2, -4.8, (k) => k.brick(1.5, 1.95, 1.65, { round: 0.2 }));
  k.paint(M.COOKIE, GINGER).at(0, 0, -5.4, { pitch: Math.PI / 2 }, (k) => k.drum(3.1, 3.7, { rim: 0.35, sides: 26 }));
  return k.geometry();
}

export function stand() {
  const gores = (tone) => BALLOONS.flatMap(([x, y, z, r]) => Array.from({ length: 4 }, (_, i) => new THREE.SphereGeometry(r, 3, 5, ((i * 2 + tone) * Math.PI) / 4, Math.PI / 4).translate(x, y, z)));
  const cone = ([x, y, z, r]) => new THREE.CylinderGeometry(r * 0.93, r * 0.15, r * 0.95, 8, 1, true).translate(x, y - r * 0.82, z);
  return {
    meshes: [{ kind: 'waySweet', geometry: float(1) }], far: [float(0.4)],
    geometry: join([...BALLOONS.map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r * 1.05, 1).translate(x, y, z)), box(21, 1.9, 1.6, 0, 1.2, -4.8).toNonIndexed()]),
    light: { kind: 'wayPlain', geometry: plain({ mint: [...gores(0), ...BALLOONS.map(cone)], icing: gores(1), wafer: [box(21, 1.6, 1.3, 0, 1.2, -4.8)], choco: BALLOONS.flatMap(([x, y, z, r]) => [-2.4, 2.4].map((dx) => rod(V(x + dx * 0.2, y - 1.3 * r, z), V(x + dx, 1.9, -4.6), 0.2, 4))) }) },
  };
}

// `balls` are the balloons, for the tool that finds each sign a place.
export default { biome: 'candy', arrow, stand, slim: 0, back: -5, air: 6, balls: BALLOONS };
