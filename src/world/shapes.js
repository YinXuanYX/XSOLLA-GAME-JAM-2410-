import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, noise3, fbm3, ridged3, worley3, clamp, lerp, smoothstep } from '../core/noise.js';

const TAU = Math.PI * 2;

// Skins a stack of closed rings. Every ring is an array of [x, y, z] with the same length.
export function loft(rings, { capStart = null, capEnd = null } = {}) {
  const n = rings[0].length;
  const pos = rings.flat(2);
  const idx = [];
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
    const a = r * n + i, b = r * n + ((i + 1) % n), c = a + n, d = b + n;
    idx.push(a, b, c, b, d, c);
  }
  const cap = (point, ring, flip) => {
    const c = pos.length / 3;
    pos.push(...point);
    for (let i = 0; i < n; i++) {
      const a = ring * n + i, b = ring * n + ((i + 1) % n);
      flip ? idx.push(c, b, a) : idx.push(c, a, b);
    }
  };
  if (capStart) cap(capStart, 0, true);
  if (capEnd) cap(capEnd, rings.length - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const strip = (g) => {
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  return g;
};

export function join(parts) {
  const list = parts.map((g) => strip(g.index ? g.toNonIndexed() : g));
  return mergeVertices(mergeGeometries(list), 1e-4);
}

export const crease = (g, angle = 0.6) => {
  g.deleteAttribute('normal');
  return strip(toCreasedNormals(mergeVertices(strip(g), 1e-3), angle));
};

const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s)));
  return g;
};

// Box with chamfered edges and slightly worn corners.
export function block(w, h, d, bevel = 0.12, wear = 0, seed = 0) {
  const b = Math.min(bevel, w / 3, h / 3, d / 3);
  const x = w / 2, z = d / 2, y = h / 2;
  const ring = (yy, inset) => {
    const X = x - inset, Z = z - inset;
    return [[X, yy, Z - b], [X, yy, -Z + b], [X - b, yy, -Z], [-X + b, yy, -Z], [-X, yy, -Z + b], [-X, yy, Z - b], [-X + b, yy, Z], [X - b, yy, Z]];
  };
  const rows = [ring(-y, b), ring(-y + b, 0), ring(y - b, 0), ring(y, b)];
  if (wear) for (const row of rows) for (const p of row) {
    for (let k = 0; k < 3; k++) p[k] += noise3(p[0] * 0.9 + seed, p[1] * 0.9 + k * 7, p[2] * 0.9) * wear;
  }
  return loft(rows, { capStart: [0, -y, 0], capEnd: [0, y, 0] });
}

export function island({ seed = 1, radius = 30, depth = 44, hill = 3.2, lobes = 0.42, segs = 84, taper = 1.15, ledge = 0.14 }) {
  const o = seed * 13.7;
  const rows = [];
  const rim = (a) => radius * (1 + lobes * fbm3(Math.cos(a) * 1.2 + o, Math.sin(a) * 1.2, o, 3) * 1.7);
  const ground = (x, z, f) => hill * (fbm3(x * 0.035 + o, 0.5, z * 0.035, 3) * 2.2 + 0.35) * (1 - f ** 5) - 1.5 * smoothstep(0.86, 1, f);
  const nTop = 16;
  for (let k = 1; k <= nTop; k++) {
    const f = Math.pow(k / nTop, 0.85);
    rows.push(Array.from({ length: segs }, (_, i) => {
      const a = (i / segs) * TAU, r = rim(a) * f;
      const x = Math.cos(a) * r, z = -Math.sin(a) * r;
      return [x, ground(x, z, f), z];
    }));
  }
  const nSide = 30;
  for (let k = 1; k <= nSide; k++) {
    const t = k / (nSide + 1);
    rows.push(Array.from({ length: segs }, (_, i) => {
      const a = (i / segs) * TAU, cx = Math.cos(a), cz = -Math.sin(a), R = rim(a);
      const lean = t < ledge ? 1 - 0.05 * Math.sin((t / ledge) * Math.PI) : 1 - Math.pow((t - ledge) / (1 - ledge), taper);
      const drop = depth * (0.78 + 0.55 * ridged3(cx * 1.4 + o, cz * 1.4, o * 0.3, 3)) * Math.pow(t, 0.92);
      const y = -1.5 - drop;
      const px = cx * R * lean, pz = cz * R * lean;
      const s = 34 / radius;
      const crag = ridged3(px * 0.05 * s + o, y * 0.032 * s, pz * 0.05 * s, 4) - 0.42;
      const [c1, c2] = worley3(px * 0.085 * s + o, y * 0.07 * s, pz * 0.085 * s);
      const chunk = clamp((c2 - c1) * 1.5, 0, 1) - 0.4;
      const shelf = Math.sin(y * 0.42 * s + crag * 5) * 0.05;
      const grow = 1 + (crag * 0.55 + chunk * 0.16 + shelf) * smoothstep(0, 0.12, t) * (0.6 + lean * 0.5);
      return [px * grow, y, pz * grow];
    }));
  }
  const last = rows.at(-1).reduce((m, p) => [m[0] + p[0] / segs, Math.min(m[1], p[1]), m[2] + p[2] / segs], [0, 0, 0]);
  // Rows run top to bottom, so the skin faces outward when reversed.
  return loft(rows.reverse(), { capStart: [last[0], last[1] - depth * 0.05, last[2]], capEnd: [0, ground(0, 0, 0), 0] });
}

