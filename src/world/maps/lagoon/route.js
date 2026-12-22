import { Track } from '../../track.js';
import { SINK } from './karst.js';

// The sea is at height zero, so every y here is metres above the water.
const lap = (y0, y1, steps) => Array.from({ length: steps + 1 }, (_, i) => {
  const t = i / steps, a = Math.PI * 2 * t;
  return [SINK.x + Math.cos(a) * SINK.r, y0 + (y1 - y0) * t, SINK.z - Math.sin(a) * SINK.r];
});

export const path = [
  [0, 20, 0], [0, 22, -80], [4, 13, -165], [7, 6, -255], [3, 5.5, -345], [-9, 7, -435], [-25, 14, -520],
  [-36, 22, -615], [-28, 18, -710], [-6, 12, -800], [24, 10, -890], [46, 10, -980], [55, 10, -1070], [56, 10, -1140],
  ...lap(11, 92, 12),
  [56, 101, -1275], [54, 97, -1345], [48, 74, -1420], [36, 44, -1500], [22, 27, -1590],
  [4, 16, -1680], [-22, 7, -1770], [-46, 5, -1865], [-50, 5, -1960], [-24, 5, -2050], [26, 5, -2130], [62, 5, -2215],
  [70, 5, -2305], [48, 6, -2395], [10, 9, -2480], [-8, 15, -2565], [-8, 20, -2640], [-4, 17, -2720], [0, 13, -2810], [0, 11, -2890],
];

export const track = new Track(path);
// Where the lap of the sinkhole begins and how long it is.
export const LAP_START = track.project({ x: SINK.x + SINK.r, y: 11, z: SINK.z }, 1200), LAP_LONG = track.project({ x: SINK.x + SINK.r, y: 92, z: SINK.z }, 1560) - LAP_START;

// Nearest place on the line, seen from above. `near` holds the distance along it and the metres to its right.
const CELL = 14, X0 = -900, Z0 = -3700, NX = 130, NZ = 330, table = new Int16Array(NX * NZ).fill(-1);
const px = track.points.map((p) => p.x), pz = track.points.map((p) => p.z);
export const near = { s: 0, r: 0 };
export function locate(x, z) {
  const i = Math.max(0, Math.min(NX - 1, Math.floor((x - X0) / CELL))), k = Math.max(0, Math.min(NZ - 1, Math.floor((z - Z0) / CELL))), cell = k * NX + i;
  if (table[cell] < 0) table[cell] = scan(X0 + (i + 0.5) * CELL, Z0 + (k + 0.5) * CELL, 0, px.length - 1, 3);
  const at = scan(x, z, Math.max(0, table[cell] - 12), Math.min(px.length - 1, table[cell] + 12), 1), t = track.tangents[at], l = Math.hypot(t.x, t.z) || 1;
  const dx = x - px[at], dz = z - pz[at];
  near.s = at * track.step + (dx * t.x + dz * t.z) / l;
  near.r = (dz * t.x - dx * t.z) / l;
  return near;
}
function scan(x, z, from, to, step) {
  let best = Infinity, at = from;
  for (let i = from; i <= to; i += step) { const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2; if (d < best) { best = d; at = i; } }
  return at;
}
