import { ITEMS, PHASES } from '../../net/protocol.js';
import { calm, onChange } from '../Hud.js';
import { keycap } from '../art.js';
import { escapeHtml } from '../format.js';
import { chip, mapPicture, tick } from './art.js';
import { cupTicks } from './Lobby.js';
import { plural, reelAt, reelLength, tally } from './logic.js';

// One thing to know per race, in the order a new player needs them.
const TIPS = [
  ['Hook a rival', 'Point at a racer ahead and hook them. You reel in and sling past.'],
  ['Perfect start', 'Hook right on GO for a flying start.'],
  ['Slipstream', 'Fly behind someone. Their wake fills your Flow.'],
  ['Relics', `Fly through one to get an item, then <span data-on="mouse">press ${keycap('C')}</span><span data-on="touch">tap the item button</span> to use it.`],
  ['Ward', `${ITEMS.ward.line}. Keep one for the last stretch.`],
  ['Falling behind', 'The further back you are, the better your relics.'],
];
const HALF = 2; // cards drawn past each end of the reel, so it never runs dry

// The draw and the title card share one screen, so the winning map grows into its own title.
export class Stage {
  #key = null;
  #spin = null;
  #endsAt = null;
  #ready = new Map();

  constructor() {
    this.el = document.createElement('section');
    this.el.className = 'screen stage';
    this.el.setAttribute('aria-label', 'Next map');
    this.el.innerHTML = `
      <div class="stage-pic"></div><div class="stage-shade"></div>
      <div class="reel" aria-hidden="true"><div class="reel-strip"></div><div class="reel-frame"></div></div>
      <div class="stage-in">
        <p class="stage-over"><span class="cup-ticks"></span><span class="stage-why"></span></p>
        <h2 class="stage-name"></h2>
        <p class="stage-line"></p>
      </div>
      <div class="stage-low">
        <div class="tip"><b></b><p></p></div>
        <div class="loading"><p class="loading-text"></p><ul class="loaders"></ul></div>
      </div>
      <button class="link stage-leave" data-act="race-leave">${keycap('Esc')}<span>Leave</span></button>`;
    this.$ = (selector) => this.el.querySelector(selector);
    this.$strip = this.$('.reel-strip');
    this.set = {
      name: onChange((name) => { this.$('.stage-name').textContent = name; }),
      strip: onChange((transform) => { this.$strip.style.transform = transform; }),
      loading: onChange((text) => { this.$('.loading-text').textContent = text; }),
    };
  }

  get items() { return [this.$('.stage-leave')]; }

