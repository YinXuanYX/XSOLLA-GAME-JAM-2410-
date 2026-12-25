import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ACTIONS, DEFAULT_BINDS, RESERVED, assignBind, clearBind, compileBinds,
  defaultBinds, isBindable, isDefaultBinds, keyLabel, mouseCode, normaliseBinds,
  primaryCode, reservedReason,
} from '../src/game/binds.js';

test('defaults match the original keys with two slots per action', () => {
  const d = defaultBinds();
  assert.deepEqual(d.left, ['Mouse0', 'KeyQ']);
  assert.deepEqual(d.right, ['Mouse2', 'KeyE']);
  assert.deepEqual(d.forward, ['KeyW', 'ArrowUp']);
  assert.deepEqual(d.back, ['KeyS', 'ArrowDown']);
  assert.deepEqual(d.steerLeft, ['KeyA', 'ArrowLeft']);
  assert.deepEqual(d.steerRight, ['KeyD', 'ArrowRight']);
  assert.deepEqual(d.burst, ['Space', 'Mouse1']);
  assert.deepEqual(d.item, ['KeyC', 'Mouse3']);
  assert.deepEqual(d.gate, ['KeyF', null]);
  assert.deepEqual(d.restart, ['KeyR', null]);
  assert.deepEqual(d.pause, ['KeyP', null]);
  assert.equal(isDefaultBinds(d), true);
  assert.deepEqual(d, DEFAULT_BINDS);
});

test('Esc, 1 to 6, and T cannot be bound', () => {
  for (const code of ['Escape', 'KeyT', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Numpad1', 'Numpad6']) {
    assert.equal(isBindable(code), false, code);
    assert.ok(RESERVED.has(code), code);
    assert.ok(reservedReason(code), code);
  }
  for (const code of ['Digit0', 'Digit7', 'KeyQ', 'Mouse0', 'Mouse4', 'ShiftLeft', 'Space']) {
    assert.equal(isBindable(code), true, code);
    assert.equal(reservedReason(code), null, code);
  }
  assert.equal(isBindable('Mouse5'), false);
  assert.equal(isBindable('<script>'), false);
  assert.equal(mouseCode(0), 'Mouse0');
  assert.equal(mouseCode(3), 'Mouse3');
  assert.equal(mouseCode(9), null);
});

test('normaliseBinds turns anything into a complete valid set with no duplicates', () => {
  for (const junk of [null, undefined, 0, 'KeyW', [], [1, 2]]) {
    assert.deepEqual(normaliseBinds(junk), DEFAULT_BINDS);
  }
  const messy = {
    left: ['Escape', 'KeyT'],
    right: ['KeyQ', 'KeyQ'],
    forward: [null, null],
    item: ['Digit3', 'Mouse3'],
    gate: [null, null],
    extra: ['KeyZ', 'KeyX'],
  };
  const clean = normaliseBinds(messy);
  assert.equal('extra' in clean, false);
  assert.deepEqual(clean.gate, [null, null], 'optional action may stay empty');
  assert.deepEqual(clean.item, [null, 'Mouse3']);
  const seen = new Set();
  for (const action of ACTIONS) {
    assert.equal(clean[action.id].length, 2);
    for (const code of clean[action.id]) {
      if (code === null) continue;
      assert.equal(isBindable(code), true, `${action.id}: ${code}`);
      assert.equal(seen.has(code), false, `duplicate ${code}`);
      seen.add(code);
    }
    if (action.required) assert.ok(clean[action.id][0] || clean[action.id][1], `${action.id} must have a key`);
  }
});

test('normaliseBinds still keeps required actions bound even when another action stole their defaults', () => {
  const stolen = {
    left: ['KeyW', 'ArrowUp'],
    right: ['KeyS', 'ArrowDown'],
    forward: [null, null],
    back: [null, null],
    steerLeft: [null, null],
    steerRight: [null, null],
    burst: [null, null],
  };
  const clean = normaliseBinds(stolen);
  const seen = new Set();
  for (const action of ACTIONS) {
    for (const code of clean[action.id]) {
      if (!code) continue;
      assert.equal(seen.has(code), false, `duplicate ${code}`);
      seen.add(code);
    }
    if (action.required) assert.ok(clean[action.id][0] || clean[action.id][1], `${action.id} has a key`);
  }
});

test('assignBind moves a key over from another action and reports where it came from', () => {
  const base = defaultBinds();
  const res = assignBind(base, 'burst', 0, 'KeyQ');
  assert.equal(res.ok, true);
  assert.deepEqual(res.binds.burst, ['KeyQ', 'Mouse1']);
  assert.deepEqual(res.binds.left, ['Mouse0', null]);
  assert.deepEqual(res.moved, { action: 'left', slot: 1, swapped: null });
  assert.equal(isDefaultBinds(res.binds), false);

  const nope = assignBind(base, 'left', 0, 'KeyT');
  assert.equal(nope.ok, false);
  assert.equal(nope.reason, 'reserved');
});

test('required actions can never end up without any key', () => {
  let b = defaultBinds();
  // Remove second slot of left hook -> allowed.
  let r = clearBind(b, 'left', 1);
  assert.equal(r.ok, true);
  b = r.binds;
  assert.deepEqual(b.left, ['Mouse0', null]);
  // Remove last slot of left hook -> refused.
  r = clearBind(b, 'left', 0);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'last');
  assert.equal(r.owner, 'left');

  // Binding Mouse0 to right's occupied slot swaps it back so left stays bound.
  const swapped = assignBind(b, 'right', 0, 'Mouse0');
  assert.equal(swapped.ok, true);
  assert.deepEqual(swapped.binds.right, ['Mouse0', 'KeyE']);
  assert.deepEqual(swapped.binds.left, ['Mouse2', null]);
  assert.deepEqual(swapped.moved, { action: 'left', slot: 0, swapped: 'Mouse2' });

  // Binding left's only key to an empty optional slot is refused.
  const refused = assignBind(b, 'gate', 1, 'Mouse0');
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'last');
  assert.equal(refused.owner, 'left');

  // Optional actions may be emptied completely.
  const cleared = clearBind(b, 'gate', 0);
  assert.equal(cleared.ok, true);
  assert.deepEqual(cleared.binds.gate, [null, null]);
  assert.equal(primaryCode(cleared.binds, 'gate'), null);
});

