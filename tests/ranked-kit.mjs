// A race server with accounts that live in memory and a hand-turned clock, for the tests of Ranked. No sockets, no waiting.
import { rng } from '../src/core/noise.js';
import { MOTION, VERSION, packMotion } from '../src/net/protocol.js';
import { advance, fresh } from '../src/net/ranked.js';
import { Hub } from '../server/Hub.js';
import { Store } from '../server/store.js';
import { level, levels } from './server-kit.mjs';

const STILL = { x: 0, y: 0, z: 0 };

// What server/store.js does for Ranked and for pay, without a file. `filed` has every match that was settled. `owned` in
// `over` is what somebody has bought. Nobody has friends here, see `realStore` for those.
export function pretendStore() {
  const all = new Map(), filed = [], pay = (own, coins, why) => ({ earned: coins, parts: coins ? [{ why, what: null, amount: coins }] : [], coins: (own.coins += coins) });
  return {
    all, filed,
    add(id, over = {}) { all.set(id, { id, name: id, color: 0, look: null, banner: 'first-flight', xp: 0, solo: fresh(), team: fresh(), flown: [], owned: [], coins: 0, ...over }); },
    card(id) { const { flown, owned, coins, ...card } = all.get(id) ?? {}; return card.id ? structuredClone(card) : null; },
    flown: (id, n = 3) => (all.get(id)?.flown ?? []).slice(0, n),
    settle(match) {
      filed.push(match);
      return new Map(match.racers.filter((r) => all.has(r.player)).map((r) => {
        const own = all.get(r.player), before = own[match.mode], xp = { before: own.xp, after: own.xp + r.xp };
        own[match.mode] = advance(before, r);
        own.xp = xp.after;
        own.flown.unshift(match.map);
        return [r.player, { before, after: own[match.mode], xp, pay: r.left ? null : pay(own, r.coins, 'ranked') }];
      }));
    },
    owned: (id) => all.get(id)?.owned ?? [],
    raced: (id, map, coins) => (all.has(id) ? pay(all.get(id), coins, 'race') : null),
    circle: () => new Map(), left() {},
  };
}

// The real one in memory. `add` signs somebody up under a name and returns the id of their account.
export function realStore(now) {
  const store = new Store(':memory:', { now });
  return Object.assign(store, {
    all: { has: (id) => store.card(id) !== null },
    add(name, facts) { const { id } = store.session(store.signIn(`google-${name}`)); store.keep(id, { name, color: 0, ...facts }); return id; },
  });
}

export function service({ store = pretendStore(), seed = 3, maps = levels, ...rest } = {}) {
  let clock = 5e6;
  const log = [], hub = new Hub({ levels: maps, now: () => clock, random: rng(seed), log: (line) => log.push(line), store, ...rest });
  const s = {
    hub, store, log,
    get now() { return clock; },
    pass(ms) { for (const end = clock + ms; clock < end;) { clock += 50; hub.tick(); } },
    // Hours in one step.
    skip(ms) { clock += ms; hub.tick(); },
    until(what, check, ms = 400000) {
      const from = clock;
      while (!check()) { if (clock - from > ms) throw new Error(`${what}: never`); s.pass(50); }
      return clock - from;
    },
    // A socket whose session belongs to `account`, or to nobody. `c.session = false` is signing out.
    connect(account = null, address = '1.1.1.1') {
      const c = { got: [], closed: null, session: true, account };
      const socket = { bufferedAmount: 0, send: (data) => c.got.push(typeof data === 'string' ? JSON.parse(data) : data), close: (code) => { c.closed = code; }, kill() {} };
      c.client = hub.open(socket, address, account && { id: account, still: () => c.session && store.all.has(account) });
      c.raw = (data, binary = false) => hub.receive(c.client, data, binary);
      c.say = (type, fields = {}) => c.raw(JSON.stringify({ type, ...fields }));
      c.heard = (type) => c.got.filter((m) => m.type === type);
      c.last = (type) => c.heard(type).at(-1);
      c.cut = (done = false) => hub.close(c.client, done);
      return Object.defineProperties(c, {
        id: { get: () => c.last('welcome')?.id }, party: { get: () => c.last('party') }, me: { get: () => c.party?.members.find((m) => m.id === c.id) },
        // The match they are in, or null.
        match: { get: () => { const at = c.got.findLast((m) => m.type === 'room' || m.type === 'gone'); return at?.type === 'room' ? at : null; } },
      });
    },
    // Somebody who has said hello. `account` null is a guest.
    player(account, { name = account ?? 'Guest', color = 0, token, address, ...over } = {}) {
      if (account && !store.all.has(account)) store.add(account, over);
      const c = s.connect(account, address);
      c.say('hello', { v: VERSION, name, color, token });
      return c;
    },
    // Signed in, in the lobby of Ranked.
    pilot(account, { mode = 'solo', code, ...rest } = {}) { const c = s.player(account, rest); c.say('ranked', { mode, code }); return c; },
    // One party for the team race. The first of them leads.
    squad: (...accounts) => accounts.reduce((all, account) => [...all, s.pilot(account, { mode: 'team', code: all[0]?.party.code })], []),
    ready(...pilots) { for (const p of pilots) p.say('ready', { on: true }); },
    // Everybody searches, until all of them are in a match. Returns how long that took.
    find(...pilots) { s.ready(...pilots); return s.until('a match', () => pilots.every((p) => p.match)); },
    // As far as the signal, with everybody's map loaded.
    start(...pilots) {
      const { match } = pilots[0];
      s.until('load', () => pilots[0].match.phase === 'load');
      for (const p of pilots) p.say('loaded', { round: match.round });
      s.until('the signal', () => pilots[0].match.phase === 'race');
    },
    // Puts a racer `m` metres along the straight test course, `x` metres to the side.
    at(c, m, x = 0) {
      c.raw(new Uint8Array(packMotion(MOTION.up, [{ id: c.id, t: clock - c.match.startAt, flags: 0, position: { x, y: 10, z: -m }, velocity: STILL, yaw: 0, s: m, flow: 0, left: STILL, right: STILL }])), true);
    },
    // Every gate and then the line, now.
    home(c) {
      const t = (clock - c.match.startAt) / 1000;
      s.at(c, level.track.length - 14);
      c.say('gate', { index: 0, t: t * 0.3 });
      c.say('gate', { index: 1, t: t * 0.7 });
      c.say('finish', { t });
    },
  };
  return s;
}
