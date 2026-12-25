import * as THREE from 'three';
import { Loft, lathe, map, tube } from '../shapes.js';
import { join, mirrored, onFlat, rounded, shifted, stand } from '../kit.js';
import { PART, accent } from '../paint.js';
import { ELBOW_Y, HIP, KNEE_Y, SHOULDER, WRIST_Y } from '../skeleton.js';
import { armSkin, bootSkin, launcher, legSkin, scarfWrap, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;
const [SX, SY, SZ] = SHOULDER, HX = HIP[0];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A jet that folds up into armour: painted plates over a dark frame, and a forked wing on each shoulder blade with its
// flame between the two blades.
const base = { shell: 0xffb80f, suit: 0x272b34, trim: 0xcdd1d6, boots: 0x15171c, metal: 0x97a1ae, visor: 0x62e9ff, core: 0x2fd0ff };
const P = {
  shell: [PART.shell, base.shell, 0.4, 0, 0, { of: 'lacquer', twist: 0.3 }],
  seams: [PART.shell, base.shell, 0.4, 0, 0, 'panels'],
  calm: [PART.shell, base.shell, 0.42, 0, 0, { of: 'lacquer', twist: 0.45 }],
  deep: [PART.shell, 0xd07a08, 0.5, 0, 0, { of: 'lacquer', twist: 0.6 }],
  trim: [PART.trim, base.trim, 0.42, 0, 0, { of: 'lacquer', twist: 0.45 }],
  frame: [PART.suit, base.suit, 0.42, 0.55, 0, 'metal'],
  dark: [PART.suit, 0x1b1e26, 0.6, 0.1, 0, { of: 'lacquer', twist: 0.75 }],
  rubber: [PART.boots, base.boots, 0.8, 0],
  steel: [PART.metal, base.metal, 0.28, 0.95, 0, 'metal'],
  void: [PART.boots, 0x07080b, 0.9, 0],
  eye: [PART.visor, base.visor, 0.4, 0, 3.6],
  line: [PART.core, base.core, 0.4, 0, 0, 'energy'],
  lamp: [PART.core, base.core, 0.4, 0, 1.5],
  flame: [PART.core, base.core, 0.4, 0, 0, 'flame'],
};

// ---- flat plates with sharp edges ----

// A part made of flat faces that share no points, so every edge between them stays sharp. A pattern of seams fits on each
// face as a whole number of cells.
const sharp = () => ({ pos: [], idx: [], uv: [], span: [0.075, 0.075], faces: [], count: 0 });
const put = (part, p, u, v) => { part.pos.push(p.x, p.y, p.z); part.uv.push(u, v); return part.pos.length / 3 - 1; };

/** One face, from its lower left corner against the clock as seen from outside. Paint only wears off in a narrow band round it. */
function quad(part, a, b, c, d, rim = 0.004) {
  const w = (a.distanceTo(b) + d.distanceTo(c)) / 2, h = (a.distanceTo(d) + b.distanceTo(c)) / 2, s = rim / (w || 1), t = rim / (h || 1), o = 5 * part.count++, nu = Math.max(1, Math.round(w / 0.075)), nv = Math.max(1, Math.round(h / 0.075));
  const at = (x, y) => put(part, V().lerpVectors(a, b, x).lerp(V().lerpVectors(d, c, x), y), o + x * nu, o + y * nv), ring = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
  if (s > 0.28 || t > 0.28) return part.idx.push(ring[0], ring[1], ring[2], ring[0], ring[2], ring[3]);
  const core = [at(s, t), at(1 - s, t), at(1 - s, 1 - t), at(s, 1 - t)];
  part.idx.push(core[0], core[1], core[2], core[0], core[2], core[3]);
  return ring.forEach((p, i) => { const j = (i + 1) % 4; part.idx.push(p, ring[j], core[j], p, core[j], core[i]); });
}

/** Rings with the same number of points, joined by flat faces. close: whether its first and its last ring get a lid. */
function solid(rings, { close = [true, true], rim = 0.004, first = 0 } = {}) {
  const part = sharp(), n = rings[0].length;
  for (let j = 0; j < rings.length - 1; j++) {
    const row = [];
    for (let i = 0; i < n; i++) { const k = (i + 1) % n, face = [rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]]; row.push(face); quad(part, ...face, rim); }
    if (j >= first) part.faces.push(row);
  }
  close.forEach((on, end) => {
    if (!on) return;
    const ring = end ? rings[rings.length - 1] : [...rings[0]].reverse(), mid = ring.reduce((sum, p) => sum.add(p), V(0, 0, 0)).divideScalar(n);
    const outer = ring.map((p) => put(part, p, p.x / 0.075, p.z / 0.075)), inner = ring.map((p) => { const q = p.clone().lerp(mid, Math.min(0.5, rim / (p.distanceTo(mid) || 1))); return put(part, q, q.x / 0.075, q.z / 0.075); });
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; part.idx.push(outer[i], outer[k], inner[k], outer[i], inner[k], inner[i]); if (i > 1) part.idx.push(inner[0], inner[i - 1], inner[i]); }
  });
  return part;
}

