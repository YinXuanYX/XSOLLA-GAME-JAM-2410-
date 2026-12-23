import { Track } from '../../track.js';
import { beat } from '../beat.js';
import { SKYLIGHTS, registerTube } from './prefabs.js';

const LAKE_Y = -34;

const path = [
  [0, 42, 0], [0, 45, -90], [3, 42, -180], [16, 24, -276], [32, 1, -372], [32, -13, -472], [8, -18, -578], [-32, -17, -684],
  [-60, -6, -790], [-56, 8, -896], [-28, 14, -1000], [8, 17, -1096], [28, 18, -1186], [31, 17, -1262], [25, 14, -1342], [-20, 9, -1408],
  [-92, 4, -1452], [-156, 0, -1510], [-178, -3, -1592], [-156, -6, -1674], [-98, -4, -1732], [-28, 0, -1768], [36, 1, -1804], [82, 3, -1868],
  [98, 6, -1950], [92, 32, -2036], [74, 76, -2106], [48, 116, -2176], [22, 134, -2260], [4, 122, -2350], [-4, 82, -2428], [-6, 36, -2504],
  [-4, 6, -2584], [4, -7, -2676], [14, -6, -2766], [10, 6, -2850], [2, 26, -2938], [0, 36, -3020],
];

// The tube follows the line a little above it, which is where people fly.
const TUBE = [1968, 2262], track = new Track(path);
const pour = (at, r, dir, width) => { const s = TUBE[0] + (TUBE[1] - TUBE[0]) * at, out = track.right(s).clone().multiplyScalar(dir); return { at: track.place(s, r, 30).toArray(), dir: [out.x, 0, out.z], width, thick: 1.3, speed: 1.2 }; };
registerTube('throat', Array.from({ length: 14 }, (_, i) => track.place(TUBE[0] + ((TUBE[1] - TUBE[0]) * i) / 13, 0, 6).clone()), [pour(SKYLIGHTS[0].at, -20, 1, 7), pour(SKYLIGHTS[2].at, -19, 1, 6)]);

// The mountain breathes. Every vent blows on the same beat, and the breath runs down the course about
// as fast as a good racer flies, so whoever catches one is in step for the next. Late in the race it
// erupts: the breath comes twice as fast and `late` vents break open right on the line.
const BREATH = 4.4, ERUPTS = 39;
const vent = (s, r, { on = 1.8, late = false, ...o } = {}) => ({
  s, r, u: -46, column: 92, radius: 11, kick: 32, lift: 24, late, ...o,
  beat: { every: BREATH, on: late ? 0 : on, phase: -s / 78, then: { from: ERUPTS, every: BREATH / 2, on: 1.4, phase: -s / 78 } },
});

