import { Vector3 } from 'three';
import { clamp, rng } from '../../core/noise.js';
import { COURSES } from '../courses.js';
import { Level } from '../level.js';

// Stormchase is cut from all the other maps and has no end. A leg is a real stretch of one of them, `a` to `b` metres along its own line,
// that the bots have flown (tools/legs.mjs). Legs are only ever turned about the vertical and moved, never bent, so
// what was flown there can be flown here. Between two legs blows a squall that carries you, whatever you do. It takes
// the last and the first `half` metres of the legs on either side of its middle, the seam.
export const SQUALL = { half: 150, speed: 94, radius: 130, rise: 80 };
// Where the first ring of a leg hangs, just out of the squall. A fall brings you back here at the worst.
export const EYE = SQUALL.half + 14;
// The way keeps this far from the last few legs, and it turns back `HOME` metres from where it began: far out there are too few
// digits left to draw things steadily. `HIGH` is the same for up and down.
const APART = 260, HOME = 5000, HIGH = 200;
// How far something is outside `most`. Once out there, `back` metres of the way home are enough.
const beyond = (most, now, was, back) => Math.max(0, now - Math.max(most, was - back));
// These lie on water, lava or streets at a height of their own. The others in `ANYWHERE` lie so far below or above the rest
// that they are brought to wherever you are.
const FLOORED = new Set([5, 6, 7, 9, 10]), ANYWHERE = new Set([10, 12, 13]);

// What a squall can look like, and how it may lead: `turn` is how far it swings you round and `lift` the hump or dip
// on its way.
export const KINDS = ['whirl', 'bank', 'thunder', 'rift'];
export const TURN = 0.9, LIFT = 30;
const ROUND = 130;
const crossing = (r) => ({ kind: r.pick(KINDS), turn: r.sign() * TURN * r.range(0.15, 1), lift: r.range(-1, 1) * LIFT, spin: r.sign(), seed: r() });
const STRAIGHT = { kind: 'whirl', turn: 0, lift: 0, spin: 1, seed: 0.5 };

const natives = new Map();
// A map without its scenery: line, lanterns and rings where they really are.
export function native(id, bakes) {
  if (!natives.has(id)) {
    const level = new Level(COURSES[id], bakes[id], { props: false }), { value: props = [] } = Object.getOwnPropertyDescriptor(COURSES[id], 'props');
    // Hourfall draws up its props when they are first asked for, which takes long. It has no caves.
    for (const [name, , , , o] of props) if (o?.tunnel) level.dig(name, o.tunnel);
    natives.set(id, level);
  }
  return natives.get(id);
}

export const place = ({ cos, sin, shift }, p, out = new Vector3()) => out.set(p.x * cos + p.z * sin + shift[0], p.y + shift[1], p.z * cos - p.x * sin + shift[2]);
const slope = (t) => t.y / Math.hypot(t.x, t.z);

// The line through a squall. It leaves the old leg and meets the new one the way each of them is heading there, and all
// of its turning is done in the middle.
function through(end, way, next, wide) {
  const n = 20, out = [], up = clamp(next.y - end.at.y, -SQUALL.rise, SQUALL.rise);
  let { x, z } = end.at;
  for (let k = 1; k <= n; k++) {
    const t = k / n, half = t - 0.5 / n, yaw = end.yaw + way.turn * (half - Math.sin(half * Math.PI * 2) / (Math.PI * 2));
    x -= (Math.sin(yaw) * wide) / n;
    z -= (Math.cos(yaw) * wide) / n;
    const climb = up * t * t * (3 - 2 * t) + (end.slope * t * (1 - t) ** 2 - next.slope * t * t * (1 - t)) * wide;
    out.push(new Vector3(x, end.at.y + climb + way.lift * Math.sin(Math.PI * t) ** 2, z));
  }
  return out;
}
// Metres of radius where the line through a squall bends most.
function tightest(from, points) {
  let least = Infinity, a = from;
  for (let i = 1; i < points.length; i++) { const b = points[i - 1], c = points[i], turn = _u.subVectors(b, a).angleTo(_v.subVectors(c, b)); least = Math.min(least, b.distanceTo(c) / Math.max(turn, 1e-6)); a = b; }
  return least;
}
const _u = new Vector3(), _v = new Vector3();
const longOf = (from, points) => points.reduce((sum, p, i) => sum + p.distanceTo(points[i - 1] ?? from), 0);