// The faces of a hull, for `on`.
const FRONT = 0, OUT = 2, BACK = 4, IN = 6;
/**
 * A block with cut corners, from the bottom up. Rows: [y, x0, x1, z0, z1, how much is cut off its corners in front, and behind].
 * at: moves its points before it is built. ends: whether it has a floor and a lid.
 */
function hull(rows, { bevel = 0.004, ends = [true, true], at = null, rim } = {}) {
  const ring = ([y, x0, x1, z0, z1, c = 0.012, e = c], d = 0) => [[x1 - c, z0 + d], [x0 + c, z0 + d], [x0 + d, z0 + c], [x0 + d, z1 - e], [x0 + e, z1 - d], [x1 - e, z1 - d], [x1 - d, z1 - e], [x1 - d, z0 + c]].map(([x, z]) => V(x, y, z));
  const list = rows.map((row) => ring(row)), lift = (r, y) => ring([r[0] + y, ...r.slice(1)]);
  if (ends[1]) { const top = rows[rows.length - 1]; list[list.length - 1] = lift(top, -bevel); list.push(ring(top, bevel)); }
  if (ends[0]) { list[0] = lift(rows[0], bevel); list.unshift(ring(rows[0], bevel)); }
  if (at) for (const r of list) r.forEach(at);
  return solid(list, { close: ends, first: ends[0] ? 1 : 0, rim });
}

/** A blade through rows of [u, v0, v1, thick], u along it and v across. Both its edges are ground down. to(u, v, w) says where that is. */
function blade(rows, to, { edge = 0.3, close = [true, true] } = {}) {
  return solid(rows.map(([u, v0, v1, t]) => { const e = Math.min((v1 - v0) * edge, 0.03), h = t / 2; return [[v0, 0], [v0 + e, -h], [v1 - e, -h], [v1, 0], [v1 - e, h], [v0 + e, h]].map(([v, w]) => to(u, v, w)); }), { close, rim: 0.003 });
}

/** A place on one face of a hull, for drawings in metres from its middle. As in kit.js, x runs to the left as one looks at it. */
function on(part, row, side) {
  const [a, b, c, d] = part.faces[row][side], mid = V().add(a).add(b).add(c).add(d).divideScalar(4), up = V().add(c).add(d).sub(a).sub(b), n = V().subVectors(c, a).cross(V().subVectors(d, b)).normalize().negate();
  n.crossVectors(V().subVectors(c, a), V().subVectors(d, b)).normalize();
  const place = onFlat(mid, n, up), ey = up.addScaledVector(n, -up.dot(n)).normalize(), ex = V().crossVectors(n, ey);
  place.shape = [a, b, c, d].map((p) => { const q = p.clone().sub(mid); return [q.dot(ex), q.dot(ey)]; }).reverse();
  return place;
}

const area = (points) => points.reduce((sum, [x, y], i) => { const [p, q] = points[(i + 1) % points.length]; return sum + x * q - p * y; }, 0);
/** A drawing, `d` metres smaller all round. */
function inset(points, d) {
  const n = points.length, way = Math.sign(area(points));
  return points.map(([x, y], i) => {
    const [px, py] = points[(i + n - 1) % n], [qx, qy] = points[(i + 1) % n], a = Math.hypot(x - px, y - py) || 1, b = Math.hypot(qx - x, qy - y) || 1;
    const ax = (-(y - py) / a) * way, ay = ((x - px) / a) * way, bx = (-(qy - y) / b) * way, by = ((qx - x) / b) * way, k = d / Math.max(0.35, 1 + ax * bx + ay * by);
    return [x + (ax + bx) * k, y + (ay + by) * k];
  });
}
const cut = (points, c = 0.008) => rounded(points, c, 1);

