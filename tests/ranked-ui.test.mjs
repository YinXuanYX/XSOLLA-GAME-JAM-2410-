import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BANNERS, DEFAULT_BANNER, RARITIES, bannersOf, cleanBanner, isBanner } from '../src/net/banners.js';
import { CRESTS, SCARVES, SKINS } from '../src/net/looks.js';
import { COLORS } from '../src/net/protocol.js';
import { FIELD, PLACEMENTS, TEAMS, TIERS, TOP, divisionOf, rankName } from '../src/net/ranked.js';
import { bannerArt } from '../src/ui/banners.js';
import { crest, crestIcon, rankTone, teamMark } from '../src/ui/ranked-art.js';
import { gatePitch, partyDoor, searchLine, squadNext, squadOrder, waitedText } from '../src/ui/race/ranked-logic.js';

const ME = 1, NOW = 1e6;
const member = (id, over = {}) => ({ id, name: ['', 'Ann', 'Ben', 'Cat'][id], ready: false, online: true, racing: false, rest: null, ...over });
const party = (members, over = {}) => ({ mode: 'team', leader: ME, queue: null, members, ...over });
const next = (members, over) => { const { act, label, text } = squadNext({ party: party(members, over), me: ME, now: NOW }); return [act, label, text]; };

test('a wait is told in minutes and seconds', () => {
  assert.deepEqual([-50, 0, 999, 5000, 59999, 60000, 754000].map(waitedText), ['0:00', '0:00', '0:00', '0:05', '0:59', '1:00', '12:34']);
});

test('the line under the clock says who is there and how far the search reaches', () => {
  assert.equal(searchLine({ found: 2, reach: 150 }), `2 of ${FIELD} pilots, within 150 points`);
  assert.equal(searchLine({ found: 5, reach: null }), `5 of ${FIELD} pilots, any rating`);
});

test('the leader hangs in the middle, whoever came next on the left, and the last one on the right', () => {
  const [ann, ben, cat] = [1, 2, 3].map((id) => member(id)), order = (list, leader) => squadOrder(list, leader).map((m) => m?.name ?? null);
  assert.deepEqual(order([ann], 1), [null, 'Ann', null]);
  assert.deepEqual(order([ann, ben], 1), ['Ben', 'Ann', null]);
  assert.deepEqual(order([ann, ben, cat], 1), ['Ben', 'Ann', 'Cat']);
  assert.deepEqual(order([ann, ben, cat], 2), ['Ann', 'Ben', 'Cat'], 'whoever leads');
});

test('one button takes a pilot from the lobby into the queue and out of it', () => {
  assert.deepEqual(squadNext({ party: null, me: ME }).act, null, 'nothing happens before the server has answered');
  assert.deepEqual(next([member(1)], { mode: 'solo' }), ['ready', 'Find match', '']);
  assert.deepEqual(next([member(1)]), ['ready', 'Find match', 'Invite up to two friends, or search alone']);
  assert.deepEqual(next([member(1, { ready: true })], { queue: {} }), ['stop', 'In queue', 'AI racers take the seats that stay free']);
  assert.deepEqual(next([member(1, { ready: true }), member(2)]), ['stop', 'Ready', 'Waiting for Ben'], 'ready can be taken back');
});

test('it says who everybody is waiting for', () => {
  const [, two, three] = [1, 2, 3].map((id) => member(id));
  assert.deepEqual(next([member(1), two, three]), ['ready', 'Find match', 'Waiting for 2 pilots']);
  assert.deepEqual(next([member(1), { ...two, ready: true }, { ...three, ready: true }]), ['ready', 'Find match', 'Everybody is waiting for you']);
  assert.deepEqual(next([member(1), { ...two, ready: true }], { leader: 2 }), ['ready', 'Ready up', 'Everybody is waiting for you'], 'only the leader begins, the others say that they are ready');
  assert.deepEqual(next([member(1, { ready: true }), { ...two, racing: true }]), ['stop', 'Ready', 'Ben is still racing']);
  assert.deepEqual(next([member(1), { ...two, racing: true }]), ['ready', 'Find match', 'Ben is still racing'], 'whoever is home first is not the one they wait for');
  assert.deepEqual(next([member(1, { ready: true }), { ...two, ready: true, online: false }]), ['stop', 'Ready', 'Ben has lost the connection']);
  assert.deepEqual(next([member(1, { ready: true }), { ...two, ready: true, online: false }], { queue: {} }), ['stop', 'In queue', 'The search waits for Ben to come back']);
});