// Tall sea stack that rises out of the cloud, with a flat grassy crown.
export function stack({ seed = 1, radius = 11, height = 90, segs = 44, lean = 0.08, waist = 0.3 }) {
  const o = seed * 9.1, rows = [], n = 34;
  const dir = seed * 2.4;
  for (let k = 0; k <= n; k++) {
    const t = k / n, y = -height * (1 - t);
    const bend = lean * height * Math.sin(t * 2.2 + seed);
    const body = (1 - waist * Math.sin(t * 2.6 + o) ** 2) * lerp(1.35, 1, smoothstep(0, 0.5, t));
    rows.push(Array.from({ length: segs }, (_, i) => {
      const a = (i / segs) * TAU, cx = Math.cos(a), cz = -Math.sin(a);
      const crag = ridged3(cx * 1.5 + o, y * 0.035, cz * 1.5, 4) - 0.42;
      const [c1, c2] = worley3(cx * 2.1 + o, y * 0.09, cz * 2.1);
      const shelf = Math.sin(y * 0.35 + crag * 4) * 0.07;
      const r = radius * body * (1 + crag * 0.55 + clamp((c2 - c1) * 1.4, 0, 1) * 0.22 - 0.1 + shelf);
      return [cx * r + Math.cos(dir) * bend, y, cz * r + Math.sin(dir) * bend];
    }));
  }
  const crown = rows.at(-1);
  const c = crown.reduce((m, p) => [m[0] + p[0] / segs, 0, m[2] + p[2] / segs], [0, 0, 0]);
  for (const [f, y] of [[0.93, 1.1], [0.72, 1.9], [0.4, 2.3]]) {
    rows.push(crown.map((p) => [lerp(c[0], p[0], f), y + noise3(p[0] * 0.3, o, p[2] * 0.3) * 0.7, lerp(c[2], p[2], f)]));
  }
  return loft(rows, { capStart: [rows[0][0][0] * 0, -height, 0], capEnd: [c[0], 2.5, c[2]] });
}

// Natural rock arch standing in the XY plane. The opening is `span` wide at y = 0.
export function rockArch({ seed = 1, span = 56, rise = 40, thick = 9, legs = 70 }) {
  const o = seed * 5.3, rows = [], n = 64, segs = 26;
  const half = span / 2 + thick;
  const spine = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const legT = 0.24;
    if (t < legT) spine.push([-half - (1 - t / legT) * 8, lerp(-legs, 0, t / legT)]);
    else if (t > 1 - legT) spine.push([half + ((t - 1 + legT) / legT) * 8, lerp(0, -legs, (t - 1 + legT) / legT)]);
    else {
      const a = Math.PI * (1 - (t - legT) / (1 - 2 * legT));
      spine.push([Math.cos(a) * half, Math.sin(a) * (rise + thick)]);
    }
  }
  for (let k = 0; k <= n; k++) {
    const [x, y] = spine[k];
    const [ax, ay] = spine[Math.max(0, k - 1)], [bx, by] = spine[Math.min(n, k + 1)];
    const l = Math.hypot(bx - ax, by - ay), tx = (bx - ax) / l, ty = (by - ay) / l;
    const nx = -ty, ny = tx;
    const fat = thick * (1 + 0.5 * smoothstep(-5, -legs, y)) * (0.86 + 0.3 * fbm3(k * 0.12 + o, 2, 5, 2) * 2);
    rows.push(Array.from({ length: segs }, (_, i) => {
      const a = (i / segs) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const px = x + nx * ca * fat, py = y + ny * ca * fat, pz = sa * fat * 1.25;
      const crag = ridged3(px * 0.06 + o, py * 0.05, pz * 0.07, 4) - 0.42;
      const [c1, c2] = worley3(px * 0.1 + o, py * 0.08, pz * 0.1);
      const r = fat * (1 + crag * 0.62 + clamp((c2 - c1) * 1.4, 0, 1) * 0.2 - 0.1);
      return [x + nx * ca * r, y + ny * ca * r, sa * r * 1.25];
    }));
  }
  return loft(rows, { capStart: [spine[0][0], spine[0][1], 0], capEnd: [spine[n][0], spine[n][1], 0] });
}