  // Returns true when a new map has come up.
  render(room, { me, courses }) {
    const course = courses[room.map], drawing = room.phase === 'draw', key = `${room.round} ${room.map}`, tied = drawing && room.tied?.length > 1 ? room.tied : null;
    const fresh = key !== this.#key;
    this.#endsAt = room.endsAt;
    if (fresh) {
      this.#key = key;
      this.#ready.clear();
      this.$('.loaders').textContent = '';
      this.$('.stage-pic').innerHTML = mapPicture(course);
      this.$('.cup-ticks').innerHTML = cupTicks(room.cup);
      const [title, line] = TIPS[(Math.max(1, room.round) - 1) % TIPS.length];
      this.$('.tip b').textContent = title;
      this.$('.tip p').innerHTML = line;
      this.$('.stage-line').textContent = course?.tagline ?? '';
    }
    if (tied && !this.#spin) this.#wind(room, courses);
    const settle = !tied && this.#spin;
    this.el.dataset.view = tied ? 'reel' : drawing ? 'won' : 'load';
    if (!tied) {
      this.#spin = null;
      this.set.name(course?.name ?? '');
      if ((settle || (fresh && drawing)) && !calm.matches) this.#unveil(Boolean(settle));
    }
    this.$('.stage-why').textContent = this.#why(room, courses, tied);
    this.#paintReady(room, me);
    return fresh;
  }

  // Calls `ticked(progress)` each time the reel passes to another card.
  tick(now, ticked) {
    const spin = this.#spin;
    if (!spin) return;
    const progress = this.#endsAt === null ? 1 : 1 - (this.#endsAt - now) / PHASES.draw.ms;
    const at = calm.matches ? reelLength(spin.maps.length, spin.winner) : reelAt(progress, spin.maps.length, spin.winner), card = Math.round(at);
    this.set.strip(`translate3d(${(-(at + HALF) * spin.pitch).toFixed(1)}px,0,0)`);
    if (card === spin.card) return;
    this.$strip.children[spin.card + HALF]?.classList.remove('on');
    this.$strip.children[card + HALF]?.classList.add('on');
    if (spin.card !== null) ticked(Math.min(1, Math.max(0, progress)));
    spin.card = card;
    this.set.name(spin.names[card % spin.maps.length]);
  }

  resize() { if (this.#spin) this.#spin.pitch = this.#pitch(); }

  #pitch() {
    const [a, b] = this.$strip.children;
    return b.offsetLeft - a.offsetLeft;
  }

  #wind(room, courses) {
    const maps = room.tied, winner = Math.max(0, maps.indexOf(room.map)), length = reelLength(maps.length, winner);
    this.$strip.innerHTML = Array.from({ length: length + 1 + HALF * 2 }, (_, i) =>
      `<span class="reel-card">${mapPicture(courses[maps[(i - HALF + maps.length * HALF) % maps.length]])}</span>`).join('');
    this.#spin = { maps, winner, card: null, names: maps.map((id) => courses[id]?.name ?? ''), pitch: this.#pitch() };
  }

  #unveil(fromReel) {
    const pic = this.$('.stage-pic'), from = fromReel ? 'polygon(33% 26%, 72% 26%, 67% 62%, 28% 62%)' : 'polygon(58% 0, 58% 0, 42% 100%, 42% 100%)';
    pic.animate([{ clipPath: from, opacity: 1 }, { clipPath: 'polygon(-10% 0, 120% 0, 110% 100%, -20% 100%)', opacity: 1 }], { duration: fromReel ? 520 : 620, easing: 'cubic-bezier(.6,0,.2,1)' });
    if (!fromReel) this.$('.stage-name').animate([{ opacity: 0, transform: 'translateX(-4rem) skewX(-14deg)' }, { opacity: 1, transform: 'none' }], { duration: 620, delay: 180, fill: 'backwards', easing: 'cubic-bezier(.12,.8,.2,1)' });
  }

  #why(room, courses, tied) {
    if (tied) return `A tie between ${tied.length === 2 ? tied.map((id) => courses[id]?.name).join(' and ') : `${tied.length} maps`}`;
    const race = `Race ${room.cup.race} of ${room.cup.of}`;
    if (room.phase !== 'draw') return race;
    const { votes } = tally(room.players, room.maps), count = votes.get(room.map)?.length ?? 0;
    return count ? `${race}, picked with ${plural(count, 'vote')}` : `${race}, picked by lot`;
  }

  #paintReady(room, me) {
    const list = this.$('.loaders'), racers = room.players.filter((p) => p.racing || p.id === me);
    for (const p of racers) {
      let node = this.#ready.get(p.id);
      if (!node) {
        const holder = document.createElement('ul');
        holder.innerHTML = `<li>${chip(p)}<span>${escapeHtml(p.name)}</span>${tick()}</li>`;
        this.#ready.set(p.id, node = holder.firstElementChild);
        list.append(node);
      }
      node.classList.toggle('is-ready', Boolean(p.ready));
    }
    const waiting = racers.filter((p) => !p.ready), mine = waiting.some((p) => p.id === me);
    this.set.loading(!waiting.length ? 'Everyone is ready' : mine ? 'Building the map' : waiting.length === 1 ? `Waiting for ${waiting[0].name}` : `Waiting for ${waiting.length} racers`);
  }
}
