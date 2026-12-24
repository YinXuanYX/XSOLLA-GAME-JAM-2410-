import { Vector3 } from 'three';
import { clamp, lerp, rng } from '../../core/noise.js';
import { COURSES } from '../courses.js';
import { Level } from '../level.js';
import { Track } from '../track.js';

// Stormchase is cut from the other maps. A leg is a real stretch of one of them, `a` to `b` metres along its own line,
// that the bots have flown (tools/legs.mjs). Legs are only ever turned about the vertical and moved, never bent, so
// what was flown there can be flown here. Between two legs blows a squall that carries you, whatever you do. It takes
// the last and the first `half` metres of the legs on either side of its middle, the seam.
export const SQUALL = { half: 150, speed: 94, radius: 130, rise: 80 };
export const LEGS = 28;
// Where the first ring of a leg hangs, just out of the squall. A fall brings you back here at the worst.
export const EYE = SQUALL.half + 14;
const EVERY = 16, APART = 260;
// These lie on water, lava or streets at a height of their own. Atlantis lies so far below all others that it is brought
// up to wherever you are, and the way there is always a dive.
const FLOORED = new Set([5, 6, 7, 9, 10]), DEEP = 10;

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
    const level = new Level(COURSES[id], bakes[id], { props: false });
    for (const [name, , , , o] of COURSES[id].props) if (o?.tunnel) level.dig(name, o.tunnel);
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

// Puts a leg down behind the one before it. `end` is where that one lets go of you.
function lay(leg, end, bakes) {
  const { track } = native(leg.map, bakes), out = { ...leg, turn: 0, cos: 1, sin: 0, shift: [0, 0, 0], squall: [] };
  if (end) {
    const from = leg.a + SQUALL.half, p = track.at(from, new Vector3()), next = { y: p.y, slope: slope(track.tangent(from)) }, way = leg.way ?? STRAIGHT;
    let wide = SQUALL.half * 2;
    for (let i = 0; i < 3; i++) { out.squall = through(end, way, next, wide); wide *= (SQUALL.half * 2) / longOf(end.at, out.squall); }
    out.turn = end.yaw + way.turn - track.yaw(from);
    out.cos = Math.cos(out.turn);
    out.sin = Math.sin(out.turn);
    const at = place(out, p), to = out.squall.at(-1);
    out.shift = [to.x - at.x, to.y - at.y, to.z - at.z];
    // What is left when both agree but for a rounding error is no shift at all.
    if (Math.abs(out.shift[1]) < 1e-6) out.shift[1] = 0;
  }
  return out;
}
const leave = (s, bakes) => { const { track } = native(s.map, bakes), at = s.b - SQUALL.half; return { at: place(s, track.at(at)), yaw: track.yaw(at) + s.turn, slope: slope(track.tangent(at)) }; };

// The lanterns of a map as a chase hangs them. Where a map leaves a gap wider than a hook reaches, because a vent or a
// swing takes you over it there, one more hangs in the middle.
const REACH = 112, strung = new Map();
function lit(own) {
  if (strung.has(own)) return strung.get(own);
  const out = [];
  for (const l of own.lanterns) {
    if (l.swing || l.low) continue;
    const last = out.at(-1), gap = last ? l.s - last.s : 0;
    if (gap > REACH && gap < 2 * REACH && (own.course.gravity ?? 1) === 1 && !own.currents.some((c) => c.from < l.s && c.to > last.s)) {
      const side = last.side === 'left' ? 'right' : 'left', s = last.s + gap / 2;
      out.push({ s, side, sway: 0, home: own.track.place(s, side === 'left' ? -10 : 10, 14).clone() });
    }
    // A lantern hung low to pull you into a vent would only pull you down, so it goes up to where others hang.
    const low = l.home.y - own.track.at(l.s).y < 9 && own.pads.some((p) => p.kind === 'vent' && p.s > l.s - 10 && p.s < l.s + 70);
    out.push(low ? { ...l, home: own.track.place(l.s, l.side === 'left' ? -10 : 10, 14).clone() } : l);
  }
  strung.set(own, out);
  return out;
}