test('a party says who can still come, and who may bring them', () => {
  const door = (count, over, me = ME) => { const { may, call, line } = partyDoor(party([1, 2, 3].slice(0, count).map((id) => member(id)), over), me); return [may, call, line]; };
  assert.deepEqual(door(1, { open: true }), [true, 'Invite friends', 'Anyone with the code can join']);
  assert.deepEqual(door(2, { open: true }, 2), [true, 'Invite friends', 'Anyone with the code can join'], 'in an open one everybody can invite');
  assert.deepEqual(door(2, { open: false }), [true, 'Invite friends', 'Only friends you invite can join'], 'an invitation of the leader opens a closed one');
  assert.deepEqual(door(2, { open: false }, 2), [false, 'Party closed', 'Only the leader can invite']);
  assert.deepEqual(door(3, { open: true }), [false, 'Party full', 'Anyone with the code can join']);
  assert.deepEqual(door(3, { open: false }, 2), [false, 'Party full', 'Only the leader can invite'], 'full says more than closed');
  assert.deepEqual([partyDoor(party([member(1)], { open: false }), ME).door, partyDoor(party([member(1)], { open: true }), ME).door], ['Closed party', 'Open party']);
  assert.equal(partyDoor(null, ME).may, false, 'nobody can be invited before the server has answered');
});

test('whoever has left a race sees how long the next search has to wait', () => {
  assert.deepEqual(next([member(1, { rest: NOW + 41500 })]), [null, 'Find match', 'You left a race. You can search again in 0:42']);
  assert.equal(next([member(1, { rest: NOW + 1 })])[2], 'You left a race. You can search again in 0:01', 'never 0:00 while it still holds');
  assert.equal(next([member(1, { rest: NOW })])[0], 'ready');
});

test('the gate has something to say and to press in every state an account can be in', () => {
  const at = (state, more = {}) => gatePitch({ state, ...more });
  assert.deepEqual(['none', 'asking', 'in', 'lost', 'out'].map((state) => at(state).act), [null, null, null, 'retry', 'google']);
  assert.deepEqual([at('out', { why: 'google' }).act, at('in', { error: 'Away.' }).act, at('in', { error: 'Away.' }).line], ['google', 'retry', 'Away.']);
  assert.match(at('out', { code: 'KITE' }).line, /invited to party KITE/);
  for (const { line } of [at('none'), at('asking'), at('lost'), at('out'), at('out', { why: 'google' }), at('out', { code: 'KITE' })]) assert.match(line, /^[A-Z][^!\u2013\u2014]+\.$/, 'whole and plain sentences');
});

// ---- what is drawn ----

const ranks = Array.from({ length: TOP + 1 }, (_, rank) => rank);

const count = (art, name) => art.split(`class="${name}"`).length - 1;

