import { DEFAULT_BANNER, cleanBanner } from '../net/banners.js';
import { ENDLESS, dayOf, goodOf, has } from '../net/shop.js';
import { Kept } from './owned.js';

// What the page knows of a purse: the Lumens in it, what they have bought, and which banner is up. The server keeps the books.
// This is a copy that stays in the browser, so that a page without a connection still knows what belongs to them.
// `coins` is null for a guest, and Infinity while nobody runs out. listen(ear) calls ear('purse') whenever something
// about it has changed.
export class Wallet extends Kept {
  #clock;
  #endless;
  #ahead = 0;   // ms that the clock of the server is ahead of ours

  constructor({ storage, now = () => Date.now(), endless = ENDLESS } = {}) {
    super('soar.purse', storage);
    this.#clock = now;
    this.#endless = endless;
    this.refresh();
  }

  // Another tab may have been shopping.
  refresh() { this.show(this.read()); }

  // The time on the server, because the offers of a day end there.
  get now() { return this.#clock() + this.#ahead; }
  get day() { return dayOf(this.now); }

  // Whether the first flight of today still brings its bonus.
  get daily() { return this.coins !== null && this.paid !== this.day; }

  has(kind, id) { return has(this.owned, kind, id); }

  view({ id = null, coins, owned, banner, paid = null }) {
    this.owner = id;
    const known = id !== null && Number.isInteger(coins) && coins >= 0;
    this.coins = !known ? null : this.#endless ? Infinity : coins;
    this.owned = Array.isArray(owned) ? owned.filter(goodOf) : [];
    this.banner = cleanBanner(banner ?? DEFAULT_BANNER);
    this.paid = paid;
    return { purse: [id, known && coins, this.owned, this.banner, this.daily] };
  }

  // The browser is somebody else's now. The server has what was theirs.
  turn(id) {
    if (this.owner === id) return;
    this.edit((all) => {
      for (const key of Object.keys(all)) delete all[key];
      if (id !== null) all.id = id;
    });
  }

  // The purse of `id` as the server has it: { coins, owned, banner, daily, now }.
  take(id, purse) {
    if (!purse) return;
    if (Number.isFinite(purse.now)) this.#ahead = purse.now - this.#clock();
    const { coins, owned, banner, daily } = purse;
    this.edit((all) => Object.assign(all, { id, coins, owned, banner, paid: daily ? null : this.day }));
  }

  // A flight has paid. `pay` is what the server said about it: { earned, parts, coins }.
  earn(pay) {
    if (!pay || this.owner === null) return;
    this.edit((all) => Object.assign(all, { coins: pay.coins }, pay.parts.some(({ why }) => why === 'daily') && { paid: this.day }));
  }
}
