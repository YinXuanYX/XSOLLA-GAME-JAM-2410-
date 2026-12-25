// The friends of a page: what src/game/friends.js makes of the line for news, and whole evenings of several pages in front of
// the real server. Who is told what is in social.test.mjs, the API in friends-api.test.mjs.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { Friends } from '../src/game/friends.js';
import { CLOSED, INVITE, NO_FRIEND } from '../src/net/friends.js';
import { SEATS } from '../src/net/protocol.js';
import { browser, tidy } from './page-kit.mjs';

afterEach(tidy);

// ---- one page, with a line that is held by hand ----

const breathe = async () => { for (let i = 0; i < 6; i++) await null; };
const pilot = (id, more) => ({ id, name: id, color: 0, look: {}, friendCode: 'K7M9PQ', seenAt: 5, ...more });

// Somebody who is signed in with one friend, Ben. `lines` are the calls to the server, the last one is on. `say` is what the
// server says on it. `answers` are what the API has for the next questions, `asked` those questions.
function desk({ state = 'in', id = 'me' } = {}) {
  let now = 1000, timers = [];
  const ears = [], d = {
    lines: [], asked: [], told: [], news: [], synced: 0, lists: { code: 'WXZ234', limit: 30, friends: [pilot('Ben')], incoming: [], outgoing: [] }, answers: [], held: null,
    clock: { now: () => now, set(run, ms) { const timer = { run, at: now + ms }; timers.push(timer); return timer; }, clear(timer) { timers = timers.filter((t) => t !== timer); } },
    get timers() { return timers.map((t) => t.at - now).sort((a, b) => a - b); },
    get line() { return d.lines.at(-1); },
    async pass(ms) {
      for (const until = now + ms; ;) {
        await breathe();
        const [next] = timers.filter((t) => t.at <= until).sort((a, b) => a.at - b.at);
        if (!next) { now = until; return breathe(); }
        now = next.at;
        d.clock.clear(next);
        next.run();
      }
    },
    say(message) { d.line.onmessage({ data: JSON.stringify(message) }); },
    social: (friends = { Ben: { state: 'online' } }, invites = []) => d.say({ type: 'social', now: d.ahead + now, friends, invites }),
    ahead: 0,
    // The line breaks, or the server hangs up with a reason.
    drop(code = 1006) { d.line.onclose({ code }); },
    async turn(next, who = null) { Object.assign(d.account, { state: next, id: who }); for (const ear of ears) ear('state'); await breathe(); },
  };
  d.account = {
    id, state, clock: d.clock, listen: (ear) => ears.push(ear), sync: () => { d.synced++; },
    async request(method, path, body) {
      d.asked.push([method, path, ...(body ? [body] : [])]);
      const answer = d.answers.shift() ?? { said: structuredClone(d.lists) };
      if (d.held) await d.held;
      return answer;
    },
  };
  d.friends = new Friends({ account: d.account, url: () => 'ws://soar.test/race?social=1', dial: (url) => { const line = { url, sent: [], closed: null, send: (text) => line.sent.push(JSON.parse(text)), close: (code) => { line.closed = code ?? 'cut'; } }; d.lines.push(line); return line; } });
  d.friends.listen((what, news) => { d.told.push(what); if (what === 'news') d.news.push(news); });
  d.friends.start({ addEventListener: (type, run) => { if (type === 'online') d.online = run; } });
  return d;
}
const invitation = (id, more) => ({ id, from: pilot('Ben'), kind: 'room', code: 'PUMA', mode: null, count: 1, max: SEATS, expiresAt: 1000 + INVITE.ms, ...more });

test('a guest has no friends, asks for none and keeps no line open', async () => {
  const d = desk({ state: 'out', id: null }), { friends } = d;
  await d.pass(60000);
  assert.deepEqual([d.lines.length, d.asked, friends.ready, friends.live, friends.online, friends.waiting], [0, [], false, false, 0, 0]);
  assert.deepEqual([friends.relation('Ben'), friends.bondOf('Ben'), friends.at(3, 'PUMA'), friends.callOf('Ben')], [null, null, null, null]);
  await d.turn('in', 'me');
  assert.deepEqual([d.lines.length, d.asked, friends.ready], [1, [['GET', '/friends']], true]);
});

