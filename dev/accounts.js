// A name, a look, best runs and an account that only live in the page, for dev/ui.html and dev/ranked.html. The names and runs
// are kept by the game's own code. Only the server is pretend.
//   &as=guest|in|asking|back|lost|cut|none|failed|ended   how the account stands. back: signed in and asking. cut: signed in without a line
//   &rows=0..100  &mine=3|400|0 (not on it)   the leaderboard   &wait=ms or never (how slow it is)   &mute (it does not answer)
//   &fresh (no runs yet)   &duo=0 (wears one colour)   &long (long names)   &elo=1168 (the rating in both modes of Ranked)
//   &coins=600 (else they never run out)   &owned=all or skin:sugar,crest:dragon   &banner=neon-meridian (up, and theirs)   &flown (today's first flight is paid)
//   &pay=170 (what the flight on the results has paid, see payOf)
// dev/friends.js has the options for their friends.
import { Profile } from '../src/game/profile.js';
import { Save, slotOf } from '../src/game/save.js';
import { Wallet } from '../src/game/wallet.js';
import { DEFAULT_BANNER } from '../src/net/banners.js';
import { CRESTS, SCARVES, SKINS } from '../src/net/looks.js';
import { PLACEMENTS, POOL, fresh, rankAt, teamScore, teamWinner } from '../src/net/ranked.js';
import { DAILY, ENDLESS, GOODS, BEST as NEW_BEST, billFor, goodOf } from '../src/net/shop.js';
import { makeFriends } from './friends.js';

export const AS = {
  guest: ['out'], in: ['in', 'p3'], asking: ['asking'], back: ['asking', 'p3'], lost: ['lost'], cut: ['lost', 'p3'], none: ['none'], failed: ['out', null, 'google'], ended: ['out', null, 'ended'],
};
const NAMES = ['Kestrel', 'Mango Fox', 'Swift Heron', 'Rowdy Otter', 'Lynx', 'Tiny Comet', 'Quiet Gecko', 'Salty Pilot', 'Brave Kite', 'Stormy Falcon', 'Sleepy Mango', 'Lucky Lynx'];
const LONG = ['WWWWWWWWWWWWWW', 'Maximilian Wmm', 'Jörg-Åke 1234', 'Mmmmmmmmmmmmmm'];
const BEST = { 1: [36.42, 'gold'], '2b': [63.08, 'silver'], '4c': [5230, 'author'], 5: [51.9, 'gold'], 6: [55.11, 'silver'], 8: [62.77, 'bronze'], 9: [49.31, 'gold'], 10: [58.02, 'silver'] };
const lookOf = (i) => ({ skin: SKINS[(i * 11 + 7) % SKINS.length].id, crest: CRESTS[(i * 2 + 4) % 7].id, scarf: SCARVES[i % 6].id, duo: i % 3 === 0 });
const box = (first) => { const kept = new Map(Object.entries(first)); return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) }; };

class Pretend {
  #ears = new Set();
  calls = [];
  clock = { now: () => Date.now(), set: (run, ms) => setTimeout(run, ms), clear: (timer) => clearTimeout(timer) };

  constructor({ profile, save, courses, params }) {
    const [state, id = null, why = null] = AS[params.get('as')] ?? AS.guest;
    Object.assign(this, { profile, save, courses, state, id, why, rows: Number(params.get('rows') ?? 8), mine: Number(params.get('mine') ?? 3), wait: Number(params.get('wait') ?? 0), mute: params.has('mute'), names: params.has('long') ? LONG : NAMES });
    Object.assign(this, { elo: Number(params.get('elo') ?? 1168), unflown: params.has('fresh') });
    const banner = params.get('banner') ?? DEFAULT_BANNER, owned = params.get('owned') === 'all' ? GOODS.map((g) => g.key) : [...(params.get('owned')?.split(',') ?? []), `banner:${banner}`].filter(goodOf);
    this.purse = { coins: Number(params.get('coins') ?? 600), owned, banner, daily: !params.has('flown') };
    this.history = [...owned.map((what) => ({ at: Date.now() - 6e6, amount: -goodOf(what).price, why: 'buy', what })), { at: Date.now() - 9e7, amount: 600, why: 'welcome', what: null }];
    this.endless = ENDLESS && !params.has('coins');
    this.wallet = new Wallet({ storage: box({}), endless: this.endless });
    this.#count();
  }

