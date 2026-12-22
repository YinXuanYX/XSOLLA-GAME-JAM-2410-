import './touch.css';
import { CONTROLS, PRESETS, SIZE, anchor, nearest, normalise, orientationOf, resolve } from './layout.js';
import { controlHtml, put } from './touch-art.js';

const IDS = Object.keys(CONTROLS);
const NAMES = { standard: 'Standard', stick: 'Stick low', lefty: 'Left-handed' };
const OPACITY = { min: 0.2, max: 1 };
const SNAP = 6;
const SLACK = 4;
const FRAME = 4;
const GRIP = 20;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const percent = (v) => `${Math.round(v * 100)}%`;
const range = (name, label, { min, max }) => `<label class="bench-range"><span>${label}</span><b></b>
  <span class="slider"><i></i><b></b><input type="range" name="${name}" aria-label="${label}" min="${min}" max="${max}" step="0.01"></span></label>`;
const snapTo = (v, marks) => marks.reduce((best, mark) => (Math.abs(mark.at - v) <= Math.abs((best?.at ?? v + SNAP) - v) ? mark : best), null);
const same = (a, b) => IDS.every((id) => ['x', 'y', 'size', 'hidden'].every((key) => (a[id][key] ?? false) === (b[id][key] ?? false)));

export class LayoutEditor {
  #drafts = normalise(null);
  #opacity = 1;
  #way = 'landscape';
  #id = null;
  #fingers = new Map();
  #gesture = null;
  #guides = {};
  #box = { left: 0, top: 0, width: 0, height: 0 };
  #bench = { x: 0, y: 0 };
  #home = null;

