import { slotOf } from '../game/save.js';
import { CRESTS, REACHES, SCARVES, SKINS, TINTS, TRAILS } from '../net/looks.js';
import { COLORS, NAME_LENGTH } from '../net/protocol.js';
import { googleButton, keycap, medal } from './art.js';
import { cloth } from './cloth.js';
import { face } from './face.js';
import { escapeHtml, formatScore } from './format.js';
import { colourOf } from './race/art.js';
import { accountLine, placeText } from './standing.js';
import { WAYS, neighbour } from './steer.js';
import { inkArt, reachArt, trailArt } from './trail.js';

const DUO = { id: 'duo', name: 'Red and blue' };
const SURE_MS = 3000;
const KEY_TURN = 45;   // px of dragging that one press of Q or E stands for

// The rows on each tab of the wardrobe: what is on offer, what `me` wears of it, and the picture of one choice.
const ROWS = {
  look: [
    { part: 'skin', label: 'Skin', list: SKINS, worn: ({ look }) => look.skin, art: (skin, { look, color }) => face({ look: { ...look, skin }, color }) },
    { part: 'crest', label: 'Crest', list: CRESTS, worn: ({ look }) => look.crest, art: (crest, { look, color }) => face({ look: { ...look, crest }, color }) },
    { part: 'scarf', label: 'Scarf', list: SCARVES, worn: ({ look }) => look.scarf, art: (scarf, { look, color }) => cloth({ look: { ...look, scarf }, color }) },
    { part: 'colour', label: 'Colour', list: [DUO, ...COLORS], worn: ({ look, color }) => (look.duo ? 'duo' : color), art: (id) => `<i${id === 'duo' ? '' : ` style="--c:${colourOf(id)}"`}></i>` },
  ],
  trail: [
    { part: 'trail', label: 'Style', list: TRAILS, worn: ({ look }) => look.trail, art: trailArt },
    { part: 'tint', label: 'Colours', list: TINTS, worn: ({ look }) => look.tint, art: inkArt },
    { part: 'reach', label: 'Length', list: [...REACHES].sort((a, b) => a.seconds - b.seconds), worn: ({ look }) => look.reach, art: reachArt },
  ],
};
const rowHtml = ({ part, label, list }) => `<div class="pick" data-part="${part}"><p><small>${label}</small><b></b></p>
  <div class="tiles" role="radiogroup" aria-label="${label}">${list.map(({ id, name }) =>
    `<button class="tile" role="radio" data-act="me-wear" data-wear="${id}" aria-label="${name}"><span></span></button>`).join('')}</div></div>`;

const TABS = [['look', 'Your look'], ['trail', 'Trail'], ['runs', 'Best runs']];
const nameOf = (color) => COLORS.find((c) => c.id === color).name;
// What the player should know about how others see it.
const NOTES = {
  look: ({ look, color }) => (look.duo ? `Online everyone wears one colour. Yours is ${nameOf(color)}.` : ''),
  trail: ({ look, color }) => (look.trail === 'none' ? 'In a race you still leave a thin one, because others can fly in it.' : `From far off, others see it in your race colour, ${nameOf(color)}.`),
};
const panelHtml = ([tab, rows]) => `<div class="panel" data-tab="${tab}">${rows.map(rowHtml).join('')}<p class="pick-note" role="status"></p></div>`;

// The Profile screen, the fourth view of the title screen: who the player is to others, their best runs and their account.
// The free part of it, `room`, is where the courier stands. See src/game/wardrobe.js.
export class Profile {
  #tab = 'look';
  #drawn = new Map();   // what each node shows, so that only what changed is drawn again
  #sure = 0;
  #busy = false;
  #said = null;

