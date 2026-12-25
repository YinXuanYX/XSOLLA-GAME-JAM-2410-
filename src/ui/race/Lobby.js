import { BOT_LEVELS, EMOTES, PHASES, RANDOM_MAP, SEATS } from '../../net/protocol.js';
import { calm, onChange } from '../Hud.js';
import { keycap, slidersIcon } from '../art.js';
import { markBond } from '../bond.js';
import { callHtml, copies, onlineHtml, paintOnline, plus } from '../crew-art.js';
import { escapeHtml } from '../format.js';
import { face } from '../face.js';
import { chip, colourOf, mapPicture, randomPicture, tick } from './art.js';
import { lobbyNext, seating, secondsLeft, tally, voteChoices } from './logic.js';

export const cupTicks = (cup) => Array.from({ length: cup.of }, (_, i) => `<i class="${i + 1 < cup.race ? 'done' : i + 1 === cup.race ? 'next' : ''}"></i>`).join('');

const mapKey = (value) => (value === RANDOM_MAP ? RANDOM_MAP : Number(value));

const cardHtml = (id, course, i) => {
  const random = id === RANDOM_MAP;
  return `<button class="map${random ? ' is-random' : ''}" data-act="race-vote" data-map="${id}" aria-pressed="false" style="--i:${i}">
  ${random ? randomPicture() : mapPicture(course)}
  <span class="map-in">
    <span class="map-top"><span class="map-count"><small></small><b></b></span></span>
    <span class="map-votes"></span>
    <span class="map-name">${random ? 'Random' : escapeHtml(course?.name ?? `Map ${id}`)}</span>
  </span>
  <span class="map-mine">${tick()}Your vote</span></button>`;
};

const seatHtml = (p) => `<li class="seat" data-id="${Number(p.id)}"><i class="chip helm">${face(p)}</i><span class="seat-name"></span><span class="seat-tag"></span><span class="seat-emote"></span>
  <span class="seat-bond"></span><span class="seat-points"></span><span class="seat-ready" role="img">${tick()}</span></li>`;
// Every open seat leads to the friends who could take it. One of them is the button for the keys, right under the people who are
// here, and the rest answer a click.
const callSeat = `<li class="seat is-invite"><button class="seat-call" data-act="friends" data-tab="list"><i class="chip">${plus()}</i><span>Invite friend</span>${onlineHtml}</button></li>`;
const openSeat = `<li class="seat is-free" data-act="friends" data-tab="list"><i class="chip">${plus()}</i><span class="seat-name">Open seat</span></li>`;
const TURN_MS = 1500;
const title = (word) => word[0].toUpperCase() + word.slice(1);

// What the host decides for the room. Everyone else reads it.
const RULES = [
  { rule: 'bots', label: 'Bots', levels: BOT_LEVELS, of: (room) => room.bots },
  { rule: 'items', label: 'Power-ups', levels: ['off', 'on'], of: (room) => (room.allows.items ? 'on' : 'off') },
  { rule: 'assist', label: 'Aim assist', levels: ['off', 'on'], of: (room) => (room.allows.assist ? 'on' : 'off') },
];
const ruleHtml = ({ rule, label, levels }) => `<div class="rule" role="radiogroup" aria-label="${label}" data-rule="${rule}"><span>${label}</span><b></b>${levels.map((level) =>
  `<button role="radio" data-act="race-rule" data-rule="${rule}" data-level="${level}"><span>${title(level)}</span></button>`).join('')}</div>`;

// Who is here on the left, what comes next in the middle, the chat on the right. Below them one line says what the
// lobby waits for, beside the one button that moves it along.
export class Lobby {
  #seats = new Map();
  #votes = new Map();
  #cards = new Map();
  #maps = '';
  #endsAt = null;
  #fresh = true;
  #act = null;
  #turnedAt = -Infinity;

