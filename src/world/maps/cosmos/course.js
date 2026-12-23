import { rng } from '../../../core/noise.js';
import { DECK_Y, HALL } from './hall.js';
import { NACELLES, POD_SIZE, SHELL } from './hull.js';
import './pieces.js';
import { BREECH, DOORS, path, track } from './route.js';

// Lanterns at the given gaps, red and blue in turn. Things fall slowly out here, so there is room to float: a gap over
// a hundred metres is a glide, and the lantern before it hangs higher to throw you up into it. Glides only go straight on.
const GLIDE = 126, LOFT = 6;
const hang = (from, gaps, { start = 'left', u = 12, r = 10 } = {}) => {
  const out = [];
  let s = from, side = start;
  for (const gap of [...gaps, 0]) { out.push({ s, side, r, u: gap > 100 ? u + LOFT : u }); s += gap; side = side === 'left' ? 'right' : 'left'; }
  return out;
};

// ---- rocks ----

// name, distance, right, up, size, and how it is turned. These frame the way: you go between them, under them and past.
const BELT = [
  ['heart', 128, -66, -8, 1, 0.4], ['slab', 176, 60, 24, 1.05, 1.1], ['boulder', 214, -38, -22, 1, 2.0], ['tusk', 262, -58, 14, 1, 0.8], ['shard', 292, 46, -16, 1, 1.9], ['titan', 318, 128, -24, 1, 0.3],
  ['boulder', 384, 44, 22, 1.1, 2.6], ['heart', 432, 74, -26, 1.1, 1.7], ['slab', 456, -62, 30, 1, 2.9], ['shard', 520, 44, 8, 1.2, 0.2], ['titan', 566, 104, 34, 0.8, 2.2], ['slab', 596, 6, -48, 1.2, 0.7],
  ['tusk', 640, 56, -4, 1.1, 3.4], ['boulder', 668, -52, -26, 1.2, 1.3], ['heart', 724, 60, 20, 1, 4.1], ['shard', 762, -50, -18, 1.1, 2.8], ['titan', 812, -112, -40, 0.9, 5.0], ['tusk', 866, -58, -24, 1, 1.5],
  // From here the right stays open: that is where the dreadnought comes into view.
  ['boulder', 912, 40, -46, 1.2, 0.5], ['slab', 984, -76, -12, 1.1, 3.9], ['shard', 1040, -44, -34, 1.2, 1.0], ['heart', 1064, -76, -18, 1.1, 2.4], ['boulder', 1112, -52, 26, 1.1, 3.1], ['tusk', 1150, -84, -10, 1, 0.9],
];
const HOME = [
  ['shard', 2476, -64, -20, 1.2, 0.6], ['boulder', 2524, 58, -30, 1.2, 1.8], ['heart', 2598, -72, -14, 1, 2.7], ['slab', 2666, 56, -20, 1, 0.9], ['tusk', 2708, -70, 26, 1, 4.4], ['titan', 2752, -132, -16, 0.85, 1.2],
  ['boulder', 2784, 50, 30, 1.1, 3.3], ['shard', 2836, -52, -6, 1.1, 2.1], ['heart', 2888, 66, -20, 1, 5.2], ['slab', 2936, -64, 22, 1, 0.3], ['tusk', 2996, 60, 8, 1, 2.9], ['boulder', 3040, -54, -22, 1.2, 1.6],
];
const stone = ([name, s, r, u, scale, yaw]) => [`cs_${name}`, s, r, u, { yaw, tilt: Math.sin(s * 1.7) * 0.7, pitch: Math.cos(s * 2.3) * 0.6, scale }];
// Small ones further out, wherever nothing stands yet.
function strays() {
  const r = rng(808), out = [], names = ['boulder', 'shard', 'boulder', 'slab', 'tusk'], near = [...BELT, ...HOME];
  for (const [from, to] of [[90, 1130], [2470, 3110]]) for (let s = from; s < to; s += r.range(22, 40)) {
    const side = r.sign(), at = side * r.range(62, 118), u = r.range(-52, 58);
    if (side > 0 && s > 780 && s < 1130) continue;
    if (near.some(([, d, q, h, size]) => Math.hypot(d - s, q - at, h - u) < 46 * size)) continue;
    out.push([r.pick(names), Math.round(s), Math.round(at), Math.round(u), Number(r.range(0.55, 1.0).toFixed(2)), Number((r() * 6.28).toFixed(2))]);
  }
  return out;
}

const whole = (name) => [`cs_${name}`, 0, 0, 0, { world: [0, 0, 0] }];
// Ships on the hangar floor, clear of the lane down its middle.
const parked = [[1322, -16, 0.5], [1346, 17, -0.6], [1376, -17, 0.4], [1414, 16, -0.4], [1470, -17, 0.7], [1556, -16, 0.6], [1584, -17, 0.4]].map(([s, r, yaw]) => ['cs_parked', s, r, DECK_Y + 3.1 - track.at(s).y, { yaw, fixed: true }]);

