import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { LIMITS } from '../server/accounts.js';
import { levelOf } from '../server/referee.js';
import { cleanLook } from '../src/net/looks.js';
import { BEST, DAILY, MEDAL_PAY, WELCOME } from '../src/net/shop.js';
import { packed, slotOf } from '../src/game/save.js';
import { COURSE_LIST } from '../src/world/courses.js';
import { SITE, openSite, send } from './accounts-kit.mjs';
import { fly } from './flights.mjs';

const LOTS = { rate: 1e4, burst: 1e4 };
const FREE = { calls: LOTS, player: LOTS, runs: LOTS };
const timed = COURSE_LIST.find((c) => !c.endless), endless = COURSE_LIST.find((c) => c.endless);
const claim = (course, { value, splits, ghost, seed }) => ({ course: course.id, value, splits, ghost, seed });
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

let site, quick, slow, far;
before(async () => {
  site = await openSite({ limits: FREE });
  const level = await levelOf(timed.id), all = [1, 0.4].map((skill) => fly(level, { skill, seed: 5 })).sort((a, b) => a.value - b.value);
  [quick, slow] = all.map((f) => claim(timed, f));
  far = claim(endless, fly(await levelOf(endless.id, 4711), { skill: 0.4, seed: 5 }));
});
after(() => site.close());

// ---- the player ----

test('name, colour, look and settings are kept and come back on another device', async () => {
  const pc = site.browser(), phone = site.browser();
  await pc.signIn();
  await phone.signIn();
  const look = { skin: 'gilded', crest: 'horns', scarf: 'dots', duo: false, trail: 'aurora', tint: 'lagoon', reach: 'short' }, settings = { fov: 90, invertY: true, sensitivity: 1.4 };
  const kept = await pc.put({ name: 'Ann', color: 3, look, settings });
  assert.equal(kept.status, 200);
  assert.deepEqual(kept.json, { name: 'Ann', color: 3, look, settings });
  const { id, runs, purse, ...rest } = (await phone.me()).player;
  assert.deepEqual(rest, kept.json);
  assert.deepEqual((await phone.put({ color: 0 })).json, { ...kept.json, color: 0 }, 'only what was sent changes');
  assert.deepEqual((await pc.put({})).json, { ...kept.json, color: 0 });
  assert.equal(kept.headers['cache-control'], 'no-store');
  assert.equal(kept.headers['access-control-allow-origin'], undefined);
});

test('a name with markup in it is only letters afterwards', async () => {
  const ann = site.player(20);
  for (const [name, kept] of [['<b>Ann</b>', 'bAnnb'], ['<img src=x onerror=alert(1)>', 'img srcx onerr'], ['Ann\u202egnp', 'Anngnp'], ["Robert'); DROP TABLE players;--", 'Robert DROP TA'], ['  J\u00f6rg \u540d\u524d ', 'J\u00f6rg \u540d\u524d']]) {
    const { status, json } = await ann.put({ name });
    assert.equal(status, 200);
    assert.equal(json.name, kept.trim());
  }
  assert.equal((await ann.put({ name: `${'a'.repeat(13)}\u{20000}` })).json.name, 'a'.repeat(13), 'a letter is not cut in half');
  assert.equal((await ann.put({ name: 'x'.repeat(200000) })).json.name, 'x'.repeat(14));
  for (const name of ['', '   ', '<>', '\u200b', 5, null, ['Ann'], { toString: 'Ann' }]) assert.equal((await ann.put({ name })).status, 400, JSON.stringify(name));
});

