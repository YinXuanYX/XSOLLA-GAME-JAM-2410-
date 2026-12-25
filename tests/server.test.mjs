import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHAT, CUP_RACES, FLAG, ITEMS, MOTION, POINTS, RANDOM_MAP, unpackMotion } from '../src/net/protocol.js';
import { levels, table } from './server-kit.mjs';

const items = (t, id) => t.heard(id, 'item').map((m) => m.kind);
// Flies `id` over the relic row until it holds `kind`. A race has three relics each, so it tries other seeds too.
function holding(kind, id, setup) {
  for (let seed = 1; seed < 200; seed++) {
    const t = setup(seed);
    for (const index of [0, 1, 2]) {
      t.at(id, 250);
      t.say(id, 'grab', { index });
      if (items(t, id).at(-1) === kind) return t;
    }
  }
  throw new Error(`never rolled ${kind}`);
}

test('the map with the most votes is flown', () => {
  const t = table({ people: [1, 2, 3], bots: 'off' });
  t.say(1, 'vote', { map: 6 });
  t.say(2, 'vote', { map: 7 });
  t.say(3, 'vote', { map: 7 });
  assert.deepEqual(t.state.players.map((p) => p.vote), [6, 7, 7]);
  t.until('draw');
  assert.equal(t.state.map, 7);
  assert.equal(t.state.tied, null);
});

test('a vote can be changed or taken back, and only for a map on offer', () => {
  const t = table({ people: [1], bots: 'off' });
  t.say(1, 'vote', { map: 6 });
  t.say(1, 'vote', { map: 99 });
  assert.equal(t.player(1).vote, 6);
  t.say(1, 'vote', { map: null });
  assert.equal(t.player(1).vote, null);
});

test('a tie is drawn by lot between the tied maps only', () => {
  const won = new Set();
  for (let seed = 1; seed < 30; seed++) {
    const t = table({ people: [1, 2, 3, 4, 5], bots: 'off', seed });
    [5, 5, 7, 7, 6].forEach((map, i) => t.say(i + 1, 'vote', { map }));
    t.until('draw');
    assert.deepEqual([...t.state.tied].sort(), [5, 7]);
    won.add(t.state.map);
  }
  assert.deepEqual([...won].sort(), [5, 7]);
});

test('without votes any map comes up except the one just flown', () => {
  const seen = new Set();
  for (let seed = 1; seed < 30; seed++) {
    const t = table({ bots: 'off', seed });
    t.race();
    const first = t.state.map;
    t.pass(9000);
    t.home(1);
    t.until('lobby');
    t.until('draw');
    assert.notEqual(t.state.map, first);
    seen.add(t.state.map);
  }
  assert.equal(seen.size, 3);
});

test('random can be voted for, toggled off, and bots cheer for it when it leads', () => {
  const t = table({ people: [1, 2] });
  const cast = () => t.state.players.filter((p) => p.bot).map((p) => p.vote);
  t.say(1, 'vote', { map: RANDOM_MAP });
  assert.equal(t.player(1).vote, RANDOM_MAP);
  t.pass(4000);
  assert.ok(cast().length >= 3 && cast().every((v) => v === RANDOM_MAP));
  t.say(1, 'vote', { map: null });
  assert.equal(t.player(1).vote, null);
  t.pass(50);
  assert.ok(cast().every((v) => v === null));
});

test('random winning outright picks a real map, avoids the last one, and puts the pool on the reel', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const t = table({ people: [1], bots: 'off', seed });
    t.say(1, 'vote', { map: 5 });
    t.race();
    t.pass(9000);
    t.home(1);
    t.until('lobby');
    t.say(1, 'vote', { map: RANDOM_MAP });
    t.until('draw');
    assert.deepEqual([...t.state.tied].sort(), [6, 7]);
    assert.ok(t.state.tied.includes(t.state.map));
    assert.notEqual(t.state.map, 5);
    assert.equal(typeof t.state.map, 'number');
    assert.deepEqual(t.state.maps, [5, 6, 7]);
    seen.add(t.state.map);
  }
  assert.deepEqual([...seen].sort(), [6, 7]);
});

