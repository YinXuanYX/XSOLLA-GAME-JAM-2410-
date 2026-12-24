import { beat } from '../beat.js';
import { BELLS, BRIDGE, HUT, LOG, OAK, SPRINKLER, STOOLS, WATER, landAt } from './garden/plan.js';
import { GARDEN } from './garden/solids.js';
import { mouth } from './garden/things.js';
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
S.piano = reaches('z', PIANO.front, S.arch + 300, 2800); S.tail = reaches('z', PIANO.front - PIANO.long, S.piano, 2900); S.door = reaches('z', PARLOUR.min[2], S.tail, S.tail + 400);
// And to each part of the garden.
S.grass = reaches('z', -2470, S.door, S.door + 600); S.log = reaches('x', LOG.from[0], S.grass + 700, S.grass + 1200); S.root = reaches('x', LOG.to[0], S.log, S.log + 500);
S.oak = reaches('z', OAK.z, S.root, S.root + 480); S.half = S.oak + Math.round(Math.hypot(Math.PI * OAK.orbit, 58)); S.crown = S.half + Math.round(Math.hypot(1.5 * Math.PI * OAK.orbit, 266));
S.hut = reaches('x', HUT.x, S.crown, S.crown + 600); S.drop = reaches('x', -1080, S.hut, S.hut + 400); S.water = reaches('z', -4330, S.drop, S.drop + 1100); S.bridge = reaches('x', BRIDGE.x, S.water + 350, S.water + 900); S.border = reaches('x', -700, S.bridge, S.bridge + 600);

// Something with a fixed place in the house, given by where it is and not by the line.
const spot = (x, y, z, near, o) => { const s = track.project({ x, y, z }, near, 200, 200), p = track.at(s), q = track.right(s); return { s, r: (x - p.x) * q.x + (z - p.z) * q.z, u: y - p.y, ...o }; };
// A string and the lantern that hangs on it.
const string = (which, near, side) => { const plan = STRINGS[which], at = lineOf(plan).at(plan.along, track.at(0).clone()), { s, r, u } = spot(at.x, at.y - plan.drop, at.z, near); return { s, ...plan, lantern: { s, side, r: side === 'left' ? -r : r, u } }; };
export const strings = [string(0, 409, 'right'), string(1, S.kitchen + 30, 'left'), string(2, S.tail + 40, 'right'), string(3, S.hut + 150, 'right')];
const hung = strings.map((s) => s.lantern);

// Soap bubbles hang in the well of the stairs. They weave from side to side on the way down, the first right in front of
// you. Each one you fly through throws you on.
const bubble = (r, i) => ({ kind: 'bubble', dive: true, s: S.star + 72 + i * 64, r, radius: 9, kick: 12, lift: 0 });

// The seeds of a sycamore spin down with you from the crown to the water.
const seed = (r, i) => ({ kind: 'seed', dive: true, s: S.drop + 90 + i * 84, r, radius: 9.5, kick: 12, lift: 0 });

// One note for each place on the strings of the piano, bass to treble the way you fly.
const strike = (i) => spot(PIANO.x + 2, PIANO.strings, PIANO.front - 66 - i * 30, S.piano + 60 + i * 30, { kind: 'strings', note: i, radius: 21, column: 13, kick: 21, lift: 15 });