test('a field of the wrong kind changes nothing', async () => {
  const ann = site.player(21, { name: 'Ann', color: 1 });
  for (const body of [{ color: 8 }, { color: -1 }, { color: 1.5 }, { color: '1' }, { color: null }, { look: 'gilded' }, { look: null }, { look: [] }, { settings: [] }, { settings: 'x' }, { settings: null }]) {
    const { status, json } = await ann.put({ name: 'Eve', ...body });
    assert.deepEqual([status, json], [400, { error: 'bad' }], JSON.stringify(body));
  }
  for (const body of [[], 'text', 5, null, true]) assert.equal((await ann.put(body === null ? 'null' : JSON.stringify(body))).status, 400);
  assert.equal((await ann.ask('PUT', '/api/me')).status, 400, 'no body at all');
  assert.equal((await ann.me()).player.name, 'Ann');
  assert.deepEqual((await ann.put({ look: { skin: 'emperor', crest: 5 }, hacker: 1, id: 'x', google: '1' })).json.look, cleanLook(), 'an unknown look is the plain one');
});

test('a body full of __proto__ is only data', async () => {
  const ann = site.player(22), hostile = '{"__proto__":{"name":"Eve","admin":true},"constructor":{"prototype":{"admin":true}},"color":2,"look":{"__proto__":{"skin":"gilded"},"duo":false},"settings":{"__proto__":{"fov":99},"constructor":1,"fov":70}}';
  const { status, json } = await ann.put(hostile);
  assert.equal(status, 200);
  assert.deepEqual([json.name, json.color, json.look.skin, json.settings], [null, 2, 'courier', { fov: 70 }]);
  assert.equal({}.admin, undefined);
  assert.equal((await ann.ask('POST', '/api/runs', { body: `{"__proto__":${JSON.stringify(quick)}}` })).status, 400);
  assert.equal((await ann.ask('POST', '/api/runs', { body: { ...quick, course: '__proto__' } })).status, 400);
});

test('settings keep their kind and their size', async () => {
  const ann = site.player(23), settings = { fov: 1e999, master: '0.5', invertY: 1, haptics: false, music: 0.25, orientation: 'x'.repeat(100000), quality: 'ultra', junk: 'x'.repeat(100000) };
  assert.deepEqual((await ann.put({ settings })).json.settings, { haptics: false, music: 0.25 });
  const loose = await openSite({ clean: (raw) => raw });
  try { assert.equal((await loose.player(1).put({ settings })).status, 400, 'too much is refused whatever cleaned it'); } finally { loose.close(); }
});

// ---- who may ask ----

test('a guest may only ask who they are', async () => {
  const guest = site.browser();
  for (const [method, path, body] of [['GET', '/api/board/1'], ['PUT', '/api/me', { name: 'Eve' }], ['DELETE', '/api/me'], ['POST', '/api/runs', quick], ['POST', '/api/signout']]) {
    const { status, json } = await guest.ask(method, path, { body });
    assert.deepEqual([status, json], [401, { error: 'guest' }], `${method} ${path}`);
  }
});

test('nothing can be changed from another site, a sibling of this one, or without saying where from', async () => {
  const ann = site.player(30, { name: 'Ann' });
  const others = ['https://evil.test', 'https://evil.soar.test', 'https://soar.test.evil.test', 'https://soar.test:8443', 'http://soar.test', 'https://SOAR.test', 'https://soar.test/', 'null', '', `${SITE}, https://evil.test`];
  for (const [method, path, body] of [['PUT', '/api/me', { name: 'Eve' }], ['DELETE', '/api/me'], ['POST', '/api/runs', quick], ['POST', '/api/signout']]) {
    for (const origin of others) assert.deepEqual((await ann.ask(method, path, { body, headers: { origin } })).json, { error: 'origin' }, `${method} from ${origin}`);
    assert.equal((await send(site.port, method, path, { body, headers: { cookie: ann.cookie } })).status, 403, `${method} without`);
    assert.equal((await send(site.port, method, path, { body, headers: { cookie: ann.cookie, referer: `${SITE}/` } })).status, 403);
  }
  const { player } = await ann.me();
  assert.deepEqual([player.name, player.runs], ['Ann', {}]);
  const asked = await ann.ask('OPTIONS', '/api/me', { headers: { origin: 'https://evil.test', 'access-control-request-method': 'PUT' } });
  assert.equal(asked.status, 405);
  assert.ok(!Object.keys(asked.headers).some((name) => name.startsWith('access-control')));
});

