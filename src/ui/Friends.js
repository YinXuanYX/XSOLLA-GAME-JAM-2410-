import { SEARCH, TAG_LENGTH } from '../net/friends.js';
import { SQUAD, levelAt, rankName } from '../net/ranked.js';
import { onChange } from './Hud.js';
import { googleButton, keycap } from './art.js';
import { copyText } from './clipboard.js';
import { copies, deedHtml, door as doorSign, fold, hookPlus, lens, pages, pips, plus, portrait } from './crew-art.js';
import { escapeHtml } from './format.js';
import { BOND, FILTER_FROM, buttonsOf, clockText, doorOf, foundText, inviteLine, leftOf, named, pitch, placeText, seatsText, sentText, sortFriends, wordsOf } from './friends-logic.js';
import './friends.css';
import { Flag } from './race/Flag.js';
import { colourOf } from './race/art.js';
import { crestIcon } from './ranked-art.js';
import { WAYS, isEnter, neighbour } from './steer.js';

const TABS = [['list', 'Friends'], ['asks', 'Requests'], ['add', 'Add friend']];
const REST = 260;         // ms without another letter before a name is looked up
const SURE_MS = 3000;     // for the second press that takes somebody off the list
const SAID_MS = 6000;     // that a line about what was done stays
const COPIED_MS = 2200;   // that a button says so after it has copied something

// The higher of the two ranks of a pilot, or null.
const best = ({ soloRank, teamRank }) => { const rank = Math.max(soloRank ?? -1, teamRank ?? -1); return rank < 0 ? null : rank; };
const day = (at) => { const date = new Date(at); return `${date.getDate()} ${date.toLocaleString('en-US', { month: 'short' })} ${date.getFullYear()}`; };
const levelOf = ({ xp }) => levelAt(xp ?? 0).level;

const tabHtml = ([id, name]) => `<button role="tab" data-act="friend-tab" data-tab="${id}">${id === 'add' ? plus() : ''}<span>${name}</span>${id === 'asks' ? '<i class="badge" hidden></i>' : ''}</button>`;

