// Friends over HTTP and over a real socket. The rules of the store are in shop-store.test.mjs, who is told what in social.test.mjs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { attachRace } from '../server/attach.js';
import { CLOSED, MAX_FRIENDS } from '../src/net/friends.js';
import { PATH, VERSION } from '../src/net/protocol.js';
import { SITE, openSite } from './accounts-kit.mjs';
import { levels } from './server-kit.mjs';

const LOTS = { rate: 1e4, burst: 1e4 }, FREE = { calls: LOTS, player: LOTS, friends: LOTS, search: LOTS };
let site, number = 500;
before(async () => { site = await openSite({ limits: FREE }); });
after(() => site.close());

const player = (name, facts) => site.player(++number, { name, ...facts });
const call = (who, what, body, more) => who.ask('POST', `/api/friends/${what}`, { body, ...more });
const lists = async (who) => (await who.get('/api/friends')).json;
const names = ({ friends, incoming, outgoing }) => [friends, incoming, outgoing].map((list) => list.map((f) => f.name));

test('everybody has a code, and only their own list', async () => {
  const ann = player('Ann'), ben = player('Ben'), { status, json } = await ann.get('/api/friends');
  assert.deepEqual([status, json], [200, { code: json.code, limit: MAX_FRIENDS, friends: [], incoming: [], outgoing: [] }]);
  assert.match(json.code, /^[2-9BCDFGHJKMNPQRSTVWXZ]{6}$/);
  assert.notEqual((await lists(ben)).code, json.code);
  assert.equal((await lists(ann)).code, json.code, 'and it stays the same');
  const guest = site.browser();
  for (const [method, path] of [['GET', 'friends'], ['GET', 'friends/search?q=ann'], ['POST', 'friends/request'], ['POST', 'friends/accept'], ['POST', 'friends/decline'], ['DELETE', `friends/${ann.id}`]]) assert.deepEqual([(await guest.ask(method, `/api/${path}`)).status], [401], path);
});

test('from a code to a friend and back again', async () => {
  const ann = player('Ann', { color: 3 }), ben = player('Ben', { look: { skin: 'frost' } }), { code } = await lists(ben);
  const sent = await call(ann, 'request', { code: ` ${code.toLowerCase().slice(0, 3)}-${code.slice(3)} ` });
  assert.deepEqual([sent.status, sent.json.done, sent.json.who, names(sent.json)], [200, 'sent', ben.id, [[], [], ['Ben']]]);
  const [waiting] = (await lists(ben)).incoming;
  assert.deepEqual([waiting.id, waiting.name, waiting.color, 'status' in waiting], [ann.id, 'Ann', 3, false], 'where somebody is, only friends learn');
  const done = await call(ben, 'accept', { playerId: ann.id });
  assert.deepEqual([done.status, done.json.done, names(done.json)], [200, 'friends', [['Ann'], [], []]]);
  const [friend] = (await lists(ann)).friends;
  assert.deepEqual(Object.keys(friend).sort(), ['banner', 'color', 'friendCode', 'id', 'look', 'name', 'seenAt', 'since', 'soloRank', 'status', 'teamRank', 'xp']);
  assert.deepEqual([friend.id, friend.friendCode, friend.look.skin, friend.status], [ben.id, code, 'frost', { state: 'offline' }]);
  const gone = await ann.ask('DELETE', `/api/friends/${ben.id}`);
  assert.deepEqual([gone.status, gone.json.done, names(gone.json), names(await lists(ben))], [200, 'removed', [[], [], []], [[], [], []]]);
  assert.deepEqual([(await ann.ask('DELETE', `/api/friends/${ben.id}`)).status], [404]);
});

test('two who ask each other are friends, and a request can be refused or taken back', async () => {
  const ann = player('Ann'), ben = player('Ben'), ids = (other) => ({ playerId: other.id });
  await call(ann, 'request', ids(ben));
  assert.equal((await call(ben, 'request', ids(ann))).json.done, 'friends');
  const cat = player('Cat');
  await call(cat, 'request', ids(ann));
  assert.deepEqual([(await call(ann, 'decline', ids(cat))).json.done, names(await lists(cat))], ['declined', [[], [], []]]);
  await call(cat, 'request', ids(ann));
  assert.deepEqual([(await call(cat, 'decline', ids(ann))).status, names(await lists(ann))], [200, [['Ben'], [], []]]);
  assert.deepEqual([(await call(ann, 'accept', ids(cat))).status, (await call(ann, 'accept', ids(cat))).json], [404, { error: 'nothing' }]);
});

