import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { Store } from '../server/store.js';
import { slotOf } from '../src/game/save.js';
import { BANNERS, DEFAULT_BANNER } from '../src/net/banners.js';
import { LEAST, floorOf, fresh, rankAt } from '../src/net/ranked.js';
import { DAILY, WELCOME } from '../src/net/shop.js';
import { COURSE_LIST } from '../src/world/courses.js';

const DAY = 86400000, course = COURSE_LIST.find((c) => !c.endless);
const dirs = [], place = () => { dirs.push(mkdtempSync(join(tmpdir(), 'soar-ranked-'))); return join(dirs.at(-1), 'soar.db'); };
after(() => { for (const dir of dirs) rmSync(dir, { recursive: true, force: true }); });

// A store with a clock that is turned by hand, and a player for each name.
function open(...names) {
  const clock = { now: Date.now() }, file = place(), store = new Store(file, { now: () => clock.now });
  const join1 = (name) => { const { id } = store.session(store.signIn(`google-${name}`)); store.keep(id, { name }); return id; };
  return { clock, file, store, join1, ids: names.map(join1) };
}
const peek = (file, sql) => { const db = new DatabaseSync(file, { readOnly: true }); try { return db.prepare(sql).all().map((row) => ({ ...row })); } finally { db.close(); } };
const holds = (file, text) => readdirSync(join(file, '..')).some((f) => readFileSync(join(file, '..', f)).includes(text));

// A match as server/Match.js files it. `order` has the racers from first to last, each an account, the name of an AI racer
// behind a tilde, or a list of one of these and what is different about it.
const SOLO = [24, 14, 5, -5, -14, -24];
const match = (order, { mode = 'solo', map = 7, score = null } = {}) => ({
  mode, map, score, racers: order.map((entry, i) => {
    const [who, over] = [entry].flat(), ai = who.startsWith('~');
    return { player: ai ? null : who, name: ai ? who.slice(1) : 'Shown Name', team: mode === 'team' ? i % 2 : null, place: i + 1, time: 60 + i, elo: 1000, delta: SOLO[i] ?? 0, won: i === 0, podium: i < 3, good: i < 3, left: false, xp: 60 + 10 * (5 - i), ...over };
  }),
});
// Moves one rating to where a test wants it. It takes three races to be placed.
const rate = (store, id, elo, mode = 'solo') => { for (let i = 0; i < 3; i++) store.settle(match([[id, { delta: elo - store.card(id)[mode].elo }]], { mode })); };

// The first step as it shipped, written out, so that nobody changes it unnoticed.
const FIRST = `
  CREATE TABLE players (
    id TEXT PRIMARY KEY, google TEXT NOT NULL UNIQUE, name TEXT, color INTEGER, look TEXT, settings TEXT
  ) STRICT, WITHOUT ROWID;
  CREATE TABLE sessions (
    hash BLOB PRIMARY KEY, player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, until INTEGER NOT NULL
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX sessions_of ON sessions (player);
  CREATE TABLE runs (
    player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, slot TEXT NOT NULL, mark REAL NOT NULL, splits TEXT NOT NULL, at INTEGER NOT NULL,
    PRIMARY KEY (player, slot)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX board ON runs (slot, mark, at, player);
  CREATE TABLE ghosts (
    player TEXT NOT NULL, slot TEXT NOT NULL, ghost TEXT NOT NULL,
    PRIMARY KEY (player, slot), FOREIGN KEY (player, slot) REFERENCES runs ON DELETE CASCADE
  ) STRICT;
  CREATE TABLE barred (
    player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, slot TEXT NOT NULL, mark REAL NOT NULL, PRIMARY KEY (player, slot)
  ) STRICT, WITHOUT ROWID;
  PRAGMA user_version = 1`;

