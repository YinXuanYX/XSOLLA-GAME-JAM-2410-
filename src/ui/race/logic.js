// The parts of the race screens that are plain sums. No DOM, so node can test them.
import { RANDOM_MAP, SEATS } from '../../net/protocol.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export const ordinal = (n) => (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const secondsLeft = (endsAt, now) => (endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000)));

export const voteChoices = (maps) => [...maps, RANDOM_MAP];

// Who voted for what. More than one leader means they are level.
export function tally(players, maps) {
  const votes = new Map(maps.map((id) => [id, []]));
  for (const p of players) votes.get(p.vote)?.push(p.id);
  const top = Math.max(0, ...[...votes.values()].map((v) => v.length));
  return { votes, top, leaders: top ? maps.filter((id) => votes.get(id).length === top) : [] };
}

// How many cards have gone by. It only slows, and stops dead at progress 1. The game ticks on the same curve.
export const REEL_CARDS = 16;
export const reelAt = (progress) => REEL_CARDS * (1 - (1 - clamp(progress, 0, 1)) ** 2.2);
// The card that starts under the frame, so that the last one is the winner.
export const reelStart = (count, winner) => ((winner - REEL_CARDS) % count + count) % count;

// Places in the race, with everyone's cup points before and after it.
export function raceRows({ players, results }) {
  const byId = new Map(players.map((p) => [p.id, p])), best = Math.min(...results.map((r) => r.time ?? Infinity));
  return [...results].sort((a, b) => a.place - b.place).map(({ id, place, time, gained }) => {
    const after = byId.get(id)?.points ?? gained;
    return { id, place, time, gained, gap: time === null ? null : time - best, before: Math.max(0, after - gained), after, wins: byId.get(id)?.wins ?? 0 };
  });
}

// The same rows by cup points, before or after this race. Level racers are split by wins, then by who was ahead just now.
export const cupRows = (rows, when = 'after') => [...rows].sort((a, b) => b[when] - a[when] || b.wins - a.wins || a.place - b.place);

// Where you stand in the cup, in one line. `cup` is { race, of, over }.
export function cupStory(rows, me, cup) {
  const order = cupRows(rows), at = order.findIndex((r) => r.id === me), left = cup.of - cup.race;
  if (cup.over || at < 0 || order.length < 2) return null;
  const other = order[at ? at - 1 : 1], gap = Math.abs(order[at].after - other.after);
  const when = left === 1 ? 'The next race decides' : `${left} races to go`;
  return { rival: other.id, gap, text: gap === 0 ? 'Level with' : at ? `${plural(gap, 'point')} behind` : `${plural(gap, 'point')} ahead of`, when };
}

export function gapText(row, leads) {
  if (row.finished) return 'Home';
  if (row.left) return 'Left';
  if (row.gap === null || row.gap === undefined) return '';
  if (row.out) return 'Down';
  return leads ? 'Leader' : `+${row.gap < 100 ? row.gap.toFixed(1) : Math.round(row.gap)}`;
}

// A short list shows `size` rows with you in it.
export const firstShown = (count, mine, size) => clamp(mine - Math.floor(size / 2), 0, Math.max(0, count - size));

// Rivals close by read clearly. Far ones fade but never vanish, and one right in your face lets you see past.
export function plateFade(distance) {
  if (distance < 12) return 0.35 + 0.65 * clamp((distance - 3) / 9, 0, 1);
  return 1 - 0.65 * clamp((distance - 70) / 230, 0, 1);
}

// The box an arrow key goes to: the nearest one that way, with a strong liking for the same row or column.
const AXES = { left: ['left', 'right', 'top', 'bottom', -1], right: ['left', 'right', 'top', 'bottom', 1], up: ['top', 'bottom', 'left', 'right', -1], down: ['top', 'bottom', 'left', 'right', 1] };
export function boxToward(boxes, from, way) {
  const [near, far, start, end, sign] = AXES[way], here = boxes[from], mid = (b, p, q) => (b[p] + b[q]) / 2;
  let best = -1, least = Infinity;
  boxes.forEach((box, i) => {
    const ahead = (mid(box, near, far) - mid(here, near, far)) * sign;
    const gap = sign > 0 ? box[near] - here[far] : here[near] - box[far];
    if (i === from || ahead < 2 || gap < -Math.min(box[far] - box[near], here[far] - here[near]) / 2) return;
    const aside = Math.max(0, box[start] - here[end], here[start] - box[end]);
    const cost = Math.max(0, gap) + aside * 3 + Math.abs(mid(box, start, end) - mid(here, start, end)) * 0.1;
    if (cost < least) { least = cost; best = i; }
  });
  return best;
}

// What the lobby waits for, and the one button that helps. In a custom lobby the host starts, so nobody else has to
// wonder who does. `act` is what the button reports.
export function lobbyNext(room, me) {
  const people = room.players.filter((p) => !p.bot && p.online), mine = people.find((p) => p.id === me);
  const leads = !room.open && room.host === me, late = people.filter((p) => p.id !== me && !p.ready);
  const button = leads ? { act: 'start', label: 'Start race', on: false } : { act: 'ready', label: mine?.ready ? 'Ready' : 'Ready up', on: Boolean(mine?.ready) };
  const text = () => {
    if (room.endsAt !== null) return 'Race starts in';
    if (leads && people.length < 2) return room.bots === 'off' ? 'Invite friends, or start alone' : 'Invite friends, or start against bots';
    if (leads) return late.length > 1 ? `Waiting for ${late.length} players` : late.length ? `Waiting for ${late[0].name}` : 'Everyone is ready';
    if (!mine?.ready) return 'Vote, then ready up';
    return `${room.players.find((p) => p.id === room.host)?.name ?? 'The host'} starts the race`;
  };
  return { ...button, text: text() };
}

// Which lines of the chat are new here. Every room and every party numbers its own from 1, and after a reconnect some come again.
export class Lines {
  #last = 0;
  reset() { this.#last = 0; }
  // `old` lines were said earlier. In a chat that is still empty they are what was said before you came, so nobody has to be told.
  take(lines, old = false) {
    const quiet = !this.#last && (old || lines.length > 1), fresh = lines.filter((line) => line.n > this.#last);
    this.#last = Math.max(this.#last, ...lines.map((line) => line.n));
    return { fresh, quiet };
  }
}

// Everyone in the order the list shows them, people before bots. `calls` says whether a friend could still come: a bot gives up
// its seat for one. The button that asks them stands on the first free seat, so `free` are the open ones that are left beside it.
export function seating({ players }) {
  const people = players.filter((p) => !p.bot), calls = people.length < SEATS;
  return { rows: [...people, ...players.filter((p) => p.bot)], people: people.length, calls, free: Math.max(0, SEATS - players.length - calls) };
}