export default {
  id: 6, name: 'Cinder Maw', biome: 'ember', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'The mountain breathes. Ride it.',
  turn: { at: ERUPTS, title: 'The mountain erupts', line: 'Every vent blows twice as fast' },
  deathY: LAKE_Y + 2, tube: TUBE, path,
  lanterns: [
    ...beat(62, 368, 61.2), ...beat(432, 846, 59, { start: 'left', r: 7.5, u: 15 }), ...beat(912, 1908, 66.4, { start: 'left' }),
    ...beat(1972, 2230, 64, { start: 'left', u: 14 }), ...beat(2290, 2570, 56, { start: 'right' }), ...beat(2836, 3340, 66, { start: 'right', r: 8 }),
  ],
  gates: [
    { s: 230, r: 3, radius: 19 }, { s: 450, r: 3, radius: 19 }, { s: 690 }, { s: 930 }, { s: 1140 }, { s: 1346, radius: 17 }, { s: 1464, r: 20, u: -10, radius: 26, also: [{ r: 62, u: 60, radius: 30 }] }, { s: 1605, r: -8, radius: 18, also: [{ r: 199, u: 18, radius: 30 }] }, { s: 1948, r: -8, u: -5, radius: 22 }, { s: 2225, radius: 18 }, { s: 2470, radius: 19 }, { s: 2660, radius: 22 }, { s: 2880, radius: 20 }, { s: 3110, r: -6, u: 3, radius: 20 },
    { s: -14, finish: true, radius: 21 },
  ],
  currents: [
    { from: 300, to: 900, radius: 36, show: 0, speed: 60 },
    { from: 2268, to: 2530, radius: 42, show: 0, speed: 88 }, { from: 2620, to: 2850, radius: 44, show: 0, speed: 92 },
    { from: 2850, to: 3200, radius: 36, show: 0, speed: 60 },
  ],
  relics: [340, 570, 820, 1240, 1690, 2110, 2390, 2940, 3180],
  skim: { y: LAKE_Y, high: 12 },
  pads: [
    vent(575, 15), vent(748, -15),
    vent(1376, 15, { lift: 68, kick: 20, radius: 11 }),
    vent(2310, 0, { lift: 26, kick: 14, radius: 15, on: 1.15 }),
    vent(2925, 15), vent(3030, -15), vent(3135, 15), vent(3252, 14),
    vent(2868, 6, { late: true }), vent(2978, -6, { late: true }), vent(3085, 6, { late: true }), vent(3196, -6, { late: true }),
  ],
  // Two buckets half a turn apart, slower than you, so there is always one ahead to catch.
  rides: [0, 4.4].map((phase) => ({ from: 890, to: 1270, r: 4, u: 31, speed: 52, every: BREATH * 2, phase })),
  hints: [
    { s: 0, text: 'The vents blow on a steady beat. Be over one <b>as it blows</b>.' }, { s: 330, text: 'Fly <b>low and fast</b> over the lava to fill Flow. Do not touch it.' },
    { s: 840, text: 'Hook the ore bucket.' }, { s: 1270, text: 'Catch the vent past the falls and go <b>over</b> the ridge.' }, { s: 2200, text: 'Let the hot air carry you up.' },
  ],
  podium: { ahead: 78, u: -19.55 },
  // s, right, up, spread, size, how many: smoke that hangs in one place.
  smoke: [[2480, -34, 4, 26, 34, 7], [2490, 36, 0, 26, 34, 7], [2570, 0, 34, 34, 40, 7], [2620, -46, -30, 30, 38, 5], [2620, 46, -26, 30, 38, 5], [1964, 0, 30, 24, 26, 4], [2270, 0, 34, 24, 28, 4]],
  props: [
    ['cinderPad', 0, 0, -1.6, { fixed: true }],
    ['forgeGate', 48, 0, -16],
    // The drop.
    ['fang2', 150, -78, -56], ['fang1', 176, 74, -58], ['organ2', 246, -76, -48], ['gauntlet', null, 0, 0, { world: [104, -16, -352], yaw: -1.95, tilt: 0.06, scale: 1.75, fixed: true }], ['shelf', 214, 122, -40, { scale: 0.8 }], ['scree1', 282, 106, -28, { fixed: true }],
    ['fang3', 338, -58, -34, { yaw: 2 }], ['rockArch1', 424, 0, -15], ['organ1', 452, 74, -20, { yaw: 1, scale: 1.4 }], ['fang1', 520, -104, -34, { tilt: 1.22, yaw: 0.5, scale: 1.3, fixed: true }],
    // The Skillet, and the Fang with a way round either side.
    ['raft1', 506, -34, -9, { yaw: 1 }], ['raft2', 540, 46, -8], ['organ3', 590, -62, -12], 
    ['ribcage', 694, 2, -14, { fixed: true }], ['fang2', 712, -112, -26, { fixed: true, yaw: 1.4, scale: 1.25 }], ['fang3', 660, 96, -22, { yaw: 4 }], ['raft2', 786, 34, -14, { yaw: 3 }], ['organ2', 822, -86, -30, { yaw: 2 }], ['fang1', 838, 88, -36, { yaw: 1 }],
    // The Chain Hall.
    ...[[916, 1, 4], [998, 2, 1], [1080, 4, 1], [1162, 1, 4]].flatMap(([s, left, right], i) => [
      [`pillar${left}`, s, -47, -8, { fixed: true, yaw: (i % 2) * Math.PI }], [`pillar${right}`, s, 47, -8, { fixed: true, yaw: ((i + 1) % 2) * Math.PI }],
    ]),
    // Slung from pier to pier, some straight across and some corner to corner.
    ['chainSpan', 916, 0, 58, { fixed: true }], ['chainSlant', 957, 0, 47, { yaw: 0.72, scale: 1.35, fixed: true }], ['chainSpan', 1080, 0, 58, { fixed: true }], ['chainSlant', 1121, 0, 47, { yaw: -0.72, scale: 1.35, fixed: true }], ['chainSpan', 1162, 0, 56, { fixed: true }],
    ['chainHang', 998, 35.5, 44, { fixed: true }], ['chainHang', 1080, -35.5, 44, { fixed: true, yaw: 1 }],
    ['ruin1', 960, 34, -48, { yaw: 0.5 }], ['ruin2', 1122, -30, -49, { yaw: 2.1 }], ['ruin1', 1206, 36, -50, { yaw: 2.6 }],
    ['gallows', 1036, 92, -20, { fixed: true }], ['crucible', 1036, 92, -20, { fixed: true }],
    ['cog', 1130, -88, -14, { yaw: 1.2, tilt: 0.2, fixed: true }], ['cog', 1240, 84, -26, { yaw: -1.0, tilt: 0.35, scale: 0.8, fixed: true }],
    // The Gap, the vent behind it, and the ridge you go over or round.
    ['aqueduct', 1326, 0, 36, { frame: true }],
    ['fang4', 1326, 196, -46, { fixed: true }], ['fang4', 1322, -200, -48, { fixed: true, yaw: 2.4 }],
    ['cinderRidge', null, 0, 0, { world: [4, 33, -1546], fixed: true }],
    // Towers and broken columns along it, with a gap between two fires where the blast carries you over.
    ...[['fang3', -84, 14, -1552, 1], ['organ3', -64, -6, -1512, 2], ['organ1', 58, -24, -1518, 0], ['fang1', 84, -6, -1556, 2.6], ['organ3', 104, 16, -1530, 4], ['fang2', 138, -30, -1548, 1.2], ['fang3', -118, -14, -1536, 3]].map(([name, x, y, z, yaw]) => [name, null, 0, 0, { world: [x, y, z], yaw, fixed: true }]),
    ['beacon', null, 0, 0, { world: [-20, 32.5, -1530], fixed: true }], ['beacon', null, 0, 0, { world: [26, 32.5, -1534], fixed: true }],
    // Something to hook on the far side, for whoever came over the top.
    ['pillar2', null, 0, 0, { world: [-46, -18, -1690], yaw: 0.5, fixed: true }], ['fang1', null, 0, 0, { world: [104, -36, -1700], yaw: 1, fixed: true }],
    ['organ1', 1450, -66, -40], ['organ2', 1590, -80, -34, { yaw: 1 }], ['helm', null, 0, 0, { world: [-216, -36, -1820], yaw: 0.22, tilt: 0.09, scale: 1.4, fixed: true }],
    // The Throat.
    ['throat', null, 0, 0, { world: [0, 0, 0] }],
    // The Bellows and the dive.
    ['fang4', 2310, -94, -44, { yaw: 1 }], ['furnace1', null, 0, 0, { world: [-14, 148, -2150], fixed: true }], ['furnace2', null, 0, 0, { world: [150, 110, -2196], tilt: -0.16, fixed: true }], ['furnace1', null, 0, 0, { world: [-88, 104, -2262], yaw: 2, scale: 0.8, tilt: 0.05, fixed: true }],
    ['fang4', 2570, 88, -96, { yaw: 3.6 }], ['fang4', 2670, -90, -96, { yaw: 5, scale: 1.1 }], ['fang2', 2740, 84, -40, { yaw: 2 }],
    // The Cinder Field.
    ['fang1', 2900, -62, -24, { fixed: true, yaw: 2.2, scale: 0.75 }], ['fang2', 3040, 118, -30, { tilt: -1.18, yaw: 0.3, scale: 1.1, fixed: true }], ['organ3', 2970, 60, -22], ['raft2', 2972, -36, -20, { yaw: 1 }], ['organ1', 3050, 74, -26, { yaw: 3 }],
    ['fang3', 3070, -82, -28, { yaw: 1, scale: 1.7 }], ['pillar2', 3160, -56, -28, { fixed: true, yaw: Math.PI / 2 }], ['pillar3', 3160, 56, -28, { fixed: true }], ['pillar1', 3256, -62, -18, { fixed: true }], ['pillar4', 3256, 62, -18, { fixed: true }],
    ['ruin2', 3098, 34, -34, { yaw: 0.4 }], ['ruin1', 3208, -40, -44, { yaw: 1.1 }],
    ['greatChain', 2996, 0, 0, { fixed: true }],
    ['chainSpan', 3256, 0, 48, { scale: 1.3, fixed: true }],
    // The Anvil.
    ['anvil', 9999, 0, -20, { ahead: 92, fixed: true }], ['blade', 9999, 14, -18.6, { ahead: 109, yaw: 0.05, pitch: 0.28, fixed: true }], ['anvilRock', 9999, 0, -65, { ahead: 104 }], ['hammer', 9999, 96, -52, { ahead: 96, yaw: 0.7, tilt: 0.5, fixed: true }],
    ['pillar1', 9999, -118, -40, { ahead: 60, fixed: true }], ['pillar3', 9999, 122, -40, { ahead: 150, fixed: true }],
  ],
  // Too far to reach: x, y, z, scale. Decor draws them as one mesh.
  distant: [
    ['fang4', 345, -30, -300, 1.5], ['fang4', -390, -70, -560, 1.7], ['fang2', 330, -60, -800, 2.3], ['fang2', -360, -70, -1080, 2], ['fang4', 380, -50, -1330, 1.6],
    ['fang4', -400, -60, -1660, 1.8], ['fang2', 350, -80, -1900, 2.4], ['fang4', 420, -80, -2300, 1.7], ['fang2', -330, -80, -2280, 2.2], ['fang4', 350, -60, -2760, 1.6], ['fang2', -340, -70, -2960, 2.4],
  ],
  medals: { author: 50, gold: 58, silver: 74, bronze: 105 },
};
