// Authored courses. `path` is the racing line. Everything else is placed by distance along it:
// s metres along, r metres right, u metres up. The bot in tools/pilot.mjs flies every one.

import { MAPS } from './maps/courses.js';
import { beat } from './maps/beat.js';

const firstLight = {
  id: 1, name: 'First Light', biome: 'dawn', endless: false, relics: [330, 610, 990, 1450, 1730],
  tagline: 'Learn the rhythm. Red, blue, release.',
  path: [
    [0, 3, 0], [0, 10, -95], [20, 14, -190], [62, 10, -290], [98, 14, -395], [92, 26, -500], [52, 30, -605],
    [0, 28, -705], [-44, 44, -800], [-66, 74, -895], [-62, 96, -985], [-40, 92, -1070], [-16, 50, -1150], [8, 0, -1232],
    [34, -12, -1320], [74, -6, -1412], [62, 0, -1512], [12, 2, -1602], [-30, 10, -1700], [-28, 26, -1808],
    [0, 40, -1910], [20, 50, -2010], [20, 54, -2110],
  ],
  lanterns: [
    ...beat(62, 500, 73), ...beat(575, 960, 70), { s: 1030, side: 'left', u: 13 },
    ...beat(1345, 1860, 71, { start: 'left', u: 13 }), ...beat(1935, 2150, 70, { start: 'right' }),
  ],
  gates: [
    { s: 235 }, { s: 470 }, { s: 700 }, { s: 905 }, { s: 1090, radius: 17 }, { s: 1365, radius: 16 }, { s: 1590 }, { s: 1800 }, { s: 1995 },
    { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: 1100, to: 1335, radius: 30, speed: 90 }],
  hints: [
    { s: 0, text: 'Aim at the <b class="l">red lantern</b>. Hold <kbd>LMB</kbd> to fly to it.', touch: 'Drag anywhere to look at the <b class="l">red lantern</b>. Hold <kbd>LMB</kbd> to fly to it.' },
    { s: 48, text: 'Let go near it, then hold <kbd>RMB</kbd> on the <b class="r">blue</b> one.' },
    { s: 190, text: 'Matching colours is a <b>Sync</b>. Syncs, motes and rings fill your Flow.' },
    { s: 420, text: 'Flow earns <b>Burst</b>. Press <kbd>Space</kbd> to launch where you look.' },
    { s: 1040, text: 'Let go. Ride the wind down.' },
  ],
  props: [
    ['plateau', 0, 0, -4.4],
    ['archway', 27, 0, -6.6, { scale: 0.92 }], ['columnBroken', 6, -13, -5.6], ['column', 14, 14.5, -5.4], ['columnStump', -10, 12, -5.4], ['wall2', -7, -14.5, -5.2, { yaw: 1.2 }],
    ['island1', 95, -62, -26], ['island4', 118, 50, -30, { yaw: 2 }], ['stack2', 158, -44, 2], ['island3', 205, 96, -34, { yaw: 1 }], ['island6', 178, 34, -26],
    ['column', 208, 88, -30, { scale: 1.1 }], ['columnBroken', 214, 100, -29.5], ['archwayRuin', 224, 92, -30, { yaw: 0.6 }],
    ['island2', 270, -56, -20, { yaw: 4 }], ['stack1', 305, 38, 4], ['island5', 345, -78, -36, { yaw: 2 }], ['obelisk', 345, -78, -34],
    ['arch1', 398, 0, -20, { scale: 1.12 }], ['island4', 440, -66, -14, { yaw: 1 }], ['stack3', 452, 48, 12],
    ['arch3', 522, 2, -20, { scale: 1.08, tilt: 0.04 }], ['island1', 560, 70, -30, { yaw: 3 }], ['island6', 590, -36, -24],
    ['greatArch', 655, 0, -30], ['island7', 690, 118, -52, { yaw: 1 }], ['rotunda', 690, 118, -46, { scale: 1.15 }], ['island5', 735, -84, -48],
    ['stack4', 770, 48, 22, { scale: 1.3 }], ['stack2', 822, -50, 14, { scale: 1.5 }],
    ['island7', 905, -86, -26, { yaw: 2.2, waterfall: 1 }], ['island3', 930, 74, -20, { yaw: 5, waterfall: 1 }], ['island2', 985, -48, -18, { waterfall: 1 }],
    ['archway', 1045, 0, -22, { scale: 1.25 }], ['island5', 1048, 0, -29, { scale: 0.95, yaw: 0.5, waterfall: 1 }],
    ['stack4', 1135, 58, 40, { scale: 1.7 }], ['stack3', 1160, -54, 44, { scale: 1.7 }], ['stack1', 1215, 50, 38, { scale: 1.8 }], ['stack2', 1245, -46, 34, { scale: 1.6 }],
    ['arch2', 1318, 0, -16, { scale: 1.05 }],
    ['stack1', 1395, 40, 30, { scale: 1.2 }], ['stack3', 1432, -34, 24, { scale: 1.1 }], ['stack2', 1476, 38, 34, { scale: 1.2 }], ['island6', 1505, -48, -12],
    ['stack4', 1530, -38, 28], ['stack1', 1566, 34, 20, { scale: 1.1 }], ['arch1', 1622, 0, -22], ['stack2', 1668, -40, 30, { scale: 1.2 }], ['stack3', 1700, 44, 22],
    ['island2', 1740, 72, -40, { yaw: 1 }], ['island1', 1775, -84, -34, { yaw: 2 }], ['colossus', 1880, -58, -62, { yaw: 0.5, scale: 1.35 }],
    ['island3', 1850, 92, -40, { yaw: 2 }], ['archwayRuin', 1852, 88, -36, { yaw: 1.2, scale: 1.2 }], ['island4', 1955, 58, -26],
    ['greatArch', 2040, 0, -38, { scale: 0.92 }], ['obelisk', 2082, -34, -20], ['obelisk', 2082, 34, -20],
    ['island7', 9999, 0, -34, { yaw: 0.2, scale: 1.15, ahead: 84 }], ['rotunda', 9999, 0, -32, { scale: 1.35, ahead: 88 }], ['obelisk', 9999, -30, -36, { ahead: 40 }], ['obelisk', 9999, 30, -36, { ahead: 40 }],
    ['island4', 2110, -58, -28], ['island4', 2110, 60, -30, { yaw: 2 }],
  ],
  vistas: [['island7', 620, -420, -40, 2.4], ['island3', 900, 460, -20, 3], ['island7', 1500, 380, -60, 2.6], ['island5', 1500, -420, -30, 3.2], ['island7', 2500, -260, 10, 3], ['island3', 2650, 330, 0, 3.4], ['stack4', 300, -330, 60, 3.4], ['stack2', 1100, -360, 90, 3.6], ['stack3', 2000, 420, 70, 3.8]],
};

