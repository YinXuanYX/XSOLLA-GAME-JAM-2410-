import { raceUrl } from '../net/Link.js';
import { CLOSED, MAX_FRIENDS, NO_FRIEND } from '../net/friends.js';
import { VERSION } from '../net/protocol.js';

const RETRY = [1, 2, 5, 10, 30, 60];     // seconds between two calls while nobody answers
const LATER = 60;                        // the same when this account has too many pages open
const BEAT = 15000;                      // ms between two pings. One without an answer by the next means that the line is dead
const GATHER = 150, OWN = 3000;          // ms until the lists are fetched after news of them, and after news of something done here
const OLD = 60000;                       // ms after which they are fetched again for somebody who looks
const PATIENCE = 4000;                   // ms to wait for word on an invitation before it can be sent again
const STALE = ['nobody', 'already', 'asked', 'nothing'];   // refusals that say our lists are not the latest
const OFFLINE = { state: 'offline' };

const lineUrl = () => { const url = new URL(raceUrl()); url.searchParams.set('social', VERSION); return url.href; };

// The friends of whoever is signed in. Who they are comes from /api/friends through the account. Where they are, invitations
// and other news come over a line of its own to the race server, which is up for as long as somebody is signed in and has
// nothing to do with the seat in a race. What came of an invitation arrives where races are flown, so RaceMode hands it on.
//
// listen(ear) calls ear('lists') when friends or requests have changed, ear('places') when somebody is somewhere else or an
// invitation of ours has news, ear('invites') when there are other invitations to answer, ear('around') when the pilots at
// the other seats are others, and ear('news', { kind, ... }) for what is worth a word on the screen. The kinds are
//   'invite'  { invite }        a friend asks us to come
//   'asked'   { who }           somebody would like to be friends
//   'friend'  { who }           somebody has said yes to that
//   'answer'  { who, join }     what a friend said to an invitation of ours
//   'done'    { name, done }    we asked somebody at another seat: 'sent' or 'friends'
//   'no'      { text }          something did not work
export class Friends {
  #ears = new Set();
  #places = new Map();     // where friends are, by id
  #calls = new Map();      // my invitations, by friend: { state: 'asking' | 'sent' | 'coming' | 'no', until }
  #known = new Map();      // what somebody is to us, by id
  #line = null;            // { socket, waits }
  #timers = {};
  #tries = 0;
  #ahead = 0;              // ms that the clock of the server is ahead of ours
  #whose = null;
  #asking = null;
  #fetchedAt = -Infinity;
  #didAt = -Infinity;

  constructor({ account, url = lineUrl, dial = (to) => new WebSocket(to) }) {
    Object.assign(this, { account, url, dial });
    this.#empty(null);
  }

  // `ear` gets the name of what changed. Returns a function that stops it.
  listen(ear) {
    this.#ears.add(ear);
    return () => this.#ears.delete(ear);
  }

