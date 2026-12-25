// Ranked over HTTP, over the socket and from the page. The rules of the store are in ranked-store.test.mjs.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer as createVite } from 'vite';
import WebSocket from 'ws';
import { attachRace } from '../server/attach.js';
import dev from '../server/vite.js';
import { Account } from '../src/game/account.js';
import { Profile } from '../src/game/profile.js';
import { Save } from '../src/game/save.js';
import { DEFAULT_BANNER } from '../src/net/banners.js';
import { PATH, VERSION } from '../src/net/protocol.js';
import { fresh, rankAt } from '../src/net/ranked.js';
import { SITE, openSite, send } from './accounts-kit.mjs';
import { levels } from './server-kit.mjs';

const DAY = 86400000, LOTS = { rate: 1e4, burst: 1e4 };
let site;
before(async () => { site = await openSite({ limits: { calls: LOTS, player: LOTS } }); });
after(() => site.close());

const ASKS = [['GET', '/api/ranked/me'], ['PUT', '/api/ranked/me', { banner: DEFAULT_BANNER }], ['GET', '/api/ranked/board/solo'], ['GET', '/api/ranked/board/team']];
// A solo race of these players, from first to last, that moves each rating by `delta`.
const race = (store, ids, { delta = 50, mode = 'solo' } = {}) => store.settle({
  mode, map: 7, score: null, racers: ids.map((player, i) => ({ player, name: 'x', team: null, place: i + 1, time: 60 + i, elo: 1000, delta, won: i === 0, podium: true, good: true, left: false, xp: 100 })),
});

// ---- the requests ----

test('a player sees their level, banners, ratings and last races', async () => {
  const ann = site.player(1, { name: 'Ann' }), ben = site.player(2, { name: 'Ben' }), start = await ann.get('/api/ranked/me');
  assert.equal(start.status, 200);
  assert.deepEqual(start.json, { xp: 0, banner: DEFAULT_BANNER, banners: [DEFAULT_BANNER], solo: fresh(), team: fresh(), flights: [] });
  race(site.store, [ann.id, ben.id]);
  const { json } = await ben.get('/api/ranked/me');
  assert.deepEqual([json.xp, json.solo.elo, json.solo.games, json.team], [100, 1050, 1, fresh()]);
  assert.deepEqual(json.flights, [{
    mode: 'solo', map: 7, at: json.flights[0].at, score: null, place: 2, time: 61, team: null, elo: 1000, delta: 50, left: false,
    field: [{ place: 1, name: 'Ann', team: null, ai: false, mine: false }, { place: 2, name: 'Ben', team: null, ai: false, mine: true }],
  }]);
  assert.ok(Math.abs(json.flights[0].at - Date.now()) < 60000);
  assert.deepEqual(Object.keys((await ben.me()).player).sort(), ['color', 'id', 'look', 'name', 'purse', 'runs', 'settings'], 'and /api/me says nothing about it');
});

test('each mode has a leaderboard, and it says nothing about anybody but what it shows', async () => {
  const cat = site.player(3, { name: 'Cat', color: 2 }), dan = site.player(4, { name: 'Dan' });
  for (let i = 0; i < 3; i++) race(site.store, [cat.id], { mode: 'team' });
  const { json } = await dan.get('/api/ranked/board/team');
  assert.deepEqual(json, { rows: [{ place: 1, id: cat.id, name: 'Cat', color: 2, look: null, banner: DEFAULT_BANNER, xp: 300, elo: 1150, rank: rankAt(1150), games: 3, wins: 3, podiums: 3 }], me: null, of: 1 });
  assert.deepEqual((await cat.get('/api/ranked/board/team')).json.me, { place: 1, elo: 1150, rank: rankAt(1150) });
  assert.deepEqual((await cat.get('/api/ranked/board/solo')).json, { rows: [], me: null, of: 0 });
});

test('a banner is hung when it is theirs, and anything else is refused', async () => {
  const ann = site.player(5), put = (body) => ann.ask('PUT', '/api/ranked/me', { body });
  const { status, json } = await put({ banner: DEFAULT_BANNER });
  assert.deepEqual([status, json], [200, { banner: DEFAULT_BANNER, banners: [DEFAULT_BANNER] }]);
  for (const body of [{ banner: 'no-such-thing' }, { banner: '' }, { banner: null }, { banner: 5 }, { banner: [DEFAULT_BANNER] }, { banner: '__proto__' }, {}, [], '"first-flight"', 'null', undefined]) {
    const no = await put(body);
    assert.deepEqual([no.status, no.json], [400, { error: 'bad' }], JSON.stringify(body));
  }
});

