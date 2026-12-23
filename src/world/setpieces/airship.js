import * as THREE from 'three';
import { MeshBuilder, TAU, bump, clamp, curve, dataTexture, fbm3, hash3, lerp, noise3, normalFromHeight, rng, smoothstep } from './util.js';
import { made } from '../../core/made.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// Linear colours, multiplied by the textures.
const OAK = [0.30, 0.165, 0.080], DARK = [0.115, 0.060, 0.034], PALE = [0.42, 0.27, 0.15], ROPE = [0.50, 0.38, 0.23];
const CANVAS = [0.70, 0.595, 0.43], OCHRE = [0.52, 0.225, 0.055], TEAL = [0.035, 0.155, 0.165], GOLD = [0.80, 0.47, 0.12];
const BRONZE = [0.60, 0.285, 0.092], AGED = [0.31, 0.150, 0.062];

// Envelope. t runs nose to tail, a around from the top.
const GORES = 18;
const LENGTH = 43;
const girth = curve([[0, 0], [0.012, 1.15], [0.04, 2.35], [0.1, 3.85], [0.2, 5.25], [0.33, 6.1], [0.45, 6.25], [0.6, 5.75], [0.76, 4.35], [0.9, 2.45], [0.97, 1.35], [1, 0.75]]);
const HOOPS = [0.13, 0.235, 0.34, 0.445, 0.55, 0.655, 0.76, 0.865];
const axisY = (t) => 5.4 + 1.5 * (t - 0.42) ** 2 * 4;
function envelope(t, a, off = 0) {
  const g = (((a / TAU) * GORES) % 1 + 1) % 1;
  let r = girth(t) * (0.985 + 0.045 * (1 - (2 * g - 1) ** 2));
  for (const h of HOOPS) r -= 0.13 * bump((t - h) * LENGTH, 0, 0.34) * smoothstep(0, 3, r);
  r += off;
  return V(Math.sin(a) * r * 1.03, axisY(t) + Math.cos(a) * r * 0.97, (t - 0.5) * LENGTH);
}

// Hull. t runs bow to stern, s from keel to gunwale.
const beam = curve([[0, 0.14], [0.05, 1.2], [0.13, 2.45], [0.28, 3.75], [0.48, 4.2], [0.7, 4.0], [0.86, 3.5], [1, 2.95]]);
const keel = curve([[0, -9.6], [0.06, -11.6], [0.16, -13.2], [0.45, -13.9], [0.78, -13.5], [0.92, -12.4], [1, -11.2]]);
const sheer = curve([[0, -5.7], [0.14, -7.0], [0.34, -7.9], [0.52, -8.05], [0.74, -7.45], [1, -6.1]]);
const fullness = curve([[0, 1.05], [0.15, 0.72], [0.35, 0.44], [0.7, 0.44], [1, 0.62]]);
const BOW = -14.2, STERN = 12.4;
function hull(t, s, side = 1, off = 0) {
  const raw = (u, v) => {
    const y = lerp(keel(u), sheer(u), v);
    const w = beam(u) * Math.pow(clamp(v, 0.0001), fullness(u)) * (1 - 0.07 * smoothstep(0.7, 1.15, v));
    const rise = y - keel(u);
    return V(w, y, lerp(BOW, STERN, u) - rise * 0.62 * (1 - u) ** 7 + rise * 0.24 * u ** 9);
  };
  const p = raw(t, s);
  if (off) {
    const n = raw(Math.min(t + 0.01, 1), s).sub(raw(Math.max(t - 0.01, 0), s)).cross(raw(t, s + 0.02).sub(raw(t, Math.max(s - 0.02, 0.0001)))).normalize();
    if (n.x < 0) n.negate();
    p.addScaledVector(n, off);
  }
  p.x *= side;
  return p;
}
const DECK_DROP = 1.0, CASTLE_T = 0.735, CASTLE_H = 3.1;
const deckY = (t) => sheer(t) - DECK_DROP;
const castleTop = (t, k = 1) => {
  const p = hull(t, 1);
  return V(p.x * (1 - 0.11 * k), p.y + CASTLE_H * k, p.z + 0.35 * k * smoothstep(0.9, 1, t));
};

function bevelBox(sx, sy, sz, c) {
  const b = new MeshBuilder();
  const h = [sx / 2, sy / 2, sz / 2];
  const ids = new Int32Array(24);
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [1, -1]) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3;
      const k = [];
      for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const e = [0, 0, 0], n = [0, 0, 0];
        e[axis] = sign * h[axis];
        e[u] = p * (h[u] - c);
        e[v] = q * (h[v] - c);
        n[axis] = sign;
        const id = b.vertex(V(...e), V(...n), e[u] * 0.25, 0.02 + ((e[v] / h[v]) * 0.5 + 0.5) * 0.085);
        ids[((e[0] > 0) | ((e[1] > 0) << 1) | ((e[2] > 0) << 2)) * 3 + axis] = id;
        k.push(id);
      }
      if (sign > 0) b.index.push(k[0], k[1], k[2], k[0], k[2], k[3]);
      else b.index.push(k[0], k[2], k[1], k[0], k[3], k[2]);
    }
  }
  const P = b.position;
  const tri = (A, B, C) => {
    const m = [A, B, C].map((i) => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
    const n = m[1].clone().sub(m[0]).cross(m[2].clone().sub(m[0]));
    if (n.dot(m[0].add(m[1]).add(m[2])) > 0) b.index.push(A, B, C);
    else b.index.push(A, C, B);
  };
  for (let id = 0; id < 8; id++) {
    tri(ids[id * 3], ids[id * 3 + 1], ids[id * 3 + 2]);
    for (let axis = 0; axis < 3; axis++) {
      if (id & (1 << axis)) continue;
      const to = id | (1 << axis), u = (axis + 1) % 3, v = (axis + 2) % 3;
      tri(ids[id * 3 + u], ids[to * 3 + u], ids[id * 3 + v]);
      tri(ids[to * 3 + u], ids[to * 3 + v], ids[id * 3 + v]);
    }
  }
  return b.build();
}

// Lattice positions with doubled lines at the cuts, so vertex colours change without a blur.
function crisp(n, cuts, map = (u) => u) {
  const out = Array.from({ length: n + 1 }, (_, i) => map(i / n)).filter((x) => cuts.every((c) => Math.abs(x - c) > 0.25 / n));
  for (const c of cuts) out.push(c - 1e-7, c + 1e-7);
  return out.sort((a, b) => a - b);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _one = V(1, 1, 1);
const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => _m.compose(V(x, y, z), _q.setFromEuler(new THREE.Euler(rx, ry, rz)), V(s, s, s)).clone();
const between = (a, b) => {
  const d = b.clone().sub(a);
  return _m.compose(a.clone().add(b).multiplyScalar(0.5), _q.setFromUnitVectors(UP, d.clone().normalize()), _one).clone();
};
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const lathe = (pts, segments) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segments);

