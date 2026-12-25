import { randomBytes } from 'node:crypto';
import { SEATS, VERSION } from '../src/net/protocol.js';
import { dressed, racePay } from '../src/net/shop.js';
import { newCode } from './codes.js';
import { bucket, take } from './limits.js';
import { readMessage } from './messages.js';
import { AWAY } from './Race.js';
import { Ranked } from './Ranked.js';
import { Room } from './Room.js';
import { Social } from './Social.js';

// Ids travel in one byte. People get 1 to 239 across the whole server, every room numbers its bots from 240.
const LAST_ID = 239;
export const LIMITS = {
  people: LAST_ID, rooms: 40,
  sockets: 24, roomsEach: 6,                // for one address: a class or an office can share one
  hello: 10000, idle: 15 * 60000,           // ms to say hello, ms without doing anything
  talk: { rate: 12, burst: 40 }, motion: { rate: 40, burst: 60 },
  abuse: { rate: 5, burst: 400 },           // refused messages before we hang up
  guess: { rate: 0.2, burst: 12 },          // wrong room codes from one address
  enter: { rate: 0.5, burst: 30 },          // rooms entered from one address, because everybody there is told each time
  behind: 32 * 1024, stuck: 1024 * 1024,    // unsent bytes at which motion is skipped, and at which we hang up
};
const ERRORS = {
  'no-room': 'No lobby has that code.',
  full: 'That lobby is full.',
  version: 'There is a new version. Reload the page.',
  busy: 'The race server is full. Try again in a minute.',
  often: 'Too many joins in a row. Wait a few seconds.',
  'account-required': 'Ranked needs an account. Sign in first.',
  'ranked-off': 'This server has no accounts, so there is no Ranked here.',
  'no-party': 'No party has that code.',
  'party-closed': 'That party is closed. Ask them to open it.',
  'party-full': 'That party is full.',
  'party-busy': 'Solo is flown alone. Leave your party first.',
  racing: 'Finish your race first.',
  kicked: 'You were taken out of the party.',
};
const steady = () => Math.round(performance.timeOrigin + performance.now()); // never jumps when the system clock is set
const JOINABLE = ['lobby', 'results'];
const SHARING = 180; // seconds: on a phone, sending the invite in another app cuts the line of a private lobby or a party
const RETURN = 60;   // seconds to come back to a ranked race
const CROSSING = 1500; // ms after a match in which a `leave` still is about that match: it was on its way, or somebody pressed twice

// Everyone who is connected, and every room. A `client` is one socket, a `person` is a seat that outlives it. The `pilot` of a
// person is the id of the account that came with their last socket, or null for a guest.
// `store` has the accounts, for Ranked, for friends and for pay, or is null.
export class Hub {
  constructor({ levels, now = steady, random = Math.random, log = console.log, phases, limits = {}, store = null, queue }) {
    Object.assign(this, { levels, now, random, log, phases, store, limits: { ...LIMITS, ...limits } });
    this.ranked = new Ranked({ hub: this, store, queue });
    this.social = store && new Social({ hub: this, store, limits: limits.social });
    this.clients = new Set();
    this.people = new Map();  // by token
    this.byId = new Map();
    this.rooms = new Map();   // by code
    this.lastId = 0;
    this.guesses = new Map();
    this.entries = new Map();
  }

  get stats() { return { rooms: this.rooms.size, players: [...this.clients].filter((c) => c.person).length }; }

  // ---- sockets ----

  admits(address) {
    let same = 0;
    for (const c of this.clients) if (c.address === address) same++;
    return same < this.limits.sockets && this.clients.size < this.limits.people + 20;
  }

  // socket: { send(data), close(code), kill(), bufferedAmount }. account: whose session came with it, { id, still() }, or null.
  open(socket, address, account = null) {
    const now = this.now(), client = { socket, address, account, person: null, since: now, abuse: bucket(this.limits.abuse, now), talk: bucket(this.limits.talk, now), motion: bucket(this.limits.motion, now) };
    this.clients.add(client);
    return client;
  }