/** A plate with a sharp bevel, cut to any drawing. */
function slab(place, points, { height = 0.006, bevel = 0.002, sink = 0.003 } = {}) {
  const part = sharp(), flat = area(points) < 0 ? [...points].reverse() : points, xs = flat.map((p) => p[0]), ys = flat.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, rim = Math.min(w, h) > 0.024 ? 0.0035 : 0;
  const ring = (d, lift) => inset(flat, d).map(([x, y]) => place(x, y, lift, V())), low = ring(0, -sink), side = ring(0, height - bevel), top = ring(bevel, height), nu = Math.max(1, Math.round(w / 0.075)) / w, nv = Math.max(1, Math.round(h / 0.075)) / h;
  flat.forEach((_, i) => { const j = (i + 1) % flat.length; quad(part, low[j], low[i], side[i], side[j], 1); quad(part, side[j], side[i], top[i], top[j], 1); });
  const lay = (d) => inset(flat, d).map(([x, y]) => put(part, place(x, y, height, V()), (x - x0) * nu, (y - y0) * nv)), outer = lay(bevel), inner = rim ? lay(bevel + rim) : outer;
  if (rim) outer.forEach((p, i) => { const j = (i + 1) % outer.length; part.idx.push(outer[j], p, inner[i], outer[j], inner[i], inner[j]); });
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(inset(flat, bevel + rim).map(([x, y]) => new THREE.Vector2(x, y)), [])) part.idx.push(inner[a], inner[c], inner[b]);
  return part;
}

/** A border along a drawing, `width` wide and with a sharp bevel on both sides. */
function frame(place, points, width = 0.006, height = 0.008, { bevel = 0.0015, sink = 0.003 } = {}) {
  const part = sharp(), flat = area(points) < 0 ? [...points].reverse() : points, rows = [[0, -sink], [0, height - bevel], [bevel, height], [width - bevel, height], [width, height - bevel], [width, -sink]].map(([d, lift]) => inset(flat, d).map(([x, y]) => place(x, y, lift, V())));
  for (let r = 0; r < rows.length - 1; r++) flat.forEach((_, i) => { const j = (i + 1) % flat.length; quad(part, rows[r][j], rows[r][i], rows[r + 1][i], rows[r + 1][j], 1); });
  return part;
}

const rect = (w, h, x = 0, y = 0) => [[x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2], [x - w / 2, y - h / 2]];

/** Slats over a dark hole, in a frame of its own. */
function vent(b, place, w, h, n, skin, { slat = P.frame, rim = P.frame, high = 0.009, slant = 0.7 } = {}) {
  b.add(slab(place, rect(w, h), { height: 0.0015, bevel: 0.0005 }), P.void, skin);
  if (rim) b.add(frame(place, cut(rect(w, h), 0.005), 0.0045, high), rim, skin);
  const part = sharp(), step = h / n, x = w / 2 - 0.003, at = (s, y, lift) => place(s, y, lift, V());
  for (let i = 0; i < n; i++) {
    const y = -h / 2 + (i + 0.5) * step, low = y - step * slant / 2, top = y + step * slant / 2;
    quad(part, at(x, low, high * 0.8), at(-x, low, high * 0.8), at(-x, top, 0.0025), at(x, top, 0.0025), 1);
    quad(part, at(x, low, 0), at(-x, low, 0), at(-x, low, high * 0.8), at(x, low, high * 0.8), 1);
  }
  b.add(part, slat, skin);
}

/** A bell with a hot throat, from `at` along `way`. */
function nozzle(b, at, way, r, skin, { long = r * 1.5, seg = 14, bell = P.frame, lip = P.steel, heat = P.lamp } = {}) {
  const set = (rings) => stand(lathe(rings, seg), at, way);
  b.add(set([[r * 0.62, 0], [r * 0.74, long * 0.3], [r * 0.7, long * 0.36], [r * 0.86, long * 0.7], [r * 0.95, long * 0.8]]), bell, skin);
  b.add(set([[r * 0.95, long * 0.8], [r, long * 0.84], [r, long * 0.97], [r * 0.96, long], [r * 0.86, long], [r * 0.82, long * 0.94]]), lip, skin);
  b.add(set([[r * 0.82, long * 0.94], [r * 0.6, long * 0.42]]), P.void, skin);
  b.add(set([[r * 0.6, long * 0.42], [r * 0.4, long * 0.36], [0.0002, long * 0.5]]), heat, skin);
}