export default {
  id: 13, slot: '13b', name: 'Small Wonder', biome: 'home', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'Two centimetres tall. Race the marbles.', deathY: -160, fall: 110, sight: 420, lastCall: 45000,
  path,
  lanterns: [
    // The last one hangs low and points down the well.
    ...beat(62, S.star - 40, 69.4).map((l, i, all) => (i === all.length - 1 ? { ...l, u: 7 } : l)),
    ...beat(S.hall + 52, S.turn - 14, (S.turn - S.hall - 66) / 4, { start: 'right', r: 6, u: 13 }),
    ...beat(S.turn + 46, S.arch + 10, 64, { start: 'left', r: 6, u: 14 }),
    ...beat(S.arch + 70, S.piano - 10, 60, { start: 'right', r: 5, u: 14 }),
    ...beat(S.piano + 50, S.oak - 66, 66, { start: 'left', r: 6, u: 12 }),
    // Round the oak: the first half on one rope, then up into the crown hand over hand. The circle is wider than a hook
    // usually flies, so this rope is longer. It reaches you from the last lantern on, and wherever you stand at the foot.
    { s: S.oak, to: S.half, swing: { center: [OAK.x, 101, OAK.z], turn: 1, radius: OAK.orbit, end: OAK.orbit, speed: 84, fast: 90, body: OAK.girth, reach: 215, lamp: OAK.girth + 16 } },
    ...beat(S.half + 62, S.crown + 10, 62, { start: 'left', inward: true, r: 8, u: 15 }),
    ...beat(S.crown + 76, S.hut - 40, 64, { start: 'left', r: 6, u: 12 }), { s: S.hut + 52, side: 'left', r: 5, u: 12 }, { s: strings[3].s + 4, side: 'right', r: 7, u: 11 },
    // Low over the pond, so that there is time to skim it.
    ...beat(S.water + 60, S.bridge - 40, 74, { start: 'left', r: 7, u: 14 }), ...beat(S.bridge + 40, L - 20, 66, { start: 'left', r: 7, u: 13 }),
    ...hung,
  ].sort((a, b) => a.s - b.s),
  strings,
  // Where a string runs beside the line there is a second ring on it.
  gates: [
    { s: 225 }, { s: 432, r: -8, u: -3, radius: 18 }, { s: S.stairs - 14, u: -5, radius: 20 }, { s: S.star + 34, u: 15, radius: 21 }, { s: S.hall - 4, radius: 18 }, { s: S.hall + 215 }, { s: S.kitchen + 6, radius: 18 },
    { s: S.kitchen + 210, also: [{ r: -35, u: -2, radius: 14 }] }, { s: S.arch - 4, radius: 18 }, { s: S.arch + 190, r: 8, u: -8, radius: 16 }, { s: S.piano - 40, radius: 16 }, { s: S.tail + 14, r: 3, u: 2, radius: 16 },
    { s: S.door + 4, radius: 18, also: [{ r: 35, u: 23, radius: 15 }] }, { s: S.grass + 20, radius: 19 }, { s: S.grass + 420, radius: 18 }, { s: S.log - 16, radius: 19 }, { s: S.root + 40, radius: 19 },
    { s: S.oak - 26, radius: 19 }, { s: S.half + 26, radius: 20 }, { s: S.half + 390, radius: 19 }, { s: S.crown + 20, radius: 19 }, { s: S.hut - 44, radius: 18 }, { s: S.drop + 26, r: -14, u: -13, radius: 22, also: [{ r: 12, u: 27, radius: 17 }] }, { s: S.water + 20, radius: 21, also: [{ r: 29, u: 22, radius: 17 }] },
    { s: S.water + 270, radius: 17 }, { s: S.bridge - 6, radius: 18 }, { s: S.border - 10, radius: 18 }, { s: S.border + 300, radius: 18 }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: S.star + 6, to: S.hall + 14, radius: 140, show: 30, faint: 0.22, speed: 88, drawn: true, hold: 2.2, carry: true },
    { from: S.drop, to: S.water + 10, radius: 62, show: 30, faint: 0.10, speed: 92, drawn: true, hold: 2.2, carry: true }],
  // The oak hides the way round it, so from the log to its crown a tape the colour of the signs shows it.
  ribbon: { spans: [[S.root + 40, S.crown + 60]], ink: [0.020, 0.016, 0.012], band: [1.15, 0.66, 0.05] },
  // Low and fast over the pond.
  skim: { y: WATER, high: 17 },
  relics: [330, 560, 1305, 1480, 1880, 2230, 2740, 3010, ...[S.grass + 230, S.log - 130, S.root + 130, S.half + 210, S.half + 560, S.hut + 100, S.water + 170, S.bridge + 110, S.border + 200].map(Math.round)],
  rides: [
    ...MARBLES.map((which) => ({ kind: 'marble', which, from: 0, to: L, speed: 0, every: 1000, seconds: 2.4, floor: 16 })),
    { kind: 'plane', from: 30, to: 545, r: 17, u: 20, speed: 98, every: 6.5, phase: 5.2 },
    { kind: 'plane', from: S.arch - 30, to: S.piano - 40, r: 14, u: 26, speed: 96, every: 7, phase: 2.4 },
    { kind: 'bee', from: S.grass, to: S.log - 90, r: -15, u: 15, speed: 95, every: 6.5, phase: 1.1 },
    { kind: 'dragonfly', from: S.water + 40, to: S.border - 60, r: 13, u: 14, speed: 98, every: 6, phase: 3.2 },
  ],
  pads: [
    spot(DRUM.x, UP + DRUM.h, DRUM.z, 230, { kind: 'drum', radius: 20, column: 11, kick: 18, lift: 40 }),
    spot(TOASTER.x, TOASTER.y + 12, TOASTER.z, S.kitchen + 230, { kind: 'toaster', radius: 13, column: 44, kick: 22, lift: 20, beat: { every: 4.4, on: 1.5, phase: 0.6 } }),
    ...[0, 1, 2, 3, 4].map(strike),
    ...[0, 9, 12, 2, -9].map(bubble),
    ...STOOLS.map(([x, z, high, r], i) => spot(x, landAt(x, z) + high - 2, z, S.grass + 250 + i * 170, { kind: 'stool', radius: r, column: 15, kick: 14, lift: 36 })),
    ...[0, 10, -6, -13, 2, 12].map(seed),
    spot(SPRINKLER.x, landAt(SPRINKLER.x, SPRINKLER.z) + 14, SPRINKLER.z, S.border - 70, { kind: 'sprinkler', radius: 17, column: 58, kick: 22, lift: 18, beat: SPRINKLER.beat }),
    ...BELLS.map((_, i) => { const [x, y, z] = mouth(i); return spot(x, y, z, S.border + 90 + i * 62, { kind: 'bell', note: i, radius: 13, kick: 13, lift: 4 }); }),
  ],
  hints: [
    { s: 0, text: 'Four marbles roll at the pace of the <b>medals</b>. Beat the gold one.' }, { s: 250, text: 'This lantern hangs on a <b>string</b>. Hook it, <b>hold on</b> and ride.' },
    { s: S.star - 90, text: 'Let go at the star. The draught takes you down, steer through the <b>bubbles</b>.' }, { s: S.piano - 150, text: 'In under the lid. The <b>strings</b> throw you, and every one is a note.' },
    { s: S.grass - 40, text: 'Bounce on the <b>toadstools</b>, or hook a <b>bumblebee</b>.' }, { s: S.oak - 130, text: 'Hook the lantern on the <b>oak</b> with either hand and <b>hold on</b>. Let go at the <b>white</b> lights.' },
    { s: S.hut + 30, text: 'A <b>bird</b> carries this lantern. Hook it, <b>hold on</b> and it takes you down to the pond.' }, { s: S.water - 90, text: 'Stay <b>low</b> over the pond. Come down on it and you <b>skip</b> like a flat stone.' }, { s: S.border - 40, text: 'Fly through the <b>bells</b>.' },
  ],
  props: [...Object.keys(ROOMS).map((name) => `hs_${name}`), ...GARDEN].map((name) => [name, 0, 0, 0, { world: [0, 0, 0] }]),
  // On the picnic blanket, among the birches.
  podium: { ahead: 118, r: 14 },
  medals: PACE,
};
