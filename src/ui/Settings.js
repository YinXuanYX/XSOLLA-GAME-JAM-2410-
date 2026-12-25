import { ACTIONS, ACTION_BY_ID, assignBind, clearBind, keyLabel, mouseCode, normaliseBinds, reservedReason } from '../game/binds.js';
import { DEFAULT_SETTINGS } from '../game/save.js';
import { changeSetting, choices, OPTIONS, TIERS, tierName } from '../render/quality.js';
import { keycap, slotMarkup } from './art.js';
import { WAYS } from './steer.js';

const percent = (v) => `${Math.round(v * 100)}%`;

// on: the only input that uses the row. when: false drops it where the browser cannot do it.
const PAGES = [
  { id: 'graphics', name: 'Graphics', rows: [
    { key: 'quality', label: 'Quality', choices: ['auto', ...TIERS, 'custom'] },
    // Low and Ultra Low share the same shadow and blur, so those rows offer one choice for both.
    ...Object.entries(OPTIONS).map(([key, label]) => ({ key, label, choices: ['shadows', 'blur'].includes(key) ? TIERS.slice(0, 4) : TIERS })),
    { key: 'frameLimit', label: 'Frame limit', choices: ['off', '60', '30'] },
    { key: 'fps', label: 'FPS counter', toggle: true },
  ] },
  { id: 'hud', name: 'HUD', rows: [
    { demo: true },
    { key: 'crosshair', label: 'Crosshair', choices: ['arcs', 'cross', 'dot'] },
    { key: 'hudSize', label: 'Size', min: 0.75, max: 1.35, step: 0.05, show: percent },
    { key: 'speedUnit', label: 'Speed', choices: ['ms', 'kmh', 'mph'] },
    { key: 'liveGap', label: 'Live gap to', choices: ['best', 'medal', 'off'] },
    { note: 'While you fly it says how far you are ahead or behind. On your first run it names the medal you are on pace for.' },
  ] },
  { id: 'controls', name: 'Controls', rows: [
    { act: 'layout', label: 'Customize layout', on: 'touch' },
    { key: 'touchSensitivity', label: 'Look sensitivity', min: 0.3, max: 3, step: 0.05, show: (v) => v.toFixed(2), on: 'touch' },
    { key: 'touchAssist', label: 'Aim assist', min: 0, max: 1, step: 0.05, show: percent, on: 'touch' },
    { key: 'touchOpacity', label: 'Button opacity', min: 0.2, max: 1, step: 0.05, show: percent, on: 'touch' },
    { key: 'haptics', label: 'Vibration', toggle: true, on: 'touch', when: 'vibrate' in navigator },
    { key: 'orientation', label: 'Screen', choices: ['auto', 'landscape', 'portrait'], on: 'touch', when: Boolean(screen.orientation?.lock) },
    { key: 'sensitivity', label: 'Mouse sensitivity', min: 0.2, max: 3, step: 0.05, show: (v) => v.toFixed(2), on: 'mouse' },
    { group: 'Controller', pad: true },
    { padWarn: true, pad: true },
    { key: 'padSensitivity', label: 'Stick look speed', min: 0.3, max: 3, step: 0.05, show: (v) => v.toFixed(2), pad: true },
    { key: 'padAssist', label: 'Controller aim assist', min: 0, max: 1, step: 0.05, show: percent, pad: true },
    { key: 'padVibration', label: 'Controller vibration', toggle: true, pad: true },
    { key: 'invertY', label: 'Invert vertical look', toggle: true },
    { group: 'Camera' },
    { key: 'fov', label: 'Field of view', min: 60, max: 110, step: 1, show: (v) => `${Math.round(v)}\u00b0` },
    { key: 'shake', label: 'Screen shake', min: 0, max: 1, step: 0.05, show: percent },
    { key: 'steady', label: 'Keep the view level', toggle: true },
  ] },
  { id: 'keys', name: 'Keys', on: 'mouse', rows: [{ binds: true }] },
  { id: 'sound', name: 'Sound', rows: [
    { key: 'master', label: 'Master', min: 0, max: 1, step: 0.05, show: percent },
    { key: 'music', label: 'Music', min: 0, max: 1, step: 0.05, show: percent },
    { key: 'sfx', label: 'Sound effects', min: 0, max: 1, step: 0.05, show: percent },
    { credit: 'Music by <a href="https://www.scottbuckley.com.au" target="_blank" rel="noopener">Scott Buckley</a>, cut to fit, under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>' },
  ] },
];
for (const page of PAGES) page.rows = page.rows.filter((row) => row.when !== false);
const ROWS = PAGES.flatMap((page) => page.rows);