/** A ram: a dark sleeve and a bright rod between two points. */
function piston(b, from, to, r, skin, half = 0.55) {
  const p = V(...from), q = V(...to), mid = p.clone().lerp(q, half);
  b.add(tube([from, p.clone().lerp(mid, 0.5).toArray(), mid.toArray()], r, { sides: 8, steps: 3 }), P.frame, skin);
  b.add(tube([mid.toArray(), mid.clone().lerp(q, 0.5).toArray(), to], r * 0.55, { sides: 7, steps: 3 }), P.steel, skin);
}

/** A round joint across the body, with a cap on its outer side. */
function pivot(b, [x, y, z], r, wide, skin, { cap = P.steel } = {}) {
  const lay = (part) => map(part, (v) => v.set(x - v.y, y + v.x, z + v.z));
  b.add(lay(lathe([[0, -wide], [r * 0.9, -wide], [r, -wide + 0.004], [r, wide - 0.004], [r * 0.9, wide], [r * 0.6, wide]], 16)), P.frame, skin);
  b.add(lay(lathe([[r * 0.62, wide - 0.002], [r * 0.62, wide + 0.004], [r * 0.5, wide + 0.007], [r * 0.26, wide + 0.007], [r * 0.2, wide + 0.003], [0, wide + 0.003]], 12)), cap, skin);
}

// ---- the body ----

function torso(b) {
  // Ribbed bellows between the hips and the chest.
  const belly = new Loft([[1.02, 0.098, 0.082, 0.086, 0, 0, 2.8], [1.08, 0.09, 0.076, 0.08, 0, 0, 2.8], [1.15, 0.092, 0.08, 0.084, 0, 0, 2.8], [1.24, 0.112, 0.094, 0.096, 0, 0, 3]], { relief: (a, k) => 0.005 * Math.sin((k - 1.02) * 210) });
  b.add(belly.mesh(20, 22), P.rubber, torsoSkin);
  const chest = hull([[1.222, -0.1, 0.1, -0.112, 0.1, 0.03], [1.265, -0.134, 0.134, -0.142, 0.122, 0.035], [1.345, -0.158, 0.158, -0.158, 0.132, 0.04], [1.405, -0.152, 0.152, -0.142, 0.13, 0.04], [1.45, -0.118, 0.118, -0.1, 0.11, 0.035]]);
  b.add(chest, P.shell, 'chest');
  b.add(hull([[1.44, -0.1, 0.1, -0.09, 0.1, 0.03], [1.475, -0.085, 0.085, -0.075, 0.09, 0.03]]), P.frame, 'chest');
  // The keel down the front.
  b.add(hull([[1.235, -0.026, 0.026, -0.15, -0.09, 0.01], [1.3, -0.045, 0.045, -0.188, -0.1, 0.016], [1.365, -0.05, 0.05, -0.18, -0.1, 0.016], [1.435, -0.034, 0.034, -0.125, -0.08, 0.01]]), P.trim, 'chest');
  b.both(() => {
    // Air intakes that stand out from the breast.
    const scoop = hull([[1.262, -0.128, -0.056, -0.165, -0.11, 0.008], [1.29, -0.142, -0.054, -0.192, -0.1, 0.01], [1.352, -0.146, -0.056, -0.186, -0.1, 0.01], [1.388, -0.138, -0.058, -0.15, -0.1, 0.008]]);
    b.add(scoop, P.calm, 'chest');
    const mouth = on(scoop, 1, FRONT);
    vent(b, mouth, 0.062, 0.048, 4, 'chest');
  });
}

