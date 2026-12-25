import { gateNote, moteNote, scale } from './scale.js';

const SIDES = {
  left: { pan: -0.4, pitch: 1.06 },
  right: { pan: 0.4, pitch: 0.94 },
};

const unit = (value, fallback = 0) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback);

export class Effects {
  constructor(mixer, music, rand) {
    this.mixer = mixer;
    this.music = music;
    this.rand = rand;
    this.lastMote = -1;
    this.swishSide = 1;
  }

  get now() {
    return this.mixer.context.currentTime;
  }

  vary(amount) {
    return 1 + (this.rand() * 2 - 1) * amount;
  }

  // Tuned sounds play straight after each other, `every` seconds apart.
  run(inst, notes, { every = 0, delay = 0, gain, fade = 0, ...options }) {
    const { mixer, now } = this;
    notes.forEach((midi, i) => mixer.play(mixer.bank.note(inst, midi), { at: now + delay + i * every, gain: gain * (1 - fade * i), ...options }));
  }

  // `count` notes that fit the song right now, from `low` up.
  tones(low, count) {
    return scale(this.music.key, low, low + 24).slice(0, count);
  }

  hookFire(side) {
    const { pan, pitch } = SIDES[side] ?? SIDES.right;
    this.mixer.play('fire', { rate: pitch * this.vary(0.04), gain: 0.7, pan, verb: 0.08 });
  }

  hookHit(side, sync) {
    const { pan, pitch } = SIDES[side] ?? SIDES.right;
    const { mixer } = this;
    mixer.play('hit', { rate: pitch * this.vary(0.04), gain: 1.15, pan: pan * 0.8, verb: 0.16 });
    mixer.duck(sync ? 0.22 : 0.12, 0.05, 0.12);
    if (!sync) return;
    const [low, , high] = this.tones(side === 'left' ? 81 : 76, 3);
    this.run('chime', [low, high], { delay: 0.02, every: 0.06, gain: 0.6, fade: 0.2, pan: pan * 0.5, verb: 0.3 });
  }

  hookRelease(side, speed) {
    const { pan, pitch } = SIDES[side] ?? SIDES.right;
    const s = unit(speed / 80);
    this.mixer.play('release', { rate: pitch * (0.85 + 0.3 * s) * this.vary(0.05), gain: 0.22 + 0.6 * s, pan, panTo: -pan * 0.6, verb: 0.1 });
  }

  gate(index, total) {
    const { mixer } = this;
    const midi = gateNote(this.music.key, index, total);
    const [, above] = scale(this.music.key, midi, midi + 12);
    this.run('chime', [midi, above], { every: 0.07, gain: 0.8, fade: 0.35, verb: 0.35 });
    mixer.play('gust', { gain: 0.5, rate: 1.3 * this.vary(0.05), verb: 0.2, pan: -0.3, panTo: 0.3 });
    mixer.duck(0.25, 0.12, 0.25);
  }

  mote(chain) {
    const { now } = this;
    // A dense trail is played softer, so ten a second stays a shimmer.
    const gap = Math.min(1, (now - this.lastMote) / 0.35);
    this.lastMote = now;
    this.run('glock', [moteNote(this.music.key, chain)], { gain: 0.18 + 0.2 * gap, pan: this.rand() * 0.8 - 0.4, verb: 0.2, length: 0.5, release: 0.5 });
  }

  burst() {
    const { mixer } = this;
    mixer.play('boom', { gain: 1.8, rate: this.vary(0.04), verb: 0.25 });
    mixer.play('gust', { gain: 1.6, rate: 0.95 * this.vary(0.05), verb: 0.2, pan: -0.3, panTo: 0.3 });
    mixer.duck(0.55, 0.16, 0.4);
  }

  nearMiss(strength) {
    const s = unit(strength, 0.5);
    this.swishSide *= -1;
    this.mixer.play('swish', { gain: 0.5 + 0.6 * s, rate: (1.1 - 0.25 * s) * this.vary(0.05), pan: -0.9 * this.swishSide, panTo: 0.9 * this.swishSide, verb: 0.1 });
  }

