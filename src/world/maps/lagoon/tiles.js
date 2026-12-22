import * as THREE from 'three';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../setpieces/util.js';

const N = 256;
let kit = null;

const texture = (data, type = THREE.UnsignedByteType) => {
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, type);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};

let relief = null;
// The game's detail texture has 256 steps, and up close a tall bump made from it shows them as contour lines.
// This is the same pattern averaged down to finer numbers. R broad noise, G cracks, B grain.
export function reliefTexture() {
  if (relief) return relief;
  const { data, width } = detailTexture().image, out = new Uint16Array(N * N * 4), k = width / N;
  let read = Float32Array.from({ length: N * N * 3 }, (_, i) => {
    const c = i % 3, n = (i - c) / 3, x = (n % N) * k, y = Math.floor(n / N) * k;
    let v = 0;
    for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) v += data[((y + b) * width + x + a) * 4 + c];
    return v / (k * k * 255);
  });
  for (let pass = 0; pass < 2; pass++) for (const step of [1, N]) {
    const next = new Float32Array(read.length);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const at = (dx) => (step === 1 ? y * N + ((x + dx) & (N - 1)) : ((y + dx) & (N - 1)) * N + x) * 3;
      for (let c = 0; c < 3; c++) next[(y * N + x) * 3 + c] = read[at(-1) + c] * 0.25 + read[at(0) + c] * 0.5 + read[at(1) + c] * 0.25;
    }
    read = next;
  }
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) out[i * 4 + c] = THREE.DataUtils.toHalfFloat(read[i * 3 + c]);
  return (relief = texture(out, THREE.HalfFloatType));
}

// Two tiling textures drawn from the same small sea.
// waves: slope x, slope z, and their squares, so mip levels keep how rough the averaged water was.
// light: R the caustic web that sea focuses on its floor, G height, B lacy foam.
export function tiles() {
  if (kit) return kit;
  const r = rng(77), height = new Float32Array(N * N), sx = new Float32Array(N * N), sz = new Float32Array(N * N), wave = new Float32Array(N * 3);
  for (let i = 0; i < 110; i++) {
    const k = 2 + 34 * r() ** 1.7, a = (r() - 0.5) * 2.5 + (r() < 0.12 ? Math.PI * 0.6 : 0), kx = Math.round(Math.cos(a) * k), kz = Math.round(Math.sin(a) * k), long = Math.hypot(kx, kz);
    if (!long) continue;
    const amp = long ** -1.75, phase = r() * 6.2832;
    for (let n = 0; n < N; n++) {
      const q = (n / N) * 6.2832 + phase;
      wave[n] = amp * Math.cos(q);
      wave[N + n] = -amp * kx * Math.sin(q);
      wave[N * 2 + n] = -amp * kz * Math.sin(q);
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const at = y * N + x, n = (((kx * x + kz * y) % N) + N) % N;
      height[at] += wave[n]; sx[at] += wave[N + n]; sz[at] += wave[N * 2 + n];
    }
  }
  let sum = 0, tall = 0;
  for (let i = 0; i < N * N; i++) { sum += sx[i] ** 2 + sz[i] ** 2; tall += height[i] ** 2; }
  const norm = 1 / Math.sqrt(sum / (N * N * 2)), rise = 1 / Math.sqrt(tall / (N * N));
  const slopes = new Uint8Array(N * N * 4), byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < N * N; i++) {
    const a = sx[i] * norm, b = sz[i] * norm;
    slopes.set([byte(a / 6 + 0.5), byte(b / 6 + 0.5), byte(a * a / 9), byte(b * b / 9)], i * 4);
  }

  // Drop light through the surface and see where it lands.
  const web = new Float32Array(N * N), bend = 6.5;
  const sample = (list, x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, m = N - 1;
    return (list[(j & m) * N + (i & m)] * (1 - u) + list[(j & m) * N + ((i + 1) & m)] * u) * (1 - v) + (list[((j + 1) & m) * N + (i & m)] * (1 - u) + list[((j + 1) & m) * N + ((i + 1) & m)] * u) * v;
  };
  for (let y = 0; y < N * 2; y++) for (let x = 0; x < N * 2; x++) {
    const u = x / 2, v = y / 2, px = u - sample(sx, u, v) * norm * bend + N * 4, pz = v - sample(sz, u, v) * norm * bend + N * 4;
    const i = Math.floor(px), j = Math.floor(pz), a = px - i, b = pz - j, m = N - 1;
    web[(j & m) * N + (i & m)] += (1 - a) * (1 - b); web[(j & m) * N + ((i + 1) & m)] += a * (1 - b);
    web[((j + 1) & m) * N + (i & m)] += (1 - a) * b; web[((j + 1) & m) * N + ((i + 1) & m)] += a * b;
  }
  const light = new Uint8Array(N * N * 4), cells = Array.from({ length: 144 }, (_, i) => [((i % 12) + r()) / 12, (Math.floor(i / 12) + r()) / 12]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = y * N + x, u = x / N + sx[at] * norm * 0.008, v = y / N + sz[at] * norm * 0.008, cu = Math.floor(u * 12), cv = Math.floor(v * 12);
    let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [a, b] = cells[(((cv + j) % 12 + 12) % 12) * 12 + (((cu + i) % 12 + 12) % 12)];
      const wrapU = Math.floor((cu + i) / 12), wrapV = Math.floor((cv + j) / 12), d = Math.hypot(a + wrapU - u, b + wrapV - v) * 12;
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const foam = Math.max(0, 1 - (d2 - d1) * 3.4) ** 1.4 * 0.75 + Math.max(0, 1 - d1 * 2.6) * 0.35;
    light.set([byte(web[at] / 4 / 5), byte(height[at] * rise / 6 + 0.5), byte(foam), 255], at * 4);
  }
  return (kit = { waves: texture(slopes), light: texture(light), slopes, web: light });
}

let small = null;
// Everything the sea needs on Low, in one read: slopes, foam lace, caustic light.
export function smallTile() {
  if (small) return small;
  const { slopes, web } = tiles(), out = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) out.set([slopes[i * 4], slopes[i * 4 + 1], web[i * 4 + 2], web[i * 4]], i * 4);
  small = texture(out);
  small.anisotropy = 1;
  return small;
}
