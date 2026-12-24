import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { clamp } from '../src/core/noise.js';
import { BOLT_REACH, FLAG, GRACE_SECONDS, LAST_CALL_MS, POINTS, PULSE_REACH, rollItem } from '../src/net/protocol.js';
import { relicFor } from '../src/net/ranked.js';
import { Bot } from './bots.js';
import { impactTime } from '../src/race/Clash.js';

const DT = FLIGHT.STEP;
const MAX_STEPS = 240;           // after a stall the bots catch up over a few ticks
const THINK_EVERY = 30;          // steps
const TOP_SPEED = 110, SLOP = 60; // the cap is 98 m/s, a launch can pass it for a moment, a gate can be missed wide
const BRAKE = 160;               // m/s lost a second above the cap, as in Flight.step
const EARLY = 0.35, LATE = 2.5;  // seconds a clock may be ahead, a message may be behind
export const AWAY = 20;          // seconds a dropped player's seat is kept
const AFK = 10;                  // seconds without progress after which bots stop waiting for a person
const RELIC_NEAR = 160;          // metres
const WIDE = 75;                 // metres before a gate at which passing it already counts, with some to spare
const ASTRAY = 300;              // metres from the course beyond which a position is made up
const TRAIL = { every: 0.1, keep: 300 }; // what we remember of a person's way, half a minute of it
const PHOTO = 0.35;              // seconds behind the winner that still make a photo finish
const CHEER = 2000;              // ms the last one home gets to enjoy it
const STALE = 2;                 // seconds without motion after which a person is taken out of the air
const GLIDE = 1.5;               // seconds a bot sails on behind the line
const RESENT = 5;                // seconds a returning player has to report what happened while they were away

// One race from the grid to the last racer home. It knows racers, not rooms or sockets.
// `emit(message)` goes to everyone, `tell(id, message)` to one person.
export class Race {
  // racers: [{ id, slot, character, team }]. A racer without a character is a person. limit: the longest race in ms.
  // items: whether relics hold anything. Without them nobody can pick one up.
  // fair: the rules of Ranked. Nobody gets help for being behind, and bots fly their own race. deck: what each relic holds then.
  constructor({ level, racers, startAt, limit, now, random, emit, tell, items = true, fair = false, deck = null }) {
    Object.assign(this, { level, startAt, limit, random, emit, tell, items, fair, deck });
    this.tick = Math.ceil((now - startAt) / 1000 / DT);
    this.length = level.track.length;
    this.least = quickest(level);
    this.entries = new Map(racers.map(({ id, slot, character, team = null }) => [id, {
      id, team, here: true, out: false, time: null, gates: 0, gateAt: 0, told: 0, gap: false, home: null, backAt: -Infinity,
      item: null, taken: new Set(), snap: null, trail: [], s: 0, best: 0, movedAt: 0, hitAt: -Infinity, hits: new Set(), landed: 0, halfway: null,
      body: { id, team, position: level.gridAt(slot).clone(), velocity: new Vector3(), s: 0, out: !character },
      slot, character, bot: null,
    }]));
    this.list = [...this.entries.values()];
    this.now = now;
    this.callEnds = Infinity;  // server time of the last call, fixed by the first one home
    this.homeAt = -Infinity;
    for (const e of this.list) {
      if (e.character) e.bot = new Bot({ level, slot: e.slot, rivals: this.list.filter((o) => o !== e).map((o) => o.body), character: e.character, random, items, fair, team: e.team });
    }
  }

  get over() { return this.list.every((e) => e.out || e.time !== null) && this.now - this.homeAt >= CHEER; }

  // Server time at which the race is called off.
  get endsAt() {
    return Math.min(this.startAt + this.limit, this.callEnds);
  }

  // Finishers by time, then those still flying by distance, then those who left.
  standings() {
    const rank = (e) => (e.time !== null ? 0 : e.out ? 2 : 1);
    return [...this.list].sort((a, b) => rank(a) - rank(b) || (a.time !== null ? a.time - b.time : b.s - a.s));
  }

  results() {
    const awards = this.awards();
    return this.standings().map((e, i) => ({ id: e.id, place: i + 1, time: e.time, gained: (e.time === null ? 0 : POINTS[i] ?? 0) + awards.filter((a) => a.id === e.id).length }));
  }

