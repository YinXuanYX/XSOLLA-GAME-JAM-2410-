// A name, a look, best runs and an account that only live in the page, for dev/ui.html and dev/ranked.html. The names and runs
// are kept by the game's own code. Only the server is pretend.
//   &as=guest|in|asking|back|lost|cut|none|failed|ended   how the account stands. back: signed in and asking. cut: signed in without a line
//   &rows=0..100  &mine=3|400|0 (not on it)   the leaderboard   &wait=ms or never (how slow it is)   &mute (it does not answer)
//   &fresh (no runs yet)   &duo=0 (wears one colour)   &long (long names)   &elo=1168 (the rating in both modes of Ranked)
import { Profile } from '../src/game/profile.js';
import { Save, slotOf } from '../src/game/save.js';
import { CRESTS, SCARVES, SKINS } from '../src/net/looks.js';
import { PLACEMENTS, POOL, fresh, rankAt, teamScore, teamWinner } from '../src/net/ranked.js';

export const AS = {
  guest: ['out'], in: ['in', 'p3'], asking: ['asking'], back: ['asking', 'p3'], lost: ['lost'], cut: ['lost', 'p3'], none: ['none'], failed: ['out', null, 'google'], ended: ['out', null, 'ended'],
};
const NAMES = ['Kestrel', 'Mango Fox', 'Swift Heron', 'Rowdy Otter', 'Lynx', 'Tiny Comet', 'Quiet Gecko', 'Salty Pilot', 'Brave Kite', 'Stormy Falcon', 'Sleepy Mango', 'Lucky Lynx'];
const LONG = ['WWWWWWWWWWWWWW', 'Maximilian Wmm', 'Jörg-Åke 1234', 'Mmmmmmmmmmmmmm'];
const BEST = { 1: [36.42, 'gold'], '2b': [63.08, 'silver'], '4b': [5230, 'author'], 5: [51.9, 'gold'], 6: [55.11, 'silver'], 8: [62.77, 'bronze'], 9: [49.31, 'gold'], 10: [58.02, 'silver'] };
const lookOf = (i) => ({ skin: SKINS[(i * 11 + 7) % SKINS.length].id, crest: CRESTS[(i * 2 + 4) % 7].id, scarf: SCARVES[i % 6].id, duo: i % 3 === 0 });
const box = (first) => { const kept = new Map(Object.entries(first)); return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }; };

class Pretend {
  #ears = new Set();
  calls = [];

  constructor({ profile, save, courses, params }) {
    const [state, id = null, why = null] = AS[params.get('as')] ?? AS.guest;
    Object.assign(this, { profile, save, courses, state, id, why, rows: Number(params.get('rows') ?? 8), mine: Number(params.get('mine') ?? 3), wait: Number(params.get('wait') ?? 0), mute: params.has('mute'), names: params.has('long') ? LONG : NAMES });
    Object.assign(this, { elo: Number(params.get('elo') ?? 1168), unflown: params.has('fresh') });
  }

