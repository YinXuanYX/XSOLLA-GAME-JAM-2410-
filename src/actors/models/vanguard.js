import * as THREE from 'three';
import { Loft, lathe, map, tube } from '../shapes.js';
import { cut as faceted, mirrored, onFlat, rounded, shifted, stand } from '../kit.js';
import { CLOTH, PART, SIDE, accent } from '../paint.js';
import { ELBOW_Y, HIP, KNEE_Y, SHOULDER, WRIST_Y } from '../skeleton.js';
import { armSkin, bootSkin, launcher, legSkin, scarfWrap, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;
const [SX, SY, SZ] = SHOULDER, HX = HIP[0];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A jet that folds up into armour: painted plates over a dark frame, and a forked wing on each shoulder blade with its
// flame between the two blades.
const base = { shell: 0xffb210, suit: 0x272b34, trim: 0xcdd1d6, boots: 0x15171c, metal: 0x97a1ae, visor: 0x62e9ff, core: 0x2fd0ff };
const P = {
  shell: [PART.shell, base.shell, 0.46, 0, 0, { of: 'lacquer', twist: 0.66 }],
  deep: [PART.shell, 0xd07a08, 0.5, 0, 0, { of: 'lacquer', twist: 0.6 }],
  trim: [PART.trim, base.trim, 0.48, 0, 0, { of: 'lacquer', twist: 0.7 }],
  grey: [PART.trim, 0x7c828c, 0.5, 0, 0, { of: 'lacquer', twist: 0.6 }],
  frame: [PART.suit, base.suit, 0.42, 0.55, 0, 'metal'],
  slat: [PART.suit, 0x2e333e, 0.55, 0.25],
  dark: [PART.suit, 0x1f232c, 0.55, 0.1, 0, 'panels'],
  rubber: [PART.boots, base.boots, 0.8, 0],
  steel: [PART.metal, base.metal, 0.28, 0.95, 0, 'metal'],
  void: [PART.boots, 0x07080b, 0.9, 0],
  eye: [PART.visor, base.visor, 0.4, 0, 3.6],
  line: [PART.core, base.core, 0.4, 0, 0, 'energy'],
  lamp: [PART.core, base.core, 0.4, 0, 1.5],
  hot: [PART.core, base.core, 0.4, 0, 1.25],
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
  const [a, b, c, d] = part.faces[row][side], mid = V().add(a).add(b).add(c).add(d).divideScalar(4), up = V().add(c).add(d).sub(a).sub(b), n = V().subVectors(c, a).cross(V().subVectors(d, b)).normalize();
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
/** Its corners cut off. */
const cut = (points, c = 0.008) => (c ? rounded(points, c, 1) : points);
/** Two of its four corners cut off, which gives a plate a direction. */
const snip = (points, c) => cut(points.map(([x, y], i) => [x, y, i % 2 ? c : 0.0016]), c);
// What wears the colour of a hook.
const hooked = (side, scale = 1) => [SIDE[side], new THREE.Color(CLOTH[side]).multiplyScalar(scale), 0.38, 0, 0, { of: 'lacquer', twist: 0.35 }];

/** A plate with a sharp bevel, cut to any drawing. */
function slab(place, points, { height = 0.006, bevel = 0.002, sink = 0.003 } = {}) {
  const part = sharp(), flat = area(points) < 0 ? [...points].reverse() : points, xs = flat.map((p) => p[0]), ys = flat.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, rim = Math.min(w, h) > 0.009 ? Math.min(0.0035, Math.min(w, h) * 0.18) : 0;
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

const rect = (w, h, x = 0, y = 0) => [[x + w / 2, y + h / 2], [x - w / 2, y + h / 2], [x - w / 2, y - h / 2], [x + w / 2, y - h / 2]];
const mix = ([x, y], [p, q], t) => [x + (p - x) * t, y + (q - y) * t];
/** Part of a drawing with four corners: u from left to right as one looks at it, v from the bottom up, and `d` metres smaller all round. */
const tile = ([tl, tr, br, bl], u0, u1, v0, v1, d = 0.004) => { const at = (u, v) => mix(mix(bl, br, u), mix(tl, tr, u), v); return inset([at(u0, v1), at(u1, v1), at(u1, v0), at(u0, v0)], d); };

/** Plates on the faces of a hull: [row, side, u0, u1, v0, v1, paint, how thick, how much is cut off its corners, gap round it]. */
function clad(b, part, skin, list) {
  for (const [row, side, u0, u1, v0, v1, paint, height = 0.005, c = 0.006, gap = 0.004] of list) { const place = on(part, row, side); b.add(slab(place, snip(tile(place.shape, u0, u1, v0, v1, gap), c), { height }), paint, skin); }
}

/** Slats over a dark hole with four corners, in a frame of its own. */
function grille(b, place, shape, n, skin, { slat = P.slat, rim = P.frame, high = 0.008, wide = 0.0045, lean = 0.72 } = {}) {
  b.add(slab(place, shape, { height: 0.002, bevel: 0.0005 }), P.void, skin);
  if (rim) b.add(frame(place, shape, wide, high), rim, skin);
  const part = sharp(), at = (u, v, lift) => place(...mix(mix(shape[3], shape[2], u), mix(shape[0], shape[1], u), v), lift, V());
  for (let i = 0; i < n; i++) {
    const low = (i + 0.5 - lean / 2) / n, top = low + lean / n;
    quad(part, at(0.03, low, high * 0.85), at(0.97, low, high * 0.85), at(0.97, top, 0.0025), at(0.03, top, 0.0025), 1);
    quad(part, at(0.03, low, 0), at(0.97, low, 0), at(0.97, low, high * 0.85), at(0.03, low, high * 0.85), 1);
  }
  b.add(part, slat, skin);
}
/** Seams scribed into a plate: lines through points of a drawing. */
function scribe(b, place, lines, skin, wide = 0.0016) {
  const part = sharp();
  for (const line of lines) for (let i = 1; i < line.length; i++) { const [[x, y], [p, q]] = [line[i - 1], line[i]], l = Math.hypot(p - x, q - y), nx = (-(q - y) / l) * wide / 2, ny = ((p - x) / l) * wide / 2; quad(part, ...[[x - nx, y - ny], [p - nx, q - ny], [p + nx, q + ny], [x + nx, y + ny]].map(([s, t]) => place(s, t, 0.0022, V())).reverse(), 1); }
  b.add(part, P.void, skin);
}
const holes = (b, part, row, side, [u0, u1, v0, v1], n, skin, more) => { const place = on(part, row, side); grille(b, place, tile(place.shape, u0, u1, v0, v1), n, skin, more); };

/** A bell with a ring of heat in its throat, round a dark spike. From `at` along `way`. */
function nozzle(b, at, way, r, skin, { long = r * 1.4, seg = 12, bell = P.frame } = {}) {
  const set = (rings) => stand(faceted(rings.map(([q, y]) => [r * q, long * y]), seg), at, way);
  b.add(set([[0.66, 0], [0.8, 0.3], [0.72, 0.34], [0.9, 0.72]]), bell, skin);
  b.add(set([[0.9, 0.72], [1, 0.78], [1, 0.97], [0.95, 1], [0.86, 1], [0.8, 0.92]]), P.steel, skin);
  b.add(set([[0.8, 0.92], [0.62, 0.4]]), P.void, skin);
  b.add(set([[0.62, 0.4], [0.3, 0.32]]), P.hot, skin);
  b.add(set([[0.3, 0.32], [0.22, 0.5], [0.0002, 0.62]]), P.frame, skin);
}

/** A ram: a dark sleeve and a bright rod between two points. */
function piston(b, from, to, r, skin, half = 0.55) {
  const p = V(...from), q = V(...to), mid = p.clone().lerp(q, half), line = (a, c) => [a.toArray(), a.clone().lerp(c, 0.5).toArray(), c.toArray()];
  b.add(tube(line(p, mid), r, { sides: 8, steps: 2 }), P.frame, skin);
  b.add(tube(line(mid, q), r * 0.55, { sides: 7, steps: 2, caps: false }), P.steel, skin);
}

/** A drum with a cap on its far side: the axle of a joint. `way` points at the cap. */
function drum(b, at, way, r, half, skin, { cap = P.steel, side = P.frame, seg = 12 } = {}) {
  b.add(stand(faceted([[0, -half], [r * 0.88, -half], [r, -half + r * 0.12], [r, half - r * 0.12], [r * 0.88, half], [r * 0.62, half]], seg), at, way), side, skin);
  b.add(stand(faceted([[r * 0.64, half - 0.002], [r * 0.64, half + r * 0.08], [r * 0.54, half + r * 0.15], [r * 0.3, half + r * 0.15], [r * 0.24, half + r * 0.04], [0.0002, half + r * 0.04]], seg / 2), at, way), cap, skin);
}

const cable = (b, points, r, skin, paint = P.rubber) => b.add(tube(points, r, { sides: 5, steps: points.length * 3, caps: false }), paint, skin);

// The number on the shoulders. Drawings run to the left, so it has to be turned round, but not on the side that is mirrored.
const SEVEN = [[-0.5, 1], [0.55, 1], [0.55, 0.66], [0.02, -1], [-0.36, -1], [0.14, 0.62], [-0.5, 0.62]], NIL = cut([[-0.55, 1], [0.55, 1], [0.55, -1], [-0.55, -1]], 0.3);
function number(b, place, x, y, size, side, paint, skin) {
  const way = side === 'L' ? -1 : 1, set = (points, dx) => points.map(([p, q]) => [x + way * (p + dx) * size, y + q * size]);
  b.add(frame(place, set(NIL, -0.72), size * 0.36, 0.0035, { bevel: 0.0006 }), paint, skin);
  b.add(slab(place, set(SEVEN, 0.66), { height: 0.0035, bevel: 0.0006 }), paint, skin);
}

// ---- the body ----

function torso(b) {
  // Ribbed bellows between the hips and the chest, with rams beside them.
  const belly = new Loft([[1.02, 0.098, 0.08, 0.084, 0, 0, 2.8], [1.08, 0.088, 0.074, 0.078, 0, 0, 2.8], [1.15, 0.09, 0.078, 0.082, 0, 0, 2.8], [1.24, 0.112, 0.094, 0.096, 0, 0, 3]], { relief: (a, k) => 0.005 * Math.sin((k - 1.02) * 210) });
  b.add(belly.mesh(16, 20), P.rubber, torsoSkin);
  for (const [y, w, z, paint] of [[1.056, 0.05, 0.096, P.frame], [1.112, 0.046, 0.094, P.grey], [1.168, 0.054, 0.1, P.frame]]) b.add(hull([[y, -w * 0.8, w * 0.8, -z + 0.004, -0.06, 0.008], [y + 0.022, -w, w, -z - 0.006, -0.06, 0.01], [y + 0.046, -w * 0.9, w * 0.9, -z, -0.06, 0.008]], { bevel: 0.003 }), paint, torsoSkin);
  // The spine, with a light in each block.
  for (const y of [1.05, 1.1, 1.15]) {
    const block = hull([[y, -0.026, 0.026, 0.06, 0.1, 0.007], [y + 0.04, -0.03, 0.03, 0.06, 0.108, 0.008]], { bevel: 0.003 });
    b.add(block, P.frame, torsoSkin);
    b.add(slab(on(block, 0, BACK), rect(0.03, 0.011), { height: 0.003, bevel: 0.001 }), P.line, torsoSkin);
  }
  // The ribs are bare frame, the breast plate lies over them.
  const ribs = hull([[1.216, -0.094, 0.094, -0.104, 0.096, 0.03], [1.262, -0.126, 0.126, -0.13, 0.118, 0.034], [1.32, -0.14, 0.14, -0.14, 0.126, 0.036]]);
  b.add(ribs, P.frame, 'chest');
  const chest = hull([[1.29, -0.146, 0.146, -0.15, 0.13, 0.036], [1.345, -0.162, 0.162, -0.16, 0.136, 0.04], [1.405, -0.156, 0.156, -0.142, 0.132, 0.04], [1.45, -0.118, 0.118, -0.1, 0.11, 0.035]]);
  b.add(chest, P.shell, 'chest');
  b.add(hull([[1.44, -0.1, 0.1, -0.09, 0.1, 0.03], [1.472, -0.085, 0.085, -0.075, 0.09, 0.03]]), P.frame, 'chest');
  // The keel down the front, with a sight in it.
  const keel = hull([[1.228, -0.016, 0.016, -0.142, -0.09, 0.006], [1.29, -0.036, 0.036, -0.19, -0.1, 0.014], [1.36, -0.044, 0.044, -0.2, -0.1, 0.018], [1.436, -0.03, 0.03, -0.128, -0.08, 0.01]]);
  b.add(keel, P.trim, 'chest');
  const sight = on(keel, 1, FRONT);
  b.add(slab(sight, cut([[0.02, 0.028], [-0.02, 0.028], [-0.011, -0.03], [0.011, -0.03]], 0.004), { height: 0.004 }), P.dark, 'chest');
  b.add(slab(sight, [[0.014, 0.02], [0, 0.009], [-0.014, 0.02], [-0.014, 0.011], [0, 0], [0.014, 0.011]], { height: 0.0062, bevel: 0.0008 }), P.lamp, 'chest');
  clad(b, keel, 'chest', [[2, FRONT, 0.16, 0.84, 0.16, 0.9, P.dark, 0.004, 0.003]]);
  b.both((side) => {
    // Air intakes lean out over the ribs, lower and further out than they are deep.
    const scoop = hull([[1.25, -0.146, -0.052, -0.128, -0.09, 0.004], [1.272, -0.168, -0.042, -0.18, -0.09, 0.006], [1.342, -0.168, -0.05, -0.2, -0.09, 0.008], [1.374, -0.158, -0.054, -0.168, -0.09, 0.008]], { at: (v) => { const far = Math.max(0, -0.05 - v.x); v.z += 0.62 * far * smooth(v.z, -0.09, -0.13); v.y += 0.16 * far; } });
    b.add(scoop, P.shell, 'chest');
    const mouth = on(scoop, 1, FRONT), [tl, tr, br, bl] = tile(mouth.shape, 0, 1, 0, 1, 0.007);
    grille(b, mouth, [tl, tr, br, mix(bl, br, 0.3)], 4, 'chest', { high: 0.012, wide: 0.003, lean: 0.5 });
    clad(b, scoop, 'chest', [[0, FRONT, 0, 1, 0, 1, P.trim, 0.005, 0.004], [1, OUT, 0.02, 0.98, 0, 1, P.dark, 0.004]]);
    clad(b, chest, 'chest', [[0, OUT, 0.3, 1, 0, 1, P.trim, 0.005, 0.012], [1, OUT, 0, 1, 0, 0.92, P.shell, 0.005, 0.014], [2, FRONT, 0.68, 1, 0, 1, P.shell, 0.006, 0.008]]);
    holes(b, ribs, 0, OUT, [0.1, 0.9, 0.1, 0.9], 3, 'chest');
    // What holds it up.
    piston(b, [-0.088, 1.028, -0.042], [-0.098, 1.24, -0.062], 0.0125, torsoSkin);
    piston(b, [-0.09, 1.028, 0.044], [-0.098, 1.24, 0.06], 0.0125, torsoSkin);
    cable(b, [[-0.05, 1.225, -0.1], [-0.082, 1.17, -0.112], [-0.084, 1.09, -0.1], [-0.07, 1.035, -0.088]], 0.0062, torsoSkin, accent(side, 0.7, 0.6, 0));
  });
}

function hips(b) {
  b.add(hull([[0.9, -0.07, 0.07, -0.06, 0.07, 0.02], [0.95, -0.1, 0.1, -0.08, 0.09, 0.02], [1.0, -0.1, 0.1, -0.08, 0.09, 0.02]]), P.frame, 'hips');
  const belt = hull([[0.992, -0.118, 0.118, -0.098, 0.106, 0.03], [1.04, -0.112, 0.112, -0.094, 0.102, 0.03]]);
  b.add(belt, P.dark, 'hips');
  const fork = hull([[0.822, -0.014, 0.014, -0.082, -0.03, 0.005], [0.9, -0.034, 0.034, -0.12, -0.03, 0.01], [0.985, -0.046, 0.046, -0.138, -0.07, 0.014], [1.03, -0.036, 0.036, -0.116, -0.07, 0.01]]);
  b.add(fork, P.trim, 'hips');
  clad(b, fork, 'hips', [[1, FRONT, 0, 1, 0.12, 0.95, P.shell, 0.005, 0.008, 0.006]]);
  // The tail, which the spine runs into.
  const tail = hull([[0.846, -0.016, 0.016, 0.05, 0.112, 0.005], [0.9, -0.032, 0.032, 0.05, 0.156, 0.01], [0.965, -0.04, 0.04, 0.06, 0.158, 0.012], [1.032, -0.034, 0.034, 0.07, 0.122, 0.01]]);
  b.add(tail, P.trim, 'hips');
  clad(b, tail, 'hips', [[1, BACK, 0.12, 0.88, 0.1, 0.95, P.dark, 0.003, 0.004]]);
  b.add(slab(on(tail, 1, BACK), rect(0.01, 0.044), { height: 0.0055, bevel: 0.0012 }), P.line, 'hips');
  holes(b, tail, 0, BACK, [0.12, 0.88, 0.2, 0.95], 3, 'hips', { rim: null });
  const swing = (most) => (v) => { const w = smooth(v.y, 1.0, 0.9) * most; return ['hips', 1 - w, 'thighL', w]; };
  b.both((side) => {
    const front = hull([[0.832, -0.156, -0.054, -0.144, -0.114, 0.008], [0.89, -0.164, -0.05, -0.148, -0.112, 0.01], [1.008, -0.128, -0.05, -0.124, -0.094, 0.008]]);
    b.add(front, P.shell, swing(0.85));
    clad(b, front, swing(0.85), [[1, FRONT, 0, 1, 0.42, 1, P.shell, 0.006], [1, FRONT, 0, 0.62, 0, 0.4, P.shell, 0.006], [1, FRONT, 0.64, 1, 0, 0.4, P.dark, 0.005, 0.003], [0, FRONT, 0, 1, 0, 1, P.trim, 0.004, 0.004]]);
    const flank = hull([[0.822, -0.23, -0.196, -0.046, 0.05, 0.012], [0.876, -0.224, -0.184, -0.068, 0.072, 0.014], [1.0, -0.16, -0.126, -0.066, 0.07, 0.012]]);
    b.add(flank, P.shell, swing(0.7));
    clad(b, flank, swing(0.7), [[1, OUT, 0, 1, 0.3, 1, P.shell, 0.007, 0.014], [1, OUT, 0, 1, 0, 0.27, P.dark, 0.005, 0.004], [0, OUT, 0, 1, 0, 1, P.trim, 0.004, 0.008]]);
    b.add(slab(on(flank, 1, OUT), [[0.044, 0.026], [-0.024, 0.026], [-0.034, 0.01], [0.034, 0.01]], { height: 0.0095, bevel: 0.0015 }), hooked(side), swing(0.7));
    const rear = hull([[0.842, -0.16, -0.052, 0.13, 0.158, 0.01], [0.895, -0.168, -0.046, 0.124, 0.162, 0.012], [1.014, -0.124, -0.044, 0.094, 0.13, 0.01]]);
    b.add(rear, P.shell, swing(0.7));
    clad(b, rear, swing(0.7), [[1, BACK, 0, 1, 0.45, 1, P.shell, 0.006, 0.014], [1, BACK, 0, 0.6, 0, 0.42, P.shell, 0.006], [0, BACK, 0, 1, 0, 1, P.trim, 0.005, 0.004]]);
    holes(b, rear, 1, BACK, [0.62, 1, 0, 0.42], 3, swing(0.7));
  });
}

function leg(b, side) {
  const bone = new Loft([[0.42, 0.044, 0.044, 0.048, HX, 0.004, 2.8], [0.525, 0.042, 0.044, 0.042, HX, 0, 2.8], [0.64, 0.05, 0.054, 0.054, HX, 0, 2.8]]);
  b.add(bone.mesh(10, 6), P.rubber, legSkin);
  b.add(hull([[0.9, -0.15, -0.034, -0.06, 0.064, 0.03], [1.0, -0.13, -0.05, -0.045, 0.05, 0.03]]), P.frame, 'thighL');
  const thigh = hull([[0.575, -0.152, -0.034, -0.07, 0.066, 0.02], [0.66, -0.174, -0.022, -0.09, 0.09, 0.026], [0.84, -0.182, -0.016, -0.096, 0.1, 0.03], [0.92, -0.164, -0.022, -0.078, 0.084, 0.026]]);
  b.add(thigh, P.shell, 'thighL');
  clad(b, thigh, 'thighL', [
    [1, BACK, 0, 0.3, 0, 1, P.shell, 0.006], [1, BACK, 0.7, 1, 0, 1, P.shell, 0.006], [0, BACK, 0, 1, 0.12, 1, P.trim, 0.006, 0.008],
    [1, OUT, 0, 1, 0.36, 1, P.shell, 0.006, 0.014], [1, OUT, 0, 0.48, 0, 0.33, P.dark, 0.005, 0.003], [0, OUT, 0, 1, 0.1, 1, P.shell, 0.005],
    [1, FRONT, 0, 1, 0.2, 0.86, P.shell, 0.007, 0.014], [0, FRONT, 0, 1, 0.1, 1, P.dark, 0.005, 0.004],
    [1, 3, 0, 1, 0.1, 0.9, P.deep, 0.003, 0.004],
  ]);
  holes(b, thigh, 1, OUT, [0.5, 1, 0, 0.33], 3, 'thighL');
  const lap = on(thigh, 1, FRONT), hip = on(thigh, 1, OUT);
  scribe(b, (x, y, lift, out) => lap(x, y, lift + 0.006, out), [[[0.03, 0.02], [0.008, 0.02], [-0.006, 0.0], [-0.006, -0.046]], [[-0.03, 0.03], [-0.012, 0.03]]], 'thighL');
  scribe(b, (x, y, lift, out) => hip(x, y, lift + 0.005, out), [[[0.05, 0.03], [0.012, 0.03], [-0.012, 0.006], [-0.012, -0.024]]], 'thighL');
  // A ram lies in the channel down its back.
  const back = on(thigh, 1, BACK);
  b.add(slab(back, tile(back.shape, 0.31, 0.69, 0, 1), { height: 0.002 }), P.void, 'thighL');
  piston(b, [HX - 0.007, 0.83, 0.104], [HX - 0.004, 0.655, 0.096], 0.0115, 'thighL', 0.6);
  drum(b, [HX, KNEE_Y, 0], [-1, 0, 0], 0.045, 0.058, 'shinL');
  piston(b, [HX - 0.026, 0.62, 0.05], [HX - 0.026, 0.45, 0.06], 0.0095, legSkin, 0.5);
  piston(b, [HX + 0.026, 0.62, 0.05], [HX + 0.026, 0.45, 0.06], 0.0095, legSkin, 0.5);
  const knee = hull([[0.445, -0.138, -0.048, -0.118, -0.05, 0.012], [0.515, -0.152, -0.034, -0.146, -0.05, 0.02], [0.6, -0.124, -0.062, -0.126, -0.08, 0.012]]);
  b.add(knee, P.trim, 'shinL');
  clad(b, knee, 'shinL', [[1, FRONT, 0, 1, 0, 1, P.shell, 0.006, 0.01, 0.007], [0, FRONT, 0.2, 0.8, 0.1, 0.9, P.dark, 0.003]]);

  const shin = hull([[0.125, -0.158, -0.034, -0.066, 0.096, 0.026], [0.165, -0.174, -0.025, -0.084, 0.108, 0.03], [0.3, -0.172, -0.024, -0.092, 0.12, 0.034], [0.42, -0.16, -0.032, -0.086, 0.116, 0.03], [0.49, -0.138, -0.046, -0.058, 0.072, 0.024]]);
  b.add(shin, P.shell, 'shinL');
  clad(b, shin, 'shinL', [
    [1, FRONT, 0, 1, 0.3, 1, P.shell, 0.007, 0.01], [1, FRONT, 0, 1, 0, 0.27, P.dark, 0.005, 0.004], [2, FRONT, 0, 1, 0, 0.84, P.shell, 0.007, 0.012],
    [2, OUT, 0, 1, 0, 1, P.shell, 0.006, 0.014], [1, OUT, 0, 0.42, 0.08, 1, P.shell, 0.006, 0.008], [0, OUT, 0, 1, 0, 1, P.trim, 0.005], [0, FRONT, 0, 1, 0, 1, P.trim, 0.005], [0, BACK, 0, 1, 0, 1, P.trim, 0.005],
    [1, 3, 0, 1, 0.1, 1, P.shell, 0.005, 0.008], [2, 3, 0, 1, 0.05, 0.9, P.deep, 0.004, 0.006], [1, 5, 0, 1, 0.1, 1, P.shell, 0.005, 0.008],   ]);
  holes(b, shin, 1, OUT, [0.44, 1, 0.08, 1], 5, 'shinL');
  const calf = on(shin, 2, OUT), front = on(shin, 1, FRONT);
  scribe(b, (x, y, lift, out) => calf(x, y, lift + 0.005, out), [[[0.05, -0.02], [0.004, -0.02], [-0.014, 0.0], [-0.014, 0.05]]], 'shinL');
  scribe(b, (x, y, lift, out) => front(x, y, lift + 0.006, out), [[[0, 0.05], [0, 0.012], [0.014, -0.004], [0.014, -0.022]], [[0, 0.012], [-0.014, -0.004], [-0.014, -0.022]]], 'shinL');
  // The booster in the calf, and a fin that keeps it straight.
  const jet = hull([[0.232, -0.14, -0.052, 0.09, 0.182, 0.014], [0.285, -0.147, -0.045, 0.1, 0.204, 0.018], [0.36, -0.142, -0.05, 0.1, 0.19, 0.018], [0.44, -0.122, -0.066, 0.08, 0.126, 0.012]]);
  b.add(jet, P.frame, 'shinL');
  clad(b, jet, 'shinL', [[1, BACK, 0, 1, 0.05, 1, P.trim, 0.006, 0.008], [0, BACK, 0, 1, 0.1, 1, P.shell, 0.005, 0.004], [1, OUT, 0.1, 0.95, 0.1, 0.9, P.grey, 0.004]]);
  holes(b, jet, 2, BACK, [0.04, 0.96, 0.05, 0.85], 4, 'shinL', { rim: P.trim });
  nozzle(b, [HX - 0.004, 0.246, 0.15], [0, -1, 0.24], 0.041, 'shinL');
  const way = V(-0.42, -0.42, 0.8).normalize(), wide = V(0, 0.88, 0.47), n = V().crossVectors(wide, way).normalize();
  wide.crossVectors(way, n).normalize();
  const fin = (u, v, w) => V(-0.158, 0.34, 0.1).addScaledVector(way, u).addScaledVector(wide, v).addScaledVector(n, w);
  b.add(blade([[-0.02, -0.05, 0.03, 0.014], [0.05, -0.042, 0.012, 0.011], [0.115, -0.036, -0.022, 0.004]], fin, { edge: 0.22 }), hooked(side), 'shinL');
}

function foot(b) {
  const ankle = new Loft([[0.05, 0.036, 0.042, 0.046, HX, 0.004, 2.6], [0.1, 0.036, 0.038, 0.04, HX, 0.002, 2.4], [0.17, 0.038, 0.04, 0.044, HX, 0.004, 2.6]]);
  b.add(ankle.mesh(10, 5), P.rubber, bootSkin);
  drum(b, [HX, 0.1, 0.004], [-1, 0, 0], 0.03, 0.05, 'footL');
  b.add(hull([[0.0, -0.148, -0.04, -0.2, 0.098, 0.022], [0.02, -0.152, -0.036, -0.206, 0.102, 0.024]]), P.rubber, 'footL');
  const shoe = hull([[0.016, -0.156, -0.032, -0.13, 0.104, 0.02], [0.03, -0.162, -0.028, -0.14, 0.114, 0.026], [0.062, -0.152, -0.036, -0.128, 0.11, 0.024], [0.108, -0.132, -0.054, -0.044, 0.07, 0.02]]);
  b.add(shoe, P.shell, 'footL');
  // The toe is a block of its own.
  const toe = hull([[0.016, -0.152, -0.036, -0.216, -0.124, 0.03, 0.006], [0.028, -0.158, -0.032, -0.224, -0.124, 0.034, 0.006], [0.058, -0.146, -0.044, -0.14, -0.124, 0.006]]);
  b.add(toe, P.trim, 'footL');
  clad(b, toe, 'footL', [[1, FRONT, 0.06, 0.94, 0.3, 0.98, P.shell, 0.005, 0.01]]);
  clad(b, shoe, 'footL', [[2, FRONT, 0, 1, 0.05, 0.9, P.shell, 0.007, 0.012], [1, OUT, 0.04, 0.5, 0, 1, P.dark, 0.004, 0.003], [1, BACK, 0.04, 0.96, 0, 1, P.trim, 0.006, 0.008], [2, BACK, 0.1, 0.9, 0.05, 0.9, P.shell, 0.005]]);
  holes(b, shoe, 1, OUT, [0.52, 0.96, 0, 1], 3, 'footL');
  // The sole, with a lifter in the arch.
  const sole = onFlat([HX - 0.002, 0, -0.053], [0, -1, 0], [0, 0, -1]), pad = (points, paint, height = 0.007) => b.add(slab(sole, cut(points, 0.004), { height }), paint, 'footL');
  for (const y of [0.112, 0.082, 0.052]) pad([[0.042, y - 0.004], [0.036, y + 0.018], [0, y + 0.018 - 0.006], [-0.036, y + 0.018], [-0.042, y - 0.004], [0, y - 0.01]], P.grey);
  pad(rect(0.07, 0.03, 0, -0.078), P.grey);
  pad(rect(0.056, 0.022, 0, -0.112), P.grey);
  const arch = Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * PI * 2; return [Math.cos(a) * 0.035, -0.012 + Math.sin(a) * 0.037]; });
  b.add(frame(sole, arch, 0.008, 0.009), P.steel, 'footL');
  b.add(slab(sole, inset(arch, 0.008), { height: 0.003, bevel: 0.0005 }), P.hot, 'footL');
  b.add(slab(sole, inset(arch, 0.02), { height: 0.007 }), P.frame, 'footL');
}

function arm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  const hook = hooked(side);
  const bone = new Loft([[0.9, 0.03, 0.03, 0.03, SX, SZ, 2.6], [1.0, 0.036, 0.036, 0.036, SX, SZ, 2.6], [ELBOW_Y, 0.036, 0.038, 0.038, SX, SZ, 2.6], [1.3, 0.04, 0.042, 0.042, SX, SZ, 2.6], [1.44, 0.046, 0.048, 0.048, SX, SZ, 2.4]]);
  b.add(bone.mesh(10, 12), P.rubber, armSkin);
  const upper = hull([[1.205, SX - 0.05, SX + 0.044, SZ - 0.046, SZ + 0.048, 0.016], [1.29, SX - 0.056, SX + 0.046, SZ - 0.054, SZ + 0.056, 0.02], [1.38, SX - 0.05, SX + 0.042, SZ - 0.05, SZ + 0.052, 0.018]]);
  b.add(upper, P.frame, 'upperL');
  clad(b, upper, 'upperL', [[0, OUT, 0, 1, 0.05, 1, P.trim, 0.006, 0.01], [0, BACK, 0, 1, 0.05, 1, P.shell, 0.005, 0.008], [0, FRONT, 0, 1, 0.05, 1, P.shell, 0.005, 0.008]]);
  drum(b, [SX, ELBOW_Y, SZ], [-1, 0, 0], 0.044, 0.05, 'foreL');
  cable(b, [[SX + 0.022, 1.25, SZ + 0.05], [SX + 0.026, 1.18, SZ + 0.064], [SX + 0.026, 1.12, SZ + 0.064], [SX + 0.02, 1.06, SZ + 0.052]], 0.0062, armSkin);
  const fore = hull([[0.918, SX - 0.036, SX + 0.04, SZ - 0.042, SZ + 0.044, 0.014], [0.985, SX - 0.044, SX + 0.054, SZ - 0.058, SZ + 0.062, 0.018], [1.1, SX - 0.044, SX + 0.052, SZ - 0.058, SZ + 0.064, 0.018]]);
  b.add(fore, P.shell, 'foreL');
  clad(b, fore, 'foreL', [[1, BACK, 0, 1, 0.3, 1, P.shell, 0.006, 0.01], [1, BACK, 0, 1, 0, 0.27, P.trim, 0.005], [1, IN, 0, 1, 0.05, 1, P.shell, 0.005, 0.012], [1, FRONT, 0, 1, 0.05, 1, P.shell, 0.005, 0.01], [0, BACK, 0, 1, 0.1, 1, P.dark, 0.003]]);
  // The shield is split, and the launcher lies in the gap like a gun in its cradle.
  for (const [z0, z1] of [[-0.082, -0.022], [0.046, 0.112]]) {
    const half = hull([[0.93, SX - 0.074, SX - 0.036, z0 + 0.014, z1 - 0.014, 0.008], [1.0, SX - 0.084, SX - 0.036, z0, z1, 0.012], [1.12, SX - 0.084, SX - 0.036, z0, z1, 0.012], [1.18, SX - 0.07, SX - 0.04, z0 + 0.012, z1 - 0.012, 0.008]]);
    b.add(half, hook, 'foreL');
    clad(b, half, 'foreL', [[1, OUT, 0, 1, 0, 0.6, hook, 0.006, 0.008], [1, OUT, 0, 1, 0.62, 1, P.dark, 0.004, 0.003], [2, OUT, 0.06, 0.94, 0.05, 0.9, P.trim, 0.004, 0.006]]);
  }
  b.add(hull([[0.94, SX - 0.056, SX - 0.04, SZ - 0.03, SZ + 0.03, 0.006], [1.12, SX - 0.056, SX - 0.04, SZ - 0.03, SZ + 0.03, 0.006]]), P.dark, 'foreL');
  launcher(b, side);
  hand(b);

  // The shoulder block.
  const pad = 'padL', block = hull([[1.376, -0.336, -0.17, -0.106, 0.126, 0.024], [1.41, -0.346, -0.166, -0.114, 0.134, 0.028], [1.5, -0.328, -0.15, -0.108, 0.128, 0.03], [1.55, -0.27, -0.156, -0.072, 0.092, 0.022]]);
  b.add(block, P.shell, pad);
  b.add(hull([[1.336, -0.306, -0.186, -0.08, 0.1, 0.02], [1.38, -0.324, -0.178, -0.094, 0.114, 0.022]]), P.frame, pad);
  clad(b, block, pad, [
    [1, BACK, 0.38, 0.62, 0, 1, hook, 0.008, 0], [2, BACK, 0.38, 0.62, 0, 1, hook, 0.008, 0], [1, BACK, 0, 0.36, 0, 1, P.shell, 0.006], [1, BACK, 0.64, 1, 0, 1, P.shell, 0.006, 0.01], [0, BACK, 0, 1, 0, 1, P.trim, 0.005, 0.004],
    [1, FRONT, 0.38, 0.62, 0, 1, hook, 0.008, 0], [2, FRONT, 0.38, 0.62, 0, 1, hook, 0.008, 0], [1, FRONT, 0.64, 1, 0, 1, P.shell, 0.006, 0.01], [0, FRONT, 0, 1, 0, 1, P.trim, 0.005, 0.004],
  ]);
  holes(b, block, 1, FRONT, [0, 0.36, 0.1, 0.95], 4, pad);
  // A second plate stands off the block on its outside, with the number on it, and hangs lower than the block.
  const shield = onFlat([-0.356, 1.448, 0.01], [-1, 0.2, 0], [0, 1, 0]), edge = [[0.1, 0.034], [0.07, 0.068], [-0.076, 0.068], [-0.104, 0.034], [-0.104, -0.066], [-0.062, -0.102], [0.036, -0.102], [0.1, -0.05]];
  b.add(slab(shield, edge, { height: 0.013, bevel: 0.004, sink: 0.008 }), P.shell, pad);
  b.add(slab(shield, inset(edge, 0.012), { height: 0.016, sink: -0.01 }), P.shell, pad);
  b.add(slab(shield, [[0.088, -0.05], [-0.092, -0.05], [-0.092, -0.062], [-0.056, -0.092], [0.034, -0.092], [0.084, -0.054]], { height: 0.019, sink: -0.012 }), P.trim, pad);
  b.add(slab(onFlat([-0.34, 1.44, 0.01], [-1, 0.2, 0]), inset(edge, 0.02), { height: 0.012, sink: 0.012 }), P.frame, pad);
  number(b, (x, y, lift, out) => shield(x, y, lift + 0.0155, out), 0.0, 0.01, 0.027, side, P.dark, pad);
  // A rail over its top, from front to back.
  b.add(slab(onFlat([-0.206, 1.5502, 0.01], [0, 1, 0], [0, 0, -1]), snip(rect(0.03, 0.15), 0.01), { height: 0.007 }), P.trim, pad);
  // Two small thrusters look out from under it.
  for (const x of [-0.285, -0.225]) nozzle(b, [x, 1.36, 0.096], [0, -0.35, 1], 0.021, pad, { long: 0.03, seg: 8 });
  b.group = 0;
}