test('a tie between a real map and random keeps bots out and draws fairly', () => {
  const bots = table({ people: [1, 2] });
  const cast = () => bots.state.players.filter((p) => p.bot).map((p) => p.vote);
  bots.say(1, 'vote', { map: 5 });
  bots.pass(4000);
  assert.ok(cast().every((v) => v === 5));
  bots.say(2, 'vote', { map: RANDOM_MAP });
  bots.pass(50);
  assert.ok(cast().every((v) => v === null));

  let direct = 0, other = 0;
  const trials = 80, maps = { ...levels, maps: [5, 6, 7, 8, 9] }, flatShare = trials / maps.maps.length;
  for (let seed = 1; seed <= trials; seed++) {
    const t = table({ people: [1, 2], bots: 'off', seed, maps });
    t.say(1, 'vote', { map: 5 });
    t.say(2, 'vote', { map: RANDOM_MAP });
    t.until('draw');
    assert.deepEqual([...t.state.tied].sort(), [5, 6, 7, 8, 9]);
    assert.ok(t.state.tied.includes(t.state.map));
    if (t.state.map === 5) direct++; else other++;
  }
  assert.ok(direct > flatShare * 2 && other > flatShare, `expected fair tie-break over flat share ${flatShare}, got direct=${direct} other=${other}`);
});

test('a tied real map that was just flown stays on the reel and can win', () => {
  const won = new Set();
  for (let seed = 1; seed <= 25; seed++) {
    const t = table({ people: [1, 2], bots: 'off', seed });
    t.say(1, 'vote', { map: 5 });
    t.say(2, 'vote', { map: 5 });
    t.race();
    t.pass(9000);
    t.home(1);
    t.home(2);
    t.until('lobby');
    t.say(1, 'vote', { map: 5 });
    t.say(2, 'vote', { map: RANDOM_MAP });
    t.until('draw');
    assert.deepEqual([...t.state.tied].sort(), [5, 6, 7]);
    assert.ok(t.state.tied.includes(t.state.map));
    won.add(t.state.map);
  }
  assert.deepEqual([...won].sort(), [5, 6, 7]);
});

test('bots wait for a person to vote, then agree, and never decide', () => {
  const t = table({ people: [1, 2, 3] });
  const cast = () => t.state.players.filter((p) => p.bot).map((p) => p.vote);
  t.pass(5000);
  assert.ok(cast().length >= 3 && cast().every((v) => v === null));
  t.say(1, 'vote', { map: 6 });
  t.pass(4000);
  assert.ok(cast().every((v) => v === 6));
  t.say(2, 'vote', { map: 7 });
  t.pass(50);
  assert.ok(cast().every((v) => v === null), 'people are level, so bots keep out of it');
  t.say(3, 'vote', { map: 7 });
  t.until('draw');
  assert.equal(t.state.map, 7);
});

test('an open lobby lasts 20 s, gives a newcomer 8 s, and goes 3 s after everyone is ready', () => {
  const alone = table();
  assert.equal(alone.state.endsAt, alone.now + 20000);
  assert.equal(alone.until('draw'), 20000);

  const joined = table();
  joined.pass(18000);
  joined.join(2);
  assert.equal(joined.until('draw'), 8000);

  const ready = table({ people: [1, 2] });
  ready.pass(10000);
  ready.say(1, 'ready', { on: true });
  ready.pass(1000);
  assert.equal(ready.room.phase, 'lobby');
  ready.say(2, 'ready', { on: true });
  assert.equal(ready.until('draw'), 3000);

  const hasty = table();
  hasty.say(1, 'ready', { on: true });
  assert.equal(hasty.until('draw'), 8000);
});

test('taking ready back stops the short countdown', () => {
  const t = table({ people: [1, 2] });
  t.pass(9000);
  for (const id of [1, 2]) t.say(id, 'ready', { on: true });
  t.pass(2000);
  t.say(1, 'ready', { on: false });
  assert.equal(t.until('draw'), 9000);
});

