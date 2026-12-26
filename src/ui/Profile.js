import { slotOf } from '../game/save.js';
import { swatches } from '../actors/palettes.js';
import { BANNERS } from '../net/banners.js';
import { CRESTS, OUTFITS, REACHES, SCARVES, TINTS, TRAILS, VAPOURS, outfitOf, vapourOf } from '../net/looks.js';
import { COLORS, NAME_LENGTH } from '../net/protocol.js';
import { COIN, goodOf, priceOn } from '../net/shop.js';
import { Showcase } from './Showcase.js';
import { googleButton, keycap, medal } from './art.js';
import { amount, lumens } from './coin.js';
import { escapeHtml, formatScore } from './format.js';
import { picture } from './picture.js';
import { FILES, colourOf, tick } from './race/art.js';
import { NOT_HUNG } from './shop-logic.js';
import { accountLine, placeText } from './standing.js';
import { WAYS, dragged, isEnter, neighbour } from './steer.js';
import { inkArt, reachArt, trailArt } from './trail.js';

const DUO = { id: 'duo', name: 'Red and blue' };
const SURE_MS = 3000;
const KEY_TURN = 45;   // px of dragging that one press of Q or E stands for

// Three colours of a skin side by side: its cloth or plates, what is beneath them, and what glows.
const paint = (skin) => { const { shell, suit, core } = swatches(skin), css = (hex) => `#${hex.toString(16).padStart(6, '0')}`; return `<i style="--a:${css(shell)};--b:${css(suit)};--d:${css(core)}"></i>`; };

const cardHtml = ({ id, name }) => `<button class="card" role="radio" data-act="me-outfit" data-outfit="${id}"><i><img alt="" decoding="async" draggable="false"></i><span>${name}</span></button>`;

// What a look is made of. Everything but the colour can also come from the shop, under the key `part:id`.
const PARTS = [
  { part: 'crest', label: 'Crest', list: CRESTS },
  { part: 'scarf', label: 'Scarf', list: SCARVES },
  { part: 'vapour', label: 'Vapour', list: VAPOURS },
  { part: 'banner', label: 'Banner', list: BANNERS },
  { part: 'colour', label: 'Colour', list: [DUO, ...COLORS] },
];
const TRAIL_ROWS = [
  { part: 'trail', label: 'Style', list: TRAILS, worn: ({ look }) => look.trail, art: trailArt },
  { part: 'tint', label: 'Colours', list: TINTS, worn: ({ look }) => look.tint, art: inkArt },
  { part: 'reach', label: 'Length', list: [...REACHES].sort((a, b) => a.seconds - b.seconds), worn: ({ look }) => look.reach, art: reachArt },
];
const wornOf = (part, { look, color, banner }) => ({ vapour: vapourOf(look), banner, colour: look.duo ? DUO.id : color })[part] ?? look[part];
const artOf = (part, id, who) => (part === 'colour' ? `<i${id === DUO.id ? ' class="is-duo"' : ` style="--c:${colourOf(id)}"`}></i>` : picture(part, id, who));

const partHtml = ({ part, label }) => `<button class="part" role="tab" data-act="me-part" data-id="${part}"><span></span><b>${label}</b></button>`;
const tilesHtml = (list) => list.map(({ id }) =>
  `<button class="tile" role="radio" data-wear="${id}"><span></span><small></small></button>`).join('');
const pickHtml = ({ part, label, list }) => `<div class="tiles" data-part="${part}" role="radiogroup" aria-label="${label}">${tilesHtml(list)}</div>`;
const rowHtml = ({ part, label, list }) => `<div class="pick" data-part="${part}"><p><small>${label}</small><b></b></p>
  <div class="tiles" role="radiogroup" aria-label="${label}">${list.map(({ id, name }) =>
    `<button class="tile" role="radio" data-act="me-wear" data-wear="${id}" aria-label="${name}"><span></span></button>`).join('')}</div></div>`;

const TABS = [['skin', 'Skin'], ['look', 'Details'], ['trail', 'Trail'], ['runs', 'Best runs']];
const nameOf = (color) => COLORS.find((c) => c.id === color).name;
// What the player should know about how others see it.
const NOTES = {
  look: ({ look, color }) => (look.duo ? `Online everyone wears one colour. Yours is ${nameOf(color)}.` : ''),
  trail: ({ look, color }) => (look.trail === 'none' ? 'In a race you still leave a thin one, because others can fly in it.' : `From far off, others see it in your race colour, ${nameOf(color)}.`),
};

