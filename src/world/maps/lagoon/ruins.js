import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3, noise3, rng } from '../../setpieces/util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _v = V();

// Cut stone, one block at a time. Every block has worn corners, its own shade and a dark joint.
class Mason {
  constructor(seed) { this.r = rng(seed); this.pos = []; this.nor = []; this.uv = []; this.idx = []; this.hull = []; this.frame = new THREE.Matrix4(); }

  within(m, build) { const was = this.frame.clone(); this.frame.multiply(m); build(); this.frame.copy(was); }

  at(x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1) { return new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), V(s, s, s)); }

  block(x, y, z, w, h, d, { wear = 0.06, turn = 0, solid = false, open = 1, hide = 8 } = {}) {
    const { r } = this, b = Math.min(0.09, w * 0.16, h * 0.2, d * 0.16), shade = r(), m = this.frame.clone().multiply(this.at(x, y, z, turn + (r() - 0.5) * wear * 0.35, (r() - 0.5) * wear * 0.2, (r() - 0.5) * wear * 0.2)), base = this.pos.length / 3, core = V().setFromMatrixPosition(m);
    const c = [];
    for (const [sx, sy, sz] of CORNERS) {
      const chip = r() < 0.14 ? 1 + 3 * r() : 1, X = sx * w / 2, Y = sy * h / 2, Z = sz * d / 2, k = b * chip;
      // Each corner is three points, one per face, pulled in by the chamfer.
      // No chamfer toward a side that is left out, or you would see through the gap.
      const kx = hide >> (sx > 0 ? 0 : 1) & 1 ? 0 : k, ky = hide >> (sy > 0 ? 2 : 3) & 1 ? 0 : k, kz = hide >> (sz > 0 ? 4 : 5) & 1 ? 0 : k;
      c.push([V(X, Y - sy * ky, Z - sz * kz), V(X - sx * kx, Y, Z - sz * kz), V(X - sx * kx, Y - sy * ky, Z)].map((p) => p.applyMatrix4(m)));
    }
    const push = (list, open2) => {
      const n = V().crossVectors(V().subVectors(list[1], list[0]), V().subVectors(list[2], list[0])).normalize(), at = this.pos.length / 3;
      if (n.dot(_v.copy(list[0]).add(list[2]).multiplyScalar(0.5).sub(core)) < 0) { list.reverse(); n.negate(); }
      for (const p of list) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(open2, shade); }
      for (let i = 1; i < list.length - 1; i++) this.idx.push(at, at + i, at + i + 1);
    };
    // `hide` leaves out faces nobody can see: 8 is the underside, 32 the back, 53 all but the top.
    FACES.forEach(([axis, ids], f) => { if (!(hide >> f & 1)) push(ids.map((i) => c[i][axis]), open); });
    for (const [i, j, p, q, f, h] of EDGES) if (!((hide >> f | hide >> h) & 1)) push([c[i][p], c[j][p], c[j][q], c[i][q]], open * 0.62);
    if (solid) this.solid(m, w, h, d);
    return base;
  }

  solid(m, w, h, d) {
    const c = CORNERS.map(([x, y, z]) => V(x * w / 2, y * h / 2, z * d / 2).applyMatrix4(m));
    for (const [, [a, b, e, f]] of FACES) for (const i of [a, b, e, a, e, f]) this.hull.push(c[i].x, c[i].y, c[i].z);
  }

  // A course of blocks from x0 to x1 along the frame's x.
  row(x0, x1, y, z, h, d, size, o = {}) {
    for (let x = x0; x < x1 - 0.1;) { const w = Math.min(x1 - x, size * (0.7 + 0.6 * this.r())); if (w < 0.15) break; if (!(o.gone && this.r() < o.gone)) this.block(x + w / 2, y + h / 2, z, w - 0.03, h - 0.03, d, o); x += w; }
  }

  build(kind = 'temple') {
    const g = new THREE.BufferGeometry(), f = (list, n) => new THREE.Float32BufferAttribute(list, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setIndex(this.idx);
    const solid = new THREE.BufferGeometry();
    solid.setAttribute('position', f(this.hull, 3)); solid.computeVertexNormals();
    return { meshes: [{ kind, geometry: g }], geometry: solid, clearance: 8, coarse: 0.8, lod: 170 };
  }
}
const CORNERS = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
const FACES = [[0, [1, 2, 6, 5]], [0, [0, 4, 7, 3]], [1, [3, 7, 6, 2]], [1, [0, 1, 5, 4]], [2, [4, 5, 6, 7]], [2, [0, 3, 2, 1]]];
// Corner, corner, and the two faces the chamfer joins, wound outward.
const EDGES = [[2, 1, 2, 0], [5, 6, 2, 0], [0, 3, 2, 0], [7, 4, 2, 0], [3, 2, 2, 1], [6, 7, 2, 1], [1, 0, 2, 1], [4, 5, 2, 1], [2, 6, 0, 1], [7, 3, 0, 1], [5, 1, 0, 1], [0, 4, 0, 1]].map((e) => {
  const faces = FACES.map(([, ids], f) => (ids.includes(e[0]) && ids.includes(e[1]) ? f : -1)).filter((f) => f >= 0);
  return [...e, ...faces];
});

