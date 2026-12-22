// Signed distance modelling and surface nets, used to carve sculpture.
import { rng } from './util.js';

export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

export function ellipsoid(x, y, z, a, b, c) {
  const u = x / a, v = y / b, w = z / c;
  const k0 = Math.sqrt(u * u + v * v + w * w);
  if (k0 < 1e-5) return -Math.min(a, b, c);
  return (k0 * (k0 - 1)) / Math.sqrt((u * u) / (a * a) + (v * v) / (b * b) + (w * w) / (c * c));
}

export function ellipse(x, z, a, c) {
  const u = x / a, w = z / c, k0 = Math.sqrt(u * u + w * w);
  return k0 < 1e-5 ? -Math.min(a, c) : (k0 * (k0 - 1)) / Math.sqrt((u * u) / (a * a) + (w * w) / (c * c));
}

// Tapered capsule from a to b.
export function limb(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  let px = x - ax, py = y - ay, pz = z - az;
  let h = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz);
  h = h < 0 ? 0 : h > 1 ? 1 : h;
  px -= dx * h;
  py -= dy * h;
  pz -= dz * h;
  return Math.sqrt(px * px + py * py + pz * pz) - (ra + (rb - ra) * h);
}

// Irregular convex rock with flat faces. Subtracted, it leaves a clean fracture.
export function rock(cx, cy, cz, r, seed, faces = 10, squash = [1, 1, 1]) {
  const R = rng(seed), planes = [];
  for (let i = 0; i < faces; i++) {
    const y = 1 - (2 * (i + 0.5)) / faces, a = i * 2.39996 + R() * 0.9, s = Math.sqrt(1 - y * y);
    let nx = s * Math.cos(a) + (R() - 0.5) * 0.3, ny = y + (R() - 0.5) * 0.3, nz = s * Math.sin(a) + (R() - 0.5) * 0.3;
    nx /= squash[0];
    ny /= squash[1];
    nz /= squash[2];
    const l = Math.hypot(nx, ny, nz);
    planes.push(nx / l, ny / l, nz / l, (r * (0.78 + 0.3 * R())) / l);
  }
  const far = r * 1.9 * Math.max(...squash);
  return (x, y, z) => {
    const q = (x - cx) * (x - cx) + (y - cy) * (y - cy) + (z - cz) * (z - cz);
    if (q > far * far) return Math.sqrt(q) - far * 0.8;
    let d = -1e9;
    for (let i = 0; i < planes.length; i += 4) {
      const e = (x - cx) * planes[i] + (y - cy) * planes[i + 1] + (z - cz) * planes[i + 2] - planes[i + 3];
      if (e > d) d = e;
    }
    return d;
  };
}

// Precomputed curve for the inner loop.
export function table(fn, from, to, n = 256) {
  const data = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) data[i] = fn(from + ((to - from) * i) / n);
  const scale = n / (to - from);
  return (x) => {
    const t = (x - from) * scale;
    if (t <= 0) return data[0];
    if (t >= n) return data[n];
    const i = t | 0;
    return data[i] + (data[i + 1] - data[i]) * (t - i);
  };
}

const BLOCK = 4;