test('a database from before Ranked climbs with everything in it, and everybody starts afresh', () => {
  const file = place(), db = new DatabaseSync(file), slot = String(slotOf(course)), token = 'a'.repeat(43);
  db.exec(FIRST);
  db.exec(`INSERT INTO players VALUES ('ann', '1001', 'Ann', 2, '{"skin":"frost"}', '{"fov":80}'), ('ben', '1002', NULL, NULL, NULL, NULL);
    INSERT INTO runs VALUES ('ann', '${slot}', 60.5, '[1,60.5]', 1766000000000); INSERT INTO ghosts VALUES ('ann', '${slot}', '[1,2,3]'); INSERT INTO barred VALUES ('ben', '${slot}', 40)`);
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(createHash('sha256').update(token).digest(), 'ann', Date.now() + 180 * DAY);
  db.close();

  const store = new Store(file);
  assert.deepEqual(store.session(token), { id: 'ann', name: 'Ann', color: 2, look: { skin: 'frost' }, settings: { fov: 80 }, renewed: false });
  assert.deepEqual(store.runs('ann'), new Map([[slot, { best: 60.5, splits: [1, 60.5], ghost: [1, 2, 3], place: 1, of: 1 }]]));
  assert.equal(store.submit('ben', course, { value: 40, splits: [], ghost: [] }), null, 'a run taken off by hand stays off');
  assert.deepEqual(store.card('ann'), { id: 'ann', name: 'Ann', color: 2, look: { skin: 'frost' }, banner: DEFAULT_BANNER, xp: 0, solo: fresh(), team: fresh() });
  assert.deepEqual(store.card('ben'), { id: 'ben', name: null, color: null, look: null, banner: DEFAULT_BANNER, xp: 0, solo: fresh(), team: fresh() });
  for (const id of ['ann', 'ben']) assert.deepEqual([store.banners(id), store.flights(id), store.flown(id), store.ladder('solo', id)], [[DEFAULT_BANNER], [], [], { rows: [], me: null, of: 0 }]);
  assert.equal(store.settle(match(['ann', 'ben'])).size, 2);
  store.close();

  const again = new Store(file), other = place();
  assert.equal(again.card('ann').solo.elo, 1024, 'and it only climbs once');
  again.close();
  new Store(other).close();
  const plan = (path) => peek(path, 'SELECT name, sql FROM sqlite_schema ORDER BY name').map(({ name, sql }) => [name, sql?.replace(/\s+/g, ' ')]);
  assert.deepEqual(plan(file), plan(other), 'it is no different from a new one');
});

// ---- a race that is over ----

test('a solo race moves the rating and the level of everybody who has an account', () => {
  const { store, ids: [ann, ben] } = open('Ann', 'Ben'), changes = store.settle(match([ann, '~Kestrel', '~Moth', ben, '~Pip', '~Wren']));
  const pay = { earned: DAILY, parts: [{ why: 'daily', what: null, amount: DAILY }], coins: WELCOME + DAILY };   // the match says nothing about coins, but the day pays
  assert.deepEqual(changes, new Map([
    [ann, { before: fresh(), after: { elo: 1024, peak: 1024, rank: null, held: false, games: 1, wins: 1, podiums: 1, streak: 1, placed: 1 }, xp: { before: 0, after: 110 }, pay }],
    [ben, { before: fresh(), after: { elo: 995, peak: 995, rank: null, held: false, games: 1, wins: 0, podiums: 0, streak: -1, placed: 1 }, xp: { before: 0, after: 80 }, pay }],
  ]));
  for (const id of [ann, ben]) assert.deepEqual([store.card(id).solo, store.card(id).team, store.card(id).xp], [changes.get(id).after, fresh(), changes.get(id).xp.after], 'and that is what is kept');
  store.close();
});

test('a team race counts for the other rating, and is remembered with its sides and score', () => {
  const { store, clock, ids: [ann, ben, cat] } = open('Ann', 'Ben', 'Cat');
  const changes = store.settle(match([ann, [ben, { delta: -18 }], '~Moth', '~Pip', '~Wren', [cat, { time: null, delta: -36, left: true, xp: 0 }]], { mode: 'team', map: 9, score: [18, 12] }));
  assert.deepEqual([...changes.values()].map(({ after }) => after.elo), [1024, 982, 964]);
  assert.deepEqual([ann, ben, cat].map((id) => store.card(id).solo), [fresh(), fresh(), fresh()]);
  const [flight] = store.flights(cat), field = [['Ann', 0], ['Ben', 1], ['Moth', 0], ['Pip', 1], ['Wren', 0], ['Cat', 1]];
  assert.deepEqual(flight, {
    mode: 'team', map: 9, at: clock.now, score: [18, 12], place: 6, time: null, team: 1, elo: 1000, delta: -36, left: true,
    field: field.map(([name, team], i) => ({ place: i + 1, name, team, ai: i > 1 && i < 5, mine: i === 5 })),
  });
  assert.deepEqual([store.flights(ann)[0].left, store.flights(ann)[0].time, store.card(cat).xp], [false, 60, 0]);
  store.close();
});