  // Far off an arm like that is only a weight on the air. Its creak comes with the last hundred metres.
  distant(near) {
    const n = unit(near, 1);
    return { n, verb: 0.35 - 0.2 * n, filter: n > 0.9 ? undefined : 450 * 18 ** n };
  }

  windup(near) {
    const { n, ...air } = this.distant(near);
    this.mixer.play('windup', { gain: 0.3 + 1.1 * n ** 1.4, rate: this.vary(0.03), ...air });
  }

  // The palm crosses from your right and the back of the hand from your left. Nobody said which: they take turns.
  swing(near, back) {
    const { n, ...air } = this.distant(near), side = (back === undefined ? (this.swishSide *= -1) < 0 : back) ? -1 : 1;
    this.mixer.play('swing', { gain: 0.3 + 1.4 * n ** 1.4, rate: this.vary(0.04), pan: 0.85 * side, panTo: -0.85 * side, ...air });
  }

  // Louder than anything else that can happen to you, and then the stars go round your head.
  slap() {
    const { mixer } = this, stars = this.tones(91, 4);
    mixer.play('slap', { gain: 1.75, rate: this.vary(0.04), verb: 0.22 });
    mixer.play('boom', { gain: 0.7, rate: 0.7, verb: 0.2 });
    this.run('glock', [stars[3], stars[1], stars[2], stars[0]], { delay: 0.24, every: 0.085, gain: 0.36, fade: 0.12, pan: 0.4, panTo: -0.4, verb: 0.3 });
    mixer.duck(0.66, 0.35, 0.5);
  }

  // He missed: the wind of it, then a cheeky little fanfare.
  dodge(strength) {
    const [low, middle, , high, top] = this.tones(72, 5);
    this.nearMiss(strength);
    this.run('marimba', [low, middle, high], { delay: 0.1, every: 0.07, gain: 0.5, verb: 0.15 });
    this.run('chime', [top], { delay: 0.33, gain: 0.55, verb: 0.35 });
  }

  // Most things that throw you are a blast of air. The ones in the house have a voice of their own.
  pad(kind, note) {
    const { mixer } = this, i = Math.max(0, Math.floor(note) || 0);
    if (kind === 'drum') {
      mixer.play('tom', { gain: 1.5, rate: this.vary(0.03), verb: 0.2 });
      mixer.play('boom', { gain: 0.8, rate: 0.8, verb: 0.2 });
    } else if (kind === 'toaster') {
      mixer.play('toaster', { gain: 1.4, rate: this.vary(0.03), verb: 0.15 });
      mixer.play('gust', { gain: 1.1, rate: 1.1, verb: 0.15 });
      this.run('glock', this.tones(91, 1), { delay: 0.05, gain: 0.5, verb: 0.3 });
    } else if (kind === 'strings') {
      // A full chord that fits the song, a step higher on every string you land on.
      const chord = scale(this.music.key, 48, 96).slice(Math.min(i, 4) * 2);
      this.run('piano', [0, 3, 5, 7, 10].map((k) => chord[k]), { every: 0.018, gain: 0.75, fade: 0.08, verb: 0.35 });
      mixer.play('gust', { gain: 0.8, rate: 1.2 * this.vary(0.04), verb: 0.2 });
    } else if (kind === 'bubble') {
      this.run('glock', this.tones(79, 3), { every: 0.035, gain: 0.5, verb: 0.35 });
      mixer.play('gust', { gain: 0.8, rate: 1.5 * this.vary(0.06), verb: 0.15 });
    } else if (kind === 'stool') {
      // A cap as tight as a drum, and the hollow knock of the stalk under it.
      mixer.play('tom', { gain: 1.1, rate: 1.45 * this.vary(0.05), verb: 0.12 });
      this.run('marimba', this.tones(55, 2), { every: 0.05, gain: 0.7, verb: 0.15 });
    } else if (kind === 'seed') {
      mixer.play('swish', { gain: 0.8, rate: 1.5 * this.vary(0.06), pan: -0.4, panTo: 0.4, verb: 0.12 });
      this.run('marimba', this.tones(76, 3), { every: 0.045, gain: 0.42, verb: 0.2 });
    } else if (kind === 'bell') {
      // Each one is a step higher, so flying through all of them plays you home.
      const up = scale(this.music.key, 72, 108);
      this.run('bell', [up[Math.min(i, up.length - 1)] - 12], { gain: 0.62, length: 1.4, release: 1.2, verb: 0.4 });
      this.run('chime', [up[Math.min(i + 2, up.length - 1)]], { delay: 0.05, gain: 0.5, verb: 0.4 });
    } else if (kind === 'pond') {
      // A flat stone on still water, a step higher with every skip.
      const up = scale(this.music.key, 76, 112);
      mixer.play('swish', { gain: 1.1, rate: 1.15 * this.vary(0.06), pan: -0.3, panTo: 0.3, verb: 0.2 });
      this.run('glock', [up[Math.min(i * 2, up.length - 1)], up[Math.min(i * 2 + 1, up.length - 1)]], { every: 0.05, gain: 0.46, verb: 0.35 });
    } else if (kind === 'sprinkler') {
      mixer.play('gust', { gain: 1.2, rate: 1.7 * this.vary(0.05), verb: 0.12 });
      this.run('glock', this.tones(88, 5).reverse(), { every: 0.04, gain: 0.34, fade: 0.1, verb: 0.3 });
    } else return this.burst();
    mixer.duck(0.45, 0.16, 0.4);
  }

