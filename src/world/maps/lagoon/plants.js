import * as THREE from 'three';
import { rng } from '../../setpieces/util.js';
import { CELLS } from './leaves.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

// Collects quads and strips cut from the leaf sheet. Every vertex carries `aLeaf`:
// how much light reaches it, a colour seed, how far the wind moves it, and whether it is wood.
class Plant {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.leaf = []; this.idx = []; }

  vertex(p, n, u, v, cell, leaf) {
    const [u0, v0, u1, v1] = CELLS[cell];
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z);
    this.uv.push(u0 + (u1 - u0) * (0.01 + 0.98 * u), v0 + (v1 - v0) * (0.02 + 0.96 * v));
    this.leaf.push(...leaf);
    return this.pos.length / 3 - 1;
  }

  // A card at `at`, facing `face`, lit as part of a ball around `core`.
  card(at, face, size, spin, cell, core, leaf) {
    const side = V().crossVectors(Math.abs(face.y) > 0.95 ? V(1, 0, 0) : UP, face).normalize(), up = V().crossVectors(face, side), a = V().copy(side).multiplyScalar(Math.cos(spin)).addScaledVector(up, Math.sin(spin)), b = V().crossVectors(face, a);
    const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => {
      const p = V().copy(at).addScaledVector(a, x * size / 2).addScaledVector(b, y * size / 2), n = V().subVectors(p, core).normalize().addScaledVector(UP, 0.35).normalize();
      return this.vertex(p, n, x * 0.5 + 0.5, y * 0.5 + 0.5, cell, leaf);
    });
    this.idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  }

  // A strip along `points`, `wide` across, folded into a shallow V so it never goes edge-on.
  strip(points, across, wide, fold, cell, leafAt) {
    const base = this.pos.length / 3, n = points.length - 1;
    points.forEach((p, i) => {
      const t = i / n, along = V().subVectors(points[Math.min(n, i + 1)], points[Math.max(0, i - 1)]).normalize(), side = V().copy(across).addScaledVector(along, -across.dot(along)).normalize(), up = V().crossVectors(side, along).normalize();
      if (up.y < 0) up.negate();
      const w = wide / 2, drop = (typeof fold === 'function' ? fold(t) : fold) * w;
      for (const k of [-1, 0, 1]) this.vertex(V().copy(p).addScaledVector(side, k * w).addScaledVector(up, k ? -drop : 0), V().copy(up).addScaledVector(side, k * 0.45).normalize(), t, k * 0.5 + 0.5, cell, leafAt(t, k));
    });
    for (let i = 0; i < n; i++) for (const k of [0, 1]) { const a = base + i * 3 + k; this.idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  }

  trunk(points, radius, sides) {
    const base = this.pos.length / 3, n = points.length - 1;
    points.forEach((p, i) => { for (let s = 0; s <= sides; s++) { const a = (s / sides) * Math.PI * 2, d = V(Math.cos(a), 0, Math.sin(a)); this.vertex(V().copy(p).addScaledVector(d, radius(i / n)), d, s / sides, (i * 0.7) % 1, 'bark', [0.55 + 0.45 * (i / n), 0.5, 0.35 * (i / n) ** 2, 1]); } });
    for (let i = 0; i < n; i++) for (let s = 0; s < sides; s++) { const a = base + i * (sides + 1) + s, b = a + sides + 1; this.idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }

  build() {
    const g = new THREE.BufferGeometry(), f = (list, n) => new THREE.Float32BufferAttribute(list, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('aLeaf', f(this.leaf, 4));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// A crown made of leafy balls set round a few limbs. `cards` per ball.
function broadleaf(seed, far) {
  const r = rng(seed), p = new Plant(), tall = 7 + 3 * r(), lean = V((r() - 0.5) * 2.4, 0, (r() - 0.5) * 2.4), balls = far ? 5 : 11, cards = far ? 2 : 5;
  const steps = far ? 1 : 4, stem = Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps; return V(lean.x * t * t, tall * t * 0.86, lean.z * t * t); });
  p.trunk(stem, (t) => 0.30 * (1 - 0.6 * t) + 0.25 * (1 - t) ** 6, far ? 3 : 6);
  for (let i = 0; i < balls; i++) {
    const a = i * 2.4 + r(), d = i ? (1.5 + 2.5 * Math.sqrt(i / balls)) : 0, core = V(lean.x + Math.cos(a) * d, tall + 1.6 - d * 0.42 + (r() - 0.3) * 1.3, lean.z + Math.sin(a) * d), size = (far ? 5.0 : 3.5) * (0.85 + 0.35 * r()), hue = r();
    if (!far && i % 2 === 0) p.trunk([stem[3], V().lerpVectors(stem[4], core, 0.55), core], (t) => 0.12 * (1 - 0.7 * t), 3);
    for (let k = 0; k < cards; k++) {
      const q = V(r() - 0.5, (r() - 0.35) * 0.9, r() - 0.5).normalize(), at = V().copy(core).addScaledVector(q, size * 0.24);
      p.card(at, V().copy(q).addScaledVector(UP, 0.5).normalize(), size, r() * 6.3, r() < 0.5 ? 'spray' : 'tuft', V(lean.x, tall - 0.9, lean.z), [0.42 + 0.58 * Math.min(1, Math.max(0, (at.y - tall + 1.6) / 4.2)), hue, 0.55 + 0.45 * r(), 0]);
    }
  }
  return p.build();
}

function bush(seed, far) {
  const r = rng(seed), p = new Plant(), cards = far ? 4 : 11;
  for (let i = 0; i < cards; i++) {
    const a = i * 2.4 + r() * 0.6, up = 0.15 + 0.85 * r(), q = V(Math.cos(a) * (1.15 - up * 0.75), up, Math.sin(a) * (1.15 - up * 0.75)).normalize(), at = V().copy(q).multiplyScalar(far ? 0.75 : 1.0).multiply(V(1.15, 0.85, 1.15));
    p.card(at, q, (far ? 3.0 : 2.1) * (0.8 + 0.5 * r()), r() * 6.3, i % 3 ? 'spray' : 'tuft', V(0, -1.1, 0), [0.40 + 0.60 * up, r(), 0.25 + 0.35 * up, 0]);
  }
  return p.build();
}

function palm(seed, far) {
  const r = rng(seed), p = new Plant(), tall = 8.5 + 4.5 * r(), bow = 1.4 + 3.4 * r(), segs = far ? 3 : 8, count = far ? 9 : 16;
  const stem = Array.from({ length: segs + 1 }, (_, i) => { const t = i / segs; return V(bow * (t ** 1.7), tall * t, 0.5 * Math.sin(t * 2.5)); }), top = stem.at(-1);
  p.trunk(stem, (t) => 0.15 + 0.07 * (1 - t) + 0.17 * (1 - t) ** 9, far ? 3 : 7);
  for (let i = 0; i < count; i++) {
    const t = i / count, a = i * 2.4 + r() * 0.3, rise = 1.15 - 1.75 * t + (r() - 0.5) * 0.2, long = (3.9 + 1.0 * r()) * (1 - 0.18 * Math.max(0, rise - 0.7)), out = V(Math.cos(a), 0, Math.sin(a)), n = far ? 3 : 6;
    const points = Array.from({ length: n + 1 }, (_, k) => { const s = k / n, bend = rise * s - (1.05 + 0.3 * t) * s * s * 0.95; return V().copy(top).addScaledVector(out, long * (s - 0.16 * s * s * Math.abs(rise))).addScaledVector(UP, long * bend * 0.72 + 0.1); });
    p.strip(points, V(-out.z, 0, out.x), 2.0, (s) => 0.32 + 0.5 * s, 'frond', (s) => [0.55 + 0.45 * (1 - t), 0.25 + 0.5 * r(), 0.45 + 0.75 * s, 0]);
  }
  // Last year's fronds hang dead against the stem.
  if (!far) for (let i = 0; i < 4; i++) { const a = i * 1.7 + r(), out = V(Math.cos(a), 0, Math.sin(a)); p.strip([0, 1, 2, 3].map((k) => V().copy(top).addScaledVector(out, 0.2 + 0.32 * k).addScaledVector(UP, -0.1 - k * 0.72)), V(-out.z, 0, out.x), 1.0, 0.4, 'frond', () => [0.5, 1.4, 0.3, 0]); }
  return p.build();
}

// Broad arching leaves from one crown: banana, bird's-nest fern, or fern.
function rosette(seed, far, cell, long, wide) {
  const r = rng(seed), p = new Plant(), count = far ? 5 : 10, n = far ? 2 : 4;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + r() * 0.5, rise = 0.55 + 0.8 * r(), l = long * (0.7 + 0.5 * r()), out = V(Math.cos(a), 0, Math.sin(a));
    p.strip(Array.from({ length: n + 1 }, (_, k) => { const s = k / n; return V().addScaledVector(out, l * (0.05 + 0.82 * s)).addScaledVector(UP, l * (rise * s - 0.95 * s * s)); }), V(-out.z, 0, out.x), wide * (far ? 1.4 : 1), 0.35, cell, (s) => [0.5 + 0.5 * s, r(), 0.2 + 0.7 * s, 0]);
  }
  return p.build();
}

// Hangs from the origin, leaning on whatever stands behind it (toward -Z).
function curtain(seed, far, cell, long, wide) {
  const r = rng(seed), p = new Plant(), sheets = far ? 1 : 3, n = far ? 2 : 5;
  for (let i = 0; i < sheets; i++) {
    const x = (i - (sheets - 1) / 2) * wide * 0.52, l = long * (0.62 + 0.45 * r()), lift = 0.35 + 0.3 * r();
    p.strip(Array.from({ length: n + 1 }, (_, k) => { const s = k / n; return V(x + Math.sin(s * 2 + i) * 0.2, 0.35 - l * s + 0.5 * Math.sin(Math.min(1, s * 5) * 1.57), lift * Math.sin(Math.min(1, s * 4) * 1.57) + (i % 2) * 0.22); }), V(1, 0, 0), wide * (far ? 1.7 : 0.95), 0.18, cell, (s) => [0.62 + 0.38 * (1 - s), r(), 0.12 + 0.7 * s * s, cell === 'root' ? 1 : 0]);
  }
  return p.build();
}

const KINDS = {
  treeA: (far) => broadleaf(3, far), treeB: (far) => broadleaf(8, far), treeC: (far) => broadleaf(14, far), bushA: (far) => bush(5, far), bushB: (far) => bush(9, far),
  palmA: (far) => palm(2, far), palmB: (far) => palm(7, far), palmC: (far) => palm(12, far), banana: (far) => rosette(4, far, 'blade', 3.1, 0.85), fern: (far) => rosette(6, far, 'fern', 1.8, 0.75),
  vine: (far) => curtain(11, far, 'vine', 7, 1.9), root: (far) => curtain(13, far, 'root', 6, 1.3),
};
export const PLANT_NAMES = Object.keys(KINDS);
export const plantGeometry = (name, far) => KINDS[name](far);
