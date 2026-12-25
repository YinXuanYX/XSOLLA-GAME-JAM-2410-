import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RANDOM_MAP } from '../src/net/protocol.js';
import { boxToward, cupRows, firstShown, gapText, lobbyNext, ordinal, plateFade, raceRows, reelAt, reelStart, REEL_CARDS, seating, secondsLeft, tally, cupStory, voteChoices } from '../src/ui/race/logic.js';

test('places read the way people say them', () => {
  assert.deepEqual([1, 2, 3, 4, 8, 11, 12, 13, 21, 22, 103, 111].map((n) => n + ordinal(n)), ['1st', '2nd', '3rd', '4th', '8th', '11th', '12th', '13th', '21st', '22nd', '103rd', '111th']);
});

test('the vote has one leader, several level ones, or none', () => {
  const maps = [5, 6, 7], vote = (...votes) => votes.map((v, id) => ({ id, vote: v }));
  assert.deepEqual(tally(vote(5, 5, 6, null), maps).leaders, [5]);
  assert.deepEqual(tally(vote(7, 5, 5, 7), maps).leaders, [5, 7]);
  assert.deepEqual(tally(vote(null, null), maps).leaders, []);
  assert.deepEqual(tally(vote(5, 99, undefined), maps).leaders, [5]);
  assert.deepEqual(tally(vote(5, 6, 5), maps).votes.get(5), [0, 2]);
});

test('voteChoices appends Random and tally counts it as sole leader or tied', () => {
  const maps = [5, 6, 7], choices = voteChoices(maps), vote = (...votes) => votes.map((v, id) => ({ id, vote: v }));
  assert.deepEqual(choices, [5, 6, 7, RANDOM_MAP]);
  assert.deepEqual(maps, [5, 6, 7]);
  const sole = tally(vote(RANDOM_MAP, RANDOM_MAP, 5), choices);
  assert.deepEqual(sole.leaders, [RANDOM_MAP]);
  assert.deepEqual(sole.votes.get(RANDOM_MAP), [0, 1]);
  assert.deepEqual(tally(vote(RANDOM_MAP, 5), choices).leaders, [5, RANDOM_MAP]);
});

test('the reel stops on the winner exactly when the time is up, and only ever slows', () => {
  for (const count of [2, 3, 4, 5, 6]) for (let winner = 0; winner < count; winner++) {
    assert.equal((reelStart(count, winner) + reelAt(1)) % count, winner);
  }
  assert.equal(reelAt(1.4), REEL_CARDS);
  assert.equal(reelAt(-1), 0);
  let last = Infinity;
  for (let p = 0.05; p <= 1.0001; p += 0.05) {
    const moved = reelAt(p) - reelAt(p - 0.05);
    assert.ok(moved > 0 && moved < last, `at ${p.toFixed(2)}`);
    last = moved;
  }
});

test('the winner is only settled near the end of the draw', () => {
  for (const [count, winner] of [[2, 1], [3, 0], [6, 4]]) {
    const shown = (p) => (reelStart(count, winner) + Math.round(reelAt(p))) % count;
    assert.notEqual(shown(0.7), winner);
    assert.equal(shown(0.85), winner);
  }
});

const room = (over = {}) => ({
  open: false, host: 1, endsAt: null, bots: 'mixed',
  players: [{ id: 1, name: 'Mika', points: 18, wins: 1 }, { id: 2, name: 'Juno', points: 18, wins: 0 }, { id: 3, name: 'Pip', points: 5, wins: 0 }],
  results: [{ id: 2, place: 1, time: 60, gained: 10 }, { id: 3, place: 3, time: null, gained: 5 }, { id: 1, place: 2, time: 61.5, gained: 8 }], ...over,
});

test('results come in order of place with gaps to the winner and points before the race', () => {
  const rows = raceRows(room());
  assert.deepEqual(rows.map((r) => r.id), [2, 1, 3]);
  assert.deepEqual(rows.map((r) => r.gap), [0, 1.5, null]);
  assert.deepEqual(rows.map((r) => [r.before, r.after]), [[8, 18], [10, 18], [0, 5]]);
});

test('level cup points go to the one with more wins, before and after the race', () => {
  assert.deepEqual(cupRows(raceRows(room())).map((r) => r.id), [1, 2, 3]);
  assert.deepEqual(cupRows(raceRows(room()), 'before').map((r) => r.before), [10, 8, 0]);
});

test('someone who left before the results still has a row', () => {
  const rows = raceRows(room({ players: room().players.slice(0, 2) }));
  assert.deepEqual(rows.at(-1), { id: 3, place: 3, time: null, gained: 5, gap: null, before: 0, after: 5, wins: 0 });
});

test('a gap says what matters most about a racer', () => {
  assert.equal(gapText({ gap: 0 }, true), 'Leader');
  assert.equal(gapText({ gap: 1.24 }, false), '+1.2');
  assert.equal(gapText({ gap: 134.6 }, false), '+135');
  assert.equal(gapText({ gap: null }, false), '');
  assert.equal(gapText({ gap: null }, true), '');
  assert.equal(gapText({ gap: 3, out: true }, false), 'Down');
  assert.equal(gapText({ gap: 3, out: true, left: true }, false), 'Left');
  assert.equal(gapText({ gap: 0, finished: true }, true), 'Home');
});

test('a short list always has you in it', () => {
  for (let mine = 0; mine < 8; mine++) {
    const first = firstShown(8, mine, 4);
    assert.ok(mine >= first && mine < first + 4 && first >= 0 && first <= 4);
  }
  assert.equal(firstShown(2, 1, 4), 0);
});

