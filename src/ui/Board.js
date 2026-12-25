import { slotOf } from '../game/save.js';
import { googleButton } from './art.js';
import { markBond } from './bond.js';
import { face } from './face.js';
import { formatScore } from './format.js';
import { arrow } from './race/art.js';
import { plural } from './race/logic.js';
import { boardPitch } from './standing.js';
import { WAYS, neighbour } from './steer.js';

const REST = 180;     // ms on a map before its times are fetched, for someone who holds the key down
const SCROLL = 150;   // px for one press of an arrow key

const rowHtml = ({ place, look, color, far }, mine) => `<li class="p${place}${mine ? ' is-me' : ''}${far ? ' is-far' : ''}"><b>${place}</b><i class="helm">${face({ look, color })}</i>
  <span class="board-name"></span>${mine ? '<small>You</small>' : ''}<span class="board-bond"></span><span class="board-value"></span></li>`;

// The leaderboard of one map, a sheet like Settings. What it has shown once stays on it while it looks for news.
export class Board {
  #known = new Map();   // the last answer for each slot
  #whose = null;
  #asked = 0;
  #busy = false;
  #timer = 0;
  #painted = null;
  #shown = [];          // the rows on the sheet

  constructor(host) {
    this.host = host;
    this.course = null;
    this.el = document.createElement('div');
    this.el.className = 'sheet board';
    this.el.inert = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Leaderboard');
    this.el.innerHTML = `<div class="sheet-in"><h2>Leaderboard</h2>
      <div class="board-map"><button class="turnto" data-act="board-turn" data-step="-1" aria-label="Map before">${arrow('back')}</button><b role="status"></b>
        <button class="turnto" data-act="board-turn" data-step="1" aria-label="Map after">${arrow('on')}</button><small></small></div>
      <div class="board-list" tabindex="-1"></div>
      <button class="row row-done" data-act="close"><span class="row-label">Done</span><kbd data-on="mouse">Esc</kbd></button></div>`;
    [this.$map, this.$count, this.$list] = ['.board-map b', '.board-map small', '.board-list'].map((s) => this.el.querySelector(s));
  }

  join({ account, friends, profile, save, courses }) {
    Object.assign(this, { account, friends, profile, save, courses });
    account.listen((what) => { if (this.on && (what === 'state' || this.#moved())) this.#load(); });
    friends.listen((what) => { if (this.on && what === 'lists') { this.#mark(); this.host.keep(); } });
  }

  get on() { return this.el.classList.contains('on'); }
  get items() { return [...this.el.querySelectorAll('button, .board-list')]; }
  get first() { return this.$list.querySelector('button:not(.bond)') ?? this.$list; }

  show(course) {
    this.course = course;
    this.$list.scrollTop = 0;
    this.#load();
  }

  turn(step) {
    const { courses } = this, at = courses.findIndex((c) => c.id === this.course.id);
    this.course = courses[(at + step + courses.length) % courses.length];
    this.$list.scrollTop = 0;
    this.#load({ wait: REST });
  }

  retry() { this.#load({ again: true }); }

  // Left and right change the map wherever the focus is. Up and down go through the list before they leave it, and past the
  // buttons in it, or a key too many would ask somebody to be friends.
  key(e, current) {
    const way = WAYS[e.code], { host, $list } = this;
    if (!way) return false;
    if (way === 'left' || way === 'right') this.turn(way === 'left' ? -1 : 1);
    else if ($list.contains(current) && this.#scroll(way === 'up' ? -1 : 1)) host.focus($list);
    else {
      const next = neighbour(host.items().filter((n) => !n.matches('.bond')), current.matches('.bond') ? $list : current, way);
      if (next) host.focus(next);
    }
    return true;
  }

  #scroll(by) {
    const { $list } = this, before = $list.scrollTop;
    $list.scrollTop += by * SCROLL;
    return Math.abs($list.scrollTop - before) > 1;
  }

  // Whether the player's own place is another one than on the sheet.
  #moved() {
    const now = this.account.placeOf(this.course), shown = this.#known.get(slotOf(this.course));
    return Boolean(now) && (now.place !== shown?.me?.place || now.of !== shown?.of);
  }

  #load({ wait = 0, again = false } = {}) {
    const { account } = this, asked = ++this.#asked;
    if (this.#whose !== account.id) { this.#known.clear(); this.#whose = account.id; }
    clearTimeout(this.#timer);
    this.#busy = again || account.id !== null || account.state === 'asking';
    this.#paint();
    if (!this.#busy) return;
    const ask = async () => {
      const { course } = this, late = () => asked !== this.#asked;
      if (again) await account.sync();
      if (late()) return;
      const said = await account.board(course);
      if (said && this.#whose === account.id) this.#known.set(slotOf(course), said);
      if (late()) return;
      this.#busy = false;
      this.#paint();
    };
    if (wait) this.#timer = setTimeout(ask, wait); else ask();
  }

  #paint() {
    const { account, course, $list } = this, { state, id } = account, known = this.#known.get(slotOf(course));
    const cut = !this.#busy && !known, busy = this.#busy && !known;
    this.$map.textContent = course.name;
    this.$count.textContent = !known ? '' : this.#failed ? 'No connection' : known.of ? plural(known.of, 'player') : '';
    this.el.classList.toggle('is-busy', this.#busy);
    const say = (text, more = '') => [`${text}${more}`, () => { $list.innerHTML = `<p></p>${more}`; $list.firstChild.textContent = text; }];
    const retry = '<button class="link" data-act="board-retry"><span>Try again</span></button>';
    const [key, draw] = state === 'none' ? say('This server has no leaderboards.')
      : id === null && state === 'out' ? say(boardPitch(account, course, this.#ready), googleButton())
        : busy ? say('Fetching the times.')
          : cut ? say(state === 'lost' ? 'No connection.' : 'The leaderboard is not answering.', retry)
            : known.of ? [`${course.id} ${JSON.stringify(known)}`, () => this.#rows(known)]
              : say(course.endless ? 'Nobody has flown this map yet. Be the first.' : 'Nobody has a time here yet. Be the first.');
    if (key === this.#painted) return;
    this.#painted = key;
    draw();
    if (this.on) this.host.keep();
  }

  // The last answer did not come, but there is an older one to look at.
  get #failed() { return !this.#busy && this.account.state !== 'in'; }

  // A guest's own best run, if it is one that goes up on signing in.
  get #ready() {
    const run = this.save.records[slotOf(this.course)];
    return run?.ghost?.length && !run.auto ? run.best : null;
  }

  // Who of them is a friend, and who could be asked.
  #mark() { [...this.$list.querySelectorAll('.board-bond')].forEach((node, i) => { const row = this.#shown[i]; if (row?.id) markBond(node, this.friends.bondOf(row.id), { id: row.id, name: row.name, act: 'friend-add' }); }); }

  // Names come from other players, so they are only ever set as text.
  #rows({ rows, me }) {
    const { profile, account, course, $list } = this, all = rows.map((row) => [row, row.id === account.id]);
    if (me && !all.some(([, mine]) => mine)) all.push([{ ...me, name: profile.name, look: profile.look, color: profile.color, far: true }, true]);
    $list.innerHTML = `<ol>${all.map(([row, mine]) => rowHtml({ ...row, place: Number(row.place) }, mine)).join('')}</ol>`;
    [...$list.firstChild.children].forEach((node, i) => {
      node.querySelector('.board-name').textContent = all[i][0].name;
      node.querySelector('.board-value').textContent = formatScore(course, all[i][0].value);
    });
    this.#shown = all.map(([row]) => row);
    this.#mark();
  }
}