function buildHull(wood, bronze, glow, lights) {
  const R = rng(818);
  const STRAKES = 13, rows = 40;
  const ts = Array.from({ length: rows + 1 }, (_, i) => (i / rows) ** 1.12);
  for (const side of [1, -1]) {
    const toward = V(side, -0.15, 0);
    for (let k = 0; k < STRAKES; k++) {
      const s0 = k / STRAKES, s1 = (k + 1) / STRAKES;
      const tone = 0.8 + 0.34 * R(), row = (k * 3 + (side > 0 ? 0 : 5)) % 8;
      const base = mix(k > STRAKES - 4 ? OAK : DARK, OAK, k > 7 ? 1 : k / 14);
      const shift = R() * 7;
      wood.grid(rows, 1, (u, v) => {
        const p = hull(u, lerp(s0, s1, v), side, v < 0.5 ? 0.13 : 0.02);
        const wet = 0.62 + 0.38 * smoothstep(-13.5, -9, p.y);
        p.color = dim(base, tone * wet * (v < 0.5 ? 1.08 : 0.72));
        p.uv = [p.z * 0.25 + shift, (row + 0.06 + 0.88 * v) / 8];
        return p;
      }, { us: ts, toward });
      if (k) {
        wood.grid(rows, 1, (u, v) => {
          const p = hull(u, s0, side, v * 0.13);
          p.color = dim(base, 0.35);
          p.uv = [p.z * 0.25, (row + 0.5) / 8];
          return p;
        }, { us: ts, toward: V(0, -1, 0) });
      }
    }
    // Inside of the bulwark.
    wood.grid(26, 1, (u, v) => {
      const t = lerp(0.02, CASTLE_T, u), y = lerp(deckY(t), sheer(t), v), s = (y - keel(t)) / (sheer(t) - keel(t));
      const p = hull(t, s, side, -0.12);
      p.color = dim(OAK, 0.8);
      p.uv = [p.z * 0.25, v * 0.25];
      return p;
    }, { toward: V(-side, 0, 0) });
    // Castle walls carry on upward from the gunwale.
    wood.grid(10, 4, (u, v) => {
      const t = lerp(CASTLE_T, 1, u), p = castleTop(t, v);
      p.x *= side;
      p.color = dim(OAK, 0.95 - 0.2 * v);
      p.uv = [p.z * 0.25, v * 0.75];
      return p;
    }, { toward: V(side, 0, 0) });
    // Wales, cap rail and castle cornice.
    const run = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
    const outward = V(side, 0.1, 0);
    wood.sweep(run(30, (u) => hull(u, 0.62, side, 0.2)), outward, 0.36, 0.32, { color: DARK });
    wood.sweep(run(30, (u) => hull(u, 0.845, side, 0.18)), outward, 0.32, 0.3, { color: DARK });
    wood.sweep(run(30, (u) => hull(lerp(0, 1, u), 1, side, 0.05)), outward, 0.2, 0.5, { color: DARK });
    bronze.sweep(run(30, (u) => hull(u, 0.735, side, 0.17)), outward, 0.1, 0.16, { color: BRONZE });
    wood.sweep(run(8, (u) => {
      const p = castleTop(lerp(CASTLE_T - 0.01, 1, u));
      p.x = (p.x + 0.12) * side;
      return p;
    }), outward, 0.24, 0.42, { color: DARK });
    // Bronze ribs clasping the planks, with a boss where each meets the wale.
    for (const t of [0.09, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92]) {
      const pts = run(STRAKES, (u) => hull(t, u, side, 0.15));
      const off = run(STRAKES, (u) => hull(t, u, side, 1.15));
      bronze.sweep(pts, (i) => off[i].clone().sub(pts[i]), 0.34, 0.24, { color: AGED });
      const boss = hull(t, 0.62, side, 0.3);
      bronze.add(new THREE.SphereGeometry(0.21, 6, 4), at(boss.x, boss.y, boss.z), { color: BRONZE });
    }
    // Round ports below the rail.
    for (const t of [0.26, 0.38, 0.5, 0.62]) {
      const p = hull(t, 0.735, side, 0.26), q = hull(t, 0.735, side, 1.26).sub(p).normalize();
      const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), q), _one);
      bronze.add(new THREE.TorusGeometry(0.36, 0.085, 5, 14), m, { color: BRONZE });
      glow.add(new THREE.CircleGeometry(0.33, 12), m, { aHeat: 0.75 });
      lights.push([p.x + q.x * 0.6, p.y, p.z, 0.35]);
    }
  }

  // Keel, stem and the bronze shoe over the forefoot.
  const spine = Array.from({ length: 27 }, (_, i) => hull(1 - i / 26, 0));
  const stem = Array.from({ length: 8 }, (_, i) => hull(0, (i + 1) / 8));
  for (const p of [...spine, ...stem]) p.x = 0;
  const line = [...spine, ...stem, V(0, -4.9, -17.4)];
  const down = (i) => {
    const d = line[Math.min(i + 1, line.length - 1)].clone().sub(line[Math.max(i - 1, 0)]);
    return V(0, d.z, -d.y).normalize();
  };
  wood.sweep(line, down, 0.64, 0.75, { color: DARK });
  bronze.sweep(line.slice(20, 34).map((p, i) => p.clone().addScaledVector(down(i + 20), 0.16)), (i) => down(i + 20), 0.72, (k) => 0.08 + 0.55 * smoothstep(0, 0.25, k), { color: BRONZE });

  // Fiddlehead scroll at the bow.
  const scroll = Array.from({ length: 34 }, (_, i) => {
    const k = i / 33, a = -0.5 + k * TAU * 1.55, r = 1.25 * (1 - k) ** 1.1 + 0.14;
    return V(0, -4.35 + Math.sin(a) * r + 0.35, -17.9 - Math.cos(a) * r + 0.4);
  });
  bronze.tube(scroll, (k) => 0.3 - 0.17 * k, 7, { color: BRONZE });

  // Deck with a camber, castle roof, front wall and transom.
  wood.grid(24, 6, (u, v) => {
    const t = lerp(0.015, CASTLE_T, u), w = v * 2 - 1, y = deckY(t);
    const p = hull(t, (y - keel(t)) / (sheer(t) - keel(t)), 1, -0.1);
    p.x *= w;
    p.y += 0.14 * (1 - w * w);
    p.color = dim(PALE, 0.72 + 0.28 * (1 - w ** 6));
    p.uv = [p.z * 0.25, p.x * 0.25];
    return p;
  }, { toward: UP });
  wood.grid(8, 6, (u, v) => {
    const p = castleTop(lerp(CASTLE_T - 0.012, 1, u)), w = v * 2 - 1;
    p.x *= w;
    p.y += 0.12 * (1 - w * w);
    p.color = dim(PALE, 0.85);
    p.uv = [p.z * 0.25, p.x * 0.25];
    return p;
  }, { toward: UP });
  wood.grid(3, 4, (u, v) => {
    const y = lerp(deckY(CASTLE_T), castleTop(CASTLE_T).y, u), w = v * 2 - 1, p = castleTop(CASTLE_T);
    return Object.assign(V(p.x * 1.05 * w, y, p.z), { color: dim(OAK, 0.8), uv: [y * 0.25, w * p.x * 0.25] });
  }, { toward: V(0, 0, -1) });
  const door = castleTop(CASTLE_T).z - 0.08, floor = deckY(CASTLE_T) + 0.14;
  wood.add(bevelBox(1.5, 2.5, 0.14, 0.04), at(0, floor + 1.25, door), { color: DARK });
  bronze.add(new THREE.TorusGeometry(0.16, 0.035, 4, 10), at(0.45, floor + 1.2, door - 0.12), { color: BRONZE });
  for (const x of [-1.75, 1.75]) {
    glow.add(new THREE.PlaneGeometry(0.8, 1.0), at(x, floor + 1.6, door + 0.02, 0, Math.PI), { aHeat: 0.8 });
    frame(bronze, V(x, floor + 1.1, door), V(1, 0, 0), UP, 0.8, 1.0, false);
    lights.push([x, floor + 1.6, door - 0.7, 0.5]);
  }
  // Hull transom, then the great cabin above it.
  wood.grid(8, 6, (u, v) => {
    const p = hull(1, u, 1, 0.05), w = v * 2 - 1;
    p.x *= w;
    p.color = dim(mix(DARK, OAK, u), 0.95);
    p.uv = [p.x * 0.25, p.y * 0.25];
    return p;
  }, { toward: V(0, 0, 1) });
  wood.grid(3, 6, (u, v) => {
    const p = castleTop(1, u), w = v * 2 - 1;
    p.x *= w;
    p.color = dim(OAK, 0.9);
    p.uv = [p.x * 0.25, p.y * 0.25];
    return p;
  }, { toward: V(0, 0, 1) });
  const sternZ = (k) => castleTop(1, k).z;
  for (const x of [-1.86, -0.62, 0.62, 1.86]) {
    const y0 = sheer(1) + 0.6, lean = 0.35 / CASTLE_H, up = V(0, 1, lean).normalize();
    const origin = V(x, y0, sternZ(0.2) + 0.07);
    archPane(glow, origin, V(1, 0, 0), up, 0.92, 1.55, 0.95);
    frame(bronze, origin, V(1, 0, 0), up, 0.92, 1.55, true);
    lights.push([x, y0 + 0.9, sternZ(0.5) + 0.9, 0.55]);
  }
  for (const side of [1, -1]) {
    for (const t of [0.8, 0.9]) {
      const p = castleTop(t, 0.2), q = castleTop(t + 0.02, 0.2).sub(castleTop(t - 0.02, 0.2)).normalize();
      p.x = (p.x + 0.07) * side;
      q.x *= side;
      const up = V(-0.11 * p.x / CASTLE_H, 1, 0).normalize();
      archPane(glow, p, q, up, 0.8, 1.35, 0.8);
      frame(bronze, p, q, up, 0.8, 1.35, true);
      lights.push([p.x + side * 0.8, p.y + 0.8, p.z, 0.4]);
    }
  }
  // Stern frame covers the plank ends.
  for (const side of [1, -1]) {
    const pts = Array.from({ length: 12 }, (_, i) => (i < 9 ? hull(1, i / 8, side, 0.04) : castleTop(1, (i - 8) / 3).multiply(V(side, 1, 1))));
    wood.sweep(pts, V(0, 0, 1), 0.34, 0.5, { color: DARK });
    bronze.sweep(pts.map((p) => p.clone().add(V(0, 0, 0.27))), V(0, 0, 1), 0.12, 0.1, { color: BRONZE });
  }
  // Balcony and carved brackets across the stern.
  const shelf = Array.from({ length: 9 }, (_, i) => V(lerp(-3.1, 3.1, i / 8), sheer(1) + 0.32, sternZ(0) + 0.42 - 0.35 * (i / 4 - 1) ** 2));
  wood.sweep(shelf, V(0, 0, 1), 0.2, 0.8, { color: DARK });
  bronze.sweep(shelf.map((p) => p.clone().add(V(0, 0.02, 0.42))), V(0, 0, 1), 0.12, 0.08, { color: BRONZE });
  const eave = Array.from({ length: 9 }, (_, i) => V(lerp(-2.95, 2.95, i / 8), castleTop(1).y + 0.03 + 0.4 * (1 - (i / 4 - 1) ** 2), sternZ(1) + 0.08));
  wood.sweep(eave, V(0, 0, 1), 0.34, 0.34, { color: DARK });
  bronze.sweep(eave.map((p) => p.clone().add(V(0, 0.22, 0.05))), V(0, 0, 1), 0.1, 0.3, { color: BRONZE });

  // Rails on the main deck and around the castle roof.
  const rail = (f, n, height) => {
    const topLine = [];
    for (let i = 0; i <= n; i++) {
      const p = f(i / n), q = p.clone().add(V(0, height, 0));
      topLine.push(q);
      wood.add(baluster, at(p.x, p.y + height / 2, p.z, 0, 0, 0, height), { color: i % 4 ? OAK : DARK });
    }
    wood.sweep(topLine, UP, 0.2, 0.13, { color: DARK });
  };
  const baluster = lathe([[0.075, -0.5], [0.04, -0.25], [0.09, 0], [0.04, 0.25], [0.075, 0.5]], 4);
  for (const side of [1, -1]) {
    rail((u) => {
      const p = castleTop(lerp(CASTLE_T, 0.995, u));
      p.x = (p.x - 0.1) * side;
      return p;
    }, 13, 0.95);
    rail((u) => hull(lerp(0.05, 0.2, u), 1.0, side, 0.0), 6, 0.75);
  }
  rail((u) => V(lerp(-2.4, 2.4, u), castleTop(1).y + 0.3 * (1 - (2 * u - 1) ** 2), sternZ(1) - 0.05), 10, 0.95);
  rail((u) => V(lerp(-3.4, 3.4, u), castleTop(CASTLE_T).y, castleTop(CASTLE_T).z + 0.1), 12, 0.95);

  deckGear(wood, bronze, R);
}

