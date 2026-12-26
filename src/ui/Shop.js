import { RARITIES } from '../net/banners.js';
import { COIN, GOODS, SETS, dayEnds, offersOn } from '../net/shop.js';
import { Showcase } from './Showcase.js';
import { googleButton, keycap, medal } from './art.js';
import { amount, coin, lumens } from './coin.js';
import { escapeHtml } from './format.js';
import { agoText } from './ladder-logic.js';
import { picture } from './picture.js';
import { colourOf, tick } from './race/art.js';
import { EARNING, NOT_HUNG, START, TABS, bookLine, choice, countdown, putOn, refusal, stand, takeOff, wareOf } from './shop-logic.js';
import { WAYS, dragged, neighbour } from './steer.js';
import './shop.css';

const KEY_TURN = 45;     // px of dragging that one press of Q or E stands for
const COUNT_MS = 800;    // how long the purse takes to get to a new sum
const BOOKS = 'books';   // the tab behind the purse

const still = matchMedia('(prefers-reduced-motion: reduce)');

const artOf = ({ kind, id }, who) => `<span class="good-art" data-kind="${kind}">${picture(kind, id, who)}</span>`;
// How rare something is can be counted as well as seen.
const gems = (rarity) => `<i class="gems" aria-hidden="true">${'<i></i>'.repeat(RARITIES.indexOf(rarity) + 1)}</i>`;

// The shop, a view of the title screen like Profile, and with the same dressing room at its side: whatever is picked is on
// the courier at once, and a banner hangs next to them. See docs/SHOP.md.
export class Shop {
  #tab = 'featured';
  #seen = null;      // the key of what is looked at
  #step = null;      // 'sure' while they are asked whether they mean it, 'new' right after buying
  #busy = false;
  #said = null;
  #books = null;
  #shown = null;     // the sum on the purse
  #drawn = new Map();
  #clock = 0;

  constructor(host) {
    this.host = host;
    this.el = document.createElement('div');
    this.el.className = 'shopper';
    this.el.innerHTML = `
      <div class="scrim"></div>
      <div class="shop-stage">
        <p class="room-turn"><span class="keys" data-on="mouse">${keycap('Q')}${keycap('E')}</span><span data-on="mouse">Turn</span></p>
        <div class="ware" role="status"></div></div>
      <section class="shelves" aria-label="Shop">
        <header><h2>Shop</h2><button class="purse" data-act="shop-tab" data-id="${BOOKS}" aria-label="Your ${COIN.many}"><span></span></button>
          <div class="tabs" role="tablist">${TABS.map(([id, name]) => `<button class="link" role="tab" data-act="shop-tab" data-id="${id}"><span>${name}</span></button>`).join('')}</div></header>
        <div class="panel"></div>
        <footer><button class="link back" data-act="back">${keycap('Esc')}<span>Back</span></button><p class="shop-day"></p></footer>
      </section>`;
    this.$ = (selector) => this.el.querySelector(selector);
    this.showcase = new Showcase();
    this.showcase.el.insertAdjacentHTML('beforeend', '<div class="shop-burst" aria-hidden="true"></div>');
    this.$('.shop-stage').prepend(this.showcase.el);
    dragged(this.$('.shop-stage'), (px) => host.emit('turn', px));
  }