  constructor(host) {
    this.host = host;
    this.el = document.createElement('div');
    this.el.className = 'dresser';
    this.el.innerHTML = `
      <div class="scrim"></div>
      <div class="room"><p class="room-turn"><span class="keys" data-on="mouse">${keycap('Q')}${keycap('E')}</span><span data-on="mouse">Turn</span><span data-on="touch">Drag to turn</span></p></div>
      <section class="profile" aria-label="Profile">
        <header><h2>Profile</h2>
          <label class="field name"><span class="field-label">Your name</span>
            <input type="text" name="name" maxlength="${NAME_LENGTH}" autocomplete="off" spellcheck="false" enterkeyhint="done" aria-label="Your name"></label>
          <div class="tabs" role="tablist">${TABS.map(([id, name]) => `<button class="link" role="tab" data-act="me-tab" data-tab="${id}"><span>${name}</span></button>`).join('')}</div></header>
        ${Object.entries(ROWS).map(panelHtml).join('')}
        <ol class="panel runs" data-tab="runs"></ol>
        <footer><div class="keep"></div>
          <button class="link back" data-act="back">${keycap('Esc')}<span>Back</span></button>
          <a class="link small" href="/privacy.html" target="_blank" rel="noopener"><span>Privacy</span></a></footer>
      </section>`;
    const $ = (selector) => this.el.querySelector(selector);
    this.$name = $('.name input');
    this.$runs = $('.runs');
    this.$keep = $('.keep');
    this.$room = $('.room');

    this.$name.addEventListener('focus', () => this.$name.select());
    this.$name.addEventListener('change', () => this.me.change({ name: this.$name.value }));
    this.$name.addEventListener('blur', () => { this.$name.value = this.me.name; });
    let from = null;
    this.$room.addEventListener('pointerdown', (e) => { this.$room.setPointerCapture(e.pointerId); from = e.clientX; });
    this.$room.addEventListener('pointermove', (e) => { if (from === null) return; host.emit('turn', e.clientX - from); from = e.clientX; });
    for (const type of ['pointerup', 'pointercancel']) this.$room.addEventListener(type, () => { from = null; });
  }

  join({ profile, save, account, courses }) {
    Object.assign(this, { me: profile, save, account });
    this.courses = courses;
    this.$runs.innerHTML = courses.map((c) => `<li><button class="run" data-act="board" data-board="${Number(c.id)}"></button></li>`).join('');
    this.$runs.style.setProperty('--count', courses.length);
    this.runs = [...this.$runs.querySelectorAll('.run')];
    profile.listen(() => this.#paintLook());
    save.listen(() => this.#paintRuns());
    account.listen((what) => {
      if (what === 'state') this.#said = null;
      this.#paintRuns();
      this.#paintAccount();
    });
    this.#show(this.#tab);
    this.#paintLook();
    this.#paintRuns();
    this.#paintAccount();
  }

  get box() { return this.$room.getBoundingClientRect(); }
  get items() { return [...this.el.querySelectorAll('button, input, a')]; }
  get first() { return this.el.querySelector('[role="tab"][aria-selected="true"]'); }

  // A new visit starts with the look, and without what was said during the last one.
  enter() {
    this.#said = null;
    this.#calmDown();
    this.#show('look');
  }

  act(act, { dataset, parentElement }) {
    switch (act) {
      case 'me-tab': return this.#show(dataset.tab);
      case 'me-wear': return this.#wear(parentElement.parentElement.dataset.part, dataset.wear);
      case 'me-retry': return this.#retry();
      case 'me-sign-out': this.#calmDown(); return this.account.signOut();
      case 'me-erase': return this.#erase();
    }
  }

  // Keys on this screen. Returns true when the key was used. A letter in the name is never a key.
  key(e, current) {
    const way = WAYS[e.code], typing = e.target === this.$name;
    if (typing) {
      if (['Escape', 'Enter', 'NumpadEnter'].includes(e.code)) { this.host.focus(this.first); return true; }
      if (!e.code.startsWith('Arrow') || way === 'left' || way === 'right') return false;
    }
    if (way) {
      const next = neighbour(this.host.items(), current, way);
      if (next) { this.host.focus(next); next.scrollIntoView({ block: 'nearest' }); }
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
    for (const node of this.el.querySelectorAll('.panel')) node.hidden = node.dataset.tab !== tab;
    this.host.emit('fly', tab === 'trail');
  }

  #wear(part, id) {
    const { me } = this, { look } = me;
    if (part !== 'colour') me.change({ look: { ...look, [part]: id } });
    else if (id === 'duo') me.change({ look: { ...look, duo: true } });
    else me.change({ color: Number(id), look: { ...look, duo: false } });
    this.host.emit('show', part);
  }

  #draw(node, html) {
    if (this.#drawn.get(node) === html) return false;
    this.#drawn.set(node, html);
    node.innerHTML = html;
    return true;
  }

  #paintLook() {
    const { me } = this;
    if (document.activeElement !== this.$name) this.$name.value = me.name;
    this.el.style.setProperty('--c', colourOf(me.color));
    for (const { part, list, worn, art } of Object.values(ROWS).flat()) {
      const row = this.el.querySelector(`.pick[data-part="${part}"]`), id = worn(me);
      row.querySelector('b').textContent = list.find((o) => o.id === id).name;
      [...row.querySelectorAll('.tile')].forEach((tile, i) => {
        tile.setAttribute('aria-checked', list[i].id === id);
        this.#draw(tile.firstChild, art(list[i].id, me));
      });
    }
    for (const [tab, note] of Object.entries(NOTES)) this.el.querySelector(`.panel[data-tab="${tab}"] .pick-note`).textContent = note(me);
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