test('name plates fade with distance, never fully, and thin out right in front of you', () => {
  assert.equal(plateFade(40), 1);
  assert.ok(plateFade(200) < plateFade(100) && plateFade(5000) >= 0.3);
  assert.ok(plateFade(2) < 0.5);
});

test('time left counts whole seconds up, so 0 only shows when it is over', () => {
  assert.equal(secondsLeft(10000, 9001), 1);
  assert.equal(secondsLeft(10000, 10000), 0);
  assert.equal(secondsLeft(10000, 12000), 0);
  assert.equal(secondsLeft(null, 5), null);
});

const box = (x, y, w = 100, h = 50) => ({ left: x, right: x + w, top: y, bottom: y + h });
test('arrow keys move to the neighbour on screen and stop at the edge', () => {
  const grid = [box(0, 0), box(110, 0), box(220, 0), box(0, 60), box(110, 60), box(220, 60), box(400, 200, 160, 40)];
  assert.equal(boxToward(grid, 0, 'right'), 1);
  assert.equal(boxToward(grid, 1, 'down'), 4);
  assert.equal(boxToward(grid, 5, 'left'), 4);
  assert.equal(boxToward(grid, 3, 'up'), 0);
  assert.equal(boxToward(grid, 5, 'down'), 6);
  assert.equal(boxToward(grid, 6, 'up'), 5);
  assert.equal(boxToward(grid, 0, 'left'), -1);
  assert.equal(boxToward(grid, 0, 'up'), -1);
});

const seat = (id, name, over = {}) => ({ id, name, bot: false, online: true, ready: false, ...over });
const gang = (...ready) => ['Mika', 'Juno', 'Pip'].map((name, i) => seat(i + 1, name, { ready: Boolean(ready[i]) }));
const next = (over, me) => { const { text, label, act } = lobbyNext(room(over), me); return [text, label, act]; };

test('the lobby has one button, and says what it waits for', () => {
  const bot = seat(240, 'Gust', { bot: true, ready: true });
  assert.deepEqual(next({ players: [seat(1, 'Mika'), bot] }, 1), ['Invite friends, or start against bots', 'Start race', 'start']);
  assert.deepEqual(next({ players: [seat(1, 'Mika')], bots: 'off' }, 1), ['Invite friends, or start alone', 'Start race', 'start']);
  assert.deepEqual(next({ players: gang() }, 1), ['Waiting for 2 players', 'Start race', 'start']);
  assert.deepEqual(next({ players: gang(0, 1, 0) }, 1), ['Waiting for Pip', 'Start race', 'start']);
  assert.deepEqual(next({ players: gang(0, 1, 1) }, 1), ['Everyone is ready', 'Start race', 'start']);
  assert.deepEqual(next({ players: gang() }, 2), ['Vote, then ready up', 'Ready up', 'ready']);
  assert.deepEqual(next({ players: gang(0, 1) }, 2), ['Mika starts the race', 'Ready', 'ready']);
  assert.deepEqual(next({ players: gang(), endsAt: 5 }, 1), ['Race starts in', 'Start race', 'start']);
  assert.deepEqual(next({ players: gang(), endsAt: 5, open: true }, 1), ['Race starts in', 'Ready up', 'ready']);
});

test('nobody waits for someone who lost the connection', () => {
  const players = gang(0, 1, 0);
  players[2].online = false;
  assert.equal(lobbyNext(room({ players }), 1).text, 'Everyone is ready');
});

test('people sit above bots, one free seat calls a friend, and the rest of them are open', () => {
  const { rows, people, calls, free } = seating({ players: [seat(1, 'A'), seat(240, 'Bot', { bot: true }), seat(2, 'B')] });
  assert.deepEqual([rows.map((p) => p.id), people, calls, free], [[1, 2, 240], 2, true, 4]);
});

test('a friend can be called as long as one of the seats is not taken by a person', () => {
  const people = (n) => Array.from({ length: n }, (_, i) => seat(i + 1, `P${i}`)), bots = (n) => Array.from({ length: n }, (_, i) => seat(240 + i, `B${i}`, { bot: true }));
  const calls = (...players) => { const { calls, free } = seating({ players }); return [calls, free]; };
  assert.deepEqual(calls(...people(1)), [true, 6]);
  assert.deepEqual(calls(...people(7)), [true, 0], 'the last free seat is the button');
  assert.deepEqual(calls(...people(1), ...bots(7)), [true, 0], 'a bot gives up its seat');
  assert.deepEqual(calls(...people(8)), [false, 0], 'eight people are all there can be');
});

test('the cup story names the one to beat and how long is left', () => {
  const rows = [{ id: 1, place: 1, after: 18, wins: 1 }, { id: 2, place: 2, after: 14, wins: 1 }, { id: 3, place: 3, after: 14, wins: 0 }];
  const cup = { race: 2, of: 4, over: false };
  assert.deepEqual(cupStory(rows, 2, cup), { rival: 1, gap: 4, text: '4 points behind', when: '2 races to go' });
  assert.equal(cupStory(rows, 1, { ...cup, race: 3 }).text, '4 points ahead of');
  assert.equal(cupStory(rows, 1, { ...cup, race: 3 }).when, 'The next race decides');
  assert.equal(cupStory(rows, 3, cup).text, 'Level with');
  assert.equal(cupStory(rows, 9, cup), null);
  assert.equal(cupStory(rows, 1, { ...cup, over: true }), null);
});
