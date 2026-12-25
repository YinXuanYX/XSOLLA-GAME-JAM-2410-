import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { aimSlow, assist, turningToward } from '../src/game/assist.js';
import { ChaseCamera } from '../src/game/camera.js';
import {
  LOOK_DEAD, LOOK_OUTER, LOOK_SPEED_X, LOOK_SPEED_Y,
  MOVE_DEAD, MOVE_OUTER, Pad, REPEAT_DELAY, REPEAT_RATE,
  RUMBLE, TRIGGER_OFF, TRIGGER_ON, padStyle, radialStick,
} from '../src/game/pad.js';
import { eyeFor } from '../src/game/pilot.js';
import { Run } from '../src/game/run.js';
import baked from '../src/world/baked.json' with { type: 'json' };
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';

function fakePad({ index = 0, id = 'Xbox Wireless Controller (STANDARD GAMEPAD)', mapping = 'standard', rumble = null } = {}) {
  return {
    index,
    id,
    mapping,
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    vibrationActuator: rumble ? { playEffect: (type, params) => { rumble.push({ type, ...params }); return Promise.resolve('complete'); } } : undefined,
  };
}

function fakeBus() {
  const map = new Map();
  return {
    addEventListener: (t, fn) => { if (!map.has(t)) map.set(t, []); map.get(t).push(fn); },
    removeEventListener: (t, fn) => { const list = map.get(t); if (list) map.set(t, list.filter((f) => f !== fn)); },
    emit: (t, e) => { for (const fn of map.get(t) ?? []) fn(e); },
  };
}

const pressBtn = (gp, i, val = 1) => { gp.buttons[i].pressed = val > 0; gp.buttons[i].value = val; };
const releaseBtn = (gp, i) => { gp.buttons[i].pressed = false; gp.buttons[i].value = 0; };

