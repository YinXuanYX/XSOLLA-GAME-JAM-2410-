import { SEARCH, TAG_LENGTH } from '../net/friends.js';
import { levelAt, rankName } from '../net/ranked.js';
import { googleButton } from './art.js';
import { copyText } from './clipboard.js';
import { face } from './face.js';
import { escapeHtml } from './format.js';
import { BOND, buttonsOf, doorOf, foundText, hereName, inviteLine, leftOf, pitch, placeText, sortFriends, wordsOf } from './friends-logic.js';
import './friends.css';
import { Flag } from './race/Flag.js';
import { colourOf, tick } from './race/art.js';
import { crestIcon } from './ranked-art.js';
import { WAYS, isEnter, neighbour } from './steer.js';

const TABS = [['list', 'Friends'], ['asks', 'Requests'], ['add', 'Add']];
const REST = 260;         // ms without another letter before a name is looked up
const SURE_MS = 3000;     // for the second press that takes somebody off the list
const SAID_MS = 6000;     // that a line about what did not work stays

// The higher of the two ranks of a pilot, or null.
const best = ({ soloRank, teamRank }) => { const rank = Math.max(soloRank ?? -1, teamRank ?? -1); return rank < 0 ? null : rank; };
const day = (at) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** The small button of a friend or a request. One that is `off` stays where it is, so that the keys do not lose their place. `more` stands in front of the words. */
export const deedHtml = ({ act, label, done = false, off = false, quiet = false }, id, more = '') =>
  `<button class="deed${quiet ? ' is-quiet' : ''}${done ? ' is-done' : ''}" data-act="${act}" data-id="${escapeHtml(id)}"${off ? ' aria-disabled="true"' : ''}>${more}<span>${done ? tick() : ''}${label}</span></button>`;

// The list of friends, the requests, and the ways to add somebody. A sheet like the leaderboards, see UI. Everything on it comes
// from src/game/friends.js. Names are only ever set as text.
export class FriendList {
  #tab = 'list';
  #painted = null;
  #open = null;         // the friend whose row is unfolded
  #sure = null;         // the one that a second press takes off the list
  #busy = new Set();    // the ones a request is under way about
  #found = null;        // the last answer to a search: { words, enough, tag, pilots }
  #seeks = 0;
  #held = false;        // whether a finger or a button is down on the list
  #up = false;          // whether somebody is reading it. Nothing is drawn for nobody, least of all while they fly
  #ends = [];           // the bars of invitations, as [node, invite]
  #timers = {};

