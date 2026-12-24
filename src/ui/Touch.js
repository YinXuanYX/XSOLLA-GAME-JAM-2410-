import './touch.css';
import { CONTROLS, hit, normalise, orientationOf, resolve, usable } from './layout.js';
import { controlHtml, put } from './touch-art.js';

const DEAD_ZONE = 0.12;
const TRAVEL = 0.34;
const LOOK = { look: true };
// What a finger does, by the kind of control it landed on. No control means it looks around.
const KINDS = { hold: LOOK, press: { look: true, fires: 'down' }, tap: { fires: 'up' }, stick: {} };
const BUTTONS = Object.keys(CONTROLS).filter((id) => !CONTROLS[id].readout);
const READOUTS = Object.keys(CONTROLS).filter((id) => CONTROLS[id].readout);

export class Touch {
  #fingers = new Map();
  #layouts = normalise(null);
  #safe;
  #box = { left: 0, top: 0, width: 0, height: 0 };
  #nodes;
  #knob;
  #shown = {};
  #mode = 'solo';

  constructor({ onLook, onPress }) {
    this.onLook = onLook;
    this.onPress = onPress;
    this.state = { left: false, right: false, moveX: 0, moveZ: 0 };
    this.el = document.createElement('div');
    this.el.className = 'touch';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = `<div class="touch-safe">${BUTTONS.map(controlHtml).join('')}</div>`;
    this.#safe = this.el.firstElementChild;
    this.#nodes = Object.fromEntries([...this.#safe.children].map((node) => [node.dataset.control, node]));
    this.#knob = this.#nodes.stick.querySelector('.t-top');

    this.el.addEventListener('pointerdown', (e) => this.#down(e));
    this.el.addEventListener('pointermove', (e) => this.#move(e));
    this.el.addEventListener('pointerup', (e) => this.#lift(e, true));
    this.el.addEventListener('pointercancel', (e) => this.#lift(e));
    this.el.addEventListener('lostpointercapture', (e) => this.#lift(e));
    // Stops iOS from zooming, selecting text and replaying the touch as a mouse.
    this.el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    new ResizeObserver(() => this.#place()).observe(this.#safe);
  }

  setLayout(layouts, opacity) {
    this.#layouts = layouts;
    this.#safe.style.setProperty('--face', opacity);
    this.#place();
  }

  update({ left, right, charges }) {
    this.#show('left', 'is-on', Boolean(left));
    this.#show('right', 'is-on', Boolean(right));
    if (charges === this.#shown.charges) return;
    this.#shown.charges = charges;
    this.#nodes.burst.dataset.charges = charges;
  }

  // 'solo', 'race', 'bare' or 'watch'. It decides which controls are there.
  setMode(mode) {
    if (mode === this.#mode) return;
    this.#mode = mode;
    this.release();
    this.#place();
  }

  setItem(item) { this.#nodes.item.querySelector('.slot').dataset.item = item ?? ''; }

  release() {
    this.#fingers.clear();
    this.#sync();
  }

  get #layout() { return this.#layouts[orientationOf(this.#box.width, this.#box.height)]; }

  #place() {
    const { width, height } = this.#box = this.#safe.getBoundingClientRect();
    if (!width || !height) return;
    const layout = this.#layout;
    for (const id of BUTTONS) {
      this.#nodes[id].classList.toggle('is-hidden', !usable(id, layout[id], this.#mode));
      put(this.#nodes[id], resolve(id, layout[id], width, height));
    }
    for (const id of READOUTS) {
      const { x, y } = resolve(id, layout[id], width, height);
      for (const node of this.el.parentNode?.querySelectorAll(`.hud [data-control="${id}"]`) ?? []) {
        node.classList.toggle('is-hidden', Boolean(layout[id].hidden));
        node.style.setProperty('--cx', `${x}px`);
        node.style.setProperty('--cy', `${y}px`);
        node.style.setProperty('--cs', layout[id].size);
      }
    }
    this.#sync();
  }

  #under({ x, y }) {
    const { left, top, width, height } = this.#box;
    return hit(this.#layout, width, height, x - left, y - top, this.#mode);
  }

  #down(e) {
    if (e.pointerType === 'mouse') return;
    this.el.setPointerCapture(e.pointerId);
    // A half turn swaps the notch side without resizing anything.
    this.#box = this.#safe.getBoundingClientRect();
    const finger = { x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY };
    finger.id = this.#under(finger);
    finger.kind = KINDS[CONTROLS[finger.id]?.touch] ?? LOOK;
    this.#fingers.set(e.pointerId, finger);
    this.#sync();
    if (finger.kind.fires === 'down') this.onPress(finger.id);
  }

  #move(e) {
    const finger = this.#fingers.get(e.pointerId);
    if (!finger) return;
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    if (!dx && !dy) return;
    finger.x = e.clientX;
    finger.y = e.clientY;
    if (finger.kind.look) this.onLook(dx, dy);
    else this.#sync();
  }

  #lift(e, landed = false) {
    const finger = this.#fingers.get(e.pointerId);
    if (!finger) return;
    this.#fingers.delete(e.pointerId);
    this.#sync();
    if (landed && finger.kind.fires === 'up' && this.#under(finger) === finger.id) this.onPress(finger.id);
  }

  // Everything held follows from the fingers that are down, so no finger can leave a button stuck.
  #sync() {
    const { state } = this, fingers = [...this.#fingers.values()];
    for (const id of BUTTONS) {
      this.#show(id, 'is-down', fingers.some((f) => f.id === id && (f.kind.fires !== 'up' || this.#under(f) === id)));
    }
    state.left = fingers.some((f) => f.id === 'left');
    state.right = fingers.some((f) => f.id === 'right');
    this.#steer(fingers.find((f) => f.id === 'stick'));
  }

  #steer(finger) {
    const reach = CONTROLS.stick.width * this.#layout.stick.size * TRAVEL;
    let dx = finger ? finger.x - finger.fromX : 0, dy = finger ? finger.y - finger.fromY : 0;
    const far = Math.hypot(dx, dy) / reach, trim = 1 / Math.max(1, far);
    dx *= trim;
    dy *= trim;
    const push = far > DEAD_ZONE ? (Math.min(1, far) - DEAD_ZONE) / (1 - DEAD_ZONE) / Math.min(1, far) / reach : 0;
    this.state.moveX = push * dx;
    this.state.moveZ = 0 - push * dy;
    const at = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`;
    if (at === this.#shown.knob) return;
    this.#shown.knob = at;
    this.#knob.style.transform = at;
  }

  #show(id, name, on) {
    const key = `${id} ${name}`;
    if (this.#shown[key] === on) return;
    this.#shown[key] = on;
    this.#nodes[id].classList.toggle(name, on);
  }
}