  constructor({ onSave, onClose }) {
    this.onSave = onSave;
    this.onClose = onClose;
    this.isOpen = false;
    this.el = document.createElement('div');
    this.el.className = 'editor';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Control layout');
    this.el.innerHTML = `<div class="touch-safe">
      <i class="guide guide-x"></i><i class="guide guide-y"></i><i class="guide guide-mid"></i>
      ${IDS.map(controlHtml).join('')}
      <div class="bench">
        <div><p class="bench-name"><small></small><span></span></p><button class="bench-act" data-act="toggle"></button></div>
        <div>${range('size', 'Size', SIZE)}${range('opacity', 'Opacity', OPACITY)}</div>
        <div class="bench-presets">${Object.keys(PRESETS).map((name) => `<button data-preset="${name}"><span>${NAMES[name]}</span></button>`).join('')}</div>
        <div><button class="bench-act" data-act="reset">Reset</button><button class="bench-act" data-act="cancel">Cancel</button><button class="bench-act" data-act="save">Done</button></div>
      </div></div>`;
    this.$ = (selector) => this.el.querySelector(selector);
    this.nodes = Object.fromEntries([...this.el.querySelectorAll('.ctl')].map((node) => [node.dataset.control, node]));
    this.bench = this.$('.bench');
    this.frame = document.createElement('div');
    this.frame.className = 'frame';
    this.frame.innerHTML = '<div class="grip"></div>';
    this.grip = this.frame.firstElementChild;

    const acts = {
      toggle: () => { this.#place.hidden = !this.#place.hidden; },
      reset: () => this.#preset('standard'),
      cancel: () => this.cancel(),
      save: () => this.#save(),
    };
    this.el.addEventListener('click', (e) => {
      const { act, preset } = e.target.closest('button')?.dataset ?? {};
      if (preset) this.#preset(preset);
      acts[act]?.();
      if (act || preset) this.#settle();
    });
    this.el.addEventListener('input', ({ target }) => {
      if (target.name === 'size') this.#place.size = Number(target.value);
      else this.#opacity = Number(target.value);
      this.#paint();
    });
    this.el.addEventListener('change', () => this.#settle());
    this.el.addEventListener('pointerdown', (e) => this.#down(e));
    this.el.addEventListener('pointermove', (e) => {
      const finger = this.#fingers.get(e.pointerId);
      if (!finger) return;
      finger.x = e.clientX - this.#box.left;
      finger.y = e.clientY - this.#box.top;
      this.#gesture?.();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      this.el.addEventListener(type, (e) => { if (this.#fingers.delete(e.pointerId)) this.#drop(); });
    }
    // The panel can be pulled aside by any part of it that is not a button or a slider.
    let grab = null;
    this.bench.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, label')) return;
      this.bench.setPointerCapture(e.pointerId);
      grab = { x: e.clientX - this.#bench.x, y: e.clientY - this.#bench.y };
    });
    this.bench.addEventListener('pointermove', (e) => {
      if (grab) this.#home = this.#park(e.clientX - grab.x, e.clientY - grab.y);
    });
    this.bench.addEventListener('lostpointercapture', () => { grab = null; });
    this.el.addEventListener('touchstart', (e) => { if (!this.bench.contains(e.target)) e.preventDefault(); }, { passive: false });
    new ResizeObserver(() => { if (this.isOpen) this.#measure(); }).observe(this.$('.touch-safe'));
  }

  open({ layouts, opacity }) {
    this.#drafts = normalise(layouts);
    this.#opacity = clamp(opacity, OPACITY.min, OPACITY.max);
    this.#id = null;
    this.isOpen = true;
    this.el.classList.add('on');
    this.#measure();
  }

  cancel() {
    if (!this.isOpen) return;
    this.#close();
    this.onClose();
  }

  #save() {
    this.#close();
    this.onSave({ touchLayout: this.#drafts, touchOpacity: this.#opacity });
    this.onClose();
  }

  #close() {
    this.isOpen = false;
    this.#fingers.clear();
    this.#drop();
    this.el.classList.remove('on');
  }

  get #layout() { return this.#drafts[this.#way]; }
  get #place() { return this.#layout[this.#id]; }
  #resolve(id) { return resolve(id, this.#layout[id], this.#box.width, this.#box.height); }

  #measure() {
    this.#box = this.$('.touch-safe').getBoundingClientRect();
    this.#way = orientationOf(this.#box.width, this.#box.height);
    this.#home = null;
    this.#fingers.clear();
    this.#drop();
  }

  #preset(name) { this.#drafts[this.#way] = normalise(PRESETS[name])[this.#way]; }

  #down(e) {
    if (this.bench.contains(e.target) || e.button) return;
    this.el.setPointerCapture(e.pointerId);
    const { left, top, width, height } = this.#box, finger = { x: e.clientX - left, y: e.clientY - top };
    this.#fingers.set(e.pointerId, finger);
    if (this.#fingers.size === 1) {
      if (e.target === this.grip) this.#gesture = this.#stretch(finger);
      else {
        const id = nearest(IDS, this.#layout, width, height, finger.x, finger.y);
        if (!id) return;
        this.#id = id;
        this.#gesture = this.#carry(finger);
        this.#paint();
      }
    } else if (this.#fingers.size === 2 && this.#id) this.#gesture = this.#pinch(...this.#fingers.values());
  }

  // After a lift the fingers left behind do nothing, so a pinch never ends in a nudge.
  #drop() {
    this.#gesture = null;
    this.#guides = {};
    this.el.classList.remove('is-dragging');
    this.#settle();
  }

  #carry(finger) {
    const { x, y } = this.#resolve(this.#id), from = { ...finger };
    let live = false;
    return () => {
      live ||= Math.hypot(finger.x - from.x, finger.y - from.y) > SLACK;
      if (live) this.#moveTo(x + finger.x - from.x, y + finger.y - from.y);
    };
  }

  #pinch(a, b) {
    const span = () => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), from = span(), { size } = this.#place;
    return () => this.#resize(size * span() / from);
  }

  #stretch(finger) {
    const box = this.#resolve(this.#id), from = { ...finger }, { size } = this.#place;
    const sx = Math.sign(from.x - box.x) * box.width, sy = Math.sign(from.y - box.y) * box.height;
    return () => this.#resize(size * (1 + ((finger.x - from.x) * sx + (finger.y - from.y) * sy) * 2 / (sx * sx + sy * sy)));
  }