// Tower that swells and narrows like a corn cob, seven rings of carved antefixes, half fallen.
function prang(m, h, w, broken = 0) {
  const { r } = m, tiers = 8;
  for (let y = 0; y < h * 0.34; y += 0.72) { const k = w * (1 + 0.10 * (y < 1 ? 1 : 0)); for (const s of [0, 1, 2, 3]) m.within(m.at(0, 0, 0, s * Math.PI / 2), () => { const door = s === 0 && y < h * 0.25; if (door) { m.row(-k / 2, -w * 0.17, y, k / 2 - 0.4, 0.72, 0.8, 1.2, { hide: 40 }); m.row(w * 0.17, k / 2, y, k / 2 - 0.4, 0.72, 0.8, 1.2, { hide: 40 }); } else m.row(-k / 2, k / 2, y, k / 2 - 0.4, 0.72, 0.8, 1.3, { hide: 40 }); }); }
  m.block(0, h * 0.17, 0, w * 0.86, h * 0.34, w * 0.86, { open: 0.05 });
  m.solid(m.frame.clone().multiply(m.at(0, h * 0.3, 0)), w, h * 0.62, w);
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers, y = h * (0.34 + 0.62 * f), k = w * (1.12 - 0.16 * f - 0.78 * f ** 2.2), step = (h * 0.62) / tiers;
    if (broken && t > tiers - 1 - broken) break;
    m.block(0, y + step * 0.30, 0, k, step * 0.6, k, { open: 0.75, hide: 0 }); m.block(0, y + step * 0.70, 0, k * 1.10, step * 0.22, k * 1.10, { hide: 0 }); m.block(0, y + step * 0.92, 0, k * 0.94, step * 0.2, k * 0.94, { open: 0.6, hide: 0 });
    for (const s of [0, 1, 2, 3]) m.within(m.at(0, 0, 0, s * Math.PI / 2), () => { for (const q of [-0.40, -0.14, 0.14, 0.40]) if (r() > 0.16) m.block(q * k, y + step * 0.95, k * 0.52, k * 0.15, step * (0.62 + 0.15 * (Math.abs(q) < 0.2 ? 1 : 0)), 0.22, { hide: 40 }); });
  }
  if (!broken) { m.block(0, h * 0.985, 0, w * 0.24, h * 0.04, w * 0.24); m.block(0, h * 1.03, 0, w * 0.10, h * 0.07, w * 0.10); }
}

// Low wall of carved balusters with a rounded rail.
function balustrade(m, x0, x1, y, z, gone = 0.2) {
  for (let x = x0; x < x1; x += 1.5) { if (m.r() < gone) continue; m.block(x + 0.35, y + 0.42, z, 0.42, 0.84, 0.42); if (m.r() > gone) m.block(x + 0.75, y + 1.02, z, 1.5, 0.36, 0.6, { solid: true }); }
}

