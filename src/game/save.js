const KEY = 'soar.v5';
export const DEFAULT_SETTINGS = { sensitivity: 1, master: 0.8, music: 0.7, sfx: 0.9, fov: 68, invertY: false, shake: 1, steady: false, quality: 'auto', fps: false, frameLimit: 'off',
  touchSensitivity: 1, touchOpacity: 0.7, touchAssist: 0.5, haptics: true, orientation: 'landscape', touchLayout: null };
const RANK = ['none', 'bronze', 'silver', 'gold', 'author'];

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}

// Where a course keeps its record. A redrawn route gets a new `slot`, so old times and ghosts are never raced on it.
export const slotOf = (course) => course.slot ?? course.id;

const improves = (course, value, best) => (course.endless ? value > best : value < best);

export class Save {
  constructor() {
    const data = read();
    this.blank = !data.settings;
    this.settings = { ...DEFAULT_SETTINGS, ...data.settings };
    this.records = data.records ?? {};
  }

  write() {
    try { localStorage.setItem(KEY, JSON.stringify({ settings: this.settings, records: this.records })); } catch { /* private mode: play on without saving */ }
  }

  // Takes in a save from somewhere else. Where both have a record, the better one stays.
  adopt(other, courses) {
    if (this.blank) this.settings = { ...DEFAULT_SETTINGS, ...other.settings };
    for (const course of courses) {
      const slot = slotOf(course), theirs = other.records?.[slot], ours = this.records[slot];
      if (theirs && (!ours || improves(course, theirs.best, ours.best))) this.records[slot] = theirs;
    }
    this.write();
  }

  // Returns the record before this run plus whether this run beat it.
  submit(course, value, splits, ghost) {
    const old = this.records[slotOf(course)];
    const better = !old || improves(course, value, old.best);
    const medal = medalFor(course, value);
    if (better) this.records[slotOf(course)] = { best: value, medal, splits, ghost };
    else if (RANK.indexOf(medal) > RANK.indexOf(old.medal)) old.medal = medal;
    this.write();
    return { old, better, medal };
  }
}

export function medalFor(course, value) {
  const beats = (mark) => (course.endless ? value >= mark : value <= mark);
  return ['author', 'gold', 'silver', 'bronze'].find((m) => beats(course.medals[m])) ?? 'none';
}

export function nextMedal(course, value) {
  const order = ['bronze', 'silver', 'gold', 'author'];
  const got = order.indexOf(medalFor(course, value));
  const name = order[got + 1];
  return name ? { name, time: course.medals[name] } : null;
}

// Ghosts are stored as decimetre deltas so a run fits in a few kilobytes.
const RATE = 12;
export class Recorder {
  constructor() { this.clear(); }
  clear() { this.data = []; this.next = 0; this.last = [0, 0, 0]; }
  sample(time, p) {
    if (time < this.next) return;
    this.next += 1 / RATE;
    const q = [p.x, p.y, p.z].map((v) => Math.round(v * 10));
    this.data.push(...q.map((v, i) => v - this.last[i]));
    this.last = q;
  }
}

export class Ghost {
  constructor(data) {
    this.points = [];
    const at = [0, 0, 0];
    for (let i = 0; i < data.length; i += 3) this.points.push([0, 1, 2].map((k) => (at[k] += data[i + k]) / 10));
  }
  sample(time, position, velocity) {
    const f = time * RATE, i = Math.floor(f), a = this.points[i], b = this.points[i + 1];
    if (!a || !b) return false;
    const t = f - i;
    position.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
    velocity.set((b[0] - a[0]) * RATE, (b[1] - a[1]) * RATE, (b[2] - a[2]) * RATE);
    return true;
  }
}