// Window helpers. Panes and frames share an origin at the bottom centre.
function archPoints(origin, right, up, w, h, arched, n = 8) {
  const pts = [];
  const put = (x, y) => pts.push(origin.clone().addScaledVector(right, x).addScaledVector(up, y));
  put(-w / 2, 0);
  if (arched) for (let i = 0; i <= n; i++) put((-Math.cos((i / n) * Math.PI) * w) / 2, h - w / 2 + (Math.sin((i / n) * Math.PI) * w) / 2);
  else {
    put(-w / 2, h);
    put(w / 2, h);
  }
  put(w / 2, 0);
  return pts;
}
function archPane(glow, origin, right, up, w, h, heat) {
  const n = V(0, 0, 0).crossVectors(right, up), pts = archPoints(origin, right, up, w, h, true);
  const outward = n.dot(V(origin.x, 0, origin.z)) < 0 ? n.negate() : n;
  const base = glow.count;
  for (const p of pts) glow.vertex(p, outward, 0, 0, { aHeat: heat * lerp(1.1, 0.75, clamp((p.y - origin.y) / h)) });
  for (let i = 1; i < pts.length - 1; i++) {
    const cross = pts[i].clone().sub(pts[0]).cross(pts[i + 1].clone().sub(pts[0]));
    if (cross.dot(outward) > 0) glow.index.push(base, base + i, base + i + 1);
    else glow.index.push(base, base + i + 1, base + i);
  }
}
function frame(bronze, origin, right, up, w, h, arched) {
  const pts = archPoints(origin, right, up, w, h, arched, 6), n = V(0, 0, 0).crossVectors(right, up);
  bronze.sweep([...pts, pts[0]], n, 0.11, 0.14, { color: BRONZE });
  const mid = (x0, y0, x1, y1) => bronze.sweep([origin.clone().addScaledVector(right, x0).addScaledVector(up, y0), origin.clone().addScaledVector(right, x1).addScaledVector(up, y1)], n, 0.045, 0.08, { color: AGED });
  mid(0, 0, 0, h);
  mid(-w / 2, h * 0.36, w / 2, h * 0.36);
  mid(-w / 2, h * 0.68, w / 2, h * 0.68);
}

