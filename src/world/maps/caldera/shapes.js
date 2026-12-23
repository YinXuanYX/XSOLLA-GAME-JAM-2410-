import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { block, loft } from '../../shapes.js';
import { rng, noise3, fbm3, ridged3, worley3, clamp, lerp, smoothstep } from '../../../core/noise.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const move = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => g.applyMatrix4(new THREE.Matrix4().compose(
  V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? V(...s) : V(s, s, s)));

// Everything built is drawn twice over: once in full, and once `plainly` out of boxes and coarse rings.
// The plain one is what the player bumps into and what phones draw.
let plain = false;
export function plainly(build) {
  plain = true;
  try { return build(); } finally { plain = false; }
}

const bare = (g) => {
  const out = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(out.attributes)) if (name !== 'position' && name !== 'normal') out.deleteAttribute(name);
  return out;
};
export const pack = (parts) => mergeGeometries(parts.map(bare));
const cut = (g) => { const out = g.index ? g.toNonIndexed() : g; out.computeVertexNormals(); return out; };
const slab = (w, h, d, bevel, wear, seed) => (plain ? new THREE.BoxGeometry(w, h, d) : cut(block(w, h, d, bevel, wear, seed)));
const torus = (R, r, sides, segs) => (plain ? new THREE.TorusGeometry(R, r, 4, Math.max(8, segs >> 1)) : new THREE.TorusGeometry(R, r, sides, segs));
const tubeOf = (a, b, h, sides) => new THREE.CylinderGeometry(a, b, h, plain ? Math.min(6, sides) : sides);