test('whoever is signed in knows their friends, and where they are once the line is up', async () => {
  const d = desk(), { friends } = d;
  await breathe();
  assert.deepEqual([friends.ready, friends.live, friends.code, friends.friends.length, friends.placeOf('Ben').state], [true, false, 'WXZ234', 1, 'offline']);
  assert.deepEqual([friends.relation('Ben'), friends.relation('me'), friends.relation('Cat'), friends.bondOf('Cat'), friends.bondOf('me')], ['friend', 'me', null, 'new', null]);
  d.social();
  assert.deepEqual([friends.live, friends.online, friends.placeOf('Ben').state], [true, 1, 'online']);
  d.say({ type: 'presence', id: 'Ben', status: { state: 'lobby', code: 'PUMA', count: 2, max: SEATS, joinable: true } });
  assert.deepEqual([friends.placeOf('Ben').code, d.told.at(-1)], ['PUMA', 'places']);
  d.say({ type: 'presence', id: 'Ben', status: { state: 'offline', seenAt: 900 } });
  assert.deepEqual([friends.online, friends.placeOf('Ben').seenAt], [0, 900]);
});

test('signing out leaves nothing of the last player behind, and the next one gets their own', async () => {
  const d = desk(), { friends } = d;
  await breathe();
  d.social({ Ben: { state: 'online' } }, [invitation('one')]);
  friends.calling('Ben');
  friends.hear({ type: 'pilots', code: 'PUMA', seats: { 3: 'friend' }, friends: ['Ben'] });
  d.told.length = 0;
  await d.turn('out');
  assert.equal(d.lines[0].closed, 1000);
  assert.deepEqual([friends.friends, friends.invites, friends.ready, friends.code, friends.relation('Ben'), friends.at(3, 'PUMA'), friends.beside('Ben', 'PUMA')], [[], [], false, null, null, null, false]);
  assert.deepEqual(new Set(d.told), new Set(['lists', 'places', 'invites', 'around']), 'and every screen hears of it');
  // What the old line still says is not about the new player.
  d.lines[0].onmessage({ data: JSON.stringify({ type: 'invited', invite: invitation('late') }) });
  assert.equal(friends.invites.length, 0);
  d.lists.friends = [];
  await d.turn('in', 'you');
  assert.deepEqual([d.lines.length, friends.ready, friends.relation('Ben'), friends.relation('you')], [2, true, null, 'me']);
});

test('an answer that comes after somebody else has signed in is dropped', async () => {
  const d = desk();
  await breathe();
  let let_ = null;
  d.held = new Promise((done) => { let_ = done; });
  const late = d.friends.accept('Cat');
  await breathe();
  d.held = null;
  d.lists = { code: 'BCDFGH', limit: 30, friends: [], incoming: [], outgoing: [] };
  await d.turn('in', 'you');
  let_();
  assert.deepEqual(await late, { no: 'guest', text: NO_FRIEND.guest });
  assert.deepEqual([d.friends.code, d.friends.friends], ['BCDFGH', []]);
});

test('a line that breaks is called again, after longer and longer waits', async () => {
  const d = desk(), { friends } = d;
  d.social();
  const waits = [];
  for (let i = 0; i < 8; i++) {
    d.drop();
    assert.deepEqual([friends.live, friends.placeOf('Ben').state], [false, 'online'], 'the last word on a friend stands until there is news');
    const from = d.clock.now(), n = d.lines.length;
    while (d.lines.length === n) await d.pass(500);
    waits.push((d.clock.now() - from) / 1000);
  }
  assert.deepEqual(waits, [1, 2, 5, 10, 30, 60, 60, 60]);
  d.social();
  d.drop();
  await d.pass(1000);
  assert.equal(d.lines.length, 10, 'and after one that worked it starts from the beginning');
  d.drop();
  d.online();
  assert.equal(d.lines.length, 11, 'a network that comes back needs no wait');
});

