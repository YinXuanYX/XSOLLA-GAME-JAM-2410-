import { Track } from '../../track.js';
import { beat } from '../beat.js';
import { registerTube } from './prefabs.js';

const LAKE_Y = -34;

const path = [
  [0, 42, 0], [0, 45, -90], [3, 42, -180], [16, 24, -276], [32, -4, -372], [32, -22, -472], [8, -27, -578], [-32, -26, -684],
  [-60, -13, -790], [-60, 6, -896], [-36, 14, -1002], [-4, 17, -1108], [20, 18, -1214], [30, 18, -1322], [20, 12, -1430], [2, 1, -1530],
  [-6, -7, -1622], [12, -9, -1714], [46, -9, -1802], [82, -7, -1886], [104, -4, -1978], [106, 6, -2070], [94, 38, -2150],
  [72, 84, -2218], [46, 122, -2288], [20, 138, -2374], [2, 124, -2466], [-6, 82, -2544], [-10, 34, -2620], [-10, -2, -2704], [2, -20, -2806],
  [18, -18, -2912], [16, 6, -3016], [4, 26, -3116], [0, 36, -3214],
];

// The tube follows the line a little above it, which is where people fly.
const TUBE = [1650, 2065], track = new Track(path);
registerTube('throat', Array.from({ length: 17 }, (_, i) => track.place(TUBE[0] + ((TUBE[1] - TUBE[0]) * i) / 16, 0, 6).clone()));
const END = track.length;