// The Profile screen, the fourth view of the title screen: who the player is to others, their trail, their best runs and their account.
// Beside it is where the courier stands. See Showcase.js and src/game/wardrobe.js.
export class Profile {
  #tab = 'skin';
  #outfit = null;
  #closet = new Map();   // last paint and crest used on each outfit
  #part = 'skin';       // the part of the look that is laid out
  #drawn = new WeakMap();   // what each node shows, so that only what changed is drawn again
  #sure = 0;
  #busy = false;
  #said = null;
  #hitch = false;       // the server did not take the last banner

  constructor(host) {
    this.host = host;
    this.el = document.createElement('div');
    this.el.className = 'dresser';
    this.el.innerHTML = `
      <div class="scrim"></div>
      <div class="room"><div class="who"><b></b><small></small><p></p></div><p class="room-turn"><span class="keys" data-on="mouse">${keycap('Q')}${keycap('E')}</span><span data-on="mouse">Turn</span><span data-on="touch">Drag to turn</span></p></div>
      <section class="profile" aria-label="Profile">
        <header><h2>Profile</h2>
          <label class="field name"><span class="field-label">Your name</span>
            <input type="text" name="name" maxlength="${NAME_LENGTH}" autocomplete="off" spellcheck="false" enterkeyhint="done" aria-label="Your name"></label>
          <div class="tabs" role="tablist">${TABS.map(([id, name]) => `<button class="link" role="tab" data-act="me-tab" data-tab="${id}"><span>${name}</span></button>`).join('')}</div></header>
        <div class="panel" data-tab="look">
          <div class="cards" role="radiogroup" aria-label="Outfit">${OUTFITS.map(cardHtml).join('')}</div>
          <div class="parts" role="tablist" aria-label="Details">${PARTS.map(partHtml).join('')}</div>
          <p class="pick"><b></b><span></span></p><div class="tiles" data-part="skin" role="radiogroup" aria-label="Paint"></div>
          ${PARTS.map(pickHtml).join('')}<p class="pick-note" role="status"></p></div>
        <div class="panel" data-tab="trail">${TRAIL_ROWS.map(rowHtml).join('')}<p class="pick-note" role="status"></p></div>
        <ol class="panel runs" data-tab="runs"></ol>
        <footer><div class="keep"></div>
          <button class="link back" data-act="back">${keycap('Esc')}<span>Back</span></button>
          <a class="link small" href="/privacy.html" target="_blank" rel="noopener"><span>Privacy</span></a></footer>
      </section>`;
    const $ = (selector) => this.el.querySelector(selector);
    this.$name = $('.name input');
    this.$who = $('.who');
    this.$cards = [...this.el.querySelectorAll('.card')];
    this.$paints = $('.tiles[data-part="skin"]');
    this.$pick = $('[data-tab="look"] .pick');
    this.$note = $('[data-tab="look"] .pick-note');
    this.$trailNote = $('[data-tab="trail"] .pick-note');
    this.$runs = $('.runs');
    this.$keep = $('.keep');
    this.showcase = new Showcase();
    $('.room').prepend(this.showcase.el);

    this.$name.addEventListener('focus', () => this.$name.select());
    this.$name.addEventListener('change', () => this.me.change({ name: this.$name.value }));
    this.$name.addEventListener('blur', () => { this.$name.value = this.me.name; });
    for (const type of ['focusin', 'focusout']) this.el.addEventListener(type, () => this.#paintPick());
    dragged($('.room'), (px) => host.emit('turn', px));
    for (const type of ['pointerover', 'focusin']) this.el.addEventListener(type, (e) => {
      const card = e.target.closest('.card'), tile = e.target.closest('.tile'), part = tile?.closest('[data-part]').dataset.part;
      if (card) host.emit('fit', this.#asLeft(card.dataset.outfit));
      else if (part === 'crest' || part === 'skin') host.emit('fit', { ...this.me.look, [part]: tile.dataset.wear });
    });
  }

  join({ profile, save, account, courses }) {
    Object.assign(this, { me: profile, save, account, wallet: account.wallet });
    this.courses = courses;
    this.$runs.innerHTML = courses.map((c) => `<li><button class="run" data-act="board" data-board="${Number(c.id)}"></button></li>`).join('');
    this.$runs.style.setProperty('--count', courses.length);
    this.runs = [...this.$runs.querySelectorAll('.run')];
    profile.listen(() => this.#paintLook());
    account.wallet.listen(() => this.#paintLook());
    save.listen(() => this.#paintRuns());
    account.listen((what) => {
      if (what === 'state') this.#said = null;
      this.#paintRuns();
      this.#paintAccount();
    });
    this.#show(this.#tab);
    this.#paintRuns();
    this.#paintAccount();
  }

  get box() { return this.showcase.box; }
  get items() { return [...this.el.querySelectorAll('button, input, a')]; }
  get first() { return this.el.querySelector('.tabs [aria-selected="true"]'); }

  // A new visit starts with the skins, and without what was said during the last one. Whoever comes back from the shop, where
  // the tile of `key` has led them, is still where they were. Returns what gets the focus.
  enter(key = null) {
    this.open = true;
    this.showcase.keep();
    this.#said = null;
    this.#calmDown();
    this.#show(key && this.#part !== 'skin' ? 'look' : 'skin');
    return (key && this.el.querySelector(`.tile[data-wear="${key.split(':')[1]}"]:not([hidden] *)`)) || this.first;
  }

  leave() {
    this.open = false;
    this.host.emit('fly', false);
    this.showcase.empty(() => { for (const node of this.el.querySelectorAll('.part, .tile')) this.#draw(node.firstChild, ''); });
  }

  act(act, node) {
    const { dataset } = node;
    switch (act) {
      case 'me-tab': return this.#show(dataset.tab);
      case 'me-outfit':
        this.me.change({ look: this.#asLeft(dataset.outfit) });
        return this.host.emit('show', 'skin');
      case 'me-part': return this.#open(dataset.id);
      case 'me-wear': return this.#wear(node.closest('[data-part]')?.dataset.part ?? this.#part, dataset.wear);
      case 'me-retry': return this.#retry();
      case 'me-sign-out': this.#calmDown(); return this.account.signOut();
      case 'me-erase': return this.#erase();
    }
  }

  // Keys on this screen. Returns true when the key was used. A letter in the name is never a key.
  key(e, current) {
    const way = WAYS[e.code], typing = e.target === this.$name;
    if (typing) {
      if (e.code === 'Escape' || isEnter(e)) { this.host.focus(this.first); return true; }
      if (!e.code.startsWith('Arrow') || way === 'left' || way === 'right') return false;
    }
    if (way) {
      const isPart = (node) => node?.matches('.part');
      let next = neighbour(this.host.items(), current, way);
      // From below or above it goes to the part that is laid out, not to the one that happens to be there.
      if (isPart(next) && !isPart(current)) next = this.el.querySelector('.part[aria-selected="true"]');
      // And up from the parts are the tabs, also where the name is nearer.
      if (isPart(current) && way === 'up') next = this.first;
      if (!next) return true;
      this.host.focus(next);
      next.scrollIntoView({ block: 'nearest' });
      if (isPart(next) && isPart(current)) this.#open(next.dataset.id);
      return true;
    }
    if (e.code !== 'KeyQ' && e.code !== 'KeyE') return false;
    this.host.emit('turn', e.code === 'KeyQ' ? -KEY_TURN : KEY_TURN);
    return true;
  }

  // ---- inside ----

  #show(tab) {
    this.#tab = tab;
    for (const node of this.el.querySelectorAll('.tabs button')) { node.setAttribute('aria-selected', node.dataset.tab === tab); node.classList.toggle('is-on', node.dataset.tab === tab); }
    // Skin and Details share the selected item's name, price and shop controls.
    for (const node of this.el.querySelectorAll('.panel')) node.hidden = node.dataset.tab !== (tab === 'skin' ? 'look' : tab);
    if (!this.open) return;
    this.host.emit('fly', tab === 'trail');
    if (tab === 'skin') return this.#open('skin');
    if (tab === 'look') return this.#open(this.#part === 'skin' ? 'crest' : this.#part);
    if (tab === 'runs') this.host.emit('face', null);
    this.#paintFlag();
  }

  // Lays out all there is of one part, with the courier turned to where it can be seen.
  #open(part) {
    this.#part = part;
    this.el.querySelector('.parts').hidden = part === 'skin';
    this.el.querySelector('.cards').hidden = part !== 'skin';
    this.#hitch = false;
    for (const node of this.el.querySelectorAll('.part')) { const on = node.dataset.id === part; node.classList.toggle('is-on', on); node.setAttribute('aria-selected', on); }
    for (const node of this.el.querySelectorAll('[data-tab="look"] .tiles')) node.hidden = node.dataset.part !== part;
    if (part === 'banner') this.showcase.meet(this.account).then(() => this.#paintFlag());
    this.host.emit('face', part);
    this.#paintLook();
  }

  #wear(part, id) {
    const { me } = this, { look } = me;
    if (part === 'banner') return this.#hang(id);
    if (part !== 'colour') me.change({ look: { ...look, [part]: id } });
    else if (id === DUO.id) me.change({ look: { ...look, duo: true } });
    else me.change({ color: Number(id), look: { ...look, duo: false } });
    this.host.emit('show', part);
  }

  // Which banner is up is a matter for the server. A guest only has the one, so there is nothing to ask.
  async #hang(id) {
    if (id !== this.wallet.banner) this.#hitch = !(await this.account.wear(id));
    this.#paintLook();
  }

  #draw(node, html, what = html) {
    if (this.#drawn.get(node) === what) return false;
    this.#drawn.set(node, what);
    node.innerHTML = typeof html === 'function' ? html() : html;
    return true;
  }
  // No two pictures of a banner are written alike, so what tells one from another is what it shows.
  #drawArt(node, part, id, who) { this.#draw(node, () => artOf(part, id, who), JSON.stringify([part, id, who.look, who.color])); }

  get #who() { const { me, wallet } = this; return { name: me.name, color: me.color, look: me.look, banner: wallet.banner }; }

  // A different account may own different shop items on the same device.
  #asLeft(outfit) {
    const saved = this.#closet.get(outfit);
    const skin = saved && this.wallet.has('skin', saved.skin) ? saved.skin : outfit;
    const crest = saved && this.wallet.has('crest', saved.crest) ? saved.crest : CRESTS[0].id;
    return { ...this.me.look, skin, crest };
  }

  #options(part) {
    if (part === 'skin') return this.#outfit.skins;
    if (part === 'crest') return [{ ...CRESTS[0], name: this.#outfit.crest }, ...CRESTS.slice(1)];
    return PARTS.find((row) => row.part === part).list;
  }

  #paintOutfit(who) {
    const { skin, crest } = who.look, outfit = OUTFITS.find((o) => o.id === outfitOf(skin));
    this.#closet.set(outfit.id, { skin, crest });
    if (this.#outfit !== outfit) {
      this.#outfit = outfit;
      this.$paints.innerHTML = tilesHtml(outfit.skins);
      this.$who.querySelector('b').textContent = outfit.name;
      this.$who.querySelector('p').textContent = outfit.line;
    }
    this.$who.querySelector('small').textContent = outfit.skins.find((o) => o.id === skin).name;
    for (const card of this.$cards) {
      const id = card.dataset.outfit, img = card.querySelector('img'), src = `${FILES}skins/${this.#asLeft(id).skin}.webp`;
      if (img.getAttribute('src') !== src) img.src = src;
      card.setAttribute('aria-checked', id === outfit.id);
    }
    if (this.#part !== 'skin') return;
    this.$paints.querySelectorAll('.tile').forEach((tile, i) => this.#paintTile(tile, 'skin', outfit.skins[i], skin, who));
  }

  #paintLook() {
    if (!this.open) return;
    const { me, wallet } = this, who = this.#who;
    if (document.activeElement !== this.$name) this.$name.value = me.name;
    this.el.style.setProperty('--c', colourOf(me.color));
    this.#paintOutfit(who);
    for (const { part, label } of PARTS) {
      const list = this.#options(part);
      const id = wornOf(part, who), slot = this.el.querySelector(`.part[data-id="${part}"]`);
      slot.setAttribute('aria-label', `${label}: ${list.find((o) => o.id === id).name}`);
      this.#drawArt(slot.firstChild, part, id, who);
      if (part !== this.#part) continue;
      this.el.querySelectorAll(`.tiles[data-part="${part}"] .tile`).forEach((tile, i) => this.#paintTile(tile, part, list[i], id, who));
    }
    this.$note.hidden = this.#part === 'skin';
    this.$note.textContent = this.#hitch ? NOT_HUNG : this.#part === 'colour' ? NOTES.look(me) : '';
    for (const { part, list, worn, art } of TRAIL_ROWS) {
      const row = this.el.querySelector(`[data-tab="trail"] .pick[data-part="${part}"]`), id = worn(me);
      row.querySelector('b').textContent = list.find((o) => o.id === id).name;
      [...row.querySelectorAll('.tile')].forEach((tile, i) => {
        tile.setAttribute('aria-checked', list[i].id === id);
        this.#draw(tile.firstChild, art(list[i].id, me));
      });
    }
    this.$trailNote.textContent = NOTES.trail(me);
    this.#paintPick();
    this.#paintFlag();
  }

  // What is not theirs is there too, darker and with its price, and leads to its place in the shop.
  #paintTile(tile, part, { id, name }, worn, who) {
    const good = goodOf(`${part}:${id}`), locked = Boolean(good) && !this.wallet.has(part, id), price = locked ? priceOn(good, this.wallet.day) : 0;
    tile.className = `tile${good ? ` is-${good.rarity}` : ''}${locked ? ' is-locked' : ''}${tile.matches('.is-focus') ? ' is-focus' : ''}`;
    tile.dataset.act = locked ? 'shop' : 'me-wear';
    if (good) tile.dataset.key = good.key;
    tile.setAttribute('aria-checked', id === worn);
    tile.setAttribute('aria-label', locked ? `${name}, ${amount(price)} ${COIN.many} in the shop` : name);
    if (part === 'skin') this.#draw(tile.firstChild, paint(id));
    else this.#drawArt(tile.firstChild, part, id, who);
    this.#draw(tile.lastChild, locked ? lumens(price) : '');
  }

  // The name of what they are at, or of what they have on.
  #paintPick() {
    if (!this.open || !this.#outfit) return;
    const at = document.activeElement?.closest(`.tiles[data-part="${this.#part}"] .tile`), list = this.#options(this.#part), worn = wornOf(this.#part, this.#who);
    const { id, name } = list.find((o) => String(o.id) === (at?.dataset.wear ?? String(worn))), good = goodOf(`${this.#part}:${id}`);
    const locked = good && !this.wallet.has(this.#part, id);
    this.#draw(this.$pick.firstChild, name);
    this.$pick.className = `pick${good ? ` is-${good.rarity}` : ''}`;
    this.#draw(this.$pick.lastChild, locked ? `${lumens(priceOn(good, this.wallet.day))}in the shop` : id === worn ? `${tick()}On` : good ? 'Yours' : '');
  }

  #paintFlag() {
    if (!this.open) return;
    this.showcase.hang(this.#who, this.#tab === 'look' && this.#part === 'banner' ? this.wallet.banner : null);
  }

  #paintRuns() {
    const { records } = this.save;
    this.courses.forEach((course, i) => {
      const record = records[slotOf(course)], at = this.account.placeOf(course);
      this.#draw(this.runs[i], `${medal(record?.medal)}<span>${escapeHtml(course.name)}</span>
        <b>${record ? formatScore(course, record.best) : course.endless ? 'No run yet' : 'No time yet'}</b><i>${record && at ? placeText(at) : ''}</i>`);
    });
  }

  #paintAccount() {
    const { account } = this, { state, id } = account, link = (act, text, more = '') => `<button class="link${more}" data-act="${act}"${this.#busy ? ' disabled' : ''}><span>${text}</span></button>`;
    const text = `<p role="status">${escapeHtml(this.#said ?? accountLine(account))}</p>`;
    const acts = state === 'none' ? '' : id !== null ? link('me-sign-out', 'Sign out') + link('me-erase', this.#sure ? 'Press again to delete' : 'Delete account', this.#sure ? ' is-sure' : ' small')
      : state === 'lost' ? link('me-retry', 'Try again') : '';
    if (this.#draw(this.$keep, id === null && state === 'out' ? googleButton() + text : `${text}${acts && `<div>${acts}</div>`}`)) this.host.keep();
  }

  async #retry() {
    this.#said = 'One moment.';
    this.#paintAccount();
    await this.account.sync();
    this.#said = null;
    this.#paintAccount();
  }

  // Deleting takes two presses, like leaving a race.
  async #erase() {
    if (!this.#sure) {
      this.#sure = setTimeout(() => this.#calmDown(), SURE_MS);
      return this.#paintAccount();
    }
    this.#busy = true;
    this.#said = 'Deleting your account.';
    this.#calmDown();
    const gone = await this.account.erase();
    this.#busy = false;
    this.#said = gone ? 'Your account is deleted. Your look and times stay in this browser.' : 'That did not work. Your account is still there.';
    this.#paintAccount();
  }

  #calmDown() {
    clearTimeout(this.#sure);
    this.#sure = 0;
    this.#paintAccount();
  }
}
