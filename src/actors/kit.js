import * as THREE from 'three';
import { flip, grid, lathe, map, tube } from './shapes.js';

// Tools for armour and ornament, on top of the plain shapes in shapes.js. A drawing is a list of [x, y] points in metres,
// and a `place(x, y, lift, out)` says where a point of the drawing lies in the world, `lift` metres above the surface.

const PI = Math.PI;
const { clamp } = THREE.MathUtils;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const vec = (p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p));

/** The same dice every time, from 0 to 1. */
export function dice(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- where a drawing goes ----

/** Lays a drawing on a loft like a sticker, with its middle at (angle, k): x goes round the loft, y up along it. `turn` tilts it. */
export function onto(loft, a, k, turn = 0) {
  const angle = ruler((s, out) => loft.base(a + s * PI, k, out)), up = ruler((s, out) => loft.base(a, clamp(k + s * (loft.k1 - loft.k0), loft.k0, loft.k1), out));
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return (x, y, lift, out) => loft.point(a + angle(x * cos - y * sin) * PI, clamp(k + up(x * sin + y * cos) * (loft.k1 - loft.k0), loft.k0, loft.k1), lift, out);
}

// Turns metres along a path into the path's own number, -1 to 1 with 0 in the middle.
function ruler(path, n = 90) {
  const half = (way) => { const far = [0]; path(0, _a); for (let i = 1; i <= n; i++) { path((way * i) / n, _b); far.push(far[i - 1] + _a.distanceTo(_b)); _a.copy(_b); } return far; };
  const right = half(1), left = half(-1);
  return (x) => {
    const far = x < 0 ? left : right, want = Math.abs(x);
    let i = 0;
    while (i < n - 1 && far[i + 1] < want) i++;
    const at = Math.min(1, (i + clamp((want - far[i]) / (far[i + 1] - far[i] || 1), 0, 1)) / n);
    return x < 0 ? -at : at;
  };
}

/** Lays a drawing on a ball or an egg, with its middle where `way` points. y goes toward `up`. */
export function onBall(centre, radii, way, up = [0, 1, 0]) {
  const r = typeof radii === 'number' ? [radii, radii, radii] : radii, n = vec(way).normalize(), ey = vec(up).addScaledVector(n, -vec(up).dot(n)).normalize(), ex = new THREE.Vector3().crossVectors(n, ey), mean = (r[0] + r[1] + r[2]) / 3;
  return (x, y, lift, out) => {
    const far = Math.hypot(x, y), turn = far / mean, s = far > 1e-9 ? Math.sin(turn) / far : 0;
    out.copy(n).multiplyScalar(Math.cos(turn)).addScaledVector(ex, x * s).addScaledVector(ey, y * s);
    _d.set(out.x / r[0], out.y / r[1], out.z / r[2]).normalize();
    return out.set(centre[0] + out.x * r[0], centre[1] + out.y * r[1], centre[2] + out.z * r[2]).addScaledVector(_d, lift);
  };
}

/** Lays a drawing on a flat board at `at` that faces `way`. `bend` curls it backward round its y axis, in turns of a radian per metre. */
export function onFlat(at, way, up = [0, 1, 0], bend = 0) {
  const o = vec(at), n = vec(way).normalize(), ey = vec(up).addScaledVector(n, -vec(up).dot(n)).normalize(), ex = new THREE.Vector3().crossVectors(n, ey);
  return (x, y, lift, out) => {
    if (!bend) return out.copy(o).addScaledVector(ex, x).addScaledVector(ey, y).addScaledVector(n, lift);
    const r = 1 / bend, turn = x * bend;
    return out.copy(o).addScaledVector(ex, Math.sin(turn) * (r + lift)).addScaledVector(ey, y).addScaledVector(n, Math.cos(turn) * (r + lift) - r);
  };
}

/** The same place, moved and turned within the drawing. */
export const shifted = (place, dx, dy, turn = 0, size = 1) => {
  const cos = Math.cos(turn) * size, sin = Math.sin(turn) * size;
  return (x, y, lift, out) => place(dx + x * cos - y * sin, dy + x * sin + y * cos, lift, out);
};

// ---- drawings ----

/** A drawing with its corners rounded off. A corner may bring its own radius as a third number, 0 keeps it sharp. */
export function rounded(points, radius = 0.006, steps = 3) {
  const out = [], n = points.length;
  points.forEach(([x, y, own = radius], i) => {
    const [px, py] = points[(i + n - 1) % n], [qx, qy] = points[(i + 1) % n], a = Math.hypot(px - x, py - y), b = Math.hypot(qx - x, qy - y), cut = Math.min(own, a * 0.48, b * 0.48);
    if (cut < 1e-5) return out.push([x, y]);
    const from = [x + ((px - x) / a) * cut, y + ((py - y) / a) * cut], to = [x + ((qx - x) / b) * cut, y + ((qy - y) / b) * cut];
    for (let s = 0; s <= steps; s++) { const t = s / steps, u = 1 - t; out.push([u * u * from[0] + 2 * u * t * x + t * t * to[0], u * u * from[1] + 2 * u * t * y + t * t * to[1]]); }
  });
  return out;
}

/** A drawing of which the right half is given, from the top to the bottom. */
export const mirrored = (half) => { const other = half.filter(([x]) => Math.abs(x) > 1e-6).map(([x, ...more]) => [-x, ...more]).reverse(); return [...half, ...other]; };

/** A smooth closed curve through a few points. */
export function blob(points, steps = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal');
  return curve.getPoints(points.length * steps).slice(0, -1).map((p) => [p.x, p.y]);
}

export const ellipse = (rx, ry = rx, n = 24) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * PI * 2) * rx, Math.sin((i / n) * PI * 2) * ry]);
export const box = (w, h, r = 0.006) => rounded([[w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]], r);

