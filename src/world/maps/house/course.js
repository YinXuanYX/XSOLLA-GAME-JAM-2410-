import { beat } from '../beat.js';
import './pieces.js';
import { MARBLES } from './marbles.js';
import { DOORS, FOOT, GROUND, PARLOUR, PERCH, PIANO, STAR, TOASTER, UP, WELL } from './plan.js';
import { ROOMS } from './rooms.js';
import { path, reaches, track } from './route.js';
import { lineOf } from './rules.js';
import { DRUM } from './toys.js';

// Where the line comes to each part of the house.
const L = track.length;
export const S = { stairs: reaches('z', WELL.from, 0, 700), foot: reaches('z', FOOT, 500, 1100) };
S.hall = reaches('x', -110, S.foot, 1400); S.turn = reaches('x', DOORS.kitchen.x + 90, S.hall, 1650); S.kitchen = reaches('z', -1040, S.turn, 1900); S.arch = reaches('z', PARLOUR.max[2], S.kitchen, 2300);
S.piano = reaches('z', PIANO.front, S.arch + 300, 2800); S.tail = reaches('z', PIANO.front - PIANO.long, S.piano, 2900); S.door = reaches('z', PARLOUR.min[2], S.tail, L);

// Something with a fixed place in the house, given by where it is and not by the line.
const spot = (x, y, z, near, o) => { const s = track.project({ x, y, z }, near, 200, 200), p = track.at(s), q = track.right(s); return { s, r: (x - p.x) * q.x + (z - p.z) * q.z, u: y - p.y, ...o }; };
// A string and the lantern that hangs on it.
const string = (near, side, from, to, o) => { const at = lineOf({ from, to, ...o }).at(o.along, track.at(0).clone()), { s, r, u } = spot(at.x, at.y - o.drop, at.z, near); return { s, from, to, ...o, lantern: { s, side, r: side === 'left' ? -r : r, u } }; };
export const strings = [
  // Fairy lights from the bridge of the castle to the star that hangs over the stairs, tea towels across the kitchen, and
  // lights again from the lid of the piano out to the roof of the bird table.
  string(409, 'right', [10, UP + 137, -276], [STAR.x, STAR.y, STAR.z], { sag: 9, along: 72, drop: 5, kind: 'lights' }),
  string(S.kitchen + 30, 'left', [-596, 176, -1046], [-598, 158, -1452], { sag: 12, along: 26, drop: 46, kind: 'towels' }),
  string(S.tail + 40, 'right', [-857, 163, -1796], [PERCH.x, GROUND + 172, PERCH.z], { sag: 8, along: 158, drop: 10, kind: 'lights' }),
];
const hung = strings.map((s) => s.lantern);

// One note for each place on the strings of the piano, bass to treble the way you fly.
const strike = (i) => spot(PIANO.x + 2, PIANO.strings, PIANO.front - 66 - i * 30, S.piano + 60 + i * 30, { kind: 'strings', note: i, radius: 21, column: 13, kick: 21, lift: 15 });

export default {
  id: 11, name: 'Small Wonder', biome: 'home', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'Two centimetres tall. Race the marbles.', deathY: -60, sight: 420,
  path,
  lanterns: [
    ...beat(62, S.stairs - 24, 69.4),
    ...beat(S.foot + 74, S.turn - 20, 62, { start: 'right', r: 6, u: 13 }),
    ...beat(S.turn + 46, S.arch + 10, 64, { start: 'left', r: 6, u: 14 }),
    ...beat(S.arch + 70, S.piano - 10, 60, { start: 'right', r: 5, u: 14 }),
    ...beat(S.piano + 50, L - 20, 66, { start: 'left', r: 6, u: 12 }),
    ...hung,
  ].sort((a, b) => a.s - b.s),
  strings,
  // Where a string runs beside the line there is a second ring on it.
  gates: [
    { s: 225 }, { s: 432, r: -8, u: -3, radius: 18 }, { s: S.stairs - 14, u: -5, radius: 20 }, { s: S.foot - 16, u: 5, radius: 19 }, { s: S.hall + 20, r: 10, radius: 15 }, { s: S.hall + 215 }, { s: S.kitchen + 6, radius: 18 },
    { s: S.kitchen + 210, also: [{ r: -35, u: -2, radius: 14 }] }, { s: S.arch - 4, radius: 18 }, { s: S.arch + 190, r: 10, u: -3, radius: 15 }, { s: S.piano - 40, radius: 16 }, { s: S.tail + 14, r: 3, u: 2, radius: 16 },
    { s: S.door + 4, radius: 18, also: [{ r: 24, u: 9, radius: 15 }] }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: S.stairs + 8, to: S.foot - 6, radius: 74, show: 0, speed: 88 }],
  relics: [330, 560, 1190, 1440, 1840, 2190, 2700, 2960],
  rides: [
    ...MARBLES.map((which) => ({ kind: 'marble', which, from: 0, to: L, speed: 0, every: 1000, seconds: 2.4, floor: 16 })),
    { kind: 'plane', from: 30, to: 545, r: 17, u: 20, speed: 98, every: 6.5, phase: 5.2 },
    { kind: 'plane', from: S.arch - 30, to: S.piano - 40, r: 14, u: 26, speed: 96, every: 7, phase: 2.4 },
  ],
  pads: [
    spot(DRUM.x, UP + DRUM.h, DRUM.z, 230, { kind: 'drum', radius: 20, column: 11, kick: 18, lift: 40 }),
    spot(TOASTER.x, TOASTER.y + 12, TOASTER.z, S.kitchen + 230, { kind: 'toaster', radius: 13, column: 44, kick: 22, lift: 20, beat: { every: 4.4, on: 1.5, phase: 0.6 } }),
    ...[0, 1, 2, 3, 4].map(strike),
  ],
  hints: [
    { s: 0, text: 'Four marbles roll at the pace of the <b>medals</b>. Beat the gold one.' }, { s: 250, text: 'This lantern hangs on a <b>string</b>. Hook it, <b>hold on</b> and ride.' },
    { s: S.stairs - 60, text: 'Let go. The draught takes you down.' }, { s: S.piano - 150, text: 'In under the lid. The <b>strings</b> throw you, and every one is a note.' },
  ],
  props: Object.keys(ROOMS).map((name) => [`hs_${name}`, 0, 0, 0, { world: [0, 0, 0] }]),
  medals: { author: 44, gold: 50, silver: 64, bronze: 92 },
};
