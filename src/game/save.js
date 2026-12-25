import { normalise } from '../ui/layout.js';
import { Owned, same } from './owned.js';

export const DEFAULT_SETTINGS = { sensitivity: 1, master: 0.8, music: 0.7, sfx: 0.9, fov: 68, invertY: false, shake: 1, steady: false, quality: 'auto', fps: false, frameLimit: 'off',
  hudSize: 1, crosshair: 'arcs', speedUnit: 'ms', liveGap: 'best',
  touchSensitivity: 1, touchOpacity: 0.7, touchAssist: 0.5, haptics: true, orientation: 'landscape', touchLayout: null,
  padSensitivity: 1, padAssist: 0.5, padVibration: true, binds: null };
const PARDON = 7 * 86400e3; // a refused run may be offered again after this long, in case the referee was wrong

const within = (min, max) => (v) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined);
const flag = (v) => (typeof v === 'boolean' ? v : undefined);
const oneOf = (...list) => (v) => (list.includes(v) ? v : undefined);
// `normalise` builds a whole layout from anything, so whatever comes in, the same few numbers come out.
const layout = (v) => (v === null ? null : typeof v === 'object' && !Array.isArray(v) ? normalise(v) : undefined);

// The settings that belong to the account, each with what it may be. The ranges are those of the sliders in Settings.js.
// Everything else describes the device: a phone and a PC want different graphics.
const SHARED = {
  sensitivity: within(0.2, 3), invertY: flag, fov: within(60, 110), shake: within(0, 1), steady: flag,
  master: within(0, 1), music: within(0, 1), sfx: within(0, 1),
  touchSensitivity: within(0.3, 3), touchAssist: within(0, 1), touchOpacity: within(0.2, 1), haptics: flag,
  orientation: oneOf('auto', 'landscape', 'portrait'), touchLayout: layout,
};
export const SHARED_SETTINGS = Object.keys(SHARED);

// Raw JSON in, only known shared settings with sane values out. The server uses it too.
export function cleanSettings(raw) {
  const clean = SHARED_SETTINGS.map((key) => [key, Object.hasOwn(raw ?? {}, key) ? SHARED[key](raw[key]) : undefined]);
  return Object.fromEntries(clean.filter(([, value]) => value !== undefined));
}

const pick = (settings, wanted) => Object.fromEntries(Object.entries(settings ?? {}).filter(([key]) => wanted(key)));
const ofDevice = (settings) => pick(settings, (key) => !Object.hasOwn(SHARED, key));

// Where a course keeps its record. A redrawn route gets a new `slot`, so old times and ghosts are never raced on it.
export const slotOf = (course) => course.slot ?? course.id;

const improves = (course, value, best) => (course.endless ? value > best : value < best);
// Any flown run counts for more than one of the autopilot, whatever the clock says.
const beats = (course, run, old) => !old || (Boolean(run.auto) === Boolean(old.auto) ? improves(course, run.best, old.best) : !run.auto);

function pool(ours = {}, theirs = {}, courses) {
  const all = { ...theirs, ...ours };
  for (const course of courses) {
    const slot = slotOf(course);
    if (theirs[slot] && beats(course, theirs[slot], ours[slot])) all[slot] = theirs[slot];
  }
  return all;
}

// Settings and best runs. A record is { best, medal, splits, ghost }, the ghost as text for a chase, with `auto` when the autopilot flew it and
// `refused` with the time the server's referee turned it down. One of a chase also has the `seed` of its course.
export class Save extends Owned {
  #stored;
  plain = cleanSettings(DEFAULT_SETTINGS);

  constructor(storage) {
    super('soar.v5', storage);
    this.#load(this.read().settings);
    this.refresh();
  }

