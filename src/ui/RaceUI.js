import './race.css';
import './lobby.css';
import './chat.css';
import { EMOTES, RANDOM_MAP } from '../net/protocol.js';
import { Chat } from './race/Chat.js';
import { Home } from './race/Home.js';
import { Lobby } from './race/Lobby.js';
import { RaceHud } from './race/RaceHud.js';
import { Stage } from './race/Stage.js';
import { Table } from './race/Table.js';
import { watchPictures } from './race/art.js';
import { lobbyNext } from './race/logic.js';
import { WAYS, neighbour } from './steer.js';

const SCREEN = { lobby: 'lobby', draw: 'stage', load: 'stage', grid: 'game', race: 'game', results: 'table' };
const CONFIRM_MS = 3000;
const NOBODY = { name: 'Someone', color: 7 };

// Every race screen and the race HUD. It draws what it is given and reports what was pressed.
// host: the few things only UI can do, such as changing the screen and moving the focus.
export class RaceUI {
  #host;
  #room = null;
  #context = { me: null, now: Date.now, courses: {}, invite: '' };
  #known = new Map();
  #started = null;
  #loop = 0;
  #sure = null;
  #trayTimer = 0;
  #pausedPlace = null;
  #watched = null;
  #jammed = false;
  #held;

  constructor(host) {
    this.#host = host;
    const emit = (action, data) => host.emit(action, data);
    this.finder = new Home(emit);
    this.lobby = new Lobby();
    this.stage = new Stage();
    this.table = new Table();
    this.hud = new RaceHud();
    this.chat = new Chat({
      send: (text) => emit('chat', { text }),
      leave: () => {
        const { current } = host;
        if (host.screen !== 'game') host.focus(current && !this.chat.el.contains(current) ? current : this.first ?? host.items()[0], true);
      },
    });
    this.lost = Object.assign(document.createElement('p'), { className: 'race-lost', textContent: 'Connection lost. Trying again' });
    this.lost.setAttribute('role', 'status');
    addEventListener('resize', () => this.hud.measure());
  }