test('races add up, whatever the rating was when they began', () => {
  const { store, ids: [ann] } = open('Ann'), same = match([ann]), [first, second] = [store.settle(same).get(ann), store.settle(same).get(ann)];
  assert.deepEqual([second.before, second.xp.before], [first.after, first.xp.after]);
  assert.deepEqual([second.after.elo, second.after.games, second.after.streak, second.xp.after], [1048, 2, 2, 220]);
  const third = store.settle(same).get(ann).after;
  assert.deepEqual([second.after.rank, third.rank, third.elo], [null, rankAt(1072), 1072], 'the third one places them');
  rate(store, ann, LEAST + 10);
  store.settle(match([[ann, { delta: -36 }]]));
  const history = store.flights(ann).map(({ elo, delta }) => [elo, delta]);
  assert.deepEqual([history[0], ...history.slice(-3)], [[LEAST + 10, -10], [1048, 24], [1024, 24], [1000, 24]], 'and the history has what really happened to it');
  store.close();
});

test('the first race below a rank does not take it, the next one does, and leaving takes it at once', () => {
  const { store, ids: [ann, ben] } = open('Ann', 'Ben'), rank = rankAt(1080), floor = floorOf(rank);
  const fly = (id, delta, left = false) => { const { elo, rank: now, held } = store.settle(match([[id, { delta, left }]])).get(id).after; return [elo, now, held]; };
  for (const id of [ann, ben]) rate(store, id, floor + 5);
  assert.deepEqual(fly(ann, -10), [floor - 5, rank, true]);
  assert.deepEqual(fly(ann, 10), [floor + 5, rank, false], 'back over the line it holds again');
  assert.deepEqual(fly(ann, -10), [floor - 5, rank, true]);
  assert.deepEqual(store.card(ann).solo.held, true, 'also when it is read again');
  assert.deepEqual(fly(ann, -10), [floor - 15, rank - 1, false]);
  assert.deepEqual(fly(ben, -10, true), [floor - 5, rank - 1, false]);
  store.close();
});

test('a race is filed as a whole or not at all', () => {
  const { store, file, ids: [ann, ben] } = open('Ann', 'Ben');
  store.settle(match([ann, ben]));
  const before = [ann, ben].map((id) => [store.card(id), store.flights(id)]);
  for (const over of [{ time: 'soon' }, { delta: 0.5 }, { xp: 0.5 }]) assert.throws(() => store.settle(match([ann, [ben, over]])), JSON.stringify(over));
  assert.deepEqual([ann, ben].map((id) => [store.card(id), store.flights(id)]), before);
  assert.equal(peek(file, 'SELECT * FROM races').length, 1);
  assert.equal(store.settle(match([ann, ben])).size, 2, 'and the next one is');
  store.close();
});

test('somebody whose account is gone by the end does not stop the others', () => {
  const { store, file, ids: [ann, ben] } = open('Ann', 'Ben'), race = match([ann, ben, '~Moth']);
  store.erase(ann);
  assert.deepEqual([...store.settle(race).keys()], [ben]);
  assert.deepEqual(store.flights(ben)[0].field.map(({ name, ai }) => [name, ai]), [[null, false], ['Ben', false], ['Moth', true]]);
  store.erase(ben);
  assert.equal(store.settle(race).size, 0);
  assert.deepEqual(peek(file, 'SELECT * FROM races'), [], 'a race with nobody left in it is not written down');
  assert.equal(store.card(ann), null);
  store.close();
});

// ---- the leaderboard ----