  // A hook that runs away along a string, and what comes after its end.
  zip(side) {
    const { pan } = SIDES[side] ?? SIDES.right;
    this.mixer.play('zip', { gain: 1, rate: this.vary(0.05), pan, verb: 0.12 });
    this.run('marimba', this.tones(72, 4), { every: 0.05, gain: 0.34, verb: 0.15 });
  }

  fling(side) {
    const { pan } = SIDES[side] ?? SIDES.right;
    this.mixer.play('gust', { gain: 1.2, rate: 1.35, pan, panTo: -pan, verb: 0.15 });
    this.run('chime', this.tones(79, 2), { every: 0.06, gain: 0.42, verb: 0.3 });
    this.mixer.duck(0.22, 0.1, 0.25);
  }

  crash() {
    this.mixer.play('crash', { gain: 1.6, rate: this.vary(0.05), verb: 0.2 });
    this.mixer.duck(0.6, 0.25, 0.5);
  }

  fall() {
    this.mixer.play('fall', { gain: 0.95, verb: 0.25 });
    this.mixer.duck(0.4, 0.3, 0.6);
  }

  respawn() {
    this.mixer.play('swell', { gain: 0.45, verb: 0.15 });
    this.run('chime', this.tones(76, 3), { delay: 0.55, every: 0.06, gain: 0.32, verb: 0.3 });
  }

  // Two opposing strokes converge at the centre. Stretch the recordings so
  // the gust and cymbal crescendos peak together just before contact.
  clashCharge(duration) {
    const { mixer, now } = this;
    const length = Math.max(0.15, Math.min(3, Number.isFinite(duration) ? duration : 1));
    const stroke = { at: now, panTo: 0, length, release: 0.055, priority: true };
    mixer.play('gust', { ...stroke, rate: 0.45 / length, gain: 0.73, pan: -0.85, verb: 0.25 });
    mixer.play('swell', { ...stroke, rate: 0.5 / length, gain: 0.68, pan: 0.85, verb: 0.3 });
  }

  // Steel first, then a pressure front and the low roll reflected by the stands.
  // Only the impact event fires this, so the wind-up cannot trigger it early.
  clash(strength) {
    const { mixer, now } = this;
    const near = unit(strength, 1);
    if (!near) return;
    mixer.play('clang', { gain: 1.55 * near ** 2, rate: 0.78, filter: 1200 + 8500 * near, verb: 0.36 });
    mixer.play('boom', { at: now + 0.012, gain: 1.74 * near, rate: 0.79, verb: 0.17 });
    mixer.play('pulse', { at: now + 0.035, gain: 1.15 * near, rate: 0.84, verb: 0.28, priority: true });
    this.arenaCrowd = mixer.play('crowd', { at: now + 0.22, gain: 1.25 * near, verb: 0.32, priority: true });
    mixer.play('thunder', { at: now + 0.085, gain: 0.76 * near, rate: 0.81, filter: 420 + 850 * near,
      length: 0.78, release: 1.1, pan: -0.42, panTo: 0.42, verb: 0.3, priority: true });
    mixer.duck(0.67 * near, 0.35, 0.58);
  }