  #load(settings) {
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    this.#stored = { ...this.settings };
  }

  view(all) {
    const part = this.part(all, this.owner), shared = { ...this.plain, ...this.pick(part) };
    this.settings = { ...this.settings, ...shared };
    Object.assign(this.#stored, shared);
    this.records = part.records ?? {};
    this.heard = part.heard;
    return { settings: this.settings, records: Object.entries(this.records).map(([slot, { best, medal }]) => [slot, best, medal]) };
  }

  // Takes one setting or all of them. Only those that differ from what this tab last stored are written, so a tab that
  // was open all along does not undo what another one changed.
  change(settings) {
    const changed = pick(settings, (key) => !same(settings[key], this.#stored[key]));
    if (!Object.keys(changed).length) return;
    this.edit((all) => {
      const part = this.part(all, this.owner);
      all.settings = { ...all.settings, ...ofDevice(changed) };
      part.settings = { ...part.settings, ...cleanSettings(changed) };
      this.settings = { ...this.settings, ...changed };
      Object.assign(this.#stored, changed);
    });
  }

  // Takes in a save from somewhere else. Where both have a record, the better one stays.
  adopt(other, courses) {
    this.edit((all) => {
      if (!all.settings) this.#load(all.settings = { ...other.settings });
      const part = this.part(all, this.owner);
      part.records = pool(part.records, other.records, courses);
    });
  }

  // Returns the record before this run, whether this run beat it, and the run as Account wants it. `auto` marks a run of
  // the autopilot, which stays on this device. `seed` is what a chase was drawn from, so that others can follow the ghost.
  submit(course, value, splits, ghost, auto = false, seed = null) {
    const slot = slotOf(course), medal = medalFor(course, value), run = { best: value, medal, splits, ghost: ghost && course.endless ? packed(ghost) : ghost, ...(auto && { auto }), ...(seed !== null && { seed }) };
    const old = this.edit((all) => {
      const records = this.part(all, this.owner).records ??= {}, before = records[slot];
      if (beats(course, run, before)) records[slot] = run;
      return before;
    });
    return { old, better: beats(course, run, old), medal, run };
  }

  // The best runs the server lacks and can check. It needs the ghost for that.
  missing(player, courses, now) {
    const { records = {} } = this.part(this.read(), player.id);
    return courses.map((course) => ({ course, run: records[slotOf(course)] })).filter(({ course, run }) =>
      run?.ghost?.length && !run.auto && !(now - run.refused < PARDON) && beats(course, run, player.runs?.[slotOf(course)]));
  }

  refuse(id, course, { best }, now) {
    this.edit((all) => {
      const record = this.part(all, id).records?.[slotOf(course)];
      if (record?.best === best) record.refused = now;
    });
  }

  // ---- how Owned keeps settings and records apart by player ----

  get mine() { return cleanSettings(this.settings); }
  pick(part) { return cleanSettings(part.settings); }
  put(part, facts) { part.settings = { ...ofDevice(part.settings), ...facts }; }
  said(player) { return cleanSettings(player.settings); }
  // Always the whole set, because the server keeps what it gets.
  pack(facts, keys, heard) { return { settings: pick(facts, (key) => keys.includes(key) || Object.hasOwn(heard ?? {}, key)) }; }
  after(mine, id) { return id === null ? mine : {}; }

  hand(all, id, courses) {
    const from = all.owner ?? null, { records } = all, back = all.away?.[id]?.records;
    super.hand(all, id);
    if (from === id) return;
    if (from !== null) all.away[from].records = records;
    all.records = pool(back, from === null ? records : {}, courses);
  }

  join(part, { runs }, courses) {
    part.records ??= {};
    for (const course of courses) {
      const slot = slotOf(course), run = runs?.[slot];
      if (run && beats(course, run, part.records[slot])) part.records[slot] = { best: run.best, medal: medalFor(course, run.best), splits: run.splits ?? [], ghost: run.ghost ?? null };
    }
  }

  empty(part, { runs }, courses) {
    for (const course of courses) {
      const slot = slotOf(course), record = part.records?.[slot], run = runs?.[slot];
      if (record && run && !beats(course, record, run)) delete part.records[slot];
    }
    return !Object.keys(part.records ?? {}).length;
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
export const RATE = 12;
// A chase can last for hours, so its ghost is kept as text: a byte for each delta, and for the few that do not fit, as after a
// fall, a mark and four more.
const WIDE = 0x80;
export function packed(data) {
  let text = '';
  for (const d of data) text += Math.abs(d) < 128 ? String.fromCharCode(d & 255) : String.fromCharCode(WIDE, (d >> 24) & 255, (d >> 16) & 255, (d >> 8) & 255, d & 255);
  return btoa(text);
}
export function unpacked(text) {
  const bytes = atob(text), at = (i) => bytes.charCodeAt(i), data = [];
  for (let i = 0; i < bytes.length; i++) { const b = at(i); if (b !== WIDE) data.push((b << 24) >> 24); else { data.push((at(i + 1) << 24) | (at(i + 2) << 16) | (at(i + 3) << 8) | at(i + 4)); i += 4; } }
  return data;
}

// Three hours. Nobody could send more than that to the server in one go. What is flown after it does not count.
export const LONGEST = 3 * 3600 * RATE;
export class Recorder {
  constructor() { this.clear(); }
  clear() { this.data = []; this.next = 0; this.last = [0, 0, 0]; }
  get full() { return this.data.length >= LONGEST * 3; }
  sample(time, p) {
    if (time < this.next || this.full) return;
    this.next += 1 / RATE;
    const q = [p.x, p.y, p.z].map((v) => Math.round(v * 10));
    this.data.push(...q.map((v, i) => v - this.last[i]));
    this.last = q;
  }
}

export class Ghost {
  constructor(data) {
    if (typeof data === 'string') data = unpacked(data);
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