function deckGear(wood, bronze, R) {
  const barrel = lathe([[0, -0.55], [0.36, -0.55], [0.46, -0.2], [0.46, 0.2], [0.36, 0.55], [0, 0.55]], 10);
  const band = new THREE.CylinderGeometry(0.465, 0.465, 0.07, 10, 1, true);
  const floor = (z) => deckY((z - BOW) / (STERN - BOW)) + 0.1;
  for (const [x, z, s] of [[-2.5, -5.2, 1], [-2.7, -4.1, 0.9], [2.6, 1.5, 1], [2.8, 2.6, 1], [1.8, 2.2, 0.85], [-2.9, 0.4, 0.9]]) {
    wood.add(barrel, at(x, floor(z) + 0.55 * s, z, 0, R() * 6, 0, s), { color: dim(OAK, 0.8 + 0.4 * R()) });
    for (const k of [-0.22, 0.22]) bronze.add(band, at(x, floor(z) + (0.55 + k) * s, z, 0, 0, 0, s), { color: AGED });
  }
  for (const [x, z, s, r] of [[-2.2, 3.1, 1.2, 0.2], [-2.6, 4.3, 0.9, -0.3], [-2.25, 3.2, 0.7, 0.6], [2.3, -6.3, 1.1, 0.1]]) {
    const lift = s === 0.7 ? 1.2 : 0;
    wood.add(bevelBox(s, s, s, 0.05), at(x, floor(z) + s / 2 + lift, z, 0, r, 0), { color: dim(PALE, 0.7 + 0.3 * R()) });
  }
  // Hatch with a grating, capstan and the wheel on the castle.
  wood.add(bevelBox(2.6, 0.4, 2.2, 0.06), at(0, floor(-2) + 0.2, -2), { color: DARK });
  for (let i = 0; i < 6; i++) wood.add(bevelBox(2.3, 0.08, 0.13, 0.02), at(0, floor(-2) + 0.44, -2.85 + i * 0.34), { color: PALE });
  wood.add(lathe([[0, 0], [0.75, 0], [0.7, 0.2], [0.42, 0.35], [0.36, 0.9], [0.62, 1.05], [0.62, 1.3], [0, 1.4]], 10), at(0, floor(-8.6), -8.6), { color: OAK });
  const top = castleTop(0.8).y + 0.1, z = castleTop(0.8).z;
  wood.add(bevelBox(0.35, 1.1, 0.5, 0.05), at(0, top + 0.55, z), { color: DARK });
  bronze.add(new THREE.TorusGeometry(0.62, 0.05, 5, 18), at(0, top + 1.15, z + 0.35), { color: BRONZE });
  for (let i = 0; i < 4; i++) wood.add(new THREE.CylinderGeometry(0.028, 0.028, 1.7, 5), at(0, top + 1.15, z + 0.35, 0, 0, (i * Math.PI) / 4), { color: OAK });
}

const LANTERN_CAP = lathe([[0, 0.62], [0.05, 0.56], [0.06, 0.5], [0.26, 0.36], [0.34, 0.27], [0.3, 0.25], [0, 0.25]], 8);
const LANTERN_FOOT = lathe([[0, -0.3], [0.3, -0.3], [0.3, -0.36], [0.14, -0.46], [0, -0.52]], 8);
function lantern(bronze, glow, lights, p, s, power) {
  const m = at(p.x, p.y, p.z, 0, 0, 0, s);
  bronze.add(LANTERN_CAP, m, { color: BRONZE });
  bronze.add(LANTERN_FOOT, m, { color: BRONZE });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    bronze.sweep([V(p.x + Math.cos(a) * 0.27 * s, p.y - 0.3 * s, p.z + Math.sin(a) * 0.27 * s), V(p.x + Math.cos(a) * 0.29 * s, p.y + 0.27 * s, p.z + Math.sin(a) * 0.29 * s)], V(Math.cos(a), 0, Math.sin(a)), 0.05 * s, 0.05 * s, { color: AGED });
  }
  glow.add(new THREE.CylinderGeometry(0.24, 0.21, 0.55, 8, 1, false), m, { aHeat: 1.25 });
  lights.push([p.x, p.y, p.z, power]);
}