test('every refusal has its reason', async () => {
  const ann = player('Ann'), ben = player('Ben'), { code } = await lists(ann), why = async (body) => { const { status, json } = await call(ann, 'request', body); return [status, json.error]; };
  assert.deepEqual(await why({ code }), [409, 'self']);
  assert.deepEqual(await why({ playerId: ann.id }), [409, 'self']);
  assert.deepEqual(await why({ code: 'ZZZZZZ' }), [404, 'nobody']);
  assert.deepEqual(await why({ playerId: 'aaaaaaaaaaaa' }), [404, 'nobody']);
  await call(ann, 'request', { playerId: ben.id });
  assert.deepEqual(await why({ playerId: ben.id }), [409, 'asked']);
  await call(ben, 'accept', { playerId: ann.id });
  assert.deepEqual(await why({ playerId: ben.id }), [409, 'already']);
  for (const body of [{}, [], null, 'x', { code: '' }, { code: 'ABC' }, { code: 5 }, { playerId: 5 }, { playerId: '../../etc' }, { playerId: null }, { code: 'a'.repeat(5000) }]) assert.deepEqual([JSON.stringify(body), ...await why(JSON.stringify(body))], [JSON.stringify(body), 400, 'bad']);
  for (const what of ['accept', 'decline']) assert.equal((await call(ann, what, { playerId: 'nope' })).status, 400);
});

test('thirty friends is the end of the list, for both sides', async () => {
  const ann = player('Ann'), crowd = Array.from({ length: MAX_FRIENDS + 1 }, (_, i) => player(`F${i}`)), [late, ...rest] = crowd;
  for (const one of rest) { site.store.ask(one.id, ann.id); site.store.accept(ann.id, one.id); }
  assert.equal((await lists(ann)).friends.length, MAX_FRIENDS);
  assert.deepEqual([(await call(ann, 'request', { playerId: late.id })).json, (await call(late, 'request', { playerId: ann.id })).json], [{ error: 'full' }, { error: 'theirs' }]);
  assert.ok(JSON.stringify(await lists(ann)).length < 16000, 'and the list is still short');
});

test('pilots are found by name and by code, with what they have to do with the one who asks', async () => {
  const eve = player('Evelyn'), [a, b, c, d] = ['Zephyr', 'Zephyra', 'Mozephy', 'Zeph'].map((name) => player(name)), search = async (q, who = eve) => (await who.get(`/api/friends/search?q=${encodeURIComponent(q)}`)).json;
  site.store.ask(eve.id, a.id);
  site.store.ask(b.id, eve.id);
  site.store.ask(eve.id, c.id); site.store.accept(c.id, eve.id);
  const { pilots } = await search('zeph');
  assert.deepEqual(Object.fromEntries(pilots.map((p) => [p.name, p.relation])), { Zeph: null, Zephyr: 'outgoing', Zephyra: 'incoming', Mozephy: 'friend' });
  assert.equal(pilots[0].name, 'Zeph', 'the closest first');
  assert.ok(!/google|session|settings|status|seen/i.test(JSON.stringify(pilots)));
  assert.deepEqual((await search((await lists(d)).code.toLowerCase())).pilots.map((p) => p.id), [d.id]);
  assert.deepEqual((await search('evelyn')).pilots, [], 'never oneself');
  for (const q of ['z', '', ' ', '%']) assert.equal((await eve.get(`/api/friends/search?q=${encodeURIComponent(q)}`)).status, 400, q);
  assert.deepEqual([(await search('%%')).pilots, (await search('__')).pilots, (await search("x' OR '1'='1")).pilots], [[], [], []]);
  assert.equal((await eve.get(`/api/friends/search?q=${'z'.repeat(5000)}`)).status, 200);
});

test('a page that asks too often waits', async () => {
  const strict = await openSite({ limits: { calls: LOTS, player: LOTS, friends: { rate: 0.001, burst: 2 }, search: { rate: 0.001, burst: 2 } } });
  try {
    const ann = strict.player(1, { name: 'Ann' }), asked = [], looked = [];
    for (let i = 0; i < 3; i++) asked.push((await call(ann, 'request', { code: 'ZZZZZZ' })).status);
    for (let i = 0; i < 3; i++) looked.push((await ann.get('/api/friends/search?q=ann')).status);
    assert.deepEqual([asked, looked, (await ann.get('/api/friends')).status], [[404, 404, 429], [200, 200, 429], 200], 'codes cannot be tried one after the other');
  } finally { strict.close(); }
});