  // [{ id, kind }], at most one of each kind. Between equals it goes to whoever finished further back.
  awards() {
    const order = this.standings(), out = [];
    const give = (kind, value, least) => {
      const best = order.filter((e) => !e.out).reduce((a, e, i) => { const v = value(e, order.indexOf(e)); return v >= least && v >= (a?.v ?? 0) ? { e, v } : a; }, null);
      if (best) out.push({ id: best.e.id, kind });
    };
    give('hits', (e) => e.landed, 2);
    give('climb', (e, i) => (e.time === null || e.halfway === null ? 0 : e.halfway - (i + 1)), 2);
    const [first, second] = order;
    if (second?.time != null && second.time - first.time <= PHOTO) out.push({ id: second.id, kind: 'photo' });
    return out;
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
    if (this.clash) this.tell(id, this.clash);
    if (e.item) this.tell(id, { type: 'item', kind: e.item });
  }

  // Their page is new and stands on the grid. This puts them back at their last gate.
  resume(id) {
    if (this.clash) this.tell(id, this.clash);
    const e = this.#flying(id);
    if (e?.snap) this.tell(id, { type: 'resume', gates: e.gates, item: e.item });
  }

  move(id, snap, now) {
    const e = this.entries.get(id), late = now - this.startAt - snap.t;
    if (!e || e.out || late < -1500 || late > 10000) return; // anything else is from another race
    snap.id = id;
    snap.s = clamp(snap.s, 0, this.length);
    if (e.time === null && this.level.track.at(snap.s, _at).distanceTo(_seen.copy(snap.position)) > ASTRAY) return;
    const t = snap.t / 1000, last = e.trail.at(-1);
    if (t > 0 && (!last || t - last.t >= TRAIL.every)) {
      e.trail.push({ t, s: snap.s });
      if (e.trail.length > TRAIL.keep) e.trail.shift();
    }
    snap.flags = e.time === null ? snap.flags & ~FLAG.finished : snap.flags | FLAG.finished;
    e.snap = snap;
    e.s = snap.s;
    if (e.here && !(snap.flags & FLAG.dead) && late < 500) this.#arm(e, snap.velocity, t);
    if (e.s > e.best + 5) { e.best = e.s; e.movedAt = this.tick * DT; }
  }

