import { made } from '../../../core/made.js';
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
  [-27, 168, -2076], [-32, 206, -2118], [-37, 222, -2170], [-41, 208, -2222], [-44, 164, -2268], [-47, 114, -2316], [-50, 74, -2374], [-51, 46, -2438],
  [-42, 27, -2510], [-12, 17, -2586], [36, 10, -2654], [76, 7, -2738], [84, 11, -2832], [58, 24, -2920], [22, 40, -3004], [2, 54, -3090],
];

const track = new Track(path);
for (const name of Object.keys(TOWERS)) registerPrefab(`sk_${name}`, () => ({ meshes: [], geometry: buildTower(name, false, false).collision() }));
for (const name of Object.keys(PIECES)) registerPrefab(`sk_${name}`, () => ({ meshes: [], geometry: buildPiece(name, track, false).collision() }));

// Open half width beside the line. The square is wide, and the split needs room on its right.
const air = (s, side) => (s > 1020 && s < 1510 && side > 0 ? 40 : s > 1610 && s < 1815 ? 76 : s > 575 && s < 700 ? (side > 0 ? 58 : 38) : s > 3010 && s < 3150 && side > 0 ? 40 : s > 1960 && s < 2420 ? 34 : 26);
const needle = track.place(642, 27, 0).toArray();
// Laying out the city takes long, so it waits until somebody goes there. Every page and every worker loads this file.
let props = null;
export const cityPlan = () => made('city plan', () => layout(track, air, [...rooms(track), [needle[0], needle[2], 0, 26, 26]]));

// Rings in the Cut throw along the alley, because the course itself bends away round the block.
const cut = [ALLEY[1][0] - ALLEY[0][0], ALLEY[1][2] - ALLEY[0][2]], CUT = [cut[0] / Math.hypot(...cut), 0, cut[1] / Math.hypot(...cut)];

// The night express runs down the last straight once, on the race clock, long enough for the whole field to
// meet it. Its hooks hang a hundred metres apart, and five plans take turns to fill the straight with them.
export const EXPRESS = { from: 3010, to: 3344, speed: 90, gap: 100, first: 37, hooks: 15 };
const beatOf = EXPRESS.gap / EXPRESS.speed, express = Array.from({ length: 5 }, (_, i) => ({
  from: EXPRESS.from, to: EXPRESS.to, r: 8, u: 20, speed: EXPRESS.speed, every: beatOf * 5, phase: -(EXPRESS.first + i * beatOf),
  first: EXPRESS.first, last: EXPRESS.first + (EXPRESS.hooks - 1) * beatOf, seconds: 4.2, kind: 'express',
}));

export default {
  id: 5, name: 'Neon Meridian', biome: 'neon', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'Rooftop to rooftop, above the smog.', deathY: -60,
  path,
  lanterns: [
    ...beat(62, 1882, 70), ...beat(1945, 2305, 60, { start: 'right' }).map((l) => (l.s === 2125 ? { ...l, u: 9 } : l)), { s: 2358, side: 'left', r: 8, u: 8 }, ...beat(2752, 3327, 63.8, { start: 'right' }),
  ],
  gates: [
    { s: 235 }, { s: 470 }, { s: 700 }, { s: 925 }, { s: 1160 }, { s: 1390 }, { s: 1620 }, { s: 1850 }, { s: 2090, radius: 18 }, { s: 2335, radius: 19 },
    { s: 2540, r: -14, u: 2, radius: 30 }, { s: 2730, r: 8, u: 12, radius: 23 }, { s: 2950, r: -2, u: 4, radius: 28, also: [{ r: -94.3, u: -27, radius: 10 }] }, { s: 3180, r: -4, u: 3, radius: 19, also: [{ r: -81.1, u: -23, radius: 10 }] }, { s: -14, finish: true, radius: 21 },
  ],
  hints: [
    { s: 180, text: 'Gold hooks <b>ride</b>. Grab one and it slings you ahead.' }, { s: 320, text: 'Violet rings throw you forward. They sit off the safe line.' },
    { s: 1900, text: 'Straight up the glass.' }, { s: 2300, text: 'Drop.' }, { s: 2620, text: 'Left is <b>the Cut</b>. Right is safe.' }, { s: 2900, text: 'The <b>night express</b> comes by once. Catch a hook.' },
  ],
  currents: [{ from: 2372, to: 2700, radius: 75, show: 34, speed: 92 }],
  relics: [345, 650, 1060, 1510, 1740, 2820, 3010, 3140],
  // The next one enters just after one leaves, so whoever you are there is a ride to catch.
  rides: [
    { from: 262, to: 640, r: -9, u: 27, speed: 84, every: 4.7, phase: 1.6, kind: 'convoy' },
    { from: 1040, to: 1490, r: 13, u: 22, speed: 82, every: 5.7, phase: 4.2, kind: 'maglev' },
    { from: 1600, to: 1880, r: -9, u: 25, speed: 56, every: 5.2, phase: 0.6, kind: 'blimp' },
    ...express,
  ],
  // The overclock line. Each run of rings starts where a lantern already throws you and ends at the
  // next lantern of the same colour, so you skip one hook and trust the rings.
  pads: [
    { s: 398, r: -12, u: -7, radius: 6, kick: 18, lift: 9 }, { s: 436, r: -24, u: -5, radius: 6, kick: 18, lift: 9 }, { s: 472, r: -19, u: -4, radius: 6, kick: 18, lift: 12 },
    { s: 598, r: -14, u: -5, radius: 6.5, kick: 18, lift: 8 }, { s: 636, r: -20, u: -5, radius: 6.5, kick: 18, lift: 12 },
    { s: 812, r: -9, u: -5, radius: 6.5, kick: 18, lift: 8 }, { s: 850, r: -22, u: -3, radius: 6.5, kick: 18, lift: 8 }, { s: 888, r: -19, u: -2, radius: 6.5, kick: 18, lift: 12 },
    { s: 1724, r: 14, u: -5, radius: 7, kick: 22, lift: 8 }, { s: 1790, r: 18, u: -4, radius: 7, kick: 28, lift: 10 },
    { s: 2030, r: 10, u: -13, radius: 7, kick: 10, lift: 32, beat: { every: 2.4, on: 1.5 } }, { s: 2110, r: -10, u: -9, radius: 7, kick: 10, lift: 32, beat: { every: 2.4, on: 1.5, phase: 0.8 } }, { s: 2190, r: 10, u: -9, radius: 7, kick: 10, lift: 32, beat: { every: 2.4, on: 1.5, phase: 1.6 } },
    { s: 2837, r: -29.6, u: -52, radius: 9.5, kick: 22, lift: 13, way: CUT }, { s: 3021, r: -112, u: -19, radius: 9, kick: 22, lift: 15, way: CUT }, { s: 3194, r: -70.8, u: -22, radius: 9.5, kick: 22, lift: 20, way: CUT },
  ],
  get props() {
    return props ??= [
      ...Object.keys(PIECES).map((name) => [`sk_${name}`, 0, 0, 0, { world: [0, 0, 0] }]),
      ['sk_needle', 642, 0, 0, { world: [needle[0], needle[1] - 222, needle[2]] }],
      ...cityPlan().near.map((t) => [`sk_${t.name}`, t.s, 0, 0, { world: [t.x, t.y, t.z], yaw: t.yaw, scale: t.scale }]),
    ];
  },
  medals: { author: 52, gold: 58, silver: 72, bronze: 100 },
};
