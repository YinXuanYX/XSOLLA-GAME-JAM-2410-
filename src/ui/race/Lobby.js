import { BOT_LEVELS, EMOTES, PHASES } from '../../net/protocol.js';
import { calm, onChange } from '../Hud.js';
import { keycap, slidersIcon } from '../art.js';
import { escapeHtml } from '../format.js';
import { chip, colourOf, mapPicture, tick } from './art.js';
import { lobbyStatus, seatsNote, secondsLeft, tally } from './logic.js';

const EMOTE_NAMES = ['Wave', 'Fire', 'Laugh', 'Wow', 'Devil', 'Trophy'];
export const emoteRow = () => EMOTES.map((glyph, i) =>
  `<button data-act="race-emote" data-emote="${i}" aria-label="${EMOTE_NAMES[i]}"><span>${glyph}</span><small data-on="mouse">${i + 1}</small></button>`).join('');

export const cupTicks = (cup) => Array.from({ length: cup.of }, (_, i) => `<i class="${i + 1 < cup.race ? 'done' : i + 1 === cup.race ? 'next' : ''}"></i>`).join('');

const cardHtml = (id, course) => `<button class="map" data-act="race-vote" data-map="${id}" aria-pressed="false">
  ${mapPicture(course)}
  <span class="map-in">
    <span class="map-top">${course?.race ? '<b class="map-new">New</b>' : ''}<span class="map-count"><small></small><b></b></span></span>
    <span class="map-votes"></span>
    <span class="map-name">${escapeHtml(course?.name ?? `Map ${id}`)}</span>
    <span class="map-line">${escapeHtml(course?.tagline ?? '')}</span>
  </span>
  <span class="map-mine">${tick()}Your vote</span></button>`;

const seatHtml = (p) => `<li class="seat" data-id="${Number(p.id)}">${chip(p)}<span class="seat-name"></span><span class="seat-tag"></span><span class="seat-emote"></span>
  <span class="seat-points"></span><span class="seat-ready" role="img">${tick()}</span></li>`;

export class Lobby {
  #seats = new Map();
  #votes = new Map();
  #cards = new Map();
  #maps = '';
  #endsAt = null;
  #fresh = true;

  constructor() {
    this.el = document.createElement('section');
    this.el.className = 'screen lobby';
    this.el.setAttribute('aria-label', 'Race lobby');
    this.el.innerHTML = `
      <div class="scrim lobby-scrim"></div>
      <header class="lobby-head">
        <h2>Vote for a map</h2>
        <p class="cup"><span class="cup-ticks"></span><span class="cup-text"></span></p>
        <p class="when"><span class="when-text"></span><b></b></p>
        <div class="time-bar"><i></i></div>
      </header>
      <div class="maps" role="group" aria-label="Maps"></div>
      <aside class="lobby-side">
        <div class="room-code"><p><small>Room code</small><b></b></p><button class="link" data-act="race-invite"><span></span></button></div>
        <ol class="seats" aria-label="Players"></ol>
        <p class="seats-note"></p>
        <div class="bots" role="radiogroup" aria-label="Bots"><span>Bots</span>${BOT_LEVELS.map((level) =>
          `<button role="radio" data-act="race-bots" data-bots="${level}"><span>${level[0].toUpperCase()}${level.slice(1)}</span></button>`).join('')}</div>
        <div class="emotes" role="group" aria-label="Emotes">${emoteRow()}</div>
        <div class="lobby-go">
          <button class="slab" data-act="race-ready" aria-pressed="false">${keycap('R')}${tick()}<span>Ready</span></button>
          <button class="link" data-act="race-start"><span>Start now</span></button>
        </div>
      </aside>
      <button class="link lobby-settings" data-act="settings" aria-label="Settings">${slidersIcon()}<span>Settings</span></button>
      <footer class="foot"><button class="link" data-act="race-leave">${keycap('Esc')}<span>Leave</span></button>
        <ul class="legend" data-on="mouse"><li><span class="keys">${['\u2190', '\u2191', '\u2193', '\u2192'].map(keycap).join('')}</span>Choose</li><li>${keycap('Enter')}Vote</li></ul></footer>`;
    const $ = (selector) => this.el.querySelector(selector);
    this.$ = $;
    const text = (selector) => onChange((value) => { $(selector).textContent = value; });
    this.set = {
      status: text('.when-text'),
      seconds: onChange((value) => { $('.when b').textContent = value ?? ''; this.el.classList.toggle('is-timed', value !== null); this.el.classList.toggle('is-soon', value !== null && value <= 5); }),
      bar: onChange((permille) => { $('.time-bar i').style.transform = `scaleX(${permille / 1000})`; }),
      cup: onChange((key) => { const [race, of] = key.split('/').map(Number); $('.cup-ticks').innerHTML = cupTicks({ race, of }); $('.cup-text').textContent = `Race ${race} of ${of}`; }),
      code: text('.room-code b'),
      invite: text('[data-act="race-invite"] span'),
      note: text('.seats-note'),
    };
  }