// Paving of the start shelf. Its top sits at y = 0 and nothing stands inside the racers' circle.
export function startCourt() {
  const m = new Mason(401), { r } = m;
  for (let x = -17; x < 17; x += 2.1) for (let z = -17; z < 17; z += 2.1) {
    const d = Math.hypot(x + 1, z + 1);
    if (d > 18.4 || (d > 15.5 && r() < 0.4)) continue;
    const split = r() < 0.3;
    if (split) { m.block(x + 0.52, -0.21, z + 1.05, 1.0, 0.4, 2.04, { wear: 0.01, hide: 59 }); m.block(x + 1.57, -0.21, z + 1.05, 1.0, 0.4, 2.04, { wear: 0.01, hide: 59 }); } else m.block(x + 1.05, -0.21, z + 1.05, 2.04, 0.4, 2.04, { wear: 0.01, hide: 59 });
  }
  m.solid(m.at(0, -0.5, 0), 33, 1, 33);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) { const a = s * (0.62 + k * 0.40), x = Math.sin(a) * 17.6, z = -Math.cos(a) * 17.6; m.within(m.at(x, 0, z, -a), () => { m.block(0, 0.35, 0, 1.3, 0.7, 1.3, { solid: true }); if (r() > 0.25) { m.block(0, 1.35, 0, 0.8, 1.3, 0.8, { solid: true }); m.block(0, 2.1, 0, 1.1, 0.3, 1.1); if (r() > 0.4) m.block(0, 2.55, 0, 0.6, 0.6, 0.6); } if (k < 5) { m.block(2.3, 0.28, 0.35, 2.4, 0.5, 0.5, { turn: -0.2 }); m.block(4.7, 0.28, 1.0, 2.2, 0.5, 0.5, { turn: -0.32 }); } }); }
    m.within(m.at(s * 11.5, 0, 14.6, Math.PI - s * 0.5), () => { m.block(0, 0.6, 0, 3.4, 1.2, 3.4, { solid: true }); prang(m, 9.5, 2.5, s > 0 ? 2 : 0); });
  }
  for (let k = 0; k < 5; k++) m.row(-4.5, 4.5, k * 0.42, 15.6 + k * 0.55, 0.42, 0.9, 1.7);
  return m.build();
}

// The temple on the last sandbar. The finish line leads over its court to a gate the forest is taking back.
export function temple() {
  const m = new Mason(431), { r } = m;
  // Three steps of terrace. The court is flat and stays empty for the winners.
  for (const [w, d, y, h] of [[62, 70, -1.6, 2.1], [56, 64, 0.5, 1.1], [50, 58, 1.6, 1.1]]) {
    m.solid(m.at(0, y + h / 2, 0), w, h, d);
    m.block(0, y + h / 2 - 0.05, 0, w - 1.5, h, d - 1.5, { open: 0.12, wear: 0 });
    for (const s of [0, 1, 2, 3]) m.within(m.at(0, 0, 0, s * Math.PI / 2), () => { const long = s % 2 ? d : w, out = (s % 2 ? w : d) / 2; for (let k = 0; k < h - 0.2; k += 0.7) m.row(-long / 2, long / 2, y + k, out - 0.6, 0.7, 1.2 - 0.1 * (k > 0.5 ? 1 : 0), 2.1, { gone: 0.02, hide: 40 }); });
  }
  for (let x = -24; x < 24; x += 2.4) for (let z = -28; z < 28; z += 2.4) if (r() > 0.03) m.block(x + 1.2, 2.6, z + 1.2, 2.35, 0.3, 2.35, { wear: 0.012, hide: 59 });
  for (let k = 0; k < 6; k++) m.within(m.at(0, 0, 0), () => m.row(-7, 7, -1.4 + k * 0.7, 36.8 - k * 1.05, 0.7, 1.3, 2.2, { solid: k % 2 === 0 }));
  for (const s of [-1, 1]) { balustrade(m, 9, 24, 2.7, 0, 1); m.within(m.at(s * 24, 0, 0, Math.PI / 2), () => balustrade(m, -26, 26, 2.7, 0, 0.22)); m.within(m.at(0, 0, 28), () => balustrade(m, s > 0 ? 9 : -23, s > 0 ? 23 : -9, 2.7, 0, 0.2)); }
  for (const [x, z, h, b] of [[-21, 24, 13, 0], [21, 24, 13, 2], [-22, -4, 10, 3], [22, -5, 11, 0]]) m.within(m.at(x, 2.7, z, x > 0 ? -Math.PI / 2 : Math.PI / 2), () => prang(m, h, 3.4, b));
  // Rows of columns, most of them stumps.
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const z = 17 - k * 7.4, whole = r() > 0.55, h = whole ? 6.5 : 1 + 3.4 * r(); m.within(m.at(s * 17, 2.7, z), () => { m.block(0, 0.3, 0, 1.7, 0.6, 1.7, { solid: true }); for (let y = 0.6; y < h; y += 1.05) m.block(0, y + 0.52, 0, 1.05 - y * 0.02, 1.02, 1.05 - y * 0.02, { wear: 0.1, solid: true }); if (whole) m.block(0, h + 0.3, 0, 1.7, 0.5, 1.7); }); }
  // Gate: a passage between towers with a face looking back at the finish.
  for (const s of [-1, 1]) for (const z of [26, -4]) m.block(s * 22.5, 3.2, z, 1.8, 1.0, 1.8, { hide: 0 });
  m.within(m.at(0, 2.7, -31), () => {
    for (const s of [-1, 1]) { for (let y = 0; y < 13; y += 0.95) { const w = 7.5 - y * 0.12; for (const z of [-3.2, 3.2]) m.row(s > 0 ? 4.2 : -4.2 - w, s > 0 ? 4.2 + w : -4.2, y, z, 0.95, 1.3, 1.8, { gone: y > 9 ? 0.10 : 0.01 }); m.within(m.at(s * (4.2 + w), 0, 0, Math.PI / 2), () => m.row(-3.8, 3.8, y, 0, 0.95, 1.2, 1.8, { gone: y > 9 ? 0.10 : 0 })); m.within(m.at(s * 4.2, 0, 0, Math.PI / 2), () => m.row(-3.8, 3.8, y, 0, 0.95, 1.2, 1.8)); } m.solid(m.frame.clone().multiply(m.at(s * 7.9, 6.5, 0)), 7.5, 13, 7.6); m.block(s * 7.9, 6, 0, 6.4, 12.6, 5.4, { open: 0.04 }); m.within(m.at(s * 9, 13, 0), () => prang(m, 13, 5.2, s > 0 ? 3 : 1)); }
    for (let k = 0; k < 5; k++) m.block(0, 11.2 + k * 1.3, 0, 10.5 - k * 1.5, 1.25, 7.2 - k * 0.7, { solid: k === 0, hide: 0 });
    m.within(m.at(0, 16.8, 0), () => { prang(m, 17, 6.4, 0); face(m); });
  });
  for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = 27 + 12 * r(), x = Math.sin(a) * d, z = Math.cos(a) * d * 1.1; if (Math.abs(x) < 10 && z > 0) continue; const s = 0.5 + 1.3 * r() ** 2; m.block(x, Math.max(-0.4, 2.2 - (Math.max(Math.abs(x) - 24, Math.abs(z) - 28) > 0 ? 2.2 : 0)) + s * 0.3, z, s * 1.4, s, s, { turn: r() * 3, wear: 1.6 }); }
  const built = m.build();
  // Fig roots pour over the gate.
  const roots = figRoots();
  built.meshes.push({ kind: 'root', geometry: roots });
  return built;
}