  // Follow the listener throughout the cheer, including a rapid exit on the wave.
  arenaDistance(distance) {
    if (!this.arenaCrowd) return;
    if (this.now >= this.arenaCrowd.end) { this.arenaCrowd = null; return; }
    const fade = unit((345 - distance) / 180);
    this.arenaCrowd.setLevel(1.25 * fade * fade * (3 - 2 * fade));
  }

  cityRise() {
    if (this.rise?.end > this.now) this.rise.stop(this.now);
    this.rise = this.mixer.play('cityRise', { gain: 1.15, priority: true });
    this.mixer.duck(0.42, 3.4, 0.55);
  }

  breach() {
    const { mixer } = this;
    mixer.play('swish', { rate: 0.78, gain: 0.95, pan: -0.45, panTo: 0.45, verb: 0.14 });
    mixer.play('gust', { rate: 1.25, gain: 1.15, pan: 0.6, panTo: -0.6, verb: 0.18 });
    mixer.play('swell', { rate: 1.42, gain: 0.48, verb: 0.24 });
    mixer.duck(0.32, 0.12, 0.35);
  }

  // A close strike cracks. A far one only rolls.
  thunder(delay, distance) {
    const { mixer } = this;
    const at = this.now + Math.max(0, Number.isFinite(delay) ? delay : 0);
    const far = unit(distance / 1500, 0.4);
    const pan = this.rand() * 1.2 - 0.6;
    if (far < 0.4) mixer.play('thunder', { at, gain: 1 - far, rate: this.vary(0.08), pan: pan * 0.6, verb: 0.15 });
    else mixer.play('rumble', { at, gain: 1.1 - 0.6 * far, rate: (1.05 - 0.15 * far) * this.vary(0.08), pan, verb: 0.15 });
    mixer.duck(0.25 * (1 - far), 0.5, 1, at);
  }

  // The great bell. It reaches the whole map, late and dull from far away.
  toll(distance) {
    const { mixer } = this;
    const far = unit(distance / 2400, 0.5);
    const at = this.now + Math.min(1.5, (far * 2400) / 340);
    mixer.play('toll', { at, gain: 1.5 * (1 - far) ** 2 + 0.12, verb: 0.15 + 0.25 * far });
    mixer.duck(0.4 * (1 - far) ** 2, 0.4, 1.2, at);
  }

  // 3, 2 and 1 climb and hit harder. Zero lands on everything.
  count(n) {
    const { mixer } = this;
    const left = Number.isFinite(n) ? Math.min(3, Math.max(0, Math.round(n))) : 0;
    const steps = this.tones(72, 6);
    if (left) {
      const build = 3 - left;
      mixer.play(mixer.bank.exact('drum', build + 1), { gain: 0.8 + build * 0.25, verb: 0.15 });
      this.run('bell', [steps[build] - 12], { gain: 0.5 + build * 0.12, length: 0.6, release: 0.6, verb: 0.2 });
      return;
    }
    mixer.play(mixer.bank.exact('drum', 3), { gain: 1.3, verb: 0.2 });
    mixer.play('cymbal', { gain: 0.8, verb: 0.15, pan: 0.2 });
    mixer.play('boom', { gain: 0.7, verb: 0.2 });
    this.run('bell', [steps[3] - 12, steps[5] - 12], { gain: 0.75, verb: 0.3 });
    mixer.duck(0.4, 0.2, 0.4);
  }

  launch() {
    this.mixer.play('gust', { gain: 1.3, rate: 1.15, pan: -0.4, panTo: 0.4, verb: 0.2 });
    this.run('chime', this.tones(76, 3), { every: 0.05, gain: 0.5, verb: 0.3 });
    this.mixer.duck(0.25, 0.12, 0.25);
  }