  listen(ear) { this.#ears.add(ear); return () => this.#ears.delete(ear); }
  tell(what) { for (const ear of this.#ears) ear(what); }
  #count() { if (this.id) this.wallet.take(this.id, structuredClone(this.purse)); else this.wallet.turn(null); }
  become(as) { [this.state, this.id = null, this.why = null] = AS[as]; this.#count(); this.tell('state'); if (as === 'in') this.tell('places'); }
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

  // What src/game/friends.js asks for.
  async request(method, path, body) { return await this.ask([method, path, body], () => this.crowd.answer(method, path, body)) ?? { no: this.id ? 'lost' : 'guest' }; }

  // The shop, as server/accounts.js keeps it.
  books() { return this.ask(['books'], () => { this.#count(); return structuredClone(this.history); }); }
  async wear(banner) { return Boolean(await this.ask(['wear', banner], () => { this.purse.banner = banner; this.#count(); return true; })); }
  async buy(item, price) {
    const { purse, history, wallet } = this, answer = await this.ask(['buy', item, price], () => {
      const bill = billFor(item, purse.owned, wallet.day), no = !bill ? 'nothing' : !bill.goods.length ? 'owned' : bill.price !== price ? 'price' : !this.endless && bill.price > purse.coins ? 'short' : null;
      if (no) return { no };
      const got = bill.goods.map((g) => g.key);
      purse.owned.push(...got);
      if (!this.endless) {
        purse.coins -= price;
        history.unshift({ at: Date.now(), amount: -price, why: 'buy', what: item });
      }
      this.#count();
      return { got };
    });
    return answer ?? { no: 'lost' };
  }
  // A flight has paid.
  earn(pay) { this.purse.coins += pay.earned; this.wallet.earn({ ...pay, coins: this.purse.coins }); }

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
      return { xp: 1240, banner: this.purse.banner, banners: [DEFAULT_BANNER, ...this.purse.owned.filter((key) => key.startsWith('banner:')).map((key) => key.slice(7))], solo: rating, team: rating, flights };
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

// What a flight has paid, as the server tells it. Whatever is more than the bonus for the first flight of a day is for `why`.
export function payOf(params, why) {
  const earned = Number(params.get('pay') ?? 0), rest = earned > DAILY ? earned - DAILY : earned;
  const best = NEW_BEST.pay, main = why === 'best' && rest > best ? [{ why: 'medal', what: 'gold:1', amount: rest - best }, { why, what: '1', amount: best }] : [{ why, what: '5', amount: rest }];
  return earned ? { earned, parts: [...main, ...(rest < earned ? [{ why: 'daily', what: null, amount: DAILY }] : [])] } : null;
}

export function makeOwners(params, courses) {
  const color = 1, look = { skin: 'midnight', crest: 'horns', scarf: 'checks', duo: params.get('duo') !== '0' };
  const records = params.has('fresh') ? {} : Object.fromEntries(Object.entries(BEST).map(([slot, [best, medal]]) => [slot, { best, medal, splits: [], ghost: [0, 0, 0] }]));
  const profile = new Profile(box({ 'soar.racer': JSON.stringify({ name: params.has('long') ? 'Mmmmmmmmmmmmmm' : 'Swift Heron', color, look }) }));
  const save = new Save(box({ 'soar.v5': JSON.stringify({ settings: {}, records }) }));
  const account = new Pretend({ profile, save, courses, params });
  return { params, profile, save, courses, account, ...makeFriends({ account, params, names: account.names }) };
}