test('a private room waits for its host or for everyone, and has a timer between races', () => {
  const t = table({ open: false, people: [1, 2], bots: 'off' });
  assert.equal(t.state.endsAt, null);
  t.pass(120000);
  t.say(2, 'start');
  assert.equal(t.room.phase, 'lobby');
  t.say(1, 'start');
  assert.equal(t.room.phase, 'draw');
  t.race();
  t.pass(9000);
  t.home(1);
  t.home(2);
  t.until('lobby');
  assert.equal(t.state.cup.race, 2);
  assert.equal(t.until('draw'), 20000);

  const all = table({ open: false, people: [1, 2] });
  for (const id of [1, 2]) all.say(id, 'ready', { on: true });
  assert.equal(all.until('draw'), 3000);
});

test('only the host sets the bots, and an open room cannot be started early', () => {
  const t = table({ people: [1, 2] });
  t.say(2, 'option', { bots: 'off' });
  assert.equal(t.state.bots, 'mixed');
  t.say(1, 'option', { bots: 'hard' });
  assert.equal(t.state.bots, 'hard');
  t.say(1, 'start');
  assert.equal(t.room.phase, 'lobby');
});

test('only the host switches power-ups and aim assist, only in the lobby, and it stays for the next race', () => {
  const t = table({ people: [1, 2] });
  assert.deepEqual(t.state.allows, { items: true, assist: true });
  t.say(2, 'allow', { what: 'items', on: false });
  assert.equal(t.state.allows.items, true, 'a guest changes nothing');
  t.say(1, 'allow', { what: 'assist', on: false });
  assert.deepEqual(t.heard(2, 'room').at(-1).allows, { items: true, assist: false }, 'everyone is told');
  t.race();
  t.say(1, 'allow', { what: 'items', on: false });
  assert.deepEqual(t.state.allows, { items: true, assist: false }, 'not under a race');
  t.until('lobby');
  assert.deepEqual(t.state.allows, { items: true, assist: false });
});

test('without power-ups no relic holds anything, for people or bots', () => {
  for (const on of [true, false]) {
    const t = table({ people: [1], seed: 4 });
    t.say(1, 'allow', { what: 'items', on });
    t.race();
    const { race } = t.room, picked = new Set();
    t.pass(2000);
    t.at(1, 250);
    t.say(1, 'grab', { index: 0 });
    assert.equal(Boolean(t.heard(1, 'item').at(-1).kind), on);
    for (let i = 0; i < 600; i++) { t.pass(50); for (const e of race.list) if (e.bot?.racer.item || e.bot?.racer.relics.some(Boolean)) picked.add(e.id); }
    assert.equal(picked.size > 0, on, `${picked.size} bots took a relic`);
    assert.equal(t.heard(1, 'used').length > 0, on);
  }
});

test('the one who has been here longest is host', () => {
  const t = table({ people: [4, 2, 9] });
  assert.equal(t.state.host, 4);
  t.room.drop(4);
  assert.equal(t.state.host, 2, 'a dropped host cannot start anything');
  t.room.back(4);
  assert.equal(t.state.host, 4);
  t.room.leave(4);
  assert.equal(t.state.host, 2);
});

test('bots fill the grid to six, never fewer than three, and give up seats to people', () => {
  const counts = [];
  const t = table({ people: [1] });
  counts.push(t.botIds().length);
  for (const id of [2, 3, 4, 5, 6, 7, 8]) {
    t.join(id);
    counts.push(t.botIds().length);
    const { players } = t.state;
    assert.ok(players.length <= 8);
    assert.equal(new Set(players.map((p) => p.color)).size, players.length, 'everyone has their own colour');
    assert.equal(new Set(players.map((p) => p.name)).size, players.length);
  }
  assert.deepEqual(counts, [5, 4, 3, 3, 3, 2, 1, 0]);
  assert.equal(t.room.full, true);
  t.room.leave(8);
  assert.equal(t.botIds().length, 1);
  t.say(1, 'option', { bots: 'off' });
  assert.equal(t.botIds().length, 0);
});

test('a person gets the colour they ask for unless another person has it', () => {
  const t = table({ people: [1, 2] });
  const bot = t.state.players.find((p) => p.bot);
  t.say(1, 'profile', { name: 'Ann', color: bot.color });
  assert.equal(t.player(1).color, bot.color);
  assert.notEqual(t.player(bot.id).color, bot.color);
  t.say(2, 'profile', { name: 'Ben', color: bot.color });
  assert.notEqual(t.player(2).color, bot.color);
  assert.deepEqual([t.player(1).name, t.player(2).name], ['Ann', 'Ben']);
});

