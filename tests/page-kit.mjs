// Pages without a browser: the game's own race code (RaceMode and Link) in front of the real server of ranked-kit.mjs.
// Only the sockets and the screens are stand-ins, and both clocks are turned by hand.
import { Readable } from 'node:stream';
import { mock } from 'node:test';
import { Accounts } from '../server/accounts.js';
import { Friends } from '../src/game/friends.js';
import { Wallet } from '../src/game/wallet.js';
import { PATH, VERSION } from '../src/net/protocol.js';
import { RaceMode } from '../src/race/RaceMode.js';
import { Lines } from '../src/ui/race/logic.js';
import { openPage } from './page-account.mjs';
import { realStore, service } from './ranked-kit.mjs';

const SITE = 'http://soar.test';
const nothing = () => {};
const never = new Promise(nothing);
const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

// What the race screens do with the chat, see RaceUI: another place starts with an empty one.
function screens(page) {
  const lines = new Lines();
  let at = null;
  const go = (screen, code = null) => {
    page.screen = screen;
    if (code === at) return;
    at = code;
    lines.reset();
    page.chat.length = 0;
  };
  return {
    home: ({ error }) => { go('home'); page.error = error; },
    gate: () => go('gate'),
    party: (party) => { go('party', party?.code); page.party = party; },
    room: (room) => { go(room.phase, room.code); page.room = room; },
    close: () => go('title'),
    say(list, old) {
      const { fresh, quiet } = lines.take(list, old);
      page.chat.push(...fresh.map((line) => `${line.name}: ${line.text}`));
      return !quiet && fresh.some((line) => line.id !== page.race.id);
    },
    hush: (text) => page.hushed.push(text),
    paid: (pay) => page.paid.push([page.screen, pay]),
    emote: (id, index) => page.emotes.push(index),
    link: nothing,
  };
}