test('deleting an account takes it off every list', async () => {
  const ann = player('Ann'), ben = player('Ben');
  site.store.ask(ann.id, ben.id); site.store.accept(ben.id, ann.id);
  assert.equal((await ann.ask('DELETE', '/api/me')).status, 204);
  assert.deepEqual(names(await lists(ben)), [[], [], []]);
});

// ---- the wire ----

test('two people on real sockets: a request, an answer, a lobby, an invitation, and in', async () => {
  const server = createServer(), race = attachRace(server, { levels, accounts: site.accounts, log: () => {} }), port = await new Promise((done) => server.listen(0, '127.0.0.1', () => done(server.address().port)));
  const sockets = [], open = (query, { cookie, origin = SITE } = {}) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${PATH}${query}`, { headers: { host: 'soar.test', origin, ...(cookie && { cookie }) } }), c = { ws, got: [], closed: null };
    sockets.push(ws);
    ws.on('message', (data) => c.got.push(JSON.parse(data)));
    ws.on('close', (code) => { c.closed = code; });
    ws.on('error', () => { c.closed ??= 'refused'; });
    c.say = (type, fields) => ws.send(JSON.stringify({ type, ...fields }));
    c.hear = async (type, check = () => true) => {
      for (const end = performance.now() + 5000; performance.now() < end;) {
        const m = c.got.findLast((g) => g.type === type && check(g));
        if (m) return m;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error(`no ${type} among ${c.got.map((g) => g.type)}`);
    };
    c.gone = async () => { for (let i = 0; c.closed === null && i < 500; i++) await new Promise((r) => setTimeout(r, 10)); return c.closed; };
    return c;
  };
  const news = (who, v = VERSION) => open(`?social=${v}`, { cookie: who?.cookie });
  try {
    const ann = player('Ann'), ben = player('Ben');
    assert.deepEqual([await news(null).gone(), await news(ann, VERSION - 1).gone(), await open(`?social=${VERSION}`, { cookie: ann.cookie, origin: 'https://evil.test' }).gone()], [CLOSED.stranger, CLOSED.version, 1006], 'a page of another site does not even get that far');

    const a = news(ann), b = news(ben);
    assert.deepEqual((await a.hear('social')).friends, {});
    await b.hear('social');
    await call(ann, 'request', { playerId: ben.id });
    const asked = await b.hear('friends');
    assert.deepEqual([asked.why, asked.who.id, asked.who.name], ['asked', ann.id, 'Ann']);
    await call(ben, 'accept', { playerId: ann.id });
    assert.equal((await a.hear('friends', (m) => m.why === 'accepted')).who.name, 'Ben');
    assert.deepEqual((await a.hear('presence', (m) => m.id === ben.id)).status, { state: 'online' });
    assert.equal((await lists(ann)).friends[0].status.state, 'online', 'the list says so as well');

    const game = open('', { cookie: ann.cookie });
    await new Promise((done) => game.ws.on('open', done));
    game.say('hello', { v: VERSION, name: 'Ann', color: 1 });
    await game.hear('welcome');
    game.say('create');
    const { code } = await game.hear('room');
    assert.deepEqual((await b.hear('presence', (m) => m.status.state === 'lobby')).status, { state: 'lobby', code, count: 1, max: 8, joinable: true });
    game.say('invite', { to: ben.id });
    assert.equal((await game.hear('invite-sent')).to, ben.id);
    const { invite } = await b.hear('invited');
    assert.deepEqual([invite.kind, invite.code, invite.from.name, invite.count], ['room', code, 'Ann', 1]);
    b.say('answer', { id: invite.id, join: true });
    assert.deepEqual(await game.hear('invite-answer'), { type: 'invite-answer', to: ben.id, name: 'Ben', join: true });
    const other = open('', { cookie: ben.cookie });
    await new Promise((done) => other.ws.on('open', done));
    other.say('hello', { v: VERSION, name: 'Ben', color: 2 });
    other.say('join', { code });
    assert.equal((await other.hear('room')).players.filter((p) => !p.bot).length, 2);
    // Signing out in one tab ends the calls of the others within half a minute, deleting the account at once.
    await ben.ask('DELETE', '/api/me');
    assert.equal(await b.gone(), CLOSED.stranger);
    assert.deepEqual((await lists(ann)).friends, []);
  } finally {
    race.close();
    for (const ws of sockets) ws.terminate();
    await new Promise((done) => server.close(done));
  }
});
