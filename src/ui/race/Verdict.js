import { EMOTES, VERDICT_MS } from '../../net/protocol.js';
import { PLACEMENTS, TEAMS, climb, levelAt, rankAt, rankName } from '../../net/ranked.js';
import { calm, onChange } from '../Hud.js';
import { keycap } from '../art.js';
import { markBond } from '../bond.js';
import { escapeHtml, formatTime } from '../format.js';
import { payHtml } from '../pay.js';
import { crest, rankTone, teamMark } from '../ranked-art.js';
import { chip } from './art.js';
import { ordinal, plural, secondsLeft } from './logic.js';

// What is told when, by seconds since the race was over. A late arrival joins at the right moment.
const STEPS = [[0, 'race'], [1.7, 'score'], [3.2, 'rating'], [5.6, 'level'], [6.7, 'pay']];
const CLIMB = 1.9, FILL = 0.9;       // seconds the rating and the level take to move
const SIDES = ['is-solar', 'is-lunar'];
const signed = (n) => `${n < 0 ? '\u2212' : '+'}${Math.abs(n)}`;
const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

// The race on the left, what it did to your rating on the right, and the podium between them.
export class Verdict {
  #key = null;
  #endsAt = null;
  #step = null;
  #mine = null;       // my part of the verdict
  #shown = undefined; // the rank the crest shows
  #rows = new Map();
  pay = null;         // what the race has paid: { earned, parts }

  // cue(name): something worth a sound has happened, 'up', 'down', 'placed', 'level', or 'paid' with how much.
  constructor({ cue = () => {} } = {}) {
    this.cue = cue;
    this.el = document.createElement('section');
    this.el.className = 'screen verdict';
    this.el.setAttribute('aria-label', 'Result of the ranked race');
    this.el.innerHTML = `
      <div class="scrim verdict-scrim"></div>
      <div class="verdict-race"><h2 class="verdict-course"></h2><p class="verdict-big"></p><p class="verdict-score"></p><p class="verdict-time"></p><ol class="vrs"></ol></div>
      <div class="verdict-rank"><h3></h3>
        <div class="rise"><i class="rise-ring"></i><div class="rise-crest"></div><p class="rise-word"></p></div>
        <p class="rise-rank"></p><p class="rise-elo"><b></b><i></i></p><div class="wing-bar"><i></i></div><p class="rise-next"></p>
        <p class="rise-level"><b></b><span class="rise-xp"></span><i class="meter"><i></i></i><span class="rise-pay pay"></span></p></div>
      <footer class="verdict-foot"><button class="link" data-act="verdict-lobby">${keycap('Esc')}<span>Back to the lobby</span></button>
        <p class="when"><span>Closes in</span><b></b></p><button class="slab" data-act="verdict-again">${keycap('R')}<span>Queue again</span></button></footer>`;
    const $ = this.$ = (selector) => this.el.querySelector(selector);
    const text = (selector) => onChange((value) => { $(selector).textContent = value; });
    this.set = {
      seconds: text('.when b'), elo: text('.rise-elo b'), rank: text('.rise-rank'), level: text('.rise-level b'),
      bar: onChange((permille) => { $('.verdict-rank .wing-bar i').style.transform = `scaleX(${permille / 1000})`; }),
      xp: onChange((permille) => { $('.rise-level .meter i').style.transform = `scaleX(${permille / 1000})`; }),
      pay: onChange((html) => { $('.rise-pay').innerHTML = html; }),
      score: onChange((key) => { const [solar, lunar] = key.split(' '); $('.verdict-score').innerHTML = `<span class="is-solar">${teamMark(0)}<b>${solar}</b></span><i></i><span class="is-lunar"><b>${lunar}</b>${teamMark(1)}</span>`; }),
    };
  }

  get items() { return [this.$('[data-act="verdict-again"]'), this.$('[data-act="verdict-lobby"]'), ...this.el.querySelectorAll('.vr button')]; }
  get first() { return this.items[0]; }

