import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { Store } from '../server/store.js';
import { slotOf } from '../src/game/save.js';
import { DEFAULT_BANNER } from '../src/net/banners.js';
import { MAX_FRIENDS, TAG_LENGTH, isTag } from '../src/net/friends.js';
import { BEST, DAILY, GOODS, MEDAL_PAY, RACE, WELCOME, billFor, dayOf, goodOf, offersOn } from '../src/net/shop.js';
import { COURSE_LIST } from '../src/world/courses.js';

const DAY = 86400000, NOON = 20500 * DAY + DAY / 2;
const timed = COURSE_LIST.filter((c) => !c.endless), endless = COURSE_LIST.find((c) => c.endless), [first, second] = timed;
const dirs = [], place = () => { dirs.push(mkdtempSync(join(tmpdir(), 'soar-shop-'))); return join(dirs.at(-1), 'soar.db'); };
after(() => { for (const dir of dirs) rmSync(dir, { recursive: true, force: true }); });

// A store with a clock that is turned by hand, and a player for each name.
const open = (...names) => openWith({ endless: false }, ...names);
function openWith(rules, ...names) {
  const clock = { now: NOON }, file = place(), store = new Store(file, { now: () => clock.now, ...rules });
  return { clock, file, store, ids: names.map((name) => { const { id } = store.session(store.signIn(`google-${name}`)); store.keep(id, { name }); return id; }) };
}
const run = (value) => ({ value, splits: [], ghost: [1, 2, 3] });
const peek = (file, sql) => { const db = new DatabaseSync(file, { readOnly: true }); try { return db.prepare(sql).all().map((row) => ({ ...row })); } finally { db.close(); } };
// Lumens from nowhere, for a test that wants to go shopping.
const fund = (file, id, coins) => { const db = new DatabaseSync(file); try { db.prepare('UPDATE players SET coins = ? WHERE id = ?').run(coins, id); } finally { db.close(); } };
const plain = GOODS.find((g) => !offersOn(dayOf(NOON)).some((o) => o.key === g.key) && g.kind === 'skin');

// The first two steps as they shipped, written out, so that nobody changes them unnoticed.
const BEFORE = `
  CREATE TABLE players (id TEXT PRIMARY KEY, google TEXT NOT NULL UNIQUE, name TEXT, color INTEGER, look TEXT, settings TEXT) STRICT, WITHOUT ROWID;
  CREATE TABLE sessions (hash BLOB PRIMARY KEY, player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, until INTEGER NOT NULL) STRICT, WITHOUT ROWID;
  CREATE INDEX sessions_of ON sessions (player);
  CREATE TABLE runs (player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, slot TEXT NOT NULL, mark REAL NOT NULL, splits TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, slot)) STRICT, WITHOUT ROWID;
  CREATE INDEX board ON runs (slot, mark, at, player);
  CREATE TABLE ghosts (player TEXT NOT NULL, slot TEXT NOT NULL, ghost TEXT NOT NULL, PRIMARY KEY (player, slot), FOREIGN KEY (player, slot) REFERENCES runs ON DELETE CASCADE) STRICT;
  CREATE TABLE barred (player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, slot TEXT NOT NULL, mark REAL NOT NULL, PRIMARY KEY (player, slot)) STRICT, WITHOUT ROWID;
  ALTER TABLE players ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE players ADD COLUMN banner TEXT;
  CREATE TABLE banners (player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, banner TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, banner)) STRICT, WITHOUT ROWID;
  CREATE TABLE ratings (
    player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, mode TEXT NOT NULL, elo INTEGER NOT NULL, peak_elo INTEGER NOT NULL, rank INTEGER, held INTEGER NOT NULL,
    games INTEGER NOT NULL, wins INTEGER NOT NULL, podiums INTEGER NOT NULL, streak INTEGER NOT NULL, placements_done INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (player, mode)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX ladder ON ratings (mode, elo DESC, updated_at, player, rank) WHERE rank IS NOT NULL;
  CREATE TABLE races (id INTEGER PRIMARY KEY, mode TEXT NOT NULL, map INTEGER NOT NULL, at INTEGER NOT NULL, score TEXT, field TEXT NOT NULL) STRICT;
  CREATE INDEX races_at ON races (at);
  CREATE TABLE racers (
    race INTEGER NOT NULL REFERENCES races ON DELETE CASCADE, player TEXT NOT NULL REFERENCES players ON DELETE CASCADE,
    place INTEGER NOT NULL, time REAL, elo INTEGER NOT NULL, delta INTEGER NOT NULL, quit INTEGER NOT NULL, PRIMARY KEY (race, player)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX racers_of ON racers (player, race);
  PRAGMA user_version = 2`;

