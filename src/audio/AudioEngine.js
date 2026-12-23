import { energyFrom, fanfare, podium } from './arrangement.js';
import { Ambience } from './ambience.js';
import { warmUp, whenWarm } from './bank.js';
import { Effects } from './effects.js';
import { Mixer } from './mixer.js';
import { Score } from './score.js';
import { MOODS } from './theory.js';

// How each game state colours the mix: music lowpass, music level, world level, and how fast it moves.
const STATES = {
  menu: { hz: 20000, music: 1, world: 1, tau: 0.3 },
  ready: { hz: 20000, music: 0.9, world: 1, tau: 0.2 },
  running: { hz: 20000, music: 1, world: 1, tau: 0.2 },
  paused: { hz: 480, music: 0.5, world: 0, tau: 0.08 },
  dead: { hz: 360, music: 0.75, world: 1, tau: 0.06 },
  finished: { hz: 20000, music: 1, world: 1, tau: 0.1 },
};

const PARAM_INTERVAL = 1 / 40;

const clamp = (value, low, high, fallback) => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback);

export class AudioEngine {
  constructor({ context } = {}) {
    this.context = context ?? null;
    this.mood = 'menu';
    this.volumes = { master: 1, music: 1, sfx: 1 };
    this.flight = { speed: 0, flow: 0, left: false, right: false, altitude: 100, state: 'menu' };
    this.opened = false;
    this.effects = null;
    this.pending = 0;
    this.budget = 0;
    if (!context) warmUp();
  }

  // The context has to start inside the gesture. The graph follows as soon as its samples exist.
  unlock() {
    if (!this.opened) {
      const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!this.context && !Context) return;
      this.opened = true;
      this.context ??= new Context({ latencyHint: 0.025 });
      if (this.live) whenWarm(() => this.build());
      else this.build();
    }
    if (this.live && this.context.state !== 'running') this.context.resume().catch(() => {});
  }

  get live() {
    return typeof this.context.startRendering !== 'function';
  }

  build() {
    this.mixer = new Mixer(this.context);
    this.mixer.setBudget(this.budget);
    this.score = new Score(this.mixer, Math.random);
    this.ambience = new Ambience(this.mixer);
    this.ambience.setMood(this.mood);
    this.effects = new Effects(this.mixer, this.score, Math.random);
    this.mixer.setVolumes(this.volumes);
    this.enter(this.flight.state);
    this.score.begin(this.mood, { fade: 0.8 });
    this.score.tick();
    if (!this.live) return;
    this.mixer.bank.stock();
    // Keeps the music going on screens that do not run the game loop.
    setInterval(() => this.context.state === 'running' && this.score.tick(), 120);
    document.addEventListener('visibilitychange', () => {
      this.mixer.setCurtain(!document.hidden);
      if (!document.hidden) this.context.resume();
      // Suspending mid-wave would pop, so let the fade finish first.
      else setTimeout(() => document.hidden && this.context.suspend(), 150);
    });
  }

  enter(state) {
    const { hz, music, world, tau } = STATES[state];
    this.mixer.setMusicTone(hz, music, tau);
    this.mixer.setWorldLevel(world, 0.05);
  }

  setMood(mood) {
    if (!MOODS[mood] || (mood === this.mood && !this.score?.finale)) return;
    this.mood = mood;
    this.ambience?.setMood(mood);
    this.score?.begin(mood);
  }

  setBudget(budget) {
    this.budget = budget;
    this.mixer?.setBudget(budget);
  }

  setVolumes({ master, music, sfx } = {}) {
    this.volumes = {
      master: clamp(master, 0, 1, this.volumes.master),
      music: clamp(music, 0, 1, this.volumes.music),
      sfx: clamp(sfx, 0, 1, this.volumes.sfx),
    };
    this.mixer?.setVolumes(this.volumes);
  }

  update(dt, { speed, flow, left, right, altitude, state } = {}) {
    const before = this.flight.state;
    this.flight = {
      speed: clamp(speed, 0, 200, 0),
      flow: clamp(flow, 0, 1, 0),
      left: Boolean(left),
      right: Boolean(right),
      altitude: clamp(altitude, 0, 5000, 100),
      state: STATES[state] ? state : before,
    };
    if (!this.effects) return;

    const now = this.flight.state;
    if (now !== before) {
      this.enter(now);
      if (now === 'finished') this.score.resolve();
      else if (this.score.finale) this.score.begin(this.mood);
    }

    this.pending += clamp(dt, 0, 0.25, 0);
    if (this.pending < (this.budget ? 0.05 : PARAM_INTERVAL)) return;
    const step = this.pending;
    this.pending = 0;

    const flying = now === 'running' || now === 'dead';
    if (now !== 'paused') {
      this.score.setTarget(now === 'running' ? Math.max(0.08, energyFrom(this.flight.speed, this.flight.flow)) : 0, now === 'dead' ? step * 0.3 : step);
    }
    this.ambience.update(step, {
      ...this.flight,
      speed: now === 'finished' ? this.flight.speed * 0.4 : this.flight.speed,
      moving: flying || now === 'finished',
      left: this.flight.left && now === 'running',
      right: this.flight.right && now === 'running',
    });
    if (!this.budget || !this.live) this.score.tick();
  }

  hookFire(side) {
    this.effects?.hookFire(side);
  }

  hookHit(side, hit) {
    this.effects?.hookHit(side, Boolean(hit?.sync));
  }

  hookRelease(side, speed) {
    this.effects?.hookRelease(side, speed);
  }

  gate(index, total) {
    this.effects?.gate(index, total);
  }

  mote(chain) {
    this.effects?.mote(chain);
  }

  burst() {
    this.effects?.burst();
  }

  nearMiss(strength) {
    this.effects?.nearMiss(strength);
  }

  crash() {
    this.effects?.crash();
  }

  fall() {
    this.effects?.fall();
  }

  respawn() {
    this.effects?.respawn();
  }

  finish(medal) {
    this.score?.celebrate(fanfare(medal));
  }

  thunder(delaySeconds, distance) {
    this.effects?.thunder(delaySeconds, distance);
  }

  whale() {
    this.effects?.whale();
  }

  count(n) {
    this.effects?.count(n);
  }

  launch() {
    this.effects?.launch();
  }

  tow() {
    this.effects?.tow();
  }

  slingshot() {
    this.effects?.slingshot();
  }

  relic() {
    this.effects?.relic();
  }

  drawTick(progress) {
    this.effects?.drawTick(progress);
  }

  item(kind) {
    this.effects?.item(kind);
  }

  useItem(kind, near) {
    this.effects?.useItem(kind, near);
  }

  struck(kind) {
    this.effects?.struck(kind);
  }

  blocked() {
    this.effects?.blocked();
  }

  hit() {
    this.effects?.hit();
  }

  place(better) {
    this.effects?.place(better);
  }

  lastCall() {
    this.effects?.lastCall();
  }

  podium(place) {
    this.score?.celebrate(podium(place));
  }

  uiMove() {
    this.effects?.uiMove();
  }

  uiSelect() {
    this.effects?.uiSelect();
  }
}