// Naive surface nets over a box. Blocks that the distance proves empty are skipped, then every vertex is
// pulled onto the true surface, so a coarse lattice still lands on the sculpt.
export function polygonize(sdf, [x0, y0, z0, x1, y1, z1], cell, slack = 1.35) {
  const nx = Math.ceil((x1 - x0) / cell / BLOCK) * BLOCK + 1;
  const ny = Math.ceil((y1 - y0) / cell / BLOCK) * BLOCK + 1;
  const nz = Math.ceil((z1 - z0) / cell / BLOCK) * BLOCK + 1;
  const field = new Float32Array(nx * ny * nz).fill(1);
  const at = (i, j, k) => (k * ny + j) * nx + i;
  const reach = BLOCK * cell * 0.5 * Math.sqrt(3) * slack;
  for (let k = 0; k < nz - 1; k += BLOCK) {
    for (let j = 0; j < ny - 1; j += BLOCK) {
      for (let i = 0; i < nx - 1; i += BLOCK) {
        const half = BLOCK / 2;
        const d = sdf(x0 + (i + half) * cell, y0 + (j + half) * cell, z0 + (k + half) * cell);
        const near = Math.abs(d) <= reach;
        for (let c = 0; c <= BLOCK; c++) {
          for (let b = 0; b <= BLOCK; b++) {
            for (let a = 0; a <= BLOCK; a++) {
              const q = at(i + a, j + b, k + c);
              if (near) {
                if (field[q] === 1 || field[q] === -1) field[q] = sdf(x0 + (i + a) * cell, y0 + (j + b) * cell, z0 + (k + c) * cell);
              } else if (field[q] === 1) field[q] = d > 0 ? 1 : -1;
            }
          }
        }
      }
    }
  }

  const position = [], slope = [], index = [];
  const ids = new Int32Array(nx * ny * nz).fill(-1);
  const corner = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          corner[c] = field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
          if (corner[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, count = 0;
        for (let c = 0; c < 8; c++) {
          for (let axis = 1; axis <= 4; axis <<= 1) {
            if (c & axis) continue;
            const e = c | axis;
            if (((mask >> c) & 1) === ((mask >> e) & 1)) continue;
            const t = corner[c] / (corner[c] - corner[e]);
            sx += (c & 1) + (axis === 1 ? t : 0);
            sy += ((c >> 1) & 1) + (axis === 2 ? t : 0);
            sz += (c >> 2) + (axis === 4 ? t : 0);
            count++;
          }
        }
        ids[at(i, j, k)] = position.length / 3;
        const c = corner;
        slope.push(c[1] - c[0] + c[3] - c[2] + c[5] - c[4] + c[7] - c[6], c[2] - c[0] + c[3] - c[1] + c[6] - c[4] + c[7] - c[5], c[4] - c[0] + c[5] - c[1] + c[6] - c[2] + c[7] - c[3]);
        position.push(x0 + (i + sx / count) * cell, y0 + (j + sy / count) * cell, z0 + (k + sz / count) * cell);
      }
    }
  }

  // Slide along the lattice gradient onto the surface, then take the true normal from four samples.
  const raw = Float32Array.from(position);
  const normal = new Float32Array(position.length);
  const e = cell * 0.35;
  for (let v = 0; v < position.length; v += 3) {
    let x = position[v], y = position[v + 1], z = position[v + 2];
    const gx = slope[v], gy = slope[v + 1], gz = slope[v + 2], g = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    const rate = Math.max(g / (4 * cell), 0.6);
    for (let pass = 0; pass < 2; pass++) {
      const step = Math.max(-0.4 * cell, Math.min(0.4 * cell, sdf(x, y, z) / rate)) / g;
      x -= gx * step;
      y -= gy * step;
      z -= gz * step;
    }
    const a = sdf(x + e, y - e, z - e), b = sdf(x - e, y - e, z + e), c = sdf(x - e, y + e, z - e), d = sdf(x + e, y + e, z + e);
    const nx = a - b - c + d, ny = c + d - a - b, nz = b + d - a - c, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    position[v] = x;
    position[v + 1] = y;
    position[v + 2] = z;
    normal[v] = nx / l;
    normal[v + 1] = ny / l;
    normal[v + 2] = nz / l;
  }

  const dot = (a, b) => normal[a * 3] * normal[b * 3] + normal[a * 3 + 1] * normal[b * 3 + 1] + normal[a * 3 + 2] * normal[b * 3 + 2];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) [b, d] = [d, b];
    if (dot(a, c) >= dot(b, d)) index.push(a, b, c, a, c, d);
    else index.push(a, b, d, b, c, d);
  };
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const s = field[at(i, j, k)] < 0;
        if (s !== field[at(i + 1, j, k)] < 0) quad(ids[at(i, j - 1, k - 1)], ids[at(i, j, k - 1)], ids[at(i, j, k)], ids[at(i, j - 1, k)], !s);
        if (s !== field[at(i, j + 1, k)] < 0) quad(ids[at(i - 1, j, k - 1)], ids[at(i - 1, j, k)], ids[at(i, j, k)], ids[at(i, j, k - 1)], !s);
        if (s !== field[at(i, j, k + 1)] < 0) quad(ids[at(i - 1, j - 1, k)], ids[at(i, j - 1, k)], ids[at(i, j, k)], ids[at(i - 1, j, k)], !s);
      }
    }
  }
  sharpen(position, normal, index, cell);
  unfold(position, raw, index);
  return { position, normal, index };
}

