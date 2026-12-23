import * as THREE from 'three';
import { fbm3, noise3, worley3, clamp } from '../core/noise.js';

let detail = null;
let slope = null;
let volume = null;

// One tiling RGBA texture drives every material: R broad fbm, G cell cracks, B fine grain, A streaks.
export function detailTexture() {
  if (detail) return detail;
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, i = (y * size + x) * 4;
    const [d1, d2] = worley3(u * 9, v * 9, 0.5, 9);
    data[i] = clamp(fbm3(u * 6, v * 6, 3.3, 5, 6) * 0.9 + 0.5, 0, 1) * 255;
    data[i + 1] = clamp((d2 - d1) * 2.4, 0, 1) * 255;
    data[i + 2] = clamp(fbm3(u * 40, v * 40, 9.1, 3, 40) * 1.1 + 0.5, 0, 1) * 255;
    data[i + 3] = clamp(noise3(u * 5, v * 48, 6.2, 240) * 0.35 + fbm3(u * 11, v * 24, 1.2, 3, 240) * 0.6 + 0.5, 0, 1) * 255;
  }
  detail = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.minFilter = THREE.LinearMipmapLinearFilter;
  detail.magFilter = THREE.LinearFilter;
  detail.generateMipmaps = true;
  detail.anisotropy = 8;
  detail.needsUpdate = true;
  return detail;
}

// How steep the detail texture is: R and G along u and v for its red channel, B and A for its blue one, per tile.
// Relief taken from screen derivatives is one value for every four pixels, which shows up close as a mosaic.
export function slopeTexture() {
  if (slope) return slope;
  const { data, width: n } = detailTexture().image, half = new Uint16Array(n * n * 4), at = (x, y, k) => data[(((y + n) % n) * n + ((x + n) % n)) * 4 + k] / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    for (const [o, k] of [[0, 0], [2, 2]]) {
      half[i + o] = THREE.DataUtils.toHalfFloat((at(x + 1, y, k) - at(x - 1, y, k)) * n / 2);
      half[i + o + 1] = THREE.DataUtils.toHalfFloat((at(x, y + 1, k) - at(x, y - 1, k)) * n / 2);
    }
  }
  slope = new THREE.DataTexture(half, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  Object.assign(slope, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return slope;
}

// Tiling 3D cloud noise: R billowy base (perlin carved by worley), G eroding detail.
export function cloudVolume() {
  if (volume) return volume;
  const n = 64;
  const data = new Uint8Array(n * n * n * 2);
  let i = 0;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, w = z / n;
    const billow = 1 - worley3(u * 4, v * 4, w * 4, 4)[0];
    const billow2 = 1 - worley3(u * 8, v * 8, w * 8, 8)[0];
    const billow3 = 1 - worley3(u * 16, v * 16, w * 16, 16)[0];
    const perlin = fbm3(u * 4, v * 4, w * 4, 3, 4) * 0.8 + 0.5;
    data[i++] = clamp(billow * 0.5 + billow2 * 0.25 + perlin * 0.42 - 0.08, 0, 1) * 255;
    data[i++] = clamp(billow2 * 0.55 + billow3 * 0.45, 0, 1) * 255;
  }
  volume = new THREE.Data3DTexture(data, n, n, n);
  volume.format = THREE.RGFormat;
  volume.type = THREE.UnsignedByteType;
  volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping;
  volume.minFilter = volume.magFilter = THREE.LinearFilter;
  volume.unpackAlignment = 1;
  volume.needsUpdate = true;
  return volume;
}
