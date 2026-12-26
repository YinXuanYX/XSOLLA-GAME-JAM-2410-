// The accounts server on a real port with a real database, a Google that speaks HTTP, and browsers with a cookie jar.
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Accounts } from '../server/accounts.js';
import { Google } from '../server/google.js';
import { Store } from '../server/store.js';

export const SITE = 'https://soar.test';
const KEYS = { id: 'soar.apps.example', secret: 'very-secret-key' };
const listen = async (server) => { await new Promise((done) => server.listen(0, '127.0.0.1', done)); return server.address().port; };

// Sends one request and returns the whole answer. `body` may be a value, which goes as JSON, or raw text or bytes.
export function send(port, method, path, { headers = {}, body } = {}) {
  const raw = body === undefined || typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  return new Promise((done, fail) => {
    const req = request({ host: '127.0.0.1', port, method, path, headers: { ...(raw !== undefined && { 'content-type': 'application/json', 'content-length': Buffer.byteLength(raw) }), ...headers } }, async (res) => {
      const parts = [];
      try { for await (const part of res) parts.push(part); } catch (error) { return fail(error); }
      const text = Buffer.concat(parts).toString();
      let json = null;
      try { json = JSON.parse(text); } catch { /* no body */ }
      done({ status: res.statusCode, headers: res.headers, text, json, to: res.headers.location, cookies: res.headers['set-cookie'] ?? [] });
    });
    req.on('error', fail);
    req.end(raw);
  });
}

// Google as far as signing in goes. `who` is the account that is picked. `claims` and `fault` change the next answers.
async function openGoogle() {
  const google = { who: '1001', claims: {}, fault: null, asked: [], traded: [] }, codes = new Map();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://google'), reply = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
    if (url.pathname === '/page') {
      const asked = Object.fromEntries(url.searchParams), code = randomBytes(12).toString('hex');
      google.asked.push(asked);
      codes.set(code, { ...asked, sub: google.who });
      res.writeHead(302, { location: `${asked.redirect_uri}?${new URLSearchParams({ state: asked.state, code, scope: 'openid', authuser: '0' })}` });
      return res.end();
    }
    let body = '';
    for await (const part of req) body += part;
    const said = Object.fromEntries(new URLSearchParams(body)), asked = codes.get(said.code);
    google.traded.push(said);
    if (google.fault === 'silent') return;
    if (google.fault === 'down') return reply(503, 'try later');
    if (google.fault === 'garbage') return reply(200, '<html>hello</html>');
    if (google.fault === 'empty') return reply(200, {});
    if (google.fault === 'cut') return res.destroy();
    if (google.fault === 'elsewhere') { res.writeHead(307, { location: `http://127.0.0.1:${google.port}/token` }); google.fault = null; return res.end(); }
    codes.delete(said.code);
    if (!asked || said.client_id !== KEYS.id || said.client_secret !== KEYS.secret || said.redirect_uri !== asked.redirect_uri || said.grant_type !== 'authorization_code'
      || createHash('sha256').update(said.code_verifier).digest('base64url') !== asked.code_challenge) return reply(400, { error: 'invalid_grant' });
    const claims = { iss: 'https://accounts.google.com', aud: KEYS.id, azp: KEYS.id, sub: asked.sub, nonce: asked.nonce, iat: Date.now() / 1000, exp: Date.now() / 1000 + 3600, ...google.claims };
    const pack = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    reply(200, { access_token: 'unused', token_type: 'Bearer', id_token: `${pack({ alg: 'RS256' })}.${pack(claims)}.c2lnbmF0dXJl` });
  });
  google.port = await listen(server);
  google.close = () => { server.closeAllConnections(); server.close(); };
  return google;
}

export async function openSite({ limits, origin = SITE, keys = KEYS, patience = 1500, endless, ...rest } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'soar-')), google = await openGoogle(), lines = [];
  const site = { dir, file: join(dir, 'soar.db'), google, lines, endless, skew: 0 };
  const now = () => Date.now() + site.skew;
  site.store = new Store(site.file, { now, endless });
  site.accounts = new Accounts({
    store: site.store, origin, limits, log: (line) => lines.push(line),
    google: keys && new Google(keys, { page: `http://127.0.0.1:${google.port}/page`, token: `http://127.0.0.1:${google.port}/token`, patience }), ...rest,
  });
  const server = createServer((req, res) => { if (!site.accounts.handle(req, res)) { res.writeHead(404); res.end('not for the accounts'); } });
  site.port = await listen(server);
  site.browser = (address) => new Browser(site, address);
  // A player who is signed in, without the walk through Google.
  site.player = (number, facts) => {
    const browser = site.browser(), token = site.store.signIn(String(number)), { id } = site.store.session(token);
    if (facts) site.store.keep(id, facts);
    browser.jar.set('__Host-soar', token);
    return Object.assign(browser, { id, token });
  };
  site.close = () => {
    google.close();
    server.closeAllConnections();
    server.close();
    site.accounts.close();
    clear(40);
  };
  // The first backup may still be writing, and Windows keeps a folder with an open file in it.
  const clear = (tries) => {
    try { rmSync(dir, { recursive: true, force: true }); } catch (error) {
      if (!tries) throw error;
      setTimeout(clear, 50, tries - 1);
    }
  };
  return site;
}

// Keeps cookies as a browser does for this site and follows redirects between the site and Google.
class Browser {
  jar = new Map();

  constructor(site, address) { Object.assign(this, { site, address }); }

  get cookie() { return [...this.jar].map(([name, value]) => `${name}=${value}`).join('; '); }

  async ask(method, path, { headers, ...rest } = {}) {
    const answer = await send(this.site.port, method, path, {
      ...rest, headers: { ...(this.jar.size && { cookie: this.cookie }), ...(method !== 'GET' && { origin: SITE }), ...(this.address && { 'x-forwarded-for': this.address }), ...headers },
    });
    for (const line of answer.cookies) {
      const [pair, ...flags] = line.split('; '), [name, value] = pair.split('=');
      if (flags.includes('Max-Age=0')) this.jar.delete(name); else this.jar.set(name, value);
    }
    return answer;
  }

  get(path, more) { return this.ask('GET', path, more); }
  put(body, more) { return this.ask('PUT', '/api/me', { body, ...more }); }
  me() { return this.get('/api/me').then(({ json }) => json); }

  // As far as Google's page and back to the address of the callback, which is returned and not yet opened.
  async toGoogle(to = 'popup') {
    const { to: page } = await this.get(`/api/auth/google?to=${encodeURIComponent(to)}`), url = new URL(page);
    const { to: back } = await send(Number(url.port), 'GET', url.pathname + url.search);
    return back.slice(SITE.length);
  }

  async signIn(to) { return this.get(await this.toGoogle(to)); }
}
