import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { DEFAULT_BANNER } from '../src/net/banners.js';
import { WELCOME } from '../src/net/shop.js';
import { SITE, openSite, send } from './accounts-kit.mjs';

let site;
const LOTS = { rate: 1e4, burst: 1e4 };
before(async () => { site = await openSite({ limits: { calls: LOTS, doors: LOTS }, patience: 400 }); });
after(() => site.close());
afterEach(() => { Object.assign(site.google, { who: '1001', claims: {}, fault: null }); });

const count = () => site.google.traded.length;
const changed = (address, change) => { const url = new URL(address, SITE); change(url.searchParams); return url.pathname + url.search; };

test('signing in with Google, from the button to the player', async () => {
  const ann = site.browser();
  assert.deepEqual(await ann.me(), { signIn: true, player: null });

  const ask = await ann.get('/api/auth/google?to=popup'), asked = new URL(ask.to).searchParams;
  assert.equal(ask.status, 302);
  assert.equal(asked.get('scope'), 'openid');
  assert.equal(asked.get('response_type'), 'code');
  assert.equal(asked.get('redirect_uri'), `${SITE}/api/auth/google/callback`);
  assert.equal(asked.get('code_challenge_method'), 'S256');
  assert.match(ask.cookies[0], /^__Host-soar-signin=[^;]+; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax; Secure$/);
  assert.ok(!ask.to.includes(ann.jar.get('__Host-soar-signin').split('.')[2]), 'the verifier stays here');

  const done = await ann.signIn('popup');
  assert.deepEqual([done.status, done.to], [302, '/signed-in.html']);
  assert.match(done.cookies.find((c) => c.startsWith('__Host-soar=')), /^__Host-soar=[\w-]{43}; Path=\/; Max-Age=15552000; HttpOnly; SameSite=Lax; Secure$/);
  assert.ok(!ann.jar.has('__Host-soar-signin'), 'what the sign-in needed is gone');

  const { player } = await ann.me();
  assert.match(player.id, /^[\w-]{12}$/);
  assert.deepEqual(player, { id: player.id, name: null, color: null, look: null, settings: null, purse: { coins: WELCOME, owned: [], banner: DEFAULT_BANNER, daily: true, now: player.purse.now }, runs: {} });

  const phone = site.browser();
  assert.equal((await phone.signIn('board-3')).to, '/?open=board-3');
  assert.equal((await phone.me()).player.id, player.id, 'the same account on another device');
  site.google.who = '1002';
  const ben = site.browser();
  await ben.signIn();
  assert.notEqual((await ben.me()).player.id, player.id);
});

test('an answer from Google with another state, none, or one that was used gets nobody in', async () => {
  for (const [what, change] of [['wrong', (q) => q.set('state', 'x'.repeat(43))], ['missing', (q) => q.delete('state')], ['empty', (q) => q.set('state', '')]]) {
    const ann = site.browser(), before = count(), back = await ann.toGoogle('board-3');
    assert.equal((await ann.get(changed(back, change))).to, '/?open=board-3&signin=no', what);
    assert.equal(count(), before, 'Google is not even asked');
    assert.equal((await ann.me()).player, null);
    assert.equal((await ann.get(back)).to, '/?open=board-3', 'and the real answer still works');
  }

  const ann = site.browser(), back = await ann.toGoogle(), cookie = ann.cookie;
  assert.equal((await ann.get(back)).to, '/signed-in.html');
  assert.equal((await ann.get(back)).to, '/?open=profile&signin=no', 'the second time the cookie is gone');
  const thief = site.browser();
  assert.equal((await thief.get(back)).to, '/?open=profile&signin=no', 'without the cookie');
  const again = await thief.get(back, { headers: { cookie } });
  assert.equal(again.to, '/signed-in.html?no', 'even with the old cookie, the code was used');
  assert.equal(thief.jar.has('__Host-soar'), false);
});

test('nobody can be signed in to the account of someone else', async () => {
  // The attacker goes as far as the callback and gives the victim that address.
  const attacker = site.browser(), victim = site.browser(), trap = await attacker.toGoogle();
  assert.match((await victim.get(trap)).to, /signin=no$/);
  await victim.toGoogle();
  assert.equal((await victim.get(trap)).to, '/signed-in.html?no', 'also while the victim is signing in');
  assert.equal((await victim.me()).player, null);
});