test('a line that is hung up on is called again only when that can help', async () => {
  const old = desk();
  old.social();
  old.drop(CLOSED.version);
  await old.pass(600000);
  assert.equal(old.lines.length, 1, 'an old page has to be loaded again');
  const many = desk();
  many.drop(CLOSED.many);
  await many.pass(59000);
  assert.equal(many.lines.length, 1);
  await many.pass(1000);
  assert.equal(many.lines.length, 2);
  const stranger = desk();
  stranger.drop(CLOSED.stranger);
  assert.equal(stranger.synced, 1, 'the account finds out whether it is still signed in');
  await stranger.pass(1000);
  assert.equal(stranger.lines.length, 2);
});

test('a line that has gone silent is given up', async () => {
  const d = desk();
  d.social();
  await d.pass(15000);
  assert.deepEqual(d.line.sent.map((m) => m.type), ['ping']);
  d.say({ type: 'pong', t: 0, now: d.clock.now() });
  await d.pass(15000);
  assert.deepEqual([d.line.sent.length, d.lines.length], [2, 1]);
  await d.pass(15000);
  assert.deepEqual([d.lines[0].closed, d.friends.live], ['cut', false]);
  await d.pass(1000);
  assert.equal(d.lines.length, 2);
});

test('a request that comes in is told at once, and the list follows', async () => {
  const d = desk(), { friends } = d;
  d.social();
  await d.pass(1000);
  d.asked.length = 0;
  d.lists.incoming = [pilot('Cat')];
  d.say({ type: 'friends', why: 'asked', who: pilot('Cat') });
  assert.deepEqual(d.news, [{ kind: 'asked', who: pilot('Cat') }]);
  assert.equal(friends.waiting, 0);
  await d.pass(200);
  assert.deepEqual([d.asked, friends.waiting, friends.relation('Cat'), friends.bondOf('Cat')], [[['GET', '/friends']], 1, 'incoming', 'incoming']);
  d.say({ type: 'friends', why: 'accepted', who: pilot('Dan') });
  assert.equal(d.news.at(-1).kind, 'friend');
});

test('what was done here is not fetched twice, unless something else happens as well', async () => {
  const d = desk(), { friends } = d;
  d.social();
  await d.pass(1000);
  d.asked.length = 0;
  d.answers.push({ said: { ...structuredClone(d.lists), done: 'sent', who: 'Cat', outgoing: [pilot('Cat')] } });
  assert.equal((await friends.request({ playerId: 'Cat' })).done, 'sent');
  assert.equal(friends.relation('Cat'), 'outgoing');
  d.say({ type: 'friends', why: 'changed' });
  await d.pass(2000);
  assert.deepEqual(d.asked, [['POST', '/friends/request', { playerId: 'Cat' }]], 'the echo of it can wait');
  // They say yes in that very moment.
  d.lists.friends.push(pilot('Cat'));
  d.say({ type: 'friends', why: 'accepted', who: pilot('Cat') });
  await d.pass(200);
  assert.deepEqual([d.asked.length, friends.relation('Cat')], [2, 'friend']);
  await d.pass(10000);
  assert.equal(d.asked.length, 3, 'and the echo comes in the end, for the other tabs of this account');
  d.say({ type: 'friends', why: 'changed' });
  await d.pass(200);
  assert.equal(d.asked.length, 4, 'something done in another tab is fetched at once');
});

