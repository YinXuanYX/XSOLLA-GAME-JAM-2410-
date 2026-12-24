import * as THREE from 'three';
import { CLOTH, SIDE } from './paint.js';

const STEP = 1 / 120, COARSE = 1 / 60;

/**
 * Two cloth tails. Each is a chain of points solved in a frame that travels with the courier,
 * so the pull of flight arrives as wind. That keeps it stable at any speed and across teleports.
 */
export class Scarf {
  // `coarse` halves the solver's rate, for scarves seen from a distance.
  constructor(material, { segments = 18, length = [2.8, 2.5], cheap = false, coarse = false } = {}) {
    this.h = coarse ? COARSE : STEP;
    this.n = segments + 1;
    this.rest = length.map((l) => l / segments);
    this.length = length;
    this.cheap = cheap;
    this.columns = cheap && segments < 14 ? 2 : 8;
    this.rows = cheap ? segments : segments * 2;
    this.p = new Float32Array(this.n * 6);
    this.o = new Float32Array(this.n * 6);
    this.draw = new Float32Array(this.n * 6);
    this.carry = 0;
    this.time = 0;
    this.wind = new THREE.Vector3();
    this.lastVelocity = new THREE.Vector3();
    this.inertia = new THREE.Vector3();
    this.side = new THREE.Vector3(1, 0, 0);
    this.anchorPrev = [new THREE.Vector3(), new THREE.Vector3()];
    this.gust = 0;
    this.mesh = new THREE.Mesh(this.createGeometry(), material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = !cheap;
    this.mesh.receiveShadow = !cheap;
  }

  createGeometry() {
    const { rows } = this;
    const verts = (rows + 1) * (this.columns + 1) * 2;
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.normal = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const color = new Float32Array(verts * 3);
    const cloth = new Float32Array(verts * 2);
    const part = new Float32Array(verts).fill(SIDE.R);
    part.fill(SIDE.L, 0, verts / 2);
    const idx = [];
    const c = new THREE.Color();
    let i = 0;
    for (let t = 0; t < 2; t++) {
      const base = t * (rows + 1) * (this.columns + 1);
      for (let r = 0; r <= rows; r++) {
        const s = r / rows;
        c.set(t ? CLOTH.R : CLOTH.L).multiplyScalar(0.75 + 0.25 * s);
        for (let k = 0; k <= this.columns; k++) {
          cloth.set([(k / this.columns) * 2 - 1, (1 - s) * this.length[t]], (base + r * (this.columns + 1) + k) * 2);
          color[i++] = c.r;
          color[i++] = c.g;
          color[i++] = c.b;
          if (r < rows && k < this.columns) {
            const a = base + r * (this.columns + 1) + k;
            idx.push(a, a + this.columns + 1, a + 1, a + 1, a + this.columns + 1, a + this.columns + 2);
          }
        }
      }
    }
    g.setAttribute('position', this.position);
    g.setAttribute('normal', this.normal);
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setAttribute('aCloth', new THREE.BufferAttribute(cloth, 2));
    g.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
    g.setIndex(idx);
    return g;
  }

  /** anchors are offsets from the courier position. */
  reset(anchors, yaw) {
    for (let t = 0; t < 2; t++) {
      this.anchorPrev[t].copy(anchors[t]);
      for (let i = 0; i < this.n; i++) {
        const j = (t * this.n + i) * 3;
        const d = i * this.rest[t];
        this.p[j] = anchors[t].x + (Math.sin(yaw) * 0.9 + (t ? 0.3 : -0.3) * Math.cos(yaw)) * d;
        this.p[j + 1] = anchors[t].y - d * 0.25;
        this.p[j + 2] = anchors[t].z + (Math.cos(yaw) * 0.9 - (t ? 0.3 : -0.3) * Math.sin(yaw)) * d;
      }
    }
    this.o.set(this.p);
    this.draw.set(this.p);
    this.lastVelocity.set(0, 0, 0);
    this.inertia.set(0, 0, 0);
    this.carry = 0;
    this.primed = false;
  }

  /**
   * spheres: [x, y, z, radius...] relative to the courier. floor: relative height of the ground or -Infinity.
   * right: unit vector the tails fan along.
   */
  update(dt, velocity, anchors, right, spheres, floor) {
    if (dt > 0) {
      this.time += dt;
      const speed = velocity.length();
      if (!this.primed) {
        this.lastVelocity.copy(velocity);
        this.primed = true;
      }
      // Acceleration drags the cloth back. It is bounded, since a hook can pull at 200 m/s2.
      this.inertia.subVectors(this.lastVelocity, velocity).multiplyScalar(1 / Math.max(dt, 1 / 240));
      const a = this.inertia.length();
      if (a > 40) this.inertia.multiplyScalar(40 / a);
      this.lastVelocity.copy(velocity);

      const calm = 1 - THREE.MathUtils.smoothstep(speed, 2, 14);
      this.speed = speed;
      const eased = speed > 1e-4 ? (34 * Math.tanh(speed / 34)) / speed : 0;
      this.wind.copy(velocity).multiplyScalar(-eased);
      // A standing breeze from behind the left shoulder keeps the tails alive at rest.
      const swell = 0.75 + 0.35 * Math.sin(this.time * 0.9) + 0.2 * Math.sin(this.time * 2.3 + 1);
      this.wind.x += (right.x * 1.25 - right.z * 0.8) * calm * swell;
      this.wind.y += 0.3 * calm * swell;
      this.wind.z += (right.z * 1.25 + right.x * 0.8) * calm * swell;
      this.side.copy(right);

      this.carry += dt;
      const { h } = this, steps = Math.min(14, Math.floor(this.carry / h));
      for (let s = 1; s <= steps; s++) this.solve(anchors, s / steps, spheres, floor);
      if (steps > 0) {
        this.anchorPrev[0].copy(anchors[0]);
        this.anchorPrev[1].copy(anchors[1]);
      }
      this.carry -= Math.floor(this.carry / h) * h;
    }
    const mix = this.carry / this.h;
    for (let i = 0; i < this.p.length; i++) this.draw[i] = this.p[i] + (this.p[i] - this.o[i]) * mix;
    this.skin(anchors);
  }

  solve(anchors, f, spheres, floor) {
    const { p, o, n, wind, inertia, side, h } = this;
    const windSpeed = wind.length();
    const drag = 7;
    const keep = 1 / (1 + drag * h);
    const t0 = this.time * 2.1;
    for (let t = 0; t < 2; t++) {
      const sign = t ? 1 : -1;
      const L = this.rest[t];
      const root = t * n * 3;
      o[root] = p[root];
      o[root + 1] = p[root + 1];
      o[root + 2] = p[root + 2];
      const from = this.anchorPrev[t];
      p[root] = from.x + (anchors[t].x - from.x) * f;
      p[root + 1] = from.y + (anchors[t].y - from.y) * f;
      p[root + 2] = from.z + (anchors[t].z - from.z) * f;
      for (let i = 1; i < n; i++) {
        const j = root + i * 3;
        const s = i / (n - 1);
        // Turbulence travels down the cloth and grows toward the tip.
        const phase = t0 * (1.4 + windSpeed * 0.05) - i * 0.55 + t * 2.4;
        const rough = windSpeed * (0.05 + 0.1 * s);
        const lateral = Math.sin(phase) + 0.6 * Math.sin(phase * 1.73 + 1.3);
        const vertical = Math.sin(phase * 1.21 + 2.1) + 0.5 * Math.sin(phase * 2.17);
        // Each tail planes outward, so from behind they frame the body in a V.
        const fan = sign * windSpeed * (0.3 - 0.16 * s);
        const wx = wind.x + side.x * (fan + lateral * rough);
        const wy = wind.y + vertical * rough;
        const wz = wind.z + side.z * (fan + lateral * rough);
        for (let c = 0; c < 3; c++) {
          const w = c === 0 ? wx : c === 1 ? wy : wz;
          const g = c === 0 ? inertia.x : c === 1 ? inertia.y - 7 : inertia.z;
          const v = ((p[j + c] - o[j + c]) / h + (drag * w + g) * h) * keep;
          o[j + c] = p[j + c];
          p[j + c] += v * h;
        }
      }
      const passes = this.cheap ? 1 : 5;
      for (let k = 0; k < passes; k++) {
        for (let i = 1; i < n; i++) this.link(root + (i - 1) * 3, root + i * 3, L, i === 1 ? 0 : 0.5);
        if (!this.cheap) for (let i = 2; i < n; i++) this.bend(root + (i - 2) * 3, root + i * 3, L * 1.55);
        if (spheres) this.collide(root, spheres, floor);
      }
      // One last pass from the root makes the tail inextensible whatever happened above.
      for (let i = 1; i < n; i++) this.link(root + (i - 1) * 3, root + i * 3, L, 0);
      const top = (this.cheap ? 40 : 60) * h;
      for (let i = 1; i < n; i++) {
        const j = root + i * 3;
        const dx = p[j] - o[j];
        const dy = p[j + 1] - o[j + 1];
        const dz = p[j + 2] - o[j + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > top) {
          o[j] = p[j] - (dx * top) / d;
          o[j + 1] = p[j + 1] - (dy * top) / d;
          o[j + 2] = p[j + 2] - (dz * top) / d;
        }
      }
    }
  }

  /** share is how much of the correction the first point takes. */
  link(a, b, L, share) {
    const { p } = this;
    const dx = p[b] - p[a];
    const dy = p[b + 1] - p[a + 1];
    const dz = p[b + 2] - p[a + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 1e-6) {
      p[b + 1] = p[a + 1] - L;
      return;
    }
    const k = (d - L) / d;
    p[a] += dx * k * share;
    p[a + 1] += dy * k * share;
    p[a + 2] += dz * k * share;
    p[b] -= dx * k * (1 - share);
    p[b + 1] -= dy * k * (1 - share);
    p[b + 2] -= dz * k * (1 - share);
  }

  bend(a, b, min) {
    const { p } = this;
    const dx = p[b] - p[a];
    const dy = p[b + 1] - p[a + 1];
    const dz = p[b + 2] - p[a + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= min || d < 1e-6) return;
    const k = ((min - d) / d) * 0.35;
    p[b] += dx * k;
    p[b + 1] += dy * k;
    p[b + 2] += dz * k;
  }

  collide(root, spheres, floor) {
    const { p, n } = this;
    for (let i = 1; i < n; i++) {
      const j = root + i * 3;
      for (let s = 0; s < spheres.length; s += 4) {
        const dx = p[j] - spheres[s];
        const dy = p[j + 1] - spheres[s + 1];
        const dz = p[j + 2] - spheres[s + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        const r = spheres[s + 3];
        if (d2 >= r * r || d2 < 1e-9) continue;
        const k = r / Math.sqrt(d2) - 1;
        p[j] += dx * k;
        p[j + 1] += dy * k;
        p[j + 2] += dz * k;
      }
      if (p[j + 1] < floor) p[j + 1] = floor;
    }
  }

  /**
   * Builds the ribbon from the chain: a transported frame, a travelling flutter, folds and a tapered tip.
   * Written with plain numbers because it runs for every vertex of every frame.
   */
  skin(anchors) {
    const { draw, n, rows, position, normal, time } = this;
    const pos = position.array;
    const W = this.columns + 1;
    const pace = Math.min(1, (this.speed || 0) / 45);
    const c = CURVE;
    for (let t = 0; t < 2; t++) {
      const root = t * n * 3;
      const base = t * (rows + 1) * W;
      const len = this.length[t];
      // The ribbon starts flat across the shoulders and turns with the chain.
      let sx = this.side.x;
      let sy = this.side.y;
      let sz = this.side.z;
      const shiftX = anchors[t].x - draw[root];
      const shiftY = anchors[t].y - draw[root + 1];
      const shiftZ = anchors[t].z - draw[root + 2];
      for (let r = 0; r <= rows; r++) {
        const s = r / rows;
        curve(draw, root, n, s * (n - 1));
        const pin = (1 - s) * (1 - s) * (1 - s);
        const tx = c[3];
        const ty = c[4];
        const tz = c[5];
        const along = sx * tx + sy * ty + sz * tz;
        sx -= tx * along;
        sy -= ty * along;
        sz -= tz * along;
        let l = Math.sqrt(sx * sx + sy * sy + sz * sz);
        if (l < 0.01) {
          sx = tz + ty * 1e-3;
          sy = 1e-3;
          sz = -tx;
          l = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
        }
        sx /= l;
        sy /= l;
        sz /= l;
        const nx = sy * tz - sz * ty;
        const ny = sz * tx - sx * tz;
        const nz = sx * ty - sy * tx;
        const phase = s * len * 5.2 - time * (7 + 15 * pace) + t * 1.9;
        const twist = (t ? -1 : 1) * 0.35 + s * (0.55 * Math.sin(phase * 0.42 + 1) + 0.35 * Math.sin(time * 1.3 + t * 2));
        const ct = Math.cos(twist);
        const st = Math.sin(twist);
        const e = Math.min(1, s / 0.22);
        const swell = e * e * (3 - 2 * e);
        const wave = Math.sin(phase) * (0.012 + 0.05 * s) * swell * (0.6 + 0.6 * pace);
        const end = Math.max(0, (s - 0.8) / 0.2);
        const tip = Math.sqrt(Math.max(0, 1 - end * end));
        const width = (0.075 + 0.075 * swell + 0.025 * s) * (0.05 + 0.95 * tip);
        const curl = 0.09 * Math.sin(phase * 0.7);
        const tilt = 0.03 * s * Math.sin(phase * 1.3 + 0.8);
        for (let k = 0; k < W; k++) {
          const u = k / this.columns - 0.5;
          const fold = 0.017 * (1 - 0.55 * s) * Math.sin(u * 13 + s * 6 + t) * swell + 0.012 * (1 - swell) * Math.cos(u * 19) + u * u * curl;
          const lift = wave + fold * tip + tilt * u;
          const a = u * width * ct - lift * st;
          const b = u * width * st + lift * ct;
          const j = (base + r * W + k) * 3;
          pos[j] = c[0] + shiftX * pin + sx * a + nx * b;
          pos[j + 1] = c[1] + shiftY * pin + sy * a + ny * b;
          pos[j + 2] = c[2] + shiftZ * pin + sz * a + nz * b;
        }
      }
      this.shade(base);
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  /** Vertex normals from neighbours in the grid. */
  shade(base) {
    const pos = this.position.array;
    const nrm = this.normal.array;
    const W = this.columns + 1;
    for (let r = 0; r <= this.rows; r++) {
      for (let k = 0; k < W; k++) {
        const a = (base + Math.max(0, r - 1) * W + k) * 3;
        const b = (base + Math.min(this.rows, r + 1) * W + k) * 3;
        const c = (base + r * W + Math.max(0, k - 1)) * 3;
        const d = (base + r * W + Math.min(this.columns, k + 1)) * 3;
        const tx = pos[b] - pos[a];
        const ty = pos[b + 1] - pos[a + 1];
        const tz = pos[b + 2] - pos[a + 2];
        const ax = pos[d] - pos[c];
        const ay = pos[d + 1] - pos[c + 1];
        const az = pos[d + 2] - pos[c + 2];
        const nx = ty * az - tz * ay;
        const ny = tz * ax - tx * az;
        const nz = tx * ay - ty * ax;
        const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
        const j = (base + r * W + k) * 3;
        nrm[j] = l > 1e-9 ? nx / l : 0;
        nrm[j + 1] = l > 1e-9 ? ny / l : 1;
        nrm[j + 2] = l > 1e-9 ? nz / l : 0;
      }
    }
  }
}

// Position and unit tangent written by curve().
const CURVE = new Float64Array(6);

/** Uniform Catmull-Rom at x in [0, n - 1]. */
function curve(p, root, n, x) {
  const i = Math.min(n - 2, Math.floor(x));
  const f = x - i;
  const a = root + Math.max(0, i - 1) * 3;
  const b = root + i * 3;
  const d = root + Math.min(n - 1, i + 2) * 3;
  const f2 = f * f;
  const f3 = f2 * f;
  const w0 = -0.5 * f3 + f2 - 0.5 * f;
  const w1 = 1.5 * f3 - 2.5 * f2 + 1;
  const w2 = -1.5 * f3 + 2 * f2 + 0.5 * f;
  const w3 = 0.5 * f3 - 0.5 * f2;
  const d0 = -1.5 * f2 + 2 * f - 0.5;
  const d1 = 4.5 * f2 - 5 * f;
  const d2 = -4.5 * f2 + 4 * f + 0.5;
  const d3 = 1.5 * f2 - f;
  let sum = 0;
  for (let k = 0; k < 3; k++) {
    CURVE[k] = p[a + k] * w0 + p[b + k] * w1 + p[b + 3 + k] * w2 + p[d + k] * w3;
    const v = p[a + k] * d0 + p[b + k] * d1 + p[b + 3 + k] * d2 + p[d + k] * d3;
    CURVE[3 + k] = v;
    sum += v * v;
  }
  const l = Math.sqrt(sum);
  if (l > 1e-9) {
    CURVE[3] /= l;
    CURVE[4] /= l;
    CURVE[5] /= l;
  } else {
    CURVE[3] = 0;
    CURVE[4] = -1;
    CURVE[5] = 0;
  }
}
