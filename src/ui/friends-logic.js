// What the friends of a pilot say on the screen, as plain functions, so node can test them. The words are the ones players know
// from other games: online, in race, offline, invite, join, friend request.
import { INVITE, MAX_FRIENDS, PLACES, SEARCH, TAG_LENGTH, cleanTag, isTag } from '../net/friends.js';
import { SQUAD } from '../net/ranked.js';

const MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const TEAM = `${SQUAD}v${SQUAD}`;

export const FILTER_FROM = 8;     // friends from which on the list has a field to filter it by name

// ---- where somebody is ----

// How long ago something was, as short as a line in a list needs it. After a week the date says more.
export function sinceText(at, now) {
  const past = now - at, day = new Date(at);
  if (past < MINUTE) return 'just now';
  if (past < HOUR) return `${Math.floor(past / MINUTE)}m ago`;
  if (past < DAY) return `${Math.floor(past / HOUR)}h ago`;
  return past < 7 * DAY ? `${Math.floor(past / DAY)}d ago` : `${day.getDate()} ${day.toLocaleString('en-US', { month: 'short' })}`;
}

// `status` is { state, count, max, mode, open, seenAt }, as in docs/FRIENDS.md. A closed party says so, or nobody would know why
// it has a place and no button to join.
export function placeText(status, now) {
  const { state, count, max, mode, open, seenAt } = status, seats = `${count}/${max}`;
  switch (state) {
    case 'party': return mode !== 'team' && count < 2 ? 'Ranked solo' : `Ranked ${mode === 'team' ? TEAM : 'party'} \u00b7 ${seats}${open === false && count < max ? ' \u00b7 Closed' : ''}`;
    case 'lobby': return `Custom lobby \u00b7 ${seats}`;
    case 'racing': return max ? `In race \u00b7 ${seats}` : 'In race \u00b7 Ranked';
    case 'online': return 'Online';
    default: return seenAt ? `Offline \u00b7 ${sinceText(seenAt, now)}` : 'Offline';
  }
}

// Whoever can be flown with comes first, whoever was here last leads the rest.
export function sortFriends(friends, placeOf) {
  const rank = ({ id }) => PLACES.indexOf(placeOf(id).state), seen = (f) => placeOf(f.id).seenAt ?? f.seenAt ?? 0;
  const order = [...friends].sort((a, b) => rank(a) - rank(b) || (placeOf(a.id).state === 'offline' ? seen(b) - seen(a) : 0) || a.name.localeCompare(b.name, 'en'));
  const at = order.findIndex((f) => placeOf(f.id).state === 'offline');
  return at < 0 ? { here: order, away: [] } : { here: order.slice(0, at), away: order.slice(at) };
}

// Those with these letters in their name, whatever is capital or small.
export const named = (friends, words) => { const part = words.trim().toLowerCase(); return part ? friends.filter(({ name }) => name.toLowerCase().includes(part)) : friends; };

// ---- where we are ----

// `here` is the lobby or the party on the screen: { kind: 'room' | 'party', code, count, max, mode, open, leads }, or null.
// Whether somebody can be brought into it, what stands over that, and a line that says how it goes or why it does not.
// `online` and `friends` are how many there are. With nobody to invite the link is the way, and for a `guest` it always is.
export function doorOf(here, { online = 1, friends = 1, guest = false } = {}) {
  if (!here) return online ? { open: true, title: '', line: 'Invite a friend and a custom lobby opens for you both.' } : { open: true, title: 'Invite with a link', line: 'Open a custom lobby and send your friends the link. They need no account.' };
  const { count, max, mode, open, leads } = here, party = here.kind === 'party', title = party ? `Invite to Ranked ${TEAM} party` : 'Invite to custom lobby';
  if (count >= max) return { open: false, title: party ? 'Party full' : 'Lobby full', line: 'Every seat is taken.' };
  if (party && !open && !leads) return { open: false, title: 'Party closed', line: 'Only the leader can invite.' };
  if (guest) return { open: true, title, line: 'Send your friends the link. They need no account.' };
  if (!friends) return { open: true, title, line: 'No friends on your list yet. Send somebody the link, or add them first.' };
  if (!online) return { open: true, title, line: 'None of your friends are online. Send them the link instead.' };
  return { open: true, title, line: party && mode !== 'team' ? `You switch to Team ${TEAM} as soon as somebody joins.` : 'Not on your friends list? Send them the link.' };
}

export const seatsText = ({ kind, count, max }) => `${count}/${max} ${kind === 'party' ? 'in party' : 'seats'}`;