// Curved rock passage. The inside is hollow with `radius` metres of clearance.
export function tunnel({ seed = 1, points, radius = 24, wall = 13, open = 0.33 }) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const length = curve.getLength(), n = Math.round(length / 5), segs = 46, o = seed * 3.7;
  const inner = [], outer = [];
  const right = new THREE.Vector3(), up = new THREE.Vector3(), y = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k <= n; k++) {
    const p = curve.getPointAt(k / n), t = curve.getTangentAt(k / n);
    right.crossVectors(t, y).normalize();
    up.crossVectors(right, t);
    const mouth = Math.min(k, n - k) / n;
    const flare = 1 + 0.35 * smoothstep(0.12, 0, mouth);
    const row = (base, amount, scale) => Array.from({ length: segs }, (_, i) => {
      const a = (i / segs) * TAU;
      const ux = Math.cos(a), uy = Math.sin(a);
      const w = [p.x + (right.x * ux + up.x * uy) * base, p.y + (right.y * ux + up.y * uy) * base, p.z + (right.z * ux + up.z * uy) * base];
      const crag = ridged3(w[0] * scale + o, w[1] * scale, w[2] * scale, 4) - 0.35;
      const [c1, c2] = worley3(w[0] * scale * 1.6 + o, w[1] * scale * 1.6, w[2] * scale * 1.6);
      const r = base + amount * (crag * 1.3 + clamp((c2 - c1) * 1.3, 0, 1) * 0.5);
      return [p.x + (right.x * ux + up.x * uy) * r, p.y + (right.y * ux + up.y * uy) * r, p.z + (right.z * ux + up.z * uy) * r];
    });
    inner.push(row(radius * flare + 5, -5.5, 0.055));
    outer.push(row(radius * flare + wall, 9, 0.03));
  }
  // Skylights: drop quads of the shell where a slow noise says so, and stitch by overlap.
  const hole = (k, i) => {
    const a = (i / segs) * TAU, m = k / n;
    return m > 0.12 && m < 0.88 && Math.sin(a) > 0.1 && noise3(k * 0.16 + o, Math.cos(a) * 1.1, Math.sin(a) * 1.1 + o) > open;
  };
  const pos = [...inner.flat(2), ...outer.flat(2)], idx = [], base = inner.length * segs;
  for (let k = 0; k < n; k++) for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    const a = k * segs + i, b = k * segs + j, c = a + segs, d = b + segs;
    if (hole(k, i)) {
      const wallQuad = (p, q) => idx.push(p, q, p + base, q, q + base, p + base, q, p, p + base, q + base, q, p + base);
      if (!hole(k - 1, i)) wallQuad(a, b);
      if (!hole(k + 1, i)) wallQuad(c, d);
      if (!hole(k, i - 1)) wallQuad(a, c);
      if (!hole(k, i + 1)) wallQuad(b, d);
      continue;
    }
    idx.push(a, c, b, b, c, d);
    idx.push(base + a, base + b, base + c, base + b, base + d, base + c);
  }
  for (const k of [0, n]) for (let i = 0; i < segs; i++) {
    const a = k * segs + i, b = k * segs + ((i + 1) % segs);
    k === 0 ? idx.push(a, b, a + base, b, b + base, a + base) : idx.push(b, a, a + base, b + base, b, a + base);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function column({ radius = 1.6, height = 18, broken = 0, seed = 1 }) {
  const parts = [], flutes = 14, segs = flutes * 4, rows = [], n = broken ? 14 : 9;
  const top = height * (broken || 1);
  for (let k = 0; k <= n; k++) {
    const t = k / n, y = 1.6 + t * (top - (broken ? 1.6 : 3.2));
    const r = radius * (1 - 0.16 * t * (height ? top / height : 1));
    rows.push(Array.from({ length: segs }, (_, i) => {
      const a = (i / segs) * TAU;
      const f = 1 - 0.075 * Math.abs(Math.sin((a * flutes) / 2));
      const jag = broken && k > n - 3 ? noise3(Math.cos(a) * 2 + seed, Math.sin(a) * 2, seed) * 2.6 * (k - n + 3) / 3 : 0;
      return [Math.cos(a) * r * f, y + jag, -Math.sin(a) * r * f];
    }));
  }
  parts.push(loft(rows, { capStart: [0, 1.6, 0], capEnd: [0, broken ? top - 0.4 : top - 1.6, 0] }));
  parts.push(at(block(radius * 3, 0.8, radius * 3, 0.14), 0, 0.4, 0));
  parts.push(at(new THREE.CylinderGeometry(radius * 1.12, radius * 1.36, 0.85, 32), 0, 1.2, 0));
  if (!broken) {
    parts.push(at(new THREE.CylinderGeometry(radius * 1.42, radius * 0.86, 1.1, 32), 0, top - 1.2, 0));
    parts.push(at(block(radius * 3, 0.75, radius * 3, 0.12), 0, top - 0.3, 0));
  }
  return crease(join(parts), 0.75);
}

function sweepArc({ radius, profile, from = 0, to = Math.PI, segs = 40 }) {
  const rows = [];
  for (let k = 0; k <= segs; k++) {
    const a = lerp(from, to, k / segs), c = Math.cos(a), s = Math.sin(a);
    rows.push(profile.map(([r, z]) => [c * (radius + r), s * (radius + r), z]));
  }
  const mid = (row) => row.reduce((m, p) => m.map((v, i) => v + p[i] / row.length), [0, 0, 0]);
  return loft(rows, { capStart: mid(rows[0]), capEnd: mid(rows.at(-1)) });
}

const MOULDING = [[0, 2.2], [0, 1.6], [0.7, 1.35], [0.7, -1.35], [0, -1.6], [0, -2.2], [1.0, -2.2], [3.0, -1.9], [3.0, -2.5], [4.0, -2.5], [4.0, 2.5], [3.0, 2.5], [3.0, 1.9], [1.0, 2.2]];

// Monumental marble archway standing in the XY plane, opening `span` wide, springing at `spring`.
export function archway({ span = 34, spring = 22, broken = false, legs = 0, scale = 1 }) {
  const parts = [], R = span / 2;
  parts.push(sweepArc({ radius: R, profile: MOULDING.map(([r, z]) => [r * scale, z * scale]), to: broken ? Math.PI * 0.62 : Math.PI, segs: 44 }));
  const arch = [parts[0]];
  arch.forEach((g) => at(g, 0, spring, 0));
  const w = 4.6 * scale, x = R + 2 * scale;
  for (const s of [-1, 1]) {
    const h = broken && s < 0 ? spring * 0.62 : spring;
    parts.push(at(block(w * 0.82, h + legs, w * 1.02, 0.2, broken ? 0.12 : 0, s), s * x, (h - legs) / 2, 0));
    if (h === spring) parts.push(at(block(w * 1.2, 1.4 * scale, w * 1.35, 0.2), s * x, spring - 0.5 * scale, 0));
    parts.push(at(block(w * 1.22, 2.0 * scale, w * 1.4, 0.24), s * x, scale - 0.2, 0));
    parts.push(at(block(w * 1.0, 0.9 * scale, w * 1.18, 0.16), s * x, spring * 0.45, 0));
  }
  if (!broken) parts.push(at(block(4.4 * scale, 7.2 * scale, 6 * scale, 0.35), 0, spring + R + 2.4 * scale, 0));
  return crease(join(parts), 0.5);
}

export function archTrim({ span = 34, spring = 22, scale = 1 }) {
  const R = span / 2;
  const profile = [[1.4, 2.35], [1.4, -2.35], [2.0, -2.5], [2.0, 2.5]].map(([r, z]) => [r * scale, z * scale]);
  const parts = [at(sweepArc({ radius: R, profile, segs: 44 }), 0, spring, 0)];
  parts.push(at(new THREE.CylinderGeometry(1.25 * scale, 1.25 * scale, 6.5 * scale, 24), 0, spring + R + 2.6 * scale, 0, Math.PI / 2));
  return crease(join(parts), 0.5);
}

export function wall({ length = 24, height = 9, seed = 1 }) {
  const r = rng(seed * 77), parts = [], rowH = 1.7;
  const rows = Math.round(height / rowH);
  for (let y = 0; y < rows; y++) {
    let x = -length / 2 - (y % 2) * 1.4;
    while (x < length / 2) {
      const w = r.range(2.2, 4.2);
      const crest = height * (0.62 + 0.5 * noise3(x * 0.11 + seed, seed, 1.5));
      if ((y + 0.5) * rowH < crest && x + w > -length / 2) parts.push(at(block(w - 0.06, rowH - 0.05, 2.2, 0.14, 0.09, r() * 99), x + w / 2, (y + 0.5) * rowH, r.range(-0.08, 0.08), 0, r.range(-0.015, 0.015)));
      x += w;
    }
  }
  return crease(join(parts), 0.5);
}

export function rotunda({ radius = 20, columns = 12, height = 17 }) {
  const parts = [];
  for (let k = 0; k < 4; k++) parts.push(at(new THREE.CylinderGeometry(radius + 5 - k * 1.5, radius + 5.2 - k * 1.5, 0.9, 72), 0, 0.45 + k * 0.9, 0));
  for (let i = 0; i < columns; i++) {
    const a = (i / columns) * TAU;
    parts.push(at(column({ radius: 1.35, height }), Math.cos(a) * radius, 3.6, Math.sin(a) * radius));
  }
  const ring = [[-1.9, 0], [-1.9, 1.7], [-2.4, 1.9], [-2.4, 2.6], [2.6, 2.6], [2.6, 1.9], [1.9, 1.7], [1.9, 0]];
  const rows = [];
  for (let k = 0; k <= 96; k++) {
    const a = (k / 96) * TAU;
    rows.push(ring.map(([r, y]) => [Math.cos(a) * (radius + r), y + 3.6 + height, Math.sin(a) * (radius + r)]));
  }
  parts.push(loft(rows));
  for (let i = 0; i < 12; i++) {
    const rib = sweepArc({ radius: radius - 0.8, profile: [[-0.5, 0.7], [-0.5, -0.7], [0.7, -0.7], [0.7, 0.7]], from: 0, to: Math.PI * 0.42, segs: 18 });
    parts.push(at(rib, 0, 5.8 + height, 0, 0, (i / 12) * TAU, 0));
  }
  parts.push(at(new THREE.TorusGeometry(radius * 0.27, 0.95, 10, 48), 0, 5.8 + height + (radius - 0.8) * 0.965, 0, Math.PI / 2));
  return crease(join(parts), 0.6);
}

export function obelisk({ height = 26, width = 4 }) {
  const w = width / 2, sq = (y, s) => [[w * s, y, w * s], [w * s, y, -w * s], [-w * s, y, -w * s], [-w * s, y, w * s]];
  return crease(join([
    at(block(width * 1.7, 1.6, width * 1.7, 0.2), 0, 0.8, 0), at(block(width * 1.35, 1.4, width * 1.35, 0.2), 0, 2.2, 0),
    loft([sq(2.8, 1), sq(height, 0.66)], { capStart: [0, 2.8, 0], capEnd: [0, height + width * 0.75, 0] }),
  ]), 0.4);
}

// Clustered hexagonal columns, the storm course's rock.
export function basalt({ seed = 1, radius = 16, height = 80, cell = 3.3, below = 70, dome = 0.55 }) {
  const r = rng(seed * 31), parts = [];
  const rows = Math.ceil(radius / (cell * 0.866)) + 1;
  for (let j = -rows; j <= rows; j++) for (let i = -rows; i <= rows; i++) {
    const x = (i + (j & 1) * 0.5) * cell, z = j * cell * 0.866;
    const edge = Math.hypot(x, z) / (radius * (1 + 0.35 * noise3(x * 0.06 + seed, z * 0.06, 2)));
    if (edge > 1) continue;
    const h = height * (1 - dome * edge ** 1.6) * (0.86 + 0.28 * noise3(x * 0.16 + seed, 7, z * 0.16) + 0.1 * r()) + (dome ? 0 : r.range(-0.35, 0.35));
    const c = cell * 0.565, hex = (y, s) => Array.from({ length: 6 }, (_, k) => {
      const a = ((k + 0.5) / 6) * TAU;
      return [x + Math.cos(a) * c * s, y, z - Math.sin(a) * c * s];
    });
    const base = -below * (0.72 + 0.3 * r()) * (1 - 0.35 * edge);
    const tilt = r.range(-0.35, 0.35);
    const top = hex(h, 0.86).map((p, k) => [p[0], p[1] + Math.cos((k / 6) * TAU) * tilt, p[2]]);
    parts.push(loft([hex(base, 0.7), hex(base + 5, 1), hex(h - 0.35, 1), top], { capStart: [x, base - 2, z], capEnd: [x, h + 0.02, z] }));
  }
  return crease(join(parts), 0.4);
}

// The giant tower the storm course climbs. Local y = 0 is the foot of the climb.
export function spire({ height = 250, below = 130, radius = 40 }) {
  const parts = [], trim = [], glow = [], sides = 16, sub = 6, segs = sides * sub;
  const tiers = [[-below, 1.45], [-20, 1.18], [36, 1.0], [92, 0.84], [146, 0.68], [196, 0.52], [height, 0.10]];
  const sizeAt = (y) => {
    for (let i = 0; i < tiers.length - 1; i++) if (y <= tiers[i + 1][0]) {
      const [y0, r0] = tiers[i], [y1, r1] = tiers[i + 1];
      return radius * lerp(r0, r1, (y - y0) / (y1 - y0));
    }
    return radius * 0.1;
  };
  const section = (y, grow, rib) => Array.from({ length: segs }, (_, i) => {
    const a = (i / segs) * TAU, k = (i % sub) / sub;
    const buttress = Math.floor(i / sub) % 2 === 0 ? smoothstep(0.02, 0.2, k) * smoothstep(0.98, 0.8, k) : 0;
    const r = (sizeAt(y) + grow) * (1 + rib * buttress) + ridged3(Math.cos(a) * 3, y * 0.05, Math.sin(a) * 3, 3) * 1.6 - 0.8;
    return [Math.cos(a) * r, y, -Math.sin(a) * r];
  });
  const rows = [];
  for (let t = 0; t < tiers.length - 1; t++) {
    const y0 = tiers[t][0], y1 = tiers[t + 1][0], span = y1 - y0;
    const steps = Math.max(5, Math.round(span / 9));
    for (let k = 0; k < steps; k++) {
      const y = lerp(y0, y1, k / steps), near = k / steps;
      rows.push(section(y, 0, 0.17 * (1 - near * 0.55)));
    }
    if (t < tiers.length - 2) {
      rows.push(section(y1 - 7, 0.5, 0.10), section(y1 - 4.5, 5.2, 0.05), section(y1 - 1.2, 6.2, 0.04), section(y1 - 0.6, 6.2, 0.04), section(y1 - 0.4, 0.5, 0.1));
    }
  }
  parts.push(loft(rows, { capStart: [0, -below, 0], capEnd: [0, height + 34, 0] }));
  for (let t = 1; t < tiers.length - 2; t++) {
    const y1 = tiers[t + 1][0];
    trim.push(at(new THREE.TorusGeometry(sizeAt(y1 - 3) + 6.9, 0.55, 8, 96), 0, y1 - 2.4, 0, Math.PI / 2));
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU, r = sizeAt(y1) + 5.2;
      parts.push(at(new THREE.ConeGeometry(2.1, 17, 6), Math.cos(a) * r, y1 + 7, Math.sin(a) * r));
      trim.push(at(new THREE.SphereGeometry(0.75, 12, 8), Math.cos(a) * r, y1 + 16.2, Math.sin(a) * r));
    }
  }
  for (let t = 1; t < tiers.length - 2; t++) for (let i = 0; i < 8; i++) for (let row = 0; row < 3; row++) {
    const y = lerp(tiers[t][0] + 12, tiers[t + 1][0] - 17, row / 2);
    const a = ((i * 2 + 1.5) / sides) * TAU, r = sizeAt(y) + 0.35;
    glow.push(at(block(1.5, 7.5, 1.1, 0.25), Math.cos(a) * r, y, -Math.sin(a) * r, 0, a + Math.PI / 2, 0));
  }
  return { stone: crease(join(parts), 0.7), trim: crease(join(trim), 0.8), glow: join(glow) };
}

