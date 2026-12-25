import { cleanLook } from '../src/net/looks.js';
import { ALLOWS, BOT_LEVELS, CHAT, COLORS, CUP_RACES, MOTION, PHASES, RANDOM_MAP, SEATS, drawMap, mayChat, packMotion, unpackMotion } from '../src/net/protocol.js';
import { BOT_NAMES, castBots, dressBot } from './bots.js';
import { Race } from './Race.js';

const READY_MS = 3000;    // from everyone being ready to the start
const SKIP_MS = 600;      // from everyone being ready to the end of the results
const JOIN_MS = 8000;     // a newcomer gets at least this long to vote
const LOBBY_CAP = 40000;  // but newcomers cannot hold a lobby open for longer than this
const BUILD_MS = 60000;   // a map we still do not have by then is broken
const GRACE_MS = 400;     // a finish on the last tick may still be on its way
const EMOTE_MS = 400;
const CHAT_SLACK_MS = 1500;
const FIELD = 6, FEWEST_BOTS = 3, FIRST_BOT = 240;

// Every phase: what happens on entering it, when it ends, what comes next. `ends` gives server time or null and is
// worked out from the state each time, so no timer can go stale. `done` lets a phase end early or hold it.
export const PHASE = {
  lobby: {
    next: 'draw',
    enter(room) {
      if (room.cup.over) for (const p of room.players.values()) p.points = p.wins = 0;
      room.cup = { race: room.cup.over ? 1 : room.cup.race + 1, over: false };
      for (const p of room.players.values()) Object.assign(p, { ready: p.bot, vote: null, racing: false });
      Object.assign(room, { map: null, tied: null, race: null, startAt: null, grid: [], results: [], awards: [], readyAt: null });
      room.crew();
    },
    ends(room) {
      const timed = room.open || room.cup.race > 1;
      const end = Math.min(timed ? room.since + room.phases.lobby.ms : Infinity, (room.readyAt ?? Infinity) + READY_MS);
      if (end === Infinity) return null;
      return room.open ? Math.max(end, Math.min(room.joinedAt + JOIN_MS, room.since + LOBBY_CAP)) : end;
    },
    tick(room, now) { room.botsVote(now); },
  },
  draw: {
    next: 'load',
    enter(room) {
      room.round++;
      const { map, tied } = drawMap(room.tally().leaders, room.levels.maps, room.last, (list) => room.pick(list));
      room.map = room.last = map;
      room.tied = tied;
      for (const p of room.players.values()) p.racing = true;
    },
    ends: (room) => room.since + room.phases.draw.ms,
  },
  load: {
    next: 'grid',
    // The grid is drawn here, because the games build the map around their own slot. `ready` now says who has built it.
    enter(room) {
      const racers = [...room.players.values()].filter((p) => p.racing), lot = new Map(racers.map((p) => [p, room.random()]));
      racers.sort((a, b) => (room.cup.race > 1 ? a.points - b.points : 0) || lot.get(a) - lot.get(b));
      room.grid = racers.map((p) => p.id);
      for (const p of racers) p.ready = p.bot || p.loaded === room.round;
    },
    ends: (room) => room.since + room.phases.load.ms,
    tick(room, now) { if (!room.levels.get(room.map) && now > room.since + BUILD_MS) room.go('lobby', now); },
    // Our own copy of the map has to be there too. That only matters right after the server starts.
    done: (room, late) => Boolean(room.levels.get(room.map)) && (late || room.people.every((p) => !p.racing || !p.online || p.ready)),
  },
  grid: {
    next: 'race',
    enter(room, now) {
      // Someone who left while loading leaves their slot empty.
      const racers = room.grid.map((id, slot) => ({ id, slot, player: room.players.get(id) })).filter((r) => r.player);
      const cast = castBots(room.bots === 'off' ? 'mixed' : room.bots, racers.filter((r) => r.player.bot).length, room.random);
      room.startAt = now + room.phases.grid.ms;
      room.race = new Race({
        level: room.levels.get(room.map), startAt: room.startAt, limit: room.phases.race.ms, now, random: room.random, items: room.allows.items,
        racers: racers.map(({ id, slot, player }) => ({ id, slot, character: player.bot ? cast.pop() : null })),
        emit: (message) => room.toAll(message), tell: (id, message) => room.send([id], message),
      });
      for (const p of room.people) if (!p.online) room.race.drop(p.id);
    },
    ends: (room) => room.startAt,
    tick: (room, now) => room.fly(now),
  },
  race: {
    next: 'results',
    enter() {},
    ends: (room) => room.race.endsAt,
    grace: GRACE_MS,
    done: (room, late) => late || room.race.over,
    tick: (room, now) => room.fly(now),
  },
  results: {
    next: 'lobby',
    enter(room) {
      room.results = room.race.results();
      room.awards = room.race.awards();
      for (const p of room.players.values()) p.ready = p.bot;
      room.readyAt = null;
      room.cup = { race: room.cup.race, over: room.cup.race >= CUP_RACES };
      for (const { id, place, time, gained } of room.results) {
        const p = room.players.get(id);
        if (!p) continue;
        p.points += gained;
        if (place === 1 && time !== null) p.wins++;
      }
      room.flown(room);
    },
    // Nobody has to sit through it: once everyone is ready the vote opens.
    ends: (room) => Math.min(room.since + room.phases.results.ms, (room.readyAt ?? Infinity) + SKIP_MS),
  },
};