const CALLS = { asking: 'Inviting\u2026', sent: 'Invited', coming: 'Joining\u2026', no: 'Declined' };

// The buttons of a friend, the most useful one last, where the thumb is: { act, label, done, off, second }. One that is `off` is
// a word about how it stands, not a button any more. `beside` says that they are where we are.
export function buttonsOf(status, here, call, beside = false) {
  const { state, joinable } = status, list = [];
  if (state === 'offline') return list;
  if (here && beside) return [{ act: 'friend-invite', label: here.kind === 'party' ? 'In your party' : 'In your lobby', done: true, off: true }];
  // Somebody who can be joined needs no lobby of ours, unless there is one already. Then inviting them there comes first.
  const invites = here ? doorOf(here).open : !joinable;
  if (joinable) list.push({ act: 'friend-join', label: 'Join', ...((invites || call) && { second: true }) });
  if (call) list.push({ act: 'friend-invite', label: CALLS[call.state], done: call.state === 'sent', off: true });
  else if (invites) list.push({ act: 'friend-invite', label: 'Invite' });
  return list;
}

// ---- finding somebody ----

// What was typed into the one field for names and codes. Six letters of the alphabet of codes may be either, so they are
// looked up both ways, which the server does by itself.
export function wordsOf(raw) {
  const words = String(raw).trim(), tag = cleanTag(words.replace(/[\s-]/g, ''));
  return { words, enough: words.length >= SEARCH.least, tag: isTag(tag) && words.replace(/[\s-]/g, '').length === TAG_LENGTH ? tag : null };
}

// The search never finds oneself, so whoever tries it out with the code from the top of the page (`own`) is told that instead.
export const foundText = ({ words, enough, tag }, pilots, own = null) => (!enough ? '' : tag && tag === own ? 'That is your own code. Send it to a friend, or type theirs here.' : !pilots.length ? `No player found for \u201c${words}\u201d. Check the spelling, or ask for their friend code.` : pilots.length >= SEARCH.most ? 'There are more. Type a little further.' : '');

// The one button of somebody who was found or stands next to us, by what they are to us.
export const BOND = {
  new: { act: 'friend-add', label: 'Add friend' },
  incoming: { act: 'friend-accept', label: 'Accept' },
  outgoing: { act: 'friend-add', label: 'Pending', off: true },
  friend: { act: 'friend-add', label: 'Friends', done: true, off: true },
  me: { act: 'friend-add', label: 'You', off: true },
};

// What came of sending a request: `done` is the word of the server, `name` whom it was about, or null.
export const sentText = (done, name) => (done === 'friends' ? `You are friends${name ? ` with ${name}` : ''} now` : `Friend request sent${name ? ` to ${name}` : ''}`);

// ---- invitations and other news ----

export function inviteLine({ kind, mode, count, max }) {
  return `${kind === 'room' ? 'Custom lobby' : mode === 'team' ? `Ranked ${TEAM} party` : 'Ranked party'} \u00b7 ${count}/${max}`;
}

// How much of its time an invitation has left, from 1 to 0, and the same time in words.
export const leftOf = ({ expiresAt }, now) => Math.min(1, Math.max(0, (expiresAt - now) / INVITE.ms));
export function clockText(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// The words of a piece of news, see src/game/friends.js: what kind of thing it is, whom it is about, what happened, and `bad` when
// it is nothing to be glad about. In flight nobody can answer, so there `more` says where it waits: `keys` for whoever has some.
export function newsText({ kind, who, invite, join, done, name, text }, { flying = false, keys = true } = {}) {
  const more = flying ? { more: keys ? 'Press F after the race' : 'Saved in Friends' } : {};
  switch (kind) {
    case 'invite': return { tag: 'Game invite', name: invite.from.name, line: flying ? 'invited you' : inviteLine(invite), ...more };
    case 'asked': return { tag: 'Friend request', name: who.name, line: 'wants to be your friend', ...more };
    case 'friend': return { name: who.name, line: 'accepted your friend request' };
    case 'answer': return { name: who.name, line: join ? 'is joining you' : 'declined your invite' };
    case 'done': return done === 'friends' && name ? { name, line: 'is your friend now' } : { name: null, line: sentText(done, name) };
    default: return { name: null, line: text, bad: true };
  }
}

// What a guest reads in place of a list.
export function pitch({ state, why }) {
  if (state === 'none') return 'This server has no accounts, so there are no friends here. A link brings anybody into your lobby.';
  if (why === 'google') return 'Signing in did not work. You can try again.';
  return `Sign in to keep up to ${MAX_FRIENDS} friends, see who is online, and invite them to a race with one press.`;
}
