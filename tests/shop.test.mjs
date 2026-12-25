import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BANNERS, DEFAULT_BANNER, RARITIES } from '../src/net/banners.js';
import { CRESTS, OUTFITS, SCARVES, SKINS, VAPOURS, cleanLook, vapourOf } from '../src/net/looks.js';
import { FIELD } from '../src/net/ranked.js';
import { BEST, COIN, DAILY, GOODS, KINDS, MEDAL_PAY, OFFERS, RACE, SETS, WELCOME, billFor, dayEnds, dayOf, dressed, goodOf, has, isFree, isThing, medalsUpTo, offersOn, priceOn, racePay, rankedPay, setOf } from '../src/net/shop.js';
import { bannerArt, bannerTones } from '../src/ui/banners.js';
import { cloth } from '../src/ui/cloth.js';
import { coin, lumens } from '../src/ui/coin.js';
import { face } from '../src/ui/face.js';
import { flagHtml } from '../src/ui/race/Flag.js';
import { trail } from '../src/ui/trails.js';

const DAY = 86400000, YEAR = Array.from({ length: 366 }, (_, i) => 20400 + i);
const of = (kind) => GOODS.filter((g) => g.kind === kind);
const LISTS = { skin: SKINS, crest: CRESTS, scarf: SCARVES, vapour: VAPOURS };

// ---- what there is ----

test('what everybody could wear before there was a shop is still everybody\'s', () => {
  assert.deepEqual(SKINS.slice(0, 8).map((s) => s.id), ['courier', 'midnight', 'cinder', 'frost', 'ranger', 'blossom', 'gilded', 'phantom']);
  assert.deepEqual(CRESTS.slice(0, 7).map((s) => s.id), ['wings', 'horns', 'plume', 'fin', 'halo', 'ears', 'none']);
  assert.deepEqual(SCARVES.slice(0, 6).map((s) => s.id), ['bands', 'plain', 'stripes', 'checks', 'dots', 'flame']);
  for (const [kind, list, free] of [['skin', OUTFITS[0].skins, 8], ...OUTFITS.slice(1).map(({ skins }) => ['skin', skins, 3]), ['crest', CRESTS, 7], ['scarf', SCARVES, 6], ['vapour', VAPOURS, 1]]) {
    assert.deepEqual(list.map(({ id }) => isFree(kind, id)), list.map((_, i) => i < free), kind);
    assert.ok(list.slice(0, free).every((g) => g.price === undefined));
  }
  assert.deepEqual(BANNERS.map(({ id }) => isFree('banner', id)), BANNERS.map(({ id }) => id === DEFAULT_BANNER));
});

test('whatever is for sale has a name, a line, a rarity and a price that goes with it', () => {
  assert.deepEqual(KINDS, ['banner', 'skin', 'crest', 'scarf', 'vapour']);
  assert.ok(of('banner').length >= 8 && of('skin').length >= 6 && of('crest').length >= 4 && of('scarf').length >= 3 && of('vapour').length >= 3);
  assert.equal(new Set(GOODS.map((g) => g.key)).size, GOODS.length);
  assert.equal(new Set(GOODS.map((g) => `${g.kind} ${g.name}`)).size, GOODS.length);
  assert.equal(new Set(GOODS.map((g) => g.line)).size, GOODS.length, 'nobody wrote the same line twice');
  for (const g of GOODS) {
    assert.ok(RARITIES.includes(g.rarity) && g.name.length <= 24 && /[.?!]$/.test(g.line) && g.line.length <= 60, g.key);
    assert.ok(Number.isInteger(g.price) && g.price > 0 && g.price % 50 === 0, g.key);
    assert.equal(goodOf(g.key), g);
    assert.ok(isThing(g.kind, g.id) && !isFree(g.kind, g.id));
  }
  // Rarer costs more, on every shelf.
  for (const kind of KINDS) {
    const price = RARITIES.map((r) => of(kind).filter((g) => g.rarity === r).map((g) => g.price)).filter((list) => list.length);
    price.slice(1).forEach((list, i) => assert.ok(Math.min(...list) > Math.max(...price[i]), `${kind}: ${price}`));
  }
  for (const bad of ['skin:courier', 'banner:first-flight', 'skin:', 'skin', '', '__proto__', 'constructor:name', 'set:sun', null, undefined, 5]) assert.equal(goodOf(bad), null, String(bad));
  for (const [kind, id] of [['skin', 'none'], ['hat', 'wings'], ['__proto__', 'x'], ['constructor', 'name'], [undefined, undefined]]) assert.deepEqual([isThing(kind, id), isFree(kind, id)], [false, false]);
});