  // One attack per room. Only racers past the entry checkpoint can arm it.
  #arm(e, velocity, time) {
    const plan = this.level.course.clash;
    if (!plan || this.clash || e.s < plan.trigger || e.time !== null || e.out) return;
    if (this.level.gates[e.gates]?.s < plan.trigger) return;
    const speed = this.level.track.tangent(e.s, _at).dot(velocity);
    const at = impactTime(plan, e.s, speed, time);
    this.clash = { type: 'clashAt', at, startAt: this.startAt };
    for (const other of this.list) if (other.bot) other.bot.racer.clash.at = at;
    this.emit(this.clash);
  }

  // They are told in order. One that we do not believe is not counted, but the next one still can be.
  gate(id, { index, t }, now) {
    const e = this.#flying(id);
    if (!e || index < e.gates || index >= this.least.length || (index > e.told && !e.gap)) return;
    e.told = Math.max(e.told, index + 1);
    if (this.#possible(e, index, t, now)) this.#pass(e, index, t);
  }

  finish(id, { t }, now) {
    const e = this.#flying(id);
    if (!e || e.home || (e.told < this.least.length - 1 && !e.gap)) return;
    e.home = { t, sure: this.#possible(e, this.least.length - 1, t, now) };
    this.#land(e, now);
  }

  // Counts a finish as soon as it can be true. For an honest one that is at once, with the time they say. If we were wrong
  // about their way or their clock they are home by our own clock, but nobody who crossed the line is left hanging behind it.
  #land(e, now) {
    const { t, sure } = e.home, last = this.least.length - 1, clock = (now - this.startAt) / 1000, line = this.level.gates[last].s, end = (this.endsAt - this.startAt) / 1000;
    if (!e.snap || t > end) return;
    // Wherever we last saw them short of the line, they still had to fly the rest, and the same goes for their last gate.
    const short = e.trail.findLast((p) => p.s < line - WIDE);
    const soonest = Math.max(e.gateAt + this.least[last] - (e.gates ? this.least[e.gates - 1] : 0), short ? short.t + (line - WIDE - short.s) / TOP_SPEED : 0);
    if (soonest > Math.min(clock + EARLY, end)) return;
    this.#arrive(e, sure ? clamp(Math.max(t, soonest), clock - (now - e.backAt < RESENT * 1000 ? AWAY : LATE), clock) : Math.min(clock, end), now);
  }

  // Nobody passes a gate in the future, faster than a straight line at full speed, or without having flown there.
  #possible(e, index, t, now) {
    const from = e.gates ? this.least[e.gates - 1] : 0;
    if (!e.snap) return false;
    const seen = e.trail.findLast((p) => p.t <= t + TRAIL.every) ?? { t: 0, s: 0 };
    if (seen.s + Math.max(0, t - seen.t) * TOP_SPEED < this.level.gates[index].s - WIDE) return false;
    return t * 1000 <= Math.min(now - this.startAt + EARLY * 1000, this.endsAt - this.startAt) && t - e.gateAt >= this.least[index] - from;
  }

  // Always answers, or the slot of an honest player would spin for the rest of the race.
  grab(id, { index }, now) {
    const e = this.#flying(id), relic = this.level.relics[index];
    const flown = e?.snap ? Math.max(0, (now - this.startAt - e.snap.t) / 1000) * TOP_SPEED : 0;
    if (!this.items || !e || !relic || e.item || e.taken.has(index) || relic.s < e.s - RELIC_NEAR || relic.s > e.s + flown + RELIC_NEAR) return this.tell(id, { type: 'item', kind: null });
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
    e.gates = e.told = index + 1;
    e.gateAt = t;
    e.gap = false;
    this.emit({ type: 'gate', id: e.id, index, t });
  }

  #arrive(e, time, now) {
    e.time = Math.round(time * 1000) / 1000;
    e.s = this.length;
    e.body.out = true;
    if (e.snap) e.snap.flags |= FLAG.finished;
    this.homeAt = now;
    this.callEnds = Math.min(this.callEnds, now + (this.level.course.lastCall ?? LAST_CALL_MS));
    // A faster time can arrive after a slower one. Then the others hear their new place.
    for (const o of [e, ...this.list.filter((o) => o.time > e.time)]) this.emit({ type: 'finish', id: o.id, t: o.time, place: 1 + this.list.filter((p) => p.time !== null && p.time < o.time).length });
  }

  #roll(e, index) {
    e.taken.add(index);
    // By the furthest point reached, which nobody can talk down.
    const racing = this.list.filter((o) => !o.out).sort((a, b) => (b.time !== null) - (a.time !== null) || b.best - a.best), rank = racing.indexOf(e);
    return (e.item = this.deck ? relicFor(this.deck, e.taken.size - 1, rank === 0) : rollItem(rank, racing.length, this.random(), this.behind(e)));
  }

  // Metres to the next racer ahead who is still flying, 0 for the first of them.
  behind(e) {
    const ahead = this.list.filter((o) => o !== e && !o.out && o.time === null && o.best > e.best).map((o) => o.best - e.best);
    return ahead.length ? Math.min(...ahead) : 0;
  }

  #fire(e, kind) {
    e.item = null;
    this.emit({ type: 'used', id: e.id, kind });
    for (const target of this.targets(e, kind)) {
      target.hitAt = this.tick * DT;
      this.emit({ type: 'strike', from: e.id, to: target.id, kind });
      e.landed++;
      if (target.bot) target.bot.racer.strike(kind, e.id);
      else target.hits.add(`${e.id} ${kind}`);
    }
  }

  // Who a relic would hit right now. Someone who is down, or whose tab is hidden, is not worth a bolt. A teammate is never hit.
  targets(e, kind) {
    const up = (o) => (o.bot ? o.bot.racer.state === 'running' : o.snap && !(o.snap.flags & FLAG.dead) && this.tick * DT - o.snap.t / 1000 <= STALE);
    const others = this.list.filter((o) => o !== e && (e.team === null || o.team !== e.team) && !o.out && o.time === null && o.here && up(o) && this.tick * DT - o.hitAt > GRACE_SECONDS);
    if (kind === 'pulse') return others.filter((o) => o.body.position.distanceTo(e.body.position) <= PULSE_REACH);
    if (kind !== 'bolt') return [];
    const ahead = others.filter((o) => o.s > e.s && o.s - e.s <= BOLT_REACH);
    return ahead.length ? [ahead.reduce((a, b) => (b.s < a.s ? b : a))] : [];
  }

  // ---- time ----

  // Flies the bots up to `now` in fixed steps. The signal comes at step 0 whatever the caller's rhythm.
  step(now) {
    this.now = now;
    for (const e of this.list) if (e.home && e.time === null && !e.out) this.#land(e, now);
    for (const e of this.list) if (e.halfway === null && e.s > this.length / 2) e.halfway = 1 + this.list.filter((o) => o !== e && (o.time !== null || o.s > e.s)).length;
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
    if ((this.tick + e.slot * 4) % THINK_EVERY === 0) bot.think({ people: this.fair ? null : this.#people(), length: this.length, targets: (kind) => this.targets(e, kind).map((o) => ({ bot: Boolean(o.bot), struck: this.tick * DT - o.hitAt })) });
    bot.step(DT);
    if ((this.tick + e.slot) % THINK_EVERY === 0) { racer.behind = this.behind(e); racer.place = 1 + this.list.filter((o) => o.time !== null || o.s > e.s).length; }
    body.position.copy(racer.flight.position);
    body.velocity.copy(racer.flight.velocity);
    body.s = e.s = racer.s;
    e.best = Math.max(e.best, e.s);
    body.out = racer.state !== 'running';
    if (!body.out) this.#arm(e, body.velocity, racer.time);
    if (!racer.events.length) return;
    for (const event of racer.drain()) Race.#heard[event.type]?.(this, e, event);
  }

  // First and last person really racing, in metres along the course.
  #people() {
    const on = this.list.filter((e) => !e.bot && e.snap && !e.out && e.time === null && this.tick * DT - e.movedAt < AFK).map((e) => e.s);
    return on.length ? { first: Math.max(...on), last: Math.min(...on) } : null;
  }

  static #heard = {
    // Two of them can be within reach at once. As with people only the first counts, or the second would skip one of the deck.
    relic: (race, e, { index }) => { if (!e.item) e.bot.racer.give(race.#roll(e, index)); },
    use: (race, e, { kind }) => race.#fire(e, kind),
    blocked: (race, e, { from, kind }) => race.emit({ type: 'blocked', id: e.id, from, kind }),
    gate: (race, e, { index, time }) => race.#pass(e, index, Math.round(time * 1000) / 1000),
    finish: (race, e, { time }) => race.#arrive(e, time, race.now),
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

const _at = new Vector3(), _seen = new Vector3();

// Metres that the wave of a clash can carry somebody further than they could fly in the same time.
function carried({ recoilSpeed }) {
  let speed = recoilSpeed + FLIGHT.HARD_CAP, extra = 0;
  for (; speed > TOP_SPEED; speed -= (BRAKE + speed * FLIGHT.DRAG) * DT) extra += (speed - TOP_SPEED) * DT;
  return extra;
}

// The least time in seconds in which each gate can be reached from the grid. A leap in the line takes no time.
export function quickest(level) {
  const { track } = level, { clash } = level.course;
  let from = level.spawn, last = 0, sum = 0, free = clash ? carried(clash) : 0;
  return level.gates.map(({ position, s }) => {
    let way = 0;
    for (const leap of track.leaps) if (leap.s > last && leap.s < s) { way += leap.from.distanceTo(from); from = track.at(leap.s + track.step); }
    way += position.distanceTo(from);
    for (const d of level.dials) if (d.s > last && d.to < s) way = Math.min(way, d.position.distanceTo(from) + position.distanceTo(track.at(d.to)));
    way = Math.max(0, way - SLOP);
    if (free && s > clash.trigger) { const gift = Math.min(free, way); free -= gift; way -= gift; }
    sum += way / TOP_SPEED;
    from = position;
    last = s;
    return sum;
  });
}