// Fingers of two blocks each, which close with the bone of the grip.
function hand(b) {
  const grip = 'gripL', palm = hull([[0.815, SX - 0.016, SX + 0.018, SZ - 0.04, SZ + 0.038, 0.008], [0.87, SX - 0.02, SX + 0.022, SZ - 0.036, SZ + 0.034, 0.01], [0.915, SX - 0.026, SX + 0.028, SZ - 0.03, SZ + 0.03, 0.01]]);
  b.add(palm, P.frame, 'handL');
  clad(b, palm, 'handL', [[0, OUT, 0, 1, 0, 1, P.shell, 0.006, 0.01]]);
  for (let i = 0; i < 4; i++) {
    const z = SZ - 0.029 + i * 0.0195, long = [0.034, 0.04, 0.037, 0.03][i];
    b.add(hull([[0.808 - long, SX - 0.009, SX + 0.01, z - 0.0085, z + 0.0085, 0.003], [0.813, SX - 0.013, SX + 0.012, z - 0.0085, z + 0.0085, 0.003]], { bevel: 0.002, rim: 1 }), P.grey, grip);
    b.add(hull([[0.803 - long * 1.95, SX + 0.012, SX + 0.026, z - 0.0075, z + 0.0075, 0.003], [0.806 - long, SX - 0.006, SX + 0.012, z - 0.0075, z + 0.0075, 0.003]], { bevel: 0.002, rim: 1 }), P.frame, grip);
  }
  b.add(hull([[0.802, SX + 0.014, SX + 0.034, SZ - 0.066, SZ - 0.046, 0.004], [0.845, SX + 0.0, SX + 0.024, SZ - 0.062, SZ - 0.034, 0.005], [0.875, SX - 0.006, SX + 0.018, SZ - 0.044, SZ - 0.02, 0.005]], { bevel: 0.002, rim: 1 }), P.grey, 'handL');
}