// Snaps corners to a grid and drops what collapses. Good for rock, which has no straight edges to lose.
export function coarsen(source, spacing) {
  const was = source.attributes.uv;
  const p = source.attributes.position, idx = source.index, n = idx ? idx.count : p.count, cells = new Map(), at = new Int32Array(p.count), sum = [], warm = [];
  const key = (v) => Math.round(v / spacing) + 4096;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (key(x) * 8192 + key(y)) * 8192 + key(z);
    let c = cells.get(k);
    if (c === undefined) { cells.set(k, c = sum.length / 4); sum.push(0, 0, 0, 0); if (was) warm.push(0, 0); }
    at[i] = c;
    sum[c * 4] += x; sum[c * 4 + 1] += y; sum[c * 4 + 2] += z; sum[c * 4 + 3]++;
    if (was) { warm[c * 2] += was.getX(i); warm[c * 2 + 1] += was.getY(i); }
  }
  const position = new Float32Array((sum.length / 4) * 3), index = [], seen = new Set();
  for (let c = 0; c < sum.length / 4; c++) for (let k = 0; k < 3; k++) position[c * 3 + k] = sum[c * 4 + k] / sum[c * 4 + 3];
  for (let i = 0; i < n; i += 3) {
    const a = at[idx ? idx.getX(i) : i], b = at[idx ? idx.getX(i + 1) : i + 1], c = at[idx ? idx.getX(i + 2) : i + 2];
    if (a === b || b === c || a === c) continue;
    const k = [a, b, c].sort((p, q) => p - q).join();
    if (seen.has(k)) continue;
    seen.add(k);
    index.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  if (was) g.setAttribute('uv', new THREE.Float32BufferAttribute(warm.map((v, i) => v / sum[(i >> 1) * 4 + 3]), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Metres along each face, so courses of stone line up however a piece is turned.
export function faceUV(source) {
  const g = source.index ? source.toNonIndexed() : source, p = g.attributes.position, uv = new Float32Array(p.count * 2);
  const a = V(), b = V(), c = V(), n = V();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.subVectors(b, a).cross(c.sub(a));
    const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
    for (let k = 0; k < 3; k++) {
      const j = i + k;
      const [u, v] = y > x && y > z ? [p.getX(j), p.getZ(j)] : x > z ? [p.getZ(j), p.getY(j)] : [p.getX(j), p.getY(j)];
      uv[j * 2] = u; uv[j * 2 + 1] = v;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// Slots of furnace light are marked by a texture position no wall could have.
const lit = (g) => {
  const out = bare(g), n = out.attributes.position.count;
  out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(9999), 2));
  return out;
};
const stone = (parts, glow = []) => {
  const g = faceUV(pack(parts));
  return glow.length ? mergeGeometries([g, ...glow.map(lit)]) : g;
};
const iron = (parts) => pack(parts);
const box = (w, h, d, x, y, z, ry = 0) => move(new THREE.BoxGeometry(w, h, d), x, y, z, 0, ry, 0);

// One tower of broken rock: a many-sided block that steps in at every bed, with joints and rubble edges.
// Local y = 0 is where its body starts to narrow.
function finger({ seed, radius, height, below, segs = 46, tiers = 6, taper = 0.8, tip = 0.3, lean = 0, dir = 0, crown = 0.12, fine = 4.2 }) {
  const o = seed * 11.3, r = rng(seed * 131), out = [], sides = r.int(5, 7), turn = r() * TAU;
  const cuts = Array.from({ length: sides }, (_, i) => ({ a: turn + ((i + r.range(-0.28, 0.28)) / sides) * TAU, d: r.range(0.72, 1.02) }));
  const levels = [-below, ...Array.from({ length: tiers }, (_, i) => height * Math.pow((i + r.range(0.55, 1)) / tiers, 1.05)).sort((p, q) => p - q)];
  levels[tiers] = height;
  let shift = [0, 0], jut = cuts.map(() => 0), grow = 1.24;
  const ring = (y, size, loose) => {
    const up = clamp(y / height, 0, 1), bend = lean * height * up ** 1.5;
    out.push(Array.from({ length: segs }, (_, i) => {
      const a = (i / segs) * TAU, cx = Math.cos(a), cz = -Math.sin(a);
      let d = 1.16;
      cuts.forEach((c, k) => { const f = Math.cos(a - c.a); if (f > 0.05) d = Math.min(d, (c.d + jut[k]) / f); });
      const q = radius * size;
      const crag = ridged3(cx * q * 0.075 + o, y * 0.030, cz * q * 0.075 + 7, 3) - 0.44;
      const [d1, d2] = worley3(cx * q * 0.15 + o, y * 0.075, cz * q * 0.15);
      const joint = clamp((d2 - d1) * 3.2, 0, 1), id = noise3(Math.round(cx * q * 0.2) * 3.1 + o, Math.round(y * 0.11) * 2.7, Math.round(cz * q * 0.2) * 3.3);
      const w = q * d * (1 + crag * 0.34) + (joint - 0.8) * radius * 0.15 + id * radius * 0.13 + (Math.abs(noise3(cx * q * 0.42, y * 0.05 + o, cz * q * 0.42)) - 0.25) * 1.5;
      const rise = height * crown * up ** 3 * noise3(cx * 2.6 + o, 3.1, cz * 2.6) * 1.8 + loose * id * 1.6;
      return [cx * w + shift[0] + Math.cos(dir) * bend, y + rise, cz * w + shift[1] + Math.sin(dir) * bend];
    }));
  };
  for (let t = 0; t <= tiers; t++) {
    const from = levels[t], to = t < tiers ? levels[t + 1] : null;
    if (to === null) break;
    const end = lerp(1, tip, Math.pow(clamp((to + from) / 2 / height, 0, 1), taper)), steps = Math.max(2, Math.round((to - from) / fine));
    for (let k = 0; k < steps; k++) ring(lerp(from + 0.5, to - 0.8, k / (steps - 1)), lerp(grow * 1.03, grow * 0.965, k / (steps - 1)), 0);
    if (t < tiers - 1) {
      shift = [shift[0] + r.range(-0.06, 0.06) * radius, shift[1] + r.range(-0.06, 0.06) * radius];
      jut = jut.map(() => r.range(-0.14, 0.12));
      grow = Math.min(grow * 0.97, end * r.range(0.9, 1.06));
    }
  }
  const mean = (row) => row.reduce((m, p) => [m[0] + p[0] / segs, m[1] + p[1] / segs, m[2] + p[2] / segs], [0, 0, 0]);
  const last = out.at(-1), top = mean(last);
  for (const f of [0.82, 0.45]) out.push(last.map((p) => [lerp(top[0], p[0], f), lerp(top[1], p[1], f) + 0.5 + noise3(p[0] * 0.3, o, p[2] * 0.3) * radius * 0.10, lerp(top[2], p[2], f)]));
  return loft(out, { capStart: mean(out[0]), capEnd: [top[0], top[1] + 0.9, top[2]] });
}

// A main finger with smaller ones crowding its foot.
export function spires({ seed = 1, radius = 16, height = 90, below = 60, satellites = 4, taper = 0.8, tip = 0.3, lean = 0.04, spread = 1, segs = 66, tiers = 6 }) {
  const r = rng(seed * 71), parts = [finger({ seed, radius, height, below, segs, tiers, taper, tip, lean, fine: 3.2, dir: r() * TAU })], turn = r() * TAU;
  for (let i = 0; i < satellites; i++) {
    const a = turn + (i / satellites) * TAU + r.range(-0.4, 0.4), k = r.range(0.28, 0.6), h = height * r.range(0.16, 0.62), d = radius * r.range(0.8, 1.15) * spread;
    parts.push(move(finger({ seed: seed * 7 + i, radius: radius * k, height: h, below, segs: 32, tiers: 3, fine: 5, taper: r.range(0.7, 1.1), tip: r.range(0.3, 0.55), lean: r.range(0, 0.07), dir: a }), Math.cos(a) * d, 0, Math.sin(a) * d));
  }
  return pack(parts);
}

// Plates of old crust shoved up on end and frozen where they stuck.
export function slabs({ seed = 1, count = 7, size = 9, spread = 9, tilt = 0.55, below = 12 }) {
  const r = rng(seed * 43), parts = [];
  for (let i = 0; i < count; i++) {
    const n = r.int(6, 9), q = size * (i ? r.range(0.35, 0.8) : 1), thick = q * r.range(0.22, 0.34), turn = r() * TAU, segs = n * 5;
    const reach = Array.from({ length: n }, () => r.range(0.72, 1.12));
    const outline = Array.from({ length: segs }, (_, k) => {
      const t = (k / segs) * n, j = Math.floor(t), f = t - j, a0 = (j / n) * TAU, a1 = ((j + 1) / n) * TAU;
      return [lerp(Math.cos(a0) * reach[j], Math.cos(a1) * reach[(j + 1) % n], f) * q, lerp(Math.sin(a0) * reach[j], Math.sin(a1) * reach[(j + 1) % n], f) * q];
    });
    const layer = (y, inset, rough) => outline.map(([x, z], k) => {
      const w = 1 - inset + noise3(x * 0.4 + seed, y * 0.9, z * 0.4 + i) * rough;
      return [x * w, y + noise3(x * 0.22 + i, 5, z * 0.22) * thick * 0.35, -z * w];
    });
    const rows = [layer(-thick, 0.16, 0.1), layer(-thick * 0.7, 0.03, 0.12), layer(-thick * 0.38, 0.05, 0.12), layer(-thick * 0.32, -0.02, 0.1), layer(-0.3, 0, 0.08), layer(0, 0.05, 0.05)];
    for (const f of [0.7, 0.38]) rows.push(layer(0, 1 - f, 0.03));
    const g = loft(rows, { capStart: [0, -thick, 0], capEnd: [0, 0, 0] }), a = r() * TAU, d = i ? r.range(0.35, 1) * spread : 0, lean = i ? r.range(0.15, 1) * tilt : tilt * 0.5;
    parts.push(move(g, Math.cos(a) * d, i ? r.range(-0.2, 0.55) * thick + Math.sin(lean) * q * 0.45 : thick * 0.8, Math.sin(a) * d, Math.sin(turn) * lean, turn, Math.cos(turn) * lean));
  }
  parts.push(finger({ seed: seed + 60, radius: size * 0.8, height: 2, below, segs: 24, tiers: 2, tip: 0.8 }));
  return pack(parts);
}

// Blocks fallen from above, thick at the middle and thin at the edge.
export function scree({ seed = 1, count = 46, radius = 16, size = 2.6 }) {
  const r = rng(seed * 59), parts = [];
  for (let i = 0; i < count; i++) {
    const a = r() * TAU, d = radius * Math.sqrt(r()), s = size * r.range(0.25, 1) * (1.1 - (d / radius) * 0.6);
    parts.push(move(slab(s * r.range(0.8, 1.5), s * r.range(0.6, 1), s * r.range(0.8, 1.3), s * 0.16, s * 0.22, r() * 99), Math.cos(a) * d, s * 0.22, Math.sin(a) * d, r.range(-0.6, 0.6), r() * TAU, r.range(-0.6, 0.6)));
  }
  return pack(parts);
}

// Broad table rock with a level top at y = 0 and cliffs of jointed columns. Points are spread evenly
// along the rim, so a long ridge is as crisp at its ends as in the middle.
export function mesa({ seed = 1, radius = 60, depth = 90, step = 4.2, rows = 26, squash = 0.7, flare = 0.4, columns: slim = 7, ragged = 1 }) {
  const o = seed * 5.9, out = [], rim = [];
  const lobes = (a) => radius * (1 + 0.30 * fbm3(Math.cos(a) * 1.3 + o, 1, Math.sin(a) * 1.3, 3) * 1.6);
  const fine = Array.from({ length: 721 }, (_, i) => { const a = (i / 720) * TAU, r = lobes(a); return [Math.cos(a) * r, -Math.sin(a) * r * squash]; });
  const run = [0];
  for (let i = 1; i <= 720; i++) run.push(run[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const segs = Math.round(run[720] / step);
  for (let i = 0, j = 0; i < segs; i++) {
    const want = (i / segs) * run[720];
    while (run[j + 1] < want) j++;
    const f = (want - run[j]) / (run[j + 1] - run[j] || 1), a = fine[j], b = fine[j + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    rim.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f), -(b[1] - a[1]) / l, (b[0] - a[0]) / l]);
  }
  // Outward is whichever side points away from the middle.
  for (const p of rim) if (p[0] * p[2] + p[1] * p[3] < 0) { p[2] *= -1; p[3] *= -1; }
  for (let k = 0; k <= rows; k++) {
    const t = k / rows, y = -depth * (1 - t), down = 1 - t;
    out.push(rim.map(([x, z, nx, nz]) => {
      const bay = ridged3(x * 0.016 + o, 2, z * 0.016, 3) - 0.46;
      const col = worley3(x / slim + o, 0.5 + Math.floor(y / 19 + bay * 3) * 1.7, z / slim), joint = clamp((col[1] - col[0]) * 2.6, 0, 1);
      const stand = noise3(Math.round(x / slim) * 1.9 + o, Math.floor(y / 14 + bay * 4) * 2.3, Math.round(z / slim) * 2.1);
      const crag = ridged3(x * 0.045 + o, y * 0.04, z * 0.045, 3) - 0.44, bed = Math.floor(down * 4.4 + bay * 1.8) / 4.4;
      const push = depth * flare * (bed * 0.62 + down * down * 0.5) + (bay * 24 + crag * 9 * ragged) * smoothstep(0, 0.1, down) + (joint - 0.9) * 2.6 + stand * 2.4 * ragged;
      const chip = t > 0.93 ? -Math.max(0, stand + 0.2) * 5 * ragged : 0;
      return [x + nx * push, y + chip + (t > 0.93 ? crag * 3 * ragged : 0), z + nz * push];
    }));
  }
  const lip = out.at(-1);
  for (const [f, y] of [[0.965, 0.4], [0.86, 0.9], [0.6, 0.6], [0.3, 0.9]]) out.push(lip.map((p) => [p[0] * f, y + (noise3(p[0] * 0.07 * f + o, 3, p[2] * 0.07 * f) * 2.4 + noise3(p[0] * 0.3 * f, o, p[2] * 0.3 * f) * 0.5) * ragged, p[2] * f]));
  return loft(out, { capStart: [0, -depth, 0], capEnd: [0, 0.9, 0] });
}

// Basalt columns with stepped, broken heads. `step` is how tall one broken shelf is.
export function columns({ seed = 1, radius = 16, height = 60, below = 60, cell = 4.2, dome = 0.6, step = 7, lean = 0, hollow = 0 }) {
  const r = rng(seed * 37), parts = [], rows = Math.ceil(radius / (cell * 0.866)) + 1;
  for (let j = -rows; j <= rows; j++) for (let i = -rows; i <= rows; i++) {
    const x = (i + (j & 1) * 0.5) * cell + r.range(-0.12, 0.12) * cell, z = j * cell * 0.866 + r.range(-0.12, 0.12) * cell;
    const edge = Math.hypot(x, z) / (radius * (1 + 0.5 * noise3(x * 0.05 + seed, z * 0.05, 2)));
    if (edge > 1 || edge < hollow) continue;
    const raw = height * (1 - dome * edge ** 1.5) * (0.9 + 0.42 * noise3(x * 0.09 + seed, 7, z * 0.09));
    const h = Math.round(raw / step) * step + r.range(-0.8, 0.8), c = cell * r.range(0.55, 0.585);
    const hex = (y, s) => Array.from({ length: 6 }, (_, k) => {
      const a = ((k + 0.5) / 6) * TAU, slide = lean * Math.max(0, y) ** 1.4 / height ** 0.4;
      return [x + Math.cos(a) * c * s + slide, y, z - Math.sin(a) * c * s];
    });
    const tilt = r.range(-0.7, 0.7), top = hex(h, 0.88).map((p, k) => [p[0], p[1] + Math.cos((k / 6) * TAU + seed) * tilt, p[2]]);
    const mid = lean ? [hex(h * 0.45, 1)] : [];
    parts.push(loft([hex(-below, 1.05), ...mid, hex(h - 0.4, 1), top], { capStart: [x, -below - 1, z], capEnd: [top[0][0] - Math.cos(0.5 / 6 * TAU) * c * 0.88, h, z] }));
  }
  return pack(parts.map(cut));
}

// A chain link lying in the XY plane, long side on X.
function link(length = 14, width = 8.6, wire = 1.05, turns = 26, sides = 8) {
  const half = length / 2 - width / 2, R = width / 2 - wire, rows = [];
  for (let k = 0; k < turns; k++) {
    const a = (k / turns) * TAU, c = Math.cos(a), s = Math.sin(a);
    const cx = clamp(c * 3, -1, 1) * half + c * R, cy = s * R, fat = wire * (1 + 0.1 * Math.abs(s));
    const nl = Math.hypot(c * 1.0, s) || 1, nx = c / nl, ny = s / nl;
    rows.push(Array.from({ length: sides }, (_, i) => {
      const b = (i / sides) * TAU + Math.PI / sides, cb = Math.cos(b), sb = Math.sin(b);
      const k4 = 1 / Math.max(Math.abs(cb), Math.abs(sb), 0.78);
      return [cx + nx * cb * fat * k4 * 0.86, cy + ny * cb * fat * k4 * 0.86, sb * fat * k4 * 0.86];
    }));
  }
  rows.push(rows[0]);
  return loft(rows.reverse());
}

// Links threaded along a curve, every second one turned a quarter.
export function chainAlong(points, { length = 14, width = 8.6, wire = 1.05, roll = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p))), total = curve.getLength(), pitch = length - wire * 3.7;
  const n = Math.max(1, Math.round(total / pitch)), parts = [], base = plain ? link(length, width, wire, 10, 4) : link(length, width, wire), x = V(), y = V(), z = V();
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, at = curve.getPointAt(t);
    curve.getTangentAt(t, x);
    y.set(0, 1, 0);
    if (Math.abs(x.y) > 0.9) y.set(0, 0, 1);
    z.crossVectors(x, y).normalize();
    y.crossVectors(z, x);
    const m = new THREE.Matrix4().makeBasis(x, y, z).multiply(new THREE.Matrix4().makeRotationX((i % 2) * Math.PI / 2 + roll + Math.sin(i * 2.3) * 0.12)).setPosition(at);
    parts.push(base.clone().applyMatrix4(m));
  }
  return pack(parts);
}