// The great tower on the rock behind the court: what you fly at down the last straight.
export const SUMMIT = { z: -3062, y: 35 };
export function summit() {
  const m = new Mason(577);
  for (const [w, y, h] of [[36, -3, 4.2], [31, 1.2, 2.4], [26, 3.6, 2.4]]) {
    m.solid(m.at(0, y + h / 2, 0), w, h, w);
    m.block(0, y + h / 2 - 0.1, 0, w - 1.6, h, w - 1.6, { open: 0.8, wear: 0, hide: 8 });
    for (const s of [0, 1, 2, 3]) m.within(m.at(0, 0, 0, s * Math.PI / 2), () => { for (let k = 0; k < h - 0.3; k += 1.2) m.row(-w / 2, w / 2, y + k, w / 2 - 0.9, 1.2, 1.8, 3.4, { gone: 0.03, hide: 40 }); });
  }
  m.within(m.at(0, 6, 0, 0, 0, 0, 3.8), () => { prang(m, 16.5, 5.6, 0); m.within(m.at(0, -1.2, 0), () => face(m)); });
  for (const [x, z, h, b] of [[-14, 14, 1.25, 0], [14, 14, 1.25, 0], [-14, -13, 1.1, 1], [14, -13, 1.15, 0]]) m.within(m.at(x, 1, z, 0, 0, 0, h), () => prang(m, 13, 4.2, b));
  for (const s of [-1, 1]) for (const [x, z] of [[15, 21], [19.5, 4]]) m.block(s * x, 2.6, z, 3.2, 1.6, 3.2, { hide: 0 });
  // Kept clean by the people of the bay: pale stone, hardly any moss. The surface reads that from uv.y above 2.
  m.uv = m.uv.map((v, i) => (i % 2 ? v + 2 : v));
  return { ...m.build(), coarse: 2.2, lod: 260 };
}