test('someone who arrives late watches, then races the next one', () => {
  const t = table();
  t.race();
  t.join(2);
  assert.equal(t.player(2).racing, false);
  assert.ok(!t.state.grid.includes(2));
  t.pass(1000);
  assert.ok(t.motion(2).length > 10, 'a watcher sees the race');
  t.at(2, 300);
  t.home(2);
  assert.equal(t.heard(1, 'finish').filter((m) => m.id === 2).length, 0);
  t.until('lobby');
  t.until('draw');
  assert.equal(t.player(2).racing, true);
});

test('loading ends when everyone is done, or after 15 s', () => {
  const t = table({ people: [1, 2] });
  t.until('load');
  t.say(1, 'loaded', { round: t.state.round });
  t.say(1, 'loaded', { round: t.state.round });
  t.say(2, 'loaded', { round: t.state.round - 1 });
  t.pass(3000);
  assert.equal(t.room.phase, 'load', 'an old message counts for nothing');
  t.say(2, 'loaded', { round: t.state.round });
  assert.equal(t.until('grid'), 50);

  const slow = table({ people: [1, 2] });
  slow.until('load');
  slow.say(1, 'loaded', { round: slow.state.round });
  assert.equal(slow.until('grid'), 15000);
  assert.equal(slow.player(2).racing, true);
  assert.equal(slow.state.startAt, slow.now + 4200);
});

test('the race waits until the server has the map too', () => {
  let built = false;
  const t = table({ maps: { ...levels, get: () => (built ? levels.get() : undefined) } });
  t.loadAll();
  t.pass(20000);
  assert.equal(t.room.phase, 'load');
  built = true;
  t.pass(50);
  assert.equal(t.room.phase, 'grid');
});

test('results go by finish time, and the last call leaves the rest without one', () => {
  const t = table({ people: [1, 2, 3, 4], bots: 'off' });
  t.race();
  t.pass(8000);
  t.at(3, 100);
  t.at(4, 300);
  t.pass(1000);
  t.home(1, 9);
  assert.equal(t.state.endsAt, t.state.startAt + 9000 + 30000);
  t.home(2, 8.5); // arrived later, flew faster
  assert.equal(t.heard(1, 'finish').find((m) => m.id === 2).place, 1);
  assert.equal(t.heard(1, 'finish').filter((m) => m.id === 1).at(-1).place, 2, 'and the slower one hears about it');
  assert.equal(t.state.endsAt, t.state.startAt + 9000 + 30000, 'the last call that was promised stays');
  t.until('results');
  assert.deepEqual(t.state.results, [
    { id: 2, place: 1, time: 8.5, gained: POINTS[0] }, { id: 1, place: 2, time: 9, gained: POINTS[1] },
    { id: 4, place: 3, time: null, gained: 0 }, { id: 3, place: 4, time: null, gained: 0 },
  ]);
  assert.deepEqual([1, 2, 3].map((id) => [t.player(id).points, t.player(id).wins]), [[8, 0], [10, 1], [0, 0]]);
});

test('a finish on the last tick still counts, one after it does not', () => {
  const t = table({ people: [1, 2, 3], bots: 'off' });
  t.race();
  t.pass(8000);
  t.home(1, 8);
  t.pass(30000 - 50);
  const last = t.state.endsAt - t.state.startAt;
  t.pass(150);
  t.home(2, last / 1000 - 0.02);
  t.home(3, last / 1000 + 0.05);
  t.until('results');
  assert.deepEqual(t.state.results.map((r) => [r.id, r.time !== null]), [[1, true], [2, true], [3, false]]);
});

test('a racer who leaves is out, and the race ends without them', () => {
  const t = table({ people: [1, 2, 3], bots: 'off' });
  t.race();
  t.pass(9000);
  t.room.leave(2);
  assert.equal(t.player(2), undefined);
  t.home(1);
  t.home(3);
  t.pass(1500);
  assert.equal(t.room.phase, 'race', 'the last one home gets to see it');
  t.pass(600);
  assert.equal(t.room.phase, 'results');
  assert.deepEqual(t.state.results.at(-1), { id: 2, place: 3, time: null, gained: 0 });
});