const LABELS = {
  scale: ['100% · 2×', '100% · 1.5×', '85%', '65%', '480p'],
  shadows: ['Ultra', 'High', 'Medium', 'Simple'],
  blur: ['Ultra', 'Full', 'Reduced', 'Off'],
  speedUnit: ['m/s', 'km/h', 'mph'],
  liveGap: ['Best run', 'Next medal', 'Off'],
};

function rowHtml(row) {
  const on = `${row.on ? `data-on="${row.on}"` : ''}${row.pad ? ' data-pad-setting' : ''}`;
  if (row.group) return `<h3 ${on}>${row.group}</h3>`;
  if (row.credit || row.note) return `<p class="sheet-credit">${row.credit ?? row.note}</p>`;
  if (row.demo) return '<div class="hud-demo" aria-hidden="true"></div>';
  if (row.padWarn) return `<p class="pad-warn" role="status" ${on}></p>`;
  if (row.binds) {
    return `<p class="binds-note" role="status" ${on}></p>${ACTIONS.map(({ id, label }) =>
      `<div class="row row-bind" ${on} data-bind-row="${id}"><span class="row-label">${label}</span>`
      + `<button class="bind-slot" type="button" data-bind="${id}" data-slot="0"></button>`
      + `<button class="bind-slot" type="button" data-bind="${id}" data-slot="1"></button></div>`).join('')}`
      + `<button class="row row-act row-reset-binds" data-act="reset-binds" ${on}><span class="row-label">Reset keys</span><i></i></button>`;
  }
  if (row.act) return `<button class="row row-act" data-act="${row.act}" ${on}><span class="row-label">${row.label}</span><i></i></button>`;
  if (row.toggle) {
    return `<button class="row row-toggle" data-key="${row.key}" ${on} role="switch">
      <span class="row-label">${row.label}</span><span class="row-value"></span><span class="switch"><i></i></span></button>`;
  }
  if (row.choices) {
    const options = row.choices.map((c, i) => `<span data-choice="${c}">${LABELS[row.key]?.[i] ?? tierName(c)}</span>`).join('');
    return `<button class="row row-choice" data-key="${row.key}" ${on}><span class="row-label">${row.label}</span>
      <span class="choices">${options}</span></button>`;
  }
  return `<label class="row row-range" data-key="${row.key}" ${on}><span class="row-label">${row.label}</span>
    <span class="row-value"></span>
    <span class="slider"><i></i><b></b><input type="range" min="${row.min}" max="${row.max}" step="${row.step}"></span></label>`;
}

const shown = (row, active) => (active[row.key] === 'ultraLow' && !row.choices?.includes('ultraLow') ? 'low' : active[row.key]);

export class Settings {
  #listening = null;
  #swallowClick = false;
  #layoutMap = null;