test('a refusal has words, and one that shows an old list brings the new one', async () => {
  const d = desk(), { friends } = d;
  await breathe();
  d.asked.length = 0;
  for (const [no, fetched] of [['full', 0], ['often', 0], ['already', 1], ['nobody', 1], ['nothing', 1], ['lost', 0]]) {
    d.asked.length = 0;
    d.answers.push({ no });
    assert.deepEqual(await friends.request({ code: 'K7M9PQ' }), { no, text: NO_FRIEND[no] });
    await breathe();
    assert.equal(d.asked.filter(([method]) => method === 'GET').length, fetched, no);
  }
  d.answers.push({ no: 'something new' });
  assert.match((await friends.remove('Ben')).text, /^That did not work/);
  assert.deepEqual(d.asked.at(-1), ['DELETE', '/friends/Ben']);
});

test('several who ask for the lists at once share one question, and a look has one only when the lists are old', async () => {
  const d = desk(), { friends } = d;
  await breathe();
  d.asked.length = 0;
  await Promise.all([friends.fetch(), friends.fetch(), friends.fetch()]);
  assert.equal(d.asked.length, 1);
  friends.look();
  assert.equal(d.asked.length, 1);
  await d.pass(61000);
  friends.look();
  assert.equal(d.asked.length, 2);
  await breathe();
  // Without a connection the page says so, and the lists it had stay.
  d.answers.push({ no: 'lost' });
  await friends.fetch();
  assert.deepEqual([friends.failed, friends.ready, friends.friends.length], ['lost', true, 1]);
  await friends.fetch();
  assert.equal(friends.failed, null);
});

test('a name is looked up as it was typed', async () => {
  const d = desk();
  await breathe();
  d.answers.push({ said: { pilots: [pilot('Cat')] } });
  assert.deepEqual((await d.friends.search('Zoë & Co')).pilots.map((p) => p.id), ['Cat']);
  assert.deepEqual(d.asked.at(-1), ['GET', '/friends/search?q=Zo%C3%AB%20%26%20Co']);
});

test('an invitation is news once, keeps up with its lobby, and goes with it', async () => {
  const d = desk(), { friends } = d;
  d.social();
  d.say({ type: 'invited', invite: invitation('one') });
  d.say({ type: 'invited', invite: invitation('one', { count: 3 }) });
  assert.deepEqual([d.news.length, friends.invites.map((i) => [i.id, i.count]), friends.waiting], [1, [['one', 3]], 1]);
  d.say({ type: 'invited', invite: invitation('two', { expiresAt: 9e6 }) });
  assert.deepEqual(friends.invites.map((i) => i.id), ['two', 'one'], 'the newest first');
  // The line breaks. What is still open is known already, and one that came meanwhile is news.
  d.drop();
  await d.pass(1000);
  d.social({ Ben: { state: 'online' } }, [invitation('one', { expiresAt: 5e5 }), invitation('three', { expiresAt: 9.5e6 })]);
  assert.deepEqual([d.news.map((n) => n.invite.id), friends.invites.map((i) => i.id)], [['one', 'two', 'three'], ['three', 'one']]);
  d.told.length = 0;
  d.say({ type: 'uninvited', id: 'one' });
  d.say({ type: 'uninvited', id: 'one' });
  assert.deepEqual([friends.invites.map((i) => i.id), d.told], [['three'], ['invites']]);
});

test('an answer goes out once, and whoever says yes learns where to go', async () => {
  const d = desk(), { friends } = d;
  d.social({}, [invitation('one'), invitation('two')]);
  assert.equal(friends.answer('one', true).code, 'PUMA');
  assert.equal(friends.answer('one', true), null, 'a second press finds nothing');
  assert.equal(friends.answer('two', false).id, 'two');
  assert.deepEqual([d.line.sent, friends.invites], [[{ type: 'answer', id: 'one', join: true }, { type: 'answer', id: 'two', join: false }], []]);
});

