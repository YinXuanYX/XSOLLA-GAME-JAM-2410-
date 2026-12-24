import { PHASES } from '../../net/protocol.js';
import { TEAMS } from '../../net/ranked.js';
import { onChange } from '../Hud.js';
import { escapeHtml } from '../format.js';
import { teamMark } from '../ranked-art.js';
import { mapPicture } from './art.js';
import { flagHtml } from './Flag.js';

const SIDES = ['is-solar', 'is-lunar'];

// Match found: everybody's banner, and the map behind them. Two sides, or one row of six.
export class Faceoff {
  #key = null;

  constructor() {
    this.el = document.createElement('section');
    this.el.className = 'screen faceoff';
    this.el.setAttribute('aria-label', 'Match found');
    this.el.innerHTML = `<div class="faceoff-pic"></div><div class="faceoff-shade"></div>
      <div class="faceoff-head"><i class="hookline hookline-red"></i><i class="hookline hookline-blue"></i><h2>Match found</h2></div>
      <div class="faceoff-field"></div>
      <div class="faceoff-map"><p></p><h3></h3></div><i class="faceoff-bar"><i></i></i>`;
    this.$ = (selector) => this.el.querySelector(selector);
    this.set = { bar: onChange((permille) => { this.$('.faceoff-bar i').style.transform = `scaleX(${permille / 1000})`; }) };
  }

  get items() { return []; }

  render(room, { me, courses }) {
    const { mode, racers } = room.ranked, course = courses[room.map];
    this.endsAt = room.endsAt;
    if (room.code === this.#key) return;
    this.#key = room.code;
    this.el.dataset.mode = mode;
    this.$('.faceoff-pic').innerHTML = mapPicture(course);
    this.$('.faceoff-map h3').textContent = course?.name ?? '';
    this.$('.faceoff-map p').textContent = mode === 'team' ? 'Team 3v3 on' : 'Solo on';
    const mine = racers.find((r) => r.id === me), order = [...racers].sort((a, b) => room.grid.indexOf(a.id) - room.grid.indexOf(b.id));
    // They wear the one colour they will have in the air.
    const flags = (list) => list.map((r, i) => `<article class="flag${r.id === me ? ' is-me is-hero' : ''}" style="--i:${i}">${flagHtml({ ...r, look: { ...r.look, duo: false } }, r)}</article>`).join('');
    this.$('.faceoff-field').innerHTML = mode === 'solo' ? `<div class="faceoff-row">${flags(order)}</div>` : TEAMS.map(({ name }, team) =>
      `<section class="faceoff-side ${SIDES[team]}"><header>${teamMark(team)}<b>${escapeHtml(name)}</b>${mine?.team === team ? '<small>Your side</small>' : ''}</header><div class="faceoff-row">${flags(order.filter((r) => r.team === team))}</div></section>`).join('');
  }

  tick(now) { this.set.bar(Math.round(Math.min(1, Math.max(0, (this.endsAt - now) / PHASES.found.ms)) * 1000)); }
}