test('compileBinds maps every bound code to its action', () => {
  const map = compileBinds(defaultBinds());
  assert.equal(map.get('Mouse0'), 'left');
  assert.equal(map.get('KeyQ'), 'left');
  assert.equal(map.get('Mouse3'), 'item');
  assert.equal(map.get('KeyP'), 'pause');
  assert.equal(map.has('Escape'), false);
});

test('keyLabel formats codes and respects a French AZERTY keyboard layout map', () => {
  assert.equal(keyLabel('Mouse0'), 'LMB');
  assert.equal(keyLabel('Mouse1'), 'MMB');
  assert.equal(keyLabel('Mouse2'), 'RMB');
  assert.equal(keyLabel('Mouse3'), 'MB4');
  assert.equal(keyLabel('Space'), 'Space');
  assert.equal(keyLabel('KeyW'), 'W');
  assert.equal(keyLabel('ArrowUp'), '\u2191');
  assert.equal(keyLabel('ShiftLeft'), 'L Shift');

  const azerty = new Map([['KeyW', 'z'], ['KeyA', 'q'], ['KeyQ', 'a'], ['KeyZ', 'w'], ['Semicolon', 'm']]);
  assert.equal(keyLabel('KeyW', azerty), 'Z');
  assert.equal(keyLabel('KeyA', azerty), 'Q');
  assert.equal(keyLabel('KeyQ', azerty), 'A');
  assert.equal(keyLabel('KeyZ', azerty), 'W');
  assert.equal(keyLabel('Semicolon', azerty), 'M');
  assert.equal(keyLabel('Space', azerty), 'Space');
});