test('an invitation of ours is followed from the press to the answer', async () => {
  const d = desk(), { friends } = d, state = () => friends.callOf('Ben')?.state ?? null;
  // The clock of the server is not ours, and what it says about time is meant by its own.
  d.ahead = 7e6;
  d.social();
  const there = () => d.clock.now() + d.ahead;
  friends.calling('Ben');
  assert.equal(state(), 'asking');
  await d.pass(5000);
  assert.equal(state(), null, 'without any word it can be sent again');
  friends.hear({ type: 'invite-sent', to: 'Ben', until: there() + INVITE.again });
  assert.equal(state(), 'sent');
  await d.pass(INVITE.again + 1);
  assert.equal(state(), null);
  friends.hear({ type: 'invite-answer', to: 'Ben', name: 'Ben', join: true });
  assert.deepEqual([state(), d.news.at(-1).kind, d.news.at(-1).join, d.news.at(-1).who.name], ['coming', 'answer', true, 'Ben']);
  friends.hear({ type: 'invite-answer', to: 'Ben', name: 'Ben', join: false, until: there() + INVITE.refused });
  assert.equal(state(), 'no');
  await d.pass(INVITE.refused + 1);
  assert.equal(state(), null);
  friends.hear({ type: 'invite-no', to: 'Ben', why: 'soon', text: 'You have just invited them.', until: there() + 5000 });
  assert.deepEqual([state(), d.news.at(-1)], ['sent', { kind: 'no', text: 'You have just invited them.' }]);
  friends.calling('Ben');
  friends.hear({ type: 'invite-no', to: 'Ben', why: 'full', text: 'There is no free place.' });
  assert.equal(state(), null);
  // Somebody who is no friend any more still has a name.
  friends.hear({ type: 'invite-answer', to: 'Zed', name: 'Zed', join: true });
  assert.deepEqual(d.news.at(-1).who, { id: 'Zed', name: 'Zed' });
});

test('the seats around us count only in the place they are in', async () => {
  const d = desk(), { friends } = d;
  await breathe();
  friends.hear({ type: 'pilots', code: 'PUMA', seats: { 2: 'friend', 3: 'new', 4: 'incoming' }, friends: ['Ben'] });
  assert.deepEqual([2, 3, 4, 5].map((seat) => friends.at(seat, 'PUMA')), ['friend', 'new', 'incoming', null]);
  assert.deepEqual([friends.at(2, 'WREN'), friends.beside('Ben', 'PUMA'), friends.beside('Ben', 'WREN'), friends.beside('Cat', 'PUMA')], [null, true, false, false]);
  friends.hear({ type: 'befriended', id: 3, done: 'sent' }, 'Cat');
  friends.hear({ type: 'befriended', id: 4, done: 'friends' }, 'Dan');
  assert.deepEqual([friends.at(3, 'PUMA'), friends.at(4, 'PUMA'), d.news], ['outgoing', 'friend', [{ kind: 'done', name: 'Cat', done: 'sent' }, { kind: 'done', name: 'Dan', done: 'friends' }]]);
  friends.hear({ type: 'befriended', id: 2, no: 'full', text: NO_FRIEND.full });
  assert.deepEqual([friends.at(2, 'PUMA'), d.news.at(-1)], ['friend', { kind: 'no', text: NO_FRIEND.full }]);
});

// ---- several pages in front of the real server ----

// Everybody signed in on the title screen, and all of them friends with the first.
async function crew(...names) {
  const b = browser({ accounts: true }), pages = names.map((name, i) => b.page(name, { color: i })), [first, ...rest] = pages;
  for (const page of pages) await page.signIn();
  for (const page of rest) { await first.friends.request({ playerId: page.account.id }); await page.friends.accept(first.account.id); }
  await b.rest(1000);
  for (const page of pages) page.news.length = 0;
  return [b, ...pages];
}
const kinds = (page) => page.news.map((n) => n.kind);
// What the button of the list does, see src/ui/Friends.js.
const invite = (from, to) => { from.friends.calling(to.account.id); from.act(from.race.room ?? from.race.party ? 'invite' : 'host', { to: to.account.id }); };
const say = (page, join) => { const card = page.friends.answer(page.friends.invites[0].id, join); if (join) page.act('visit', card); };

