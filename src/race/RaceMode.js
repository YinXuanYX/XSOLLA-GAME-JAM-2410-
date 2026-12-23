import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../core/noise.js';
import { Link } from '../net/Link.js';
import { BOLT_REACH, COUNT_FROM, EMOTES, FLAG, PHASES, TICK_HZ, cleanCode, cleanName } from '../net/protocol.js';
import { COURSES } from '../world/courses.js';
import { ItemFx, Relics, Wakes } from './fx.js';
import { Podium } from './Podium.js';
import { Racer } from './Racer.js';
import { Rivals, colorOf } from './Rivals.js';

const SEND_MS = 1000 / TICK_HZ;
const ROLL_MS = 750;       // how long the item slot spins at least
const BOLT_MS = 420;       // time a bolt takes to land, enough to raise a ward
const CATCH_UP = 0.7;      // extra Flow in last place
const LESSONS = 5;         // lanterns hooked, over all races, until we stop explaining how to fly
const NEWS_MS = 1600;      // between two messages about who passed whom
const PLATES = 3;          // name plates at once, the nearest ones
const RANK_EVERY = 1 / 15; // seconds between two looks at the order of the field, on Low
const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const FIRST = ['Swift', 'Salty', 'Lucky', 'Quiet', 'Rowdy', 'Tiny', 'Brave', 'Sleepy', 'Stormy', 'Golden'];
const LAST = ['Heron', 'Otter', 'Comet', 'Pilot', 'Gecko', 'Falcon', 'Kite', 'Mango', 'Fox', 'Lynx'];
const PROFILE = 'aerohook.racer';
const GOLD = new THREE.Color(0xffc66b), WHITE = new THREE.Color(1, 0.96, 0.88);
const _v = new THREE.Vector3(), _eye = new THREE.Vector3(), _q = new THREE.Quaternion(), _look = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
const LINGER = 1.4, NONE = new Uint8Array(256), STILL = new THREE.Vector3();
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function readProfile() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(PROFILE)); } catch { /* private mode */ }
  return { hooked: saved?.hooked ?? 0, name: cleanName(saved?.name) || `${pick(FIRST)} ${pick(LAST)}`, color: Number.isInteger(saved?.color) ? saved.color : Math.floor(Math.random() * 8) };
}

// Everything between the race server and the game. The server's room decides the phase, and each
// phase says who owns the camera and what the local racer may do. `game` is the small surface
// main.js passes in at the bottom of the file.
export class RaceMode {
  constructor(game) {
    this.game = game;
    this.profile = readProfile();
    this.link = new Link({ onMessage: (m) => this.#hear(m), onMotion: (snaps) => this.#motion(snaps), onState: (state) => this.#linked(state) });
    this.room = null;
    this.stage = null;     // what the player is doing: null | 'intro' | 'grid' | 'race' | 'watch' | 'podium'
    this.open = false;
    this.error = null;
    this.rolls = [];
    this.leaving = false;
    this.live = {
      place: 1, standings: [], item: null, ward: 0, gale: 0, jam: 0, draft: 0, tags: [], incoming: null, lastCall: null, watching: null, finished: false,
    };
  }

  // The race owns the frame from the moment its map loads until the podium is over.
  get active() { return this.stage !== null; }
  get flying() { return this.stage === 'grid' || this.stage === 'race'; }

  // ---- menus ----

  // `code` comes from an invite link and joins at once.
  enter(code = null) {
    this.open = true;
    this.code = cleanCode(code) || null;
    this.link.open(this.profile);
    if (this.code) this.link.send('join', { code: this.code });
    this.#home();
  }

  // The link retries on its own. Only when it gives up does the player lose the room.
  #linked(state) {
    if (this.room) this.game.ui.race.link(state);
    if (this.room && state === 'offline') {
      this.#out();
      this.error = 'You lost the connection to the race.';
    }
    this.#home();
  }

  #home() {
    if (!this.open || this.room) return;
    const { state } = this.link;
    this.game.ui.race.home({ profile: this.profile, link: state, error: this.error ?? (state === 'offline' ? 'The race server is not answering. Try again in a moment.' : null), code: this.code });
  }

  act(action, data = {}) {
    const { link } = this;
    this.error = null;
    switch (action) {
      case 'open': return this.enter();
      case 'close': return this.#quit();
      case 'leave':
        this.leaving = Boolean(this.room);   // the room keeps talking until it has heard us
        link.send('leave');
        this.#out();
        return this.#home();
      case 'profile':
        this.profile = { ...this.profile, name: cleanName(data.name) || this.profile.name, color: data.color ?? this.profile.color };
        this.#remember();
        return link.send('profile', this.profile);
      case 'quick': case 'create': case 'join':
        this.#fill();
        link.open(this.profile);
        return link.send(action, data);
      case 'ready': this.#fill(); return link.send(action, data);
      case 'watch': return this.#follow(data.step);
      default: return link.send(action, data);
    }
  }

