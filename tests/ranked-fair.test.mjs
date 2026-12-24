import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { BURST, FLIGHT } from '../src/core/constants.js';
import { rng } from '../src/core/noise.js';
import { ITEMS, LAST_CALL_MS } from '../src/net/protocol.js';
import { relicDeck } from '../src/net/ranked.js';
import { Racer } from '../src/race/Racer.js';
import { RACE_LIST } from '../src/world/courses.js';
import { Race } from '../server/Race.js';
import { castBots, ratedBot } from '../server/bots.js';
import { Levels } from '../server/levels.js';
import { level } from './server-kit.mjs';
import { service } from './ranked-kit.mjs';

const KINDS = Object.keys(ITEMS), SIX = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay'];
const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;

// ---- people, over the wire ----

// Six people in the air with a relic each that holds `kind`. `sides` has the three of each side in a team race.
function air(mode, kind, seed = 3) {
  const s = service({ seed }), all = SIX.map((name) => s.pilot(name, { mode }));
  s.find(...all);
  if (kind) s.hub.rooms.get(all[0].match.code).deck.fill(kind);
  s.start(...all);
  s.pass(5000);
  const teamOf = (c) => c.match.ranked.racers.find((r) => r.id === c.id).team;
  return { s, all, sides: [0, 1].map((team) => all.filter((c) => teamOf(c) === team)), hits: () => all[0].heard('strike').map((m) => m.to) };
}

test('a bolt passes teammates and takes the next opponent', () => {
  const { s, sides: [[me, near, far], [first, second, last]], hits } = air('team', 'bolt');
  s.at(me, 245);
  s.at(near, 260); s.at(far, 300);
  s.at(second, 340); s.at(first, 400); s.at(last, 100);
  me.say('grab', { index: 0 });
  assert.equal(me.last('item').kind, 'bolt');
  me.say('use', { kind: 'bolt' });
  assert.deepEqual(hits(), [second.id]);
});

test('a bolt with nobody but teammates in front hits nobody', () => {
  const { s, sides: [[me, near, far], opponents], hits } = air('team', 'bolt');
  s.at(me, 245);
  s.at(near, 260); s.at(far, 300);
  for (const c of opponents) s.at(c, 200);
  me.say('grab', { index: 0 });
  me.say('use', { kind: 'bolt' });
  assert.deepEqual([me.last('used').kind, hits()], ['bolt', []]);
});

test('a pulse leaves teammates alone', () => {
  const { s, sides: [[me, near, far], opponents], hits } = air('team', 'pulse');
  s.at(me, 245);
  s.at(near, 250); s.at(far, 240, 5);
  for (const c of opponents) s.at(c, 255);
  s.pass(50);
  me.say('grab', { index: 0 });
  me.say('use', { kind: 'pulse' });
  assert.deepEqual(hits().sort(), opponents.map((c) => c.id).sort());
});

test('alone everybody is an opponent', () => {
  const { s, all: [me, next, ...others], hits } = air('solo', 'bolt');
  s.at(me, 245);
  s.at(next, 260);
  for (const c of others) s.at(c, 300);
  me.say('grab', { index: 0 });
  me.say('use', { kind: 'bolt' });
  assert.deepEqual(hits(), [next.id]);
});

test('everybody gets the same relics in the same order, whatever their place, and whoever leads gets a ward for a bolt', () => {
  let swapped = 0;
  for (const mode of ['solo', 'team']) for (const seed of [1, 2, 3]) {
    const { s, all } = air(mode, null, seed), { deck } = s.hub.rooms.get(all[0].match.code), got = new Map(all.map((c) => [c, []]));
    all.forEach((c, i) => s.at(c, 250 - i * 8));
    for (const index of [2, 0, 1]) for (const c of all) {
      c.say('grab', { index });
      const { kind } = c.last('item');
      got.get(c).push(kind);
      c.say('use', { kind });
    }
    const [leader, ...others] = all;
    for (const c of others) assert.deepEqual(got.get(c), deck.slice(0, 3));
    assert.deepEqual(got.get(leader), deck.slice(0, 3).map((kind) => (kind === 'bolt' ? 'ward' : kind)));
    swapped += deck.slice(0, 3).includes('bolt');
  }
  assert.ok(swapped, 'a bolt was among them');
});

// ---- AI racers ----

