// What the page knows of a purse and what the shop says about it, against the real server. What things cost and what flying
// pays is in shop.test.mjs, and the books of the server are in shop-store.test.mjs.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Wallet } from '../src/game/wallet.js';
import { BANNERS, DEFAULT_BANNER } from '../src/net/banners.js';
import { cleanLook, vapourOf } from '../src/net/looks.js';
import { FIELD } from '../src/net/ranked.js';
import { BEST, DAILY, ENDLESS, GOODS, MEDAL_PAY, RACE, SETS, WELCOME, billFor, dayEnds, dayOf, offersOn, rankedPay, racePay } from '../src/net/shop.js';
import { EARNING, TABS, bookLine, choice, countdown, payParts, putOn, refusal, stand, takeOff, wareOf } from '../src/ui/shop-logic.js';
import { lumens } from '../src/ui/coin.js';
import { payHtml } from '../src/ui/pay.js';
import { COURSE_LIST } from '../src/world/courses.js';
import { openSite } from './accounts-kit.mjs';
import { makeStorage, openPage } from './page-account.mjs';
import { browser, match, squad, tidy } from './page-kit.mjs';

const LOTS = { rate: 1e4, burst: 1e4 }, DAY = 86400000;
let site, number = 500;
before(async () => { site = await openSite({ limits: { calls: LOTS, player: LOTS, shop: LOTS, change: LOTS }, endless: false }); });
after(() => site.close());

// Somebody who is signed in, with their page open.
const visitor = async (coins = WELCOME, more = {}) => {
  const who = site.player(++number, { name: `P${number}` });
  for (let left = coins - WELCOME; left > 0; site.skew += DAY) left -= site.store.raced(who.id, 7, Math.min(left, RACE.most)).earned;
  site.skew = 0;
  const tab = openPage(who, more);
  await tab.account.start();
  return Object.assign(tab, { who });
};
// Something that is not on offer today, for at most `most` and for more than `least`.
const plain = (kind, most = Infinity, least = 0) => GOODS.find((g) => g.kind === kind && g.price <= most && g.price > least && !offersOn(dayOf(Date.now())).some((o) => o.key === g.key));

// ---- the purse itself ----

test('a purse is somebody\'s, and a guest has none', () => {
  const storage = makeStorage(), wallet = new Wallet({ storage, now: () => 5 * DAY, endless: false }), heard = [];
  wallet.listen((what) => heard.push(what));
  assert.deepEqual([wallet.coins, wallet.owned, wallet.banner, wallet.daily], [null, [], DEFAULT_BANNER, false]);
  assert.ok(wallet.has('skin', 'courier') && !wallet.has('skin', 'solaris'));
  wallet.turn('ann');
  assert.equal(wallet.coins, null, 'nothing is known of it until the server has said so');
  wallet.take('ann', { coins: 600, owned: ['skin:solaris', 'skin:gone-from-the-shop'], banner: 'cinder-maw', daily: true, now: 5 * DAY });
  assert.deepEqual([wallet.coins, wallet.owned, wallet.banner, wallet.daily], [600, ['skin:solaris'], 'cinder-maw', true]);
  assert.ok(wallet.has('skin', 'solaris'));
  assert.deepEqual([...new Set(heard)], ['purse']);
  assert.equal(new Wallet({ storage, endless: false }).coins, 600, 'it is still there without a connection');
  wallet.turn('ann');
  assert.equal(wallet.coins, 600);
  wallet.turn('ben');
  assert.deepEqual([wallet.coins, wallet.owned, wallet.banner], [null, [], DEFAULT_BANNER], 'the next person sees nothing of it');
  assert.ok(![...storage.kept.values()].join().includes('solaris'));
  wallet.turn(null);
  assert.equal(wallet.coins, null);
});

