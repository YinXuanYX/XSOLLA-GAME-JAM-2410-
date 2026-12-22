// Flies whole races headless with the real server rules and counts what happens in them.
// node tools/matches.mjs [--level mixed] [--people 0.5,0.7] [--seats 6] [--races 12] [--maps 1,2,3] [--noband] [--json]
// --people lists the Pilot skill of each person. The other seats are bots of that level, like in a room.
// A person flies with a Racer and the lag of a real line, uses relics after about a second, and aims at lanterns only,
// so tows are happy accidents. `~0.5` is a person who also goes for a rival when one is well placed.
// `0+0.8` is a beginner who also hesitates that many seconds before every hook.
import { Levels } from '../server/levels.js';
import { castBots } from '../server/bots.js';
import { Race } from '../server/Race.js';
import { Racer } from '../src/race/Racer.js';
import { Pilot, eyeFor } from '../src/game/pilot.js';
import { FLAG } from '../src/net/protocol.js';
import { rng } from '../src/core/noise.js';
import { Vector3 } from 'three';

const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const people = opt('people', '0.5').split(',').filter(Boolean), seats = Number(opt('seats', 6)), races = Number(opt('races', 12));
const maps = opt('maps', '1,2,3').split(',').map(Number), kind = opt('level', 'mixed'), json = process.argv.includes('--json'), noitems = process.argv.includes('--noitems');
const levels = new Levels({ log() {} });
await levels.warm();

const CATCH_UP = 0.7; // as in RaceMode
const DT = 1 / 120, LAG = Math.round(0.06 / DT);
const _v = new Vector3();

class Person {
  constructor(level, slot, race, id, spec, seed) {
    this.hunter = spec[0] === '~';
    [this.skill, this.pause = 0] = spec.replace('~', '').split('+').map(Number);
    this.id = id;
    this.race = race;
    this.rivals = race.list.filter((e) => e.id !== id).map((e) => e.body);
    this.racer = new Racer(level, { slot, rivals: this.rivals, human: true });
    this.pilot = new Pilot(this.racer, { skill: this.skill, seed });
    this.random = rng(seed + 7);
    this.held = 0;
    this.tow = null;
    this.reflex = 0.1 + this.random() * 0.4 + (1 - this.skill) * 0.4;
    this.counts = {};
  }

