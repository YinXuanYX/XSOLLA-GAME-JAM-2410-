import { beat } from '../beat.js';
import { S, SHAFT, TOWER, circles, path, track } from './route.js';
import { BODY, props } from './blocks.js';

const at = Math.round;
const swing = (name, speed) => { const c = circles[name]; return { s: c.s, to: c.to, swing: { center: c.center, turn: c.turn, radius: c.radius, end: c.end, speed, body: BODY[name] } }; };
const { planet1, planet2, sun, moon1, moon2 } = circles;

// The hands sweep across the shaft at these heights, each the other way from the last.
const hands = Array.from({ length: 8 }, (_, i) => ({
  center: [TOWER.x, track.at(S.door).y + SHAFT.rise * (0.14 + 0.1 * i), TOWER.z], length: SHAFT.radius - 3, width: 5, arms: i % 2 ? 3 : 2, speed: i % 2 ? -0.9 : 0.9, phase: i * 1.1,
}));

export default {
  id: 10, name: 'Hourfall', biome: 'clock', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'One day, eighty seconds, no fixed floor.', fall: 95, sight: 420,
  path,
  lanterns: [
    // VI. Along.
    ...beat(62, 342, 70),
    swing('planet1', 86), { s: planet1.to + 62, side: 'left', r: 6 }, swing('planet2', 88), { s: planet2.to + 64, side: 'right', r: 5 }, swing('sun', 97),
    { s: sun.to + 66, side: 'left', r: 6 }, { s: sun.to + 132, side: 'right', r: 6 }, { s: S.door - 6, side: 'left', r: 6 },
    // XII. Up.
    // The axle is on the right all the way up, so blue hangs close to it and red far out by the wall.
    ...beat(S.door + 52, S.roof + 20, 62, { start: 'right', u: 13 }).map((l) => ({ ...l, r: l.side === 'right' ? 11 : 17 })),
    // VI. Over.
    ...beat(S.over + 40, S.under - 10, 68, { start: 'left', r: 10 }),
    // Home.
    ...beat(S.face + 74, moon1.s - 90, 70, { start: 'left', r: 9 }), swing('moon1', 90),
    { s: moon1.to + 64, side: 'right', r: 6 }, ...beat(S.flip + 30, S.flop - 30, 72, { start: 'left', r: 8 }), { s: S.flop + 45, side: 'right', r: 6 }, swing('moon2', 97),
    ...beat(moon2.to + 66, track.length - 40, 72, { start: 'left', r: 9 }),
  ].sort((a, b) => a.s - b.s),
  gates: [
    { s: 190 }, { s: planet1.s - 110 }, { s: planet1.to + 22, radius: 18 }, { s: planet2.to + 22, radius: 18 }, { s: at((sun.s + sun.to) / 2), radius: 22 }, { s: sun.to + 22, radius: 18 }, { s: S.door - 24, radius: 18 },
    ...[0.2, 0.4, 0.6, 0.8].map((k) => ({ s: at(S.door + (S.roof - S.door) * k), radius: 17 })), { s: S.roof + 60, radius: 24 },
    ...[150, 370, 590, 800].map((d) => ({ s: at(S.over + d), radius: 17 })), { s: S.glass + 40, radius: 26 }, { s: S.glass + 330, radius: 13 },
    { s: S.face + 60, radius: 24 }, { s: moon1.s - 110, radius: 17 }, { s: moon1.to + 22, radius: 18 }, { s: S.flip + 150, radius: 17 }, { s: moon2.to + 22, radius: 18 }, { s: moon2.to + 230, radius: 16 }, { s: -14, finish: true, radius: 21 },
  ],
  turnovers: [{ from: S.over, to: S.under }, { from: S.flip, to: S.flop }],
  currents: [{ from: S.under + 12, to: S.floor + 1, radius: 80, show: 24, speed: 96, drawn: true }],
  hands,
  relics: [280, planet2.to + 120, S.door + 330, S.over + 260, S.over + 700, S.face + 190, S.flop + 90, moon2.to + 160].map(at),
  hints: [],
  props,
  medals: { author: 90, gold: 102, silver: 128, bronze: 185 },
};
