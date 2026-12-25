import { AWARDS, EMOTES, PHASES } from '../../net/protocol.js';
import { calm, onChange } from '../Hud.js';
import { keycap } from '../art.js';
import { escapeHtml, formatTime } from '../format.js';
import { payHtml } from '../pay.js';
import { chip, colourOf, crown } from './art.js';
import { cupTicks } from './Lobby.js';
import { cupRows, cupStory, ordinal, plural, raceRows, secondsLeft } from './logic.js';

// What the results show, by seconds since the phase began. A late arrival joins at the right moment.
const STEPS = [[0, 'race'], [3.6, 'points'], [5, 'cup'], [6.6, 'champion']];
const LENGTH = PHASES.results.ms / 1000;
const FLIGHT = 620, STAGGER = 55;
const SCRAPS = 46;

const raceRow = (row, player) => `<li class="tr" data-id="${Number(row.id)}">${chip(player)}<span class="tr-name">${escapeHtml(player.name)}</span>
  <span class="tr-time">${row.time === null ? 'DNF' : row.gap ? `+${row.gap.toFixed(2)}` : formatTime(row.time)}</span><b class="tr-gain">${row.gained ? `+${row.gained}` : ''}</b></li>`;
const cupRow = (row, player) => `<li class="tr" data-id="${Number(row.id)}">${chip(player)}<span class="tr-name">${escapeHtml(player.name)}<span class="tr-crown">${crown()}</span></span><b class="tr-total">${row.before}</b></li>`;
const places = (rows) => rows.map((_, i) => `<li class="tr-place" style="--at:${i}" aria-hidden="true">${i + 1}</li>`).join('');

// The race on the left, the cup on the right, and the middle free for the podium behind them.
export class Table {
  #key = null;
  #endsAt = null;
  #rows = [];
  #cup = {};
  #race = new Map();
  #totals = new Map();
  #step = null;
  #share = null;
  pay = null;   // what the race has paid: { earned, parts }

  // cue(name, amount): Lumens have come in, for a sound.
  constructor({ cue = () => {} } = {}) {
    this.cue = cue;
    this.el = document.createElement('section');
    this.el.className = 'screen table';
    this.el.setAttribute('aria-label', 'Race results');
    this.el.innerHTML = `
      <div class="scrim table-scrim"></div><div class="scraps" aria-hidden="true"></div>
      <div class="table-champ"><p class="champ-over"></p><h2 class="champ-name"></h2><p class="champ-line"></p></div>
      <div class="table-race"><div class="table-mine"></div><p class="table-pay pay"></p><ol class="trs"></ol><ul class="table-awards"></ul></div>
      <div class="table-cup"><header><h3></h3><span class="cup-ticks"></span></header><ol class="trs"></ol><p class="table-story"></p></div>
      <footer class="foot table-foot"><button class="link" data-act="race-leave">${keycap('Esc')}<span>Leave</span></button><button class="link table-next" data-act="race-ready" aria-pressed="false">${keycap('R')}<span>Continue</span></button><p class="when"><span class="when-text"></span><b></b></p></footer>`;
    this.$ = (selector) => this.el.querySelector(selector);
    this.set = { seconds: onChange((value) => { this.$('.when b').textContent = value ?? ''; }), pay: onChange((html) => { this.$('.table-pay').innerHTML = html; }) };
  }

  get items() { return [this.$('[data-act="race-ready"]'), this.$('[data-act="race-leave"]')]; }

