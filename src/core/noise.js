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
  const u = (h & 8) === 0 ? x : y;
  const v = (h & 12) === 0 ? y : (h & 13) === 12 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

// Gradient noise in -1..1. `period` makes it tile (integer, 256 at most). Every rock in the game is carved with it,
// so it is written out flat: nothing in here calls back into a closure.
export function noise3(x, y, z, period = 256) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const fx = x - X, fy = y - Y, fz = z - Z, gx = fx - 1, gy = fy - 1, gz = fz - 1;
  let x0, x1, y0, y1, z0, z1;
  if (period === 256) { x0 = X & 255; x1 = (X + 1) & 255; y0 = Y & 255; y1 = (Y + 1) & 255; z0 = Z & 255; z1 = (Z + 1) & 255; } else {
    x0 = ((X % period) + period) % period; x1 = (((X + 1) % period) + period) % period;
    y0 = ((Y % period) + period) % period; y1 = (((Y + 1) % period) + period) % period;
    z0 = ((Z % period) + period) % period; z1 = (((Z + 1) % period) + period) % period;
  }
  const u = fade(fx), v = fade(fy), w = fade(fz), a = PERM[x0 & 255], b = PERM[x1 & 255];
  const a0 = PERM[(a + y0) & 255], b0 = PERM[(b + y0) & 255], a1 = PERM[(a + y1) & 255], b1 = PERM[(b + y1) & 255];
  return mix(
    mix(
      mix(grad(PERM[(a0 + z0) & 255], fx, fy, fz), grad(PERM[(b0 + z0) & 255], gx, fy, fz), u),
      mix(grad(PERM[(a1 + z0) & 255], fx, gy, fz), grad(PERM[(b1 + z0) & 255], gx, gy, fz), u), v),
    mix(
      mix(grad(PERM[(a0 + z1) & 255], fx, fy, gz), grad(PERM[(b0 + z1) & 255], gx, fy, gz), u),
      mix(grad(PERM[(a1 + z1) & 255], fx, gy, gz), grad(PERM[(b1 + z1) & 255], gx, gy, gz), u), v), w);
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

// Texture samples revisit the same few cells. Include one extra cell on each
// face so the inner loop can read all 27 neighbours without wrapping.
const tiles = [];
function featurePoints(period) {
  const n = period + 2, points = new Float64Array(n ** 3 * 3);
  let at = 0;
  for (let x = -1; x <= period; x++) for (let y = -1; y <= period; y++) for (let z = -1; z <= period; z++) {
    const a = (x + period) % period, b = (y + period) % period, c = (z + period) % period;
    points[at++] = x + cellHash(a, b, c, 0);
    points[at++] = y + cellHash(a, b, c, 1);
    points[at++] = z + cellHash(a, b, c, 2);
  }
  return points;
}

// Distance to the nearest and second nearest feature point, tiling over `period` cells.
export function worley3(x, y, z, period = 256) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let d1 = 9, d2 = 9;
  if (period <= 16 && X >= 0 && Y >= 0 && Z >= 0 && X < period && Y < period && Z < period) {
    const points = tiles[period] ??= featurePoints(period), n = period + 2;
    for (let i = X; i <= X + 2; i++) for (let j = Y; j <= Y + 2; j++) {
      const start = ((i * n + j) * n + Z) * 3;
      for (let k = start; k < start + 9; k += 3) {
        const dx = points[k] - x, dy = points[k + 1] - y, dz = points[k + 2] - z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
    }
    return [Math.sqrt(d1), Math.sqrt(d2)];
  }
  // cellHash already wraps at 256 for the scenery.
  const m = (v) => period === 256 ? v : ((v % period) + period) % period;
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