test('a page that speaks for one player never changes another', async () => {
  const ann = site.player(31, { name: 'Ann' }), ben = site.player(32, { name: 'Ben' }), says = { headers: { 'soar-player': ann.id } };
  for (const [method, path, body] of [['PUT', '/api/me', { name: 'Eve' }], ['DELETE', '/api/me'], ['POST', '/api/runs', quick], ['POST', '/api/signout'], ['GET', '/api/board/1']]) {
    assert.equal((await ben.ask(method, path, { body, ...says })).status, 401, `${method} ${path}`);
  }
  assert.equal((await ben.me()).player.name, 'Ben');
  assert.equal((await ann.put({ name: 'Anna' }, says)).json.name, 'Anna');
});

test('what is not there says so', async () => {
  const ann = site.player(33);
  for (const path of ['/api/', '/api/you', '/api/me/', '/api/me/x', '/api/board', '/api/board/', '/api/board/0', '/api/board/999999', '/api/board/1/2', '/api/board/-1', '/api/board/__proto__', '/api/board/1%27', '/api/../server/google.json', '/api/auth/google/', '/api/constructor']) {
    assert.deepEqual([(await ann.get(path)).status, (await ann.get(path)).json], [404, { error: 'nothing' }], path);
  }
  const wrong = await ann.ask('POST', '/api/me', { body: {} });
  assert.deepEqual([wrong.status, wrong.json, wrong.headers.allow], [405, { error: 'nothing' }, 'GET, PUT, DELETE']);
  for (const [method, path] of [['HEAD', '/api/me'], ['PATCH', '/api/me'], ['GET', '/api/runs'], ['GET', '/api/signout'], ['DELETE', '/api/board/1'], ['POST', '/api/auth/google']]) assert.equal((await ann.ask(method, path)).status, 405, `${method} ${path}`);
  assert.equal((await ann.get('/other')).text, 'not for the accounts');
  assert.equal((await ann.get('/api')).text, 'not for the accounts');
});

// ---- bodies ----

test('a body that is too big, broken or of the wrong type is refused', async () => {
  const ann = site.player(40), put = (body, headers = {}) => ann.ask('PUT', '/api/me', { body, headers }).then(({ status, json }) => [status, json.error]);
  assert.deepEqual(await put(`{"name":"Ann","x":"${'x'.repeat(LIMITS.body)}"}`), [413, 'big']);
  assert.deepEqual(await put('{"name":'), [400, 'bad']);
  assert.deepEqual(await put('name=Ann', { 'content-type': 'application/x-www-form-urlencoded' }), [400, 'bad']);
  assert.deepEqual(await put('{"name":"Ann"}', { 'content-type': 'text/plain' }), [400, 'bad'], 'what a form on another site could send');
  assert.deepEqual(await put('{"name":"Ann"}', { 'content-type': 'application/jsonp' }), [400, 'bad']);
  assert.deepEqual(await put(gzipSync('{"name":"Ann"}'), { 'content-encoding': 'gzip' }), [400, 'bad']);
  assert.deepEqual(await put(Buffer.from([0xff, 0xfe, 0x00])), [400, 'bad']);
  assert.deepEqual(await put('['.repeat(200000)), [400, 'bad']);
  assert.equal((await ann.put({ name: 'Ann' }, { headers: { 'content-type': 'application/json; charset=utf-8' } })).status, 200);
  assert.equal((await ann.ask('DELETE', '/api/me', { body: 'x', headers: { 'content-type': 'text/plain' } })).status, 400, 'also where no body is needed');
});