test('a database from before the shop climbs with everything in it: a code, a welcome, and pay for every medal already flown', () => {
  const file = place(), db = new DatabaseSync(file), { author, gold, bronze } = first.medals;
  db.exec(BEFORE);
  db.exec(`INSERT INTO players VALUES ('ann', '1', 'Ann', 2, '{"skin":"frost"}', NULL, 340, NULL), ('ben', '2', NULL, NULL, NULL, NULL, 0, 'first-flight'), ('cat', '3', 'Cat', 1, NULL, NULL, 0, NULL)`);
  const add = db.prepare('INSERT INTO runs VALUES (?, ?, ?, ?, ?)');
  add.run('ann', String(slotOf(first)), author - 1, '[]', NOON);
  add.run('ann', String(slotOf(endless)), -(endless.medals.silver + 1), '[]', NOON);
  add.run('ben', String(slotOf(first)), gold - 0.5, '[]', NOON);
  add.run('ben', 'a course that is gone', 1, '[]', NOON);
  add.run('cat', String(slotOf(first)), bronze + 5, '[]', NOON);
  db.close();

  const store = new Store(file, { now: () => NOON }), sum = (...medals) => medals.reduce((all, m) => all + MEDAL_PAY[m], 0);
  const four = sum('bronze', 'silver', 'gold', 'author'), purse = (id) => store.purse(id).coins;
  assert.deepEqual([purse('ann'), purse('ben'), purse('cat')], [WELCOME + four + sum('bronze', 'silver'), WELCOME + sum('bronze', 'silver', 'gold'), WELCOME]);
  assert.deepEqual(store.purse('ann'), { coins: purse('ann'), owned: [], banner: DEFAULT_BANNER, daily: true, now: NOON });
  assert.deepEqual(store.ledger('ann').map(({ why, what, amount }) => [why, what, amount]).sort(), [['medal', `author:${first.id}`, four], ['medal', `silver:${endless.id}`, sum('bronze', 'silver')], ['welcome', null, WELCOME]].sort());
  const tags = ['ann', 'ben', 'cat'].map((id) => store.tag(id));
  assert.ok(new Set(tags).size === 3 && tags.every((tag) => tag.length === TAG_LENGTH && isTag(tag)));
  assert.deepEqual([store.card('ann').xp, store.session('x'.repeat(43)), store.friends('ann')], [340, null, { friends: [], incoming: [], outgoing: [] }]);
  // The same medal does not pay again, the next one does.
  assert.deepEqual(store.submit('ann', first, run(author - 2)).pay.parts.map(({ why }) => why), ['best', 'daily']);
  assert.equal(store.submit('ben', first, run(author - 2)).pay.parts[0].amount, MEDAL_PAY.author);
  store.close();

  const coins = peek(file, 'SELECT id, coins, friend_code FROM players ORDER BY id'), again = new Store(file, { now: () => NOON });
  again.close();
  assert.deepEqual(peek(file, 'SELECT id, coins, friend_code FROM players ORDER BY id'), coins, 'and it only climbs once');
  const other = place(), plan = (path) => peek(path, 'SELECT name, sql FROM sqlite_schema ORDER BY name').map(({ name, sql }) => [name, sql?.replace(/--.*$/gm, '').replace(/\s+/g, '')]);
  new Store(other).close();
  assert.deepEqual(plan(file), plan(other), 'it is no different from a new one');
  assert.deepEqual(peek(file, 'PRAGMA foreign_key_check'), []);
});

test('a climb that fails leaves the file as it was', () => {
  const file = place(), db = new DatabaseSync(file);
  db.exec(BEFORE);
  // Something in the way of the last statement of the step.
  db.exec("INSERT INTO players VALUES ('ann', '1', 'Ann', 2, NULL, NULL, 0, NULL); CREATE TABLE requests_to (x)");
  db.close();
  assert.throws(() => new Store(file));
  assert.deepEqual([peek(file, 'PRAGMA user_version')[0].user_version, peek(file, "SELECT count(*) AS n FROM pragma_table_info('players')")[0].n, peek(file, "SELECT count(*) AS n FROM sqlite_schema WHERE name = 'ledger'")[0].n], [2, 8, 0]);
});

