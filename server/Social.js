import { randomBytes } from 'node:crypto';
import { CLOSED, INVITE, NO_FRIEND } from '../src/net/friends.js';
import { SEATS, VERSION } from '../src/net/protocol.js';
import { SQUAD } from '../src/net/ranked.js';
import { bucket, take } from './limits.js';
import { readMessage } from './messages.js';

export const LIMITS = {
  pages: 2000, each: 8, address: 80,      // pages that listen at once: in all, of one account, and from one address
  talk: { rate: 2, burst: 20 },           // what one page says
  ask: { rate: 0.5, burst: 20 },          // requests and invitations from one account
};
const LOOK_MS = 500;        // between two looks at who is where
const CHECK_MS = 30000;     // between two checks whether the pages are still signed in
const GRACE_MS = 5000;      // a page that is reloaded has not gone away
const ON_THE_WAY_MS = 30000;   // somebody who said yes has this long to arrive

const WHY = {
  guest: 'Friends need an account. Sign in first.',
  strangers: 'You can only invite friends.',
  nowhere: 'Open a lobby or a party first.',
  full: 'There is no free place.',
  closed: 'Only the leader can invite into a closed party.',
  offline: 'They are not online.',
  there: 'They are already here.',
  soon: 'You have just invited them.',
  busy: 'They have too many invitations already.',
  often: 'Too many invitations in a row. Wait a moment.',
};

const RESTING = ['lobby', 'results'];
// Of several places that somebody is in with several pages, the first of these counts.
const WORTH = ['racing', 'party', 'lobby', 'online'];

// Friends, live: who is where, invitations, and news about requests. Every signed-in page keeps a small socket open for it, next
// to the one it races with, which is why this never takes a seat and never throws anybody out of one. Who is friends with whom
// is in the store. What an account learns here is about its friends and nobody else. See docs/FRIENDS.md.
export class Social {
  #pages = new Map();      // by account, a set of { socket, account, address, since, talk }
  #circles = new Map();    // by account, as the store has it
  #said = new Map();       // the last word on where an account is, as text
  #gone = new Map();       // when the last page of an account went
  #invites = new Map();    // by id
  #again = new Map();      // when somebody can invite a friend again, by the ids of both
  #asks = new Map();       // buckets by account
  #lookedAt = 0;
  #checkedAt = 0;

  constructor({ hub, store, limits = {} }) { Object.assign(this, { hub, store, limits: { ...LIMITS, ...limits } }); }