  constructor() {
    this.el = document.createElement('section');
    this.el.className = 'screen lobby';
    this.el.setAttribute('aria-label', 'Race lobby');
    this.el.innerHTML = `
      <div class="scrim lobby-scrim"></div>
      <header class="lobby-head">
        <div><h2></h2><p class="lobby-kind"></p></div>
        <div class="room-code"><p><small>Lobby code</small><b></b></p><button class="deed is-link" data-act="race-invite">${copies('link')}<span></span></button></div>
        ${callHtml(' to-friends')}
        <button class="link lobby-settings" data-act="settings" aria-label="Settings">${slidersIcon()}<span>Settings</span></button>
      </header>
      <section class="lobby-who" aria-label="Players">
        <header class="col-head"><h3>Players</h3><span class="who-count"></span><small class="who-points">Points</small><small class="who-ready">Ready</small></header>
        <ol class="seats">${callSeat}${openSeat.repeat(SEATS)}</ol>
        <div class="rules">${RULES.map(ruleHtml).join('')}</div>
      </section>
      <section class="lobby-what" aria-label="Maps">
        <header class="col-head"><h3>Vote for a map</h3><small>Most votes wins</small><p class="cup"><span class="cup-ticks"></span><span class="cup-text"></span></p></header>
        <div class="maps" role="group" aria-label="Maps"></div>
      </section>
      <footer class="lobby-foot">
        <div class="time-bar"><i></i></div>
        <button class="link" data-act="race-leave">${keycap('Esc')}<span>Leave</span></button>
        <p class="when" role="status"><span class="when-text"></span><b></b></p>
        <button class="slab" data-act="race-go">${keycap('R')}${tick()}<span></span></button>
      </footer>`;
    const $ = (selector) => this.el.querySelector(selector);
    this.$ = $;
    this.$call = $('.seat.is-invite');
    this.$free = [...this.el.querySelectorAll('.seat.is-free')];
    const text = (selector) => onChange((value) => { $(selector).textContent = value; });
    this.set = {
      title: text('h2'),
      kind: text('.lobby-kind'),
      status: text('.when-text'),
      seconds: onChange((value) => { $('.when b').textContent = value ?? ''; this.el.classList.toggle('is-timed', value !== null); this.el.classList.toggle('is-soon', value !== null && value <= 5); }),
      bar: onChange((permille) => { $('.time-bar i').style.transform = `scaleX(${permille / 1000})`; }),
      cup: onChange((key) => { const [race, of] = key.split('/').map(Number); $('.cup-ticks').innerHTML = cupTicks({ race, of }); $('.cup-text').textContent = `Race ${race} of ${of}`; }),
      code: text('.room-code b'),
      invite: text('[data-act="race-invite"] span'),
      online: onChange((online) => { for (const node of this.el.querySelectorAll('.crew-online')) paintOnline(node, online); }),
      count: text('.who-count'),
      go: text('.slab > span'),
    };
  }