// Winds round a tower, always turning left, so the stone stays on one side all the way up.
const helix = (cx, cz, radius, y0, y1, turns, steps) => Array.from({ length: steps + 1 }, (_, i) => {
  const t = i / steps, a = -turns * Math.PI * 2 * t;
  return [cx + Math.cos(a) * radius, y0 + (y1 - y0) * t, cz + Math.sin(a) * radius];
});

// The whole course runs along -Z: straight in, two laps of the tower, straight out.
const SPIRE = [-84, -540];
const stormcrown = {
  id: 2, name: 'Stormcrown', biome: 'storm', endless: false, slot: '2b', sight: 330, relics: [340, 640, 1000, 1390, 2060, 2320, 2530],
  tagline: 'Twice round the tower. Then fall off it.',
  path: [
    [0, 3, 0], [0, 9, -90], [3, 10, -180], [4, 11, -280], [2, 14, -380], [0, 18, -470], [0, 21, -505],
    ...helix(...SPIRE, 84, 24, 178, 2, 24),
    [0, 186, -600], [2, 176, -656], [4, 128, -712], [5, 62, -766], [4, 10, -828], [0, -8, -908], [-10, -4, -1000],
    [-26, 4, -1100], [-32, 12, -1200], [-22, 20, -1300], [-6, 28, -1400], [0, 34, -1500], [0, 38, -1600],
  ],
  lanterns: [
    ...beat(62, 500, 72), ...beat(566, 1560, 62, { start: 'right', inward: true, r: 9, u: 17 }), { s: 1622, side: 'left', u: 12 },
    ...beat(1950, 2660, 71, { start: 'right' }),
  ],
  gates: [
    { s: 235 }, { s: 450 }, { s: 700, radius: 19 }, { s: 900, radius: 19 }, { s: 1100, radius: 19 }, { s: 1300, radius: 19 }, { s: 1500, radius: 19 }, { s: 1690, radius: 24 }, { s: 1960, radius: 18 },
    { s: 2180 }, { s: 2400 }, { s: 2600 }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: 1660, to: 1935, radius: 75, show: 34, speed: 95 }],
  signs: [
    { s: 262, u: 33, turn: -90, mount: 'brackets', height: 13, ahead: -15, view: 140 },
    { s: 505, r: 14, u: 34, ahead: 132, view: 330, shape: 'bend', mount: 'posts', height: 27, rock: true, scale: 1.8, lit: 720 },
    { s: 770, r: 3, u: 37, mount: 'gantry', scale: 1.45 }, { s: 1010, r: 3, u: 37, mount: 'gantry', scale: 1.45 },
    { s: 1255, r: 3, u: 37, mount: 'gantry', scale: 1.45 }, { s: 1490, r: 3, u: 37, mount: 'gantry', scale: 1.45 },
    { s: 1700, u: 44, turn: -90, mount: 'sling', height: 22, view: 130, scale: 1.4 },
    { s: 2010, u: 40, turn: -90, mount: 'brackets', height: 15, ahead: -17, view: 140, lean: 22 },
    { s: 2225, u: 37, turn: -90, mount: 'brackets', height: 14, ahead: -17, view: 140 },
    { s: 2450, u: 35, turn: -90, mount: 'brackets', height: 14, ahead: -17, view: 140 },
    { s: 9999, u: 48, turn: -90, mount: 'portal', height: 60, ahead: 40, view: 200, scale: 1.3, lit: 700 },
  ],
  hints: [{ s: 380, text: 'Swing left. Two laps, always climbing.' }, { s: 1560, text: 'Drop.' }],
  props: [
    ['basaltPad', 0, 0, -4.6], ['basalt1', 46, -30, -32], ['basalt1', 46, 30, -34], ['basalt3', 112, -46, -26], ['basalt3', 112, 46, -28], ['basalt2', 178, -42, -20], ['basalt2', 178, 42, -22],
    ['archStorm', 262, 0, -24], ['basalt4', 335, 60, -26], ['basalt2', 350, -52, -26], ['basalt3', 420, 54, -26],
    ['spire', null, SPIRE[0], -10, { world: [SPIRE[0], -10, SPIRE[1]] }],
    ['basalt4', 1850, 96, -62, { scale: 1.6 }], ['basalt4', 1850, -96, -50, { scale: 1.6 }], ['basalt3', 1915, -74, -18, { scale: 1.4 }], ['basalt3', 1915, 74, -24, { scale: 1.4 }],
    ['archStorm', 2010, 0, -22, { scale: 1.05 }], ['basalt2', 2050, -42, -10], ['basalt3', 2060, 46, -12], ['basalt4', 2130, -76, -16], ['airship', 2150, 78, 14, { yaw: 0.1 }],
    ['archStorm', 2225, 0, -26, { scale: 1.1 }], ['basalt3', 2290, -48, -12], ['basalt2', 2300, 44, -10], ['basalt4', 2370, 56, -18], ['basalt1', 2380, -54, -14],
    ['archStorm', 2450, 0, -28, { scale: 1.1 }], ['basalt3', 2520, 50, -14], ['basalt3', 2520, -50, -14], ['basalt2', 2610, 46, -14], ['basalt2', 2610, -46, -16],
    ['basaltPad', 9999, 0, -30, { scale: 2, ahead: 74 }], ['rotunda', 9999, 0, -30, { scale: 1.2, ahead: 74 }],
  ],
  vistas: [['basalt4', 300, 420, 0, 4], ['basalt3', 500, -640, 10, 5], ['basalt3', 2000, -520, 10, 5], ['basalt4', 2300, 460, 0, 5], ['basalt2', 2700, 420, 10, 6], ['basalt4', 3100, -420, 20, 5]],
};