function hips(b) {
  b.add(hull([[0.9, -0.07, 0.07, -0.06, 0.07, 0.02], [0.95, -0.1, 0.1, -0.08, 0.09, 0.02], [1.0, -0.1, 0.1, -0.08, 0.09, 0.02]]), P.frame, 'hips');
  b.add(hull([[0.992, -0.118, 0.118, -0.098, 0.106, 0.03], [1.04, -0.112, 0.112, -0.094, 0.102, 0.03]]), P.dark, 'hips');
  b.add(hull([[0.835, -0.016, 0.016, -0.08, -0.03, 0.006], [0.9, -0.034, 0.034, -0.112, -0.03, 0.01], [1.012, -0.044, 0.044, -0.124, -0.07, 0.012]]), P.trim, 'hips');
  b.add(hull([[0.86, -0.018, 0.018, 0.05, 0.1, 0.006], [0.92, -0.032, 0.032, 0.05, 0.138, 0.01], [1.03, -0.036, 0.036, 0.07, 0.128, 0.012]]), P.trim, 'hips');
  const swing = (most) => (v) => { const w = smooth(v.y, 1.0, 0.9) * most; return ['hips', 1 - w, 'thighL', w]; };
  b.both(() => {
    b.add(hull([[0.84, -0.158, -0.052, -0.14, -0.112, 0.008], [0.9, -0.16, -0.046, -0.142, -0.112, 0.01], [1.005, -0.128, -0.048, -0.122, -0.096, 0.008]]), P.shell, swing(0.85));
    b.add(hull([[0.83, -0.222, -0.19, -0.05, 0.05, 0.012], [0.88, -0.216, -0.18, -0.066, 0.068, 0.012], [1.0, -0.158, -0.126, -0.066, 0.068, 0.012]]), P.calm, swing(0.7));
    b.add(hull([[0.85, -0.16, -0.05, 0.12, 0.148, 0.01], [0.9, -0.162, -0.042, 0.118, 0.15, 0.012], [1.012, -0.12, -0.042, 0.094, 0.128, 0.01]]), P.shell, swing(0.7));
  });
}

function leg(b) {
  const bone = new Loft([[0.42, 0.046, 0.046, 0.05, HX, 0.004, 2.8], [0.525, 0.044, 0.046, 0.044, HX, 0, 2.8], [0.64, 0.05, 0.054, 0.054, HX, 0, 2.8]]);
  b.add(bone.mesh(12, 6), P.rubber, legSkin);
  b.add(hull([[0.9, -0.15, -0.034, -0.06, 0.064, 0.03], [1.0, -0.13, -0.05, -0.045, 0.05, 0.03]]), P.frame, 'thighL');
  b.add(hull([[0.575, -0.152, -0.034, -0.07, 0.066, 0.02], [0.66, -0.174, -0.022, -0.09, 0.09, 0.026], [0.84, -0.182, -0.016, -0.096, 0.1, 0.03], [0.92, -0.164, -0.022, -0.078, 0.084, 0.026]]), P.shell, 'thighL');
  pivot(b, [HX, KNEE_Y, 0], 0.04, 0.06, 'shinL');
  b.add(hull([[0.445, -0.138, -0.048, -0.118, -0.05, 0.012], [0.515, -0.15, -0.036, -0.142, -0.05, 0.018], [0.6, -0.126, -0.06, -0.122, -0.08, 0.012]]), P.trim, 'shinL');
  b.add(hull([[0.125, -0.158, -0.034, -0.066, 0.096, 0.026], [0.165, -0.174, -0.025, -0.084, 0.118, 0.03], [0.3, -0.172, -0.024, -0.092, 0.132, 0.034], [0.42, -0.16, -0.032, -0.086, 0.116, 0.03], [0.49, -0.138, -0.046, -0.058, 0.072, 0.024]]), P.shell, 'shinL');
  // The booster in the calf.
  b.add(hull([[0.225, -0.14, -0.052, 0.09, 0.166, 0.014], [0.28, -0.146, -0.046, 0.1, 0.192, 0.018], [0.36, -0.142, -0.05, 0.1, 0.182, 0.018], [0.44, -0.122, -0.066, 0.08, 0.124, 0.012]]), P.dark, 'shinL');
  nozzle(b, [HX - 0.004, 0.236, 0.134], [0, -1, 0.3], 0.042, 'shinL');
}

function foot(b) {
  const ankle = new Loft([[0.05, 0.034, 0.04, 0.044, HX, 0.004, 2.6], [0.1, 0.034, 0.036, 0.038, HX, 0.002, 2.4], [0.17, 0.036, 0.038, 0.042, HX, 0.004, 2.6]]);
  b.add(ankle.mesh(12, 5), P.rubber, bootSkin);
  b.add(hull([[0.0, -0.152, -0.036, -0.205, 0.1, 0.026], [0.026, -0.162, -0.028, -0.222, 0.114, 0.03], [0.056, -0.152, -0.036, -0.16, 0.11, 0.026], [0.108, -0.13, -0.056, -0.04, 0.07, 0.02]]), P.shell, 'footL');
  const sole = onFlat([HX - 0.002, 0, -0.053], [0, -1, 0], [0, 0, -1]);
  b.add(slab(sole, cut(mirrored([[0, 0.15], [0.028, 0.15], [0.048, 0.12], [0.046, -0.112], [0.03, -0.134], [0, -0.134]]), 0.004), { height: 0.007 }), P.rubber, 'footL');
  b.add(slab(shifted(sole, 0, -0.016), cut(rect(0.044, 0.05), 0.012), { height: 0.0095 }), P.lamp, 'footL');
}

