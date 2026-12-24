import { Track } from '../../track.js';
import { OAK, round } from './garden/plan.js';
import { CHEST } from './plan.js';

// Round the oak, from one turn to another, climbing evenly. Turns are in half circles.
const lap = (from, to, steps, low, high) => Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps, [x, z] = round((from + (to - from) * t) * Math.PI); return [x, low + (high - low) * t, z]; });

// The racing line: down the loft, down the stairs, round the post, along the hall, over the breakfast table, round the
// parlour, in under the lid of the piano, out through the garden door and all the way round the garden.
export const path = [
  [CHEST.x, CHEST.top + 1.4, CHEST.z], [2, CHEST.top + 10, -40], [34, 318, -120], [40, 326, -200], [2, 330, -285], [-38, 326, -365], [-30, 318, -440], [-4, 306, -512],
  // Out to the star, over the edge, and round the foot of the stairs in one wide sweep.
  [2, 292, -572], [8, 272, -640], [18, 238, -700], [30, 192, -742], [36, 142, -782], [30, 102, -826], [11, 76, -873], [-20, 63, -912],
  [-59, 57, -943], [-104, 56, -961], [-154, 58, -966], [-232, 61, -954], [-320, 60, -937], [-406, 58, -936], [-482, 60, -944], [-538, 66, -978], [-562, 76, -1040],
  [-566, 88, -1112], [-556, 94, -1190], [-554, 94, -1270], [-562, 88, -1350], [-562, 80, -1424], [-572, 74, -1492], [-618, 72, -1548], [-690, 74, -1572],
  [-768, 78, -1582], [-838, 86, -1612], [-882, 95, -1668], [-894, 100, -1740], [-894, 101, -1820], [-892, 99, -1900], [-890, 98, -1980], [-888, 102, -2060],
  // Out over the terrace and down into the long grass, through the hollow log to the oak.
  [-884, 104, -2140], [-882, 90, -2230], [-890, 68, -2330], [-908, 44, -2430], [-938, 27, -2530], [-978, 18, -2625], [-1016, 15, -2715], [-1040, 17, -2810],
  [-1032, 21, -2900], [-994, 25, -2985], [-936, 28, -3060], [-868, 29, -3126], [-792, 29, -3180], [-684, 30, -3254], [-576, 34, -3310], [-486, 44, -3368], [-430, 56, -3448], [-409, 66, -3530],
  ...lap(0, 1, 8, 72, 130), ...lap(1, 2.5, 12, 130, 396).slice(1),
  // Along the great limb, through the tree house, and down to the pond.
  [-648, 404, -3752], [-752, 412, -3764], [-872, 416, -3776], [-990, 412, -3790], [-1096, 398, -3822], [-1186, 366, -3878], [-1254, 312, -3950], [-1304, 242, -4030], [-1338, 166, -4112], [-1360, 94, -4194], [-1374, 36, -4280], [-1380, -4, -4370],
  [-1370, -17, -4460], [-1340, -19, -4552], [-1286, -19, -4636], [-1208, -19, -4702], [-1112, -18, -4740], [-1004, -16, -4752], [-900, -7, -4744],
  // Up the bank and home along the border.
  [-800, 12, -4718], [-704, 27, -4676], [-610, 34, -4632], [-512, 38, -4598], [-410, 42, -4580], [-306, 46, -4576], [-206, 50, -4582], [-110, 54, -4596],
];
export const track = new Track(path);
// Where the line passes a height above the floor of the loft, a depth or a width. Each stretch only ever goes one way.
export const reaches = (axis, value, from = 0, to = track.length) => {
  const rising = track.at(to)[axis] > track.at(from)[axis];
  let lo = from, hi = to;
  while (hi - lo > 0.05) { const m = (lo + hi) / 2; if ((track.at(m)[axis] < value) === rising) lo = m; else hi = m; }
  return Math.round(lo);
};