// A connection by hand, for what an honest client cannot do.
function raw(path, headers, start = '') {
  const socket = connect(site.port, '127.0.0.1'), got = { text: '', closed: false, sent: 0 };
  socket.on('data', (data) => { got.text += data; }).on('close', () => { got.closed = true; }).on('error', () => {});
  socket.write(`${path} HTTP/1.1\r\nhost: soar.test\r\norigin: ${SITE}\r\ncontent-type: application/json\r\n${headers}\r\n\r\n${start}`);
  return Object.assign(got, { socket });
}

test('a body without an end is cut off while it comes in', async () => {
  const ann = site.player(41), got = raw('PUT /api/me', `cookie: ${ann.cookie}\r\ntransfer-encoding: chunked`), part = 'x'.repeat(16384);
  for (let i = 0; i < 400 && !got.closed; i++) {
    got.socket.write(`4000\r\n${part}\r\n`);
    got.sent += part.length;
    await pause(got.text ? 20 : 1);
  }
  assert.match(got.text, /^HTTP\/1\.1 413 [^]*{"error":"big"}/);
  assert.ok(got.closed, 'and the line is cut');
  assert.equal((await ann.me()).player.name, null);
});

test('a big body from a guest is not even read', async () => {
  const got = raw('POST /api/runs', 'content-length: 200000', '{');
  for (let i = 0; i < 200 && !got.closed; i++) await pause(20);
  assert.match(got.text, /^HTTP\/1\.1 401 /);
  assert.ok(got.closed);
});

test('a body that never comes and a player who hangs up do no harm', async () => {
  const hasty = await openSite({ limits: { ...FREE, patience: 150 } });
  try {
    const { cookie } = hasty.player(1), before = site;
    site = hasty;
    const late = raw('PUT /api/me', `cookie: ${cookie}\r\ncontent-length: 500`, '{"name"'), gone = raw('PUT /api/me', `cookie: ${cookie}\r\ncontent-length: 500`, '{"name"');
    site = before;
    await pause(40);
    gone.socket.destroy();
    for (let i = 0; i < 100 && !late.closed; i++) await pause(20);
    assert.ok(late.closed);
    assert.deepEqual(hasty.lines, [], 'and none of it is our fault');
    assert.equal((await hasty.player(1).put({ name: 'Ann' })).status, 200);
  } finally { hasty.close(); }
});

test('someone who signs out while sending is a guest when it arrives', async () => {
  const ann = site.player(42), text = '{"name":"Late"}', got = raw('PUT /api/me', `cookie: ${ann.cookie}\r\ncontent-length: ${text.length}`, text.slice(0, 5));
  await pause(60);
  site.store.signOut(ann.token);
  got.socket.write(text.slice(5));
  for (let i = 0; i < 100 && !got.text; i++) await pause(20);
  got.socket.destroy();
  assert.match(got.text, /^HTTP\/1\.1 401 /);
});

// ---- how much ----

test('too many requests from one address or one player have to wait, and nobody else does', async () => {
  const strict = await openSite({ limits: { calls: { rate: 0.5, burst: 6 }, player: { rate: 0.5, burst: 3 }, runs: { rate: 0.1, burst: 1 }, doors: { rate: 0.5, burst: 2 } } });
  try {
    const at = (address, player) => { const b = player ? strict.player(player) : strict.browser(); b.address = address; return b; };
    const noisy = at('10.0.0.1');
    for (let i = 0; i < 6; i++) assert.equal((await noisy.get('/api/me')).status, 200);
    const no = await noisy.get('/api/me');
    assert.deepEqual([no.status, no.json, no.headers['retry-after']], [429, { error: 'often' }, '2']);
    assert.equal((await noisy.get('/api/nothing')).status, 429, 'also for what is not there');
    assert.equal((await at('10.0.0.2').get('/api/me')).status, 200);
    // Only the last address counts, the one nginx wrote. The rest is what the visitor claims.
    assert.equal((await at('10.9.9.9, 10.0.0.1').get('/api/me')).status, 429);
    assert.equal((await at('2001:db8:1:2:aaaa::1').get('/api/me')).status, 200);

    for (let i = 0; i < 3; i++) assert.equal((await at(`10.0.1.${i}`, 5).get('/api/board/1')).status, 200);
    assert.equal((await at('10.0.1.9', 5).get('/api/board/1')).status, 429, 'one player from many addresses');
    assert.equal((await at('10.0.1.9', 6).ask('POST', '/api/runs', { body: {} })).status, 400);
    const run = await at('10.0.1.9', 6).ask('POST', '/api/runs', { body: {} });
    assert.deepEqual([run.status, run.headers['retry-after']], [429, '10']);

    const door = at('10.0.3.1');
    for (let i = 0; i < 2; i++) assert.match((await door.get('/api/auth/google?to=popup')).to, /\/page\?/);
    assert.equal((await door.get('/api/auth/google?to=popup')).to, '/signed-in.html?no', 'a window of the browser gets a page, not JSON');
  } finally { strict.close(); }
});

