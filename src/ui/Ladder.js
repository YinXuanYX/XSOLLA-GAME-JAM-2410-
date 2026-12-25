import { rankName } from '../net/ranked.js';
import { googleButton } from './art.js';
import { markBond } from './bond.js';
import { face } from './face.js';
import { escapeHtml } from './format.js';
import { agoText, countText, endText, homeText, ladderPitch, modeName, noRaces, placingText, racerName, recordText, signed, toneOf } from './ladder-logic.js';
import './ladder.css';
import { mapPicture } from './race/art.js';
import { plural } from './race/logic.js';
import { crestIcon, teamMark } from './ranked-art.js';
import { WAYS } from './steer.js';

const REST = 180;     // ms on a tab before its list is fetched, for someone who holds the key down
const SCROLL = 150;   // px for one press of an arrow key
const TABS = [['solo', modeName('solo')], ['team', modeName('team')], ['flights', 'Your races']];
const SIDES = ['is-solar', 'is-lunar'];

// `place` is 0 for the pilot while they are not placed.
const pilotHtml = ({ place, look, color, rank, elo, placed, record, far }, mine) => `<li class="p${Number(place)}${mine ? ' is-me' : ''}${far ? ' is-far' : ''}"><b>${Number(place) || ''}</b><i class="helm">${face({ look, color })}</i>
  <p class="ladder-who"><span class="board-name"></span>${mine ? '<small>You</small>' : ''}<small class="ladder-record">${record}</small></p>
  <span class="board-bond"></span>${crestIcon(rank, { placed })}<p class="board-value">${rank === null ? '' : `${Number(elo)}<small>${rankName(rank)}</small>`}</p></li>`;

const scoreHtml = ([solar, lunar], team) => `<i class="is-solar${team === 0 ? ' is-own' : ''}">${teamMark(0)}${Number(solar)}</i><i class="is-lunar${team === 1 ? ' is-own' : ''}">${Number(lunar)}${teamMark(1)}</i>`;
const flightHtml = (flight, course, now) => `<li><button class="flight" data-act="ladder-race" data-race="${keyOf(flight)}" aria-expanded="false"><i class="flight-map">${mapPicture(course)}</i>
  <span class="flight-big"><b>${escapeHtml(course?.name ?? `Map ${Number(flight.map)}`)}</b><b class="flight-end${flight.mode === 'solo' && flight.place === 1 ? ' is-first' : ''}">${endText(flight)}</b></span>
  <span class="flight-more"><small>${modeName(flight.mode)}, ${agoText(flight.at, now)}</small><small>${flight.score ? scoreHtml(flight.score, flight.team) : ''}${homeText(flight)}</small></span>
  <b class="flight-delta ${toneOf(flight.delta)}">${signed(Number(flight.delta))}</b></button></li>`;
const racerHtml = ({ place, team, ai, mine }) => `<li class="${SIDES[team] ?? ''}${mine ? ' is-mine' : ''}"><b>${Number(place)}</b>${team === null ? '' : teamMark(team)}<span class="board-name"></span>${ai ? '<small>AI</small>' : mine ? '<small>You</small>' : ''}</li>`;
const keyOf = ({ at, map }) => `${Number(at)}-${Number(map)}`;

// The ranked leaderboard of both modes and the pilot's own races, a sheet like Board. What it has shown once stays on it while
// it looks for news.
export class Ladder {
  #known = new Map();   // the last answers: the leaderboard of each mode, and under 'me' what the server knows about the pilot
  #whose = null;
  #asked = 0;
  #busy = false;
  #timer = 0;
  #painted = null;
  #open = new Set();    // the races whose six racers are shown
  #shown = [];          // the rows of the leaderboard on the sheet

