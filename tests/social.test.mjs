// Who is told what about their friends, with the real store and a clock that is turned by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOSED, INVITE } from '../src/net/friends.js';
import { SEATS, VERSION } from '../src/net/protocol.js';
import { SQUAD } from '../src/net/ranked.js';
import { realStore, service } from './ranked-kit.mjs';

// A race server with these accounts, all of them friends with the first one.
function world(names, options = {}) {
  let s = null;
  const store = realStore(() => s?.now ?? 5e6);
  s = service({ store, ...options });
  const ids = names.map((name) => store.add(name)), [first, ...rest] = ids;
  for (const id of rest) { store.ask(first, id); store.accept(id, first); }
  // A page that is open somewhere, with its line for news of friends.
  s.page = (id, { version = VERSION, address = `9.9.9.${ids.indexOf(id)}` } = {}) => {
    const c = { got: [], closed: null, session: true, page: null };
    const hangUp = () => { if (c.page) s.hub.social.close(c.page); };
    c.socket = { bufferedAmount: 0, send: (data) => c.got.push(JSON.parse(data)), close: (code) => { c.closed = code; hangUp(); }, kill: () => { c.closed = 'killed'; hangUp(); } };
    c.page = s.hub.social.open(c.socket, address, id && { id, still: () => c.session && store.all.has(id) }, version);
    c.say = (type, fields = {}) => s.hub.social.receive(c.page, JSON.stringify({ type, ...fields }), false);
    c.heard = (type) => c.got.filter((m) => m.type === type);
    c.last = (type) => c.heard(type).at(-1);
    c.leave = hangUp;
    c.at = (other) => c.got.findLast((m) => m.type === 'presence' && m.id === other)?.status ?? c.last('social').friends[other];
    return c;
  };
  // Their race page, with a seat.
  s.fly = (id, options) => s.player(id, { address: `8.8.8.${ids.indexOf(id)}`, name: names[ids.indexOf(id)], ...options });
  return Object.assign(s, { ids });
}

test('a page hears at once where its friends are, and whoever is no friend stays out of it', () => {
  const s = world(['Ann', 'Ben', 'Cat']), [ann, ben, cat] = s.ids, dan = s.store.add('Dan');
  const b = s.page(ben);
  s.store.ask(dan, ann);
  s.page(dan);
  const a = s.page(ann);
  assert.deepEqual(a.got, [{ type: 'social', now: s.now, friends: { [ben]: { state: 'online' }, [cat]: { state: 'offline' } }, invites: [] }]);
  s.pass(1000);
  assert.deepEqual([b.at(ann), b.at(cat)], [{ state: 'online' }, undefined], 'friends of a friend are not friends');
  assert.ok(!JSON.stringify([a.got, b.got]).includes(dan), 'and a request says nothing about where somebody is');
});

test('a friend is followed from the menus to a lobby, through a race and out', () => {
  const s = world(['Ann', 'Ben']), [ann, ben] = s.ids, a = s.page(ann), page = s.page(ben), states = () => a.heard('presence').map((m) => m.status.state);
  s.pass(1000);
  assert.deepEqual(a.at(ben), { state: 'online' });
  const b = s.fly(ben), gus = s.player(null);
  b.say('create');
  const { code } = b.last('room');
  s.pass(1000);
  assert.deepEqual(a.at(ben), { state: 'lobby', code, count: 1, max: SEATS, joinable: true });
  gus.say('join', { code });
  s.pass(1000);
  assert.equal(a.at(ben).count, 2);
  for (const p of [b, gus]) p.say('vote', { map: 7 });
  s.ready(b, gus);
  s.start(b, gus);
  s.pass(1000);
  assert.deepEqual([a.at(ben).state, a.at(ben).code, a.at(ben).joinable], ['racing', code, true], 'whoever comes now waits there for the next race');
  b.say('leave');
  s.pass(1000);
  assert.deepEqual(a.at(ben), { state: 'online' });
  b.cut(true);
  page.leave();
  s.pass(1000);
  assert.deepEqual(a.at(ben), { state: 'online' }, 'a page that is loaded again has not gone');
  s.pass(6000);
  assert.deepEqual([a.at(ben).state, Math.abs(a.at(ben).seenAt - s.now) < 8000], ['offline', true]);
  assert.deepEqual(states(), ['online', 'lobby', 'lobby', 'racing', 'online', 'offline'].slice(states()[0] === 'online' ? 0 : 1), 'and nothing is said twice');
  assert.ok(s.store.friends(ann).friends[0].seenAt > 0);
});