test('the rules are those of every other request', async () => {
  const ann = site.player(6), ben = site.player(7), guest = site.browser();
  for (const [method, path, body] of ASKS) {
    const no = await guest.ask(method, path, { body }), other = await ben.ask(method, path, { body, headers: { 'soar-player': ann.id } });
    for (const { status, json } of [no, other]) assert.deepEqual([status, json], [401, { error: 'guest' }], `${method} ${path}`);
    const yes = await ann.ask(method, path, { body, headers: { 'soar-player': ann.id } });
    assert.deepEqual([yes.status, yes.headers['cache-control'], yes.headers['access-control-allow-origin']], [200, 'no-store', undefined], `${method} ${path}`);
  }
  const body = { banner: DEFAULT_BANNER };
  for (const origin of ['https://evil.test', 'https://evil.soar.test', 'http://soar.test', 'null', '']) assert.deepEqual((await ann.ask('PUT', '/api/ranked/me', { body, headers: { origin } })).json, { error: 'origin' }, origin);
  assert.equal((await send(site.port, 'PUT', '/api/ranked/me', { body, headers: { cookie: ann.cookie } })).status, 403, 'without an Origin');
  for (const path of ['/api/ranked', '/api/ranked/', '/api/ranked/me/x', '/api/ranked/board', '/api/ranked/board/', '/api/ranked/board/duo', '/api/ranked/board/Solo', '/api/ranked/board/solo/1', '/api/ranked/board/constructor']) {
    const { status, json } = await ann.get(path);
    assert.deepEqual([status, json], [404, { error: 'nothing' }], path);
  }
  for (const [method, path, allow] of [['DELETE', '/api/ranked/me', 'GET, PUT'], ['POST', '/api/ranked/me', 'GET, PUT'], ['PUT', '/api/ranked/board/solo', 'GET']]) {
    const { status, json, headers } = await ann.ask(method, path);
    assert.deepEqual([status, json, headers.allow], [405, { error: 'nothing' }, allow], `${method} ${path}`);
  }
  const strict = await openSite({ limits: { player: { rate: 0.5, burst: 2 } } });
  try {
    const eve = strict.player(1), asked = [];
    for (let i = 0; i < 3; i++) asked.push((await eve.get('/api/ranked/me')).status);
    assert.deepEqual(asked, [200, 200, 429]);
  } finally { strict.close(); }
});

// ---- the socket ----

const dial = (cookie, origin = SITE, { accounts } = site) => accounts.caller({ method: 'GET', headers: { ...(cookie && { cookie }), ...(origin !== null && { origin }) } });

test('a socket belongs to a player when a page of this site opened it, and to nobody otherwise', async () => {
  const ann = site.player(10), { cookie } = ann;
  assert.equal(dial(cookie).id, ann.id);
  assert.equal(dial(`a=1; ${cookie}; b=2`).id, ann.id);
  for (const wrong of [null, '', '__Host-soar=', `__Host-soar=${'A'.repeat(43)}`, `__Host-soar=${ann.token}A`, `soar=${ann.token}`, `x${cookie}`]) assert.equal(dial(wrong), null, wrong);
  for (const origin of ['https://evil.test', 'https://evil.soar.test', 'https://soar.test:8443', 'http://soar.test', 'https://SOAR.test', `${SITE}/`, 'null', '', null]) assert.equal(dial(cookie, origin), null, `from ${origin}`);

  const here = 'http://localhost:3000', lost = await openSite({ origin: null }), plain = await openSite({ origin: here });
  try {
    const { cookie: theirs } = lost.player(1), { token, id } = plain.player(1);
    for (const origin of [null, 'null', 'undefined', '', SITE]) assert.equal(dial(theirs, origin, lost), null, 'a server that does not know its own address knows nobody');
    assert.deepEqual([dial(`soar=${token}`, here, plain).id, dial(`soar=${token}`, SITE, plain), dial(`__Host-soar=${token}`, here, plain)], [id, null, null], 'while developing the cookie has its other name');
  } finally { lost.close(); plain.close(); }
});