function arm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  const bone = new Loft([[0.9, 0.03, 0.03, 0.03, SX, SZ, 2.6], [1.0, 0.036, 0.036, 0.036, SX, SZ, 2.6], [ELBOW_Y, 0.036, 0.038, 0.038, SX, SZ, 2.6], [1.3, 0.04, 0.042, 0.042, SX, SZ, 2.6], [1.44, 0.046, 0.048, 0.048, SX, SZ, 2.4]]);
  b.add(bone.mesh(12, 14), P.rubber, armSkin);
  b.add(hull([[1.205, SX - 0.05, SX + 0.044, SZ - 0.046, SZ + 0.048, 0.016], [1.29, SX - 0.056, SX + 0.046, SZ - 0.054, SZ + 0.056, 0.02], [1.38, SX - 0.05, SX + 0.042, SZ - 0.05, SZ + 0.052, 0.018]]), P.frame, 'upperL');
  pivot(b, [SX, ELBOW_Y, SZ], 0.042, 0.048, 'foreL');
  b.add(hull([[0.92, SX - 0.036, SX + 0.04, SZ - 0.042, SZ + 0.044, 0.014], [0.99, SX - 0.044, SX + 0.052, SZ - 0.056, SZ + 0.06, 0.018], [1.1, SX - 0.044, SX + 0.05, SZ - 0.056, SZ + 0.062, 0.018]]), P.shell, 'foreL');
  // The shield is split, and the launcher lies in the gap like a gun in its cradle.
  for (const [z0, z1] of [[-0.078, -0.022], [0.046, 0.108]]) b.add(hull([[0.93, SX - 0.074, SX - 0.036, z0 + 0.012, z1 - 0.012, 0.008], [1.0, SX - 0.082, SX - 0.036, z0, z1, 0.01], [1.12, SX - 0.082, SX - 0.036, z0, z1, 0.01], [1.17, SX - 0.07, SX - 0.04, z0 + 0.012, z1 - 0.012, 0.008]]), accent(side, 0.85, 0.4, 0.05, 0, { of: 'lacquer', twist: 0.4 }), 'foreL');
  launcher(b, side);
  hand(b);

  // The shoulder block.
  const block = hull([[1.36, -0.322, -0.176, -0.092, 0.112, 0.02], [1.4, -0.342, -0.168, -0.112, 0.132, 0.026], [1.5, -0.326, -0.15, -0.108, 0.128, 0.028], [1.548, -0.272, -0.156, -0.074, 0.094, 0.022]]);
  b.add(block, P.shell, 'padL');
  const stripe = on(block, 1, BACK);
  b.add(slab(stripe, rect(0.03, 0.09, 0.03), { height: 0.005 }), accent(side, 0.9, 0.4, 0.05), 'padL');
  b.group = 0;
}

// Fingers of two blocks each, which close with the bone of the grip.
function hand(b) {
  const grip = 'gripL';
  b.add(hull([[0.815, SX - 0.016, SX + 0.018, SZ - 0.04, SZ + 0.038, 0.008], [0.87, SX - 0.02, SX + 0.022, SZ - 0.036, SZ + 0.034, 0.01], [0.915, SX - 0.026, SX + 0.028, SZ - 0.03, SZ + 0.03, 0.01]]), P.frame, 'handL');
  for (let i = 0; i < 4; i++) {
    const z = SZ - 0.029 + i * 0.0195, long = [0.034, 0.04, 0.037, 0.03][i];
    b.add(hull([[0.808 - long, SX - 0.009, SX + 0.01, z - 0.0085, z + 0.0085, 0.003], [0.813, SX - 0.012, SX + 0.012, z - 0.0085, z + 0.0085, 0.003]], { bevel: 0.002 }), P.frame, grip);
    b.add(hull([[0.803 - long * 1.95, SX + 0.012, SX + 0.026, z - 0.0075, z + 0.0075, 0.003], [0.806 - long, SX - 0.006, SX + 0.012, z - 0.0075, z + 0.0075, 0.003]], { bevel: 0.002 }), P.dark, grip);
  }
  b.add(hull([[0.802, SX + 0.014, SX + 0.034, SZ - 0.066, SZ - 0.046, 0.004], [0.845, SX + 0.0, SX + 0.024, SZ - 0.062, SZ - 0.034, 0.005], [0.875, SX - 0.006, SX + 0.018, SZ - 0.044, SZ - 0.02, 0.005]], { bevel: 0.002 }), P.frame, 'handL');
}