test('a page that is loaded again does not flicker, and two pages are one friend', () => {
  const s = world(['Ann', 'Ben']), [ann, ben] = s.ids, a = s.page(ann), one = s.page(ben), two = s.page(ben);
  s.pass(1000);
  one.leave();
  s.pass(10000);
  assert.equal(a.heard('presence').length, 1);
  two.leave();
  s.pass(3000);
  s.page(ben);
  s.pass(10000);
  assert.deepEqual([a.heard('presence').length, a.at(ben)], [1, { state: 'online' }]);
});

test('a party shows its code only when a friend may simply come in', () => {
  const s = world(['Ann', 'Ben', 'Cat', 'Dan']), [ann, ben, cat, dan] = s.ids, a = s.page(ann), b = s.fly(ben);
  b.say('ranked', { mode: 'solo' });
  s.pass(1000);
  assert.deepEqual(a.at(ben), { state: 'party', count: 1, max: SQUAD, mode: 'solo', open: true, joinable: false }, 'whoever flies alone is left in peace');
  b.say('mode', { mode: 'team' });
  s.pass(1000);
  assert.deepEqual(a.at(ben), { state: 'party', code: b.party.code, count: 1, max: SQUAD, mode: 'team', open: true, joinable: true });
  b.say('door', { on: false });
  s.pass(1000);
  assert.deepEqual([a.at(ben).open, a.at(ben).joinable, 'code' in a.at(ben)], [false, false, false]);
  b.say('door', { on: true });
  const [c, d] = [cat, dan].map((id) => s.pilot(id, { mode: 'team', code: b.party.code }));
  s.pass(1000);
  assert.deepEqual([a.at(cat).count, a.at(cat).joinable], [SQUAD, false], 'a full one is full');
  d.say('leave');
  s.ready(b, c);
  s.pass(1000);
  assert.deepEqual([a.at(ben).count, a.at(ben).joinable], [2, false], 'and a search is not called off by somebody walking in');
});

test('a ranked race is only a race to the outside', () => {
  const s = world(['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay', 'Gil']), [ann, ...six] = s.ids, a = s.page(ann), pilots = six.map((id) => s.pilot(id));
  s.find(...pilots);
  s.pass(1000);
  assert.deepEqual(a.at(six[0]), { state: 'racing', mode: 'solo', joinable: false });
  assert.ok(!JSON.stringify(a.got).includes(pilots[0].match.code));
});

// ---- invitations ----

test('an invitation arrives with everything there is to know, keeps up, and ends when they are there', () => {
  const s = world(['Ann', 'Ben']), [ann, ben] = s.ids, one = s.page(ben), two = s.page(ben), a = s.fly(ann, { color: 4 });
  a.say('create');
  const { code } = a.last('room');
  a.say('invite', { to: ben });
  const until = s.now + INVITE.again;
  assert.deepEqual(a.last('invite-sent'), { type: 'invite-sent', to: ben, until });
  const { invite } = one.last('invited');
  assert.deepEqual(invite, { id: invite.id, from: { id: ann, name: 'Ann', color: 4, look: invite.from.look, rank: null }, kind: 'room', code, mode: null, count: 1, max: SEATS, expiresAt: s.now + INVITE.ms });
  assert.deepEqual(two.last('invited').invite, invite, 'on every page of theirs');
  assert.deepEqual(s.page(ben).last('social').invites, [invite], 'also on one that is opened later');
  s.player(null).say('join', { code });
  s.pass(1000);
  assert.deepEqual([one.last('invited').invite.count, one.last('invited').invite.id, one.heard('invited').length], [2, invite.id, 2]);
  one.say('answer', { id: invite.id, join: true });
  assert.deepEqual([a.last('invite-answer'), two.last('uninvited').id], [{ type: 'invite-answer', to: ben, name: 'Ben', join: true }, invite.id]);
  s.fly(ben).say('join', { code });
  s.pass(1000);
  s.skip(INVITE.again);
  a.say('invite', { to: ben });
  assert.deepEqual([a.last('invite-no').why, s.page(ben).last('social').invites], ['there', []]);
});