  render(room, { me, courses, playerOf }) {
    this.#endsAt = room.endsAt;
    const ready = Boolean(room.players.find((p) => p.id === me)?.ready), next = this.$('.table-next');
    next.setAttribute('aria-pressed', ready);
    next.lastElementChild.textContent = ready ? 'Waiting for the others' : 'Continue';
    const key = `${room.code} ${room.round}`;
    if (key === this.#key) return;
    this.#key = key;
    const cup = this.#cup = room.cup, rows = this.#rows = raceRows(room), lead = cupRows(rows)[0], champ = playerOf(lead?.id);
    this.#step = this.#share = null;
    this.$('.table-mine').innerHTML = mineHtml(rows, me, playerOf, courses[room.map]?.name ?? '');
    this.$('.champ-over').textContent = lead?.id === me ? 'You win the cup' : 'Cup champion';
    this.$('.champ-name').textContent = champ.name;
    this.$('.champ-line').textContent = `${plural(lead?.after ?? 0, 'point')}, ${plural(lead?.wins ?? 0, 'win')}`;
    this.$('.table-champ').style.setProperty('--c', colourOf(champ.color));
    this.$('h3').textContent = cup.over ? 'Final cup table' : `Cup, race ${cup.race} of ${cup.of}`;
    this.$('.cup-ticks').innerHTML = cupTicks({ race: cup.race + (cup.over ? 1 : 0), of: cup.of });
    this.$('.when-text').textContent = cup.over ? 'New cup in' : 'Lobby opens in';
    this.#race = this.#list('.table-race .trs', rows, raceRow, playerOf);
    this.#totals = this.#list('.table-cup .trs', rows, cupRow, playerOf);
    for (const list of [this.#race, this.#totals]) list.get(me)?.classList.add('is-me');
    this.#totals.get(lead?.id)?.classList.toggle('is-champion', cup.over);
    this.#order(this.#race, rows);
    this.#order(this.#totals, cupRows(rows, 'before'));
    this.el.style.setProperty('--count', rows.length);
    this.#fit();
    this.$('.table-awards').innerHTML = (room.awards ?? []).filter((a) => AWARDS[a.kind]).map(({ id, kind }) => `<li>${chip(playerOf(id))}<b>${AWARDS[kind]}</b><span>${escapeHtml(playerOf(id).name)}</span><i>+1</i></li>`).join('');
    const story = cupStory(rows, me, cup);
    this.$('.table-story').innerHTML = story ? `${story.text} <b>${escapeHtml(playerOf(story.rival).name)}</b>. ${story.when}.` : '';
    this.el.dataset.step = 'race';
  }

  tick(now) {
    this.set.seconds(secondsLeft(this.#endsAt, now));
    this.set.pay(payHtml(this.pay));
    const elapsed = this.#endsAt === null ? LENGTH : LENGTH - (this.#endsAt - now) / 1000;
    const step = STEPS.filter(([at, name]) => at <= Math.max(0, elapsed) && (name !== 'champion' || this.#cup.over)).at(-1)[1];
    if (step !== this.#step) this.#enter(step);
    this.#climb(elapsed);
  }

  emote(id, index) {
    const node = this.#race.get(id);
    if (!node) return;
    const pop = Object.assign(document.createElement('span'), { className: 'tr-emote', textContent: EMOTES[index] ?? '' });
    node.append(pop);
    pop.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.5)', offset: 0.1 }, { opacity: 1, transform: 'scale(1.2)', offset: 0.85 }, { opacity: 0, transform: 'scale(1.2)' }], 2200).onfinish = () => pop.remove();
  }

  #list(selector, rows, html, playerOf) {
    const list = this.$(selector);
    list.innerHTML = places(rows) + rows.map((r) => html(r, playerOf(r.id))).join('');
    return new Map([...list.querySelectorAll('.tr')].map((node) => [Number(node.dataset.id), node]));
  }

  #order(nodes, rows) { rows.forEach((r, i) => nodes.get(r.id)?.style.setProperty('--at', i)); }

  // The name of a champion is as big as it can be without running into the chat.
  #fit() {
    const node = this.$('.champ-name');
    node.style.removeProperty('--fit');
    node.style.setProperty('--fit', Math.min(1, node.clientWidth / (node.scrollWidth || 1)) || 1);
  }

  #enter(step) {
    const seen = this.#step !== null, live = seen && !calm.matches;
    this.#step = step;
    this.el.dataset.step = step;
    if (step === 'points' && live) this.#fly();
    if (step === 'points' && seen && this.pay?.earned) this.cue('paid', this.pay.earned);
    if (step === 'cup' || step === 'champion') this.#order(this.#totals, cupRows(this.#rows));
    if (step === 'champion') this.#fit();
    this.$('.scraps').innerHTML = step === 'champion' && !calm.matches ? Array.from({ length: SCRAPS }, (_, i) =>
      `<i style="--c:${colourOf(i % 8)};--x:${(i * 61) % 100}%;--d:${((i * 37) % 23) / 10}s;--s:${0.7 + ((i * 13) % 9) / 10};--t:${2.6 + ((i * 7) % 11) / 5}s"></i>`).join('') : '';
  }

  // Each racer's points leave the race and land on their total.
  #fly() {
    const middle = (node) => { const r = node.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
    this.#rows.forEach(({ id }, i) => {
      const gain = this.#race.get(id).querySelector('.tr-gain'), from = middle(gain), to = middle(this.#totals.get(id).querySelector('.tr-total'));
      gain.animate([{ transform: 'none' }, { transform: `translate(${(to.x - from.x) / 2}px,${(to.y - from.y) / 2 - 40}px) scale(1.5)`, offset: 0.5 }, { transform: `translate(${to.x - from.x}px,${to.y - from.y}px)` }],
        { duration: FLIGHT, delay: i * STAGGER, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'both' }).onfinish = ({ target }) => { gain.style.opacity = 0; target.cancel(); };
    });
  }

  #climb(elapsed) {
    const late = elapsed - STEPS[1][0] - FLIGHT / 1000, share = Math.round(Math.min(1, Math.max(0, late / 0.5)) * 12) / 12;
    if (share === this.#share) return;
    this.#share = share;
    for (const row of this.#rows) this.#totals.get(row.id).querySelector('.tr-total').textContent = Math.round(row.before + (row.after - row.before) * share);
  }
}

function mineHtml(rows, me, playerOf, course) {
  const mine = rows.find((r) => r.id === me), first = rows[0], second = rows[1];
  const head = `<h2 class="table-course">${escapeHtml(course)}</h2>`;
  if (!mine) return `${head}<p class="table-winner">${escapeHtml(first ? playerOf(first.id).name : 'Nobody')}</p><p class="table-time"><span>wins the race</span></p>`;
  const gap = mine.gap ? `<span>${mine.gap.toFixed(2)} s behind ${escapeHtml(playerOf(first.id).name)}</span>` : second?.gap ? `<span class="ahead">Won by ${second.gap.toFixed(2)} s</span>` : '';
  return `${head}<p class="table-place">${mine.place}<small>${ordinal(mine.place)}</small></p>
    <p class="table-time">${mine.time === null ? '<span>Did not finish</span>' : `<b>${formatTime(mine.time)}</b>${gap}`}</p>`;
}