const sag = (span, drop, lift = 0, n = 12) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n;
  return [(t - 0.5) * span, -drop * (1 - (2 * t - 1) ** 2) + lift * t, Math.sin(t * Math.PI) * span * 0.02];
});
export const chainSpan = ({ span = 88, drop = 13, lift = 0 }) => chainAlong(sag(span, drop, lift));
export const chainHang = ({ height = 60, sway = 4 }) => chainAlong(Array.from({ length: 9 }, (_, i) => [Math.sin(i * 0.6) * sway * (i / 8), -height * (i / 8), Math.sin(i * 0.4) * sway * 0.4 * (i / 8)]));

const strap = (w, d, h, y, out = 0.55) => {
  const parts = [move(slab(w + out * 2, h, d + out * 2, 0.2), 0, y, 0)];
  if (plain) return parts;
  for (const s of [-1, 1]) for (let k = -1.5; k <= 1.5; k++) {
    parts.push(move(tubeOf(0.42, 0.52, 0.5, 7), k * w * 0.27, y, s * (d / 2 + out + 0.2), Math.PI / 2));
    parts.push(move(tubeOf(0.42, 0.52, 0.5, 7), s * (w / 2 + out + 0.2), y, k * d * 0.27, 0, 0, Math.PI / 2));
  }
  return parts;
};

// Stack of worn courses. `broken` leaves the head unfinished.
function shaft({ seed, w, d, from, to, course = 6.6, batter = 0.0012, wear = 0.26, broken = 0 }) {
  const r = rng(seed * 13), parts = [];
  if (plain) return [move(new THREE.BoxGeometry(w * (1 + (to - from) * batter * 0.5), to - from, d * (1 + (to - from) * batter * 0.5), 1, Math.ceil((to - from) / 16), 1), 0, (from + to) / 2, 0)];
  for (let y = from, k = 0; y < to; k++) {
    const h = course * r.range(0.86, 1.14), grow = 1 + (to - y) * batter;
    parts.push(move(slab(w * grow - r() * 0.16, h - 0.05, d * grow - r() * 0.16, 0.22, wear, r() * 99), r.range(-0.07, 0.07), y + h / 2, r.range(-0.07, 0.07), 0, r.range(-0.006, 0.006), 0));
    y += h;
  }
  for (let i = 0; i < broken; i++) {
    const s = r.range(0.25, 0.5);
    parts.push(move(slab(w * s, course * r.range(0.8, 2.4), d * s, 0.4, wear * 1.6, r() * 99), r.range(-0.28, 0.28) * w, to + course * 0.5, r.range(-0.28, 0.28) * d, r.range(-0.14, 0.14), r(), r.range(-0.14, 0.14)));
  }
  return parts;
}

// Stairs for people, bolted to a wall for giants. They climb along X at the face z = 0.
function stairs(x0, y0, x1, y1, wide = 2.3) {
  if (plain) return [move(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), 0.8, wide), (x0 + x1) / 2, (y0 + y1) / 2, wide / 2, 0, 0, Math.atan2(y1 - y0, x1 - x0))];
  const n = Math.round(Math.abs(y1 - y0) / 0.46), parts = [];
  for (let i = 0; i < n; i++) parts.push(box(Math.abs(x1 - x0) / n + 0.25, 0.55, wide, lerp(x0, x1, (i + 0.5) / n), lerp(y0, y1, (i + 0.5) / n), wide / 2));
  return parts;
}
const door = (x, y, z, w = 2.4, h = 4.2) => ({
  frame: [box(w + 1.3, 0.7, 1.1, x, y + h + 0.3, z), box(0.65, h, 0.9, x - w / 2 - 0.3, y + h / 2, z), box(0.65, h, 0.9, x + w / 2 + 0.3, y + h / 2, z), box(w + 2.2, 0.35, 2.6, x, y - 0.15, z + 0.9)],
  glow: [box(w, h, 0.3, x, y + h / 2, z + 0.04)],
});

// Free-standing pier of the chain hall: corner shafts with sunk faces between them, bands of iron, a
// corbelled head, and the stairs and doors of whoever kept the place. Local y = 0 is the line's height.
export function pillar({ seed = 1, w = 17, below = 70, height = 74, broken = 3 }) {
  const r = rng(seed * 3 + 1), q = w * 0.3, e = (w - q) / 2, stones = shaft({ seed, w: w * 0.86, d: w * 0.86, from: -below, to: height - 2, broken }), glow = [], metal = [];
  for (const [i, [sx, sz]] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].entries()) {
    const top = broken && i === seed % 4 ? height * r.range(0.45, 0.8) : height - r() * 3;
    stones.push(...shaft({ seed: seed + i * 5, w: q, d: q, from: -below, to: top, course: 5.2 }).map((g) => move(g, sx * e, 0, sz * e)));
  }
  for (const [y, k, h] of [[-below + 38, 1.36, 9], [-below + 45.5, 1.22, 6], [-below + 50, 1.12, 3.4]]) for (const [bx, bz, bw, bd] of [[0, 1, 1, 0.34], [0, -1, 1, 0.34], [1, 0, 0.34, 0.5], [-1, 0, 0.34, 0.5]]) {
    stones.push(move(slab(w * k * bw, h, w * k * bd, 0.4, 0.3, y + bx + bz), bx * w * k * 0.34, y, bz * w * k * 0.34));
  }
  if (broken < 4) for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    stones.push(move(slab(w * (1.08 + k * 0.09), 2.2, w * 0.3, 0.3, 0.2, k + s), 0, height - 9 + k * 2.3, s * w * (0.40 + k * 0.045)));
    stones.push(move(slab(w * 0.3, 2.2, w * (0.5 + k * 0.09), 0.3, 0.2, k + s + 9), s * w * (0.40 + k * 0.045), height - 9 + k * 2.3, 0));
  }
  // Tall blind arch in each face, with slots of light.
  for (let f = 0; f < 4; f++) {
    const turn = (parts) => parts.map((g) => g.rotateY(f * Math.PI / 2)), z = w * 0.43;
    for (const y of [-16, 16, 46]) if (y < height - 18) {
      if (!plain) stones.push(...turn([box(w * 0.4, 0.9, 1.5, 0, y + 15.4, z + 0.3), ...Array.from({ length: 7 }, (_, k) => { const a = ((k + 0.5) / 7) * Math.PI; return move(slab(1.5, 2.5, 1.3, 0.16, 0.1, k), Math.cos(a) * w * 0.17, y + 11 + Math.sin(a) * w * 0.17, z + 0.25, 0, 0, a); })]));
      if (r() < 0.62) glow.push(...turn([box(0.9, 4.2, 0.5, 0, y + 7.5, z + 0.05)]));
      if (r() < 0.4) glow.push(...turn([box(0.7, 2.4, 0.5, -1.8, y + 6.6, z + 0.05), box(0.7, 2.4, 0.5, 1.8, y + 6.6, z + 0.05)]));
    }
    if (f % 2 === seed % 2) {
      const d = door(w * 0.12, -21, z + 0.2);
      stones.push(...turn([...stairs(-w * 0.46, -25.2, w * 0.05, -21, 2.2).map((g) => g.translate(0, 0, z)), ...d.frame, ...stairs(w * 0.16, -21, w * 0.46, -9).map((g) => g.translate(0, 0, z + 0.2))]));
      glow.push(...turn(d.glow));
    }
  }
  for (const y of [-6, 30, 58]) if (y < height - 10) metal.push(...strap(w * 1.0, w * 1.0, 2.6, y));
  for (const s of [-1, 1]) metal.push(move(torus(4.4, 1.05, 8, 26), s * (w * 0.5 + 3), height * 0.72, 0), move(slab(3.4, 5, 5, 0.4), s * w * 0.52, height * 0.72, 0));
  return { stone: stone(stones, glow), iron: iron(metal) };
}