  // Your hook in somebody's harness.
  tow() {
    this.mixer.play('hit', { gain: 1, rate: 1.25 * this.vary(0.04), pan: 0.2, verb: 0.12 });
    this.mixer.play('swish', { gain: 0.8, rate: 1.2, pan: 0.5, panTo: -0.3, verb: 0.1 });
    this.mixer.duck(0.15, 0.06, 0.15);
  }

  slingshot() {
    this.mixer.play('gust', { gain: 1.3, rate: 1.4, pan: -0.8, panTo: 0.8, verb: 0.15 });
    this.mixer.play('release', { gain: 0.9, rate: 1.1, verb: 0.1 });
    this.run('chime', this.tones(81, 2), { every: 0.06, delay: 0.05, gain: 0.45, verb: 0.3 });
    this.mixer.duck(0.25, 0.1, 0.25);
  }

  relic() {
    this.mixer.play('glitter', { gain: 0.4, verb: 0.2 });
    this.run('marimba', this.tones(77, 4), { every: 0.06, gain: 0.52, verb: 0.15 });
  }

  // Climbs with `progress`, so a wheel that slows down still sounds as if it is getting somewhere.
  drawTick(progress) {
    const t = unit(progress);
    const steps = scale(this.music.key, 72, 96);
    this.mixer.play('tock', { kind: 'ui', gain: 0.28 + 0.2 * t, rate: 0.95 + 0.15 * t, verb: 0.05 });
    this.run('marimba', [steps[Math.round(t * (steps.length - 1))]], { kind: 'ui', gain: 0.22 + 0.2 * t, verb: 0.1, length: 0.3, release: 0.3 });
  }

  // Picked up: a small taste of what it will do.
  item(kind) {
    const { mixer } = this;
    if (kind === 'gale') mixer.play('gust', { gain: 0.9, rate: 1.3, pan: -0.5, panTo: 0.5, verb: 0.2 });
    else if (kind === 'bolt') mixer.play('spark', { gain: 0.9, verb: 0.1 });
    else if (kind === 'pulse') mixer.play('pulse', { gain: 0.8, rate: 1.15, verb: 0.15 });
    else mixer.play('glitter', { gain: 0.45, rate: 0.9, verb: 0.25 });
    this.run('chime', this.tones(kind === 'ward' ? 84 : 79, 2), { every: 0.09, gain: 0.4, verb: 0.3 });
  }

  // Far away the hit loses its edge first and its weight last.
  useItem(kind, near) {
    const { mixer } = this;
    const n = unit(near, 1);
    const level = 0.2 + 0.8 * n ** 1.3;
    const air = { verb: 0.15 + 0.3 * (1 - n), filter: n > 0.95 ? undefined : 1300 * 10 ** n };
    const play = (name, gain, options) => mixer.play(name, { gain: gain * level, ...air, ...options });
    if (kind === 'gale') {
      play('gust', 1.5, { rate: 0.8, pan: -0.5, panTo: 0.5 });
      play('gust', 1, { rate: 1.2, at: this.now + 0.12, pan: 0.5, panTo: -0.3 });
    } else if (kind === 'bolt') {
      play('spark', 1.5, { rate: this.vary(0.05) });
      play('thunder', 0.8, { rate: 1.3, length: 0.9, release: 1 });
    } else if (kind === 'pulse') {
      play('pulse', 1.6, { rate: this.vary(0.03) });
    } else {
      play('glitter', 0.55, { rate: 0.85 });
      this.run('chime', this.tones(72, 3), { every: 0.04, gain: 0.34 * level, ...air });
    }
    mixer.duck(0.3 * n, 0.12, 0.3);
  }

  struck(kind) {
    const { mixer } = this;
    mixer.play('crash', { gain: 1.2, rate: 1.1 * this.vary(0.03), verb: 0.12 });
    if (kind === 'pulse') mixer.play('pulse', { gain: 1.1, verb: 0.12 });
    else mixer.play('spark', { gain: 1.3, rate: 0.95, verb: 0.12 });
    mixer.duck(0.7, 0.3, 0.45);
  }

