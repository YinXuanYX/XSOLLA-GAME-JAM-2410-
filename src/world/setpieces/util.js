import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const bump = (x, centre, width) => Math.exp(-(((x - centre) / width) ** 2));

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// Lattice values are read from a table, which keeps noise cheap enough to carve with.
const LATTICE = new Float32Array(4096);
for (let i = 0; i < 4096; i++) LATTICE[i] = hash3(i, 7, 13) * 2 - 1;
const PERM = new Uint16Array(4096);
for (let i = 0; i < 4096; i++) PERM[i] = (hash3(i, 3, 29) * 4096) | 0;

// Value noise in [-1, 1]. `period` wraps the lattice so textures can tile.
export function noise3(x, y, z, period = 0) {
  let x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  let u = x - x0, v = y - y0, w = z - z0;
  u = u * u * u * (u * (u * 6 - 15) + 10);
  v = v * v * v * (v * (v * 6 - 15) + 10);
  w = w * w * w * (w * (w * 6 - 15) + 10);
  let x1 = x0 + 1, y1 = y0 + 1, z1 = z0 + 1;
  if (period) {
    x0 = ((x0 % period) + period) % period;
    x1 = x0 + 1 === period ? 0 : x0 + 1;
    y0 = ((y0 % period) + period) % period;
    y1 = y0 + 1 === period ? 0 : y0 + 1;
    z0 = ((z0 % period) + period) % period;
    z1 = z0 + 1 === period ? 0 : z0 + 1;
  }
  const a0 = PERM[z0 & 4095], a1 = PERM[z1 & 4095];
  const b00 = PERM[(a0 + y0) & 4095], b01 = PERM[(a0 + y1) & 4095], b10 = PERM[(a1 + y0) & 4095], b11 = PERM[(a1 + y1) & 4095];
  const c00 = LATTICE[(b00 + x0) & 4095], c01 = LATTICE[(b01 + x0) & 4095], c10 = LATTICE[(b10 + x0) & 4095], c11 = LATTICE[(b11 + x0) & 4095];
  const e00 = c00 + (LATTICE[(b00 + x1) & 4095] - c00) * u, e01 = c01 + (LATTICE[(b01 + x1) & 4095] - c01) * u;
  const e10 = c10 + (LATTICE[(b10 + x1) & 4095] - c10) * u, e11 = c11 + (LATTICE[(b11 + x1) & 4095] - c11) * u;
  const f0 = e00 + (e01 - e00) * v;
  return f0 + (e10 + (e11 - e10) * v - f0) * w;
}

export function fbm3(x, y, z, octaves = 4, period = 0) {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * f, y * f, z * f + i * 17, period ? period * f : 0);
    amp *= 0.5;
    f *= 2;
  }
  return sum;
}