// Pulling vertices onto creases can fold a triangle over, which reads as a pinhole. Ease those back.
function unfold(position, raw, index) {
  const cross = (p, i, out) => {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    out[0] = uy * vz - uz * vy;
    out[1] = uz * vx - ux * vz;
    out[2] = ux * vy - uy * vx;
  };
  const m = [0, 0, 0], n = [0, 0, 0];
  for (let pass = 0; pass < 6; pass++) {
    let folded = 0;
    for (let i = 0; i < index.length; i += 3) {
      cross(position, i, m);
      cross(raw, i, n);
      if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.05 * Math.sqrt((m[0] ** 2 + m[1] ** 2 + m[2] ** 2) * (n[0] ** 2 + n[1] ** 2 + n[2] ** 2))) continue;
      folded++;
      for (let v = 0; v < 3; v++) {
        for (let k = 0; k < 3; k++) {
          const q = index[i + v] * 3 + k;
          position[q] += (raw[q] - position[q]) * 0.5;
        }
      }
    }
    if (!folded) break;
  }
}

// Vertices whose neighbours face different ways sit on a crease. Move them to where those tangent planes meet.
function sharpen(position, normal, index, cell) {
  const count = position.length / 3;
  const least = new Float32Array(count).fill(1);
  const visit = (fn) => {
    for (let i = 0; i < index.length; i += 3) {
      for (let e = 0; e < 3; e++) {
        const a = index[i + e], b = index[i + ((e + 1) % 3)];
        fn(a, b);
        fn(b, a);
      }
    }
  };
  visit((a, b) => {
    const d = normal[a * 3] * normal[b * 3] + normal[a * 3 + 1] * normal[b * 3 + 1] + normal[a * 3 + 2] * normal[b * 3 + 2];
    if (d < least[a]) least[a] = d;
  });
  const Q = new Float32Array(count * 9);
  const plane = (v, s, w) => {
    const nx = normal[s * 3], ny = normal[s * 3 + 1], nz = normal[s * 3 + 2], o = v * 9;
    const r = nx * (position[s * 3] - position[v * 3]) + ny * (position[s * 3 + 1] - position[v * 3 + 1]) + nz * (position[s * 3 + 2] - position[v * 3 + 2]);
    Q[o] += w * nx * nx;
    Q[o + 1] += w * nx * ny;
    Q[o + 2] += w * nx * nz;
    Q[o + 3] += w * ny * ny;
    Q[o + 4] += w * ny * nz;
    Q[o + 5] += w * nz * nz;
    Q[o + 6] += w * nx * r;
    Q[o + 7] += w * ny * r;
    Q[o + 8] += w * nz * r;
  };
  visit((a, b) => {
    if (least[a] < 0.5) plane(a, b, 1);
  });
  for (let v = 0; v < count; v++) {
    if (least[v] >= 0.5) continue;
    plane(v, v, 2);
    const o = v * 9, k = 0.35;
    const a = Q[o] + k, b = Q[o + 1], c = Q[o + 2], d = Q[o + 3] + k, e = Q[o + 4], f = Q[o + 5] + k;
    const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d;
    const det = a * A + b * B + c * C;
    let x = (A * Q[o + 6] + B * Q[o + 7] + C * Q[o + 8]) / det;
    let y = (B * Q[o + 6] + (a * f - c * c) * Q[o + 7] + (b * c - a * e) * Q[o + 8]) / det;
    let z = (C * Q[o + 6] + (b * c - a * e) * Q[o + 7] + (a * d - b * b) * Q[o + 8]) / det;
    const l = Math.sqrt(x * x + y * y + z * z), limit = cell * 0.6;
    if (l > limit) {
      x *= limit / l;
      y *= limit / l;
      z *= limit / l;
    }
    position[v * 3] += x;
    position[v * 3 + 1] += y;
    position[v * 3 + 2] += z;
  }
}