  get items() { return [...this.el.querySelectorAll('button')]; }
  card(id) { return this.#cards.get(id); }
  get first() { return this.#cards.values().next().value; }

  // A new visit draws everyone in place. After that every vote and every arrival moves.
  enter() { this.#fresh = true; }

  render(room, { me, courses }) {
    const host = room.host === me, maps = room.maps.join();
    if (maps !== this.#maps) {
      this.#maps = maps;
      this.#cards.clear();
      this.#votes.clear();
      this.$('.maps').innerHTML = room.maps.map((id) => cardHtml(id, courses[id])).join('');
      for (const node of this.$('.maps').children) this.#cards.set(Number(node.dataset.map), node);
    }
    this.el.classList.toggle('is-open', room.open);
    this.el.classList.toggle('is-host', host);
    this.#endsAt = room.endsAt;
    this.set.status(lobbyStatus(room, me));
    this.set.cup(`${room.cup.race}/${room.cup.of}`);
    this.set.code(room.code);
    this.set.note(seatsNote(room));
    this.#paintSeats(room, me);
    this.#paintVotes(room, me);
    for (const button of this.el.querySelectorAll('[data-bots]')) {
      button.setAttribute('aria-checked', button.dataset.bots === room.bots);
      button.hidden = !host;
    }
    this.$('.bots').hidden = !host;
    const ready = Boolean(room.players.find((p) => p.id === me)?.ready), slab = this.$('.slab');
    slab.setAttribute('aria-pressed', ready);
    this.$('[data-act="race-start"]').hidden = room.open || !host;
    this.#fresh = false;
  }

  tick(now) {
    this.set.seconds(secondsLeft(this.#endsAt, now));
    this.set.bar(this.#endsAt === null ? 0 : Math.round(Math.min(1, Math.max(0, this.#endsAt - now) / PHASES.lobby.ms) * 1000));
  }

  emote(id, index) {
    const node = this.#seats.get(id)?.querySelector('.seat-emote');
    if (!node) return;
    node.textContent = EMOTES[index] ?? '';
    node.getAnimations().forEach((a) => a.cancel());
    node.animate([
      { opacity: 0, transform: 'scale(.4)' },
      { opacity: 1, transform: 'scale(1.7) rotate(-9deg)', offset: 0.08, easing: 'cubic-bezier(.2,.8,.3,1)' },
      { opacity: 1, transform: 'scale(1.35) rotate(6deg)', offset: 0.16 },
      { opacity: 1, transform: 'scale(1.35)', offset: 0.85 },
      { opacity: 0, transform: 'scale(1.1) translateY(-.4em)' },
    ].map((f) => (calm.matches ? { opacity: f.opacity, offset: f.offset } : f)), { duration: 2600 });
  }

  #paintSeats(room, me) {
    const list = this.$('.seats'), gone = new Set(this.#seats.keys());
    room.players.forEach((p, i) => {
      let node = this.#seats.get(p.id);
      const face = `${p.color} ${p.name}`;
      if (!node || node.dataset.face !== face) {
        const fresh = document.createElement('ol');
        fresh.innerHTML = seatHtml(p);
        const next = fresh.firstElementChild;
        next.dataset.face = face;
        if (node) node.replaceWith(next);
        else if (!this.#fresh && !calm.matches) next.animate([{ opacity: 0, transform: 'translateX(2rem)' }, {}], { duration: 380, easing: 'cubic-bezier(.12,.8,.2,1)' });
        this.#seats.set(p.id, node = next);
        node.querySelector('.seat-name').textContent = p.name;
      }
      gone.delete(p.id);
      node.classList.toggle('is-me', p.id === me);
      node.classList.toggle('is-ready', p.ready);
      node.classList.toggle('is-away', !p.online);
      const tag = !p.online ? 'Away' : p.bot ? 'Bot' : p.id !== me ? (p.id === room.host ? 'Host' : '') : p.id === room.host ? '<i>You, </i>Host' : 'You';
      if (node.dataset.tag !== tag) node.children[2].innerHTML = node.dataset.tag = tag;
      const points = room.cup.race > 1 || p.points ? `${p.points}` : '';
      if (node.children[4].textContent !== points) node.children[4].textContent = points;
      node.lastElementChild.setAttribute('aria-label', p.ready ? 'Ready' : 'Not ready');
      if (list.children[i] !== node) list.insertBefore(node, list.children[i] ?? null);
    });
    for (const id of gone) { this.#seats.get(id).remove(); this.#seats.delete(id); }
  }

  #paintVotes(room, me) {
    const { votes, top, leaders } = tally(room.players, room.maps), mine = room.players.find((p) => p.id === me);
    const seen = new Set();
    for (const p of room.players) {
      const card = this.#cards.get(p.vote), was = this.#votes.get(p.id);
      seen.add(p.id);
      if (was && (!card || was.map !== p.vote || was.face !== `${p.color} ${p.name}`)) { was.node.remove(); this.#votes.delete(p.id); }
      if (!card || this.#votes.has(p.id)) continue;
      const holder = document.createElement('span');
      holder.innerHTML = chip(p);
      const node = holder.firstElementChild;
      card.querySelector('.map-votes').append(node);
      this.#votes.set(p.id, { map: p.vote, node, face: `${p.color} ${p.name}` });
      if (!this.#fresh) this.#land(node, card);
    }
    for (const [id, vote] of this.#votes) if (!seen.has(id)) { vote.node.remove(); this.#votes.delete(id); }
    for (const [id, card] of this.#cards) {
      const count = votes.get(id).length, leads = leaders.includes(id), picked = mine?.vote === id;
      card.classList.toggle('is-leader', leads);
      card.classList.toggle('is-mine', picked);
      card.setAttribute('aria-pressed', picked);
      const label = !leads ? '' : leaders.length > 1 ? 'Tied' : 'Leading', number = count ? String(count) : '';
      const [small, big] = card.querySelector('.map-count').children;
      if (small.textContent !== label) small.textContent = label;
      if (big.textContent !== number) big.textContent = number;
    }
    this.el.classList.toggle('has-votes', top > 0);
    if (mine) this.$('.maps').style.setProperty('--c', colourOf(mine.color));
  }

  // A vote drops on the card and the card feels it.
  #land(node, card) {
    if (calm.matches) return;
    node.animate([
      { opacity: 0, transform: 'translateY(-3.4rem) scale(2.2) rotate(-14deg)' },
      { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.5, easing: 'cubic-bezier(.2,.7,.4,1)' },
      { transform: 'translateY(-.35rem) scale(1.12)', offset: 0.72 },
      { transform: 'none' },
    ], { duration: 460, easing: 'cubic-bezier(.6,0,.9,.6)' });
    card.querySelector('.map-in').animate([{ transform: 'none' }, { transform: 'translateY(.3rem)', offset: 0.35 }, { transform: 'none' }], { duration: 300, delay: 210, easing: 'ease-out', composite: 'add' });
    card.querySelector('.pic').animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.5)', offset: 0.2 }, { filter: 'brightness(1)' }], { duration: 420, delay: 215 });
  }
}