// The smiths' gate: two battered towers, a corbelled head and iron teeth. Opening `span` wide, local y = 0 at the sill.
export function forgeGate({ span = 52, height = 50, below = 74, w = 17, d = 15 }) {
  const x = span / 2 + w / 2, stones = [], metal = [], glow = [];
  for (const s of [-1, 1]) for (const f of [-1, 1]) {
    const at = (parts) => parts.map((g) => { if (f < 0) g.rotateY(Math.PI); return g.translate(s * x, 0, f * d * 0.5); }), way = door(0, 13, 0.3);
    stones.push(...at([...way.frame, ...stairs(-w * 0.46, 1.5, -1.6, 13), ...stairs(1.8, 13, w * 0.46, 25), box(w * 0.98, 0.5, 2.6, 0, 25.2, 1.3), box(w * 0.98, 0.4, 0.4, 0, 26.6, 2.5)]));
    glow.push(...at([...way.glow, ...[-4.5, 0, 4.5].map((k) => box(0.9, 3.6, 0.5, k, 36, 0.05)), ...[-4.5, 4.5].map((k) => box(0.8, 2.6, 0.5, k, 6.5, 0.05))]));
  }
  for (const s of [-1, 1]) {
    stones.push(...shaft({ seed: 5 + s, w, d, from: -below, to: height + 14, broken: s < 0 ? 0 : 3 }).map((g) => move(g, s * x)));
    stones.push(...shaft({ seed: 9 + s, w: 7, d: d * 1.35, from: -below, to: height * 0.55, course: 7.5 }).map((g) => move(g, s * (x + w * 0.52))));
    for (let k = 0; k < 5; k++) stones.push(move(slab(5 + k * 3.1, 3.7, d * 0.92, 0.35, 0.25, k + s), s * (span / 2 - (5 + k * 3.1) / 2 + 2.2), height - 17 + k * 3.8, 0));
    for (const y of [-34, -4, 26]) metal.push(...strap(w * 1.06, d * 1.06, 3.2, y).map((g) => move(g, s * x)));
  }
  for (let k = -3; k <= 3; k++) stones.push(move(slab(span * 0.16, 8.5, d * 0.98, 0.4, 0.3, k * 3.3), k * span * 0.158, height + 5.6 - Math.abs(k) * 0.35, 0, 0, 0, -k * 0.02));
  for (let k = -2; k <= 2; k++) stones.push(move(slab(span * 0.2, 5.5, d * 0.8, 0.4, 0.34, k * 1.7 + 9), k * span * 0.2, height + 12.6 + (k === 1 ? -0.7 : 0), 0));
  stones.push(move(slab(13, 15, d * 1.16, 0.6, 0.2, 4), 0, height + 6.5, 0));
  metal.push(move(slab(span * 1.02, 1.9, d * 1.08, 0.25), 0, height + 10.1, 0));
  // Anvil and hammer worked in iron on the keystone.
  for (const s of [-1, 1]) {
    metal.push(move(slab(8.6, 2.3, 0.9, 0.2), 0, height + 5.4, s * d * 0.6), move(slab(4.2, 2.6, 0.9, 0.2), 0, height + 3, s * d * 0.6), move(slab(7, 1.4, 0.9, 0.2), 0, height + 1.3, s * d * 0.6));
    metal.push(move(slab(1.1, 6.2, 0.9, 0.2), 1.6, height + 9.6, s * d * 0.6, 0, 0, -0.35), move(slab(4.4, 2.2, 1, 0.2), 2.6, height + 12, s * d * 0.6, 0, 0, -0.35));
  }
  for (let k = -4; k <= 4; k++) metal.push(move(new THREE.ConeGeometry(1.05, 7 + (k & 1) * 2.5, 6), k * 4.6, height - 1.8 - (k & 1), 0, Math.PI));
  return { stone: stone(stones, glow), iron: iron(metal) };
}

// Two-storey aqueduct, broken where the line goes through. It stands across the path, channel floor at y = 0.
const GAP = 19;
export const AQUEDUCT_FALLS = [-1, 1].map((s) => ({ at: [s * (GAP + 0.4), 0.7, 0], dir: [-s, 0, 0], width: 8.6, thick: 2.3, speed: 1.9 }));
export function aqueduct({ spans = 4, span = 38, depth = 12, below = 84 }) {
  const stones = [], blocks = [], channel = [], drips = [];
  for (const side of [-1, 1]) {
    const x0 = GAP, end = GAP + 15 + spans * span, shape = new THREE.Shape();
    shape.moveTo(x0, -0.5);
    for (const [x, y] of [[x0 + 1.4, -4.4], [x0 - 0.9, -7], [x0 + 2.2, -11.8], [x0 + 1.2, -14], [x0 + 5.5, -18.4], [x0 + 8.8, -23], [x0 + 11.8, -30], [x0 + 13, -36], [x0 + 13, -below], [end, -below], [end, -0.5]]) shape.lineTo(x, y);
    const arch = (cx, half, spring, floor) => {
      const hole = new THREE.Path();
      hole.moveTo(cx - half, floor);
      hole.lineTo(cx + half, floor);
      hole.lineTo(cx + half, spring);
      hole.absarc(cx, spring, half, 0, Math.PI, false);
      hole.lineTo(cx - half, floor);
      shape.holes.push(hole);
    };
    for (let k = 0; k < spans; k++) {
      const cx = x0 + 13 + 11.5 + (k + 0.5) * span - 5.75, half = (span - 11.5) / 2;
      arch(cx, half, -36, -below + 1);
      for (let j = -1; j <= 1; j++) arch(cx + j * 11.2, 3.9, -12.4, -17.6);
      if (!plain) for (let v = 0; v < 15; v++) {
        const a = ((v + 0.5) / 15) * Math.PI;
        blocks.push(move(slab(3.6, (Math.PI * (half + 1.2)) / 15 - 0.12, depth + 1.1, 0.22, 0.14, v + k), cx + Math.cos(a) * (half + 1.4), -36 + Math.sin(a) * (half + 1.4), 0, 0, 0, a));
      }
    }
    for (let k = 0; k < spans; k++) {
      const px = x0 + 13 + 5.75 + k * span;
      blocks.push(move(slab(12.6, 2.6, depth + 2.4, 0.3, 0.2, k), px, -36.4, 0), move(slab(13.4, 5, depth + 4, 0.4, 0.3, k + 3), px, -below + 12, 0));
      blocks.push(move(slab(6.4, below - 40, depth + 3.6, 0.5, 0.24, k + 7), px, -(below + 40) / 2 + 2, 0));
    }
    const r = rng(side + 9);
    if (plain) blocks.push(box(end - x0, 1.6, depth + 2.6, (x0 + end) / 2, -1.4, 0), ...[-1, 1].map((z) => box(end - x0 - 4, 3.2, 2.1, (x0 + end) / 2, 1, z * (depth / 2 - 0.7))));
    else for (let x = x0 + 1; x < end; x += 6.2) {
      blocks.push(move(slab(6.05, 1.6, depth + 2.6, 0.26, 0.16, x), x + 3, -1.4, 0));
      for (const z of [-1, 1]) if (x < x0 + 6 ? z > 0 : r() > 0.12) blocks.push(move(slab(5.9, 3.2 + r() * 0.5, 2.1, 0.3, 0.22, x + z), x + 3, 1.0, z * (depth / 2 - 0.7), 0, r.range(-0.03, 0.03), 0));
    }
    const body = new THREE.ExtrudeGeometry(shape, { depth: depth - 0.7, bevelEnabled: !plain, bevelSize: 0.35, bevelThickness: 0.35, bevelSegments: 1, curveSegments: plain ? 5 : 12 }).translate(0, 0, -(depth - 0.7) / 2);
    if (!plain) for (let i = 0; i < 26; i++) {
      const f = r(), l = r.range(1.5, 8) * (1 - f * 0.55), x = x0 + 1 + f * 26;
      drips.push(move(new THREE.ConeGeometry(l * 0.11 + 0.16, l, 6, 3), side * x, (f < 0.12 ? -6 : -20 - f * 4) - l / 2 + 1.5, r.range(-0.42, 0.42) * depth, Math.PI));
    }
    const lava = new THREE.PlaneGeometry(end - x0 + 1.2, depth - 3.2, plain ? 1 : 40, plain ? 1 : 4).rotateX(-Math.PI / 2).translate((x0 + end) / 2 - 0.6, 0.55, 0);
    const uv = lava.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * (depth - 3.2), uv.getX(i) * (end - x0));
    if (side < 0) for (const g of [body, lava]) g.rotateY(Math.PI);
    stones.push(...blocks.splice(0).map((g) => (side < 0 ? g.rotateY(Math.PI) : g)), body);
    channel.push(lava);
  }
  return { stone: stone([...stones, ...drips]), lava: mergeGeometries(channel) };
}

// Tipped ladle the size of a house. The lip is at the origin side of -X and pours straight down.
export function crucible({ radius = 17, height = 31, tilt = 0.86 }) {
  const n = plain ? 16 : 44, ring = (r, y, lip = 0) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), spout = Math.exp(-(((a - Math.PI) / 0.34) ** 2)) * lip;
    return [c * (r + spout * 4.6), y - spout * 1.6, -s * r * (1 - spout * 0.05)];
  });
  const shell = loft([
    ring(radius * 0.5, 0), ring(radius * 0.74, 1.6), ring(radius * 0.86, 6), ring(radius * 0.97, height * 0.55), ring(radius * 1.03, height - 3.4, 0.5), ring(radius * 1.13, height - 3, 0.7), ring(radius * 1.13, height, 1),
    ring(radius * 0.93, height, 1), ring(radius * 0.87, height * 0.55, 0.3), ring(radius * 0.7, 5),
  ], { capStart: [0, 0, 0], capEnd: [0, 3.6, 0] });
  const metal = [shell];
  for (const [y, r] of [[7, 0.9], [height * 0.56, 1.0]]) metal.push(move(torus(radius * r, 1.05, 7, 44), 0, y, 0, Math.PI / 2));
  for (const s of [-1, 1]) metal.push(move(tubeOf(2.5, 2.9, 7, 14), 0, height * 0.6, s * (radius + 2.6), Math.PI / 2), move(torus(4, 1, 7, 22), 0, height * 0.6, s * (radius + 6.4), 0, 0, 0));
  if (!plain) for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; metal.push(move(new THREE.SphereGeometry(0.62, 7, 5), Math.cos(a) * radius * 1.15, height - 1.5, Math.sin(a) * radius * 1.15)); }
  const pivot = height * 0.6;
  const body = move(iron(metal), 0, -pivot, 0);
  body.rotateZ(tilt);
  const lip = V(-radius * 0.93 - 3.6, height - 1.8 - pivot, 0).applyAxisAngle(V(0, 0, 1), tilt);
  // The melt inside stays level whatever the ladle does.
  const pool = new THREE.CircleGeometry(radius * 0.86, 30).rotateX(-Math.PI / 2);
  pool.scale(1.22, 1, 1).translate(lip.x + radius * 1.06, lip.y + 0.6, 0);
  return { iron: body, lava: pool, falls: [{ at: [lip.x + 0.6, lip.y + 0.2, 0], dir: [-1, 0, 0], width: 7.5, speed: 2.4 }], arms: [[0, 0, radius + 6.4], [0, 0, -radius - 6.4]] };
}

