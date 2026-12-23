import { PROPS } from './pieces.js';
import { path } from './route.js';
import { SLAP } from './slap.js';

// Lanterns at the given gaps, red and blue in turn from the first to the last.
const RUNS = [
  [62, 68, 14, { r: 10, u: 14 }],    // the grove and the village
  [1008, 62, 7, { r: 8, u: 16 }],    // up the cake
  [1442, 0, 1, { r: 2, u: 7 }],      // the last one hangs low and close, so that nobody is flung wide of the falls
  [1744, 66, 5, { r: 9, u: 13 }],    // the court
  [2070, 60, 3, { r: 8, u: 17 }],    // over the King's shoulder
  [2262, 68, 9, { r: 9, u: 13 }],    // down behind him and over the springs
  [2872, 66, 8, { r: 9, u: 14 }],    // home
];
const lanterns = RUNS.flatMap(([from, gap, count, o]) => Array.from({ length: count }, (_, i) => ({ s: from + i * gap, ...o }))).map((l, i) => ({ ...l, side: i % 2 ? 'right' : 'left' }));

const donut = (s, r, u, o) => ({ kind: 'donut', s, r, u, radius: 6.5, kick: 19, lift: 5, ...o });
const mallow = (s, r, u, o) => ({ kind: 'mallow', s, r, u, radius: 8, kick: 14, lift: 26, ...o });
const fizz = (s, r, u, phase) => ({ kind: 'fizz', s, r, u, radius: 10, column: 58, kick: 26, lift: 22, beat: { every: 5, on: 2.6, phase } });

export default {
  id: 10, name: 'Frosting Falls', biome: 'candy', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'Mind the King\'s hand.',
  path, lanterns,
  // Each ring stands just past a lantern, so whoever starts again from it has the next one a good hook's length ahead.
  gates: [
    { s: 275 }, { s: 480 }, { s: 684 }, { s: 888 }, { s: 1080, radius: 17 }, { s: 1266, radius: 17 }, { s: 1452, radius: 18 }, { s: 1754, radius: 22 }, { s: 1950, radius: 20 },
    { s: 2274, radius: 24 }, { s: 2478, radius: 16 }, { s: 2682, radius: 16 }, { s: 2882, radius: 16 }, { s: 3080, radius: 16 }, { s: 3212, radius: 16 }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: 1492, to: 1706, radius: 40, show: 17, speed: 92 }],
  relics: [360, 760, 1170, 1840, 2380, 2570, 2960, 3150],
  slaps: [SLAP],
  rides: [
    { kind: 'sleigh', from: 240, to: 660, r: -9, u: 24, speed: 92, every: 4.8, phase: 1.4 },
    { kind: 'dragon', from: 2420, to: 2800, r: 9, u: 23, speed: 92, every: 4.4, phase: 0.6 },
    { kind: 'express', from: 2890, to: 3340, r: -10, u: 22, speed: 92, every: 5.1, phase: 2.2 },
  ],
  pads: [
    donut(306, 13, -2), donut(348, 22, 1), donut(392, 18, 4), mallow(560, -17, -14), mallow(780, 18, -14), donut(960, -15, 0, { lift: 9 }),
    mallow(1100, 17, -14, { lift: 32 }), mallow(1226, -17, -14, { lift: 32 }),
    // The high road over the King's hand.
    mallow(1900, -20, -17, { lift: 34 }), donut(1990, -14, 26, { lift: 8 }), donut(2040, -12, 34, { lift: 8 }),
    fizz(2452, 15, -46, 0), fizz(2530, -15, -44, 3.4), fizz(2610, 15, -44, 1.7), fizz(2702, -15, -44, 0.6),
    donut(3010, 15, -1), donut(3104, -15, 0), donut(3180, 15, 1),
  ],
  hints: [
    { s: 0, text: 'Everything here is sweet. <b>Any of it</b> can be hooked.' }, { s: 440, text: 'Gold hooks <b>ride</b>. Catch the sleigh and it slings you ahead.' }, { s: 1290, text: 'Over the edge. <b>Let go</b> and ride the falls.' },
    { s: 1720, text: 'King Crumble <b>slaps twice</b>: his palm comes low, the back of his hand comes high.' }, { s: 1930, text: 'Watch the hand <b>glow</b>, then go: <b>over</b> the palm, <b>under</b> the backhand.' }, { s: 2400, text: 'Soda blows on a beat. Ride it up.' },
  ],
  props: PROPS,
  medals: { author: 46, gold: 53, silver: 67, bronze: 99 },
};