/** The waxing moon, points up: `r` its outer edge, `bite` how far the inner one is pushed up. */
export function crescent(r, bite = 0.45, open = 0.62, n = 18) {
  const out = [], from = -PI / 2 - PI * open, to = -PI / 2 + PI * open, inner = [];
  for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n; out.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const [x, y] = out[n], q = Math.hypot(x, y - r * bite), end = Math.atan2(y - r * bite, x), start = -PI - end;
  for (let i = 1; i < n; i++) { const a = end + ((start - end) * i) / n; inner.push([Math.cos(a) * q, r * bite + Math.sin(a) * q]); }
  return [...out, ...inner];
}

/** The outline of a gear. */
export function cog(r, teeth, deep = r * 0.2) {
  const out = [];
  for (let i = 0; i < teeth; i++) for (const [t, high] of [[0, 0], [0.18, 1], [0.46, 1], [0.64, 0]]) { const a = ((i + t) / teeth) * PI * 2, q = r - deep * (1 - high); out.push([Math.cos(a) * q, Math.sin(a) * q]); }
  return out;
}

const area = (points) => points.reduce((sum, [x, y], i) => { const [qx, qy] = points[(i + 1) % points.length]; return sum + x * qy - qx * y; }, 0) / 2;

// Points no further than `step` apart, running against the clock. Corners stay where they are.
function dense(points, step) {
  const from = area(points) < 0 ? [...points].reverse() : points, out = [];
  from.forEach(([x, y], i) => { const [qx, qy] = from[(i + 1) % from.length], n = Math.max(1, Math.round(Math.hypot(qx - x, qy - y) / step)); for (let k = 0; k < n; k++) out.push([x + ((qx - x) * k) / n, y + ((qy - y) * k) / n]); });
  return out;
}

// Which way is inward at each point, as long as it takes for both sides of a corner to move in by one metre.
function inward(points) {
  const n = points.length;
  return points.map(([x, y], i) => {
    const [px, py] = points[(i + n - 1) % n], [qx, qy] = points[(i + 1) % n], a = Math.hypot(x - px, y - py) || 1, b = Math.hypot(qx - x, qy - y) || 1;
    const ax = -(y - py) / a, ay = (x - px) / a, bx = -(qy - y) / b, by = (qx - x) / b, mx = ax + bx, my = ay + by, l = Math.hypot(mx, my) || 1, k = 1 / Math.max(0.45, (ax * mx + ay * my) / l);
    return [(mx / l) * k, (my / l) * k];
  });
}

// ---- plates ----

/**
 * A strip of a surface from (x0, y0) to (x1, y1), standing off it by lift[0] at its lower and lift[1] at its upper edge.
 * On a loft, onLoft-like places may count x in radians and y along the loft: see `round`. wrap: it closes on itself.
 */
