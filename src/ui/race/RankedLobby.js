import { CODE_LENGTH, EMOTES, cleanCode } from '../../net/protocol.js';
import { PLACEMENTS, SQUAD, TOP, climb, levelAt, rankName } from '../../net/ranked.js';
import { calm, onChange } from '../Hud.js';
import { crewIcon, googleButton, keycap, slidersIcon } from '../art.js';
import { markBond } from '../bond.js';
import { callHtml, copies, hookPlus, lock, onlineHtml, paintOnline, pips, plus } from '../crew-art.js';
import { face } from '../face.js';
import { escapeHtml, formatTime } from '../format.js';
import { crest, rankTone } from '../ranked-art.js';
import { Flag } from './Flag.js';
import { mapPicture } from './art.js';
import { ordinal, plural } from './logic.js';
import { gatePitch, partyDoor, searchLine, squadNext, squadOrder, waitedText } from './ranked-logic.js';

const MODES = [['solo', 'Solo'], ['team', 'Team 3v3']];
const RACES = 5;          // of your own on the right wing

// The outline of a banner that a friend could hang there. All of it is one button, or a locked door for whoever may not invite.
const slotHtml = `<button class="flag-slot" data-act="friends" data-tab="list"><svg class="slot-line" viewBox="0 0 134 290" aria-hidden="true"><path d="M9 1H125L133 9V246L67 289 1 246V9z"/></svg>
  <span class="slot-open">${hookPlus()}<b class="deed is-call">${plus()}<span>Invite<i> friend</i></span></b>${onlineHtml}</span>
  <span class="slot-shut">${lock()}<b>Party closed</b><small>Only the leader can invite</small></span></button>`;

// The lobby of Ranked, and the gate in front of it for whoever has no account.
// On the left how you stand, on the right your last races or your party, and between them the banners.
export class RankedLobby {
  #emit;
  #flags = new Map();      // by member id
  #queue = null;
  #party = null;
  #me = null;
  #recent = null;
  #worn = null;            // which crest is on the left wing
  #online = 0;             // how many friends are
  #slots = [];             // the places that nobody has taken, by where they hang

