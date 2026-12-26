// What the shop shows and says, as plain functions, so node can test them. What there is and what it costs is in
// src/net/shop.js, and the words cannot disagree with it, because every number comes from there.
import { DEFAULT_BANNER, RARITIES } from '../net/banners.js';
import { CRESTS, SCARVES, SKINS, VAPOURS, cleanLook } from '../net/looks.js';
import { FIELD } from '../net/ranked.js';
import { BEST, COIN, DAILY, ENDLESS, MEDAL_PAY, RACE, WELCOME, billFor, goodOf, racePay, rankedPay, setOf } from '../net/shop.js';
import { amount } from './coin.js';
import { MEDALS, medalName } from './format.js';

export const TABS = [['featured', 'Featured'], ['banner', 'Banners'], ['skin', 'Skins'], ['crest', 'Crests'], ['scarf', 'Scarves'], ['vapour', 'Vapours']];
const PLAIN = { skin: SKINS[0].id, crest: CRESTS[0].id, scarf: SCARVES[0].id, vapour: VAPOURS[0].id };
const upper = (word) => word.charAt(0).toUpperCase() + word.slice(1);

// What a key of the shop stands for: one thing, or a set of them. Null when there is no such thing.
export function wareOf(key) {
  const set = setOf(key), good = goodOf(key), goods = set ? set.keys.map(goodOf) : good ? [good] : null;
  if (!goods) return null;
  const { name, line } = set ?? good, rarity = RARITIES[Math.max(...goods.map((g) => RARITIES.indexOf(g.rarity)))];
  return { key, kind: set ? 'set' : good.kind, name, line, rarity, goods, label: set ? `Set of ${goods.length}` : `${upper(good.rarity)} ${good.kind}` };
}

// How somebody stands with it. `me` is { owned, look, banner, day }. `state` is 'sale' while they lack any of it, 'on' when they
// wear all of it, else 'mine'. `price` and `full` are for what they lack, `off` is how much less that is, in percent.
export function stand(key, { owned, look, banner, day }) {
  const { goods } = wareOf(key), { price, full, goods: missing } = billFor(key, owned, day);
  const worn = goods.every(({ kind, id }) => (kind === 'banner' ? banner : look[kind]) === id);
  return { state: missing.length ? 'sale' : worn ? 'on' : 'mine', price, full, missing, off: full > price ? Math.round((1 - price / full) * 100) : 0 };
}

// The look and the banner of somebody who puts it on. `flag` is the banner to show along with it, or null.
export function putOn(key, { look, banner }) {
  const parts = Object.fromEntries(wareOf(key).goods.map(({ kind, id }) => [kind, id])), { banner: flag = null, ...rest } = parts;
  return { look: cleanLook({ ...look, ...rest }), banner: flag ?? banner, flag };
}

// And of somebody who takes it off again: every part goes back to what everybody starts with.
export function takeOff(key, { look, banner }) {
  const kinds = wareOf(key).goods.map((g) => g.kind);
  return { look: cleanLook({ ...look, ...Object.fromEntries(kinds.filter((kind) => kind !== 'banner').map((kind) => [kind, PLAIN[kind]])) }), banner: kinds.includes('banner') ? DEFAULT_BANNER : banner };
}

const CLOSED = {
  asking: 'One moment.',
  lost: 'No connection. The shop opens again when you are back.',
  none: 'This server has no accounts, so nothing can be bought here. Try everything on all the same.',
};
const WEAR = { banner: 'Hang it up', set: 'Put it all on' };

// What somebody who signs in has to spend.
export const START = ENDLESS ? `Your ${COIN.many} never run out.` : `You start with ${amount(WELCOME)} ${COIN.many}.`;

// What can be done about it: { act, word, note }. `me` has `coins` as well, null for whoever has no purse, and `state` of their
// account. What is in the purse needs no word, it is in view all the time.
export function choice(key, me) {
  const { kind } = wareOf(key), { state, price } = stand(key, me), { coins } = me;
  if (state === 'on') return { act: 'off', word: 'Take it off', note: kind === 'banner' ? 'It hangs in every lobby you are in.' : 'You have it on.' };
  if (state === 'mine') return { act: 'wear', word: WEAR[kind] ?? 'Put it on', note: 'It is yours.' };
  if (coins === null) return me.state === 'out' ? { act: 'sign-in', word: null, note: `Sign in to buy it. ${START}` } : { act: null, word: null, note: CLOSED[me.state] ?? CLOSED.asking };
  if (price > coins) return { act: 'earn', word: `Earn ${amount(price - coins)} more`, note: '' };
  return { act: 'buy', word: 'Buy', note: '' };
}

// Why nothing was bought.
export const refusal = (no) => ({
  price: 'The price has just changed. Have another look.',
  short: `You do not have that many ${COIN.many}.`,
  owned: 'It is yours already.',
  often: 'That was a lot at once. Wait a moment.',
  guest: 'You were signed out. Sign in to buy it.',
  lost: 'The server did not answer. Look at your Lumens before you try again.',
}[no] ?? 'That did not work.');

// Why another banner did not go up.
export const NOT_HUNG = 'The server did not answer, so the old one still hangs. Try again in a moment.';

// Hours, minutes and seconds until the offers change.
export function countdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), two = (n) => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

// A line of the books. `courses` is every course there is, with its id and name.
export function bookLine({ why, what }, courses) {
  const on = (id) => { const course = courses.find((c) => String(c.id) === String(id)); return course ? ` on ${course.name}` : ''; };
  const [medal, course] = String(what).split(':');
  return {
    welcome: () => 'Welcome aboard',
    buy: () => wareOf(what)?.name ?? 'Something from the shop',
    medal: () => `${medalName(medal)} medal${on(course)}`,
    best: () => `New best${on(what)}`,
    daily: () => 'First flight of the day',
    ranked: () => `Ranked race${on(what)}`,
    race: () => `Custom race${on(what)}`,
  }[why]?.() ?? 'Something else';
}

const range = (low, high) => `${low} to ${high}`;
// What flying pays, for the page behind the purse.
export const EARNING = [
  { what: 'First flight of a day', more: 'Whatever it is.', pay: String(DAILY) },
  { what: 'Medals', more: 'Each of them once on every course.', medals: MEDAL_PAY },
  { what: 'New best', more: `Up to ${BEST.most} a day.`, pay: String(BEST.pay) },
  { what: 'Ranked race', more: 'By your place, if you stay to the end.', pay: range(rankedPay({ place: FIELD, home: false }), rankedPay({ place: 1, home: true, won: true })) },
  { what: 'Custom race', more: `More for everybody you beat, up to ${RACE.most} a day.`, pay: range(racePay({ home: true, beaten: 0 }), racePay({ home: true, beaten: 7 })) },
];

// The parts of a pay in the order they are told, with a word for each. `pay` is { earned, parts } as the server sends it. A
// first gold brings the medals below it too, and that is one thing to whoever has flown it.
const PART = { best: 'New best', daily: 'First flight today', ranked: 'Race', race: 'Race' };
export function payParts({ parts }) {
  const won = parts.filter(({ why }) => why === 'medal'), tier = MEDALS.findLast((each) => won.some(({ what }) => String(what).startsWith(`${each}:`)));
  return [...(tier ? [{ word: `${medalName(tier)} medal`, amount: won.reduce((sum, { amount: n }) => sum + n, 0) }] : []),
    ...parts.filter(({ why }) => why !== 'medal').map(({ why, amount: n }) => ({ word: PART[why] ?? 'Flight', amount: n }))];
}
