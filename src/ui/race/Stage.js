import { ITEMS, PHASES, RANDOM_MAP } from '../../net/protocol.js';
import { TEAMS } from '../../net/ranked.js';
import { calm, onChange } from '../Hud.js';
import { bindKeycap, keycap } from '../art.js';
import { escapeHtml } from '../format.js';
import { teamMark } from '../ranked-art.js';
import { chip, mapPicture, tick } from './art.js';
import { cupTicks } from './Lobby.js';
import { REEL_CARDS, plural, reelAt, reelStart, tally, voteChoices } from './logic.js';

// One thing to know per race, in the order a new player needs them. Those marked `items` only matter with power-ups on.
const TIPS = [
  ['Hook a rival', 'Point at a racer ahead and hook them. You reel in and sling past.'],
  ['Perfect start', 'Hook right on GO for a flying start.'],
  ['Slipstream', 'Fly behind someone. Their wake fills your Flow.'],
  ['Relics', () => `Fly through one to get an item, then <span data-on="mouse pad">press <span data-bind-tip="item">${bindKeycap('item')}</span></span><span data-on="touch">tap the item button</span> to use it.`, 'items'],
  ['Ward', `${ITEMS.ward.line}. Keep one for the last stretch.`, 'items'],
  ['Falling behind', 'The further back you are, the better your relics.', 'items'],
];
// The same for Ranked, where some of the above does not hold.
const RANKED_TIPS = [
  ['The same relics for all', 'The first relic you take holds what everybody\u2019s first one holds. Luck stays at home.'],
  ['Nobody waits', 'There is no tailwind and no help for whoever is behind. What you fly is what you get.'],
  ['Perfect start', 'Hook right on GO for a flying start.'],
  ['Get home', 'Even last place beats leaving. Leaving costs more and nobody covers for you.'],
];
const TEAM_TIPS = [
  ['Formation', 'Stay within 50 metres of a teammate. You both fill Flow.'],
  ['No friendly fire', 'Your bolts and pulses pass your own side by.'],
  ['Every place counts', '10, 8, 6, 4, 2 and 1 point. Passing one racer moves the score by two.'],
  ['Hook a teammate', 'You sling past, and it costs them nothing.'],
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

  refreshKeys() {
    const slot = this.$('[data-bind-tip="item"]');
    if (slot) slot.innerHTML = bindKeycap('item');
  }

  render(room, { me, courses }) {
    const course = courses[room.map], drawing = room.phase === 'draw', key = `${room.code} ${room.round} ${room.map}`, tied = drawing && room.tied?.length > 1 ? room.tied : null;
    const fresh = key !== this.#key;
    this.#endsAt = room.endsAt;
    if (fresh) {
      this.#key = key;
      this.#ready.clear();
      this.$('.loaders').textContent = '';
      this.$('.stage-pic').innerHTML = mapPicture(course);
      this.$('.cup-ticks').innerHTML = room.ranked ? '' : cupTicks(room.cup);
      const tips = room.ranked ? (room.ranked.mode === 'team' ? TEAM_TIPS : RANKED_TIPS) : TIPS.filter(([, , needs]) => !needs || room.allows[needs]), [title, line] = tips[(Math.max(1, room.round) - 1) % tips.length];
      this.$('.tip b').textContent = title;
      this.$('.tip p').innerHTML = typeof line === 'function' ? line() : line;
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
    const side = room.players.find((p) => p.id === me)?.team ?? null;
    if (side !== null) this.$('.stage-why').innerHTML = `Ranked, you fly for <b class="stage-side ${side ? 'is-lunar' : 'is-solar'}">${teamMark(side)}${TEAMS[side].name}</b>`;
    else this.$('.stage-why').textContent = room.ranked ? 'Ranked, everyone for themselves' : this.#why(room, courses, tied);
    this.#paintReady(room, me);
  }

  tick(now) {
    const spin = this.#spin;
    if (!spin) return;
    const progress = this.#endsAt === null ? 1 : 1 - (this.#endsAt - now) / PHASES.draw.ms;
    const at = calm.matches ? REEL_CARDS : reelAt(progress), card = Math.round(at);
    this.set.strip(`translate3d(calc(var(--pitch) * ${-(at + HALF).toFixed(3)}),0,0)`);
    if (card === spin.card) return;
    this.$strip.children[spin.card + HALF]?.classList.remove('on');
    this.$strip.children[card + HALF]?.classList.add('on');
    spin.card = card;
    this.set.name(spin.names[(spin.start + card) % spin.names.length]);
  }

  #wind(room, courses) {
    const maps = room.tied, start = reelStart(maps.length, Math.max(0, maps.indexOf(room.map)));
    this.$strip.innerHTML = Array.from({ length: REEL_CARDS + 1 + HALF * 2 }, (_, i) =>
      `<span class="reel-card">${mapPicture(courses[maps[(start + i - HALF + maps.length * HALF) % maps.length]])}</span>`).join('');
    this.#spin = { start, card: null, names: maps.map((id) => courses[id]?.name ?? '') };
  }

  #unveil(fromReel) {
    const pic = this.$('.stage-pic'), from = fromReel ? 'polygon(33% 26%, 72% 26%, 67% 62%, 28% 62%)' : 'polygon(58% 0, 58% 0, 42% 100%, 42% 100%)';
    pic.animate([{ clipPath: from, opacity: 1 }, { clipPath: 'polygon(-10% 0, 120% 0, 110% 100%, -20% 100%)', opacity: 1 }], { duration: fromReel ? 520 : 620, easing: 'cubic-bezier(.6,0,.2,1)' });
    if (!fromReel) this.$('.stage-name').animate([{ opacity: 0, transform: 'translateX(-4rem) skewX(-14deg)' }, { opacity: 1, transform: 'none' }], { duration: 620, delay: 180, fill: 'backwards', easing: 'cubic-bezier(.12,.8,.2,1)' });
  }

  #why(room, courses, tied) {
    const { votes, leaders } = tally(room.players, voteChoices(room.maps));
    if (tied) {
      if (leaders.length === 1 && leaders[0] === RANDOM_MAP) return 'Random map draw';
      if (leaders.length > 1) {
        const names = leaders.map((id) => (id === RANDOM_MAP ? 'Random' : courses[id]?.name));
        return `A tie between ${leaders.length === 2 ? `${names[0]} and ${names[1]}` : `${leaders.length} ${leaders.includes(RANDOM_MAP) ? 'picks' : 'maps'}`}`;
      }
      return `A tie between ${tied.length === 2 ? tied.map((id) => courses[id]?.name).join(' and ') : `${tied.length} maps`}`;
    }
    const race = `Race ${room.cup.race} of ${room.cup.of}`;
    if (room.phase !== 'draw') return race;
    if (leaders.length === 1 && leaders[0] === RANDOM_MAP) return `${race}, picked at random`;
    const count = votes.get(room.map)?.length ?? 0;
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
