// Rebindable keyboard and mouse bindings. Pure logic, no DOM.

export const ACTIONS = Object.freeze([
  { id: 'left', label: 'Left hook', defaults: ['Mouse0', 'KeyQ'], required: true },
  { id: 'right', label: 'Right hook', defaults: ['Mouse2', 'KeyE'], required: true },
  { id: 'forward', label: 'Steer forward', defaults: ['KeyW', 'ArrowUp'], required: true },
  { id: 'back', label: 'Steer back', defaults: ['KeyS', 'ArrowDown'], required: true },
  { id: 'steerLeft', label: 'Steer left', defaults: ['KeyA', 'ArrowLeft'], required: true },
  { id: 'steerRight', label: 'Steer right', defaults: ['KeyD', 'ArrowRight'], required: true },
  { id: 'burst', label: 'Burst', defaults: ['Space', 'Mouse1'], required: true },
  { id: 'item', label: 'Use item', defaults: ['KeyC', 'Mouse3'], required: false },
  { id: 'gate', label: 'Last gate', defaults: ['KeyF', null], required: false },
  { id: 'restart', label: 'Restart', defaults: ['KeyR', null], required: false },
  { id: 'pause', label: 'Pause', defaults: ['KeyP', null], required: false },
]);

export const ACTION_BY_ID = Object.freeze(Object.fromEntries(ACTIONS.map((a) => [a.id, a])));

export const HINT_ACTIONS = Object.freeze({ lmb: 'left', rmb: 'right', space: 'burst', f: 'gate' });

export const RESERVED = new Set([
  'Escape', 'KeyT',
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6',
  'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6',
  'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'ContextMenu',
]);

const FALLBACK_CODES = [
  'Mouse0', 'Mouse2', 'KeyQ', 'KeyE', 'KeyW', 'KeyS', 'KeyA', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Mouse1',
  'KeyZ', 'KeyX', 'KeyV', 'KeyB', 'KeyG', 'KeyH', 'KeyJ', 'KeyK',
];

const LAYOUT_KEYS = /^(?:Key[A-Z]|Digit[0-9]|Minus|Equal|BracketLeft|BracketRight|Backslash|IntlBackslash|Semicolon|Quote|Backquote|Comma|Period|Slash)$/;

const LABELS = {
  Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'MB4', Mouse4: 'MB5',
  Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Escape: 'Esc',
  ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192',
  ShiftLeft: 'L Shift', ShiftRight: 'R Shift',
  ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl',
  AltLeft: 'L Alt', AltRight: 'R Alt',
  CapsLock: 'Caps', Insert: 'Ins', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', IntlBackslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`',
  Comma: ',', Period: '.', Slash: '/',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *',
  NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter',
};

export function defaultBinds() {
  return Object.fromEntries(ACTIONS.map(({ id, defaults }) => [id, [defaults[0], defaults[1]]]));
}

export const DEFAULT_BINDS = Object.freeze(
  Object.fromEntries(ACTIONS.map(({ id, defaults }) => [id, Object.freeze([defaults[0], defaults[1]])])),
);

export function mouseCode(button) {
  return Number.isInteger(button) && button >= 0 && button <= 4 ? `Mouse${button}` : null;
}

export function isBindable(code) {
  if (typeof code !== 'string' || !code.length || code.length > 24) return false;
  if (!/^[A-Za-z][A-Za-z0-9]*$/.test(code)) return false;
  if (RESERVED.has(code)) return false;
  if (code.startsWith('Mouse') && !/^Mouse[0-4]$/.test(code)) return false;
  return true;
}

export function reservedReason(code) {
  if (code === 'Escape') return 'Esc always pauses.';
  if (code === 'KeyT') return 'T is used for chat.';
  if (/^(?:Digit|Numpad)[1-6]$/.test(code)) return '1 to 6 are used for emotes.';
  return isBindable(code) ? null : 'That key cannot be bound.';
}

const cloneBinds = (binds) => Object.fromEntries(ACTIONS.map(({ id }) => [id, [binds[id][0], binds[id][1]]]));

