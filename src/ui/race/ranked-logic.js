// What the screens of Ranked say and in which order, as plain functions, so node can test them.
import { FIELD, SQUAD } from '../../net/ranked.js';
import { plural } from './logic.js';

// 0:05, 1:20.
export const waitedText = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// Under the clock of a search. The server widens it as time goes by.
export const searchLine = ({ found, reach }) => `${found} of ${FIELD} pilots, ${reach === null ? 'any rating' : `within ${reach} points`}`;

// Who hangs where: the leader in the middle, the next one to come on the left, then the right. Null is a free place.
export function squadOrder(members, leader) {
  const others = members.filter((m) => m.id !== leader), lead = members.find((m) => m.id === leader);
  return [others[0] ?? null, lead, others[1] ?? null].slice(0, SQUAD);
}

// The one button of the lobby and the line beside it. `act` is what a press asks for: 'ready', 'stop', or null when it can do nothing.
export function squadNext({ party, me, now = 0 }) {
  if (!party) return { act: null, on: false, label: 'Find match', text: 'Entering Ranked' };
  const mine = party.members.find((m) => m.id === me), { queue, members } = party, away = members.find((m) => !m.online);
  if (mine?.rest > now) return { act: null, on: false, label: 'Find match', text: `You left a race. You can search again in ${waitedText(mine.rest - now + 999)}` };
  if (queue) return { act: 'stop', on: true, label: 'In queue', text: away ? `The search waits for ${away.name} to come back` : 'AI racers take the seats that stay free' };
  const racing = members.filter((m) => m.id !== me && m.racing), late = members.filter((m) => m.id !== me && !m.ready && !m.racing);
  const text = racing.length ? `${racing[0].name} is still racing` : away ? `${away.name} has lost the connection` : late.length > 1 ? `Waiting for ${plural(late.length, 'pilot')}` : late.length ? `Waiting for ${late[0].name}` : '';
  if (mine?.ready) return { act: 'stop', on: true, label: 'Ready', text };
  if (members.length === 1) return { act: 'ready', on: false, label: 'Find match', text: party.mode === 'team' ? 'Invite up to two friends, or search alone' : '' };
  return { act: 'ready', on: false, label: party.leader === me ? 'Find match' : 'Ready up', text: text || 'Everybody is waiting for you' };
}

// Who can come into the party, and what says so: `call` stands on the buttons that invite, `door` and `line` beside the switch.
// The leader can invite into a closed party as well, because an invitation opens it for whoever has one.
export function partyDoor(party, me) {
  const { open = true, leader = null, members = [] } = party ?? {}, leads = leader === me, full = members.length >= SQUAD, shut = !open && !leads;
  return {
    may: Boolean(party) && !full && !shut, full, shut,
    call: full ? 'Party full' : shut ? 'Party closed' : 'Invite friends',
    door: open ? 'Open party' : 'Closed party',
    line: open ? 'Anyone with the code can join' : leads ? 'Only friends you invite can join' : 'Only the leader can invite',
  };
}

// What stands on the gate. `act` is 'google' for the sign-in button, 'retry' or null.
export function gatePitch({ state, why, code = null, error = null }) {
  if (state === 'none') return { line: 'This server has no accounts, so there is no Ranked here.', act: null };
  if (error) return { line: error, act: 'retry' };
  if (state === 'asking' || state === 'in') return { line: 'One moment.', act: null };
  if (state === 'lost') return { line: 'No connection. Ranked needs one, and an account.', act: 'retry' };
  if (why === 'google') return { line: 'Signing in did not work. You can try again.', act: 'google' };
  if (code) return { line: `You are invited to party ${code}. A rating has to belong to somebody, so sign in first.`, act: 'google' };
  return { line: 'A rating has to belong to somebody, so Ranked is flown with an account. Sign in once, and yours follows you to every device.', act: 'google' };
}