  constructor(emit) {
    this.#emit = emit;
    this.el = document.createElement('section');
    this.el.className = 'screen ranked';
    this.el.dataset.view = 'gate';
    this.el.setAttribute('aria-label', 'Ranked');
    this.el.innerHTML = `
      <div class="scrim ranked-scrim"></div>
      <header class="ranked-top">
        <button class="link ranked-back" data-act="ranked-back" aria-label="Back">${keycap('Esc')}<span>Back</span></button>
        <h2>Ranked</h2>
        <div class="modes" role="radiogroup" aria-label="Mode">${MODES.map(([mode, name]) => `<button role="radio" data-act="ranked-mode" data-mode="${mode}"><span>${name}</span></button>`).join('')}</div>
        <p class="pilot"><i class="helm"></i><span><b></b><small></small></span></p>
        <button class="link to-friends" data-act="friends" aria-label="Friends">${crewIcon()}<span>Friends</span><b class="crew-online"></b><i class="badge" hidden></i></button>
        <button class="link ranked-settings" data-act="settings" aria-label="Settings">${slidersIcon()}<span>Settings</span></button>
      </header>
      <div class="seek"><i class="seek-line seek-red"></i><i class="seek-line seek-blue"></i>
        <p class="seek-time"><b></b><span>Searching</span></p><p class="seek-more" role="status"></p><i class="seek-bar"><i></i></i>
        <button class="seek-stop" data-act="ranked-stop" aria-label="Stop searching"><svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19"/></svg></button>
      </div>
      <section class="wing wing-me" aria-label="How you stand"><h3></h3><div class="wing-crest"></div><p class="wing-rank"></p>
        <p class="wing-elo"><b></b><span></span></p><div class="wing-bar"><i></i></div><p class="wing-next"></p>
        <dl class="record"></dl></section>
      <div class="stand"></div>
      <section class="wing wing-races" aria-label="Your last races"><h3>Your last races</h3><ol class="races"></ol><button class="link" data-act="ranked-races"><span>All of them</span></button></section>
      <section class="wing wing-party" aria-label="Your party">
        <h3>Your party</h3><p class="party-size"></p>
        ${callHtml()}
        <p class="party-code"><small>Party code</small><b></b></p><button class="deed is-link" data-act="ranked-invite">${copies('link')}<span></span></button>
        <button class="door-switch" role="switch" data-act="ranked-door"><b></b><i class="switch"><i></i></i><small></small></button></section>
      <label class="field code party-join"><span class="field-label">Have a party code?</span>
        <input type="text" name="party" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" aria-label="Party code of a friend, four letters">
        <span class="code-boxes" aria-hidden="true">${'<i></i>'.repeat(CODE_LENGTH)}</span></label>
      <button class="link party-leave" data-act="ranked-leave"><span>Leave party</span></button>
      <footer class="ranked-foot">
        <p class="ranked-says" role="status"></p>
        <button class="slab ranked-go" data-act="ranked-go">${keycap('R')}<span></span></button>
        <nav class="ranked-more" aria-label="More about Ranked"><button class="link" data-act="ranked-ladder">${keycap('L')}<span>Leaderboard</span></button><button class="link" data-act="ranked-guide"><span>How it works</span></button></nav>
      </footer>
      <div class="gate"><div class="gate-flag"></div><div class="gate-in">
        <h2>Fly for a rank</h2><p class="gate-line"></p>
        <ul class="gate-list"><li>${crest(1)}<span>Climb from Iron to Sovereign, once on your own and once as a team</span></li><li>${crest(10)}<span>Your banner hangs in every lobby, with your level and your rank</span></li><li>${crest(TOP)}<span>Your last races, and a place on the ranked leaderboards</span></li></ul>
        <div class="gate-act"></div><p class="gate-note">Everything else in Soar stays open without an account.</p></div></div>`;
    const $ = (selector) => this.el.querySelector(selector);
    this.$ = $;
    this.$stand = $('.stand');
    this.$code = $('[name="party"]');
    this.$boxes = [...this.el.querySelectorAll('.party-join .code-boxes i')];
    const text = (selector) => onChange((value) => { $(selector).textContent = value; }), html = (selector) => onChange((value) => { $(selector).innerHTML = value; });
    this.set = {
      time: text('.seek-time b'), more: text('.seek-more'), says: text('.ranked-says'), go: text('.ranked-go > span'),
      bar: onChange((permille) => { $('.seek-bar i').style.transform = `scaleX(${permille / 1000})`; }),
      face: html('.pilot .helm'), name: text('.pilot b'), level: text('.pilot small'), rank: text('.wing-rank'), elo: html('.wing-elo'), next: text('.wing-next'), record: html('.record'),
      code: text('.party-code b'), invite: text('.wing-party [data-act="ranked-invite"] span'),
      size: onChange((count) => { $('.party-size').innerHTML = `${pips(count, SQUAD)}<span>${count}/${SQUAD}</span>`; }),
      call: onChange((words) => { $('.call-friends > span').innerHTML = words === 'Invite friends' ? 'Invite<i> friends</i>' : words; }),
      races: html('.races'), gateLine: text('.gate-line'), gateAct: html('.gate-act'), gateFlag: html('.gate-flag'),
    };
    this.$code.addEventListener('input', () => { this.#type(this.$code.value); if (this.$code.value.length === CODE_LENGTH) this.join(); });
    // An invite link works here too.
    this.$code.addEventListener('paste', (e) => {
      const link = /[?&]party=([a-z]{4})/i.exec(e.clipboardData?.getData('text') ?? '');
      if (!link) return;
      e.preventDefault();
      this.#type(link[1]);
      this.join();
    });
    for (const type of ['focus', 'blur']) this.$code.addEventListener(type, () => this.#type(this.$code.value));
  }

  get gated() { return this.el.dataset.view === 'gate'; }
  get items() { return [...this.el.querySelectorAll(this.gated ? '.ranked-back, .ranked-settings, .gate button' : `.ranked-top button:enabled, ${this.#queue ? '.seek button, ' : ''}.stand button:enabled, .wing button:enabled, .party-join input, .party-leave, .ranked-foot button`)]; }
  get first() { return this.gated ? this.$('.gate button') ?? this.$('.ranked-back') : this.$('.ranked-go'); }

  // ---- the gate ----

  // state, why: how the account stands, see src/game/account.js. who: { name, color, look }. code: the party they were invited to.
  gate({ state, why, who, code = null, error = null }) {
    this.el.dataset.view = 'gate';
    const { line, act } = gatePitch({ state, why, code, error });
    this.set.gateLine(line);
    this.set.gateAct({ google: googleButton(), retry: '<button class="link" data-act="ranked-retry"><span>Try again</span></button>' }[act] ?? '');
    const flag = new Flag();
    flag.show({ ...who, xp: 0, banner: null }, { rank: null, placed: 0 }, { me: true });
    this.set.gateFlag(flag.el.outerHTML);
  }

  // ---- the lobby ----

  // What the button with the link says. For a moment after a press it is `done`.
  link(text, done = false) {
    this.set.invite(text);
    this.$('[data-act="ranked-invite"]').classList.toggle('is-copied', done);
  }

  // How many friends could be asked right now.
  crew(online) {
    this.#online = online;
    paintOnline(this.$('.call-friends .crew-online'), online);
    for (const slot of this.#slots) if (slot) paintOnline(slot.querySelector('.crew-online'), online);
  }

  // party: as the server sends it, or null until it has. me: my id. who: { name, color, look }, for as long as there is no party.
  // recent: my last races, or null while nobody knows. error: something that did not work, or null. courses: by id.
  // bond(id): what a member is to us, see ../bond.js.
  render(party, { me, who, recent = null, error = null, courses = {}, bond }) {
    const members = party?.members ?? [{ id: -1, ...who, banner: null, xp: 0, solo: null, team: null, ready: false, online: true, racing: false, rest: null }];
    const mine = members.find((m) => m.id === me) ?? members[0], mode = party?.mode ?? 'solo', lead = party?.leader ?? mine.id, leads = lead === mine.id;
    this.#party = party;
    this.#me = mine;
    this.#queue = party?.queue ?? null;
    this.#recent = recent;
    const { el } = this;
    Object.assign(el.dataset, { view: party ? 'lobby' : 'wait', mode });
    el.classList.toggle('is-searching', Boolean(this.#queue));
    el.classList.toggle('is-alone', members.length === 1);
    el.classList.toggle('is-leader', leads);
    for (const button of el.querySelectorAll('.modes button')) {
      const { mode: its } = button.dataset;
      button.setAttribute('aria-checked', its === mode);
      button.disabled = !party || (!leads && its !== mode) || (its === 'solo' && members.length > 1 && mode !== 'solo');
    }
    this.set.face(face(mine));
    this.set.name(mine.name);
    this.set.level(`Level ${levelAt(mine.xp).level}`);
    this.#stand(members, mode, lead, mine, bond);
    this.#standing(mine[mode]);
    this.#door(party, mine.id, leads);
    this.#races(mode, (party?.maps ?? []).map((id) => courses[id]));
    this.error = error;
    this.tick(this.now ?? 0);
  }

  // Everything that runs with the clock. `now` is server time.
  tick(now) {
    this.now = now;
    const queue = this.#queue, next = this.next = squadNext({ party: this.#party, me: this.#me?.id, now }), go = this.$('.ranked-go');
    this.set.go(next.label);
    this.set.says(this.error ?? next.text);
    this.$('.ranked-says').classList.toggle('is-error', Boolean(this.error));
    go.classList.toggle('is-on', next.on);
    // It keeps the focus while it can do nothing, or the keys would lose their place.
    go.setAttribute('aria-disabled', next.act === null);
    if (!queue) return;
    this.set.time(waitedText(now - queue.since));
    this.set.more(searchLine(queue));
    this.set.bar(Math.round(Math.min(1, Math.max(0, (queue.fillsAt - now) / (queue.fillsAt - queue.since))) * 1000));
  }

  emote(id, index) {
    const node = this.#flags.get(id)?.emote;
    if (!node) return;
    node.textContent = EMOTES[index] ?? '';
    node.getAnimations().forEach((a) => a.cancel());
    node.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.25) rotate(-8deg)', offset: 0.08, easing: 'cubic-bezier(.2,.8,.3,1)' }, { opacity: 1, transform: 'none', offset: 0.16 }, { opacity: 1, transform: 'none', offset: 0.85 }, { opacity: 0, transform: 'translateY(-.6em)' }]
      .map((f) => (calm.matches ? { opacity: f.opacity, offset: f.offset } : f)), 2600);
  }

  // Asks to join the party whose code is typed in. Without four letters the field takes the focus.
  join() {
    const code = this.$code.value;
    if (code.length < CODE_LENGTH) return this.$code.focus();
    this.#emit('party-join', { code });
    this.#type('');
    this.$code.blur();
  }

  // ---- inside ----

  // The leader hangs in the middle and a little higher, whoever came later beside them. What is free can be filled.
  #stand(members, mode, lead, mine, bond) {
    const places = mode === 'team' ? squadOrder(members, lead) : [mine], nodes = [], gone = new Set(this.#flags.keys());
    places.forEach((member, i) => {
      if (!member) return nodes.push(this.#slot(i));
      gone.delete(member.id);
      let flag = this.#flags.get(member.id);
      if (!flag) this.#flags.set(member.id, flag = new Flag());
      const state = member.racing ? 'racing' : !member.online ? 'away' : members.length === 1 ? null : member.ready ? 'ready' : 'waiting';
      flag.show(member, member[mode] ?? { rank: null, placed: 0 }, { state, lead: mode === 'team' && members.length > 1 && member.id === lead, me: member.id === mine.id });
      flag.el.classList.toggle('is-center', places.length === 1 || i === 1);
      this.#kick(flag.el, member, lead === mine.id && member.id !== mine.id && !member.racing);
      this.#bond(flag.el, member, bond?.(member.id) ?? null);
      nodes.push(flag.el);
    });
    for (const id of gone) this.#flags.delete(id);
    if (nodes.length !== this.$stand.children.length || nodes.some((n, i) => this.$stand.children[i] !== n)) this.$stand.replaceChildren(...nodes);
  }

  #slot(i) {
    if (!this.#slots[i]) {
      const holder = document.createElement('div');
      holder.innerHTML = slotHtml;
      this.#slots[i] = holder.firstElementChild;
      paintOnline(this.#slots[i].querySelector('.crew-online'), this.#online);
    }
    this.#slots[i].disabled = partyDoor(this.#party, this.#me?.id).shut;
    return this.#slots[i];
  }

  // The banner of somebody who is no friend yet has a button for that.
  #bond(el, member, bond) {
    let holder = el.querySelector('.flag-bond');
    if (!holder && bond === null) return;
    if (!holder) el.append(holder = Object.assign(document.createElement('span'), { className: 'flag-bond' }));
    markBond(holder, bond, { ...member, words: true });
  }

  #kick(el, { id, name }, may) {
    const has = el.querySelector('.flag-kick');
    if (Boolean(has) === may) return;
    if (has) return has.remove();
    const button = document.createElement('button');
    Object.assign(button.dataset, { act: 'ranked-kick', id });
    button.className = 'flag-kick';
    button.setAttribute('aria-label', `Take ${name} out of the party`);
    button.innerHTML = '<span>Remove</span>';
    el.append(button);
  }

  // Only when it is another one. The markup of two crests differs even if they look the same.
  #wear(rank, placed) {
    const key = `${rank} ${rank === null ? placed : ''}`;
    if (key === this.#worn) return;
    this.#worn = key;
    this.$('.wing-crest').innerHTML = crest(rank, { placed });
  }

  #standing(rating) {
    const { rank = null, elo = 0, placed = 0, held = false, peak = 0, games = 0, wins = 0, podiums = 0, streak = 0 } = rating ?? {}, { share, left } = climb({ elo, rank });
    this.$('.wing-me h3').textContent = 'How you stand';
    this.#wear(rank, placed);
    this.set.rank(rankName(rank));
    this.set.elo(rank === null ? '' : `<b>${elo}</b><span>Best ${peak}</span>`);
    const bar = this.$('.wing-bar'), left3 = PLACEMENTS - placed;
    bar.style.setProperty('--tier', rankTone(rank));
    bar.firstElementChild.style.transform = `scaleX(${rank === null ? placed / PLACEMENTS : share})`;
    bar.classList.toggle('is-held', held);
    this.set.next(rank === null ? `${plural(left3, 'placement race')} until you have a rank` : held ? 'Your rank holds until you lose points again' : left === null ? 'As high as it goes' : `${left} to ${rankName(rank + 1)}`);
    const win = this.el.dataset.mode === 'team' ? 'Won' : 'First', run = streak > 1 ? `${streak} good` : streak < -1 ? `${-streak} bad` : '0';
    this.set.record([['Races', games], [win, wins], ['Podiums', podiums], ['In a row', run]].map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join(''));
  }

  // The party on the right wing. What cannot be done says why in its place, and a link to a locked door is not offered.
  #door(party, me, leads) {
    const { may, shut, call, door: name, line } = partyDoor(party, me), door = this.$('.door-switch'), button = this.$('.call-friends');
    this.$('.wing-party').classList.toggle('is-shut', shut);
    door.setAttribute('aria-checked', Boolean(party?.open));
    door.disabled = !leads || !party;
    door.querySelector('b').textContent = name;
    door.querySelector('small').textContent = line;
    button.disabled = !may;
    button.classList.toggle('is-call', may);
    button.classList.toggle('is-said', !may);
    this.$('[data-act="ranked-invite"]').hidden = !may;
    this.set.call(call);
    this.set.size(party?.members.length ?? 1);
    this.set.code(party?.code ?? '');
  }

  // Your own races in this mode, for the right wing of a solo pilot. Whoever has none yet sees where they will be.
  #races(mode, maps) {
    const list = this.#recent?.filter((f) => f.mode === mode).slice(0, RACES);
    this.$('.wing-races h3').textContent = list?.length ? 'Your last races' : 'The maps';
    this.set.races(!list?.length ? `<li class="races-none">One of these, drawn for you. Never the one you have just flown.</li>${maps.map((course) => `<li class="races-map">${mapPicture(course)}<span>${escapeHtml(course?.name ?? '')}</span></li>`).join('')}` : list.map(({ course, place, time, delta, left }) =>
      `<li>${mapPicture(course)}<b>${left ? '\u2013' : `${place}<small>${ordinal(place)}</small>`}</b><span>${escapeHtml(course?.name ?? '')}<small>${left ? 'You left' : time === null ? 'Not home' : formatTime(time)}</small></span><i class="${delta < 0 ? 'behind' : 'ahead'}">${delta < 0 ? '\u2212' : '+'}${Math.abs(delta)}</i></li>`).join(''));
    this.$('.wing-races .link').hidden = !list?.length;
  }

  #type(raw) {
    const code = cleanCode(raw), at = document.activeElement === this.$code ? Math.min(code.length, CODE_LENGTH - 1) : -1;
    if (this.$code.value !== code) this.$code.value = code;
    this.$boxes.forEach((box, i) => { box.textContent = code[i] ?? ''; box.classList.toggle('is-next', i === at); });
  }
}

