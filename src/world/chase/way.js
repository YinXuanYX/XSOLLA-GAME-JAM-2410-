import { Vector3 } from 'three';
import { FLIGHT } from '../../core/constants.js';
import { lerp, rng } from '../../core/noise.js';
import { Line } from '../track.js';
import { EYE, SQUALL, lit, native, place } from './plan.js';

// The course of a chase as far as it is laid. It grows in front of you and lets go of what lies behind, so it can go on for
// ever and never gets any bigger.
const AHEAD = 3;                   // legs laid beyond the one you are in. All but the last of them are complete
const EVERY = 16, FINE = 8;        // metres between two points of the path, and in how many parts the way between two is measured
const REACH = 40;                  // metres by which distances on a map and in a chase may differ, and more
const UP = new Vector3(0, 1, 0);

// A curve through one point after the other, cut into samples `step` metres apart. What it needs to go on from any place is
// only the last few points, so it can be taken up again there.
class Brush {
  constructor(from = null) { Object.assign(this, from ? { ...from, tail: from.tail.slice(), right: from.right.clone() } : { tail: [], last: null, before: null, over: 0, right: new Vector3(1, 0, 0) }); }

  // The next point. `out` gets every sample that is certain by now, which is up to the last point but one.
  add(p, step, out) {
    const { tail } = this;
    tail.push(p);
    if (tail.length < 3) return;
    const n = tail.length, b = tail[n - 3], c = tail[n - 2];
    this.#between(tail[n - 4] ?? _o.copy(b).multiplyScalar(2).sub(c), b, c, p, step, out);
    if (n > 3) tail.shift();
  }