  // What the others are to us, see ../bond.js. It can change while the verdict is up.
  bonds(bond) { for (const [id, node] of this.#rows) markBond(node.querySelector('.vr-bond'), bond?.(id) ?? null, { id, name: node.querySelector('.vr-name').firstChild.textContent }); }

  render(room, { me, courses, bond }) {
    this.#endsAt = room.endsAt;
    if (room.code === this.#key) return;
    this.#key = room.code;
    this.#step = null;
    this.#shown = undefined;
    const { mode, racers, score, winner, verdict } = room.ranked, byId = new Map(racers.map((r) => [r.id, r])), own = byId.get(me), mine = room.results.find((r) => r.id === me), team = mode === 'team';
    this.#mine = verdict?.[me] ?? null;
    this.score = score;
    const { el } = this, won = team && own?.team === winner, first = room.results[0];
    Object.assign(el.dataset, { mode, step: 'race', won: String(team ? won : mine?.place === 1) });
    this.$('.verdict-course').textContent = courses[room.map]?.name ?? '';
    this.$('.verdict-big').innerHTML = team ? (won ? 'Victory' : 'Defeat') : mine ? `${mine.place}<small>${ordinal(mine.place)}</small>` : '';
    const second = room.results[1], gap = mine?.time === null || !mine ? '' : mine.place > 1 ? `<span>${(mine.time - first.time).toFixed(2)} s behind ${escapeHtml(byId.get(first.id).name)}</span>` : second?.time ? `<span class="ahead">Won by ${(second.time - mine.time).toFixed(2)} s</span>` : '';
    this.$('.verdict-time').innerHTML = !mine ? '' : mine.time === null ? '<span>Did not get home</span>' : team ? `<span>${mine.place}${ordinal(mine.place)} home in ${formatTime(mine.time)}, ${plural(mine.gained, 'point')} for ${TEAMS[own.team].name}</span>` : `<b>${formatTime(mine.time)}</b>${gap}`;
    this.$('.vrs').innerHTML = room.results.map((r) => {
      const who = byId.get(r.id), change = verdict?.[r.id];
      return `<li class="vr${r.id === me ? ' is-me' : ''}${team ? ` ${SIDES[who.team]}` : ''}" data-id="${Number(r.id)}" style="--at:${r.place}"><i class="vr-place">${r.place}</i>${team ? teamMark(who.team) : chip(who)}<span class="vr-who"><span class="vr-name">${escapeHtml(who.name)}${who.ai ? '<small>AI</small>' : ''}</span><span class="vr-bond"></span></span>
        <span class="vr-time">${change?.left ? 'Left' : r.time === null ? 'Not home' : r.place === 1 ? formatTime(r.time) : `+${(r.time - first.time).toFixed(2)}`}</span><b class="vr-gain${!team && change?.delta < 0 ? ' behind' : ''}">${team ? (r.gained ? `+${r.gained}` : '0') : change ? signed(change.delta) : ''}</b></li>`;
    }).join('');
    this.#rows = new Map([...el.querySelectorAll('.vr')].map((node) => [Number(node.dataset.id), node]));
    this.bonds(bond);
    this.$('.verdict-rank h3').textContent = team ? 'Team rating' : 'Solo rating';
    this.$('.rise-word').textContent = '';
    this.$('.rise').className = 'rise';
    this.#climb(0);
    this.#grow(0);
  }

  tick(now) {
    this.set.seconds(secondsLeft(this.#endsAt, now) ?? '');
    const elapsed = VERDICT_MS / 1000 - (this.#endsAt - now) / 1000, step = STEPS.filter(([at]) => at <= Math.max(0, elapsed)).at(-1)[1];
    this.set.pay(payHtml(this.pay));
    if (step !== this.#step) {
      if (step === 'pay' && this.#step && this.pay?.earned) this.cue('paid', this.pay.earned);
      this.el.dataset.step = this.#step = step;
    }
    if (this.score) { const t = calm.matches ? 1 : ease((elapsed - 0.5) / 1.1); this.set.score(this.score.map((n) => Math.round(n * t)).join(' ')); }
    this.#climb(elapsed);
    this.#grow(elapsed);
  }

  emote(id, index) {
    const node = this.#rows.get(id);
    if (!node) return;
    const pop = Object.assign(document.createElement('span'), { className: 'tr-emote', textContent: EMOTES[index] ?? '' });
    node.append(pop);
    pop.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.5)', offset: 0.1 }, { opacity: 1, transform: 'scale(1.2)', offset: 0.85 }, { opacity: 0, transform: 'scale(1.2)' }], 2200).onfinish = () => pop.remove();
  }

  // The rating on its way from before to after. The crest follows it over every line it crosses.
  #climb(elapsed) {
    const mine = this.#mine, at = STEPS[2][0];
    if (!mine) {
      this.#wear(null, 0);
      this.set.rank('Not counted');
      this.$('.rise-next').textContent = 'Your rating could not be saved. It stays as it was.';
      return;
    }
    const { before, after, delta } = mine, t = calm.matches && elapsed > at ? 1 : ease((elapsed - at) / CLIMB), done = t >= 1, placing = after.rank === null;
    const elo = Math.round(before.elo + (after.elo - before.elo) * t);
    // Crossing a line on the way counts at once, and where it ends is the server's word: a shield can hold a rank.
    const rank = done ? after.rank : before.rank === null ? null : after.rank === before.rank ? before.rank : Math.min(Math.max(before.rank, after.rank), Math.max(Math.min(before.rank, after.rank), rankAt(elo)));
    this.#wear(rank, done || elapsed > at ? after.placed : before.placed);
    this.set.rank(placing ? 'Placement races' : rankName(rank));
    this.set.elo(rank === null ? '' : `${elo}`);
    this.set.bar(Math.round((rank === null ? (elapsed > at ? after.placed : before.placed) / PLACEMENTS : climb({ elo, rank }).share) * 1000));
    const node = this.$('.rise-elo i'), show = elapsed > at && !placing && before.rank !== null;
    if (node.textContent !== (show ? signed(delta) : '')) node.textContent = show ? signed(delta) : '';
    node.className = delta < 0 ? 'behind' : 'ahead';
    const bar = this.$('.verdict-rank .wing-bar');
    bar.classList.toggle('is-held', done && after.held);
    const { left } = climb({ elo, rank });
    const words = placing ? (PLACEMENTS - after.placed ? `${plural(PLACEMENTS - after.placed, 'more race')} until you have a rank` : '') : !done ? '' : after.held ? 'Your rank holds until you lose points again' : delta === 0 ? 'Beating AI racers counts for nothing up here' : left === null ? 'As high as it goes' : `${left} to ${rankName(rank + 1)}`;
    if (this.$('.rise-next').textContent !== words) this.$('.rise-next').textContent = words;
  }

  #wear(rank, placed) {
    const key = `${rank} ${rank === null ? placed : ''}`, was = this.#shown;
    if (key === was?.key) return;
    this.#shown = { key, rank };
    this.$('.rise-crest').innerHTML = crest(rank, { placed });
    this.$('.verdict-rank .wing-bar').style.setProperty('--tier', rankTone(rank));
    if (!was || this.#step === 'race' || rank === null) return;
    const rise = this.$('.rise'), up = was.rank === null || rank > was.rank, word = was.rank === null ? 'You are placed' : up ? 'Rank up' : '';
    rise.className = 'rise';
    void rise.offsetWidth;       // so that a second line crossed starts the burst again
    rise.classList.add(up ? 'is-up' : 'is-down');
    this.$('.rise-word').textContent = word;
    this.cue(was.rank === null ? 'placed' : up ? 'up' : 'down');
  }

  #grow(elapsed) {
    const mine = this.#mine, node = this.$('.rise-level');
    node.hidden = !mine;
    if (!mine) return;
    const { before, after } = mine.xp, t = calm.matches && elapsed > STEPS[3][0] ? 1 : ease((elapsed - STEPS[3][0]) / FILL), { level, into, need } = levelAt(before + (after - before) * t), old = this.level;
    this.level = level;
    this.set.level(`Level ${level}`);
    this.set.xp(Math.round((into / need) * 1000));
    this.$('.rise-xp').textContent = after > before ? `+${after - before}` : '';
    if (old !== undefined && level > old && elapsed > STEPS[3][0]) this.cue('level');
  }
}