  listen(ear) { this.#ears.add(ear); }
  tell(what) { for (const ear of this.#ears) ear(what); }
  become(as) { [this.state, this.id = null, this.why = null] = AS[as]; this.tell('state'); if (as === 'in') this.tell('places'); }
  after(ms, run) { return new Promise((done) => setTimeout(() => done(run()), ms)); }

  get of() { return Math.max(this.rows, this.mine); }
  placeOf(course) { return this.id && this.mine && this.save.records[slotOf(course)] ? { place: this.mine, of: this.of } : null; }

  signIn(place) { this.calls.push(['signIn', place]); return this.after(250, () => { this.become('asking'); return this.after(250, () => this.become('in')); }); }
  signOut() { this.calls.push(['signOut']); this.become('guest'); return this.after(0, () => {}); }
  erase() { this.calls.push(['erase']); return this.after(200, () => { if (this.mute) return false; this.become('guest'); return true; }); }
  // The line comes back unless it is mute.
  sync() { this.calls.push(['sync']); return this.after(200, () => { if (!this.mute && this.state === 'lost') this.become(this.id ? 'in' : 'guest'); }); }

  ask(call, answer) {
    this.calls.push(call);
    if (!Number.isFinite(this.wait)) return new Promise(() => {});
    return this.after(this.wait, () => (this.mute || this.state !== 'in' ? null : answer()));
  }
  board(course) { return this.ask(['board', course.id], () => this.answer(course)); }

  // The answers of server/accounts.js about Ranked.
  ladder(mode) {
    return this.ask(['ladder', mode], () => {
      const mine = this.unflown ? 0 : this.mine, elo = (place) => this.elo + (mine - place) * 23;
      const rows = Array.from({ length: Math.min(100, this.rows) }, (_, i) => {
        const me = i + 1 === mine, { name, look, color } = this.profile;
        return { place: i + 1, id: me ? this.id : `x${i}`, elo: elo(i + 1), rank: rankAt(elo(i + 1)), banner: 'first-flight', xp: 900 * (i + 1), games: 96 - i, wins: Math.max(0, 31 - i), podiums: 40, ...(me ? { name, look, color } : { name: this.names[i % this.names.length], color: (i * 5 + 2) % 8, look: lookOf(i) }) };
      });
      return { rows, me: mine ? { place: mine, elo: this.elo, rank: rankAt(this.elo) } : null, of: this.of };
    });
  }
  ranked() {
    return this.ask(['ranked'], () => {
      const rating = this.unflown ? fresh() : { ...fresh(), elo: this.elo, peak: this.elo + 36, rank: rankAt(this.elo), games: 48, wins: 11, podiums: 27, streak: 2, placed: PLACEMENTS };
      const flights = this.unflown ? [] : [[2, 24], [1, 21], [5, -14], [6, -36], [3, 5], [4, -18], [1, 24], [2, 9]].map(([place, delta], i) => {
        const team = i % 2 ? i % 4 === 1 ? 0 : 1 : null, field = Array.from({ length: 6 }, (_, at) => ({ place: at + 1, name: at === 4 ? null : at + 1 === place ? this.profile.name : this.names[(i + at) % this.names.length], team: team === null ? null : (at + 1 === place ? team : at % 2), ai: at === 3 && place !== 4, mine: at + 1 === place }));
        return { mode: team === null ? 'solo' : 'team', map: POOL[i % POOL.length], at: Date.now() - (i ** 3 * 11 + 1) * 60000, score: team === null ? null : teamScore(field), place, time: i === 3 ? null : 58 + place * 1.7, team, elo: this.elo, delta: team === null || i === 3 ? delta : teamWinner(field) === team ? 21 : -21, left: i === 3, field };
      });
      return { xp: 1240, banner: 'first-flight', banners: ['first-flight'], solo: rating, team: rating, flights };
    });
  }

  answer(course) {
    const mine = this.save.records[slotOf(course)] ? this.mine : 0, best = mine ? this.save.records[slotOf(course)].best : course.endless ? 5230 : 40;
    const value = (place) => (course.endless ? best + (mine - place) * 311 : best + (place - mine) * 0.83);
    const rows = Array.from({ length: Math.min(100, this.rows) }, (_, i) => {
      const me = i + 1 === mine, { name, look, color } = this.profile;
      return { place: i + 1, id: me ? this.id : `x${i}`, value: value(i + 1), at: 1.8e12, ...(me ? { name, look, color }
        : { name: this.names[i % this.names.length], color: (i * 5 + 2) % 8, look: lookOf(i) }) };
    });
    return { rows, me: mine ? { place: mine, value: best } : null, of: this.of };
  }
}

export function makeOwners(params, courses) {
  const color = 1, look = { skin: 'midnight', crest: 'horns', scarf: 'checks', duo: params.get('duo') !== '0' };
  const records = params.has('fresh') ? {} : Object.fromEntries(Object.entries(BEST).map(([slot, [best, medal]]) => [slot, { best, medal, splits: [], ghost: [0, 0, 0] }]));
  const profile = new Profile(box({ 'soar.racer': JSON.stringify({ name: params.has('long') ? 'Mmmmmmmmmmmmmm' : 'Swift Heron', color, look }) }));
  const save = new Save(box({ 'soar.v5': JSON.stringify({ settings: {}, records }) }));
  return { profile, save, courses, account: new Pretend({ profile, save, courses, params }) };
}
