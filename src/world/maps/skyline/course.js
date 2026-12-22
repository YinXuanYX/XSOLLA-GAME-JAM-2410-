import { registerPrefab } from '../../prefabs.js';
import { Track } from '../../track.js';
import { beat } from '../beat.js';
import { ALLEY, PIECES, buildPiece, rooms } from './pieces.js';
import { layout } from './plan.js';
import { TOWERS, buildTower } from './towers.js';

const path = [
  [0, 3, 0], [0, 9, -95], [6, 13, -190], [26, 15, -285], [48, 17, -380], [50, 20, -480], [26, 24, -575], [-14, 28, -665],
  [-50, 30, -755], [-84, 30, -845], [-112, 30, -940], [-124, 26, -1040], [-112, 18, -1140], [-76, 12, -1235], [-30, 12, -1322], [14, 16, -1410],
  [46, 20, -1505], [58, 22, -1605], [50, 20, -1705], [28, 18, -1800], [6, 20, -1890], [-8, 34, -1955], [-16, 70, -2005], [-22, 118, -2042],
  [-27, 168, -2076], [-32, 206, -2118], [-37, 222, -2170], [-41, 208, -2222], [-44, 160, -2264], [-47, 100, -2302], [-50, 44, -2350], [-52, 4, -2418],
  [-46, -14, -2500], [-14, -13, -2582], [36, -8, -2654], [76, 0, -2738], [84, 10, -2832], [58, 24, -2920], [22, 40, -3004], [2, 54, -3090],
];

const track = new Track(path);
for (const name of Object.keys(TOWERS)) registerPrefab(`sk_${name}`, () => ({ meshes: [], geometry: buildTower(name, false, false).collision() }));
for (const name of Object.keys(PIECES)) registerPrefab(`sk_${name}`, () => ({ meshes: [], geometry: buildPiece(name, track, false).collision() }));

// Open half width beside the line. The square is wide, and the split needs room on its right.
const air = (s, side) => (s > 1020 && s < 1510 && side > 0 ? 40 : s > 1610 && s < 1815 ? 76 : s > 505 && s < 620 && side > 0 ? 60 : s > 1960 && s < 2420 ? 34 : 26);
const needle = track.place(562, 25, 0).toArray();
export const CITY = layout(track, air, [...rooms(track), [needle[0], needle[2], 0, 26, 26]]);

// Rings in the Cut throw along the alley, because the course itself bends away round the block.
const cut = [ALLEY[1][0] - ALLEY[0][0], ALLEY[1][2] - ALLEY[0][2]], CUT = [cut[0] / Math.hypot(...cut), 0, cut[1] / Math.hypot(...cut)];

export default {
  id: 5, name: 'Neon Meridian', biome: 'neon', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'Rooftop to rooftop, above the smog.', deathY: -52,
  path,
  lanterns: [
    ...beat(62, 1882, 70), ...beat(1945, 2305, 60, { start: 'right' }), { s: 2358, side: 'left', r: 8, u: 8 }, ...beat(2752, 3356, 67, { start: 'right' }),
  ],
  gates: [
    { s: 235 }, { s: 470 }, { s: 700 }, { s: 925 }, { s: 1160 }, { s: 1390 }, { s: 1620 }, { s: 1850 }, { s: 2090, radius: 18 }, { s: 2335, radius: 19 },
    { s: 2540, radius: 20 }, { s: 2730, radius: 18 }, { s: 2950 }, { s: 3180 }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: 2378, to: 2700, radius: 34, speed: 92 }],
  relics: [345, 650, 1060, 1510, 1740, 2820, 3010, 3140],
  // Each one passes a racer who is on the pace, and again a few seconds later for everyone behind.
  rides: [
    { from: 262, to: 640, r: -13, u: 27, speed: 84, every: 7, phase: 3.2, kind: 'convoy' },
    { from: 1040, to: 1490, r: 12, u: 21, speed: 82, every: 8, phase: 1.6, kind: 'maglev' },
    { from: 1600, to: 1880, r: -9, u: 25, speed: 56, every: 8, phase: 2.6, kind: 'blimp' },
    { from: 2990, to: 3372, r: 9, u: 26, speed: 84, every: 7, phase: 2.4, kind: 'convoy' },
  ],
  // The overclock line: rings off the safe path. They chain, so one leads you into the next.
  pads: [
    { s: 398, r: -17, u: -4, radius: 6.5, kick: 18 }, { s: 436, r: -18, u: -5, radius: 6.5, kick: 18 }, { s: 474, r: -17, u: -6, radius: 6.5, kick: 18, lift: 6 },
    { s: 566, r: 44, u: -2, radius: 8, kick: 24, lift: 6 },
    { s: 862, r: 8, u: -17, radius: 6.5, kick: 18 }, { s: 892, r: 14, u: -18, radius: 6.5, kick: 18 }, { s: 922, r: 13, u: -17, radius: 6.5, kick: 18, lift: 14 },
    { s: 1690, r: 48, u: -6, radius: 8, kick: 22 }, { s: 1738, r: 46, u: -6, radius: 8, kick: 22, lift: 8 },
    { s: 2030, r: 0, u: -13, radius: 7, kick: 10, lift: 20, beat: { every: 2.4, on: 1.5 } }, { s: 2110, r: 0, u: -9, radius: 7, kick: 10, lift: 20, beat: { every: 2.4, on: 1.5, phase: 0.8 } }, { s: 2190, r: 0, u: -9, radius: 7, kick: 10, lift: 20, beat: { every: 2.4, on: 1.5, phase: 1.6 } },
    { s: 2875, r: -36, u: -10, radius: 8, kick: 22, lift: 13, way: CUT }, { s: 3052, r: -114, u: -11, radius: 8, kick: 22, lift: 15, way: CUT }, { s: 3228, r: -67, u: -17, radius: 8, kick: 22, lift: 20, way: CUT },
  ],
  props: [
    ...Object.keys(PIECES).map((name) => [`sk_${name}`, 0, 0, 0, { world: [0, 0, 0] }]),
    ['sk_needle', 562, 0, 0, { world: [needle[0], needle[1] - 268, needle[2]] }],
    ...CITY.near.map((t) => [`sk_${t.name}`, t.s, 0, 0, { world: [t.x, t.y, t.z], yaw: t.yaw, scale: t.scale }]),
  ],
  medals: { author: 52, gold: 58, silver: 72, bronze: 100 },
};