  // A rival in reach, near where the pilot looks, that is worth a hook.
  #prey() {
    const { racer, pilot } = this, p = racer.flight.position;
    if (racer.state !== 'running' || racer.jam > 0) return null;
    for (const r of this.rivals) {
      if (r.out || racer.clock - (racer.rested.get(r.id) ?? -9) < 3 || r.s < racer.s + 10) continue;
      const d = r.position.distanceTo(p);
      if (d < 20 || d > 90) continue;
      _v.subVectors(r.position, pilot.input.eye).normalize();
      if (_v.dot(pilot.input.aim) > Math.cos(0.6) && !racer.level.solids.blocked(p, r.position, 4)) return r;
    }
    return null;
  }

  step(dt, tick, now) {
    const { racer, pilot, race, counts } = this;
    const had = pilot.side, input = pilot.step(dt);
    if (had && !pilot.side) pilot.wait += this.pause * (0.5 + this.random());
    if (this.hunter && !this.tow && !pilot.side && (this.tow = this.#prey())) this.towFor = 0;
    if (this.tow) {
      // Turn to the rival at the wrist speed of the pilot, press, hold until the slingshot lets go.
      pilot.side = null; pilot.wait = 0.15;
      const t = this.tow, d = _v.subVectors(t.position, input.eye);
      const k = 1 - Math.exp(-pilot.turn * dt), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      pilot.yaw = wrap(pilot.yaw + wrap(Math.atan2(-d.x, -d.z) - pilot.yaw) * k);
      pilot.pitch += (Math.atan2(d.y, Math.hypot(d.x, d.z)) - pilot.pitch) * k;
      input.yaw = pilot.yaw; input.pitch = pilot.pitch;
      eyeFor(racer.flight.position, pilot.yaw, pilot.pitch, input.eye, input.aim);
      this.towFor += dt;
      const hooked = racer.tow.right;
      if (hooked) this.on = true;
      input.left = false;
      input.right = hooked || _v.normalize().dot(input.aim) > Math.cos(0.08);
      if ((this.on && !hooked) || this.towFor > 2.2 || t.out) { this.tow = null; this.on = false; input.right = false; }
    }
    if (racer.state === 'grid' || racer.sinceGo < this.reflex) { input.left = input.right = false; }
    if (racer.item && racer.item !== 'rolling') this.held += dt; else this.held = 0;
    input.item = !noitems && this.held > 0.8 + (1 - this.skill) && (racer.item === 'ward' || racer.item === 'gale' || race.targets(race.entries.get(this.id), racer.item).length > 0);
    if (tick % 12 === 0) { const order = race.standings(); racer.place = 1 + order.findIndex((e) => e.id === this.id); racer.boon = 1 + CATCH_UP * (racer.place - 1) / Math.max(1, order.length - 1); racer.behind = race.behind(race.entries.get(this.id)); }
    racer.step(dt, input);
    for (const e of racer.drain()) {
      counts[e.type] = (counts[e.type] ?? 0) + 1;
      if (e.type === 'gate') race.gate(this.id, { index: e.index, t: e.time }, now);
      if (e.type === 'finish') race.finish(this.id, { t: e.time }, now);
      if (e.type === 'relic') race.grab(this.id, { index: e.index }, now);
      if (e.type === 'use') { counts[`use ${e.kind}`] = (counts[`use ${e.kind}`] ?? 0) + 1; race.use(this.id, { kind: e.kind }); }
      if (e.type === 'blocked') race.blocked(this.id, { from: e.from, kind: e.kind });
    }
    if (tick % 6 === 0) {
      const f = racer.flight, flags = (racer.state === 'dead' ? FLAG.dead : 0) | (racer.jam > 0 ? FLAG.jam : 0);
      race.move(this.id, { t: tick * DT * 1000, flags, position: f.position.clone(), velocity: f.velocity.clone(), yaw: pilot.yaw, s: racer.s, flow: racer.flow, left: f.hooks.left.anchor.clone(), right: f.hooks.right.anchor.clone() }, now);
    }
  }
}

function play(map, seed) {
  const level = levels.get(map), random = rng(seed), cast = castBots(kind, Math.max(0, seats - people.length), random);
  const slots = Array.from({ length: seats }, (_, i) => i);
  for (let i = seats - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  const racers = slots.map((slot, id) => ({ id, slot, character: id < people.length ? null : cast[id - people.length] }));
  const log = { hits: [], uses: [] }, persons = [], mail = [];
  let now = 0;
  const race = new Race({
    level, racers, startAt: 0, limit: 240000, now: 0, random,
    emit: (m) => {
      if (m.type === 'used') log.uses.push({ t: now / 1000, ...m });
      if (m.type !== 'strike') return;
      log.hits.push({ t: now / 1000, from: m.from, to: m.to, kind: m.kind });
      if (m.to < people.length) mail.push({ at: now + 60, run: () => persons[m.to].racer.strike(m.kind, m.from) });
    },
    tell: (id, m) => mail.push({ at: now + 90, run: () => { const { racer } = persons[id]; if (m.kind) racer.give(m.kind); else if (racer.item === 'rolling') racer.item = null; } }),
  });
  for (let i = 0; i < people.length; i++) persons.push(new Person(level, slots[i], race, i, people[i], seed * 31 + i));
  for (const p of persons) p.racer.begin();
  const track = [], bots = race.list.filter((e) => e.bot), watch = new Map(bots.map((e) => [e.id, {}]));
  for (const e of bots) { const { drain } = e.bot.racer, w = watch.get(e.id); e.bot.racer.drain = function () { const out = drain.call(this); for (const x of out) w[x.type] = (w[x.type] ?? 0) + 1; return out; }; }
  let places = null, changes = 0, mine = 0, leads = 0, leader = null, draft = 0, near = 0, reach = 0, alone = 0, live = 0, tail = [];
  for (let tick = 1; !race.over && now < race.endsAt; tick++) {
    now = tick * DT * 1000;
    for (let i = 0; i < mail.length; i++) if (mail[i].at <= now) mail.splice(i--, 1)[0].run();
    for (const p of persons) if (p.racer.state !== 'finished') p.step(DT, tick, now);
    if (tick % 6 === 0) race.step(now);
    if (tick % 12 === 0) {
      const order = race.standings().map((e) => e.id), t = now / 1000;
      if (places && t > 3) {
        for (let i = 0; i < seats; i++) if (order[i] !== places[i]) changes += 0.5;
        if (order.indexOf(0) !== places.indexOf(0)) mine++;
        if (order[0] !== leader) leads++;
      }
      places = order; leader = order[0];
      const me = persons[0]?.racer;
      if (me && me.state === 'running') {
        live++;
        if (me.draft === 1) draft++;
        const gaps = race.list.filter((e) => e.id !== 0 && !e.body.out).map((e) => e.body.position.distanceTo(me.flight.position));
        if (Math.min(...gaps) < 60) near++;
        if (Math.min(...gaps) > 150) alone++;
        for (const r of me.rivals) {
          const d = r.position.distanceTo(me.flight.position);
          if (!r.out && d > 12 && d < 95 && _v.subVectors(r.position, me.flight.position).normalize().dot(persons[0].pilot.input.aim) > Math.cos(0.6)) { reach++; break; }
        }
      }
      if (tick % 120 === 0) { const s = race.list.map((e) => (e.time !== null ? race.length : e.s)), sorted = [...s].sort((a, b) => b - a); track.push({ t, s, spread: sorted[0] - sorted.at(-1), lead: sorted[0] - sorted[1] }); }
    }
  }
  return { map, race, track, log, persons, watch, changes, mine, leads, draft: draft / live, near: near / live, reach: reach / live, alone: alone / live, results: race.results(), took: now / 1000 };
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1), f = (v, d = 1) => (v ?? 0).toFixed(d);
const all = [];
for (const map of maps) for (let i = 0; i < races; i++) all.push(play(map, 1000 * map + i));
const row = (name, set) => {
  const out = {};
  const finishers = (r) => r.results.filter((x) => x.time !== null).map((x) => x.time);
  out['winner time'] = mean(set.map((r) => finishers(r)[0]));
  out['race over at'] = mean(set.map((r) => r.took));
  out['2nd behind winner s'] = mean(set.map((r) => finishers(r)[1] - finishers(r)[0]));
  out['last home behind winner s'] = mean(set.map((r) => finishers(r).at(-1) - finishers(r)[0]));
  out['not home per race'] = mean(set.map((r) => seats - finishers(r).length));
  out['places swapped per race'] = mean(set.map((r) => r.changes));
  out['lead changes per race'] = mean(set.map((r) => r.leads));
  out['half time leader wins %'] = 100 * mean(set.map((r) => { const h = r.track[Math.floor(finishers(r)[0] / 2)]; return h.s.indexOf(Math.max(...h.s)) === r.results[0].id ? 1 : 0; }));
  out['half time last ends top half %'] = 100 * mean(set.map((r) => { const h = r.track[Math.floor(finishers(r)[0] / 2)]; return r.results.findIndex((x) => x.id === h.s.indexOf(Math.min(...h.s))) < seats / 2 ? 1 : 0; }));
  for (const at of [10, 20, 30, 40]) out[`spread first to last at ${at}s m`] = mean(set.map((r) => r.track[at - 1]?.spread ?? NaN).filter(Number.isFinite));
  people.forEach((spec, i) => {
    const res = set.map((r) => r.results.find((x) => x.id === i));
    out[`P${i} mean place`] = mean(res.map((x) => x.place));
    out[`P${i} wins %`] = 100 * mean(res.map((x) => (x.place === 1 ? 1 : 0)));
    out[`P${i} not home %`] = 100 * mean(res.map((x) => (x.time === null ? 1 : 0)));
    out[`P${i} time`] = mean(res.filter((x) => x.time !== null).map((x) => x.time));
    for (const e of ['relic', 'use gale', 'use bolt', 'use pulse', 'use ward', 'struck', 'blocked', 'tow', 'slingshot', 'draft', 'launch', 'crash', 'respawn', 'burst', 'hook', 'gate']) out[`P${i} ${e}`] = mean(set.map((r) => r.persons[i].counts[e] ?? 0));
  });
  if (people.length) {
    out['P0 own place changes'] = mean(set.map((r) => r.mine));
    out['P0 % time in full slipstream'] = 100 * mean(set.map((r) => r.draft));
    out['P0 % time rival < 60 m'] = 100 * mean(set.map((r) => r.near));
    out['P0 % time rival hookable near aim'] = 100 * mean(set.map((r) => r.reach));
    out['P0 % time nobody < 150 m'] = 100 * mean(set.map((r) => r.alone));
  }
  for (const k of ['gale', 'bolt', 'pulse', 'ward']) out[`all uses ${k}`] = mean(set.map((r) => r.log.uses.filter((u) => u.kind === k).length));
  out['all hits'] = mean(set.map((r) => r.log.hits.length));
  out['pulses that hit nobody %'] = 100 * (1 - (new Set(set.flatMap((r, i) => r.log.hits.filter((h) => h.kind === 'pulse').map((h) => `${i} ${h.t} ${h.from}`))).size / (set.flatMap((r) => r.log.uses.filter((u) => u.kind === 'pulse')).length || 1)));
  const bots = set.flatMap((r) => [...r.watch.values()]);
  for (const e of ['tow', 'draft', 'launch', 'respawn', 'relic']) out[`per bot ${e}`] = mean(bots.map((w) => w[e] ?? 0));
  return [name, out];
};
const rows = [...maps.map((m) => row(`map ${m}`, all.filter((r) => r.map === m))), ...(maps.length > 1 ? [row('all', all)] : [])];
if (json) console.log(JSON.stringify(Object.fromEntries(rows)));
else {
  console.log(`${kind} bots, people ${people.join(' ')}, ${seats} seats, ${races} races a map`);
  console.log(''.padEnd(36) + rows.map(([n]) => n.padStart(9)).join(''));
  for (const k of Object.keys(rows[0][1])) console.log(k.padEnd(36) + rows.map(([, o]) => f(o[k]).padStart(9)).join(''));
}