test('a set is worth more than its parts cost, and everything in it is for sale', () => {
  assert.equal(new Set(SETS.map((s) => s.id)).size, SETS.length);
  for (const set of SETS) {
    assert.ok(set.keys.length >= 3 && new Set(set.keys).size === set.keys.length && set.keys.every(goodOf), set.id);
    assert.equal(set.keys.filter((key) => key.startsWith('banner:')).length, 1, `${set.id} has a banner to show it on`);
    assert.equal(setOf(`set:${set.id}`), set);
    const bill = billFor(`set:${set.id}`, [], 0);
    assert.ok(bill.price <= bill.full * 0.8 + 10 && bill.goods.length === set.keys.length);
  }
  assert.equal(setOf('set:none'), null);
  const inOne = SETS.flatMap((s) => s.keys);
  assert.equal(new Set(inOne).size, inOne.length, 'nothing is in two sets');
});

// ---- the pictures ----

test('everything in the shop has a picture of its own', () => {
  const who = (kind, id) => ({ color: 1, look: cleanLook({ [kind]: id }) }), draw = { skin: face, crest: face, scarf: cloth, vapour: trail };
  for (const [kind, list] of Object.entries(LISTS)) {
    const all = list.map(({ id }) => draw[kind](who(kind, id)));
    assert.equal(new Set(all).size, list.length, kind);
    for (const svg of all) assert.doesNotMatch(svg, /undefined|NaN|\[object| id=|url\(/, kind);
  }
  const low = BANNERS.map(({ id }) => bannerTones(id));
  assert.equal(low[0], null, 'the first banner has its colours in the style sheet');
  assert.equal(new Set(low.map(String)).size, BANNERS.length);
  for (const { id, rarity } of BANNERS) {
    const flag = flagHtml({ name: 'Ann <b>', color: 2, look: null, banner: id, xp: 0 }, { elo: 1000, rank: null, placed: 0 });
    assert.ok(flag.includes(`flag-cloth is-${rarity}`) && flag.includes(bannerArt(id, { color: 2, look: null }).slice(0, 60)) && !/undefined|NaN|<b> *<\/span>/.test(flag), id);
    assert.ok(!flag.includes('Ann <b>'), 'a name is text');
    assert.equal(flag.includes('flag-frame'), rarity !== 'standard', `${id}: what is rarer has more of a frame`);
  }
  assert.match(lumens(1900), /1,900/);
  assert.ok(lumens(1).includes(COIN.one) && lumens(2).includes(COIN.many) && !coin().includes('id='));
});

test('a banner that moves does so in steps, and only where the style sheet knows how', () => {
  const css = readFileSync(new URL('../src/ui/ranked.css', import.meta.url), 'utf8');
  const used = new Set(BANNERS.flatMap(({ id }) => bannerArt(id, {}).match(/live-[a-z]+/g) ?? []));
  assert.ok(used.size >= 4);
  for (const name of used) assert.match(css, new RegExp(`\\.${name} \\{ animation: [^}]*steps\\(`), name);
});

// ---- what things cost ----

test('four things a day are cheaper, for everybody at once, and everything has its turn', () => {
  const seen = new Map();
  for (const day of YEAR) {
    const offers = offersOn(day), goods = offers.map(({ key }) => goodOf(key));
    assert.deepEqual(offers, offersOn(day), 'the same for whoever asks');
    assert.equal(new Set(offers.map((o) => o.key)).size, OFFERS);
    assert.ok(goods.every(Boolean) && new Set(goods.map((g) => g.kind)).size >= 3, `day ${day} has something of everything`);
    offers.forEach(({ key, off, price }, i) => {
      assert.ok(off === (i ? 0.2 : 0.3) && price < goodOf(key).price && Math.abs(price - goodOf(key).price * (1 - off)) <= 5 && price % 10 === 0);
      assert.equal(priceOn(goodOf(key), day), price);
      if (seen.has(key)) assert.ok(day - seen.get(key) >= 5, `${key} came back after ${day - seen.get(key)} days`);
      seen.set(key, day);
    });
    assert.ok(goods[0].price >= Math.max(...goods.map((g) => g.price)), 'the one in the light is the dearest');
  }
  assert.equal(seen.size, GOODS.length);
  assert.deepEqual([dayOf(DAY * 5 - 1), dayOf(DAY * 5), dayEnds(DAY * 5), dayEnds(DAY * 5 + 1)], [4, 5, DAY * 6, DAY * 6]);
});

test('a bill leaves out what somebody has, and takes the better of two prices for the rest', () => {
  const sun = setOf('set:sun'), day = YEAR.find((d) => offersOn(d).some((o) => sun.keys.includes(o.key))), offer = offersOn(day).find((o) => sun.keys.includes(o.key));
  const quiet = YEAR.find((d) => !offersOn(d).some((o) => sun.keys.includes(o.key))), [first, ...rest] = sun.keys;
  assert.deepEqual(billFor(offer.key, [], day), { goods: [goodOf(offer.key)], price: offer.price, full: goodOf(offer.key).price });
  assert.equal(billFor(offer.key, [], quiet).price, goodOf(offer.key).price);
  assert.deepEqual(billFor('set:sun', [first], quiet).goods.map((g) => g.key), rest);
  assert.ok(billFor('set:sun', [first], quiet).price < billFor('set:sun', [], quiet).price);
  assert.ok(billFor('set:sun', [], day).price <= billFor('set:sun', [], quiet).price);
  assert.deepEqual(billFor('set:sun', sun.keys, quiet), { goods: [], price: 0, full: 0 });
  assert.deepEqual(billFor(first, [first], quiet), { goods: [], price: 0, full: 0 });
  for (const bad of ['skin:courier', 'set:', 'set:none', '', 'x', '__proto__']) assert.equal(billFor(bad, [], quiet), null);
});

test('somebody new can buy something at once, and nobody gets a legend in a day', () => {
  assert.ok(GOODS.filter((g) => g.price <= WELCOME).length >= 8);
  const best = DAILY + BEST.most + RACE.most;
  assert.ok(best < Math.min(...GOODS.filter((g) => g.rarity === 'legendary').map((g) => g.price)));
});

// ---- what flying pays ----

test('a better flight never pays less', () => {
  for (const won of [false, true]) for (const home of [false, true]) for (let place = 2; place <= FIELD; place++) assert.ok(rankedPay({ place: place - 1, home, won }) > rankedPay({ place, home, won }));
  assert.ok(rankedPay({ place: FIELD, home: true }) > rankedPay({ place: FIELD, home: false }) && rankedPay({ place: FIELD, home: false }) > 0, 'staying to the end pays');
  assert.equal(rankedPay({ place: 1, home: false, won: true, left: true }), 0, 'leaving does not');
  assert.deepEqual([racePay({ home: false, beaten: 7 }), racePay({ home: true, beaten: 0 }), racePay({ home: true, beaten: 7 })], [0, RACE.home, RACE.home + 7 * RACE.ahead]);
  assert.deepEqual([medalsUpTo('none'), medalsUpTo('bronze'), medalsUpTo('author')], [[], ['bronze'], Object.keys(MEDAL_PAY)]);
});

// ---- who may wear what ----

test('a look keeps what its wearer owns and goes back to what they had for the rest', () => {
  const want = cleanLook({ skin: 'solaris', crest: 'dragon', scarf: 'dots', vapour: 'aurora', duo: false });
  assert.deepEqual(dressed(want), cleanLook({ scarf: 'dots', duo: false }), 'a guest has the free things alone');
  assert.deepEqual(dressed(want, ['skin:solaris', 'vapour:aurora']), cleanLook({ skin: 'solaris', scarf: 'dots', vapour: 'aurora', duo: false }));
  assert.deepEqual(dressed(want, new Set(['crest:dragon']), cleanLook({ skin: 'frost' })), cleanLook({ skin: 'frost', crest: 'dragon', scarf: 'dots', duo: false }));
  assert.equal(dressed(want, [], cleanLook({ skin: 'obsidian' })).skin, 'courier', 'what they had on counts only if it is theirs');
  for (const raw of [null, undefined, 5, 'x', { skin: '__proto__' }]) assert.deepEqual(dressed(raw), cleanLook());
  assert.ok(has([], 'skin', 'frost') && has([], 'banner', DEFAULT_BANNER) && !has([], 'skin', 'solaris') && !has(['skin:solaris'], 'crest', 'solaris'));
});

test('a look says nothing of a plain vapour, so the ones from before are still the same', () => {
  assert.deepEqual(cleanLook({ vapour: 'vapour' }), { skin: 'courier', crest: 'wings', scarf: 'bands', duo: true, trail: 'streaks', tint: 'own', reach: 'medium' });
  assert.equal(cleanLook({ vapour: 'neon' }).vapour, 'neon');
  assert.deepEqual([vapourOf(null), vapourOf({}), vapourOf({ vapour: 'neon' }), cleanLook({ vapour: 'smoke' }).vapour], ['vapour', 'vapour', 'neon', undefined]);
});

test('what both sides share brings nothing of the page or the server along', () => {
  for (const file of ['shop', 'friends', 'looks', 'banners']) {
    const code = readFileSync(new URL(`../src/net/${file}.js`, import.meta.url), 'utf8');
    for (const [, from] of code.matchAll(/^import .* from '(.+)';/gm)) assert.match(from, /^\.\/(banners|looks)\.js$/, file);
    assert.doesNotMatch(code, /\b(document|window|navigator|process)\b/, file);
  }
});