test('an invitation is refused for a reason, and the reason is said', () => {
  const s = world(['Ann', 'Ben', 'Cat']), [ann, ben, cat] = s.ids, dan = s.store.add('Dan'), a = s.fly(ann), why = (to) => { const n = a.got.length; a.say('invite', { to }); const m = a.got.slice(n).find((g) => g.type.startsWith('invite')); return m.why ?? m.type; };
  assert.equal(why(ben), 'nowhere');
  a.say('create');
  assert.equal(why(ben), 'offline');
  s.page(ben); s.page(dan);
  assert.deepEqual([why(dan), why('aaaaaaaaaaaa')], ['strangers', 'strangers'], 'which is all somebody hears about an account that is not a friend');
  assert.deepEqual([why(ben), why(ben)], ['invite-sent', 'soon']);
  assert.ok(a.last('invite-no').until > s.now && a.last('invite-no').text);
  const guest = s.player(null);
  guest.say('create');
  guest.say('invite', { to: ben });
  assert.equal(guest.last('invite-no').why, 'guest');
  a.session = false;
  assert.equal(why(ben), 'guest', 'also when they have signed out since');
  a.session = true;
  s.page(cat);
  for (let i = 0; i < SEATS - 1; i++) s.player(null, { address: `7.7.7.${i}` }).say('join', { code: a.last('room').code });
  assert.equal(why(cat), 'full');
});

test('no thank you: the sender hears it and waits a minute', () => {
  const s = world(['Ann', 'Ben']), [ann, ben] = s.ids, b = s.page(ben), a = s.fly(ann);
  a.say('create');
  a.say('invite', { to: ben });
  b.say('answer', { id: b.last('invited').invite.id, join: false });
  assert.deepEqual(a.last('invite-answer'), { type: 'invite-answer', to: ben, name: 'Ben', join: false, until: s.now + INVITE.refused });
  s.pass(INVITE.again + 1000);
  a.say('invite', { to: ben });
  assert.equal(a.last('invite-no').why, 'soon');
  s.skip(INVITE.refused);
  a.say('invite', { to: ben });
  assert.equal(b.heard('invited').length, 2);
  // Somebody else's invitation is none of their business.
  const { id } = b.last('invited').invite, n = a.got.length;
  s.page(ann).say('answer', { id, join: false });
  for (const wrong of ['aaaaaaaaaaaa', '', null, 5]) b.say('answer', { id: wrong, join: true });
  assert.equal(a.got.length, n);
});

test('an invitation ends with its time, and with the place it was for', () => {
  const s = world(['Ann', 'Ben']), [ann, ben] = s.ids, b = s.page(ben), a = s.fly(ann), open = () => b.heard('invited').map((m) => m.invite.id).filter((id) => !b.heard('uninvited').some((m) => m.id === id));
  a.say('create');
  a.say('invite', { to: ben });
  assert.equal(open().length, 1);
  a.say('leave');
  s.pass(600);
  assert.equal(open().length, 0, 'nobody is left there');
  s.skip(INVITE.again);
  a.say('create');
  a.say('invite', { to: ben });
  s.skip(INVITE.ms - 1000);
  assert.equal(open().length, 1);
  s.skip(2000);
  assert.equal(open().length, 0);
  // A second one replaces the first.
  a.say('invite', { to: ben });
  s.skip(INVITE.again + 100);
  a.say('invite', { to: ben });
  assert.equal(open().length, 1);
  s.hub.social.unfriend(ben, ann);
  assert.equal(open().length, 0, 'and it goes with the friendship');
});