test('a token with anything wrong in it gets nobody in', async () => {
  const wrong = {
    'wrong nonce': [{ nonce: 'other' }, { nonce: undefined }, { nonce: '' }, { nonce: ['x'] }],
    'wrong aud': [{ aud: 'someone-else' }, { aud: undefined }, { aud: ['soar.apps.example', 'someone-else'] }, { azp: 'someone-else' }],
    'wrong iss': [{ iss: 'https://accounts.google.com.evil.test' }, { iss: 'https://evil.test' }, { iss: undefined }],
    expired: [{ exp: Date.now() / 1000 - 1 }, { exp: undefined }, { exp: '9999999999' }],
    'no sub': [{ sub: undefined }, { sub: '' }, { sub: 1001 }, { sub: 'a b' }, { sub: { toString: '1001' } }],
  };
  for (const [why, all] of Object.entries(wrong)) for (const claims of all) {
    const ann = site.browser();
    site.google.claims = claims;
    const { to, cookies } = await ann.signIn('profile');
    assert.equal(to, '/?open=profile&signin=no', JSON.stringify(claims));
    assert.ok(!cookies.some((c) => c.startsWith('__Host-soar=')));
    assert.equal(site.lines.at(-1), `api: a sign-in failed, ${why}`);
    assert.equal((await ann.me()).player, null);
  }
});

test('a Google that is slow, broken or gone sends the player back to the game', async () => {
  for (const [fault, why] of [['silent', 'no answer in time'], ['down', 'status 503'], ['garbage', 'no usable answer'], ['empty', 'no readable token'], ['cut', 'no usable answer'], ['elsewhere', 'no usable answer']]) {
    site.google.fault = fault;
    const ann = site.browser(), start = performance.now();
    assert.equal((await ann.signIn('popup')).to, '/signed-in.html?no', fault);
    assert.ok(performance.now() - start < 2000);
    assert.equal(site.lines.at(-1), `api: a sign-in failed, ${why}`);
    site.google.fault = null;
    assert.equal((await ann.signIn('popup')).to, '/signed-in.html', 'and the next try works');
  }
});

test('a player who changes their mind is back where they were', async () => {
  const ann = site.browser(), back = await ann.toGoogle('board-2'), before = count();
  const no = await ann.get(changed(back, (q) => { q.delete('code'); q.set('error', 'access_denied'); }));
  assert.equal(no.to, '/?open=board-2&signin=no');
  assert.equal(count(), before);
  assert.equal(ann.jar.size, 0);
});

test('`to` never leads away from the game', async () => {
  const elsewhere = ['https://evil.test', '//evil.test', '/\\evil.test', 'javascript:alert(1)', 'profile&open=x', 'profile#x', 'a/../b', 'Board-3', 'board-', 'board-3\r\nset-cookie: a=b', '../signed-in.html', '', 'x'.repeat(5000), '__proto__', 'constructor.'];
  for (const to of elsewhere) assert.equal((await site.browser().signIn(to)).to, '/?open=profile', JSON.stringify(to).slice(0, 60));
  const ann = site.browser(), back = await ann.toGoogle('profile');
  ann.jar.set('__Host-soar-signin', ann.jar.get('__Host-soar-signin').replace(/profile$/, 'x'.repeat(40)));
  assert.equal((await ann.get(back)).to, '/?open=profile', 'nor when the cookie was edited');
});

test('the address of the site never comes from the request', async () => {
  const headers = { host: 'evil.test', 'x-forwarded-host': 'evil.test', 'x-forwarded-proto': 'http', forwarded: 'host=evil.test' };
  const { to } = await site.browser().get('/api/auth/google', { headers });
  assert.equal(new URL(to).searchParams.get('redirect_uri'), `${SITE}/api/auth/google/callback`);
  const ann = site.player(1);
  assert.equal((await ann.put({ color: 2 }, { headers: { ...headers, origin: 'https://evil.test' } })).status, 403);
});

test('signing in again ends the old session of that browser', async () => {
  const ann = site.browser();
  await ann.signIn();
  const old = ann.cookie;
  await ann.signIn();
  assert.notEqual(ann.cookie, old);
  assert.equal((await site.browser().get('/api/me', { headers: { cookie: old } })).json.player, null);
  assert.ok((await ann.me()).player);
});