// ---- runs and boards ----

test('a real flight gets on the board, a worse one does not replace it, a false one is refused', async () => {
  const ann = site.player(50, { name: 'Ann', color: 1 }), post = (body) => ann.ask('POST', '/api/runs', { body });
  const first = await post(slow), author = Object.values(MEDAL_PAY).reduce((a, b) => a + b), all = author + BEST.pay + DAILY;
  assert.deepEqual([first.status, first.json], [200, { better: true, best: slow.value, place: 1, of: 1, pay: {
    earned: all, coins: WELCOME + all, parts: [{ why: 'medal', what: `author:${timed.id}`, amount: author }, { why: 'best', what: String(timed.id), amount: BEST.pay }, { why: 'daily', what: null, amount: DAILY }],
  } }]);
  assert.deepEqual((await post(quick)).json, { better: true, best: quick.value, place: 1, of: 1, pay: { earned: BEST.pay, coins: WELCOME + all + BEST.pay, parts: [{ why: 'best', what: String(timed.id), amount: BEST.pay }] } });
  const nothing = { earned: 0, coins: WELCOME + all + BEST.pay, parts: [] };
  assert.deepEqual((await post(slow)).json, { better: false, best: quick.value, place: 1, of: 1, pay: nothing });
  assert.deepEqual((await post(quick)).json, { better: false, best: quick.value, place: 1, of: 1, pay: nothing }, 'sent twice is the same as once');

  for (const [what, body] of [['a second less', { ...quick, value: quick.value - 1 }], ['another map', { ...quick, course: COURSE_LIST.find((c) => !c.endless && c !== timed).id }], ['no ghost', { ...quick, ghost: [] }]]) {
    const { status, json } = await post(body);
    assert.deepEqual([status, json], [422, { error: 'flight' }], what);
  }
  assert.match(site.lines.at(-1), new RegExp(`^api: a flight on ${timed.name} was refused, start$`));

  const { runs, purse } = (await ann.me()).player;
  assert.deepEqual(runs, { [slotOf(timed)]: { best: quick.value, splits: quick.splits, ghost: quick.ghost, place: 1, of: 1 } });
  assert.deepEqual([purse.coins, purse.daily], [nothing.coins, false], 'and a flight that was refused pays nothing');
  // The page sends the ghost of a chase as text. The bare numbers will do too.
  const { pay, ...kept } = (await post({ ...far, ghost: packed(far.ghost) })).json;
  assert.deepEqual(kept, { better: true, best: far.value, place: 1, of: 1 });
  assert.ok(pay.earned >= BEST.pay && pay.parts.every(({ why }) => why !== 'daily'), 'the day has paid already');
  const { pay: none, ...same } = (await post(far)).json;
  assert.deepEqual([same, none.earned], [{ better: false, best: far.value, place: 1, of: 1 }, 0], 'the same flight pays once');
  assert.deepEqual((await ann.me()).player.runs[slotOf(endless)].splits, [], 'its times are checked and not kept');
  assert.equal((await ann.me()).player.runs[slotOf(endless)].ghost, null, 'the ghost of an endless flight is checked and not kept');
  assert.equal((await post({ ...far, value: far.value + 200 })).status, 422);
  assert.equal((await post({ ...far, seed: far.seed + 1 })).status, 422, 'the same flight through another chase');
  for (const seed of [undefined, null, -1, 1.5, '4711', 32 ** 5]) assert.equal((await post({ ...far, seed })).status, 400, `seed ${seed}`);
});

