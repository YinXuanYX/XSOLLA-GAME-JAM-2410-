// What the account screens say for each way things can stand. Plain functions, so node can test them.
// `state`, `why` and `id` are those of src/game/account.js.
import { formatScore } from './format.js';
import { ordinal } from './race/logic.js';

export const placeText = ({ place, of }) => `${place}${ordinal(place)} of ${of}`;

const FAILED = 'Signing in did not work. You can try again.';

// Beside the buttons of the account, on the Profile screen.
export function accountLine({ state, why, id }) {
  if (state === 'none') return 'This server has no accounts. Everything stays in this browser.';
  if (id !== null) {
    return {
      asking: 'Signed in with Google. Fetching your things.',
      lost: 'No connection. What you change stays here and is saved later.',
    }[state] ?? 'Signed in with Google. All of this is saved to your account.';
  }
  return {
    asking: 'One moment.',
    lost: 'No connection. You can play now and sign in later.',
  }[state] ?? { google: FAILED, ended: 'You were signed out. Sign in to get your things back.' }[why]
    ?? 'Keep your name, look and times on every device, and fly for the leaderboards.';
}

// To a guest, over the sign-in button of a leaderboard. `best` is a run that would go up.
export function boardPitch({ why }, course, best = null) {
  if (why === 'google') return FAILED;
  const others = course.endless ? 'See how far others get on this map' : 'See how fast others fly this map';
  return `${others}, and put your ${best === null ? `own ${course.endless ? 'run' : 'time'}` : formatScore(course, best)} up.`;
}

// Under a finished run. `answer` is what the server said to it: undefined while it has not, null when there is no place to tell.
// `place` is where the player's best run stands now, `better` whether this run is the best. Null where there are no leaderboards.
export function runLine({ state, id }, { answer, place = null, better }) {
  if (state === 'none') return null;
  if (state === 'out') return `Sign in to put ${better ? 'this' : 'your best'} run on the leaderboard`;
  if (state === 'lost') return better && id !== null ? 'No connection. This run goes up later' : 'No connection to the leaderboard';
  if (answer?.refused) return 'This run did not pass the leaderboard check';
  if (answer === undefined || state === 'asking') return 'Fetching your place';
  const now = place ?? (answer?.place ? answer : null);
  if (now) return `${(answer?.better ?? better) ? '' : 'Still '}${placeText(now)} on the leaderboard`;
  return better ? 'This run is on its way to the leaderboard' : 'You are not on the leaderboard yet';
}
