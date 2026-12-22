import { EMOTES, PHASES } from '../../net/protocol.js';
import { calm, onChange } from '../Hud.js';
import { keycap } from '../art.js';
import { escapeHtml, formatTime } from '../format.js';
import { chip, colourOf, crown } from './art.js';
import { cupTicks } from './Lobby.js';
import { cupRows, ordinal, plural, raceRows, secondsLeft } from './logic.js';

// What the results screen shows, by seconds since the phase began. A late arrival joins at the right moment.
const STEPS = [[0, 'race'], [3.8, 'points'], [5.2, 'cup'], [6.8, 'champion']];
const LENGTH = PHASES.results.ms / 1000;
const SCRAPS = 46;

const rowHtml = (row, player) => `<li class="tr" data-id="${row.id}">
  ${chip(player)}<span class="tr-name">${escapeHtml(player.name)}</span><span class="tr-crown">${crown()}</span>
  <span class="tr-time">${row.time === null ? 'Not home' : formatTime(row.time)}</span><span class="tr-gap">${row.gap === null ? '' : row.gap ? `+${row.gap.toFixed(2)}` : ''}</span>
  <span class="tr-gain">${row.gained ? `+${row.gained}` : ''}</span><b class="tr-total">${row.before}</b></li>`;

const big = (place) => `${place}<small>${ordinal(place)}</small>`;

export class Table {
  #key = null;
  #endsAt = null;
  #rows = [];
  #cup = [];
  #nodes = new Map();
  #over = false;
  #step = null;
  #count = null;

  constructor() {
    this.el = document.createElement('section');
    this.el.className = 'screen table';
    this.el.setAttribute('aria-label', 'Race results');
    this.el.innerHTML = `
      <div class="scrim scrim-results"></div><div class="scraps" aria-hidden="true"></div>
      <div class="table-main"></div>
      <div class="table-champ"><i class="hookline hookline-red"></i><i class="hookline hookline-blue"></i><p class="champ-over"></p><h2 class="champ-name"></h2><p class="champ-line"></p></div>
      <div class="table-side"><header><h3></h3><span class="cup-ticks"></span></header><ol class="trs"></ol></div>
      <footer class="foot table-foot"><button class="link" data-act="race-leave">${keycap('Esc')}<span>Leave</span></button><p class="when"><span class="when-text"></span><b></b></p></footer>`;
    this.$ = (selector) => this.el.querySelector(selector);
    this.set = {
      seconds: onChange((value) => { this.$('.when b').textContent = value ?? ''; }),
      title: onChange((value) => { this.$('.table-side h3').textContent = value; }),
    };
  }

  get items() { return [this.$('[data-act="race-leave"]')]; }

