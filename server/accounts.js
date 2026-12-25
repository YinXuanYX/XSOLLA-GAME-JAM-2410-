import { createHash, randomBytes } from 'node:crypto';
import { LONGEST, cleanSettings, unpacked } from '../src/game/save.js';
import { MAX_FRIENDS, SEARCH, cleanTag, isTag } from '../src/net/friends.js';
import { cleanLook } from '../src/net/looks.js';
import { COLORS, NAME_LENGTH, cleanName } from '../src/net/protocol.js';
import { SEEDS } from '../src/world/chase/plan.js';
import { MODES } from '../src/net/ranked.js';
import { dressed, has, isThing } from '../src/net/shop.js';
import { COURSE_LIST } from '../src/world/courses.js';
import { addressOf } from './attach.js';
import { Checker } from './Checker.js';
import { Refused } from './google.js';
import { Rates, SESSION_MS } from './limits.js';

const API = '/api/';
const HOUR = 3600000;
const FLOW = 600;                                // seconds to get through Google's pages
export const LIMITS = {
  body: 768 * 1024, patience: 30000,             // bytes, and ms for all of them to arrive. Three hours of a chase take 600 KB
  calls: { rate: 20, burst: 400 },               // from one address: a class or an office can share one
  doors: { rate: 0.5, burst: 60 },               // sign-ins begun or finished from one address, because Google gets asked too
  player: { rate: 2, burst: 120 },
  runs: { rate: 0.5, burst: 20 + 2 * COURSE_LIST.length },  // the first sign-in brings a run for every map
  shop: { rate: 0.5, burst: 30 },
  friends: { rate: 0.5, burst: 40 },             // everything that changes who is friends with whom
  search: { rate: 1, burst: 30 },
};
const STATUS = {
  bad: 400, guest: 401, short: 402, origin: 403, locked: 409, nothing: 404, nobody: 404, owned: 409, price: 409, self: 409, already: 409, asked: 409, full: 409, theirs: 409,
  many: 409, busy: 409, big: 413, flight: 422, often: 429, oops: 500,
};
const HEADERS = {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
};

// An answer other than the one that was asked for. `more` goes along with the reason.
class No extends Error {
  constructor(code, { status = STATUS[code], headers, more } = {}) {
    super(code);
    Object.assign(this, { status, headers, more });
  }
}

// ---- what comes in ----

const courses = new Map(COURSE_LIST.map((course) => [course.id, course]));
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNumbers = (list, most, good) => Array.isArray(list) && list.length <= most && list.every(good);

// Each turns raw JSON into what is kept, or undefined to refuse it. A name is cut first, because cleaning a long one is slow,
// and cleaned twice, because the first time may cut a letter in half.
const FACTS = {
  name: (v) => (typeof v === 'string' && cleanName(cleanName(v.slice(0, 200)).toWellFormed())) || undefined,
  color: (v) => (COLORS.some(({ id }) => id === v) ? v : undefined),
  look: (v) => (isObject(v) ? cleanLook(v) : undefined),
  settings: (v, clean) => { const kept = isObject(v) ? clean(v) : undefined; return JSON.stringify(kept)?.length <= 4096 ? kept : undefined; },
};

const SPLITS = { timed: 1000, endless: 20000 };
// A chase is another course every time, so its flights say which one it was. Their ghosts come as text.
function flightIn({ value, splits, ghost, seed }, course) {
  if (course.endless && typeof ghost === 'string') ghost = ghost.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(ghost) ? unpacked(ghost) : null;
  const good = Number.isFinite(value) && value >= 0 && isNumbers(splits, course.endless ? SPLITS.endless : SPLITS.timed, Number.isFinite)
    && isNumbers(ghost, LONGEST * 3, (v) => Number.isInteger(v) && Math.abs(v) < 1e6) && ghost.length % 3 === 0 && (!course.endless || (Number.isInteger(seed) && seed >= 0 && seed < SEEDS));
  return good ? { value, splits, ghost, ...(course.endless && { seed }) } : null;
}

// Where the player was, as something that is safe to put in an address. See `to` in docs/ACCOUNTS.md.
const placeIn = (raw) => (/^[a-z]{1,20}(-\d{1,6})?$/.test(raw ?? '') ? raw : 'profile');
const back = (place, worked) => (place === 'popup' ? `/signed-in.html${worked ? '' : '?no'}` : `/?open=${place}${worked ? '' : '&signin=no'}`);

