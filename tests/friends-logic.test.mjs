// What the friends of a pilot say on the screen, and which buttons they have.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INVITE, NO_FRIEND, PLACES, TAG_LENGTH, TAG_LETTERS, cleanTag, isTag } from '../src/net/friends.js';
import { SEATS } from '../src/net/protocol.js';
import { BOND, buttonsOf, clockText, doorOf, foundText, inviteLine, leftOf, named, newsText, pitch, placeText, seatsText, sentText, sinceText, sortFriends, wordsOf } from '../src/ui/friends-logic.js';

const NOW = 1.8e12, MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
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

test('the line under a friend says where they are, and how many seats are taken there', () => {
  const says = (status) => placeText(status, NOW);
  assert.deepEqual([online, lobby, full, party, closed, racing].map(says), ['Online', 'Custom lobby · 2/8', 'Custom lobby · 8/8', 'Ranked 3v3 · 1/3', 'Ranked 3v3 · 2/3 · Closed', 'In race · Ranked']);
  assert.equal(says({ ...closed, count: 3 }), 'Ranked 3v3 · 3/3', 'a full party need not say that it is closed');
  assert.equal(says({ state: 'party', count: 1, max: 3, mode: 'solo' }), 'Ranked solo', 'somebody alone in solo is no party');
  assert.equal(says({ state: 'party', count: 2, max: 3, mode: 'solo' }), 'Ranked party · 2/3');
  assert.equal(says({ state: 'racing', count: 5, max: SEATS }), 'In race · 5/8');
  assert.equal(says({ state: 'offline', seenAt: NOW - 5 * MIN }), 'Offline · 5m ago');
  assert.equal(says(offline), 'Offline');
});