function buildRig(wood, bronze, cloth, glow, lights) {
  const rope = (a, b, r = 0.045, sag = 0) => {
    const n = sag ? 6 : 1, pts = [];
    for (let i = 0; i <= n; i++) pts.push(a.clone().lerp(b, i / n).add(V(0, -sag * Math.sin((i / n) * Math.PI), 0)));
    wood.tube(pts, r, 4, { color: ROPE }, 1, false);
  };

  // Envelope: puffed gores between seams, drawn in at the hoops.
  const cols = GORES * 4, rows = 46;
  const us = crisp(rows, [0.13, 0.865], (u) => (u < 0.12 ? 0.05 * (u / 0.12) ** 1.7 : 0.05 + 0.95 * ((u - 0.12) / 0.88)));
  for (let g = 0; g < GORES; g++) {
    // Every third gore is dyed. The rest are odd lots of old canvas.
    const lot = g % 3 === 1 ? OCHRE : mix(CANVAS, [0.55, 0.43, 0.29], hash3(g, 4, 9) * 0.6);
    const mid = ((g + 0.5) / GORES) * TAU;
    cloth.grid(us.length - 1, 4, (t, v) => {
      const p = envelope(t, ((g + lerp(0.0001, 0.9999, v)) / GORES) * TAU);
      const dirt = fbm3(p.x * 0.25, p.y * 0.25, p.z * 0.16, 3), streak = fbm3(p.x * 1.4, p.y * 0.12, p.z * 1.4, 2);
      const under = clamp(0.5 - (p.y - axisY(t)) / 12);
      p.color = dim(t < 0.13 || t > 0.865 ? TEAL : lot, (0.95 + 0.4 * dirt + 0.22 * streak) * lerp(1.05, 0.70, under));
      p.uv = [p.z / 4, v];
      return p;
    }, { us, toward: V(Math.sin(mid), Math.cos(mid), 0) });
  }

  // Appliqué sun on each flank, laid on the curved cloth.
  for (const side of [1, -1]) {
    const c = side * 1.42, tc = 0.40;
    const spot = (r, w) => envelope(tc + (Math.cos(w) * r) / LENGTH, c + (Math.sin(w) * r) / 6.2, 0.11);
    const patchwork = (r0, r1, n, rowsN, color, w0 = 0, w1 = TAU) => cloth.grid(rowsN, n, (u, v) => {
      const w = lerp(w0, w1, v), rad = lerp(typeof r0 === 'function' ? r0(w) : r0, typeof r1 === 'function' ? r1(w) : r1, u);
      const p = spot(rad, w);
      p.color = color;
      p.uv = [p.z / 4, p.y / 2.4 + 0.5];
      return p;
    }, { toward: V(side, 0, 0) });
    patchwork(0.02, 1.15, 24, 2, GOLD);
    patchwork(1.5, 1.82, 32, 1, TEAL);
    patchwork(2.05, (w) => 2.35 + 1.15 * Math.pow(Math.abs(Math.cos(w * 6)), 3), 60, 2, GOLD);
  }

  // Bronze nose and tail cones, hoop ropes, longerons.
  const ring = (t, off, n = GORES * 2) => Array.from({ length: n + 1 }, (_, i) => envelope(t, (i / n) * TAU, off));
  bronze.grid(8, 36, (u, v) => {
    const t = 0.055 * u * u, p = envelope(t, v * TAU, 0.14);
    if (u === 0) p.set(0, axisY(0), p.z - 0.05);
    p.color = u > 0.86 ? BRONZE : AGED;
    return p;
  }, { closed: true });
  bronze.add(lathe([[0.42, -0.3], [0.34, 0.1], [0.14, 0.5], [0.2, 0.75], [0.12, 1.0], [0.05, 1.9], [0, 2.4]], 10), at(0, axisY(0), -LENGTH / 2 + 0.15, -Math.PI / 2, 0, 0), { color: BRONZE });
  bronze.tube(ring(0.055, 0.1, 24), 0.13, 5, { color: BRONZE });
  bronze.tube(ring(0.13, 0.06), 0.11, 4, { color: BRONZE });
  bronze.tube(ring(0.865, 0.06), 0.11, 4, { color: BRONZE });
  const tail = axisY(1);
  bronze.add(lathe([[0.82, -0.5], [0.8, 0], [0.55, 0.5], [0.22, 0.95], [0.12, 1.5], [0, 2.0]], 14), at(0, tail, LENGTH / 2 + 0.1, Math.PI / 2, 0, 0), { color: BRONZE });
  for (const t of HOOPS.slice(1, -1)) {
    // Webbing belts that draw the gores in.
    cloth.grid(1, cols, (u, v) => {
      const p = envelope(t + ((u - 0.5) * 0.42) / LENGTH, v * TAU, 0.14);
      p.color = dim([0.24, 0.13, 0.06], 0.9);
      p.uv = [u * 0.09 + 0.2, v * GORES * 2];
      return p;
    }, { closed: true, flip: false });
  }
  const along = (a, off, t0, t1, n = 26) => Array.from({ length: n + 1 }, (_, i) => envelope(lerp(t0, t1, i / n), a, off));
  for (const a of [0, 1.98, -1.98]) wood.sweep(along(a + 0.0001, 0.2, 0.13, 0.93), () => V(Math.sin(a), Math.cos(a), 0), 0.28, 0.34, { color: OAK });
  wood.sweep(along(Math.PI + 0.0001, 0.14, 0.12, 0.88), V(0, -1, 0), 0.6, 0.35, { color: DARK });

  // Two masts and curved cradle arms carry the hull. Lines do the rest.
  for (const z of [-6.8, 4.2]) {
    const t = (z - BOW) / (STERN - BOW), foot = deckY(t), head = envelope(z / LENGTH + 0.5, Math.PI).y - 0.05;
    wood.tube([V(0, foot, z), V(0, lerp(foot, head, 0.5), z), V(0, head, z)], (k) => 0.34 - 0.1 * k, 10, { color: OAK });
    for (const k of [0.12, 0.5, 0.86]) bronze.add(new THREE.CylinderGeometry(0.39 - 0.1 * k, 0.39 - 0.1 * k, 0.22, 10, 1, true), at(0, lerp(foot, head, k), z), { color: BRONZE });
    for (const side of [1, -1]) {
      lantern(bronze, glow, lights, V(side * 0.95, head - 2.0, z), 1, 2.4);
      wood.sweep([V(0, head - 1.1, z), V(side * 0.98, head - 1.15, z)], UP, 0.1, 0.12, { color: DARK });
      rope(V(side * 0.95, head - 1.2, z), V(side * 0.95, head - 1.4, z), 0.03);
    }
  }
  for (const side of [1, -1]) {
    for (const t of [0.235, 0.445, 0.655]) {
      const z = (t - 0.5) * LENGTH, h = clamp((z - BOW) / (STERN - BOW), 0.03, 0.97), foot = hull(h, 1, side, 0.12);
      const touch = envelope(t, side * 1.92, 0.2), bow = (k, out) => V(lerp(foot.x, touch.x, k) + side * out, lerp(foot.y, touch.y, k), z);
      const pts = new THREE.CatmullRomCurve3([foot, bow(0.3, 0.55), bow(0.65, 0.6), touch, envelope(t, side * 1.7, 0.2), envelope(t, side * 1.46, 0.2)]).getPoints(14);
      const centre = V(0, axisY(t) - 2, z);
      wood.sweep(pts, (i) => pts[i].clone().sub(centre).setZ(0), 0.34, 0.26, { color: OAK });
      bronze.add(bevelBox(0.4, 0.5, 0.6, 0.06), at(foot.x, foot.y, foot.z), { color: BRONZE });
      bronze.add(new THREE.SphereGeometry(0.24, 8, 6), at(pts[14].x, pts[14].y, pts[14].z), { color: BRONZE });
    }
    HOOPS.forEach((t, i) => {
      if (i === 7) return;
      const z = (t - 0.5) * LENGTH;
      for (const spread of [-1.6, 1.6]) {
        const h = clamp((z * 0.8 + spread - BOW) / (STERN - BOW), 0.04, 0.96);
        const low = h > CASTLE_T ? castleTop(h) : hull(h, 1);
        low.x = Math.abs(low.x) * side;
        rope(envelope(t, side * 1.98, 0.08), low);
      }
    });
    // Ratlines up to the forward mast.
    const a = hull(0.2, 1, side), b = hull(0.33, 1, side), headZ = -6.8, tip = V(side * 0.3, -1.6, headZ);
    rope(a, tip, 0.05);
    rope(b, tip, 0.05);
    for (let i = 1; i < 9; i++) rope(a.clone().lerp(tip, i / 10), b.clone().lerp(tip, i / 10), 0.028);
  }

  // Bowsprit with a jib, and stays to the nose ring.
  const sprit = [V(0, -6.4, -12.6), V(0, -5.2, -18.2), V(0, -4.1, -23.4)];
  wood.tube(sprit, (k) => 0.3 - 0.2 * k, 8, { color: OAK });
  for (const k of [0.35, 0.72]) bronze.add(new THREE.CylinderGeometry(0.3 - 0.2 * k, 0.3 - 0.2 * k, 0.3, 8), between(sprit[1].clone().lerp(sprit[2], k - 0.2), sprit[1].clone().lerp(sprit[2], k)), { color: BRONZE });
  rope(sprit[2], envelope(0.055, Math.PI, 0.1), 0.05);
  rope(sprit[2], envelope(0.13, 2.6, 0.05), 0.04);
  rope(sprit[2], envelope(0.13, -2.6, 0.05), 0.04);
  rope(sprit[2], hull(0, 0.35), 0.05, 0.3);
  const tack = V(0, -4.45, -22.4), clew = V(0, -4.7, -12.4), peak = envelope(0.13, Math.PI, 0.15);
  cloth.grid(12, 10, (u, v) => {
    const foot = tack.clone().lerp(clew, v), p = foot.lerp(peak, u);
    const belly = Math.sin(u * Math.PI) ** 0.8 * Math.sin(v * Math.PI) * (1 - u * 0.4);
    p.x += 1.15 * belly;
    p.y -= 0.5 * (1 - u) * Math.sin(v * Math.PI) * -1;
    p.color = dim(v < 0.08 || u < 0.08 ? OCHRE : CANVAS, 0.95);
    p.uv = [p.z / 4, p.y / 2.4];
    p.aWave = [0.10 * belly, u * 5 + v * 3, 1.3, 1];
    return p;
  }, { toward: V(1, 0, 0) });
  lantern(bronze, glow, lights, V(0, -6.9, -18.6), 1.15, 2.2);
  rope(V(0, -5.2, -18.6), V(0, -6.2, -18.6), 0.03);
  for (const side of [1, -1]) {
    lantern(bronze, glow, lights, V(side * 2.45, castleTop(1).y + 1.6, castleTop(1).z), 1.1, 2.0);
    wood.sweep([V(side * 2.45, castleTop(1).y, castleTop(1).z), V(side * 2.45, castleTop(1).y + 1.1, castleTop(1).z)], V(0, 0, 1), 0.14, 0.14, { color: DARK });
  }
  lantern(bronze, glow, lights, V(0, castleTop(1).y + 2.25, castleTop(1).z + 0.1), 1.6, 3.4);
  wood.sweep([V(0, castleTop(1).y + 0.2, castleTop(1).z + 0.1), V(0, castleTop(1).y + 1.5, castleTop(1).z + 0.1)], V(0, 0, 1), 0.2, 0.2, { color: DARK });

  for (const side of [1, -1]) sideSail(wood, bronze, cloth, side, rope);
  tailFins(wood, bronze, cloth);
  pennants(wood, bronze, cloth);
}

