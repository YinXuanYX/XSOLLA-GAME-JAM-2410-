import { beat } from '../beat.js';
import { LAND } from './kit.js';
import { chunkMiddle } from './land.js';
import { FINISH_AT, MESA, gorge, path, track, wash } from './route.js';
import { PAD_Y } from './stone.js';

// Props with a fixed place on the map. `s` only says which stretch of the race they belong to.
const fixed = (name, s, world = [0, 0, 0], o = {}) => [name, s, 0, 0, { world, frame: false, fixed: true, ...o }];
const raceAt = (x, y, z) => track.project({ x, y, z }, y > 60 ? 600 : 2500, 2500, 2500);
const stretch = ({ name, sheet, i }) => { const p = (sheet === 'gorge' ? gorge : wash).at(chunkMiddle(sheet, i)); return fixed(name, Math.max(0, raceAt(p.x, sheet === 'gorge' ? 24 : 90, p.z))); };
// Something that spans the gorge, square to it, `a` metres along the river.
const across = (name, a, y = 0, o = {}) => { const p = gorge.at(a); return fixed(name, raceAt(p.x, 24, p.z), [p.x, y, p.z], { yaw: gorge.yaw(a), ...o }); };
// Something stuck between the walls of the slot, `a` metres along it.
const wedged = (name, a, r, y) => { const p = wash.at(a), q = wash.right(a); return fixed(name, raceAt(p.x, 90, p.z), [p.x + q.x * r, y, p.z + q.z * r], { yaw: wash.yaw(a) }); };
// Something that stands on the mesa beside the first stretch.
const stands = (name, s, r, o = {}) => { const p = track.place(s, r, 0); return fixed(name, s, [p.x, MESA + (o.down ?? 0), p.z], o); };

const devil = (s, r, o) => ({ kind: 'devil', s, r, u: MESA - 2 - track.at(s).y, column: 52, radius: 10, kick: 34, lift: 7, ...o });
const valve = (s, r, o) => ({ kind: 'valve', s, r, u: -track.at(s).y, column: 62, radius: 13, kick: 34, lift: 20, ...o });
// Wreckage that rides on the crest: `ahead` metres before the part that carries you, `r` to the right. Hook it and it takes you along.
const wreck = (at, what, ahead, r, y) => ({ kind: 'wreck', what, from: 1600 + ahead, to: 3400, r, u: 0, y, speed: 93, every: 1000, phase: -at, first: at, last: at, floor: 9 });
const surge = (at) => ({ from: 1590, to: 3460, speed: 93, at, y: 0, high: 46, length: 90, push: 30, over: 17, depth: 3.5, lead: 128 });