test('it says at any time whether the session still counts, and never makes it last longer', async () => {
  const [ann, ben, cat, dan] = [11, 12, 13, 14].map((n) => site.player(n)), [a, b, c, d] = [ann, ben, cat, dan].map(({ cookie }) => dial(cookie));
  assert.deepEqual([a, b, c, d].map((caller) => caller.still()), [true, true, true, true]);
  await ann.ask('POST', '/api/signout');
  await ben.ask('DELETE', '/api/me');
  assert.deepEqual([a, b, c].map((caller) => caller.still()), [false, false, true], 'signed out, deleted, and neither');
  assert.equal(dial(`__Host-soar=${ann.token}`), null);
  try {
    site.skew = 100 * DAY;
    assert.deepEqual([c.still(), dial(cat.cookie).id], [true, cat.id]);
    assert.equal(site.store.session(cat.token).renewed, true, 'that is left to a visit of the page');
    site.skew = 181 * DAY;
    assert.deepEqual([c.still(), d.still(), dial(dan.cookie)], [true, false, null], 'and one that has run out is over');
  } finally { site.skew = 0; }
});

test('a database that fails makes everybody a guest, and nothing breaks', async () => {
  const faulty = await openSite();
  try {
    const { cookie, token } = faulty.player(1), caller = dial(cookie, SITE, faulty), { who } = faulty.store;
    faulty.store.who = () => { throw new Error(`cannot read ${token}`); };
    assert.deepEqual([caller.still(), dial(cookie, SITE, faulty)], [false, null]);
    faulty.store.who = who;
    assert.equal(caller.still(), true);
    faulty.accounts.originOf = () => { throw new Error('where am I'); };
    assert.equal(dial(cookie, SITE, faulty), null);
    assert.equal(faulty.lines.length, 3, 'one line for each');
    for (const line of faulty.lines) assert.match(line, /^api: GET failed, Error \S+ranked-api\.test\.mjs:\d+$/);
  } finally { faulty.close(); }
});

const listening = async (server) => { await new Promise((done) => { server.listen(0, '127.0.0.1', done); }); return server.address().port; };

test('the races hear who opened a real socket', async () => {
  const ann = site.player(20), server = createServer(), other = 'https://friend.test', sockets = [], seen = [];
  const { hub, close } = attachRace(server, { accounts: site.accounts, levels, origins: `${SITE},${other}`, log: () => {} }), { open } = hub;
  hub.open = (...args) => { seen.push(args[2]); return open.apply(hub, args); };
  const port = await listening(server), call = (options) => new Promise((done, fail) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${PATH}`, options);
    sockets.push(ws);
    ws.on('open', done).on('error', fail);
  });
  try {
    await call({ origin: SITE, headers: { cookie: ann.cookie } });
    await call({ origin: other, headers: { cookie: ann.cookie } });
    await call({ origin: SITE });
    await call({ headers: { cookie: ann.cookie } });
    assert.deepEqual(seen.map((account) => account?.id ?? null), [ann.id, null, null, null]);
    assert.equal(seen[0].still(), true);
    site.store.signOut(ann.token);
    assert.equal(seen[0].still(), false);
  } finally {
    for (const ws of sockets) ws.terminate();
    close();
    await new Promise((done) => { server.close(done); });
  }
});

// What a guest hears who asks for Ranked. A server without accounts has another answer than one that has them.
async function refusal(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${PATH}`), say = (type, fields) => ws.send(JSON.stringify({ type, ...fields }));
  try {
    return await new Promise((done, fail) => {
      ws.on('open', () => { say('hello', { v: VERSION, name: 'Eve', color: 0 }); say('ranked', { mode: 'solo', code: '' }); });
      ws.on('message', (data) => { const { type, code } = JSON.parse(data); if (type === 'error') done(code); });
      ws.on('error', fail);
      setTimeout(fail, 20000, new Error('no answer')).unref();
    });
  } finally { ws.terminate(); }
}

test('the race server and the dev server give the races their accounts, and run them without', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'soar-ranked-run-')), spoiled = join(dir, 'spoiled'), running = [];
  mkdirSync(spoiled);
  writeFileSync(join(spoiled, 'soar.db'), 'this is no database'.repeat(300));
  const alone = async (home) => {
    const port = await new Promise((done) => { const probe = createServer().listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => done(port)); }); });
    const child = spawn(process.execPath, ['--no-warnings', 'server/index.js'], { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: port, STATE_DIRECTORY: home, SOAR_ORIGIN: SITE } });
    running.push(() => new Promise((done) => { child.once('exit', done); child.kill(); }));
    await new Promise((done, fail) => { child.stdout.on('data', (d) => { if (String(d).includes('listening')) done(); }); child.once('exit', () => fail(new Error('it stopped'))); });
    return port;
  };
  const inside = async (file) => {
    const vite = await createVite({ root: dir, configFile: false, logLevel: 'silent', plugins: [dev({ file, keys: join(dir, 'none.json') })], server: { port: 0, host: '127.0.0.1', hmr: false }, optimizeDeps: { noDiscovery: true } });
    running.push(() => vite.close());
    await vite.listen();
    const { port } = vite.httpServer.address();
    // The races begin a moment after the server listens.
    for (let i = 0; i < 40 && !(await refusal(port).catch(() => null)); i++) await new Promise((done) => { setTimeout(done, 50); });
    return port;
  };
  try {
    const ports = await Promise.all([alone(join(dir, 'new')), alone(spoiled), inside(join(dir, 'dev.db')), inside(join(spoiled, 'soar.db'))]);
    assert.ok(existsSync(join(dir, 'dev.db')), 'nobody had to ask for /api/ first');
    assert.deepEqual(await Promise.all(ports.map(refusal)), ['account-required', 'ranked-off', 'account-required', 'ranked-off']);
  } finally {
    await Promise.all(running.map((stop) => stop()));
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});

