import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { clamp } from '../src/core/noise.js';
import { BOLT_REACH, FLAG, LAST_CALL_MS, POINTS, PULSE_REACH, rollItem } from '../src/net/protocol.js';
import { Bot } from './bots.js';

const DT = FLIGHT.STEP;
const MAX_STEPS = 240;           // after a stall the bots catch up over a few ticks
const THINK_EVERY = 30;          // steps
const TOP_SPEED = 110, SLOP = 60; // the cap is 98 m/s, a launch can pass it for a moment, a gate can be missed wide
const EARLY = 0.35, LATE = 2.5;  // seconds a clock may be ahead, a message may be behind
export const AWAY = 20;          // seconds a dropped player's seat is kept
const AFK = 10;                  // seconds without progress after which bots stop waiting for a person
const RELIC_NEAR = 160;          // metres
const STALE = 2;                 // seconds without motion after which a person is taken out of the air
const GLIDE = 1.5;               // seconds a bot sails on behind the line
const RESENT = 5;                // seconds a returning player has to report what happened while they were away

// One race from the grid to the last racer home. It knows racers, not rooms or sockets.
// `emit(message)` goes to everyone, `tell(id, message)` to one person.
export class Race {
  // racers: [{ id, slot, character }]. A racer without a character is a person. limit: the longest race in ms.
  constructor({ level, racers, startAt, limit, now, random, emit, tell }) {
    Object.assign(this, { level, startAt, limit, random, emit, tell });
    this.tick = Math.ceil((now - startAt) / 1000 / DT);
    this.length = level.track.length;
    this.least = quickest(level);
    this.entries = new Map(racers.map(({ id, slot, character }) => [id, {
      id, here: true, out: false, time: null, gates: 0, gateAt: 0, gap: false, backAt: -Infinity,
      item: null, taken: new Set(), snap: null, s: 0, best: 0, movedAt: 0, hitAt: -Infinity, hits: new Set(),
      body: { id, position: level.gridAt(slot).clone(), velocity: new Vector3(), s: 0, out: !character },
      slot, character, bot: null,
    }]));
    this.list = [...this.entries.values()];
    for (const e of this.list) {
      if (e.character) e.bot = new Bot({ level, slot: e.slot, rivals: this.list.filter((o) => o !== e).map((o) => o.body), character: e.character, random });
    }
  }

  get over() { return this.list.every((e) => e.out || e.time !== null); }

  // Server time at which the race is called off.
  get endsAt() {
    const first = Math.min(...this.list.map((e) => e.time ?? Infinity));
    return Math.min(this.startAt + this.limit, this.startAt + Math.round(first * 1000) + LAST_CALL_MS);
  }

  // Finishers by time, then those still flying by distance, then those who left.
  standings() {
    const rank = (e) => (e.time !== null ? 0 : e.out ? 2 : 1);
    return [...this.list].sort((a, b) => rank(a) - rank(b) || (a.time !== null ? a.time - b.time : b.s - a.s));
  }

  results() {
    return this.standings().map((e, i) => ({ id: e.id, place: i + 1, time: e.time, gained: e.time === null ? 0 : POINTS[i] ?? 0 }));
  }