const moonwake = {
  id: 3, name: 'Moonwake', biome: 'night', endless: false, relics: [310, 850, 1080, 1480, 1700, 2290, 2500],
  tagline: 'Thread the crystal dark. Chase the whale.',
  path: [
    [0, 3, 0], [0, 10, -95], [-24, 16, -190], [-20, 12, -290], [24, 6, -380], [70, 8, -470], [86, 18, -565], [60, 26, -655], [16, 22, -745],
    [-6, 10, -840], [10, -4, -935], [52, -8, -1030], [100, -4, -1125], [128, 4, -1225], [120, 14, -1330], [78, 24, -1425], [30, 40, -1510],
    [0, 66, -1590], [-14, 96, -1665], [-6, 118, -1750], [20, 112, -1840], [48, 78, -1920], [66, 36, -2000], [64, 14, -2090], [30, 14, -2190],
    [-8, 22, -2285], [-20, 32, -2385], [0, 42, -2480], [10, 46, -2580],
  ],
  lanterns: [
    ...beat(62, 350, 71), ...beat(420, 760, 60, { r: 9, u: 11 }), ...beat(830, 1360, 72, { start: 'left', each: { sway: 7 } }),
    ...beat(1430, 1790, 62), { s: 1862, side: 'left', u: 11 }, ...beat(2150, 2620, 68, { start: 'right' }),
  ],
  gates: [
    { s: 235 }, { s: 415, radius: 15 }, { s: 740, radius: 15 }, { s: 960 }, { s: 1185 }, { s: 1395 }, { s: 1625 }, { s: 1800 }, { s: 1925, radius: 17 },
    { s: 2185, radius: 16 }, { s: 2390 }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: 1935, to: 2140, radius: 30, speed: 92 }],
  hints: [{ s: 380, text: 'Tight turns. Tap, release, tap.' }, { s: 800, text: 'These lanterns drift. Lead them.' }, { s: 1395, text: 'Black briars kill. Everything else is safe.' }],
  props: [
    ['plateau', 0, 0, -4.4], ['crystal2', 12, -14, -4.8], ['crystal1', 20, 15, -4.8], ['archway', 30, 0, -6.6, { scale: 0.92 }],
    ['island1', 100, 58, -28], ['island4', 130, -46, -24], ['crystal3', 130, -46, -22], ['stack2', 170, 42, 6], ['island2', 225, -62, -22], ['stack3', 262, 46, 14], ['island6', 300, -40, -20], ['crystal2', 300, -40, -19], ['stack1', 345, 38, 6],
    ['tunnel1', 392, 0, 0, { tunnel: [400, 738] }],
    ['crystal1', 470, 17, -14, { tilt: 0.5 }], ['crystal2', 520, -18, -13, { tilt: -0.5 }], ['crystal1', 575, 19, -12, { tilt: 0.6 }], ['crystal3', 640, -21, -13, { tilt: -0.6 }], ['crystal1', 700, 18, -14, { tilt: 0.5 }],
    ['island5', 800, 74, -34], ['stack4', 850, -52, 10], ['island3', 930, -92, -36], ['stack2', 1010, 48, 8], ['island1', 1090, 90, -40], ['stack3', 1160, -50, 8], ['island4', 1240, 62, -30], ['crystal3', 1240, 62, -28], ['stack1', 1310, -44, 14],
    ['arch3', 1395, 0, -22, { scale: 1.1 }], ['thorns2', 1530, -17, 2], ['stack4', 1540, 46, 40, { scale: 1.5 }], ['thorns2', 1566, 16, 10], ['stack2', 1600, -44, 40, { scale: 1.6 }], ['thorns1', 1738, -16, -4], ['stack3', 1720, 46, 50, { scale: 1.7 }],
    ['island2', 1800, -58, -20], ['island5', 1850, 4, -32, { scale: 0.9 }], ['archway', 1848, 0, -25, { scale: 1.25 }],
    ['stack4', 1945, 52, 40, { scale: 1.7 }], ['stack1', 1975, -50, 36, { scale: 1.8 }], ['stack2', 2060, 48, 30, { scale: 1.6 }],
    ['arch2', 2150, 0, -20, { scale: 1.02 }], ['stack3', 2240, 40, 22], ['thorns2', 2312, 17, -2], ['island4', 2325, -52, -24], ['crystal2', 2325, -52, -22], ['thorns1', 2362, -17, 5], ['thorns2', 2535, 17, 0], ['arch1', 2430, 0, -22, { scale: 1.05 }], ['stack1', 2490, -38, 20], ['island1', 2530, 72, -34],
    ['island7', 9999, 0, -34, { scale: 1.15, ahead: 84 }], ['rotunda', 9999, 0, -32, { scale: 1.35, ahead: 88 }], ['crystal3', 9999, -34, -34, { ahead: 52, scale: 1.4 }], ['crystal3', 9999, 34, -34, { ahead: 52, scale: 1.4 }], ['obelisk', 2600, -32, -20], ['obelisk', 2600, 32, -20],
  ],
  vistas: [['island7', 500, -480, -40, 2.6], ['island3', 1000, 520, -30, 3.4], ['stack4', 1500, -380, 80, 4], ['island7', 2100, 460, -30, 3], ['island5', 2700, -360, 0, 3.4], ['stack2', 2900, 320, 120, 4.6], ['island7', 3100, 60, 30, 3.4]],
  whale: { from: 820, to: 1420, r: -64, u: -14 },
};

export const COURSES = {
  ...Object.fromEntries(MAPS.map((map) => [map.id, map])),
  1: { ...firstLight, medals: { author: 40, gold: 46, silver: 58, bronze: 80 } },
  2: { ...stormcrown, medals: { author: 46, gold: 53, silver: 67, bronze: 95 } },
  3: { ...moonwake, medals: { author: 50, gold: 58, silver: 74, bronze: 105 } },
  4: {
    id: 4, slot: '4c', name: 'Stormchase', biome: 'dawn', endless: true, tagline: 'Every map, no end, and a storm behind you.',
    medals: { author: 20000, gold: 10000, silver: 5000, bronze: 2500 },
  },
};
// The solo menu.
export const COURSE_LIST = [1, 2, 3, 4, ...MAPS.map((map) => map.id)].map((id) => COURSES[id]);
export const RACE_LIST = [...MAPS.map((map) => map.id), 1, 2, 3].map((id) => COURSES[id]);
