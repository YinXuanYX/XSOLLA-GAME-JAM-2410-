import { EMOTES, ITEMS, LAST_CALL_MS, SEATS } from '../../net/protocol.js';
import { TEAMS } from '../../net/ranked.js';
import { calm, onChange } from '../Hud.js';
import { bindKeycap, keycap } from '../art.js';
import { escapeHtml } from '../format.js';
import { teamMark } from '../ranked-art.js';
import { arrow, chip, colourOf, emoteRow, itemIcon, itemSlot, speech } from './art.js';
import { firstShown, gapText, ordinal, plateFade } from './logic.js';

const GAPS_EVERY = 0.25;
const RUNNERS_EVERY = 1 / 15;  // on Low. A runner moves about a pixel in that time
const STATUS = { ward: 'Ward', gale: 'Gale', jam: 'Hooks cut', draft: 'Slipstream' };
const TONES = ['good', 'bad', 'info'];
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const pop = [
  { opacity: 0, transform: 'scale(.4)' },
  { opacity: 1, transform: 'scale(1.3) rotate(-8deg)', offset: 0.07, easing: 'cubic-bezier(.2,.8,.3,1)' },
  { opacity: 1, transform: 'none', offset: 0.14 },
  { opacity: 1, transform: 'none', offset: 0.86 },
  { opacity: 0, transform: 'translateY(-.4em)' },
];
// Asking a node for its animations makes the browser work out the page's style on the spot, so the last one is kept.
const playing = new WeakMap();
const replay = (node, frames, options) => {
  playing.get(node)?.cancel();
  const next = node.animate(calm.matches ? frames.map(({ opacity = 1, offset }) => (offset === undefined ? { opacity } : { opacity, offset })) : frames, options);
  playing.set(node, next);
};

// One racer's row in the list, marker on the course bar and plate in the world.
class Entry {
  // mate: flies on my side in a team race.
  constructor(player, mine, mate = false) {
    this.id = player.id;
    this.row = document.createElement('li');
    this.row.className = `rank${mine ? ' is-me' : ''}`;
    this.row.innerHTML = `${chip(player)}<span class="rank-name">${escapeHtml(player.name)}</span><span class="rank-icon"></span><span class="rank-gap"></span><span class="rank-emote"></span>`;
    this.marker = document.createElement('i');
    this.marker.className = `runner${mine ? ' is-me' : ''}`;
    this.marker.innerHTML = chip(player);
    if (!mine) {
      this.plate = document.createElement('div');
      this.plate.className = `plate${mate ? ' is-mate' : ''}`;
      this.plate.style.setProperty('--c', colourOf(player.color));
      this.plate.innerHTML = `<div class="plate-in"><span class="plate-emote"></span><span class="plate-name">${mate ? teamMark(player.team) : ''}${escapeHtml(player.name)}</span><i></i></div>`;
    }
    const icon = this.row.children[2], gap = this.row.children[3];
    this.set = {
      at: onChange((slot) => { this.row.style.transform = `translate3d(0,calc(var(--rank-h) * ${slot}),0)`; }),
      shown: onChange((on) => this.row.classList.toggle('on', on)),
      gap: onChange((text) => { gap.textContent = text; }),
      out: onChange((on) => { this.row.classList.toggle('is-out', on); this.marker.classList.toggle('is-out', on); }),
      state: onChange((kind) => { icon.innerHTML = kind ? itemIcon(kind) : ''; }),
      along: onChange((permille) => { this.marker.style.transform = `translate3d(${permille / 10}%,0,0)`; }),
      tag: onChange((transform) => { this.plate.style.transform = transform; }),
      // Hidden plates give their layer back.
      fade: onChange((percent) => { Object.assign(this.plate.style, { opacity: percent / 100, visibility: percent ? '' : 'hidden' }); }),
      hit: onChange((on) => this.plate.classList.toggle('is-hit', on)),
    };
    this.slot = -1;
  }
}