  // onApply runs whenever the values load or change, onChange only when the player changed them. focus moves the focus.
  // demo is shown on the page about the HUD.
  constructor({ onApply, onChange, focus, demo }) {
    Object.assign(this, { onApply, onChange, focus, demo });
    this.values = { ...DEFAULT_SETTINGS };
    this.el = document.createElement('div');
    this.el.className = 'sheet settings';
    this.el.inert = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Settings');
    this.el.innerHTML = `<div class="sheet-in"><h2>Settings</h2>
      <div class="tabs" role="tablist">${PAGES.map(({ id, name, on }) => `<button class="link" role="tab" data-act="set-tab" data-tab="${id}" ${on ? `data-on="${on}"` : ''}><span>${name}</span></button>`).join('')}</div>
      ${PAGES.map(({ id, rows }) => `<div class="sheet-rows" role="tabpanel" data-page="${id}">${rows.map(rowHtml).join('')}</div>`).join('')}
      <button class="row row-done" data-act="close"><span class="row-label">Done</span>${keycap('Esc')}</button></div>`;
    this.$demo = this.el.querySelector('.hud-demo');
    this.$demo.append(demo.el);
    this.tabs = [...this.el.querySelectorAll('[role="tab"]')];
    this.pages = [...this.el.querySelectorAll('.sheet-rows')];
    this.rows = new Map(ROWS.filter((r) => r.key).map((r) => [r.key, r]));
    this.$bindsNote = this.el.querySelector('.binds-note');
    this.$padWarn = this.el.querySelector('.pad-warn');
    this.el.addEventListener('input', (e) => {
      const { key } = e.target.closest('.row').dataset;
      this.#change(key, Number(e.target.value));
    });
    // A finger that lands on a slider moves it at once. When the drag turns out to be a scroll, put it back.
    let held;
    this.el.addEventListener('pointerdown', (e) => {
      const { key } = e.target.closest('.row-range')?.dataset ?? {};
      held = key && [key, this.values[key]];
    });
    this.el.addEventListener('pointercancel', () => { if (held) this.#change(...held); });
    this.el.addEventListener('click', (e) => {
      const slot = e.target.closest('.bind-slot');
      if (slot) return this.#listen(slot);
      const row = e.target.closest('button.row');
      if (!row || row.dataset.act) return;
      const choice = e.target.closest('[data-choice]')?.dataset.choice;
      if (choice) this.#change(row.dataset.key, choice);
      else this.step(row, 1, true);
    });
    this.el.addEventListener('focusin', (e) => e.target.closest('.row')?.scrollIntoView({ block: 'nearest' }));
    // Capture listeners registered before UI.#key so rebinding catches every key and mouse button first.
    window.addEventListener('keydown', (e) => this.#onBindKey(e), true);
    window.addEventListener('mousedown', (e) => this.#onBindMouse(e), true);
    window.addEventListener('click', (e) => {
      if (!this.#swallowClick) return;
      this.#swallowClick = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
    window.addEventListener('contextmenu', (e) => {
      if (!this.#listening && !this.#swallowClick) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
    window.addEventListener('pointerdown', () => { this.#swallowClick = false; }, true);
    window.addEventListener('blur', () => this.cancel());
    this.turn(PAGES[0].id);
    this.#paint();
  }

  get listening() { return Boolean(this.#listening); }

  // Focusable controls in reading order. A range row is focused through its input.
  get items() { return [...this.#tabs, ...this.#rows, this.el.querySelector('.row-done')]; }
  get first() { return this.#rows[0]; }
  get #tabs() { return this.tabs.filter((tab) => tab.getClientRects().length); }
  // Those of the open page that this input uses.
  get #rows() { return [...this.pages.find((page) => !page.hidden).querySelectorAll('button.row, .bind-slot, input')].filter((node) => node.getClientRects().length); }

  // A page can be there for one kind of input alone.
  setInput(input) { if ((PAGES.find(({ id }) => id === this.page).on ?? input) !== input) this.turn('controls'); }

  turn(id) {
    this.cancel();
    this.page = id;
    for (const tab of this.tabs) { const on = tab.dataset.tab === id; tab.setAttribute('aria-selected', on); tab.classList.toggle('is-on', on); }
    for (const page of this.pages) { page.hidden = page.dataset.page !== id; page.scrollTop = 0; }
    this.fit();
  }

  // The little screen shows the HUD as it is on the real one.
  fit() { if (this.page === 'hud') this.demo.show(this.$demo.clientWidth / innerWidth, this.values); }

  setLayoutMap(map) {
    this.#layoutMap = map;
    this.#paintBinds();
  }

  setPadWarning(text) {
    if (this.$padWarn) this.$padWarn.textContent = text ?? '';
  }

  cancel() {
    if (!this.#listening) return;
    const { button } = this.#listening;
    this.#listening = null;
    button.classList.remove('is-listening');
    this.#paintBinds();
  }

  resetBinds() {
    this.cancel();
    this.save({ binds: null });
    this.#note('Keys reset to default.');
  }

  // Q and E turn the page from anywhere, left and right do so on the tabs. Up and down go through the rows and past them
  // to the tab that is open.
  key(e, current) {
    if (this.#listening) return true;
    const way = WAYS[e.code], tabs = this.#tabs, onTab = tabs.includes(current), at = tabs.findIndex((tab) => tab.dataset.tab === this.page);
    if (current?.matches('.bind-slot')) {
      if (e.code === 'Delete') {
        this.#clearSlot(current.dataset.bind, Number(current.dataset.slot));
        return true;
      }
      if (way === 'left' || way === 'right') {
        const nextSlot = current.parentElement.querySelector(`[data-slot="${1 - Number(current.dataset.slot)}"]`);
        if (nextSlot) this.focus(nextSlot);
        return true;
      }
    }
    const step = { KeyQ: -1, KeyE: 1 }[e.code] ?? (onTab ? { left: -1, right: 1 }[way] : 0);
    if (step) {
      const next = tabs[(at + step + tabs.length) % tabs.length];
      this.turn(next.dataset.tab);
      this.focus(onTab ? next : this.first ?? next);
      return true;
    }
    if (way !== 'up' && way !== 'down') return false;
    const col = current?.dataset.slot ? Number(current.dataset.slot) : 0;
    const lines = [...this.pages.find((page) => !page.hidden).querySelectorAll('.row')]
      .filter((row) => row.getClientRects().length)
      .map((row) => (row.matches('.row-bind') ? row.querySelector(`[data-slot="${col}"]`) : row.matches('button.row') ? row : row.querySelector('input')))
      .filter(Boolean);
    const stops = [tabs[at], ...lines, this.el.querySelector('.row-done')], from = onTab ? 0 : stops.indexOf(current);
    this.focus(stops[(from + (way === 'up' ? -1 : 1) + stops.length) % stops.length]);
    return true;
  }

  load(values) {
    this.values = { ...DEFAULT_SETTINGS, ...values };
    this.#paint();
    this.onApply(this.values);
    this.fit();
  }

  // Left and right on the focused control. Returns false when the control does not use them.
  step(control, direction, wrap = false) {
    const key = control.closest('.row')?.dataset.key;
    const row = this.rows.get(key);
    if (!row) return false;
    const value = shown(row, choices(this.values)) ?? this.values[row.key];
    if (row.toggle) this.#change(row.key, wrap ? !value : direction > 0);
    else if (row.choices) {
      const { length } = row.choices;
      const next = row.choices.indexOf(value) + direction;
      this.#change(row.key, row.choices[wrap ? (next + length) % length : Math.min(length - 1, Math.max(0, next))]);
    } else {
      const next = Math.round((value + direction * row.step) / row.step) * row.step;
      this.#change(row.key, Number(Math.min(row.max, Math.max(row.min, next)).toFixed(4)));
    }
    return true;
  }

  #listen(button) {
    this.cancel();
    this.#listening = { button, action: button.dataset.bind, slot: Number(button.dataset.slot) };
    button.classList.add('is-listening');
    button.classList.remove('is-empty');
    button.textContent = 'Press a key\u2026';
    this.#note('');
    this.focus(button);
  }

  #onBindKey(e) {
    if (!this.#listening) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    const { action, slot } = this.#listening;
    if (e.code === 'Escape') return this.cancel();
    if (e.code === 'Delete') { this.cancel(); return this.#clearSlot(action, slot); }
    this.#assignSlot(action, slot, e.code);
  }

  #onBindMouse(e) {
    if (!this.#listening) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const code = mouseCode(e.button);
    if (!code) return;
    // Only the main button is followed by a click.
    this.#swallowClick = e.button === 0;
    const { action, slot } = this.#listening;
    this.#assignSlot(action, slot, code);
  }

  #assignSlot(action, slot, code) {
    const res = assignBind(normaliseBinds(this.values.binds), action, slot, code);
    if (!res.ok) {
      if (res.reason === 'reserved') {
        this.#note(reservedReason(code));
      } else if (res.reason === 'last') {
        this.cancel();
        this.#note(`${ACTION_BY_ID[res.owner].label} needs at least one key.`);
      }
      return;
    }
    this.cancel();
    this.save({ binds: res.binds });
    if (res.moved) {
      const name = keyLabel(code, this.#layoutMap), from = ACTION_BY_ID[res.moved.action].label;
      this.#note(res.moved.swapped ? `Swapped ${name} with ${from}.` : `Moved ${name} from ${from}.`);
      const donor = this.el.querySelector(`.bind-slot[data-bind="${res.moved.action}"][data-slot="${res.moved.slot}"]`);
      if (donor) { donor.classList.remove('is-moved'); void donor.offsetWidth; donor.classList.add('is-moved'); }
    } else {
      this.#note('');
    }
  }

  #clearSlot(action, slot) {
    const res = clearBind(normaliseBinds(this.values.binds), action, slot);
    if (!res.ok) return this.#note(`${ACTION_BY_ID[res.owner].label} needs at least one key.`);
    this.save({ binds: res.binds });
    this.#note('');
  }

  #note(text) {
    if (this.$bindsNote) this.$bindsNote.textContent = text;
  }

  #paintBinds() {
    const binds = normaliseBinds(this.values.binds);
    for (const node of this.el.querySelectorAll('.bind-slot')) {
      if (this.#listening?.button === node) continue;
      const action = node.dataset.bind, slot = Number(node.dataset.slot), code = binds[action][slot];
      node.innerHTML = slotMarkup(code);
      node.classList.toggle('is-empty', !code);
      node.setAttribute('aria-label', `${ACTION_BY_ID[action].label}, key ${slot + 1}: ${code ? keyLabel(code, this.#layoutMap) : 'Unbound'}`);
    }
  }

  #change(key, value) {
    if ((choices(this.values)[key] ?? this.values[key]) === value) return;
    this.save(changeSetting(this.values, key, value));
  }

  save(values) {
    this.load({ ...this.values, ...values });
    this.onChange({ ...this.values });
  }

  #paint() {
    const active = choices(this.values);
    for (const node of this.el.querySelectorAll('[data-key]')) {
      const row = this.rows.get(node.dataset.key);
      const value = shown(row, active) ?? this.values[row.key];
      if (row.toggle) {
        node.setAttribute('aria-checked', value);
        node.querySelector('.row-value').textContent = value ? 'On' : 'Off';
      } else if (row.choices) {
        const label = LABELS[row.key]?.[row.choices.indexOf(value)] ?? tierName(value);
        node.setAttribute('aria-label', `${row.label}: ${label}`);
        for (const option of node.querySelectorAll('[data-choice]')) {
          option.classList.toggle('on', option.dataset.choice === value);
        }
      } else {
        const input = node.querySelector('input');
        input.value = value;
        input.setAttribute('aria-valuetext', row.show(value));
        node.style.setProperty('--fill', (value - row.min) / (row.max - row.min));
        node.querySelector('.row-value').textContent = row.show(value);
      }
    }
    this.#paintBinds();
  }
}