test('two pilots find each other by code and by name, ask, and are friends on both pages at once', async () => {
  const b = browser({ accounts: true }), ann = b.page('Ann'), ben = b.page('Ben');
  await ann.signIn();
  await ben.signIn();
  assert.deepEqual([ann.friends.live, ann.friends.ready, ann.friends.friends], [true, true, []]);
  const found = await ann.friends.search('be');
  assert.deepEqual(found.pilots.map((p) => [p.name, p.friendCode, p.relation]), [['Ben', ben.friends.code, null]]);
  assert.equal((await ann.friends.request({ code: ben.friends.code })).done, 'sent');
  await b.rest(500);
  assert.deepEqual([kinds(ben), ben.friends.waiting, ann.friends.relation(ben.account.id)], [['asked'], 1, 'outgoing']);
  assert.equal((await ben.friends.accept(ann.account.id)).done, 'friends');
  await b.rest(500);
  assert.deepEqual([ann, ben].map((p) => [p.friends.friends.length, p.friends.online, p.friends.waiting]), [[1, 1, 0], [1, 1, 0]]);
  assert.deepEqual(kinds(ann), ['friend']);
  await b.rest(3000);
  await ann.friends.remove(ben.account.id);
  await b.rest(500);
  assert.deepEqual([ann.friends.friends, ben.friends.friends, kinds(ben)], [[], [], ['asked']], 'a goodbye is quiet');
});

test('an invitation from the title screen opens a lobby for both', async () => {
  const [b, ann, ben] = await crew('Ann', 'Ben');
  invite(ann, ben);
  assert.equal(ann.friends.callOf(ben.account.id).state, 'sent');
  await b.rest(500);
  const [card] = ben.friends.invites;
  assert.deepEqual([ann.screen, kinds(ben), card.from.name, card.kind, card.code, card.count], ['lobby', ['invite'], 'Ann', 'room', ann.room.code, 1]);
  assert.equal(ann.friends.placeOf(ben.account.id).state, 'online');
  say(ben, true);
  await b.rest(1000);
  assert.deepEqual([ben.screen, ben.room.code, ben.friends.invites], ['lobby', ann.room.code, []]);
  assert.deepEqual([kinds(ann), ann.news[0].join, ann.friends.callOf(ben.account.id)?.state], [['answer'], true, 'coming']);
  assert.deepEqual([ann.friends.beside(ben.account.id, ann.room.code), ben.friends.at(ann.race.id, ann.room.code)], [true, 'friend']);
});

test('a no reaches the friend who asked, who can not ask again at once', async () => {
  const [b, ann, ben] = await crew('Ann', 'Ben');
  invite(ann, ben);
  await b.rest(500);
  say(ben, false);
  await b.rest(500);
  assert.deepEqual([ann.news.map(({ kind, join }) => [kind, join]), ann.friends.callOf(ben.account.id).state, ben.screen], [[['answer', false]], 'no', null]);
  invite(ann, ben);
  await b.rest(500);
  assert.deepEqual([kinds(ann), ben.friends.invites, ann.friends.callOf(ben.account.id).state], [['answer', 'no'], [], 'sent']);
  await b.rest(INVITE.refused);
  invite(ann, ben);
  await b.rest(500);
  assert.equal(ben.friends.invites.length, 1);
});

test('the leader of a closed party brings a friend in, and nobody else gets through the door', async () => {
  const [b, ann, ben, cat] = await crew('Ann', 'Ben', 'Cat');
  ann.rank();
  ann.act('mode', { mode: 'team' });
  ann.act('door', { on: false });
  assert.deepEqual([ann.party.mode, ann.party.open], ['team', false]);
  await b.rest(1000);
  const place = ben.friends.placeOf(ann.account.id);
  assert.deepEqual([place.state, place.count, place.code, place.joinable], ['party', 1, undefined, false]);
  invite(ann, ben);
  await b.rest(500);
  assert.deepEqual([ben.friends.invites[0].kind, ben.friends.invites[0].mode], ['party', 'team']);
  cat.act('visit', { kind: 'party', code: ann.party.code });
  await b.rest(500);
  assert.notEqual(cat.party?.code, ann.party.code, 'the code alone does not open it');
  assert.ok(cat.race.error);
  say(ben, true);
  await b.rest(1000);
  assert.deepEqual([ben.screen, ben.party.code, ann.party.members.length, ann.party.open], ['party', ann.party.code, 2, false]);
  assert.deepEqual([ann.friends.beside(ben.account.id, ann.party.code), ben.friends.beside(ann.account.id, ann.party.code)], [true, true]);
});