  // The same curve as CatmullRomCurve3 draws, centripetal, from `b` to `c`.
  #between(a, b, c, d, step, out) {
    const t1 = b.distanceToSquared(c) ** 0.25 || 1, t0 = a.distanceToSquared(b) ** 0.25 || t1, t2 = c.distanceToSquared(d) ** 0.25 || t1;
    const curve = ['x', 'y', 'z'].map((k) => {
      const [p, q, r, s] = [a[k], b[k], c[k], d[k]], u = ((q - p) / t0 - (r - p) / (t0 + t1) + (r - q) / t1) * t1, v = ((r - q) / t1 - (s - q) / (t1 + t2) + (s - r) / t2) * t1;
      return [q, u, -3 * q + 3 * r - 2 * u - v, 2 * q - 2 * r + u + v];
    });
    const at = (t, to) => to.set(...curve.map(([k, l, m, n]) => k + t * (l + t * (m + t * n))));
    if (!this.last) this.#sample(at(0, new Vector3()), out);
    let from = at(0, _a);
    for (let i = 1; i <= FINE; i++) {
      const to = at(i / FINE, _b), long = from.distanceTo(to);
      let gone = step - this.over;
      for (; gone <= long; gone += step) this.#sample(at((i - 1 + gone / long) / FINE, new Vector3()), out);
      this.over = long - (gone - step);
      from = _a.copy(to);
    }
  }

  // One more sample. Only now it is clear where the one before it is heading.
  #sample(p, out) {
    const { last, before, right } = this;
    if (last) {
      const way = new Vector3().subVectors(p, before ?? last).normalize(), side = _c.crossVectors(way, UP);
      if (side.lengthSq() > 0.03) right.lerp(side.normalize(), 0.5).normalize();
      out.points.push(last);
      out.tangents.push(way);
      out.rights.push(right.clone());
    }
    this.before = last;
    this.last = p;
  }
}
const _o = new Vector3(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3();

export class Way {
  // `source` yields one leg after the other as `draw` in plan.js lays them down.
  constructor(source, bakes) {
    // `parts` holds what belongs to each leg that is here now, `home` the first few of them, for whoever starts over.
    Object.assign(this, { source, bakes, stretches: [], parts: [], home: [], road: Object.assign(new Line(), { step: 2, length: 0 }), gates: [], motes: [], lamps: 0, lanterns: [], currents: [], line: [], lineS: [], work: null, version: 0 });
  }

  // Makes sure of everything for somebody in leg `leg`, and lets go of all but the leg before it.
  need(leg) {
    const { parts } = this;
    let changed = false;
    if (parts.length && leg < parts[0].i) { parts.splice(0, Infinity, ...this.home); this.work = null; changed = true; }
    while (!parts.length || parts.at(-1).i < leg + AHEAD) { this.work ??= this.#grow(); while (!this.work.next().done); this.work = null; }
    while (parts[0].i < leg - 1) { parts.shift(); changed = true; }
    if (changed) this.#show();
  }

  // A little of the work for what comes next. Called with every picture, it has the next leg ready long before `need` asks.
  tend(leg) {
    if (!this.work && this.parts.at(-1).i > leg + AHEAD) return;
    this.work ??= this.#grow();
    if (this.work.next().done) this.work = null;
  }

  // Adds a leg to the road. With that the one before it is complete.
  *#grow() {
    const { parts, home, stretches, road, bakes } = this, before = parts.at(-1), i = before ? before.i + 1 : 0;
    while (stretches.length <= i) { const s = this.source.next().value; if (s) stretches.push(s); yield; }
    const s = stretches[i], own = native(s.map, bakes), part = { i, start: before ? before.start + before.points.length : 0, points: [], tangents: [], rights: [], lanterns: [], currents: [], line: [], lineS: [], brush: new Brush(before?.brush) };
    yield;
    // Where the leg is what it was on its own map.
    s.first = !i;
    s.open = i ? s.a + SQUALL.half : s.a;
    s.shut = s.b - SQUALL.half;
    for (const p of s.squall.slice(0, -1)) part.brush.add(p, road.step, part);
    const n = Math.ceil((s.shut - s.open) / EVERY);
    for (let k = 0; k <= n; k++) part.brush.add(place(s, own.track.at(lerp(s.open, s.shut, k / n))), road.step, part);
    yield;
    parts.push(part);
    if (home.length <= AHEAD && home.length === i) home.push(part);
    this.#show();
    // The new line cuts corners a little, so distances shift by some metres. The middle of a leg says by how much.
    const last = stretches[i - 1], middle = (s.open + s.shut) / 2;
    s.at = i ? last.at + last.b - last.a : 0;
    s.at += this.#along(s, middle) - (s.at + middle - s.a);
    s.from = i ? s.at : 0;
    if (!i) return;
    last.to = s.from;
    // The first few are kept complete.
    if (!before.line.length) this.#fill(before, last);
    this.#show();
  }

  // The road, the lanterns and all the rest from one end of what is here to the other.
  #show() {
    const { parts, road } = this;
    for (const [to, key] of [[road, 'points'], [road, 'tangents'], [road, 'rights'], [this, 'lanterns'], [this, 'currents'], [this, 'line'], [this, 'lineS']]) {
      const list = to[key];
      list.length = 0;
      for (const part of parts) for (const each of part[key]) list.push(each);
    }
    this.version++;
    road.start = parts[0].start;
    road.length = (road.start + road.points.length - 1) * road.step;
  }

  // The distance in the chase of what lies at `own` metres of its map.
  #along(s, own) { return this.road.project(place(s, native(s.map, this.bakes).track.at(own)), s.at + own - s.a, REACH, REACH); }

  // Everything a leg brings along but its pieces: lanterns, rings, wind, motes and the line that was flown there.
  #fill(part, s) {
    const { road, gates, motes } = this, { i } = part, own = native(s.map, this.bakes), { open, shut } = s, wind = { speed: SQUALL.speed, radius: SQUALL.radius, wild: true, drawn: true, show: 0 };
    const add = (at, p) => { part.line.push(p); part.lineS.push(Math.max(part.lineS.at(-1) ?? 0, road.project(p, at, REACH, REACH))); };
    if (i) {
      part.currents.push({ ...wind, from: s.at - SQUALL.half, to: s.at + SQUALL.half, squall: i });
      for (let k = -SQUALL.half + 4; k < SQUALL.half; k += 8) add(s.at + k, road.at(s.at + k));
    }
    for (const c of own.currents) if (c.to > open + 40 && c.from < shut - 40) part.currents.push({ ...c, from: s.at + Math.max(c.from, open) - s.a, to: s.at + Math.min(c.to, shut) - s.a });
    own.line.forEach((p, k) => { const q = own.lineS[k]; if (q > open && q < shut) add(s.at + q - s.a, place(s, p)); });
    // They keep their numbers when somebody starts over and comes by here again.
    s.lamps ??= this.lamps;
    for (const l of lit(own)) if (l.s > open + 6 && l.to < s.b - SQUALL.half + 40) {
      const at = this.#along(s, l.s), to = l.swing ? this.#along(s, l.to) : at;
      part.lanterns.push({ index: s.lamps + part.lanterns.length, s: at, to, until: l.swing ? to - (l.to - l.until) : at, side: l.side, swing: l.swing, reach: l.reach ?? FLIGHT.LANTERN_RANGE, low: false, sway: l.sway, home: place(s, l.home), position: new Vector3(), own: l });
    }
    this.lamps = Math.max(this.lamps, s.lamps + part.lanterns.length);
    if (s.rings !== undefined) return;
    const flown = (at) => { const { line, lineS } = part, k = Math.max(1, lineS.findIndex((q) => q >= at)), a = lineS[k - 1], b = lineS[k]; return new Vector3().lerpVectors(line[k - 1], line[k], b > a ? Math.min(1, Math.max(0, (at - a) / (b - a))) : 0); };
    const ring = (at, radius) => gates.push({ s: at, finish: false, radius, position: flown(at), also: [], normal: road.tangent(at) });
    s.rings = gates.length;
    if (i) ring(s.at + EYE, 20);
    for (const g of own.gates) if (g.s > open + (i ? 90 : 0) && g.s < shut - 30 && !g.finish) ring(this.#along(s, g.s), g.radius);
    // Motes sit on the flown line, so they always point the right way.
    const r = rng(7 + i), rings = gates.slice(s.rings);
    let group = 0, gap = 0;
    part.line.forEach((p, k) => {
      const at = part.lineS[k];
      if (gap-- > 0 || at < 40 || rings.some((g) => Math.abs(g.s - at) < 9)) return;
      motes.push({ s: at, position: p.clone() });
      if (++group >= 6) { group = 0; gap = 4 + Math.floor(r() * 5); }
    });
  }
}