test('an invitation is a pass into a closed party, for the one who was asked and nobody else', () => {
  const s = world(['Ann', 'Ben', 'Cat', 'Dan']), [ann, ben, cat, dan] = s.ids, b = s.page(ben), a = s.pilot(ann, { mode: 'team' }), { code } = a.party;
  a.say('door', { on: false });
  a.say('invite', { to: ben });
  const { invite } = b.last('invited');
  assert.deepEqual([invite.kind, invite.code, invite.mode, invite.count, invite.max], ['party', code, 'team', 1, SQUAD]);
  const c = s.pilot(cat, { mode: 'team', code });
  assert.deepEqual([c.last('error').code, c.party.code === code], ['party-closed', false]);
  b.say('answer', { id: invite.id, join: true });
  const flyer = s.pilot(ben, { mode: 'team', code });
  assert.deepEqual([flyer.party.code, a.party.members.length], [code, 2]);
  s.pass(1000);
  flyer.say('leave');
  s.pass(1000);
  const again = s.pilot(ben, { mode: 'team', code });
  assert.equal(again.last('error').code, 'party-closed', 'it is good for once');
  // Only the leader can hand one out while the door is closed.
  s.hub.social.ask(ben, dan); s.hub.social.accept(dan, ben);
  s.skip(INVITE.again);
  a.say('invite', { to: ben });
  s.pilot(ben, { mode: 'team', code });
  const member = [...s.hub.people.values()].find((p) => p.pilot === ben && p.party?.code === code), heard = [];
  assert.ok(member);
  s.page(dan);
  member.client.socket.send = (data) => heard.push(JSON.parse(data));
  s.hub.social.invite(member, dan);
  assert.equal(heard.find((m) => m.type === 'invite-no').why, 'closed');
});

test('nobody is buried in invitations', () => {
  const names = ['Ann', ...Array.from({ length: INVITE.most + 1 }, (_, i) => `F${i}`)], s = world(names), [ann, ...friends] = s.ids, a = s.page(ann), answers = friends.map((id) => { const f = s.fly(id); f.say('create'); f.say('invite', { to: ann }); return f.got.at(-1).why ?? f.got.at(-1).type; });
  assert.deepEqual([a.heard('invited').length, answers.at(-1), answers.at(-2)], [INVITE.most, 'busy', 'invite-sent']);
  // And one account cannot ask without end.
  const t = world(['Ann', 'Ben'], { limits: { social: { ask: { rate: 0.001, burst: 2 } } } }), b = t.page(t.ids[1]), flyer = t.fly(t.ids[0]);
  flyer.say('create');
  for (let i = 0; i < 4; i++) { flyer.say('invite', { to: t.ids[1] }); t.skip(INVITE.again + 100); }
  assert.deepEqual([b.heard('invited').length, flyer.last('invite-no').why], [2, 'often']);
});

// ---- the people around one ----

