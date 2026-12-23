import { Track } from '../../track.js';
import { CHEST } from './plan.js';

// The racing line: down the loft, down the stairs, round the post, along the hall, over the breakfast table, round the
// parlour, in under the lid of the piano and out through the garden door.
export const path = [
  [CHEST.x, CHEST.top + 1.4, CHEST.z], [2, CHEST.top + 10, -40], [34, 318, -120], [40, 326, -200], [2, 330, -285], [-38, 326, -365], [-30, 318, -440], [-4, 306, -512],
  [0, 278, -572], [0, 226, -640], [0, 162, -716], [0, 104, -788], [-3, 70, -846], [-24, 58, -902], [-72, 56, -936], [-140, 58, -944],
  [-230, 62, -940], [-320, 60, -934], [-406, 58, -936], [-482, 60, -944], [-538, 66, -978], [-562, 76, -1040],
  [-566, 88, -1112], [-556, 94, -1190], [-554, 94, -1270], [-562, 88, -1350], [-562, 80, -1424], [-572, 74, -1492], [-618, 72, -1548], [-690, 74, -1572],
  [-768, 78, -1582], [-838, 86, -1612], [-882, 95, -1668], [-894, 100, -1740], [-894, 101, -1820], [-892, 99, -1900], [-890, 98, -1980], [-888, 102, -2060],
  [-880, 110, -2140], [-868, 118, -2220], [-860, 124, -2300],
];
export const track = new Track(path);
// Where the line passes a height above the floor of the loft, a depth or a width. Each stretch only ever goes one way.
export const reaches = (axis, value, from = 0, to = track.length) => {
  const rising = track.at(to)[axis] > track.at(from)[axis];
  let lo = from, hi = to;
  while (hi - lo > 0.05) { const m = (lo + hi) / 2; if ((track.at(m)[axis] < value) === rising) lo = m; else hi = m; }
  return Math.round(lo);
};