test('the ladder ranks the pilots who are placed, and whoever had a rating first is ahead', () => {
  const { store, clock, ids: [ann, ben, cat, dan, eve] } = open('Ann', 'Ben', 'Cat', 'Dan', 'Eve');
  store.keep(ben, { color: 3, look: { skin: 'frost' } });
  for (const [id, elo] of [[ann, 1200], [cat, 1300], [ben, 1300], [dan, 900]]) { clock.now += 1000; rate(store, id, elo); }
  for (let i = 0; i < 2; i++) store.settle(match([[eve, { delta: 300 }]]));
  const names = (mode, id = ann) => store.ladder(mode, id).rows.map(({ name }) => name);
  assert.deepEqual(names('solo'), ['Cat', 'Ben', 'Ann', 'Dan'], 'Eve has a race to go');
  assert.deepEqual([ann, ben, cat, dan, eve].map((id) => store.ladder('solo', id).me), [{ place: 3, elo: 1200, rank: rankAt(1200) }, { place: 2, elo: 1300, rank: rankAt(1300) }, { place: 1, elo: 1300, rank: rankAt(1300) }, { place: 4, elo: 900, rank: rankAt(900) }, null]);
  assert.equal(store.ladder('solo', eve).of, 4);
  clock.now += 1000;
  store.settle(match([[cat, { delta: 0 }]]));
  assert.deepEqual(names('solo').slice(0, 2), ['Cat', 'Ben'], 'a race that moved nothing costs no place');
  assert.deepEqual(store.ladder('solo', ann).rows[1], { place: 2, id: ben, name: 'Ben', color: 3, look: { skin: 'frost' }, banner: DEFAULT_BANNER, xp: 330, elo: 1300, rank: rankAt(1300), games: 3, wins: 3, podiums: 3 });

  assert.deepEqual(store.ladder('team', ann), { rows: [], me: null, of: 0 }, 'the other mode has one of its own');
  rate(store, dan, 1500, 'team');
  assert.deepEqual([names('team'), store.ladder('team', dan).me.place, store.ladder('solo', dan).me.place], [['Dan'], 1, 4]);
  store.erase(cat);
  assert.deepEqual([names('solo'), store.ladder('solo', ben).me.place], [['Ben', 'Ann', 'Dan'], 1]);
  store.close();
});

test('the ladder shows a hundred, and whoever is further down still finds their place', () => {
  const { store, clock, ids } = open(...Array.from({ length: 130 }, (_, i) => `P${i}`)), from = clock.now;
  // 60 to 69 all have the same rating, the last of them first.
  const tied = (i) => i >= 60 && i < 70, order = ids.map((_, i) => (tied(i) ? 129 - i : i));
  ids.forEach((id, i) => { clock.now = from - (tied(i) ? i * DAY : 0); rate(store, id, tied(i) ? 1940 : 2000 - i); });
  const { rows, me, of } = store.ladder('solo', ids[129]);
  assert.deepEqual(rows.map(({ place, name }) => [place, name]), order.slice(0, 100).map((i, at) => [at + 1, `P${i}`]));
  assert.deepEqual([me, of], [{ place: 130, elo: 1871, rank: rankAt(1871) }, 130]);
  for (const i of [0, 59, 60, 64, 69, 70, 105]) assert.equal(store.ladder('solo', ids[i]).me.place, order.indexOf(i) + 1, `the own place of P${i}`);
  store.close();
});

// ---- the history ----

test('a history has the newest race first, and names opponents as they are called now', () => {
  const { store, clock, ids: [ann, ben, cat] } = open('Ann', 'Ben', 'Cat');
  for (let i = 0; i < 25; i++) { clock.now += 1000; store.settle(match([ann, '~Moth', ben, cat], { map: 5 + i, mode: i % 2 ? 'team' : 'solo' })); }
  assert.deepEqual(store.flights(ann).map(({ map }) => map), Array.from({ length: 20 }, (_, i) => 29 - i));
  assert.equal(store.flights(ann, 3).length, 3);
  assert.deepEqual([store.flown(ann), store.flown(ann, 5), store.flown('nobody')], [[29, 28, 27], [29, 28, 27, 26, 25], []]);
  store.keep(ben, { name: 'Benno' });
  store.erase(cat);
  for (const { field } of store.flights(ann)) assert.deepEqual(field.map(({ place, name, ai, mine }) => [place, name, ai, mine]), [[1, 'Ann', false, true], [2, 'Moth', true, false], [3, 'Benno', false, false], [4, null, false, false]]);
  store.close();
});

test('a race is forgotten after 180 days, and what it did to the rating is not', () => {
  const { store, clock, file, ids: [ann] } = open('Ann'), from = clock.now;
  store.settle(match([ann, '~Moth'], { map: 5 }));
  clock.now = from + 100 * DAY;
  store.settle(match([ann, '~Moth'], { map: 6 }));
  assert.equal(store.sweep(), 0);
  clock.now = from + 181 * DAY;
  assert.equal(store.sweep(), 1, 'it still tells how many sessions ended');
  assert.deepEqual([store.flown(ann), peek(file, 'SELECT * FROM racers').length], [[6], 1]);
  assert.deepEqual([store.card(ann).solo.games, store.card(ann).solo.elo], [2, 1048]);
  store.close();
});

// ---- the end ----