// Another machine may come out one digit off in the last place. Cut here, that never adds up to another course.
const tidy = (v) => Math.round(v * 1e6) / 1e6, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// What a leg is like where the squalls let go of you and take you up again: x, y, z, heading and slope.
const jointAt = ({ track }, s) => { const p = track.at(s); return [p.x, p.y, p.z, track.yaw(s), slope(track.tangent(s))].map((v) => Math.round(v * 1e4) / 1e4); };
export const jointsOf = ({ map, a, b }, bakes) => { const own = native(map, bakes); return [jointAt(own, a + SQUALL.half), jointAt(own, b - SQUALL.half)]; };

// Puts a leg down behind the one before it. `end` is where that one lets go of you.
function lay(leg, end) {
  const [into, off] = leg.joints, out = { ...leg, turn: 0, cos: 1, sin: 0, shift: [0, 0, 0], squall: [] };
  if (end) {
    const [x, y, z, yaw, lean] = into, way = leg.way ?? STRAIGHT;
    let wide = SQUALL.half * 2;
    for (let i = 0; i < 3; i++) { out.squall = through(end, way, { y, slope: lean }, wide); wide *= (SQUALL.half * 2) / longOf(end.at, out.squall); }
    out.turn = tidy(wrap(end.yaw + way.turn - yaw));
    out.cos = Math.cos(out.turn);
    out.sin = Math.sin(out.turn);
    const at = place(out, { x, y, z }), to = out.squall.at(-1);
    out.shift = [to.x - at.x, to.y - at.y, to.z - at.z].map(tidy);
  }
  // Where this one lets go of you, for the next.
  out.end = { at: place(out, { x: off[0], y: off[1], z: off[2] }), yaw: off[3] + out.turn, slope: off[4] };
  return out;
}

// The lanterns of a map as a chase hangs them. Where a map leaves a gap wider than a hook reaches, because a vent or a
// swing takes you over it there, one more hangs in the middle.
const REACH = 112, strung = new Map();
export function lit(own) {
  if (strung.has(own)) return strung.get(own);
  // A chase has no strings to ride on. A plain lantern hangs next to each that has one.
  const out = [], strings = new Set(own.course.strings?.map((s) => s.lantern));
  for (const l of own.lanterns) {
    if (l.low || strings.has(own.course.lanterns[l.index])) continue;
    const last = out.at(-1), gap = last ? l.s - last.to : 0;
    if (gap > REACH && gap < 2 * REACH && (own.course.gravity ?? 1) === 1 && !own.currents.some((c) => c.from < l.s && c.to > last.to)) {
      const side = last.side === 'left' ? 'right' : 'left', s = last.to + gap / 2;
      out.push({ s, to: s, side, sway: 0, home: own.track.place(s, side === 'left' ? -10 : 10, 14 * own.upAt(s)).clone() });
    }
    // A lantern hung low to pull you into a vent would only pull you down, so it goes up to where others hang.
    const low = !l.swing && l.home.y - own.track.at(l.s).y < 9 && own.pads.some((p) => p.kind === 'vent' && p.s > l.s - 10 && p.s < l.s + 70);
    out.push(low ? { ...l, home: own.track.place(l.s, l.side === 'left' ? -10 : 10, 14).clone() } : l);
  }
  strung.set(own, out);
  return out;
}

// Lays the legs of a list one after the other, round and round.
export function* follow(legs, bakes) {
  for (let i = 0, end = null; ; i++) { const leg = legs[i % legs.length], s = lay({ ...leg, joints: leg.joints ?? jointsOf(leg, bakes) }, end); yield s; end = s.end; }
}