function head(b) {
  const neck = new Loft([[1.46, 0.05, 0.05, 0.052, 0, 0.01], [1.58, 0.05, 0.05, 0.055, 0, 0.004]], { relief: (a, k) => 0.004 * Math.sin((k - 1.46) * 260) });
  b.add(neck.mesh(12, 10), P.rubber, (v) => { const w = smooth(v.y, 1.49, 1.56); return ['neck', 1 - w, 'head', w]; });
  b.add(hull([[1.565, -0.056, 0.056, -0.07, 0.07, 0.02], [1.62, -0.08, 0.08, -0.095, 0.095, 0.03], [1.72, -0.078, 0.078, -0.09, 0.095, 0.03]]), P.dark, 'head');
  const dome = hull([[1.676, -0.09, 0.09, -0.106, 0.114, 0.036, 0.03], [1.715, -0.092, 0.092, -0.112, 0.122, 0.04, 0.034], [1.766, -0.072, 0.072, -0.084, 0.1, 0.034], [1.798, -0.04, 0.04, -0.046, 0.062, 0.02]]);
  b.add(dome, P.shell, 'head');
  // A crest rail from the brow to the nape.
  const rail = [[1.7, 0.126], [1.718, 0.132], [1.77, 0.11], [1.808, 0.066], [1.81, -0.046], [1.776, -0.092], [1.74, -0.116]].map(([y, z]) => [y, z]);
  b.add(solid(rail.map(([y, z], i) => { const [py, pz] = rail[Math.max(0, i - 1)], [qy, qz] = rail[Math.min(rail.length - 1, i + 1)], l = Math.hypot(qy - py, qz - pz), dy = (pz - qz) / l * -0.016, dz = (qy - py) / l * -0.016, w = 0.017; return [[w, 0], [w * 0.7, 1], [-w * 0.7, 1], [-w, 0]].map(([x, t]) => V(x, y + (dy) * (1 - t) * -1, z + dz * (1 - t) * -1)); })), P.trim, 'head');
  b.both(() => clad(b, dome, 'head', [[0, OUT, 0.1, 0.96, 0, 1, P.shell, 0.004, 0.006], [1, OUT, 0.04, 0.96, 0.04, 0.9, P.shell, 0.004, 0.01], [1, 3, 0.04, 0.96, 0.04, 0.96, P.shell, 0.004, 0.008], [1, BACK, 0.02, 0.36, 0.06, 0.96, P.dark, 0.003, 0.003]]));
  // The neck guard.
  const nape = hull([[1.6, -0.05, 0.05, 0.08, 0.124, 0.012], [1.632, -0.068, 0.068, 0.076, 0.134, 0.016], [1.68, -0.074, 0.074, 0.07, 0.122, 0.016]]);
  b.add(nape, P.shell, 'head');
  holes(b, nape, 1, BACK, [0.08, 0.92, 0.1, 0.9], 3, 'head');
  clad(b, nape, 'head', [[0, BACK, 0, 1, 0, 1, P.dark, 0.004, 0.003]]);

  // The face: one slit of light from ear to ear in a dark groove, and a mask like the bow of a ship with gills in it.
  b.add(hull([[1.63, -0.074, 0.074, -0.108, -0.05, 0.034], [1.684, -0.08, 0.08, -0.112, -0.05, 0.036]]), P.void, 'head');
  const slit = [[-0.086, 1.674, -0.05], [-0.077, 1.67, -0.084], [-0.044, 1.661, -0.12], [0, 1.65, -0.13], [0.044, 1.661, -0.12], [0.077, 1.67, -0.084], [0.086, 1.674, -0.05]], thin = [0.004, 0.0065, 0.0085, 0.0055, 0.0085, 0.0065, 0.004];
  b.add(solid(slit.map(([x, y, z], i) => [[1, 1], [1, 0.4], [-1, 0.4], [-1, 1]].map(([t, d]) => V(x * d, y + t * thin[i], z * d)))), P.eye, 'head');
  const mask = solid([[1.566, 0.018, -0.108, -0.142, 0.012], [1.592, 0.034, -0.1, -0.15, 0.014], [1.624, 0.058, -0.082, -0.148, 0.012], [1.64, 0.066, -0.076, -0.138, 0.01]].map(([y, x, back, bow, w]) => [[w, bow], [-w, bow], [-x, back], [-x, -0.04], [x, -0.04], [x, back]].map(([p, z]) => V(p, y, z))));
  b.add(mask, P.trim, 'head');
  b.add(hull([[1.55, -0.012, 0.012, -0.136, -0.06, 0.004], [1.576, -0.02, 0.02, -0.156, -0.06, 0.007], [1.6, -0.014, 0.014, -0.152, -0.06, 0.005]]), P.dark, 'head');
  b.both((side) => {
    const cheek = on(mask, 1, 1);
    for (const v of [0.12, 0.42, 0.72]) b.add(slab(cheek, tile(cheek.shape, 0.2 + v * 0.1, 0.86, v, v + 0.13, 0), { height: 0.002, bevel: 0.0005 }), P.void, 'head');
    const jaw = hull([[1.572, -0.07, -0.032, -0.094, 0.02, 0.01], [1.618, -0.094, -0.048, -0.106, 0.066, 0.014], [1.68, -0.1, -0.06, -0.082, 0.074, 0.014]]);
    b.add(jaw, P.shell, 'head');
    clad(b, jaw, 'head', [[0, OUT, 0.1, 0.95, 0.1, 0.95, P.dark, 0.004, 0.006]]);
    // The brow comes down over the eyes in a sharp V.
    b.add(solid([[0, 1.673, -0.134], [-0.05, 1.684, -0.122], [-0.088, 1.697, -0.082], [-0.0885, 1.699, -0.05]].map(([x, y, z]) => [[0, 0.024, 0.03], [0, 0.02, -0.002], [0, 0, -0.006], [0, 0, 0.03]].map(([dx, dy, dz]) => V(x + dx + dz * (z > -0.1 ? 0.5 : 0), y + dy, z + dz)))), P.trim, 'head');
    // Over the ears.
    const ear = hull([[1.622, -0.116, -0.09, 0.0, 0.052, 0.01], [1.645, -0.122, -0.09, -0.02, 0.068, 0.012], [1.69, -0.122, -0.09, -0.02, 0.068, 0.012], [1.712, -0.112, -0.086, 0.0, 0.052, 0.01]]);
    b.add(ear, P.trim, 'head');
    holes(b, ear, 1, OUT, [0.04, 0.6, 0.02, 0.98], 3, 'head');
    clad(b, ear, 'head', [[1, OUT, 0.63, 0.97, 0.02, 0.98, hooked(side), 0.006, 0.003], [1, BACK, 0, 1, 0.05, 0.95, hooked(side), 0.005, 0.002, 0.003]]);
  });
}

