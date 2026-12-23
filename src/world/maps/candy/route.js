import { Track } from '../../track.js';

// The racing line. It has a file of its own because the King, his court and the cake are built round it.
export const path = [
  // The biscuit dock, then through the lollipop grove.
  [0, 3, 0], [0, 10, -95], [14, 15, -190], [46, 17, -285], [78, 14, -380], [84, 12, -478], [58, 15, -572], [14, 18, -660],
  // Over the roofs of the gingerbread village.
  [-34, 18, -748], [-74, 17, -838], [-92, 22, -932],
  // Up the side of the great cake to its candles.
  [-84, 38, -1024], [-56, 60, -1108], [-22, 84, -1186], [4, 106, -1262], [16, 120, -1340], [18, 124, -1410],
  // Over the edge and down beside the falls.
  [18, 112, -1468], [16, 78, -1520], [12, 44, -1572], [8, 25, -1634],
  // Across the court, straight at the King, and up over his shoulder.
  [4, 21, -1716], [0, 24, -1800], [-2, 32, -1884], [0, 42, -1964], [6, 62, -2032], [14, 98, -2094], [20, 104, -2160],
  // Down behind his back to the soda springs.
  [18, 78, -2240], [-2, 48, -2322], [-32, 30, -2410], [-58, 22, -2502], [-64, 20, -2598], [-42, 22, -2692],
  // Past the macarons and home to the castle.
  [-2, 28, -2780], [34, 38, -2866], [48, 48, -2956], [36, 56, -3048], [12, 61, -3136], [0, 64, -3226],
];
export const track = new Track(path);

// King Crumble. He faces the way people come from, and his left arm does the slapping. The court is his floor.
export const KING = { x: -57, z: -2095, floor: -8 };
export const COURT = { x: -14, y: KING.floor, z: -1950, radius: 176 };

// Where the line reaches a depth. It only ever goes forward, so there is one answer.
export const reaches = (z) => { let lo = 0, hi = track.length; while (hi - lo > 0.05) { const m = (lo + hi) / 2; if (track.at(m).z > z) lo = m; else hi = m; } return Math.round(lo); };
// A point beside the line at a height of its own.
export const beside = (s, r, y) => { const p = track.place(s, r, 0); return [p.x, y, p.z]; };
