import { Vector3 } from 'three';
import { clamp, lerp, noise3, ridged3, smoothstep } from '../../../core/noise.js';
import { Track } from '../../track.js';

// Where everything is, in plain numbers. The race server reads this too, so there is no drawing in here.
export const LAKE = -34;
export const RIM = 158;                                          // the ledge you start from
export const MAW = { x: 0, y: 8, z: -1330 };                     // the mouth you fly into
export const HEART = { x: 0, z: -1800, wide: 78 };               // the chamber under the shaft
export const MOUTH = { x: 0, y: 322, z: -1816, lip: 35 };        // where the mountain spits you out
export const SUMMIT = { x: 318, y: 432, z: -1930, lip: 84 };     // the great crater next to it, where the ash comes from
export const CHUTE = { from: -2130, to: -2560, wide: 37 };       // the channel lava has cut down the far side
export const ASH = 226;                                          // the ash lies this high, like a sea

// The middle of the chute at `z`.
export const chuteAt = (z) => { const k = clamp((CHUTE.from - z) / (CHUTE.from - CHUTE.to), 0, 1); return lerp(14, 0, k) + 34 * Math.sin(k * Math.PI * 2.1) * smoothstep(0, 0.18, k) * smoothstep(1, 0.75, k); };

const cone = (x, z, { x: cx, y, z: cz, lip }, reach, bend) => {
  const d = Math.hypot(x - cx, z - cz), h = y - LAKE;
  if (d < lip) return h - 60 * (1 - (d / lip) ** 2);
  return h * Math.max(0, (reach - d) / (reach - lip)) ** bend;
};

// How high the mountain stands at a spot. `rough` 0 leaves out what is too fine to bump into.
export function ground(x, z, rough = 1) {
  const dx = x - MOUTH.x, dz = z - MOUTH.z, d = Math.hypot(dx, dz) || 1, north = -dz / d;
  const near = cone(x, z, MOUTH, 520 + 195 * north * north + 25 * north, 1.1), far = cone(x, z, SUMMIT, 590, 1.18);
  const k = 46, blend = Math.max(k - Math.abs(near - far), 0) / k;
  let h = Math.max(near, far); h += blend * blend * k * 0.25 * smoothstep(0, 60, h) - 9 * smoothstep(40, 0, h);
  // Ribs and gullies run down from whichever crater is higher here.
  const [cx, cz] = near > far ? [dx, dz] : [x - SUMMIT.x, z - SUMMIT.z], r = Math.hypot(cx, cz) || 1, free = smoothstep(26, 120, h) * smoothstep(40, 150, r);
  h += (ridged3((cx / r) * 4.6 + 3, r * 0.0016, (cz / r) * 4.6, 3) - 0.46) * 74 * free;
  if (rough) h += rough * ((ridged3(x * 0.021, 5, z * 0.021, 3) - 0.45) * 17 + (ridged3(x * 0.07, 9, z * 0.07, 2) - 0.45) * 4.5) * smoothstep(0, 60, h);
  // The chute: a half pipe between two banks.
  const k2 = smoothstep(CHUTE.from + 60, CHUTE.from - 50, z) * smoothstep(CHUTE.to - 60, CHUTE.to + 10, z);
  if (k2 > 0) {
    const off = Math.abs(x - chuteAt(z)) / CHUTE.wide, floor = lerp(171, -31, clamp((CHUTE.from - z) / (CHUTE.from - CHUTE.to), 0, 1) ** 0.86) - LAKE;
    const pipe = floor + 21 * Math.min(off, 1.25) ** 2.4 + (rough ? 1.6 * noise3(x * 0.09, 3, z * 0.09) * Math.min(1, off * 2) : 0);
    h = lerp(h, off < 1.25 ? pipe : lerp(pipe, h, smoothstep(1.25, 2.9, off)), k2);
  }
  // The way in: a gorge cut by what runs out of the mouth. It ends at the face.
  if (z > MAW.z - 8) {
    const side = Math.abs(x - MAW.x) + 17 * noise3(z * 0.013, x > 0 ? 3 : 8, 0) + (rough ? 9 * noise3(z * 0.05, x > 0 ? 5 : 11, h * 0.03) : 0);
    h = Math.min(h, lerp(-20, h, smoothstep(48, 128, side)) + 9 * smoothstep(52, 70, side) * smoothstep(20, 60, h));
  }
  return LAKE + h;
}

const over = (z, up) => [chuteAt(z), ground(chuteAt(z), z, 0) + up, z];
export const path = [
  // Off the rim and straight down.
  [0, RIM, 0], [0, 160, -46], [2, 146, -98], [8, 108, -152], [15, 64, -202], [21, 24, -256], [23, 0, -316],
  // Over the vents.
  [18, 32, -392], [6, 54, -470], [-14, 38, -552], [-32, -8, -640], [-46, 27, -740], [-34, -8, -838], [-4, 28, -938], [20, -8, -1035], [20, 24, -1125], [9, 14, -1200], [0, 9, -1265], [MAW.x, MAW.y, MAW.z],
  // Down the throat.
  [-6, 5, -1390], [-32, 0, -1450], [-58, -2, -1515], [-60, 2, -1585], [-36, 6, -1650], [-10, 8, -1705], [0, 14, -1760],
  // Up the shaft.
  [0, 38, -1790], [0, 80, -1802], [0, 150, -1806], [0, 230, -1810], [0, 300, -1815], [0, 356, -1834],
  // Over the ash, and back down through it.
  [0, 402, -1876], [2, 428, -1932], [5, 430, -1990], [9, 400, -2046], [13, 341, -2098], [19, 270, -2150], [28, 211, -2206],
  ...[[-2275, 31], [-2345, 22], [-2415, 20], [-2485, 21], [-2555, 27]].map(([z, up]) => over(z, up)),
  // Home over the lake, in three leaps. The last one ends in the finish.
  [0, -9, -2640], [4, 25, -2732], [0, -8, -2825], [-4, 27, -2914], [0, -8, -3004], [0, 30, -3088],
];
export const track = new Track(path);

// The distance along the course of the first spot past `from` that is level with `z`.
export function along(z, from = 0) {
  let best = 0, least = Infinity;
  for (let i = Math.ceil(from / track.step); i < track.points.length; i++) { const d = Math.abs(track.points[i].z - z); if (d < least) { least = d; best = i * track.step; } }
  return best;
}
export const spot = (s, out = new Vector3()) => track.at(s, out);