test('padStyle recognises PlayStation ids and defaults to Xbox', () => {
  assert.equal(padStyle('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'ps');
  assert.equal(padStyle('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)'), 'ps');
  assert.equal(padStyle('Sony Interactive Entertainment DualShock 4'), 'ps');
  assert.equal(padStyle('PS5 Controller'), 'ps');
  assert.equal(padStyle('Xbox Wireless Controller (STANDARD GAMEPAD)'), 'xbox');
  assert.equal(padStyle('Generic USB Gamepad'), 'xbox');
  assert.equal(padStyle(''), 'xbox');
});

test('radialStick applies dead zone, saturation and a calm-middle curve without allocations', () => {
  const out = { x: 0, y: 0, mag: 0 };
  // Inside radial dead zone -> 0.
  assert.strictEqual(radialStick(0.08, 0.08, LOOK_DEAD, LOOK_OUTER, true, out), out);
  assert.deepEqual(out, { x: 0, y: 0, mag: 0 });
  // Mid deflection with curve is calmer than linear.
  radialStick(0.55, 0, LOOK_DEAD, LOOK_OUTER, true, out);
  assert.ok(out.x > 0 && out.x < 0.3, `mid look ${out.x}`);
  // Full deflection reaches 1.
  radialStick(1, 0, LOOK_DEAD, LOOK_OUTER, true, out);
  assert.ok(Math.abs(out.x - 1) < 1e-6 && out.mag === 1);
  // Diagonal stays circular (unit length at full tilt).
  radialStick(1, 1, MOVE_DEAD, MOVE_OUTER, false, out);
  assert.ok(Math.abs(Math.hypot(out.x, out.y) - 1) < 1e-6);
});

test('stick look through ChaseCamera is frame-rate independent and respects invertY and upside down', () => {
  const runAt = (hz, opts = {}) => {
    const chase = new ChaseCamera(new PerspectiveCamera(75, 16 / 9, 0.3, 1000));
    chase.settings.invertY = Boolean(opts.invertY);
    chase.over = opts.over ?? 0;
    const out = { x: 0, y: 0, mag: 0 };
    radialStick(0.7, 0.4, LOOK_DEAD, LOOK_OUTER, true, out);
    const dt = 1 / hz;
    for (let i = 0; i < hz; i++) chase.look(out.x * LOOK_SPEED_X, out.y * LOOK_SPEED_Y, dt);
    return { yaw: chase.yaw, pitch: chase.pitch };
  };
  const a30 = runAt(30), a60 = runAt(60), a165 = runAt(165);
  assert.ok(Math.abs(a30.yaw - a60.yaw) < 1e-6 && Math.abs(a60.yaw - a165.yaw) < 1e-6);
  assert.ok(Math.abs(a30.pitch - a60.pitch) < 1e-6 && Math.abs(a60.pitch - a165.pitch) < 1e-6);
  const normal = runAt(60), inv = runAt(60, { invertY: true }), flipped = runAt(60, { over: 1 });
  assert.ok(normal.pitch < 0 && inv.pitch > 0, 'invertY flips vertical look');
  assert.ok(Math.abs(normal.yaw + flipped.yaw) < 1e-6, 'upside down reverses yaw sign so right stays right');
});

test('aimSlow slows look near a lantern, scales with strength and turns off at 0', () => {
  const level = new Level(COURSES[1], baked[1]), run = new Run(level), first = level.lanterns[0];
  const eye = new Vector3(), aim = new Vector3(), view = { yaw: 0, pitch: 0 };
  for (let i = 0; i < 6; i++) {
    eyeFor(run.flight.position, view.yaw, view.pitch, eye, aim);
    const d = level.lanternAt(first, run.clock).clone().sub(eye);
    view.yaw = Math.atan2(-d.x, -d.z);
    view.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  }
  eyeFor(run.flight.position, view.yaw, view.pitch, eye, aim);
  const off = aimSlow(view, run, eye, 0);
  const half = aimSlow(view, run, eye, 0.5);
  const full = aimSlow(view, run, eye, 1);
  assert.equal(off, 1);
  assert.ok(half < 1 && full < half && full >= 0.5, `${off} ${half} ${full}`);

  const farView = { yaw: view.yaw + 1.2, pitch: view.pitch };
  assert.equal(aimSlow(farView, run, eye, 1), 1, 'no slowdown when looking far away');

  const offView = { yaw: view.yaw + 0.3, pitch: view.pitch };
  assert.equal(turningToward(offView, run, eye, -0.05, 0), true);
  assert.equal(turningToward(offView, run, eye, 0.05, 0), false);
});

test('polling does not touch getGamepads while no pad is connected', () => {
  let calls = 0;
  const bus = fakeBus();
  const pad = new Pad({ getGamepads: () => { calls++; return []; }, target: bus });
  pad.attach();
  assert.equal(calls, 1, 'one initial probe on attach');
  const mode = { flying: false, solo: true, race: false, watching: false, paused: false, sheetOpen: false, activeInput: 'mouse', screenVersion: 0 };
  for (let i = 0; i < 20; i++) pad.poll(1 / 60, mode);
  assert.equal(calls, 1, 'zero calls while disconnected');
});

test('flight mapping: triggers, sticks, buttons, solo-only View, race emotes and vibration', () => {
  const bus = fakeBus(), rumble = [], gp = fakePad({ rumble });
  let pads = [gp];
  const pressed = [], emotes = [], woken = [];
  const pad = new Pad({
    getGamepads: () => pads,
    target: bus,
    onWake: (s) => woken.push(s),
    onPress: (a) => pressed.push(a),
    onEmote: (i) => emotes.push(i),
  });
  pad.attach();
  const mode = { flying: true, finishing: false, solo: true, race: false, watching: false, paused: false, sheetOpen: false, activeInput: 'mouse', screenVersion: 1 };

  // Small stick jitter below 0.5 does not wake pad.
  gp.axes[0] = 0.25;
  pad.poll(1 / 60, mode);
  assert.equal(woken.length, 0);

  // Pushing LT past half wakes pad and engages left hook.
  pressBtn(gp, 6, 0.6);
  pad.poll(1 / 60, mode);
  assert.deepEqual(woken, ['xbox']);
  mode.activeInput = 'pad';
  assert.equal(pad.state.left, true);

  // Hysteresis: LT stays held at 0.28 (> TRIGGER_OFF) and releases below TRIGGER_OFF.
  pressBtn(gp, 6, (TRIGGER_ON + TRIGGER_OFF) / 2);
  pad.poll(1 / 60, mode);
  assert.equal(pad.state.left, true);
  pressBtn(gp, 6, TRIGGER_OFF - 0.05);
  pad.poll(1 / 60, mode);
  assert.equal(pad.state.left, false);

  // RT engages from about a third (>= TRIGGER_ON).
  pressBtn(gp, 7, TRIGGER_ON + 0.02);
  pad.poll(1 / 60, mode);
  assert.equal(pad.state.right, true);
  releaseBtn(gp, 7);

  // Left stick analog steering (up = -1 -> moveZ = +1).
  gp.axes[0] = 0.8; gp.axes[1] = -0.8;
  pad.poll(1 / 60, mode);
  assert.ok(pad.state.moveX > 0.5 && pad.state.moveZ > 0.5);
  gp.axes[0] = 0; gp.axes[1] = 0;

  // A/RB -> burst, X/LB -> item, Y -> gate, View -> restart (solo only), Menu -> pause.
  for (const [btn, expect] of [[0, 'burst'], [5, 'burst'], [2, 'item'], [4, 'item'], [3, 'gate'], [8, 'restart'], [9, 'pause']]) {
    pressBtn(gp, btn);
    pad.poll(1 / 60, mode);
    releaseBtn(gp, btn);
    pad.poll(1 / 60, mode);
    assert.equal(pressed.at(-1), expect, `btn ${btn}`);
  }

  // In a race, View must NOT restart, and D-pad sends emotes 0..3.
  mode.solo = false; mode.race = true;
  const before = pressed.length;
  pressBtn(gp, 8);
  pad.poll(1 / 60, mode);
  releaseBtn(gp, 8);
  assert.equal(pressed.length, before, 'View does nothing in a race');

  for (let i = 0; i < 4; i++) {
    pressBtn(gp, 12 + i);
    pad.poll(1 / 60, mode);
    releaseBtn(gp, 12 + i);
  }
  assert.deepEqual(emotes, [0, 1, 2, 3]);

  // Vibration sends distinct patterns for hook, sync, burst, crash and respawn.
  for (const kind of ['hook', 'sync', 'burst', 'crash', 'respawn']) pad.rumble(kind);
  assert.equal(rumble.length, 5);
  assert.equal(new Set(rumble.map((r) => `${r.duration}:${r.strongMagnitude}:${r.weakMagnitude}`)).size, 5);
  assert.ok(Object.keys(RUMBLE).length === 5);
});

test('menu mapping sends owned KeyboardEvents with repeat and swallows across screen transitions', () => {
  const bus = fakeBus(), gp = fakePad(), events = [];
  let screenVersion = 1;
  const pad = new Pad({
    getGamepads: () => [gp],
    target: bus,
    dispatch: (e) => {
      events.push({ code: e.code, repeat: e.repeat, owned: pad.owns(e) });
      // Pretend Enter / Escape changes screen.
      if (e.code === 'Enter' || e.code === 'Escape') screenVersion++;
    },
  });
  pad.attach();
  const mode = {
    flying: false, finishing: false, solo: true, race: false, watching: false, paused: false, sheetOpen: false,
    activeInput: 'pad',
    get screenVersion() { return screenVersion; },
    readVersion: () => screenVersion,
  };

  // A -> Enter, holding A across the new screen does not fire again.
  pressBtn(gp, 0);
  pad.poll(1 / 60, mode);
  pad.poll(1 / 60, mode);
  pad.poll(1 / 60, mode);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0], { code: 'Enter', repeat: false, owned: true });
  releaseBtn(gp, 0);
  pad.poll(1 / 60, mode);

  // B -> Escape, X -> KeyR, Y -> KeyL, LB -> KeyQ, RB -> KeyE.
  events.length = 0;
  for (const [btn, code] of [[1, 'Escape'], [2, 'KeyR'], [3, 'KeyL'], [4, 'KeyQ'], [5, 'KeyE']]) {
    pressBtn(gp, btn);
    pad.poll(1 / 60, mode);
    releaseBtn(gp, btn);
    pad.poll(1 / 60, mode);
    assert.equal(events.at(-1).code, code);
  }

  // Menu resumes from pause when no sheet is open, but not when a sheet is open.
  events.length = 0;
  mode.paused = true; mode.sheetOpen = true;
  pressBtn(gp, 9);
  pad.poll(1 / 60, mode);
  releaseBtn(gp, 9);
  pad.poll(1 / 60, mode);
  assert.equal(events.length, 0);
  mode.sheetOpen = false;
  pressBtn(gp, 9);
  pad.poll(1 / 60, mode);
  releaseBtn(gp, 9);
  pad.poll(1 / 60, mode);
  assert.deepEqual(events.map((e) => e.code), ['Escape']);

  // Holding left stick down sends ArrowDown immediately, then repeats after REPEAT_DELAY every REPEAT_RATE.
  events.length = 0;
  mode.paused = false;
  gp.axes[1] = 0.85;
  pad.poll(0.05, mode);
  assert.deepEqual(events.map((e) => [e.code, e.repeat]), [['ArrowDown', false]]);
  pad.poll(REPEAT_DELAY - 0.05, mode);
  assert.equal(events.length, 1);
  pad.poll(0.06, mode);
  assert.deepEqual(events.at(-1), { code: 'ArrowDown', repeat: true, owned: true });
  pad.poll(REPEAT_RATE, mode);
  assert.equal(events.length, 3);
  gp.axes[1] = 0;
  pad.poll(0.05, mode);
});

