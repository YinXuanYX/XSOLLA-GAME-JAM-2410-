// The accounts where they really run: in the race server as its own process, and inside the dev server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as reserve } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer as createVite } from 'vite';
import race from '../server/vite.js';
import { send } from './accounts-kit.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SECRET = 'not-a-real-secret-1234';
const dir = mkdtempSync(join(tmpdir(), 'soar-run-')), running = [];
// Windows holds on to the files of a server until it is really gone, which takes a busy computer a while.
after(async () => {
  await Promise.all(running.map((child) => child.exitCode ?? child.signalCode ?? new Promise((gone) => { child.once('exit', gone); child.kill(); })));
  rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
});
const freePort = () => new Promise((done) => { const server = reserve().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)); }); });

async function start(name, { flags = [], env = {}, keys } = {}) {
  const port = await freePort(), home = join(dir, name), lines = [];
  mkdirSync(home);
  if (keys) writeFileSync(join(home, 'google'), keys);
  const child = spawn(process.execPath, ['--no-warnings', ...flags, 'server/index.js'], { cwd: ROOT, env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: port, STATE_DIRECTORY: home, CREDENTIALS_DIRECTORY: home, ...(env.SOAR_ORIGIN === undefined && { SOAR_ORIGIN: `http://127.0.0.1:${port}` }), ...env } });
  running.push(child);
  child.stderr.on('data', (d) => lines.push(String(d)));
  await new Promise((done, fail) => {
    child.stdout.on('data', (d) => { lines.push(String(d)); if (lines.join('').includes('listening')) done(); });
    child.once('exit', () => fail(new Error(`${name} stopped: ${lines.join('')}`)));
  });
  return { port, home, child, get log() { return lines.join(''); } };
}
const healthy = async ({ port }) => assert.equal((await send(port, 'GET', '/race/health')).json.ok, true);

