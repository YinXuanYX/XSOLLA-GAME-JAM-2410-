import { Track } from '../../track.js';

// The racing line. It has a file of its own because the mothership is built round it: the hull is a kilometre long
// and its great hall bends the way you fly.
export const path = [
  // The dock, then a long weave through the belt. The dreadnought comes into view ahead and to the right.
  [0, 3, 0], [0, 9, -92], [12, 17, -182], [44, 21, -272], [80, 15, -362], [90, 3, -454], [62, -6, -546], [10, -2, -632],
  [-48, 14, -714], [-100, 34, -792], [-124, 48, -878], [-106, 47, -962], [-66, 37, -1040], [-34, 28, -1122],
  // Through the maw and down the hall: low over the hangar floor, up past the galleries, down again round the reactor.
  [-11, 18, -1210], [7, 11, -1300], [21, 8, -1388], [20, 8, -1476], [-10, 14, -1560], [-44, 28, -1642], [-56, 43, -1730],
  [-38, 51, -1816], [-15, 49, -1890], [2, 44, -1962], [13, 40, -2038], [19, 37, -2118], [21, 35, -2204],
  // Out past the engines, across the fleet, and home.
  [16, 34, -2296], [-6, 35, -2388], [-46, 39, -2474], [-86, 33, -2558], [-96, 18, -2648], [-66, 8, -2736], [-22, 10, -2818],
  [10, 20, -2902], [20, 32, -2992], [10, 40, -3080], [0, 43, -3160],
];
export const track = new Track(path);

// People fly about this far over the drawn line.
export const OVER = 9;
// Where the line reaches a depth. It only ever goes forward, so there is one answer.
export const reaches = (z) => { let lo = 0, hi = track.length; while (hi - lo > 0.05) { const m = (lo + hi) / 2; if (track.at(m).z > z) lo = m; else hi = m; } return Math.round(lo); };

// The ship lies along z, from the mouth of its hangar to the doors between its engines.
export const BOW = -1180, STERN = -2200;
export const MAW = reaches(BOW), HANGAR_END = 1612, GALLERY_END = 1985, BREECH = reaches(-2060), DOORS = reaches(STERN);
// A point beside the line at a height of its own.
export const beside = (s, r, y) => { const p = track.place(s, r, 0); return [p.x, y, p.z]; };