const RACING = ['grid', 'race'];

// In a race everyone wears their colour, so nobody else needs to know about `duo`.
export const worn = (look) => { const { duo, ...seen } = cleanLook(look); return seen; };

// What people say to each other. `place` is a room, or a party in Ranked. A chat message carries the code of its place, because
// the lines of each are numbered from 1 and a page can go from one to the other while something is on its way.
export const TALK = {
  emote: {
    run(place, p, { index }, now) {
      if (now - p.emotedAt < EMOTE_MS) return;
      p.emotedAt = now;
      place.toAll({ type: 'emote', id: p.id, index });
    },
  },
  // A line carries its writer's name and colour, because they may be gone by the time someone reads it.
  chat: {
    run(place, p, { text }, now) {
      if (!mayChat(p.chatted, now, CHAT_SLACK_MS)) return place.send([p.id], { type: 'hush', code: place.code, text });
      const line = { n: ++place.lastLine, id: p.id, name: p.name, color: p.color, text };
      place.lines = [...place.lines, line].slice(-CHAT.keep);
      place.toAll({ type: 'chat', code: place.code, lines: [line] });
    },
  },
};
// What was said so far, for somebody who has just come or is back. The game skips the lines it already has, by their number.
export const recall = (place, id) => { if (place.lines.length) place.send([id], { type: 'chat', code: place.code, lines: place.lines, old: true }); };

// What a player may say, and in which phases it means anything. Everything else is ignored.
const HEARD = {
  profile: { run(room, p, { name, color, look }) { p.name = name || p.name; p.look = worn(look); room.tint(p, color); } },
  vote: { in: ['lobby'], run(room, p, { map }) { if (map === null || map === RANDOM_MAP || room.levels.maps.includes(map)) p.vote = map; } },
  ready: { in: ['lobby', 'results'], run(room, p, { on }) { p.ready = on; } },
  option: { run(room, p, { bots }) { if (p === room.host && BOT_LEVELS.includes(bots)) { room.bots = bots; room.crew(); } } },
  // Only in the lobby, so the rules of a race never change under it.
  allow: { in: ['lobby'], run(room, p, { what, on }) { if (p === room.host && ALLOWS.includes(what)) room.allows = { ...room.allows, [what]: on }; } },
  start: { in: ['lobby'], run(room, p, _, now) { if (p === room.host && !room.open) room.go('draw', now); } },
  loaded: { run(room, p, { round }) { if (round === room.round) { p.loaded = round; if (room.phase === 'load') p.ready = true; else if (RACING.includes(room.phase)) room.race.resume(p.id); } } },
  gate: { in: RACING, run: (room, p, m, now) => room.race.gate(p.id, m, now) },
  finish: { in: RACING, run: (room, p, m, now) => room.race.finish(p.id, m, now) },
  grab: { in: RACING, run: (room, p, m, now) => room.race.grab(p.id, m, now) },
  use: { in: RACING, run: (room, p, m) => room.race.use(p.id, m) },
  blocked: { in: RACING, run: (room, p, m) => room.race.blocked(p.id, m) },
  ...TALK,
};

