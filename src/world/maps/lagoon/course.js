import { beat } from '../beat.js';
import { SHOALS } from './bay.js';
import { MOUNTAIN_PARTS } from './karst.js';
import './kit.js';
import { SUMMIT } from './ruins.js';
import { LAP_LONG, LAP_START, locate, path, track } from './route.js';

// Everything stands in the water, so heights here are metres above the sea, not above the line.
const at = (name, s, r, y = 0, o = {}) => [name, s, r, y - track.at(s).y, o];
// Props with a fixed place on the map.
const fixed = (name, s, world = [0, 0, 0], o = {}) => [name, s, 0, 0, { world, frame: false, fixed: true, ...o }];

// Blowholes stand in the sea, whatever height the line has there.
const jet = (s, r, o) => ({ s, r, u: -(track.at(s).y + 7), ...o });
const jetAt = (x, z, o) => { const { s, r } = locate(x, z); return jet(s, r, o); };
const lapAt = (a) => LAP_START + (a / (Math.PI * 2)) * LAP_LONG;

export default {
  id: 7, name: 'Azure Teeth', biome: 'tide', endless: false, race: true, whale: false, birds: 3, mist: false,
  tagline: 'Stone teeth, green water, no brakes.', deathY: 1.7, sight: 430,
  path,
  lanterns: [
    ...beat(62, 200, 69, { start: 'right', r: 9 }), ...beat(264, 456, 64, { start: 'left', u: 18.5, r: 7 }), ...beat(520, 850, 66, { start: 'left', r: 4.5, u: 17 }), ...beat(916, 1102, 62, { start: 'left', u: 12, r: 6 }), { s: 1164, side: 'left', r: 5, u: 17 }, { s: 1226, side: 'right', r: 1, u: 19 },
    ...beat(1284, 1524, 60, { start: 'left', inward: true, r: 9, u: 17 }), { s: 1584, side: 'right', r: 2, u: 15 }, { s: 1645, side: 'left', r: 3, u: 13 },
    { s: 1704, side: 'right', r: 5, u: 12 },
    ...beat(1990, 2122, 66, { start: 'left', r: 5 }), ...beat(2186, 2842, 65.6, { start: 'right', u: 18.5, r: 6 }), ...beat(2904, 3294, 65, { start: 'left', r: 7, u: 13 }),
  ],
  gates: [
    { s: 235 }, { s: 450 }, { s: 655, radius: 15 }, { s: 880 }, { s: 1120 }, { s: 1330, radius: 23 }, { s: 1520, radius: 21 }, { s: 1690, radius: 19 },
    { s: 1985, radius: 15 }, { s: 2230 }, { s: 2480 }, { s: 2730 }, { s: 2960 }, { s: 3175 }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: 1735, to: 1935, radius: 36, speed: 92 }],
  relics: [340, 560, 790, 1010, 1440, 2110, 2600, 2850],
  // The water is your engine. Fly low to fill Flow, ride the blowholes, or catch something that is already moving.
  skim: { y: 0, high: 9 }, podium: { ahead: 60, u: 5.8 },
  pads: [
    // Three jets round the pillar in the pool. Each stops short of the line, so it lifts whoever has dropped
    // below and never throws a climber out over the wall.
    ...[[0.95, 0, 18], [2.35, 2.2, 32], [3.85, 0.4, 48]].map(([a, phase, column]) => jet(lapAt(a), -13, { kick: 18, lift: 28, column, radius: 9, beat: { every: 4.4, on: 1.7, phase } })),
    // The low road. One swell runs down it, so if the first jet is blowing the next two will be when you get there.
    jetAt(-49, -1990, { kick: 22, lift: 34, column: 13, radius: 11, beat: { every: 3.6, on: 2.0, phase: 1.2 } }),
    jetAt(-32, -2204, { kick: 22, lift: 5, column: 14, radius: 17, beat: { every: 3.6, on: 2.4, phase: 2.35 } }),
    jetAt(-31, -2289, { kick: 20, lift: 27, column: 13, radius: 15, beat: { every: 3.6, on: 2.5, phase: 1.5 } }),
    // One either side before the last arch.
    jet(3028, -19, { kick: 18, lift: 25, column: 22, radius: 8, beat: { every: 3.6, on: 1.6 } }), jet(3028, 19, { kick: 18, lift: 25, column: 22, radius: 8, beat: { every: 3.6, on: 1.6, phase: 1.8 } }),
  ],
  rides: [
    { kind: 'kite', from: 245, to: 452, r: -32, u: 20, speed: 66, every: 9, phase: 5.6 },
    { kind: 'pod', from: 2452, to: 2590, r: 35, u: -1.4, speed: 52, every: 12.5, phase: 5 },
    { kind: 'pod', from: 2570, to: 2830, r: -99, u: -1.2, speed: 44, every: 6.5, phase: 2 },
  ],
  hints: [
    { s: 0, text: 'Skim the water to fill Flow. Do not fall in.' }, { s: 215, text: 'The kite <b>pulls</b>. Hook it and it slings you ahead.' },
    { s: 1230, text: 'Round the pillar and <b>up</b> the wall.' }, { s: 1980, text: 'Blowholes throw you up. Be over one <b>as it blows</b>.' },
  ],
  props: [
    fixed('startRock', 0), fixed('startCourt', 0, [0, 18.6, 0]), fixed('galleon', 1985, [18, 11.5, -1592], { yaw: 0.10 }), fixed('temple', 3318, [0, 2.6, -2962]), fixed('throne', 3325, [0, 0, SUMMIT.z]), fixed('summit', 3325, [0, SUMMIT.y, SUMMIT.z]), ...Array.from({ length: MOUNTAIN_PARTS }, (_, i) => fixed(`mountain${i}`, i < 4 ? 880 + i * 62 : lapAt(((i - 3.5) / 8) * Math.PI * 2))),
    ...SHOALS.map((box, i) => fixed(`shoal${i}`, [330, 690, 980, 1400, 2040, 2350, 2620, 3120, 3300][i])),

    // The fishing village, both sides of the line, porches toward the water between.
    ...[[0, 206, -43, 1.45], [1, 224, -56, 1.9], [2, 250, -45, 1.2], [1, 276, -60, 0.6], [0, 298, -44, 1.7], [2, 326, -58, 2.0], [1, 344, -42, 1.4], [0, 376, -54, 1.1],
      [2, 236, 49, -1.4], [0, 266, 43, -1.7], [1, 288, 57, -1.1], [2, 316, 46, -1.5], [0, 342, 59, -2.0], [1, 370, 47, -1.4], [0, 400, 52, -1.8], [1, 418, -52, 1.5]].map(([k, s, r, yaw], i) => at(`hut${k}`, s, r, 0, { yaw, fixed: true, scale: 1 + 0.14 * Math.sin(i * 2.3) })),
    ...[[215, -35, 0], [236, -36, 0.06], [257, -36, -0.04], [306, -35, 0.05], [327, -35, 0], [357, -36, 0.1], [252, 36, 0], [273, 35, 0.06], [302, 37, -0.1], [323, 37, 0], [355, 38, 0.1], [384, 40, 0]].map(([s, r, yaw]) => at('jetty', s, r, 0, { yaw, fixed: true })),
    ...[[0, 198, 33, 0.4], [1, 262, 29, 2.6], [0, 288, -47, 1.0], [1, 312, 28, -0.5], [0, 340, 30, 0.2], [1, 372, -43, 2.9], [0, 408, 34, 1.3], [1, 226, -45, 0.2], [0, 438, 32, 0.7]].map(([k, s, r, yaw]) => at(`sampan${k}`, s, r, 0, { yaw, fixed: true })),
    at('junk', 300, 92, 0, { yaw: 0.5, fixed: true }), at('junk', 445, -78, 0, { yaw: -0.7, fixed: true, scale: 0.9 }), at('junk', 172, -66, 0, { yaw: 2.4, fixed: true, scale: 0.95 }),

    at('tooth2', 70, 84, 0, { yaw: 1.1 }), at('tooth1', 96, -66, 0, { yaw: 2.2 }), at('tooth3', 170, -150, 0, { yaw: 0.4 }), at('tooth4', 205, 98, 0, { yaw: 3 }),
    at('tooth5', 250, -104), at('tooth7', 330, 165, 0, { yaw: 1.2 }), at('tooth2', 395, -128, 0, { yaw: 4, scale: 1.1 }), at('tooth6', 455, 62, 0, { yaw: 1 }),
    at('tooth4', 505, -62, 0, { yaw: 0.6 }), at('tooth1', 520, 56, 0, { yaw: 5, scale: 1.15 }), at('tooth3', 560, 170, 0, { yaw: 2.6 }),
    at('bridge', 510, -5, 47, { fixed: true }), fixed('needle', 655, [-36, 0, -650], { yaw: 0.06 }), at('tooth4', 640, 118, 0, { yaw: 2.4 }), at('tooth2', 660, -132, 0, { yaw: 5.2 }),
    at('tooth1', 745, -52, 0, { yaw: 1.5 }), at('tooth5', 770, 58, 0, { yaw: 2 }), at('tooth4', 815, 74, 0, { yaw: 4.4, scale: 1.1 }), at('tooth2', 830, -88, 0, { yaw: 0.4 }),

    at('tooth3', 1840, -112, 0, { yaw: 3.3 }), at('tooth7', 1870, 105, 0, { yaw: 1.7, scale: 1.1 }), at('tooth4', 1985, -58, 0, { yaw: 1.2, scale: 1.05 }), at('tooth2', 1985, 62, 0, { yaw: 2.9 }),
    at('tooth1', 2075, -60, 0, { yaw: 3.6 }), at('tooth4', 2125, 66, 0, { yaw: 5.7 }), at('tooth3', 2180, 150, 0, { yaw: 1 }), at('tooth2', 2215, -118, 0, { yaw: 2 }),
    // Flags line the last straight.
    ...[3190, 3222, 3254, 3286].flatMap((s, i) => [at('banner', s, -30 - i, 0, { yaw: 0.25, fixed: true }), at('banner', s, 30 + i, 0, { yaw: Math.PI - 0.25, fixed: true })]),
    // The floating market.
    ...[[2262, -31, 0.4], [2300, 31, 1.6], [2334, -33, 2.4], [2372, 30, 0.9], [2432, 32, 2.0], [2476, -33, 0.2]].map(([s, r, yaw], i) => at(`market${i % 3}`, s, r, 0, { yaw, fixed: true, scale: 1.12 })),
    // Lift nets stand along the reef, and a few boats that came for the race.
    ...[[2220, 40, -1.4], [2540, -40, 1.9], [2748, -34, 1.3], [2838, 50, -1.7]].map(([s, r, yaw], i) => at('liftnet', s, r, 0, { yaw, fixed: true, scale: 1.15 + 0.2 * Math.sin(i * 2.1) })),
    ...[[0, 2318, -44, 0.6], [1, 2620, 56, 2.1], [0, 2770, -46, 1.2], [1, 3140, 34, 0.4], [1, 3190, -52, 1.1]].map(([k, s, r, yaw]) => at(`sampan${k}`, s, r, 0, { yaw, fixed: true })),
    at('junk', 2300, 96, 0, { yaw: 2.2, fixed: true }), at('junk', 3172, 72, 0, { yaw: -0.4, fixed: true }), at('junk', 3258, -88, 0, { yaw: 0.9, fixed: true, scale: 0.95 }),
    at('tooth6', 2262, -46, 0, { yaw: 2.2 }), at('tooth5', 2330, 72, 0, { yaw: 1.4 }), at('tooth3', 2390, 150, 0, { yaw: 4.4 }), at('tooth2', 2440, -135, 0, { yaw: 3.4 }),
    at('tooth4', 2510, 62, 0, { yaw: 0.9 }), fixed('tooth6', 2540, [-86, 0, -2126], { yaw: 0.4, scale: 1.05 }), fixed('tooth6', 2800, [-72, 0, -2404], { yaw: 2.6, scale: 1.1 }), fixed('ridge', 2680, [-34, 0, -2262], { yaw: 0.10 }), at('tooth7', 2640, 112, 0, { yaw: 0.8 }), at('tooth6', 2715, 52, 0, { yaw: 4.1, scale: 1.2 }),
    at('tooth5', 2800, 62, 0, { yaw: 3 }), at('tooth1', 2855, 74, 0, { yaw: 0.2 }), at('tooth3', 2935, 128, 0, { yaw: 2.2 }), at('tooth2', 2890, -138, 0, { yaw: 5 }),
    at('tooth6', 2965, -44, 0, { yaw: 0.7 }), at('tooth4', 2990, 66, 0, { yaw: 2.9 }), at('tooth3', 3045, -112, 0, { yaw: 1.9 }), fixed('gateArch', 3100, [-5, 0, -2658], { yaw: 0.04 }),
    at('tooth1', 3215, -84, 0, { yaw: 4 }), at('tooth2', 3240, 98, 0, { yaw: 0.9 }), at('tooth5', 3280, -70, 0, { yaw: 2 }),
  ],
  medals: { author: 40, gold: 46, silver: 58, bronze: 80 },
};