// Battened fan sail, like a fin, reaching out from the hull.
const FAN = [[-1.22, 8.4], [-0.86, 10.0], [-0.48, 10.8], [-0.1, 10.2], [0.26, 8.4], [0.6, 6.2]];
function fanPoint(side, k, r, belly = 0) {
  const i = Math.min(Math.floor(k), FAN.length - 2), f = k - i;
  const a = lerp(FAN[i][0], FAN[i + 1][0], f), R = lerp(FAN[i][1], FAN[i + 1][1], f) * (1 - 0.11 * Math.sin(f * Math.PI) * r);
  const reach = r * R, lift = 0.60 * reach - 0.020 * reach * reach;
  return V(side * (4.1 + Math.cos(a) * reach * 0.9), -8.1 + lift + belly * Math.sin(f * Math.PI) * Math.sin(r * Math.PI * 0.9), -0.6 + Math.sin(a) * reach * 1.02);
}
function sideSail(wood, bronze, cloth, side, rope) {
  const spans = FAN.length - 1;
  const us = crisp(spans * 4, [0.2, 0.4, 0.6, 0.8]), vs = crisp(8, [0.72, 0.84, 0.94]);
  cloth.grid(us.length - 1, vs.length - 1, (u, v) => {
    const k = u * spans, f = k % 1, r = lerp(0.1, 1, v), p = fanPoint(side, Math.min(k, spans - 1e-4), r, 0.75);
    const stripe = Math.floor(Math.min(k, spans - 0.01)) % 2 === 0;
    p.color = dim(v > 0.94 ? DARK : v > 0.72 && v < 0.84 ? GOLD : stripe ? OCHRE : CANVAS, (0.92 + 0.1 * noise3(p.x, p.z, 1)));
    p.uv = [v * 2.6, k + 0.5];
    p.aWave = [0.13 * Math.sin((f || 0) * Math.PI) * v, k * 2 + v * 4, 1.6, 1];
    return p;
  }, { us, vs, toward: UP });
  FAN.forEach((_, i) => {
    const pts = Array.from({ length: 9 }, (_, j) => fanPoint(side, Math.min(i, spans - 1e-6), (j / 8) * 1.04).add(V(0, 0.04, 0)));
    wood.tube(pts, (k) => 0.15 - 0.09 * k, 6, { color: OAK });
    const tip = pts[8];
    bronze.add(new THREE.ConeGeometry(0.11, 0.5, 6), between(tip, tip.clone().add(tip.clone().sub(pts[7]).normalize().multiplyScalar(0.4))), { color: BRONZE });
  });
  const pivot = fanPoint(side, 0, 0.02);
  bronze.add(new THREE.SphereGeometry(0.55, 12, 8), at(pivot.x, pivot.y, pivot.z), { color: BRONZE });
  for (const [i, t] of [[1, 0.34], [2, 0.445], [3, 0.55]]) rope(fanPoint(side, i, 0.72), envelope(t, side * 1.98, 0.08), 0.04);
}

const FIN_ROOT = [0.74, 0.985], FIN_US = crisp(16, [0.25, 0.5, 0.75]), FIN_VS = crisp(6, [0.78, 0.88, 0.94]);
function finPoint(angle, u, v) {
  // u along the root from front to back, v outward.
  const root = envelope(lerp(FIN_ROOT[0], FIN_ROOT[1], u), angle, -0.1);
  const reach = 5.6 * v * (1 - 0.16 * Math.sin(((u * 4) % 1) * Math.PI) * v ** 3) * lerp(0.86, 1, Math.sin(Math.min(u * 1.25, 1) * Math.PI * 0.5));
  const p = root.clone();
  p.x += Math.sin(angle) * reach;
  p.y += Math.cos(angle) * reach;
  p.z += v * lerp(6.4, 4.0, u) + 0.6 * v * v;
  return p;
}
function tailFins(wood, bronze, cloth) {
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const n = V(Math.cos(angle), -Math.sin(angle), 0);
    cloth.grid(FIN_US.length - 1, FIN_VS.length - 1, (u, v) => {
      const p = finPoint(angle, Math.min(u, 0.9999), v), f = (u * 4) % 1;
      p.addScaledVector(n, 0.3 * Math.sin(f * Math.PI) * Math.sin(v * 2.6));
      p.color = dim(v > 0.78 && v < 0.88 ? GOLD : v > 0.94 ? DARK : Math.floor(u * 3.999) % 2 ? CANVAS : TEAL, 0.95);
      p.uv = [v * 1.5, u * 4 + 0.5];
      p.aWave = [0.08 * v * Math.sin(f * Math.PI), u * 6 + v * 3 + angle, 1.5, 1];
      return p;
    }, { us: FIN_US, vs: FIN_VS, toward: n });
    for (let i = 0; i <= 4; i++) {
      const pts = Array.from({ length: 7 }, (_, j) => finPoint(angle, i / 4, (j / 6) * 1.03));
      wood.tube(pts, (k) => 0.14 - 0.08 * k, 5, { color: OAK });
      bronze.add(new THREE.SphereGeometry(0.13, 6, 5), at(...pts[6].toArray()), { color: BRONZE });
    }
  }
}

function pennants(wood, bronze, cloth) {
  const fly = (pole, length, height, phase, color) => {
    cloth.grid(22, 3, (u, v) => {
      const notch = 0.24 * Math.abs(v * 2 - 1) * (u > 0.999 ? 1 : 0) - (u > 0.999 ? 0.12 : 0);
      const w = height * (1 - 0.55 * u), z = (u + notch * 0.6) * length;
      const p = V(pole.x, pole.y - (1 - v) * w - (height - w) * 0.35, pole.z + z);
      p.color = v > 0.4 && v < 0.75 ? GOLD : color;
      p.uv = [u * length * 0.25, v * 0.8 + 0.1];
      p.aWave = [0.75 * u ** 0.85, phase - u * length * 1.1, 3.1, 1];
      return p;
    }, { toward: V(1, 0, 0) });
  };
  const pole = (base, tip, r = 0.09) => {
    wood.tube([base, tip], r, 6, { color: OAK });
    bronze.add(new THREE.SphereGeometry(r * 2.1, 8, 6), at(tip.x, tip.y, tip.z), { color: BRONZE });
  };
  const crown = envelope(0.36, 0);
  pole(crown, crown.clone().add(V(0, 3.4, 0)));
  fly(crown.clone().add(V(0, 3.3, 0.1)), 8.5, 1.35, 0, TEAL);
  const fin = finPoint(0, 0, 1);
  pole(fin.clone().add(V(0, -0.3, 0)), fin.clone().add(V(0, 1.5, 0.3)), 0.07);
  fly(fin.clone().add(V(0, 1.45, 0.35)), 5.2, 0.8, 2, OCHRE);
  for (const side of [1, -1]) {
    const p = castleTop(CASTLE_T);
    p.x *= side;
    pole(p, p.clone().add(V(side * 0.5, 2.4, 0)), 0.07);
    fly(p.clone().add(V(side * 0.5, 2.35, 0.1)), 4.4, 0.75, 1 + side, TEAL);
  }
}

const POD = V(8.6, -7.6, 7.4);
function buildPods(wood, bronze) {
  const shell = lathe([[0, -2.5], [0.34, -2.35], [0.72, -1.7], [0.95, -0.8], [1.0, 0.1], [0.92, 0.9], [0.66, 1.6], [0.44, 2.0], [0.44, 2.3]], 16);
  for (const side of [1, -1]) {
    bronze.add(shell, at(side * POD.x, POD.y, POD.z, Math.PI / 2, 0, 0), { color: AGED });
    for (const [z, r] of [[-1.7, 0.78], [-0.1, 1.03], [1.45, 0.78]]) bronze.add(new THREE.TorusGeometry(r, 0.07, 4, 16), at(side * POD.x, POD.y, POD.z + z), { color: BRONZE });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      bronze.sweep([V(side * POD.x + Math.cos(a) * 0.99, POD.y + Math.sin(a) * 0.99, POD.z - 0.75), V(side * POD.x + Math.cos(a) * 1.0, POD.y + Math.sin(a) * 1.0, POD.z + 0.7)], V(Math.cos(a), Math.sin(a), 0), 0.16, 0.14, { color: BRONZE });
    }
    // Outrigger: two spars and a brace.
    const a = hull(0.7, 0.86, side), b = hull(0.86, 0.86, side), c = hull(0.78, 0.35, side);
    const p = V(side * (POD.x - 0.8), POD.y, POD.z);
    wood.tube([a, p.clone().add(V(0, 0.2, -0.9))], 0.2, 7, { color: OAK });
    wood.tube([b, p.clone().add(V(0, 0.2, 0.9))], 0.2, 7, { color: OAK });
    wood.tube([c, p.clone().add(V(0, -0.4, 0))], 0.16, 7, { color: DARK });
    wood.tube([envelope(0.655, side * 1.98, 0.05), p.clone().add(V(side * 0.6, 0.9, 0))], 0.045, 4, { color: ROPE }, 1, false);
  }
}

