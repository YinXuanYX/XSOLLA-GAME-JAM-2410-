import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COOLDOWN, LEAVER, PLACEMENTS, QUEUE, TIERS, TOP, advance, floorOf, fresh, rankAt, rankName, teamScore, teamWinner } from '../src/net/ranked.js';
import { DIVISION, GUIDE, agoText, countText, endText, homeText, ladderPitch, modeName, nextText, noRaces, placingText, racerName, recordText, rungs, signed, toneOf, winnerOf } from '../src/ui/ladder-logic.js';

const MINUTE = 60000, HOUR = 60 * MINUTE;
const rated = (elo, over = {}) => ({ ...fresh(), elo, peak: elo, rank: rankAt(elo), games: 40, placed: PLACEMENTS, ...over });
const flight = (over) => ({ mode: 'solo', place: 2, time: 62.4, team: null, score: null, left: false, field: [], ...over });
// Every way to put three racers of each side in six places, with any number of them home.
const orders = Array.from({ length: 64 }, (_, n) => [...n.toString(2).padStart(6, '0')].map(Number)).filter((sides) => sides.reduce((a, b) => a + b) === 3)
  .flatMap((sides) => Array.from({ length: 7 }, (_, home) => sides.map((team, i) => ({ place: i + 1, team, home: i < home }))));

test('a race was flown when people would say it was', () => {
  const now = new Date(2026, 11, 24, 15, 30).getTime(), said = (...when) => agoText(new Date(2026, ...when).getTime(), now);
  assert.deepEqual([0, 59e3, MINUTE, 12 * MINUTE, 59.9 * MINUTE, HOUR, 119 * MINUTE, 3 * HOUR].map((ms) => agoText(now - ms, now)), ['just now', 'just now', '1 min ago', '12 min ago', '59 min ago', '1 hour ago', '1 hour ago', '3 hours ago']);
  assert.equal(said(11, 24, 0, 5), '15 hours ago', 'still the same day');
  assert.deepEqual([said(11, 23, 23, 59), said(11, 23, 0, 0), said(11, 22, 23, 59), said(11, 3, 9), said(8, 30)], ['yesterday', 'yesterday', '22 Dec', '3 Dec', '30 Sep']);
  assert.equal(agoText(now + 5000, now), 'just now', 'the clock of the server may be ahead');
});

test('a race flown before midnight is not from yesterday until some hours have passed', () => {
  const at = new Date(2026, 11, 23, 23, 30).getTime();
  assert.equal(agoText(at, new Date(2026, 11, 24, 0, 10).getTime()), '40 min ago');
  assert.equal(agoText(at, new Date(2026, 11, 24, 2, 0).getTime()), '2 hours ago');
  assert.equal(agoText(at, new Date(2026, 11, 24, 9, 0).getTime()), 'yesterday');
  assert.equal(agoText(new Date(2026, 11, 28).getTime(), new Date(2027, 0, 2).getTime()), '28 Dec', 'the year before');
});

test('a race ends with a place, or with the side that won', () => {
  assert.deepEqual([1, 2, 3, 6].map((place) => endText(flight({ place }))), ['1st', '2nd', '3rd', '6th']);
  const team = { mode: 'team', score: [18, 13], field: [{ place: 1, team: 1 }] };
  assert.equal(endText(flight({ ...team, team: 0 })), 'Won');
  assert.equal(endText(flight({ ...team, team: 1 })), 'Lost');
  assert.equal(endText(flight({ ...team, team: 0, left: true })), 'You left', 'also when the side won without them');
  assert.deepEqual([flight(), flight({ time: null }), flight({ time: null, left: true })].map(homeText), ['1:02.40', 'Not home', '']);
});

test('the side that won is the one the server says, level scores included', () => {
  for (const order of orders) assert.equal(winnerOf({ score: teamScore(order), field: order }), teamWinner(order), JSON.stringify(order));
  assert.ok(orders.some((order) => { const [solar, lunar] = teamScore(order); return solar === lunar; }), 'some of them are level');
});

test('a change has a sign and a colour, and none when there was no change', () => {
  assert.deepEqual([24, -5, 0].map(signed), ['+24', '\u22125', '0']);
  assert.deepEqual([24, -5, 0].map(toneOf), ['ahead', 'behind', 'even']);
});