// ---- what can be asked for ----

const secret = () => randomBytes(32).toString('base64url');
const theirId = (v) => (typeof v === 'string' && /^[\w-]{12}$/.test(v) ? v : null);

// ---- friends ----

const OFFLINE = { state: 'offline' };
// Everybody somebody has to do with. Only friends learn where somebody is.
const friendsOf = ({ store, social }, id) => {
  const { friends, incoming, outgoing } = store.friends(id);
  return { code: store.tag(id), limit: MAX_FRIENDS, friends: friends.map((f) => ({ ...f, status: social?.place(f.id) ?? OFFLINE })), incoming, outgoing };
};
// Answers with what came of it and with the lists as they are now.
function changeFriends(ctx, { player: { id } }, change) {
  // With the race server next to it, the pages of both sides hear of it at once.
  const { no, ...done } = change(ctx.social ?? ctx.store, id);
  if (no) throw new No(no);
  return { body: { ...done, ...friendsOf(ctx, id) } };
}
const towards = (body) => { const other = theirId(isObject(body) ? body.playerId : null); if (!other) throw new No('bad'); return other; };

// Everything needs a player unless it is `open`. `rate` names a limit on top of the usual ones. `page` is for what a browser
// opens itself, so when it fails the player goes back to the game and does not end up in front of JSON.
const ROUTES = [
  { path: /^me$/, on: {
    GET: { open: true, run: ({ store, signIn }, { player }) => ({ body: { signIn, player: player && { ...player, purse: store.purse(player.id), runs: Object.fromEntries(store.runs(player.id)) } } }) },
    PUT: { run: ({ store, clean }, { player, body }) => {
      if (!isObject(body)) throw new No('bad');
      const changes = Object.fromEntries(Object.keys(FACTS).filter((key) => Object.hasOwn(body, key)).map((key) => [key, FACTS[key](body[key], clean)]));
      if (Object.values(changes).includes(undefined)) throw new No('bad');
      // What they have not bought stays in the shop, and the answer says what they have on instead.
      if (changes.look) changes.look = dressed(changes.look, store.owned(player.id), player.look);
      return { body: store.keep(player.id, changes) };
    } },
    DELETE: { run: ({ store, social }, { player }) => { (social ?? store).erase(player.id); return { status: 204, session: null }; } },
  } },
  { path: /^shop$/, on: {
    GET: { run: ({ store }, { player: { id } }) => ({ body: { ...store.purse(id), history: store.ledger(id) } }) },
  } },
  { path: /^shop\/buy$/, on: {
    // The price in the request is the one they were shown. What it costs comes from the list on this side.
    POST: { rate: 'shop', run: ({ store }, { player: { id }, body }) => {
      if (!isObject(body) || typeof body.item !== 'string' || body.item.length > 60 || !Number.isInteger(body.price) || body.price < 0) throw new No('bad');
      const { got, no } = store.buy(id, body.item, body.price);
      if (no) throw new No(no, { more: store.purse(id) });
      return { body: { ...store.purse(id), got } };
    } },
  } },
  { path: /^shop\/equip$/, on: {
    POST: { rate: 'shop', run: ({ store }, { player, body }) => {
      const [kind, id, rest] = isObject(body) && typeof body.item === 'string' ? body.item.split(':') : [];
      if (rest !== undefined || !isThing(kind, id)) throw new No('nothing');
      if (!has(store.owned(player.id), kind, id)) throw new No('locked');
      if (kind === 'banner') store.wear(player.id, id);
      const { look } = kind === 'banner' ? player : store.keep(player.id, { look: cleanLook({ ...player.look, [kind]: id }) });
      return { body: { look, banner: store.purse(player.id).banner } };
    } },
  } },
  { path: /^friends$/, on: { GET: { run: (ctx, { player }) => ({ body: friendsOf(ctx, player.id) }) } } },
  { path: /^friends\/search$/, on: {
    GET: { rate: 'search', run: ({ store }, { player: { id }, query }) => {
      const words = (query.get('q') ?? '').slice(0, 200).normalize('NFKC').trim().slice(0, NAME_LENGTH).toWellFormed();
      if (words.length < SEARCH.least) throw new No('bad');
      const circle = store.circle(id);
      return { body: { pilots: store.find(id, words).map((pilot) => ({ ...pilot, relation: circle.get(pilot.id) ?? null })) } };
    } },
  } },
  { path: /^friends\/request$/, on: {
    POST: { rate: 'friends', run: (ctx, call) => {
      const { body } = call, tag = isObject(body) && typeof body.code === 'string' ? cleanTag(body.code.slice(0, 60)) : null;
      if (tag !== null && !isTag(tag)) throw new No('bad');
      const other = tag ? ctx.store.whoHas(tag) : towards(body);
      if (!other) throw new No('nobody');
      return changeFriends(ctx, call, (circle, id) => ({ ...circle.ask(id, other), who: other }));
    } },
  } },
  { path: /^friends\/accept$/, on: {
    POST: { rate: 'friends', run: (ctx, call) => { const other = towards(call.body); return changeFriends(ctx, call, (circle, id) => ({ ...circle.accept(id, other), who: other })); } },
  } },
  { path: /^friends\/decline$/, on: {
    POST: { rate: 'friends', run: (ctx, call) => { const other = towards(call.body); return changeFriends(ctx, call, (circle, id) => (circle.decline(id, other) ? { done: 'declined', who: other } : { no: 'nothing' })); } },
  } },
  { path: /^friends\/([\w-]{12})$/, on: {
    DELETE: { rate: 'friends', run: (ctx, call) => changeFriends(ctx, call, (circle, id) => (circle.unfriend(id, call.tail) ? { done: 'removed', who: call.tail } : { no: 'nothing' })) },
  } },
  { path: /^runs$/, on: {
    POST: { rate: 'runs', run: async ({ store, checker, log }, { player, body, still }) => {
      const course = isObject(body) && courses.get(body.course), flight = course && flightIn(body, course);
      if (!flight) throw new No('bad');
      const why = await checker.check(course.id, flight);
      still();
      if (why) log(`api: a flight on ${course.name} was refused, ${why}`);
      const kept = why ? null : store.submit(player.id, course, flight);
      if (!kept) throw new No('flight');
      return { body: kept };
    } },
  } },
  { path: /^board\/(\d{1,6})$/, on: {
    GET: { run: ({ store }, { player, tail }) => {
      const course = courses.get(Number(tail));
      if (!course) throw new No('nothing');
      return { body: store.board(course, player.id) };
    } },
  } },
  { path: /^ranked\/me$/, on: {
    GET: { run: ({ store }, { player: { id } }) => {
      const { xp, banner, solo, team } = store.card(id);
      return { body: { xp, banner, banners: store.banners(id), solo, team, flights: store.flights(id) } };
    } },
    PUT: { run: ({ store }, { player: { id }, body }) => {
      if (!isObject(body) || !store.wear(id, body.banner)) throw new No('bad');
      return { body: { banner: body.banner, banners: store.banners(id) } };
    } },
  } },
  { path: new RegExp(`^ranked/board/(${MODES.join('|')})$`), on: {
    GET: { run: ({ store }, { player, tail }) => ({ body: store.ladder(tail, player.id) }) },
  } },
  { path: /^signout$/, on: { POST: { run: ({ store }, { token }) => { store.signOut(token); return { status: 204, session: null }; } } } },
  { path: /^auth\/google$/, on: {
    GET: { open: true, page: true, rate: 'doors', run: ({ google, signIn }, { origin, query, place }) => {
      if (!signIn) throw new No('nothing');
      const state = secret(), nonce = secret(), verifier = secret(), challenge = createHash('sha256').update(verifier).digest('base64url');
      return {
        to: google.ask({ state, nonce, challenge, redirect: `${origin}${API}auth/google/callback`, as: query.get('as') }),
        flow: [state, nonce, verifier, place].join('.'),
      };
    } },
  } },
  { path: /^auth\/google\/callback$/, on: {
    GET: { open: true, page: true, rate: 'doors', run: async ({ google, store, log, signIn }, { origin, query, place, flow, token }) => {
      // A state that is not ours leaves the cookie alone, or any site could break off a sign-in that is under way.
      if (!signIn || !flow || query.get('state') !== flow.state) throw new No('bad');
      const failed = { to: back(place, false), flow: null };
      const code = query.get('code');
      if (!code) return failed;       // they changed their mind
      let number;
      try {
        number = await google.answer({ code, verifier: flow.verifier, nonce: flow.nonce, redirect: `${origin}${API}auth/google/callback` });
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        log(`api: a sign-in failed, ${error.message}`);
        return failed;
      }
      if (token) store.signOut(token);
      return { to: back(place, true), flow: null, session: store.signIn(number) };
    } },
  } },
];

