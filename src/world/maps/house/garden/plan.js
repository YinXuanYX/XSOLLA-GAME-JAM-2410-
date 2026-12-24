import { noise3, smoothstep } from '../../../../core/noise.js';
import { GROUND, PARLOUR } from '../plan.js';

// The garden behind the house, and how big things in it are. A metre is 80 units here too: the oak is fourteen metres
// high, the pond is ten long, and a blade of grass stands over your head.
export const LAWN = GROUND - 1, WATER = LAWN - 20;
// What the garden's own light and its ground cover, from corner to corner.
export const YARD = { min: [-2300, -5300], max: [500, PARLOUR.min[2] - 320] };
// Into how many cells the ground is cut each way. The one you see and the one you stand on have the same corners.
export const SODS = 160;

// Round the oak you turn to the left: `turn` is how far round you are, 0 to the east of it.
export const OAK = { x: -560, z: -3590, orbit: 150, girth: 64, top: 1130 };
export const round = (turn, r = OAK.orbit) => [OAK.x + Math.cos(turn) * r, OAK.z - Math.sin(turn) * r];
export const WILLOW = { x: -1490, z: -4700, girth: 40, top: 760 };
export const BIRCHES = [{ x: 30, z: -4390, girth: 17, top: 900 }, { x: 96, z: -4500, girth: 14, top: 780 }, { x: 60, z: -4760, girth: 18, top: 960 }, { x: -70, z: -4860, girth: 13, top: 700 }];
// A trunk that fell long ago and is hollow from end to end.
export const LOG = { from: [-812, -3186], to: [-556, -3322], r: 46, hole: 36, y: LAWN + 44 };
export const HUT = { x: -872, y: 372, z: -3778, w: 112, h: 96, d: 104, yaw: 0.10 };
export const BRIDGE = { x: -1000, z: -4752, long: 210, wide: 62, rise: 62, yaw: Math.PI / 2 + 0.05 };
// The pond: overlapping rounds of water.
export const POOLS = [[-1385, -4500, 190], [-1290, -4650, 185], [-1130, -4740, 150], [-1000, -4752, 92], [-900, -4742, 70]];

// Toadstools you bounce on: the top of each cap, and how far across it is. The rest of the ring is only there to look at.
export const STOOLS = [[-1024, -2742, 21, 18], [-1034, -2872, 23, 20], [-962, -3030, 22, 18]];
export const RING = [[-1085, -2790, 15, 12], [-1096, -2838, 19, 15], [-1078, -2905, 13, 10], [-986, -2800, 12, 10], [-978, -2850, 17, 13], [-1110, -2872, 11, 8], [-908, -2990, 14, 11], [-1010, -3090, 16, 13], [-1022, -3066, 10, 8]];
// Bellflowers that lean over the way along the border. Each rings a note.
export const BELLS = [[-618, -4637, -1], [-560, -4615, 1], [-500, -4595, -1], [-438, -4584, 1], [-374, -4578, -1], [-310, -4576, 1]];
export const SPRINKLER = { x: -770, z: -4706, beat: { every: 5, on: 2.6, phase: 1.2 } };
export const PICNIC = { x: 20, z: -4610, yaw: 0.16, wide: 290, deep: 230 };
// How far outside of the blanket a place is, below 0 on it.
export function rugFar(x, z) { const c = Math.cos(PICNIC.yaw), s = Math.sin(PICNIC.yaw), dx = x - PICNIC.x, dz = z - PICNIC.z; return Math.max(Math.abs(dx * c - dz * s) - PICNIC.wide / 2, Math.abs(dx * s + dz * c) - PICNIC.deep / 2); }

// Metres into the pond, below 0 on dry land.
export function depthAt(x, z) {
  let d = -1e9;
  for (const [a, b, r] of POOLS) { const e = r - Math.hypot(x - a, z - b), k = 34, h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.max(d, e) + h * h * k * 0.25; }
  return d + 9 * noise3(x * 0.021, 3.1, z * 0.021);
}

// How far a place is from the oak's foot, where roots lift the ground.
const mound = (x, z, at, high, wide) => high * Math.exp(-((x - at.x) ** 2 + (z - at.z) ** 2) / (wide * wide));

// How high the ground lies. Level at the terrace and along its edge, then it rolls a little.
export function landAt(x, z) {
  const out = smoothstep(YARD.max[1] - 20, YARD.max[1] - 320, z);
  let y = LAWN + out * (9 * noise3(x * 0.0043, 0.7, z * 0.0043) + 3.2 * noise3(x * 0.017, 5.1, z * 0.017)) + mound(x, z, OAK, 20, 250) + mound(x, z, WILLOW, 14, 190);
  for (const b of BIRCHES) y += mound(x, z, b, 6, 70);
  // Somebody looked for a level place to spread the blanket.
  const rug = rugFar(x, z); if (rug < 60) y += (LAWN + 3 - y) * smoothstep(60, 4, rug);
  const deep = depthAt(x, z);
  // The bank slopes down to the water and on under it.
  y = y + (Math.min(y, WATER - 3) - y) * smoothstep(-46, 4, deep);
  return y - 34 * smoothstep(0, 110, deep);
}