// Segment of a shattered stone ring that once circled the spire.
export function ringShard({ radius = 100, arc = 0.5, seed = 1 }) {
  const profile = [[-3.2, 1.8], [-3.6, 0.8], [-3.6, -1.2], [-2.4, -3.6], [2.4, -3.6], [3.6, -1.2], [3.6, 0.8], [3.2, 1.8]];
  const rows = [], n = 26;
  for (let k = 0; k <= n; k++) {
    const t = k / n, a = (t - 0.5) * arc;
    const ruin = Math.min(1, Math.min(t, 1 - t) * 7 + 0.25);
    rows.push(profile.map(([r, y]) => {
      const j = noise3(r * 0.6 + seed, y * 0.6, t * 14) * (1.6 - ruin);
      return [Math.cos(a) * (radius + r * ruin + j) - radius, y * ruin + j * 0.6, Math.sin(a) * (radius + r * ruin)];
    }));
  }
  const mid = (row) => row.reduce((m, p) => m.map((v, i) => v + p[i] / row.length), [0, 0, 0]);
  return crease(loft(rows.reverse(), { capStart: mid(rows[0]), capEnd: mid(rows.at(-1)) }), 0.5);
}

export function crystals({ seed = 1, count = 9, size = 9, spread = 5, lean = 0.65 }) {
  const r = rng(seed * 53), parts = [];
  for (let i = 0; i < count; i++) {
    const main = i === 0, h = size * (main ? 1.25 : r.range(0.35, 0.95)), w = h * r.range(0.11, 0.17);
    const hex = (y, s) => Array.from({ length: 6 }, (_, k) => {
      const a = (k / 6) * TAU + i;
      return [Math.cos(a) * w * s * (1 + (k % 2) * 0.12), y, -Math.sin(a) * w * s];
    });
    const g = loft([hex(-h * 0.25, 0.7), hex(h * 0.72, 1.06)], { capStart: [0, -h * 0.3, 0], capEnd: [w * 0.25, h, 0] });
    const a = r() * TAU, d = main ? 0 : r.range(0.3, 1) * spread, tilt = main ? 0.08 : lean * r.range(0.4, 1);
    parts.push(at(g, Math.cos(a) * d, 0, Math.sin(a) * d, Math.sin(a) * tilt, r() * 6, -Math.cos(a) * tilt));
  }
  return crease(join(parts), 0.2);
}

