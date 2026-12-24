import { beat } from '../beat.js';
import { GLASS, S, circles, path, track } from './route.js';
import { BODY, LAMP } from './body.js';
import { props } from './solids.js';
import { END } from './stage.js';
import { HANDS } from './tower.js';

const at = Math.round;
const swing = (name, speed, fast = speed) => { const c = circles[name]; return { s: c.s, to: c.to, swing: { center: c.center, turn: c.turn, radius: c.radius, end: c.end, speed, fast, body: BODY[name], lamp: LAMP[name] } }; };
const { planet1, planet2, sun, saturn, moon1, moon2 } = circles;

// The axle is on the right all the way up, so blue hangs close to it and red far out by the wall.
// You come in level and fast and have to turn upward at once, so the first one of a climb hangs early, high and near
// the axle. tools/pilot.mjs flies into the wall without that.
const climb = (from, to, start, first) => beat(from, to, 62, { start, u: 13 }).map((l, i) => ({ ...l, r: l.side === 'right' ? 12 : 13, ...(i ? {} : { ...first, s: from - 22 }) }));
const lap = beat(S.out + 72, S.in - 30, 62, { start: 'right', inward: true, r: 9, u: 15 });
Object.assign(lap.at(-1), { inward: false, r: 3, u: 24 });

// Seven rings down the hourglass, wound round its axis. The wind alone is slow. Each ring you thread throws you on.
const rings = Array.from({ length: 7 }, (_, i) => {
  const s = S.glass + 62 + i * 76, a = i * 1.12, y = track.at(s).y;
  return { kind: 'sand', dive: true, s, world: [GLASS.x + Math.sin(a) * 12.5, y, GLASS.z + Math.cos(a) * 12.5], radius: 7, kick: 18, lift: 0 };
});

// The way home parts here. High: a swing round the Earth. Low: a second dial, small and far off the line, that skips it.
const FORK = S.face + 300;
// The bell strikes from here on, just before the fastest arrive. Its strokes run down the last straight two at a time.
export const BELL = { from: moon2.to + 206, at: 80.6, every: 2.8, speed: 112 };