test('every rank has a crest of its own, with its name on it', () => {
  const all = ranks.map((rank) => crest(rank));
  assert.equal(new Set(all.map((art) => art.replace(/aria-label="[^"]*"/, '').replace(/crest-\d+-(tip|aura)/g, '$1'))).size, all.length, 'no two of them look the same');
  all.forEach((art, rank) => assert.ok(art.includes(`aria-label="${rankName(rank)}"`)));
  assert.equal(new Set(ranks.map(rankTone)).size, TIERS.length, 'and every tier a tone');
});

test('a division adds a crystal at the foot and a pair of blades, and nothing beats the last rank', () => {
  for (const rank of ranks.slice(0, TOP)) {
    const art = crest(rank), division = divisionOf(rank);
    assert.equal(count(art, 'crest-pip'), division, `${rankName(rank)} counts its division`);
    if (division > 1) assert.equal(count(art, 'crest-feather'), count(crest(rank - 1), 'crest-feather') + 2, `${rankName(rank)} has more blades than the one before`);
  }
  assert.equal(count(crest(TOP), 'crest-pip'), 0, 'it has no divisions');
  assert.ok(count(crest(TOP), 'crest-feather') >= Math.max(...ranks.slice(0, TOP).map((rank) => count(crest(rank), 'crest-feather'))) && count(crest(TOP), 'crest-rays') === 1);
});

test('a list shows the same crest as a picture, drawn once for each rank', () => {
  const drawing = (rank) => decodeURIComponent(/src="data:image\/svg\+xml,([^"]+)"/.exec(crestIcon(rank))[1]);
  for (const rank of ranks) {
    assert.ok(crestIcon(rank).includes(`alt="${rankName(rank)}"`));
    assert.match(drawing(rank), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" /, 'without it a picture stays empty');
    assert.equal(count(drawing(rank), 'crest-feather'), count(crest(rank), 'crest-feather'));
    assert.doesNotMatch(drawing(rank), /crest-aura"/, 'no style from the page reaches into a picture, so the light would always be on');
  }
  assert.equal(crestIcon(4), crestIcon(4));
  assert.equal(crestIcon(null, { placed: 2 }), crest(null, { placed: 2 }), 'the empty one has the colour of the words around it');
});

test('a crest stays inside its frame, so that nothing of it is ever cut off', () => {
  for (const [rank, placed] of [...ranks.map((rank) => [rank, 3]), [null, 0], [null, 3]]) {
    const art = crest(rank, { placed }).replace(/<g class="crest-rays">.*?<\/g>/s, '');
    assert.match(art, /viewBox="0 0 128 128"/);
    for (const [, d] of art.matchAll(/ d="([^"]+)"/g)) for (const [, x, y] of d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) assert.ok(x >= 1 && x <= 127 && y >= 0 && y <= 127, `${rankName(rank)}: ${x} ${y}`);
  }
});

test('the empty crest counts the placement races', () => {
  const left = Array.from({ length: PLACEMENTS + 1 }, (_, placed) => (crest(null, { placed }).match(/opacity="\.28"/g) ?? []).length);
  assert.deepEqual(left, [3, 2, 1, 0]);
});

test('the sides have marks that do not depend on their colour', () => {
  assert.notEqual(teamMark(0).replace(TEAMS[0].name, ''), teamMark(1).replace(TEAMS[1].name, ''));
  assert.ok(TEAMS.every(({ name, color }, team) => teamMark(team).includes(name) && COLORS.some((c) => c.id === color)));
});

test('every banner has all that a shop needs to know, and the first one belongs to everybody', () => {
  assert.equal(new Set(BANNERS.map((b) => b.id)).size, BANNERS.length);
  for (const { id, name, tagline, rarity, shop } of BANNERS) {
    assert.match(id, /^[a-z0-9-]{3,32}$/);
    assert.ok(name && tagline && RARITIES.includes(rarity), id);
    assert.ok(shop.buyable ? shop.price > 0 : shop.price === null, `${id} has a price when it is for sale, and only then`);
  }
  assert.deepEqual([bannersOf(), bannersOf(['gone-from-the-list']), cleanBanner('nonsense'), cleanBanner(undefined), isBanner('nonsense')], [[DEFAULT_BANNER], [DEFAULT_BANNER], DEFAULT_BANNER, DEFAULT_BANNER, false]);
});

test('a banner wears what its pilot wears', () => {
  const art = (over = {}) => bannerArt(DEFAULT_BANNER, { color: 0, look: { skin: 'courier', crest: 'wings', scarf: 'bands', duo: true, ...over } });
  for (const [part, list] of [['skin', SKINS], ['crest', CRESTS]]) assert.equal(new Set(list.map(({ id }) => art({ [part]: id }))).size, list.length, part);
  assert.notEqual(art(), art({ scarf: SCARVES[0].id === 'bands' ? 'plain' : SCARVES[0].id }));
  const plain = (color) => bannerArt(DEFAULT_BANNER, { color, look: { skin: 'courier', crest: 'wings', scarf: 'bands', duo: false } });
  assert.equal(new Set(COLORS.map((c) => plain(c.id))).size, COLORS.length, 'and their colour');
});

test('several pictures share a page: an id is there once, and a picture only uses its own', () => {
  const all = [...ranks, ...ranks].map((rank) => crest(rank)).concat(crest(null), teamMark(0), teamMark(1), BANNERS.map((b) => bannerArt(b.id, { color: 1, look: {} }))), seen = new Set();
  for (const art of all) {
    assert.doesNotMatch(art, /NaN|undefined|null/);
    const own = [...art.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id), used = [...art.matchAll(/url\(#([^)]+)\)/g)].map(([, id]) => id);
    for (const id of own) { assert.ok(!seen.has(id), `${id} is there twice`); seen.add(id); }
    assert.ok(used.every((id) => own.includes(id)), 'a colour from another picture goes away with it');
    assert.ok(own.every((id) => used.includes(id)), 'and none that is not used');
  }
  assert.ok(seen.size > ranks.length, 'the higher tiers have light in their blades');
});