test('how long ago somebody was here gets coarser with time, and becomes a date after a week', () => {
  const date = new Date(NOW - 7 * DAY);
  assert.deepEqual([0, MIN - 1, MIN, 59 * MIN, HOUR, 23 * HOUR, DAY, 7 * DAY - 1].map((past) => sinceText(NOW - past, NOW)), ['just now', 'just now', '1m ago', '59m ago', '1h ago', '23h ago', '1d ago', '6d ago']);
  assert.equal(sinceText(NOW - 7 * DAY, NOW), `${date.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][date.getMonth()]}`);
  assert.equal(sinceText(NOW + 3 * MIN, NOW), 'just now', 'a clock that is ahead says nothing odd');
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

test('a long list can be narrowed down to a name', () => {
  const crowd = ['Swift Heron', 'Juno', 'heronimus', 'a.b'].map((name) => ({ name })), found = (words) => named(crowd, words).map(({ name }) => name);
  assert.deepEqual([found('HERON'), found(' juno '), found('.'), found('x')], [['Swift Heron', 'heronimus'], ['Juno'], ['a.b'], []]);
  assert.deepEqual([found('').length, found('   ').length], [4, 4], 'nothing typed is everybody');
});

test('from the menus somebody is invited, or joined where they are', () => {
  assert.deepEqual([online, racing, full, closed].map((status) => labels(status, null, null)), [['Invite'], ['Invite'], ['Invite'], ['Invite']]);
  assert.deepEqual([lobby, party].map((status) => labels(status, null, null)), [['Join'], ['Join']], 'nobody needs a second lobby then');
  assert.deepEqual(labels(offline, null, null), []);
});

const mine = { kind: 'room', code: 'OTTR', count: 2, max: SEATS }, ours = { kind: 'party', code: 'LYNX', count: 1, max: 3, mode: 'team', open: true, leads: false };

test('from a lobby or a party somebody is invited as long as there is a place for them', () => {
  assert.deepEqual([online, racing, lobby].map((status) => labels(status, mine, null)), [['Invite'], ['Invite'], ['Join', 'Invite']]);
  assert.deepEqual(labels(online, { ...mine, count: SEATS }, null), []);
  assert.deepEqual(labels(online, ours, null), ['Invite']);
  assert.deepEqual(labels(online, { ...ours, open: false }, null), [], 'a closed party is its leader\'s');
  assert.deepEqual(labels(online, { ...ours, open: false, leads: true }, null), ['Invite']);
  // Also where nobody is told the code, as in a closed party or a full lobby.
  assert.deepEqual([[closed, ours], [full, mine], [lobby, mine]].map(([status, here]) => labels(status, here, null, true)), [['(In your party)'], ['(In your lobby)'], ['(In your lobby)']]);
  assert.deepEqual(labels(offline, mine, null, true), [], 'whoever is gone is not with anybody');
});

test('of two buttons only one is loud', () => {
  const loud = (...asked) => buttonsOf(...asked).filter(({ off, second }) => !off && !second).map(({ label }) => label);
  assert.deepEqual([loud(lobby, null, null), loud(lobby, mine, null), loud(online, mine, null)], [['Join'], ['Invite'], ['Invite']]);
  assert.deepEqual(loud(lobby, mine, { state: 'sent' }), [], 'and none while an invitation is on its way');
});

test('the banner over the list says where friends are invited to, and why they are not', () => {
  const says = (...asked) => { const { open, title, line } = doorOf(...asked); return [open, title, line]; };
  assert.deepEqual(says(null), [true, '', 'Invite a friend and a custom lobby opens for you both.']);
  assert.deepEqual(says(mine), [true, 'Invite to custom lobby', 'Not on your friends list? Send them the link.']);
  assert.deepEqual(says(ours), [true, 'Invite to Ranked 3v3 party', 'Not on your friends list? Send them the link.']);
  assert.match(doorOf({ ...ours, mode: 'solo' }).line, /^You switch to Team 3v3/, 'nobody is surprised by the other mode');
  assert.deepEqual([{ ...mine, count: SEATS }, { ...ours, count: 3 }].map((here) => says(here)), [[false, 'Lobby full', 'Every seat is taken.'], [false, 'Party full', 'Every seat is taken.']]);
  assert.deepEqual(says({ ...ours, open: false }), [false, 'Party closed', 'Only the leader can invite.']);
  assert.equal(doorOf({ ...ours, open: false, leads: true }).open, true, 'the leader opens it by inviting');
  // With nobody to invite the link is the way, and that is said.
  assert.deepEqual([{ online: 0, friends: 5 }, { online: 0, friends: 0 }].map((crowd) => doorOf(mine, crowd).line), ['None of your friends are online. Send them the link instead.', 'No friends on your list yet. Send somebody the link, or add them first.']);
  assert.deepEqual(says(null, { online: 0 }), [true, 'Invite with a link', 'Open a custom lobby and send your friends the link. They need no account.']);
  assert.equal(doorOf(mine, { online: 0, friends: 0, guest: true }).line, 'Send your friends the link. They need no account.');
  assert.deepEqual([seatsText(mine), seatsText(ours)], ['2/8 seats', '1/3 in party']);
});

test('the button of an invitation says how it stands, and stays where it is meanwhile', () => {
  const calls = ['asking', 'sent', 'coming', 'no'].map((state) => labels(online, null, { state }));
  assert.deepEqual(calls, [['(Inviting…)'], ['(Invited)'], ['(Joining…)'], ['(Declined)']]);
  assert.deepEqual(labels(lobby, null, { state: 'sent' }), ['Join', '(Invited)']);
  assert.deepEqual(buttonsOf(online, null, { state: 'sent' })[0].done, true, 'one that has arrived has a tick');
});

test('what is typed to find somebody is a name, and with six letters of a code also a code', () => {
  assert.deepEqual(wordsOf(' Kestrel '), { words: 'Kestrel', enough: true, tag: null });
  assert.deepEqual([wordsOf('k7m-9pq').tag, wordsOf('K7M 9PQ').tag, wordsOf('k7m9p').tag, wordsOf('k7m9pqx').tag, wordsOf('Ann K7M9PQ').tag], ['K7M9PQ', 'K7M9PQ', null, null, null]);
  assert.deepEqual([wordsOf('').enough, wordsOf(' a ').enough, wordsOf('ab').enough], [false, false, true]);
  const crowd = (n) => Array.from({ length: n }, () => ({}));
  assert.equal(foundText(wordsOf('x'), []), '');
  assert.match(foundText(wordsOf('<b>Nobody'), []), /^No player found for “<b>Nobody”/);
  assert.match(foundText(wordsOf('k7m-9pq'), [], 'K7M9PQ'), /^That is your own code/);
  assert.deepEqual([foundText(wordsOf('ann'), crowd(3)), foundText(wordsOf('ann'), crowd(12))], ['', 'There are more. Type a little further.']);
});

test('everybody who is found or stands next to us has one button', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(BOND).map(([as, { label, off = false }]) => [as, [label, off]])), { new: ['Add friend', false], incoming: ['Accept', false], outgoing: ['Pending', true], friend: ['Friends', true], me: ['You', true] });
});

