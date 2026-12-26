// The shop over HTTP, what a look may show in a room, and what a custom race pays. The rules of the store are in shop-store.test.mjs.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { cleanLook } from '../src/net/looks.js';
import { VERSION } from '../src/net/protocol.js';
import { DEFAULT_BANNER } from '../src/net/banners.js';
import { DAILY, GOODS, RACE, WELCOME, dayOf, goodOf, offersOn, priceOn, racePay } from '../src/net/shop.js';
import { openSite } from './accounts-kit.mjs';
import { pretendStore, service } from './ranked-kit.mjs';

const LOTS = { rate: 1e4, burst: 1e4 }, FREE = { calls: LOTS, player: LOTS, shop: LOTS };
let site, number = 100;
before(async () => { site = await openSite({ limits: FREE, endless: false }); });
after(() => site.close());

const post = (who, path, body, more) => who.ask('POST', `/api/shop/${path}`, { body, ...more });
const today = (key) => priceOn(goodOf(key), dayOf(Date.now()));
const player = (coins = WELCOME) => {
  const who = site.player(++number, { name: `P${number}` }), { coins: has } = site.store.purse(who.id);
  // The rest of it from races, a day at a time.
  for (let left = coins - has; left > 0;) { const day = site.store.raced(who.id, 7, Math.min(left, RACE.most)); left -= day.earned; site.skew += 86400000; }
  site.skew = 0;
  return who;
};
const rich = (who) => { while (site.store.purse(who.id).coins < 6000) { site.store.raced(who.id, 7, RACE.most); site.skew += 86400000; } site.skew = 0; return who; };
const cheap = GOODS.filter((g) => g.price <= WELCOME);

test('the shop says what somebody has, and a guest is asked to sign in', async () => {
  const ann = player(), guest = site.browser();
  const { status, json } = await ann.get('/api/shop');
  assert.equal(status, 200);
  assert.deepEqual(json, { coins: WELCOME, owned: [], banner: DEFAULT_BANNER, daily: true, now: json.now, history: [{ at: json.history[0].at, amount: WELCOME, why: 'welcome', what: null }] });
  assert.ok(Math.abs(json.now - Date.now()) < 5000);
  const { purse } = (await ann.me()).player;
  assert.deepEqual({ ...purse, now: 0 }, { coins: WELCOME, owned: [], banner: DEFAULT_BANNER, daily: true, now: 0 });
  for (const [method, path, body] of [['GET', '/api/shop'], ['POST', '/api/shop/buy', { item: 'skin:sugar', price: 600 }], ['POST', '/api/shop/equip', { item: 'skin:frost' }]]) {
    const no = await guest.ask(method, path, { body });
    assert.deepEqual([no.status, no.json], [401, { error: 'guest' }], path);
  }
});

test('buying takes the price of the server, brings the thing, and answers with what is left', async () => {
  const ann = player(), [good, other] = cheap, price = today(good.key);
  for (const less of [0, price - 1]) {
    const no = await post(ann, 'buy', { item: good.key, price: less });
    assert.deepEqual([no.status, no.json.error, no.json.coins, no.json.owned], [409, 'price', WELCOME, []]);
  }
  const { status, json } = await post(ann, 'buy', { item: good.key, price });
  assert.deepEqual([status, json.got, json.coins, json.owned], [200, [good.key], WELCOME - price, [good.key]]);
  const again = await post(ann, 'buy', { item: good.key, price });
  assert.deepEqual([again.status, again.json.error, again.json.coins], [409, 'owned', WELCOME - price]);
  const dear = await post(ann, 'buy', { item: 'skin:prismatic', price: 99999 });
  assert.deepEqual([dear.status, dear.json.error, dear.json.owned], [402, 'short', [good.key]]);
  assert.deepEqual((await ann.get('/api/shop')).json.history.map(({ why, what, amount }) => [why, what, amount]), [['buy', good.key, -price], ['welcome', null, WELCOME]]);
  assert.ok(other);
});

test('ten presses at once buy one thing once', async () => {
  const ann = rich(player()), before = site.store.purse(ann.id).coins, price = today('skin:solaris');
  const answers = await Promise.all(Array.from({ length: 10 }, () => post(ann, 'buy', { item: 'skin:solaris', price })));
  assert.deepEqual(answers.map((a) => a.status).sort(), [200, ...Array(9).fill(409)]);
  assert.equal(site.store.purse(ann.id).coins, before - price);
});