test('the race server with keys sends players to Google, and nobody can say who they are', async () => {
  const site = await start('keys', { keys: JSON.stringify({ web: { client_id: 'abc.apps.example', client_secret: SECRET, project_id: 'x' } }) }), { port } = site;
  await healthy(site);
  assert.deepEqual((await send(port, 'GET', '/api/me')).json, { signIn: true, player: null });
  for (const more of ['', '&as=ann', '&as=dev&pretend=1']) {
    const { to } = await send(port, 'GET', `/api/auth/google?to=popup${more}`), page = new URL(to);
    assert.equal(page.origin + page.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
    assert.equal(page.searchParams.get('client_id'), 'abc.apps.example');
    assert.equal(page.searchParams.get('scope'), 'openid');
    assert.ok(!to.includes('ann'));
  }
  assert.ok(existsSync(join(site.home, 'soar.db')));
  assert.ok(!site.log.includes(SECRET));
});

test('without keys, with broken ones or without an address, sign-in is off and the races run', async () => {
  const sites = await Promise.all([start('bare'), start('broken', { keys: 'none' }), start('nowhere', { env: { SOAR_ORIGIN: '' }, keys: `{"web":{"client_id":"a","client_secret":"${SECRET}"}}` }), start('plain', { env: { SOAR_ORIGIN: 'http://soar.example' }, keys: `{"web":{"client_id":"a","client_secret":"${SECRET}"}}` })]);
  for (const site of sites) {
    await healthy(site);
    assert.deepEqual((await send(site.port, 'GET', '/api/me')).json, { signIn: false, player: null });
    assert.equal((await send(site.port, 'GET', '/api/auth/google?to=popup&as=ann')).to, '/signed-in.html?no');
    assert.match(site.log, /sign-in is off/);
    site.child.kill();
  }
});

test('without node:sqlite, or with a database that cannot be read, the races run without accounts', async () => {
  const old = await start('old', { flags: ['--no-experimental-sqlite'] });
  await healthy(old);
  assert.equal((await send(old.port, 'GET', '/api/me')).status, 404);
  assert.equal(old.log.match(/^api:.*$/gm).length, 1);
  assert.match(old.log, /^api: no accounts, they need Node 22\.13 or newer$/m);
  old.child.kill();

  mkdirSync(join(dir, 'spoiled-state'));
  writeFileSync(join(dir, 'spoiled-state', 'soar.db'), 'this is no database'.repeat(300));
  const spoiled = await start('spoiled', { env: { STATE_DIRECTORY: join(dir, 'spoiled-state') } });
  await healthy(spoiled);
  assert.match(spoiled.log, /^api: no accounts, /m);
  assert.match(readFileSync(join(dir, 'spoiled-state', 'soar.db'), 'utf8'), /^this is no database/, 'and the file is as it was');
});

test('the stand-in for Google is out of reach of the race server', () => {
  const seen = new Set(), files = [resolve(ROOT, 'server/index.js')];
  for (const file of files) {
    if (seen.has(file)) continue;
    seen.add(file);
    const text = readFileSync(file, 'utf8');
    for (const [, path] of text.matchAll(/(?:from|import|new URL)\s*\(?\s*['"`](\.[^'"`]+)['"`]/g)) if (path.endsWith('.js')) files.push(resolve(file, '..', path));
  }
  assert.ok(['accounts.js', 'store.js', 'google.js', 'referee.js'].every((name) => seen.has(resolve(ROOT, 'server', name))), 'the search finds what is in use');
  assert.ok(![...seen].some((file) => /pretend/i.test(file)));
  const names = readdirSync(join(ROOT, 'server')).filter((name) => name.endsWith('.js') && name !== 'pretend.js' && /pretend\.js/.test(readFileSync(join(ROOT, 'server', name), 'utf8').replace(/^\s*\/\/.*$/gm, '')));
  assert.deepEqual(names, ['vite.js'], 'only the dev server names it');
});

test('the dev server lets anyone in as whoever they name, and keeps its secrets', async () => {
  // A project of its own, with secrets where the real one has them.
  const home = join(dir, 'project');
  for (const [path, text] of [['package.json', '{"name":"soar"}'], ['server/google.json', SECRET], ['.data/soar.db', SECRET]]) {
    mkdirSync(join(home, path, '..'), { recursive: true });
    writeFileSync(join(home, path), text);
  }
  const vite = await createVite({ root: home, configFile: false, logLevel: 'silent', plugins: [race({ file: join(dir, 'dev.db'), keys: join(dir, 'nothing.json') })], server: { port: await freePort(), host: '127.0.0.1', strictPort: true, hmr: false }, optimizeDeps: { noDiscovery: true } });
  await vite.listen();
  try {
    const { port } = vite.config.server, here = `http://127.0.0.1:${port}`, get = (path, headers) => send(port, 'GET', path, { headers });
    const signIn = async (as) => {
      const ask = await get(`/api/auth/google?to=profile${as ? `&as=${as}` : ''}`), back = new URL(ask.to);
      assert.equal(back.origin, here);
      const done = await get(back.pathname + back.search, { cookie: ask.cookies[0].split(';')[0] });
      assert.equal(done.to, '/?open=profile');
      const cookie = done.cookies.find((c) => c.startsWith('soar='));
      assert.match(cookie, /^soar=[\w-]{43}; Path=\/; Max-Age=\d+; HttpOnly; SameSite=Lax$/);
      return cookie.split(';')[0];
    };
    const [ann, dev, again] = [await signIn('ann'), await signIn(), await signIn('ann')], who = async (cookie) => (await get('/api/me', { cookie })).json.player.id;
    assert.equal(await who(ann), await who(again));
    assert.notEqual(await who(ann), await who(dev));
    assert.equal((await send(port, 'PUT', '/api/me', { headers: { cookie: ann, origin: here }, body: { name: 'Ann' } })).json.name, 'Ann');
    const other = await send(port, 'PUT', '/api/me', { headers: { cookie: ann, origin: 'http://localhost:9999' }, body: { name: 'Eve' } });
    assert.deepEqual([other.status, other.headers['access-control-allow-origin']], [403, undefined]);
    // The callback checks here too.
    assert.equal((await get('/api/auth/google/callback?state=x&code=eyJzdWIiOiJ4In0')).to, '/?open=profile&signin=no');

    const root = home.replaceAll('\\', '/'), ways = ['', '?raw', '?import', '?import&raw', '?raw??', '?url', '?import&raw??', '?inline', '?.svg?raw', '?t=1&raw'];
    for (const path of ['server/google.json', '.data/soar.db', 'server/GOOGLE.json', 'server//google.json', 'server/google.json/', 'server%2fgoogle.json', '.DATA/soar.db']) for (const way of ways) for (const start of ['/', `/@fs/${root}/`, '/src/../']) {
      const { text, status } = await get(start + path + way);
      assert.ok(!text.includes(SECRET), `${start}${path}${way} gave it away with ${status}`);
    }
    assert.match((await get('/package.json')).text, /"name":"soar"/, 'the test asks in the right way');
  } finally { await vite.close(); }
});