export default {
  id: 8, name: 'Nebula Reach', biome: 'cosmos', endless: false, race: true, whale: false, birds: 0, mist: false, gravity: 0.45,
  tagline: 'Float the void. Thread the dreadnought.', deathY: -72,
  path,
  lanterns: [
    // Where the way bends they hang closer to the line, so that nobody has to swing the view right round.
    ...hang(62, [80, 80, GLIDE, 76, 76, 76, 76, GLIDE, 74, 74, 74, 74, 76, GLIDE]).map((l) => (l.s > 340 && l.s < 600 ? { ...l, r: 7 } : l)),
    // Inside. The last two hang near the middle, so that you go into the beam straight.
    ...hang(1352, [76, 76, 76, 76, 76, 76, 76, 76, 76], { start: 'right', u: 11 }), { s: 2104, side: 'right', r: 7, u: 10 }, { s: 2160, side: 'left', r: 2, u: 8 },
    // Out of the stern at full speed, so these are far apart and close to the line.
    ...hang(2462, [92], { start: 'right', r: 7 }), ...hang(2642, [84, 78, 78, 78, 78], { start: 'right', r: 9 }), { s: 3114, side: 'right', u: 18 }, { s: 3240, side: 'left' }, { s: 3314, side: 'right' },
  ],
  // Each ring hangs just behind a lantern, where the line is the same for everybody.
  gates: [
    { s: 238 }, { s: 440 }, { s: 668, radius: 16 }, { s: 868 }, { s: 1090, radius: 16 }, { s: 1292, radius: 20 }, { s: 1444 }, { s: 1750, radius: 13 }, { s: 1974, radius: 15 }, { s: 2176, radius: 16 },
    { s: 2430, radius: 24 }, { s: 2658, radius: 16 }, { s: 2898 }, { s: 3130, radius: 16 }, { s: -14, finish: true, radius: 21 },
  ],
  hints: [
    { s: 0, text: 'Everything falls slowly here. Let go early and <b>float</b>.' }, { s: 420, text: 'Gold hooks <b>ride</b>. Grab the convoy and it slings you ahead.' }, { s: 1130, text: 'Straight into the light. Fly <b>through</b> her.' },
    { s: 2150, text: 'Let go. The breech <b>fires</b> you out.' }, { s: 2520, text: 'Hook a passing ship to pull ahead.' },
  ],
  // The breech: a tractor beam that starts behind the reactor and carries you out between the engines.
  currents: [{ from: BREECH - 36, to: DOORS + 66, radius: 46, show: 0, speed: 94 }],
  relics: [350, 600, 1010, 1400, 1850, 2560, 2960, 3160],
  // The next one enters as the last one leaves, so whoever you are there is a ship to catch.
  rides: [
    { from: 484, to: 872, r: -9, u: 25, speed: 84, every: 4.7, phase: 1.2, kind: 'convoy' },
    { from: 2500, to: 2860, r: 9, u: 25, speed: 86, every: 4.3, phase: 0.4, kind: 'interceptor' },
    { from: 2990, to: 3330, r: -9, u: 25, speed: 82, every: 4.25, phase: 2.6, kind: 'freighter' },
  ],
  pads: [
    { s: 306, r: -13, u: -3, radius: 6.5, kick: 18, lift: 5 }, { s: 346, r: -22, u: -1, radius: 6.5, kick: 18, lift: 5 }, { s: 388, r: -19, u: 1, radius: 6.5, kick: 20, lift: 7 },
    { s: 838, r: 13, u: -3, radius: 6.5, kick: 18, lift: 5 }, { s: 880, r: 21, u: 0, radius: 6.5, kick: 20, lift: 7 },
    { s: 2674, r: 14, u: -3, radius: 6.5, kick: 18, lift: 5 }, { s: 2716, r: 21, u: 0, radius: 6.5, kick: 20, lift: 7 },
    { s: 3132, r: 14, u: 0, radius: 6.5, kick: 18, lift: 4 }, { s: 3202, r: -14, u: 0, radius: 6.5, kick: 18, lift: 4 }, { s: 3272, r: 14, u: 0, radius: 6.5, kick: 22, lift: 4 },
  ],
  props: [
    ['cs_dock', 0, 0, 0, { world: track.at(0).toArray(), yaw: track.yaw(0) }],
    ...[...BELT, ...HOME, ...strays()].map(stone),
    ['cs_arch', 372, 0, 0, { yaw: 0.05, tilt: 0.25 }], ['cs_arch', 1016, 0, 0, { yaw: Math.PI, tilt: -0.5 }], ['cs_arch', 2806, 0, 0, { yaw: 0.1, tilt: 2.4 }],
    ['cs_clamp', 496, -64, -34, { yaw: 0.6 }], ['cs_heart', 496, -64, -34, { yaw: 2, scale: 0.82, fixed: true }], ['cs_relay', 604, -52, 4, { yaw: 0.8, tilt: 0.2 }], ['cs_raft', 700, -48, 22, { yaw: 0.4, tilt: 0.3 }], ['cs_depot', 934, -56, 26, { yaw: 0.5, tilt: 0.15 }], ['cs_relay', 1090, -58, 10, { yaw: 2.2, tilt: -0.3 }],
    ['cs_relay', 2560, 48, 18, { yaw: 1.2, tilt: 0.25 }], ['cs_raft', 2618, 66, -24, { yaw: 1.1, tilt: -0.2 }], ['cs_depot', 2910, -50, -18, { yaw: 0.9, tilt: -0.2 }], ['cs_relay', 3070, 46, -14, { yaw: 0.2, tilt: 0.3 }],
    ...Object.keys(SHELL).map(whole), ...NACELLES.map((world) => ['cs_nacelle', 0, 0, 0, { world, scale: POD_SIZE }]),
    ...Object.keys(HALL).map(whole), ...parked, ['cs_landed', 1518, 21, DECK_Y + 4 - track.at(1516).y, { yaw: -0.5, fixed: true }],
    ['cs_archSprint', 3128, 0, 0], ['cs_archSprint', 3200, 0, 0, { tilt: 0.5 }], ['cs_archSprint', 3272, 0, 0, { tilt: 1.0 }],
    ['cs_citadel', 0, 0, 0, { world: track.at(track.length).toArray(), yaw: track.yaw(track.length) }],
  ],
  medals: { author: 50, gold: 58, silver: 74, bronze: 108 },
};