test('a flight that is no flight is refused before anyone flies along it', async () => {
  const ann = site.player(51);
  const odd = [{ value: null }, { value: '60' }, { value: -1 }, { splits: null }, { splits: ['1'] }, { splits: Array(1001).fill(1) }, { splits: { length: 3 } }, { ghost: null }, { ghost: 'x' }, { ghost: [1, 2] }, { ghost: [1, 2, 3.5] }, { ghost: [1, 2, null] }, { ghost: [1, 2, 1e9] }, { ghost: [[1, 2, 3]] },
    { course: 0 }, { course: null }, { course: String(timed.id) }, { course: [timed.id] }, { course: 1e9 }];
  for (const change of odd) assert.equal((await ann.ask('POST', '/api/runs', { body: { ...quick, ...change } })).status, 400, JSON.stringify(change).slice(0, 60));
  for (const key of ['course', 'value', 'splits', 'ghost']) assert.equal((await ann.ask('POST', '/api/runs', { body: { ...quick, [key]: undefined } })).status, 400, `no ${key}`);
  for (const ghost of ['x', 'AAA=A', '____', 'AAA\u0100', 'AB==CD==', packed([1, 2]), packed([1, 2, 5e6]), packed(far.ghost).slice(1)]) assert.equal((await ann.ask('POST', '/api/runs', { body: { ...far, ghost } })).status, 400, `ghost ${ghost.slice(0, 12)}`);
  assert.equal((await ann.ask('POST', '/api/runs', { body: JSON.stringify(quick).replace(/"value":[\d.]+/, '"value":1e999') })).status, 400);
  assert.deepEqual((await ann.me()).player.runs, {});
});

test('boards count seconds up and metres down, whoever was first wins a tie, and everyone finds their own place', async () => {
  const full = await openSite({ limits: FREE });
  try {
    const { store } = full, players = Array.from({ length: 130 }, (_, i) => full.player(i, { name: `P${i}`, color: i % 8, look: cleanLook() })), DAY = 86400000;
    // Player i flies 100 + i seconds, except that 60 to 69 all fly 160, the last of them first.
    const tied = (i) => i >= 60 && i < 70;
    for (const [i, { id }] of players.entries()) {
      full.skew = tied(i) ? -i * DAY : 0;
      store.submit(id, timed, { value: tied(i) ? 160 : 100 + i, splits: [1], ghost: [1, 2, 3] });
      store.submit(id, endless, { value: 1000 + i, splits: [], ghost: [] });
    }
    full.skew = 0;
    const last = (await players[129].get(`/api/board/${timed.id}`)).json, { rows } = last;
    assert.equal(rows.length, 100);
    assert.deepEqual(rows.map((r) => r.place), Array.from({ length: 100 }, (_, i) => i + 1));
    assert.deepEqual(rows.slice(59, 71).map((r) => r.name), ['P59', 'P69', 'P68', 'P67', 'P66', 'P65', 'P64', 'P63', 'P62', 'P61', 'P60', 'P70']);
    for (const i of [59, 60, 64, 69, 70]) assert.equal((await players[i].get(`/api/board/${timed.id}`)).json.me.place, rows.find((r) => r.name === `P${i}`).place, `the own place of P${i}`);
    assert.deepEqual([last.me, last.of], [{ place: 130, value: 229 }, 130]);
    assert.deepEqual(Object.keys(rows[0]).sort(), ['at', 'color', 'id', 'look', 'name', 'place', 'value'], 'and nothing else about anybody');
    assert.ok(Math.abs(rows[0].at - Date.now()) < 60000);
    assert.equal(rows[0].id, players[0].id);

    const metres = (await players[0].get(`/api/board/${endless.id}`)).json;
    assert.deepEqual([metres.rows[0].value, metres.rows[99].value, metres.me], [1129, 1030, { place: 130, value: 1000 }]);
    assert.equal((await players[0].me()).player.runs[slotOf(endless)].place, 130);
    const empty = COURSE_LIST.find((c) => c !== timed && c !== endless);
    assert.deepEqual((await full.player(999).get(`/api/board/${empty.id}`)).json, { rows: [], me: null, of: 0 });
    assert.deepEqual((await full.player(999).get(`/api/board/${timed.id}`)).json.me, null);
    for (const course of COURSE_LIST) assert.equal((await players[0].get(`/api/board/${course.id}`)).status, 200, course.name);
  } finally { full.close(); }
});