test('in a lobby the seats of other accounts can be added, and only friends are named', () => {
  const s = world(['Ann', 'Ben']), [ann, ben] = s.ids, cat = s.store.add('Cat'), a = s.fly(ann), b = s.fly(ben), c = s.fly(cat, { address: '6.6.6.6', name: 'Cat' }), gus = s.player(null, { address: '5.5.5.5' });
  a.say('create');
  const { code } = a.last('room');
  s.pass(1000);
  assert.equal(a.last('pilots'), undefined, 'alone there is nobody to say anything about');
  for (const p of [b, c, gus]) p.say('join', { code });
  s.pass(1000);
  assert.deepEqual(a.last('pilots'), { type: 'pilots', code, seats: { [b.id]: 'friend', [c.id]: 'new' }, friends: [ben] });
  assert.deepEqual([c.last('pilots'), gus.last('pilots')], [{ type: 'pilots', code, seats: { [a.id]: 'new', [b.id]: 'new' }, friends: [] }, undefined], 'a guest is told nothing');
  const heard = (p, ...ids) => ids.map((id) => JSON.stringify(p.got).includes(id));
  assert.deepEqual([heard(a, cat), heard(b, cat), heard(c, ann, ben)], [[false], [false], [false, false]], 'the account behind the seat of a stranger stays a secret');
  const other = s.page(cat);
  a.say('befriend', { id: c.id });
  assert.deepEqual(a.last('befriended'), { type: 'befriended', id: c.id, done: 'sent' });
  s.pass(1000);
  assert.deepEqual([a.last('pilots').seats[c.id], c.last('pilots').seats[a.id], other.last('friends').why, other.last('friends').who.name], ['outgoing', 'incoming', 'asked', 'Ann']);
  c.say('befriend', { id: a.id });
  s.pass(1000);
  assert.deepEqual([c.last('befriended').done, a.last('pilots').seats[c.id]], ['friends', 'friend']);
  a.say('befriend', { id: c.id });
  assert.deepEqual([a.last('befriended').no, Boolean(a.last('befriended').text)], ['already', true]);
  const n = a.got.length;
  a.say('befriend', { id: gus.id });
  a.say('befriend', { id: a.id });
  a.say('befriend', { id: 200 });
  assert.equal(a.got.length, n, 'a guest has no account to be friends with');
  assert.deepEqual([heard(b, cat), heard(c, ben), heard(gus, ann, ben, cat)], [[false], [false], [false, false, false]]);
  assert.deepEqual(a.last('pilots').friends.sort(), [ben, cat].sort());
  c.say('leave');
  s.pass(1000);
  assert.deepEqual([a.last('pilots').seats, a.last('pilots').friends], [{ [b.id]: 'friend' }, [ben]]);
});

test('after a ranked race everybody in it can still be added, also those who have gone', () => {
  const s = world(['Ann']), [ann] = s.ids, others = ['Ben', 'Cat', 'Dan', 'Eve', 'Fay'].map((name) => s.store.add(name)), a = s.pilot(ann), rest = others.map((id, i) => s.pilot(id, { address: `4.4.4.${i}` }));
  s.find(a, ...rest);
  s.start(a, ...rest);
  s.pass(1000);
  assert.deepEqual(new Set(Object.values(a.last('pilots').seats)), new Set(['new']));
  assert.equal(Object.keys(a.last('pilots').seats).length, 5);
  rest[0].say('leave');
  s.pass(1000);
  assert.equal(Object.keys(a.last('pilots').seats).length, 5);
  a.say('befriend', { id: rest[0].id });
  assert.equal(a.last('befriended').done, 'sent');
  assert.equal(s.store.circle(ann).get(others[0]), 'outgoing');
});

test('in a party the members can be added too', () => {
  const s = world(['Ann']), [ann] = s.ids, ben = s.store.add('Ben'), a = s.pilot(ann, { mode: 'team' }), b = s.pilot(ben, { mode: 'team', code: a.party.code, address: '3.3.3.3' });
  s.pass(1000);
  assert.deepEqual(a.last('pilots'), { type: 'pilots', code: a.party.code, seats: { [b.id]: 'new' }, friends: [] });
  b.say('befriend', { id: a.id });
  s.pass(1000);
  assert.equal(a.last('pilots').seats[b.id], 'incoming');
});

