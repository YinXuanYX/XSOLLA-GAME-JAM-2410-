import { BufferGeometry, Float32BufferAttribute } from 'three';
import { fbm3, noise3 } from '../../setpieces/util.js';
import { FALLS, SINK, SKYLIGHTS } from './karst.js';
import { locate } from './route.js';
import { clamp, mix, smax, smooth } from './sdf.js';

// Sandbars that break the surface, along the line: from s0 to s1, offset r0 to r1, half width, height.
// They catch people who drop too low on the fast stretches.
// Side spits sit where a bad release drops people.
export const BARS = [
  // Cays under the places where a missed hook lands you: time lost, not a fall.
  // Never at the foot of a cliff, where the rock would hide the next lantern.
  [240, 286, 14, 11, 12, 1.9], [300, 332, -2, -2, 12, 1.9], [476, 562, 2, 9, 14, 1.9], [574, 608, 2, -2, 17, 1.9], [690, 712, 3, 3, 10, 1.9], [780, 812, -8, -8, 12, 1.9], [828, 882, -8, -4, 15, 1.9], [886, 918, 1, -4, 13, 1.9],
  [964, 1004, 0, -3, 12, 2.0], [1026, 1044, 10, 10, 10, 2.0], [1084, 1116, 11, 12, 12, 2.0], [1188, 1290, 3, 6, 15, 2.0], [1980, 2034, 16, 8, 16, 2.0], [1994, 2066, -14, -14, 14, 2.0], [2100, 2120, -25, -25, 10, 1.9], [2136, 2192, -6, 5, 12, 2.0],
  [2232, 2266, 8, 8, 10, 1.9], [2334, 2398, -14, -11, 12, 1.9], [2566, 2592, -10, -8, 10, 1.9], [2772, 2790, 15, 15, 9, 1.9], [2866, 2896, 7, 7, 10, 1.9], [3112, 3132, -10, -10, 11, 1.9], [3086, 3118, -26, -25, 9, 1.9], [3222, 3240, 2, 2, 12, 1.9], [3276, 3318, 4, 8, 13, 1.9],
  [366, 424, 15, 17, 14, 2.0], [2112, 2176, 14, 17, 15, 2.0], [2598, 2666, 15, 17, 12, 2.0], [2690, 2752, 14, 17, 14, 2.0], [2432, 2476, -16, -20, 14, 2.0], [2908, 3000, -6, -16, 21, 2.0], [2900, 2944, 12, 10, 14, 1.9], [900, 952, 17, 20, 12, 2.1], [190, 226, 12, 10, 13, 1.9], [200, 228, -10, -9, 11, 1.9],
  [236, 304, -2, 4, 14, 1.9], [326, 400, 6, -4, 14, 2.0], [418, 462, -7, 0, 13, 1.8],
  [2206, 2276, 2, -5, 14, 2.0], [2304, 2376, -6, 4, 15, 2.0], [2408, 2476, 6, -3, 14, 1.9], [2502, 2582, -4, 5, 15, 2.0], [2612, 2682, 5, -4, 14, 2.0], [2708, 2790, -4, 5, 15, 2.0], [2820, 2886, 4, 0, 14, 1.9],
  // Where people who miss a hook come down, measured over a few hundred clumsy runs.
  [212, 238, -21, -21, 8, 1.9], [310, 372, -15, -16, 9, 1.9], [452, 486, -10, -10, 11, 1.9], [580, 598, -20, -21, 9, 1.9], [836, 852, 21, 21, 9, 1.9], [938, 1002, -15, -19, 11, 2.0], [1040, 1074, 14, 13, 12, 2.0], [1146, 1168, 7, 7, 11, 2.0],
  [2024, 2052, -38, -40, 12, 1.9], [2152, 2174, -22, -21, 9, 1.9], [2206, 2290, 17, 19, 11, 2.0], [2268, 2300, -24, -25, 8, 1.9], [2446, 2470, -43, -43, 11, 1.9], [2506, 2530, 11, 11, 10, 1.9], [2556, 2586, 3, 3, 11, 2.0], [2602, 2664, 23, 30, 11, 2.0], [2770, 2808, 24, 22, 10, 1.9],
  [2842, 2890, -15, 14, 10, 1.9], [2950, 2998, -27, -33, 14, 2.0], [3076, 3146, 25, 21, 14, 1.9], [3104, 3132, 6, 6, 10, 1.9], [3190, 3262, -15, -14, 11, 1.9], [3190, 3228, 12, 14, 9, 1.9], [3274, 3312, 17, 19, 11, 1.9], [3278, 3296, -11, -11, 9, 1.9],
];

