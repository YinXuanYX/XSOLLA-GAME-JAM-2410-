import { BufferGeometry, Float32BufferAttribute } from 'three';
import { fbm3, noise3 } from '../../setpieces/util.js';
import { CAVE, SINK, SKYLIGHTS } from './karst.js';
import { locate } from './route.js';
import { clamp, mix, smax, smooth } from './sdf.js';

// Sandbars that break the surface, along the line: from s0 to s1, offset r0 to r1, half width, height.
// They catch people who drop too low on the fast stretches.
const BARS = [
  [236, 300, -2, 4, 11, 1.7], [322, 392, 8, -4, 12, 1.8], [408, 452, -10, 0, 9, 1.5],
  [2196, 2268, 2, -6, 12, 1.8], [2296, 2372, -7, 5, 13, 1.9], [2402, 2468, 7, -3, 11, 1.7], [2492, 2574, -5, 7, 13, 1.9], [2600, 2668, 6, -5, 12, 1.8], [2694, 2776, -4, 6, 13, 1.8], [2800, 2866, 4, 0, 11, 1.6],
];

const shelf = (s, from, to, soft = 60) => smooth(from - soft, from, s) * smooth(to + soft, to, s);

// Height of the sea floor at a point, in metres above the water. Everything that reaches air is solid.
export function bed(x, z) {
  const { s, r } = locate(x, z), off = Math.abs(r);
  const slow = fbm3(x * 0.006, 3.1, z * 0.006, 3), mid = fbm3(x * 0.031, 7.7, z * 0.031, 3);
  let h = -21 + slow * 15 + mid * 3;
  // Shallows: the village, the reef run and the finish.
  const wide = 95 + slow * 90;
  const flats = Math.max(shelf(s, 120, 470), shelf(s, 2130, 2900, 90)) * smooth(wide + 70, wide - 20, off);
  h = mix(h, -3.4 + mid * 3.6 + slow * 2, flats);
  if (s > 3080) h = mix(h, -2.2 + mid * 2, smooth(3080, 3200, s) * smooth(190, 90, off));
  const pool = Math.hypot(x - SINK.x, z - SINK.z);
  if (pool < 170) h = mix(h, mix(-8, -1.4, smooth(30, 92, pool)) + mid * 2, smooth(160, 110, pool));
  else if (z < -800 && z > SINK.z) {
    // Pale sand on the cave floor, with a beach under each skylight.
    h = mix(h, -4.6 + mid * 3, smooth(80, 40, off));
    for (const b of SKYLIGHTS) h = smax(h, 2.4 + mid * 1.4 - (Math.hypot(x - b.x - b.r * 0.4, (z - b.z) * 0.7) / b.r) ** 2 * 1.7, 2);
  }
  for (const [s0, s1, r0, r1, w, top] of BARS) {
    if (s < s0 - 60 || s > s1 + 60 || off > 70) continue;
    const t = clamp((s - s0) / (s1 - s0)), side = r - mix(r0, r1, t) - 5 * Math.sin(s * 0.045);
    const over = Math.max(0, s0 - s, s - s1), q = Math.hypot(side / (w * (0.75 + 0.4 * noise3(s * 0.04, r0, 1))), over / 15);
    h = smax(h, top + 0.25 * noise3(x * 0.08, 1, z * 0.08) - 2.3 * q * q, 1.6);
  }
  // The finish: a long bar that carries the temple terrace.
  const fx = x / 62, fz = (z + 2985) / 88;
  h = smax(h, 2.6 + mid * 0.6 - 4.4 * (fx * fx + fz * fz) ** 1.3, 2);
  return h;
}

// Sand above the waterline, as collision for one stretch. The visible sand is the sea floor itself.
export function shoal(x0, z0, x1, z1, cell = 3) {
  const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell), pos = [], idx = [], id = new Int32Array((nx + 1) * (nz + 1)).fill(-1), high = new Float32Array(id.length);
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) high[k * (nx + 1) + i] = bed(x0 + i * cell, z0 + k * cell);
  const at = (i, k) => {
    const n = k * (nx + 1) + i;
    if (id[n] < 0) { id[n] = pos.length / 3; pos.push(x0 + i * cell, high[n], z0 + k * cell); }
    return id[n];
  };
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const n = k * (nx + 1) + i;
    if (Math.max(high[n], high[n + 1], high[n + nx + 1], high[n + nx + 2]) < 0.1) continue;
    const a = at(i, k), b = at(i + 1, k), c = at(i, k + 1), d = at(i + 1, k + 1);
    idx.push(a, c, b, b, c, d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export const SHOALS = [
  [-52, -470, 52, -226], [18, -1100, 100, -950], [-90, -2160, 30, -1780], [-60, -2520, 84, -2160], [-84, -3090, 84, -2820],
];