  #moveTo(x, y) {
    const { width: w, height: h } = this.#box;
    const others = IDS.filter((id) => id !== this.#id && !this.#layout[id].hidden).map((id) => this.#resolve(id));
    const across = snapTo(x, [{ at: w / 2 }, ...others.flatMap((o) => [{ at: w - o.x, mirror: true }, { at: o.x }])]);
    const down = snapTo(y, others.map((o) => ({ at: o.y })));
    const { size } = this.#place;
    const box = resolve(this.#id, { x: Math.max(0, across?.at ?? x), y: Math.max(0, down?.at ?? y), size }, w, h);
    Object.assign(this.#place, anchor(box.x, box.y, w, h));
    this.#guides = { x: across?.at === box.x && box.x, y: down?.at === box.y && box.y, mirror: across?.mirror };
    this.el.classList.add('is-dragging');
    this.#paint();
  }

  #resize(size) {
    this.#place.size = Number(clamp(size, SIZE.min, SIZE.max).toFixed(2));
    this.el.classList.add('is-dragging');
    this.#paint();
  }

  #paint() {
    const place = this.#id && this.#place;
    this.el.style.setProperty('--face', this.#opacity);
    for (const id of IDS) {
      put(this.nodes[id], this.#resolve(id));
      this.nodes[id].style.setProperty('--s', this.#layout[id].size);
      this.nodes[id].classList.toggle('is-hidden', Boolean(this.#layout[id].hidden));
      this.nodes[id].classList.toggle('is-selected', id === this.#id);
    }
    if (place) this.#outline(this.#resolve(this.#id));
    else this.frame.remove();

    const { x, y, mirror } = this.#guides, guide = (name, on) => this.$(`.guide-${name}`).classList.toggle('on', Boolean(on));
    guide('x', x);
    guide('y', y);
    guide('mid', x && mirror);
    this.$('.guide-x').style.left = `${x}px`;
    this.$('.guide-y').style.top = `${y}px`;

    this.$('.bench-name small').textContent = `${this.#way === 'landscape' ? 'Landscape' : 'Portrait'} layout`;
    this.$('.bench-name span').textContent = place ? CONTROLS[this.#id].label : 'Drag to move, pinch to resize';
    const toggle = this.$('[data-act="toggle"]');
    toggle.textContent = place?.hidden ? 'Show' : 'Hide';
    toggle.hidden = !place;
    toggle.disabled = !CONTROLS[this.#id]?.optional;
    this.#slide('size', place?.size ?? 1, SIZE);
    this.#slide('opacity', this.#opacity, OPACITY);
    this.$('[name="size"]').disabled = !place;
  }

  #slide(name, value, { min, max }) {
    const input = this.$(`[name="${name}"]`), row = input.closest('label');
    if (Number(input.value) !== value) input.value = value;
    input.setAttribute('aria-valuetext', percent(value));
    row.style.setProperty('--fill', (value - min) / (max - min));
    row.children[1].textContent = percent(value);
  }

  #outline(box) {
    const { width: w, height: h } = this.#box, node = this.nodes[this.#id];
    if (this.frame.parentNode !== node) node.append(this.frame);
    const half = { x: Math.max(box.width / 2 + FRAME, 28), y: Math.max(box.height / 2 + FRAME, 28) };
    put(this.frame, { x: box.width / 2, y: box.height / 2, width: half.x * 2, height: half.y * 2 });
    // The handle takes the lower right corner and changes sides when that corner is at the edge of the screen.
    const side = (centre, reach, length) => (centre + reach + GRIP <= length || centre - reach < GRIP ? 1 : -1);
    const sx = side(box.x, half.x, w), sy = side(box.y, half.y, h);
    this.grip.classList.toggle('flip', sx !== sy);
    this.grip.style.left = `${clamp(box.x + sx * half.x, GRIP, w - GRIP) - box.x + half.x}px`;
    this.grip.style.top = `${clamp(box.y + sy * half.y, GRIP, h - GRIP) - box.y + half.y}px`;
  }

  #park(x, y) {
    const { width, height } = this.#box, { offsetWidth, offsetHeight } = this.bench;
    this.#bench = { x: Math.round(clamp(x, 0, width - offsetWidth)), y: Math.round(clamp(y, 0, height - offsetHeight)) };
    this.bench.style.transform = `translate3d(${this.#bench.x}px,${this.#bench.y}px,0)`;
    return this.#bench;
  }

  // Puts the panel where it covers the least, and never over the selected control while there is room.
  #settle() {
    if (!this.isOpen) return;
    this.#paint();
    for (const button of this.el.querySelectorAll('[data-preset]')) {
      button.setAttribute('aria-pressed', same(this.#layout, normalise(PRESETS[button.dataset.preset])[this.#way]));
    }
    const { width: w, height: h } = this.#box, { offsetWidth: pw, offsetHeight: ph } = this.bench;
    const boxes = IDS.map((id) => ({ ...this.#resolve(id), weight: id === this.#id ? 20 : 1 }));
    const home = this.#home ?? { x: (w - pw) / 2, y: (h - ph) / 2 }, was = this.#bench;
    let best = home, least = Infinity;
    for (const x of [home.x, (w - pw) / 2, 0, w - pw]) {
      for (let y = home.y % 6; y <= h - ph; y += 6) {
        const cover = boxes.reduce((sum, b) => {
          const dx = Math.min(x + pw, b.x + b.width / 2) - Math.max(x, b.x - b.width / 2);
          const dy = Math.min(y + ph, b.y + b.height / 2) - Math.max(y, b.y - b.height / 2);
          return sum + (dx > 0 && dy > 0 ? dx * dy / (b.width * b.height) * b.weight : 0);
        }, 0);
        const cost = cover + Math.hypot(x - home.x, y - home.y) / 4000;
        if (cost < least) { least = cost; best = { x, y }; }
      }
    }
    this.#park(best.x, best.y);
    // It fades in at the new place instead of sliding there, so a quick tap never chases a moving button.
    if (was.x !== this.#bench.x || was.y !== this.#bench.y) this.bench.animate([{ opacity: 0.14 }, {}], 180);
  }
}
