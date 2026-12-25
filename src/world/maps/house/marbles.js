import { CatmullRomCurve3, Vector3 } from 'three';
import { FOOT, GROUND, PARLOUR, STEP, UP, WELL } from './plan.js';
import { BRIDGE, LAWN, LOG, landAt, round } from './garden/plan.js';
import { trees } from './garden/trees.js';
import { track } from './route.js';

// Four marbles roll through the whole house and the garden, each at the pace of one medal. See the gold one ahead of you and
// you know where you stand. They follow the wooden run through the loft, hop down the stairs and roll on over the floors, along
// the trail and through the log. While you climb the oak they go round its foot, and they cross the bridge that you pass under.
export const RADIUS = 6;
// The game sets the medals of a map from the time of its flown line (`main.js`). These have to be the same: a test compares them.
export const PACE = { author: 119.4, gold: 138.8, silver: 176.3, bronze: 261.6 };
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
  [-562, R, -1120], [-562, R, -1240], [-560, R, -1360], [-562, R + 0.2, -1450], [-586, R, -1524], [-650, R + 1, -1570], [-730, R + 1.4, -1580], [-810, R + 0.6, -1604], [-880, R, -1652], [-918, R, -1712], [-922, R, -1780], [-906, R, -1850], [-892, R, -1930], [-890, R, -2030], [-889, R - 0.6, -2076], [-886, GROUND * 0.5 + R, -2100], [-882, GROUND + R, -2130], [-872, GROUND + R, -2210], [-866, GROUND + R, -2300], [-872, GROUND + R + 1, -2380],
];
// How high the ground is for something that rolls: the lawn, and the roots that lie across it.
const roots = () => trees()[0].limbs.filter((l) => l.root && !l.hollow);
function bed(x, z) {
  let y = landAt(x, z);
  for (const { points, radii } of roots()) for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1], dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))), r = radii[i] + (radii[i + 1] - radii[i]) * t, off = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (off < r + R) y = Math.max(y, a.y + (b.y - a.y) * t + Math.sqrt((r + R) ** 2 - off * off) - R);
  }
  return y;
}
// Over the lawn: places on the way, between which it follows the ground.
const over = (spots) => { const c = new CatmullRomCurve3(spots.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal'), n = Math.ceil(c.getLength() / 22); return c.getSpacedPoints(n).map((p) => [p.x, bed(p.x, p.z) + R, p.z]); };
const inLog = (t) => [LOG.from[0] + (LOG.to[0] - LOG.from[0]) * t, LOG.y - LOG.hole + R + 1, LOG.from[1] + (LOG.to[1] - LOG.from[1]) * t], foot = (turn, r) => round(turn * Math.PI, r);
const deck = (t) => { const d = (t - 0.5) * BRIDGE.long, y = LAWN + 1 + BRIDGE.rise * Math.sin(Math.PI * t) ** 0.9 + R; return [BRIDGE.x + Math.cos(BRIDGE.yaw) * d, y, BRIDGE.z - Math.sin(BRIDGE.yaw) * d]; };
const garden = () => [
  ...over([[-884, -2430], [-920, -2530], [-968, -2625], [-1000, -2715], [-1012, -2810], [-1012, -2900], [-985, -2985], [-932, -3060], [-868, -3130], [-826, -3174]]),
  ...[0.02, 0.2, 0.4, 0.6, 0.8, 0.98].map(inLog),
  ...over([[-540, -3330], [-440, -3352], foot(0.36, 236), foot(0.55, 228), foot(0.80, 226), foot(1.05, 226), foot(1.30, 226), foot(1.55, 226), foot(1.80, 228), foot(2.05, 230), foot(2.30, 232), foot(2.55, 236), foot(2.80, 250), [-780, -3480], [-905, -3620], [-985, -3800], [-1010, -4000], [-985, -4230], [-960, -4420], [-985, -4570], [-1002, -4634]]),
  ...[0.02, 0.15, 0.3, 0.5, 0.7, 0.85, 0.98].map(deck),
  ...over([[-1000, -4872], [-960, -4920], [-880, -4900], [-800, -4820], [-700, -4730], [-606, -4668], [-512, -4630], [-410, -4610], [-306, -4606], [-206, -4611], [-110, -4622], [-40, -4640]]),
];
const STEPS = 8800;
let known = null;
// The whole way as `points` that lie `each` metres apart, the one on the finish line, `home`, and the one where the first
// marble waits for the start. It takes a while and every page loads this file, so it is laid when somebody first asks.
function way() {
  if (known) return known;
  const c = new CatmullRomCurve3([...line, ...garden()].map((p) => new Vector3(...p)), false, 'centripetal');
  c.arcLengthDivisions = 12000;
  const points = c.getSpacedPoints(STEPS), each = points[0].distanceTo(points[1]), end = track.at(track.length - 14), ahead = track.tangent(track.length - 14);
  return known = { points, each, home: points.findIndex((p, i) => i > STEPS * 0.8 && (p.x - end.x) * ahead.x + (p.z - end.z) * ahead.z > 0), wait: Math.round(38 / each) };
}

export const pointAt = (i, out) => { const { points } = way(), f = Math.min(STEPS - 0.001, Math.max(0, i)), k = Math.floor(f); return out.lerpVectors(points[k], points[k + 1], f - k); };
// How far a marble has come, in steps along its way, `time` seconds into the race. They are let go one after the other and
// pick up speed for a second and a half, then roll evenly to the line, which each crosses on its medal's time.
const RISE = 1.5;
export function travelled(kind, time) {
  const { each, home, wait } = way(), n = MARBLES.indexOf(kind), from = wait - n * ((RADIUS * 2.1) / each), t = Math.max(0, time - n * 0.25), all = PACE[kind] - n * 0.25, pace = (home - from) / (all - RISE / 2);
  return from + (t < RISE ? (pace * t * t) / (2 * RISE) : pace * (t - RISE / 2));
}

const _a = new Vector3(), _b = new Vector3();
// Puts a marble where it is at a moment of the race.
export function roll(ride, time, track) {
  const { which } = ride.plan, i = travelled(which, time);
  pointAt(i, ride.position); pointAt(i - 2, _a); pointAt(i + 2, _b);
  const pace = (travelled(which, time + 0.05) - travelled(which, time - 0.05)) * way().each * 10;
  ride.velocity.subVectors(_b, _a).normalize().multiplyScalar(pace);
  ride.s = track.project(ride.position, ride.s || 20, 60, 200);
  // Whoever hangs on to one lets go before they are dragged over the ground. Out here that is lower down.
  ride.floor = ride.position.z < PARLOUR.min[2] - 40 ? ride.position.y + 4 : ride.plan.floor;
  ride.out = i >= STEPS - 1 || time <= 0;
}