test('a flight fills it, and the bonus of the day is there once a day, by the clock of the server', () => {
  let here = 5 * DAY;
  const wallet = new Wallet({ storage: makeStorage(), now: () => here, endless: false });
  wallet.earn({ earned: 10, parts: [], coins: 10 });
  assert.equal(wallet.coins, null, 'a guest earns nothing');
  wallet.turn('ann');
  // This computer is three hours behind, so the server has another day already.
  wallet.take('ann', { coins: 600, owned: [], banner: DEFAULT_BANNER, daily: true, now: 6 * DAY + 3600000 });
  assert.equal(wallet.day, 6);
  wallet.earn({ earned: 85, parts: [{ why: 'best', what: '1', amount: 10 }, { why: 'daily', what: null, amount: 75 }], coins: 685 });
  assert.deepEqual([wallet.coins, wallet.daily], [685, false]);
  wallet.earn({ earned: 10, parts: [{ why: 'best', what: '1', amount: 10 }], coins: 695 });
  assert.deepEqual([wallet.coins, wallet.daily], [695, false]);
  wallet.earn(null);
  assert.equal(wallet.coins, 695, 'an answer from before there was a shop says nothing about it');
  here += DAY;
  assert.ok(wallet.daily, 'and the next day brings the next one');
});

test('what a ranked race has paid is in the purse and on the verdict of whoever flew it', (t) => {
  t.after(tidy);
  const b = browser(), [ann, ben] = squad(b, 'Ann', 'Ben');
  match(b, ann, ben);
  b.until('the verdict', () => ann.screen === 'results' && ben.screen === 'results');
  for (const page of [ann, ben]) {
    const [[screen, pay], ...more] = page.paid;
    assert.deepEqual([page.paid.length, more], [1, []]);
    assert.notEqual(screen, 'results', 'it comes ahead of the results, so they can show it from the start');
    assert.ok(pay.earned > 0 && pay.why === 'ranked');
    assert.deepEqual([page.wallet.coins, page.wallet.coins], [pay.coins, b.store.all.get(page.account).coins]);
  }
  // A page that is loaded again on the verdict is told once more, and that changes nothing.
  const { coins } = ann.wallet;
  ann.cut();
  b.pass(1000);
  assert.deepEqual([ann.paid.length, ann.wallet.coins], [2, coins]);
});

test('whatever is in the storage, it gives a usable purse', () => {
  for (const raw of ['', '[]', '7', '{"id":"ann"}', '{"id":"ann","coins":-5}', '{"id":"ann","coins":"many","owned":7,"banner":"none"}', '{"coins":900}', '{"id":"ann","coins":5.5,"owned":["__proto__",null]}']) {
    const storage = makeStorage();
    storage.setItem('soar.purse', raw);
    const wallet = new Wallet({ storage });
    assert.deepEqual([wallet.coins, wallet.owned, wallet.banner], [null, [], DEFAULT_BANNER], raw);
  }
});

test('a purse that never runs out has no number, but a guest still has none', () => {
  const storage = makeStorage(), wallet = new Wallet({ storage, now: () => 5 * DAY, endless: true }), heard = [];
  wallet.turn('ann');
  assert.equal(wallet.coins, null, 'not before the server has said so');
  wallet.listen((what) => heard.push(what));
  wallet.take('ann', { coins: 0, owned: [], banner: DEFAULT_BANNER, daily: false, now: 5 * DAY });
  assert.deepEqual([wallet.coins, heard], [Infinity, ['purse']], 'and whoever shows it is told');
  wallet.earn({ earned: 30, parts: [], coins: 30 });
  assert.equal(wallet.coins, Infinity);
  assert.equal(new Wallet({ storage, endless: false }).coins, 30, 'what is really in it is kept');
  assert.match(lumens(wallet.coins), /<b>\u221e<\/b>.*Lumens/);
  for (const { key } of GOODS) assert.equal(choice(key, me({ coins: wallet.coins })).act, 'buy', key);
  wallet.turn(null);
  assert.equal(wallet.coins, null);
});

test('the whole shop can be had without a Lumen, from the page to the server', async () => {
  const free = await openSite({ limits: { calls: LOTS, player: LOTS, shop: LOTS, change: LOTS }, endless: true });
  try {
    const who = free.player(1, { name: 'Ann' }), page = openPage(who), dear = GOODS.reduce((a, b) => (b.price > a.price ? b : a));
    await page.account.start();
    assert.equal(page.wallet.coins, Infinity);
    for (const { id } of SETS) assert.ok((await page.account.buy(`set:${id}`, 99999)).got, id);
    assert.ok(page.wallet.owned.includes(dear.key) && page.wallet.coins === Infinity);
    assert.equal(free.store.purse(who.id).coins, WELCOME);
    page.close();
  } finally { free.close(); }
});

// ---- the page and the server ----