const TRIES = 12, AT_ONCE = 6;
// Picks the legs of a chase and the way from each to the next, for ever. The same seed always gives the same chase, on every
// machine. Every map comes by before any of them comes again. Yields each leg as it is laid down, and now and then nothing,
// so that whoever is in the middle of a flight can look for the next one bit by bit.
export function* draw(seed, book) {
  const r = rng(seed), of = new Map(book.maps.map((id) => [id, book.legs.filter((l) => l.map === id)])), rest = Math.min(4, book.maps.length - 1), trail = [];
  // Where a leg runs, seen from above.
  const walk = (s) => { const { map, a, b, squall } = s, line = book.lines[map], out = squall.filter((_, i) => i % 4 === 0); for (let k = Math.ceil((a + (squall.length ? SQUALL.half : 0)) / LINE); k * LINE <= b - SQUALL.half; k++) out.push(place(s, { x: line[k][0], y: 0, z: line[k][1] })); return out; };
  let last = lay(r.pick(book.starts), null), recent = [last.map], bag = [];
  trail.push(walk(last));
  for (let first = true; ; first = false) {
    yield last;
    if (!bag.length) {
      // Another round, in another order. The last few maps of the one before wait a little.
      const left = book.maps.filter((id) => !first || book.maps.length === 1 || id !== last.map);
      while (left.length) bag.push(...left.splice(Math.floor(r() * left.length), 1));
      const fresh = (id) => !recent.slice(-rest).includes(id) || !rest;
      bag = [...bag.filter(fresh), ...bag.filter((id) => !fresh(id))];
    }
    const old = trail.flat().slice(0, -6), from = last.end.at;
    let best = null, tries = 0;
    // The first that fits is as good as any. When none does, the one that comes closest to fitting is taken.
    for (const map of bag) {
      if (best?.cost < 1) break;
      if (rest && map === last.map) continue;
      for (let i = 0; i < TRIES; i++) {
        if (++tries % AT_ONCE === 0) yield null;
        const leg = r.pick(of.get(map)), way = crossing(r);
        // Over water or lava it only ever goes up.
        if (FLOORED.has(map) || FLOORED.has(last.map)) way.lift = Math.abs(way.lift);
        const s = lay({ ...leg, way }, last.end), spots = walk(s), { at } = s.end, up = Math.abs(s.shift[1]);
        let near = Infinity;
        for (const p of spots) for (const q of old) near = Math.min(near, (p.x - q.x) ** 2 + (p.z - q.z) ** 2);
        const cost = Math.round(Math.max(0, APART - Math.sqrt(near)) + Math.max(0, ROUND - tightest(from, s.squall)) * 20 + (ANYWHERE.has(map) ? 0 : up * (FLOORED.has(map) ? 40 : 1))
          + beyond(HOME, Math.hypot(at.x, at.z), Math.hypot(from.x, from.z), 300) + beyond(HIGH, Math.abs(at.y), Math.abs(from.y), 30));
        if (!best || cost < best.cost) best = { cost, s, spots };
        if (cost < 1) break;
      }
    }
    last = best.s;
    bag.splice(bag.indexOf(last.map), 1);
    recent = [...recent, last.map].slice(-rest);
    trail.push(best.spots);
    if (trail.length > 3) trail.shift();
  }
}
// Metres between two points of the lines in the book.
export const LINE = 40;

// A seed as people see it and can pass on: five letters nobody mixes up.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SEEDS = 32 ** 5;
export const newSeed = () => Math.floor(Math.random() * SEEDS);
export const codeOf = (seed) => Array.from({ length: 5 }, (_, i) => LETTERS[Math.floor(seed / 32 ** (4 - i)) % 32]).join('');
export function seedOf(code) {
  const digits = [...String(code).toUpperCase()].map((c) => LETTERS.indexOf(c));
  return digits.length === 5 && digits.every((d) => d >= 0) ? digits.reduce((sum, d) => sum * 32 + d, 0) : null;
}