function head(b) {
  const neck = new Loft([[1.46, 0.05, 0.05, 0.052, 0, 0.01], [1.58, 0.05, 0.05, 0.055, 0, 0.004]]);
  b.add(neck.mesh(14, 4), P.rubber, (v) => { const w = smooth(v.y, 1.49, 1.56); return ['neck', 1 - w, 'head', w]; });
  b.add(hull([[1.565, -0.056, 0.056, -0.07, 0.07, 0.02], [1.62, -0.08, 0.08, -0.095, 0.095, 0.03], [1.72, -0.078, 0.078, -0.09, 0.095, 0.03]]), P.dark, 'head');
  b.add(hull([[1.672, -0.09, 0.09, -0.106, 0.112, 0.036, 0.03], [1.715, -0.09, 0.09, -0.108, 0.118, 0.04, 0.034], [1.765, -0.07, 0.07, -0.082, 0.096, 0.034], [1.797, -0.038, 0.038, -0.046, 0.06, 0.02]]), P.shell, 'head');
  b.add(hull([[1.572, -0.022, 0.022, -0.118, -0.05, 0.008], [1.6, -0.036, 0.036, -0.126, -0.05, 0.014], [1.642, -0.05, 0.05, -0.106, -0.05, 0.02]]), P.trim, 'head');
  b.both(() => {
    b.add(hull([[1.578, -0.074, -0.03, -0.096, 0.02, 0.01], [1.62, -0.092, -0.046, -0.098, 0.06, 0.012], [1.675, -0.098, -0.06, -0.082, 0.07, 0.014]]), P.calm, 'head');
    const eye = onFlat([-0.046, 1.658, -0.104], [-0.28, 0.02, -1], [0, 1, 0]);
    b.add(slab(eye, [[0.044, -0.012], [0.044, -0.004], [-0.036, 0.011], [-0.036, 0.001]], { height: 0.006 }), P.eye, 'head');
  });
}

// ---- the pack and its wings ----

const HINGE = [-0.104, 1.33, 0.196], ARM = [-0.205, 1.35, 0.214], FLAP = [-0.24, 1.318, 0.216], JET = [-0.455, 1.347, 0.226];

function pack(b) {
  b.apart(3, () => {
    b.add(hull([[1.15, -0.044, 0.044, 0.1, 0.17, 0.012], [1.2, -0.06, 0.06, 0.1, 0.215, 0.016], [1.33, -0.064, 0.064, 0.11, 0.236, 0.018], [1.405, -0.05, 0.05, 0.11, 0.176, 0.014]]), P.frame, 'chest');
    b.both(() => { b.add(hull([[1.19, -0.112, -0.062, 0.11, 0.178, 0.012], [1.24, -0.122, -0.06, 0.11, 0.206, 0.016], [1.36, -0.12, -0.06, 0.12, 0.2, 0.016], [1.41, -0.1, -0.06, 0.11, 0.154, 0.012]]), P.shell, 'chest'); });
    b.add(slab(onFlat([0, 1.285, 0.236], [0, 0.06, 1]), rect(0.014, 0.13), { height: 0.004 }), P.line, 'chest');
  });
}

