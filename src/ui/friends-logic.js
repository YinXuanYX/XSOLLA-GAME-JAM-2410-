// What the friends of a pilot say on the screen, as plain functions, so node can test them.
import { INVITE, MAX_FRIENDS, PLACES, SEARCH, TAG_LENGTH, cleanTag, isTag } from '../net/friends.js';
import { SQUAD } from '../net/ranked.js';
import { agoText } from './ladder-logic.js';

// ---- where somebody is ----

// `status` is { state, count, max, mode, seenAt }, as in docs/FRIENDS.md.
export function placeText(status, now) {
  const { state, count, max, mode, seenAt } = status, seats = `${count} of ${max}`;
  switch (state) {
    case 'party': return mode === 'team' || count > 1 ? `Ranked party, ${seats}` : 'In Ranked';
    case 'lobby': return `Custom lobby, ${seats}`;
    case 'racing': return max ? `In a race, ${seats}` : 'In a ranked race';
    case 'online': return 'Online';
    default: return seenAt ? `Here ${agoText(seenAt, now)}` : 'Offline';
  }
}

// Whoever can be flown with comes first, whoever was here last leads the rest.
export function sortFriends(friends, placeOf) {
  const rank = ({ id }) => PLACES.indexOf(placeOf(id).state), seen = (f) => placeOf(f.id).seenAt ?? f.seenAt ?? 0;
  const order = [...friends].sort((a, b) => rank(a) - rank(b) || (placeOf(a.id).state === 'offline' ? seen(b) - seen(a) : 0) || a.name.localeCompare(b.name, 'en'));
  const at = order.findIndex((f) => placeOf(f.id).state === 'offline');
  return at < 0 ? { here: order, away: [] } : { here: order.slice(0, at), away: order.slice(at) };
}

// ---- where we are ----

// `here` is the lobby or the party on the screen: { kind: 'room' | 'party', code, count, max, mode, open, leads }, or null.
// Whether somebody can be brought into it, and if not, why.
export function doorOf(here) {
  if (!here) return { open: true, line: 'An invitation opens a custom lobby for you both.' };
  if (here.count >= here.max) return { open: false, line: 'Every seat is taken.' };
  if (here.kind === 'party' && !here.open && !here.leads) return { open: false, line: 'The party is closed. Only its leader can invite.' };
  return { open: true, line: `${here.count} of ${here.max} are in. Invite who is missing.` };
}

export const hereName = ({ kind }) => (kind === 'party' ? 'Your party' : 'Your lobby');

const CALLS = { asking: 'Inviting', sent: 'Invited', coming: 'On the way', no: 'Not now' };

// The buttons of a friend, the most useful one last, where the thumb is: { act, label, done, off }. `beside` says that they are
// where we are.
export function buttonsOf(status, here, call, beside = false) {
  const { state, joinable } = status, list = [];
  if (state === 'offline') return list;
  if (here && beside) return [{ act: 'friend-invite', label: 'With you', done: true, off: true }];
  if (joinable) list.push({ act: 'friend-join', label: 'Join' });
  if (call) list.push({ act: 'friend-invite', label: CALLS[call.state], done: call.state === 'sent' || call.state === 'coming', off: true });
  // Somebody who can be joined needs no lobby of ours, unless there is one already.
  else if (here ? doorOf(here).open : !joinable) list.push({ act: 'friend-invite', label: 'Invite' });
  return list;
}

// ---- finding somebody ----

// What was typed into the one field for names and codes. Six letters of the alphabet of codes may be either, so they are
// looked up both ways, which the server does by itself.
export function wordsOf(raw) {
  const words = String(raw).trim(), tag = cleanTag(words.replace(/[\s-]/g, ''));
  return { words, enough: words.length >= SEARCH.least, tag: isTag(tag) && words.replace(/[\s-]/g, '').length === TAG_LENGTH ? tag : null };
}

export const foundText = ({ words, enough }, pilots) => (!enough ? '' : !pilots.length ? `Nobody here is called \u201c${words}\u201d.` : pilots.length >= SEARCH.most ? 'There are more. Type a little further.' : '');

// The one button of somebody who was found or stands next to us, by what they are to us.
export const BOND = {
  new: { act: 'friend-add', label: 'Add' },
  incoming: { act: 'friend-accept', label: 'Accept' },
  outgoing: { act: 'friend-add', label: 'Asked', done: true, off: true },
  friend: { act: 'friend-add', label: 'Friends', done: true, off: true },
  me: { act: 'friend-add', label: 'You', off: true },
};

// ---- invitations and other news ----

export function inviteLine({ kind, mode, count, max }) {
  const what = kind === 'room' ? 'Custom lobby' : mode === 'team' ? `Ranked team ${SQUAD}v${SQUAD}` : 'Ranked party';
  return `${what}, ${count} of ${max}`;
}

// How much of its time an invitation has left, from 1 to 0.
export const leftOf = ({ expiresAt }, now) => Math.min(1, Math.max(0, (expiresAt - now) / INVITE.ms));

// The words of a piece of news, see src/game/friends.js: whom it is about, what happened, `more` about it, and `bad` when it is
// nothing to be glad about.
export function newsText({ kind, who, invite, join, done, name, text }) {
  switch (kind) {
    case 'invite': return { name: invite.from.name, line: 'invites you.', more: inviteLine(invite) };
    case 'asked': return { name: who.name, line: 'would like to be friends' };
    case 'friend': return { name: who.name, line: 'is your friend now' };
    case 'answer': return join ? { name: who.name, line: 'is on the way' } : { name: who.name, line: 'cannot come right now' };
    case 'done': return done === 'friends' ? { name, line: 'is your friend now' } : { name: null, line: name ? `You have asked ${name} to be friends` : 'You have asked them to be friends' };
    default: return { name: null, line: text, bad: true };
  }
}

// What a guest reads in place of a list.
export function pitch({ state, why }) {
  if (state === 'none') return 'This server has no accounts, so there are no friends here. A link brings anybody into your lobby.';
  if (why === 'google') return 'Signing in did not work. You can try again.';
  return `Sign in to keep up to ${MAX_FRIENDS} friends, see who is flying, and bring them into your lobby with one press.`;
}