test('whoever follows a friend leaves where they were, wherever that is', async () => {
  const [b, ann, ben] = await crew('Ann', 'Ben');
  ann.act('create');
  // Out of a lobby of their own.
  ben.act('create');
  const old = ben.room.code;
  ben.act('visit', { kind: 'room', code: ann.room.code });
  await b.rest(1000);
  assert.deepEqual([ben.screen, ben.room.code, ann.room.players.filter((p) => !p.bot).length, b.hub.rooms.has(old)], ['lobby', ann.room.code, 2, false]);
  // Out of that one into a party.
  ann.act('leave');
  ann.act('close');
  ann.rank();
  ann.act('mode', { mode: 'team' });
  await b.rest(1000);
  const { code } = ben.friends.placeOf(ann.account.id);
  ben.act('visit', { kind: 'party', code });
  await b.rest(1000);
  assert.deepEqual([ben.screen, ben.party.code, ben.race.room], ['party', ann.party.code, null]);
  // And out of a party into a lobby.
  ann.act('close');
  ann.enter();
  ann.act('create');
  await b.rest(1000);
  ben.act('visit', { kind: 'room', code: ben.friends.placeOf(ann.account.id).code });
  await b.rest(1000);
  assert.deepEqual([ben.screen, ben.room.code, ben.race.party, ben.race.ranked], ['lobby', ann.room.code, null, false]);
  // Where they are already, nothing happens.
  ben.act('visit', { kind: 'room', code: ann.room.code });
  assert.equal(ben.race.room.code, ann.room.code);
});

test('nobody is pulled out of a ranked race, and their friends see that they fly', async () => {
  const [b, ann, ben] = await crew('Ann', 'Ben');
  ben.rank();
  ben.act('ready', { on: true });
  await b.when('a match', () => ben.race.room?.ranked, 200000);
  const { code } = ben.race.room;
  await b.rest(1000);
  assert.deepEqual([ann.friends.placeOf(ben.account.id).state, ann.friends.placeOf(ben.account.id).joinable, JSON.stringify(ann.friends.placeOf(ben.account.id)).includes(code)], ['racing', false, false]);
  invite(ann, ben);
  await b.rest(500);
  assert.equal(ben.friends.invites.length, 1, 'the invitation waits');
  ben.act('visit', ben.friends.invites[0]);
  assert.equal(ben.race.room.code, code);
});

test('an invitation ends with the lobby it is for', async () => {
  const [b, ann, ben] = await crew('Ann', 'Ben');
  invite(ann, ben);
  await b.rest(500);
  assert.equal(ben.friends.invites.length, 1);
  ann.act('leave');
  await b.rest(1000);
  assert.deepEqual([ben.friends.invites, ben.friends.waiting], [[], 0]);
});

test('whoever signs in inside a lobby keeps the seat, and friends can see and ask from then on', async () => {
  const [b, ann, ben] = await crew('Ann', 'Ben'), gus = b.page('Gus', { color: 5 });
  ann.act('create');
  await b.rest();
  gus.enter(ann.room.code);
  await b.rest(1000);
  const seat = gus.race.id;
  assert.deepEqual([gus.screen, gus.friends.live, ann.friends.at(seat, ann.room.code)], ['lobby', false, null], 'a guest is nobody to be friends with');
  await gus.signIn();
  await b.rest(1500);
  assert.deepEqual([gus.race.id, gus.room.code, ann.friends.at(seat, ann.room.code)], [seat, ann.room.code, 'new']);
  ann.act('befriend', { id: seat });
  await b.rest(500);
  assert.deepEqual([ann.news.map(({ kind, name }) => [kind, name]), kinds(gus), gus.friends.at(ann.race.id, ann.room.code)], [[['done', 'Gus']], ['asked'], 'incoming']);
  gus.act('befriend', { id: ann.race.id });
  await b.rest(1000);
  assert.deepEqual([ann.friends.at(seat, ann.room.code), gus.friends.friends.length, ann.friends.friends.length], ['friend', 1, 2]);
  // Now they can bring somebody as well.
  invite(gus, ben);
  await b.rest(500);
  assert.equal(gus.news.at(-1).text, 'You can only invite friends.');
});