  get items() { return [...this.el.querySelectorAll('button')]; }
  card(id) { return this.#cards.get(id); }
  get first() { return this.#cards.values().next().value; }

  // A new visit draws everyone in place. After that every vote and every arrival moves.
  enter() { this.#fresh = true; }

  // What the button with the link says. For a moment after a press it is `done`.
  link(text, done = false) {
    this.set.invite(text);
    this.$('[data-act="race-invite"]').classList.toggle('is-copied', done);
  }

  // How many friends could be asked right now.
  crew(online) { this.set.online(online); }

  // bond(id): what whoever sits at a seat is to us, see ../bond.js.
  render(room, { me, courses, bond }) {
    const host = room.host === me, choices = voteChoices(room.maps), maps = choices.join();
    if (maps !== this.#maps) {
      this.#maps = maps;
      this.#cards.clear();
      this.#votes.clear();
      this.$('.maps').innerHTML = choices.map((id, i) => cardHtml(id, courses[id], i)).join('');
      for (const node of this.$('.maps').children) this.#cards.set(mapKey(node.dataset.map), node);
    }
    const next = lobbyNext(room, me), slab = this.$('.slab');
    this.el.classList.toggle('is-host', host);
    this.el.classList.toggle('has-points', room.cup.race > 1);
    this.#endsAt = room.endsAt;
    this.set.title(room.open ? 'Open lobby' : 'Custom lobby');
    this.set.kind(room.open ? 'Anyone can join' : 'Only people with the code can join');
    this.set.status(next.text);
    this.set.go(next.label);
    if (this.#act && next.act !== this.#act && !this.#fresh) this.#turnedAt = performance.now();
    this.#act = next.act;
    slab.classList.toggle('is-on', next.on);
    slab.setAttribute('aria-pressed', next.on);
    this.set.cup(`${room.cup.race}/${room.cup.of}`);
    this.set.code(room.code);
    this.#paintSeats(room, me, bond);
    this.#paintVotes(room, me);
    for (const { rule, of } of RULES) {
      const row = this.$(`.rule[data-rule="${rule}"]`), now = of(room);
      row.querySelector('b').textContent = title(now);
      for (const button of row.querySelectorAll('button')) {
        button.setAttribute('aria-checked', button.dataset.level === now);
        button.hidden = !host;
      }
    }
    this.#fresh = false;
  }

  // The level a press asks for. A phone has room for the current one only, and there a press goes on to the next.
  level({ dataset, parentNode }) {
    const all = [...parentNode.querySelectorAll('button')], shown = all.filter((b) => b.getClientRects().length);
    return shown.length > 1 ? dataset.level : all[(all.findIndex((b) => b.dataset.level === dataset.level) + 1) % all.length].dataset.level;
  }

  // Whether the button has just come to mean something else, because the host left. A press now was meant for the old one.
  get turning() { return performance.now() - this.#turnedAt < TURN_MS; }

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

  #paintSeats(room, me, bond) {
    const list = this.$('.seats'), gone = new Set(this.#seats.keys()), { rows, people, free, calls } = seating(room);
    this.set.count(`${people} of ${SEATS}`);
    this.$call.hidden = !calls;
    this.$free.forEach((node, i) => { node.hidden = i >= free; });
    list.classList.toggle('is-packed', calls && rows.length === SEATS);
    const nodes = rows.map((p) => {
      let node = this.#seats.get(p.id);
      const seen = `${p.color} ${p.look?.skin} ${p.look?.crest} ${p.name}`;
      if (!node || node.dataset.face !== seen) {
        const fresh = document.createElement('ol');
        fresh.innerHTML = seatHtml(p);
        const next = fresh.firstElementChild;
        next.dataset.face = seen;
        if (node) node.replaceWith(next);
        else if (!this.#fresh && !calm.matches) next.animate([{ opacity: 0, transform: 'translateX(2rem)' }, {}], { duration: 380, easing: 'cubic-bezier(.12,.8,.2,1)' });
        this.#seats.set(p.id, node = next);
        node.querySelector('.seat-name').textContent = p.name;
      }
      gone.delete(p.id);
      node.classList.toggle('is-me', p.id === me);
      // The host of a custom lobby starts the race and bots are always set, so neither has a box to tick.
      const waits = !p.bot && (room.open || p.id !== room.host);
      node.classList.toggle('is-ready', p.ready && waits);
      node.classList.toggle('is-set', !waits);
      node.classList.toggle('is-away', !p.online);
      const tag = !p.online ? 'Away' : p.bot ? 'Bot' : p.id !== me ? (p.id === room.host && !room.open ? 'Host' : '') : p.id === room.host && !room.open ? '<i>You, </i>Host' : 'You';
      if (node.dataset.tag !== tag) node.children[2].innerHTML = node.dataset.tag = tag;
      markBond(node.querySelector('.seat-bond'), bond?.(p.id) ?? null, p);
      const points = room.cup.race > 1 ? `${p.points}` : '', $points = node.querySelector('.seat-points');
      if ($points.textContent !== points) $points.textContent = points;
      node.lastElementChild.setAttribute('aria-label', !waits ? '' : p.ready ? 'Ready' : 'Not ready');
      return node;
    });
    for (const id of gone) { this.#seats.get(id).remove(); this.#seats.delete(id); }
    // A friend takes the seat after the last of the people, and there stands the button that calls one. The rest are put around
    // it, because a button that is moved loses the keys.
    nodes.splice(people, 0, this.$call);
    nodes.forEach((node, i) => { if (list.children[i] !== node) list.insertBefore(node, list.children[i] ?? null); });
  }

  #paintVotes(room, me) {
    const { votes, top, leaders } = tally(room.players, voteChoices(room.maps)), mine = room.players.find((p) => p.id === me);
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