let all = null;
export default {
  id: 12, name: 'Hourfall', biome: 'clock', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'One day, ninety seconds, no fixed floor.', fall: 95, sight: 420, lastCall: 45000,
  path,
  lanterns: [
    // Dawn. Along.
    ...beat(62, 342, 70),
    // Morning. Around.
    swing('planet1', 82), { s: planet1.to + 62, side: 'left', r: 6 }, swing('planet2', 84), { s: planet2.to + 64, side: 'right', r: 5 }, swing('sun', 82, 94),
    { s: sun.to + 62, side: 'right', r: 6 }, { s: sun.to + 134, side: 'left', r: 4, u: 17 },
    // Noon. Up, out, round and in again.
    ...climb(S.door + 52, S.out + 10, 'right', { r: 22, u: 24 }), ...lap, ...climb(S.in + 30, S.roof + 24, 'right', { r: 4, u: 24 }),
    // Dusk. Over.
    ...beat(S.roof + 88, saturn.s - 92, 68, { start: 'right', r: 9 }), swing('saturn', 86),
    ...beat(saturn.to + 64, saturn.to + 200, 67, { start: 'left', r: 9 }), ...beat(saturn.to + 262, saturn.to + 440, 58, { start: 'right', inward: true, r: 9, u: 15 }), ...beat(saturn.to + 500, S.under - 10, 67, { start: 'right', r: 9 }),
    // The next dawn. Home.
    ...beat(S.face + 74, moon1.s - 90, 70, { start: 'left', r: 9 }), swing('moon1', 84),
    { s: S.face + 196, side: 'right', r: -40, u: -8, low: true }, { s: FORK + 46, side: 'left', r: 56, u: -46, low: true },
    { s: moon1.to + 64, side: 'right', r: 6 }, ...beat(S.flip + 30, S.flop - 30, 72, { start: 'left', r: 8 }), { s: S.flop + 45, side: 'right', r: 6 }, swing('moon2', 88),
    ...beat(moon2.to + 66, track.length - 40, 72, { start: 'left', r: 9 }),
  ].sort((a, b) => a.s - b.s),
  gates: [
    { s: 190 }, { s: planet1.s - 110 }, { s: planet1.to + 24, radius: 18 }, { s: planet2.to + 24, radius: 18 }, { s: at(sun.s + (sun.to - sun.s) * 0.45), radius: 22 }, { s: sun.to + 24, radius: 18 }, { s: S.door - 24, radius: 18 },
    { s: S.door + 130, radius: 17 }, { s: S.out, radius: 17 }, { s: S.out + 200, radius: 21 }, { s: S.out + 420, radius: 21 }, { s: S.in, radius: 18 }, { s: S.in + 125, radius: 17 }, { s: S.roof + 50, radius: 24 },
    { s: S.over + 140, radius: 18 }, { s: saturn.to + 24, radius: 19 }, { s: saturn.to + 215, radius: 18 }, { s: saturn.to + 420, radius: 24 }, { s: S.glass + 24, radius: 30 }, { s: S.floor - 40, radius: 30 },
    { s: S.face + 60, radius: 24 }, { s: S.face + 250, radius: 26 }, { s: moon1.to + 66, radius: 19 }, { s: S.flip + 150, radius: 17 }, { s: moon2.to + 24, radius: 19 }, { s: moon2.to + 260, radius: 17 }, { s: -14, finish: true, radius: 21 },
  ],
  turnovers: [{ from: S.over, to: S.under }, { from: S.flip, to: S.flop }],
  currents: [{ from: S.under - 70, to: S.floor + 1, radius: 80, show: 0, speed: 80, drawn: true, hold: 0.7 }],
  dials: [{ s: FORK, r: -58, u: -57, radius: 10, to: moon1.to + 30 }],
  pads: rings,
  waves: [0, 1].map((n) => ({ from: BELL.from, to: track.length + 40, speed: BELL.speed, at: BELL.at + n * BELL.every, every: BELL.every * 2, length: 80, high: 900, push: 26, over: 20, toll: true })),
  hands: HANDS,
  // The way winds, flips and crosses over itself, so a band of light runs ahead of you. Down the glass the rings of sand do.
  ribbon: { spans: [[0, S.glass + 40], [S.face, track.length]], ink: [1.7, 1.02, 0.30], band: [0.010, 0.030, 0.16] },
  relics: [280, planet2.to + 120, S.out + 300, S.over + 100, saturn.to + 320, S.face + 190, S.flop + 90, moon2.to + 160].map(at),
  podium: { ahead: END.ahead, u: END.u + 0.02 },
  hints: [
    { s: 0, text: 'Follow the <b>band of light</b>. It shows the way.' },
    { s: planet1.s - 150, text: 'Hook the <b class="l">red</b> and <b class="r">blue</b> lantern with either hand. It whirls you round the <b>planet</b>.' }, { s: planet2.s - 90, text: 'Let go on the <b>white-hot</b> end of the rail. A perfect release gives you a <b>Burst</b>.' },
    { s: S.door - 130, text: 'Fly in, then <b>up</b>. Mind the clock hands, they cut your ropes.' }, { s: S.out - 40, text: 'The works block the shaft. <b>Out</b> through the wall, once round, and back in.' },
    { s: S.over - 110, text: 'Now the world <b>turns over</b>. Everything falls up.' }, { s: S.under - 60, text: 'Let go. Steer through the <b>gold rings</b>.' },
    { s: S.face + 60, text: 'Keep to the <b>band</b>. For the brave: a <b>second dial</b> low on the left skips the Earth.' }, { s: BELL.from - 120, text: 'When the <b>bell</b> strikes, ride its rings.' },
  ],
  get props() { return (all ??= props()); },   // drawn up only for those who come here
  medals: { author: 90, gold: 102, silver: 128, bronze: 185 },
};