// The bars that matter at each stretch of 40 m.
const BY_S = Array.from({ length: 86 }, (_, i) => BARS.filter(([a, b]) => a - 45 < i * 40 + 40 && b + 45 > i * 40));

const shelf = (s, from, to, soft = 60) => smooth(from - soft, from, s) * smooth(to + soft, to, s);

// Height of the sea floor at a point, in metres above the water. Everything that reaches air is solid.
export function bed(x, z) {
  const { s, r } = locate(x, z), off = Math.abs(r);
  const slow = fbm3(x * 0.006, 3.1, z * 0.006, 3), mid = fbm3(x * 0.031, 7.7, z * 0.031, 3);
  let h = -21 + slow * 15 + mid * 3;
  // Shallows: the village, the reef run and the finish.
  // The reef ends in tongues and bays, and channels of pale sand run through it to the deep.
  const wide = 92 + slow * 80, ragged = off + fbm3(x * 0.0105, 5.3, z * 0.0105, 3) * 62 + mid * 26, out = smooth(wide - 45, wide + 5, ragged);
  const flats = Math.max(shelf(s, 60, 520, 110), shelf(s, 2110, 2900, 130)) * smooth(wide + 78, wide - 32, ragged);
  const cut = smooth(0.86, 0.98, 1 - Math.abs(noise3(x * 0.0135, 11.5, z * 0.0135))) * smooth(24, 58, off);
  h = mix(h, -2.9 + mid * 3.2 + slow * 2.2 - out * 3.4 - cut * 4.5, flats);
  if (s > 3080) h = mix(h, -2.2 + mid * 2 - cut * 3, smooth(3040, 3200, s) * smooth(205, 85, ragged));
  // Far from the course it drops out of sight.
  h = mix(h, -48, smooth(165, 245, off + mid * 20));
  const pool = Math.hypot(x - SINK.x, z - SINK.z);
  if (pool < 170) {
    h = mix(h, mix(-8, -1.4, smooth(30, 92, pool)) + mid * 2, smooth(160, 110, pool));
    // A beach round the foot of the wall, washed away where the falls land.
    const a = Math.atan2(SINK.z - z, x - SINK.x), dry = FALLS.reduce((k, f) => k * (1 - Math.exp(-(((Math.atan2(Math.sin(a - f.a), Math.cos(a - f.a)) * 84) / (f.w * 0.9 + 3)) ** 2))), 1);
    h = smax(h, 2.2 - 3.4 * (1 - dry) + mid - (Math.max(0, 80 - pool) / 11) ** 2 * 2.2, 1.6);
  }
  if (pool >= 128 && z < -800 && z > SINK.z) {
    // Pale sand on the cave floor, with a beach under each skylight.
    h = mix(h, -4.6 + mid * 3, smooth(80, 40, off));
    for (const b of SKYLIGHTS) h = smax(h, 2.4 + mid * 1.4 - (Math.hypot(x - b.x - b.r * 0.4, (z - b.z) * 0.7) / b.r) ** 2 * 1.7, 2);
  }
  if (off < 62) for (const [s0, s1, r0, r1, w, top] of BY_S[Math.floor(s / 40)] ?? []) {
    const t = clamp((s - s0) / (s1 - s0)), side = r - mix(r0, r1, t) - 5 * Math.sin(s * 0.045);
    const over = Math.max(0, s0 - s, s - s1), q = Math.hypot(side / (w * (0.80 + 0.34 * noise3(s * 0.04, r0, 1))), over / 17) * (1 + 0.16 * noise3(x * 0.045, r0, z * 0.045));
    // A flat crown, a long wet edge, then a gentle slope. Banks that touch flow into one.
    h = smax(h, top + 0.3 * noise3(x * 0.08, 1, z * 0.08) - 2.0 * q ** 2.6, 3.2);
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
  [-52, -470, 52, -170], [-76, -862, 50, -488], [-20, -1100, 100, -862], [-104, -1304, 104, -1096], [-60, -1780, 84, -1556], [-90, -2160, 30, -1780], [-60, -2600, 110, -2160], [-60, -2820, 60, -2600], [-84, -3090, 84, -2820],
];
