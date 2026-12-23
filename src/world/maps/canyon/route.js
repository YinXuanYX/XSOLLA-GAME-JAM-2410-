import { Track } from '../../track.js';

// The river is at height zero, so every y here is metres above the water. The mesa stands at MESA.
export const MESA = 118;

const arc = (cx, cz, r, from, to, y0, y1, steps) => Array.from({ length: steps + 1 }, (_, i) => {
  const t = i / steps, a = ((from + (to - from) * t) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, y0 + (y1 - y0) * t, cz + Math.sin(a) * r];
});

// The horseshoe: the river leaves its line, goes round three sides of a butte and comes back.
export const BUTTE = { x: 236, z: -700, r: 128 };
export const DAM = { x: 50, z: -1464 };

// The line everyone flies. North over the mesa and down the slot, round in front of the dam, then south with the river.
export const path = [
  [-360, 150, 0], [-360, 154, -90], [-352, 150, -185], [-338, 146, -285], [-334, 146, -375], [-340, 140, -455],
  [-346, 112, -520], [-340, 88, -585], [-312, 82, -655], [-272, 82, -725], [-250, 83, -800], [-256, 84, -880], [-250, 84, -955],
  [-206, 82, -1030], [-140, 76, -1090], [-80, 68, -1150], [-46, 58, -1220], [-36, 52, -1290],
  ...arc(50, -1318, 86, 190, 350, 50, 46, 6),
  [140, 40, -1262], [140, 33, -1190], [128, 29, -1110], [118, 28, -1030], [130, 28, -950], [172, 31, -880],
  // Up the outside of the bend, then down to the water to get under the low bridge.
  ...arc(BUTTE.x, BUTTE.z, BUTTE.r, -70, 110, 33, 31, 7).map(([x, y, z], i) => [x, y + 13 * Math.sin((i / 7) * Math.PI), z]),
  [120, 27, -540], [72, 28, -470], [58, 34, -390], [70, 35, -315], [87, 28, -225], [85, 30, -125], [60, 33, -38], [24, 35, 45], [-14, 37, 125],
];
export const track = new Track(path);

// The two canyons run along lines of their own. Heights are left out: `land.js` knows how deep they are.
const flat = (points) => new Track(points.map(([x, z]) => [x, 0, z]));
export const wash = flat([
  [-352, 230], [-358, 120], [-360, 0], [-360, -90], [-352, -185], [-338, -285], [-334, -375], [-340, -455], [-346, -520], [-340, -585], [-312, -655], [-272, -725],
  [-250, -800], [-256, -880], [-250, -955], [-206, -1030], [-140, -1090], [-80, -1150], [-30, -1200],
]);
export const gorge = flat([
  [48, -1900], [40, -1760], [50, -1600], [50, -1424], [50, -1318], [62, -1230], [92, -1150], [114, -1080], [118, -1020], [132, -948], [174, -880],
  ...arc(BUTTE.x, BUTTE.z, BUTTE.r, -70, 110, 0, 0, 7).map(([x, , z]) => [x, z]),
  [120, -540], [72, -470], [60, -390], [72, -305], [88, -215], [84, -125], [60, -38], [24, 45], [-14, 125], [-70, 250], [-140, 400], [-220, 570], [-310, 760],
]);

// Along an axis: metres from its start, and metres to the right of it.
const spot = { a: 0, r: 0 };
export function beside(axis, x, z, from = 0, to = axis.length) {
  const { points, tangents, step } = axis, i0 = Math.max(0, Math.floor(from / step)), i1 = Math.min(points.length - 1, Math.ceil(to / step));
  let best = Infinity, at = i0;
  for (let i = i0; i <= i1; i += 4) { const d = (points[i].x - x) ** 2 + (points[i].z - z) ** 2; if (d < best) { best = d; at = i; } }
  for (let i = Math.max(i0, at - 3); i <= Math.min(i1, at + 3); i++) { const d = (points[i].x - x) ** 2 + (points[i].z - z) ** 2; if (d < best) { best = d; at = i; } }
  const t = tangents[at], dx = x - points[at].x, dz = z - points[at].z;
  spot.a = at * step + dx * t.x + dz * t.z;
  spot.r = dz * t.x - dx * t.z;
  return spot;
}
export const DAM_AT = beside(gorge, DAM.x, DAM.z).a, MOUTH_AT = beside(wash, -80, -1150).a, DIVE_AT = beside(wash, -340, -455).a, FINISH_AT = beside(gorge, -14, 125).a;