test('the grid is known while the map loads, and `ready` tells who has built it', () => {
  const t = table({ people: [1, 2, 3], bots: 'mixed' });
  t.say(1, 'ready', { on: true });
  t.until('load');
  const { grid } = t.state;
  assert.deepEqual([...grid].sort(), t.state.players.map((p) => p.id).sort());
  const ready = () => t.state.players.filter((p) => !p.bot && p.ready).map((p) => p.id);
  assert.deepEqual(ready(), []);
  assert.ok(t.state.players.every((p) => !p.bot || p.ready));
  t.say(2, 'loaded', { round: t.state.round });
  assert.deepEqual(ready(), [2]);
  t.room.leave(3);
  t.say(1, 'loaded', { round: t.state.round });
  t.until('race');
  assert.deepEqual(t.state.grid, grid, 'nobody changes slots after someone left');
  t.pass(9000);
  t.home(1);
  t.home(2);
  t.until('results');
  assert.ok(!t.state.results.some((r) => r.id === 3));
});

test('a racer we stop hearing from is taken out of the air until they are back', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  const seen = () => unpackMotion(t.motion(2).at(-1), MOTION.down).find((s) => s.id === 1);
  t.race();
  t.pass(1000);
  t.at(1, 60);
  t.pass(1000);
  assert.equal(seen().flags & FLAG.dead, 0);
  t.pass(2000);
  assert.ok(seen().flags & FLAG.dead);
  assert.ok(seen().t > 3500, 'with a fresh time, or the games would skip it');
  t.at(1, 90);
  t.pass(50);
  assert.equal(seen().flags & FLAG.dead, 0);
});

test('a cup is four races, the leader starts last, and then points go back to zero', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  for (let n = 1; n <= CUP_RACES; n++) {
    assert.deepEqual(t.state.cup, { race: n, of: CUP_RACES, over: false });
    t.loadAll();
    t.until('grid');
    if (n > 1) assert.deepEqual(t.state.grid, [2, 1]);
    t.until('race');
    t.pass(9000);
    t.home(1, 8);
    t.home(2, 9);
    t.until('results');
    assert.equal(t.state.cup.over, n === CUP_RACES);
    assert.equal(t.player(1).points, n * POINTS[0]);
    t.until('lobby');
  }
  assert.deepEqual(t.state.cup, { race: 1, of: CUP_RACES, over: false });
  assert.deepEqual([t.player(1).points, t.player(1).wins, t.state.round], [0, 0, CUP_RACES]);
});

test('a bolt takes the next racer ahead who is still flying and in reach', () => {
  const setup = (places) => (seed) => {
    const t = table({ people: [1, 2, 3, 4], bots: 'off', seed });
    t.race();
    t.pass(8000);
    places(t);
    return t;
  };
  const hit = (places, more = () => {}) => {
    const t = holding('bolt', 1, setup(places));
    t.at(1, 100);
    more(t);
    t.say(1, 'use', { kind: 'bolt' });
    t.say(1, 'use', { kind: 'bolt' });
    assert.deepEqual(t.heard(4, 'used').map((m) => [m.id, m.kind]), [[1, 'bolt']], 'one bolt, one use');
    return t.heard(4, 'strike').map((m) => [m.from, m.to, m.kind]);
  };
  const spread = (t) => { t.at(2, 400); t.at(3, 330); t.at(4, 50); };
  assert.deepEqual(hit(spread), [[1, 3, 'bolt']]);
  assert.deepEqual(hit(spread, (t) => t.home(3)), [[1, 2, 'bolt']]);
  assert.deepEqual(hit(spread, (t) => t.room.leave(3)), [[1, 2, 'bolt']]);
  assert.deepEqual(hit((t) => { t.at(2, 560); t.at(3, 565); t.at(4, 50); }), [], '460 m is too far');
});