// With `accounts: true` the pages have the real owners of an account and its friends as well. What those ask for goes through
// the real API to the real store, which takes a moment, so whoever tests that waits with `rest` and `when`.
export function browser({ accounts = false, ...options } = {}) {
  let s = null;
  const store = accounts ? Object.assign(realStore(() => s?.now ?? 5e6), { copy: async () => null }) : options.store;
  s = service({ ...options, store });
  const pages = new Map(), wires = [], api = accounts ? new Accounts({ store, origin: SITE, google: {}, checker: { close: nothing }, log: (line) => s.log.push(line) }) : null;
  if (api) api.social = s.hub.social;
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });

  // ---- accounts ----

  // Who the server takes a page for. Without the real accounts it is whoever the page says.
  const badge = (page) => ({ origin: SITE, cookie: page.token ? `soar=${page.token}` : '' });
  const who = (page) => (api ? api.caller({ headers: badge(page) }) : page.account && { id: page.account, still: () => page.session && s.store.all.has(page.account) });

  // One request, straight into the API.
  const ask = (page, method, url, { headers, body } = {}) => new Promise((done) => {
    const raw = body === undefined ? [] : [Buffer.from(body)], long = raw.length && { 'content-length': String(raw[0].length) }, answer = { status: 0, headers: {} };
    page.asked.push(`${method} ${url}`);
    if (page.offline) return done({ ...answer, json: null });
    api.handle(Object.assign(Readable.from(raw), { method, url, complete: true, socket: { remoteAddress: page.address }, headers: { ...badge(page), ...headers, ...long } }), {
      writeHead: (status, said) => Object.assign(answer, { status, headers: said }),
      // A session that has ended takes its cookie with it.
      end: (text) => { if (answer.headers['set-cookie']?.some((cookie) => cookie.startsWith('soar=;'))) page.token = null; done({ ...answer, json: text ? JSON.parse(text) : null }); },
      destroy: () => done({ status: 0, headers: {}, json: null }),
    });
  });

  function owners(page) {
    const { account, profile } = openPage({ ask: (...asked) => ask(page, ...asked) }, { storage: page.storage, site: { get skew() { return s.now - Date.now(); } } });
    const friends = new Friends({ account, url: () => `ws://${page.location.host}${PATH}?social=${VERSION}` });
    friends.listen((what, news) => { if (what === 'news') page.news.push(news); });
    account.page.location.assign = (to) => { page.went = to; };
    page.wallet = account.wallet;
    return { account, profile, friends };
  }

  // Every tab has an address and a storage of its own. The address also tells whose socket it is.
  const within = (page, run) => {
    define('location', page.location);
    define('sessionStorage', page.storage);
    define('history', { replaceState: (state, title, url) => { page.location.href = String(url); } });
    return run();
  };
  // The one to the race, or with `social` the one for news of friends.
  define('WebSocket', class {
    constructor(url) {
      const { host, searchParams } = new URL(url), social = Number(searchParams.get('social')) || null;
      Object.assign(this, { page: pages.get(host), social, bufferedAmount: 0, up: [['open']], down: [], live: true });
      this.page[social ? 'line' : 'wire'] = this;
      wires.push(this);
    }
    get readyState() { return this.live ? 1 : 2; }
    send(data) { if (this.live) this.up.push(['say', data]); }
    close(code) { if (this.live) this.up.push(['close', code]); this.live = false; }
  });

  // Carries one thing over one wire. Returns false when there is nothing on it.
  function step(wire) {
    const { page, up, down, social } = wire, desk = social ? s.hub.social : s.hub;
    if (up.length) {
      const [what, data] = up.shift();
      if (what === 'open') {
        const socket = { bufferedAmount: 0, send: (text) => down.push(text), close: (code) => { if (social) down.push({ code }); }, kill: nothing };
        wire.client = desk.open(socket, page.address, who(page), social);
        if (!social) within(page, () => wire.onopen());
      } else if (wire.client) { if (what === 'say') desk.receive(wire.client, data, typeof data !== 'string'); else desk.close(wire.client, data === 1000); }
      return true;
    }
    // Whatever the server says to a page that is held stays on the way.
    if (!wire.live || page.held || !down.length) return false;
    const data = down.shift();
    if (typeof data === 'string') within(page, () => wire.onmessage({ data }));
    else if (social && data.code) hangUp(wire, data.code);
    return true;
  }
  // The end of a line for news, by the server or in a tunnel.
  function hangUp(wire, code) {
    wire.live = false;
    if (wire.client) s.hub.social.close(wire.client);
    within(wire.page, () => wire.onclose({ code }));
  }

  const kit = {
    ...s,
    flush() { while (wires.some(step)); return kit; },
    pass(ms) { for (let left = ms; left > 0; left -= 250) { s.pass(250); mock.timers.tick(250); kit.flush(); } return kit; },
    until(what, check, ms = 400000) {
      for (let spent = 0; !check(); spent += 250) { if (spent > ms) throw new Error(`${what}: never`); kit.pass(250); }
      return kit;
    },
    // The same two where something is asked for over HTTP on the way.
    async rest(ms = 500) {
      const settle = async () => { for (let i = 0; i < 8; i++) { await new Promise(setImmediate); kit.flush(); } };
      await settle();
      for (let left = ms; left > 0; left -= 250) { kit.pass(250); await settle(); }
      return kit;
    },
    async when(what, check, ms = 60000) {
      for (let spent = 0; !check(); spent += 250) { if (spent > ms) throw new Error(`${what}: never`); await kit.rest(250); }
      return kit;
    },
    // A tab. `account` null is a guest.
    page(name, { account = null, color = 0 } = {}) {
      if (account && !s.store.all.has(account)) s.store.add(account, { name, color });
      const kept = new Map(), host = `${name.toLowerCase()}.soar.test`;
      const page = {
        name, account, address: `1.1.1.${pages.size + 1}`, session: true, held: false, screen: null, chat: [], hushed: [], paid: [], emotes: [], sounds: [], party: null, room: null, error: null,
        token: null, offline: false, asked: [], news: [],
        location: { href: `http://${host}/`, protocol: 'http:', host, search: '' },
        storage: { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) },
      };
      pages.set(host, page);
      page.wallet = new Wallet({ storage: page.storage, now: () => s.now, endless: false });
      if (account) page.wallet.take(account, s.store.purse?.(account) ?? { coins: s.store.all.get(account).coins, owned: [], daily: true });
      const load = () => {
        const real = api && owners(page), game = {
          ui: { input: 'mouse', race: screens(page) }, state: {}, avatar: { setTeam: nothing, closeUp: nothing }, home: nothing, attract: nothing, takeOver: nothing,
          audio: new Proxy({}, { get: (_, sound) => () => page.sounds.push(sound) }),
          // The map never arrives, so nobody has to fly.
          ready: () => never, fit: nothing,
          profile: { wire: { name, color, look: null }, listen: nothing, change: nothing },
          account: { id: account, state: account ? 'in' : 'out', wallet: page.wallet, listen: nothing, ranked: async () => null, signIn: nothing, sync: nothing },
          ...real,
        };
        page.race = within(page, () => new RaceMode(game));
        if (real) { real.account.start(); real.friends.start({}); }
        Object.assign(page, real);
      };
      load();
      const doing = (run) => (...data) => { within(page, () => run(...data)); kit.flush(); }, known = (as) => {
        page.token = store.signIn(`google-${as}`);
        store.keep(store.session(page.token).id, { name: as, color });
      };
      return Object.assign(page, api && {
        // Comes back from Google in the small window, as whoever has this name.
        async signIn(as = name) {
          known(as);
          await kit.rest(0);
          await page.account.sync();
          return kit.rest();
        },
        // Comes back from Google in this tab. The page that was there is gone with its lines, and only its storage is left.
        async comeBack(as = name) {
          known(as);
          for (const wire of wires) if (wire.page === page && wire.live) { wire.live = false; (wire.social ? s.hub.social : s.hub).close(wire.client); }
          load();
          return kit.rest();
        },
        async signOut() { await page.account.signOut(); return kit.rest(); },
        // The line for news breaks. The page finds out, and calls again by itself.
        drop: (code = 1006) => { hangUp(page.line, code); },
      }, {
        enter: doing((code) => page.race.enter(code)),
        rank: doing((code) => page.race.rank(code)),
        resume: doing(() => page.race.resume()),
        act: doing((action, data) => page.race.act(action, data)),
        type: doing((text) => page.race.act('chat', { text })),
        // The line breaks, as in a tunnel. Link tries again by itself once some time passes.
        cut: doing(() => { const { wire } = page; wire.live = false; s.hub.close(wire.client); wire.onclose(); }),
      });
    },
  };
  return kit;
}

// Everybody in the lobby of Ranked, in the party of the first of them.
export function squad(b, ...names) {
  const pages = names.map((name, i) => b.page(name, { account: name, color: i }));
  for (const page of pages) page.rank(pages[0].party?.code);
  return pages;
}
// They search until they have a match, which AI racers fill.
export function match(b, ...pages) {
  for (const page of pages) page.act('ready', { on: true });
  return b.until('a match', () => pages.every((page) => page.race.room));
}

export const tidy = () => mock.timers.reset();
