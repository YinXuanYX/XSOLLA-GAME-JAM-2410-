import { Track } from '../../track.js';
import { beat } from '../beat.js';
import { registerTube } from './prefabs.js';

export const LAKE_Y = -34;

const path = [
  [0, 42, 0], [0, 46, -90], [4, 42, -180], [18, 18, -276], [34, -12, -370], [32, -23, -470], [6, -24, -575], [-34, -23, -680],
  [-58, -12, -780], [-54, 4, -880], [-28, 12, -980], [4, 14, -1080], [24, 15, -1180], [28, 16, -1280], [16, 10, -1385], [0, -2, -1480],
  [-6, -9, -1570], [14, -12, -1660], [48, -12, -1745], [84, -10, -1828], [104, -8, -1920], [104, 2, -2010], [92, 36, -2086],
  [70, 82, -2150], [44, 120, -2216], [18, 134, -2300], [2, 116, -2390], [-4, 68, -2464], [-6, 16, -2540], [-4, -14, -2632], [6, -18, -2732],
  [14, -8, -2832], [8, 14, -2928], [0, 30, -3022], [0, 36, -3110],
];

// The tube follows the line a little above it, which is where people fly.
const TUBE = [1605, 2005], track = new Track(path);
registerTube('throat', Array.from({ length: 17 }, (_, i) => track.place(TUBE[0] + ((TUBE[1] - TUBE[0]) * i) / 16, 0, 6).clone()));

export default {
  id: 6, name: 'Cinder Maw', biome: 'ember', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'The floor is lava. Literally.',
  deathY: LAKE_Y + 2, lakeY: LAKE_Y, tube: TUBE,
  path,
  lanterns: [
    ...beat(62, 3260, 68),
  ],
  gates: [
    { s: 235 }, { s: 470 }, { s: 700 }, { s: 930 }, { s: 1160 }, { s: 1400 }, { s: 1590 }, { s: 1820 }, { s: 2060 }, { s: 2310 }, { s: 2560 }, { s: 2790 }, { s: 3010 },
    { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: 2070, to: 2330, radius: 40, show: 26, speed: 90 }, { from: 2430, to: 2640, radius: 44, show: 30, speed: 92 }],
  relics: [350, 610, 860, 1290, 1700, 2190, 2700, 2920],
  hints: [],
  props: [
    ['cinderPad', 0, 0, -1.6, { fixed: true }],
    ['forgeGate', 48, 0, -16],
    ['fang2', 150, -74, -52], ['fang1', 168, 66, -58], ['organ2', 236, -70, -44], ['shelf', 262, 104, -20],
    ['fang3', 330, -52, -30], ['rockArch1', 402, 0, -22, { frame: true }], ['organ1', 440, 62, -20],
    ['skerry', 486, -30, -12], ['skerry', 530, 32, -13], ['organ3', 560, -56, -14], ['skerry', 600, -30, -12],
    ['fang2', 680, -36, -14, { fixed: true }], ['fang3', 690, 48, -12], ['skerry', 752, 30, -20], ['organ2', 790, 84, -30],
    ['throat', null, 0, 0, { world: [0, 0, 0] }],
    ['aqueduct', 1360, 0, 34, { frame: true }],
    ['anvil', 9999, 0, -16, { ahead: 78 }], ['anvilRock', 9999, 0, -86, { ahead: 82 }],
  ],
  medals: { author: 50, gold: 58, silver: 74, bronze: 105 },
};
