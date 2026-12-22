import * as THREE from 'three';
import { clamp, noise3, rng, smoothstep } from '../../../core/noise.js';

let windows, glyphs;

const finish = (data, w, h) => {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};

// One texel per window, so mipmaps give a far tower its true average glow.
// R how lit a home is, G how lit an office is, B colour of its light, A a free random number.
export function windowTexture() {
  if (windows) return windows;
  const n = 256, r = rng(77), data = new Uint8Array(n * n * 4);
  const floors = Array.from({ length: n }, () => (r() < 0.07 ? 0.9 : r() < 0.35 ? 0.04 : 0.27));
  for (let y = 0; y < n; y++) {
    let run = 0, on = 0;
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, crowd = smoothstep(-0.35, 0.45, noise3((x / n) * 14, (y / n) * 18, 4.4, 14));
      const home = r() < 0.07 + crowd * 0.38;
      if (run-- <= 0) { run = r.int(1, 7); on = r() < floors[y] * (0.55 + crowd * 0.9) ? 0.55 + r() * 0.45 : 0; }
      data[i] = home ? 60 + 195 * r() ** 1.3 : r() < 0.12 ? 22 : 4;
      data[i + 1] = on ? on * 255 * (0.8 + 0.2 * r()) : r() < 0.2 ? 18 : 6;
      data[i + 2] = 255 * r();
      data[i + 3] = 255 * r();
    }
  }
  return (windows = finish(data, n, n));
}

// 64 invented letters built from strokes on a small grid. R is distance to the stroke (0.5 is the edge
// of a tube), G the same for a heavy printed version.
export function glyphTexture() {
  if (glyphs) return glyphs;
  const cell = 64, size = cell * 8, data = new Uint8Array(size * size * 4), r = rng(4021);
  const near = (px, py, [ax, ay, bx, by]) => {
    const dx = bx - ax, dy = by - ay, t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  };
  const X = [0.2, 0.5, 0.8], Y = [0.16, 0.39, 0.62, 0.84];
  for (let g = 0; g < 64; g++) {
    const strokes = [], add = (a, b, c, d) => strokes.push([X[a], Y[b], X[c], Y[d]]), kind = g % 8;
    // A spine and a bar make it a letter, the rest makes it this letter.
    if (kind < 3) add(1, 0, 1, 3); else if (kind < 5) { add(0, 0, 0, 3); if (r() < 0.6) add(2, r.int(0, 1), 2, 3); } else if (kind < 6) { add(0, 3, 2, 3); add(2, 3, 2, 0); } else { add(1, 3, 0, 0); add(1, 2, 2, 0); }
    add(0, r.int(1, 3), 2, r.int(1, 3));
    for (let k = r.int(1, 3); k > 0; k--) {
      if (r() < 0.55) { const y = r.int(0, 3); add(r.int(0, 1), y, 2, y); } else { const x = r.int(0, 2), y = r.int(0, 2); add(x, y, clamp(x + r.sign(), 0, 2), y + 1); }
    }
    if (r() < 0.3) strokes.push([0.88, 0.84, 0.92, 0.80]);
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      let d = 9;
      for (const s of strokes) d = Math.min(d, near((x + 0.5) / cell, (y + 0.5) / cell, s));
      const i = (((g >> 3) * cell + y) * size + (g % 8) * cell + x) * 4;
      data[i] = clamp(0.5 + (0.030 - d) * 4.2, 0, 1) * 255;
      data[i + 1] = clamp(0.5 + (0.060 - d) * 4.2, 0, 1) * 255;
      data[i + 2] = data[i + 3] = 255;
    }
  }
  glyphs = finish(data, size, size);
  return glyphs;
}