test('signing out ends this session on the server and no other', async () => {
  const pc = site.browser(), phone = site.browser();
  await pc.signIn();
  await phone.signIn();
  const old = pc.cookie, out = await pc.ask('POST', '/api/signout');
  assert.deepEqual([out.status, out.text], [204, '']);
  assert.equal(pc.jar.size, 0);
  assert.equal((await site.browser().get('/api/me', { headers: { cookie: old } })).json.player, null, 'the old cookie is worth nothing');
  assert.ok((await phone.me()).player);
  assert.equal((await pc.ask('POST', '/api/signout')).status, 401);
});

test('a session ends 180 days after the last visit', async () => {
  const day = 86400000, ann = site.browser(), away = site.browser();
  await ann.signIn();
  await away.signIn();
  try {
    assert.equal((await ann.get('/api/me')).cookies.length, 0, 'nothing to renew yet');
    site.skew = 100 * day;
    assert.match((await ann.get('/api/me')).cookies[0], /^__Host-soar=[\w-]{43}; Path=\/; Max-Age=15552000;/);
    site.skew = 181 * day;
    assert.ok((await ann.me()).player, 'was here on day 100');
    assert.equal((await away.me()).player, null);
    assert.equal((await away.get('/api/board/1')).status, 401);
    assert.ok(site.store.sweep() >= 1);
    assert.equal(site.store.sweep(), 0, 'and it is out of the database');
    assert.ok((await ann.me()).player);
  } finally { site.skew = 0; }
});

test('a made-up cookie, or one of another shape, is a guest', async () => {
  const ann = site.player(7);
  for (const token of ['', 'x', 'A'.repeat(43), ann.token.slice(0, 42), `${ann.token}A`, ann.token.toLowerCase(), ann.id, "' OR 1=1 --", '%00', '../../etc', '\u00e9'.repeat(43)]) {
    const headers = { cookie: Buffer.from(`__Host-soar=${token}`).toString('latin1') };
    assert.equal((await site.browser().get('/api/me', { headers })).json.player, null, token);
    assert.equal((await site.browser().get('/api/board/1', { headers })).status, 401);
  }
  // Without the prefix any subdomain, or anyone on plain http, could have set it.
  assert.equal((await site.browser().get('/api/me', { headers: { cookie: `soar=${ann.token}` } })).json.player, null);
  assert.equal((await site.browser().get('/api/me', { headers: { cookie: `a=1; __Host-soar=${ann.token}; b=2` } })).json.player.id, ann.id);
});

test('without Google keys nobody is asked to sign in, and without an address nothing works but asking', async () => {
  const plain = await openSite({ keys: null }), lost = await openSite({ origin: null });
  try {
    const ann = plain.player(1);
    assert.deepEqual(await plain.browser().me(), { signIn: false, player: null });
    assert.equal((await plain.browser().get('/api/auth/google?to=popup')).to, '/signed-in.html?no');
    assert.equal((await ann.me()).player.id, ann.id, 'who is in stays in');

    assert.deepEqual(await lost.player(1).me(), { signIn: false, player: null });
    assert.equal((await lost.browser().get('/api/auth/google')).to, '/?open=profile&signin=no');
    for (const origin of [SITE, 'null', 'undefined', '']) assert.equal((await lost.player(1).put({ color: 1 }, { headers: { origin } })).status, 403);
  } finally { plain.close(); lost.close(); }
});

test('neither the log nor an answer holds a key, a token or a Google number', async () => {
  const { google } = site, said = JSON.stringify(site.lines);
  assert.ok(site.lines.length > 10);
  for (const secret of ['very-secret-key', '1001', '1002', ...google.traded.flatMap((t) => [t.code, t.code_verifier]).filter(Boolean)]) assert.ok(!said.includes(secret));
  const ann = site.browser();
  await ann.signIn();
  const { text } = await ann.get('/api/me');
  assert.ok(!text.includes('1001') && !text.includes(ann.jar.get('__Host-soar')));
  const page = await send(site.port, 'GET', '/api/auth/google');
  assert.ok(!page.to.includes('very-secret-key'));
});
