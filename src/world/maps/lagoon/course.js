import { beat } from '../beat.js';
import { SHOALS } from './bay.js';
import { MOUNTAIN_PARTS } from './kit.js';
import { path, track } from './route.js';

// Everything stands in the water, so heights here are metres above the sea, not above the line.
const at = (name, s, r, y = 0, o = {}) => [name, s, r, y - track.at(s).y, o];
// Props with a fixed place on the map.
const fixed = (name, s, world = [0, 0, 0], o = {}) => [name, s, 0, 0, { world, frame: false, fixed: true, ...o }];

export default {
  id: 7, name: 'Azure Teeth', biome: 'tide', endless: false, race: true, whale: false, birds: 3, mist: false,
  tagline: 'Stone teeth, green water, no brakes.', deathY: 1.7, sight: 430,
  path,
  lanterns: [
    ...beat(62, 200, 69), ...beat(269, 407, 69, { start: 'left', u: 14 }), ...beat(476, 890, 69, { start: 'left' }), ...beat(956, 1226, 64, { start: 'left', u: 13, r: 10 }),
    ...beat(1276, 1516, 60, { start: 'right', inward: true, r: 9, u: 17 }), { s: 1576, side: 'right', r: 6, u: 15 }, { s: 1640, side: 'left', r: 4, u: 13 },
    { s: 1700, side: 'right', r: 11, u: 12 },
    ...beat(1990, 2060, 70, { start: 'left' }), ...beat(2130, 2830, 70, { start: 'left', u: 14 }), ...beat(2900, 3250, 70, { start: 'left' }),
  ],
  gates: [
    { s: 235 }, { s: 450 }, { s: 655, radius: 15 }, { s: 880 }, { s: 1120 }, { s: 1330, radius: 19 }, { s: 1520, radius: 19 }, { s: 1690, radius: 19 },
    { s: 1985, radius: 15 }, { s: 2220 }, { s: 2440 }, { s: 2680 }, { s: 2930 }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: 1735, to: 1935, radius: 36, speed: 92 }],
  relics: [340, 560, 790, 1010, 1440, 2110, 2560, 2810],
  props: [
    fixed('startRock', 0), fixed('startCourt', 0, [0, 18.6, 0]), fixed('galleon', 1985, [18, 11.5, -1592], { yaw: 0.10 }), fixed('temple', 3318, [0, 2.6, -2962]), ...Array.from({ length: MOUNTAIN_PARTS }, (_, i) => fixed(`mountain${i}`, [900, 1010, 1420, 1250, 1360, 1300][i])),
    ...SHOALS.map((box, i) => fixed(`shoal${i}`, [330, 980, 2250, 2600, 3300][i])),

    // The fishing village, both sides of the line, porches toward the water between.
    ...[[0, 206, -34, 1.45], [1, 224, -46, 1.9], [2, 250, -37, 1.2], [1, 274, -52, 0.6], [0, 296, -36, 1.7], [2, 322, -50, 2.0], [1, 340, -34, 1.4], [0, 372, -48, 1.1],
      [2, 232, 42, -1.4], [0, 262, 36, -1.7], [1, 284, 48, -1.1], [2, 312, 38, -1.5], [0, 338, 50, -2.0], [1, 366, 40, -1.4], [0, 396, 44, -1.8], [1, 414, -44, 1.5]].map(([k, s, r, yaw], i) => at(`hut${k}`, s, r, 0, { yaw, fixed: true, scale: 1 + 0.14 * Math.sin(i * 2.3) })),
    ...[[215, -26, 0], [237, -28, 0.1], [262, -27, -0.05], [308, -27, 0.05], [330, -25, 0], [356, -28, 0.1], [246, 29, 0], [270, 27, 0.1], [298, 29, -0.1], [324, 28, 0], [352, 30, 0.1], [380, 32, 0]].map(([s, r, yaw]) => at('jetty', s, r, 0, { yaw, fixed: true })),
    ...[[0, 198, 21, 0.4], [1, 258, 18, 2.6], [0, 283, -20, 1.0], [1, 318, 19, -0.5], [0, 345, 21, 0.2], [1, 368, -19, 2.9], [0, 404, 24, 1.3], [1, 226, -20, 0.2], [0, 434, 26, 0.7]].map(([k, s, r, yaw]) => at(`sampan${k}`, s, r, 0, { yaw, fixed: true })),
    at('junk', 288, 82, 0, { yaw: 0.5, fixed: true }), at('junk', 430, -70, 0, { yaw: -0.7, fixed: true, scale: 0.9 }), at('junk', 168, -58, 0, { yaw: 2.4, fixed: true, scale: 0.95 }),

    at('tooth2', 70, 84, 0, { yaw: 1.1 }), at('tooth1', 96, -66, 0, { yaw: 2.2 }), at('tooth3', 170, -150, 0, { yaw: 0.4 }), at('tooth4', 205, 98, 0, { yaw: 3 }),
    at('tooth5', 250, -104), at('tooth7', 330, 165, 0, { yaw: 1.2 }), at('tooth2', 395, -128, 0, { yaw: 4, scale: 1.1 }), at('tooth6', 455, 62, 0, { yaw: 1 }),
    at('tooth4', 505, -62, 0, { yaw: 0.6 }), at('tooth1', 520, 56, 0, { yaw: 5, scale: 1.15 }), at('tooth3', 560, 170, 0, { yaw: 2.6 }),
    fixed('needle', 655, [-46, 0, -652], { yaw: 0.06 }), at('tooth4', 640, 118, 0, { yaw: 2.4 }), at('tooth2', 660, -132, 0, { yaw: 5.2 }),
    at('tooth1', 745, -52, 0, { yaw: 1.5 }), at('tooth5', 770, 58, 0, { yaw: 2 }), at('tooth4', 815, 74, 0, { yaw: 4.4, scale: 1.1 }), at('tooth2', 830, -88, 0, { yaw: 0.4 }),

    at('tooth3', 1840, -112, 0, { yaw: 3.3 }), at('tooth7', 1870, 105, 0, { yaw: 1.7, scale: 1.1 }), at('tooth4', 1985, -58, 0, { yaw: 1.2, scale: 1.05 }), at('tooth2', 1985, 62, 0, { yaw: 2.9 }),
    at('tooth1', 2075, -60, 0, { yaw: 3.6 }), at('tooth4', 2120, 64, 0, { yaw: 5.7 }), at('tooth3', 2190, 150, 0, { yaw: 1 }), at('tooth2', 2235, -122, 0, { yaw: 2 }),
    at('tooth6', 2262, 46, 0, { yaw: 2.2 }), at('tooth5', 2330, -54, 0, { yaw: 1.4 }), at('tooth6', 2400, 58, 0, { yaw: 4.1, scale: 1.2 }), at('tooth7', 2430, -150, 0, { yaw: 0.8 }), at('tooth3', 2480, 165, 0, { yaw: 5 }),
    fixed('tooth4', 2700, [2, 0, -2300], { yaw: 0.9 }), at('tooth5', 2590, 66, 0, { yaw: 3 }), at('tooth1', 2690, 84, 0, { yaw: 0.2 }), at('tooth2', 2760, -120, 0, { yaw: 3.4 }), at('tooth6', 2790, 52, 0, { yaw: 0.7 }),
    at('tooth4', 2890, 74, 0, { yaw: 2.9 }), at('tooth3', 2910, -96, 0, { yaw: 1.9 }), fixed('gateArch', 3075, [-5, 0, -2655], { yaw: 0.04 }),
    at('tooth1', 3190, -84, 0, { yaw: 4 }), at('tooth2', 3215, 98, 0, { yaw: 0.9 }), at('tooth5', 3260, -64, 0, { yaw: 2 }),
  ],
  medals: { author: 40, gold: 46, silver: 58, bronze: 80 },
};