// ---- the page ----

// The game's side of it. `answer(method, url, options)` is the server.
function page(answer) {
  const kept = new Map(), storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }, asked = [];
  const account = new Account({
    save: new Save(storage), profile: new Profile(storage), courses: [], page: {}, storage, clock: { now: () => 0, set: () => 0, clear() {} },
    fetch: async (url, { method, headers, body }) => {
      asked.push([method, url, headers['soar-player'], body]);
      const { status, json, headers: said = {} } = await answer(method, url, { headers, body });
      return { status, headers: { get: (name) => said[name] ?? null }, json: async () => json };
    },
  });
  return { account, asked, rest: () => asked.splice(0) };
}

test('the page reads the ladders and its own standing, and hangs a banner', async () => {
  const ann = site.player(30, { name: 'Ann', color: 1, look: {}, settings: {} }), { account, rest } = page((method, url, options) => ann.ask(method, url, options));
  race(site.store, [ann.id]);
  await account.start();
  rest();
  assert.deepEqual(await account.ranked(), (await ann.get('/api/ranked/me')).json);
  assert.deepEqual(await account.ladder('team'), (await ann.get('/api/ranked/board/team')).json);
  assert.deepEqual([await account.wear(DEFAULT_BANNER), await account.wear('no-such-thing')], [true, false]);
  assert.deepEqual(rest(), [
    ['GET', '/api/ranked/me', ann.id, undefined], ['GET', '/api/ranked/board/team', ann.id, undefined],
    ['PUT', '/api/ranked/me', ann.id, `{"banner":"${DEFAULT_BANNER}"}`], ['PUT', '/api/ranked/me', ann.id, '{"banner":"no-such-thing"}'],
  ]);
  assert.equal(await account.ladder('duo'), null);
  assert.equal(account.state, 'in');
});

test('a guest gets nothing and asks for nothing, and a lost line is noticed', async () => {
  const guest = page(() => ({ status: 200, json: { signIn: true, player: null } }));
  await guest.account.start();
  guest.rest();
  const all = ({ account }) => Promise.all([account.ladder('solo'), account.ranked(), account.wear(DEFAULT_BANNER)]);
  assert.deepEqual([await all(guest), guest.asked], [[null, null, false], []]);

  let ranked = { status: 200, json: {} };
  const player = { id: 'p1', name: 'Ann', color: 1, look: {}, settings: {}, runs: {} }, ann = page((method, url) => (url.startsWith('/api/ranked/') ? ranked : { status: 200, json: { signIn: true, player } }));
  await ann.account.start();
  assert.deepEqual([await all(ann), ann.account.state], [[{}, {}, true], 'in']);
  ranked = { status: 404, json: { error: 'nothing' } };
  assert.deepEqual([await all(ann), ann.account.state], [[null, null, false], 'in'], 'a server from before Ranked');
  ranked = Promise.reject(new TypeError('Failed to fetch'));
  ranked.catch(() => {});
  assert.deepEqual([await all(ann), ann.account.state], [[null, null, false], 'lost']);
});