test('deleting an account takes its ratings, banners and races along, and leaves others their own', () => {
  const { store, file, join1, ids: [ben] } = open('Ben'), number = '998877665544332211', { id: ann } = store.session(store.signIn(number)), name = 'Zyxwvutsrq';
  store.keep(ann, { name });
  store.settle(match([ann, ben, '~Moth'], { map: 5 }));
  store.settle(match([ann, '~Moth', '~Pip'], { map: 6 }));
  store.settle(match([ben, '~Pip'], { map: 7 }));
  assert.ok(!peek(file, 'SELECT field FROM races').some(({ field }) => /Shown Name|Zyx|Ben/.test(field)), 'a race never holds the name of a player');
  assert.ok([number, name, ann].every((trace) => holds(file, trace)), 'the test looks in the right place');

  store.erase(ann);
  for (const trace of [number, name, ann]) assert.ok(!holds(file, trace), 'not one byte of it is in the files');
  assert.deepEqual(peek(file, 'SELECT map FROM races ORDER BY id'), [{ map: 5 }, { map: 7 }], 'the race nobody else flew is gone');
  assert.deepEqual(store.flights(ben).map(({ map, field }) => [map, field[0].name]), [[7, 'Ben'], [5, null]]);
  assert.deepEqual([store.card(ann), store.flights(ann), store.banners(ann)], [null, [], [DEFAULT_BANNER]]);
  assert.deepEqual(store.card(join1('Ann')).solo, fresh());
  store.close();
});

// SQLite clears the rows it deletes, but not the copies it leaves behind when it moves rows to another page.
test('nothing of a player stays between the rows either, after a lot of races', () => {
  const { store, file, ids } = open(...Array.from({ length: 80 }, (_, i) => `Pilot ${i}`));
  for (let r = 0; r < 800; r++) store.settle(match(Array.from({ length: 6 }, (_, k) => ids[(r * 7 + k * 5) % 80]), { mode: r % 2 ? 'team' : 'solo' }));
  for (const [i, id] of ids.entries()) {
    store.erase(id);
    assert.ok(!holds(file, id), `Pilot ${i}`);
  }
  assert.deepEqual(['players', 'ratings', 'races', 'racers'].map((table) => peek(file, `SELECT * FROM ${table}`).length), [0, 0, 0, 0]);
  store.close();
});

// ---- banners ----

test('everybody owns the first banner, and hangs only what they own', () => {
  const { store, file, ids: [ann, ben] } = open('Ann', 'Ben'), more = ['made-up', 'also-made-up'].map((id) => ({ id, name: id, tagline: '', rarity: 'rare', shop: { buyable: true, price: 5 } }));
  BANNERS.push(...more);
  try {
    assert.deepEqual([store.banners(ann), store.card(ann).banner], [[DEFAULT_BANNER], DEFAULT_BANNER]);
    assert.equal(store.wear(ann, 'made-up'), false);
    assert.equal(store.card(ann).banner, DEFAULT_BANNER);
    assert.deepEqual([store.grant(ann, 'also-made-up'), store.grant(ann, 'made-up'), store.grant(ann, 'made-up')], [true, true, false], 'new to them only once');
    assert.deepEqual([store.grant(ann, DEFAULT_BANNER), store.grant(ann, 'no-such-thing')], [false, false]);
    assert.deepEqual([store.banners(ann), store.banners(ben)], [[DEFAULT_BANNER, 'made-up', 'also-made-up'], [DEFAULT_BANNER]], 'in the order of the list');
    assert.deepEqual([store.wear(ann, 'made-up'), store.wear(ben, 'made-up')], [true, false]);
    rate(store, ann, 1100);
    assert.deepEqual([store.card(ann).banner, store.card(ben).banner, store.ladder('solo', ben).rows[0].banner], ['made-up', DEFAULT_BANNER, 'made-up']);
    for (const odd of [null, undefined, 5, '', '__proto__', ['made-up'], { id: 'made-up' }]) assert.equal(store.wear(ann, odd), false, JSON.stringify(odd));
    assert.equal(store.wear('nobody', DEFAULT_BANNER), false);

    BANNERS.splice(BANNERS.indexOf(more[0]), 1);
    assert.deepEqual([store.card(ann).banner, store.ladder('solo', ben).rows[0].banner, store.banners(ann)], [DEFAULT_BANNER, DEFAULT_BANNER, [DEFAULT_BANNER, 'also-made-up']], 'one that is no longer made');
    assert.deepEqual([store.wear(ann, 'also-made-up'), store.wear(ann, DEFAULT_BANNER), store.card(ann).banner], [true, true, DEFAULT_BANNER], 'and back to the first');
    store.erase(ann);
    assert.deepEqual(peek(file, 'SELECT * FROM banners'), []);
  } finally { BANNERS.length = 1; }
  store.close();
});
