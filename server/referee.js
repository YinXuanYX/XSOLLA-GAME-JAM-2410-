import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { reached } from '../src/game/run.js';
import { Ghost } from '../src/game/save.js';
import { impactTime } from '../src/race/Clash.js';
import { chaseOf } from '../src/world/chase/index.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from './levels.js';

const RATE = 12;                       // points a second, as Recorder in save.js takes them
const POINTS = { fewer: 3, more: 1.2 };  // against the time claimed. Honest flights have 0.1 fewer to 0.9 more
const START = 12;                      // metres from the spawn. The clock starts with the first hook or 9 m away
const STEP = 20;                       // metres between two points
// The most metres in so many points. Bots with endless Burst, both hooks at once or a reset every few seconds reached
// 13.6 between two points and 151 in 1 s, 612 in 6 s, 1165 in 12 s and 1920 in 20 s. A person may find something better.
const PACE = [[12, 185], [72, 740], [144, 1340], [240, 2160]];
const HOME = 1, BURST = 1.5;           // metres from where a fall puts you back, and between the points that follow
const SPLIT = 0.5;                     // seconds a gate time may be ahead of the ghost. Behind is fine, gates count early here

const BRAKE = 160;                     // m/s lost a second above the cap, as in Flight.step

const built = new Map();
let bakes = null;

// A ghost samples both sides of a dial up to one step apart. Match the entrance and
// its own exit before moving the projection along the track, as Run.#emerge does.
function crossing({ track, dials }, s, from, to) {
  for (const leap of track.leaps) {
    if (Math.abs(s - leap.s) > STEP + track.step + 3 || from.distanceTo(leap.from) > 150 + STEP) continue;
    const gap = _p.subVectors(from, leap.from).dot(track.tangent(leap.s));
    const exit = leap.s + track.step;
    if (Math.abs(gap) <= STEP && to.distanceTo(track.at(exit)) <= Math.hypot(12, 12) + STEP) return exit;
  }
  for (const dial of dials) {
    if (Math.abs(s - dial.s) <= 90 + STEP && from.distanceTo(dial.position) <= dial.radius + STEP
      && to.distanceTo(track.at(dial.to)) <= STEP) return dial.to;
  }
  return null;
}

// Whether the wave of the clash on Atlantis can have got to a racer by point `i`. `struck` is the earliest it can have started.
const swept = (clash, struck, from, i) =>
  _p.set(...clash.center).distanceTo(from) <= Math.min(clash.radius, (i / RATE - struck) * clash.speed) + STEP;

// The fastest a racer can still be, one point after `speed`, with nothing but the wave behind them.
const slowed = (speed, wet) => speed * (1 - (wet ? FLIGHT.WATER_DRAG : FLIGHT.DRAG)) ** (1 / RATE) - BRAKE / RATE;

// The gates and the line of one course, without its scenery. Built when the first flight on it comes in. A chase is built
// for each flight, from its seed, and grows as far as that flight goes.
export async function levelOf(id, seed) {
  const lines = await (bakes ??= readBakes());
  if (COURSES[id].endless) return chaseOf(seed, lines, { props: false });
  if (!built.has(id)) built.set(id, new Level(COURSES[id], lines[id], { props: false }));
  return built.get(id);
}

// Flies along a ghost and returns why it cannot be true, or null. `value` is seconds, or metres in Endless.
// It errs on the player's side: what it lets through by mistake can be taken off the board, a lost record is lost.
export function judge(level, { value, splits, ghost }) {
  level.enter(0);
  const { gates, endless, track } = level, { clash, waterline } = level.course;
  const path = new Ghost(ghost).points.map((p) => new Vector3(...p)), metres = [0], passed = [];
  if (!path.length || path[0].distanceTo(level.spawn) > START) return 'start';
  const spare = endless ? 0 : path.length - value * RATE;
  if (spare > POINTS.more || spare < -POINTS.fewer) return 'clock';

  let s = 0, farthest = 0, struck = Infinity, wave = null;   // m/s the clash can still account for, it throws you once
  for (let i = 0; i < path.length; i++) {
    const step = i && path[i].distanceTo(path[i - 1]), back = i ? fallen(level, path, i, passed.length) : -1;
    if (wave > 0) wave = slowed(wave, path[i].y < waterline);
    else if (wave === null && step > STEP && back < 0 && clash && swept(clash, struck, path[i - 1], i)) wave = clash.recoilSpeed + FLIGHT.HARD_CAP;
    const blown = wave > FLIGHT.HARD_CAP ? wave : 0;
    if (back >= 0) {
      passed.length = back;
      s = back ? gates[back - 1].s + 4 : 0;
    } else if (step > STEP && step > blown / RATE) {
      const exit = crossing(level, s, path[i - 1], path[i]);
      if (exit === null) return 'jump';
      s = track.project(path[i], exit);
    } else {
      s = track.project(path[i], s);
    }
    farthest = Math.max(farthest, s);
    if (endless) level.enter(s);
    if (struck === Infinity && s >= clash?.trigger) struck = impactTime(clash, s, Infinity, (i - 1) / RATE);
    metres[i] = i && metres[i - 1] + (back >= 0 || step > STEP || blown ? 0 : step);
    for (const [points, most] of PACE) if (i >= points && metres[i] - metres[i - points] > most) return 'speed';
    while (passed.length < gates.length && reached(gates[passed.length], path[i], s, STEP)) passed.push(i / RATE);
  }

  // The last point is up to a twelfth of a second old when the flight ends, so one more step may be missing.
  if (endless ? value > farthest + STEP : passed.length < gates.length) return endless ? 'distance' : 'gates';
  if (!endless && Math.abs(splits.at(-1) - value) > 0.01) return 'splits';
  if (Math.abs(splits.length - passed.length) > (endless ? 1 : 0)) return 'splits';
  return splits.every((time, i) => time >= Math.max(splits[i - 1] ?? 0, (passed[i] ?? 0) - SPLIT)) ? null : 'splits';
}

// A fall leaves no points while it lasts and then a few at once from the last gate. Returns how many gates that leaves behind you,
// or -1 when this is no fall. Gates count a little early here, so the last one may still have been ahead.
function fallen(level, path, i, count) {
  for (let n = 1; n <= 2; n++) if (path[i + n] && path[i + n].distanceTo(path[i + n - 1]) > BURST) return -1;
  for (const back of [count, count - 1]) {
    if (back < 0) continue;
    if (path[i].distanceTo(back ? level.flown(level.gates[back - 1].s + 4, _p) : level.spawn) < HOME) return back;
  }
  return -1;
}

const _p = new Vector3();