test('where Google opens in the same tab, it leads back into the lobby, or into the party somebody was invited to', async () => {
  const [b, ann] = await crew('Ann'), [gus, hal] = ['Gus', 'Hal'].map((name, i) => b.page(name, { color: 5 + i }));
  for (const page of [gus, hal]) page.account.mouse = () => false;   // no small window with a finger
  ann.act('create');
  await b.rest();
  gus.enter(ann.room.code);
  await b.rest(1000);
  const seat = gus.race.id;
  gus.act('crew-sign-in');
  await b.rest(0);
  assert.equal(gus.went, '/api/auth/google?to=lobby');
  await gus.comeBack();
  gus.resume();
  await b.rest(1500);
  assert.deepEqual([gus.account.state, gus.room.code, gus.race.id, ann.friends.at(seat, ann.room.code)], ['in', ann.room.code, seat, 'new'], 'the same seat, and now somebody to be friends with');
  // It is for once. After that the page starts on the title like any other.
  await gus.comeBack();
  gus.resume();
  await b.rest(500);
  assert.equal(gus.race.open, false);

  // From the title it leads back to the list, and from the gate of Ranked through the gate.
  hal.act('crew-sign-in');
  await b.rest(0);
  assert.equal(hal.went, '/api/auth/google?to=friends');
  ann.act('leave');
  ann.rank();
  ann.act('door', { on: true });
  await b.rest(500);
  hal.rank(ann.party.code);
  assert.equal(hal.screen, 'gate');
  hal.act('ranked-sign-in');
  await b.rest(0);
  assert.equal(hal.went, '/api/auth/google?to=ranked');
  await hal.comeBack();
  hal.rank();
  await b.rest(1000);
  assert.equal(hal.party.code, ann.party.code);
});

test('a tunnel costs nobody their friends: the line comes back and brings what they missed', async () => {
  const [b, ann, ben] = await crew('Ann', 'Ben');
  ben.drop();
  assert.equal(ben.friends.live, false);
  invite(ann, ben);
  await b.rest(250);
  assert.deepEqual([ann.friends.callOf(ben.account.id).state, ben.friends.invites], ['sent', []]);
  await b.when('the line is back', () => ben.friends.live);
  assert.deepEqual([ben.friends.online, ben.friends.invites.length, kinds(ben), kinds(ann)], [1, 1, ['invite'], []]);
  // Whoever stays away is offline after a while, and is asked in vain.
  ben.offline = true;
  ben.drop(CLOSED.version);
  await b.rest(7000);
  assert.equal(ann.friends.placeOf(ben.account.id).state, 'offline');
  await b.rest(INVITE.again);
  invite(ann, ben);
  assert.deepEqual(ann.news.at(-1), { kind: 'no', text: 'They are not online.' });
});

test('signing out takes a pilot off every list of friends, and out of the invitations', async () => {
  const [b, ann, ben] = await crew('Ann', 'Ben');
  invite(ann, ben);
  await b.rest(500);
  await ben.signOut();
  await b.rest(7000);
  assert.deepEqual([ben.friends.friends, ben.friends.invites, ben.friends.live], [[], [], false]);
  assert.equal(ann.friends.placeOf(ben.account.id ?? ann.friends.friends[0].id).state, 'offline');
});
