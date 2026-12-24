// What the ranked leaderboard, the races of a pilot and the guide say, as plain functions, so node can test them. Every number
// comes from src/net/ranked.js, so the words cannot disagree with the rules.
import { COOLDOWN, LEAVER, PLACEMENTS, QUEUE, SQUAD, TIERS, aiWorth, climb, floorOf, rankName } from '../net/ranked.js';
import { formatTime } from './format.js';
import { ordinal, plural } from './race/logic.js';

const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

export const modeName = (mode) => (mode === 'team' ? `Team ${SQUAD}v${SQUAD}` : 'Solo');

// ---- the leaderboard ----

export const recordText = ({ games, wins }) => `${plural(games, 'race')}, ${wins ? plural(wins, 'win') : 'no wins'}`;

export const placingText = ({ placed }) => `${plural(PLACEMENTS - placed, 'placement race')} to go`;

// To somebody who has no account here, over the sign-in button.
export const ladderPitch = ({ why }) => (why === 'google' ? 'Signing in did not work. You can try again.' : 'Sign in to see who leads, and to fly for a rank of your own.');

// ---- your races ----

const dayOf = (at) => new Date(at).setHours(0, 0, 0, 0);

// When a race was flown, the way people say it. The server forgets a race within the year, so a date can do without one.
export function agoText(at, now) {
  const past = now - at, days = Math.round((dayOf(now) - dayOf(at)) / DAY);
  if (past < MINUTE) return 'just now';
  if (past < HOUR) return `${Math.floor(past / MINUTE)} min ago`;
  if (days < 1 || past < 6 * HOUR) return `${plural(Math.floor(past / HOUR), 'hour')} ago`;
  return days === 1 ? 'yesterday' : `${new Date(at).getDate()} ${new Date(at).toLocaleString('en-US', { month: 'short' })}`;
}

export const signed = (n) => (n === 0 ? '0' : `${n < 0 ? '\u2212' : '+'}${Math.abs(n)}`);
export const toneOf = (n) => (n > 0 ? 'ahead' : n < 0 ? 'behind' : 'even');

// Which side won. Level sides are told apart by the racer furthest in front, as in teamWinner.
export const winnerOf = ({ score: [solar, lunar], field }) => (solar === lunar ? field[0].team : solar > lunar ? 0 : 1);

// How a race ended for the pilot, in a word.
export function endText(flight) {
  if (flight.left) return 'You left';
  if (flight.mode === 'team') return winnerOf(flight) === flight.team ? 'Won' : 'Lost';
  return `${flight.place}${ordinal(flight.place)}`;
}
export const homeText = ({ time, left }) => (left ? '' : time === null ? 'Not home' : formatTime(time));

export const racerName = ({ name }) => name ?? 'Someone who left Soar';

// How many of all their races the list has, and what it says while it has none. `games` counts both modes.
export const countText = (shown, games) => (games > shown && shown ? `Last ${shown} of ${games}` : shown ? plural(shown, 'race') : '');
export const noRaces = (games) => (games ? 'It has been a while. Your next ranked race shows up here.' : 'You have not flown a ranked race yet. Your first one shows up here.');

// ---- the guide ----

export const DIVISION = floorOf(2) - floorOf(1);

// The climb from the top down: every tier with the rating where it begins, and the pilot between the two they are between.
// Without a rank they still stand at the foot of it, with an empty crest of middling size.
export function rungs(rating) {
  const tiers = TIERS.map((name, tier) => ({ name, tier, rank: tier * 3, from: floorOf(tier * 3) })).reverse();
  if (!rating) return tiers;
  const { rank, elo, placed } = rating, at = rank === null ? tiers.length : tiers.findIndex(({ from }) => elo >= from);
  return [...tiers.slice(0, at), { mine: true, name: rankName(rank), tier: tiers[at]?.tier ?? 3, rank, from: rank === null ? null : elo, placed, next: nextText(rating) }, ...tiers.slice(at)];
}

// How far it is to the next rank.
export function nextText(rating) {
  if (rating.rank === null) return placingText(rating);
  if (rating.held) return 'Held by your shield';
  const { left } = climb(rating);
  return left === null ? 'As high as it goes' : `${plural(left, 'point')} to ${rankName(rating.rank + 1)}`;
}

// Where beating an AI racer begins to count less, and where it counts for nothing.
const worth = TIERS.map((name, tier) => ({ name, worth: aiWorth(floorOf(tier * 3), true) }));
const LESS = worth.findLast((t) => t.worth === 1).name, NOTHING = worth.find((t) => t.worth === 0).name;
const waits = COOLDOWN.map((seconds) => seconds / 60);

export const GUIDE = {
  rank: `Every race moves your rating. Your rating sets your rank, with a new division every ${DIVISION} points.`,
  solo: 'You gain for every pilot you beat and lose for every one who beats you. Strong ones are worth more.',
  team: 'Every place earns points for your side. The side with more of them wins, and everybody on it climbs.',
  same: 'Nobody picks the map, relics hold the same for everyone, and falling behind brings no tailwind.',
  touch: 'Aim assist never goes above the normal setting.',
  ai: `They fill free seats after ${QUEUE.fill} seconds. Beating one counts less from ${LESS} on, nothing from ${NOTHING} on.`,
  shield: 'The first race that ends below your rank does not take it. The next one that costs you points does.',
  leaving: `You come last, lose ${LEAVER} more points, and the shield does not help. Then you wait before the next race: ${plural(waits[0], 'minute').replace(' ', '\u00a0')}, then ${waits.slice(1).join(', then ')}.`,
};