// ---- the pack and its wings ----

const HINGE = [-0.112, 1.33, 0.196], ARM = [-0.205, 1.35, 0.214], FLAP = [-0.225, 1.318, 0.216], JET = [-0.408, 1.347, 0.228];

function pack(b) {
  b.apart(3, () => {
    const box = hull([[1.15, -0.044, 0.044, 0.1, 0.17, 0.012], [1.2, -0.06, 0.06, 0.1, 0.216, 0.016], [1.33, -0.064, 0.064, 0.11, 0.236, 0.018], [1.405, -0.05, 0.05, 0.11, 0.176, 0.014]]);
    b.add(box, P.frame, 'chest');
    // The light runs down its middle, between two rails.
    const back = on(box, 1, BACK);
    b.add(slab(back, tile(back.shape, 0.3, 0.7, 0, 1), { height: 0.002 }), P.void, 'chest');
    b.add(slab(back, rect(0.013, 0.112), { height: 0.006, bevel: 0.0015 }), P.line, 'chest');
    clad(b, box, 'chest', [[1, BACK, 0, 0.28, 0, 1, P.trim, 0.009, 0.004, 0.002], [1, BACK, 0.72, 1, 0, 1, P.trim, 0.009, 0.004, 0.002], [2, BACK, 0, 1, 0.06, 0.9, P.shell, 0.007, 0]]);
    const lid = on(box, 2, BACK);
    b.add(slab(lid, [[0.024, -0.014], [0, 0.006], [-0.024, -0.014], [-0.024, -0.024], [0, -0.004], [0.024, -0.024]], { height: 0.0095 }), P.dark, 'chest');
    for (const y of [-0.034, 0.0, 0.034]) b.add(slab(back, rect(0.032, 0.006, 0, y), { height: 0.008, bevel: 0.0015 }), P.frame, 'chest');
    holes(b, box, 0, BACK, [0.05, 0.95, 0.1, 1], 4, 'chest');
    b.both(() => {
      const pod = hull([[1.182, -0.118, -0.066, 0.11, 0.18, 0.012], [1.23, -0.13, -0.064, 0.11, 0.21, 0.018], [1.29, -0.13, -0.064, 0.12, 0.212, 0.018], [1.38, -0.12, -0.064, 0.12, 0.186, 0.016], [1.418, -0.102, -0.064, 0.11, 0.146, 0.01]]);
      b.add(pod, P.shell, 'chest');
      clad(b, pod, 'chest', [[1, BACK, 0, 1, 0, 1, P.shell, 0.006, 0.008], [0, BACK, 0, 1, 0, 1, P.trim, 0.005, 0.004], [2, BACK, 0, 1, 0.45, 1, P.shell, 0.006, 0.008], [1, OUT, 0.05, 0.95, 0.05, 0.95, P.dark, 0.004]]);
      drum(b, [HINGE[0], HINGE[1], 0.186], [0, 0, 1], 0.03, 0.03, 'chest');
      cable(b, [[-0.06, 1.17, 0.13], [-0.09, 1.14, 0.12], [-0.1, 1.11, 0.095], [-0.085, 1.07, 0.085]], 0.0075, torsoSkin);
    });
  });
}