// ---- buying ----

test('somebody new has 600 Lumens and can spend them once', () => {
  const { store, file, ids: [ann] } = open('Ann'), cheap = GOODS.find((g) => g.price <= WELCOME && g.kind === 'banner' && !offersOn(dayOf(NOON)).some((o) => o.key === g.key));
  assert.deepEqual([store.purse(ann).coins, store.purse(ann).owned], [WELCOME, []]);
  assert.deepEqual(store.buy(ann, cheap.key, cheap.price), { got: [cheap.key] });
  assert.deepEqual([store.purse(ann).coins, store.owned(ann), store.banners(ann)], [WELCOME - cheap.price, [cheap.key], [DEFAULT_BANNER, cheap.id]]);
  assert.deepEqual(store.buy(ann, cheap.key, cheap.price), { no: 'owned' }, 'a second press buys nothing');
  assert.deepEqual(store.buy(ann, 'skin:prismatic', 9999), { no: 'short' });
  assert.deepEqual([store.purse(ann).coins, store.owned(ann)], [WELCOME - cheap.price, [cheap.key]]);
  assert.deepEqual(store.ledger(ann).map(({ why, what, amount }) => [why, what, amount]), [['buy', cheap.key, -cheap.price], ['welcome', null, WELCOME]]);
  assert.ok(store.wear(ann, cheap.id) && store.purse(ann).banner === cheap.id);
  fund(file, ann, plain.price);
  assert.deepEqual([store.buy(ann, plain.key, plain.price), store.purse(ann).coins], [{ got: [plain.key] }, 0], 'the last Lumen counts');
  store.close();
});

test('the price is that of the server: too little is refused, too much is not taken', () => {
  const { store, file, clock, ids: [ann] } = open('Ann'), [offer] = offersOn(dayOf(NOON));
  fund(file, ann, 50000);
  for (const price of [0, 1, plain.price - 1]) assert.deepEqual(store.buy(ann, plain.key, price), { no: 'price' });
  assert.equal(store.purse(ann).coins, 50000);
  store.buy(ann, plain.key, plain.price + 4000);
  assert.equal(store.purse(ann).coins, 50000 - plain.price);
  // Seen before midnight, pressed after it.
  clock.now += DAY;
  assert.deepEqual(store.buy(ann, offer.key, offer.price), { no: 'price' });
  clock.now -= DAY;
  assert.deepEqual(store.buy(ann, offer.key, offer.price), { got: [offer.key] });
  assert.equal(store.purse(ann).coins, 50000 - plain.price - offer.price);
  for (const key of ['skin:courier', 'skin:nothing', 'set:nothing', '', 'banner:first-flight', "'; DROP TABLE items; --"]) assert.deepEqual(store.buy(ann, key, 99999), { no: 'nothing' }, key);
  store.close();
});

test('a set brings what is missing of it, and costs only that', () => {
  const { store, file, ids: [ann] } = open('Ann');
  fund(file, ann, 50000);
  store.buy(ann, 'crest:valkyrie', 50000);
  const before = store.purse(ann).coins, bill = billFor('set:sun', store.owned(ann), dayOf(NOON));
  assert.deepEqual(bill.goods.map((g) => g.key), ['skin:solaris', 'vapour:ember', 'banner:gilded-horizon']);
  assert.deepEqual(store.buy(ann, 'set:sun', bill.price), { got: bill.goods.map((g) => g.key) });
  assert.equal(store.purse(ann).coins, before - bill.price);
  assert.deepEqual(new Set(store.owned(ann)), new Set(['crest:valkyrie', 'skin:solaris', 'vapour:ember', 'banner:gilded-horizon']));
  assert.deepEqual(store.buy(ann, 'set:sun', 50000), { no: 'owned' });
  fund(file, ann, 100);
  assert.deepEqual([store.buy(ann, 'set:far', 50000), store.owned(ann).length], [{ no: 'short' }, 4], 'half a set is never sold');
  store.close();
});

