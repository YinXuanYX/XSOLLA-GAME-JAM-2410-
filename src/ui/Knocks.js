import { INVITE } from '../net/friends.js';
import { keycap } from './art.js';
import { deedHtml, portrait } from './crew-art.js';
import { clockText, newsText } from './friends-logic.js';
import { colourOf } from './race/art.js';
import { crestIcon } from './ranked-art.js';

const STAYS = { invite: INVITE.shown, asked: 12000, friend: 6000, answer: 6000, done: 4500, no: 5500 };   // ms that a card stays
const PASSING = 5000;     // the same for a line while somebody flies
const MOST = 3;           // cards at once. What there is no room for waits in the list of friends
const STEP = 100;         // ms between two looks at the time they have left

const letterOf = ({ key = '', code = '' }) => (/^[a-z]$/i.test(key) ? key.toLowerCase() : /^Key[A-Z]$/.test(code) && key.length === 1 && key > '\u007f' ? code[3].toLowerCase() : '');

// What friends want right now, in the corner above every screen: an invitation with its two answers, and small news. It never
// takes the focus. While somebody flies it is a line without buttons, and the invitation has its card on the next screen that
// can do with one. What nobody answers waits in the list of friends.
export class Knocks {
  #cards = [];           // the newest first: { node, news, left, whole, asks }
  #dealt = new Set();    // the invitations that have had their time on a card
  #flying = false;
  #timer = 0;
  #title = null;