  get size() { let n = 0; for (const pages of this.#pages.values()) n += pages.size; return n; }

  // ---- pages ----

  admits(address) {
    let same = 0;
    for (const pages of this.#pages.values()) for (const page of pages) if (page.address === address) same++;
    return same < this.limits.address && this.size < this.limits.pages;
  }

  // A page has called. `version` is the one it speaks. Returns null when it has been hung up on.
  open(socket, address, account, version) {
    const now = this.hub.now(), no = (code) => { socket.close(code); return null; };
    if (version !== VERSION) return no(CLOSED.version);
    if (!account?.still()) return no(CLOSED.stranger);
    const { id } = account, pages = this.#pages.get(id) ?? new Set();
    if (pages.size >= this.limits.each) return no(CLOSED.many);
    const page = { socket, address, account, since: now, talk: bucket(this.limits.talk, now) };
    this.#pages.set(id, pages.add(page));
    this.#gone.delete(id);
    const where = this.#where(), friends = [...this.#circle(id)].filter(([, as]) => as === 'friend').map(([other]) => [other, this.#status(other, where.get(other))]);
    this.#tell(page, { type: 'social', now, friends: Object.fromEntries(friends), invites: [...this.#invites.values()].filter((i) => i.to === id && !i.taken).map((i) => this.#shown(i)) });
    return page;
  }

  close(page) {
    const { id } = page.account, pages = this.#pages.get(id);
    if (!pages?.delete(page) || pages.size) return;
    this.#pages.delete(id);
    this.#gone.set(id, this.hub.now());
    // When the server stops, the books may be closed already.
    try { this.store.left(id); } catch (error) { this.hub.oops('a friend who left', error); }
  }

  // Everything a page can say here. The rest it says where it races.
  receive(page, data, binary) {
    const now = this.hub.now(), message = !binary && take(page.talk, now) ? readMessage(data) : null;
    try {
      if (message?.type === 'ping') this.#tell(page, { type: 'pong', t: message.t, now });
      else if (message?.type === 'answer') this.#answer(page, message);
    } catch (error) { this.hub.oops('an answer to a friend', error); }
  }

  stop() { for (const pages of [...this.#pages.values()]) for (const page of [...pages]) page.socket.close(1001); }

  // ---- friends ----

  // The same as in the store, and both sides hear of it.
  ask(id, other) {
    const result = this.store.ask(id, other);
    if (result.done === 'sent') this.#news(id, other, 'asked');
    if (result.done === 'friends') this.#befriended(id, other);
    return result;
  }

  accept(id, other) {
    const result = this.store.accept(id, other);
    if (result.done) this.#befriended(id, other);
    return result;
  }

  decline(id, other) { return this.#apart(id, other, this.store.decline(id, other)); }
  unfriend(id, other) { return this.#apart(id, other, this.store.unfriend(id, other)); }

  // Deletes an account. Whoever had to do with it hears that their lists have changed.
  erase(id) {
    const others = [...this.#circle(id).keys()];
    this.store.erase(id);
    for (const page of this.#pages.get(id) ?? []) page.socket.close(CLOSED.stranger);
    for (const other of others) this.#apart(id, other, true);
    for (const cache of [this.#circles, this.#said, this.#asks]) cache.delete(id);
  }

  // Where somebody is, for their friends: { state, code, count, max, mode, joinable }. `code` is only there when a friend can go
  // there without being asked.
  place(id) { return this.#status(id, this.#where().get(id)); }

  // From the lobby, the party or the verdict: `seat` is the number of somebody's seat there.
  befriend(person, seat) {
    const { client } = person, from = client.account, other = this.#neighbours(person).get(seat);
    if (!other) return;
    const result = !from?.still() ? { no: 'guest' } : this.#may(from.id) ? this.ask(from.id, other) : { no: 'often' };
    this.hub.tell(client, { type: 'befriended', id: seat, ...result, ...(result.no && { text: NO_FRIEND[result.no] }) });
  }

  #befriended(id, other) {
    this.#news(id, other, 'accepted');
    // Each of them may see where the other is from now on.
    const where = this.#where();
    for (const [a, b] of [[id, other], [other, id]]) this.#tellAll(a, { type: 'presence', id: b, status: this.#status(b, where.get(b)) });
  }

  // `why` is for the one who did not do it, and what they are told about the other.
  #news(id, other, why) {
    this.#forget(id, other);
    const { name, color, look } = this.store.friend(id) ?? {};
    this.#tellAll(other, { type: 'friends', why, who: { id, name, color, look } });
    this.#tellAll(id, { type: 'friends', why: 'changed' });
  }

  #apart(id, other, changed) {
    if (!changed) return changed;
    this.#forget(id, other);
    for (const invite of this.#invites.values()) if ([invite.from, invite.to].includes(id) && [invite.from, invite.to].includes(other)) this.#withdraw(invite);
    for (const one of [id, other]) this.#tellAll(one, { type: 'friends', why: 'changed' });
    return changed;
  }

  // Everybody somebody has to do with. It is asked for all the time, so it is kept until something about it changes.
  #circle(id) {
    let circle = this.#circles.get(id);
    if (!circle) this.#circles.set(id, circle = this.store.circle(id));
    return circle;
  }

  #forget(...ids) { for (const id of ids) this.#circles.delete(id); }

  #may(id) {
    const now = this.hub.now(), left = this.#asks.get(id) ?? bucket(this.limits.ask, now);
    this.#asks.set(id, left);
    return take(left, now);
  }

  // ---- who is where ----

  // The seats of every account that has one.
  #where() {
    const where = new Map();
    for (const person of this.hub.people.values()) if (person.pilot) where.set(person.pilot, [...(where.get(person.pilot) ?? []), person]);
    return where;
  }

  #status(id, people = []) {
    const [best] = people.map((person) => this.#spot(person)).sort((a, b) => WORTH.indexOf(a.state) - WORTH.indexOf(b.state));
    const here = best || this.#pages.has(id) || this.hub.now() - (this.#gone.get(id) ?? -Infinity) < GRACE_MS;
    return best ?? (here ? { state: 'online' } : { state: 'offline' });
  }

  #spot(person) {
    const { room } = person, place = this.#placeOf(person);
    if (room?.ranked) return { state: 'racing', mode: room.mode, joinable: false };
    if (!place) return { state: 'online' };
    const { kind, code, count, max, mode, party } = place, free = count < max;
    if (kind === 'room') return { state: RESTING.includes(room.phase) ? 'lobby' : 'racing', ...(free && { code }), count, max, joinable: free };
    // Somebody who is alone in solo would be pulled out of it, and a search would be called off, so those are left in peace.
    const joinable = free && party.open && party.since === null && (mode === 'team' || count > 1);
    return { state: 'party', ...(joinable && { code }), count, max, mode, open: party.open, joinable };
  }

  // Where somebody could bring a friend, or null.
  #placeOf({ room, party }) {
    if (room) return room.ranked ? null : { kind: 'room', code: room.code, count: room.people.length, max: SEATS, mode: null };
    return party ? { kind: 'party', code: party.code, count: party.members.length, max: SQUAD, mode: party.mode, party } : null;
  }

  // The accounts at the other seats of the place somebody is in, by seat. In a ranked race also of those who have left it.
  #neighbours({ room, party, pilot }) {
    const seats = room?.ranked ? room.racers.map(({ id, account }) => [id, account])
      : room ? room.people.map(({ id }) => [id, this.hub.byId.get(id)?.pilot]) : (party?.members ?? []).map(({ person }) => [person.id, person.pilot]);
    return new Map(seats.filter(([, account]) => account && account !== pilot));
  }

  tick() {
    const now = this.hub.now();
    if (now - this.#lookedAt < LOOK_MS) return;
    this.#lookedAt = now;
    if (now - this.#checkedAt > CHECK_MS) this.#check(now);
    const where = this.#where();
    for (const id of new Set([...this.#said.keys(), ...this.#pages.keys(), ...where.keys()])) this.#follow(id, where.get(id));
    for (const invite of this.#invites.values()) this.#look(invite, now, where);
    for (const people of where.values()) for (const person of people) if (person.client) this.#introduce(person);
    for (const [id, at] of this.#gone) if (now - at > GRACE_MS) this.#gone.delete(id);
  }

  // Tells the friends of an account when it is somewhere else.
  #follow(id, people) {
    const status = this.#status(id, people), said = JSON.stringify(status);
    if (this.#said.get(id) === said) return;
    if (status.state === 'offline') {
      this.#said.delete(id);
      status.seenAt = Math.round(this.hub.now());
    } else this.#said.set(id, said);
    for (const [other, as] of this.#circle(id)) if (as === 'friend') this.#tellAll(other, { type: 'presence', id, status });
    if (status.state === 'offline') this.#circles.delete(id);
  }

  // Tells somebody which of the seats around them belong to accounts, and what they have to do with those. Only the accounts of
  // friends are named, who are known by them anyway. The others stay a secret.
  #introduce(person) {
    const { room, party, pilot } = person, circle = this.#circle(pilot), around = [...this.#neighbours(person)], code = (room ?? party)?.code ?? null;
    const seats = Object.fromEntries(around.map(([seat, account]) => [seat, circle.get(account) ?? 'new'])), friends = around.map(([, account]) => account).filter((account) => circle.get(account) === 'friend');
    const faces = JSON.stringify([code, seats, friends]), before = person.faces;
    if (before === faces) return;
    person.faces = faces;
    if (code && (before || around.length)) this.hub.tell(person.client, { type: 'pilots', code, seats, friends });
  }

  // Pages whose session has ended, for example in another tab, and buckets that have filled up again.
  #check(now) {
    this.#checkedAt = now;
    for (const pages of [...this.#pages.values()]) for (const page of [...pages]) if (!page.account.still()) page.socket.close(CLOSED.stranger);
    for (const [id, { at }] of this.#asks) if (now - at > 120000) this.#asks.delete(id);
    for (const [pair, until] of this.#again) if (now > until) this.#again.delete(pair);
  }

  // ---- invitations ----

  // Asks a friend to where `person` is. An invitation is a pass as well: it opens a party that its leader keeps closed.
  invite(person, to) {
    const { client } = person, { hub } = this, now = hub.now(), from = client.account, place = this.#placeOf(person);
    const no = (why, more) => hub.tell(client, { type: 'invite-no', to, why, text: WHY[why], ...more });
    if (!from?.still()) return no('guest');
    if (this.#circle(from.id).get(to) !== 'friend') return no('strangers');
    if (!place) return no('nowhere');
    const pair = `${from.id} ${to}`, until = this.#again.get(pair) ?? 0, seats = this.#where().get(to) ?? [];
    if (now < until) return no('soon', { until });
    if (place.count >= place.max) return no('full');
    if (place.party && !place.party.open && place.party.leader.person !== person) return no('closed');
    // A page whose line has just dropped gets the invitation when it calls again.
    if (this.#status(to, seats).state === 'offline') return no('offline');
    if (seats.some((other) => this.#placeOf(other)?.code === place.code)) return no('there');
    if (!this.#may(from.id)) return no('often');
    // One from each friend at a time: the last one is where they are now.
    for (const old of this.#invites.values()) if (old.from === from.id && old.to === to) this.#withdraw(old);
    if ([...this.#invites.values()].filter((i) => i.to === to).length >= INVITE.most) return no('busy');
    const invite = { id: randomBytes(9).toString('base64url'), from: from.id, to, person, kind: place.kind, code: place.code, expiresAt: now + INVITE.ms, taken: null, shown: '' };
    this.#invites.set(invite.id, invite);
    this.#again.set(pair, now + INVITE.again);
    this.#show(invite);
    hub.tell(client, { type: 'invite-sent', to, until: now + INVITE.again });
  }

  // Whether an account was asked into the party with this code.
  invited(id, code) { return [...this.#invites.values()].some((i) => i.to === id && i.kind === 'party' && i.code === code); }

  // What the one who was asked gets to see.
  #shown({ id, from, person, kind, code, expiresAt }) {
    const { soloRank = null, teamRank = null } = this.store.friend(from) ?? {}, { mode = null, count = 0, max = SEATS } = this.#placeOf(person) ?? {}, { name, color, look } = person;
    return { id, from: { id: from, name, color, look, rank: mode === 'team' ? teamRank ?? soloRank : soloRank ?? teamRank }, kind, code, mode, count, max, expiresAt };
  }

  // Sent again when something about it has changed, under the same id.
  #show(invite) {
    const shown = this.#shown(invite), said = JSON.stringify(shown);
    if (invite.shown === said) return;
    invite.shown = said;
    this.#tellAll(invite.to, { type: 'invited', invite: shown });
  }

  // An invitation ends with the place it is for, when its sender leaves it, when it has been taken up, or by itself.
  #look(invite, now, where) {
    const { person, to, code, expiresAt, taken } = invite, here = this.hub.people.get(person.token) === person && this.#placeOf(person)?.code === code;
    const there = (where.get(to) ?? []).some((other) => this.#placeOf(other)?.code === code);
    if (!here || there || now > expiresAt || (taken && now - taken > ON_THE_WAY_MS)) this.#withdraw(invite);
    else if (!taken) this.#show(invite);
  }

  #withdraw({ id, to, taken }) {
    this.#invites.delete(id);
    if (!taken) this.#tellAll(to, { type: 'uninvited', id });
  }

  #answer(page, { id, join }) {
    const invite = this.#invites.get(id);
    if (!invite || invite.to !== page.account.id || invite.taken) return;
    const now = this.hub.now(), { person, from, to } = invite, { name = null } = this.store.friend(to) ?? {}, until = now + INVITE.refused;
    // The other pages of the same account put it away. A pass stays good until they are there.
    this.#tellAll(to, { type: 'uninvited', id });
    if (join) invite.taken = now;
    else {
      this.#invites.delete(id);
      this.#again.set(`${from} ${to}`, until);
    }
    if (person.client && person.pilot === from) this.hub.tell(person.client, { type: 'invite-answer', to, name, join, ...(!join && { until }) });
  }

  // ---- what goes out ----

  #tellAll(id, message) { for (const page of this.#pages.get(id) ?? []) this.#tell(page, message); }

  #tell({ socket }, message) {
    if (socket.bufferedAmount > this.hub.limits.stuck) return socket.kill();
    socket.send(JSON.stringify(message));
  }
}