test('while nobody runs out everything can be had, and the balance stays for the day that it counts again', () => {
  const { store, file, clock, ids: [ann] } = openWith({ endless: true }, 'Ann');
  fund(file, ann, 0);
  assert.deepEqual(store.buy(ann, plain.key, plain.price - 1), { no: 'price' }, 'the price is still that of the server');
  for (const { key } of GOODS) assert.deepEqual(store.buy(ann, key, 99999), { got: [key] });
  assert.deepEqual(store.buy(ann, plain.key, 99999), { no: 'owned' });
  assert.deepEqual([new Set(store.owned(ann)), store.purse(ann).coins], [new Set(GOODS.map((g) => g.key)), 0]);
  assert.deepEqual(store.ledger(ann).map(({ why }) => why), ['welcome'], 'the books say nothing of what cost nothing');
  assert.equal(store.raced(ann, 7, 30).coins, 30 + DAILY, 'what flying brings is still counted');
  store.close();
  const strict = new Store(file, { now: () => clock.now, endless: false });
  assert.deepEqual([strict.purse(ann).coins, strict.owned(ann).length], [30 + DAILY, GOODS.length]);
  strict.close();
});

// ---- earning ----

test('a flight pays for medals once, for a better time each time, and more on the first of a day', () => {
  const { store, clock, ids: [ann] } = open('Ann'), { bronze, silver, gold, author } = first.medals, parts = (value, course = first) => Object.fromEntries(store.submit(ann, course, run(value)).pay.parts.map(({ why, amount }) => [why, amount]));
  assert.deepEqual(parts(bronze + 10), { best: BEST.pay, daily: DAILY }, 'home, without a medal');
  assert.deepEqual(parts(bronze - 1), { medal: MEDAL_PAY.bronze, best: BEST.pay });
  assert.deepEqual(parts(gold - 0.1), { medal: MEDAL_PAY.silver + MEDAL_PAY.gold, best: BEST.pay }, 'and the ones that were skipped');
  assert.deepEqual(parts(silver - 1), {}, 'a worse one pays nothing');
  assert.deepEqual(parts(author - 1), { medal: MEDAL_PAY.author, best: BEST.pay });
  assert.deepEqual(parts(second.medals.bronze - 1, second), { medal: MEDAL_PAY.bronze, best: BEST.pay }, 'each course has its own');
  assert.deepEqual(parts(endless.medals.gold + 1, endless), { medal: MEDAL_PAY.bronze + MEDAL_PAY.silver + MEDAL_PAY.gold, best: BEST.pay }, 'in Endless further is better');
  const coins = () => store.purse(ann).coins, had = coins();
  assert.equal(had, WELCOME + store.ledger(ann, 100).filter(({ why }) => why !== 'welcome').reduce((sum, { amount }) => sum + amount, 0), 'the ledger adds up');
  // New bests pay up to a point in a day.
  let time = author - 1, earned = 0;
  for (let i = 0; i < 20; i++) earned += store.submit(ann, first, run(time -= 0.01)).pay.earned;
  assert.equal(earned, BEST.most - 6 * BEST.pay);
  assert.equal(store.purse(ann).daily, false);
  clock.now += DAY;
  assert.equal(store.purse(ann).daily, true);
  assert.deepEqual(parts(time - 0.01), { best: BEST.pay, daily: DAILY });
  clock.now -= DAY;
  assert.deepEqual(parts(bronze), {}, 'a clock that is set back pays for no day twice');
  store.close();
});

test('races pay what the rules say, up to a point in a day, and never those who are gone', () => {
  const { store, clock, ids: [ann, ben] } = open('Ann', 'Ben');
  assert.deepEqual(store.raced(ann, 7, 30), { earned: 30 + DAILY, parts: [{ why: 'race', what: '7', amount: 30 }, { why: 'daily', what: null, amount: DAILY }], coins: WELCOME + 30 + DAILY });
  let earned = 30;
  for (let i = 0; i < 20; i++) earned += store.raced(ann, 7, 50).earned;
  assert.equal(earned, RACE.most);
  clock.now += DAY;
  assert.equal(store.raced(ann, 7, 50).earned, 50 + DAILY);
  assert.equal(store.raced('nobody', 7, 50), null);
  const racer = (player, over) => ({ player, name: 'x', team: null, place: 1, time: 60, elo: 1000, delta: 10, won: true, podium: true, good: true, left: false, xp: 100, coins: 90, ...over });
  const changes = store.settle({ mode: 'solo', map: 7, score: null, racers: [racer(ann), racer(ben, { place: 2, left: true, coins: 0 }), racer(null, { place: 3 })] });
  assert.deepEqual([changes.get(ann).pay.earned, changes.get(ben).pay], [90, null], 'leaving pays nothing, not even the day');
  assert.equal(store.purse(ben).coins, WELCOME);
  store.close();
});