  // host: what UI does for every sheet, and here() for the lobby or the party on the screen, race(action, data) for RaceMode,
  // close(), note(text) for a word when the sheet is not open, and touch.
  constructor(host) {
    this.host = host;
    this.flag = new Flag();
    this.el = document.createElement('div');
    this.el.className = 'sheet crew';
    this.el.inert = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Friends');
    this.el.innerHTML = `<div class="crew-flag" aria-hidden="true"></div><div class="sheet-in"><h2>Friends</h2>
      <div class="ladder-head"><div class="tabs" role="tablist">${TABS.map(([id, name]) => `<button class="link" role="tab" data-act="friend-tab" data-tab="${id}"><span>${name}</span><i class="badge" hidden></i></button>`).join('')}</div><small role="status"></small></div>
      <div class="crew-here"><p><b></b><i class="crew-code"></i><small></small></p><button class="link"><span></span></button></div>
      <div class="crew-add"><p class="my-tag"><small>Your friend code</small><b></b></p><button class="link" data-act="friend-copy"><span>Copy code</span></button>
        <label class="field seek-mate"><span class="field-label">Name or friend code</span><input type="text" name="mate" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label></div>
      <p class="crew-says" role="alert"></p>
      <div class="board-list crew-list" tabindex="-1"></div>
      <button class="row row-done" data-act="close"><span class="row-label">Done</span><kbd data-on="mouse">Esc</kbd></button></div>`;
    const $ = (selector) => this.el.querySelector(selector);
    Object.assign(this, { $flag: $('.crew-flag'), $count: $('.ladder-head small'), $here: $('.crew-here'), $add: $('.crew-add'), $tag: $('.my-tag b'), $words: $('[name="mate"]'), $says: $('.crew-says'), $list: $('.crew-list') });
    this.$flag.append(this.flag.el);
    this.tabs = [...this.el.querySelectorAll('[role="tab"]')];
    this.$words.addEventListener('input', () => this.#seek());
    // A row that is drawn anew between pressing and letting go would swallow the press, so the list waits for the hand.
    this.$list.addEventListener('pointerdown', () => { this.#held = true; });
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { if (this.#held) setTimeout(() => { this.#held = false; this.#paint(); }); }, true);
  }

  join({ account, friends }) {
    Object.assign(this, { account, friends });
    account.listen((what) => { if (what === 'state') this.#paint(); });
    friends.listen((what) => { if (what !== 'news') this.#paint(); });
    this.#paint();
  }

  get on() { return this.el.classList.contains('on'); }
  // Whether everything that waits for an answer is in view.
  get listed() { return this.on && this.#tab === 'asks'; }
  get items() { return [...this.el.querySelectorAll('.sheet-in :is(button, input)')]; }
  // What is wanted most: the first friend who can be asked, or the field that finds one. On a phone the field brings the
  // keyboard up, so there it waits to be touched.
  get first() {
    if (this.#writes) return this.$words;
    return this.$list.querySelector('.deed:not(.is-quiet, [aria-disabled])') ?? this.$list.querySelector('button') ?? this.#mine;
  }
  get #mine() { return this.tabs.find((t) => t.dataset.tab === this.#tab); }
  get #writes() { return this.#tab === 'add' && this.account.id !== null && !this.host.touch; }

  // A visit begins where there is something to do: with answers that are waited for, with the friends, or with finding some.
  show(tab = null) {
    const { friends } = this;
    this.#open = null;
    this.#up = true;
    this.#say('');
    friends.look();
    this.#turn(tab ?? (friends.waiting ? 'asks' : friends.ready && !friends.friends.length ? 'add' : 'list'));
    // Invitations run out, and "2 min ago" gets old.
    clearInterval(this.#timers.clock);
    this.#timers.clock = setInterval(() => { if (this.on) this.#paint(); else this.#clear(); }, 1000);
  }

  // Another lobby or party is on the screen, or as many are in it as before no longer.
  moved() { if (this.on) this.#paint(); }

  // What the button with the link says, also for the moment after a press.
  link(text) { this.$here.querySelector('.link span').textContent = text; }

  act(act, node) {
    const { friends, host } = this, { id, tab } = node.dataset;
    if (node.getAttribute('aria-disabled')) return;
    switch (act) {
      case 'friend-tab':
        this.#turn(tab);
        if (this.#writes) host.focus(this.$words);
        return;
      case 'friend-open':
        this.#open = this.#open === id ? null : id;
        this.#sure = null;
        this.#paint();
        return this.$list.querySelector('.is-open')?.scrollIntoView({ block: 'nearest' });
      case 'friend-invite': return this.#invite(id);
      case 'friend-join': { const { state, code } = friends.placeOf(id); return this.#go({ kind: state === 'party' ? 'party' : 'room', code }); }
      case 'friend-yes': { const invite = friends.answer(id, true); return invite && this.#go(invite); }
      case 'friend-no': return friends.answer(id, false);
      case 'friend-accept': return this.#do(id, () => friends.accept(id));
      case 'friend-decline': return this.#do(id, () => friends.decline(id));
      case 'friend-add': return this.#do(id, () => friends.request({ playerId: id }));
      case 'friend-remove': return this.#remove(id);
      case 'friend-copy': return this.#copy();
      case 'friend-retry': return this.account.sync().then(() => friends.fetch());
    }
  }

  // The arrows go to whatever lies that way, and on the tabs from one to the next. In the field they only leave it up or down.
  key(e, current) {
    const way = WAYS[e.code], { tabs, $words, host } = this;
    if (e.target === $words) {
      if (e.code === 'Escape') { $words.blur(); host.focus(this.#mine); return true; }
      if (isEnter(e)) { this.#enter(); return true; }
      if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return false;
    }
    if (!way) return false;
    if (tabs.includes(current) && (way === 'left' || way === 'right')) {
      const next = tabs[tabs.indexOf(current) + (way === 'left' ? -1 : 1)];
      if (next) { this.#turn(next.dataset.tab); host.focus(next); }
      return true;
    }
    const next = neighbour(host.items(), current, way);
    if (next) {
      host.focus(next);
      next.scrollIntoView({ block: 'nearest' });
    }
    return true;
  }

  #clear() {
    clearInterval(this.#timers.clock);
    this.#up = false;
    this.#painted = null;
    this.#ends = [];
    this.$list.innerHTML = '';
    this.flag.clear();
  }

  // ---- what the buttons do ----

  // Into the lobby or the party on the screen. Where there is none, one is opened for both.
  #invite(id) {
    const { friends, host } = this, here = host.here();
    friends.calling(id);
    if (here) return host.race('invite', { to: id });
    host.close();
    host.race('host', { to: id });
  }

  #go({ kind, code }) {
    this.host.close();
    this.host.race('visit', { kind, code });
  }

  // Something that the server has to say yes to. It can be asked for on a leaderboard as well.
  async #do(id, run) {
    if (this.#busy.has(id)) return;
    this.#busy.add(id);
    this.#say('');
    this.#paint();
    const { no, text } = await run();
    this.#busy.delete(id);
    if (no) { if (this.on) this.#say(text); else this.host.note(text); }
    this.#paint();
  }

  // Takes two presses, like leaving a race.
  #remove(id) {
    clearTimeout(this.#timers.sure);
    if (this.#sure === id) {
      this.#sure = this.#open = null;
      return this.#do(id, () => this.friends.remove(id));
    }
    this.#sure = id;
    this.#timers.sure = setTimeout(() => { this.#sure = null; this.#paint(); }, SURE_MS);
    this.#paint();
  }

  async #copy() {
    const { code } = this.friends, node = this.$add.querySelector('[data-act="friend-copy"] span');
    if (!code) return;   // not here yet
    node.textContent = await copyText(code) ? 'Copied' : 'Write it down';
    clearTimeout(this.#timers.copy);
    this.#timers.copy = setTimeout(() => { node.textContent = 'Copy code'; }, 2200);
  }

  #say(text) {
    clearTimeout(this.#timers.said);
    this.$says.textContent = text;
    if (text) this.#timers.said = setTimeout(() => { this.$says.textContent = ''; }, SAID_MS);
  }

  // ---- finding somebody ----

  #seek() {
    clearTimeout(this.#timers.seek);
    this.#say('');
    const asked = ++this.#seeks, looked = wordsOf(this.$words.value);
    if (!looked.enough) {
      this.#found = null;
      return this.#paint();
    }
    this.#timers.seek = setTimeout(async () => {
      const { pilots = [], no, text } = await this.friends.search(looked.words);
      if (asked !== this.#seeks) return;
      if (no) this.#say(text);
      this.#found = no ? null : { ...looked, pilots };
      this.#paint();
    }, REST);
  }

  // Enter asks whoever has the code that is typed in, or goes to who was found.
  async #enter() {
    const { tag } = wordsOf(this.$words.value);
    if (!tag) {
      const next = this.$list.querySelector('.deed');
      if (next) this.host.focus(next);
      return;
    }
    const { no, text } = await this.friends.request({ code: tag });
    this.#say(no ? text : '');
  }

  // ---- what is on the sheet ----

  #turn(tab) {
    this.#tab = tab;
    for (const node of this.tabs) { const on = node === this.#mine; node.setAttribute('aria-selected', on); node.classList.toggle('is-on', on); }
    this.el.dataset.tab = tab;
    this.$list.scrollTop = 0;
    this.#sure = null;
    this.#paint();
  }

  #paint() {
    const { friends, account, $list } = this, { state, id } = account, guest = id === null, here = this.host.here(), now = friends.now;
    const badge = this.tabs[1].querySelector('.badge');
    badge.hidden = !friends.waiting;
    badge.textContent = friends.waiting;
    if (!this.#up) return;
    this.$count.textContent = guest || !friends.ready ? '' : state === 'in' && !friends.live ? 'Connecting' : `${friends.friends.length} of ${friends.limit}`;
    this.$add.hidden = guest || this.#tab !== 'add';
    this.$tag.textContent = friends.code ?? '\u00a0'.repeat(TAG_LENGTH);
    this.#paintHere(here, guest);
    const say = (text, more = '') => [`${text}${more}`, () => { $list.innerHTML = `<p></p>${more}`; $list.firstChild.textContent = text; }];
    const retry = '<button class="link" data-act="friend-retry"><span>Try again</span></button>';
    const [key, draw] = guest ? (state === 'asking' ? say('One moment.') : say(pitch(account), state === 'none' ? '' : googleButton()))
      : !friends.ready ? (friends.failed ? say(state === 'lost' ? 'No connection.' : 'Your friends could not be fetched.', retry) : say('Fetching your friends.'))
        : { list: () => this.#friendRows(here, now), asks: () => this.#askRows(), add: () => this.#foundRows() }[this.#tab]();
    if (key !== this.#painted && !this.#held) {
      this.#painted = key;
      draw();
      if (this.on) this.host.keep();
    }
    for (const [node, invite] of this.#ends) node.style.transform = `scaleX(${leftOf(invite, now).toFixed(3)})`;
    this.#hang(guest ? null : friends.friends.find((f) => f.id === this.#open && this.#tab === 'list'));
  }

  // Where an invitation leads, and the link for everybody else. A guest has only the link.
  #paintHere(here, guest) {
    const { $here, friends } = this, door = doorOf(here), [title, code, line] = $here.firstChild.children, link = $here.lastChild;
    $here.hidden = guest ? !here : this.#tab !== 'list' || !(here || friends.online);
    $here.classList.toggle('is-open', Boolean(here));
    title.textContent = here ? hereName(here) : '';
    code.textContent = here?.code ?? '';
    line.textContent = guest ? 'Whoever has the link can come in.' : door.line;
    // The link to a closed party leads to a locked door. For its leader the button opens it, see RaceUI.
    link.hidden = !here || (here.kind === 'party' && !here.open && !here.leads);
    link.dataset.act = here?.kind === 'party' ? 'ranked-invite' : 'race-invite';
  }

  // One pilot. `opens`: the row unfolds. `status`: gives it a colour. The name and `line` are set as text afterwards.
  #row({ pilot, status = null, buttons = [], opens = false, invite = null }) {
    const { id, color } = pilot, open = opens && this.#open === id;
    const who = `<i class="helm">${face(pilot)}</i><span class="mate-text"><b class="mate-name"></b><small class="mate-line"></small></span>`;
    return `<li class="mate${status ? ` is-${status}` : ''}${this.#busy.has(id) ? ' is-busy' : ''}${open ? ' is-open' : ''}" style="--c:${colourOf(color)}">
      ${opens ? `<button class="mate-who" data-act="friend-open" data-id="${escapeHtml(id)}" aria-expanded="${open}">${who}</button>` : `<p class="mate-who">${who}</p>`}
      ${crestIcon(best(pilot), { placed: 0 })}<span class="mate-do">${buttons.map((button) => deedHtml(button, invite?.id ?? id)).join('')}</span>
      ${open ? this.#more(pilot) : ''}${invite ? '<i class="mate-left"><i></i></i>' : ''}</li>`;
  }

  // What unfolds under a friend.
  #more({ id, friendCode, xp, soloRank, teamRank, since }) {
    const facts = [['Friend code', escapeHtml(friendCode)], ['Solo', rankName(soloRank)], ['Team', rankName(teamRank)], ['Level', levelAt(xp ?? 0).level], ['Friends since', day(since)]];
    return `<div class="mate-more"><dl>${facts.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>${deedHtml({ act: 'friend-remove', label: this.#sure === id ? 'Press again' : 'Remove', quiet: true }, id)}</div>`;
  }

  // `parts` are { title, rows }, each row as `#row` wants it and with its `line`. Returns what tells one state of the list from
  // another, and what draws it.
  #rows(parts, empty = '') {
    const shown = parts.filter(({ rows }) => rows.length), flat = shown.flatMap(({ rows }) => rows);
    return [JSON.stringify([shown, empty, this.#open, this.#sure, [...this.#busy]]), () => {
      this.$list.innerHTML = `${shown.map(({ title, rows }) => `${title ? `<h3>${title}<i>${rows.length}</i></h3>` : ''}<ol>${rows.map((row) => this.#row(row)).join('')}</ol>`).join('')}${empty}`;
      const nodes = [...this.$list.querySelectorAll('.mate')];
      nodes.forEach((node, i) => {
        node.querySelector('.mate-name').textContent = flat[i].pilot.name;
        node.querySelector('.mate-line').textContent = flat[i].line;
      });
      this.#ends = nodes.map((node, i) => [node.querySelector('.mate-left i'), flat[i].invite]).filter(([node]) => node);
    }];
  }

  #friendRows(here, now) {
    const { friends } = this, lists = sortFriends(friends.friends, (id) => friends.placeOf(id));
    const row = (pilot) => {
      const status = friends.placeOf(pilot.id);
      return { pilot, line: placeText({ seenAt: pilot.seenAt, ...status }, now), status: status.state, opens: true, buttons: buttonsOf(status, here, friends.callOf(pilot.id), Boolean(here) && friends.beside(pilot.id, here.code)) };
    };
    return this.#rows([{ title: 'Here now', rows: lists.here.map(row) }, { title: 'Away', rows: lists.away.map(row) }],
      friends.friends.length ? '' : '<p>Nobody is on your list yet. Give your code to a friend, or look for their name.</p><button class="deed" data-act="friend-tab" data-tab="add"><span>Add a friend</span></button>');
  }

  #askRows() {
    const { incoming, outgoing, invites } = this.friends, quiet = true;
    const parts = [
      { title: 'Invitations', rows: invites.map((invite) => ({ invite, pilot: { ...invite.from, soloRank: invite.from.rank }, line: inviteLine(invite), status: invite.kind === 'party' ? 'party' : 'lobby', buttons: [{ act: 'friend-no', label: 'Decline', quiet }, { act: 'friend-yes', label: 'Join' }] })) },
      { title: 'They ask you', rows: incoming.map((pilot) => ({ pilot, line: `Level ${levelAt(pilot.xp ?? 0).level}`, buttons: [{ act: 'friend-decline', label: 'Decline', quiet }, { act: 'friend-accept', label: 'Accept' }] })) },
      { title: 'You ask them', rows: outgoing.map((pilot) => ({ pilot, line: 'No answer yet', buttons: [{ act: 'friend-decline', label: 'Take back', quiet }] })) },
    ];
    return this.#rows(parts, this.friends.waiting + outgoing.length ? '' : '<p>Nothing is waiting for an answer.</p>');
  }

  #foundRows() {
    const { friends } = this, found = this.#found, looking = !found && wordsOf(this.$words.value).enough;
    if (!found) return this.#rows([], looking ? '' : `<p>${SEARCH.least} letters of a name are enough. A code finds exactly one pilot.</p>`);
    const [key, draw] = this.#rows([{ rows: found.pilots.map((pilot) => ({ pilot, line: pilot.friendCode, buttons: [BOND[friends.relation(pilot.id) ?? 'new']] })) }], '<p class="found-text"></p>'), text = foundText(found, found.pilots);
    return [`${key}${text}`, () => { draw(); this.$list.querySelector('.found-text').textContent = text; }];
  }

  // On a wide screen the banner of whoever is unfolded hangs beside the list.
  #hang(friend) {
    this.$flag.classList.toggle('on', Boolean(friend));
    if (friend) this.flag.show(friend, { rank: best(friend), elo: '', placed: 0 });
  }
}