test('signing in brings the purse, and buying changes it here and there', async () => {
  const ann = await visitor(), { account, wallet, who } = ann, good = plain('scarf', WELCOME);
  assert.deepEqual([wallet.coins, wallet.owned, wallet.daily], [WELCOME, [], true]);
  assert.deepEqual(await account.buy(good.key, good.price), { got: [good.key] });
  assert.deepEqual([wallet.coins, wallet.owned], [WELCOME - good.price, [good.key]]);
  assert.equal(site.store.purse(who.id).coins, WELCOME - good.price);
  assert.deepEqual((await account.books()).map(({ why, what, amount }) => [why, what, amount]), [['buy', good.key, -good.price], ['welcome', null, WELCOME]]);
  ann.close();
});

test('every way it can fail has a word for it, and nothing is taken', async () => {
  const ann = await visitor(), { account, wallet, who, line } = ann, good = plain('scarf', WELCOME), dear = plain('skin', Infinity, WELCOME);
  assert.deepEqual(await account.buy(good.key, good.price - 10), { no: 'price' });
  assert.deepEqual(await account.buy('skin:courier', 1), { no: 'nothing' });
  assert.deepEqual(await account.buy(dear.key, dear.price), { no: 'short' });
  // Bought in another browser, so this page does not know yet. The answer brings what is true.
  site.store.buy(who.id, good.key, good.price);
  assert.equal(wallet.coins, WELCOME);
  assert.deepEqual(await account.buy(good.key, good.price), { no: 'owned' });
  assert.deepEqual([wallet.coins, wallet.owned], [WELCOME - good.price, [good.key]]);
  line.down = true;
  assert.deepEqual(await account.buy(dear.key, dear.price), { no: 'lost' });
  assert.equal(await account.books(), null);
  assert.equal(wallet.coins, WELCOME - good.price, 'the page still knows what they have');
  line.down = false;
  await account.sync();
  assert.equal(account.state, 'in');
  await account.signOut();
  assert.deepEqual(await account.buy(dear.key, dear.price), { no: 'guest' });
  ann.close();
  for (const no of ['price', 'short', 'owned', 'often', 'guest', 'lost', 'nothing', 'anything else']) assert.match(refusal(no), /^[A-Z][^!]+\.$/, no);
});

test('two people on one computer never see each other\'s purse, and what was bought waits for its owner', async () => {
  const storage = makeStorage(), ann = await visitor(WELCOME, { storage }), good = plain('scarf', WELCOME);
  await ann.account.buy(good.key, good.price);
  ann.profile.change({ look: { ...ann.profile.look, scarf: good.id } });
  await ann.account.sync();
  await ann.account.signOut();
  assert.deepEqual([ann.wallet.coins, ann.wallet.owned, ann.profile.look.scarf], [null, [], 'bands'], 'a guest has nothing from the shop on');
  ann.close();
  const ben = await visitor(WELCOME, { storage });
  assert.deepEqual([ben.wallet.coins, ben.wallet.owned, ben.profile.look.scarf], [WELCOME, [], 'bands']);
  ben.close();
  const back = openPage(ann.who.site.browser(), { storage: makeStorage() });
  back.close();
  const again = openPage(site.player(number - 1), {});
  await again.account.start();
  assert.deepEqual([again.wallet.coins, again.wallet.owned, again.profile.look.scarf], [WELCOME - good.price, [good.key], good.id]);
  again.close();
});

test('another tab knows at once what was bought in this one', async () => {
  const storage = makeStorage(), tabs = [], one = await visitor(WELCOME, { storage, tabs }), two = openPage(one.who, { storage, tabs }), good = plain('scarf', WELCOME);
  await two.account.start();
  await one.account.buy(good.key, good.price);
  await new Promise(setImmediate);
  assert.deepEqual([two.wallet.coins, two.wallet.owned], [WELCOME - good.price, [good.key]]);
  one.close();
  two.close();
});

test('a banner hangs when the server says so', async () => {
  const good = GOODS.find((g) => g.kind === 'banner' && g.rarity === 'standard'), ann = await visitor(1200), { account, wallet, line } = ann;
  assert.equal(await account.wear(good.id), false, 'not one they do not have');
  assert.equal(wallet.banner, DEFAULT_BANNER);
  assert.ok((await account.buy(good.key, good.price)).got);
  assert.equal(await account.wear(good.id), true);
  assert.equal(wallet.banner, good.id);
  line.down = true;
  assert.equal(await account.wear(DEFAULT_BANNER), false);
  assert.equal(wallet.banner, good.id, 'the old one still hangs');
  ann.close();
});

