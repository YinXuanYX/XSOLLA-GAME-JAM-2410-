import { cleanLook } from '../src/net/looks.js';
import { ALLOWS, BOT_LEVELS, COLORS, EMOTES, ITEMS, RANDOM_MAP, cleanChat, cleanCode, cleanName } from '../src/net/protocol.js';
import { MODES } from '../src/net/ranked.js';

// Each field turns raw JSON into a value the server trusts, or undefined to refuse the message.
const whole = (lo, hi) => (v) => (Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);
const seconds = (v) => (Number.isFinite(v) && v >= 0 && v < 3600 ? v : undefined);
const flag = (v) => (typeof v === 'boolean' ? v : undefined);
const oneOf = (list) => (v) => (list.includes(v) ? v : undefined);
const text = (v) => (typeof v === 'string' ? v : '');
const name = (v) => cleanName(text(v));
const color = (v) => whole(0, COLORS.length - 1)(v) ?? 0;
const kind = oneOf(Object.keys(ITEMS));
const key = (v) => (typeof v === 'string' && /^[\w-]{12}$/.test(v) ? v : undefined);   // of an account or an invitation

const FIELDS = new Map(Object.entries({
  hello: { v: (v) => v ?? 0, token: (v) => text(v), name, color, look: cleanLook },
  ping: { t: (v) => (Number.isFinite(v) ? v : undefined) },
  quick: {}, create: {}, leave: {}, start: {},
  join: { code: (v) => cleanCode(text(v)) },
  profile: { name, color, look: cleanLook },
  vote: { map: (v) => (v === null || v === RANDOM_MAP ? v : whole(0, 1e6)(v)) },
  ready: { on: flag },
  option: { bots: oneOf(BOT_LEVELS) },
  allow: { what: oneOf(ALLOWS), on: flag },
  loaded: { round: whole(0, 1e9) },
  gate: { index: whole(0, 255), t: seconds },
  finish: { t: seconds },
  grab: { index: whole(0, 255) },
  use: { kind },
  blocked: { from: whole(1, 255), kind },
  emote: { index: whole(0, EMOTES.length - 1) },
  chat: { text: (v) => cleanChat(text(v)) || undefined },
  ranked: { mode: (v) => (MODES.includes(v) ? v : null), code: (v) => cleanCode(text(v)) },
  mode: { mode: oneOf(MODES) },
  door: { on: flag },
  kick: { id: whole(1, 239) },
  invite: { to: key },
  befriend: { id: whole(1, 239) },
  answer: { id: key, join: flag },
}));

// Returns a message with exactly the fields in the contract, or null when the bytes are anything else.
export function readMessage(raw) {
  let data;
  try { data = JSON.parse(raw); } catch { return null; }
  const fields = FIELDS.get(data?.type);
  if (!fields) return null;
  const message = { type: data.type };
  for (const [key, parse] of Object.entries(fields)) {
    const value = parse(data[key]);
    if (value === undefined) return null;
    message[key] = value;
  }
  return message;
}