function propellerGeometry() {
  const b = new MeshBuilder({ color: 3, aLit: 1 }, { color: OAK });
  for (let k = 0; k < 4; k++) {
    const turn = (k / 4) * TAU, c = Math.cos(turn), s = Math.sin(turn);
    b.grid(10, 10, (u, v) => {
      const r = 0.25 + 2.75 * u, a = v * TAU;
      const chord = 0.86 * Math.sin(Math.min(u * 0.92 + 0.16, 1) * Math.PI) ** 0.7 * Math.sqrt(Math.max(1 - u ** 7, 0)) + 0.02, twist = lerp(1.0, 0.3, u);
      const x = Math.cos(a) * chord * 0.5, y = Math.sin(a) * 0.07 * (1 - 0.6 * u);
      const X = x * Math.cos(twist) - y * Math.sin(twist), Z = x * Math.sin(twist) + y * Math.cos(twist);
      const p = V(r * c - X * s, r * s + X * c, Z);
      p.color = u > 0.86 ? GOLD : dim(OAK, 1.15);
      p.uv = [r * 0.25, 0.02 + 0.1 * (Math.cos(a) * 0.5 + 0.5)];
      return p;
    }, { closed: true });
  }
  b.add(lathe([[0.46, -0.3], [0.5, 0.05], [0.36, 0.42], [0.12, 0.72], [0, 0.78]], 14), at(0, 0, 0, Math.PI / 2, 0, 0), { color: GOLD });
  return b.build();
}

// Lamp light is baked per vertex, so the ship glows at night without real lights.
function bakeLamps(builder, lights) {
  const e = builder.extra.find((x) => x.name === 'aLit');
  const p = builder.position, n = builder.normal;
  for (let i = 0; i < builder.count; i++) {
    const k = i * 3;
    let sum = 0;
    for (const [x, y, z, power] of lights) {
      const dx = x - p[k], dy = y - p[k + 1], dz = z - p[k + 2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 90) continue;
      const facing = (dx * n[k] + dy * n[k + 1] + dz * n[k + 2]) / Math.sqrt(d2 + 0.01);
      sum += (power * Math.max(facing * 0.85 + 0.15, 0)) / (0.7 + d2);
    }
    e.data[i] = Math.min(sum, 1.6);
  }
}

function woodTexture() {
  return dataTexture(512, (u, v, out) => {
    const row = Math.floor(v * 8), f = v * 8 - row;
    const joint = (hash3(row, 3, 1) + (Math.floor(u * 2 + hash3(row, 3, 1)) > 0 ? 0 : 0)) % 1;
    const du = Math.abs(((u - joint + 1.5) % 1) - 0.5);
    const seam = Math.min(smoothstep(0.0, 0.05, Math.min(f, 1 - f)), smoothstep(0.0005, 0.004, du));
    const grain = fbm3(u * 6, v * 96, row * 3.1, 4, 0) * 0.6 + fbm3(u * 3, v * 40 + 0.6 * noise3(u * 8, v * 16, 2), row, 3, 0) * 0.5;
    const wrap = smoothstep(0, 0.03, u) * smoothstep(1, 0.97, u);
    let nail = 0;
    for (const x of [0.012, 0.5]) {
      const nx = Math.abs(((u - joint - x + 2.5) % 1) - 0.5) * 32, ny = Math.min(Math.abs(f - 0.22), Math.abs(f - 0.78)) * 4;
      nail = Math.max(nail, smoothstep(0.28, 0.18, Math.hypot(nx, ny)));
    }
    const plank = 0.78 + 0.34 * hash3(row, Math.floor(u - joint + 1), 5);
    const tone = plank * (1 + 0.5 * grain * wrap) * lerp(0.3, 1, seam) * (1 - 0.6 * nail);
    out[0] = clamp(tone * 0.8);
    out[1] = clamp(tone * 0.785);
    out[2] = clamp(tone * 0.76);
    out[3] = clamp(0.62 * seam + 0.22 * grain * wrap + 0.12 * nail + 0.12);
  });
}

function canvasTexture() {
  return dataTexture(512, (u, v, out) => {
    // One gore wide, four metres long. Seams run along v = 0 and u = 0.
    const dv = Math.min(v, 1 - v) * 2.4, du = Math.min(u, 1 - u) * 4;
    const weave = 0.5 + 0.25 * Math.sin(u * TAU * 128) + 0.25 * Math.sin(v * TAU * 96);
    const stain = fbm3(u * 4, v * 3, 3, 5, 0) * smoothstep(0, 0.15, Math.min(u, 1 - u)) * smoothstep(0, 0.15, Math.min(v, 1 - v));
    const lap = smoothstep(0.13, 0.11, dv), cross = smoothstep(0.10, 0.08, du);
    const stitch = (d, along, gap) => smoothstep(0.018, 0.008, Math.abs(d - gap)) * smoothstep(0.30, 0.38, Math.abs((along * 40) % 1 - 0.5) + 0.1);
    const thread = Math.max(stitch(dv, u, 0.045), stitch(dv, u, 0.095), stitch(du, v * 0.6, 0.05));
    const pucker = 0.16 * Math.sin(u * TAU * 22 + 2 * Math.sin(u * TAU * 5)) * Math.exp(-dv * 3.2) + 0.07 * Math.sin(v * TAU * 14) * Math.exp(-du * 4);
    let tone = 0.86 + 0.26 * stain + 0.05 * (weave - 0.5);
    tone *= 1 - 0.20 * Math.exp(-dv * 9) - 0.12 * Math.exp(-du * 10);
    tone = lerp(tone, 0.42, thread * 0.75);
    out[0] = clamp(tone);
    out[1] = clamp(tone * 0.99);
    out[2] = clamp(tone * 0.965 - 0.03 * stain);
    out[3] = clamp(0.42 + 0.14 * lap + 0.10 * cross + pucker + 0.03 * weave + 0.10 * thread + 0.1 * stain);
  });
}

const LAMP = /* glsl */ `
float flicker = .92 + .05 * sin(uTime * 7.3) + .05 * sin(uTime * 11.9 + 1.3);
totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .50, .17) * vLit * 1.5 * flicker;
`;

function shipMaterial(key, params, uTime, { vertex = '', vertexPars = '', fragment = '', color = '' } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...params });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; attribute float aLit; varying float vLit; varying vec3 vShip;\n${vertexPars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLit = aLit; vShip = position;\n${vertex}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying float vLit; varying vec3 vShip;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${color}`)
      .replace('#include <emissivemap_fragment>', LAMP)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${fragment}`);
  };
  m.customProgramCacheKey = () => `setpiece-airship-${key}`;
  return m;
}

const WAVE_PARS = 'attribute vec4 aWave;';
const WAVE = 'transformed += normal * aWave.x * sin(aWave.y + uTime * aWave.z) + vec3(0., aWave.x * .25 * sin(aWave.y * .7 + uTime * aWave.z * .8), 0.);';