  #flying(id) {
    const e = this.entries.get(id);
    return e && !e.out && e.time === null ? e : null;
  }

  // ---- what people report ----

  leave(id) {
    const e = this.entries.get(id);
    if (!e || e.time !== null) return;
    e.out = e.body.out = true;
  }

  drop(id) {
    const e = this.entries.get(id);
    if (e) e.here = false;
  }

  // Messages from while they were gone are lost, so the next gate may skip ahead.
  back(id, now) {
    const e = this.entries.get(id);
    if (!e) return;
    e.here = e.gap = true;
    e.backAt = now;
    if (e.item) this.tell(id, { type: 'item', kind: e.item });
  }

  move(id, snap, now) {
    const e = this.entries.get(id), late = now - this.startAt - snap.t;
    if (!e || e.out || late < -1500 || late > 10000) return; // anything else is from another race
    snap.id = id;
    snap.s = clamp(snap.s, 0, this.length);
    snap.flags = e.time === null ? snap.flags & ~FLAG.finished : snap.flags | FLAG.finished;
    e.snap = snap;
    e.s = snap.s;
    if (e.s > e.best + 5) { e.best = e.s; e.movedAt = this.tick * DT; }
  }

  gate(id, { index, t }, now) {
    const e = this.#flying(id);
    if (!e || index < e.gates || index >= this.least.length || (index > e.gates && !e.gap) || !this.#possible(e, index, t, now)) return;
    this.#pass(e, index, t);
  }

  finish(id, { t }, now) {
    const e = this.#flying(id), last = this.least.length - 1;
    if (!e || (e.gates < last && !e.gap) || !this.#possible(e, last, t, now)) return;
    const clock = (now - this.startAt) / 1000;
    this.#home(e, clamp(t, clock - (now - e.backAt < RESENT * 1000 ? AWAY : LATE), clock));
  }

  // Nobody passes a gate in the future, or faster than a straight line at full speed.
  #possible(e, index, t, now) {
    const from = e.gates ? this.least[e.gates - 1] : 0;
    return t * 1000 <= Math.min(now - this.startAt + EARLY * 1000, this.endsAt - this.startAt) && t - e.gateAt >= this.least[index] - from;
  }

  grab(id, { index }) {
    const e = this.#flying(id), relic = this.level.relics[index];
    if (!e || !relic || e.taken.has(index) || Math.abs(relic.s - e.s) > RELIC_NEAR) return;
    this.tell(id, { type: 'item', kind: this.#roll(e, index) });
  }

  use(id, { kind }) {
    const e = this.#flying(id);
    if (e?.item === kind) this.#fire(e, kind);
  }

  blocked(id, { from, kind }) {
    const e = this.entries.get(id);
    if (e?.hits.delete(`${from} ${kind}`)) this.emit({ type: 'blocked', id, from, kind });
  }

  // ---- what happens then, the same for people and bots ----

  #pass(e, index, t) {
    e.gates = index + 1;
    e.gateAt = t;
    e.gap = false;
    this.emit({ type: 'gate', id: e.id, index, t });
  }

  #home(e, time) {
    e.time = Math.round(time * 1000) / 1000;
    e.s = this.length;
    e.body.out = true;
    if (e.snap) e.snap.flags |= FLAG.finished;
    this.emit({ type: 'finish', id: e.id, t: e.time, place: 1 + this.list.filter((o) => o.time !== null && o.time < e.time).length });
  }

  #roll(e, index) {
    e.taken.add(index);
    const racing = this.standings().filter((o) => !o.out);
    return (e.item = rollItem(racing.indexOf(e), racing.length, this.random()));
  }

  #fire(e, kind) {
    e.item = null;
    this.emit({ type: 'used', id: e.id, kind });
    for (const target of this.targets(e, kind)) {
      target.hitAt = this.tick * DT;
      this.emit({ type: 'strike', from: e.id, to: target.id, kind });
      if (target.bot) target.bot.racer.strike(kind, e.id);
      else target.hits.add(`${e.id} ${kind}`);
    }
  }

  // Who a relic would hit right now.
  targets(e, kind) {
    const others = this.list.filter((o) => o !== e && !o.out && o.time === null && o.here && (o.bot || o.snap));
    if (kind === 'pulse') return others.filter((o) => o.body.position.distanceTo(e.body.position) <= PULSE_REACH);
    if (kind !== 'bolt') return [];
    const ahead = others.filter((o) => o.s > e.s && o.s - e.s <= BOLT_REACH);
    return ahead.length ? [ahead.reduce((a, b) => (b.s < a.s ? b : a))] : [];
  }

  // ---- time ----

  // Flies the bots up to `now` in fixed steps. The signal comes at step 0 whatever the caller's rhythm.
  step(now) {
    const goal = Math.min(Math.floor((now - this.startAt) / 1000 / DT), this.tick + MAX_STEPS);
    const bots = this.list.filter((e) => e.bot && (e.time === null || this.tick * DT < e.time + GLIDE));
    if (!bots.length) { this.tick = Math.max(this.tick, goal); this.#track(now); return; }
    this.#track(this.startAt + this.tick * DT * 1000);
    while (this.tick < goal) {
      if (this.tick === 0) for (const e of bots) e.bot.racer.begin();
      this.tick++;
      for (const { bot, body } of this.list) if (!bot && !body.out) body.position.addScaledVector(body.velocity, DT);
      for (const e of bots) this.#fly(e);
    }
  }

  // Rivals as the bots see them: a person's last motion run forward to `at`.
  #track(at) {
    for (const { bot, body, snap, here, out, time, s } of this.list) {
      if (bot || !snap) continue;
      const lag = clamp((at - this.startAt - snap.t) / 1000, 0, 0.3);
      body.velocity.copy(snap.velocity);
      body.position.copy(snap.position).addScaledVector(body.velocity, lag);
      body.s = s;
      body.out = out || !here || time !== null || Boolean(snap.flags & FLAG.dead);
    }
  }

  #fly(e) {
    const { bot, body } = e, { racer } = bot;
    if ((this.tick + e.slot * 4) % THINK_EVERY === 0) bot.think({ people: this.#people(), length: this.length, targets: (kind) => this.targets(e, kind).map((o) => ({ bot: Boolean(o.bot), struck: this.tick * DT - o.hitAt })) });
    bot.step(DT);
    body.position.copy(racer.flight.position);
    body.velocity.copy(racer.flight.velocity);
    body.s = e.s = racer.s;
    body.out = racer.state !== 'running';
    if (!racer.events.length) return;
    for (const event of racer.drain()) Race.#heard[event.type]?.(this, e, event);
  }

  // First and last person really racing, in metres along the course.
  #people() {
    const on = this.list.filter((e) => !e.bot && e.snap && !e.out && e.time === null && this.tick * DT - e.movedAt < AFK).map((e) => e.s);
    return on.length ? { first: Math.max(...on), last: Math.min(...on) } : null;
  }

  static #heard = {
    relic: (race, e, { index }) => e.bot.racer.give(race.#roll(e, index)),
    use: (race, e, { kind }) => race.#fire(e, kind),
    blocked: (race, e, { from, kind }) => race.emit({ type: 'blocked', id: e.id, from, kind }),
    gate: (race, e, { index, time }) => race.#pass(e, index, Math.round(time * 1000) / 1000),
    finish: (race, e, { time }) => race.#home(e, time),
  };

  // Everyone's latest motion, for the wire. A person we stopped hearing from is sent as fallen, not left hanging in the sky.
  snapshots() {
    const t = this.tick * DT * 1000;
    return this.list.filter((e) => !e.out && (e.bot || e.snap)).map((e) => {
      if (e.bot) return e.bot.snapshot(e.id, t);
      return e.time === null && t - e.snap.t > STALE * 1000 ? { ...e.snap, t, flags: FLAG.dead } : e.snap;
    });
  }
}

// The least time in seconds in which each gate can be reached from the grid.
function quickest(level) {
  let from = level.spawn, sum = 0;
  return level.gates.map(({ position }) => {
    sum += Math.max(0, position.distanceTo(from) - SLOP) / TOP_SPEED;
    from = position;
    return sum;
  });
}
