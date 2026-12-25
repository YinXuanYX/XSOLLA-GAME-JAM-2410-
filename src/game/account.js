import { Kept } from './owned.js';
import { slotOf } from './save.js';
import { Wallet } from './wallet.js';
import { dressed } from '../net/shop.js';

const GATHER = 1500;                 // ms to wait for more changes before sending them
const PATIENCE = 20000;              // ms until a request counts as lost
const RETRY = [2, 5, 15, 60, 300];   // seconds between tries while the server does not answer
const UNSURE = [0, 401, 403, 429];   // answers that say nothing about what was sent
const WINDOW = 'popup,width=480,height=680';
const CLOCK = { now: () => Date.now(), set: (run, ms) => setTimeout(run, ms), clear: (timer) => clearTimeout(timer) };

// The server could not say. `foreign`: somebody answered who does not know this API.
class Cut extends Error {
  constructor(status, wait, foreign = false) {
    super(`the account server said ${status}`);
    Object.assign(this, { status, wait, foreign });
  }
}

// The only one who talks to /api/. It carries facts between the server and their owners, Profile, Save and Wallet, and always
// works out what to carry from what both sides hold, so it may run twice, stop halfway or run in two tabs.
//
// `state` is one of
//   'asking'  waiting to hear who is here. The page shows what the browser had
//   'out'     a guest. `why` is 'google' when signing in did not work, 'ended' when the server no longer knew the player, else null
//   'in'      signed in
//   'lost'    no connection. The game goes on, and we keep trying
//   'none'    this server has no sign-in
// `id` is the player whose name and times are on the page, also while asking or lost. Null for a guest.
// `places` has { place, of } on the leaderboard for each course slot.
// listen(ear) calls ear('state') and ear('places').
export class Account extends Kept {
  state = 'asking';
  why = null;
  places = {};
  #tries = 0;
  #last = Promise.resolve();
  #due = null;

  // mouse: whether the player uses one. page: the window. fetch, clock and storage are there for tests.
  constructor({ save, profile, courses, mouse = () => true, page = globalThis, fetch = (...args) => globalThis.fetch(...args), clock = CLOCK, storage, wallet = new Wallet({ storage, now: clock.now }) }) {
    super('soar.account', storage);
    Object.assign(this, { save, profile, courses, mouse, page, fetch, clock, wallet });
    this.channel = page.BroadcastChannel ? new page.BroadcastChannel('soar') : null;
  }

  get id() { return this.save.owner; }

  placeOf(course) { return this.places[slotOf(course)] ?? null; }