function wing(b, side) {
  const hook = hooked(side, 1.1);
  b.apart(side === 'L' ? 4 : 5, () => {
    // The arm.
    b.add(hull([[1.312, ARM[0] - 0.01, HINGE[0], 0.186, 0.208, 0.006], [1.36, ARM[0] - 0.01, HINGE[0], 0.186, 0.208, 0.006]]), P.frame, 'wing0L');
    piston(b, [HINGE[0] - 0.012, 1.318, 0.216], [ARM[0] - 0.004, 1.322, 0.22], 0.0085, 'wing0L');

    // Above the flame the long blade, below it a shorter one that opens as a brake. u runs along them from the arm, v up.
    const rows = [[-0.2, 0.05, 0.078, 0.006], [-0.11, 0.022, 0.126, 0.026], [0.05, 0.018, 0.15, 0.036], [0.25, 0.022, 0.134, 0.03], [0.375, 0.034, 0.11, 0.022]], tip = [[0.387, 0.035, 0.108, 0.022], [0.53, 0.054, 0.086, 0.012], [0.6, 0.068, 0.074, 0.003]], short = [[-0.02, -0.08, -0.036, 0.014], [0.05, -0.122, -0.034, 0.024], [0.24, -0.114, -0.034, 0.022], [0.375, -0.078, -0.04, 0.012], [0.43, -0.056, -0.046, 0.003]];
    const to = (z) => (u, v, w) => V(ARM[0] - u, ARM[1] + v, z + w), deep = (list, u) => { let i = 0; while (i < list.length - 2 && u > list[i + 1][0]) i++; const [a, , , s] = list[i], [c, , , t] = list[i + 1]; return (s + ((t - s) * (u - a)) / (c - a)) / 2; };
    // Drawings on its back use the same u and v. On its front they run the other way.
    const back = (list, z) => (x, y, lift, out) => out.copy(to(z)(x, y, deep(list, x) + lift)), front = (list, z) => (x, y, lift, out) => out.copy(to(z)(-x, y, -deep(list, -x) - lift));
    const turned = (points) => points.map(([x, y]) => [-x, y]), Z = 0.224, sides = [back(rows, Z), front(rows, Z)];
    const long = blade(rows, to(Z), { edge: 0.19 }), rest = blade(tip, to(Z), { edge: 0.24 });
    b.add(long, P.shell, 'wing1L');
    b.add(rest, hook, 'wing1L');
    b.add(blade([[0.36, 0.05, 0.092, 0.012], [0.4, 0.05, 0.092, 0.012]], to(Z)), P.frame, 'wing1L');
    // Its leading edge is white from end to end.
    for (const row of [0, 1, 2, 3]) for (const edge of [2, 3]) b.add(slab(on(long, row, edge), tile(on(long, row, edge).shape, 0.02, 0.98, 0, 1, 0.0012), { height: 0.004, bevel: 0.001 }), P.trim, 'wing1L');
    sides.forEach((place, i) => {
      const put = (points, paint, height = 0.005) => b.add(slab(place, i ? turned(points) : points, { height, bevel: Math.min(0.002, height / 2) }), paint, 'wing1L');
      put([[-0.1, 0.047], [0.044, 0.046], [0.044, 0.066], [-0.09, 0.068]], P.void, 0.0022);
      put([[0.056, 0.046], [0.246, 0.048], [0.246, 0.066], [0.056, 0.066]], P.void, 0.0022);
      put([[0.254, 0.05], [0.352, 0.056], [0.346, 0.072], [0.254, 0.068]], P.void, 0.0022);
      put([[-0.082, 0.074], [0.046, 0.072], [0.046, 0.12], [-0.082, 0.1]], P.shell, 0.006);
      put([[0.056, 0.072], [0.15, 0.073], [0.182, 0.111], [0.056, 0.119]], P.shell, 0.006);
      put([[0.158, 0.073], [0.18, 0.073], [0.211, 0.1085], [0.19, 0.1105]], hook, 0.006);
      put([[0.188, 0.073], [0.244, 0.074], [0.244, 0.106], [0.219, 0.108]], P.shell, 0.006);
      put([[0.256, 0.076], [0.342, 0.079], [0.354, 0.093], [0.256, 0.105]], P.shell, 0.006);
      // A line of light along the blade.
      if (!i) for (const [u0, u1, v] of [[-0.066, 0.036, 0.057], [0.066, 0.15, 0.057], [0.16, 0.238, 0.057], [0.264, 0.336, 0.061]]) put([[u0 - 0.004, v - 0.0055], [u1 - 0.004, v - 0.0055], [u1 + 0.004, v + 0.0055], [u0 + 0.004, v + 0.0055]], P.line, 0.0046);
    });
    b.add(blade(short, to(0.222), { edge: 0.2 }), P.trim, 'wing2L');
    for (const [i, place] of [back(short, 0.222), front(short, 0.222)].entries()) {
      const put = (points, paint, height = 0.005) => b.add(slab(place, i ? turned(points) : points, { height }), paint, 'wing2L');
      put([[0.058, -0.1], [0.084, -0.1], [0.108, -0.054], [0.058, -0.054]], P.dark);
      put([[0.094, -0.0995], [0.232, -0.094], [0.232, -0.054], [0.118, -0.054]], P.trim);
    }

  });
  // Shaded on its own, or it would darken the blades beside it.
  b.apart(6, () => {
    // The engine between them.
    const lay = (v) => v.set(ARM[0] - 0.15 + v.y, ARM[1] - 0.003 - v.x, 0.226 + v.z), core = hull([[0.0, -0.026, 0.026, -0.03, 0.034, 0.012], [0.05, -0.031, 0.031, -0.036, 0.042, 0.014], [0.16, -0.031, 0.031, -0.036, 0.042, 0.014], [0.2, -0.02, 0.02, -0.022, 0.026, 0.01]], { at: lay });
    b.add(core, P.frame, 'wing1L');
    clad(b, core, 'wing1L', [[1, BACK, 0, 1, 0.32, 1, P.grey, 0.005, 0.008], [1, FRONT, 0, 1, 0.1, 0.9, P.grey, 0.004, 0.008]]);
    holes(b, core, 1, BACK, [0, 1, 0, 0.3], 3, 'wing1L', { rim: null });
    drum(b, [ARM[0], ARM[1] - 0.003, 0.222], [0, 0, 1], 0.026, 0.052, 'wing1L');
    nozzle(b, [ARM[0] - 0.145, ARM[1] - 0.003, 0.228], [-1, 0, 0], 0.03, 'wing1L', { long: 0.068 });
    // The flame, which jetL blows up.
    const fire = stand(lathe([[0.02, -0.03], [0.026, 0.0], [0.031, 0.06], [0.026, 0.16], [0.015, 0.3], [0.001, 0.44]], 10), JET, [-1, 0, 0]);
    for (let i = 1; i < fire.uv.length; i += 2) fire.uv[i] *= 0.7;
    b.add(fire, P.flame, 'jetL');
  });
}