test('the ledger forgets after 180 days, the balance and the goods stay', () => {
  const { store, clock, file, ids: [ann] } = open('Ann'), cheap = GOODS.find((g) => g.price <= WELCOME && !offersOn(dayOf(NOON)).some((o) => o.key === g.key));
  store.buy(ann, cheap.key, cheap.price);
  clock.now += 181 * DAY;
  store.raced(ann, 7, 15);
  store.sweep();
  assert.deepEqual(store.ledger(ann).map(({ why }) => why).sort(), ['daily', 'race']);
  assert.deepEqual([store.purse(ann).coins, store.owned(ann)], [WELCOME - cheap.price + 15 + DAILY, [cheap.key]]);
  store.erase(ann);
  store.close();
  for (const table of ['items', 'ledger', 'medals', 'banners', 'players']) assert.equal(peek(file, `SELECT count(*) AS n FROM ${table}`)[0].n, 0, table);
  assert.ok(!readdirSync(join(file, '..')).some((f) => readFileSync(join(file, '..', f)).includes(ann)), 'nothing of them is left in the file');
});

test('whatever is in the books and no longer in the shop does no harm', () => {
  const { store, file, ids: [ann] } = open('Ann'), db = new DatabaseSync(file);
  db.exec(`INSERT INTO items VALUES ('${ann}', 'skin', 'gone', 1), ('${ann}', 'hat', 'wings', 1), ('${ann}', 'skin', 'solaris', 1); INSERT INTO banners VALUES ('${ann}', 'gone', 1)`);
  db.close();
  assert.deepEqual(store.owned(ann), ['skin:solaris']);
  assert.equal(goodOf('skin:gone'), null);
  store.close();
});

// ---- friends ----

const friendly = (store, a, b) => { assert.deepEqual(store.ask(a, b), { done: 'sent' }); assert.deepEqual(store.accept(b, a), { done: 'friends' }); };

test('asking, accepting, taking back and parting', () => {
  const { store, clock, ids: [ann, ben, cat] } = open('Ann', 'Ben', 'Cat'), names = (id) => Object.fromEntries(Object.entries(store.friends(id)).map(([list, all]) => [list, all.map((f) => f.name)]));
  assert.deepEqual(store.ask(ann, ann), { no: 'self' });
  assert.deepEqual(store.ask(ann, 'nobody-there'), { no: 'nobody' });
  assert.deepEqual(store.ask(ann, ben), { done: 'sent' });
  assert.deepEqual(store.ask(ann, ben), { no: 'asked' });
  assert.deepEqual([names(ann), names(ben)], [{ friends: [], incoming: [], outgoing: ['Ben'] }, { friends: [], incoming: ['Ann'], outgoing: [] }]);
  assert.deepEqual(store.accept(ann, ben), { no: 'nothing' }, 'nobody accepts their own request');
  assert.deepEqual(store.accept(cat, ann), { no: 'nothing' });
  assert.deepEqual(store.accept(ben, ann), { done: 'friends' });
  assert.deepEqual(store.accept(ben, ann), { no: 'already' });
  assert.deepEqual([store.ask(ann, ben), store.ask(ben, ann)], [{ no: 'already' }, { no: 'already' }]);
  assert.deepEqual([names(ann), names(ben)], [{ friends: ['Ben'], incoming: [], outgoing: [] }, { friends: ['Ann'], incoming: [], outgoing: [] }]);
  store.ask(cat, ann);
  assert.deepEqual(store.ask(ann, cat), { done: 'friends' }, 'whoever asks somebody who has asked is friends at once');
  assert.deepEqual([...store.circle(ann)].sort(), [[ben, 'friend'], [cat, 'friend']].sort());
  assert.deepEqual([store.unfriend(ann, ben), store.unfriend(ann, ben), names(ben).friends], [true, false, []]);
  store.ask(ann, ben);
  assert.deepEqual([store.decline(ann, ben), names(ben).incoming, store.decline(ann, ben)], [true, [], false], 'taking one back');
  store.ask(ann, ben);
  assert.deepEqual([store.decline(ben, ann), names(ann).outgoing], [true, []], 'saying no');
  store.ask(ben, ann);
  clock.now += 181 * DAY;
  store.sweep();
  assert.deepEqual([names(ann).incoming, names(ann).friends], [[], ['Cat']], 'a request nobody answers is forgotten, a friend is not');
  store.close();
});