// Monotone cubic through [[t, value], ...]. No overshoot, so profiles stay clean.
export function curve(keys) {
  const n = keys.length;
  const t = keys.map((k) => k[0]), v = keys.map((k) => k[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((v[i + 1] - v[i]) / (t[i + 1] - t[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (x) => {
    if (x <= t[0]) return v[0];
    if (x >= t[n - 1]) return v[n - 1];
    let i = 0;
    while (x > t[i + 1]) i++;
    const h = t[i + 1] - t[i], s = (x - t[i]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * v[i + 1] + (s3 - s2) * h * m[i + 1];
  };
}

const det = (a, b, c) => a.x * (b.y * c.z - b.z * c.y) - a.y * (b.x * c.z - b.z * c.x) + a.z * (b.x * c.y - b.y * c.x);

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nm = new THREE.Matrix3();

// Accumulates indexed triangles. `extra` maps attribute name to item size, filled from the point
// objects handed in, or from `defaults` when a point leaves it out.
export class MeshBuilder {
  constructor(extra = {}, defaults = {}) {
    this.position = [];
    this.normal = [];
    this.uv = [];
    this.index = [];
    this.extra = Object.entries(extra).map(([name, size]) => ({ name, size, data: [], fallback: defaults[name] ?? new Array(size).fill(0) }));
  }

  get count() {
    return this.position.length / 3;
  }

  vertex(p, n, u = 0, v = 0, attrs = p) {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    for (const e of this.extra) {
      const src = attrs[e.name] ?? e.fallback;
      if (e.size === 1) e.data.push(typeof src === 'number' ? src : src[0]);
      else for (let i = 0; i < e.size; i++) e.data.push(src[i]);
    }
    return this.count - 1;
  }

  // Surface over a (rows + 1) x (cols + 1) lattice. fn(u, v) returns { x, y, z, uv?, ...attributes }.
  // Normals come from lattice neighbours, so a closed loft has no seam. Closed lofts face outward by themselves,
  // open sheets face `toward`.
  grid(rows, cols, fn, { closed = false, flip = null, us = null, vs = null, toward = null } = {}) {
    const pts = [];
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) pts.push(fn(us ? us[i] : i / rows, vs ? vs[j] : j / cols, i, j));
    }
    const at = (i, j) => pts[i * (cols + 1) + j];
    if (toward) {
      const i = rows >> 1, j = cols >> 1, a = at(i, j), b = at(i, j + 1), c = at(i + 1, j);
      const cross = det({ x: c.x - a.x, y: c.y - a.y, z: c.z - a.z }, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, toward);
      flip = cross < 0;
    }
    if (flip === null) {
      let volume = 0;
      for (let i = 0; closed && i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1);
          volume += det(a, c, b) + det(b, c, d);
        }
      }
      flip = volume < 0;
    }
    const base = this.count;
    const du = new THREE.Vector3(), dv = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        const p = at(i, j);
        let step = 1;
        do {
          const a = at(Math.max(i - step, 0), j), b = at(Math.min(i + step, rows), j);
          const c = at(i, closed ? (j - 1 + cols) % cols : Math.max(j - 1, 0));
          const d = at(i, closed ? (j + 1) % cols : Math.min(j + 1, cols));
          du.subVectors(b, a);
          dv.subVectors(d, c);
          if (dv.lengthSq() < 1e-10) {
            const k = i === 0 ? 1 : i === rows ? rows - 1 : i;
            dv.subVectors(at(k, closed ? (j + 1) % cols : Math.min(j + 1, cols)), at(k, closed ? (j - 1 + cols) % cols : Math.max(j - 1, 0)));
          }
          n.crossVectors(du, dv);
          step++;
        } while (n.lengthSq() < 1e-14 && step < 4);
        n.normalize();
        if (flip) n.negate();
        this.vertex(p, n, p.uv ? p.uv[0] : i / rows, p.uv ? p.uv[1] : j / cols);
      }
    }
    for (let i = 0; i < rows; i++) {
      if (us && us[i + 1] - us[i] < 1e-6) continue;
      for (let j = 0; j < cols; j++) {
        if (vs && vs[j + 1] - vs[j] < 1e-6) continue;
        const a = base + i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
        if (flip) this.index.push(a, b, c, b, d, c);
        else this.index.push(a, c, b, b, c, d);
      }
    }
    return base;
  }

  add(geometry, matrix, attrs = {}, uvScale = null) {
    const p = geometry.attributes.position, n = geometry.attributes.normal, uv = geometry.attributes.uv;
    const base = this.count;
    _nm.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      _n.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize();
      this.vertex(_v, _n, uv ? uv.getX(i) * (uvScale ? uvScale[0] : 1) : 0, uv ? uv.getY(i) * (uvScale ? uvScale[1] : 1) : 0, attrs);
    }
    const flip = matrix.determinant() < 0;
    const idx = geometry.index;
    const total = idx ? idx.count : p.count;
    for (let i = 0; i < total; i += 3) {
      const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
      if (flip) this.index.push(base + a, base + c, base + b);
      else this.index.push(base + a, base + b, base + c);
    }
    return base;
  }

  // Tube along a polyline with a parallel transported frame. radius: number or fn(t).
  tube(points, radius, sides = 6, attrs = {}, uvLength = 1, caps = true) {
    const n = points.length;
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), out = new THREE.Vector3(), p = new THREE.Vector3();
    const base = this.count;
    let length = 0;
    for (let i = 0; i < n; i++) {
      T.subVectors(points[Math.min(i + 1, n - 1)], points[Math.max(i - 1, 0)]).normalize();
      if (i === 0) N.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0);
      else length += points[i].distanceTo(points[i - 1]);
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      const r = typeof radius === 'function' ? radius(i / (n - 1)) : radius;
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * TAU;
        out.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        p.copy(points[i]).addScaledVector(out, r);
        this.vertex(p, out, j / sides, length * uvLength, attrs);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const a = base + i * (sides + 1) + j, b = a + 1, c = a + sides + 1, d = c + 1;
        this.index.push(a, b, c, b, d, c);
      }
    }
    if (caps) {
      for (const end of [0, n - 1]) {
        T.subVectors(points[end], points[end === 0 ? 1 : n - 2]).normalize();
        const r0 = base + end * (sides + 1);
        const start = this.count;
        for (let j = 0; j < sides; j++) {
          p.fromArray(this.position, (r0 + j) * 3);
          this.vertex(p, T, 0, 0, attrs);
        }
        for (let j = 1; j < sides - 1; j++) {
          if (end === 0) this.index.push(start, start + j + 1, start + j);
          else this.index.push(start, start + j, start + j + 1);
        }
      }
    }
  }

  // Rectangular beam swept along points. `out(i)` gives the outward direction, h is measured along it, w across.
  sweep(points, out, w, h, attrs = {}, uvLength = 0.25) {
    const n = points.length, T = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
    const corners = [], lengths = [];
    let length = 0;
    for (let i = 0; i < n; i++) {
      T.subVectors(points[Math.min(i + 1, n - 1)], points[Math.max(i - 1, 0)]).normalize();
      N.copy(typeof out === 'function' ? out(i) : out);
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      if (i) length += points[i].distanceTo(points[i - 1]);
      lengths.push(length * uvLength);
      const W = (typeof w === 'function' ? w(i / (n - 1)) : w) / 2, Hh = (typeof h === 'function' ? h(i / (n - 1)) : h) / 2;
      corners.push([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => new THREE.Vector3().copy(points[i]).addScaledVector(B, a * W).addScaledVector(N, b * Hh)));
    }
    const nrm = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (let f = 0; f < 4; f++) {
      const g = (f + 1) % 4, base = this.count;
      for (let i = 0; i < n; i++) {
        const k = Math.min(i, n - 2);
        e1.subVectors(corners[k + 1][f], corners[k][f]);
        e2.subVectors(corners[k][g], corners[k][f]);
        nrm.crossVectors(e2, e1).normalize();
        this.vertex(corners[i][f], nrm, lengths[i], 0.02, attrs);
        this.vertex(corners[i][g], nrm, lengths[i], 0.105, attrs);
        if (i < n - 1) this.index.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2);
      }
    }
    for (const end of [0, n - 1]) {
      const base = this.count, q = corners[end];
      nrm.subVectors(points[end], points[end ? n - 2 : 1]).normalize();
      for (const c of q) this.vertex(c, nrm, 0, 0, attrs);
      if (end) this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else this.index.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    for (const e of this.extra) g.setAttribute(e.name, new THREE.Float32BufferAttribute(e.data, e.size));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.index, 1) : new THREE.Uint16BufferAttribute(this.index, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// RGBA texture from fn(u, v, out) with out in 0..1. Works without a DOM.
export function dataTexture(size, fn, { srgb = false } = {}) {
  const data = new Uint8Array(size * size * 4);
  const out = [0, 0, 0, 1];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      fn((x + 0.5) / size, (y + 0.5) / size, out);
      const k = (y * size + x) * 4;
      for (let c = 0; c < 4; c++) data[k + c] = clamp(out[c]) * 255 + 0.5;
    }
  }
  return finishTexture(data, size, srgb);
}

