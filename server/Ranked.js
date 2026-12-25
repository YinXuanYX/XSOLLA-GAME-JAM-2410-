import { DEFAULT_BANNER } from '../src/net/banners.js';
import { COLORS } from '../src/net/protocol.js';
import { COOLDOWN, FIELD, MODES, POOL, QUEUE, SQUAD, TEAMS, freshMap, rankAt, reachAt, skillOf, strengthOf } from '../src/net/ranked.js';
import { rankedPay } from '../src/net/shop.js';
import { clamp } from '../src/core/noise.js';
import { BOT_NAMES, RATED, dressBot } from './bots.js';
import { Match } from './Match.js';
import { TALK, recall, worn } from './Room.js';

const LOOK_MS = 250;              // between two looks at the queue
const HOLD_MS = 8000;             // a search waits this long for a line that broke. Most come back within a second
const CLEAN_MS = 6 * 3600000;     // after this long without leaving a race again, it is forgotten
const FIRST_AI = 240;
const SPREAD = { solo: 110, team: 60 };   // points from the middle of a group of AI racers to the best of them
const LEAN = 250;                 // how far AI racers may be from the people to even out two sides
// Seconds until AI racers fill a match. RANKED_FILL is for trying things out.
const FILL = Number(process.env.RANKED_FILL) || QUEUE.fill;

const sizeOf = (parties) => parties.reduce((sum, p) => sum + p.members.length, 0);
// The people of these parties as the sums of Ranked want them.
const ratingsOf = (parties, mode) => parties.flatMap((p, party) => p.members.map((m) => ({ elo: m.card[mode].elo, party })));

// People who fly together and wait together, in the order they came. The first of them who is here leads.
// A `person` is a seat at the server, see Hub.js, and `card` is what the store knows about their account.
class Party {
  said = '';
  lines = [];
  lastLine = 0;
  members = [];
  open = true;
  since = null;                   // when the search began, or null
  found = null;                   // how it stands: { people, reach }

  constructor(code, mode, send) { Object.assign(this, { code, mode, send }); }

  get leader() { return this.members.find((m) => m.person.client) ?? this.members[0]; }
  get rating() { return strengthOf(ratingsOf([this], this.mode)); }
  get searching() { return this.since !== null && this.members.every((m) => m.person.client); }
  of(person) { return this.members.find((m) => m.person === person); }

  // Any change calls the search off, and whoever changed something says so again.
  halt() { this.since = null; for (const m of this.members) m.ready = false; }

  // What is said in here. Whoever is in a match would take it for something said there, and reads it when they are back.
  toAll(message) { this.send(this.members.filter((m) => !m.person.room).map((m) => m.id), message); }
}

class Member {
  ready = false;
  emotedAt = 0;

  constructor(person, card) { Object.assign(this, { person, card }); }
  get id() { return this.person.id; }
  get name() { return this.person.name; }
  get color() { return this.person.color; }
  get chatted() { return this.person.chatted; }
}

// Every way to put parties on two sides without breaking one up, as the side of each.
function waysToSplit(parties) {
  return Array.from({ length: 2 ** parties.length }, (_, way) => parties.map((_, i) => (way >> i) & 1))
    .filter((sides) => [0, 1].every((side) => sizeOf(parties.filter((_, i) => sides[i] === side)) <= SQUAD));
}

// The fairest of them: as many people on one side as on the other, then as strong.
function split(parties) {
  const cost = (sides) => {
    const [a, b] = [0, 1].map((side) => ratingsOf(parties.filter((_, i) => sides[i] === side), 'team'));
    return Math.abs(a.length - b.length) * 1e4 + (a.length && b.length ? Math.abs(strengthOf(a) - strengthOf(b)) : 0);
  };
  return waysToSplit(parties).reduce((best, sides) => (cost(sides) < cost(best) ? sides : best));
}

// The lobby, the parties and the queue of Ranked. `hub` knows the people and runs the rooms, `store` knows their accounts and
// is null on a server without them. Nothing in here trusts an account the page names: it comes with the socket.
export class Ranked {
  constructor({ hub, store, queue }) {
    Object.assign(this, { hub, store, queue: { ...QUEUE, fill: FILL, ...queue } });
    this.parties = new Map();     // by code
    this.seats = new Map();       // the person who sits here for an account
    this.rests = new Map();       // who has left races lately, by account: { times, at, until }
    this.matches = 0;
    this.lookedAt = 0;
  }

  get maps() { const all = this.hub.levels.maps, pool = POOL.filter((id) => all.includes(id)); return pool.length ? pool : all; }

  // ---- coming and going ----