test('what is not in the shop cannot be bought, and nonsense is refused', async () => {
  const ann = rich(player()), before = site.store.purse(ann.id);
  for (const item of ['skin:courier', 'skin:none', 'banner:first-flight', 'set:none', '__proto__', 'constructor:name', '']) assert.deepEqual([(await post(ann, 'buy', { item, price: 5000 })).status, (await post(ann, 'buy', { item, price: 5000 })).json.error], [404, 'nothing'], item);
  for (const body of [[], null, 'x', {}, { item: 'skin:solaris' }, { item: 'skin:solaris', price: '2200' }, { item: 'skin:solaris', price: -1 }, { item: 'skin:solaris', price: 1.5 }, { item: 5, price: 1 }, { item: 'x'.repeat(61), price: 1 }]) assert.equal((await post(ann, 'buy', JSON.stringify(body))).status, 400, JSON.stringify(body));
  assert.deepEqual({ ...site.store.purse(ann.id), now: 0 }, { ...before, now: 0 });
  assert.equal((await ann.get('/api/shop/buy')).status, 405);
  assert.equal((await ann.get('/api/shop/else')).status, 404);
});

test('nothing is bought from another site or in the name of somebody else', async () => {
  const ann = player(), ben = player(), body = { item: cheap[0].key, price: 5000 };
  for (const headers of [{ origin: 'https://evil.test' }, { origin: '' }]) assert.deepEqual([(await post(ann, 'buy', body, { headers })).status, site.store.owned(ann.id)], [403, []]);
  assert.equal((await post(ann, 'buy', body, { headers: { 'soar-player': ben.id } })).status, 401);
  assert.deepEqual([site.store.owned(ann.id), site.store.owned(ben.id)], [[], []]);
  assert.equal((await post(ann, 'buy', body, { headers: { 'soar-player': ann.id } })).status, 200);
});

test('only what somebody has can be put on, by every way there is', async () => {
  const ann = rich(player());
  for (const item of ['skin:solaris', 'crest:dragon', 'banner:cinder-maw']) assert.deepEqual([(await post(ann, 'equip', { item })).status, (await post(ann, 'equip', { item })).json.error], [409, 'locked'], item);
  for (const item of ['skin:none', 'hat:wings', 'skin', '', 'skin:solaris:x', '__proto__:x', 5, null]) assert.equal((await post(ann, 'equip', { item })).status, 404, String(item));
  assert.equal((await ann.ask('PUT', '/api/ranked/me', { body: { banner: 'cinder-maw' } })).status, 400);
  // The page may ask for it as it likes: what is not theirs is what they had before.
  assert.equal((await ann.put({ look: { skin: 'frost', crest: 'fin', scarf: 'dots', duo: false } })).json.look.skin, 'frost');
  const kept = (await ann.put({ look: { skin: 'solaris', crest: 'dragon', scarf: 'flame', vapour: 'aurora', duo: true } })).json.look;
  assert.deepEqual(kept, cleanLook({ skin: 'frost', crest: 'fin', scarf: 'flame', duo: true }));

  for (const item of ['skin:solaris', 'banner:cinder-maw', 'vapour:aurora']) await post(ann, 'buy', { item, price: 9999 });
  const worn = await post(ann, 'equip', { item: 'skin:solaris' });
  assert.deepEqual([worn.status, worn.json], [200, { look: { ...kept, skin: 'solaris' }, banner: DEFAULT_BANNER }]);
  assert.deepEqual((await post(ann, 'equip', { item: 'banner:cinder-maw' })).json, { look: { ...kept, skin: 'solaris' }, banner: 'cinder-maw' });
  assert.deepEqual((await ann.put({ look: { ...kept, vapour: 'aurora', crest: 'dragon' } })).json.look, { ...kept, vapour: 'aurora' });
  assert.deepEqual((await post(ann, 'equip', { item: 'vapour:vapour' })).json.look, kept, 'and what is free is always there');
  assert.equal((await ann.ask('PUT', '/api/ranked/me', { body: { banner: 'cinder-maw' } })).status, 200);
});

test('a page that asks too often waits, and the balance is safe', async () => {
  const strict = await openSite({ limits: { calls: LOTS, player: LOTS, shop: { rate: 0.001, burst: 3 } } });
  try {
    const ann = strict.player(1), answers = [];
    for (let i = 0; i < 5; i++) answers.push(await post(ann, 'buy', { item: 'skin:prismatic', price: 1 }));
    assert.deepEqual(answers.map((a) => a.status), [409, 409, 409, 429, 429]);
    assert.ok(Number(answers[4].headers['retry-after']) > 0);
    assert.equal((await ann.get('/api/shop')).status, 200, 'looking is not buying');
  } finally { strict.close(); }
});

test('the offers of the day are the same here and in the page', async () => {
  const ann = rich(player()), [spot] = offersOn(dayOf((await ann.get('/api/shop')).json.now)), before = site.store.purse(ann.id).coins;
  const { status, json } = await post(ann, 'buy', { item: spot.key, price: spot.price });
  assert.deepEqual([status, json.coins], [200, before - spot.price]);
});