function finishTexture(data, size, srgb) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Tangent space normal map from one channel of a height texture. strength = height range / tile size in texels.
export function normalFromHeight(tex, channel, strength) {
  const { data, width: n } = tex.image;
  const out = new Uint8Array(n * n * 4);
  const h = (x, y) => data[(((y + n) % n) * n + ((x + n) % n)) * 4 + channel] / 255;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = (h(x - 1, y) - h(x + 1, y)) * strength, dy = (h(x, y - 1) - h(x, y + 1)) * strength;
      const l = 1 / Math.hypot(dx, dy, 1), k = (y * n + x) * 4;
      out[k] = (dx * l * 0.5 + 0.5) * 255;
      out[k + 1] = (dy * l * 0.5 + 0.5) * 255;
      out[k + 2] = (l * 0.5 + 0.5) * 255;
      out[k + 3] = 255;
    }
  }
  return finishTexture(out, n, false);
}

// Bump from the screen derivatives of a height in metres.
export const GLSL_BUMP = /* glsl */ `
vec3 bumpNormal(vec3 viewPos, vec3 n, vec2 dh, float face) {
  vec3 sx = dFdx(viewPos), sy = dFdy(viewPos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  return normalize((abs(det) + 1e-9) * n - sign(det) * (dh.x * r1 + dh.y * r2));
}
`;

export function triangleCount(geometry) {
  return (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
}
