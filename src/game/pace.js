import { Vector3 } from 'three';
import shares from '../world/pace.js';
import { RATE, medalFor, nextMedal } from './save.js';

const GUESS_FROM = 0.05;   // of the way. Before that a guess at the finish would jump about
const HOLD = 0.5;          // seconds a medal has to stay in reach, or out of it, before the HUD says so
const _p = new Vector3();

// How much of the whole time a clean run has used up at `part` of the way, by what the bot needs for it (tools/pace.mjs).
export function shareAt(id, part) {
  const marks = shares[id], at = Math.min(1, Math.max(0, part)) * (marks.length - 1), i = Math.min(marks.length - 2, Math.floor(at));
  return (marks[i] + (marks[i + 1] - marks[i]) * (at - i)) / 1000;
}

// Where a recorded run was at any time, and when it first came by any place. It got to its `end` after `time` seconds.
export class Pace {
  constructor({ points }, track, time, end) {
    Object.assign(this, { time, end });
    let s = 0, far = 0;
    this.along = points.map((p) => (s = track.project(_p.fromArray(p), s)));
    this.far = this.along.map((s) => (far = Math.max(far, s)));
  }

  // Null once it is home.
  at(time) {
    const f = Math.max(0, time) * RATE, i = Math.floor(f), a = this.along[i], b = this.along[i + 1];
    return b === undefined ? null : a + (b - a) * (f - i);
  }

  when(s) {
    const { far } = this;
    let low = 0, high = far.length;
    while (low < high) { const mid = (low + high) >> 1; if (far[mid] < s) low = mid + 1; else high = mid; }
    if (!low) return 0;
    const from = far[low - 1], since = (low - 1) / RATE;
    // The recording stops a moment short of the finish.
    const [to, until] = low === far.length ? [this.end, this.time] : [far[low], low / RATE];
    return s < to ? since + (until - since) * (s - from) / (to - from) : until;
  }
}

// What the HUD holds a solo run against: this player's best run, or the medals. `against` is the setting: best, medal or off.
export class Guide {
  constructor(level, record, ghost) {
    const { course, track, gates } = level;
    Object.assign(this, { level, record, course });
    this.length = track.length;
    this.rings = gates.map((g) => g.s / track.length);
    this.pace = ghost ? new Pace(ghost, track, record.best, gates.at(-1).s) : null;
    // The next medal to earn, and for whoever has them all the best one.
    this.goal = nextMedal(course, record?.best ?? Infinity) ?? { name: 'author', time: course.medals.author };
    this.now = { rings: this.rings, along: 0, ghost: null, gap: null, medal: null };
    this.restart();
  }

  // Whether it is still the right one for the next try. Going through a long ghost takes a phone some milliseconds.
  fits(level, record) { return this.level === level && this.record === record; }
  restart() { this.tier = this.next = null; this.since = 0; return this; }

  // gap: seconds behind, negative ahead. medal: the one the gap is to, or alone the one that this pace is good for.
  read({ s, time, state }, against) {
    const { now, pace, goal } = this, part = s / this.length, going = state !== 'ready' && time > 0;
    now.along = part;
    now.ghost = pace ? (pace.at(time) ?? this.length) / this.length : null;
    now.gap = now.medal = null;
    if (!going || against === 'off' || part < GUESS_FROM) return now;
    if (against === 'medal') { now.gap = time - shareAt(this.course.id, part) * goal.time; now.medal = goal.name; }
    else if (pace) now.gap = time - pace.when(s);
    else now.medal = this.#reach(time, part);
    return now;
  }

  #reach(time, part) {
    const tier = medalFor(this.course, time / shareAt(this.course.id, part));
    if (tier !== this.next) { this.next = tier; this.since = time; }
    if (this.tier === null || time - this.since > HOLD) this.tier = tier;
    return this.tier === 'none' ? null : this.tier;
  }
}

// Where a finished run has won and lost time. Each part ends at a gate: `lost` is how much longer it took than in the best run
// before this one, or than the next medal asks for, and `delta` is the sum up to that gate. `falls` lists the gate that was
// next at each fall.
export function review({ course, track, gates }, splits, before, falls = []) {
  const old = before?.splits?.length === splits.length ? before.splits : null, goal = nextMedal(course, splits.at(-1)) ?? { name: 'author', time: course.medals.author };
  const part = (g) => shareAt(course.id, g.s / track.length), whole = part(gates.at(-1)), others = old ?? gates.map((g) => (part(g) / whole) * goal.time);
  let was = 0;
  return { against: old ? 'best' : goal.name, parts: splits.map((time, i) => {
    const delta = time - others[i], lost = delta - was;
    was = delta;
    return { time, delta, lost, falls: falls.filter((at) => at === i).length };
  }) };
}