test('multiple pads follow last used, unplug fires disconnect, and non-standard pads warn without acting', () => {
  const bus = fakeBus();
  const xbox = fakePad({ index: 0, id: 'Xbox Controller' });
  const ps = fakePad({ index: 1, id: 'DualSense Wireless Controller (054c)' });
  let pads = [xbox, ps];
  const disconnects = [], connects = [], pressed = [];
  const pad = new Pad({
    getGamepads: () => pads,
    target: bus,
    onConnect: (c) => connects.push(c),
    onDisconnect: (d) => disconnects.push(d),
    onPress: (a) => pressed.push(a),
  });
  pad.attach();
  const mode = { flying: true, solo: true, race: false, watching: false, paused: false, sheetOpen: false, activeInput: 'pad', screenVersion: 1 };

  pressBtn(xbox, 0);
  pad.poll(1 / 60, mode);
  assert.equal(pad.activeIndex, 0);
  assert.equal(pad.style, 'xbox');
  releaseBtn(xbox, 0);
  pad.poll(1 / 60, mode);

  // Switch to PlayStation pad in slot 1.
  pressBtn(ps, 0);
  pad.poll(1 / 60, mode);
  assert.equal(pad.activeIndex, 1);
  assert.equal(pad.style, 'ps');
  releaseBtn(ps, 0);

  // Unplugging the active PS pad fires onDisconnect.
  pads = [xbox, null];
  bus.emit('gamepaddisconnected', { gamepad: ps });
  assert.equal(disconnects.length, 1);
  assert.equal(disconnects[0].wasActive, true);

  // Non-standard pad reports nonStandard and never fires random actions.
  const weird = fakePad({ index: 0, id: 'Mystery Flight Stick', mapping: '' });
  pads = [weird];
  bus.emit('gamepadconnected', { gamepad: weird });
  assert.equal(pad.nonStandard, 'Mystery Flight Stick');
  const before = pressed.length;
  pressBtn(weird, 0);
  pressBtn(weird, 9);
  pad.poll(1 / 60, mode);
  assert.equal(pressed.length, before);
});
