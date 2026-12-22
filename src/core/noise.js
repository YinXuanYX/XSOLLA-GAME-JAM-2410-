export function rng(seed) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  next.int = (a, b) => Math.floor(next.range(a, b + 1));
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.sign = () => (next() < 0.5 ? -1 : 1);
  return next;
}

const PERM = new Uint8Array(512);
{
  const r = rng(90210);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a, b, t) => a + (b - a) * t;

function grad(h, x, y, z) {
  const u = (h & 15) < 8 ? x : y;
  const v = (h & 15) < 4 ? y : (h & 15) === 12 || (h & 15) === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

// Gradient noise in -1..1. `period` makes it tile (integer, 256 at most).
export function noise3(x, y, z, period = 256) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const fx = x - X, fy = y - Y, fz = z - Z;
  const m = (v) => ((v % period) + period) % period;
  const x0 = m(X), x1 = m(X + 1), y0 = m(Y), y1 = m(Y + 1), z0 = m(Z), z1 = m(Z + 1);
  const u = fade(fx), v = fade(fy), w = fade(fz);
  const h = (a, b, c) => PERM[(PERM[(PERM[a & 255] + b) & 255] + c) & 255];
  return mix(
    mix(
      mix(grad(h(x0, y0, z0), fx, fy, fz), grad(h(x1, y0, z0), fx - 1, fy, fz), u),
      mix(grad(h(x0, y1, z0), fx, fy - 1, fz), grad(h(x1, y1, z0), fx - 1, fy - 1, fz), u), v),
    mix(
      mix(grad(h(x0, y0, z1), fx, fy, fz - 1), grad(h(x1, y0, z1), fx - 1, fy, fz - 1), u),
      mix(grad(h(x0, y1, z1), fx, fy - 1, fz - 1), grad(h(x1, y1, z1), fx - 1, fy - 1, fz - 1), u), v), w);
}

export function fbm3(x, y, z, octaves = 4, period = 256) {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3(x * f, y * f, z * f, Math.min(256, period * f));
    f *= 2;
    amp *= 0.5;
  }
  return sum;
}

export function ridged3(x, y, z, octaves = 4) {
  let sum = 0, amp = 0.5, f = 1, prev = 1;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise3(x * f + i * 17.1, y * f, z * f));
    sum += amp * n * n * prev;
    prev = n;
    f *= 2.07;
    amp *= 0.5;
  }
  return sum;
}

const cellHash = (x, y, z, k) => PERM[(PERM[(PERM[(x + k * 31) & 255] + y) & 255] + z) & 255] / 255;

// Distance to the nearest and second nearest feature point, tiling over `period` cells.
export function worley3(x, y, z, period = 256) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const m = (v) => ((v % period) + period) % period;
  let d1 = 9, d2 = 9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const cx = X + i, cy = Y + j, cz = Z + k;
    const a = m(cx), b = m(cy), c = m(cz);
    const dx = cx + cellHash(a, b, c, 0) - x;
    const dy = cy + cellHash(a, b, c, 1) - y;
    const dz = cz + cellHash(a, b, c, 2) - z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return [Math.sqrt(d1), Math.sqrt(d2)];
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = mix;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