// One room. `send(ids, message)` delivers an object as JSON, or an ArrayBuffer as motion.
// Whatever happens, the room says so by sending its whole state whenever that state is no longer what it last sent.
export class Room {
  #said = '';

  // `first` is the phase it begins with. A match seats its racers before it begins, so it leaves that to itself.
  // `flown(room)` hears of every race that is over.
  constructor({ code, open, levels, send, now, random = Math.random, phases = PHASES, first = 'lobby', flown = () => {} }) {
    Object.assign(this, { code, open, levels, send, now, random, phases, flown });
    this.players = new Map();   // people and bots by id, in the order they came
    this.round = 0;
    this.bots = 'mixed';
    this.allows = Object.fromEntries(ALLOWS.map((what) => [what, true]));
    this.last = null;
    this.lead = undefined;      // the host as of the last word from the room
    this.lines = [];
    this.lastLine = 0;
    this.cup = { race: 0, over: false };
    this.joinedAt = now();
    if (first) this.go(first, now());
  }

  // What happens in each phase. A match has a plan of its own.
  get plan() { return PHASE; }

  // ---- who is here ----

  get people() { return [...this.players.values()].filter((p) => !p.bot); }
  get full() { return this.people.length >= SEATS; }
  // The one who has been here longest. Someone who dropped is passed over until they are back.
  get host() { const { people } = this; return people.find((p) => p.online) ?? people[0]; }

  // `chatted` comes with the person, so that leaving and coming back does not start the count again.
  add(id, { name, color, look, bot = false, chatted = [] }) {
    const p = { id, name, color: null, look: worn(look), bot, ready: bot, vote: null, points: 0, wins: 0, online: true, racing: false, loaded: 0, emotedAt: 0, chatted, votesAt: null };
    this.players.set(id, p);
    this.tint(p, color);
    return p;
  }

  join(id, { name, color, look, chatted }) {
    if (this.players.has(id)) return this.back(id);
    this.add(id, { name, color, look, chatted });
    this.joinedAt = this.now();
    this.crew();
    this.#sync();
    recall(this, id);
  }

  // The connection is lost, the seat is not.
  drop(id) {
    const p = this.players.get(id);
    if (!p) return;
    p.online = false;
    this.race?.drop(id);
    this.#sync();
  }