  // Into the lobby: alone, back to where this account was, or to the party with `code`.
  enter(person, { mode, code }) {
    const { hub, store } = this, { client } = person, { account } = client;
    if (!store) return hub.refuse(client, 'ranked-off');
    const card = account?.still() ? store.card(account.id) : null;
    if (!card) return this.expel(person);
    // One account has one seat. This page takes it over, and the one that had it goes on as somebody new.
    const seat = this.seats.get(account.id);
    if (seat && seat !== person) { hub.move(client, seat); person = seat; }
    if (person.room && !person.party) hub.leave(person);
    hub.levels.warm();
    person.account = account;
    this.seats.set(account.id, person);
    if (person.party) person.party.of(person).card = card;
    else this.#sit(person, card, this.#newParty(mode ?? 'solo'));
    if (code && code !== person.party.code) this.#join(person, code);
    // The page says the mode it had. Somebody may have joined since, while its line was down.
    else if (mode && person.party.members.length === 1) this.mode(person, { mode });
    this.#show(person);
  }

  // Somebody without an account, or no longer with one. While they race the seat stays the account's, or it could take
  // another one and search for a second match.
  expel(person) {
    const { client, room } = person;
    if (!room?.ranked) this.quit(person);
    if (client) this.hub.refuse(client, 'account-required');
  }