export const strip = (place, [x0, x1], [y0, y1], [low, high = low] = [0], nu = 8, nv = 2, wrap = false) =>
  grid(nu, nv, (u, v, out) => place(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, low + (high - low) * v, out), wrap);

/** A place that takes the loft's own numbers: x is the angle, y is k. */
export const round = (loft) => (a, k, lift, out) => loft.point(a, k, lift, out);

/** A moulding along a surface from x0 to x1: `profile` lists [y, lift] from its lower to its upper side. */
export const moulding = (place, [x0, x1], profile, nu = 8, wrap = false) =>
  grid(nu, profile.length - 1, (u, v, out) => { const [y, lift] = profile[Math.round(v * (profile.length - 1))]; place(x0 + (x1 - x0) * u, y, lift, out); }, wrap);

/**
 * A plate of armour cut to any drawing and bent over what it lies on. Its rim is bevelled, so it catches the light.
 * spine: the line [[x, y], [x, y]] that its inside is spanned to, for long or bent plates. dome: how much higher its middle is.
 */
export function panel(place, points, { height = 0.01, bevel = 0.004, sink = 0.006, dome = 0, inner = 3, step = 0.012, spine = null } = {}) {
  const rim = dense(points, step), n = rim.length, into = inward(rim), xs = rim.map((p) => p[0]), ys = rim.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, slack = Math.abs(w - h) / 2;
  const line = spine ?? (w > h ? [[cx - slack, cy], [cx + slack, cy]] : [[cx, cy - slack], [cx, cy + slack]]), [[sx, sy], [ex, ey]] = line, long = (ex - sx) ** 2 + (ey - sy) ** 2;
  const home = rim.map(([x, y]) => { const t = long ? clamp(((x - sx) * (ex - sx) + (y - sy) * (ey - sy)) / long, 0, 1) : 0; return [sx + (ex - sx) * t, sy + (ey - sy) * t]; });
  // How far in, how high, and how much of the way to the middle. The ring just inside the bevel keeps the face of the plate flat.
  const rows = [[0, -sink, 0], [0, height - bevel, 0], [bevel, height, 0], [bevel + Math.min(0.006, Math.min(w, h) * 0.12), height, 0]], last = rows[3][0];
  for (let i = 1; i <= inner; i++) rows.push([last, height + dome * (1 - (1 - i / inner) ** 2), i / inner]);
  const at = (i, j) => { const [d, , f] = rows[j], x = rim[i][0] + into[i][0] * d, y = rim[i][1] + into[i][1] * d; return [x + (home[i][0] - x) * f, y + (home[i][1] - y) * f]; };
  const part = grid(n, rows.length - 1, (u, v, out) => { const j = Math.round(v * (rows.length - 1)), [x, y] = at(Math.round(u * n) % n, j); place(x, y, rows[j][1], out); }, true);
  return laid(part, n, (i, j) => at(i, j), x0, y0, w, h);
}

// A pattern lies on a plate as it was drawn, and does not run round it.
function laid(part, n, at, x0, y0, w, h) {
  part.rows.forEach(([start, wide], j) => { for (let i = 0; i <= (wide ? n : 0); i++) { const [x, y] = at(i % n, j); part.uv[(start + i) * 2] = (x - x0) / (w || 1); part.uv[(start + i) * 2 + 1] = (y - y0) / (h || 1); } });
  part.span = [w, h];
  return part;
}

/** A raised border along the rim of a drawing. in: how far inside the rim it begins. */
export function trim(place, points, { width = 0.008, height = 0.014, sink = 0.004, inset = 0, step = 0.012 } = {}) {
  const rim = dense(points, step), n = rim.length, into = inward(rim), rows = [[-0.0012, -sink], [-0.0006, height * 0.7], [width * 0.28, height], [width * 0.72, height], [width, height * 0.45]];
  const part = grid(n, rows.length - 1, (u, v, out) => { const i = Math.round(u * n) % n, [d, lift] = rows[Math.round(v * (rows.length - 1))]; place(rim[i][0] + into[i][0] * (d + inset), rim[i][1] + into[i][1] * (d + inset), lift, out); }, true);
  // Its pattern does run round it.
  const [round] = part.span;
  part.span = [round, width];
  return part;
}