export default {
  base,
  skins: {
    vanguard: { wash: 0.9, fx: [0x1fb4ff, 0xc8f7ff] },
    'vanguard-arctic': { shell: [0xd4d8dc], suit: [0x1c2c4c], trim: [0x7fb4dc], boots: [0x141c2e], metal: [0xaab8c8], visor: [0xff7a1c], core: [0xff8420], wash: 0.85, fx: [0xff7a1a, 0xffe0a8] },
    'vanguard-stealth': { shell: [0x30264a, 1.35], suit: [0x15141b], trim: [0x6a6285, 1.2], boots: [0x111116], metal: [0x5d5a6a], visor: [0xff1c30, 1, 0, 0.75], core: [0xff2038], wash: 0.8, fx: [0xff1f3d, 0xffb0a8] },
  },
  fit: { size: 0.9, shift: [0, 0.0, 0] },
  rig: { wing0L: ['chest', ...HINGE], wing1L: ['wing0L', ...ARM], wing2L: ['wing1L', ...FLAP], jetL: ['wing1L', ...JET] },
  moves: {
    wings: {
      fold: [[0, 0.1, -0.35], [0, 0.2, 1.42], [0, 0, -0.04]],
      sweep: [[0, 0.1, 0.1], [0, 0.3, 0.62], [0, 0, -0.05]],
      open: [[0, -0.1, 0.08], [0, -0.1, 0.2], [0, 0, 0.5]],
      beat: [0, 0.1, 0.4],
    },
    jets: { idle: 0.4, fast: 1 },
  },

  build(b) {
    torso(b);
    scarfWrap(b, { wide: 0.002 });
    hips(b);
    b.both((side) => { leg(b, side); foot(b); arm(b, side); });
    head(b);
    pack(b);
    b.both((side) => wing(b, side));
  },

  // Two pairs of blades that rise from the brow and sweep back over the head. Their broad sides show from behind.
  crest(b) {
    b.both((side) => {
      const fan = (from, way, bend) => { const w = V(...way).normalize(), n = V(0.12, -0.42, 0.9), n1 = n.addScaledVector(w, -n.dot(w)).normalize(), across = V().crossVectors(n1, w); return (u, v, t) => V(...from).addScaledVector(w, u).addScaledVector(across, v).addScaledVector(n1, t).add(V(0, 0, bend * u * u)); };
      const long = fan([-0.012, 1.752, -0.114], [-0.7, 0.7, 0.1], 1.9), low = fan([-0.016, 1.732, -0.12], [-0.9, 0.42, 0.1], 2.4);
      b.add(blade([[-0.02, -0.03, 0.02, 0.016], [0.05, -0.031, 0.021, 0.014], [0.142, -0.0205, 0.0155, 0.0105]], long, { edge: 0.25 }), P.trim, 'head');
      b.add(blade([[0.143, -0.0205, 0.0155, 0.0105], [0.18, -0.016, 0.012, 0.009], [0.262, -0.0065, 0.0045, 0.005], [0.292, -0.002, 0, 0.002]], long, { edge: 0.25 }), hooked(side, 1.15), 'head');
      b.add(blade([[-0.01, -0.013, 0.011, 0.012], [0.05, -0.013, 0.009, 0.01], [0.142, -0.002, 0.002, 0.003]], low, { edge: 0.25 }), P.trim, 'head');
    });
    const brow = hull([[1.712, -0.012, 0.012, -0.136, -0.09, 0.004], [1.742, -0.024, 0.024, -0.144, -0.08, 0.008], [1.776, -0.016, 0.016, -0.122, -0.07, 0.006]]);
    b.add(brow, P.frame, 'head');
    b.add(slab(on(brow, 0, FRONT), rect(0.018, 0.014, 0, 0.002), { height: 0.003, bevel: 0.001 }), P.lamp, 'head');
  },
};