test('an account that is deleted takes its things along, and the look goes on with what is free', async () => {
  const ann = await visitor(), { account, wallet, profile } = ann, good = plain('scarf', WELCOME);
  await account.buy(good.key, good.price);
  profile.change({ look: { ...profile.look, skin: 'cinder', scarf: good.id } });
  await account.sync();
  assert.equal(await account.erase(), true);
  assert.deepEqual([wallet.coins, wallet.owned, profile.look.skin, profile.look.scarf], [null, [], 'cinder', 'bands']);
  ann.close();
});

// ---- what the shop says ----

const NOW = dayOf(Date.UTC(2026, 11, 25)), me = (more = {}) => ({ name: 'Ann', color: 1, look: cleanLook(), banner: DEFAULT_BANNER, owned: [], coins: WELCOME, day: NOW, state: 'in', ...more });

test('every tab has something on it, and every key a thing or a set', () => {
  assert.deepEqual(TABS.map(([id]) => id), ['featured', 'banner', 'skin', 'crest', 'scarf', 'vapour']);
  for (const [kind] of TABS.slice(1)) assert.ok(GOODS.some((g) => g.kind === kind));
  for (const { key, kind, name } of GOODS) {
    const ware = wareOf(key);
    assert.deepEqual([ware.key, ware.kind, ware.name, ware.goods.length], [key, kind, name, 1]);
    assert.match(ware.label, /^(Standard|Rare|Epic|Legendary) (banner|skin|crest|scarf|vapour)$/);
  }
  for (const set of SETS) {
    const ware = wareOf(`set:${set.id}`);
    assert.deepEqual([ware.kind, ware.goods.map((g) => g.key), ware.label], ['set', set.keys, `Set of ${set.keys.length}`]);
    assert.ok(ware.goods.some((g) => g.rarity === ware.rarity), 'as rare as the rarest thing in it');
  }
  for (const no of ['skin:courier', 'set:none', '', 'skin', undefined, '__proto__']) assert.equal(wareOf(no), null);
});

test('something goes from for sale to theirs to on, and back off to what everybody starts with', () => {
  for (const { key, kind, id } of GOODS) {
    const sale = stand(key, me()), mine = me({ owned: [key] });
    assert.equal(sale.state, 'sale');
    assert.equal(sale.price, billFor(key, [], NOW).price);
    assert.equal(sale.off, Math.round((1 - sale.price / sale.full) * 100));
    assert.deepEqual([stand(key, mine).state, stand(key, mine).price], ['mine', 0]);
    const { look, banner, flag } = putOn(key, mine), on = { ...mine, look, banner };
    assert.equal(stand(key, on).state, 'on', key);
    assert.equal(flag, kind === 'banner' ? id : null, 'only a banner hangs beside them');
    const off = takeOff(key, on);
    assert.deepEqual([off.look, off.banner], [cleanLook(), DEFAULT_BANNER], key);
  }
});

test('a set counts what is missing, and takes nothing off that is not from it', () => {
  const key = 'set:sun', { goods } = wareOf(key), [first] = goods, part = stand(key, me({ owned: [first.key] }));
  assert.deepEqual(part.missing, goods.slice(1).map((g) => g));
  assert.ok(part.price < stand(key, me()).price);
  const all = me({ owned: goods.map((g) => g.key), look: cleanLook({ scarf: 'dots', duo: false }) }), worn = putOn(key, all);
  assert.deepEqual([worn.look.skin, worn.look.crest, vapourOf(worn.look), worn.look.scarf, worn.look.duo, worn.banner], ['solaris', 'valkyrie', 'ember', 'dots', false, 'gilded-horizon']);
  assert.equal(stand(key, { ...all, ...worn }).state, 'on');
  assert.equal(stand(key, { ...all, ...worn, banner: DEFAULT_BANNER }).state, 'mine', 'with one part missing it can be put on again');
  assert.equal(takeOff(key, { ...all, ...worn }).look.scarf, 'dots');
});

