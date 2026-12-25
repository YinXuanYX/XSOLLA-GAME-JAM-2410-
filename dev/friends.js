// Friends who only live in the page, for the previews. The lists and everything on the screen are the game's own, only the server
// is pretend. They are there for whoever is signed in, see &as= in accounts.js.
//   &friends=0..30 (8)   &asks=0..30 (2, they ask to be friends)   &asking=0..60 (1, we have asked them)   &invites=0..8 (0)
//   &bonds=friend,new,incoming,outgoing   what the pilots at the other seats are to us, in the order of their seats
//   &deaf (nobody tells us where friends are)   &refuse=full (the word of the server for every change, see src/net/friends.js)
//   &crew=list|asks|add opens the list there. &who=3 unfolds that friend, &seek=ly looks for somebody
//   &knock=invite|party|asked|friend|coming|cannot|sent|no   news, more of them with a comma. The last one is on top
// window.preview.crowd has the same as functions, and push(message) for whatever else comes over the line.
import { Friends } from '../src/game/friends.js';
import { INVITE, MAX_FRIENDS, NO_FRIEND, SEARCH, TAG_LETTERS, TAG_LENGTH } from '../src/net/friends.js';
import { CRESTS, SCARVES, SKINS } from '../src/net/looks.js';

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const WHERE = [
  { state: 'online' },
  { state: 'party', code: 'WREN', count: 1, max: 3, mode: 'team', open: true, joinable: true },
  { state: 'racing', count: 5, max: 8 },
  { state: 'lobby', code: 'PUMA', count: 2, max: 8, open: true, joinable: true },
  { state: 'online' },
  ...[3 * MIN, 5 * HOUR, 2 * DAY].map((ago) => ({ state: 'offline', ago })),
  { state: 'lobby', count: 8, max: 8, open: false, joinable: false },
  { state: 'racing' },
  { state: 'party', count: 2, max: 3, mode: 'team', open: false, joinable: false },
  { state: 'offline', ago: 40 * DAY },
];
const tagOf = (n) => Array.from({ length: TAG_LENGTH }, (_, i) => TAG_LETTERS[(n * 7 + i * (n + 5)) % TAG_LETTERS.length]).join('');

export class Crowd {
  #line = null;
  #made = 0;
  #lists;
  sent = [];

  constructor(params, names) {
    const many = (name, or) => Number(params.get(name) ?? or);
    Object.assign(this, { params, names, code: 'K7M9PQ', refuse: params.get('refuse') });
    const some = (count) => Array.from({ length: count }, () => this.#pilot());
    this.#lists = { friends: some(many('friends', 8)), incoming: some(many('asks', 2)), outgoing: some(many('asking', 1)) };
    this.strangers = some(24);
    this.invites = this.strangers.slice(0, many('invites', 0)).map((_, i) => this.#call(i % 2 ? 'room' : 'party', this.#lists.friends[i] ?? this.strangers[i], i * 40000));
  }

  #pilot() {
    const i = this.#made++, name = this.names[i % this.names.length], { ago, ...status } = WHERE[i % WHERE.length], now = Date.now();
    return {
      id: `mate${String(i).padStart(8, '0')}`, name: i < this.names.length ? name : `${name.slice(0, 11)} ${i}`, friendCode: tagOf(i), color: (i * 3 + 2) % 8, look: { skin: SKINS[(i * 3 + 7) % 8].id, crest: CRESTS[(i * 2 + 4) % 7].id, scarf: SCARVES[i % 6].id, duo: i % 3 === 0 },
      banner: ['neon-meridian', 'first-flight', 'cinder-maw'][i % 3], xp: 900 * (i + 1), soloRank: i % 5 === 4 ? null : (i * 4 + 6) % 22, teamRank: i % 3 ? null : (i * 5 + 2) % 22, seenAt: ago ? now - ago : now, since: now - (i + 2) * 9 * DAY, status: ago ? { ...status, seenAt: now - ago } : status,
    };
  }
  #call(kind, who, spent = 0) {
    const { id, name, color, look, soloRank } = who;
    return { id: `call${this.#made++}`, from: { id, name, color, look, rank: soloRank }, kind, code: kind === 'room' ? 'PUMA' : 'WREN', mode: kind === 'room' ? null : 'team', count: kind === 'room' ? 2 : 1, max: kind === 'room' ? 8 : 3, expiresAt: Date.now() + INVITE.ms - spent };
  }

  // ---- behind /api/friends ----