// Anything in, a complete valid set out: no duplicates, no reserved keys, and every required action keeps a key.
export function normaliseBinds(saved) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return defaultBinds();
  const out = {};
  const used = new Set();
  const take = (code) => {
    if (!isBindable(code) || used.has(code)) return null;
    used.add(code);
    return code;
  };
  for (const { id, defaults } of ACTIONS) {
    if (Object.hasOwn(saved, id) && Array.isArray(saved[id])) {
      out[id] = [take(saved[id][0]), take(saved[id][1])];
    } else {
      out[id] = [take(defaults[0]), take(defaults[1])];
    }
  }
  for (const action of ACTIONS) {
    const slots = out[action.id];
    if (!action.required || slots[0] || slots[1]) continue;
    let picked = action.defaults.find((c) => c && !used.has(c));
    if (!picked) {
      // Reclaim a default from an optional action or one that has a spare slot.
      for (const code of action.defaults) {
        if (!code) continue;
        const donor = ACTIONS.find((a) => a.id !== action.id && out[a.id].includes(code));
        if (!donor) continue;
        const donorSlots = out[donor.id];
        if (!donor.required || (donorSlots[0] && donorSlots[1])) {
          donorSlots[donorSlots.indexOf(code)] = null;
          picked = code;
          break;
        }
      }
    }
    if (!picked) picked = FALLBACK_CODES.find((c) => !used.has(c));
    slots[0] = picked ?? null;
    if (picked) used.add(picked);
  }
  return out;
}

export function assignBind(binds, actionId, slot, code) {
  const action = ACTION_BY_ID[actionId];
  if (!action || (slot !== 0 && slot !== 1)) return { ok: false, reason: 'invalid', binds };
  if (!isBindable(code)) return { ok: false, reason: 'reserved', binds };
  const next = cloneBinds(binds);
  if (next[actionId][slot] === code) return { ok: true, binds: next, moved: null };

  // Already on the other slot of this same action: move it across.
  if (next[actionId][1 - slot] === code) {
    next[actionId][1 - slot] = next[actionId][slot];
    next[actionId][slot] = code;
    return { ok: true, binds: next, moved: null };
  }

  let moved = null;
  for (const other of ACTIONS) {
    if (other.id === actionId) continue;
    const at = next[other.id].indexOf(code);
    if (at < 0) continue;
    const only = other.required && !next[other.id][1 - at];
    if (only) {
      const give = next[actionId][slot];
      if (!give) return { ok: false, reason: 'last', owner: other.id, binds };
      next[other.id][at] = give;
      moved = { action: other.id, slot: at, swapped: give };
    } else {
      next[other.id][at] = null;
      moved = { action: other.id, slot: at, swapped: null };
    }
    break;
  }
  next[actionId][slot] = code;
  return { ok: true, binds: next, moved };
}

export function clearBind(binds, actionId, slot) {
  const action = ACTION_BY_ID[actionId];
  if (!action || (slot !== 0 && slot !== 1)) return { ok: false, reason: 'invalid', binds };
  const next = cloneBinds(binds);
  if (!next[actionId][slot]) return { ok: true, binds: next };
  if (action.required && !next[actionId][1 - slot]) return { ok: false, reason: 'last', owner: actionId, binds };
  next[actionId][slot] = null;
  return { ok: true, binds: next };
}

export function primaryCode(binds, actionId) {
  const slots = binds?.[actionId];
  return slots ? (slots[0] ?? slots[1] ?? null) : null;
}

export function compileBinds(binds) {
  const map = new Map();
  for (const { id } of ACTIONS) {
    for (const code of binds[id] ?? []) if (code) map.set(code, id);
  }
  return map;
}

export function isDefaultBinds(binds) {
  return ACTIONS.every(({ id, defaults }) => binds?.[id]?.[0] === defaults[0] && binds?.[id]?.[1] === defaults[1]);
}

export function keyLabel(code, layoutMap = null) {
  if (!code) return '';
  if (layoutMap && typeof layoutMap.get === 'function' && LAYOUT_KEYS.test(code)) {
    const ch = layoutMap.get(code);
    if (typeof ch === 'string' && ch.trim()) return ch.length === 1 ? ch.toUpperCase() : ch;
  }
  if (LABELS[code]) return LABELS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `Num ${code.slice(6)}`;
  return code;
}
