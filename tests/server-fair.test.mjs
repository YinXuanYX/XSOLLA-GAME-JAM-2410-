// Written by an independent reviewer who set out to break the race server. Each of these once failed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Hub } from '../server/Hub.js';
import { Race } from '../server/Race.js';
import { Levels } from '../server/levels.js';
import { newCode } from '../server/codes.js';
import { FLAG, MOTION, VERSION, cleanName, packMotion } from '../src/net/protocol.js';
import { rng } from '../src/core/noise.js';
import { COURSES } from '../src/world/courses.js';
import { level, table } from './server-kit.mjs';

const V0 = { x: 0, y: 0, z: 0 };
function hubKit() {
  let clock = 1e6;
  const hub = new Hub({ levels: { maps: [5, 6, 7], get: () => level, warm() {} }, now: () => clock, random: rng(3), log: () => {} });
  const dial = (address = 'a') => {
    const c = { inbox: [], closed: null };
    c.client = hub.open({ send: (d) => c.inbox.push(typeof d === 'string' ? JSON.parse(d) : d), close: (code) => { c.closed = code; }, kill() {}, bufferedAmount: 0 }, address);
    c.say = (type, f = {}) => hub.receive(c.client, JSON.stringify({ type, ...f }), false);
    c.last = (type) => c.inbox.filter((m) => m.type === type).at(-1);
    c.say('hello', { v: VERSION, name: 'X', color: 1 });
    return c;
  };
  return { hub, dial, get now() { return clock; }, pass(ms, step = 50) { for (const end = clock + ms; clock < end;) { clock += step; hub.tick(); } } };
}

// ---- cheating ----

test('a script that never leaves the grid cannot win', async () => {
  const levels = new Levels({ courses: [COURSES[1]], log() {} });
  await levels.warm();
  const map = levels.get(1), startAt = 0, sent = [];
  const race = new Race({ level: map, racers: [{ id: 1, slot: 0, character: null }, { id: 2, slot: 1, character: null }], startAt, limit: 240000, now: -100, random: rng(1), emit: (m) => sent.push(m), tell() {} });
  const p = map.gridAt(0);
  let next = 0;
  for (let now = 0; now < 60000 && race.entries.get(1).time === null; now += 50) {
    race.move(1, { id: 1, t: now, flags: 0, position: p, velocity: V0, yaw: 0, s: 0, flow: 0, left: V0, right: V0 }, now);
    if (next < race.least.length - 1) { race.gate(1, { index: next, t: now / 1000 }, now); next = race.entries.get(1).gates; }
    else race.finish(1, { t: now / 1000 }, now);
  }
  const { time } = race.entries.get(1);
  assert.equal(time, null, `won map 1 (2253 m) in ${time} s, standing on the grid at s = 0 the whole time`);
});

test('dropping the line on purpose does not shave seconds off', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  for (let s = 0; s < 39; s++) { t.pass(1000); t.at(1, s * 14); }   // a slow, honest flight
  t.pass(1000);
  t.at(1, 586);
  t.say(1, 'gate', { index: 0, t: 5 });
  t.say(1, 'gate', { index: 1, t: 12 });
  t.room.drop(1); t.pass(400); t.room.back(1);
  t.say(1, 'finish', { t: t.flown - 19.9 });
  const got = t.heard(2, 'finish').at(-1);
  assert.ok(!got || got.t > 38, `crossed the line at 40.4 s, the server wrote ${got?.t} s down`);
});

test('a claim that arrives by an honest line cannot be 2.5 s early', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race(); t.pass(30000);
  t.at(1, 300); // the server's own last word on where they are: half way
  t.say(1, 'gate', { index: 0, t: 5 }); t.say(1, 'gate', { index: 1, t: 12 });
  t.say(1, 'finish', { t: t.flown - 2.4 });
  const got = t.heard(2, 'finish').at(-1);
  assert.ok(!got, `seen at 300 m of ${Math.round(level.track.length)} m now, credited with a finish 2.4 s ago (${got?.t} s at ${t.flown} s)`);
});

test('saying you are last does not buy the relics of last place', () => {
  const kinds = {};
  for (let seed = 1; seed <= 400; seed++) {
    const t = table({ people: [1, 2, 3], bots: 'off', seed });
    t.race(); t.pass(3000);
    t.at(1, 260); t.at(2, 200); t.at(3, 180);   // 1 leads
    t.at(1, 100);                               // and says otherwise for one packet, still inside RELIC_NEAR
    t.say(1, 'grab', { index: 0 });
    const { kind } = t.heard(1, 'item')[0] ?? {};
    kinds[kind] = (kinds[kind] ?? 0) + 1;
  }
  assert.ok(!kinds.bolt, `the leader never rolls a bolt, but this leader got ${JSON.stringify(kinds)} in 400 races`);
});

// ---- abuse ----

test('one person cannot keep an open lobby from ever starting', () => {
  const k = hubKit(), honest = [k.dial('h1'), k.dial('h2')], troll = k.dial('t');
  for (const c of honest) { c.say('quick'); }
  for (const c of honest) { c.say('ready', { on: true }); }
  let waited = 0;
  while (waited < 600000 && honest[0].last('room').phase === 'lobby') { troll.say('quick'); k.pass(3500); troll.say('leave'); k.pass(3500); waited += 7000; }
  assert.ok(waited < 60000, `everyone ready, still in the lobby after ${waited / 1000} s because one visitor joins and leaves every 7 s`);
});

