import { clamp } from '../core/noise.js';

export const LOOK_DEAD = 0.14;
export const LOOK_OUTER = 0.96;
export const LOOK_CURVE_LINEAR = 0.25;
export const MOVE_DEAD = 0.16;
export const MOVE_OUTER = 0.95;
export const LOOK_SPEED_X = 3.4;  // rad/s at stick look speed 1
export const LOOK_SPEED_Y = 2.5;
export const TRIGGER_ON = 0.35;
export const TRIGGER_OFF = 0.25;
export const WAKE_THRESHOLD = 0.5;
export const MENU_STICK_ON = 0.55;
export const MENU_STICK_OFF = 0.35;
export const REPEAT_DELAY = 0.38;
export const REPEAT_RATE = 0.11;
export const TURN_DELAY = 0.42;
export const TURN_RATE = 0.14;

// Pre-allocated vibration envelopes for dual-rumble actuators. Never played in menus.
export const RUMBLE = Object.freeze({
  hook: Object.freeze({ startDelay: 0, duration: 45, weakMagnitude: 0.35, strongMagnitude: 0.12 }),
  sync: Object.freeze({ startDelay: 0, duration: 75, weakMagnitude: 0.65, strongMagnitude: 0.35 }),
  burst: Object.freeze({ startDelay: 0, duration: 120, weakMagnitude: 0.55, strongMagnitude: 0.85 }),
  crash: Object.freeze({ startDelay: 0, duration: 150, weakMagnitude: 0.45, strongMagnitude: 1.0 }),
  respawn: Object.freeze({ startDelay: 0, duration: 95, weakMagnitude: 0.25, strongMagnitude: 0.3 }),
});

const PS_ID = /playstation|dualshock|dualsense|\bps[345]\b|sony|054c/i;
const MAX_SLOTS = 4;
const BTN_COUNT = 20;