// ---- the end ----

test('deleting an account leaves nothing behind', async () => {
  const number = '998877665544332211', name = 'Zyxwvutsrq', ann = site.player(number, { name }), ben = site.player(61, { name: 'Ben' });
  await ann.put({ settings: { fov: 77 } });
  for (const player of [ann, ben]) assert.equal((await player.ask('POST', '/api/runs', { body: quick })).status, 200);
  const files = () => readdirSync(site.dir).filter((f) => !f.includes('.copy')).map((f) => readFileSync(join(site.dir, f))), holds = (text) => files().some((f) => f.includes(text));
  assert.ok(holds(number) && holds(name) && holds(ann.id), 'the test looks in the right place');
  const { of } = (await ben.get(`/api/board/${timed.id}`)).json, other = site.browser();
  other.jar.set('__Host-soar', site.store.signIn(number));

  const gone = await ann.ask('DELETE', '/api/me');
  assert.deepEqual([gone.status, gone.text], [204, '']);
  assert.equal(ann.jar.size, 0);
  for (const trace of [number, name, ann.id]) assert.ok(!holds(trace), 'not one byte of it is in the files');
  assert.equal((await other.me()).player, null, 'every device is signed out');
  const board = (await ben.get(`/api/board/${timed.id}`)).json;
  assert.equal(board.of, of - 1);
  assert.ok(!board.rows.some((r) => r.id === ann.id) && board.rows.some((r) => r.id === ben.id));
  assert.equal((await ben.me()).player.name, 'Ben');
  const again = site.player(number);
  assert.notEqual(again.id, ann.id);
  assert.deepEqual((await again.me()).player.runs, {});
});

test('a fault in here is one line in the log and an answer that says nothing', async () => {
  const faulty = await openSite({ limits: FREE });
  try {
    const ann = faulty.player(1);
    faulty.store.board = () => { throw new TypeError(`cannot read ${ann.token} of Ann 1001`); };
    faulty.store.keep = () => { throw Object.assign(new Error('secret'), { code: 'ERR_SQLITE_ERROR', errstr: 'database is locked' }); };
    const { status, text } = await ann.get('/api/board/1');
    assert.deepEqual([status, text], [500, '{"error":"oops"}']);
    assert.equal((await ann.put({ color: 1 })).status, 500);
    assert.equal(faulty.lines.length, 2);
    assert.match(faulty.lines[0], /^api: GET failed, TypeError \S+accounts-api\.test\.mjs:\d+$/);
    assert.match(faulty.lines[1], /^api: PUT failed, Error ERR_SQLITE_ERROR database is locked \S+:\d+$/);
    assert.equal((await ann.get('/api/me')).status, 200, 'and everything else goes on');
  } finally { faulty.close(); }
});