  // Phones only go full screen during a tap, and nobody taps as the race begins.
  #fill() { if (this.game.ui.input === 'touch') this.game.takeOver(); }

  #remember() { try { localStorage.setItem(PROFILE, JSON.stringify(this.profile)); } catch { /* private mode */ } }

  #quit() {
    this.link.close();
    this.open = false;
    this.#out();
    this.game.ui.race.close();
    this.game.home();
  }

  // Out of the room and off its map, with the race menu still open.
  #out() {
    this.room = this.code = null;
    this.#address(null);
    this.#clearTrack();
  }

  // Keeps the room code in the address bar, so a reload or a copied link comes back here.
  #address(code) {
    const url = new URL(location.href);
    code ? url.searchParams.set('room', code) : url.searchParams.delete('room');
    history.replaceState(null, '', url);
  }

  #hear(m) {
    const { ui, audio } = this.game;
    switch (m.type) {
      case 'welcome':
        this.id = m.id;
        // A finish sent into a dying socket is lost, so say it again. The server ignores a repeat.
        if (this.finished && this.stage !== 'podium' && !this.homes.has(this.id)) this.link.send('finish', { t: this.time });
        this.leaving = false;
        if (this.room && !m.room) {
          this.#out();
          this.error = 'That room is gone. The connection was lost for too long.';
        }
        return this.#home();
      case 'room': return this.#room(m);
      case 'gone':
        this.leaving = false;
        if (!this.open) return;
        this.#out();
        this.error = m.reason === 'replaced' ? 'You joined from another tab.' : m.reason === 'closed' ? 'The room closed.' : null;
        return this.#home();
      case 'error':
        this.error = m.text;
        this.code = null;
        this.#address(null);
        return this.#home();
      case 'item': return this.#item(m.kind);
      case 'resume': return this.#resume(m);
      case 'strike': return this.#struck(m);
      case 'used': return this.#used(m);
      case 'blocked': {
        const p = this.#at(m.id);
        if (p) this.game.effects.ring(p, GOLD, 7, 0.4);
        if (m.from === this.id) this.#say({ title: 'Blocked', line: `${this.#name(m.id)} had a ward`, tone: 'info' });
        return;
      }
      case 'gate': return this.#gate(m);
      case 'finish': return this.#arrived(m);
      case 'emote': if (EMOTES[m.index]) { ui.race.emote(m.id, m.index); if (m.id !== this.id) audio.uiMove(); } return;
    }
  }

  #room(room) {
    if (this.leaving) return;
    const before = this.room;
    this.room = room;
    this.error = null;
    this.me = room.players.find((p) => p.id === this.id) ?? null;
    const invite = new URL(location.href);
    invite.search = `?room=${room.code}`;
    if (!before) this.#address(room.open ? null : room.code);
    for (const r of this.rivals?.list ?? []) if (!room.players.some((p) => p.id === r.id)) this.rivals.drop(r.id);
    this.game.ui.race.room(room, { me: this.id, now: () => this.link.now(), courses: COURSES, invite: invite.href });
    if (before?.phase !== room.phase || before.round !== room.round) this.#phase(room, before);
  }

  // ---- phases ----

  #phase(room, before) {
    const { game } = this;
    switch (room.phase) {
      case 'lobby':
        this.#clearTrack();
        if (before && before.phase !== 'lobby') game.audio.setMood('menu');
        return;
      case 'draw': return;
      case 'results':
        if (this.loaded === room.round) this.#podium();
        return;
      default: // load, grid and race all need the map
        if (this.loaded === room.round) return;
        return this.#build(room);
    }
  }

  async #build(room) {
    const { game } = this, { state } = game;
    if (this.building === room.round) return;
    this.building = room.round;
    // Let the title card reach the screen before the map takes the thread.
    await new Promise((r) => setTimeout(r, 120));
    if (this.room?.round !== room.round) return;
    game.audio.unlock();
    game.load(room.map);
    const { level, view } = state;
    this.#scene();
    this.quality = null;
    this.relics?.dispose();
    this.relics = new Relics(level);
    game.scene.add(this.relics.root);
    game.pipeline.fx.add(this.relics.fx);
    this.podium.place(level);
    this.podium.root.visible = false;
    this.rivals.seat(room.players, this.id);
    this.itemFx.reset();
    this.gates = new Map();   // gate index -> racer id -> seconds
    this.homes = new Map();   // racer id -> the server's { t, place }
    this.rolls = [];
    this.strikes = [];
    this.hits = null;        // { at, ids } while a relic of ours is landing
    this.idle0 = null;
    this.newsAt = 0;
    this.pace = 60;
    this.nemesis = null;     // whoever hit or passed us last
    this.order = [];
    this.sentAt = -Infinity;
    this.incoming = null;
    this.finished = null;
    this.waiting = false;
    const slot = room.grid.indexOf(this.id);
    this.racing = slot >= 0 && Boolean(this.me?.racing);
    this.racer = new Racer(level, { slot: Math.max(0, slot), rivals: this.rivals.list, human: true });
    this.ghost = new Racer(level);   // stands in for whoever we watch, so the world reacts to them
    const color = colorOf(this.me);
    game.avatar.setTeam(color);
    game.run(this.racer);
    game.stage();
    view.reset();
    this.stage = 'intro';
    state.mode = 'loading';
    this.introAt = performance.now();
    this.#quality();
    await game.compile();
    if (this.room?.round !== room.round) return;
    this.loaded = room.round;
    this.link.send('loaded', { round: room.round });
    if (this.room.phase === 'results') this.#podium();
  }

  // Built on the first race. A solo player never pays for it.
  #scene() {
    if (this.rivals) return;
    const { scene, pipeline, effects } = this.game;
    this.wakes = new Wakes();
    this.itemFx = new ItemFx();
    this.podium = new Podium();
    this.rivals = new Rivals({ scene, fx: pipeline.fx, wakes: this.wakes, effects });
    pipeline.fx.add(this.wakes.mesh, this.itemFx.fx);
    scene.add(this.podium.root);
  }

  #quality() {
    const { quality } = this.game.pipeline;
    if (!this.rivals || quality === this.quality) return;
    this.quality = quality;
    this.rivals.setQuality(quality);
    this.podium.setQuality(quality);
  }

  #clearTrack() {
    if (!this.stage && !this.building) return;
    const { game } = this;
    this.stage = null;
    this.building = this.loaded = this.resumed = null;
    game.state.slow = 1;
    this.rivals?.clear();
    this.relics?.dispose();
    this.relics = null;
    this.itemFx?.reset();
    if (this.podium) this.podium.root.visible = false;
    game.avatar.setTeam(null);
    game.audio.setMood('menu');
    game.attract();
  }

  get #clock() { return this.link.now() - this.room.startAt; }   // milliseconds since the signal

  #startGrid() {
    const { game } = this;
    this.stage = this.racing ? 'grid' : 'watch';
    this.tick = null;
    this.rankAge = 1;
    this.gridAt = performance.now();
    game.run(this.racer);
    game.stage();
    game.state.mode = 'playing';
    game.audio.setMood(game.state.level.course.biome);
    game.ui.showGame(game.state.level.course);
    game.ui.race.start({ course: game.state.level.course, players: this.room.players.filter((p) => p.racing), me: this.id, length: game.state.level.track.length });
    if (this.racing) game.takeOver();
    else this.#follow(0);
  }

  // Runs first in every frame. Returns false when the local racer should not be stepped.
  before(dt) {
    const { room, game } = this, { state } = game;
    if (!room || !this.active) return true;
    this.#quality();
    if (this.stage === 'intro') {
      if (this.loaded === room.round && ['grid', 'race'].includes(room.phase)) this.#startGrid();
      else return false;
    }
    if (this.stage === 'podium') return false;
    const now = this.#clock;
    this.#count(now);
    this.rivals.move(dt, now);
    if (this.stage === 'grid' && now >= 0) {
      this.stage = 'race';
      this.racer.begin();
    }
    if (this.stage === 'race' && this.resumed) {
      const { gates, item } = this.resumed;
      this.resumed = null;
      if (gates > this.racer.nextGate) this.racer.resume(gates);
      if (item) { this.racer.item = 'rolling'; this.racer.give(item); }
    }
    if (this.stage === 'race') {
      if (!this.finished) this.racer.time = Math.max(0, now / 1000);
      this.racer.boon = 1 + CATCH_UP * (this.live.place - 1) / Math.max(1, this.order.length - 1);
      this.racer.place = this.live.place;
      this.racer.behind = this.#behind();
      if (this.hits && performance.now() > this.hits.at) this.#boast();
      while (this.rolls.length && this.rolls[0].at <= performance.now()) this.#land(this.rolls.shift().kind);
      while (this.strikes.length && this.strikes[0].at <= performance.now()) this.#hit(this.strikes.shift());
    }
    if (this.finished && !this.waiting && performance.now() > this.finished + 1900) {
      this.waiting = true;
      state.slow = 1;
      this.#follow(0);
    }
    if (this.stage === 'watch') { this.#shadow(dt); return false; }
    return true;
  }

  #count(now) {
    const n = Math.ceil(-now / 1000);
    if (n > COUNT_FROM || now > 900 || (this.tick !== null && n >= this.tick)) return;
    this.tick = n;
    if (n < 0) return;
    this.game.ui.race.count(n);
    this.game.audio.count(n);
    if (n === 0) this.game.chase.kick = 1;
  }

  // ---- the local racer ----

  // Events of the local racer. Returns true when the solo rules should not see the event.
  react(e) {
    if (!this.active) return false;
    const { ui, audio, effects, chase, state } = this.game, p = this.racer.flight.position;
    switch (e.type) {
      case 'launch':
        audio.launch();
        effects.ring(p, GOLD, 14, 0.6);
        chase.kick = 1;
        // GO is still on the screen for a moment.
        setTimeout(() => this.stage === 'race' && ui.race.callout({ title: 'Perfect start', tone: 'good' }), 700);
        return true;
      case 'tow': {
        audio.tow();
        const rival = this.rivals.byId.get(e.rival);
        if (rival) effects.ring(rival.position, rival.color, 8, 0.4);
        return true;
      }
      case 'slingshot': audio.slingshot(); chase.kick = 1; chase.shake(0.2 + e.power * 0.3); effects.ring(p, WHITE, 9 + e.power * 7, 0.4); ui.toast(e.power > 0.8 ? 'Full slingshot' : 'Slingshot', 'near'); return true;
      case 'draft': ui.toast('Slipstream', 'flow'); return true;
      case 'tailwind': ui.toast('Tailwind', 'flow'); return true;
      case 'near': return true; // the solo praise for a close call only gets in the way here
      case 'surge': this.surged = true; return true;
      case 'hook':
        if (e.lantern && this.profile.hooked < LESSONS) { this.profile.hooked++; this.#remember(); }
        this.idle0 = null;
        return false;
      case 'skim': ui.toast('Skimming', 'flow'); return true;
      case 'surf': ui.toast('On the wave', 'flow'); chase.kick = 1; return true;
      case 'turn':
        audio.thunder(0, 200);
        chase.shake(1);
        ui.race.callout({ title: e.title, line: e.line, tone: 'bad' });
        return true;
      case 'pad':
        audio.burst();
        chase.kick = 1;
        chase.shake(0.35);
        state.burst = 1;
        effects.ring(p, WHITE, 14, 0.5);
        effects.spray(p, WHITE, { count: 36, speed: 22, size: 0.18, life: 0.6, gravity: 0, carry: _v.copy(this.racer.flight.velocity).multiplyScalar(0.8) });
        return true;
      case 'relic':
        this.link.send('grab', { index: e.index });
        this.grabbedAt = performance.now();
        audio.relic();
        effects.spray(e.position, WHITE, { count: 30, speed: 18, size: 0.2, life: 0.6, gravity: 0, carry: _v.copy(this.racer.flight.velocity).multiplyScalar(0.6) });
        return true;
      case 'item': audio.item(e.kind); return true;
      case 'use': this.#use(e.kind); return true;
      case 'struck':
        audio.struck(e.kind);
        chase.shake(0.8);
        effects.spray(p, WHITE, { count: 40, speed: 22, size: 0.18, life: 0.4, gravity: 0, carry: this.racer.flight.velocity });
        ui.race.callout({ title: 'Hooks cut', line: `${this.#name(e.from)} hit you`, tone: 'bad' });
        return true;
      case 'blocked':
        audio.blocked();
        this.link.send('blocked', { from: e.from, kind: e.kind });
        effects.ring(p, GOLD, 9, 0.4);
        ui.race.callout({ title: 'Blocked', line: `${this.#name(e.from)} missed`, tone: 'good' });
        return true;
      case 'gate': {
        if (!e.gate.finish) this.link.send('gate', { index: e.index, t: e.time });
        this.#gate({ id: this.id, index: e.index, t: e.time });
        // The surge comes in the same step as the ring, one event later.
        if (e.index === e.total - 2) setTimeout(() => { if (this.stage === 'race') ui.race.callout({ title: 'Final stretch', line: this.surged ? 'Full Burst. Go for it' : '', tone: 'info' }); this.surged = false; }, 60);
        return false;
      }
      case 'finish': this.#finish(e.time); return true;
    }
    return false;
  }

  #use(kind) {
    const { audio, chase, effects, state } = this.game, p = this.racer.flight.position;
    this.link.send('use', { kind });
    audio.useItem(kind, 1);
    if (kind === 'pulse') { this.itemFx.pulse(p); chase.shake(0.4); }
    if (kind === 'gale') { chase.kick = 1; state.burst = 1; effects.ring(p, WHITE, 13, 0.5); }
    if (kind === 'ward') effects.ring(p, GOLD, 6, 0.4);
    if (kind === 'bolt') chase.shake(0.25);
  }

  #item(kind) { this.rolls.push({ kind, at: Math.max(performance.now(), (this.grabbedAt ?? 0) + ROLL_MS) }); }
  // Null means the server knows nothing of that relic, so the slot is free again.
  #land(kind) {
    if (kind) this.racer.give(kind);
    else if (this.racer.item === 'rolling') this.racer.item = null;
  }

  // This page was reloaded in the middle of a race. Back to the last gate, with whatever was in the slot.
  #resume({ gates, item }) {
    if (!this.racing || this.finished) return;
    this.resumed = { gates, item };
  }

  #struck({ from, to, kind }) {
    if (!this.active || !this.itemFx) return;
    const a = this.#at(from), b = this.#at(to);
    const delay = kind === 'bolt' ? BOLT_MS : 0;
    if (kind === 'bolt' && a && b && a.distanceTo(b) < BOLT_REACH * 1.5) setTimeout(() => this.active && this.itemFx.bolt(a, b), Math.max(0, delay - 90));
    if (from === this.id && to !== this.id) (this.hits ??= { at: performance.now() + delay + 90, ids: [] }).ids.push(to);
    if (to !== this.id || this.stage !== 'race') return;
    this.strikes.push({ from, kind, at: performance.now() + delay });
    if (delay) this.incoming = { from, kind, until: performance.now() + delay };
  }

  // Tells you that your relic landed. A pulse can land on several at once.
  #boast() {
    const { ids } = this.hits;
    this.hits = null;
    this.game.audio.hit();
    for (const id of ids) { const rival = this.rivals.byId.get(id); if (rival) rival.hitAt = performance.now(); }
    const back = ids.includes(this.nemesis);
    if (back) { this.#say({ title: 'Payback', line: `You hit ${this.#name(this.nemesis)}`, tone: 'good' }); this.nemesis = null; return; }
    this.#say({ title: ids.length > 1 ? `Hit ${ids.length} racers` : `Hit ${this.#name(ids[0])}`, tone: 'good' });
  }

  #say(words) { if (this.stage === 'race' && !this.finished) this.game.ui.race.callout(words); }

  // Metres to the next racer ahead who is still flying.
  #behind() {
    let least = 0;
    for (const r of this.rivals.list) if (!r.left && !(r.flags & FLAG.finished) && r.s > this.racer.s && (!least || r.s - this.racer.s < least)) least = r.s - this.racer.s;
    return least;
  }

  // How to fly, for someone who has not hooked anything yet or has come to a stop. Null for everybody else.
  hint() {
    if (!this.flying || this.finished) return null;
    const { racer } = this, { left, right } = racer.flight.hooks, touch = this.game.ui.input === 'touch', learning = this.profile.hooked < LESSONS;
    if (left.active || right.active || racer.state === 'dead') this.idle0 = null;
    else this.idle0 ??= racer.clock;
    const stuck = this.stage === 'race' && this.idle0 !== null && racer.clock - this.idle0 > 3;
    if (!learning && !stuck) return null;
    const look = touch ? 'Drag to look at' : 'Aim at';
    if (stuck || this.profile.hooked === 0) return `${look} a <b class="l">red</b> lantern and hold <kbd>LMB</kbd> to fly to it`;
    if (this.profile.hooked === 1) return 'Let go near it, then hold <kbd>RMB</kbd> on the <b class="r">blue</b> one';
    return this.profile.hooked < 4 ? 'Red, blue, red. Let go just before you reach each one' : 'A full bar gives you a <b>Burst</b>. Press <kbd>Space</kbd>';
  }

  #hit({ from, kind }) { if (this.racer.strike(kind, from)) this.nemesis = from; }

  #used({ id, kind }) {
    const { audio, camera, effects } = this.game, p = this.#at(id);
    if (!p || id === this.id) return;
    const near = 1 - smoothstep(20, 260, p.distanceTo(camera.position));
    audio.useItem(kind, near);
    if (kind === 'pulse') this.itemFx.pulse(p);
    else effects.ring(p, kind === 'ward' ? GOLD : WHITE, 9, 0.45);
  }

  #finish(time) {
    const { state, audio, effects, chase } = this.game;
    this.finished = performance.now();
    this.time = time;
    this.link.send('finish', { t: time });
    state.slow = 0.3;
    chase.kick = 1;
    effects.ring(this.racer.flight.position, GOLD, 30, 1);
    effects.spray(this.racer.flight.position, colorOf(this.me), { count: 90, speed: 30, size: 0.3, life: 1.4, gravity: 6 });
    this.live.finished = true;
    this.#rank();
    audio.finish(['author', 'gold', 'silver'][this.live.place - 1] ?? 'bronze');
  }

  // The server's word on who got home. It also starts the last call.
  #arrived({ id, t, place }) {
    const { ui, audio } = this.game, first = !this.homes?.size;
    this.homes?.set(id, { t, place });
    if (id === this.id) {
      ui.race.callout({ title: ORDINAL[place] ?? `${place}th`, line: `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`, tone: place <= 3 ? 'good' : 'info' });
    } else if (first && this.stage === 'race' && !this.finished) {
      ui.race.callout({ title: `${this.#name(id)} is home`, line: '30 seconds left', tone: 'info' });
      audio.lastCall();
    }
  }

  // ---- everyone ----

  #name(id) { return this.room?.players.find((p) => p.id === id)?.name ?? 'Someone'; }
  #at(id) { return id === this.id ? this.racer?.flight.position : this.rivals?.byId.get(id)?.position; }

  #motion(snaps) {
    if (this.active && this.room?.startAt) this.rivals.push(snaps, this.#clock);
  }

  #gate({ id, index, t }) {
    if (!this.gates) return;
    if (!this.gates.has(index)) this.gates.set(index, new Map());
    this.gates.get(index).set(id, t);
  }

  // Order of the field. Finished racers keep the server's place, the rest go by distance flown.
  #rank() {
    const { live, racer, homes } = this, total = this.game.state.level.track.length;
    const rows = this.rivals.list.map((r) => ({ id: r.id, s: r.s, out: r.out && !(r.flags & FLAG.finished), left: r.left,
      state: r.flags & FLAG.jam ? 'jam' : r.flags & FLAG.ward ? 'ward' : r.flags & FLAG.gale ? 'gale' : null }));
    if (this.racing) rows.push({ id: this.id, s: this.finished ? total + 1 : racer.s, out: racer.state === 'dead' });
    for (const row of rows) {
      const home = homes.get(row.id);
      row.finished = Boolean(home) || (row.id === this.id && Boolean(this.finished));
      row.key = home ? 1e6 - home.place : row.finished ? 9e5 : row.left ? -1 : row.s;
      const old = this.order.indexOf(row.id);
      // Two racers side by side should not swap places on every frame.
      if (old >= 0 && !row.finished) row.key += (rows.length - old) * 0.35;
    }
    rows.sort((a, b) => b.key - a.key);
    this.#gaps(rows, total);
    const before = this.order;
    this.order = rows.map((r) => r.id);
    this.#news(before);
    live.standings = rows;
    const place = this.order.indexOf(this.id) + 1;
    if (place && this.stage === 'race' && !this.finished && this.#clock > 2500 && place !== live.place) this.game.audio.place(place < live.place);
    if (place) live.place = place;
  }

  // Seconds behind the leader: the way still to go to where they are, at the speed they have been flying.
  #gaps(rows, total) {
    const first = rows[0], home = this.homes.get(first?.id), now = this.#clock / 1000;
    if (!first) return;
    const rival = this.rivals.byId.get(first.id), speed = home ? 70 : (rival?.velocity ?? this.racer.flight.velocity).length();
    this.pace += (Math.max(45, speed) - this.pace) * 0.01;
    for (const row of rows) {
      const theirs = this.homes.get(row.id);
      if (now < 1.5) row.gap = null;
      else if (theirs && home) row.gap = theirs.t - home.t;
      else row.gap = home ? now - home.t + (total - row.s) / this.pace : Math.max(0, first.s - row.s) / this.pace;
    }
  }

  // Who passed whom, when it concerns you.
  #news(before) {
    const was = before.indexOf(this.id), is = this.order.indexOf(this.id), at = performance.now();
    if (was < 0 || was === is || this.stage !== 'race' || this.finished || this.#clock < 4000 || at - this.newsAt < NEWS_MS) return;
    const other = is < was ? this.order[is + 1] : this.order[is - 1], rival = this.rivals.byId.get(other);
    if (!rival || rival.flags & (FLAG.dead | FLAG.finished)) return;
    this.newsAt = at;
    const back = is < was && other === this.nemesis;
    if (back) this.nemesis = null;
    else if (is > was) this.nemesis = other;
    this.game.ui.toast(back ? `Payback. Passed ${rival.player.name}` : is < was ? `Passed ${rival.player.name}` : `${rival.player.name} passed you`, is < was ? 'near' : 'warn');
  }

  // ---- watching ----

  #follow(step) {
    const seen = this.rivals?.list.filter((r) => r.motion.snaps.length && !(r.flags & FLAG.finished) && !r.left) ?? [];
    if (!seen.length || (this.racing && !this.finished)) return;
    const { game } = this, { state } = game;
    const at = seen.findIndex((r) => r.id === this.live.watching);
    const next = seen[(Math.max(0, at) + (at < 0 ? 0 : step) + seen.length) % seen.length];
    this.stage = 'watch';
    this.live.watching = next.id;
    game.avatar.setVisible(false);
    game.effects.reset();
    game.run(this.ghost);
    this.ghost.state = 'running';
    this.ghost.s = next.s;
    state.view.reset();
    game.chase.face(next.now.yaw, 0.1);
    game.release({ keep: true });
  }

  // Lends the watched racer's flight to the run the world and camera look at.
  #shadow(dt) {
    const r = this.rivals.byId.get(this.live.watching), { ghost, game } = this;
    if (!r || r.left || (r.flags & FLAG.finished && r.gone > LINGER)) {
      this.live.watching = null;
      this.#follow(0);
      if (this.live.watching === null) return;
    }
    const who = this.rivals.byId.get(this.live.watching);
    if (!who) return;
    const { flight } = ghost;
    flight.previous.copy(flight.position);
    flight.position.copy(who.position);
    flight.velocity.copy(who.velocity);
    for (const side of ['left', 'right']) { flight.hooks[side].active = false; }
    flight.grounded = false;
    ghost.clock += dt;
    ghost.s = who.s;
    ghost.flow = who.now.flow;
    ghost.time = Math.max(0, this.#clock / 1000);
    ghost.carry();
    while (ghost.nextGate < game.state.level.gates.length - 1 && game.state.level.gates[ghost.nextGate].s < ghost.s) ghost.nextGate++;
    game.drawn.copy(who.position);
    const v = who.velocity, flat = Math.hypot(v.x, v.z);
    if (flat > 6) {
      const { chase } = game, yaw = Math.atan2(-v.x, -v.z), pitch = clamp(Math.atan2(v.y, flat) * 0.6, -0.6, 0.6);
      chase.yaw += Math.atan2(Math.sin(yaw - chase.yaw), Math.cos(yaw - chase.yaw)) * damp(2.6, dt);
      chase.pitch += (pitch - chase.pitch) * damp(2, dt);
    }
  }

  // ---- after the race ----

  #podium() {
    const { game, room } = this;
    if (this.stage === 'podium' || !this.podium) return;
    this.stage = 'podium';
    this.podiumAt = performance.now();
    this.podium.root.visible = true;
    game.state.slow = 1;
    game.state.mode = 'results';
    game.effects.reset();
    game.release();
    this.rivals.stage();
    this.stand = room.results.map(({ id, place }) => {
      const mine = id === this.id, rival = this.rivals.byId.get(id), body = mine ? game.avatar : rival?.body.avatar;
      if (!body) return null;
      const at = this.podium.spot(place, new THREE.Vector3());
      body.reset(at, this.podium.yaw + Math.PI);
      body.setVisible(true);
      if (body.trails) body.trails.mesh.visible = false;
      return { body, at, place, cheer: place <= 3 ? 1 : 0, color: mine ? colorOf(this.me) : rival.color };
    }).filter(Boolean);
    for (let i = 0; i < 8; i++) this.wakes.reset(i);
    const mine = room.results.find((r) => r.id === this.id);
    if (mine) game.audio.podium(mine.place);
    const winner = this.stand.find((s) => s.place === 1);
    game.run(this.ghost);
    this.ghost.state = 'finished';
    this.ghost.s = game.state.level.track.length;
    if (winner) { this.ghost.flight.position.copy(winner.at); game.drawn.copy(winner.at); }
  }

  #celebrate(dt) {
    const t = (performance.now() - this.podiumAt) / 1000, { effects } = this.game;
    for (const s of this.stand) {
      const beat = s.cheer * smoothstep(0.4, 0.9, t) * (0.55 + 0.45 * Math.sin(t * 1.7 + s.place * 2));
      s.body.update(dt, { position: s.at, velocity: STILL, yaw: this.podium.yaw + Math.PI, grounded: true, flow: 1, cheer: beat });
    }
    if (Math.random() < dt * 9) {
      _v.copy(this.podium.root.position);
      _v.x += (Math.random() - 0.5) * 12; _v.z += (Math.random() - 0.5) * 12; _v.y += 6 + Math.random() * 4;
      effects.spray(_v, pick([GOLD, WHITE, ...this.stand.map((s) => s.color)]), { count: 7, speed: 3.5, size: 0.10, life: 2.4, gravity: 2.4, drag: 1.4 });
    }
  }

  // ---- drawing ----

  // Runs after the chase camera has settled and before the world is drawn.
  camera(dt) {
    if (!this.active) return;
    const { camera, state, chase } = this.game, { level } = state;
    if (this.stage === 'podium') return this.podium.shoot(camera, (performance.now() - this.podiumAt) / 1000, level.solids);
    if (this.stage === 'intro') {
      // A flight down the empty course behind the title card.
      const s = (level.track.length * 0.22 + ((performance.now() - this.introAt) / 1000) * 58) % (level.track.length - 160);
      level.track.place(s, 0, 9, camera.position);
      level.track.place(s + 90, 0, 7, _eye);
      camera.up.copy(_up);
      camera.lookAt(_eye);
      camera.fov = 64;
      camera.updateProjectionMatrix();
      return;
    }
    if (this.stage !== 'grid') return;
    // The crane comes down over the grid and hands over to the chase camera.
    const t = smoothstep(0, 1.5, (performance.now() - this.gridAt) / 1000);
    if (t >= 1) return;
    const { track } = level;
    track.place(26, 9 * (1 - t), 7, _eye).addScaledVector(track.tangent(0, _v), -4);
    _q.setFromRotationMatrix(_look.lookAt(_eye, _v.copy(level.spawn).setY(level.spawn.y + 1.4), _up));
    camera.position.lerp(_eye, 1 - t);
    camera.quaternion.slerp(_q, 1 - smoothstep(0.2, 1, t));
  }

  // Runs once a frame after the local avatar has moved.
  draw(dt) {
    if (!this.active || !this.rivals) return;
    const { camera, state, drawn, ui } = this.game, { racer, live } = this;
    if (this.stage === 'podium') { this.#celebrate(dt); this.wakes.update(); this.itemFx.update(dt, camera.position, []); return; }
    this.rivals.draw(dt, camera);
    this.wakes.update();
    const s = this.stage === 'watch' ? this.ghost.s : racer.s;
    this.relics.update(dt, state.time, s, this.stage === 'watch' ? NONE : racer.relics, Boolean(racer.item));
    this.itemFx.update(dt, camera.position, [
      { slot: 0, position: this.flying ? drawn : null, ward: racer.ward > 0 },
      ...this.rivals.list.map((r) => ({ slot: r.track, position: r.near ? r.position : null, ward: r.flags & FLAG.ward })),
    ]);
    if (this.stage === 'intro') return;
    this.#send();
    this.rankAge += dt;
    if (!this.quality?.light || this.rankAge > RANK_EVERY) { this.rankAge = 0; this.#rank(); }
    const now = performance.now(), ends = this.room.phase === 'race' && this.room.endsAt ? (this.room.endsAt - this.link.now()) / 1000 : null;
    if (this.incoming && now > this.incoming.until) this.incoming = null;
    Object.assign(live, {
      item: racer.item, ward: clamp(racer.ward / 12, 0, 1), gale: clamp(racer.gale / 2, 0, 1), jam: clamp(racer.jam / 0.9, 0, 1), draft: racer.draft,
      incoming: this.incoming, lastCall: ends !== null && ends < 31 ? Math.max(0, ends) : null,
      watching: this.stage === 'watch' ? live.watching : null, finished: Boolean(this.finished), light: this.quality?.light,
      tags: this.rivals.tags(camera, innerWidth, innerHeight, { skip: this.stage === 'watch' ? live.watching : null, most: PLATES }),
    });
    ui.race.frame(dt, live);
  }

  #send() {
    const now = performance.now();
    if (!this.racing || now - this.sentAt < SEND_MS || !['grid', 'race'].includes(this.stage) && !this.finished) return;
    this.sentAt = now - Math.min(8, (now - this.sentAt) % SEND_MS || 0);
    const { flight } = this.racer, { hooks } = flight, r = this.racer;
    const flags = (hooks.left.active && FLAG.left) | (hooks.right.active && FLAG.right) | (flight.grounded && FLAG.grounded) | (r.state === 'dead' && FLAG.dead)
      | (this.finished && FLAG.finished) | (r.ward > 0 && FLAG.ward) | (r.gale > 0 && FLAG.gale) | (r.jam > 0 && FLAG.jam);
    this.link.move({ id: this.id, t: this.#clock, flags, position: flight.position, velocity: flight.velocity, yaw: this.game.chase.yaw, s: r.s, flow: r.flow, left: hooks.left.anchor, right: hooks.right.anchor });
  }

  // The lobby draw ticks like a wheel running down.
  idle() {
    if (this.room?.phase !== 'draw' || !this.room.endsAt) return;
    const t = clamp(1 - (this.room.endsAt - this.link.now()) / PHASES.draw.ms, 0, 1), beat = Math.floor(16 * (1 - (1 - t) ** 2.2));
    if (beat === this.beat) return;
    this.beat = beat;
    this.game.audio.drawTick(t);
  }
}

