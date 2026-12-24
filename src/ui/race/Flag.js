import { levelAt, rankName } from '../../net/ranked.js';
import { bannerArt } from '../banners.js';
import { escapeHtml } from '../format.js';
import { crest, rankTone } from '../ranked-art.js';
import { crown, tick } from './art.js';

const STATES = { ready: `${tick()}Ready`, waiting: 'Not ready', racing: 'In a race', away: 'Away' };

/**
 * A pilot's banner as markup: their picture, name, level, and how high they stand. Everything in it is sized in em, so the
 * font size of the place it hangs in makes it large or small.
 * who: { name, color, look, banner, xp, ai }. rating: { elo, rank, placed }, with rank null while they are not placed.
 */
export function flagHtml(who, rating) {
  const { rank } = rating;
  return `<i class="flag-lines"></i><i class="flag-halo"></i>
    <div class="flag-cloth"><div class="flag-in">
      <div class="flag-sky">${bannerArt(who.banner, who)}</div>
      <div class="flag-low" style="--tier:${rankTone(rank)}"><p class="flag-rank">${rankName(rank)}</p>${crest(rank, rating)}<p class="flag-elo">${rank === null ? '' : rating.elo}</p></div>
      <i class="flag-shine"></i></div></div>
    <p class="flag-level"><span class="flag-crown">${crown()}</span><b>${who.ai ? 'AI' : levelAt(who.xp ?? 0).level}</b></p>
    <p class="flag-state"></p>
    <p class="flag-name"><span>${escapeHtml(who.name)}</span></p>
    <span class="flag-emote"></span>`;
}

// One that stays on the screen while the pilot changes something about it.
export class Flag {
  #drawn = null;

  constructor() {
    this.el = document.createElement('article');
    this.el.className = 'flag';
  }

  show(who, rating, { state = null, lead = false, me = false } = {}) {
    const { el } = this, { name, color, look, banner, xp } = who, drawn = JSON.stringify([name, color, look, banner, levelAt(xp ?? 0).level, rating.rank, rating.elo, rating.placed]);
    if (drawn !== this.#drawn) {
      this.#drawn = drawn;
      el.innerHTML = flagHtml(who, rating);
      el.dataset.state = '';
    }
    el.classList.toggle('is-lead', lead);
    el.classList.toggle('is-me', me);
    if (el.dataset.state === (state ?? '')) return;
    el.dataset.state = state ?? '';
    el.querySelector('.flag-state').innerHTML = STATES[state] ?? '';
  }

  get emote() { return this.el.querySelector('.flag-emote'); }
}