const DIR_CODES = ['', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const TURN_CODES = ['', 'KeyQ', 'KeyE'];
const KEY_MAP = {
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  Enter: 'Enter', Escape: 'Escape', KeyR: 'r', KeyL: 'l', KeyQ: 'q', KeyE: 'e', KeyN: 'n', KeyY: 'y', KeyF: 'f',
};
const MENU_BTNS = [
  [0, 'Enter'],
  [1, 'Escape'],
  [2, 'KeyR'],
  [3, 'KeyL'],
  [6, 'KeyN'],   // no and yes to a friend who calls
  [7, 'KeyY'],
  [8, 'KeyF'],   // the friends
];
// D-pad buttons 12..15 -> race emotes 0..3 (Up, Down, Left, Right).
const DPAD_EMOTES = [12, 13, 14, 15];

export function padStyle(id) {
  return PS_ID.test(String(id ?? '')) ? 'ps' : 'xbox';
}

export function isStandard(gp) {
  return Boolean(gp && gp.connected !== false && gp.mapping === 'standard');
}

// Radial dead zone + optional calm-middle cubic response curve. Mutates `out` to avoid allocations.
export function radialStick(x, y, dead, outer, curve, out) {
  const ax = Number.isFinite(x) ? x : 0, ay = Number.isFinite(y) ? y : 0;
  const r = Math.hypot(ax, ay);
  if (r <= dead) {
    out.x = out.y = out.mag = 0;
    return out;
  }
  const m = clamp((r - dead) / (outer - dead), 0, 1);
  const scaled = curve ? m * (LOOK_CURVE_LINEAR + (1 - LOOK_CURVE_LINEAR) * m * m) : m;
  out.x = (ax / r) * scaled;
  out.y = (ay / r) * scaled;
  out.mag = m;
  return out;
}

function btnDown(gp, index) {
  const b = gp.buttons?.[index];
  return Boolean(b && (b.pressed || b.value > WAKE_THRESHOLD));
}

function hasFreshButton(gp, prev, base) {
  const buttons = gp.buttons;
  if (!buttons) return false;
  for (let i = 0; i < buttons.length && i < BTN_COUNT; i++) {
    const b = buttons[i];
    if (b && (b.pressed || b.value > WAKE_THRESHOLD) && !prev[base + i]) return true;
  }
  return false;
}

function hasActivity(gp) {
  const buttons = gp.buttons;
  if (buttons) {
    for (let i = 0; i < buttons.length && i < BTN_COUNT; i++) {
      const b = buttons[i];
      if (b && (b.pressed || b.value > WAKE_THRESHOLD)) return true;
    }
  }
  const axes = gp.axes;
  if (axes) {
    if (axes.length >= 2 && Math.hypot(axes[0] || 0, axes[1] || 0) > WAKE_THRESHOLD) return true;
    if (axes.length >= 4 && Math.hypot(axes[2] || 0, axes[3] || 0) > WAKE_THRESHOLD) return true;
  }
  return false;
}

function defaultDispatch(event) {
  const active = globalThis.document?.activeElement;
  const target = active && active.isConnected ? active : globalThis.window ?? globalThis;
  target.dispatchEvent?.(event);
}

// Polls connected standard gamepads with zero per-frame allocations.
// In menus it emits real KeyboardEvents; in flight it fills `state` and fires discrete actions.
export class Pad {
  #getGamepads;
  #target;
  #dispatch;
  #onWake;
  #onConnect;
  #onDisconnect;
  #onPress;
  #onEmote;
  #onWatch;
  #prev = new Uint8Array(MAX_SLOTS * BTN_COUNT);
  #swallow = new Uint8Array(BTN_COUNT);
  #moveTmp = { x: 0, y: 0, mag: 0 };
  #lookTmp = { x: 0, y: 0, mag: 0 };
  #padEvents = new WeakSet();
  #dir = 0;
  #dirTimer = 0;
  #swallowDir = false;
  #turnDir = 0;
  #turnTimer = 0;
  #lastFlying = false;
  #lastScreen = -1;
  #lastConnKey = '';
  #onConnectedBound;
  #onDisconnectedBound;

  constructor({
    getGamepads = () => globalThis.navigator?.getGamepads?.() ?? [],
    target = globalThis,
    dispatch = defaultDispatch,
    onWake = () => {},
    onConnect = () => {},
    onDisconnect = () => {},
    onPress = () => {},
    onEmote = () => {},
    onWatch = () => {},
  } = {}) {
    this.#getGamepads = getGamepads;
    this.#target = target;
    this.#dispatch = dispatch;
    this.#onWake = onWake;
    this.#onConnect = onConnect;
    this.#onDisconnect = onDisconnect;
    this.#onPress = onPress;
    this.#onEmote = onEmote;
    this.#onWatch = onWatch;
    this.connected = false;
    this.hasStandard = false;
    this.style = 'xbox';
    this.nonStandard = null;
    this.activeIndex = -1;
    this.state = { left: false, right: false, moveX: 0, moveZ: 0, lookX: 0, lookY: 0, lookMag: 0 };
    this.#onConnectedBound = (e) => this.#handleConnect(e?.gamepad);
    this.#onDisconnectedBound = (e) => this.#handleDisconnect(e?.gamepad);
  }

  attach() {
    this.#target?.addEventListener?.('gamepadconnected', this.#onConnectedBound);
    this.#target?.addEventListener?.('gamepaddisconnected', this.#onDisconnectedBound);
    this.#scanConnection();
  }

  detach() {
    this.#target?.removeEventListener?.('gamepadconnected', this.#onConnectedBound);
    this.#target?.removeEventListener?.('gamepaddisconnected', this.#onDisconnectedBound);
  }

  owns(event) {
    return this.#padEvents.has(event);
  }

  resetState() {
    const s = this.state;
    s.left = s.right = false;
    s.moveX = s.moveZ = s.lookX = s.lookY = s.lookMag = 0;
  }

  #handleConnect(gp) {
    this.connected = true;
    this.#scanConnection(gp);
  }

  #handleDisconnect(gp) {
    const lostActive = this.activeIndex >= 0 && (!gp || gp.index === this.activeIndex);
    if (lostActive) {
      this.activeIndex = -1;
      this.resetState();
      this.#onDisconnect({ wasActive: true });
    }
    this.#scanConnection(null, gp?.index ?? -1);
  }

  #scanConnection(added = null, removedIndex = -1) {
    const pads = this.#getGamepads() || [];
    let any = false, standard = -1, nonStd = null;
    for (let i = 0; i < pads.length && i < MAX_SLOTS; i++) {
      if (i === removedIndex) continue;
      const gp = pads[i];
      if (!gp || gp.connected === false) continue;
      any = true;
      if (isStandard(gp)) {
        if (standard < 0) standard = i;
      } else if (!nonStd) {
        nonStd = gp.id || 'Controller';
      }
    }
    if (added && added.connected !== false && added.index !== removedIndex) {
      any = true;
      if (isStandard(added) && standard < 0) standard = added.index < MAX_SLOTS ? added.index : 0;
      else if (!isStandard(added) && !nonStd) nonStd = added.id || 'Controller';
    }
    this.connected = any;
    this.hasStandard = standard >= 0;
    if (this.activeIndex >= 0) {
      const cur = pads[this.activeIndex];
      if (!isStandard(cur) || this.activeIndex === removedIndex) this.activeIndex = -1;
    }
    if (this.activeIndex < 0 && standard >= 0) {
      const gp = pads[standard] ?? added;
      if (gp) this.style = padStyle(gp.id);
    } else if (this.activeIndex >= 0 && pads[this.activeIndex]) {
      this.style = padStyle(pads[this.activeIndex].id);
    }
    this.nonStandard = this.hasStandard ? null : nonStd;
    const key = `${this.connected}|${this.hasStandard}|${this.style}|${this.nonStandard ?? ''}`;
    if (key !== this.#lastConnKey) {
      this.#lastConnKey = key;
      this.#onConnect({ connected: this.connected, standard: this.hasStandard, style: this.style, nonStandard: this.nonStandard });
    }
  }

  #swallowAll(gp) {
    this.#swallow.fill(0);
    if (!gp?.buttons) return;
    const n = Math.min(gp.buttons.length, BTN_COUNT);
    for (let b = 0; b < n; b++) {
      const btn = gp.buttons[b];
      if (btn && (btn.pressed || btn.value >= TRIGGER_OFF)) this.#swallow[b] = 1;
    }
    this.#swallowDir = true;
    this.#dir = 0;
    this.#turnDir = 0;
  }

  #emitKey(code, repeat) {
    const Ctor = globalThis.KeyboardEvent;
    const event = Ctor
      ? new Ctor('keydown', { code, key: KEY_MAP[code] ?? code, bubbles: true, cancelable: true, repeat })
      : { type: 'keydown', code, key: KEY_MAP[code] ?? code, repeat, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    this.#padEvents.add(event);
    this.#dispatch(event);
  }

  // `mode`: { flying, finishing, solo, race, watching, paused, sheetOpen, activeInput, screenVersion }
  poll(dt, mode) {
    if (!this.connected) return false;
    const pads = this.#getGamepads();
    if (!pads || !pads.length) {
      if (this.activeIndex >= 0) {
        this.activeIndex = -1;
        this.resetState();
        this.#onDisconnect({ wasActive: mode.activeInput === 'pad' });
      }
      this.#scanConnection();
      return false;
    }

    // Check if the previously active pad disappeared without a disconnect event.
    if (this.activeIndex >= 0 && !isStandard(pads[this.activeIndex])) {
      this.activeIndex = -1;
      this.resetState();
      this.#onDisconnect({ wasActive: mode.activeInput === 'pad' });
      this.#scanConnection();
    }

    // Several pads: whichever standard pad was used most recently takes over.
    let woke = false;
    let firstStd = -1;
    let freshPad = -1;
    let activePad = -1;
    for (let i = 0; i < pads.length && i < MAX_SLOTS; i++) {
      const gp = pads[i];
      if (!isStandard(gp)) continue;
      if (firstStd < 0) firstStd = i;
      if (freshPad < 0 && hasFreshButton(gp, this.#prev, i * BTN_COUNT)) freshPad = i;
      if (activePad < 0 && hasActivity(gp)) activePad = i;
    }
    const chosen = freshPad >= 0 ? freshPad : (this.activeIndex >= 0 && isStandard(pads[this.activeIndex]) && hasActivity(pads[this.activeIndex]) ? this.activeIndex : activePad);
    if (chosen >= 0) {
      if (this.activeIndex !== chosen) {
        this.activeIndex = chosen;
        this.style = padStyle(pads[chosen].id);
        this.nonStandard = null;
        this.#swallow.fill(0);
        this.#dir = 0;
        this.#turnDir = 0;
        this.#scanConnection();
      }
      woke = true;
    }

    if (firstStd < 0) {
      this.resetState();
      this.#scanConnection();
      return false;
    }

    if (this.activeIndex < 0) {
      this.activeIndex = firstStd;
      this.style = padStyle(pads[firstStd].id);
    }

    const slot = this.activeIndex;
    const gp = pads[slot];
    if (!gp) { this.resetState(); return false; }

    if (woke && mode.activeInput !== 'pad') {
      this.#onWake(this.style);
    }

    const base = slot * BTN_COUNT;
    const active = woke || mode.activeInput === 'pad';

    // Detect mode/screen transitions so a press that closed one screen cannot act on the next.
    const flying = Boolean(mode.flying);
    const screenVersion = mode.screenVersion ?? 0;
    if (this.#lastScreen < 0) {
      this.#lastFlying = flying;
      this.#lastScreen = screenVersion;
    } else if (flying !== this.#lastFlying || screenVersion !== this.#lastScreen) {
      this.#lastFlying = flying;
      this.#lastScreen = screenVersion;
      this.#swallowAll(gp);
    }

    // Clear swallow bits once buttons are released.
    const nBtn = Math.min(gp.buttons?.length ?? 0, BTN_COUNT);
    for (let b = 0; b < nBtn; b++) {
      if (!this.#swallow[b]) continue;
      const btn = gp.buttons[b];
      const stillDown = b === 6 || b === 7
        ? Boolean(btn && (btn.pressed || btn.value >= TRIGGER_OFF))
        : Boolean(btn && (btn.pressed || btn.value > WAKE_THRESHOLD));
      if (!stillDown) this.#swallow[b] = 0;
    }

    if (!active) {
      this.resetState();
      this.#recordAllPrev(pads);
      return false;
    }

    if (flying) {
      this.#dir = 0;
      this.#turnDir = 0;
      if (mode.watching) this.#pollWatch(gp, base);
      else this.#pollFlight(gp, base, mode);
    } else {
      this.resetState();
      this.#pollMenu(dt, gp, base, mode);
    }

    this.#recordAllPrev(pads);
    return true;
  }

  #recordAllPrev(pads) {
    for (let i = 0; i < pads.length && i < MAX_SLOTS; i++) {
      const gp = pads[i];
      if (!isStandard(gp)) continue;
      const base = i * BTN_COUNT;
      const nBtn = Math.min(gp.buttons?.length ?? 0, BTN_COUNT);
      for (let b = 0; b < nBtn; b++) this.#prev[base + b] = btnDown(gp, b) ? 1 : 0;
    }
  }

  #edge(gp, base, index) {
    return btnDown(gp, index) && !this.#prev[base + index] && !this.#swallow[index];
  }

  #pollWatch(gp, base) {
    this.resetState();
    if (this.#edge(gp, base, 9)) { this.#onPress('pause'); return; }
    if (this.#edge(gp, base, 14) || this.#edge(gp, base, 4)) this.#onWatch(-1);
    else if (this.#edge(gp, base, 15) || this.#edge(gp, base, 5)) this.#onWatch(1);
  }

  #pollFlight(gp, base, mode) {
    const s = this.state;
    const ltVal = gp.buttons?.[6]?.value ?? 0;
    const rtVal = gp.buttons?.[7]?.value ?? 0;
    s.left = !this.#swallow[6] && (s.left ? ltVal >= TRIGGER_OFF : ltVal >= TRIGGER_ON);
    s.right = !this.#swallow[7] && (s.right ? rtVal >= TRIGGER_OFF : rtVal >= TRIGGER_ON);

    const axes = gp.axes;
    const move = radialStick(axes?.[0] ?? 0, axes?.[1] ?? 0, MOVE_DEAD, MOVE_OUTER, false, this.#moveTmp);
    s.moveX = move.x;
    s.moveZ = -move.y;

    const look = radialStick(axes?.[2] ?? 0, axes?.[3] ?? 0, LOOK_DEAD, LOOK_OUTER, true, this.#lookTmp);
    s.lookX = look.x;
    s.lookY = look.y;
    s.lookMag = look.mag;

    if (this.#edge(gp, base, 9)) { this.#onPress('pause'); return; }
    if (this.#edge(gp, base, 0) || this.#edge(gp, base, 5)) this.#onPress('burst');
    if (this.#edge(gp, base, 2) || this.#edge(gp, base, 4)) this.#onPress('item');
    if (this.#edge(gp, base, 3)) this.#onPress('gate');
    if (mode.solo && !mode.race && this.#edge(gp, base, 8)) this.#onPress('restart');
    if (mode.race) {
      for (let i = 0; i < DPAD_EMOTES.length; i++) {
        if (this.#edge(gp, base, DPAD_EMOTES[i])) this.#onEmote(i);
      }
    }
  }

  #menuDirection(gp) {
    if (btnDown(gp, 12)) return 1;
    if (btnDown(gp, 13)) return 2;
    if (btnDown(gp, 14)) return 3;
    if (btnDown(gp, 15)) return 4;
    const lx = gp.axes?.[0] ?? 0, ly = gp.axes?.[1] ?? 0;
    const mag = Math.hypot(lx, ly);
    const thresh = this.#dir ? MENU_STICK_OFF : MENU_STICK_ON;
    if (mag < thresh) return 0;
    return Math.abs(lx) >= Math.abs(ly) ? (lx < 0 ? 3 : 4) : (ly < 0 ? 1 : 2);
  }

  #pollMenu(dt, gp, base, mode) {
    if (mode.finishing && mode.solo && !mode.race && this.#edge(gp, base, 8)) {
      this.#onPress('restart');
      return;
    }

    // Menu button resumes from the pause menu when no sheet covers it.
    if (mode.paused && !mode.sheetOpen && this.#edge(gp, base, 9)) {
      this.#emitKey('Escape', false);
      this.#afterDispatch(gp, mode);
      return;
    }

    // At most one discrete menu action per frame, so closing one screen never acts on the next.
    for (let i = 0; i < MENU_BTNS.length; i++) {
      const [index, code] = MENU_BTNS[i];
      if (!this.#edge(gp, base, index)) continue;
      this.#emitKey(code, false);
      this.#swallow[index] = 1;
      this.#afterDispatch(gp, mode);
      return;
    }

    // LB / RB -> Q / E (with gentle repeat for turning the courier in Profile).
    const turn = btnDown(gp, 4) && !this.#swallow[4] ? 1 : btnDown(gp, 5) && !this.#swallow[5] ? 2 : 0;
    if (turn === 0) {
      this.#turnDir = 0;
      this.#turnTimer = 0;
    } else if (turn !== this.#turnDir) {
      this.#turnDir = turn;
      this.#turnTimer = TURN_DELAY;
      this.#emitKey(TURN_CODES[turn], false);
    } else {
      this.#turnTimer -= dt;
      if (this.#turnTimer <= 0) {
        this.#turnTimer += TURN_RATE;
        this.#emitKey(TURN_CODES[turn], true);
      }
    }

    // D-pad & left stick -> Arrow keys with repeat.
    const dir = this.#menuDirection(gp);
    if (dir === 0) {
      this.#dir = 0;
      this.#dirTimer = 0;
      this.#swallowDir = false;
      return;
    }
    if (this.#swallowDir) return;
    if (dir !== this.#dir) {
      this.#dir = dir;
      this.#dirTimer = REPEAT_DELAY;
      this.#emitKey(DIR_CODES[dir], false);
    } else {
      this.#dirTimer -= dt;
      if (this.#dirTimer <= 0) {
        this.#dirTimer += REPEAT_RATE;
        this.#emitKey(DIR_CODES[dir], true);
      }
    }
  }

  #afterDispatch(gp, mode) {
    if (!mode.readVersion) return;
    const next = mode.readVersion();
    if (next !== this.#lastScreen) {
      this.#lastScreen = next;
      this.#swallowAll(gp);
    }
  }

  rumble(kind) {
    const effect = RUMBLE[kind];
    if (!effect || !this.connected || this.activeIndex < 0) return;
    const gp = this.#getGamepads()?.[this.activeIndex];
    const act = gp?.vibrationActuator;
    if (!act?.playEffect) return;
    try {
      act.playEffect('dual-rumble', effect)?.catch?.(() => {});
    } catch { /* unsupported or unfocused */ }
  }
}