// The ladle's gallows: a beam on two piers and the chains that hold the trunnions.
export function gallows({ radius = 17, up = 46, reach = 34, below = 74 }) {
  const stones = [], metal = [], z = radius + 6.4;
  for (const s of [-1, 1]) {
    stones.push(...shaft({ seed: 21 + s, w: 11, d: 11, from: -below, to: up + 5 }).map((g) => move(g, 6, 0, s * reach)));
    metal.push(...strap(12, 12, 3, up - 12).map((g) => move(g, 6, 0, s * reach)), ...strap(12, 12, 3, -20).map((g) => move(g, 6, 0, s * reach)));
    metal.push(chainAlong([[0, up - 2, s * z], [0, up * 0.5, s * z], [0, 3.4, s * z]], { length: 9.4, width: 6, wire: 0.8 }));
  }
  metal.push(move(slab(6.4, 6.4, reach * 2 + 14, 0.5), 3, up + 1, 0), move(slab(8.4, 1.4, reach * 2 + 15, 0.25), 3, up + 4.4, 0), move(slab(8.4, 1.4, reach * 2 + 15, 0.25), 3, up - 2.4, 0));
  return { stone: stone(stones), iron: iron(metal) };
}

// Toothed wheel standing in the XY plane.
export function cog({ radius = 30, teeth = 22, thick = 8, spokes = 6, missing = 3 }) {
  const n = plain ? teeth : teeth * 4, parts = [], ring = (r, z) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  });
  const rim = [ring(radius * 0.76, thick / 2), ring(radius, thick / 2), ring(radius, -thick / 2), ring(radius * 0.76, -thick / 2), ring(radius * 0.76, thick / 2)];
  parts.push(loft(rim.reverse()));
  for (let i = 0; i < teeth; i++) {
    if (i % 9 < missing && i > teeth * 0.6) continue;
    const a = ((i + 0.5) / teeth) * TAU;
    parts.push(move(slab(6.2, radius * 0.17, thick * 0.94, 0.4), Math.cos(a) * radius * 1.05, Math.sin(a) * radius * 1.05, 0, 0, 0, a + Math.PI / 2));
  }
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU;
    parts.push(move(slab(radius * 0.72, 4.4, thick * 0.55, 0.5), Math.cos(a) * radius * 0.45, Math.sin(a) * radius * 0.45, 0, 0, 0, a));
  }
  parts.push(move(tubeOf(radius * 0.19, radius * 0.19, thick * 1.7, 22), 0, 0, 0, Math.PI / 2), move(tubeOf(radius * 0.1, radius * 0.1, thick * 2.6, 18), 0, 0, 0, Math.PI / 2));
  for (const s of [-1, 1]) parts.push(move(torus(radius * 0.88, 0.7, 6, 60), 0, 0, s * thick * 0.5));
  return iron(parts);
}

// The anvil. Its striking face is flat at y = 0 and 48 m deep. The horn points toward -X, the heel hangs over at +X.
export function anvil({ width = 48 } = {}) {
  const half = width / 2, parts = [], soft = (x, z, k, n = plain ? 16 : 36) => (y, sx, sz, at = 0) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), q = 1 / Math.pow(Math.abs(c) ** k + Math.abs(s) ** k, 1 / k);
    return [c * q * x * sx + at, y, -s * q * z * sz];
  });
  const face = soft(40, half, 9), body = soft(31, 21, 6);
  parts.push(loft([face(-12.5, 0.97, 0.95, 26), face(-11.6, 1, 0.99, 26), face(-1, 1, 1, 26), face(-0.3, 0.992, 0.985, 26), face(0, 0.97, 0.965, 26)], { capStart: [26, -12.5, 0], capEnd: [26, 0, 0] }));
  parts.push(move(slab(13, 9.5, width * 0.86, 0.9, 0.25, 3), -19.5, -7.6, 0));
  // Horn: a cone laid on its side, its top line rising a little to the tip.
  const horn = [];
  const steps = plain ? 6 : 20, round = plain ? 10 : 30;
  for (let k = 0; k <= steps; k++) {
    const t = k / steps, r = Math.sqrt(Math.max(0, 1 - t ** 1.75)) + 0.012, x = -24 - t * 58, top = -3 + t * 3.4;
    horn.push(Array.from({ length: round }, (_, i) => { const a = (i / round) * TAU, c = Math.cos(a), s = Math.sin(a); return [x, top - 10.2 * r + s * 10.2 * r * (s < 0 ? 1.12 : 1), c * half * 0.84 * r]; }));
  }
  parts.push(loft(horn, { capStart: [-24, -12, 0], capEnd: [-83, 0.3, 0] }));
  parts.push(loft([[-72, 1.78, 1.5, 6], [-60, 1.78, 1.5, 6], [-58.6, 1.72, 1.45, 6], [-55, 1.5, 1.24, 6], [-48, 1.08, 0.88, 6], [-41, 0.80, 0.68, 6], [-34, 0.74, 0.64, 6], [-27, 0.84, 0.72, 8], [-20, 1.04, 0.90, 9], [-14, 1.14, 1.0, 10], [-11.5, 1.16, 1.02, 10]].map(([y, sx, sz, at]) => body(y, sx, sz, at)), { capStart: [6, -72, 0], capEnd: [10, -11.5, 0] }));
  for (const s of [-1, 1]) {
    parts.push(move(slab(74, 1.6, 1.0, 0.3), 25, -2.6, s * (half + 0.1)), move(slab(74, 1.1, 1.0, 0.3), 25, -10.4, s * (half + 0.1)));
    // Worn letters, each as tall as a house.
    if (!plain) for (let k = 0; k < 15; k++) if (k % 5 !== 3) parts.push(move(slab(0.8, 5 - (k % 3) * 0.9, 0.9, 0.15), -6 + k * 4.2, -6.5, s * (half + 0.2), 0, 0, ((k * 7) % 5 - 2) * 0.16), move(slab(2.6 - (k % 2), 0.75, 0.9, 0.15), -6 + k * 4.2, -6.5 + ((k * 5) % 4 - 1.5) * 1.3, s * (half + 0.2), 0, 0, ((k * 3) % 4 - 1.5) * 0.4));
    for (const x of [-40, -16, 28, 52]) parts.push(move(tubeOf(3, 3.4, 4, 8), x, -57.5, s * 25), move(tubeOf(1.6, 1.6, 9, 10), x, -56, s * 25));
  }
  parts.push(move(torus(2.6, 0.5, 6, 20), 58, 0.05, 6, Math.PI / 2));
  return iron(parts);
}

// The sword nobody finished, lying across the face. Its middle is still hot.
export function blade({ length = 176, width = 13.5, thick = 2.7 }) {
  const rows = [], n = plain ? 22 : 90;
  for (let k = 0; k <= n; k++) {
    const x = (k / n - 0.42) * length, tip = clamp((x - length * 0.40) / (length * 0.18), 0, 1), tang = x < -length * 0.33;
    const w = tang ? width * 0.2 : (width / 2) * (1 - tip ** 1.7 * 0.97) * (1 + 0.035 * noise3(x * 0.16, 1, 4)), t = thick * (tang ? 0.8 : 1 - tip * 0.5), sway = 0.4 * noise3(x * 0.03, 7, 1);
    rows.push([[1, 0.12], [0.94, 0.3], [0.4, 0.5], [0.3, 0.36], [-0.3, 0.36], [-0.4, 0.5], [-0.94, 0.3], [-1, 0.12], [-1, -0.12], [-0.94, -0.3], [-0.4, -0.5], [0.4, -0.5], [0.94, -0.3], [1, -0.12]].map(([u, v]) => [x, v * t + thick / 2, -u * w + sway]));
  }
  const mid = (row) => row.reduce((m, p) => m.map((v, i) => v + p[i] / row.length), [0, 0, 0]);
  const g = cut(loft(rows, { capStart: mid(rows[0]), capEnd: mid(rows.at(-1)) })), p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i); uv[i * 2 + 1] = p.getZ(i); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// The hammer that goes with it, head at the origin, haft along +X.
export function hammer({ size = 1 }) {
  // Two flared faces, a narrow waist and a swollen eye where the haft goes through.
  const n = plain ? 8 : 24, ring = (z, w, h, k = 3.2) => Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5) / n) * TAU, c = Math.cos(a), s = Math.sin(a), q = 1 / (Math.abs(c) ** k + Math.abs(s) ** k) ** (1 / k);
    return [c * q * w, s * q * h, z];
  });
  const parts = [loft([ring(-31, 5, 13), ring(-29, 7.5, 14.5), ring(-20, 9, 13), ring(-10, 9.6, 10.5), ring(-6, 12, 12.5), ring(6, 12, 12.5), ring(10, 9.8, 10), ring(17, 11.5, 11.5), ring(20, 14.5, 14.2), ring(27, 14.8, 14.5), ring(28.4, 13.4, 13.2), ring(29, 8, 8)], { capStart: [0, 0, -31.6], capEnd: [0, 0, 29.2] })];
  for (const [z, s] of [[-20, 1], [18.6, 1.24]]) parts.push(move(torus(10.2 * s, 0.8, 6, 28), 0, 0, z));
  for (let k = 0; k < 7; k++) parts.push(move(tubeOf(3.9 - (k % 2) * 0.35, 3.9 - (k % 2) * 0.35, 13.2, 10), 18 + k * 13, 0, 0, 0, 0, Math.PI / 2));
  parts.push(move(torus(6, 1.4, 8, 24), 112, 0, 0, 0, Math.PI / 2));
  return move(iron(parts), 0, 0, 0, 0, 0, 0, size);
}