// Geometry, textures and materials are built once and shared by every airship.
let kit = null;
function airshipKit() {
  if (kit) return kit;
  const { wood, bronze, cloth, glow, collider, propeller, woodMap, woodRelief, clothMap, clothRelief } = made('airship', () => {
    const parts = {
      wood: new MeshBuilder({ color: 3, aLit: 1 }, { color: OAK }), bronze: new MeshBuilder({ color: 3, aLit: 1 }, { color: BRONZE }),
      cloth: new MeshBuilder({ color: 3, aLit: 1, aWave: 4 }, { color: CANVAS }), glow: new MeshBuilder({ aHeat: 1 }),
    };
    const lights = [], planks = woodTexture(), weave = canvasTexture();
    buildHull(parts.wood, parts.bronze, parts.glow, lights);
    buildRig(parts.wood, parts.bronze, parts.cloth, parts.glow, lights);
    buildPods(parts.wood, parts.bronze);
    for (const b of [parts.wood, parts.bronze, parts.cloth]) bakeLamps(b, lights);
    return {
      ...Object.fromEntries(Object.entries(parts).map(([name, b]) => [name, b.build()])), collider: createAirshipCollider(), propeller: propellerGeometry(),
      woodMap: planks, woodRelief: normalFromHeight(planks, 3, 3.2), clothMap: weave, clothRelief: normalFromHeight(weave, 3, 4.5),
    };
  });

  const uTime = { value: 0 };
  const woodMaterial = shipMaterial('wood', { map: woodMap, normalMap: woodRelief, roughness: 0.74 }, uTime);
  const bronzeMaterial = shipMaterial('bronze', { metalness: 0.92, roughness: 0.4 }, uTime, {
    color: /* glsl */ `
float age = sin(vShip.x * 3.1 + sin(vShip.z * 2.3) * 1.7) * sin(vShip.y * 3.7 + sin(vShip.x * 1.9)) * .5 + .5;
age = smoothstep(.55, .95, age * .7 + .35 * sin(vShip.z * 7.) * sin(vShip.y * 9.) + .12);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .20, .16), age * .5);
roughnessFactor = mix(roughnessFactor, .8, age * .8);`,
  });
  const clothMaterial = shipMaterial('cloth', { map: clothMap, normalMap: clothRelief, roughness: 0.88, side: THREE.DoubleSide }, uTime, {
    vertexPars: `${WAVE_PARS} varying float vThin;`,
    vertex: `vThin = aWave.w;\n${WAVE}`,
    // Sails glow when the sun stands behind them.
    fragment: /* glsl */ `
#if NUM_DIR_LIGHTS > 0
  reflectedLight.directDiffuse += diffuseColor.rgb * diffuseColor.rgb * directionalLights[0].color * saturate(-dot(normal, directionalLights[0].direction)) * vThin * .30;
#endif`,
  });
  const compile = clothMaterial.onBeforeCompile;
  clothMaterial.onBeforeCompile = (s) => {
    compile(s);
    s.fragmentShader = s.fragmentShader.replace('varying float vLit;', 'varying float vLit; varying float vThin;');
  };
  const glowMaterial = new THREE.MeshStandardMaterial({ color: 0x1a0d05, roughness: 0.25, side: THREE.DoubleSide });
  glowMaterial.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aHeat; varying float vHeat; varying vec3 vShip;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat; vShip = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying float vHeat; varying vec3 vShip;')
      .replace('#include <emissivemap_fragment>', `
float live = .9 + .06 * sin(uTime * 7.3 + vShip.z * 3.) + .05 * sin(uTime * 12.7 + vShip.x * 5.);
vec3 heat = vec3(1., .40, .095) * vHeat * vHeat * 2.9 * live * (.75 + .25 * sin(vShip.x * 9.) * sin(vShip.y * 7. + vShip.z * 5.));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
// Lamps look dim in daylight.
float day = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(.333)) / .018;
totalEmissiveRadiance += heat * mix(1., .42, smoothstep(.1, .8, day));`);
  };
  glowMaterial.customProgramCacheKey = () => 'setpiece-airship-glow';

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; ${WAVE_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${WAVE}`);
  };
  depth.customProgramCacheKey = () => 'setpiece-airship-cloth-depth';

  kit = {
    uTime,
    collider,
    propeller: { geometry: propeller, material: woodMaterial },
    parts: [
      { name: 'hull', geometry: wood, material: woodMaterial, solid: true },
      { name: 'fittings', geometry: bronze, material: bronzeMaterial, solid: true },
      { name: 'glow', geometry: glow, material: glowMaterial, solid: false },
      { name: 'canvas', geometry: cloth, material: clothMaterial, solid: true, depth },
    ],
  };
  return kit;
}

export function createAirship() {
  const { uTime, collider, propeller, parts } = airshipKit();
  const object3D = new THREE.Group();
  for (const { name, geometry, material, solid, depth } of parts) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = solid;
    if (depth) mesh.customDepthMaterial = depth;
    object3D.add(mesh);
  }
  const spinners = [1, -1].map((side) => {
    const mesh = new THREE.Mesh(propeller.geometry, propeller.material);
    mesh.name = 'propeller';
    mesh.position.set(side * POD.x, POD.y, POD.z + 2.4);
    mesh.castShadow = true;
    object3D.add(mesh);
    return mesh;
  });
  return {
    object3D,
    collider: collider.clone(),
    update(dt, time) {
      uTime.value = time;
      spinners[0].rotation.z = time * 1.5;
      spinners[1].rotation.z = -time * 1.5 + 0.4;
    },
  };
}

function createAirshipCollider() {
  const b = new MeshBuilder();
  b.grid(14, 12, (t, v) => envelope(t, v * TAU + 0.1), { closed: true });
  b.grid(10, 12, (t, v) => {
    // Section: keel up the right side, across the deck, down the left side.
    const k = v * 12, side = k <= 6 ? 1 : -1, i = side > 0 ? k : 12 - k;
    if (i <= 5) return hull(t, [0, 0.12, 0.3, 0.55, 0.8, 1][i], side, 0.12);
    return V(0, deckY(t) + 0.1, hull(t, 1).z);
  }, { closed: true });
  const box = (x, y, z, sx, sy, sz) => b.add(new THREE.BoxGeometry(sx, sy, sz), at(x, y, z));
  const c0 = castleTop(CASTLE_T), c1 = castleTop(1);
  const low = sheer(0.87) - 0.5;
  const cabin = new THREE.BoxGeometry(2, 2, 2), P = cabin.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const end = P.getZ(i) > 0 ? c1 : c0;
    P.setXYZ(i, P.getX(i) * end.x, P.getY(i) > 0 ? end.y : low, end.z);
  }
  b.add(cabin, at(0, 0, 0));
  for (const side of [1, -1]) {
    box(side * POD.x, POD.y, POD.z - 0.2, 1.9, 1.9, 4.4);
    const slab = (f, n, m, lift) => {
      for (const d of [1, -1]) b.grid(n, m, (u, v) => f(u, v).addScaledVector(lift, d * 0.12), { toward: lift.clone().multiplyScalar(d) });
    };
    slab((u, v) => fanPoint(side, Math.min(u * 5, 4.9999), lerp(0.08, 1, v)), 5, 3, V(0, 1, 0));
    slab((u, v) => finPoint((side * Math.PI) / 2, Math.min(u, 0.999), v), 4, 2, V(0, 1, 0));
    slab((u, v) => finPoint(side > 0 ? 0 : Math.PI, Math.min(u, 0.999), v), 4, 2, V(1, 0, 0));
  }
  for (const z of [-6.8, 4.2]) box(0, -4.6, z, 0.6, 8.2, 0.6);
  const g = b.build();
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  return g;
}