// ---- the server ----

// Answers everything under /api/. `origin` is the address of the site, or a function that finds it for a request, and without
// one nobody can sign in or change anything. `google` is what knows who somebody is, or null.
export class Accounts {
  #rates;
  #turn = Promise.resolve();
  #tending;
  #grumbled = null;

  constructor({ store, google = null, origin = null, clean = cleanSettings, limits = {}, log = console.log, checker = new Checker() }) {
    const all = { ...LIMITS, ...limits };
    // `social` is where friends hear of each other. The race server brings it, see attach.js.
    Object.assign(this, { store, google, clean, limits: all, log, checker, social: null });
    this.originOf = typeof origin === 'function' ? origin : () => origin;
    this.#rates = Object.fromEntries(Object.entries(all).filter(([, limit]) => limit.rate).map(([name, limit]) => [name, new Rates(limit)]));
    this.#tend();
    this.#tending = setInterval(() => this.#tend(), HOUR);
    this.#tending.unref();
  }

  // Returns whether the request was one for here. Never throws.
  handle(req, res) {
    if (!req.url.startsWith(API)) return false;
    this.#answer(req, res).catch((error) => { this.#oops(req, error); res.destroy(); });
    return true;
  }

  // Who opened a socket, as { id, still() }, or null. A socket can change things, so its cookie counts under the rule for every
  // request that does: the page has to be one of this site. `still` asks whether the session counts right now. Nothing is
  // renewed, because a socket cannot be given a new cookie. Never throws.
  caller(req) {
    const ask = (question) => { try { return question(); } catch (error) { this.#oops(req, error); return null; } };
    return ask(() => {
      const origin = this.originOf(req), { token } = readCookies(req, isSecure(origin));
      const id = token && origin && req.headers.origin === origin ? this.store.who(token) : null;
      return id && { id, still: () => ask(() => this.store.who(token)) === id };
    });
  }

  async #answer(req, res) {
    const origin = this.originOf(req), secure = isSecure(origin), cookies = readCookies(req, secure);
    const [path, search = ''] = req.url.slice(API.length).split('?', 2), query = new URLSearchParams(search);
    const route = ROUTES.find((r) => r.path.test(path)), rule = route?.on[req.method];
    const call = { origin, query, tail: route?.path.exec(path)[1], place: placeIn(cookies.flow && path.endsWith('callback') ? cookies.flow.place : query.get('to')), ...cookies };
    let answer;
    try {
      this.#pace('calls', addressOf(req));
      if (!rule) throw new No('nothing', route && { status: 405, headers: { allow: Object.keys(route.on).join(', ') } });
      await this.#guard(req, rule, call);
      answer = await rule.run({ store: this.store, social: this.social, checker: this.checker, google: this.google, signIn: Boolean(this.google && origin), clean: this.clean, log: this.log }, call);
    } catch (error) {
      if (req.destroyed && !req.complete) return;   // they hung up
      const no = error instanceof No ? error : new No('oops');
      if (no !== error) this.#oops(req, error);
      answer = rule?.page ? { to: back(call.place, false) } : { status: no.status, headers: no.headers, body: { error: no.message, ...no.more } };
    }
    const { status = answer.to ? 302 : 200, headers, body, to, session = call.renewed ? call.token : undefined, flow } = answer;
    const set = [['session', session, SESSION_MS / 1000], ['flow', flow, FLOW]].filter(([, value]) => value !== undefined).map((c) => writeCookie(c, secure));
    res.writeHead(status, { ...HEADERS, ...headers, ...(body && { 'content-type': 'application/json' }), ...(to && { location: to }), ...(set.length && { 'set-cookie': set }) });
    res.end(body && JSON.stringify(body));
    // Whoever is still sending has a moment to read the answer.
    if (!req.complete) setTimeout(() => { if (!req.complete) req.destroy(); }, 1000).unref();
  }

  // Lets a request through or throws. Cheap questions come first, and the body is only read for a player who may send one.
  async #guard(req, rule, call) {
    const { origin, token } = call, reads = req.method === 'GET', says = req.headers['soar-player'];
    if (!reads && (!origin || req.headers.origin !== origin)) throw new No('origin');
    const { renewed = false, ...player } = (token && origin && this.store.session(token)) || {};
    Object.assign(call, { player: player.id ? player : null, renewed });
    // The page names the player it speaks for, because another tab may have let somebody else in since.
    if ((!call.player && !rule.open) || (says !== undefined && says !== player.id)) throw new No('guest');
    if (call.player) this.#pace('player', player.id);
    if (rule.rate) this.#pace(rule.rate, player.id ?? addressOf(req));
    // Asked again after every wait: they may have signed out or deleted the account since.
    call.still = () => { if (!this.store.session(token)) throw new No('guest'); };
    if (reads) return;
    const bytes = await readBody(req, this.limits);
    // One at a time from here, with a pause between them, so a pile of flights cannot hold up the races.
    await (this.#turn = this.#turn.then(() => new Promise((done) => { setImmediate(done); })));
    call.still();
    try { call.body = bytes && JSON.parse(bytes.toString('utf8')); } catch { throw new No('bad'); }
  }

  // On a clock that only goes forward, or setting the time of the machine would lock everybody out.
  #pace(name, key) {
    const wait = this.#rates[name].wait(key, performance.now());
    if (wait) throw new No('often', { headers: { 'retry-after': String(wait) } });
  }