  constructor(host) {
    this.host = host;
    this.tab = 'solo';
    this.el = document.createElement('div');
    this.el.className = 'sheet ladder';
    this.el.inert = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Ranked leaderboard');
    this.el.innerHTML = `<div class="sheet-in"><h2>Ranked leaderboard</h2>
      <div class="ladder-head"><div class="tabs" role="tablist">${TABS.map(([id, name]) => `<button class="link" role="tab" data-act="ladder-tab" data-tab="${id}"><span>${name}</span></button>`).join('')}</div><small role="status"></small></div>
      <div class="board-list" tabindex="-1"></div>
      <button class="row row-done" data-act="close"><span class="row-label">Done</span><kbd data-on="mouse">Esc</kbd></button></div>`;
    [this.$count, this.$list] = ['.ladder-head small', '.board-list'].map((s) => this.el.querySelector(s));
    this.tabs = [...this.el.querySelectorAll('[role="tab"]')];
  }

  join({ account, friends, profile, courses }) {
    Object.assign(this, { account, friends, profile, courses });
    account.listen((what) => { if (this.on && what === 'state') this.#load(); });
    friends.listen((what) => { if (this.on && what === 'lists') { this.#mark(); this.host.keep(); } });
  }

  get on() { return this.el.classList.contains('on'); }
  get #buttons() { return [...this.$list.querySelectorAll('button:not(.bond)')]; }
  // A list with buttons in it is walked through by them. The keys go past those that ask somebody to be friends, or one too
  // many would.
  get items() { const { $list } = this, inside = this.#buttons; return [...this.tabs, ...(inside.length ? inside : [$list]), ...$list.querySelectorAll('.bond:is(button)'), this.el.querySelector('.row-done')]; }
  get first() { return this.#buttons[0] ?? this.$list; }

  // A new visit finds the races closed, and drawn anew because they say how long ago they were.
  show(tab) {
    this.#open.clear();
    this.#painted = null;
    this.#turn(tab);
  }

  act(act, { dataset }) {
    if (act === 'ladder-tab') this.#turn(dataset.tab);
    if (act === 'ladder-retry') this.#load({ again: true });
    if (act === 'ladder-race') this.#unfold(dataset.race);
  }

  // Left and right change the tab wherever the focus is. Up and down go through the list before they leave it.
  key(e, current) {
    const way = WAYS[e.code], { tabs, tab, $list } = this;
    if (!way) return false;
    if (way === 'left' || way === 'right') {
      const next = tabs[(tabs.findIndex((t) => t.dataset.tab === tab) + (way === 'left' ? -1 : 1) + tabs.length) % tabs.length];
      this.#turn(next.dataset.tab, REST);
      if (tabs.includes(current)) this.host.focus(next);
      return true;
    }
    const step = way === 'up' ? -1 : 1, asks = current?.matches('.bond');
    if ((current === $list || asks) && this.#scroll(step)) { this.host.focus($list); return true; }
    const stops = this.host.items().filter((n) => !n.matches('.bond') && (!tabs.includes(n) || n.dataset.tab === tab)), next = stops[(tabs.includes(current) ? 0 : stops.indexOf(asks ? $list : current)) + step];
    if (next) {
      this.host.focus(next);
      next.scrollIntoView({ block: 'nearest' });
    }
    return true;
  }

  #scroll(by) {
    const { $list } = this, before = $list.scrollTop;
    $list.scrollTop += by * SCROLL;
    return Math.abs($list.scrollTop - before) > 1;
  }

  #turn(tab, wait = 0) {
    this.tab = tab;
    for (const node of this.tabs) { const on = node.dataset.tab === tab; node.setAttribute('aria-selected', on); node.classList.toggle('is-on', on); }
    this.$list.scrollTop = 0;
    this.#load({ wait });
  }

  #load({ wait = 0, again = false } = {}) {
    const { account } = this, asked = ++this.#asked;
    if (this.#whose !== account.id) { this.#known.clear(); this.#whose = account.id; }
    clearTimeout(this.#timer);
    this.#busy = again || account.id !== null || account.state === 'asking';
    this.#paint();
    if (!this.#busy) return;
    const ask = async () => {
      const { tab } = this, late = () => asked !== this.#asked;
      if (again) await account.sync();
      if (late()) return;
      const [me, list] = await Promise.all([account.ranked(), tab === 'flights' ? null : account.ladder(tab)]);
      if (this.#whose === account.id) for (const [key, said] of [['me', me], [tab, list]]) if (said) this.#known.set(key, said);
      if (late()) return;
      this.#busy = false;
      this.#paint();
    };
    if (wait) this.#timer = setTimeout(ask, wait); else ask();
  }

  #paint() {
    const { account, tab, $list } = this, { state, id } = account, me = this.#known.get('me'), known = tab === 'flights' ? me : this.#known.get(tab), games = me ? me.solo.games + me.team.games : 0;
    this.$count.textContent = !known ? '' : this.#failed ? 'No connection' : tab === 'flights' ? countText(known.flights.length, games) : known.of ? plural(known.of, 'pilot') : '';
    this.el.classList.toggle('is-busy', this.#busy);
    const say = (text, more = '') => [`${text}${more}`, () => { $list.innerHTML = `<p></p>${more}`; $list.firstChild.textContent = text; }];
    const [key, draw] = state === 'none' ? say('This server has no accounts, so there is no Ranked here.')
      : id === null && state === 'out' ? say(ladderPitch(account), googleButton())
        : !known ? (this.#busy ? say('Fetching the ranks.') : say(state === 'lost' ? 'No connection.' : 'Ranked is not answering.', '<button class="link" data-act="ladder-retry"><span>Try again</span></button>'))
          : tab !== 'flights' ? [`${tab} ${JSON.stringify([known, me?.[tab]])}`, () => this.#rows(known, me?.[tab])]
            : known.flights.length ? [JSON.stringify(known.flights), () => this.#flights(known.flights)]
              : say(noRaces(games));
    if (key === this.#painted) return;
    this.#painted = key;
    draw();
    if (this.on) this.host.keep();
  }

  // The last answer did not come, but there is an older one to look at.
  get #failed() { return !this.#busy && this.account.state !== 'in'; }

  // Who of them is a friend, and who could be asked.
  #mark() { [...this.$list.querySelectorAll('.board-bond')].forEach((node, i) => { const row = this.#shown[i]; if (row?.id) markBond(node, this.friends.bondOf(row.id), { id: row.id, name: row.name, act: 'friend-add' }); }); }

  // Names come from other players, so they are only ever set as text.
  #name(list, names) { [...list.children].forEach((node, i) => { node.querySelector('.board-name').textContent = names[i]; }); }

  #rows({ rows, me }, own) {
    const { profile, account, $list } = this, all = rows.map((row) => [{ ...row, record: recordText(row) }, row.id === account.id]);
    const mine = { name: profile.name, look: profile.look, color: profile.color, far: true };
    if (me && !all.some(([, its]) => its)) all.push([{ ...me, ...mine, record: own ? recordText(own) : '' }, true]);
    if (!me && own?.rank === null) all.push([{ ...own, ...mine, place: 0, record: placingText(own) }, true]);
    $list.innerHTML = `${rows.length ? '' : '<p>Nobody has a rank here yet. Be the first.</p>'}<ol>${all.map(([row, its]) => pilotHtml(row, its)).join('')}</ol>`;
    this.#name($list.lastChild, all.map(([row]) => row.name));
    this.#shown = all.map(([row]) => row);
    this.#mark();
  }

  #flights(flights) {
    const now = Date.now();
    this.$list.innerHTML = `<ol class="flights">${flights.map((flight) => flightHtml(flight, this.courses.find((c) => c.id === flight.map), now)).join('')}</ol>`;
    for (const key of this.#open) this.#field(key);
  }

  #unfold(key) {
    if (!this.#open.delete(key)) this.#open.add(key);
    this.#field(key)?.scrollIntoView({ block: 'nearest' });
  }

  // Draws the six under a race, or takes them away again.
  #field(key) {
    const button = this.$list.querySelector(`[data-race="${key}"]`), flight = this.#known.get('me')?.flights.find((f) => keyOf(f) === key), open = this.#open.has(key);
    if (!button || !flight) return null;
    button.setAttribute('aria-expanded', open);
    if (!open) button.nextElementSibling?.remove();
    else {
      const list = document.createElement('ol');
      list.className = 'field-of';
      list.innerHTML = flight.field.map(racerHtml).join('');
      this.#name(list, flight.field.map(racerName));
      button.after(list);
    }
    return button.parentElement;
  }
}
