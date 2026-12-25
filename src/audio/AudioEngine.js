import { Ambience } from './ambience.js';
import { Bank } from './bank.js';
import { Effects } from './effects.js';
import { Mixer } from './mixer.js';
import { Music } from './music.js';

const MOODS = ['menu', 'dawn', 'storm', 'night', 'neon', 'ember', 'tide', 'cosmos', 'gorge', 'candy', 'clock', 'home'];
const FINALES = { author: 'triumph', gold: 'triumph', silver: 'success', bronze: 'arrival' };
const PODIUM = ['triumph', 'success', 'arrival'];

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

// How hard you are flying, 0 to 1.
function energyFrom(speed, flow) {
  const s = Math.min(1, Math.max(0, (speed - 10) / 58));
  return Math.min(1, 0.62 * s + 0.48 * flow);
}

const clamp = (value, low, high, fallback) => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback);

export class AudioEngine {
  constructor({ context, DeckType } = {}) {
    this.context = context ?? null;
    this.DeckType = DeckType;
    this.mood = 'menu';
    this.volumes = { master: 1, music: 1, sfx: 1 };
    this.flight = { speed: 0, flow: 0, left: false, right: false, altitude: 100, state: 'menu' };
    this.effects = null;
    this.finale = false;
    this.pending = 0;
    this.budget = 0;
    this.bank = new Bank();
  }

  // The context and the players have to start inside the gesture.
  unlock() {
    if (!this.effects) {
      const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!this.context && !Context) return;
      this.context ??= new Context({ latencyHint: 0.025 });
      this.build();
    }
    if (this.live && this.context.state !== 'running') this.context.resume().catch(() => {});
    if (this.live && !document.hidden) this.music.resume();
  }

  get live() {
    return typeof this.context.startRendering !== 'function';
  }

  build() {
    this.mixer = new Mixer(this.context, this.bank);
    this.mixer.setBudget(this.budget);
    this.music = new Music(this.mixer, { DeckType: this.DeckType });
    this.ambience = new Ambience(this.mixer);
    this.effects = new Effects(this.mixer, this.music, Math.random);
    this.mixer.setVolumes(this.volumes);
    this.enter(this.flight.state);
    this.ambience.setPlace(this.mood);
    this.music.play(this.mood, { fade: 0.8 });
    if (!this.live) return;
    document.addEventListener('visibilitychange', () => {
      this.mixer.setCurtain(!document.hidden);
      if (!document.hidden) {
        this.context.resume();
        this.music.resume();
      } else {
        // Suspending mid-wave would pop, so let the fade finish first.
        setTimeout(() => {
          if (!document.hidden) return;
          this.music.sleep();
          this.context.suspend();
        }, 150);
      }
    });
  }

  enter(state) {
    const { hz, music, world, tau } = STATES[state];
    this.mixer.setMusicTone(hz, music, tau);
    this.mixer.setWorldLevel(world, 0.05);
  }

  setMood(mood) {
    if (mood === 'atlantis') mood = 'tide';
    if (!MOODS.includes(mood)) return;
    this.mood = mood;
    this.finale = false;
    this.ambience?.setPlace(mood);
    this.music?.play(mood);
  }

  // The last bars of a real piece, straight over whatever was playing. The menu's song follows it.
  end(name) {
    this.finale = true;
    this.music?.play(name, { fade: 0.02, leave: 0.35 });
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

  update(dt, { speed, flow, left, right, altitude, state, outside, arenaDistance = Infinity } = {}) {
    const before = this.flight.state;
    this.flight = {
      speed: clamp(speed, 0, 200, 0),
      flow: clamp(flow, 0, 1, 0),
      left: Boolean(left),
      right: Boolean(right),
      altitude: clamp(altitude, 0, 5000, 100),
      outside: clamp(outside, 0, 1, 0),
      state: STATES[state] ? state : before,
    };
    if (!this.effects) return;

    const now = this.flight.state;
    this.effects.arenaDistance(arenaDistance);
    if (now !== before) {
      this.enter(now);
      if (now === 'finished' && !this.finale) this.end('menu');
      else if (now !== 'finished' && this.finale) this.setMood(this.mood);
    }

    this.pending += clamp(dt, 0, 0.25, 0);
    if (this.pending < (this.budget ? 0.05 : PARAM_INTERVAL)) return;
    const step = this.pending;
    this.pending = 0;

    const flying = now === 'running' || now === 'dead';
    if (now === 'running' || now === 'ready') this.mixer.setDrive(energyFrom(this.flight.speed, this.flight.flow));
    else if (now !== 'paused') this.mixer.setDrive(1);
    this.ambience.update(step, {
      ...this.flight,
      speed: now === 'finished' ? this.flight.speed * 0.4 : this.flight.speed,
      moving: flying || now === 'finished',
      left: this.flight.left && now === 'running',
      right: this.flight.right && now === 'running',
    });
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

  // A giant's arm: drawn back, thrown, and landed on you, or not. `near` is 0 far off and 1 within its reach, `back`
  // tells a backhand, which comes from your left.
  windup(near) {
    this.effects?.windup(near);
  }

  swing(near, back) {
    this.effects?.swing(near, back);
  }

  slap() {
    this.effects?.slap();
  }

  dodge(strength) {
    this.effects?.dodge(strength);
  }

  // Things that throw you, by what they are, and strings you ride. `note` counts along a row of them.
  pad(kind, note) {
    this.effects?.pad(kind, note);
  }

  zip(side) {
    this.effects?.zip(side);
  }

  fling(side) {
    this.effects?.fling(side);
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
    this.end(FINALES[medal] ?? 'rest');
  }

  thunder(delaySeconds, distance) {
    this.effects?.thunder(delaySeconds, distance);
  }

  cityRise() {
    this.effects?.cityRise();
  }

  clashCharge(duration) {
    this.effects?.clashCharge(duration);
  }

  clash(strength) {
    this.effects?.clash(strength);
  }

  breach() {
    this.effects?.breach();
  }

  toll(distance) {
    this.effects?.toll(distance);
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
    this.end(PODIUM[place - 1] ?? 'rest');
    this.effects?.cheer({ 1: 0.9, 2: 0.65, 3: 0.5 }[place] ?? 0.3);
  }

  paid(amount) {
    this.effects?.paid(amount);
  }

  bought(rank) {
    this.effects?.bought(rank);
  }

  invited() {
    this.effects?.invited();
  }

  news() {
    this.effects?.news();
  }

  uiMove() {
    this.effects?.uiMove();
  }

  uiSelect() {
    this.effects?.uiSelect();
  }
}
