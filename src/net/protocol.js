// What the race server and the game say to each other. Shared by both, so it imports nothing.
// Control messages are JSON with a `type`. Motion is binary. Every clock is server time in milliseconds.

// Goes up whenever an open page could no longer keep up: a new message, a new rule or a new map.
export const VERSION = 11;
export const PATH = '/race';
export const SEATS = 8;
export const TICK_HZ = 20;
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;
export const NAME_LENGTH = 14;

// One racer, one colour. None sits near lantern red or lantern blue.
export const COLORS = [
  { id: 0, name: 'Amber', hex: 0xffa51f }, { id: 1, name: 'Jade', hex: 0x1fd68a }, { id: 2, name: 'Violet', hex: 0xa06bff }, { id: 3, name: 'Rose', hex: 0xff6fc0 },
  { id: 4, name: 'Lime', hex: 0xb6ee2e }, { id: 5, name: 'Ice', hex: 0x7fe9ff }, { id: 6, name: 'Copper', hex: 0xe0733a }, { id: 7, name: 'Pearl', hex: 0xf3efe6 },
];

export const EMOTES = ['👋', '🔥', '😂', '😮', '😈', '🏆'];

// `keep` lines are remembered by the room, for whoever joins or reloads. At most `burst` lines per person in `windowMs`.
export const CHAT = { length: 120, keep: 40, burst: 5, windowMs: 8000 };

// Room phases, in order. `ms` is how long a timed phase lasts.
export const PHASES = {
  lobby: { ms: 20000 },  // players gather, pick a map, get ready
  draw: { ms: 3600 },    // the winning map is revealed, ties are drawn by lot
  found: { ms: 6500 },   // a ranked match begins with this and has no lobby or draw: who flies against whom, and where
  load: { ms: 15000 },   // everyone builds the map, ends early once all have
  grid: { ms: 4200 },    // on the start line, 3 2 1
  race: { ms: 240000 },  // ends when everyone is home or the clock after the first finisher runs out
  results: { ms: 11000 },
};
export const VERDICT_MS = 30000;        // how long the results of a ranked match stay up. Everybody may leave them sooner
export const COUNT_FROM = 3;            // the last seconds of `grid` count 3, 2, 1
export const LAST_CALL_MS = 30000;      // time left for the others after the first finisher
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
export const CUP_RACES = 4;
// One extra point each, for things that are not about coming first.
export const AWARDS = { hits: 'Sharpshooter', climb: 'Comeback', photo: 'Photo finish' };
export const BOT_LEVELS = ['off', 'easy', 'mixed', 'hard'];
// What the host may switch off for the whole room. Aim assist itself is each player's own setting.
export const ALLOWS = ['items', 'assist'];
export const RANDOM_MAP = 'random';

export function drawMap(leaders, maps, last, pick) {
  const fresh = maps.filter((id) => id !== last), pool = fresh.length ? fresh : maps;
  if (!leaders.length) return { map: pick(pool), tied: null };
  if (!leaders.includes(RANDOM_MAP)) return { map: pick(leaders), tied: leaders.length > 1 ? leaders : null };
  const chosen = pick(leaders);
  const reel = [...new Set([...leaders.filter((id) => id !== RANDOM_MAP), ...pool])];
  return { map: chosen === RANDOM_MAP ? pick(pool) : chosen, tied: reel.length > 1 ? reel : null };
}

// Relics hold one of these. `weight` is the odds by standing, from first place to last.
export const ITEMS = {
  gale: { name: 'Gale', line: 'Wind at your back. Lasts longer when you are far behind', weight: [0.7, 3.2] },
  bolt: { name: 'Bolt', line: 'Cuts the hooks of the racer ahead', weight: [0, 3] },
  pulse: { name: 'Pulse', line: 'Cuts the hooks of everyone near you', weight: [2.4, 1.2] },
  ward: { name: 'Ward', line: 'Blocks the next hit', weight: [1.6, 0.3] },
};
export const BOLT_REACH = 420;   // metres along the course
export const PULSE_REACH = 75;   // metres through the air
export const JAM_SECONDS = 1.3;
export const GRACE_SECONDS = 4;  // after a hit nobody can hit you again
export const ADRIFT = 150;       // metres behind the next racer from which relics only hold what helps to catch up

// `rank` is 0 for the leader. `roll` is a number in 0..1. `behind` is the distance to the next racer ahead.
export function rollItem(rank, racers, roll, behind = 0) {
  if (behind > ADRIFT) return behind < BOLT_REACH && roll < 0.45 ? 'bolt' : 'gale';
  const t = racers > 1 ? rank / (racers - 1) : 0.5;
  const odds = Object.entries(ITEMS).map(([kind, { weight: [first, last] }]) => [kind, first + (last - first) * t]);
  let left = roll * odds.reduce((sum, [, w]) => sum + w, 0);
  for (const [kind, w] of odds) if ((left -= w) < 0) return kind;
  return odds.at(-1)[0];
}

export const cleanName = (raw) => String(raw ?? '').normalize('NFKC').replace(/\p{Default_Ignorable_Code_Point}/gu, '').replace(/\s+/g, ' ').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/ +/g, ' ').trim().slice(0, NAME_LENGTH).trim();
// Everything people write with, emoji included, without control characters, direction tricks or towers of accents.
export const cleanChat = (raw) => [...String(raw ?? '').normalize('NFC').toWellFormed()
  .replace(/[\p{Cc}\s\u2800]+/gu, ' ').replace(/(?![\u200C\u200D\uFE0F])\p{Default_Ignorable_Code_Point}/gu, '').replace(/([\p{M}\u200C\u200D]{3})[\p{M}\u200C\u200D]+/gu, '$1')
  .trim()].slice(0, CHAT.length).join('').trim().replace(/^[\p{M}\u200C\u200D ]+$/u, '');