// The list of friends, the requests, and the ways to add somebody. It slides in from the right over whatever screen is open, so
// that the lobby or the party somebody is invited to stays in view beside it. Everything on it comes from src/game/friends.js.
// Names are only ever set as text.
export class FriendList {
  #tab = 'list';
  #painted = null;
  #open = null;         // the friend whose card is unfolded
  #sure = null;         // the one that a second press takes off the list
  #busy = new Set();    // whom a request is under way about, by id or by code
  #copied = null;       // whose code was copied a moment ago
  #found = null;        // the last answer to a search: { words, enough, tag, pilots }
  #seeks = 0;
  #held = false;        // whether a finger or a button is down on the list
  #up = false;          // whether somebody is reading it. Nothing is drawn for nobody, least of all while they fly
  #ends = [];           // what runs out, as [bar, clock, invite]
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
    this.el.innerHTML = `<div class="crew-in">
      <header class="crew-head"><h2>Friends</h2><p class="crew-now" role="status"></p><button class="link crew-done" data-act="close">${keycap('Esc')}<span>Close</span></button></header>
      <div class="crew-tabs" role="tablist" aria-label="Friends">${TABS.map(tabHtml).join('')}</div>
      <section class="crew-here" aria-label="Invite friends"><h3 class="here-title"></h3><p class="here-seats"></p><p class="here-line"></p>
        <p class="here-code"><small></small><b class="crew-code"></b></p>
        <div class="here-do"><button class="deed is-link here-add" data-act="friend-tab" data-tab="add">${plus()}<span>Add a friend</span></button><button class="deed here-link">${copies('link')}<span></span></button><button class="deed is-join here-make" data-act="friend-lobby">${doorSign()}<span>Create lobby</span></button></div></section>
      <section class="crew-add" aria-label="Add a friend">
        <div class="tag-card"><h3>Your friend code</h3><b class="my-tag" role="img">${'<i></i>'.repeat(TAG_LENGTH)}</b><button class="deed is-link" data-act="friend-copy">${copies()}<span>Copy code</span></button><p>Share this code so friends can add you.</p></div>
        <div class="add-line"><label class="field seek-mate"><span class="field-label">Player name or ${TAG_LENGTH}-character friend code</span>${lens()}<input type="text" name="mate" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>
          <button class="deed is-call add-send" data-act="friend-send">${plus()}<span>Send request</span></button></div></section>
      <p class="crew-says" role="alert"></p>
      <label class="field crew-find">${lens()}<input type="text" name="filter" maxlength="24" placeholder="Find a friend" aria-label="Find a friend by name" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>
      <div class="board-list crew-list" tabindex="-1"></div></div>
      <i class="crew-shade" data-act="close"></i>`;
    const $ = (selector) => this.el.querySelector(selector), text = (selector) => onChange((value) => { $(selector).textContent = value; });
    Object.assign(this, { $here: $('.crew-here'), $link: $('.here-link'), $add: $('.crew-add'), $words: $('[name="mate"]'), $send: $('.add-send'), $copy: $('[data-act="friend-copy"]'), $find: $('.crew-find'), $filter: $('[name="filter"]'), $says: $('.crew-says'), $list: $('.crew-list') });
    this.set = {
      now: onChange((value) => { $('.crew-now').textContent = value; }), title: text('.here-title'), line: text('.here-line'), place: text('.here-code small'), code: text('.crew-code'),
      seats: onChange((key) => { const [kind, count, max] = key.split(' '); $('.here-seats').innerHTML = kind ? `${pips(count, max)}<span>${seatsText({ kind, count, max })}</span>` : ''; }),
      tag: onChange((code) => { const node = $('.my-tag'); node.setAttribute('aria-label', [...code].join(' ')); [...node.children].forEach((box, i) => { box.textContent = code[i] ?? ''; }); }),
      send: onChange((as) => this.#paintSend(as)),
    };
    this.tabs = [...this.el.querySelectorAll('[role="tab"]')];
    this.$words.addEventListener('input', () => this.#seek());
    this.$filter.addEventListener('input', () => this.#paint());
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
  get items() { return [...this.el.querySelectorAll('.crew-in :is(button, input)')]; }
  // What is wanted most: the first friend who can be asked, the link when there is nobody to ask, or the field that finds
  // somebody. On a phone the field brings the keyboard up, so there it waits to be touched.
  get first() {
    if (this.#writes) return this.$words;
    const seen = (node) => (node?.getClientRects().length ? node : null);
    return this.$list.querySelector('.deed:not(.is-no, .is-second, [aria-disabled])') ?? seen(this.$link) ?? this.$list.querySelector('button') ?? seen(this.$here.querySelector('.here-make')) ?? this.#mine;
  }
  get #mine() { return this.tabs.find((t) => t.dataset.tab === this.#tab); }
  get #writes() { return this.#tab === 'add' && this.account.id !== null && !this.host.touch; }

  // A visit begins where there is something to do: with answers that are waited for, with the friends, or with finding some.
  show(tab = null) {
    const { friends } = this;
    this.#open = null;
    this.#up = true;
    this.$filter.value = '';
    this.#say('');
    friends.look();
    this.#turn(tab ?? (friends.waiting ? 'asks' : friends.ready && !friends.friends.length ? 'add' : 'list'));
    // Invitations run out, and "2m ago" gets old.
    clearInterval(this.#timers.clock);
    this.#timers.clock = setInterval(() => { if (this.on) this.#paint(); else this.#clear(); }, 1000);
  }

  // Another lobby or party is on the screen, or as many are in it as before no longer.
  moved() { if (this.on) this.#paint(); }

  // What the button with the link says. For a moment after a press it is `done`.
  link(text, done = false) {
    this.$link.lastElementChild.textContent = text;
    this.$link.classList.toggle('is-copied', done);
  }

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
      case 'friend-lobby': return this.#go('host', {});
      case 'friend-join': { const { state, code } = friends.placeOf(id); return this.#go('visit', { kind: state === 'party' ? 'party' : 'room', code }); }
      case 'friend-yes': { const invite = friends.answer(id, true); return invite && this.#go('visit', { kind: invite.kind, code: invite.code }); }
      case 'friend-no': return friends.answer(id, false);
      case 'friend-accept': return this.#do(id, () => friends.accept(id));
      case 'friend-decline': return this.#do(id, () => friends.decline(id));
      case 'friend-add': return this.#do(id, () => friends.request({ playerId: id }));
      case 'friend-send': return this.#send();
      case 'friend-remove': return this.#remove(id);
      case 'friend-copy': return this.#copy('mine', friends.code);
      case 'friend-tag': return this.#copy(id, friends.friends.find((f) => f.id === id)?.friendCode);
      case 'friend-retry': return this.account.sync().then(() => friends.fetch());
    }
  }

  // The arrows go to whatever lies that way, and on the tabs from one to the next. In a field they only leave it up or down.
  key(e, current) {
    const way = WAYS[e.code], { tabs, $words, $filter, host } = this;
    if (e.target === $words || e.target === $filter) {
      if (e.code === 'Escape') { this.#leave(e.target); return true; }
      if (isEnter(e)) { if (e.target === $words) this.#enter(); else host.focus(this.first); return true; }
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
    const { friends, host } = this;
    friends.calling(id);
    if (host.here()) return host.race('invite', { to: id });
    this.#go('host', { to: id });
  }

  #go(action, data) {
    this.host.close();
    this.host.race(action, data);
  }

  // Something that the server has to say yes to, about somebody by their id or their code. It can be asked for on a
  // leaderboard as well.
  async #do(who, run) {
    if (this.#busy.has(who)) return;
    this.#busy.add(who);
    this.#say('');
    this.#paint();
    const { no, text, done } = await run(), { friends } = this;
    this.#busy.delete(who);
    if (!this.on) { if (no) this.host.note(text); } else if (no) this.#say(text);
    else if (done === 'sent' || done === 'friends') this.#say(sentText(done, [...friends.outgoing, ...friends.friends].find((p) => p.id === who || p.friendCode === who)?.name), true);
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

  async #copy(whose, code) {
    if (!code) return;   // not here yet
    if (!await copyText(code)) return this.#say(`This browser does not let us copy. The code is ${code}.`);
    this.#copied = whose;
    clearTimeout(this.#timers.copy);
    this.#timers.copy = setTimeout(() => { this.#copied = null; this.#paint(); }, COPIED_MS);
    this.#paint();
  }

  // A line about what was done, or `good` when it went well.
  #say(text, good = false) {
    clearTimeout(this.#timers.said);
    this.$says.textContent = text;
    this.$says.classList.toggle('is-good', good);
    if (text) this.#timers.said = setTimeout(() => { this.$says.textContent = ''; }, SAID_MS);
  }

  // ---- finding somebody ----

  #seek() {
    clearTimeout(this.#timers.seek);
    this.#say('');
    const asked = ++this.#seeks, looked = wordsOf(this.$words.value);
    // What was found before stays until there is something better, or the list would jump with every letter.
    if (!looked.enough) this.#found = null;
    this.#paint();
    if (!looked.enough) return;
    this.#timers.seek = setTimeout(async () => {
      const { pilots = [], no, text } = await this.friends.search(looked.words);
      if (asked !== this.#seeks) return;
      if (no) this.#say(text);
      this.#found = no ? null : { ...looked, pilots };
      this.#paint();
    }, REST);
  }

  // Out of a field. The first Esc empties the one that hides friends.
  #leave(field) {
    if (field === this.$filter && field.value) {
      field.value = '';
      return this.#paint();
    }
    field.blur();
    this.host.focus(this.#mine);
  }

  // Enter asks whoever has the code that is typed in, or goes to who was found.
  #enter() {
    const next = this.$list.querySelector('.deed');
    if (!wordsOf(this.$words.value).tag && next) this.host.focus(next); else this.#send();
  }

  #send() {
    const { tag } = wordsOf(this.$words.value);
    if (tag) return this.#do(tag, () => this.friends.request({ code: tag }));
    this.#say(this.$words.value.trim() ? `A friend code has ${TAG_LENGTH} characters. To add somebody by name, pick them from the list below.` : 'Type a friend code or a name first.');
    this.host.focus(this.$words);
  }

  // What the one with this code is to us, as far as the lists know.
  #bondOf(tag) {
    const { friends } = this, [as] = [['friend', friends.friends], ['incoming', friends.incoming], ['outgoing', friends.outgoing]].find(([, list]) => list.some((p) => p.friendCode === tag)) ?? ['new'];
    return tag === friends.code ? 'me' : as;
  }

  // The button beside the field lights up as soon as there is a whole code in it.
  #paintSend(as) {
    const { label, off = false } = { new: { label: 'Send request' }, me: { label: 'Your own code', off: true } }[as] ?? BOND[as] ?? { label: 'Send request' };
    this.$send.lastElementChild.textContent = label;
    this.$send.classList.toggle('is-idle', as === 'none' || off);
    this.$send.classList.toggle('is-off', off);
    if (off) this.$send.setAttribute('aria-disabled', 'true'); else this.$send.removeAttribute('aria-disabled');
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
    const { friends, account, $list, set } = this, { state, id } = account, guest = id === null, ready = !guest && friends.ready, here = this.host.here(), now = friends.now;
    const badge = this.tabs[1].querySelector('.badge');
    badge.hidden = !friends.waiting;
    badge.textContent = friends.waiting;
    if (!this.#up) return;
    const { online, code } = friends, many = friends.friends.length, waits = ready && state === 'in' && !friends.live;
    this.el.classList.toggle('is-guest', guest);
    this.el.classList.toggle('is-waiting', waits);
    this.el.classList.toggle('is-lively', ready && !waits && online > 0);
    set.now(waits ? 'Connecting\u2026' : ready && many ? `${online} of ${many} online` : '');
    this.$add.hidden = guest || this.#tab !== 'add';
    this.$find.hidden = !ready || this.#tab !== 'list' || many < FILTER_FROM;
    set.tag(code ?? '');
    set.send(wordsOf(this.$words.value).tag ? this.#bondOf(wordsOf(this.$words.value).tag) : 'none');
    this.$copy.classList.toggle('is-copied', this.#copied === 'mine');
    this.$copy.lastElementChild.textContent = this.#copied === 'mine' ? 'Copied' : 'Copy code';
    this.#paintHere(here, guest);
    const say = (text, more = '') => [`${text}${more}`, () => { $list.innerHTML = `<div class="crew-empty"><p></p>${more}</div>`; $list.querySelector('p').textContent = text; }];
    const retry = '<button class="deed is-link" data-act="friend-retry"><span>Try again</span></button>';
    const [key, draw] = guest ? (state === 'asking' ? say('One moment.') : say(pitch(account), state === 'none' ? '' : googleButton()))
      : !ready ? (friends.failed ? say(state === 'lost' ? 'No connection.' : 'Your friends could not be loaded.', retry) : say('Loading your friends\u2026'))
        : { list: () => this.#friendRows(here, now), asks: () => this.#askRows(), add: () => this.#foundRows() }[this.#tab]();
    if (key !== this.#painted && !this.#held) {
      this.#painted = key;
      draw();
      if (this.on) this.host.keep();
    }
    for (const [bar, clock, invite] of this.#ends) { bar.style.transform = `scaleX(${leftOf(invite, now).toFixed(3)})`; clock.textContent = clockText(invite.expiresAt - now); }
    this.#hang(friends.friends.find((f) => f.id === this.#open));
  }

  // Over the friends stands where an invitation leads, and the link for whoever is not among them. With no lobby yet it says
  // what an invitation does, and with nobody to invite how to race together all the same.
  #paintHere(here, guest) {
    const { $here, $link, friends, set } = this, online = guest ? 0 : friends.online, many = friends.friends.length, door = doorOf(here, { online, friends: many, guest }), party = here?.kind === 'party';
    $here.hidden = !guest && (this.#tab !== 'list' || !friends.ready);
    $here.dataset.kind = here?.kind ?? 'none';
    $here.classList.toggle('is-shut', !door.open);
    // With nobody to press Invite for, the link becomes the thing to press.
    $here.classList.toggle('is-bare', !online);
    set.title(door.title);
    set.line(door.line);
    set.seats(here ? `${here.kind} ${here.count} ${here.max}` : '');
    set.place(party ? 'Party code' : 'Lobby code');
    set.code(here?.code ?? '');
    $here.querySelector('.here-code').hidden = !here;
    // The link to a full or a closed party leads to a locked door. For its leader the button opens it, see RaceUI.
    $link.hidden = !here || !door.open;
    $link.dataset.act = party ? 'ranked-invite' : 'race-invite';
    $link.classList.toggle('is-join', !online);
    $link.classList.toggle('is-link', online > 0);
    $here.querySelector('.here-add').hidden = guest || online > 0 || !here;
    $here.querySelector('.here-make').hidden = Boolean(here) || online > 0;
  }

  // One pilot. `opens`: the card unfolds. `place`: where they are, or what the row is about, which gives it a colour. The name
  // and `line` are set as text afterwards.
  #row({ pilot, place = null, at = null, buttons = [], opens = false, invite = null }) {
    const { id, color } = pilot, open = opens && this.#open === id;
    const who = `${portrait(pilot, at)}<span class="mate-text"><b class="mate-name"></b>${opens ? fold() : ''}<small class="mate-line"></small></span>`;
    return `<li class="mate${place ? ` is-${place}` : ''}${this.#busy.has(id) ? ' is-busy' : ''}${open ? ' is-open' : ''}${invite ? ' is-invite' : ''}" style="--c:${colourOf(color)}">
      ${opens ? `<button class="mate-who" data-act="friend-open" data-id="${escapeHtml(id)}" aria-expanded="${open}">${who}</button>` : `<p class="mate-who">${who}</p>`}
      ${crestIcon(best(pilot), { placed: 0 })}<span class="mate-do">${buttons.map((button) => deedHtml(button, invite?.id ?? id)).join('')}</span>
      ${open ? this.#card(pilot) : ''}${invite ? '<i class="mate-left"><i></i></i><i class="mate-clock"></i>' : ''}</li>`;
  }

  // What unfolds under a friend: their banner, how high they stand, their code, and the way off the list.
  #card(pilot) {
    const { id, friendCode, soloRank = null, teamRank = null, since } = pilot, copied = this.#copied === id, sure = this.#sure === id;
    const rank = (name, value) => `<div>${crestIcon(value, { placed: 0 })}<dt>${name}</dt><dd>${rankName(value)}</dd></div>`;
    return `<div class="mate-more"><div class="card-flag" aria-hidden="true"></div>
      <dl class="card-ranks"><div class="card-level"><dt>Level</dt><dd>${levelOf(pilot)}</dd></div>${rank('Solo', soloRank)}${rank(`Team ${SQUAD}v${SQUAD}`, teamRank)}</dl>
      <dl class="card-facts"><div><dt>Friend code</dt><dd class="card-tag">${escapeHtml(friendCode)}</dd></div><div><dt>Friends since</dt><dd>${day(since)}</dd></div></dl>
      <div class="card-do">${deedHtml({ act: 'friend-tag', label: copied ? 'Copied' : 'Copy code', done: copied, look: 'link' }, id, copied ? '' : pages())}${deedHtml({ act: 'friend-remove', label: sure ? 'Confirm?' : 'Remove friend', look: sure ? 'no is-sure' : 'no' }, id)}</div></div>`;
  }

  // `parts` are { title, rows }, each row as `#row` wants it and with its `line`. Returns what tells one state of the list from
  // another, and what draws it.
  #rows(parts, empty = '') {
    const shown = parts.filter(({ rows }) => rows.length), flat = shown.flatMap(({ rows }) => rows);
    return [JSON.stringify([shown, empty, this.#open, this.#sure, this.#copied, [...this.#busy]]), () => {
      this.$list.innerHTML = `${shown.map(({ title, name, rows }) => `${title ? `<h3 class="is-${name}">${title}<i>${rows.length}</i></h3>` : ''}<ol>${rows.map((row) => this.#row(row)).join('')}</ol>`).join('')}${empty}`;
      const nodes = [...this.$list.querySelectorAll('.mate')];
      nodes.forEach((node, i) => {
        node.querySelector('.mate-name').textContent = flat[i].pilot.name;
        node.querySelector('.mate-line').textContent = flat[i].line;
      });
      this.#ends = nodes.map((node, i) => [node.querySelector('.mate-left i'), node.querySelector('.mate-clock'), flat[i].invite]).filter(([bar]) => bar);
    }];
  }

  #friendRows(here, now) {
    const { friends } = this, words = this.$find.hidden ? '' : this.$filter.value, seen = named(friends.friends, words), lists = sortFriends(seen, (id) => friends.placeOf(id));
    const row = (pilot) => {
      const status = friends.placeOf(pilot.id);
      return { pilot, line: placeText({ seenAt: pilot.seenAt, ...status }, now), place: status.state, at: status.state, opens: true, buttons: buttonsOf(status, here, friends.callOf(pilot.id), Boolean(here) && friends.beside(pilot.id, here.code)) };
    };
    // In a lobby the banner above has the button that adds somebody.
    const none = here ? '<div class="crew-empty is-hint"><p>Friends you add show up here. One press on Invite brings them in.</p></div>' : `<div class="crew-empty">${hookPlus()}<h3>Your friends list is empty</h3><p>Share your friend code, or look for a player by name.</p><button class="deed is-call" data-act="friend-tab" data-tab="add">${plus()}<span>Add a friend</span></button></div>`;
    const [key, draw] = this.#rows([{ title: 'Online', name: 'online', rows: lists.here.map(row) }, { title: 'Offline', name: 'offline', rows: lists.away.map(row) }], !friends.friends.length ? none : seen.length ? '' : '<div class="crew-empty"><p class="find-text"></p></div>');
    return [`${key}${words}`, () => { draw(); const text = this.$list.querySelector('.find-text'); if (text) text.textContent = `No friend called \u201c${words.trim()}\u201d.`; }];
  }

  #askRows() {
    const { incoming, outgoing, invites, waiting } = this.friends;
    const parts = [
      { title: 'Game invites', name: 'invites', rows: invites.map((invite) => ({ invite, pilot: { ...invite.from, soloRank: invite.from.rank }, line: inviteLine(invite), place: invite.kind === 'party' ? 'party' : 'lobby', buttons: [{ act: 'friend-no', label: 'Decline' }, { act: 'friend-yes', label: 'Join' }] })) },
      { title: 'Friend requests', name: 'asks', rows: incoming.map((pilot) => ({ pilot, line: `Level ${levelOf(pilot)}`, place: 'new', buttons: [{ act: 'friend-decline', label: 'Decline' }, { act: 'friend-accept', label: 'Accept' }] })) },
      { title: 'Sent requests', name: 'sent', rows: outgoing.map((pilot) => ({ pilot, line: 'Waiting for an answer', place: 'sent', buttons: [{ act: 'friend-decline', label: 'Cancel' }] })) },
    ];
    return this.#rows(parts, waiting + outgoing.length ? '' : '<div class="crew-empty"><h3>Nothing waiting for you</h3><p>Game invites and friend requests show up here.</p></div>');
  }

  #foundRows() {
    const { friends } = this, found = this.#found, looking = wordsOf(this.$words.value).enough && found?.words !== wordsOf(this.$words.value).words;
    if (!found) return this.#rows([], looking ? '<div class="crew-empty is-looking"><p>Searching\u2026</p></div>' : `<div class="crew-empty is-hint"><p>Type ${SEARCH.least} letters or more to search by name, or a whole friend code to send a request right away.</p><p>${friends.friends.length} of ${friends.limit} friends on your list</p></div>`);
    const rows = found.pilots.map((pilot) => ({ pilot, line: `Level ${levelOf(pilot)} \u00b7 ${pilot.friendCode}`, place: 'found', buttons: [BOND[friends.relation(pilot.id) ?? 'new']] }));
    const [key, draw] = this.#rows([{ rows }], '<div class="crew-empty"><p class="found-text"></p></div>'), text = foundText(found, found.pilots, friends.code);
    return [`${key}${text}`, () => { draw(); this.$list.querySelector('.found-text').textContent = text; }];
  }

  // The banner of whoever is unfolded hangs in their card. It is the same one all the time, because drawing one takes a while.
  #hang(friend) {
    const holder = this.$list.querySelector('.card-flag');
    if (!holder || !friend) return;
    this.flag.show(friend, { rank: best(friend), elo: '', placed: 0 });
    if (this.flag.el.parentNode !== holder) holder.append(this.flag.el);
  }
}