  // What an error says can hold what somebody sent, so only its kind and its place go to the log.
  #oops(req, error) {
    const at = /\(?([^\s(]+:\d+):\d+\)?$/m.exec(String(error?.stack).split('\n').find((line) => line.trim().startsWith('at ')) ?? '')?.[1];
    this.log(`api: ${req.method} failed, ${[error?.name, error?.code, error?.errstr, at].filter(Boolean).join(' ')}`);
  }

  // Old sessions go, and the day's copy is made if there is none yet.
  async #tend() {
    try {
      this.store.sweep();
      await this.store.copy();
      this.#grumbled = null;
    } catch (error) {
      if (error.message !== this.#grumbled) this.log(`api: upkeep failed, ${error.message}`);
      this.#grumbled = error.message;
    }
  }

  close() {
    clearInterval(this.#tending);
    this.checker.close();
    this.store.close();
  }
}

// The accounts with their database, or null when this Node or this file cannot do it. The races go on without.
export async function openAccounts({ file, log = console.log, ...rest }) {
  try {
    const { Store } = await import('./store.js');
    return new Accounts({ ...rest, log, store: new Store(file) });
  } catch (error) {
    log(`api: no accounts, ${error.code === 'ERR_UNKNOWN_BUILTIN_MODULE' ? 'they need Node 22.13 or newer' : error.message}`);
    return null;
  }
}

// ---- http ----

async function readBody(req, { body: most, patience }) {
  const { 'content-type': type = '', 'content-length': length = 0, 'transfer-encoding': parts } = req.headers;
  if (!parts && !Number(length)) return undefined;
  if (!/^application\/json\s*(;|$)/i.test(type)) throw new No('bad');
  if (length > most) throw new No('big');
  const late = setTimeout(() => req.destroy(), patience), chunks = [];
  let size = 0;
  try {
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      if ((size += chunk.length) > most) throw new No('big');
      chunks.push(chunk);
    }
  } finally { clearTimeout(late); }
  return Buffer.concat(chunks);
}

const isSecure = (origin) => Boolean(origin?.startsWith('https:'));
// __Host- keeps the cookies of other subdomains out, and browsers only take it over https.
const cookieName = (kind, secure) => `${secure ? '__Host-' : ''}soar${kind === 'flow' ? '-signin' : ''}`;
const writeCookie = ([kind, value, seconds], secure) => `${cookieName(kind, secure)}=${value ?? ''}; Path=/; Max-Age=${value === null ? 0 : seconds}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;

// `token` of the session, and `flow` with what a sign-in under way has to match. Undefined when missing or misshapen.
function readCookies({ headers }, secure) {
  const all = String(headers.cookie ?? '').split(';').map((pair) => pair.trim());
  const read = (kind, shape) => shape.exec(all.find((pair) => pair.startsWith(`${cookieName(kind, secure)}=`))?.split('=')[1] ?? '');
  const flow = read('flow', /^([\w-]{43})\.([\w-]{43})\.([\w-]{43})\.([a-z0-9-]+)$/);
  return { token: read('session', /^[\w-]{43}$/)?.[0], flow: flow ? { state: flow[1], nonce: flow[2], verifier: flow[3], place: flow[4] } : undefined };
}