  // host: as for FriendList, sound(name), and listed(): whether what waits for an answer is on the screen already, in the list.
  constructor(host) {
    this.host = host;
    this.el = document.createElement('section');
    this.el.className = 'knocks';
    this.el.setAttribute('aria-label', 'News from friends');
    this.el.setAttribute('aria-live', 'polite');
    document.addEventListener('visibilitychange', () => this.#call(null));
  }

  join({ friends }) {
    this.friends = friends;
    friends.listen((what, news) => {
      if (what === 'news') this.#hear(news);
      if (what === 'invites' || what === 'lists') this.#sweep();
    });
  }

  // Whether the screen is one that somebody flies on, or is about to.
  at(flying) {
    if (flying === this.#flying) return;
    this.#flying = flying;
    // An invitation that was cut short comes back.
    for (const card of [...this.#cards]) {
      if (flying && card.news.kind === 'invite') this.#dealt.delete(card.news.invite.id);
      this.#away(card, true);
    }
    if (flying) return;
    for (const invite of [...this.friends?.invites ?? []].reverse()) if (!this.#dealt.has(invite.id)) this.#deal({ kind: 'invite', invite });
  }

  // A word from somewhere else that has no place of its own, such as why somebody could not be added on a leaderboard.
  note(text) { this.#deal({ kind: 'no', text }); }

  // Y and N answer the card on top.
  key(e) {
    const letter = letterOf(e), card = this.#cards.find((c) => c.asks);
    if (!card || e.repeat || (letter !== 'y' && letter !== 'n')) return false;
    this.#answer(card, letter === 'y');
    return true;
  }

  act(act, node) {
    const card = this.#cards.find((c) => c.node.contains(node));
    if (card) this.#answer(card, act === 'knock-yes');
  }

  // ---- inside ----

  #hear(news) {
    const { kind } = news;
    this.#deal(news);
    if (kind === 'invite' && !this.#flying) this.host.sound('invited');
    else if (kind !== 'no' && kind !== 'done') this.host.sound('news');
    if (kind === 'invite') this.#call(`${news.invite.from.name} invited you`);
  }

  #deal(news) {
    const { kind, invite } = news, who = invite?.from ?? news.who ?? null, passing = this.#flying, asks = !passing && (kind === 'invite' || kind === 'asked'), { tag, name, line, more, bad } = newsText(news, { flying: passing, keys: !this.host.touch });
    if (kind === 'invite' && !passing) this.#dealt.add(invite.id);
    if (asks && this.host.listed()) return;
    const node = document.createElement('article'), whole = passing ? PASSING : STAYS[kind];
    node.className = `knock is-${kind}${invite ? ` is-${invite.kind}` : ''}${passing ? ' is-passing' : ''}${asks ? ' is-asking' : ''}${bad ? ' is-bad' : ''}`;
    if (who) node.style.setProperty('--c', colourOf(who.color));
    // The answer has the colour of what it leads to, as in the list: a lobby, a party, or a new friend.
    const [yes, no, look] = kind === 'invite' ? ['Join', 'Decline', 'join'] : ['Accept', 'Ignore', 'call'], at = kind === 'invite' ? { room: 'lobby', party: 'party' }[invite.kind] : null;
    node.innerHTML = `${asks ? `<p class="knock-tag"><span>${tag}</span></p><i class="knock-clock" aria-hidden="true"></i>` : ''}${who?.look !== undefined ? portrait(who, at) : ''}<p class="knock-text">${name ? '<b></b> ' : ''}<span></span>${more ? ' <small></small>' : ''}</p>${kind === 'invite' && !passing ? crestIcon(who.rank, { placed: 0 }) : ''}
      ${asks ? `<div class="knock-do">${deedHtml({ act: 'knock-yes', label: yes, look }, '', keycap('Y'))}${deedHtml({ act: 'knock-no', label: no }, '', keycap('N'))}</div><i class="knock-left"><i></i></i>` : ''}`;
    // Names come from other players, so they are only ever set as text.
    if (name) node.querySelector('b').textContent = name;
    node.querySelector('.knock-text span').textContent = line;
    if (more) node.querySelector('.knock-text small').textContent = more;
    const card = { node, news, left: whole, whole, asks };
    this.#cards.unshift(card);
    if (asks) this.#clock(card);
    this.el.prepend(node);
    for (const old of this.#cards.slice(passing ? 1 : MOST)) this.#away(old);
    this.#timer ||= setInterval(() => this.#step(), STEP);
  }

  // Time stands still for a card while somebody points at it, and for all of them while nobody can see them.
  #step() {
    if (document.hidden) return;
    const listed = this.host.listed();
    for (const card of [...this.#cards]) {
      if (card.asks && listed) card.left = 0;
      else if (!card.asks || !card.node.matches(':hover, :focus-within')) card.left -= STEP;
      if (card.left <= 0) this.#away(card);
      else if (card.asks) this.#clock(card);
    }
  }

  #clock({ node, left, whole }) {
    node.querySelector('.knock-left i').style.transform = `scaleX(${(left / whole).toFixed(3)})`;
    node.querySelector('.knock-clock').textContent = clockText(left);
  }

  // Cards about something that has been settled since, here or in another tab. The rest keep up with how many are there.
  #sweep() {
    const { friends } = this;
    for (const card of [...this.#cards]) {
      const { news: { kind, invite, who }, node } = card;
      if (kind === 'invite') {
        const now = friends.invites.find((i) => i.id === invite.id);
        if (!now) this.#away(card);
        else if (card.asks) node.querySelector('.knock-text span').textContent = newsText({ kind, invite: now }).line;
      }
      // The lists come a moment after the news of a request.
      if (kind === 'asked' && ['friend', null].includes(friends.relation(who.id)) && card.listed) this.#away(card);
      card.listed ||= kind === 'asked' && friends.relation(who.id) === 'incoming';
    }
    for (const id of this.#dealt) if (!friends.invites.some((i) => i.id === id)) this.#dealt.delete(id);
  }

  async #answer(card, yes) {
    const { friends, host } = this, { kind, invite, who } = card.news;
    this.#away(card);
    if (kind === 'invite') {
      if (!friends.answer(invite.id, yes) || !yes) return;
      host.close();
      host.race('visit', { kind: invite.kind, code: invite.code });
    } else if (yes) {
      const { no, text } = await friends.accept(who.id);
      this.#deal(no ? { kind: 'no', text } : { kind: 'done', name: who.name, done: 'friends' });
    }
  }

  // When a card goes, its invitation or request waits on in the list.
  #away(card, now = false) {
    if (!this.#cards.includes(card)) return;
    this.#cards = this.#cards.filter((c) => c !== card);
    if (now) card.node.remove();
    else {
      card.node.classList.add('is-gone');
      card.node.inert = true;
      setTimeout(() => card.node.remove(), 260);
    }
    if (this.#cards.length) return;
    clearInterval(this.#timer);
    this.#timer = 0;
  }

  // Somebody in another tab reads it there: the name of this one says who calls, until they look.
  #call(words) {
    if (words && document.hidden) {
      this.#title ??= document.title;
      document.title = `${words} \u00b7 ${this.#title}`;
    } else if (!document.hidden && this.#title !== null) {
      document.title = this.#title;
      this.#title = null;
    }
  }
}