  join({ profile, account, courses }) {
    Object.assign(this, { me: profile, account, wallet: account.wallet, courses });
    profile.listen(() => this.#paint());
    this.wallet.listen(() => this.#paint());
    account.listen((what) => { if (what === 'state') { this.#said = null; if (this.open) this.#fetch(); this.#paint(); } });
  }

  get box() { return this.showcase.box; }
  get items() { return [...this.el.querySelectorAll('.shelves button, .ware button')]; }
  get first() { return this.$('.is-seen') ?? this.$('[role="tab"][aria-selected="true"]'); }

  // `key` is something to go straight to.
  enter(key = null) {
    const ware = key && wareOf(key);
    this.open = true;
    this.showcase.keep();
    this.#shown = null;
    this.#fetch();
    this.#show(!ware || ware.kind === 'set' ? 'featured' : ware.kind, ware ? key : null);
    this.$('.is-seen')?.scrollIntoView({ block: 'nearest' });
    this.#clock = setInterval(() => this.#tick(), 1000);
  }

  leave() {
    this.open = false;
    clearInterval(this.#clock);
    cancelAnimationFrame(this.counting);
    this.#step = this.#said = null;
    this.host.emit('try', null);
    this.showcase.empty(() => { for (const part of ['.panel', '.ware']) this.#draw(this.$(part), ''); });
  }

  act(act, { dataset: { id } }) {
    switch (act) {
      case 'shop-tab': return this.#show(id);
      // Pressed twice, a card leads on to what can be done with it.
      case 'shop-see': if (id !== this.#seen) return this.#see(id); return this.host.focus(this.$('.ware button'));
      case 'shop-buy': return this.#ask('sure');
      case 'shop-not': return this.#ask(null);
      case 'shop-sure': return this.#buy();
      case 'shop-wear': return this.#wear(putOn(this.#seen, this.#who));
      case 'shop-off': return this.#wear(takeOff(this.#seen, this.#who));
      case 'shop-retry': return this.account.sync();
    }
  }

  // Returns true when the key was used.
  key(e, current) {
    if (e.code === 'Escape' && this.#step) { this.#ask(null); return true; }
    const way = WAYS[e.code];
    if (way) {
      const isTab = (node) => node?.matches('[role="tab"]'), on = (part) => this.$(part).contains(current), seen = this.$('.is-seen');
      if (this.#tab === BOOKS && this.#read(way)) return true;
      let next = neighbour(this.host.items(), current, way);
      // Off the end of a shelf it goes to what can be done with the thing, and from there back to the thing.
      if (on('.panel') && way === 'right' && !this.$('.shelves').contains(next)) next = this.$('.ware button') ?? next;
      else if (on('.ware') && way === 'left' && seen && !this.$('.ware').contains(next)) next = seen;
      // From the shelf up it goes to the name of that shelf, not to the one that happens to be above.
      if (isTab(next) && !isTab(current)) next = this.$('[role="tab"][aria-selected="true"]') ?? next;
      if (!next) return true;
      this.host.focus(next);
      next.scrollIntoView({ block: 'nearest' });
      if (isTab(next) && isTab(current)) this.#show(next.dataset.id);
      else if (next.matches('.good')) this.#see(next.dataset.id);
      return true;
    }
    if (e.code !== 'KeyQ' && e.code !== 'KeyE') return false;
    this.host.emit('turn', e.code === 'KeyQ' ? -KEY_TURN : KEY_TURN);
    return true;
  }

  // ---- inside ----

  // The page behind the purse has nothing on it to walk to, so there the arrows scroll. Returns whether it moved.
  #read(way) {
    const panel = this.$('.panel'), was = panel.scrollTop;
    if (way === 'down' || way === 'up') panel.scrollTop += (way === 'down' ? 0.4 : -0.4) * panel.clientHeight;
    return panel.scrollTop !== was;
  }

  // Whoever is looking, and everything a price or a word depends on.
  get #who() {
    const { me, wallet, account } = this;
    return { name: me.name, color: me.color, look: me.look, banner: wallet.banner, owned: wallet.owned, coins: wallet.coins, day: wallet.day, state: account.state };
  }

  async #fetch() {
    const { account } = this, { id } = account, [books] = await Promise.all([id === null ? null : account.books(), this.showcase.meet(account)]);
    if (id !== account.id) return;
    if (books || id === null) this.#books = books;
    this.#paint();
  }

  #show(tab, key = null) {
    this.#tab = tab;
    for (const node of this.el.querySelectorAll('[data-act="shop-tab"]')) { const on = node.dataset.id === tab; node.classList.toggle('is-on', on); if (node.matches('[role="tab"]')) node.setAttribute('aria-selected', on); }
    this.$('.panel').scrollTop = 0;
    const list = tab === BOOKS ? [] : tab === 'featured' ? offersOn(this.wallet.day).map((o) => o.key) : GOODS.filter((g) => g.kind === tab).map((g) => g.key);
    // The page behind the purse is not about anything on the shelves, so whatever was on stays on.
    if (key ?? list[0]) this.#see(key ?? list[0]);
    this.#paint();
  }

  #see(key) {
    if (key !== this.#seen) this.#step = this.#said = null;
    this.#seen = key;
    const { look } = putOn(key, this.#who), { kind } = wareOf(key), own = JSON.stringify(look) === JSON.stringify(this.me.look);
    this.host.emit('try', own ? null : look);
    this.host.emit('show', kind === 'set' ? 'skin' : kind);
    this.#paint();
  }

  #ask(step) {
    this.#step = step;
    this.#said = null;
    this.#paintWare();
    this.host.focus(this.$('.ware button'));
  }

  async #buy() {
    const key = this.#seen, who = this.#who;
    if (this.#busy) return;
    this.#busy = true;
    this.#paintWare();
    const { no } = await this.account.buy(key, stand(key, who).price);
    this.#busy = false;
    if (!no) {
      this.account.books().then((books) => { if (books) this.#books = books; this.#paint(); });
      if (this.open) this.#cheer(wareOf(key).rarity);
    }
    if (this.#seen === key) {
      this.#step = no ? null : 'new';
      this.#said = no ? refusal(no) : null;
    }
    this.#paint();
    if (this.open) this.host.focus(this.$('.ware button'));
  }

  // Everything that is wearable is part of the profile. Which banner is up is a matter for the server.
  async #wear({ look, banner }) {
    const { me, wallet, account } = this;
    this.#step = null;
    if (JSON.stringify(look) !== JSON.stringify(me.look)) me.change({ look });
    if (banner !== wallet.banner) {
      this.#busy = true;
      this.#paintWare();
      const hung = await account.wear(banner);
      this.#busy = false;
      this.#said = hung ? null : NOT_HUNG;
    }
    this.host.emit('try', null);
    this.#paint();
    if (this.open) this.host.focus(this.$('.ware button'));
  }

  #cheer(rarity) {
    const rank = RARITIES.indexOf(rarity), node = this.$('.shop-burst');
    this.host.sound('bought', rank);
    this.host.emit('cheer');
    if (still.matches) return;
    const count = 14 + rank * 8;
    node.className = `shop-burst is-${rarity}`;
    node.innerHTML = `<b></b><b></b>${Array.from({ length: count }, (_, i) => `<i style="--a:${(i / count * 360 + (i % 3) * 7).toFixed(1)}deg;--far:${(0.7 + ((i * 7) % 10) / 16).toFixed(2)};--late:${((i % 5) * 0.03).toFixed(2)}s"></i>`).join('')}`;
    clearTimeout(this.bursting);
    this.bursting = setTimeout(() => { node.innerHTML = ''; }, 1800);
  }

  #tick() {
    const { wallet } = this;
    if (this.day !== wallet.day) return this.#paint();
    for (const node of this.el.querySelectorAll('.until')) node.textContent = countdown(dayEnds(wallet.now) - wallet.now);
  }

  // ---- what it looks like ----

  // `what` says what the markup shows. A shelf needs that, because no two pictures of a banner are written alike.
  #draw(node, html, what = html) {
    if (this.#drawn.get(node) === what) return false;
    this.#drawn.set(node, what);
    node.innerHTML = typeof html === 'function' ? html() : html;
    return true;
  }

  #paint() {
    if (!this.open) return;
    const who = this.#who;
    // Whatever was on offer when the day ended is not any more.
    if (this.day !== undefined && this.day !== who.day && this.#tab === 'featured') { this.day = who.day; return this.#show('featured'); }
    this.day = who.day;
    this.el.style.setProperty('--c', colourOf(who.color));
    const panel = this.$('.panel'), isNew = !who.owned.length && this.#books?.length === 1 && this.#books[0].why === 'welcome';
    panel.dataset.tab = this.#tab;
    if (this.#tab === BOOKS) this.#draw(panel, this.#booksHtml(who));
    else this.#draw(panel, () => (this.#tab === 'featured' ? this.#featuredHtml(who, isNew) : this.#shelfHtml(who)), JSON.stringify([this.#tab, isNew, who.day, who.owned, who.banner, who.look, who.color]));
    for (const node of panel.querySelectorAll('.good')) { const on = node.dataset.id === this.#seen; node.classList.toggle('is-seen', on); node.setAttribute('aria-pressed', on); }
    const kind = this.#tab, all = GOODS.filter((g) => g.kind === kind);
    this.#draw(this.$('.shop-day'), all.length ? `${all.filter((g) => who.owned.includes(g.key)).length} of ${all.length} are yours` : this.#tab === 'featured' ? `New offers in <b class="until">${countdown(dayEnds(this.wallet.now) - this.wallet.now)}</b>` : '');
    if (this.#seen) { const { flag, look } = putOn(this.#seen, who); this.showcase.hang({ ...who, look }, flag); }
    this.#paintPurse(who);
    this.#paintWare();
    this.host.keep();
  }

  // The purse counts to a new sum, so that nobody misses that it has changed.
  #paintPurse({ coins }) {
    const node = this.$('.purse > span'), from = this.#shown, put = (n) => { this.#shown = n; this.#draw(node, coins === null ? '' : lumens(n)); };
    cancelAnimationFrame(this.counting);
    this.$('.purse').hidden = coins === null;
    if (coins === null) this.#shown = null;
    if (coins === null || from === null || from === coins || still.matches) return put(coins);
    const began = performance.now(), step = (now) => {
      const t = Math.min(1, Math.max(0, (now - began) / COUNT_MS));
      put(Math.round(from + (coins - from) * (1 - (1 - t) ** 3)));
      if (t < 1) this.counting = requestAnimationFrame(step);
    };
    this.$('.purse').classList.toggle('is-more', coins > from);
    this.counting = requestAnimationFrame(step);
  }

  #costHtml({ state, price, full, off }) {
    if (state !== 'sale') return `<span class="good-have">${tick()}${state === 'on' ? 'On' : 'Yours'}</span>`;
    return `<span class="good-cost">${off ? `<s>${amount(full)}</s>` : ''}${lumens(price)}</span>`;
  }

  #cardHtml(key, who, more = '') {
    const ware = wareOf(key), at = stand(key, who), art = ware.kind === 'set' ? `<span class="good-parts">${ware.goods.map((g) => artOf(g, who)).join('')}</span>` : artOf(ware.goods[0], who);
    return `<button class="good is-${ware.rarity}${more}" data-act="shop-see" data-id="${key}" data-kind="${ware.kind}">
      ${art}${gems(ware.rarity)}${at.off && at.state === 'sale' ? `<i class="good-off">\u2212${at.off}%</i>` : ''}
      <span class="good-text"><b class="good-name">${ware.name}</b>${more ? `<span class="good-line">${ware.line}</span>` : ''}${this.#costHtml(at)}</span></button>`;
  }

  #featuredHtml(who, isNew) {
    const [first, ...rest] = offersOn(who.day);
    return `${isNew ? `<p class="shop-hello">${coin()}<b>Welcome aboard</b><span>${START}</span></p>` : ''}
      <div class="goods is-today">${this.#cardHtml(first.key, who, ' is-wide')}${rest.map((o) => this.#cardHtml(o.key, who)).join('')}</div>
      <h3>Sets</h3><div class="goods is-sets">${SETS.map((s) => this.#cardHtml(`set:${s.id}`, who, ' is-set')).join('')}</div>`;
  }

  #shelfHtml(who) {
    const all = GOODS.filter((g) => g.kind === this.#tab);
    return `<div class="goods" data-count="${all.length}">${all.map((g) => this.#cardHtml(g.key, who)).join('')}</div>`;
  }

  #booksHtml({ coins }) {
    const { wallet } = this, rows = EARNING.map(({ what, more, pay, medals }) => `<li><span><b>${what}</b>${more}</span>${medals
      ? `<i class="book-medals">${Object.entries(medals).map(([tier, n]) => `<i>${medal(tier)}${n}</i>`).join('')}</i>` : `<i>${coin()}${pay}</i>`}</li>`).join('');
    const today = wallet.daily ? 'Your first flight today is still to come.' : `Today\u2019s first flight is paid. The next one is in <b class="until">${countdown(dayEnds(wallet.now) - wallet.now)}</b>.`;
    const last = (this.#books ?? []).map((line) => `<li><span>${escapeHtml(bookLine(line, this.courses))}</span><small>${agoText(line.at, wallet.now)}</small><i class="${line.amount < 0 ? 'is-out' : 'is-in'}">${line.amount < 0 ? '\u2212' : '+'}${amount(Math.abs(line.amount))}</i></li>`).join('');
    return `<h3>What flying brings in</h3><ul class="book book-earn">${rows}</ul>${coins === null ? '' : `<p class="book-today">${today}</p>`}
      ${last ? `<h3>Lately</h3><ul class="book">${last}</ul>` : ''}`;
  }

  #paintWare() {
    const node = this.$('.ware'), key = this.#seen;
    if (!key) return this.#draw(node, '');
    const ware = wareOf(key), who = this.#who, at = stand(key, who), { act, word, note } = choice(key, who), off = this.#busy ? ' disabled' : '';
    const slab = (name, text, more = '') => `<button class="slab${more}" data-act="shop-${name}"${off}><span>${text}</span></button>`, link = (name, text) => `<button class="link" data-act="shop-${name}"${off}><span>${text}</span></button>`;
    const price = `${lumens(at.price)}${at.off ? `<s>${amount(at.full)}</s>` : ''}`;
    let acts, line = this.#said ?? note, title = ware.name;
    if (this.#step === 'sure' && act === 'buy') {
      title = `${ware.name}?`;
      line = `${amount(at.price)} of your ${amount(who.coins)} ${COIN.many}. ${who.coins === Infinity ? 'They never run out.' : `${amount(who.coins - at.price)} stay.`}`;
      acts = slab('sure', this.#busy ? 'One moment' : 'Buy it', ' is-gold') + link('not', 'Not now');
    } else {
      if (this.#step === 'new') line = 'It is yours.';
      acts = {
        buy: () => slab('buy', `Buy${price}`, ' is-gold'), wear: () => slab('wear', word), off: () => link('off', word),
        earn: () => `<span class="ware-price">${price}</span><button class="link" data-act="shop-tab" data-id="${BOOKS}"><span>${word}</span></button>`,
        'sign-in': () => `<span class="ware-price">${price}</span>${googleButton()}`,
      }[act]?.() ?? `<span class="ware-price">${price}</span>${who.state === 'lost' ? link('retry', 'Try again') : ''}`;
    }
    // Only the parts of a set need to be told.
    const parts = ware.kind === 'set' ? `<ul class="ware-parts">${ware.goods.map((g) => `<li class="${at.missing.includes(g) ? '' : 'is-mine'}">${at.missing.includes(g) ? '' : tick()}${g.name}<small>${g.kind}</small></li>`).join('')}</ul>` : '';
    node.className = `ware is-${ware.rarity}${this.#step ? ` is-${this.#step}` : ''}`;
    if (this.#draw(node, `<p class="ware-kind">${gems(ware.rarity)}${ware.label}</p><h3>${title}</h3><p class="ware-line">${ware.line}</p>${parts}
      <div class="ware-acts">${acts}</div><p class="ware-note">${line}</p>`)) this.host.keep();
  }
}
