// The rules of friends, shared by the server and the game. It imports nothing.

export const MAX_FRIENDS = 30;
export const MAX_ASKED = 30;                 // requests somebody can have waiting for an answer
export const MAX_ASKING = 60;                // and how many can wait for theirs

// What friends type to find each other. Without vowels no word can come up, and nothing in it looks like something else.
export const TAG_LETTERS = '23456789BCDFGHJKMNPQRSTVWXZ';
export const TAG_LENGTH = 6;
export const cleanTag = (raw) => [...String(raw ?? '').toUpperCase()].filter((c) => TAG_LETTERS.includes(c)).join('').slice(0, TAG_LENGTH);
export const isTag = (tag) => tag.length === TAG_LENGTH;

export const SEARCH = { least: 2, most: 12 };   // letters to search by, and pilots in an answer

// How an invitation behaves: how long it can be taken up, how long until the same friend can be asked again, and how long after
// they said no, how many can wait for one person, and how long it stays in view before it moves to the list of friends.
export const INVITE = { ms: 5 * 60000, again: 20000, refused: 60000, most: 8, shown: 30000 };

// Where somebody is: 'offline', 'online' in the menus, 'lobby', 'party' or 'racing'. From most to least worth a look.
export const PLACES = ['party', 'lobby', 'online', 'racing', 'offline'];

// What the line for news of friends is hung up with, besides the codes of the web: do not call again, or not before something
// has changed.
export const CLOSED = { stranger: 4001, version: 4002, many: 4003 };

// Why something about a friend did not work, by the word the server has for it.
export const NO_FRIEND = {
  guest: 'Friends need an account. Sign in first.',
  self: 'That is your own friend code.',
  nobody: 'No player found. Check the friend code and try again.',
  already: 'You are already friends.',
  asked: 'You have already sent them a friend request.',
  full: `Your friends list is full. ${MAX_FRIENDS} friends is the most.`,
  theirs: 'Their friends list is full.',
  many: 'Too many of your requests are still waiting. Cancel one first.',
  busy: 'They have too many friend requests waiting.',
  often: 'Too many requests in a row. Wait a moment.',
  nothing: 'That is no longer there.',
  bad: `That is not a friend code. A code has ${TAG_LENGTH} letters and numbers.`,
  lost: 'No connection. Try again in a moment.',
};
