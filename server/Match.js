import { ITEMS, VERDICT_MS } from '../src/net/protocol.js';
import { TEAM_POINTS, relicDeck, soloElo, teamElo, teamScore, teamWinner, xpFor } from '../src/net/ranked.js';
import { ratedBot } from './bots.js';
import { Race } from './Race.js';
import { PHASE, Room } from './Room.js';

const LOAD_MS = 25000;    // longer than in a custom lobby: a slow computer should not cost anybody a rank
const BUILD_MS = 60000;   // a map we still do not have by then is broken
const PODIUM = 3;

// Found, load, grid, race, results, and then it is over. Loading and racing are those of any other room.
const PLAN = {
  found: { next: 'load', enter() {}, ends: (match) => match.since + match.phases.found.ms },
  load: {
    ...PHASE.load,
    enter(match) { for (const p of match.players.values()) p.ready = p.bot || p.loaded === match.round; },
    ends: (match) => match.since + LOAD_MS,
    // Nobody can help it when the server lacks the map, so nothing is counted.
    tick(match, now) { if (!match.levels.get(match.map) && now > match.since + BUILD_MS) match.over = true; },
  },
  grid: {
    ...PHASE.grid,
    enter(match, now) {
      match.startAt = now + match.phases.grid.ms;
      match.race = new Race({
        level: match.levels.get(match.map), startAt: match.startAt, limit: match.phases.race.ms, now, random: match.random, fair: true, deck: match.deck,
        // Someone who left while loading leaves their slot empty.
        racers: match.grid.map((id, slot) => ({ slot, ...match.seat(id) })).filter(({ id }) => match.players.has(id))
          .map(({ id, slot, team, ai, elo }) => ({ id, slot, team, character: ai ? ratedBot(elo, match.random) : null })),
        emit: (message) => match.toAll(message), tell: (id, message) => match.send([id], message),
      });
      for (const p of match.people) if (!p.online) match.race.drop(p.id);
    },
  },
  race: PHASE.race,   // it waits for whoever has lost their line as well: they have a minute to come back
  results: { next: null, enter(match) { match.settle(); }, ends: (match) => match.since + VERDICT_MS },
};

// Nobody changes these once a match is on. What is left is what people say to each other and how they fly.
const DEAF = new Set(['profile', 'vote', 'option', 'allow', 'start']);

// One ranked race, from the moment it is found to its verdict: a room without a host, whose racers are fixed from the start.
//
// racers: [{ id, account, name, color, look, team, ai, party, banner, xp, elo, games, rank }], people and AI alike.
// file(match, order) writes the outcome down and returns the verdict by racer id. fled(account): somebody has left their race.
export class Match extends Room {
  constructor({ number, mode, map, racers, file, fled, ...rest }) {
    super({ ...rest, code: `#${number}`, open: false, first: null });
    Object.assign(this, { mode, map, racers, file, fled, round: number, over: false, score: null, winner: null, verdict: null });
    Object.assign(this, { tied: null, race: null, startAt: null, results: [], awards: [] });   // what a lobby begins with
    this.gone = [];            // ids of those who left their race, in that order
    this.deck = relicDeck(Object.keys(ITEMS), this.random);
    for (const r of racers) this.add(r.id, { ...r, bot: r.ai }).racing = true;
    this.grid = this.#lineUp();
    this.go('found', this.now());
  }

  get plan() { return PLAN; }
  get host() { return null; }
  get ranked() { return true; }
  seat(id) { return this.racers.find((r) => r.id === id); }

  // Colours are settled before, and nobody comes to fill a seat.
  tint(p, color) { p.color = color; }
  crew() {}

  // By lot. The sides of a team race stand in turns, so that each has as many of the good lanes.
  #lineUp() {
    const lot = this.racers.map(({ id, team }) => ({ id, team, n: this.random() })).sort((a, b) => a.n - b.n);
    if (this.mode === 'solo') return lot.map((r) => r.id);
    const [first, second] = [lot[0].team, 1 - lot[0].team].map((team) => lot.filter((r) => r.team === team));
    return first.flatMap((r, i) => [r.id, second[i].id]);
  }

  message(id, m) { if (!DEAF.has(m.type)) super.message(id, m); }

  leave(id) {
    if (!this.players.has(id)) return;
    if (this.#runs(id)) {
      this.gone.push(id);
      this.fled(this.seat(id).account);
    }
    super.leave(id);
    // Nobody is left to see the end, so this is it.
    if (!this.people.length) this.settle();
  }

  // Whether somebody still has a race to finish. After that they may go whenever they like.
  #runs(id) { return !this.verdict && !this.over && (this.race?.entries.get(id)?.time ?? null) === null; }

  tick() { if (!this.over) super.tick(); }

  go(phase, now) {
    if (phase) super.go(phase, now);
    else this.over = true;
  }

  // Everybody from first to last. Those who left come after all who did not, and whoever left first is last.
  #order() {
    const flown = this.race?.standings() ?? [], absent = this.racers.filter((r) => !flown.some((e) => e.id === r.id)).sort((a, b) => b.ai - a.ai);
    const all = [...flown.map((e) => ({ ...this.seat(e.id), time: e.time })), ...absent.map((r) => ({ ...r, time: null }))];
    const when = ({ id }) => { const at = this.gone.indexOf(id); return at < 0 ? this.racers.length : at; };
    for (const r of all) Object.assign(r, { home: r.time !== null, left: !r.ai && r.time === null && (this.gone.includes(r.id) || !this.players.get(r.id)?.online) });
    return [...all.filter((r) => !r.left), ...all.filter((r) => r.left).sort((a, b) => when(b) - when(a))];
  }

  // What the race did to everybody. It happens once, also when nobody stayed to see it.
  settle() {
    if (this.verdict || this.over) return;
    const team = this.mode === 'team', order = this.#order();
    this.score = team ? teamScore(order) : null;
    this.winner = team ? teamWinner(order) : null;
    const points = team ? teamElo(order, this.winner) : soloElo(order);
    order.forEach((r, i) => {
      r.place = i + 1;
      r.won = !r.left && (team ? r.team === this.winner : r.home && i === 0);
      r.podium = r.home && i < PODIUM;
      Object.assign(r, { good: team ? r.won : r.podium, delta: points.get(r.id) ?? 0, earned: r.ai ? 0 : xpFor(r) });
      if (r.left && !this.gone.includes(r.id)) this.fled(r.account);
    });
    this.results = order.map((r) => ({ id: r.id, place: r.place, time: r.time, gained: team && r.home ? TEAM_POINTS[r.place - 1] : 0 }));
    this.verdict = this.file(this, order);
  }

  state() {
    const { mode, racers, score, winner, verdict } = this, state = super.state(), sides = new Map(racers.map((r) => [r.id, r.team]));
    return {
      ...state, players: state.players.map((p) => ({ ...p, team: sides.get(p.id) })),
      ranked: { mode, racers: racers.map(({ account, games, ...shown }) => shown), score, winner, verdict },
    };
  }
}