  // The one door for everything a stranger can send. Nothing in here may throw.
  receive(client, data, binary) {
    if (!this.clients.has(client)) return;
    try {
      const now = this.now(), { person } = client;
      const allowed = take(binary ? client.motion : client.talk, now);
      const message = allowed && !binary ? readMessage(data) : null;
      if (!allowed || !(binary || message)) {
        if (!take(client.abuse, now)) this.#hangUp(client, 1008);
        return;
      }
      if (binary) return person?.room?.motion(person.id, data);
      if (message.type === 'ping') return this.tell(client, { type: 'pong', t: message.t, now });
      if (message.type === 'hello') return this.#hello(client, message);
      if (!person) return;
      if (message.type !== 'loaded') person.activeAt = now; // the game sends that one by itself
      const own = DOOR[message.type];
      if (own) own(this, person, message);
      else {
        if (message.type === 'profile') {
          message.look = this.#theirs(client, message.look);
          Object.assign(person, { name: message.name || person.name, color: message.color, look: message.look });
        }
        person.room?.message(person.id, message);
        // The lobby of Ranked goes on behind a match, but what is said in the match stays there.
        if (!person.room || message.type === 'profile') this.ranked.message(person, message);
      }
    } catch (error) {
      this.oops('message', error);
    }
  }

  // `done`: they closed it themselves and are not coming back, so the seat is free at once.
  close(client, done = false) {
    if (!this.clients.delete(client)) return;
    const { person } = client;
    if (!person) return;
    person.client = null;
    person.lostAt = this.now();
    if (done || !(person.room || person.party)) return this.#quit(person);
    if (person.room) this.#guard(person.room, () => person.room.drop(person.id));
    this.ranked.drop(person);
  }