// A calm stone face, carved out of the tower by height.
function face(m) {
  const n = 44, w = 6.6, h = 8.2, base = m.pos.length / 3, high = [];
  const bump = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const x = (j / n - 0.5) * 2, y = (i / n - 0.5) * 2, X = Math.abs(x);
    let z = 2.5 * Math.sqrt(Math.max(0, 1 - 0.80 * x * x - 0.46 * y * y));
    z += 0.95 * bump(x, y, 0, -0.02, 0.10, 0.26) + 0.55 * bump(x, y, 0, -0.20, 0.20, 0.09) + 0.42 * bump(X, y, 0.40, 0.04, 0.24, 0.13); // nose, cheeks
    z += -0.62 * bump(X, y, 0.36, 0.22, 0.24, 0.065) + 0.42 * bump(X, y, 0.36, 0.205, 0.19, 0.045) + 0.46 * bump(X, y, 0.36, 0.345, 0.30, 0.05); // eyes, brows
    z += 0.62 * bump(x, y, 0, -0.425, 0.36, 0.045) + 0.56 * bump(x, y, 0, -0.545, 0.29, 0.055) - 0.62 * bump(x, y, 0, -0.485, 0.42, 0.018) + 0.30 * bump(X, y, 0.42, -0.43, 0.07, 0.07) + 0.5 * bump(x, y, 0, -0.80, 0.26, 0.12); // lips, chin
    if (y > 0.50) z += 0.42 + 0.16 * Math.cos(x * 26) + 0.30 * (y > 0.62 && y < 0.72 ? 1 : 0); // crown
    high.push(z - 0.07 * noise3(x * 6, y * 6, 2));
  }
  const z = (i, j) => high[Math.max(0, Math.min(n, i)) * (n + 1) + Math.max(0, Math.min(n, j))], q = new THREE.BufferGeometry(), pos = [], idx = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) pos.push(...V((j / n - 0.5) * w, 4.9 + (i / n - 0.5) * h, 3.3 + z(i, j)).applyMatrix4(m.frame).toArray());
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals();
  m.pos.push(...pos); m.nor.push(...q.attributes.normal.array);
  // Hollows stay dark, whatever the sun does.
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const mean = (z(i - 3, j) + z(i + 3, j) + z(i, j - 3) + z(i, j + 3)) / 4; m.uv.push(Math.max(0.12, Math.min(1, 0.72 + (z(i, j) - mean) * 2.1)), 0.9); }
  for (const i of idx) m.idx.push(base + i);
}

function figRoots() {
  const r = rng(77), parts = [];
  const tube = (points, radius, sides = 7) => {
    const curve = new THREE.CatmullRomCurve3(points), n = points.length * 4, g = new THREE.TubeGeometry(curve, n, 1, sides), p = g.attributes.position, q = V();
    for (let i = 0; i <= n; i++) { curve.getPointAt(i / n, q); const k = radius(i / n); for (let s = 0; s <= sides; s++) { const at = i * (sides + 1) + s, w = k * (0.8 + 0.45 * noise3(p.getX(at) * 0.9, p.getY(at) * 0.35, p.getZ(at) * 0.9 + s)); p.setXYZ(at, q.x + (p.getX(at) - q.x) * w, q.y + (p.getY(at) - q.y) * w, q.z + (p.getZ(at) - q.z) * w); } }
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [0.55 + 0.45 * Math.min(1, (p.getY(i) - 2) / 10), r()]).flat(), 2));
    parts.push(g);
  };
  const crown = V(9.5, 17.5, -28.4);
  tube([V(8.8, 13, -28.2), V(9.4, 18, -28.6), V(10.4, 24, -29.4), V(12, 30, -30)], (t) => 1.7 - 0.8 * t, 11);
  for (const [dx, dy, dz] of [[-6, 9, 3], [3, 10, 5], [7, 8, -3], [-3, 11, -5]]) tube([V(10.6, 25, -29.4), V(10.6 + dx * 0.4, 25 + dy * 0.6, -29.4 + dz * 0.4), V(10.6 + dx, 25 + dy, -29.4 + dz)], (t) => 0.75 * (1 - 0.75 * t), 6);
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * 6.283, out = 3.2 + 2.2 * r(), front = Math.cos(a) > -0.2, x = crown.x + Math.sin(a) * out, z = front ? -26.6 + 0.3 * r() : -35.6, top = 15.6 + r();
    const pts = [V(crown.x + Math.sin(a) * 1.2, 18.5, crown.z + Math.cos(a) * 1.1), V(x * 0.96 + 0.4, top, z)];
    let px = x, py = top;
    while (py > 2.6) { py -= 2.2 + 1.6 * r(); px += (r() - 0.5) * 2.1; pts.push(V(px, Math.max(2.55, py), z + (front ? 0.45 + 0.25 * r() : -0.4))); }
    pts.push(V(px + (r() - 0.5) * 3, 2.7, z + (front ? 3 + 3 * r() : -2)));
    tube(pts, (t) => (0.52 + 0.3 * r()) * (1 - 0.55 * t) + 0.08, 6);
  }
  return mergeGeometries(parts);
}
