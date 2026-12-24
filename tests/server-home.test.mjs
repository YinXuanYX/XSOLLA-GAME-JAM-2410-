// Whoever crosses the line is home. Racers fly every race map in the page's own class and report to the server's, over a line
// that lags, dies and comes back, with a clock that may be off. Atlantis once refused three finishes out of four, because its
// clash throws people faster than the server thought anybody could fly, and one refused ring cost them all that followed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLIGHT } from '../src/core/constants.js';
import { rng } from '../src/core/noise.js';
import { Pilot } from '../src/game/pilot.js';
import { Racer } from '../src/race/Racer.js';
import { RACE_LIST } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from '../server/levels.js';
import { Race } from '../server/Race.js';

const bakes = await readBakes(), START = 4200, PATIENCE = 30000;   // ms after crossing the line in which the page goes on saying so
const level = (course) => new Level(course, bakes[course.id]);

// Returns { crossed, time, refused }: seconds at which the page said it was home and which the server wrote down.
function fly(level, seed, trouble) {
  const r = rng(seed), fps = r.pick([144, 60, 30, 20]), lag = r.range(8, 140), ahead = trouble ? r.range(-900, 900) : r.range(-40, 40);
  // While a line is dying what is said on it is lost, and while the page dials again it waits.
  const cuts = trouble ? Array.from({ length: 2 }, () => { const a = r.range(5000, 80000), b = a + r.range(200, 4500); return { a, b, c: b + r.range(400, 3000), queue: [] }; }) : [];
  const wire = [], heard = [], hits = [r.range(8, 40), r.range(40, 80)], racer = new Racer(level, { slot: seed % 8, human: true, shared: true }), pilot = new Pilot(racer, { skill: r(), seed });
  const race = new Race({ level, racers: [{ id: 1, slot: seed % 8, character: null }], startAt: START, limit: 400000, now: 0, random: rng(seed), emit: (m) => heard.push(m), tell: (_, m) => heard.push(m) }), e = race.entries.get(1);
  let at = 0, last = 0, sent = 0, said = 0, left = 0, tick = 0, crossed = null, rings = 0;
  const say = (type, data) => {
    const cut = cuts.find((c) => at >= c.a && at < c.c);
    if (!cut) wire.push([last = Math.max(last, at + lag + r() ** 6 * 250), type, data]);
    else if (at >= cut.b && type !== 'move') cut.queue.push([type, data]);
  };
  while (e.time === null && at < 330000 && !(crossed && at > said + PATIENCE)) {
    const ms = r() < 0.002 ? r.range(80, 700) : 1000 / fps, clock = (at += ms) + ahead - START;
    if (racer.state === 'grid' && clock >= 0) racer.begin();
    if (racer.state !== 'grid' && !crossed) racer.time = Math.max(0, clock / 1000);
    for (const m of heard.splice(0)) if (m.type === 'clashAt' && racer.clash) racer.clash.at = m.at;
    if (clock / 1000 > hits[0]) { hits.shift(); racer.strike('bolt', 9); }
    for (left += Math.min(0.1, ms / 1000); left >= FLIGHT.STEP; left -= FLIGHT.STEP) racer.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    for (const event of racer.drain()) {
      if (event.type === 'gate' && !event.gate.finish) { rings++; say('gate', { index: event.index, t: event.time }); }
      if (event.type === 'finish') { crossed = event.time; said = at; say('finish', { t: crossed }); }
    }
    for (const c of cuts) if (!c.back && at >= c.c) { c.back = true; wire.push([last = Math.max(last, at + lag), 'back']); for (const [type, data] of c.queue) say(type, data); if (crossed) say('finish', { t: crossed }); }
    if (at - sent >= 50) {
      sent = at;
      const { position, velocity } = racer.flight;
      say('move', { id: 1, t: clock, flags: 0, position: position.clone(), velocity: velocity.clone(), yaw: 0, s: racer.s, flow: 0, left: position, right: position });
    }
    while (wire.length && wire[0][0] <= at) {
      const [now, type, data] = wire.shift();
      if (type === 'back') { race.drop(1); race.back(1, now); } else race[type](1, data, now);
    }
    while (tick * 50 <= at) race.step(tick++ * 50);
  }
  return { crossed, time: e.time, refused: rings - e.gates };
}

for (const course of RACE_LIST) test(`${course.name}: whoever crosses the line is home, with their own time`, () => {
  const map = level(course), flights = course.clash ? 8 : 1;
  for (let seed = 1; seed <= flights; seed++) {
    const { crossed, time, refused } = fly(map, course.id * 100 + seed, false);
    assert.ok(crossed, 'the racer got there');
    assert.equal(refused, 0, 'every ring counted');
    assert.ok(Math.abs(time - crossed) < 0.05, `home after ${crossed} s, written down as ${time}`);
  }
  const bad = fly(map, course.id * 100 + 50, true);
  assert.ok(bad.crossed && bad.time !== null, `crossed the line at ${bad.crossed} on a bad line and was never counted`);
  assert.ok(Math.abs(bad.time - bad.crossed) < 21, `home after ${bad.crossed} s, written down as ${bad.time}`);
});