  back(id) {
    const p = this.players.get(id);
    if (!p) return;
    p.online = true;
    if (!this.#sync()) this.send([id], this.state());
    recall(this, id);
    this.race?.back(id, this.now());
  }

  leave(id) {
    if (!this.players.delete(id)) return;
    this.race?.leave(id);
    this.crew();
    this.#sync();
  }

  // Bots take the seats that people leave free, and only come and go in the lobby.
  crew() {
    if (this.phase !== 'lobby') return;
    const people = this.people.length, bots = [...this.players.values()].filter((p) => p.bot);
    const want = this.bots === 'off' || !people ? 0 : Math.min(SEATS - people, Math.max(FEWEST_BOTS, FIELD - people));
    for (const p of bots.splice(want)) this.players.delete(p.id);
    for (let n = bots.length; n < want; n++) {
      const names = new Set([...this.players.values()].map((p) => p.name));
      let id = FIRST_BOT;
      while (this.players.has(id)) id++;
      this.add(id, { name: this.pick(BOT_NAMES.filter((name) => !names.has(name))), color: null, look: dressBot((list) => this.pick(list)), bot: true });
    }
    for (const p of bots) this.tint(p, p.color);
  }

  // Gives `p` the colour they want if nobody else has it. In the lobby bots step aside for people.
  tint(p, wanted) {
    const others = [...this.players.values()].filter((o) => o !== p), used = new Set(others.map((o) => o.color));
    const people = new Set(others.filter((o) => !o.bot).map((o) => o.color));
    const yields = !p.bot && this.phase === 'lobby', taken = yields ? people : used;
    const free = (set) => COLORS.map((c) => c.id).filter((id) => !set.has(id));
    const first = p.bot ? this.pick(free(used)) : free(used)[0];
    p.color = wanted !== null && !taken.has(wanted) ? wanted : p.color !== null && !taken.has(p.color) ? p.color : first ?? free(people)[0] ?? 0;
    if (yields) for (const o of others) if (o.bot && o.color === p.color) this.tint(o, null);
  }

  // ---- votes ----

  // Only people decide.
  tally() {
    const votes = new Map();
    for (const { vote } of this.people) if (vote !== null) votes.set(vote, (votes.get(vote) ?? 0) + 1);
    const most = Math.max(...votes.values());
    return { votes, leaders: [...votes.keys()].filter((map) => votes.get(map) === most) };
  }

  // Once the people have one favourite, bots cheer for it a moment later. While people are level they keep out of it,
  // so what the lobby shows never disagrees with what is drawn.
  botsVote(now) {
    const { leaders } = this.tally(), favourite = leaders.length === 1 ? leaders[0] : null;
    for (const p of this.players.values()) {
      if (!p.bot || (favourite && p.vote === favourite)) continue;
      p.vote = null;
      p.votesAt = favourite ? p.votesAt ?? now + 500 + this.random() * 3000 : null;
      if (favourite && now >= p.votesAt) { p.vote = favourite; p.votesAt = null; }
    }
  }

  pick(list) { return list[Math.floor(this.random() * list.length)]; }

  // ---- what comes in ----

  message(id, m) {
    const p = this.players.get(id), heard = HEARD[m.type];
    if (!p || !heard || (heard.in && !heard.in.includes(this.phase))) return;
    heard.run(this, p, m, this.now());
    this.#sync();
  }

  motion(id, bytes) {
    if (!RACING.includes(this.phase)) return;
    const snaps = unpackMotion(bytes, MOTION.up);
    if (snaps?.length === 1) this.race.move(id, snaps[0], this.now());
  }

  // ---- time ----

  tick() {
    const now = this.now();
    this.plan[this.phase].tick?.(this, now);
    this.#sync(now);
    const { ends, done, grace = 0, next } = this.plan[this.phase], end = ends(this);
    const late = end !== null && now >= end + grace;
    if (done ? done(this, late) : late) {
      this.go(next, now);
      this.#sync(now);
    }
  }

  go(phase, now) {
    this.phase = phase;
    this.since = now;
    this.plan[phase].enter(this, now);
  }

  fly(now) {
    this.race.step(now);
    const snaps = this.race.snapshots();
    if (snaps.length) this.toAll(packMotion(MOTION.down, snaps));
  }

  // ---- what goes out ----

  toAll(message) {
    const ids = this.people.filter((p) => p.online).map((p) => p.id);
    if (ids.length) this.send(ids, message);
  }

  state() {
    const { code, open, phase, round, bots, allows, map, tied, startAt, grid, results, awards } = this;
    return {
      type: 'room', code, open, host: this.host?.id ?? null, phase, round, endsAt: this.plan[phase].ends(this),
      cup: { race: this.cup.race, of: CUP_RACES, over: this.cup.over }, bots, allows, maps: this.levels.maps,
      players: [...this.players.values()].map(({ id, name, color, look, bot, ready, vote, points, wins, online, racing }) => ({ id, name, color, look, bot, ready, vote, points, wins, online, racing })),
      map, tied, startAt, grid, results, awards,
    };
  }

  // Returns whether there was anything new to say.
  #sync(now = this.now()) {
    // The host of a private lobby starts it by hand. Whoever takes over must not bring along a `ready` they cannot take back.
    const { host } = this;
    if (host !== this.lead) {
      if (host && this.lead && !this.open && this.phase === 'lobby') host.ready = false;
      this.lead = host;
    }
    if (this.phase === 'lobby' || this.phase === 'results') {
      const here = this.people.filter((p) => p.online);
      this.readyAt = here.length && here.every((p) => p.ready) ? this.readyAt ?? now : null;
    }
    const state = this.state(), said = JSON.stringify(state);
    if (said === this.#said) return false;
    this.#said = said;
    this.toAll(state);
    return true;
  }
}