test('whoever is in a closed party knows which friends are in it, and nobody else learns its code', () => {
  const s = world(['Ann', 'Ben', 'Cat']), [ann, ben, cat] = s.ids, page = s.page(ann), a = s.pilot(ann, { mode: 'team' });
  s.pilot(ben, { mode: 'team', code: a.party.code, address: '3.3.3.3' });
  a.say('door', { on: false });
  s.pass(1000);
  assert.deepEqual([a.party.open, a.last('pilots').friends], [false, [ben]]);
  assert.deepEqual([page.at(ben).state, page.at(ben).code, page.at(ben).joinable], ['party', undefined, false]);
  assert.equal(s.hub.social.place(cat).state, 'offline');
});

// ---- accounts and lines ----

test('an account that is deleted is gone from every page at once', () => {
  const s = world(['Ann', 'Ben']), [ann, ben] = s.ids, a = s.page(ann), b = s.page(ben), flyer = s.fly(ann);
  flyer.say('create');
  flyer.say('invite', { to: ben });
  s.hub.social.erase(ann);
  assert.deepEqual([a.closed, b.last('friends').why, b.last('uninvited').id, s.store.friends(ben).friends], [CLOSED.stranger, 'changed', b.last('invited').invite.id, []]);
  s.pass(10000);
  assert.deepEqual(s.log, []);
});

test('nobody gets in without a session, with an old page, or with too many', () => {
  const s = world(['Ann', 'Ben'], { limits: { social: { each: 2, address: 3 } } }), [ann, ben] = s.ids;
  assert.equal(s.page(null).closed, CLOSED.stranger);
  assert.equal(s.page(ann, { version: VERSION - 1 }).closed, CLOSED.version);
  assert.equal(s.page(ann, { version: NaN }).closed, CLOSED.version);
  const [one, two, three] = [1, 2, 3].map(() => s.page(ann, { address: '1.2.3.4' }));
  assert.deepEqual([one.closed, two.closed, three.closed], [null, null, CLOSED.many]);
  assert.equal(s.hub.social.admits('1.2.3.4'), true);
  s.page(ben, { address: '1.2.3.4' });
  assert.deepEqual([s.hub.social.admits('1.2.3.4'), s.hub.social.admits('1.2.3.5'), s.hub.social.size], [false, true, 3]);
});

test('a session that ends takes its pages along', () => {
  const s = world(['Ann', 'Ben']), [ann, ben] = s.ids, a = s.page(ann), b = s.page(ben);
  s.pass(1000);
  b.session = false;
  s.pass(31000);
  assert.deepEqual([b.closed, a.closed], [CLOSED.stranger, null]);
  s.pass(6000);
  assert.equal(a.at(ben).state, 'offline');
});

test('whatever a page says, the others never notice, and one that does not listen is hung up on', () => {
  const s = world(['Ann', 'Ben']), [ann, ben] = s.ids, a = s.page(ann);
  for (const data of ['', '{', '[]', 'null', '{"type":"hello"}', '{"type":"create"}', '{"type":"__proto__"}', '{"type":"answer"}', '{"type":"answer","id":{},"join":1}']) s.hub.social.receive(a.page, data, false);
  s.hub.social.receive(a.page, Buffer.alloc(10), true);
  assert.deepEqual([a.got.length, s.log], [1, []]);
  s.pass(20000);
  a.say('ping', { t: 5 });
  assert.deepEqual(a.last('pong'), { type: 'pong', t: 5, now: s.now });
  for (let i = 0; i < 100; i++) a.say('ping', { t: 6 });
  assert.ok(a.heard('pong').length < 30, 'and one that never stops is not answered');
  a.socket.bufferedAmount = 1e9;
  s.fly(ben).say('create');
  s.pass(1000);
  assert.equal(a.closed, 'killed');
  s.hub.stop();
});

test('a store that fails is a line in the log', () => {
  const s = world(['Ann', 'Ben']), [ann, ben] = s.ids, a = s.fly(ann);
  s.page(ben);
  a.say('create');
  s.store.friend = () => { throw new Error('disk full'); };
  a.say('invite', { to: ben });
  s.pass(1000);
  assert.ok(s.log.length >= 1 && s.log.length < 40);
  assert.equal(a.last('room').phase, 'lobby');
});