  // Out of everything, and the seat is free.
  #quit(person) {
    if (person.room) this.leave(person);
    this.ranked.quit(person);
    this.#forget(person);
  }

  #hello(client, { v, token, name, color, look }) {
    if (client.person) return;
    if (v !== VERSION) {
      this.refuse(client, 'version');
      return this.#hangUp(client, 1000);
    }
    const kept = this.people.get(token);
    // A seat in Ranked is the account's. Whoever has the browser by now does not get it.
    const theirs = kept?.account && kept.account.id !== client.account?.id;
    this.#seat(client, kept && !theirs ? kept : this.#newPerson(client.address), { name, color, look: this.#theirs(client, look) });
  }

  // A look without anything that the account of this page has not bought, whatever the page says.
  #theirs({ account }, look) { return dressed(look, account && this.store ? this.store.owned(account.id) : []); }

  #seat(client, person, face) {
    const old = person?.client;
    if (!this.#welcome(client, person, face)) return;
    // The other tab goes on as somebody new. Hanging up on it would make it call back and take the seat again.
    if (old) {
      this.tell(old, { type: 'gone', reason: 'replaced' });
      this.#welcome(old, this.#newPerson(old.address), person);
    }
  }

  // The page of `client` goes on in the seat of `person`, and leaves the one it had.
  move(client, person) {
    const was = client.person, { name, color, look } = was;
    this.leave(was);
    was.client = null;
    this.#quit(was);
    this.#seat(client, person, { name, color, look });
  }

  #welcome(client, person, { name, color, look }) {
    client.person = person;
    if (!person) {
      this.refuse(client, 'busy');
      this.#hangUp(client, 1013);
      return false;
    }
    Object.assign(person, { client, name: name || person.name || `Flyer ${person.id}`, color, look, pilot: client.account?.id ?? null, activeAt: this.now(), faces: '' });
    if (person.account) person.account = client.account;
    this.tell(client, { type: 'welcome', id: person.id, token: person.token, v: VERSION, ...(person.room && { room: person.room.code }) });
    this.ranked.back(person);
    person.room?.back(person.id);
    // What the race that they are back in has brought them, in case it was said while nobody listened.
    if (person.earned && person.earned.room === person.room) this.tell(client, person.earned.message);
    return true;
  }

  // Tells somebody what a race has brought them. It is for them alone: what others own is nobody's business.
  earned(person, room, why, pay) {
    if (!pay?.earned) return;
    const message = { type: 'earned', why, ...pay };
    person.earned = { room, message };
    if (person.client) this.tell(person.client, message);
  }

  // A custom race is over. Whoever is home and signed in is paid, and more for each person they have beaten.
  #flown(room) {
    const { store } = this, home = room.results.filter(({ time }) => time !== null), people = room.results.map(({ id }) => this.byId.get(id)?.room === room);
    if (store) for (const { id, place } of home) {
      const person = this.byId.get(id), beaten = people.filter((is, i) => is && room.results[i].place > place).length;
      if (person?.room !== room || !person.pilot) continue;
      // Whatever goes wrong with the books, the race goes on.
      try { this.earned(person, room, 'race', store.raced(person.pilot, room.map, racePay({ home: true, beaten }))); } catch (error) { this.oops('paying for a race', error); }
    }
  }

  // Seats count against an address, not sockets, or cutting the line would be a way to hold many.
  #newPerson(address) {
    let same = 0;
    for (const p of this.people.values()) if (p.address === address) same++;
    const id = same < this.limits.sockets ? this.#newId() : 0;
    if (!id) return null;
    const person = { id, token: randomBytes(18).toString('base64url'), client: null, room: null, party: null, account: null, pilot: null, earned: null, address, chatted: [], sentHome: -Infinity };
    this.people.set(person.token, person);
    this.byId.set(id, person);
    return person;
  }

  #newId() {
    for (let i = 1; i <= LAST_ID; i++) {
      const id = ((this.lastId + i - 1) % LAST_ID) + 1;
      if (this.byId.has(id)) continue;
      return (this.lastId = id);
    }
    return 0;
  }

  #forget(person) {
    this.people.delete(person.token);
    this.byId.delete(person.id);
  }

  #hangUp(client, code) {
    this.close(client);
    client.socket.close(code);
  }

  // ---- rooms ----

  quick(person) {
    if (person.room?.open || !this.mayEnter(person)) return;
    const open = [...this.rooms.values()].filter((r) => r.open && !r.full && JOINABLE.includes(r.phase));
    const room = open.sort((a, b) => b.people.length - a.people.length)[0] ?? this.#newRoom(person, true);
    if (room) this.#enter(person, room);
  }

  create(person) {
    if (!this.mayEnter(person)) return;
    const room = this.#newRoom(person, false);
    if (room) this.#enter(person, room);
  }

  join(person, code) {
    const room = this.rooms.get(code);
    if (person.room && person.room === room) return;
    if (!this.knows(person, room, 'no-room')) return;
    if (room.full) return this.refuse(person.client, 'full');
    if (!this.mayEnter(person)) return;
    this.#enter(person, room);
  }

  // Whether the code somebody typed led to a `place`. Wrong ones run out, or a script could try them all.
  knows({ client, address }, place, no) {
    const now = this.now(), guess = this.guesses.get(address) ?? bucket(this.limits.guess, now), may = take(guess, now);
    if (may && place) { guess.left++; return true; }
    this.guesses.set(address, guess);
    this.refuse(client, may ? no : 'busy');
    return false;
  }

  // One that neither a room nor a party has, so nobody walks into the wrong place.
  newCode() { return newCode({ has: (code) => this.rooms.has(code) || this.ranked.parties.has(code) }, this.random); }

  mayEnter({ client, address }) {
    const entry = this.entries.get(address) ?? bucket(this.limits.enter, this.now());
    this.entries.set(address, entry);
    if (take(entry, this.now())) return true;
    this.refuse(client, 'often');
    return false;
  }

  // `leave` is about the match somebody is in, and in the lobby of Ranked about their party.
  depart(person) {
    if (person.room) this.leave(person);
    else if (this.now() - person.sentHome > CROSSING) this.ranked.leave(person);
  }

  leave(person, reason = 'left') {
    const { room } = person;
    if (!room) return;
    person.room = null;
    this.#guard(room, () => room.leave(person.id));
    if (!room.people.length) this.rooms.delete(room.code);
    if (person.client) this.#home(person, reason);
  }

  // Out of a room. Behind a match the lobby of Ranked has gone on, so they hear how it stands.
  #home(person, reason) {
    person.sentHome = this.now();
    this.tell(person.client, { type: 'gone', reason });
    this.ranked.back(person);
  }

  // What every room needs from here.
  get kit() { return { levels: this.levels, now: this.now, random: this.random, phases: this.phases, send: (ids, message) => this.send(ids, message) }; }

  // Opens a ranked match for these people. They hear of it at once. However long they waited, nobody of them is asleep.
  host(match, people) {
    this.rooms.set(match.code, match);
    for (const person of people) Object.assign(person, { room: match, activeAt: this.now() });
    this.#guard(match, () => match.tick());
  }

  // Puts a match away that has run its course.
  #close(match) {
    this.rooms.delete(match.code);
    for (const person of this.people.values()) {
      if (person.room !== match) continue;
      person.room = null;
      if (person.client) this.#home(person, match.verdict ? 'over' : 'void');
    }
  }

  #newRoom({ client, address }, open) {
    const mine = [...this.rooms.values()].filter((r) => r.owner === address).length;
    if (this.rooms.size >= this.limits.rooms || mine >= this.limits.roomsEach || !this.levels.maps.length) {
      this.refuse(client, 'busy');
      return null;
    }
    this.levels.warm();
    const room = new Room({ ...this.kit, code: this.newCode(), open, flown: (r) => this.#flown(r) });
    room.owner = address;
    this.rooms.set(room.code, room);
    return room;
  }

  #enter(person, room) {
    const old = person.room;
    this.ranked.quit(person);
    person.room = room;
    if (old) {
      this.#guard(old, () => old.leave(person.id));
      if (!old.people.length) this.rooms.delete(old.code);
    }
    this.#guard(room, () => room.join(person.id, person));
  }

  // A room that breaks is closed, and the others never notice.
  #guard(room, run) {
    try { run(); } catch (error) {
      this.oops(`room ${room.code}`, error);
      this.rooms.delete(room.code);
      for (const person of this.people.values()) {
        if (person.room !== room) continue;
        person.room = null;
        if (person.client) this.#home(person, 'closed');
        else if (!person.party) this.#forget(person);
      }
    }
  }

  oops(where, error) {
    const at = String(error?.stack ?? '').split('\n')[1]?.trim() ?? '';
    this.log(`race: error in ${where}: ${String(error?.message ?? error).replace(/\s+/g, ' ')} ${at}`);
  }

  // ---- time ----

  tick() {
    const now = this.now(), { hello, idle } = this.limits;
    for (const room of [...this.rooms.values()]) {
      this.#guard(room, () => room.tick());
      if (room.over) this.#close(room);
    }
    try { this.ranked.tick(); } catch (error) { this.oops('the queue', error); }
    try { this.social?.tick(); } catch (error) { this.oops('the friends', error); }
    for (const seen of [this.guesses, this.entries]) for (const [address, { at }] of seen) if (now - at > 120000) seen.delete(address);
    for (const client of [...this.clients]) if (!client.person && now - client.since > hello) this.#hangUp(client, 1008);
    for (const person of [...this.people.values()]) {
      if (!person.client) { if (now - person.lostAt >= this.#patience(person.room) * 1000) this.#quit(person); }
      else if (now - person.activeAt <= idle) continue;
      else if (person.room) this.leave(person, 'closed');
      else if (person.party) { this.ranked.quit(person); this.tell(person.client, { type: 'gone', reason: 'idle' }); }
    }
  }

  // Seconds a seat is kept for somebody whose line is down. Without a room it is a seat in the lobby of Ranked.
  #patience(room) { return !room || (!room.open && room.phase === 'lobby') ? SHARING : room.ranked ? RETURN : AWAY; }

  stop() {
    this.social?.stop();
    for (const client of [...this.clients]) {
      if (client.person?.room || client.person?.party) this.tell(client, { type: 'gone', reason: 'closed' });
      this.#hangUp(client, 1001);
    }
    this.rooms.clear();
    this.people.clear();
    this.byId.clear();
  }

  // ---- what goes out ----

  refuse(client, code, text = ERRORS[code]) { this.tell(client, { type: 'error', code, text }); }
  tell(client, message) { this.#push(client, JSON.stringify(message)); }

  send(ids, message) {
    const motion = message instanceof ArrayBuffer, data = motion ? message : JSON.stringify(message);
    for (const id of ids) {
      const client = this.byId.get(id)?.client;
      if (client && !(motion && client.socket.bufferedAmount > this.limits.behind)) this.#push(client, data);
    }
  }

  #push(client, data) {
    if (client.socket.bufferedAmount > this.limits.stuck) return client.socket.kill();
    client.socket.send(data);
  }
}

const DOOR = {
  quick: (hub, person) => hub.quick(person),
  create: (hub, person) => hub.create(person),
  join: (hub, person, { code }) => hub.join(person, code),
  leave: (hub, person) => hub.depart(person),
  ranked: (hub, person, message) => hub.ranked.enter(person, message),
  mode: (hub, person, message) => hub.ranked.mode(person, message),
  door: (hub, person, message) => hub.ranked.door(person, message),
  kick: (hub, person, message) => hub.ranked.kick(person, message),
  invite: (hub, person, { to }) => hub.social?.invite(person, to),
  befriend: (hub, person, { id }) => hub.social?.befriend(person, id),
};