/** A round cord or a bead along an open or closed line of a drawing. */
export function bead(place, points, radius, { closed = false, lift = 0, sides = 5, steps = Math.max(6, points.length * 2) } = {}) {
  return tube(points.map(([x, y]) => place(x, y, lift, _a).toArray()), radius, { sides, steps, closed });
}

/** Domed studs at the given points of a drawing, as one part. */
export function studs(place, points, r = 0.005, high = r * 0.8) {
  return join(points.map(([x, y]) => grid(8, 3, (u, v, out) => { const a = -u * PI * 2, t = v * PI / 2, q = Math.cos(t) * r; return place(x + Math.cos(a) * -q, y + Math.sin(a) * -q, v === 0 ? -0.002 : Math.sin(t) * high, out); }, true)));
}

/** Points along the rim of a drawing, `gap` metres apart and `inset` metres inside it, for studs and stitches. */
export function along(points, gap, inset = 0.006) {
  const rim = dense(points, 0.004), into = inward(rim), n = rim.length, out = [];
  let left = 0;
  const length = rim.reduce((sum, [x, y], i) => sum + Math.hypot(rim[(i + 1) % n][0] - x, rim[(i + 1) % n][1] - y), 0), step = length / Math.max(1, Math.round(length / gap));
  rim.forEach(([x, y], i) => { if (left <= 1e-6) { out.push([x + into[i][0] * inset, y + into[i][1] * inset]); left += step; } const [qx, qy] = rim[(i + 1) % n]; left -= Math.hypot(qx - x, qy - y); });
  return out;
}

/** Several parts as one, for what is all made of the same. */
export function join(parts) {
  const out = { pos: [], idx: [], uv: [], twin: [], span: parts[0].span, flat: parts[0].flat };
  for (const { pos, idx, uv, twin } of parts) {
    const base = out.pos.length / 3;
    for (const v of pos) out.pos.push(v);
    for (const i of idx) out.idx.push(base + i);
    for (const v of uv ?? new Array((pos.length / 3) * 2).fill(0)) out.uv.push(v);
    for (const i of twin ?? []) out.twin.push(base + i);
  }
  return out;
}

// ---- solid things ----

/**
 * A drawing cut out of a board, `depth` thick, with bevelled edges. It lies in the xy plane round z = 0 and faces +z.
 * Corners sharper than about 35 degrees stay crisp. holes: more drawings, cut out of it.
 */
export function prism(points, depth, { bevel = 0.003, holes = [], step = 1 } = {}) {
  const pos = [], idx = [], uv = [], loops = [dense(points, step), ...holes.map((h) => dense(h, step).reverse())], z = depth / 2, caps = [];
  const put = (x, y, at, s, t) => { pos.push(x, y, at); uv.push(s, t); return pos.length / 3 - 1; };
  const xs = loops[0].map((p) => p[0]), ys = loops[0].map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1, flat = (x, y) => [(x - x0) / w, (y - y0) / h];
  for (const loop of loops) {
    const n = loop.length, into = inward(loop), rows = [[bevel, z], [0, z - bevel], [0, bevel - z], [bevel, -z]], columns = [];
    loop.forEach(([x, y], i) => {
      const [px, py] = loop[(i + n - 1) % n], [qx, qy] = loop[(i + 1) % n], bend = Math.abs(Math.atan2((x - px) * (qy - y) - (y - py) * (qx - x), (x - px) * (qx - x) + (y - py) * (qy - y)));
      const column = () => rows.map(([d, at]) => { const cx = x + into[i][0] * d, cy = y + into[i][1] * d; return put(cx, cy, at, ...flat(cx, cy)); }), first = column();
      columns.push([first, bend > 0.6 ? column() : first]);
    });
    columns.forEach(([, a], i) => { const [b] = columns[(i + 1) % n]; for (let r = 0; r < 3; r++) idx.push(a[r], a[r + 1], b[r], b[r], a[r + 1], b[r + 1]); });
    caps.push(loop.map(([x, y], i) => new THREE.Vector2(x + into[i][0] * bevel, y + into[i][1] * bevel)));
  }
  const all = caps.flat(), faces = THREE.ShapeUtils.triangulateShape(caps[0], caps.slice(1));
  for (const way of [1, -1]) { const base = pos.length / 3; for (const p of all) put(p.x, p.y, way * z, ...flat(p.x, p.y)); for (const [a, b, c] of faces) idx.push(base + a, base + (way > 0 ? b : c), base + (way > 0 ? c : b)); }
  return { pos, idx, uv, span: [w, h], twin: [] };
}