test('a pulse takes everyone within 75 m, ahead or behind', () => {
  const t = holding('pulse', 1, (seed) => {
    const t = table({ people: [1, 2, 3, 4], bots: 'off', seed });
    t.race();
    t.pass(5000);
    return t;
  });
  t.at(1, 250);
  t.at(2, 320);
  t.at(3, 190, 20);
  t.at(4, 250, 80);
  t.pass(50);
  t.say(1, 'use', { kind: 'pulse' });
  assert.deepEqual(t.heard(4, 'strike').map((m) => m.to).sort(), [2, 3]);
});

test('a ward that ate a hit is shown to everyone once', () => {
  const t = holding('pulse', 1, (seed) => { const t = table({ people: [1, 2], bots: 'off', seed }); t.race(); t.pass(5000); return t; });
  t.at(1, 250);
  t.at(2, 260);
  t.pass(50);
  t.say(2, 'blocked', { from: 1, kind: 'pulse' });
  assert.equal(t.heard(1, 'blocked').length, 0, 'nothing has been fired yet');
  t.say(1, 'use', { kind: 'pulse' });
  t.say(2, 'blocked', { from: 1, kind: 'pulse' });
  t.say(2, 'blocked', { from: 1, kind: 'pulse' });
  assert.deepEqual(t.heard(1, 'blocked'), [{ type: 'blocked', id: 2, from: 1, kind: 'pulse' }]);
});

test('bots are struck like anyone else, and a ward saves them once', () => {
  const t = holding('pulse', 1, (seed) => { const t = table({ seed }); t.race(); t.pass(300); return t; });
  const bot = t.botIds()[0], { racer } = t.room.race.entries.get(bot).bot, p = racer.flight.position;
  const flags = () => unpackMotion(t.motion(1).at(-1), MOTION.down).find((s) => s.id === bot).flags;
  const pulse = () => {
    t.at(1, racer.s, 0, { position: { x: p.x, y: p.y, z: p.z } });
    t.room.race.entries.get(1).item = 'pulse';
    t.say(1, 'use', { kind: 'pulse' });
    t.pass(50);
  };
  racer.ward = 5;
  pulse();
  assert.ok(t.heard(1, 'blocked').some((m) => m.id === bot && m.from === 1));
  assert.equal(flags() & FLAG.jam, 0);
  t.room.race.entries.get(bot).hitAt = -Infinity; // as if the four seconds of peace were over
  pulse();
  assert.ok(flags() & FLAG.jam);
  const hits = t.heard(1, 'strike').filter((m) => m.to === bot).length;
  pulse();
  assert.equal(t.heard(1, 'strike').filter((m) => m.to === bot).length, hits, 'nobody is hit twice in a row');
});

test('a relic gives one item, once, and only to someone who is there', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  t.pass(3000);
  t.at(1, 20);
  t.say(1, 'grab', { index: 0 });
  assert.deepEqual(items(t, 1), [null], 'too far away');
  t.at(1, 245);
  t.say(1, 'grab', { index: 0 });
  t.say(1, 'grab', { index: 0 });
  t.say(1, 'grab', { index: 77 });
  assert.equal(items(t, 1).length, 4, 'every grab is answered');
  assert.ok(ITEMS[items(t, 1)[1]]);
  assert.deepEqual(items(t, 1).slice(2), [null, null]);
  assert.deepEqual(items(t, 2), [], 'nobody else is told');
  t.at(2, 245);
  t.say(2, 'grab', { index: 0 });
  assert.equal(items(t, 2).length, 1, 'everyone has their own relics');
});

test('an item you do not hold does nothing', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  for (const kind of Object.keys(ITEMS)) t.say(1, 'use', { kind });
  assert.equal(t.heard(2, 'used').length, 0);
});

test('nobody can finish too fast, out of order, in the future, or twice', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  t.pass(2000);
  t.home(1, 2);
  t.say(1, 'finish', { t: 2 });
  assert.equal(t.heard(2, 'finish').length, 0, '590 m in two seconds');
  t.pass(8000);
  const home = (id) => t.heard(1, 'finish').filter((m) => m.id === id);
  assert.ok(home(1).length === 1 && home(1)[0].t > 3, 'counted once, and only when somebody could have got there');
  t.at(2, 586);
  t.say(2, 'finish', { t: 10 });
  t.say(2, 'gate', { index: 1, t: 10 });
  assert.equal(home(2).length, 0, 'no gate was passed');
  t.say(2, 'gate', { index: 0, t: 3 });
  t.say(2, 'gate', { index: 1, t: 30 });
  assert.equal(t.heard(1, 'gate').filter((m) => m.id === 2).length, 1, 'gate 1 lies in the future');
  t.say(2, 'gate', { index: 1, t: 6 });
  t.say(2, 'finish', { t: 9.5 });
  t.say(2, 'finish', { t: 9 });
  assert.deepEqual(home(2), [{ type: 'finish', id: 2, t: 9.5, place: 2 }]);
});