  // Places the screens in the page. UI calls it once.
  mount(root) {
    root.querySelector('.menu .logo').before(this.finder.el);
    root.querySelector('.results').after(this.lobby.el, this.stage.el, this.table.el, this.lost, this.chat.el);
    this.lobby.set.invite(this.#inviteLabel);
    watchPictures(root);
  }

  // ---- what the game calls ----

  home(state = {}) {
    this.#drop();
    this.finder.show(state);
    this.#host.menu('race');
  }

  room(room, context = {}) {
    const was = this.#room;
    this.#room = room;
    Object.assign(this.#context, context);
    if (was && was.code !== room.code) this.chat.reset();
    this.#host.root.dataset.room = room.phase;
    this.#news(was?.code === room.code ? was : null, room);
    for (const p of room.players) this.#known.set(p.id, p);
    this.finder.rest();
    this.link('online');
    // Until `start` is called for this race there is nothing to fly yet, so the title card stays.
    const screen = SCREEN[room.phase] === 'game' && this.#started !== room.round ? 'stage' : SCREEN[room.phase];
    switch (screen) {
      case 'lobby':
        if (was?.phase !== 'lobby') this.lobby.enter();
        this.lobby.render(room, this.#context);
        this.#show(screen);
        this.#keepFocus();
        break;
      case 'stage':
        // The colours of a map would give the winner of a tie away.
        this.#host.biome(room.phase === 'draw' && room.tied ? '' : this.#course?.biome);
        this.#show(screen);
        this.stage.render(room, this.#context);
        break;
      case 'game': this.#fly(); break;
      case 'table':
        this.table.render(room, { ...this.#context, playerOf: (id) => this.#known.get(id) ?? NOBODY });
        this.#show(screen);
    }
    this.#tick();
  }

  start({ course, players, me, length }) {
    for (const p of players) this.#known.set(p.id, p);
    this.#started = this.#room?.round ?? 0;
    this.#host.root.dataset.race = '';
    this.#watch(null);
    this.#jam(false);
    this.#item(null);
    this.#host.root.dataset.items = this.#room?.allows.items === false ? 'off' : 'on';
    this.#host.touch.setMode(this.#controls);
    this.hud.start({ course, players, me, length });
    if (['grid', 'race'].includes(this.#room?.phase)) this.#fly();
  }

  count(n) {
    if (n === 0) this.chat.close();
    this.hud.count(n);
  }

  frame(dt, live) {
    if (!this.on) return;
    if (this.#host.screen === 'pause') {
      if (live.place !== this.#pausedPlace) this.#host.pauseLine(this.placeText(this.#pausedPlace = live.place));
      return;
    }
    if (this.#host.screen !== 'game') return;
    this.#watch(live.watching ?? null);
    this.#jam(live.jam > 0);
    this.#item(live.item);
    this.hud.frame(dt, live);
  }

  callout(message) { this.hud.callout(message); }

  // Chat lines as the room sent them. Returns true when somebody else said something new.
  say(lines) { return this.chat.add(lines, this.#context.me); }

  // The room refused this line of mine, because it came too soon after the others.
  hush(text) { this.chat.hush(text); }

  emote(id, index) {
    const at = { lobby: this.lobby, table: this.table }[this.#host.screen] ?? this.hud;
    at.emote(id, index);
  }

  // The connection while in a room: 'online', 'connecting' or 'offline'. Anything but online shows a notice.
  link(state) { this.lost.classList.toggle('on', state !== 'online'); }

  close() {
    const { screen } = this.#host;
    this.#drop();
    if (['lobby', 'stage', 'table'].includes(screen) || (screen === 'menu' && this.#host.view === 'race')) this.#host.menu('title');
  }

  // ---- what UI asks ----

  get on() { return 'race' in this.#host.root.dataset; }

  placeText(place) { return place ? `${place} of ${this.#room?.players.filter((p) => p.racing).length || place}` : ''; }

  // What the arrow keys can reach, or null when the screen is not one of these.
  items(screen, view) {
    if (screen === 'menu') return view === 'race' ? this.finder.items : null;
    const under = { lobby: this.lobby, stage: this.stage, table: this.table }[screen]?.items;
    return under ? (this.chat.covers ? this.chat.items : [...under, ...this.chat.items]) : null;
  }

  act(act, node) {
    const { dataset } = node, room = this.#room, me = room?.players.find((p) => p.id === this.#context.me);
    const { emit } = this.#host;
    switch (act) {
      case 'race-open': return emit('open');
      case 'race-close': return this.#back();
      case 'race-quick': case 'race-create': case 'race-join': return this.finder.press(act.slice(5));
      case 'race-colour': return this.finder.colour(Number(dataset.colour));
      case 'race-vote': { const map = dataset.map === RANDOM_MAP ? RANDOM_MAP : Number(dataset.map); return emit('vote', { map: me?.vote === map ? null : map }); }
      case 'race-ready': return emit('ready', { on: !me?.ready });
      case 'race-go': if (this.lobby.turning) return; return lobbyNext(room, this.#context.me).act === 'start' ? emit('start') : emit('ready', { on: !me?.ready });
      case 'race-rule': {
        const { rule } = dataset, level = this.lobby.level(node);
        return rule === 'bots' ? emit('option', { bots: level }) : emit('allow', { what: rule, on: level === 'on' });
      }
      case 'race-invite': return this.#invite();
      case 'race-emote': this.#tray(false); return this.#say(Number(dataset.emote));
      case 'race-watch': return emit('watch', { step: Number(dataset.step) });
      case 'race-leave': return this.#leave();
      case 'chat-open': this.#tray(false); return this.chat.open();
      case 'chat-close': return this.chat.close();
      case 'chat-send': return this.chat.send();
      case 'chat-mute': return this.chat.mute(Number(dataset.id), dataset.name);
      case 'chat-unmute': return this.chat.unmute(Number(dataset.id));
    }
  }

  // Keys on a race screen that is not the game itself. Returns true when the key was used.
  key(e, current) {
    const { screen } = this.#host, way = WAYS[e.code], typing = e.target.matches?.('input[type="text"]');
    if (typing) {
      if (e.code === 'Escape') { e.target.blur(); this.#host.focus(this.finder.first); return true; }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        if (e.target.name === 'code') this.finder.press('join');
        else { e.target.blur(); this.#host.focus(this.finder.first); }
        return true;
      }
      if (!e.code.startsWith('Arrow') || way === 'left' || way === 'right') return false;
    }
    if (way) {
      const next = neighbour(this.#host.items(), current, way);
      if (next) { this.#host.focus(next); next.scrollIntoView({ block: 'nearest' }); }
      return true;
    }
    if (e.repeat) return false;
    if (e.code === 'Escape') { this.#host.select(); if (screen === 'menu') this.#back(); else if (!this.chat.covers) this.#leave(); else this.chat.close(); return true; }
    if (screen === 'menu') return false;
    const press = { lobby: 'race-go', table: 'race-ready' }[screen];
    if (press && e.code === 'KeyR' && !this.chat.covers) { this.#host.select(); this.act(press, this.#host.root); return true; }
    return this.chatKey(e) || this.#emoteKey(e);
  }

  // Keys while flying. The game owns every other one.
  flightKey(e) {
    if (e.repeat || !this.on || this.chat.typing) return false;
    if (['Enter', 'NumpadEnter'].includes(e.code)) { this.chat.open(e.code); return true; }
    const way = WAYS[e.code];
    if (this.#watched !== null && (way === 'left' || way === 'right')) { this.#host.emit('watch', { step: way === 'left' ? -1 : 1 }); return true; }
    return this.chatKey(e) || this.#emoteKey(e);
  }

  // T opens the chat wherever there is a room.
  chatKey(e) {
    if (e.code !== 'KeyT' || e.repeat || !this.#room) return false;
    this.chat.open(e.code);
    if (!this.chat.typing) this.chat.$input.focus({ preventScroll: true });
    return true;
  }

  openTray() { this.#tray(!this.hud.top.classList.contains('has-tray')); }

  get first() { return { lobby: this.lobby.card(this.#mine?.vote) ?? this.lobby.first }[this.#host.screen] ?? null; }
  get homeFirst() { return this.finder.first; }

  // ---- inside ----

  get #mine() { return this.#room?.players.find((p) => p.id === this.#context.me); }
  get #course() { return this.#context.courses[this.#room?.map]; }
  get #inviteLabel() { return navigator.share && matchMedia('(pointer: coarse)').matches ? 'Share link' : 'Copy link'; }

  #show(screen) {
    if (this.#host.screen === screen) return;
    if (screen === 'lobby') this.#host.biome('');
    this.#calmDown();
    this.#host.go(screen);
    // Whoever is in the middle of a line keeps writing it.
    if (!this.chat.typing) this.#host.focus(this.first ?? this.#host.items()[0], true);
  }

  // People who came and went since the last word from the room. Bots do that all the time, so they are not news.
  #news(was, room) {
    if (!was) return;
    const here = (r) => new Set(r.players.filter((p) => !p.bot).map((p) => p.id)), before = here(was), now = here(room);
    for (const p of room.players) if (now.has(p.id) && !before.has(p.id)) this.chat.tell(`${p.name} joined`, { about: p.name });
    for (const p of was.players) if (before.has(p.id) && !now.has(p.id)) this.chat.tell(`${p.name} left`, { about: p.name });
    if (!room.open && was.host !== room.host) this.chat.tell(room.host === this.#context.me ? 'You are the host now' : `${this.#known.get(room.host)?.name ?? 'Someone'} is the host now`, { about: '\nhost' });
  }

  #fly() { if (!['game', 'pause'].includes(this.#host.screen)) this.#host.fly(this.#course); }

  // The focused button can vanish under the player, for one when someone else becomes the host.
  #keepFocus() {
    const { current } = this.#host;
    if (this.#host.screen === 'lobby' && !this.#host.sheet && !this.chat.typing && (!current || !current.checkVisibility())) this.#host.focus(this.first, true);
  }

  // Clocks, the reel and the results run on their own frames, only while such a screen is up.
  #tick() {
    if (this.#loop) return;
    const run = () => {
      this.#loop = 0;
      const { screen } = this.#host, now = this.#context.now();
      if (screen === 'lobby') this.lobby.tick(now);
      else if (screen === 'stage') this.stage.tick(now);
      else if (screen === 'table') this.table.tick(now);
      else return;
      this.#loop = requestAnimationFrame(run);
    };
    run();
  }

  #drop() {
    this.#room = null;
    this.#started = null;
    this.#watch(null);
    this.#jam(false);
    this.#item(null);
    this.#tray(false);
    this.#calmDown();
    this.finder.rest();
    this.link('online');
    this.chat.reset();
    delete this.#host.root.dataset.room;
    delete this.#host.root.dataset.race;
    delete this.#host.root.dataset.items;
    this.#host.touch.setMode('solo');
  }

  get #controls() { return this.#room?.allows.items === false ? 'bare' : 'race'; }

  #back() {
    this.finder.rest();
    this.#host.menu('title');
    this.#host.emit('close');
  }

  #watch(id) {
    if (id === this.#watched) return;
    if ((id === null) !== (this.#watched === null)) this.#host.touch.setMode(id === null ? this.#controls : 'watch');
    this.#watched = id;
    this.#host.root.classList.toggle('is-watching', id !== null);
  }

  #jam(on) {
    if (on === this.#jammed) return;
    this.#jammed = on;
    this.#host.root.classList.toggle('is-jammed', on);
  }

  #item(item) {
    if (item === this.#held) return;
    this.#held = item;
    this.#host.touch.setItem(item);
  }

  #emoteKey(e) {
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    if (!digit || digit > EMOTES.length) return false;
    this.#say(digit - 1);
    return true;
  }

  #say(index) { this.#host.emit('emote', { index }); }

  #tray(on) {
    clearTimeout(this.#trayTimer);
    this.hud.top.classList.toggle('has-tray', on);
    if (on) this.#trayTimer = setTimeout(() => this.#tray(false), 4000);
  }

  // Leaving takes two presses, so a stray Esc costs nobody a race.
  #leave() {
    if (this.#sure) { this.#calmDown(); this.#host.emit('leave'); return; }
    const labels = [...this.#host.root.querySelectorAll('[data-act="race-leave"] span')], was = labels.map((n) => n.textContent);
    labels.forEach((n) => { n.textContent = 'Press again to leave'; });
    this.#host.root.classList.add('is-leaving');
    this.#sure = { timer: setTimeout(() => this.#calmDown(), CONFIRM_MS), undo: () => labels.forEach((n, i) => { n.textContent = was[i]; }) };
  }

  #calmDown() {
    if (!this.#sure) return;
    clearTimeout(this.#sure.timer);
    this.#sure.undo();
    this.#sure = null;
    this.#host.root.classList.remove('is-leaving');
  }

  async #invite() {
    const url = this.#context.invite, say = (text) => { this.lobby.set.invite(text); setTimeout(() => this.lobby.set.invite(this.#inviteLabel), 2200); };
    if (this.#inviteLabel === 'Share link') {
      try { await navigator.share({ title: 'Soar', text: `Race me. Room ${this.#room?.code}`, url }); } catch { /* the player closed the sheet */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); say('Link copied'); } catch { say(copyByHand(url) ? 'Link copied' : url); }
  }
}

// Pages without https have no clipboard. This old way still works there.
function copyByHand(text) {
  const box = Object.assign(document.createElement('textarea'), { value: text });
  document.body.append(box);
  box.select();
  const done = document.execCommand('copy');
  box.remove();
  return done;
}