// AI racers with these ratings on `map`. `person`: metres a second at which somebody drifts along, too high up to touch.
function field(map, elos, { seed = 1, teams = null, person = null, fair = true, items = true, skill = null } = {}) {
  const random = rng(seed), heard = [], cast = skill && castBots(skill, elos.length, random);
  const racers = elos.map((elo, i) => ({ id: 240 + i, slot: i, team: teams?.[i] ?? null, character: cast?.[i] ?? ratedBot(elo, random) })), deck = fair ? relicDeck(KINDS, rng(seed + 99)) : null;
  if (person) racers.push({ id: 1, slot: elos.length, character: null });
  const race = new Race({ level: map, racers, startAt: 200, limit: 240000, now: 0, random, fair, items, deck, emit: (m) => heard.push(m), tell() {} }), still = { x: 0, y: 0, z: 0 };
  for (let clock = 0; race.list.some((e) => e.bot && e.time === null) && clock < 240000;) {
    race.callEnds = Infinity;
    clock += 50;
    const t = clock - 200, s = Math.min((Math.max(0, t) / 1000) * person, map.track.length - 5);
    if (person) race.move(1, { id: 1, t, flags: 0, position: map.track.at(s, new Vector3()).add(new Vector3(0, 200, 0)), velocity: still, yaw: 0, s, flow: 0, left: still, right: still }, clock);
    race.step(clock);
  }
  return { race, deck, heard, times: elos.map((_, i) => race.entries.get(240 + i).time), of: (type) => heard.filter((m) => m.type === type) };
}

test('AI racers never hit a teammate, and without teams they hit anybody', () => {
  const side = (id) => id % 2, runs = (teams) => Array.from({ length: 12 }, (_, i) => field(level, [900, 1300, 1700, 2100, 1500, 1100], { seed: i + 1, teams })).flatMap(({ of }) => of('strike'));
  const team = runs([0, 1, 0, 1, 0, 1]), solo = runs(null);
  assert.ok(team.length > 10, `${team.length} hits`);
  assert.ok(team.every((m) => side(m.from) !== side(m.to)));
  assert.ok(solo.some((m) => side(m.from) === side(m.to)), 'or this would prove nothing');
});

const courses = RACE_LIST.filter((c) => c.id === 7), maps = new Levels({ courses, log: () => {} });
await maps.warm();
const lagoon = maps.get(7);

test('AI racers draw from the same deck as everybody else', () => {
  let used = 0;
  // Relics in a row are so close that somebody between two of them reaches both. That still is one relic.
  for (const seed of [3, 4]) {
    const { deck, of, race } = field(lagoon, [900, 1300, 1700, 2100, 1500, 1100], { seed });
    for (const { id } of race.list) of('used').filter((m) => m.id === id).forEach(({ kind }, i) => { used++; assert.ok(kind === deck[i] || (deck[i] === 'bolt' && kind === 'ward'), `relic ${i} of ${id} held a ${kind} and not a ${deck[i]}`); });
  }
  assert.ok(used > 20, `${used} relics`);
});

test('AI racers neither wait for a slow person nor hurry after a fast one, as bots in a custom lobby do', () => {
  const elos = [900, 1300, 1700], fly = (person, over) => field(lagoon, elos, { person, items: false, seed: 4, ...over }).times;
  const alone = fly(null);
  assert.deepEqual([fly(20), fly(75)], [alone, alone], 'to the millisecond');
  const custom = { fair: false, skill: 'mixed' }, [slow, fast] = [fly(20, custom), fly(75, custom)];
  assert.ok(mean(slow) > mean(fast) + 5, `behind a slow person ${slow}, after a fast one ${fast}`);
});

test('an AI racer with a better rating is faster', () => {
  // The one in the middle of three races, because anybody may have a bad day.
  const elos = [500, 1000, 1500, 2300], runs = [1, 2, 3].map((seed) => field(lagoon, elos, { seed }).times), times = elos.map((_, i) => runs.map((r) => r[i]).sort((a, b) => a - b)[1]);
  for (let i = 1; i < elos.length; i++) assert.ok(times[i] < times[i - 1] - 3, `${elos[i]} takes ${times[i]} s, ${elos[i - 1]} takes ${times[i - 1]} s`);
});

test('the last call leaves enough time for the slowest of a field that was drawn for one person', () => {
  const { times } = field(lagoon, [890, 945, 1000, 1055, 1110], { seed: 2 });
  assert.ok(Math.max(...times) - Math.min(...times) < LAST_CALL_MS / 1000, `${times}`);
});

// ---- the racer itself ----

const idle = () => ({ yaw: 0, moveX: 0, moveZ: 0, left: false, right: false, burst: false, eye: new Vector3(), aim: new Vector3(0, 0, -1) });
const flying = (options, z = -90) => {
  const run = new Racer(level, { human: true, ...options });
  run.begin();
  run.drain();
  run.flight.reset(new Vector3(0, 14, z), new Vector3(0, 0, -60));
  run.s = -z;
  run.nextGate = level.gates.filter((g) => g.s < run.s).length;
  return run;
};
const step = (run, n, each = () => {}) => { const seen = []; for (let i = 0; i < n; i++) { each(run); run.step(FLIGHT.STEP, idle()); seen.push(...run.drain().map((e) => e.type)); } return seen; };