  // Resolves once the server has answered or could not be reached. Nothing has to wait for it.
  start() {
    const { parting } = this.read();
    if (new URLSearchParams(this.page.location?.search).get('signin') === 'no') this.why = 'google';
    // The page may have been cut off between two keys of the storage.
    this.#give(parting && !parting.erase && parting.id === this.id ? null : this.id);
    this.save.listen((what) => { if (what === 'settings') this.#gather(); });
    this.profile.listen(() => this.#gather());
    if (this.channel) this.channel.onmessage = ({ data }) => this.#told(data);
    this.page.addEventListener?.('online', () => this.sync());
    return this.sync();
  }

  // ---- what a player can do ----

  // `place` is where to be afterwards when Google opens in this tab, like 'profile' or 'board-3'. Call it from a click.
  async signIn(place = 'profile') {
    const google = (to) => `/api/auth/google?to=${encodeURIComponent(to)}`;
    this.#become(this.state, null);
    const small = this.mouse() && this.page.open(google('popup'), 'soar-google', WINDOW);
    // The last player may have left without a connection. Their session has to end before the next one begins.
    if (this.state === 'lost' || this.read().parting) await this.sync();
    if (!small && this.state !== 'lost') this.page.location.assign(google(place));
  }

  // The page is a new guest's at once. Resolves when the server has the rest, or could not be reached. Then it is kept and sent later.
  signOut() {
    const { id } = this;
    if (id !== null) {
      this.#part({ id });
      this.#give(null);
      this.#become('out');
    }
    return this.sync();
  }

  // Resolves to whether the account is gone. Name, settings and times stay in this browser, as a guest's.
  erase() {
    const { id } = this;
    if (id === null) return Promise.resolve(false);
    return this.#alone(async () => {
      try {
        const { player } = await this.#who();
        if (player?.id !== id) { this.sync(); return false; }
        this.#part({ id, erase: true });
        const { status } = await this.#call('DELETE', '/me', { id });
        if (status === 204) this.#erased();
        this.#part(null);
        return status === 204;
      } catch (error) { this.#cut(error); return false; }
    });
  }

  // Sends a finished run, as `save.submit` returned it. Resolves to { better, best, place, of }, to { refused: true }, or to
  // null when there is no place to tell. The save holds the run if it was the best, so it gets there later either way.
  async finish(course, run) {
    const flown = this.id;
    if (run.auto || !(await this.#known()) || (flown !== null && flown !== this.id)) return null;
    try { return await this.#deliver(this.id, course, run); } catch (error) { return this.#cut(error); }
  }

  // { rows, me, of }, or null when signed out or cut off. `ladder` is that of a ranked mode, 'solo' or 'team'.
  board(course) { return this.#ask('GET', `/board/${course.id}`); }
  ladder(mode) { return this.#ask('GET', `/ranked/board/${mode}`); }

  // { xp, banner, banners, solo, team, flights } as in docs/RANKED.md, or null.
  ranked() { return this.#ask('GET', '/ranked/me'); }

  // Hangs a banner. Resolves to whether the server took it.
  async wear(banner) {
    const { id } = this, hung = await this.#ask('PUT', '/ranked/me', { banner });
    if (hung && id === this.id) this.wallet.edit((all) => { all.banner = hung.banner; });
    return Boolean(hung);
  }

  // Whatever else a page may ask, with the reason when the answer is no: { said }, or { no, said }. `no` is a word from the
  // server, 'guest' when nobody is signed in, or 'lost' when the server could not be reached.
  async request(method, path, body) {
    if (!(await this.#known())) return { no: this.state === 'lost' ? 'lost' : 'guest' };
    const { id } = this;
    try {
      const { status, said } = await this.#call(method, path, { body, id });
      if (id !== this.id) return { no: 'guest' };
      return status === 200 ? { said } : { no: said?.error ?? 'lost', said };
    } catch (error) {
      this.#cut(error);
      return { no: { 401: 'guest', 429: 'often' }[error.status] ?? 'lost' };
    }
  }

  // The last lines of the books, newest first. Null when nobody could be asked. The purse is up to date afterwards.
  async books() {
    const { said } = await this.request('GET', '/shop');
    if (said) this.wallet.take(this.id, said);
    return said?.history ?? null;
  }

  // Buys `item`, a key from src/net/shop.js, for the price it was shown with. Resolves to { got } with the keys of what is
  // theirs now, or to { no } with the reason.
  async buy(item, price) {
    const { said, no } = await this.request('POST', '/shop/buy', { item, price });
    if (Array.isArray(said?.owned)) this.wallet.take(this.id, said);
    if (no) return { no };
    this.channel?.postMessage('turned');
    return { got: said.got };
  }

  // ---- keeping in step ----

  // Never rejects. Asked for while one is under way, another follows it.
  sync() {
    return this.#due ??= this.#alone(async () => {
      this.#due = null;
      this.clock.clear(this.gathering);
      this.clock.clear(this.retry);
      try {
        await this.#agree();
        this.#tries = 0;
      } catch (error) { this.#cut(error); }
    });
  }

  async #agree() {
    const { save, profile, courses } = this;
    const [ownSave, ownProfile] = [save, profile].map((kept) => (kept.owner === null ? kept.mine : undefined));
    const { signIn, player } = await this.#who();
    const { parting } = this.read();
    if (!player) {
      if (!signIn) return this.#become('none');
      const ended = this.id !== null;
      if (parting?.erase && parting.id === this.id) this.#erased();
      else { this.#give(null); this.#become('out', ended ? 'ended' : this.why); }
      return this.#part(null);
    }

    const { id } = player, leaving = parting?.id === id && !parting.erase;
    if (!leaving) this.#part(null);
    else { this.#give(null); this.#become('out', this.why); }
    const before = this.#owner;
    const face = profile.meet(player, { turn: !leaving, asked: ownProfile });
    const kept = save.meet(player, { turn: !leaving, asked: ownSave, courses });
    if (!leaving) {
      if (this.#owner !== before) this.channel?.postMessage('turned');
      this.places = Object.fromEntries(Object.entries(player.runs ?? {}).map(([slot, { place, of }]) => [slot, { place, of }]));
      this.wallet.take(id, player.purse);
      this.#become('in');
      this.tell('places');
    }

    const body = { ...face.owed, ...kept.owed };
    if (Object.keys(body).length) {
      const { status, said } = await this.#call('PUT', '/me', { body, id });
      if (status === 200) {
        Object.assign(player, said);
        profile.meet(player, { sent: face.held });
        save.meet(player, { sent: kept.held, courses });
      }
    }
    for (const { course, run } of save.missing(player, courses, this.clock.now())) {
      const { best } = await this.#deliver(id, course, run);
      if (best !== undefined) player.runs = { ...player.runs, [slotOf(course)]: { best } };
    }

    // They may have signed in again by now, and that session is not ours to end.
    if (!leaving || this.read().parting?.id !== id) return;
    await this.#call('POST', '/signout', { id });
    for (const each of [profile, save]) each.forget(player, courses);
    this.#part(null);
  }

  async #deliver(id, course, run) {
    const { best, splits, ghost, seed } = run;
    const { status, said } = await this.#call('POST', '/runs', { body: { course: course.id, value: best, splits, ghost, seed }, id });
    if (status !== 200) {
      this.save.refuse(id, course, run, this.clock.now());
      return { refused: true };
    }
    if (id === this.id) {
      this.places = { ...this.places, [slotOf(course)]: { place: said.place, of: said.of } };
      this.wallet.earn(said.pay);
      this.tell('places');
    }
    return said;
  }

  #gather() {
    if (this.state !== 'in' || !(this.save.unsaid || this.profile.unsaid)) return;
    this.clock.clear(this.gathering);
    this.gathering = this.clock.set(() => this.sync(), GATHER);
  }

  // Waits out the first answer, and tries a lost line again. Resolves to whether somebody is signed in.
  async #known() {
    if (this.state === 'asking') await this.#last;
    else if (this.state === 'lost' && this.id !== null) await this.sync();
    return this.state === 'in';
  }

  // The small window and the other tabs of this browser. See public/signed-in.html.
  #told(message) {
    if (message === 'not-signed-in') { if (this.state === 'out') this.#become('out', 'google'); return; }
    if (message === 'signed-in') { this.#part(null); if (this.state !== 'in') this.#become('asking'); }
    else for (const each of [this.save, this.profile, this.wallet]) each.refresh();
    this.sync();
  }

  #cut(error) {
    if (!(error instanceof Cut)) console.error(error);
    const { status = 0, wait, foreign } = error;
    if (foreign && this.id === null) { this.#become('none'); return null; }
    if (status !== 401 && status !== 429) this.#become('lost');
    this.clock.clear(this.retry);
    this.retry = this.clock.set(() => this.sync(), Math.min(wait || RETRY[Math.min(this.#tries++, RETRY.length - 1)], 3600) * 1000);
    return null;
  }

  #become(state, why = null) {
    if (state === this.state && why === this.why) return;
    Object.assign(this, { state, why });
    this.tell('state');
  }

  // ---- whose browser it is ----

  get #owner() { return this.save.read().owner ?? null; }

  #give(id) {
    const before = this.#owner;
    for (const each of [this.save, this.profile, this.wallet]) each.turn(id, this.courses);
    if (before === id) return;
    this.places = {};
    this.channel?.postMessage('turned');
  }

  #erased() {
    for (const each of [this.save, this.profile]) each.disown();
    this.wallet.turn(null);
    // What came from the shop went with the account.
    this.profile.change({ look: dressed(this.profile.look) });
    this.places = {};
    this.channel?.postMessage('turned');
    this.#become('out');
  }

  // Someone is on the way out: `{ id }` until the server has ended their session, `{ id, erase }` until it has said that the
  // account is gone. The one thing the two copies cannot tell.
  #part(parting) {
    if ((this.read().parting ?? null) === parting) return;
    this.edit((all) => { parting ? all.parting = parting : delete all.parting; });
  }

  view() { return {}; }

  // ---- the wire ----

  // One job at a time, in order.
  #alone(job) {
    const run = this.#last.then(job);
    this.#last = run.catch(() => {});
    return run;
  }

  async #who() {
    const { status, said } = await this.#call('GET', '/me');
    if (status !== 200) throw new Cut(status, undefined, true);
    return said;
  }

  // What the server says to whoever is signed in. Null when nobody is, when it refuses, or when the line is cut.
  async #ask(method, path, body) {
    if (!(await this.#known())) return null;
    try {
      const { status, said } = await this.#call(method, path, { body, id: this.id });
      return status === 200 ? said : null;
    } catch (error) { return this.#cut(error); }
  }

  // Throws Cut when the answer says nothing about what was sent. `id` is who the page believes it speaks for: if another tab
  // has let somebody else in since, the server answers 401 instead of filing it under the wrong name.
  async #call(method, path, { body, id } = {}) {
    const stop = new AbortController(), timer = this.clock.set(() => stop.abort(), PATIENCE);
    let reply, said = null, foreign = false;
    try {
      reply = await this.fetch(`/api${path}`, {
        method, cache: 'no-store', signal: stop.signal, body: body && JSON.stringify(body),
        headers: { ...(body && { 'content-type': 'application/json' }), ...(id !== undefined && { 'soar-player': String(id) }) },
      });
      if (reply.status !== 204) said = await reply.json();
    } catch (error) {
      foreign = error instanceof SyntaxError;
      if (!foreign) reply = null;
    } finally { this.clock.clear(timer); }
    const status = reply?.status ?? 0;
    if (UNSURE.includes(status) || status >= 500) throw new Cut(status, Number(reply?.headers.get('retry-after')));
    if (foreign) throw new Cut(status, undefined, true);
    return { status, said };
  }
}
