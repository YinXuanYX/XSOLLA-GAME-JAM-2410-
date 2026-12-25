import { formatDelta, formatTime, medalName } from './format.js';

const LEAST = 0.6;      // seconds the chart is high at least, or a few hundredths would look like a lot
const WORTH = 0.1;      // seconds from which a part is worth a word
const TIMES = ['', ' with a fall', ' with two falls', ' with three falls'];

const place = (i, { parts }) => (i === parts.length - 1 ? 'the finish' : `gate ${i + 1}`);
const fell = (falls) => TIMES[falls] ?? ` with ${falls} falls`;
// Rounded first, or next to nothing could read as minus zero.
const tone = (seconds) => { const said = Math.round(seconds * 100) / 100 || 0; return `<b class="${said <= 0 ? 'ahead' : 'behind'}">${formatDelta(said)}</b>`; };
const most = (parts, value) => parts.reduce((top, part, i) => (value(part) > value(parts[top]) ? i : top), 0);

// The one thing to take along from a run: where the most time went, or where it was won when there is nothing to regret.
// `review` comes from src/game/pace.js.
export function headline(review) {
  const { parts, against } = review, worst = most(parts, (p) => p.lost), best = most(parts, (p) => -p.lost);
  if (parts[worst].lost >= WORTH) return `Most time lost before ${place(worst, review)}: ${tone(parts[worst].lost)}${fell(parts[worst].falls)}`;
  if (-parts[best].lost >= WORTH) return `Most time won before ${place(best, review)}: ${tone(parts[best].lost)}`;
  return `Level with ${against === 'best' ? 'your best run' : `${medalName(against)} pace`} all the way`;
}

// The same for the one part under the mouse or the finger.
export function partText(review, i) {
  const { time, lost, falls } = review.parts[i], where = place(i, review);
  return `${where[0].toUpperCase()}${where.slice(1)} at ${formatTime(time)}. This part ${tone(lost)}${fell(falls)}`;
}

// The chart: where its line lies from the top, and how high each bar is, both from 0 to 1. `worst` is the bar to look at, -1 for none.
export function chartOf({ parts }) {
  const won = Math.max(0, ...parts.map((p) => -p.lost)), lost = Math.max(0, ...parts.map((p) => p.lost)), high = Math.max(LEAST, won + lost);
  return { zero: (won + (high - won - lost) / 2) / high, worst: lost >= WORTH ? most(parts, (p) => p.lost) : -1, bars: parts.map((p) => Math.abs(p.lost) / high) };
}