export default {
  id: 9, name: 'Vermilion Rush', biome: 'gorge', endless: false, race: true, whale: false, birds: 2, mist: false,
  tagline: 'The dam will not hold.', deathY: 1.7, sight: 430,
  path,
  lanterns: [
    ...beat(62, 400, 67.6, { start: 'left' }), { s: 466, side: 'left', r: 6, u: 10 },
    ...beat(600, 1182, 58.2, { start: 'right', r: 6, u: 14 }), ...beat(1240, 1304, 64, { start: 'left', r: 7 }),
    // Through the bends they hang near the line. Further in, they slide across your view faster than you can turn.
    ...beat(1364, 1724, 60, { start: 'left', r: 4, u: 14 }), ...beat(1784, 2114, 66, { start: 'right', r: 8, u: 12 }),
    ...beat(2174, 2714, 60, { start: 'right', r: 0.5, u: 12 }), ...beat(2776, 3436, 66, { start: 'right', r: 8, u: 12 }),
  ],
  // Each ring stands just past a lantern, so whoever starts again from it has the next one a good hook's length ahead.
  gates: [
    { s: 235 }, { s: 445, radius: 21 }, { s: 662, u: -3, radius: 17 }, { s: 836, radius: 15 }, { s: 1068, radius: 15 }, { s: 1250, radius: 17 }, { s: 1490, radius: 24 }, { s: 1732, radius: 23 },
    { s: 1922, radius: 21 }, { s: 2088, radius: 20 }, { s: 2360, radius: 18 }, { s: 2602, radius: 18 }, { s: 2848, radius: 16 }, { s: 3046, radius: 16 }, { s: 3244, radius: 16 }, { s: -14, finish: true, radius: 21 },
  ],
  currents: [{ from: 470, to: 596, radius: 30, show: 17, speed: 90 }],
  relics: [330, 760, 1160, 1790, 2060, 2540, 2960, 3190],
  // The dam goes as the leaders fly past its face, and its water needs six seconds to fill the basin. The flood runs a little faster than anyone can fly, so it
  // reaches them on the last straight and everybody else sooner, and whoever is low on its front is carried along.
  // The rest of the dam comes down in three more surges, for those who are not even past it yet.
  waves: [surge(25), surge(32), surge(39), surge(46)],
  turn: { at: 19, title: 'The dam is gone', line: 'Stay low and ride the flood' },
  pads: [
    devil(140, 14, { beat: { every: 7, on: 4.2, phase: 2.6 } }), devil(262, -15, { beat: { every: 7, on: 4.2, phase: 0.8 } }), devil(388, 14, { beat: { every: 7, on: 4.2, phase: 6 } }),
    // The outlets at the foot of the dam open in turn. Their spray lifts whoever has come round too low.
    valve(1499, -12, { beat: { every: 5, on: 2.8, phase: 0 } }), valve(1565, -12, { beat: { every: 5, on: 2.8, phase: 3.8 } }), valve(1631, -12, { beat: { every: 5, on: 2.8, phase: 2.5 } }),
  ],
  rides: [
    // Planes are faster than you, or hooking one would only cost time.
    { kind: 'plane', from: 24, to: 432, r: -28, u: 32, speed: 98, every: 6, phase: 4.6 },
    { kind: 'plane', from: 1760, to: 2690, r: 13, u: 9, speed: 100, every: 7, phase: 3 },
    ...[25, 32, 39, 46].flatMap((at, i) => [wreck(at, ['slab', 'trunk', 'boat', 'trunk'][i], 95, -10, 11.5), wreck(at, ['trunk', 'boat', 'trunk', 'slab'][i], 110, 9, 13.5)]),
  ],
  hints: [
    { s: 0, text: 'Planes <b>pull</b>. Hook one and it slings you ahead.' }, { s: 400, text: 'Down into the crack.' },
    { s: 1290, text: 'Round the dam. It <b>will not hold</b>.' }, { s: 1900, text: 'When the flood comes, stay <b>low</b>, ride it and <b>hook the wreckage</b>.' },
  ],
  props: [
    ...LAND.map(stretch),
    fixed('overlook', 0, [-360, MESA, 0]), fixed('camp', 0, [-360, MESA + PAD_Y, 0]),
    // The open mesa.
    stands('goblin1', 92, 42, { yaw: 0.6 }), stands('goblin2', 118, -46, { yaw: 2.2 }), stands('goblin3', 168, 30, { yaw: 1.2 }), stands('goblin1', 196, -58, { yaw: 3.6, scale: 1.25 }), stands('goblin2', 232, 54, { yaw: 4.4, scale: 1.15 }), stands('goblin3', 280, -66, { yaw: 5.1 }),
    ['delicate', 322, 0, MESA - track.at(322).y - 1, { frame: true, fixed: true }], stands('goblin3', 356, 44, { yaw: 2.4, scale: 1.3 }), stands('goblin2', 372, -50, { yaw: 0.4 }), stands('goblin1', 418, 60, { yaw: 1.7 }),
    fixed('mitten', 200, [-590, MESA - 4, -330], { yaw: 0.35 }), fixed('sisters', 300, [-150, MESA - 4, -330], { yaw: -0.5 }), fixed('table', 60, [-600, MESA - 6, 60], { yaw: 1.1 }), fixed('table', 640, [-90, MESA - 5, -700], { yaw: 0.3 }),
    fixed('sisters', 760, [-560, MESA - 4, -780], { yaw: 1.4, scale: 1.15 }), fixed('mitten', 1080, [-440, MESA - 4, -1190], { yaw: 2.2, scale: 1.1 }), fixed('mitten', 40, [-186, MESA - 5, -72], { yaw: -0.9 }),
    fixed('mitten', 1500, [330, MESA - 4, -1300], { yaw: 0.9, scale: 1.1 }), fixed('sisters', 2380, [610, MESA - 4, -760], { yaw: -0.4, scale: 1.2 }), fixed('table', 2100, [390, MESA - 5, -1010], { yaw: 0.9 }), fixed('mitten', 2600, [330, MESA - 4, -400], { yaw: 0.2 }), fixed('table', 3200, [300, MESA - 6, -70], { yaw: 2.0 }),
    // Balloons went up this morning. Anything solid can be hooked, so they are part of the line for whoever dares.
    ...[[0, 84, -52, 158], [1, 150, 78, 172], [2, 214, -88, 186], [1, 300, 62, 164], [0, 404, -70, 170]].map(([k, s, r, y]) => { const p = track.place(s, r, 0); return fixed(`balloon${k}`, s, [p.x, y, p.z], { yaw: s }); }),
    ...[[2, 1010, -640, 214], [0, 480, -930, 236], [1, -10, -330, 188], [2, 170, -180, 176], [0, -60, 60, 168], [1, -210, 210, 150]].map(([k, x, z, y], i) => fixed(`balloon${k}`, 2400 + i * 180, [x, y, z], { yaw: i })),
    wedged('jam0', 904, 7, 107), wedged('jam1', 1084, -1, 109), wedged('jam2', 1324, 6.5, 106),
    // Down on the river.
    fixed('portal', 1230), fixed('dam', 1570), across('bridge2', 1700), across('bridge1', 1962), across('sunArch', FINISH_AT - 2),
  ],
  medals: { author: 42, gold: 48, silver: 60, bronze: 84 },
};