// Paved dais for the start. Its floor is flat at y = 0.
export function dais({ radius = 27, seed = 3 }) {
  const r = rng(seed * 19), stones = [], metal = [];
  if (plain) stones.push(move(new THREE.CylinderGeometry(radius - 1, radius - 1, 3.4, 26), 0, -1.7, 0));
  else for (let ring = 0; ring < 6; ring++) {
    const r0 = ring === 0 ? 0 : 1.2 + ring * 4.25, r1 = 1.2 + (ring + 1) * 4.25, n = ring === 0 ? 1 : 5 + ring * 5;
    if (ring === 0) { stones.push(move(tubeOf(r1 - 0.08, r1 - 0.08, 3, 26), 0, -1.5, 0)); continue; }
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU + ring * 0.37, a1 = ((i + 1) / n) * TAU + ring * 0.37 - 0.05 / r1, mid = (a0 + a1) / 2;
      if (ring === 5 && r() < 0.3) continue;
      const drop = ring === 5 ? r() * 0.5 : r() * 0.05, face = (y, q) => [[r0 + q, a0 + q / r0], [r1 - q, a0 + q / r1], [r1 - q, mid], [r1 - q, a1 - q / r1], [r0 + q, a1 - q / r0], [r0 + q, mid]].map(([d, a]) => [Math.cos(a) * d, y - drop, -Math.sin(a) * d]);
      const c = (y) => [Math.cos(mid) * (r0 + r1) / 2, y - drop, -Math.sin(mid) * (r0 + r1) / 2];
      stones.push(loft([face(-3.4, 0.05), face(-0.16, 0.05), face(0, 0.2)], { capStart: c(-3.4), capEnd: c(0) }));
    }
  }
  metal.push(move(torus(radius * 0.8, 0.5, 6, 72), 0, -0.36, 0, Math.PI / 2));
  // A channel of light runs round the floor between the third and fourth courses.
  const inlay = new THREE.RingGeometry(1.2 + 4 * 4.25 - 0.28, 1.2 + 4 * 4.25 + 0.28, 90).rotateX(-Math.PI / 2).translate(0, 0.015, 0);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; metal.push(move(slab(6.5, 0.7, 1.2, 0.12), Math.cos(a) * radius * 0.7, -0.26, -Math.sin(a) * radius * 0.7, 0, a, 0)); }
  const rock = mesa({ seed: 8, radius: radius * 0.98, depth: 88, squash: 1, flare: 0.2, rows: 24, ragged: 0.45 }).translate(0, -3, 0);
  return { stone: stone(stones, [inlay]), iron: iron(metal), rock };
}

// Hollow lava tube along a line of points. Ribs stand every `beat` metres with hot seams at their feet, the roof
// vaults between them and is hung with drips. `skylights` are holes: `at` along the tube, `turn` round it.
// uv.x tells the surface how hot a seam is.
export function tube({ seed = 1, points, radius = 32, wall = 14, segs = 64, beat = 36, skylights = [] }) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal'), length = curve.getLength(), n = Math.round(length / 4.4), o = seed * 3.7;
  const inner = [], outer = [], heat = [], right = V(), up = V(), y = V(0, 1, 0), around = radius * TAU, step = length / Math.round(length / beat);
  // How far a spot on the wall is from the middle of a skylight, 1 at its rim.
  const gap = (s, a, h) => {
    const dx = s - h.at * length, dy = (Math.atan2(Math.sin(a - h.turn), Math.cos(a - h.turn)) / TAU) * around, b = Math.atan2(dy, dx);
    return [Math.hypot(dx, dy) / (h.size * (1 + 0.24 * Math.sin(b * 3 + h.at * 40) + 0.13 * Math.sin(b * 5 + 2))), dx, dy];
  };
  const pull = (k, i) => {
    let s = (k / n) * length, a = (i / segs) * TAU;
    for (const h of skylights) {
      const [d, dx, dy] = gap(s, a, h);
      if (d < 1 - 3.4 / h.size || d > 1 + 3 / h.size) continue;
      s = h.at * length + dx / d; a = h.turn + (dy / d / around) * TAU;
    }
    return [s, a];
  };
  const bent = (s, a) => ((s + 5 * noise3(a * 0.9, Math.floor(s / step), o)) / step + 0.5) % 1 - 0.5; // -0.5..0.5, 0 on a rib
  const shape = (w, uy, a, s) => {
    const crag = ridged3(w.x * 0.05 + o, w.y * 0.05, w.z * 0.05, 4) - 0.35, [d1, d2] = worley3(w.x * 0.075 + o, w.y * 0.075, w.z * 0.075);
    const ledge = Math.abs(((uy * 5.2 + noise3(s * 0.012, Math.sign(Math.cos(a)) * 3, o) * 1.1) % 1 + 1) % 1 - 0.5) * 2;
    const m = bent(s, a) * step, rib = Math.exp(-((m / 3.6) ** 4)) * (4.4 + 2.2 * noise3(a * 1.6, s * 0.03, o)) * smoothstep(-0.85, -0.3, uy);
    const vault = 3.2 * smoothstep(0.2, 0.9, uy) * Math.cos((m / step) * TAU * 0.5) ** 2;
    return -4.2 * (crag * 1.25 + clamp((d2 - d1) * 1.3, 0, 1) * 0.42) - smoothstep(0.62, 1, ledge) * 1.9 * smoothstep(0.75, 0.3, Math.abs(uy)) - rib - vault + 3;
  };
  const place = (s, a, base, f) => {
    const u = clamp(s / length, 0, 1), p = curve.getPointAt(u), t = curve.getTangentAt(u), ux = Math.cos(a), uy = Math.sin(a);
    right.crossVectors(t, y).normalize(); up.crossVectors(right, t);
    const w = V().copy(p).addScaledVector(right, ux * base).addScaledVector(up, uy * base), r = base + f(w, uy, a, s);
    return [p.x + (right.x * ux + up.x * uy) * r, p.y + (right.y * ux + up.y * uy) * r, p.z + (right.z * ux + up.z * uy) * r];
  };
  const wide = (s) => radius * (1 + 0.42 * smoothstep(46, 0, Math.min(s, length - s))) + 4;
  for (let k = 0; k <= n; k++) {
    const rows = [[], []];
    for (let i = 0; i < segs; i++) {
      const [s, a] = pull(k, i), m = Math.abs(bent(s, a) * step);
      rows[0].push(place(s, a, wide(s), shape));
      rows[1].push(place(s, a, wide(s) + wall - 4, (w) => 13 * (ridged3(w.x * 0.026 + o, w.y * 0.03, w.z * 0.026, 4) - 0.3) + 4 * clamp((worley3(w.x * 0.05, w.y * 0.05, w.z * 0.05)[1] - 0.6), 0, 1)));
      heat.push(Math.exp(-(((m - 5.4) / 1.5) ** 2)) * smoothstep(-0.06, 0.16, noise3(a * 1.3 + k * 0.03, Math.round(s / step) * 1.9, o)));
    }
    inner.push(rows[0]); outer.push(rows[1]);
  }
  const hole = (k, i) => k >= 0 && k < n && skylights.some((h) => gap(((k + 0.5) / n) * length, ((i + 0.5) / segs) * TAU, h)[0] < 1);
  const pos = [...inner.flat(2), ...outer.flat(2)], idx = [], base = inner.length * segs;
  // The cut through the roof is broken rock too, so it gets corners of its own.
  const sides = new Map(), LAYERS = 4, corner = (p, l) => {
    const key = p * 8 + l;
    if (!sides.has(key)) {
      const f = l / LAYERS, at = [0, 1, 2].map((c) => lerp(pos[p * 3 + c], pos[(p + base) * 3 + c], f)), rough = l && l < LAYERS ? 2.6 : 0;
      sides.set(key, pos.length / 3);
      pos.push(at[0] + noise3(at[0] * 0.21, at[1] * 0.21, at[2] * 0.21) * rough, at[1] + noise3(at[1] * 0.23, 5, at[2] * 0.2) * rough, at[2] + noise3(at[2] * 0.21, at[0] * 0.21, 9) * rough);
    }
    return sides.get(key);
  };
  const lip = (p, q) => { for (let l = 0; l < LAYERS; l++) { const a = corner(p, l), b = corner(q, l), c = corner(p, l + 1), d = corner(q, l + 1); idx.push(a, b, c, b, d, c, b, a, c, d, b, c); } };
  for (let k = 0; k < n; k++) for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs, a = k * segs + i, b = k * segs + j, c = a + segs, d = b + segs;
    if (hole(k, i)) {
      if (!hole(k - 1, i)) lip(a, b);
      if (!hole(k + 1, i)) lip(c, d);
      if (!hole(k, (i + segs - 1) % segs)) lip(a, c);
      if (!hole(k, j)) lip(b, d);
      continue;
    }
    idx.push(a, c, b, b, c, d, base + a, base + b, base + c, base + b, base + d, base + c);
  }
  for (const k of [0, n]) for (let i = 0; i < segs; i++) {
    const a = k * segs + i, b = k * segs + ((i + 1) % segs);
    k === 0 ? idx.push(a, b, a + base, b, b + base, a + base) : idx.push(b, a, a + base, b + base, b, a + base);
  }
  // Drips hang in rows off the ribs and round the holes, longest at the crown.
  const r = rng(seed * 23);
  for (let i = 0; i < 150; i++) {
    const s = clamp((Math.round(r() * (length / step)) + r.range(-0.17, 0.17)) * step, 9, length - 9), a = Math.PI / 2 + r.range(-1, 1) * 0.95;
    if (skylights.some((h) => gap(s, a, h)[0] < 1.12)) continue;
    const top = place(s, a, wide(s), shape), long = r.range(1.6, 8.5) * Math.sin(a) ** 2 * (r() < 0.25 ? 1.3 : 0.8), fat = 0.35 + long * 0.13, first = pos.length / 3, lean = r.range(-0.12, 0.12);
    for (const [f, w] of [[-0.25, 1.5], [0.08, 1], [0.45, 0.52]]) for (let c = 0; c < 5; c++) { const b = (c / 5) * TAU + i; pos.push(top[0] + Math.cos(b) * fat * w + lean * f * long, top[1] - f * long + 0, top[2] + Math.sin(b) * fat * w); }
    pos.push(top[0] + lean * long, top[1] - long, top[2]);
    for (let l = 0; l < 2; l++) for (let c = 0; c < 5; c++) { const p = first + l * 5 + c, q = first + l * 5 + ((c + 1) % 5); idx.push(p, q, p + 5, q, q + 5, p + 5); }
    for (let c = 0; c < 5; c++) idx.push(first + 10 + c, first + 10 + ((c + 1) % 5), first + 15);
  }
  const g = new THREE.BufferGeometry(), uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < heat.length; i++) uv[i * 2] = heat[i];
  for (const at of sides.values()) uv[at * 2 + 1] = 1; // the cut is raw rock, dull and dark
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A limb: a tapering, slightly lumpy tube along a list of points. `girth(t)` gives [across, along] half widths.
function limb(points, girth, { sides = 14, steps = 26, lump = 0, seed = 1 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p))), n = plain ? Math.ceil(steps / 2.5) : steps, m = plain ? 6 : sides, rows = [], t = V(), u = V(), w = V(), p = V();
  for (let k = 0; k <= n; k++) {
    const f = k / n, [a, b] = girth(f);
    curve.getPointAt(f, p); curve.getTangentAt(f, t);
    u.set(0, 0, 1).addScaledVector(t, -t.z).normalize(); w.crossVectors(t, u);
    rows.push(Array.from({ length: m }, (_, i) => {
      const c = Math.cos((i / m) * TAU), s = Math.sin((i / m) * TAU), q = 1 + lump * noise3(p.x * 0.16 + c * 1.4 + seed, p.y * 0.16 + s * 1.4, p.z * 0.1);
      return [p.x + (u.x * c * b + w.x * s * a) * q, p.y + (u.y * c * b + w.y * s * a) * q, p.z + (u.z * c * b + w.z * s * a) * q];
    }));
  }
  curve.getPointAt(0, p); curve.getPointAt(1, t);
  return loft(rows, { capStart: p.toArray(), capEnd: t.toArray() });
}