test('names, counts and records read the way people say them', () => {
  assert.equal(racerName({ name: 'Juno' }), 'Juno');
  assert.equal(racerName({ name: null }), 'Someone who left Soar');
  assert.deepEqual([modeName('solo'), modeName('team')], ['Solo', 'Team 3v3']);
  assert.deepEqual([[48, 21], [1, 1], [3, 0]].map(([games, wins]) => recordText({ games, wins })), ['48 races, 21 wins', '1 race, 1 win', '3 races, no wins']);
  assert.deepEqual([0, 1, 2].map((placed) => placingText({ placed })), ['3 placement races to go', '2 placement races to go', '1 placement race to go']);
  assert.deepEqual([countText(20, 96), countText(8, 8), countText(1, 1), countText(0, 0), countText(0, 5)], ['Last 20 of 96', '8 races', '1 race', '', '']);
  assert.notEqual(noRaces(0), noRaces(12), 'old races are forgotten, and that is not the same as none');
});

test('the climb has every tier from the top down, with the rating where it begins', () => {
  const all = rungs(null);
  assert.deepEqual(all.map((r) => r.name), [...TIERS].reverse());
  assert.deepEqual(all.map((r) => r.from), [2200, 1975, 1750, 1525, 1300, 1075, 850, 0]);
  for (const { rank, from, name } of all) assert.ok(rankAt(from) === rank && rankName(rank).startsWith(name));
  assert.equal(DIVISION, floorOf(8) - floorOf(7));
});

test('the pilot stands between the two tiers their rating is between', () => {
  const at = (rating) => { const all = rungs(rating), i = all.findIndex((r) => r.mine); return [all[i - 1]?.name, all[i].name, all[i].from, all[i + 1]?.name]; };
  assert.deepEqual(at(rated(1432)), ['Platinum', 'Gold II', 1432, 'Gold']);
  assert.deepEqual(at(rated(1300)), ['Platinum', 'Gold I', 1300, 'Gold'], 'on the line counts');
  assert.deepEqual(at(rated(1299)), ['Gold', 'Silver III', 1299, 'Silver']);
  assert.deepEqual(at(rated(2310)), [undefined, 'Sovereign', 2310, 'Sovereign']);
  assert.deepEqual(at(rated(100)), ['Bronze', 'Iron I', 100, 'Iron']);
  assert.deepEqual(at(rated(1290, { rank: 9, held: true })), ['Gold', 'Gold I', 1290, 'Silver'], 'a shield holds the rank, not the rating');
  assert.deepEqual(at(fresh()), ['Iron', 'Unranked', null, undefined], 'nobody has a place before the placements are flown');
  for (let elo = 100; elo < 2600; elo += 7) { const all = rungs(rated(elo)).map((r) => r.from); assert.deepEqual(all, [...all].sort((a, b) => b - a)); assert.equal(all.length, TIERS.length + 1); }
});

test('the plate says how far it is to the next rank', () => {
  assert.equal(nextText(rated(1432)), '18 points to Gold III');
  assert.equal(nextText(rated(1449)), '1 point to Gold III');
  assert.equal(nextText(rated(2199)), '1 point to Sovereign');
  assert.equal(nextText(rated(floorOf(TOP))), 'As high as it goes');
  assert.equal(nextText(fresh()), '3 placement races to go');
  assert.equal(nextText(advance(rated(1310), { delta: -24 })), 'Held by your shield');
  assert.equal(nextText(advance(advance(rated(1310), { delta: -24 }), { delta: -5 })), '19 points to Gold I');
});

test('the guide has the numbers of the rules in it, in plain sentences', () => {
  for (const line of [...Object.values(GUIDE), ladderPitch({}), ladderPitch({ why: 'google' }), noRaces(0), noRaces(1)]) assert.match(line, /^[A-Z][^!\u2013\u2014]+\.$/, line);
  assert.match(GUIDE.rank, new RegExp(`every ${DIVISION} points`));
  assert.match(GUIDE.ai, new RegExp(`${QUEUE.fill} seconds.* from Gold on.* from Diamond on`));
  assert.match(GUIDE.leaving, new RegExp(`${LEAVER} more points.*${COOLDOWN[0] / 60}\\sminute, then ${COOLDOWN[1] / 60}, then ${COOLDOWN[2] / 60}\\.`));
});