export default {
  id: 6, name: 'Cinder Maw', biome: 'ember', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'The floor is lava. Literally.',
  deathY: LAKE_Y + 2, path,
  lanterns: [
    ...beat(62, 402, 68), ...beat(472, 844, 74, { start: 'left', r: 7.5, u: 15 }), ...beat(916, 1580, 66.4, { start: 'left' }),
    ...beat(1644, 2090, 63.5, { start: 'right', u: 14 }), ...beat(2150, 2430, 60, { start: 'right' }), ...beat(2730, 3340, 67, { start: 'left', r: 8 }),
  ],
  gates: [
    { s: 230 }, { s: 450 }, { s: 690 }, { s: 930 }, { s: 1165 }, { s: 1410 }, { s: 1625 }, { s: 1860 }, { s: 2095, radius: 16 }, { s: 2310, radius: 19 }, { s: 2540, radius: 18 }, { s: 2760, radius: 16 }, { s: 2960 }, { s: 3170 },
    { s: -14, finish: true, radius: 21 },
  ],
  currents: [
    { from: 380, to: 900, radius: 36, show: 0.01, speed: 60 },
    { from: 2110, to: 2380, radius: 42, show: 0.01, speed: 88 }, { from: 2470, to: 2730, radius: 44, show: 0.01, speed: 92 },
    { from: 2735, to: 3120, radius: 36, show: 0.01, speed: 60 },
  ],
  relics: [340, 570, 820, 1280, 1740, 2220, 2850, 3070],
  hints: [
    { s: 0, text: 'Through the gate. Then the floor drops away.' }, { s: 330, text: 'Stay above the lake. It is exactly as hot as it looks.' },
    { s: 2080, text: 'Let the hot air carry you up.' }, { s: 2440, text: 'Now fall.' },
  ],
  // s, metres right of the line, how high it throws.
  geysers: [[560, 46, 52], [735, -50, 44], [900, 66, 60], [1120, -84, 50], [1475, 48, 58], [1590, -52, 46], [2150, 62, 88], [2790, -58, 62], [2905, 54, 50], [3040, -66, 70], [3180, 72, 76]],
  // s, right, up, spread, size, how many: smoke that hangs in one place.
  smoke: [[2340, -34, 4, 26, 34, 7], [2350, 36, 0, 26, 34, 7], [2420, 0, 34, 34, 40, 7], [2470, -46, -30, 30, 38, 5], [2470, 46, -26, 30, 38, 5], [1645, 0, 30, 24, 26, 4], [2080, 0, 34, 24, 28, 4]],
  props: [
    ['cinderPad', 0, 0, -1.6, { fixed: true }],
    ['forgeGate', 48, 0, -16],
    // The drop.
    ['fang2', 150, -78, -56], ['fang1', 176, 74, -58], ['organ2', 246, -76, -48], ['shelf', 282, 112, -30], ['scree1', 282, 106, -28, { fixed: true }],
    ['fang3', 338, -58, -34, { yaw: 2 }], ['rockArch1', 424, 0, -18], ['organ1', 452, 66, -22, { yaw: 1 }],
    // The Skillet, and the Fang with a way round either side.
    ['raft1', 502, -34, -16, { yaw: 1 }], ['raft2', 548, 34, -15], ['organ3', 590, -62, -16], ['raft3', 634, 32, -15, { yaw: 2 }],
    ['fang2', 700, -58, -16, { fixed: true, yaw: 1.4 }], ['fang3', 726, 62, -18, { yaw: 4 }], ['raft2', 782, 30, -20, { yaw: 3 }], ['organ2', 822, -86, -34, { yaw: 2 }], ['fang1', 838, 88, -40, { yaw: 1 }],
    // The Chain Hall.
    ...[[920, 1], [1002, 2], [1084, 1], [1166, 3], [1248, 1]].flatMap(([s, k], i) => [
      [`pillar${k}`, s, -47, -8, { fixed: true, yaw: i }], [`pillar${(k % 3) + 1}`, s, 47, -8, { fixed: true, yaw: i + 2 }],
    ]),
    ['chainSpan', 920, 0, 48], ['chainSlant', 961, 0, 34, { yaw: 0.8 }], ['chainSpan', 1084, 0, 50], ['chainSlant', 1125, 0, 40, { yaw: -0.9 }], ['chainSpan', 1248, 0, 46],
    ['chainHang', 1040, -25, 62], ['chainHang', 1200, 25, 66, { yaw: 1 }],
    ['gallows', 1040, 92, -20, { fixed: true }], ['crucible', 1040, 92, -20, { fixed: true }],
    ['cog', 1130, -88, -14, { yaw: 1.2, tilt: 0.2, fixed: true }], ['cog', 1300, 84, -26, { yaw: -1.0, tilt: 0.35, scale: 0.8, fixed: true }],
    // The Gap.
    ['aqueduct', 1400, 0, 34, { frame: true }],
    ['fang4', 1402, 196, -46, { fixed: true }], ['fang4', 1396, -200, -48, { fixed: true, yaw: 2.4 }],
    ['raft3', 1470, -30, -40, { yaw: 1 }], ['organ1', 1500, 60, -36], ['fang1', 1545, -62, -44, { yaw: 3 }],
    // The Throat.
    ['throat', null, 0, 0, { world: [0, 0, 0] }],
    // The Bellows and the dive.
    ['fang4', 2170, -84, -40, { yaw: 1 }], ['fang2', 2230, 92, -60, { yaw: 3 }], ['organ2', 2160, 66, -50, { yaw: 1 }],
    ['fang4', 2420, 84, -96, { yaw: 3.6 }], ['fang4', 2520, -86, -100, { yaw: 5, scale: 1.1 }], ['fang2', 2600, 78, -40, { yaw: 2 }],
    // The Cinder Field.
    ['rockArch2', 2796, 0, -14], ['raft1', 2830, 34, -14], ['fang1', 2850, -52, -21, { fixed: true, yaw: 2.2 }], ['organ3', 2868, 60, -22], ['raft2', 2920, -30, -22, { yaw: 1 }], ['organ1', 2946, 74, -26, { yaw: 3 }],
    ['fang3', 3000, -60, -36, { yaw: 1 }], ['pillar2', 3070, -52, -30, { fixed: true, yaw: 1 }], ['pillar3', 3070, 52, -30, { fixed: true, yaw: 2 }], ['pillar1', 3180, -58, -34, { fixed: true, yaw: 1 }], ['pillar2', 3180, 58, -34, { fixed: true, yaw: 4 }],
    ['chainSpan', 3180, 0, 46],
    // The Anvil.
    ['anvil', 9999, 0, -20, { ahead: 92 }], ['blade', 9999, 0, -20, { ahead: 98, yaw: 0.10 }], ['anvilRock', 9999, 0, -65, { ahead: 104 }], ['hammer', 9999, 96, -52, { ahead: 96, yaw: 0.7, tilt: 0.5, fixed: true }],
    ['pillar1', 9999, -118, -40, { ahead: 60, fixed: true }], ['pillar3', 9999, 122, -40, { ahead: 150, fixed: true }],
  ],
  vistas: [
    ['fang4', 300, 330, -60, 1.5], ['fang4', 620, -380, -50, 1.7], ['organ2', 900, 360, -30, 2.4], ['fang2', 1250, -340, -60, 2], ['fang4', 1700, -300, -40, 1.6],
    ['organ2', 1900, 420, -20, 2.6], ['fang4', 2350, 330, -120, 1.7], ['fang2', 2500, -330, -120, 2.2], ['fang4', 3100, 330, -60, 1.6], ['organ2', 3300, -340, -60, 2.2],
  ],
  medals: { author: 50, gold: 58, silver: 74, bronze: 105 },
};
