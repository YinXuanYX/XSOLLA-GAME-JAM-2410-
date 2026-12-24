import { beat } from '../beat.js';
import './pieces.js';
import { MARBLES, PACE } from './marbles.js';
import { DOORS, FOOT, PARLOUR, PIANO, STAR, TOASTER, UP, WELL } from './plan.js';
import { ROOMS } from './rooms.js';
import { path, reaches, track } from './route.js';
import { STRINGS, lineOf } from './strings.js';
import { DRUM } from './toys.js';

// Where the line comes to each part of the house.
const L = track.length;
export const S = { stairs: reaches('z', WELL.from, 0, 700), star: reaches('z', STAR.z, 500, 1000), foot: reaches('z', FOOT, 500, 1100) };
S.hall = reaches('x', -150, S.foot, 1400); S.turn = reaches('x', DOORS.kitchen.x + 90, S.hall, 1650); S.kitchen = reaches('z', -1040, S.turn, 1900); S.arch = reaches('z', PARLOUR.max[2], S.kitchen, 2300);
S.piano = reaches('z', PIANO.front, S.arch + 300, 2800); S.tail = reaches('z', PIANO.front - PIANO.long, S.piano, 2900); S.door = reaches('z', PARLOUR.min[2], S.tail, L);

// Something with a fixed place in the house, given by where it is and not by the line.
const spot = (x, y, z, near, o) => { const s = track.project({ x, y, z }, near, 200, 200), p = track.at(s), q = track.right(s); return { s, r: (x - p.x) * q.x + (z - p.z) * q.z, u: y - p.y, ...o }; };
// A string and the lantern that hangs on it.
const string = (which, near, side) => { const plan = STRINGS[which], at = lineOf(plan).at(plan.along, track.at(0).clone()), { s, r, u } = spot(at.x, at.y - plan.drop, at.z, near); return { s, ...plan, lantern: { s, side, r: side === 'left' ? -r : r, u } }; };
export const strings = [string(0, 409, 'right'), string(1, S.kitchen + 30, 'left'), string(2, S.tail + 40, 'right')];
const hung = strings.map((s) => s.lantern);

// Soap bubbles hang in the well of the stairs. They weave from side to side on the way down, the first right in front of
// you. Each one you fly through throws you on.
const bubble = (r, i) => ({ kind: 'bubble', dive: true, s: S.star + 72 + i * 64, r, radius: 9, kick: 12, lift: 0 });

// One note for each place on the strings of the piano, bass to treble the way you fly.
const strike = (i) => spot(PIANO.x + 2, PIANO.strings, PIANO.front - 66 - i * 30, S.piano + 60 + i * 30, { kind: 'strings', note: i, radius: 21, column: 13, kick: 21, lift: 15 });

export default {
  id: 13, name: 'Small Wonder', biome: 'home', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'Two centimetres tall. Race the marbles.', deathY: -60, sight: 420,
  path,
  lanterns: [
    // The last one hangs low and points down the well.
    ...beat(62, S.star - 40, 69.4).map((l, i, all) => (i === all.length - 1 ? { ...l, u: 7 } : l)),
    ...beat(S.hall + 52, S.turn - 14, (S.turn - S.hall - 74) / 5, { start: 'right', r: 6, u: 13 }),
    ...beat(S.turn + 46, S.arch + 10, 64, { start: 'left', r: 6, u: 14 }),
    ...beat(S.arch + 70, S.piano - 10, 60, { start: 'right', r: 5, u: 14 }),
    ...beat(S.piano + 50, L - 20, 66, { start: 'left', r: 6, u: 12 }),
    ...hung,
  ].sort((a, b) => a.s - b.s),
  strings,
  // Where a string runs beside the line there is a second ring on it.
  gates: [
    { s: 225 }, { s: 432, r: -8, u: -3, radius: 18 }, { s: S.stairs - 14, u: -5, radius: 20 }, { s: S.star + 34, radius: 21 }, { s: S.hall - 4, radius: 18 }, { s: S.hall + 215 }, { s: S.kitchen + 6, radius: 18 },
    { s: S.kitchen + 210, also: [{ r: -35, u: -2, radius: 14 }] }, { s: S.arch - 4, radius: 18 }, { s: S.arch + 190, r: 8, u: -8, radius: 16 }, { s: S.piano - 40, radius: 16 }, { s: S.tail + 14, r: 3, u: 2, radius: 16 },
    { s: S.door + 4, radius: 18, also: [{ r: 24, u: 9, radius: 15 }] }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: S.star + 6, to: S.hall + 14, radius: 90, show: 30, faint: 0.22, speed: 88, drawn: true, hold: 2.2, carry: true }],
  relics: [330, 560, 1265, 1440, 1840, 2190, 2700, 2960],
  rides: [
    ...MARBLES.map((which) => ({ kind: 'marble', which, from: 0, to: L, speed: 0, every: 1000, seconds: 2.4, floor: 16 })),
    { kind: 'plane', from: 30, to: 545, r: 17, u: 20, speed: 98, every: 6.5, phase: 5.2 },
    { kind: 'plane', from: S.arch - 30, to: S.piano - 40, r: 14, u: 26, speed: 96, every: 7, phase: 2.4 },
  ],
  pads: [
    spot(DRUM.x, UP + DRUM.h, DRUM.z, 230, { kind: 'drum', radius: 20, column: 11, kick: 18, lift: 40 }),
    spot(TOASTER.x, TOASTER.y + 12, TOASTER.z, S.kitchen + 230, { kind: 'toaster', radius: 13, column: 44, kick: 22, lift: 20, beat: { every: 4.4, on: 1.5, phase: 0.6 } }),
    ...[0, 1, 2, 3, 4].map(strike),
    ...[0, 9, 12, 2, -9].map(bubble),
  ],
  hints: [
    { s: 0, text: 'Four marbles roll at the pace of the <b>medals</b>. Beat the gold one.' }, { s: 250, text: 'This lantern hangs on a <b>string</b>. Hook it, <b>hold on</b> and ride.' },
    { s: S.star - 90, text: 'Let go at the star. The draught takes you down, steer through the <b>bubbles</b>.' }, { s: S.piano - 150, text: 'In under the lid. The <b>strings</b> throw you, and every one is a note.' },
  ],
  props: Object.keys(ROOMS).map((name) => [`hs_${name}`, 0, 0, 0, { world: [0, 0, 0] }]),
  // Out on the lawn beside the bird table, which stands where a podium usually does.
  podium: { ahead: 62, r: -95 },
  medals: PACE,
};