  render(room, { me, courses, playerOf }) {
    this.#endsAt = room.endsAt;
    if (!room.results || room.round === this.#key) return;
    this.#key = room.round;
    const { cup } = room, rows = this.#rows = raceRows(room);
    this.#cup = cupRows(rows);
    this.#over = cup.over;
    this.#step = null;
    this.#count = null;
    this.cupInfo = cup;
    const mine = rows.find((r) => r.id === me), first = rows[0], champ = playerOf(this.#cup[0]?.id);
    this.$('.table-main').innerHTML = `
      <h2 class="res-course">${escapeHtml(courses[room.map]?.name ?? '')}</h2>
      ${mine ? `<p class="table-place">${big(mine.place)}</p>
        <p class="table-time">${mine.time === null ? 'Not home in time' : `<b>${formatTime(mine.time)}</b>${mine.gap ? `<span>+${mine.gap.toFixed(2)} behind ${escapeHtml(playerOf(first.id).name)}</span>` : rows[1]?.gap ? `<span class="ahead">Won by ${rows[1].gap.toFixed(2)}</span>` : ''}`}</p>
        <p class="table-gain">${plural(mine.gained, 'point')}</p>`
      : `<p class="table-place table-winner">${escapeHtml(first ? playerOf(first.id).name : '')}</p><p class="table-time"><b>wins the race</b></p>`}`;
    this.$('.champ-over').textContent = this.#cup[0]?.id === me ? 'You win the cup' : 'Cup champion';
    this.$('.champ-name').textContent = champ.name;
    this.$('.champ-name').classList.toggle('is-long', champ.name.length > 9);
    this.$('.champ-line').textContent = `${plural(this.#cup[0]?.after ?? 0, 'point')}, ${plural(this.#cup[0]?.wins ?? 0, 'win')}`;
    this.$('.table-champ').style.setProperty('--c', colourOf(champ.color));
    this.$('.cup-ticks').innerHTML = cupTicks({ race: cup.race + (cup.over ? 1 : 0), of: cup.of });
    this.$('.when-text').textContent = cup.over ? 'New cup in' : 'Next vote in';
    const list = this.$('.trs');
    list.innerHTML = rows.map((_, i) => `<li class="tr-place" style="--at:${i}" aria-hidden="true">${i + 1}</li>`).join('') + rows.map((r) => rowHtml(r, playerOf(r.id))).join('');
    list.style.setProperty('--count', rows.length);
    this.#nodes = new Map([...list.querySelectorAll('.tr')].map((node) => [Number(node.dataset.id), node]));
    this.#nodes.get(me)?.classList.add('is-me');
    this.#nodes.get(this.#cup[0]?.id)?.classList.toggle('is-champion', cup.over);
    this.#order(rows);
  }

  tick(now) {
    this.set.seconds(secondsLeft(this.#endsAt, now));
    const elapsed = this.#endsAt === null ? LENGTH : LENGTH - (this.#endsAt - now) / 1000;
    const step = STEPS.filter(([at, name]) => at <= Math.max(0, elapsed) && (name !== 'champion' || this.#over)).at(-1)[1];
    if (step !== this.#step) this.#enter(step);
    this.#climb(elapsed);
  }

  emote(id, index) {
    const node = this.#nodes.get(id);
    if (!node) return;
    const pop = Object.assign(document.createElement('span'), { className: 'tr-emote', textContent: EMOTES[index] ?? '' });
    node.append(pop);
    pop.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.5)', offset: 0.1 }, { opacity: 1, transform: 'scale(1.2)', offset: 0.85 }, { opacity: 0, transform: 'scale(1.2)' }], 2200).onfinish = () => pop.remove();
  }

  #enter(step) {
    const { race, of } = this.cupInfo ?? { race: 1, of: 1 };
    this.#step = step;
    this.el.dataset.step = step;
    const cup = step === 'cup' || step === 'champion';
    this.set.title(cup ? (this.#over ? 'Final cup table' : `Cup after race ${race} of ${of}`) : `Race ${race} of ${of}`);
    this.#order(cup ? this.#cup : this.#rows);
    this.$('.scraps').innerHTML = step === 'champion' && !calm.matches ? Array.from({ length: SCRAPS }, (_, i) =>
      `<i style="--c:${colourOf(i % 8)};--x:${((i * 61) % 100)}%;--d:${((i * 37) % 23) / 10}s;--s:${0.7 + ((i * 13) % 9) / 10};--t:${2.6 + ((i * 7) % 11) / 5}s"></i>`).join('') : '';
  }

  #order(rows) { rows.forEach((r, i) => this.#nodes.get(r.id)?.style.setProperty('--at', i)); }

  // The gained points run into the totals while the numbers fly across.
  #climb(elapsed) {
    const share = Math.round(Math.min(1, Math.max(0, (elapsed - STEPS[1][0] - 0.35) / 0.7)) * 20) / 20;
    if (share === this.#count) return;
    this.#count = share;
    for (const row of this.#rows) this.#nodes.get(row.id).querySelector('.tr-total').textContent = Math.round(row.before + (row.after - row.before) * share);
  }
}