// What is left of a giant who lay down in the lake: two rows of ribs you can fly between. The line runs along Z at y = 0.
export function ribcage({ pairs = 7, gap = 23, seed = 2 }) {
  const r = rng(seed * 47), parts = [];
  for (let k = 0; k < pairs; k++) for (const s of [-1, 1]) {
    const z = (k - (pairs - 1) / 2) * gap, big = 0.86 + 0.26 * Math.sin(((k + 0.7) / pairs) * Math.PI), out = 37 * big, top = 40 * big, broken = (k === 1 && s > 0) || (k === 4 && s < 0) ? 0.5 : 1;
    const line = [[s * out * 0.62, -40, z - 3], [s * out * 0.98, -22, z - 1.5], [s * out * 1.05, -2, z], [s * out * 0.98, top * 0.42, z + 1], [s * out * 0.80, top * 0.74, z + 3], [s * out * 0.52, top * 0.96, z + 6], [s * out * 0.24, top * 1.02, z + 9]].slice(0, broken < 1 ? 5 : 7).map(([x, y, q]) => [x + r.range(-1.2, 1.2), y, q + r.range(-1.6, 1.6)]);
    parts.push(limb(line, (t) => { const f = broken < 1 ? 1.15 - 0.35 * t : 1 - 0.72 * t ** 1.6; return [3.1 * f * (1 + 0.25 * Math.sin(t * 7)), 4.6 * f]; }, { lump: 0.22, seed: k + s * 3 }));
  }
  // The backbone breaks the surface between them, off the line.
  for (let k = 0; k < pairs + 2; k++) { const z = (k - (pairs + 1) / 2) * gap * 0.92; parts.push(move(slab(12, 9, 12, 2.4, 0.9, k), r.range(-2, 2), -36 + r.range(-1, 1), z, r.range(-0.14, 0.14), r.range(-0.2, 0.2), 0), move(slab(3.6, 11, 7, 1.2, 0.6, k + 20), r.range(-1, 1), -30, z + 2, 0.45)); }
  return pack(parts);
}

// A drowned giant's helm. Its face looks along +Z, y = 0 is where the lake cuts it, and it weeps.
export function helm({ wide = 33, tall = 78 }) {
  const n = plain ? 18 : 60, ring = (y, x, z, k = 2.3, at = 0) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), q = 1 / (Math.abs(c) ** k + Math.abs(s) ** k) ** (1 / k), keel = Math.exp(-((Math.atan2(c, -s) / 0.34) ** 2)) * 0.13 * z;
    return [c * q * x, y, -s * q * z + (s < 0 ? keel : 0) + at];
  });
  const skull = loft([ring(-34, wide * 1.10, wide * 1.12), ring(-6, wide * 1.02, wide * 1.06), ring(14, wide, wide * 1.04), ring(27, wide * 0.99, wide * 1.03), ring(29, wide * 1.05, wide * 1.10), ring(37, wide * 1.05, wide * 1.10), ring(39, wide * 0.97, wide), ring(50, wide * 0.88, wide * 0.9, 2.2, -1), ring(61, wide * 0.68, wide * 0.7, 2.1, -2), ring(70, wide * 0.42, wide * 0.44, 2, -3), ring(tall - 4, wide * 0.16, wide * 0.17, 2, -4)], { capStart: [0, -34, 0], capEnd: [0, tall, -4] });
  const metal = [skull], glow = [], front = wide * 1.13;
  // Brow, nose guard and the crest that runs over the top.
  metal.push(move(slab(wide * 0.17, 40, 7, 0.9, 0.3, 4), 0, 11, front + 1.6), move(slab(wide * 1.36, 5.4, 6, 1.1, 0.3, 5), 0, 30.6, front - 0.4));
  metal.push(limb([[0, 36, front], [0, 55, wide * 0.92], [0, 73, wide * 0.42], [0, 80, -8], [0, 71, -wide * 0.62], [0, 48, -wide * 0.98]], (t) => [3.2 + 3 * Math.sin(t * Math.PI), 2.0], { steps: 30, sides: 10 }));
  for (const s of [-1, 1]) {
    glow.push(move(new THREE.BoxGeometry(wide * 0.44, 5.6, 5), s * wide * 0.36, 23.6, front - 5.6, 0, s * 0.30, s * 0.10));
    for (let k = 0; k < 5; k++) glow.push(move(new THREE.BoxGeometry(1.7, 10 - k * 1.3, 3), s * (wide * 0.20 + k * 4.1), 4 + k * 0.4, front - 2.6 - k * k * 0.36, 0, s * (0.08 + k * 0.07)));
    // One horn whole, one snapped.
    const line = [[s * wide * 0.92, 40, 2], [s * wide * 1.36, 44, 4], [s * wide * 1.72, 57, 4], [s * wide * 1.76, 76, 0], [s * wide * 1.50, 95, -7]];
    metal.push(limb(s > 0 ? line : line.slice(0, 3), (t) => { const f = s > 0 ? 1 - 0.93 * t : 1 - 0.34 * t; return [7.6 * f, 7.6 * f]; }, { steps: 22, lump: 0.12, seed: 5 + s }), move(torus(8.4, 1.5, 7, 22), s * wide * 1.04, 41, 2.4, 0, Math.PI / 2, 0));
  }
  if (!plain) for (let i = 0; i < 40; i++) { const a = Math.PI + (i / 39) * Math.PI, k = 2.3, c = Math.cos(a), q = 1 / (Math.abs(c) ** k + Math.abs(Math.sin(a)) ** k) ** (1 / k); metal.push(move(new THREE.SphereGeometry(1.0, 7, 5), c * q * wide * 1.05, 33, -Math.sin(a) * q * wide * 1.10)); }
  return { iron: iron(metal), lava: melt(glow) };
}
const melt = (parts) => { const g = pack(parts), p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i); uv[i * 2 + 1] = p.getY(i); } return g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); };
export const HELM_FALLS = [-1, 1].map((s) => ({ at: [s * 12, 22, 34.5], dir: [s * 0.1, 0, 1], width: 5.2, thick: 1.5, speed: 1.5 }));

// An iron gauntlet reaching out of the lake. The palm faces +X, y = 0 is the wrist.
export function gauntlet() {
  const parts = [], n = plain ? 12 : 40, cuff = (y, x, z) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [Math.cos(a) * x, y, -Math.sin(a) * z]; });
  parts.push(loft([cuff(-40, 11, 13), cuff(-9, 13, 16), cuff(-2, 17, 21), cuff(1, 17.6, 21.8), cuff(2, 16, 20), cuff(0, 9.5, 13), cuff(6, 7.5, 13), cuff(12, 7.6, 14.5)], { capStart: [0, -40, 0], capEnd: [0, 12, 0] }));
  for (const y of [-6, -14, -22]) parts.push(move(torus(1, 0.075, 6, 40), 0, y, 0, Math.PI / 2, 0, 0, [13.8, 17, 14]));
  parts.push(move(slab(12, 27, 31, 2.6, 0.5, 2), 0, 24, 0, 0, 0, -0.10), move(slab(5, 20, 25, 1.4, 0.4, 3), -5.6, 25, 0, 0, 0, -0.10));
  // Each finger is three plates over three joints, bent a little more than the last.
  const finger = (x, y, z, size, bend, side) => {
    const m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationX(side)), tip = new THREE.Matrix4();
    for (const [k, l] of [17, 13, 10].entries()) {
      const w = size * (1 - k * 0.13);
      m.multiply(tip.makeRotationZ(-bend * (0.55 + k * 0.35)));
      parts.push(tubeOf(w * 0.60, w * 0.60, w * 1.12, 16).rotateX(Math.PI / 2).applyMatrix4(m));
      const plate = slab(w, l * size / 9, w * 1.02, 0.9, 0.22, k + z).translate(0, (l * size) / 18 + 0.6, 0);
      parts.push(plate.applyMatrix4(m), slab(w * 0.5, l * size / 12, w * 0.7, 0.7, 0.2, k).translate(-w * 0.48, (l * size) / 18 + 0.6, 0).applyMatrix4(m));
      m.multiply(tip.makeTranslation(0, (l * size) / 9 + 1.6, 0));
    }
    parts.push(new THREE.ConeGeometry(size * 0.34, size * 0.9, plain ? 5 : 10).translate(0, size * 0.2, 0).applyMatrix4(m));
  };
  finger(1.0, 36, -12.2, 6.9, 0.36, -0.22); finger(1.2, 38, -4.2, 7.4, 0.26, -0.07); finger(1.2, 38, 4.2, 7.2, 0.33, 0.07); finger(1.0, 35.6, 12, 6.3, 0.48, 0.22);
  finger(3.4, 15, -15, 7.6, 0.34, -0.80);
  return iron(parts);
}