test('a ring we do not believe does not cost anybody the race', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  t.pass(9000);
  t.at(1, 200);
  t.say(1, 'gate', { index: 0, t: 0.4 });           // something threw them there faster than we think anybody can fly
  assert.equal(t.heard(2, 'gate').length, 0);
  t.pass(1500);
  t.at(1, 400);
  t.pass(1500);
  t.at(1, 586);
  t.say(1, 'gate', { index: 1, t: 8 });
  t.say(1, 'finish', { t: 11.8 });
  assert.deepEqual([t.heard(2, 'gate').map((m) => m.index), t.heard(2, 'finish').map((m) => [m.id, m.t])], [[1], [[1, 11.8]]]);
});

test('somebody whose clock is ahead gets home by ours', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  t.pass(12000);
  t.at(1, 586);
  for (const [index, at] of [[0, 13], [1, 14]]) t.say(1, 'gate', { index, t: at });
  t.say(1, 'finish', { t: 14.9 });
  assert.equal(t.heard(2, 'finish')[0]?.t, 12);
});

test('a finish claimed long ago is pulled to what the server clock allows', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  t.pass(20000);
  t.home(1, 9);
  assert.equal(t.heard(2, 'finish')[0].t, 17.5);
});

test('someone whose line broke in a race flies on from where they are', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  t.pass(4000);
  t.room.drop(1);
  assert.equal(t.player(1).online, false);
  t.pass(6000);
  t.room.back(1);
  assert.deepEqual([t.player(1).online, t.player(1).racing], [true, true]);
  t.at(1, 586);
  t.say(1, 'gate', { index: 1, t: 8 }); // gate 0 was passed while the line was down
  t.say(1, 'finish', { t: 10 });
  assert.equal(t.heard(2, 'finish')[0].id, 1);
});

test('a finish made while the line was down keeps its time', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  t.pass(7000);
  t.room.drop(1);
  t.pass(8000);
  t.room.back(1);
  t.home(1, 9);
  assert.equal(t.heard(2, 'finish')[0].t, 9);
});

test('motion is stamped with its real sender and old races are ignored', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  t.pass(1000);
  t.at(1, 40, 0, { id: 2 });
  t.at(2, 30, 0, { t: 95000 });
  t.pass(50);
  const snaps = unpackMotion(t.motion(2).at(-1), MOTION.down);
  assert.deepEqual(snaps.map((s) => [s.id, Math.round(s.s)]), [[1, 40]]);
});

test('the room speaks up when something changes and stays quiet otherwise', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  const said = () => t.heard(1, 'room').length;
  const before = said();
  t.say(1, 'vote', { map: 6 });
  assert.equal(said(), before + 1);
  t.say(1, 'vote', { map: 6 });
  t.say(2, 'nonsense');
  t.say(77, 'vote', { map: 7 });
  t.say(1, 'gate', { index: 0, t: 1 });
  t.pass(2000);
  assert.equal(said(), before + 1);
  assert.deepEqual(t.heard(1, 'room').at(-1), t.state);
});

test('emotes reach the whole room, not in a flood', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  for (let i = 0; i < 10; i++) t.say(1, 'emote', { index: 2 });
  assert.deepEqual(t.heard(2, 'emote'), [{ type: 'emote', id: 1, index: 2 }]);
  t.pass(1000);
  t.say(1, 'emote', { index: 3 });
  assert.equal(t.heard(2, 'emote').length, 2);
});