/** A box with bevelled edges, `size` metres each way. taper: how much narrower its top is, across and deep. */
export function brick([w, h, d], { bevel = 0.004, taper = [1, 1] } = {}) {
  const part = prism([[w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]], h, { bevel });
  return map(part, (v) => { const t = v.z / h + 0.5; v.set(v.x * (1 + (taper[0] - 1) * t), v.z, -v.y * (1 + (taper[1] - 1) * t)); });
}

/** Turns a part so that its own +z looks along `way` with its +y toward `up`, and puts it at `at`. */
export function face(part, at, way, up = [0, 1, 0]) {
  const z = vec(way).normalize(), y = vec(up).addScaledVector(z, -vec(up).dot(z)).normalize(), m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).setPosition(...at);
  return map(part, (v) => v.applyMatrix4(m));
}

/** Turns a part that stands along +y so that it points along `way` from `at`. */
export function stand(part, at, way) {
  const q = new THREE.Quaternion().setFromUnitVectors(_c.set(0, 1, 0), vec(way).normalize()), o = vec(at);
  return map(part, (v) => v.applyQuaternion(q).add(o));
}

/** Fewer sides than round, with flat faces. Rings of [radius, y] as for a lathe. */
export function cut(profile, sides = 6, turn = 0) {
  const part = map(grid(sides, profile.length - 1, (u, v, out) => { const [r, y] = profile[Math.round(v * (profile.length - 1))], a = u * PI * 2 + turn; return out.set(Math.sin(a) * r, y, -Math.cos(a) * r); }, true), () => {});
  part.flat = true;
  return part;
}

/** A crystal from `at` along `way`: a prism with a point, flat on every side. */
export const crystal = (at, way, length, r, { sides = 6, turn = 0, foot = 0.75 } = {}) => stand(cut([[r * foot, 0], [r, length * 0.28], [r * 0.86, length * 0.72], [0.0004, length]], sides, turn), at, way);

/** A cut stone that looks along `way`, in a setting of its own size. */
export const gem = (at, way, r, { sides = 8, high = r * 0.55 } = {}) => stand(cut([[r * 0.96, -high * 0.3], [r, 0], [r * 0.72, high * 0.62], [r * 0.45, high * 0.8], [0.0004, high * 0.82]], sides, 0.2), at, way);

/** A chunk of rock: a ball with slices cut off it at random. size: half its extent each way. */
export function rock([rx, ry, rz], seed, { cuts = 11, rough = 0.05, nu = 18, nv = 12, depth = 0.72 } = {}) {
  const roll = dice(seed), planes = Array.from({ length: cuts }, () => { const y = roll() * 2 - 1, a = roll() * PI * 2, q = Math.sqrt(1 - y * y); return [new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q), depth + (1 - depth) * roll() * 0.8]; }), waves = Array.from({ length: 4 }, () => [roll() * 5 + 2, roll() * 5 + 2, roll() * 5 + 2, roll() * 6]);
  return grid(nu, nv, (u, v, out) => {
    const a = u * PI * 2, b = v * PI - PI / 2;
    out.set(Math.cos(b) * Math.sin(a), Math.sin(b), -Math.cos(b) * Math.cos(a));
    for (const [n, d] of planes) { const over = out.dot(n) - d; if (over > 0) out.addScaledVector(n, -over); }
    const bump = 1 + rough * waves.reduce((sum, [x, y, z, o]) => sum + Math.sin(out.x * x + out.y * y + out.z * z + o), 0) / 2;
    return out.set(out.x * rx * bump, out.y * ry * bump, out.z * rz * bump);
  }, true);
}

/** A horn, a claw or a spike through `points`, `r` thick at its root. ridges: how many rings it has grown. flatten: how much thinner it is one way. */
export function horn(points, r, { ridges = 0, sides = 9, steps = 18, flatten = 0.9, tip = 0.002, power = 0.75, up = null } = {}) {
  return tube(points.map((p) => (p.isVector3 ? p.toArray() : p)), (t) => { const q = ((r - tip) * (1 - t) ** power + tip) * (1 + 0.075 * (1 - t) * (ridges ? Math.sin(t * ridges * PI * 2) : 0)); return [q, q * flatten]; }, { sides, steps, up, caps: false });
}