  blocked() {
    const { mixer } = this;
    mixer.play('clang', { gain: 1.2, rate: this.vary(0.03), verb: 0.25 });
    this.run('chime', this.tones(84, 2), { delay: 0.05, every: 0.05, gain: 0.4, verb: 0.35 });
    mixer.duck(0.25, 0.1, 0.25);
  }

  // Your own relic lands on somebody: dry and short, so it never sounds like being hit.
  hit() {
    this.mixer.play('hit', { gain: 0.8, rate: 1.3 * this.vary(0.03), verb: 0.08 });
    this.run('marimba', this.tones(79, 2), { every: 0.055, gain: 0.6, verb: 0.15 });
  }

  place(better) {
    const [low, , high] = this.tones(better ? 77 : 72, 3);
    this.run('marimba', better ? [low, high] : [high, low], { every: 0.09, gain: 0.48, verb: 0.15 });
  }

  // The bell for the last lap.
  lastCall() {
    const [low, , , high] = this.tones(65, 4);
    this.run('bell', [high, low, high, low], { every: 0.3, gain: 0.6, fade: 0.08, length: 1.2, release: 1, verb: 0.25 });
    this.mixer.duck(0.4, 0.8, 0.5);
  }

  cheer(level) {
    this.mixer.play('crowd', { gain: level, verb: 0.1 });
  }

  // Lumens come in: a handful of coins, more of them for more.
  paid(amount) {
    const count = Math.min(7, 3 + Math.floor(Math.max(0, amount || 0) / 40));
    this.run('glock', scale(this.music.key, 84, 110).slice(0, count), { kind: 'ui', every: 0.055, gain: 0.3, fade: 0.04, verb: 0.2, length: 0.4, release: 0.4 });
  }

  // Something from the shop is theirs. `rank` is how rare it is, from 0 to 3: a few notes up to a bell, and the rarer it is the
  // more there is under it.
  bought(rank) {
    const r = Math.min(3, Math.max(0, Math.floor(rank) || 0)), notes = this.tones(65, r > 2 ? 3 : 4), top = this.now + 0.085 * notes.length;
    this.run('marimba', notes, { kind: 'ui', every: 0.085, gain: 0.5, verb: 0.2 });
    this.run('chime', [notes.at(-1) + 12], { kind: 'ui', delay: 0.085 * notes.length, gain: 0.6, verb: 0.4 });
    if (r < 2) this.mixer.play('gust', { kind: 'ui', gain: 0.5 + 0.2 * r, rate: 1.25, pan: -0.5, panTo: 0.5, verb: 0.2 });
    if (r > 0) this.mixer.play('glitter', { kind: 'ui', at: top, gain: 0.3 + 0.12 * r, verb: 0.3 });
    if (r > 1) this.mixer.play('cymbal', { kind: 'ui', at: top, gain: 0.3 + 0.2 * r, verb: 0.3 });
    if (r > 2) this.mixer.play('boom', { kind: 'ui', at: top, gain: 1, verb: 0.3 });
  }

  // A friend calls: two bells, a fourth apart, twice.
  invited() {
    const [low, , , high] = this.tones(77, 4);
    this.run('chime', [low, high], { kind: 'ui', every: 0.13, gain: 0.62, verb: 0.35 });
    this.run('chime', [low, high], { kind: 'ui', delay: 0.42, every: 0.13, gain: 0.44, verb: 0.4 });
  }

  // Other news of friends, softer.
  news() { this.run('marimba', this.tones(77, 3), { kind: 'ui', every: 0.09, gain: 0.34, verb: 0.2 }); }

  uiMove() {
    this.mixer.play('tick', { kind: 'ui', gain: 0.1, rate: this.vary(0.03) });
  }

  uiSelect() {
    this.mixer.play('tock', { kind: 'ui', gain: 0.35 });
    this.run('marimba', this.tones(72, 3).filter((_, i) => i !== 1), { kind: 'ui', every: 0.07, gain: 0.34, verb: 0.12 });
  }
}