function wing(b, side) {
  b.apart(side === 'L' ? 4 : 5, () => {
    // The arm.
    b.add(hull([[1.31, ARM[0] - 0.02, HINGE[0] + 0.012, 0.182, 0.212, 0.008], [1.365, ARM[0] - 0.02, HINGE[0] + 0.012, 0.182, 0.212, 0.008]]), P.frame, 'wing0L');
    const to = (z) => (u, v, w) => V(ARM[0] - u, ARM[1] + v, z + w);
    const main = to(0.224), low = to(0.222);
    b.add(blade([[-0.19, 0.045, 0.07, 0.006], [-0.1, 0.022, 0.116, 0.024], [0.05, 0.02, 0.13, 0.032], [0.24, 0.024, 0.118, 0.026], [0.375, 0.034, 0.1, 0.02]], main), P.shell, 'wing1L');
    b.add(blade([[0.385, 0.034, 0.1, 0.02], [0.52, 0.048, 0.078, 0.011], [0.575, 0.06, 0.066, 0.003]], main), accent(side, 0.95, 0.4, 0.05, 0, { of: 'lacquer', twist: 0.4 }), 'wing1L');
    b.add(hull([[-0.03, -0.12, 0.09, -0.03, 0.036, 0.012], [0.022, -0.12, 0.09, -0.03, 0.036, 0.012]], { at: (v) => v.set(ARM[0] - 0.04 + v.x, ARM[1] + v.y, 0.222 + v.z) }), P.frame, 'wing1L');
    nozzle(b, [ARM[0] - 0.155, ARM[1] - 0.003, 0.226], [-1, 0, 0], 0.028, 'wing1L', { long: 0.075 });
    b.add(blade([[-0.02, -0.075, -0.036, 0.012], [0.06, -0.106, -0.034, 0.02], [0.24, -0.1, -0.034, 0.018], [0.38, -0.066, -0.04, 0.01], [0.42, -0.05, -0.044, 0.003]], low), P.trim, 'wing2L');
    // The flame, which jetL blows up.
    const fire = stand(lathe([[0.023, 0], [0.03, 0.05], [0.026, 0.15], [0.015, 0.29], [0.001, 0.42]], 10), JET, [-1, 0, 0]);
    for (let i = 1; i < fire.uv.length; i += 2) fire.uv[i] *= 0.7;
    b.add(fire, P.flame, 'jetL');
  });
}

export default {
  base,
  skins: {
    vanguard: { wash: 0.9, fx: [0x1fb4ff, 0xc8f7ff] },
    'vanguard-arctic': { shell: [0xd4d8dc], suit: [0x1c2c4c], trim: [0x7fb4dc], boots: [0x141c2e], metal: [0xaab8c8], visor: [0xff9a3a], core: [0xff8a26], wash: 0.85, fx: [0xff7a1a, 0xffe0a8] },
    'vanguard-stealth': { shell: [0x2e2740, 1.35], suit: [0x15151b], trim: [0x4a4656, 1.2], boots: [0x111116], metal: [0x5d5a6a], visor: [0xff2f4d], core: [0xff2744], wash: 0.8, fx: [0xff1f3d, 0xffb0a8] },
  },
  fit: { size: 0.9, shift: [0, 0.0, 0] },
  rig: { wing0L: ['chest', ...HINGE], wing1L: ['wing0L', ...ARM], wing2L: ['wing1L', ...FLAP], jetL: ['wing1L', ...JET] },
  moves: {
    wings: {
      fold: [[0, 0.1, -0.35], [0, 0.2, 1.42], [0, 0, -0.04]],
      sweep: [[0, 0.1, 0.1], [0, 0.3, 0.62], [0, 0, -0.05]],
      open: [[0, -0.1, -0.06], [0, -0.1, 0.12], [0, 0, 0.42]],
      beat: [0, 0.1, 0.4],
    },
    jets: { idle: 0.4, fast: 1 },
  },

  build(b) {
    torso(b);
    scarfWrap(b, { wide: 0.002 });
    hips(b);
    b.both((side) => { leg(b); foot(b); arm(b, side); });
    head(b);
    pack(b);
    b.both((side) => wing(b, side));
  },

  // A pair of long blades from the brow, swept back over the head.
  crest(b) {
    b.both((side) => {
      const from = V(-0.012, 1.722, -0.122), way = V(-0.62, 0.78, 0.36).normalize(), across = V(-0.55, -0.2, -0.5).addScaledVector(way, 0), n = V().crossVectors(way, across).normalize(), flat = V().crossVectors(n, way).normalize();
      const to = (u, v, w) => from.clone().addScaledVector(way, u).addScaledVector(flat, v).addScaledVector(n, w).add(V(0, 0, 0.9 * u * u));
      b.add(blade([[0, -0.022, 0.026, 0.02], [0.1, -0.034, 0.024, 0.018], [0.21, -0.026, 0.012, 0.012], [0.3, -0.004, 0, 0.003]], to), P.trim, 'head');
      b.add(blade([[0.0, 0.02, 0.04, 0.01], [0.12, 0.024, 0.03, 0.003]], to), accent(side, 0.9), 'head');
    });
    b.add(hull([[1.705, -0.014, 0.014, -0.135, -0.1, 0.005], [1.745, -0.018, 0.018, -0.13, -0.08, 0.006]]), P.lamp, 'head');
  },
};