// `sent` holds when someone's last lines went out. The game asks before it sends, the server asks again with some
// `slack`, because lines that left on time can still arrive bunched up.
export function mayChat(sent, now, slack = 0) {
  while (sent.length && now - sent[0] >= CHAT.windowMs - slack) sent.shift();
  if (sent.length >= CHAT.burst) return false;
  sent.push(now);
  return true;
}
export const cleanCode = (raw) => String(raw ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);

// ---- motion ----

export const FLAG = { left: 1, right: 2, grounded: 4, dead: 8, finished: 16, ward: 32, gale: 64, jam: 128 };
export const SNAPSHOT_BYTES = 44;
export const MOTION = { up: 1, down: 2 };

const ANCHOR_SCALE = 200;  // a hook reaches 104 m, so an offset fits 16 bits at half a centimetre
const clip16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v)));

// A snapshot: { id, t, flags, position, velocity, yaw, s, flow, left, right }.
// `t` is milliseconds since the start signal, negative on the grid. `s` is metres along the course.
// `left` and `right` are hook anchors. Vectors are anything with x, y and z.
export function writeSnapshot(view, at, snap) {
  view.setUint8(at, snap.id);
  view.setUint8(at + 1, snap.flags);
  view.setInt32(at + 2, Math.round(snap.t), true);
  const { position: p, velocity: v } = snap;
  view.setFloat32(at + 6, p.x, true); view.setFloat32(at + 10, p.y, true); view.setFloat32(at + 14, p.z, true);
  // The gladiators can launch a racer beyond the normal signed 16-bit range.
  // Use the reserved byte to halve precision only on these fast snapshots.
  const fast = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) > 327.67;
  const scale = fast ? 50 : 100;
  view.setInt16(at + 18, clip16(v.x * scale), true); view.setInt16(at + 20, clip16(v.y * scale), true); view.setInt16(at + 22, clip16(v.z * scale), true);
  view.setInt16(at + 24, clip16(Math.atan2(Math.sin(snap.yaw), Math.cos(snap.yaw)) * 10000), true);
  view.setFloat32(at + 26, snap.s, true);
  view.setUint8(at + 30, Math.max(0, Math.min(255, Math.round(snap.flow * 255))));
  view.setUint8(at + 31, fast ? 1 : 0);
  [['left', 32], ['right', 38]].forEach(([side, o]) => {
    const on = snap.flags & FLAG[side], a = snap[side];
    view.setInt16(at + o, on ? clip16((a.x - p.x) * ANCHOR_SCALE) : 0, true);
    view.setInt16(at + o + 2, on ? clip16((a.y - p.y) * ANCHOR_SCALE) : 0, true);
    view.setInt16(at + o + 4, on ? clip16((a.z - p.z) * ANCHOR_SCALE) : 0, true);
  });
}

export function readSnapshot(view, at) {
  const scale = view.getUint8(at + 31) === 1 ? 50 : 100;
  const p = { x: view.getFloat32(at + 6, true), y: view.getFloat32(at + 10, true), z: view.getFloat32(at + 14, true) };
  const anchor = (o) => ({ x: p.x + view.getInt16(at + o, true) / ANCHOR_SCALE, y: p.y + view.getInt16(at + o + 2, true) / ANCHOR_SCALE, z: p.z + view.getInt16(at + o + 4, true) / ANCHOR_SCALE });
  return {
    id: view.getUint8(at), flags: view.getUint8(at + 1), t: view.getInt32(at + 2, true), position: p,
    velocity: { x: view.getInt16(at + 18, true) / scale, y: view.getInt16(at + 20, true) / scale, z: view.getInt16(at + 22, true) / scale },
    yaw: view.getInt16(at + 24, true) / 10000, s: view.getFloat32(at + 26, true), flow: view.getUint8(at + 30) / 255, left: anchor(32), right: anchor(38),
  };
}

// A client sends one snapshot. The server answers with everyone's, each stamped with its own `t`.
export function packMotion(kind, snaps) {
  const view = new DataView(new ArrayBuffer(2 + snaps.length * SNAPSHOT_BYTES));
  view.setUint8(0, kind);
  view.setUint8(1, snaps.length);
  snaps.forEach((snap, i) => writeSnapshot(view, 2 + i * SNAPSHOT_BYTES, snap));
  return view.buffer;
}

// Returns a list of snapshots, or null when the bytes are not motion.
export function unpackMotion(buffer, kind) {
  const view = ArrayBuffer.isView(buffer) ? new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength) : new DataView(buffer);
  if (view.byteLength < 2 || view.getUint8(0) !== kind || view.byteLength !== 2 + view.getUint8(1) * SNAPSHOT_BYTES) return null;
  const snaps = Array.from({ length: view.getUint8(1) }, (_, i) => readSnapshot(view, 2 + i * SNAPSHOT_BYTES));
  return snaps.every((s) => [s.position.x, s.position.y, s.position.z, s.s].every(Number.isFinite)) ? snaps : null;
}
