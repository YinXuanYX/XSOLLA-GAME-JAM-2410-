// What the friends of a pilot say on the screen, and which buttons they have.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INVITE, NO_FRIEND, PLACES, TAG_LENGTH, TAG_LETTERS, cleanTag, isTag } from '../src/net/friends.js';
import { SEATS } from '../src/net/protocol.js';
import { BOND, buttonsOf, doorOf, foundText, inviteLine, leftOf, newsText, pitch, placeText, sortFriends, wordsOf } from '../src/ui/friends-logic.js';

const NOW = 1.8e12, MIN = 60000;
const labels = (...asked) => buttonsOf(...asked).map(({ label, off = false }) => (off ? `(${label})` : label));

const online = { state: 'online' }, offline = { state: 'offline' };
const lobby = { state: 'lobby', code: 'PUMA', count: 2, max: SEATS, joinable: true }, full = { state: 'lobby', count: SEATS, max: SEATS, joinable: false };
const party = { state: 'party', code: 'WREN', count: 1, max: 3, mode: 'team', open: true, joinable: true }, closed = { state: 'party', count: 2, max: 3, mode: 'team', open: false, joinable: false };
const racing = { state: 'racing', mode: 'solo', joinable: false };

test('a friend code has no letters that look alike, and is read however it was written down', () => {
  assert.equal(new Set(TAG_LETTERS).size, TAG_LETTERS.length);
  for (const alike of '01ILOUAEY') assert.ok(!TAG_LETTERS.includes(alike), alike);
  for (const typed of ['k7m9pq', ' K7M 9PQ ', 'K7M-9PQ', 'k7m9pq\n', 'K7M9PQXX']) assert.equal(cleanTag(typed), 'K7M9PQ', typed);
  assert.deepEqual([null, undefined, '', 5, '<b>'].map((raw) => isTag(cleanTag(raw))), Array(5).fill(false));
  assert.equal(TAG_LENGTH, 6);
});

test('the line under a friend says where they are', () => {
  const says = (status) => placeText(status, NOW);
  assert.deepEqual([online, lobby, full, party, closed, racing].map(says), ['Online', 'Custom lobby, 2 of 8', 'Custom lobby, 8 of 8', 'Ranked party, 1 of 3', 'Ranked party, 2 of 3', 'In a ranked race']);
  assert.equal(says({ state: 'party', count: 1, max: 3, mode: 'solo' }), 'In Ranked', 'somebody alone in solo is no party');
  assert.equal(says({ state: 'party', count: 2, max: 3, mode: 'solo' }), 'Ranked party, 2 of 3');
  assert.equal(says({ state: 'racing', count: 5, max: SEATS }), 'In a race, 5 of 8');
  assert.equal(says({ state: 'offline', seenAt: NOW - 5 * MIN }), 'Here 5 min ago');
  assert.equal(says(offline), 'Offline');
});

test('whoever can be flown with stands first, and whoever was here last leads the rest', () => {
  const where = { Ann: offline, Ben: racing, Cat: online, Dan: party, Eve: lobby, Fay: { state: 'offline', seenAt: NOW }, Gil: online, Hal: { state: 'offline', seenAt: NOW - MIN } };
  const { here, away } = sortFriends(Object.keys(where).reverse().map((name) => ({ id: name, name, seenAt: 0 })), (id) => where[id]);
  assert.deepEqual(here.map((f) => f.name), ['Dan', 'Eve', 'Cat', 'Gil', 'Ben']);
  assert.deepEqual(away.map((f) => f.name), ['Fay', 'Hal', 'Ann']);
  assert.deepEqual(new Set(Object.values(where).map(({ state }) => state)), new Set(PLACES), 'every place has its rank');
  assert.deepEqual(sortFriends([], () => online), { here: [], away: [] });
  assert.equal(sortFriends([{ id: 'x', name: 'x' }], () => online).away.length, 0);
});

test('from the menus somebody is invited, or joined where they are', () => {
  assert.deepEqual([online, racing, full, closed].map((status) => labels(status, null, null)), [['Invite'], ['Invite'], ['Invite'], ['Invite']]);
  assert.deepEqual([lobby, party].map((status) => labels(status, null, null)), [['Join'], ['Join']], 'nobody needs a second lobby then');
  assert.deepEqual(labels(offline, null, null), []);
});

