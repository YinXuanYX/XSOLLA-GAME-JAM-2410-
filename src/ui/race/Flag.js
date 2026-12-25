import { BANNERS, cleanBanner } from '../../net/banners.js';
import { levelAt, rankName } from '../../net/ranked.js';
import { bannerArt, bannerTones } from '../banners.js';
import { escapeHtml } from '../format.js';
import { crest, rankTone } from '../ranked-art.js';
import { crown, tick } from './art.js';

const STATES = { ready: `${tick()}Ready`, waiting: 'Not ready', racing: 'In a race', away: 'Away' };

// The metalwork on the edge of a banner, the more of it the rarer the banner is. The right half, in a box of 310 by 660 like
// the flag itself, 20 to the em. `currentColor` is the metal in the light, and the shape in front of it the jewel.
const cut = (d, name = '') => `<path d="${d}"${name && ` class="frame-${name}"`}/>`;
const FRAMES = {
  rare: cut('M312-4H236L250 8H291L302 19V62L314 74V16L300-4z') + cut('M236-4H300L314 16V74L311 71V18L298-1H240z', 'lit') + cut('M250 8H291L302 19V62L299 59V21L289 11H254z', 'low') + cut('M298 9L307 18V36L289 18z', 'gem') + cut('M298 9L307 18 296 25 289 18z', 'glint'),
  epic: cut('M304-8H214L232 8H291L302 19V104L320 122V14z') + cut('M214-8H304L320 14V122L316 118V16L301-4H219z', 'lit') + cut('M232 8H291L302 19V104L298 100V21L288 12H237z', 'low') + cut('M299 5L311 18V48L282 18z', 'gem') + cut('M299 5L311 18 293 30 282 18z', 'glint')
    + cut('M302 300L322 318 316 366 302 380z') + cut('M302 300L322 318 316 366 313 369 318 320 302 305z', 'lit') + cut('M306 324L313 332 311 354 306 360z', 'gem'),
  legendary: cut('M322-14H262L238-2 196-8 222 10H290L302 22V128L326 150 319 104 334 60 322 40 329 14z') + cut('M196-8L238-2 262-14H322L329 14 322 40 334 60 319 104 326 150 321 145 314 104 328 60 316 40 323 14 317-9H264L240 3 204-3z', 'lit') + cut('M222 10H290L302 22V128L297 123V24L287 15H229z', 'low') + cut('M300 1L315 18V56L278 18z', 'gem') + cut('M300 1L315 18 292 33 278 18z', 'glint')
    + cut('M302 286L330 306 318 326 328 350 316 372 302 392z') + cut('M302 286L330 306 318 326 328 350 316 372 311 377 322 350 312 326 322 307 302 292z', 'lit') + cut('M305 314L314 338 305 364z', 'gem') + cut('M302 520L320 540 302 584 240 636 262 604 302 568z') + cut('M302 520L320 540 302 584 240 636 248 624 298 581 314 541 302 527z', 'lit') + cut('M155 680L136 650H155z') + cut('M155 670L145 654H155z', 'gem'),
};
const frame = (rarity) => { const half = FRAMES[rarity]; return half ? `<svg class="flag-frame" viewBox="0 0 310 660" aria-hidden="true"><g>${half}</g><g transform="matrix(-1 0 0 1 310 0)">${half}</g></svg>` : ''; };

/**
 * A pilot's banner as markup: their picture, name, level, and how high they stand. Everything in it is sized in em, so the
 * font size of the place it hangs in makes it large or small.
 * who: { name, color, look, banner, xp, ai }. rating: { elo, rank, placed }, with rank null while they are not placed.
 */
export function flagHtml(who, rating) {
  const { rank } = rating, { rarity } = BANNERS.find((b) => b.id === cleanBanner(who.banner)), tones = bannerTones(who.banner);
  return `<i class="flag-lines"></i><i class="flag-halo"></i>
    <div class="flag-cloth is-${rarity}"><div class="flag-in">
      <div class="flag-sky">${bannerArt(who.banner, who)}</div>
      <div class="flag-low" style="--tier:${rankTone(rank)}${tones ? `;--low:${tones[0]} 15%,${tones[1]} 48%,${tones[2]}` : ''}"><p class="flag-rank">${rankName(rank)}${rank === null ? '' : `<b>${rating.elo}</b>`}</p>${crest(rank, rating)}</div>
      <i class="flag-shine"></i></div></div>${frame(rarity)}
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

  clear() { this.#drawn = null; this.el.innerHTML = ''; }

  get emote() { return this.el.querySelector('.flag-emote'); }
}