  get lists() { return structuredClone({ code: this.code, limit: MAX_FRIENDS, ...this.#lists }); }

  answer(method, path, body) {
    const [, , last = '', query] = path.split(/[/?]/), all = [...Object.values(this.#lists).flat(), ...this.strangers];
    if (method === 'GET' && last === 'search') {
      const words = new URLSearchParams(query).get('q').toLowerCase(), relation = (p) => ({ friends: 'friend', incoming: 'incoming', outgoing: 'outgoing' })[Object.keys(this.#lists).find((name) => this.#lists[name].includes(p))] ?? null;
      return { said: { pilots: structuredClone(all.filter((p) => p.name.toLowerCase().includes(words) || p.friendCode.toLowerCase() === words).slice(0, SEARCH.most).map((p) => ({ ...p, relation: relation(p) }))) } };
    }
    if (method === 'GET') return { said: this.lists };
    if (this.refuse) return { no: this.refuse };
    // Whoever is on a leaderboard, see accounts.js, is met there for the first time.
    const who = all.find((p) => p.id === (body?.playerId ?? last) || p.friendCode === body?.code) ?? (/^x\d+$/.test(body?.playerId) ? { ...this.#pilot(), id: body.playerId } : null);
    if (!who) return { no: 'nobody' };
    const asked = this.#lists.incoming.includes(who), done = method === 'DELETE' ? 'removed' : last === 'decline' ? (asked ? 'declined' : 'cancelled') : asked || last === 'accept' ? 'friends' : 'sent';
    this.#move(who, { friends: 'friends', sent: 'outgoing' }[done]);
    return { said: { done, who: structuredClone(who), ...this.lists } };
  }
  #move(who, to) {
    for (const name of Object.keys(this.#lists)) this.#lists[name] = this.#lists[name].filter((p) => p !== who);
    this.strangers = this.strangers.filter((p) => p !== who);
    (to ? this.#lists[to] : this.strangers).unshift(who);
  }

  // ---- behind the line ----

  dial() {
    const line = this.#line = { onmessage: null, onclose: null, send: (text) => this.sent.push(JSON.parse(text)), close: () => { if (this.#line === line) this.#line = null; } };
    if (!this.params.has('deaf')) setTimeout(() => this.push({ type: 'social', now: Date.now(), friends: Object.fromEntries(this.#lists.friends.map(({ id, status }) => [id, status])), invites: this.invites }), 20);
    return line;
  }
  push(message) { this.#line?.onmessage({ data: JSON.stringify(message) }); }

  // A friend, by their number, is somewhere else.
  go(n, status) { this.push({ type: 'presence', id: this.#lists.friends[n].id, status }); }
  invite(kind = 'room', n = 0) { this.push({ type: 'invited', invite: this.#call(kind, this.#lists.friends[n] ?? this.strangers[n]) }); }
  asks() { const who = this.strangers[0]; this.#move(who, 'incoming'); this.push({ type: 'friends', why: 'asked', who }); }
  accepts() { const who = this.#lists.outgoing[0] ?? this.strangers[0]; this.#move(who, 'friends'); this.push({ type: 'friends', why: 'accepted', who }); }
  knock(kind) {
    const [first, second] = this.#lists.friends, { friends } = this;
    ({
      invite: () => this.invite('room'), party: () => this.invite('party', 1), asked: () => this.asks(), friend: () => this.accepts(), sent: () => friends.hear({ type: 'befriended', id: 3, done: 'sent' }, this.names[2]),
      coming: () => friends.hear({ type: 'invite-answer', to: first.id, name: first.name, join: true }), cannot: () => friends.hear({ type: 'invite-answer', to: second.id, name: second.name, join: false, until: Date.now() + INVITE.refused }),
      no: () => friends.hear({ type: 'invite-no', to: first.id, why: 'full', text: 'Every seat is taken.' }),
    })[kind]?.();
  }

  // ---- behind the race server ----

  // What it answers to the two things a page asks about friends. `nameOf(seat)` is the pilot there. Every second friend comes.
  // In the game RaceMode also sees to signing in from the list, because of the seat. `place` is what opens afterwards.
  replies(nameOf = () => null, place = 'friends') {
    const { friends } = this, later = (ms, message, name) => setTimeout(() => friends.hear(message(), name), ms);
    return {
      'crew-sign-in': () => friends.account.signIn(place),
      invite: ({ to }) => {
        const { name } = friends.friends.find((f) => f.id === to), join = friends.friends.findIndex((f) => f.id === to) % 2 === 0;
        later(250, () => ({ type: 'invite-sent', to, until: Date.now() + INVITE.again }));
        later(3000, () => ({ type: 'invite-answer', to, name, join, ...(join ? {} : { until: Date.now() + INVITE.refused }) }));
      },
      befriend: ({ id }) => later(250, () => (this.refuse ? { type: 'befriended', id, no: this.refuse, text: NO_FRIEND[this.refuse] } : { type: 'befriended', id, done: this.friends.around.seats[id] === 'incoming' ? 'friends' : 'sent' }), nameOf(id)),
    };
  }
  // The pilots at these seats of the lobby, the party or the race with this code have come in.
  sit(code, seats) {
    const bonds = (this.params.get('bonds') || 'friend,new,incoming,outgoing').split(',');
    const friends = this.#lists.friends.filter(({ status }) => status.code === code).map(({ id }) => id);
    if (this.friends.account.id !== null) this.friends.hear({ type: 'pilots', code, seats: Object.fromEntries(seats.map((seat, i) => [seat, bonds[i]]).filter(([, bond]) => bond)), friends });
  }
}

export function makeFriends({ account, params, names }) {
  const crowd = account.crowd = new Crowd(params, names), friends = crowd.friends = new Friends({ account, url: () => '', dial: () => crowd.dial() });
  friends.start();
  return { friends, crowd };
}

// Once the page shows something: opens the list, and lets the news in.
export function visit({ params, crowd }) {
  setTimeout(() => {
    for (const kind of params.get('knock')?.split(',') ?? []) crowd.knock(kind);
    if (!params.has('crew')) return;
    const click = (selector, at = 0) => document.querySelectorAll(selector)[at]?.click();
    click('.screen.on .to-friends');
    click(`.crew [data-tab="${params.get('crew') || 'list'}"]`);
    if (params.has('who')) click('.crew .mate-who', Number(params.get('who')) - 1);
    if (!params.has('seek')) return;
    const field = document.querySelector('.crew [name="mate"]');
    field.value = params.get('seek');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }, 150);
}