test('chat works in every phase, and nobody can flood it', () => {
  const t = table({ people: [1, 2], bots: 'off' }), said = () => t.heard(2, 'chat').flatMap((m) => m.lines);
  t.say(1, 'chat', { text: 'before' });
  assert.deepEqual(said(), [{ n: 1, id: 1, name: 'P1', color: 1, text: 'before' }]);
  assert.deepEqual(t.heard(1, 'chat'), t.heard(2, 'chat'), 'the writer sees it the same way');
  t.race();
  t.say(1, 'chat', { text: 'during' });
  t.pass(9000);
  t.home(1); t.home(2);
  t.until('results');
  t.say(2, 'chat', { text: 'after' });
  assert.deepEqual(said().map((l) => l.text), ['before', 'during', 'after']);
  for (let i = 0; i < 30; i++) t.say(1, 'chat', { text: `spam ${i}` });
  assert.equal(said().length, 3 + CHAT.burst);
  assert.equal(t.heard(1, 'hush').at(-1).text, 'spam 29', 'the writer gets a refused line back');
  assert.equal(t.heard(2, 'hush').length, 0);
  t.say(2, 'chat', { text: 'still here' });
  assert.equal(said().at(-1).text, 'still here', 'one flood does not silence the others');
});

test('a new host of a private lobby starts it themselves, even if they were ready as a guest', () => {
  const t = table({ open: false, people: [1, 2, 3], bots: 'off' });
  t.say(2, 'ready', { on: true });
  t.room.leave(1);
  assert.equal(t.player(2).ready, false);
  t.say(3, 'ready', { on: true });
  t.pass(10000);
  assert.equal(t.room.phase, 'lobby', 'nobody pressed Start');
  t.say(2, 'start');
  assert.equal(t.room.phase, 'draw');
});

test('whoever joins or comes back reads what was said, also by people who left', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.join(3);
  assert.equal(t.heard(3, 'chat').length, 0, 'an empty chat says nothing');
  for (let i = 0; i < CHAT.keep + 5; i++) { t.say(1, 'chat', { text: `line ${i}` }); t.pass(2000); }
  t.room.leave(1);
  t.join(4);
  const [{ lines, code, old }] = t.heard(4, 'chat');
  assert.equal(lines.length, CHAT.keep);
  assert.deepEqual([code, old, t.heard(3, 'chat').some((m) => m.old)], [t.room.code, true, false], 'marked as said earlier');
  assert.deepEqual([lines.at(-1).name, lines.at(-1).text], ['P1', `line ${CHAT.keep + 4}`]);
  t.room.drop(2);
  t.say(3, 'chat', { text: 'you missed this' });
  t.room.back(2);
  assert.equal(t.heard(2, 'chat').at(-1).lines.at(-1).text, 'you missed this');
});

test('awards go to the sharpest shot and the biggest climb, and count in the cup', () => {
  const t = table({ people: [1, 2, 3, 4], bots: 'off' });
  t.race();
  t.pass(4000);
  t.at(1, 200); t.at(2, 210); t.at(3, 220); t.at(4, 190);
  for (const victims of [1, 2]) {
    t.room.race.entries.get(4).item = 'pulse';
    t.say(4, 'use', { kind: 'pulse' });
    t.pass(4200);
    for (const id of [1, 2, 3, 4]) t.at(id, 200 + victims * 30 + id);
  }
  t.at(1, 400); t.at(2, 390); t.at(3, 380);
  t.pass(100);
  t.at(4, 340);
  t.pass(3000);
  t.home(4); t.pass(2000); t.home(1); t.pass(200); t.home(2); t.home(3);
  t.until('results');
  assert.deepEqual(t.state.awards.map((a) => [a.id, a.kind]), [[4, 'hits'], [4, 'climb']]);
  assert.equal(t.player(4).points, POINTS[0] + 2);
});

test('the results end early once everyone is ready', () => {
  const t = table({ people: [1, 2], bots: 'off' });
  t.race();
  t.pass(9000);
  t.home(1); t.home(2);
  t.until('results');
  t.say(1, 'ready', { on: true });
  t.pass(1000);
  assert.equal(t.room.phase, 'results', 'one of them is still reading');
  t.say(2, 'ready', { on: true });
  t.pass(1000);
  assert.equal(t.room.phase, 'lobby');
  assert.equal(t.player(1).ready, false, 'and nobody is ready for a race they have not voted on');
});