test('a request that was sent says to whom, as far as we know', () => {
  assert.deepEqual([sentText('sent', 'Ben'), sentText('sent', null), sentText('friends', 'Ben'), sentText('friends', null)], ['Friend request sent to Ben', 'Friend request sent', 'You are friends with Ben now', 'You are friends now']);
});

test('an invitation says what it is for and how long it is good', () => {
  assert.equal(inviteLine({ kind: 'room', count: 2, max: SEATS, mode: null }), 'Custom lobby · 2/8');
  assert.equal(inviteLine({ kind: 'party', count: 1, max: 3, mode: 'team' }), 'Ranked 3v3 party · 1/3');
  assert.equal(inviteLine({ kind: 'party', count: 1, max: 3, mode: 'solo' }), 'Ranked party · 1/3');
  assert.deepEqual([INVITE.ms, INVITE.ms / 2, 0, -5, 9 * INVITE.ms].map((left) => leftOf({ expiresAt: NOW + left }, NOW)), [1, 0.5, 0, 0, 1]);
  assert.deepEqual([INVITE.ms, 61 * 1000, 60 * 1000, 59 * 1000 + 1, 59 * 1000, 1, 0, -5].map(clockText), ['5:00', '1:01', '1:00', '1:00', '59s', '1s', '0s', '0s']);
});

test('news say what kind of thing they are, and name whom they are about apart from the words around the name', () => {
  const who = { id: 'x', name: '<img src=x>' }, invite = { from: who, kind: 'room', count: 1, max: SEATS };
  assert.deepEqual(newsText({ kind: 'invite', invite }), { tag: 'Game invite', name: who.name, line: 'Custom lobby · 1/8' });
  assert.deepEqual(newsText({ kind: 'asked', who }), { tag: 'Friend request', name: who.name, line: 'wants to be your friend' });
  assert.deepEqual(newsText({ kind: 'friend', who }), { name: who.name, line: 'accepted your friend request' });
  assert.deepEqual([true, false].map((join) => newsText({ kind: 'answer', who, join }).line), ['is joining you', 'declined your invite']);
  assert.deepEqual(newsText({ kind: 'no', text: 'There is no free place.' }), { name: null, line: 'There is no free place.', bad: true });
  assert.deepEqual(newsText({ kind: 'done', name: 'Ben', done: 'sent' }), { name: null, line: 'Friend request sent to Ben' });
  assert.deepEqual(newsText({ kind: 'done', name: 'Ben', done: 'friends' }), { name: 'Ben', line: 'is your friend now' });
  assert.equal(newsText({ kind: 'done', name: null, done: 'friends' }).line, 'You are friends now');
});

test('in flight nobody can answer, so there the news say where they wait', () => {
  const who = { id: 'x', name: 'Ann' }, invite = { from: who, kind: 'party', mode: 'team', count: 1, max: 3 }, says = (news, keys) => { const { name, line, more } = newsText(news, { flying: true, keys }); return `${name} ${line} | ${more}`; };
  assert.equal(says({ kind: 'invite', invite }, true), 'Ann invited you | Press F after the race');
  assert.equal(says({ kind: 'invite', invite }, false), 'Ann invited you | Saved in Friends', 'a phone has no F');
  assert.equal(says({ kind: 'asked', who }, true), 'Ann wants to be your friend | Press F after the race');
  assert.equal('more' in newsText({ kind: 'friend', who }, { flying: true }), false, 'what needs no answer waits nowhere');
});

test('a guest reads why to sign in, and what to do when that is not possible', () => {
  assert.match(pitch({ state: 'out' }), /up to 30 friends/);
  assert.match(pitch({ state: 'out', why: 'google' }), /did not work/);
  assert.match(pitch({ state: 'none' }), /no accounts/);
  assert.ok(Object.values(NO_FRIEND).every((text) => /^[A-Z].*\.$/.test(text)));
});