// Furnace stack: round brick with iron hoops, a corbelled crown and fire in its throat. Local y = 0 is the crown.
export function stack({ seed = 1, tall = 190, radius = 13, broken = 0 }) {
  const n = plain ? 12 : 36, r = rng(seed * 29), rows = [], up = (y) => radius * (1 + ((-y) / tall) * 0.42);
  const ring = (y, q, ragged = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, rag = ragged * (noise3(Math.cos(a) * 1.7 + seed, 2, Math.sin(a) * 1.7) + 0.4 * noise3(Math.cos(a) * 5, seed, Math.sin(a) * 5)); return [Math.cos(a) * q, y + rag, -Math.sin(a) * q]; });
  const steps = plain ? 7 : 24;
  for (let k = 0; k <= steps; k++) rows.push(ring(lerp(-tall, broken ? 0 : -15, k / steps), up(lerp(-tall, -15, k / steps)) * (1 + 0.008 * Math.sin(k * 5.1)), k === steps ? broken : 0));
  if (!broken) rows.push(ring(-14, radius * 1.10), ring(-10.4, radius * 1.12), ring(-10, radius * 1.24), ring(-6.4, radius * 1.26), ring(-6, radius * 1.38), ring(-0.6, radius * 1.40), ring(0, radius * 1.34), ring(0, radius * 0.92), ring(-9, radius * 0.80));
  else rows.push(ring(0, radius * 0.80, broken), ring(-14, radius * 0.76));
  const shell = loft(rows, { capStart: [0, -tall, 0] }), g = shell.index ? shell.toNonIndexed() : shell, p = g.attributes.position, uv = new Float32Array(p.count * 2);
  // Courses wrap round the shaft. The seam of the wrap is mended face by face.
  for (let i = 0; i < p.count; i += 3) {
    const a = [0, 1, 2].map((k) => Math.atan2(p.getZ(i + k), p.getX(i + k)));
    for (let k = 0; k < 3; k++) { if (a[k] - a[0] > Math.PI) a[k] -= TAU; if (a[k] - a[0] < -Math.PI) a[k] += TAU; uv[(i + k) * 2] = a[k] * radius * 1.15; uv[(i + k) * 2 + 1] = p.getY(i + k); }
  }
  if (!plain) g.computeVertexNormals();
  const brick = bare(g).setAttribute('uv', new THREE.BufferAttribute(uv, 2)), fire = [move(new THREE.CylinderGeometry(radius * 0.78, radius * 0.78, 0.6, n), 0, broken ? -12 : -8, 0)], metal = [];
  for (let y = -24; y > -tall + 20; y -= r.range(24, 34)) metal.push(move(torus(up(y) + 0.3, 0.9, 6, 40), 0, y, 0, Math.PI / 2, 0, 0, [1, 1, 2.4]));
  for (const y of [-52, -104]) for (let k = 0; k < 4; k++) fire.push(move(new THREE.BoxGeometry(2.2, 6.5, 1.6), Math.cos(k * 1.57 + seed) * up(y), y, -Math.sin(k * 1.57 + seed) * up(y), 0, k * 1.57 + seed + Math.PI / 2));
  return { stone: mergeGeometries([brick, ...fire.map(lit)]), iron: iron(metal) };
}

// The chain that holds the mountain shut. Three times the size of the smiths' own.
export const greatChain = () => chainAlong([[-250, 176, 26], [-150, 118, 10], [-40, 84, -4], [70, 66, 0], [150, 34, 8], [205, -46, 18]], { length: 50, width: 31, wire: 4.1 });

// The lip a vent builds for itself out of its own spatter.
export function spatterCone({ radius = 9, height = 6.5 } = {}) {
  const segs = 40, rows = [];
  for (const [d, y] of [[1.75, -4], [1.62, -0.2], [1.34, 0.30], [1.12, 0.72], [0.98, 1], [0.86, 0.86], [0.78, 0.4], [0.74, -0.2], [0.7, -4]]) rows.push(Array.from({ length: segs }, (_, i) => {
    const a = (i / segs) * TAU, c = Math.cos(a), s = Math.sin(a), n = noise3(c * 2.4, y * 1.3, s * 2.4), rag = noise3(c * 5.5 + 9, y * 2.6, s * 5.5);
    const r = radius * d * (1 + n * 0.16 + rag * 0.10), lift = y > 0 ? y * height * (0.72 + 0.75 * (noise3(c * 1.7, 4, s * 1.7) + 0.35)) + rag * 0.9 : y;
    return [c * r, lift, -s * r];
  }));
  return loft(rows);
}

// An ore bucket on its hanger. The origin is the middle of the bucket, the cable runs 9.4 m above.
export function oreBucket() {
  const n = 18, ring = (r, y) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * TAU, k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)), 0.80); return [Math.cos(a) * r * k * 0.8, y, -Math.sin(a) * r * k]; });
  const parts = [loft([ring(1.5, -2.7), ring(1.9, -2.5), ring(2.9, 1.7), ring(3.15, 1.8), ring(3.15, 2.2), ring(2.75, 2.2), ring(2.6, 1.3), ring(1.6, -2)], { capStart: [0, -2.7, 0], capEnd: [0, -2, 0] })];
  for (const y of [-1.3, 0.5]) parts.push(move(loft([ring(2.12 + (y + 1.3) * 0.24, y - 0.24), ring(2.36 + (y + 1.3) * 0.24, y - 0.16), ring(2.40 + (y + 1.3) * 0.24, y + 0.16), ring(2.2 + (y + 1.3) * 0.24, y + 0.24)]), 0, 0, 0));
  for (const s of [-1, 1]) {
    parts.push(move(slab(0.34, 7.2, 0.7, 0.08), s * 2.75, 4.9, 0, 0, 0, s * 0.10), move(tubeOf(0.55, 0.55, 0.9, 10), s * 2.85, 1.3, 0, 0, 0, Math.PI / 2));
    parts.push(move(tubeOf(1.15, 1.15, 0.5, 18), 0, 9.9, s * 1.5, 0, 0, Math.PI / 2), move(tubeOf(0.3, 0.3, 1.1, 8), 0, 9.9, s * 1.5, 0, 0, Math.PI / 2));
  }
  parts.push(move(slab(5.2, 0.7, 0.8, 0.1), 0, 8.5, 0), move(slab(0.7, 1.5, 4.4, 0.12), 0, 9.3, 0));
  const ore = new THREE.SphereGeometry(2.35, 14, 6, 0, TAU, 0, Math.PI / 2).scale(0.92, 0.42, 1).translate(0, 1.35, 0), p = ore.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + noise3(p.getX(i) * 1.4, 2, p.getZ(i) * 1.4) * 0.7);
  ore.computeVertexNormals();
  return { iron: iron(parts), ore };
}

// A pier that fell: drums and corner stones lying where the lake let them settle.
export function ruin({ seed = 1, length = 40, w = 11 }) {
  const r = rng(seed * 67), stones = [], metal = [];
  let x = -length / 2, sink = r.range(-1, 1), lean = 0;
  while (x < length / 2) {
    const l = r.range(5, 9), gap = r() < 0.3 ? r.range(1.5, 5) : 0.15;
    lean += r.range(-0.10, 0.10) + (gap > 1 ? r.range(-0.3, 0.3) : 0);
    stones.push(move(slab(l, w * r.range(0.92, 1), w * r.range(0.92, 1), 0.4, 0.5, r() * 99), x + l / 2, sink, r.range(-0.8, 0.8), lean, r.range(-0.08, 0.08), r.range(-0.09, 0.09)));
    if (r() < 0.35) metal.push(move(slab(2.2, w * 1.12, w * 1.12, 0.2, 0.05, 2), x + l / 2, sink, 0, lean));
    x += l + gap;
    sink += r.range(-1.6, 1);
  }
  for (let i = 0; i < 12; i++) { const s = r.range(1.2, 4); stones.push(move(slab(s * 1.5, s, s * 1.2, 0.3, 0.4, i), r.range(-0.6, 0.6) * length, r.range(-3, 0), r.sign() * r.range(w * 0.6, w * 1.5), r() * 3, r() * 3, r() * 3)); }
  return { stone: stone(stones), iron: iron(metal.length ? metal : [box(1, 1, 1, 0, -4, 0)]) };
}

// A fire bowl on a tripod, tall as a house, to mark a way for people who fly.
export function beacon({ height = 13 } = {}) {
  const metal = [], ring = (r, y) => Array.from({ length: plain ? 8 : 18 }, (_, i) => { const a = (i / (plain ? 8 : 18)) * TAU; return [Math.cos(a) * r, y, -Math.sin(a) * r]; });
  metal.push(loft([ring(0.8, height - 2.6), ring(2.6, height - 1.6), ring(3.5, height), ring(3.7, height + 0.1), ring(3.2, height), ring(2.3, height - 1.2)], { capStart: [0, height - 2.6, 0], capEnd: [0, height - 1.2, 0] }));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; metal.push(leg(a, height)); }
  metal.push(torus(1.7, 0.2, 6, 20).rotateX(Math.PI / 2).translate(0, height * 0.52, 0));
  return { stone: stone([box(7, 1.4, 7, 0, 0.2, 0)], [new THREE.IcosahedronGeometry(2.7, plain ? 0 : 1).scale(1, 0.7, 1).translate(0, height - 0.1, 0)]), iron: iron(metal) };
}
const leg = (a, height) => move(tubeOf(0.26, 0.42, height - 0.6, 7), Math.cos(a) * 1.7, height / 2 - 0.6, -Math.sin(a) * 1.7, Math.sin(a) * 0.13, 0, Math.cos(a) * 0.13);
