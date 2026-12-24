import { CatmullRomCurve3, Vector3 } from 'three';
import { FOOT, GROUND, STEP, UP, WELL } from './plan.js';

// Four marbles roll through the whole house, each at the pace of one medal. See the gold one ahead of you and you know
// where you stand. They follow the wooden run through the loft, hop down the stairs and roll on over the floors.
export const RADIUS = 6;
// The game sets the medals of a map from the time of its flown line (`main.js`). These have to be the same: a test compares them.
export const PACE = { author: 43.8, gold: 50.9, silver: 64.6, bronze: 95.9 };
export const MARBLES = Object.keys(PACE);

// The run through the loft: the bed of the groove, from the funnel by the chest to the top of the stairs.
export const RUN = [[-44, UP + 74, 30], [-44, UP + 69, -6], [-42, UP + 64, -52], [-34, UP + 58, -112], [-27, UP + 52, -176], [-24, UP + 45, -240], [-26, UP + 38, -300], [-34, UP + 30, -364], [-38, UP + 22, -428], [-30, UP + 13, -490], [-22, UP + 5, -540], [-21, UP + 2.4, -560]];
const R = RADIUS, hop = (n) => {
  // Two steps at a time, landing on every second tread.
  const out = [];
  for (let i = 0; i < n; i++) { const z = WELL.from - STEP.run * (i * 2 + 0.4), y = UP - STEP.rise * (i * 2 + (i ? 0 : 1)) + R + 0.6; out.push([-20, y, z], [-20, y + 7 - STEP.rise * 0.3, z - STEP.run * 0.8]); }
  return out;
};
const line = [
  ...RUN.map(([x, y, z]) => [x, y + R, z]), ...hop(7).slice(1), [-20, R + 1, FOOT - 4], [-28, R + 1, FOOT - 50], [-64, R + 1, -912], [-120, R + 1, -926], [-240, R + 1, -930], [-360, R + 1, -930], [-470, R + 0.2, -930], [-530, R + 0.2, -966], [-556, R + 0.2, -1030],
  [-562, R, -1120], [-562, R, -1240], [-560, R, -1360], [-562, R + 0.2, -1450], [-586, R, -1524], [-650, R + 1, -1570], [-730, R + 1.4, -1580], [-810, R + 0.6, -1604], [-880, R, -1652], [-918, R, -1712], [-922, R, -1780], [-906, R, -1850], [-892, R, -1930], [-890, R, -2030], [-889, R - 0.6, -2076], [-886, GROUND * 0.5 + R, -2100], [-882, GROUND + R, -2130], [-872, GROUND + R, -2210], [-860, GROUND + R, -2286], [-842, GROUND + R, -2350],
];
const STEPS = 3200, points = (() => { const c = new CatmullRomCurve3(line.map((p) => new Vector3(...p)), false, 'centripetal'); c.arcLengthDivisions = 4000; return c.getSpacedPoints(STEPS); })();
const each = points[0].distanceTo(points[1]);
// Where on the way the finish line lies, and where each marble waits for the start.
const HOME = points.findIndex((p) => p.z <= -2286), WAIT = 40;

export const pointAt = (i, out) => { const f = Math.min(STEPS - 0.001, Math.max(0, i)), k = Math.floor(f); return out.lerpVectors(points[k], points[k + 1], f - k); };
// How far a marble has come, in steps along its way, `time` seconds into the race. They are let go one after the other and
// pick up speed for a second and a half, then roll evenly to the line, which each crosses on its medal's time.
const RISE = 1.5;
export function travelled(kind, time) {
  const n = MARBLES.indexOf(kind), from = WAIT - n * ((RADIUS * 2.1) / each), t = Math.max(0, time - n * 0.25), all = PACE[kind] - n * 0.25, pace = (HOME - from) / (all - RISE / 2);
  return from + (t < RISE ? (pace * t * t) / (2 * RISE) : pace * (t - RISE / 2));
}

const _a = new Vector3(), _b = new Vector3();
// Puts a marble where it is at a moment of the race.
export function roll(ride, time, track) {
  const { which } = ride.plan, i = travelled(which, time);
  pointAt(i, ride.position); pointAt(i - 2, _a); pointAt(i + 2, _b);
  const pace = (travelled(which, time + 0.05) - travelled(which, time - 0.05)) * each * 10;
  ride.velocity.subVectors(_b, _a).normalize().multiplyScalar(pace);
  ride.s = track.project(ride.position, ride.s || 20, 60, 200);
  ride.out = i >= STEPS - 1 || time <= 0;
}