// Joins legs end to end. Everything the course needs comes out, ready for Level.
export function join(legs, bakes) {
  const stretches = [], path = [], line = [], lanterns = [], gates = [], currents = [];
  for (const [i, leg] of legs.entries()) {
    const before = stretches.at(-1), s = lay(leg, before ? leave(before, bakes) : null, bakes), { track } = native(s.map, bakes);
    s.first = i === 0;
    s.last = i === legs.length - 1;
    // Where the leg is what it was on its own map.
    s.open = s.first ? s.a : s.a + SQUALL.half;
    s.shut = s.last ? s.b : s.b - SQUALL.half;
    for (const p of s.squall.slice(0, -1)) path.push(p.toArray());
    const n = Math.ceil((s.shut - s.open) / EVERY);
    for (let k = 0; k <= n; k++) path.push(place(s, track.at(lerp(s.open, s.shut, k / n))).toArray());
    stretches.push(s);
  }
  // Its points lie close together, and the server builds one of these for every flight it judges.
  const track = new Track(path, 8);
  let hint = 0;
  const along = (s, own, around = 300) => (hint = track.project(place(s, native(s.map, bakes).track.at(own)), s.at + own - s.a || hint, around, around));
  let at = 0;
  for (const s of stretches) {
    s.at = at;
    const middle = (s.open + s.shut) / 2;
    // The new line cuts corners a little, so distances shift by some metres. The middle of a leg says by how much.
    s.at += along(s, middle) - (at + middle - s.a);
    at = s.at + s.b - s.a;
  }
  for (const [i, s] of stretches.entries()) {
    const own = native(s.map, bakes), { open, shut } = s, calm = s.b - SQUALL.half, wind = { speed: SQUALL.speed, radius: SQUALL.radius, wild: true, drawn: true, show: 0 };
    s.from = i ? s.at : 0;
    s.to = i < stretches.length - 1 ? stretches[i + 1].at : track.length;
    for (const l of lit(own)) if (l.s > open + 6 && l.s < calm + 40) lanterns.push({ s: along(s, l.s), side: l.side, sway: l.sway, home: place(s, l.home).toArray() });
    if (!s.first) {
      gates.push({ s: s.at + EYE, radius: 20 });
      currents.push({ ...wind, from: s.at - SQUALL.half, to: s.at + SQUALL.half, squall: i });
      for (let k = -SQUALL.half + 4; k < SQUALL.half; k += 8) line.push([s.at + k, track.at(s.at + k)]);
    }
    // Every stretch has been flown up to where its squall takes over. The last one gets a wind there too, into the finish.
    if (s.last) currents.push({ ...wind, from: s.at + calm - s.a, to: Infinity, squall: i + 1 });
    for (const g of own.gates) if (g.s > open + (s.first ? 0 : 90) && g.s < shut - 30 && !g.finish) gates.push({ s: along(s, g.s), radius: g.radius });
    for (const c of own.currents) if (c.to > open + 40 && c.from < shut - 40) currents.push({ ...c, from: s.at + Math.max(c.from, open) - s.a, to: s.at + Math.min(c.to, shut) - s.a });
    own.line.forEach((p, k) => { const q = own.lineS[k]; if (q > open && q < shut) line.push([s.at + q - s.a, place(s, p)]); });
  }
  gates.push({ s: track.length - 14, radius: 24, finish: true });
  line.sort((a, b) => a[0] - b[0]);
  gates.sort((a, b) => a.s - b.s);
  lanterns.sort((a, b) => a.s - b.s);
  return { stretches, path, track, lanterns, gates, currents, line: line.map(([, p]) => p.toArray()) };
}

// Picks the legs of one chase and the way from each to the next. The same seed always gives the same chase, on every
// machine.
export function draw(seed, book, bakes, count = LEGS) {
  const r = rng(seed), legs = [r.pick(book.starts)], trail = [], rest = Math.min(5, book.maps.length - 1);
  let last = lay(legs[0], null, bakes);
  const walk = (s) => { const { track } = native(s.map, bakes), out = s.squall.filter((_, i) => i % 4 === 0); for (let k = s.a + (s.squall.length ? SQUALL.half : 0); k <= s.b - SQUALL.half; k += 60) out.push(place(s, track.at(k))); return out; };
  trail.push(...walk(last));
  while (legs.length < count) {
    const recent = legs.slice(-rest).map((l) => l.map), end = leave(last, bakes);
    let best = null;
    // The first few that fit are as good as any. When none does, the one that comes closest to fitting is taken.
    for (let tries = 0; tries < 60; tries++) {
      const map = r.pick(book.maps), leg = r.pick(book.legs.filter((l) => l.map === map)), way = crossing(r);
      if (rest && recent.includes(map)) continue;
      // Over water or lava it only ever goes up.
      if (FLOORED.has(map) || FLOORED.has(last.map)) way.lift = Math.abs(way.lift);
      const s = lay({ ...leg, way }, end, bakes), spots = walk(s), old = trail.slice(0, -6);
      let near = Infinity;
      for (const p of spots) for (const q of old) near = Math.min(near, (p.x - q.x) ** 2 + (p.z - q.z) ** 2);
      const cost = Math.max(0, APART - Math.sqrt(near)) + Math.max(0, ROUND - tightest(end.at, s.squall)) * 20 + Math.abs(s.shift[1]) * (map === DEEP ? 0 : FLOORED.has(map) ? 40 : 1);
      if (!best || cost < best.cost) best = { cost, s, spots, leg: { ...leg, way } };
      if (cost < 1) break;
    }
    legs.push(best.leg);
    trail.push(...best.spots);
    last = best.s;
  }
  return legs;
}

// A seed as people see it and can pass on: five letters nobody mixes up.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SEEDS = 32 ** 5;
export const newSeed = () => Math.floor(Math.random() * SEEDS);
export const codeOf = (seed) => Array.from({ length: 5 }, (_, i) => LETTERS[Math.floor(seed / 32 ** (4 - i)) % 32]).join('');
export function seedOf(code) {
  const digits = [...String(code).toUpperCase()].map((c) => LETTERS.indexOf(c));
  return digits.length === 5 && digits.every((d) => d >= 0) ? digits.reduce((sum, d) => sum * 32 + d, 0) : null;
}