test('in Ranked nobody gets help for being behind', () => {
  const far = (options) => { const run = flying(options); run.behind = 400; run.place = 6; run.boon = 1.7; return run; };
  // The wind at your back.
  for (const fair of [false, true]) assert.equal(step(far({ fair }), 3).includes('tailwind'), !fair, `fair: ${fair}`);
  // A Burst for everybody but the leader before the line.
  const last = level.gates.at(-2).s, surge = (fair) => { const run = flying({ fair }, 10 - last); run.place = 6; run.charges = 0; const seen = step(run, 60); assert.ok(seen.includes('gate')); return [seen.includes('surge'), run.charges]; };
  assert.deepEqual([surge(false), surge(true)], [[true, BURST.MAX_CHARGES], [false, 0]]);
  // A longer Gale.
  const gale = (options) => { const run = far(options); run.item = 'gale'; run.step(FLIGHT.STEP, { ...idle(), item: true }); return Math.round(run.gale); };
  assert.deepEqual([gale({ fair: false }), gale({ fair: true })], [4, 2]);
  // More Flow for the same things.
  const flow = (options) => { const run = far(options); run.gain(0.1); return Math.round(run.flow * 100) / 100; };
  assert.deepEqual([flow({ fair: false }), flow({ fair: true })], [0.17, 0.1]);
});

// How much Flow somebody at 60 m/s earns in two seconds from a rival who keeps this far to the side, above and ahead. There is
// no gate on the way.
const CLEAR = -200;
function earned(where, { team = 0, theirs = 0, out = false, speed = 60 } = {}) {
  const rival = { id: 3, team: theirs, position: new Vector3(), velocity: new Vector3(), s: 0, out }, run = flying({ team, fair: true, rivals: where ? [rival] : [] }, CLEAR);
  let sum = 0;
  run.gain = (amount) => { sum += amount; };
  const seen = step(run, 240, () => { run.flight.velocity.set(0, 0, -speed); if (where) rival.position.copy(run.flight.position).add(new Vector3(where[0], where[1], -where[2])); });
  return { sum, seen };
}

test('close to a teammate both fill Flow, whoever is in front, and nobody does near an opponent or alone', () => {
  for (const [where, what] of [[[20, 0, 0], 'beside'], [[20, 0, 30], 'ahead'], [[-20, 5, -30], 'behind'], [[0, 45, 0], 'above']]) {
    const { sum, seen } = earned(where);
    assert.ok(sum > 0.08 && sum < 0.09, `${what}: ${sum}`);
    assert.equal(seen.filter((type) => type === 'formation').length, 1, 'and it is said once');
    assert.equal(earned(where, { theirs: 1 }).sum, 0, `an opponent ${what}`);
  }
  assert.deepEqual([earned(null), earned([20, 0, 0], { team: null, theirs: null }), earned([20, 0, 0], { out: true }), earned([51, 0, 0]), earned([20, 0, 0], { speed: 35 })].map((e) => e.sum), [0, 0, 0, 0, 0], 'alone, without teams, with one who is down, too far away, too slow');
});

test('the wake of a teammate is worth half as much again as that of an opponent', () => {
  const wake = [0, 0, 25], opponent = earned(wake, { theirs: 1 }), mate = earned(wake), beside = earned([20, 0, 25]);
  assert.ok(opponent.sum > 0.15 && opponent.seen.includes('draft'));
  assert.ok(Math.abs((mate.sum - beside.sum) / opponent.sum - 1.5) < 1e-6, `${mate.sum}, of which formation is ${beside.sum}, against ${opponent.sum}`);
  // With both in front the teammate's counts, whoever comes first in the list.
  for (const order of [[0, 1], [1, 0]]) {
    const rivals = order.map((team, i) => ({ id: i + 3, team, position: new Vector3(), velocity: new Vector3(), s: 0, out: false })), run = flying({ team: 0, rivals }, CLEAR);
    let sum = 0;
    run.gain = (amount) => { sum += amount; };
    step(run, 240, () => { run.flight.velocity.set(0, 0, -60); for (const r of rivals) r.position.copy(run.flight.position).add(new Vector3(0, 0, -25)); });
    assert.ok(Math.abs(sum - mate.sum) < 1e-6, `${sum}`);
  }
});

test('formation and wakes fill Flow and never change how fast you are', () => {
  const rival = { id: 3, team: 0, position: new Vector3(), velocity: new Vector3(), s: 0, out: false }, run = flying({ team: 0, rivals: [rival] }), alone = flying({ team: 0 });
  step(run, 120, () => rival.position.copy(run.flight.position).addScaledVector(run.flight.velocity, 25 / run.flight.speed));
  step(alone, 120);
  assert.ok(run.flow > alone.flow + 0.05);
  assert.ok(Math.abs(run.flight.speed - alone.flight.speed) < 1e-9);
});