// Black glass briar. Touching it costs a life, so it is the only spiky thing in the game.
export function thorns({ seed = 1, count = 26, radius = 9 }) {
  const r = rng(seed * 19), parts = [];
  parts.push(at(new THREE.IcosahedronGeometry(radius * 0.32, 1), 0, 0, 0));
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 2, a = i * 2.39996, q = Math.sqrt(1 - y * y);
    const dir = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
    const h = radius * r.range(0.65, 1.1);
    const g = new THREE.ConeGeometry(radius * r.range(0.055, 0.1), h, 5);
    g.translate(0, h / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    parts.push(g);
  }
  return crease(join(parts), 0.2);
}

export function boulder({ seed = 1, size = 1 }) {
  const g = mergeVertices(strip(new THREE.IcosahedronGeometry(size, 3)));
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const [a, b] = worley3((v.x / size) * 1.2 + seed * 7, (v.y / size) * 1.2, (v.z / size) * 1.2);
    v.multiplyScalar(0.75 + clamp((b - a) * 0.8, 0, 0.5) + noise3(v.x / size + seed, v.y / size, v.z / size) * 0.18);
    v.y *= 0.72;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function tree({ seed = 1, height = 11, style = 'round', simple = false }) {
  const r = rng(seed * 101), trunk = [], cards = { position: [], normal: [], uv: [], color: [], index: [] };
  const limb = (from, to, r0, r1, bend) => {
    const rows = [], n = simple ? 2 : 7, dir = new THREE.Vector3().subVectors(to, from);
    const side = new THREE.Vector3(-dir.z, 0.01, dir.x).normalize(), up = new THREE.Vector3().crossVectors(dir, side).normalize();
    for (let k = 0; k <= n; k++) {
      const t = k / n, c = from.clone().addScaledVector(dir, t).addScaledVector(side, Math.sin(t * Math.PI) * bend);
      const rr = lerp(r0, r1, Math.pow(t, 0.7)) * (k === 0 ? 1.5 : 1);
      rows.push(Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * TAU;
        return c.clone().addScaledVector(side, Math.cos(a) * rr).addScaledVector(up, Math.sin(a) * rr).toArray();
      }));
    }
    trunk.push(loft(rows, { capEnd: to.toArray() }));
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const blobs = [];
  if (style === 'pine') {
    limb(V(0, -0.6, 0), V(0, height * 0.96, 0), height * 0.032, 0.04, 0.1);
    for (let k = 0; k < 7; k++) {
      const t = k / 6, y = height * (0.24 + t * 0.70), w = height * 0.27 * (1 - t * 0.86);
      const n = Math.max(3, Math.round(9 - k));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + k;
        blobs.push({ c: V(Math.cos(a) * w * 0.62, y, Math.sin(a) * w * 0.62), r: w * 0.52, sy: 0.42 });
      }
    }
  } else {
    const fork = V(r.range(-0.6, 0.6), height * 0.46, r.range(-0.6, 0.6));
    limb(V(0, -0.8, 0), fork, height * 0.045, height * 0.03, r.range(-0.7, 0.7));
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + r() * 0.8, d = height * r.range(0.24, 0.36), y = height * r.range(0.62, 0.84);
      const tip = V(Math.cos(a) * d, y, Math.sin(a) * d);
      limb(fork.clone(), tip, height * 0.022, height * 0.008, r.range(-0.4, 0.4));
      blobs.push({ c: tip, r: height * r.range(0.19, 0.26), sy: 0.74 });
    }
    blobs.push({ c: V(0, height * 0.93, 0), r: height * 0.25, sy: 0.72 });
  }
  const top = height * 1.12, bottom = height * 0.25, center = V(0, height * 0.6, 0);
  const total = simple ? 68 : style === 'pine' ? 360 : 460, area = blobs.reduce((s, b) => s + b.r ** 2, 0);
  for (const b of blobs) {
    const n = Math.max(4, Math.round((total * b.r ** 2) / area));
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + 0.5) / n) * 2, a = i * 2.39996 + r(), q = Math.sqrt(1 - y * y);
      const d = V(Math.cos(a) * q, y, Math.sin(a) * q), depth = r.range(0.72, 1.04);
      const p = V(b.c.x + d.x * b.r * depth, b.c.y + d.y * b.r * depth * b.sy, b.c.z + d.z * b.r * depth);
      const nrm = d.clone().lerp(p.clone().sub(center).normalize(), 0.45).normalize();
      const s = (style === 'pine' ? 0.52 : 0.62) * height * (simple ? 0.21 : 0.115) * r.range(0.8, 1.35);
      const face = d.clone().add(V(r.range(-0.8, 0.8), r.range(-0.4, 0.8), r.range(-0.8, 0.8))).normalize();
      const ux = V(face.z, 0, -face.x).normalize().applyAxisAngle(face, r() * TAU), uy = V(0, 0, 0).crossVectors(face, ux);
      const shade = clamp(0.38 + 0.62 * smoothstep(bottom, top, p.y) + 0.22 * d.y, 0.25, 1.15), tint = r();
      const base = cards.position.length / 3;
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        cards.position.push(p.x + (ux.x * cx + uy.x * cy) * s, p.y + (ux.y * cx + uy.y * cy) * s, p.z + (ux.z * cx + uy.z * cy) * s);
        cards.normal.push(nrm.x, nrm.y, nrm.z);
        cards.uv.push(cx * 0.5 + 0.5, cy * 0.5 + 0.5);
        cards.color.push(shade, tint, p.y / height);
      }
      cards.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const leaves = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) leaves.setAttribute(name, new THREE.Float32BufferAttribute(cards[name], size));
  leaves.setIndex(cards.index);
  return { trunk: join(trunk), leaves };
}