/** A feather from `at`: `way` is where it points, `out` the way its flat side faces. bend: how far the tip curls to that side. */
export function feather(at, way, out, length, width, { bend = 0.1, thick = 0.0035, sides = 6, steps = 7, blunt = 0.35 } = {}) {
  const o = vec(at), w = vec(way).normalize(), f = vec(out).addScaledVector(w, -vec(out).dot(w)).normalize(), pts = [0, 0.33, 0.67, 1].map((t) => o.clone().addScaledVector(w, length * t).addScaledVector(f, length * bend * t * t).toArray());
  const part = tube(pts, (t) => { const q = width * 0.5 * Math.min(1, 0.32 + t * 3.2) * Math.sqrt(Math.max(0.0008, 1 - Math.max(0, (t - blunt) / (1 - blunt)) ** 2.4)); return [thick * (1 - 0.6 * t), q]; }, { sides, steps, up: f, caps: false });
  // Its barbs grow from the middle to both sides on each face.
  for (let i = 0; i < part.uv.length; i += 2) part.uv[i] = Math.abs(((part.uv[i] * 2 + 0.5) % 1) - 0.5) * 2;
  return part;
}

/** A lock of fur from `at` along `way`, curling toward `curl`. */
export function lock(at, way, length, r, curl = [0, 0, 0], { sides = 5, steps = 5, flatten = 0.6 } = {}) {
  const o = vec(at), w = vec(way).normalize(), c = vec(curl);
  return tube([0, 0.4, 0.75, 1].map((t) => o.clone().addScaledVector(w, length * t).addScaledVector(c, length * t * t).toArray()), (t) => { const q = r * Math.sqrt(Math.max(0.0015, 1 - t ** 1.7)) * (0.72 + 0.6 * t * (1 - t)); return [q, q * flatten]; }, { sides, steps, caps: false });
}

/** A spiral of wire on a drawing's place: `turns` windings that open to the radius `r`. hand: 1 or -1. */
export function curl(place, x, y, r, { turns = 1.6, hand = 1, from = 0, radius = 0.0028, lift = 0.001, steps = 22 } = {}) {
  const pts = Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps, a = from + hand * t * turns * PI * 2, q = r * (0.08 + 0.92 * t ** 0.8); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
  return tube(pts.map(([s, t]) => place(s, t, lift, _a).toArray()), (t) => { const q = radius * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.2) * PI / 2)); return [q, q]; }, { sides: 5, steps: steps * 2 });
}

/** A hoop round the y axis with a rectangular, bevelled section. */
export const hoop = (outer, inner, high, seg = 28, bevel = Math.min(0.0025, high * 0.25, (outer - inner) * 0.25)) => {
  const y = high / 2;
  return lathe([[inner, -y + bevel], [inner + bevel, -y], [outer - bevel, -y], [outer, -y + bevel], [outer, y - bevel], [outer - bevel, y], [inner + bevel, y], [inner, y - bevel], [inner, -y + bevel]], seg);
};

/** A dome over the y axis, `high` tall. */
export const dome = (r, high, seg = 20, rings = 6) => lathe(Array.from({ length: rings + 1 }, (_, i) => { const a = (i / rings) * PI / 2; return [Math.max(0.0002, Math.cos(a) * r), Math.sin(a) * high]; }), seg);

/** Cloth with a front and a back: `at(u, v, out)` is its middle, u across and v down. The outer side is where u turns to v by the right hand. */
export function sheet(nu, nv, at, thick = 0.005) {
  const n = new THREE.Vector3(), side = (way) => grid(nu, nv, (u, v, out) => {
    const e = 1e-3, u0 = Math.max(0, u - e), u1 = Math.min(1, u + e), v0 = Math.max(0, v - e), v1 = Math.min(1, v + e);
    at(u1, v, _a); at(u0, v, _b); _a.sub(_b); at(u, v1, _c); at(u, v0, _b); _c.sub(_b);
    n.crossVectors(_a, _c).normalize();
    at(u, v, out);
    return out.addScaledVector(n, (way * thick) / 2);
  });
  return { front: side(-1), back: flip(side(1)) };
}