  // `page` is where a connection that comes back is heard of.
  start(page = globalThis) {
    this.account.listen((what) => { if (what === 'state') this.#follow(); });
    page.addEventListener?.('online', () => { this.#tries = 0; this.#follow(); });
    this.#follow();
  }

  // ---- what the screens ask ----

  // The time on the server, for everything that runs out.
  get now() { return this.account.clock.now() + this.#ahead; }

  // Where a friend is: { state, code, count, max, mode, open, joinable, seenAt }, as in docs/FRIENDS.md.
  placeOf(id) { return this.#places.get(id) ?? this.friends.find((f) => f.id === id)?.status ?? OFFLINE; }

  get online() { return this.friends.filter(({ id }) => this.placeOf(id).state !== 'offline').length; }

  // How many wait for an answer of ours.
  get waiting() { return this.incoming.length + this.invites.length; }

  // 'me', 'friend', 'incoming', 'outgoing', or null for everybody else.
  relation(id) { return id === this.#whose ? 'me' : this.#known.get(id) ?? null; }

  // The same as a mark for a list of pilots: null for ourselves, and 'new' for somebody who could be asked.
  bondOf(id) { return this.ready && id !== this.#whose ? this.#known.get(id) ?? 'new' : null; }

  // The same for whoever sits at a seat of the lobby, the party or the race with this code, where the server keeps the
  // accounts to itself. Null as well for somebody without an account, and 'new' for one that is nothing to us yet.
  at(seat, code) { return this.around.code === code ? this.around.seats[seat] ?? null : null; }

  // Whether a friend is in the lobby or the party with this code, where we are as well.
  beside(id, code) { return this.around.code === code && this.around.friends.includes(id); }

  // What has come of inviting a friend: { state, until }, or null when they can be asked.
  callOf(id) {
    const call = this.#calls.get(id);
    return call && this.now < call.until ? call : null;
  }

  // ---- what a player can do ----

  // Somebody looks at the lists.
  look() { if (this.#whose !== null && this.account.clock.now() - this.#fetchedAt > OLD) this.fetch(); }

  // Several calls at once are one question. Never rejects.
  fetch() {
    const asking = this.#asking ??= this.#ask('GET').finally(() => { if (this.#asking === asking) this.#asking = null; });
    return asking;
  }

  // `who` is { code } or { playerId }. All of these resolve to { done } with what has happened, or to { no, text }.
  request(who) { return this.#change('POST', '/request', who); }
  accept(playerId) { return this.#change('POST', '/accept', { playerId }); }
  // Turns a request down, or takes one of ours back.
  decline(playerId) { return this.#change('POST', '/decline', { playerId }); }
  remove(id) { return this.#change('DELETE', `/${id}`); }

  // Pilots by a part of their name or by their code: { pilots }, or { no, text }.
  search(words) { return this.#ask('GET', `/search?q=${encodeURIComponent(words)}`); }

  // An invitation is on its way, so the button can say so before the server does.
  calling(id) { this.#mark(id, { state: 'asking', until: this.now + PATIENCE }); }

  // Says yes or no to an invitation. Returns it, so that whoever said yes can be taken there, or null when it is gone.
  answer(id, join) {
    const invite = this.invites.find((i) => i.id === id) ?? null;
    if (!invite) return null;
    this.#invites(this.invites.filter((i) => i !== invite));
    if (this.live) this.#line.socket.send(JSON.stringify({ type: 'answer', id, join }));
    return invite;
  }

  // ---- what the race server said where we race ----

  // `name` is that of the pilot at the seat it is about.
  hear(m, name = null) {
    switch (m.type) {
      case 'invite-sent': return this.#mark(m.to, { state: 'sent', until: m.until });
      case 'invite-no':
        this.#mark(m.to, m.until ? { state: 'sent', until: m.until } : null);
        return this.#tell('news', { kind: 'no', text: m.text });
      case 'invite-answer': {
        // Whoever comes needs a moment to be here.
        this.#mark(m.to, m.join ? { state: 'coming', until: this.now + 2 * PATIENCE } : { state: 'no', until: m.until });
        const who = this.friends.find((f) => f.id === m.to) ?? { id: m.to, name: m.name };
        return this.#tell('news', { kind: 'answer', who, join: m.join });
      }
      case 'pilots':
        this.around = { code: m.code, seats: m.seats, friends: m.friends };
        return this.#tell('around');
      case 'befriended':
        if (m.no) this.#tell('news', { kind: 'no', text: m.text });
        else {
          this.around = { ...this.around, seats: { ...this.around.seats, [m.id]: m.done === 'friends' ? 'friend' : 'outgoing' } };
          this.#tell('around');
          this.#tell('news', { kind: 'done', name, done: m.done });
        }
        if (!this.live || m.no) this.fetch();
    }
  }

  // ---- whose friends ----

  #tell(what, data) { for (const ear of [...this.#ears]) ear(what, data); }

  #follow() {
    const { state, id } = this.account;
    if (state === 'asking') return;
    if (id !== this.#whose) this.#empty(id);
    if (state === 'in') {
      this.#open();
      if (!this.ready) this.fetch();
    } else if (state !== 'lost') this.#hangUp();
  }

  #empty(id) {
    this.#hangUp();
    this.#whose = id;
    this.#asking = null;
    this.#fetchedAt = this.#didAt = -Infinity;
    for (const map of [this.#places, this.#calls, this.#known]) map.clear();
    // The lists as the server sends them. `ready` says whether they are here, `failed` why the last try brought nothing.
    Object.assign(this, { code: null, limit: MAX_FRIENDS, friends: [], incoming: [], outgoing: [], invites: [], ready: false, failed: null, around: { code: null, seats: {}, friends: [] } });
    for (const what of ['lists', 'places', 'invites', 'around']) this.#tell(what);
  }

  // ---- the lists ----

  async #ask(method, path = '', body) {
    const whose = this.#whose, { said, no } = await this.account.request(method, `/friends${path}`, body);
    if (whose !== this.#whose) return { no: 'guest', text: NO_FRIEND.guest };
    if (Array.isArray(said?.friends)) this.#take(said);
    else if (no && !path) { this.failed = no; this.#tell('lists'); }
    return no ? { no, text: NO_FRIEND[no] ?? 'That did not work. Try again in a moment.' } : said;
  }

  async #change(method, path, body) {
    this.#didAt = this.account.clock.now();
    const answer = await this.#ask(method, path, body);
    if (STALE.includes(answer.no)) this.fetch();
    return answer;
  }

  #take({ code, limit, friends, incoming, outgoing }) {
    this.#fetchedAt = this.account.clock.now();
    this.#known = new Map([[friends, 'friend'], [incoming, 'incoming'], [outgoing, 'outgoing']].flatMap(([list, as]) => list.map(({ id }) => [id, as])));
    Object.assign(this, { code, limit, friends, incoming, outgoing, ready: true, failed: null });
    this.#tell('lists');
  }

  // The answer to something that was done here has brought the lists already, so its echo has time.
  #soon(what = 'news') {
    const { clock } = this.account;
    clock.clear(this.#timers[what]);
    this.#timers[what] = clock.set(() => this.fetch(), what === 'echo' && clock.now() - this.#didAt < OWN ? OWN : GATHER);
  }

  #mark(id, call) {
    if (call) this.#calls.set(id, call); else this.#calls.delete(id);
    this.#tell('places');
  }

  #invites(list) {
    this.invites = list;
    this.#tell('invites');
  }

  // ---- the line ----

  // Whether we know where friends are at this moment.
  get live() { return Boolean(this.#line?.up); }

  #open() {
    if (this.#line) return;
    this.account.clock.clear(this.#timers.call);
    const socket = this.dial(this.url()), line = this.#line = { socket, up: false, waits: false };
    socket.onmessage = ({ data }) => {
      if (line !== this.#line) return;
      line.waits = false;
      this.#heard(JSON.parse(data));
    };
    socket.onclose = ({ code }) => { if (line === this.#line) this.#lost(code); };
  }

  #hangUp() {
    const { clock } = this.account, line = this.#line;
    for (const timer of Object.values(this.#timers)) clock.clear(timer);
    this.#line = null;
    this.#tries = 0;
    line?.socket.close(1000);
  }

  #lost(code) {
    const { clock } = this.account, was = this.live;
    this.#line = null;
    clock.clear(this.#timers.beat);
    if (was) this.#tell('places');
    if (code === CLOSED.version) return;       // only a reload helps
    if (code === CLOSED.stranger) this.account.sync();
    this.#timers.call = clock.set(() => this.#follow(), 1000 * (code === CLOSED.many ? LATER : RETRY[Math.min(this.#tries++, RETRY.length - 1)]));
  }

  // A phone that changes networks leaves a line that looks open and says nothing.
  #beat(line) {
    const { clock } = this.account;
    clock.clear(this.#timers.beat);
    this.#timers.beat = clock.set(() => {
      if (line !== this.#line) return;
      if (line.waits) {
        line.socket.close();
        return this.#lost();
      }
      line.waits = true;
      line.socket.send(JSON.stringify({ type: 'ping', t: clock.now() }));
      this.#beat(line);
    }, BEAT);
  }

  #heard(m) {
    if (m.now) this.#ahead = m.now - this.account.clock.now();
    switch (m.type) {
      case 'social': {
        this.#line.up = true;
        this.#tries = 0;
        this.#beat(this.#line);
        this.#places = new Map(Object.entries(m.friends));
        const had = new Set(this.invites.map((i) => i.id));
        this.#invites([...m.invites].sort((a, b) => b.expiresAt - a.expiresAt));
        this.#tell('places');
        for (const invite of m.invites) if (!had.has(invite.id)) this.#tell('news', { kind: 'invite', invite });
        // Somebody may have come or gone while nobody told us.
        if (this.ready && (this.friends.length !== this.#places.size || this.friends.some((f) => !this.#places.has(f.id)))) this.#soon();
        return;
      }
      case 'presence':
        this.#places.set(m.id, m.status);
        return this.#tell('places');
      case 'invited': {
        const { invite } = m, old = this.invites.some((i) => i.id === invite.id);
        this.#invites(old ? this.invites.map((i) => (i.id === invite.id ? invite : i)) : [invite, ...this.invites]);
        if (!old) this.#tell('news', { kind: 'invite', invite });
        return;
      }
      case 'uninvited':
        if (this.invites.some((i) => i.id === m.id)) this.#invites(this.invites.filter((i) => i.id !== m.id));
        return;
      case 'friends':
        this.#soon(m.why === 'changed' ? 'echo' : 'news');
        if (m.why !== 'changed') this.#tell('news', { kind: m.why === 'asked' ? 'asked' : 'friend', who: m.who });
    }
  }
}