export class RaceHud {
  #entries = new Map();
  #me = null;
  #length = 1;
  #clock = 0;
  #strip = 0;
  #rows = SEATS;
  #seen = 0;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'race-hud';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = `
      <div class="race-shade"></div><div class="edge edge-hit"></div>
      <div class="plates"></div>
      <div class="way"><div class="way-line"><i class="way-done"></i></div><div class="way-gates"></div><div class="runners"></div></div>
      <div class="place"><b></b><sup></sup><span></span></div>
      <p class="score" hidden>${TEAMS.map(({ name }, team) => `<span class="${team ? 'is-lunar' : 'is-solar'}">${teamMark(team)}<small>${name}</small><b></b></span>`).join('')}</p>
      <ol class="ranks"></ol>
      <div class="notices">
        <p class="last-call"><span>Last call</span><b></b><i class="meter"><i></i></i></p>
        <p class="incoming"><span class="incoming-icon"></span><b></b></p>
      </div>
      <div class="callout"><b></b><span></span></div>
      <div class="count"><i class="hookline hookline-red"></i><i class="hookline hookline-blue"></i><b></b></div>
      <div class="states">${Object.entries(STATUS).map(([kind, label]) => `<p class="state state-${kind}">${itemIcon(kind)}<span>${label}</span><i class="meter"><i></i></i></p>`).join('')}</div>
      <div class="held"><span class="held-key">${bindKeycap('item')}</span>${itemSlot()}<p class="held-text"><b></b><span></span></p></div>`;
    this.top = document.createElement('div');
    this.top.className = 'race-top';
    this.top.innerHTML = `
      <div class="watching"><button data-act="race-watch" data-step="-1" aria-label="Previous racer">${keycap('\u2190')}${arrow('back')}</button>
        <p><small>Watching</small><b></b></p><button data-act="race-watch" data-step="1" aria-label="Next racer">${arrow('on')}${keycap('\u2192')}</button></div>
      <div class="tray emotes" role="group" aria-label="Emotes and chat">${emoteRow()}<button data-act="chat-open" aria-label="Chat">${speech()}</button></div>`;

    const $ = (selector) => this.el.querySelector(selector);
    this.$ = $;
    this.$ranks = $('.ranks');
    this.$count = $('.count');
    const text = (selector) => { const node = $(selector); return onChange((value) => { node.textContent = value; }); };
    const toggle = (selector, name) => { const node = $(selector); return onChange((on) => node.classList.toggle(name, on)); };
    const meter = (selector) => { const node = $(`${selector} .meter > i`); return onChange((percent) => { node.style.transform = `scaleX(${percent / 100})`; }); };
    const watchName = this.top.querySelector('.watching b');
    this.set = {
      place: onChange((place) => this.#place(place)),
      of: text('.place span'),
      done: onChange((permille) => { $('.way-done').style.transform = `scaleX(${permille / 1000})`; }),
      score: onChange((key) => this.#score(key)),
      call: text('.last-call b'),
      callOn: toggle('.last-call', 'on'),
      callSoon: toggle('.last-call', 'is-soon'),
      callBar: meter('.last-call'),
      incomingOn: onChange((on) => { $('.incoming').classList.toggle('on', on); $('.edge-hit').classList.toggle('on', on); }),
      incoming: onChange((key) => { const [kind, name] = key.split('\n'); $('.incoming-icon').innerHTML = itemIcon(kind); $('.incoming b').textContent = `${ITEMS[kind]?.name ?? 'Hit'} from ${name}`; }),
      item: onChange((item) => this.#hold(item)),
      watching: onChange((id) => { watchName.textContent = this.#entries.get(id)?.name ?? ''; }),
      states: Object.fromEntries(Object.keys(STATUS).map((kind) => [kind, { on: toggle(`.state-${kind}`, 'on'), bar: meter(`.state-${kind}`) }])),
    };
  }

  start({ course, players, me, length }) {
    this.#me = me;
    this.#length = length || 1;
    const side = players.find((p) => p.id === me)?.team ?? null;
    this.#entries = new Map(players.map((p) => [p.id, Object.assign(new Entry(p, p.id === me, side !== null && p.team === side), { name: p.name })]));
    const score = this.$('.score');
    score.hidden = side === null;
    [...score.children].forEach((node, team) => node.classList.toggle('is-mine', team === side));
    this.set.score(null);
    const all = [...this.#entries.values()];
    this.$ranks.replaceChildren(...all.map((e) => e.row));
    this.$('.runners').replaceChildren(...all.map((e) => e.marker));
    this.$('.plates').replaceChildren(...all.filter((e) => e.plate).map((e) => e.plate));
    const gates = (course?.gates ?? []).map((g) => (g.s < 0 ? this.#length + g.s : g.s) / this.#length).filter((at) => at > 0 && at < 0.985);
    this.$('.way-gates').innerHTML = gates.map((at) => `<i style="left:${(at * 100).toFixed(2)}%"></i>`).join('');
    for (const name of ['.callout', '.count > b', '.count .hookline-red', '.count .hookline-blue']) this.$(name).getAnimations().forEach((a) => a.cancel());
    this.measure();
    this.#clock = GAPS_EVERY;
    this.placeNow = null;
    this.set.place(null);
    this.set.item(null);
    this.set.watching(null);
    all.forEach((e, i) => { e.set.at(i); e.set.shown(i < this.#rows); });
  }

  // How many rows of the list fit is the stylesheet's choice.
  measure() { this.#rows = Number(getComputedStyle(this.$ranks).getPropertyValue('--rows')) || SEATS; }

  refreshKeys() { this.$('.held-key').innerHTML = bindKeycap('item'); }

  nameOf(id) { return this.#entries.get(id)?.name ?? 'a rival'; }

  frame(dt, live) {
    const { set } = this, { standings } = live;
    this.#clock += dt;
    const texts = this.#clock >= GAPS_EVERY;
    if (texts) this.#clock = 0;
    this.#strip += dt;
    const runners = !live.light || this.#strip > RUNNERS_EVERY;
    if (runners) this.#strip = 0;

    let mine = 0;
    for (let i = 0; i < standings.length; i++) if (standings[i].id === (live.watching ?? this.#me)) mine = i;
    const first = firstShown(standings.length, mine, this.#rows);
    for (let i = 0; i < standings.length; i++) {
      const row = standings[i], entry = this.#entries.get(row.id);
      if (!entry) continue;
      const slot = clamp(i - first, -1, this.#rows);
      entry.set.at(slot);
      entry.set.shown(slot >= 0 && slot < this.#rows);
      entry.set.out(Boolean(row.out));
      if (runners) {
        const along = Math.round(clamp(row.s / this.#length, 0, 1) * 1000);
        entry.set.along(along);
        if (row.id === this.#me) set.done(along);
      }
      if (texts) entry.set.gap(gapText(row, i === 0));
      entry.set.state(row.id === this.#me ? (live.jam > 0 ? 'jam' : live.ward > 0 ? 'ward' : live.gale > 0 ? 'gale' : ITEMS[live.item] ? live.item : null) : row.state ?? null);
    }
    set.of(`of ${standings.length}`);
    set.place(live.place);
    if (live.score) set.score(live.score.join(' '));

    set.item(live.item);
    for (const kind in STATUS) {
      const value = live[kind], state = set.states[kind];
      state.on(value > 0.02);
      if (value > 0.02) state.bar(Math.round(value * 50) * 2);
    }
    const call = live.lastCall !== null && live.lastCall !== undefined;
    set.callOn(call);
    if (call) {
      set.call(Math.ceil(live.lastCall));
      set.callSoon(live.lastCall <= 10);
      set.callBar(Math.round(clamp(live.lastCall * 1000 / (live.callMs ?? LAST_CALL_MS), 0, 1) * 100));
    }
    set.incomingOn(Boolean(live.incoming));
    if (live.incoming) set.incoming(`${live.incoming.kind}\n${this.nameOf(live.incoming.from)}`);
    if (live.watching !== null && live.watching !== undefined) set.watching(live.watching);
    this.#tags(live.tags);
  }

  // What a team race would end with if it ended now. The side that has just taken the lead says so.
  #score(key) {
    const now = key?.split(' ').map(Number) ?? [0, 0], was = this.lead, lead = key === null || now[0] === now[1] ? null : now[0] > now[1] ? 0 : 1;
    [...this.$('.score').children].forEach((node, team) => { node.lastElementChild.textContent = key === null ? '' : now[team]; node.classList.toggle('is-lead', team === lead); });
    this.lead = lead;
    if (lead !== null && was !== null && was !== undefined && lead !== was) replay(this.$('.score').children[lead].lastElementChild, [{ transform: 'scale(1.7)' }, { transform: 'scale(.95)', offset: 0.4 }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.12,.8,.2,1)' });
  }

  #tags(tags) {
    const round = ++this.#seen;
    for (let i = 0; i < tags.length; i++) {
      const tag = tags[i], entry = this.#entries.get(tag.id);
      if (!entry?.plate) continue;
      entry.seen = round;
      entry.set.hit(Boolean(tag.hit));
      entry.set.fade(tag.on ? Math.round(plateFade(tag.distance) * 20) * 5 : 0);
      if (tag.on) entry.set.tag(`translate3d(${tag.x.toFixed(1)}px,${tag.y.toFixed(1)}px,0) scale(${clamp(1.08 - tag.distance / 420, 0.74, 1).toFixed(2)})`);
    }
    for (const entry of this.#entries.values()) if (entry.plate && entry.seen !== round) entry.set.fade(0);
  }

  #place(place) {
    const was = this.placeNow, node = this.$('.place');
    this.placeNow = place;
    node.classList.toggle('on', Boolean(place));
    if (!place) return;
    node.children[0].textContent = place;
    node.children[1].textContent = ordinal(place);
    if (!was) return;
    const better = place < was;
    replay(node, [
      { transform: `translateY(${better ? '.9rem' : '-.9rem'}) scale(${better ? 1.35 : 0.86})`, color: better ? '#7cf0cf' : '#ffab90' },
      { transform: 'scale(1.06)', offset: 0.35, color: better ? '#7cf0cf' : '#ffab90' },
      { transform: 'none', color: '#fff' },
    ], { duration: 720, easing: 'cubic-bezier(.12,.8,.2,1)' });
  }

  #hold(item) {
    const { name, line } = ITEMS[item] ?? {};
    this.$('.held .slot').dataset.item = item ?? '';
    this.$('.held').classList.toggle('is-full', Boolean(name));
    if (!name) return;
    this.$('.held-text b').textContent = name;
    this.$('.held-text span').innerHTML = `<i data-on="touch">${name}. </i>${line}`;
    replay(this.$('.held-text span'), [{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 3600, fill: 'forwards' });
  }

  // The first frame is already fully there, so the number lands on the call and only then settles.
  count(n) {
    const go = n <= 0, [red, blue, number] = this.$count.children;
    number.textContent = go ? 'GO' : n;
    this.$count.classList.toggle('is-go', go);
    replay(number, go
      ? [{ opacity: 1, transform: 'scale(1.5)' }, { opacity: 1, transform: 'scale(.98)', offset: 0.16 }, { opacity: 1, transform: 'scale(1.03)', offset: 0.6 }, { opacity: 0, transform: 'scale(1.5)' }]
      : [{ opacity: 1, transform: 'scale(1.55)' }, { opacity: 1, transform: 'scale(.95)', offset: 0.13 }, { opacity: 1, transform: 'none', offset: 0.22 }, { opacity: 1, transform: 'scale(.97)', offset: 0.78 }, { opacity: 0, transform: 'scale(.8)' }],
    { duration: go ? 700 : 960, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    const cast = [{ opacity: 1, transform: 'scaleX(.2)' }, { opacity: 1, transform: 'none', offset: 0.14 }, { opacity: 1, transform: 'none', offset: 0.7 }, { opacity: 0, transform: 'none' }];
    const snap = [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 0, transform: 'scaleX(0)', offset: 0.5 }, { opacity: 0, transform: 'scaleX(0)' }];
    const options = { duration: 900, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' };
    if (go || n % 2) replay(red, go ? snap : cast, options);
    if (go || n < 3) replay(blue, go ? snap : cast, options);
  }

  callout({ title, line, tone }) {
    const node = this.$('.callout'), number = this.$count.lastElementChild;
    // Words for the player take over from GO at once.
    if (playing.get(number)?.playState === 'running') replay(number, [{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' });
    node.dataset.tone = TONES.includes(tone) ? tone : 'info';
    node.children[0].textContent = title;
    node.children[1].textContent = line ?? '';
    replay(node, [
      { opacity: 0, transform: 'translateX(-2.4rem) scale(1.25)' },
      { opacity: 1, transform: 'none', offset: 0.09, easing: 'linear' },
      { opacity: 1, transform: 'translateX(.5rem)', offset: 0.84, easing: 'ease-in' },
      { opacity: 0, transform: 'translateX(2.4rem)' },
    ], { duration: 1400, easing: 'cubic-bezier(.1,.8,.2,1)' });
  }

  emote(id, index) {
    const entry = this.#entries.get(id), glyph = EMOTES[index];
    if (!entry || !glyph) return;
    for (const node of [entry.row.lastElementChild, entry.plate?.querySelector('.plate-emote')]) {
      if (!node) continue;
      node.textContent = glyph;
      replay(node, pop, { duration: 2400 });
    }
  }
}
