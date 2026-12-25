import { TEAM_POINTS } from '../net/ranked.js';
import { keycap } from './art.js';
import { GUIDE, modeName, rungs } from './ladder-logic.js';
import './ladder.css';
import { crest, rankTone } from './ranked-art.js';
import { WAYS } from './steer.js';

const SCROLL = 150;   // px for one press of an arrow key

const rungHtml = ({ mine, name, tier, rank, from, placed, next }, mode) => `<li class="rung${mine ? ' is-me' : ''}" style="--i:${tier};--tone:${rankTone(rank)}">${crest(rank, { placed })}
  <p><b>${name}</b>${mine ? `<small>${next}</small>` : ''}</p><p><b>${from ?? ''}</b>${mine ? `<small>You, ${modeName(mode)}</small>` : ''}</p></li>`;
const partHtml = ([name, text, more = '']) => `<section><h3>${name}</h3><p>${text}</p>${more}</section>`;

// How Ranked works, on one sheet: what there is to climb and where the pilot is on it, and in a sentence each what moves them.
export class Guide {
  constructor(host) {
    this.host = host;
    this.el = document.createElement('div');
    this.el.className = 'sheet how';
    this.el.inert = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'How Ranked works');
    this.el.innerHTML = `<div class="sheet-in"><h2>How Ranked works</h2><p class="how-line">${GUIDE.rank}</p>
      <div class="how-in" tabindex="-1"><ol class="rungs"></ol>
        <div class="how-parts">${[
          [modeName('solo'), GUIDE.solo],
          [modeName('team'), GUIDE.team, `<ol class="how-points" aria-label="Points from first to last">${TEAM_POINTS.map((n) => `<li><b>${n}</b></li>`).join('')}</ol>`],
          ['The same for everybody', `${GUIDE.same} <span data-on="touch pad">${GUIDE.touch}</span>`], ['AI racers', GUIDE.ai], ['The shield', GUIDE.shield], ['Leaving a race', GUIDE.leaving],
        ].map(partHtml).join('')}</div></div>
      <button class="row row-done" data-act="close"><span class="row-label">Done</span>${keycap('Esc')}</button></div>`;
    [this.$in, this.$rungs, this.$done] = ['.how-in', '.rungs', '.row-done'].map((s) => this.el.querySelector(s));
  }

  get on() { return this.el.classList.contains('on'); }
  get #long() { return this.$in.scrollHeight > this.$in.clientHeight + 1; }
  // Where all of it fits there is nothing to do but to leave.
  get items() { return this.#long ? [this.$in, this.$done] : [this.$done]; }
  get first() { return this.items[0]; }

  // rating: the pilot's own in that mode, or null while nobody knows it.
  show(rating, mode) {
    this.$rungs.innerHTML = rungs(rating).map((rung) => rungHtml(rung, mode)).join('');
    this.$in.scrollTop = 0;
  }

  key(e, current) {
    const way = WAYS[e.code], { $in, $done } = this;
    if (!way) return false;
    if (way === 'left' || way === 'right') return true;
    const before = $in.scrollTop;
    if (current === $in) $in.scrollTop += way === 'up' ? -SCROLL : SCROLL;
    if (current === $in && way === 'down' && Math.abs($in.scrollTop - before) < 1) this.host.focus($done);
    if (current === $done && way === 'up') this.host.focus(this.first);
    return true;
  }
}