test('nobody has more than thirty friends, whichever side the last one comes from', () => {
  const { store, ids: [ann, ben, ...others] } = open('Ann', 'Ben', ...Array.from({ length: MAX_FRIENDS + 1 }, (_, i) => `P${i}`));
  assert.equal(MAX_FRIENDS, 30);
  const [late, ...crowd] = others;
  for (const other of crowd.slice(0, MAX_FRIENDS - 1)) friendly(store, ann, other);
  // Two requests wait for the last place.
  store.ask(late, ann);
  store.ask(ben, ann);
  assert.deepEqual(store.accept(ann, late), { done: 'friends' });
  assert.equal(store.friends(ann).friends.length, MAX_FRIENDS);
  assert.deepEqual(store.accept(ann, ben), { no: 'full' });
  assert.deepEqual(store.ask(ann, crowd.at(-1)), { no: 'full' });
  assert.deepEqual(store.ask(crowd.at(-1), ann), { no: 'theirs' });
  assert.deepEqual([store.friends(ann).friends.length, store.friends(ben).friends.length, store.circle(ann).get(ben)], [MAX_FRIENDS, 0, 'incoming'], 'the request waits');
  store.unfriend(ann, late);
  assert.deepEqual(store.accept(ann, ben), { done: 'friends' });
  store.close();
});

test('requests are limited on both sides', () => {
  const names = Array.from({ length: 64 }, (_, i) => `P${i}`), { store, ids: [ann, ...others] } = open('Ann', ...names), asked = others.slice(0, 31).map((other) => store.ask(ann, other));
  assert.deepEqual([asked.filter((r) => r.done).length, asked.at(-1)], [30, { no: 'many' }]);
  store.decline(ann, others[0]);
  assert.deepEqual(store.ask(ann, others[30]), { done: 'sent' });
  const popular = others[63 - 1], fans = others.filter((o) => o !== popular && store.circle(o).size < 30).slice(0, 61).map((other) => store.ask(other, popular));
  assert.deepEqual([fans.filter((r) => r.done).length, fans.at(-1)], [60, { no: 'busy' }]);
  store.close();
});

test('pilots are found by their code and by any part of their name, and nothing secret comes with them', () => {
  const { store, ids: [ann, ben, anna, joanne, pct] } = open('Ann', 'Ben', 'Anna', 'Joanne', 'a%b_c'), find = (words, who = ben) => store.find(who, words).map((f) => f.name);
  assert.deepEqual(find('ann'), ['Ann', 'Anna', 'Joanne'], 'the closest first');
  assert.deepEqual(find('ANN', ann), ['Anna', 'Joanne'], 'never oneself');
  assert.deepEqual([find('%'), find('_c'), find('zz'), find("' OR 1=1")], [['a%b_c'], ['a%b_c'], [], []]);
  const tag = store.tag(joanne);
  for (const words of [tag, tag.toLowerCase(), `${tag.slice(0, 3)}-${tag.slice(3)}`]) assert.equal(find(words)[0], 'Joanne', words);
  assert.deepEqual([store.whoHas(tag), store.whoHas('ZZZZZZ')], [joanne, null]);
  assert.deepEqual(Object.keys(store.find(ben, 'ann')[0]).sort(), ['banner', 'color', 'friendCode', 'id', 'look', 'name', 'soloRank', 'teamRank', 'xp']);
  assert.ok(pct && anna);
  store.close();
});

test('an account that is deleted is gone from every list', () => {
  const { store, file, ids: [ann, ben, cat] } = open('Ann', 'Ben', 'Cat');
  friendly(store, ann, ben);
  store.ask(ann, cat);
  store.erase(ann);
  assert.deepEqual([store.friends(ben), store.friends(cat)], Array(2).fill({ friends: [], incoming: [], outgoing: [] }));
  store.close();
  for (const table of ['friends', 'requests']) assert.equal(peek(file, `SELECT count(*) AS n FROM ${table}`)[0].n, 0);
});
