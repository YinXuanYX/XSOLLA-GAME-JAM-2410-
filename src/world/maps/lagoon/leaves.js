import * as THREE from 'three';
import { made } from '../../../core/made.js';
import { rng } from '../../setpieces/util.js';

// One sheet holds every leaf on the map. R is brightness, G how thin the leaf is there, A its outline.
// Cells as [u0, v0, u1, v1], v growing upward.
export const CELLS = {
  spray: [0, 0.5, 0.5, 1], tuft: [0.5, 0.5, 1, 1], frond: [0, 0.25, 1, 0.5], blade: [0, 0.125, 0.5, 0.25], fern: [0.5, 0.125, 1, 0.25],
  vine: [0, 0, 0.7, 0.125], root: [0.7, 0, 0.85, 0.125], bark: [0.86, 0.004, 0.996, 0.121],
};
// Drawn by whoever gets there first, usually the worker, which has no page to make a canvas with.
export const leafSheet = (SIZE = 1024) => made(`leaves ${SIZE}`, () => drawLeaves(SIZE));
function drawLeaves(SIZE) {
  const canvas = typeof document === 'undefined' ? new OffscreenCanvas(SIZE, SIZE) : document.createElement('canvas'), unit = SIZE / 1024;
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d', { willReadFrequently: true }), r = rng(31);
  c.scale(unit, unit);
  const box = ([u0, v0, u1, v1]) => [u0 * 1024, (1 - v1) * 1024, (u1 - u0) * 1024, (v1 - v0) * 1024];
  const grey = (v, thin = 150) => `rgb(${Math.round(v * 255)},${thin},0)`;
  // A pointed leaf from its stalk at (x, y), with a pale midrib and one side turned to the light.
  const leaf = (x, y, a, long, wide, tone, rib = true) => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    const half = (k, shade) => {
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(long * 0.18, wide * k, long * 0.62, wide * 0.92 * k, long, 0);
      c.lineTo(0, 0);
      c.fillStyle = grey(tone * shade, 120 + 60 * r());
      c.fill();
    };
    half(1, 1.08);
    half(-1, 0.84);
    if (rib) { c.strokeStyle = grey(Math.min(1, tone * 1.35), 90); c.lineWidth = Math.max(0.8, wide * 0.10); c.beginPath(); c.moveTo(0, 0); c.lineTo(long * 0.9, 0); c.stroke(); }
    c.restore();
  };
  const clip = (cell, draw) => {
    const [x, y, w, h] = box(cell);
    c.save();
    c.beginPath();
    c.rect(x + 2, y + 2, w - 4, h - 4);
    c.clip();
    c.translate(x, y);
    draw(w, h);
    c.restore();
  };

  // A leafy branch end. Dark leaves first, bright ones on top.
  clip(CELLS.spray, (w, h) => {
    for (let i = 0; i < 230; i++) {
      const t = i / 230, a = r() * 6.283, d = Math.sqrt(r()) * w * 0.37, x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d * 0.94;
      leaf(x, y, a + (r() - 0.5) * 2.0, w * (0.085 + 0.055 * r()), w * (0.020 + 0.014 * r()), 0.26 + 0.60 * t + 0.14 * r(), t > 0.5);
    }
  });
  clip(CELLS.tuft, (w, h) => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283 + r() * 0.5, d = w * (0.10 + 0.18 * r()), x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d;
      c.strokeStyle = grey(0.4); c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(x, y); c.stroke();
    }
    for (let i = 0; i < 74; i++) {
      const t = i / 74, a = r() * 6.283, d = Math.sqrt(r()) * w * 0.28;
      leaf(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, a + (r() - 0.5) * 1.5, w * (0.15 + 0.07 * r()), w * (0.034 + 0.020 * r()), 0.28 + 0.58 * t + 0.12 * r());
    }
  });
  // Palm frond, stalk at the left.
  clip(CELLS.frond, (w, h) => {
    const mid = h / 2;
    for (const side of [-1, 1]) for (let i = 0; i < 74; i++) {
      const t = 0.06 + 0.93 * (i / 74), long = h * 0.49 * Math.sin(Math.min(1, t * 1.5 + 0.18) * 1.5708) * (1 - 0.72 * t ** 3.2) * (0.86 + 0.2 * r());
      leaf(t * w, mid, side * (1.12 - t * 0.62 + (r() - 0.5) * 0.14), long * 1.06, h * 0.020, 0.50 + 0.38 * r() + (side > 0 ? 0.08 : -0.08), false);
    }
    c.strokeStyle = grey(0.95, 40); c.lineWidth = h * 0.022; c.beginPath(); c.moveTo(0, mid); c.lineTo(w * 0.96, mid); c.stroke();
  });
  // Banana leaf with torn edges.
  clip(CELLS.blade, (w, h) => {
    leaf(w * 0.05, h / 2, 0, w * 0.92, h * 0.58, 0.72);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) { const x = w * (0.2 + 0.7 * r()), side = r() < 0.5 ? -1 : 1; c.beginPath(); c.moveTo(x + 14, h / 2 + side * h * 0.55); c.lineTo(x - 7, h / 2 + side * h * (0.10 + 0.24 * r())); c.lineTo(x + 19, h / 2 + side * h * 0.55); c.fill(); }
    c.globalCompositeOperation = 'source-atop';
    c.strokeStyle = 'rgba(60,150,0,0.28)'; c.lineWidth = 1.2;
    for (let i = 0; i < 60; i++) { const x = w * (0.08 + 0.88 * (i / 60)); c.beginPath(); c.moveTo(x, h / 2); c.lineTo(x + 16, 0); c.moveTo(x, h / 2); c.lineTo(x + 16, h); c.stroke(); }
    c.globalCompositeOperation = 'source-over';
  });
  clip(CELLS.fern, (w, h) => {
    for (const side of [-1, 1]) for (let i = 0; i < 30; i++) {
      const t = 0.05 + 0.92 * (i / 30), long = h * 0.47 * (1 - t ** 1.8) + 3, x = t * w, a = side * (1.25 - 0.35 * t);
      for (let k = 0; k < 9; k++) { const q = k / 9, px = x + Math.cos(a) * long * q, py = h / 2 + Math.sin(a) * long * q; for (const s of [-1, 1]) leaf(px, py, a + s * 0.95, long * 0.17 * (1.1 - q), h * 0.017, 0.48 + 0.4 * r(), false); }
    }
    c.strokeStyle = grey(0.7, 40); c.lineWidth = 3; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w * 0.97, h / 2); c.stroke();
  });
  // Creepers and hanging roots run along u, from where they hold on to their tips.
  clip(CELLS.vine, (w, h) => {
    for (let k = 0; k < 9; k++) {
      const y = h * (0.07 + 0.86 * (k / 8)) + (r() - 0.5) * 5, end = w * (0.28 + 0.72 * r() ** 0.8), bend = r() * 6;
      for (let x = 0; x < end; x += 7) {
        const yy = y + Math.sin(x * 0.012 + bend) * 6, thin = 1 - (x / end) * 0.6, bare = Math.sin(x * 0.021 + bend * 3) > 0.55;
        c.fillStyle = grey(0.34); c.fillRect(x, yy, 7.5, 1.5);
        if (!bare) for (const s of [-1, 1]) if (r() < 0.74) leaf(x, yy, s * (0.8 + 0.6 * r()), 12 * thin * (0.6 + 0.7 * r()), 4.4 * thin, 0.34 + 0.6 * r(), false);
      }
    }
  });
  clip(CELLS.root, (w, h) => {
    for (let k = 0; k < 15; k++) {
      const y = h * (0.05 + 0.9 * (k / 14)), end = w * (0.35 + 0.65 * r()), bend = r() * 6;
      c.strokeStyle = grey(0.30 + 0.42 * r(), 0); c.lineWidth = 0.8 + 2 * r() ** 2; c.beginPath(); c.moveTo(0, y);
      for (let x = 0; x <= end; x += 6) c.lineTo(x, y + Math.sin(x * 0.03 + bend) * 3 + Math.sin(x * 0.11 + bend) * 1.2);
      c.stroke();
    }
  });
  clip(CELLS.bark, (w, h) => {
    c.fillStyle = grey(0.62, 0); c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { c.fillStyle = grey(0.36 + 0.56 * r(), 0); c.fillRect(r() * w, r() * h, 2 + 14 * r(), 1 + 2.4 * r()); }
    for (let y = 5; y < h; y += 9 + 3 * r()) { c.fillStyle = grey(0.30, 0); c.fillRect(0, y, w, 1.6); }
  });

  const data = c.getImageData(0, 0, SIZE, SIZE).data, flipped = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const from = ((SIZE - 1 - y) * SIZE + x) * 4, to = (y * SIZE + x) * 4, a = data[from + 3];
    // Clear texels keep a leaf colour, so shrinking the sheet never drags black into the edges.
    flipped[to] = a > 20 ? data[from] : 135;
    flipped[to + 1] = a > 20 ? data[from + 1] : 130;
    flipped[to + 3] = a;
  }
  const sheet = new THREE.DataTexture(flipped, SIZE, SIZE, THREE.RGBAFormat);
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.magFilter = THREE.LinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 4;
  sheet.needsUpdate = true;
  return sheet;
}