test('from a lobby or a party somebody is invited as long as there is a place for them', () => {
  const mine = { kind: 'room', code: 'OTTR', count: 2, max: SEATS };
  assert.deepEqual([online, racing, lobby].map((status) => labels(status, mine, null)), [['Invite'], ['Invite'], ['Join', 'Invite']]);
  assert.deepEqual(labels(online, { ...mine, count: SEATS }, null), []);
  const ours = { kind: 'party', code: 'LYNX', count: 1, max: 3, mode: 'team', open: true, leads: false };
  assert.deepEqual(labels(online, ours, null), ['Invite']);
  assert.deepEqual(labels(online, { ...ours, open: false }, null), [], 'a closed party is its leader\'s');
  assert.deepEqual(labels(online, { ...ours, open: false, leads: true }, null), ['Invite']);
  assert.deepEqual([null, { ...mine, count: SEATS }, { ...ours, open: false }].map((here) => doorOf(here).open), [true, false, false]);
  // Also where nobody is told the code, as in a closed party or a full lobby.
  assert.deepEqual([[closed, ours], [full, mine], [lobby, mine]].map(([status, here]) => labels(status, here, null, true)), [['(With you)'], ['(With you)'], ['(With you)']]);
  assert.deepEqual(labels(offline, mine, null, true), [], 'whoever is gone is not with anybody');
});

test('the button of an invitation says how it stands, and stays where it is meanwhile', () => {
  const calls = ['asking', 'sent', 'coming', 'no'].map((state) => labels(online, null, { state }));
  assert.deepEqual(calls, [['(Inviting)'], ['(Invited)'], ['(On the way)'], ['(Not now)']]);
  assert.deepEqual(labels(lobby, null, { state: 'sent' }), ['Join', '(Invited)']);
});

test('what is typed to find somebody is a name, and with six letters of a code also a code', () => {
  assert.deepEqual(wordsOf(' Kestrel '), { words: 'Kestrel', enough: true, tag: null });
  assert.deepEqual([wordsOf('k7m-9pq').tag, wordsOf('K7M 9PQ').tag, wordsOf('k7m9p').tag, wordsOf('k7m9pqx').tag, wordsOf('Ann K7M9PQ').tag], ['K7M9PQ', 'K7M9PQ', null, null, null]);
  assert.deepEqual([wordsOf('').enough, wordsOf(' a ').enough, wordsOf('ab').enough], [false, false, true]);
  const crowd = (n) => Array.from({ length: n }, () => ({}));
  assert.equal(foundText(wordsOf('x'), []), '');
  assert.match(foundText(wordsOf('<b>Nobody'), []), /“<b>Nobody”/);
  assert.deepEqual([foundText(wordsOf('ann'), crowd(3)), foundText(wordsOf('ann'), crowd(12))], ['', 'There are more. Type a little further.']);
});

test('everybody who is found or stands next to us has one button', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(BOND).map(([as, { label, off = false }]) => [as, [label, off]])), { new: ['Add', false], incoming: ['Accept', false], outgoing: ['Asked', true], friend: ['Friends', true], me: ['You', true] });
});

test('an invitation says what it is for and how long it is good', () => {
  assert.equal(inviteLine({ kind: 'room', count: 2, max: SEATS, mode: null }), 'Custom lobby, 2 of 8');
  assert.equal(inviteLine({ kind: 'party', count: 1, max: 3, mode: 'team' }), 'Ranked team 3v3, 1 of 3');
  assert.equal(inviteLine({ kind: 'party', count: 1, max: 3, mode: 'solo' }), 'Ranked party, 1 of 3');
  assert.deepEqual([INVITE.ms, INVITE.ms / 2, 0, -5, 9 * INVITE.ms].map((left) => leftOf({ expiresAt: NOW + left }, NOW)), [1, 0.5, 0, 0, 1]);
});

test('news name whom they are about, apart from the words around the name', () => {
  const who = { id: 'x', name: '<img src=x>' };
  assert.deepEqual(newsText({ kind: 'asked', who }), { name: who.name, line: 'would like to be friends' });
  assert.deepEqual(newsText({ kind: 'friend', who }), { name: who.name, line: 'is your friend now' });
  assert.deepEqual(newsText({ kind: 'invite', invite: { from: who, kind: 'room', count: 1, max: SEATS } }), { name: who.name, line: 'invites you.', more: 'Custom lobby, 1 of 8' });
  assert.deepEqual([true, false].map((join) => newsText({ kind: 'answer', who, join }).line), ['is on the way', 'cannot come right now']);
  assert.deepEqual(newsText({ kind: 'no', text: 'There is no free place.' }), { name: null, line: 'There is no free place.', bad: true });
  assert.equal(newsText({ kind: 'done', name: 'Ben', done: 'sent' }).line, 'You have asked Ben to be friends');
  assert.equal(newsText({ kind: 'done', name: null, done: 'sent' }).line, 'You have asked them to be friends');
  assert.deepEqual(newsText({ kind: 'done', name: 'Ben', done: 'friends' }), { name: 'Ben', line: 'is your friend now' });
});

test('a guest reads why to sign in, and what to do when that is not possible', () => {
  assert.match(pitch({ state: 'out' }), /up to 30 friends/);
  assert.match(pitch({ state: 'out', why: 'google' }), /did not work/);
  assert.match(pitch({ state: 'none' }), /no accounts/);
  assert.ok(Object.values(NO_FRIEND).every((text) => /^[A-Z].*\.$/.test(text)));
});
