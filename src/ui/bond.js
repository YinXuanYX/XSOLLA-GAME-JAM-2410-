import { escapeHtml } from './format.js';

const ADD = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.6 20.5L3.8 14.6H12.2L14.4 20.5M19.2 4.6V13.4M14.8 9H23.6"/><path d="M8 3.4L11.8 5.5V9L8 11.4 4.2 9V5.5z"/></svg>';
const SURE = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.6 20.5L3.8 14.6H12.2L14.4 20.5M15 8.6L18.2 11.8 23.4 5.2"/><path d="M8 3.4L11.8 5.5V9L8 11.4 4.2 9V5.5z"/></svg>';
const SAY = { new: 'Add {} as a friend', incoming: 'Accept the friend request from {}', outgoing: 'Your friend request to {} is pending', friend: '{} is your friend' };
const WORDS = { new: 'Add friend', incoming: 'Accept', outgoing: 'Pending', friend: 'Friends' };

/**
 * What somebody next to us is to us, as a mark beside their name: a button that asks them to be friends, or a sign that they
 * have been asked or are one already. Empty for bots, for guests and for ourselves.
 * bond: null, 'new', 'incoming', 'outgoing' or 'friend'. id: what the button carries. act: what it does. `words` adds a word to it.
 */
export function bondHtml(bond, { id, name, act = 'befriend', words = false }) {
  if (!Object.hasOwn(SAY, bond ?? '')) return '';
  const label = escapeHtml(SAY[bond].replace('{}', () => name)), asks = bond === 'new' || bond === 'incoming';
  const inside = `${asks ? ADD : SURE}${words ? `<span>${WORDS[bond]}</span>` : ''}`;
  return asks ? `<button class="bond is-${bond}" data-act="${act}" data-id="${escapeHtml(id)}" aria-label="${label}">${inside}</button>` : `<i class="bond is-${bond}" role="img" aria-label="${label}">${inside}</i>`;
}

/** Puts that mark into `holder`, and only when it is another one. */
export function markBond(holder, bond, options) {
  const key = `${bond ?? ''} ${options.name}`;
  if (holder.dataset.bond === key) return;
  holder.dataset.bond = key;
  holder.innerHTML = bondHtml(bond, options);
}