// ---- in a room ----

const WANT = { skin: 'solaris', crest: 'dragon', scarf: 'dots', vapour: 'aurora', duo: false };

test('others only see what somebody owns, whatever their page says', () => {
  const s = service(), ann = s.player('ann', { owned: ['skin:solaris', 'vapour:aurora'] });
  ann.say('profile', { name: 'Ann', color: 1, look: WANT });
  ann.say('create');
  const look = () => ann.last('room').players.find((p) => p.id === ann.id).look;
  // In a race everybody wears their colour, so `duo` stays behind.
  assert.deepEqual(look(), { skin: 'solaris', crest: 'wings', scarf: 'dots', trail: 'streaks', tint: 'own', reach: 'medium', vapour: 'aurora' });
  const guest = s.player(null);
  guest.say('profile', { name: 'Gus', color: 2, look: WANT });
  guest.say('join', { code: ann.last('room').code });
  assert.deepEqual(ann.last('room').players.find((p) => p.id === guest.id).look, { skin: 'courier', crest: 'wings', scarf: 'dots', trail: 'streaks', tint: 'own', reach: 'medium' }, 'a guest has the free things alone');
  // What was bought a moment ago counts at once.
  s.store.all.get('ann').owned.push('crest:dragon');
  ann.say('profile', { name: 'Ann', color: 1, look: WANT });
  assert.deepEqual(look(), { skin: 'solaris', crest: 'dragon', scarf: 'dots', trail: 'streaks', tint: 'own', reach: 'medium', vapour: 'aurora' });
});

test('a server without accounts shows free things only', () => {
  const s = service({ store: null }), gus = s.connect();
  gus.say('hello', { v: VERSION, name: 'Gus', color: 0, look: WANT });
  gus.say('create');
  assert.equal(gus.last('room').players[0].look.skin, 'courier');
});

test('a custom race pays whoever is signed in and home, more for each person they beat, and tells them alone', () => {
  const s = service(), ann = s.player('ann'), ben = s.player('ben'), gus = s.player(null, { name: 'Gus' }), cat = s.player('cat'), all = [ann, ben, gus, cat];
  ann.say('create');
  for (const p of [ben, gus, cat]) p.say('join', { code: ann.last('room').code });
  for (const p of all) p.say('vote', { map: 7 });
  s.ready(...all);
  s.start(...all);
  s.pass(20000);
  for (const p of [gus, ann, ben]) { s.home(p); s.pass(500); }
  s.until('the results', () => ann.match.phase === 'results');
  const place = (p) => ann.match.results.find((r) => r.id === p.id).place;
  assert.ok(place(gus) < place(ann) && place(ann) < place(ben) && place(ben) < place(cat));
  assert.ok(ann.match.players.some((p) => p.bot), 'there are bots as well, and beating those pays nothing');
  const pay = (p) => p.last('earned');
  assert.deepEqual([pay(ann).why, pay(ann).earned, pay(ben).earned], ['race', racePay({ home: true, beaten: 2 }), racePay({ home: true, beaten: 1 })]);
  assert.deepEqual([gus.heard('earned'), cat.heard('earned')], [[], []], 'not a guest, and not somebody who never came home');
  assert.deepEqual([s.store.all.get('ann').coins, s.store.all.get('cat').coins], [pay(ann).coins, 0]);
  assert.ok(ann.got.indexOf(pay(ann)) < ann.got.indexOf(ann.match), 'before the results, so that they can show it');
  for (const p of all) assert.ok(!JSON.stringify(p.got.filter((m) => m.type === 'room')).includes('coins'), 'nobody else is told');
  assert.equal(ann.heard('earned').length, 1);
  ann.say('ready', { on: true });
  s.pass(2000);
  assert.equal(ann.heard('earned').length, 1, 'once for each race');
});

test('books that break do not stop a race', () => {
  const store = pretendStore(), s = service({ store }), ann = s.player('ann'), ben = s.player('ben');
  store.raced = () => { throw new Error('disk full'); };
  ann.say('create');
  ben.say('join', { code: ann.last('room').code });
  for (const p of [ann, ben]) p.say('vote', { map: 7 });
  s.ready(ann, ben);
  s.start(ann, ben);
  s.pass(20000);
  for (const p of [ann, ben]) s.home(p);
  s.until('the results', () => ann.match.phase === 'results');
  assert.deepEqual([ann.match.results.filter((r) => r.time !== null).length >= 2, ann.heard('earned').length, s.log.length], [true, 0, 2]);
  assert.ok(DAILY > 0);
});
