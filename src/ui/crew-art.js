import { face } from './face.js';
import { escapeHtml } from './format.js';
import { tick } from './race/art.js';

// The signs and buttons of friends, as markup. Thick lines with hard ends, like the tick of the race screens, so that they hold
// at the height of a word.
const sign = (name, art) => `<svg class="mark mark-${name}" viewBox="0 0 24 24" aria-hidden="true">${art}</svg>`;

export const plus = () => sign('plus', '<path d="M12 2.5V21.5M2.5 12H21.5"/>');
export const go = () => sign('go', '<path d="M1 12H19M11.5 3.5L20 12 11.5 20.5"/>');
export const fold = () => sign('fold', '<path d="M3 7.5L12 16.5 21 7.5"/>');
export const lens = () => sign('lens', '<circle cx="10" cy="10" r="7"/><path d="M15 15L22 22"/>');
export const lock = () => sign('lock', '<path d="M4 10.5H20V21.5H4zM7.5 10.5V7a4.5 4.5 0 0 1 9 0V10.5"/>');
export const door = () => sign('door', '<path d="M13 3H21V21H13M2 12H13.5M9 6.5L14.5 12 9 17.5"/>');
export const pages = () => sign('pages', '<path d="M8.5 8.5H21.5V21.5H8.5zM15.5 4.5V2.5H2.5V15.5H4.5"/>');
const chain = () => sign('chain', '<path d="M10 5.5L12.5 3A5.6 5.6 0 0 1 20.8 11.2L18.5 13.5M14 18.5L11.5 21A5.6 5.6 0 0 1 3.2 12.8L5.5 10.5M8.5 15.5L15.5 8.5"/>');

// Of a button that copies something: the sign of what it copies, and the tick that takes its place for a moment.
export const copies = (what = 'code') => `${what === 'link' ? chain() : pages()}${tick()}`;

// The two lines of the hooks, crossed. It stands wherever a place is free for a friend.
export const hookPlus = () => '<svg class="hook-plus" viewBox="0 0 64 64" aria-hidden="true"><path class="plus-red" d="M8 32H56"/><path class="plus-blue" d="M32 8V56"/><circle class="plus-red" cx="8" cy="32" r="4"/><circle class="plus-red" cx="56" cy="32" r="4"/><circle class="plus-blue" cx="32" cy="8" r="4"/><circle class="plus-blue" cx="32" cy="56" r="4"/></svg>';

/**
 * A pilot's helmet in the ring that says where they are, see the top of friends.css. `at` is the state of their place, or null for
 * somebody of whom we do not know it. Its sign has a shape for every place, so the colour is never the only one.
 */
export const portrait = (who, at = null) => `<i class="helm ring">${face(who)}${at ? `<i class="ring-at is-${at}"></i>` : ''}</i>`;

// How many friends are online. Nobody has to read that there are none.
export const onlineHtml = '<b class="crew-online" hidden><b></b><i>online</i></b>';

// The way to whoever could come along, the same in a lobby and in a party. Its dark end says how many are online right now.
export const callHtml = (name = '') => `<button class="deed is-call call-friends${name}" data-act="friends" data-tab="list">${plus()}${lock()}<span>Invite<i> friends</i></span>${onlineHtml}</button>`;
export function paintOnline(node, online) {
  node.hidden = !online;
  node.firstElementChild.textContent = online;
}

// How many seats are taken, as a row of small plates.
export const pips = (count, max) => `<i class="pips" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<i${i < count ? ' class="on"' : ''}></i>`).join('')}</i>`;

// What a button looks like by what it does. To call somebody over is the same green everywhere, to go somewhere has the colour of
// the place, and whatever says no is quiet.
const LOOKS = {
  'friend-invite': ['call', plus], 'friend-add': ['call', plus], 'friend-accept': ['call', tick], 'friend-join': ['join', go], 'friend-yes': ['join', go],
  'friend-tab': ['call', plus], 'friend-decline': ['no'], 'friend-no': ['no'], 'friend-remove': ['no'], 'knock-no': ['no'],
};

/**
 * The button of a friend, a request or a card. One that is `off` has become a word about how it stands, with a tick when it is `done`.
 * It stays where it is, so that the keys do not lose their place. `second` steps back behind the one beside it. `more` stands in
 * front of the words in place of the sign, and `look` is for a button that changes with what it is about.
 */
export function deedHtml({ act, label, done = false, off = false, second = false, look = null }, id = '', more = null) {
  const [kind, art] = LOOKS[act] ?? ['call'], is = off ? 'said' : look ?? kind;
  return `<button class="deed is-${is}${second ? ' is-second' : ''}${done ? ' is-done' : ''}" data-act="${act}"${id === '' ? '' : ` data-id="${escapeHtml(id)}"`}${off ? ' aria-disabled="true"' : ''}>${more ?? (off ? '' : art?.() ?? '')}<span>${label}</span>${done ? tick() : ''}</button>`;
}
