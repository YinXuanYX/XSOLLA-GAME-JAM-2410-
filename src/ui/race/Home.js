import { CODE_LENGTH, COLORS, NAME_LENGTH, cleanCode, cleanName } from '../../net/protocol.js';
import { keycap } from '../art.js';
import { colourOf, tick } from './art.js';

const LINK = { connecting: 'Connecting', online: 'Online', offline: 'No connection. Trying again' };
const PLAY = ['quick', 'create', 'join'];

// Where a player picks a name and a colour and finds a race. It is the third view of the title screen.
export class Home {
  #emit;
  #given = {};
  #profile = { name: '', color: 0 };
  #link = 'connecting';
  #wanted = null;

  constructor(emit) {
    this.#emit = emit;
    this.el = document.createElement('div');
    this.el.className = 'race-home';
    this.el.innerHTML = `
      <div class="scrim race-home-scrim"></div>
      <section class="find" aria-label="Find a race">
        <button class="quick" data-act="race-quick">${keycap('Enter')}<span>Quick race</span></button>
        <p class="find-line">Up to eight racers. Bots take the empty seats.</p>
        <p class="find-error" role="alert"></p>
        <div class="friends">
          <h3>With friends</h3>
          <button class="entry" data-act="race-create">Create a room</button>
          <div class="join">
            <label class="field code"><span class="field-label">Join with a code</span>
              <input type="text" name="code" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" aria-label="Room code, four letters">
              <span class="code-boxes" aria-hidden="true">${'<i></i>'.repeat(CODE_LENGTH)}</span></label>
            <button class="link" data-act="race-join"><span>Join</span></button>
          </div>
        </div>
      </section>
      <section class="you" aria-label="You">
        <label class="field name"><span class="field-label">Your name</span>
          <input type="text" name="name" maxlength="${NAME_LENGTH}" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>
        <p class="field-label swatch-label">Your colour <b></b></p>
        <div class="swatches" role="radiogroup" aria-label="Your colour">${COLORS.map(({ id, name }) =>
          `<button class="swatch" role="radio" data-act="race-colour" data-colour="${id}" aria-label="${name}" style="--c:${colourOf(id)}"><i>${tick()}</i></button>`).join('')}</div>
      </section>
      <footer class="race-home-foot"><button class="link" data-act="race-close">${keycap('Esc')}<span>Back</span></button><p class="link-state" role="status"></p></footer>`;
    const $ = (selector) => this.el.querySelector(selector);
    this.$name = $('[name="name"]');
    this.$code = $('[name="code"]');
    this.$boxes = [...this.el.querySelectorAll('.code-boxes i')];
    this.$error = $('.find-error');
    this.$link = $('.link-state');
    this.$swatchName = $('.swatch-label b');

    this.$name.addEventListener('change', () => this.#rename());
    this.$name.addEventListener('focus', () => this.$name.select());
    this.$code.addEventListener('input', () => {
      this.#code(this.$code.value);
      if (this.$code.value.length === CODE_LENGTH) this.press('join');
    });
    // An invite link works here too: the code is how it ends.
    this.$code.addEventListener('paste', (e) => {
      const link = /:\/\/.*?([a-z]{4})\/?$/i.exec(e.clipboardData?.getData('text').trim() ?? '');
      if (!link) return;
      e.preventDefault();
      this.#code(link[1]);
      this.press('join');
    });
    for (const type of ['focus', 'blur']) this.$code.addEventListener(type, () => this.#code(this.$code.value));
  }

  show({ profile, link, error, code }) {
    if (profile && (profile.name !== this.#given.name || profile.color !== this.#given.color)) {
      this.#given = { ...profile };
      this.#profile = { ...profile };
      this.$name.value = profile.name;
      this.#paintColour();
    }
    if (code) this.#code(code);
    this.setError(error);
    this.setLink(link);
  }

  setError(text) {
    this.$error.textContent = text ?? '';
    if (text) this.#busy(null);
  }

  // A press that came before the connection did waits for it.
  setLink(link) {
    if (link) this.#link = link;
    this.$link.textContent = LINK[this.#link];
    this.el.dataset.link = this.#link;
    if (this.#link === 'online' && this.#wanted) this.press(this.#wanted);
  }

  press(action) {
    const code = this.$code.value;
    if (action === 'join' && code.length < CODE_LENGTH) return this.$code.focus();
    this.#rename();
    this.$error.textContent = '';
    this.#busy(action);
    if (this.#link !== 'online') { this.#wanted = action; return; }
    this.#emit(action, action === 'join' ? { code } : undefined);
  }

  colour(id) {
    this.#profile.color = id;
    this.#paintColour();
    this.#emit('profile', { ...this.#profile });
  }

  // Nothing is under way any more: a room opened, or the player went back.
  rest() { this.#busy(null); }

  get first() { return this.el.querySelector(this.$code.value.length === CODE_LENGTH ? '[data-act="race-join"]' : '.quick'); }
  get items() { return [...this.el.querySelectorAll('button, input')]; }

  #busy(action) {
    this.#wanted = null;
    for (const name of PLAY) this.el.querySelector(`[data-act="race-${name}"]`).classList.toggle('is-busy', name === action);
  }

  #rename() {
    const name = cleanName(this.$name.value) || this.#profile.name;
    this.$name.value = name;
    if (name === this.#profile.name) return;
    this.#profile.name = name;
    this.#emit('profile', { ...this.#profile });
  }

  #code(raw) {
    const code = cleanCode(raw), at = document.activeElement === this.$code ? Math.min(code.length, CODE_LENGTH - 1) : -1;
    if (this.$code.value !== code) this.$code.value = code;
    this.$boxes.forEach((box, i) => {
      box.textContent = code[i] ?? '';
      box.classList.toggle('is-next', i === at);
    });
  }

  #paintColour() {
    const { color } = this.#profile;
    for (const swatch of this.el.querySelectorAll('.swatch')) swatch.setAttribute('aria-checked', Number(swatch.dataset.colour) === color);
    this.$swatchName.textContent = COLORS[color]?.name ?? '';
    this.el.style.setProperty('--c', colourOf(color));
  }
}