test('there is one thing to do about it, whoever looks', () => {
  const dear = GOODS.find((g) => g.price > WELCOME * 2), cheap = GOODS.find((g) => billFor(g.key, [], NOW).price < WELCOME);
  assert.deepEqual(choice(cheap.key, me()), { act: 'buy', word: 'Buy', note: '' });
  const short = billFor(dear.key, [], NOW).price - WELCOME;
  assert.deepEqual(choice(dear.key, me()), { act: 'earn', word: `Earn ${short.toLocaleString('en')} more`, note: '' });
  assert.equal(choice(dear.key, me({ owned: [dear.key] })).act, 'wear');
  assert.equal(choice(dear.key, { ...me({ owned: [dear.key] }), ...putOn(dear.key, me()) }).act, 'off');
  const guest = choice(cheap.key, me({ coins: null, state: 'out' }));
  assert.equal(guest.act, 'sign-in');
  assert.match(guest.note, ENDLESS ? /Lumens never run out\.$/ : new RegExp(`${WELCOME} Lumens`));
  for (const state of ['asking', 'lost', 'none']) {
    const { act, note } = choice(cheap.key, me({ coins: null, state }));
    assert.equal(act, null, state);
    assert.match(note, /^[A-Z][^!]+\.$/, state);
  }
  assert.equal(choice(cheap.key, me({ state: 'lost' })).act, 'buy', 'what the server says about it is found out by trying');
});

test('the offers end on time, in hours, minutes and seconds', () => {
  assert.deepEqual([0, -5, 999, 61000, 3599001, 86399000].map(countdown), ['0:00:00', '0:00:00', '0:00:01', '0:01:01', '1:00:00', '23:59:59']);
  assert.equal(countdown(dayEnds(Date.UTC(2026, 11, 25, 18)) - Date.UTC(2026, 11, 25, 18)), '6:00:00');
});

test('every line of the books and every part of a pay has a plain word', () => {
  const said = [['welcome', null], ['buy', 'skin:solaris'], ['buy', 'set:sun'], ['buy', 'skin:gone'], ['medal', 'gold:1'], ['medal', 'author:404'], ['best', 1], ['best', '4'], ['daily', null], ['ranked', 1], ['race', '7'], ['gift', null]]
    .map(([why, what]) => bookLine({ why, what }, COURSE_LIST));
  assert.deepEqual(said.slice(0, 5), ['Welcome aboard', 'Solaris', 'Solar Court', 'Something from the shop', `Gold medal on ${COURSE_LIST[0].name}`]);
  for (const line of said) assert.doesNotMatch(line, /undefined|null|NaN/, line);
});

test('what a flight has paid is told as a sum and what it is made of', () => {
  const pay = { earned: 225, parts: [{ why: 'medal', what: 'bronze:1', amount: 20 }, { why: 'medal', what: 'silver:1', amount: 40 }, { why: 'medal', what: 'gold:1', amount: 80 }, { why: 'best', what: '1', amount: 10 }, { why: 'daily', what: null, amount: 75 }] };
  assert.deepEqual(payParts(pay), [{ word: 'Gold medal', amount: 140 }, { word: 'New best', amount: 10 }, { word: 'First flight today', amount: 75 }]);
  assert.match(payHtml(pay), /\+225<\/b>.*Gold medal <b>140<\/b>.*New best <b>10<\/b>.*First flight today <b>75<\/b>/s);
  const one = payHtml({ earned: 46, parts: [{ why: 'ranked', what: '5', amount: 46 }] });
  assert.ok(one.includes('+46') && one.includes('<i>Race</i>'), 'a single part does not repeat the sum');
  for (const none of [null, undefined, { earned: 0, parts: [] }]) assert.equal(payHtml(none), '');
});

test('the page behind the purse promises what the server pays', () => {
  const said = JSON.stringify(EARNING), last = rankedPay({ place: FIELD, home: false }), best = rankedPay({ place: 1, home: true, won: true });
  for (const n of [DAILY, BEST.pay, BEST.most, RACE.most, last, best, racePay({ home: true, beaten: 7 }), racePay({ home: true, beaten: 0 })]) assert.ok(said.includes(String(n)), String(n));
  assert.deepEqual(EARNING.find((e) => e.medals).medals, MEDAL_PAY);
  assert.ok(BANNERS.length > 8);
});
