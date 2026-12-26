// The shop as plain data and sums: what there is, what it costs today, and what flying pays. The server sells and pays by
// this file and the game shows it, so a price is never taken from a request. docs/SHOP.md has the reasons behind the numbers.
import { BANNERS, DEFAULT_BANNER } from './banners.js';
import { CRESTS, SCARVES, SKINS, VAPOURS, cleanLook } from './looks.js';

export const COIN = { one: 'Lumen', many: 'Lumens' };
export const WELCOME = 600;    // what every account starts with
// Nobody runs out: buying takes nothing, and a purse shows no number. What flying brings is still counted, so with false
// everybody has their real balance again.
export const ENDLESS = true;
const DAY = 86400000;

// ---- goods ----

const SHELVES = { banner: BANNERS.map(({ shop, tagline, ...b }) => ({ ...b, line: tagline, price: shop.price })), skin: SKINS, crest: CRESTS, scarf: SCARVES, vapour: VAPOURS };
export const KINDS = Object.keys(SHELVES);
// Whatever is for sale. A `key` names one thing in the whole shop, like 'skin:solaris'.
export const GOODS = KINDS.flatMap((kind) => SHELVES[kind].filter((g) => g.price > 0).map((g) => ({ ...g, kind, key: `${kind}:${g.id}` })));
const goods = new Map(GOODS.map((g) => [g.key, g]));
export const goodOf = (key) => goods.get(key) ?? null;

// Whether there is such a thing at all, and whether everybody has it anyway.
export const isThing = (kind, id) => Object.hasOwn(SHELVES, kind) && SHELVES[kind].some((g) => g.id === id);
export const isFree = (kind, id) => (kind === 'banner' ? id === DEFAULT_BANNER : isThing(kind, id) && !goods.has(`${kind}:${id}`));
// `owned` is a list or a set of keys.
export const has = (owned, kind, id) => isFree(kind, id) || new Set(owned).has(`${kind}:${id}`);

// A look with nothing in it that its wearer does not own. Such a part goes back to what they had on, or to what everybody starts with.
export function dressed(look, owned = [], last = null) {
  const want = cleanLook(look), had = cleanLook(last), mine = new Set(owned);
  const parts = ['skin', 'crest', 'scarf', 'vapour'].map((kind) => [kind, [want, had].map((l) => l[kind]).find((id) => id && has(mine, kind, id))]);
  return cleanLook({ ...want, ...Object.fromEntries(parts) });
}

// Things that go together. Whoever takes a set pays less for each part they do not have yet.
export const SET_OFF = 0.2;
export const SETS = [
  { id: 'sugar', name: 'Sugar Parade', line: 'Everything the King would wear to breakfast.', keys: ['skin:sugar', 'scarf:chevrons', 'banner:frosting-kingdom'] },
  { id: 'circuit', name: 'Night Circuit', line: 'For the hour when only the signs are awake.', keys: ['skin:cyberneon', 'crest:antlers', 'vapour:neon', 'banner:neon-meridian'] },
  { id: 'north', name: 'Northern Night', line: 'Cold air, clear sky, nobody else about.', keys: ['vapour:aurora', 'scarf:starfield', 'banner:aurora-moonwake'] },
  { id: 'deep', name: 'Drowned Court', line: 'What the divers never came back to tell.', keys: ['skin:abyssal', 'crest:starlight', 'banner:abyssal-crown'] },
  { id: 'sun', name: 'Solar Court', line: 'It is always noon somewhere. Bring it along.', keys: ['skin:solaris', 'crest:valkyrie', 'vapour:ember', 'banner:gilded-horizon'] },
  { id: 'storm', name: 'Storm Throne', line: 'Nobody sits on it. You fly past it.', keys: ['skin:obsidian', 'crest:dragon', 'scarf:lightning', 'banner:stormcrown-sovereign'] },
  { id: 'far', name: 'Far Sky', line: 'From further out than the maps go.', keys: ['skin:prismatic', 'scarf:prism', 'vapour:stardust', 'banner:nebula-dreadnought'] },
];
export const setOf = (key) => SETS.find((s) => key === `set:${s.id}`) ?? null;

// ---- prices ----

// Days are those of UTC, so an offer ends for everybody at once.
export const dayOf = (ms) => Math.floor(ms / DAY);
export const dayEnds = (ms) => (dayOf(ms) + 1) * DAY;

const round = (price) => Math.round(price / 10) * 10;

// Four things a day are cheaper, and the dearest of them the most. The whole stock is one long row in no order, and each day
// takes the next four, so everything comes round and nothing comes twice within days. The seed is one of those that never put
// three of a kind on a day.
export const OFFERS = 4;
const SPOT_OFF = 0.3, OFFER_OFF = 0.2, SEED = 61;
const ROW = GOODS.map((g, i) => ({ g, at: Math.imul((i + 1) * SEED, 0x9e3779b1) >>> 0 })).sort((a, b) => a.at - b.at).map(({ g }) => g);
export function offersOn(day) {
  const today = Array.from({ length: OFFERS }, (_, i) => ROW[(day * OFFERS + i) % ROW.length]);
  return today.sort((a, b) => b.price - a.price || (a.key < b.key ? -1 : 1)).map((g, i) => {
    const off = i ? OFFER_OFF : SPOT_OFF;
    return { key: g.key, off, price: round(g.price * (1 - off)) };
  });
}

export const priceOn = (good, day) => offersOn(day).find((o) => o.key === good.key)?.price ?? good.price;

// What `key` comes to today for somebody who owns `owned`: { goods, price, full }, where `goods` is what they would get. Null
// when nothing has that key. In a set each part costs whatever is less, its price in the set or today's.
export function billFor(key, owned, day) {
  const set = setOf(key), all = (set ? set.keys : [key]).map(goodOf), mine = new Set(owned);
  if (all.includes(null)) return null;
  const missing = all.filter((g) => !mine.has(g.key)), offers = new Map(offersOn(day).map((o) => [o.key, o.price]));
  const cost = (g) => Math.min(offers.get(g.key) ?? g.price, set ? round(g.price * (1 - SET_OFF)) : Infinity);
  return { goods: missing, price: missing.reduce((sum, g) => sum + cost(g), 0), full: missing.reduce((sum, g) => sum + g.price, 0) };
}

// ---- what flying pays ----

export const DAILY = 75;                                                 // the first flight of a day, whatever it was
export const MEDAL_PAY = { bronze: 20, silver: 40, gold: 80, author: 160 };   // each once on each course
export const BEST = { pay: 10, most: 100 };                              // a new best time, and what those can bring in a day
export const RACE = { home: 15, ahead: 5, most: 240 };                   // a custom race flown to the end, each person beaten, and the most in a day
const RANKED = { home: 40, out: 20, ahead: 6, won: 20, field: 6 };

// The medals that a flight worth `medal` has earned: that one and all below it.
const LADDER = Object.keys(MEDAL_PAY);
export const medalsUpTo = (medal) => LADDER.slice(0, LADDER.indexOf(medal) + 1);

// A ranked race pays whoever stays to the end, and more for every place gained.
export const rankedPay = ({ place, home, won = false, left = false }) => (left ? 0 : (home ? RANKED.home : RANKED.out) + (RANKED.field - place) * RANKED.ahead + (won ? RANKED.won : 0));
// `beaten` counts people. Bots are company, not competition.
export const racePay = ({ home, beaten }) => (home ? RACE.home + RACE.ahead * beaten : 0);
