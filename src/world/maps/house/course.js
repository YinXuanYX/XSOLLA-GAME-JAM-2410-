import { beat } from '../beat.js';
import './pieces.js';
import { DOORS, FOOT, PARLOUR, PIANO, WELL } from './plan.js';
import { ROOMS } from './rooms.js';
import { path, reaches, track } from './route.js';

// Where the line comes to each part of the house.
const L = track.length;
export const S = { stairs: reaches('z', WELL.from, 0, 700), foot: reaches('z', FOOT, 500, 1100) };
S.hall = reaches('x', -110, S.foot, 1400); S.turn = reaches('x', DOORS.kitchen.x + 90, S.hall, 1650); S.kitchen = reaches('z', -1040, S.turn, 1900); S.arch = reaches('z', PARLOUR.max[2], S.kitchen, 2300);
S.piano = reaches('z', PIANO.front, S.arch + 300, 2800); S.tail = reaches('z', PIANO.front - PIANO.long, S.piano, 2900); S.door = reaches('z', PARLOUR.min[2], S.tail, L);

export default {
  id: 11, name: 'Small Wonder', biome: 'home', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'Two centimetres tall. Race the marble.', deathY: -60, sight: 420,
  path,
  lanterns: [
    ...beat(62, S.stairs - 24, 69.4),
    ...beat(S.foot + 74, S.turn - 20, 62, { start: 'right', r: 6, u: 13 }),
    ...beat(S.turn + 46, S.arch + 10, 64, { start: 'left', r: 6, u: 14 }),
    ...beat(S.arch + 70, S.piano - 10, 60, { start: 'right', r: 5, u: 14 }),
    ...beat(S.piano + 50, L - 20, 66, { start: 'left', r: 6, u: 12 }),
  ],
  gates: [
    { s: 225 }, { s: 432 }, { s: S.stairs - 14, radius: 20 }, { s: S.foot - 16, radius: 19 }, { s: S.hall + 20 }, { s: S.hall + 215 }, { s: S.kitchen + 6, radius: 18 }, { s: S.kitchen + 210 }, { s: S.arch - 4, radius: 18 },
    { s: S.arch + 190 }, { s: S.piano - 40, radius: 16 }, { s: S.tail + 14, radius: 16 }, { s: S.door + 4, radius: 20 }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: S.stairs + 8, to: S.foot - 6, radius: 46, show: 13, speed: 88 }],
  hints: [],
  props: Object.keys(ROOMS).map((name) => [`hs_${name}`, 0, 0, 0, { world: [0, 0, 0] }]),
  medals: { author: 44, gold: 50, silver: 64, bronze: 92 },
};