  #newParty(mode) {
    const { hub } = this, code = hub.newCode(), party = new Party(code, mode, (ids, message) => hub.send(ids, message));
    this.parties.set(code, party);
    return party;
  }

  #sit(person, card, party) {
    person.party = party;
    party.halt();
    party.members.push(new Member(person, card));
    this.#say(party);
  }

  #join(person, code) {
    const { hub } = this, party = this.parties.get(code), no = (reason) => hub.refuse(person.client, reason);
    if (!hub.knows(person, party, 'no-party')) return;
    if (person.room) return no('racing');
    // The leader of a closed one can still ask friends in.
    if (!party.open && !hub.social.invited(person.pilot, party.code)) return no('party-closed');
    if (party.members.length >= SQUAD) return no('party-full');
    if (!hub.mayEnter(person)) return;
    const { card } = person.party.of(person);
    this.#rise(person);
    party.mode = 'team';
    this.#sit(person, card, party);
  }

  // Out of their party, and for now without one.
  #rise(person) {
    const { party } = person, member = party.of(person);
    party.members = party.members.filter((m) => m !== member);
    person.party = null;
    party.halt();
    if (party.members.length) this.#say(party); else this.parties.delete(party.code);
    return member;
  }

  // Out of a party with others, back to being alone. Whoever is alone by now stays: the others may have left in the same
  // moment, and nobody meant to leave Ranked by that. Closing the socket does.
  leave(person, code = null) {
    const { party } = person;
    if (!party) return;
    if (party.members.length > 1) this.#sit(person, this.#rise(person).card, this.#newParty(party.mode));
    this.#show(person);
    if (code && person.client) this.hub.refuse(person.client, code);
  }

  quit(person) {
    if (!person.party) return;
    this.#rise(person);
    this.seats.delete(person.account.id);
    person.account = null;
  }

  // The line is down. The seat stays, and a search waits a moment for them, see `tick`.
  drop({ party }) { if (party) this.#say(party); }

  back(person) {
    if (!person.party) return;
    this.#begin(person.party);
    this.#show(person);
  }

  // Everything about the party to one person, also when nothing has changed. What was said in it waits until they are out of
  // their match, as in `toAll`: this also runs when a line comes back in the middle of a race.
  #show(person) {
    const { party } = person;
    this.#say(party);
    this.hub.send([person.id], this.#state(party));
    if (!person.room) recall(party, person.id);
  }

  // ---- what people say ----

  mode(person, { mode }) {
    const { party } = person;
    if (!this.#leads(person) || mode === party.mode) return;
    if (mode === 'solo' && party.members.length > 1) return this.hub.refuse(person.client, 'party-busy');
    party.mode = mode;
    party.halt();
    this.#say(party);
  }

  door(person, { on }) {
    if (!this.#leads(person)) return;
    person.party.open = on;
    this.#say(person.party);
  }

  kick(person, { id }) {
    const other = person.party?.members.find((m) => m.id === id)?.person;
    if (other && other !== person && !other.room && this.#leads(person)) this.leave(other, 'kicked');
  }

  #leads(person) { return Boolean(person.party) && !person.room && person.party.leader.person === person; }

  message(person, message) {
    const { party } = person;
    if (!party) return;
    const member = party.of(person);
    if (message.type === 'ready') this.#ready(member, message.on);
    else TALK[message.type]?.run(party, member, message, this.hub.now());
    // Expelled just now, or somewhere else.
    if (person.party) this.#say(person.party);
  }

  // The search begins when everybody has said so and ends when somebody takes it back.
  #ready(member, on) {
    const { person } = member, { party, account } = person, now = this.hub.now();
    if (person.room) return;
    if (on && !account.still()) return this.expel(person);
    const until = this.#restOf(account.id, now);
    if (on && until) return this.hub.refuse(person.client, 'cooldown', `You left a ranked race. You can search again in ${Math.ceil((until - now) / 1000)} s.`);
    member.ready = on;
    if (on) this.#begin(party); else party.since = null;
  }

  // Everybody has said so and is here.
  #begin(party) {
    if (party.since !== null || !party.members.every((m) => m.ready && m.person.client && !m.person.room)) return;
    Object.assign(party, { since: this.hub.now(), found: { people: party.members.length, reach: reachAt(0, this.queue) } });
    this.lookedAt = 0;   // somebody may be waiting for them
  }

  #restOf(account, now) { const { until = 0 } = this.rests.get(account) ?? {}; return until > now ? until : null; }

  // ---- the queue ----

  tick() {
    const now = this.hub.now();
    if (now - this.lookedAt < LOOK_MS) return;
    this.lookedAt = now;
    for (const party of this.parties.values()) if (party.members.some((m) => m.ready && !m.person.client && now - m.person.lostAt > HOLD_MS)) party.halt();
    for (const mode of MODES) this.#pair(mode, now);
    for (const party of this.parties.values()) this.#say(party);
    for (const [account, { at }] of this.rests) if (now - at > CLEAN_MS) this.rests.delete(account);
  }

  // Whoever has waited longest goes first, and how long that is decides how far to look.
  #pair(mode, now) {
    const waiting = [...this.parties.values()].filter((p) => p.searching && p.mode === mode).sort((a, b) => a.since - b.since);
    for (const party of waiting) {
      // By now they may have a match, or have lost somebody and the search with them.
      if (!party.searching) continue;
      const waited = (now - party.since) / 1000, reach = reachAt(waited, this.queue), field = this.#gather(party, waiting.filter((p) => p.searching), reach);
      party.found = { people: sizeOf(field), reach };
      if (sizeOf(field) < FIELD && waited < this.queue.fill) continue;
      // One that cannot be made does not hold up the others, and is not tried again until they ask.
      try { this.#match(mode, field); } catch (error) {
        this.hub.oops('finding a match', error);
        for (const p of field) p.halt();
      }
    }
  }

  // A party and those nearest to it by rating, as many as a match holds.
  #gather(first, waiting, reach) {
    const { rating } = first, field = [first], near = waiting.filter((p) => p !== first).map((p) => [Math.abs(p.rating - rating), p]).filter(([off]) => off <= reach).sort(([a], [b]) => a - b);
    const fits = (parties) => (first.mode === 'team' ? waysToSplit(parties).length > 0 : sizeOf(parties) <= FIELD);
    for (const [, p] of near) {
      if (sizeOf(field) === FIELD) break;   // or hundreds who wait for a free room would hold up every race
      if (fits([...field, p])) field.push(p);
    }
    return field;
  }

  // Their search ends with it. While there is no room for one more match it goes on.
  #match(mode, parties) {
    const { hub, store } = this;
    if (hub.rooms.size >= hub.limits.rooms || !this.maps.length) return;
    const people = parties.flatMap((party) => party.members), team = mode === 'team', sides = team ? split(parties) : [];
    // They may have signed out in another tab while they waited.
    for (const { person } of people) if (!person.account.still()) return this.expel(person);
    const racers = parties.flatMap((party, i) => party.members.map(({ person, card }) => ({
      id: person.id, account: person.account.id, name: person.name, color: person.color, look: worn(person.look), team: team ? sides[i] : null, ai: false,
      party: party.members.length > 1 ? i : null, banner: card.banner, xp: card.xp, elo: card[mode].elo, games: card[mode].games, rank: card[mode].rank,
    })));
    racers.push(...this.#crew(racers, team));
    dye(racers);
    // Whoever left right after their own finish may be back before that race is filed.
    const map = freshMap(this.maps, people.map(({ person }) => [...new Set([person.flew, ...store.flown(person.account.id)])].filter(Boolean)), hub.random);
    for (const { person } of people) person.flew = map;
    hub.host(new Match({ ...hub.kit, number: ++this.matches, mode, map, racers, file: (match, order) => this.#file(match, order), fled: (account) => this.#fled(account) }), people.map((m) => m.person));
    for (const party of parties) { party.halt(); this.#say(party); }
  }

  // AI racers for the seats that are free, in groups that are spread out a little, so that there is somebody to chase and
  // somebody to hold off. Alone, each of the people has such a group around their own rating, however far apart they are. In a
  // team race one group fills each side and makes it as strong as the other.
  #crew(people, team) {
    const { random } = this.hub, names = new Set(people.map((r) => r.name)), crew = [];
    const pick = (list) => list[Math.floor(random() * list.length)];
    const group = (level, count, spread, side = null) => {
      for (let n = 0; n < count; n++) {
        const off = count > 1 ? (n / (count - 1) - 0.5) * 2 * spread : 0;
        // At the top there is nobody better to add, so the whole group moves down.
        const elo = Math.round(clamp(Math.min(level, RATED.most - spread) + off + (random() - 0.5) * 24, RATED.least, RATED.most)), name = pick(BOT_NAMES.filter((b) => !names.has(b)));
        names.add(name);
        crew.push({ id: FIRST_AI + crew.length, account: null, name, color: null, look: dressBot(pick), team: side, ai: true, party: null, banner: DEFAULT_BANNER, xp: null, elo, games: 0, rank: rankAt(elo) });
      }
    };
    if (team) {
      const sides = [0, 1].map((side) => people.filter((r) => r.team === side)), average = skillOf(people);
      const bonus = sides.map((side) => (side.length ? strengthOf(side) - skillOf(side) : 0)), goal = average + Math.max(...bonus);
      sides.forEach((side, i) => {
        const free = SQUAD - side.length, level = ((goal - bonus[i]) * SQUAD - (side.length && skillOf(side) * side.length)) / free;
        group(clamp(level, average - LEAN, average + LEAN), free, SPREAD.team, i);
      });
    } else {
      const free = FIELD - people.length;
      people.forEach(({ elo }, i) => group(elo, Math.ceil((free - i) / people.length), SPREAD.solo));
    }
    return crew;
  }

  // ---- what a match leaves behind ----

  #file(match, order) {
    const { hub, store } = this, { mode, map, score } = match;
    try {
      const filed = store.settle({ mode, map, score, racers: order.map((r) => {
        const { account, name, team, place, time, elo, delta, won, podium, good, left, earned, home } = r;
        return { player: account, name, team, place, time, elo, delta, won, podium, good, left, xp: earned, coins: account ? rankedPay({ place, home, won, left }) : 0 };
      }) });
      for (const [account, { pay }] of filed) {
        const person = this.seats.get(account), member = person?.party?.of(person);
        if (member) member.card = store.card(account) ?? member.card;
        if (person) hub.earned(person, match, 'ranked', pay);
      }
      return Object.fromEntries(order.filter((r) => filed.has(r.account)).map(({ id, account, left }) => {
        const { before, after, xp } = filed.get(account);
        return [id, { delta: after.elo - before.elo, before, after, xp, left }];
      }));
    } catch (error) {
      hub.oops('filing a ranked race', error);
      return {};
    }
  }

  // They have left a race that was not over. The next search has to wait, longer every time.
  #fled(account) {
    const now = this.hub.now(), last = this.rests.get(account), times = last && now - last.at < CLEAN_MS ? last.times + 1 : 1;
    this.rests.set(account, { times, at: now, until: now + COOLDOWN[Math.min(times, COOLDOWN.length) - 1] * 1000 });
  }

  // ---- what goes out ----

  #state({ code, mode, open, leader, members, since, found }) {
    const now = this.hub.now();
    return {
      type: 'party', code, mode, open, leader: leader.id, maps: this.maps,
      members: members.map(({ person: { id, name, color, look, client, room, account }, card: { banner, xp, solo, team }, ready }) => ({
        id, name, color, look, banner, xp, solo, team, ready, online: Boolean(client), racing: Boolean(room), rest: this.#restOf(account.id, now),
      })),
      queue: since === null ? null : { since, reach: Number.isFinite(found.reach) ? found.reach : null, found: found.people, fillsAt: since + this.queue.fill * 1000 },
    };
  }

  #say(party) {
    const state = this.#state(party), said = JSON.stringify(state);
    if (said === party.said) return;
    party.said = said;
    this.hub.send(party.members.map((m) => m.id), state);
  }
}

// In a team race everybody wears the colour of their side. Alone they keep their own, unless somebody before them has it.
function dye(racers) {
  const used = new Set();
  for (const r of racers) {
    if (r.team !== null) { r.color = TEAMS[r.team].color; continue; }
    if (r.color === null || used.has(r.color)) r.color = COLORS.find((c) => !used.has(c.id)).id;
    used.add(r.color);
  }
}