test('one address cannot fill every public room with people who are not there', () => {
  const k = hubKit(), rooms = 5;
  for (let r = 0; r < rooms; r++) { const c = k.dial(`h${r}`); const room = [...k.hub.rooms.values()]; k.hub.quick(c.client.person); void room; }
  // Honest players: one room each is not how quick works, so put 5 of them in the same one.
  let ghosts = 0;
  for (let i = 0; i < 200; i++) {
    if (!k.hub.admits('evil')) break;
    const c = k.dial('evil');
    c.say('quick');
    if (c.client.person?.room) ghosts++;
    k.hub.close(c.client); // the socket is cut, so the limit on sockets never counts it
  }
  assert.ok(ghosts <= 24, `${ghosts} seats held by one address with 0 open sockets, for 20 s and then again`);
});

test('a private room cannot be found by trying codes', () => {
  const k = hubKit(), host = k.dial('host');
  host.say('create');
  const { code } = host.last('room');
  const all = new Set();
  const random = rng(9);
  for (let i = 0; i < 200000; i++) all.add(newCode(new Map(), random));
  const bots = Array.from({ length: 24 }, () => k.dial('evil')), list = [...all];
  let seconds = 0, found = false;
  while (list.length && !found) {
    for (const b of bots) for (let i = 0; i < 1 && list.length; i++) b.say('join', { code: list.pop() });
    k.pass(100); seconds += 0.1;
    found = bots.some((b) => b.last('room')?.code === code);
  }
  assert.ok(!found, `${all.size} codes exist. One address was inside the private room after ${seconds.toFixed(0)} s, nothing slowed it down`);
});

test('someone who floods is cut off', () => {
  const k = hubKit(), c = k.dial('evil'), byte = new Uint8Array(1);
  let sent = 0;
  for (let ms = 0; ms < 10000 && c.closed === null; ms++) {
    k.pass(1, 1);
    for (let i = 0; i < 10; i++) { k.hub.receive(c.client, 'x', false); sent++; }
    if (ms % 30 === 0) k.hub.receive(c.client, byte, true); // any byte in the motion bucket sets `refused` back to 0
  }
  assert.notEqual(c.closed, null, `${sent} junk messages in 10 s and still connected`);
});

// ---- fairness ----

test('only one racer is told they came first', () => {
  const t = table({ people: [1, 2, 3], bots: 'off' });
  t.race(); t.pass(30000);
  t.home(1, 29.95);            // arrives first
  t.pass(150);
  t.home(2, 29.90);            // was faster, 200 ms further away
  t.pass(50);
  const told = t.heard(3, 'finish').map((m) => `#${m.id} place ${m.place}`);
  assert.equal(new Set(t.heard(3, 'finish').map((m) => m.place)).size, 2, told.join(', '));
});

test('a bolt is not wasted on someone who is not flying', () => {
  const t = table({ people: [1, 2, 3], bots: 'off' });
  t.race();
  t.at(2, 300);                  // then their tab is hidden: the server shows them as fallen
  t.pass(5000);
  t.at(3, 400); t.at(1, 100);
  const race = t.room.race, e = race.entries.get(1);
  const seen = race.snapshots().find((s) => s.id === 2);
  assert.ok(seen.flags & FLAG.dead);
  assert.equal(race.targets(e, 'bolt')[0].id, 3, 'the bolt goes to #2, whose tab has been hidden for 5 s and who everyone sees as fallen');
});

test('the last one home gets to see it', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race(); t.pass(30000);
  t.home(1); t.pass(3000); t.home(2); t.pass(50);
  assert.equal(t.room.phase, 'race', 'the results open within 50 ms of the last racer crossing the line');
});

test('a late report from someone else does not shorten the last call you were promised', () => {
  const t = table({ people: [1, 2, 3], bots: 'off' });
  t.race(); t.pass(25000); t.room.drop(2); t.pass(15000);
  t.home(1);
  t.pass(1000);
  const before = t.state.endsAt - t.now;
  t.room.back(2); t.say(2, 'gate', { index: 0, t: 5 }); t.say(2, 'gate', { index: 1, t: 12 }); t.say(2, 'finish', { t: 21.2 });
  const after = t.state.endsAt - t.now;
  assert.ok(before - after < 1000, `last call went from ${before / 1000} s to ${after / 1000} s in one message`);
});

// ---- relics ----

test('a relic picked up while the line is down is paid out', () => {
  const t = table({ people: [1], bots: 'off' });
  t.race(); t.pass(2000);
  t.at(1, 60);                   // last heard here
  t.room.drop(1); t.pass(2700); t.room.back(1);   // third dial of Link.RETRY
  t.say(1, 'grab', { index: 0 }); // the relic is at 250 m. Link flushes its queue before any motion is sent
  t.at(1, 262);
  assert.equal(t.heard(1, 'item').length, 1, 'refused without a word. The game keeps item = "rolling" and collects nothing more in this race');
});

test('after a reload in a race the relics work', () => {
  const t = table({ people: [1], bots: 'off' });
  t.race(); t.pass(3000); t.at(1, 250);
  t.say(1, 'grab', { index: 0 });
  t.say(1, 'use', { kind: t.heard(1, 'item')[0].kind });
  t.room.drop(1); t.pass(1000); t.room.back(1);   // the new page starts on the grid with every relic in place
  t.pass(4000); t.at(1, 250); t.say(1, 'grab', { index: 0 });
  assert.equal(t.heard(1, 'item').length, 2, 'the new page has to hear something, or its slot spins to the end');
});

// ---- rooms ----

test('a map that turns out broken does not lock its room', () => {
  const t = table({ people: [1], open: false, maps: { maps: [5], get: () => undefined, warm() {} } });
  t.say(1, 'start');
  t.until('load');
  assert.ok(t.until('lobby', 70000) > 0, 'back to the vote, not on the title card for ever');
});

test('a name can be seen', () => {
  assert.equal(cleanName('\u3164\u3164\u3164'), '', `three Hangul fillers pass as a name of length ${cleanName('\u3164\u3164\u3164').length}, drawn as nothing`);
});
