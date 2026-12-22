import { chordTones, gateNote, ladder, moteNote, pitchClass } from './theory.js';

const SIDES = {
  left: { pan: -0.4, pitch: 1.16 },
  right: { pan: 0.4, pitch: 0.86 },
};

const unit = (value, fallback = 0) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback);

export class Effects {
  constructor(mixer, score, rand) {
    this.mixer = mixer;
    this.score = score;
    this.rand = rand;
    this.turn = 0;
    this.lastMote = -1;
    this.swishSide = 1;
  }

  get now() {
    return this.mixer.context.currentTime;
  }

  // Never the same take twice in a row.
  take(names) {
    this.turn++;
    return names[this.turn % names.length];
  }

  vary(amount) {
    return 1 + (this.rand() * 2 - 1) * amount;
  }

  tuned(inst, midi, options) {
    this.mixer.play(this.mixer.bank.pitched(inst, midi), options);
  }

  hookFire(side) {
    const { pan, pitch } = SIDES[side] ?? SIDES.right;
    this.mixer.play(this.take(['launchA', 'launchB']), { rate: pitch * this.vary(0.03), gain: 0.44, pan, verb: 0.1 });
  }

  hookHit(side, sync) {
    const { pan, pitch } = SIDES[side] ?? SIDES.right;
    const { mixer, now } = this;
    mixer.play(this.take(['clankA', 'clankB', 'clankC']), { rate: pitch * this.vary(0.03), gain: 0.8, pan: pan * 0.8, verb: 0.2 });
    mixer.duck(sync ? 0.22 : 0.12, 0.05, 0.12);
    if (!sync) return;
    const { chord } = this.score.harmony(now);
    const low = side === 'left' ? 76 : 71;
    const tones = chordTones(chord, low, low + 24);
    [0, 2, 4].forEach((i, n) => this.tuned('glass', tones[i], {
      at: now + 0.02 + n * 0.045, gain: 0.26 - n * 0.045, pan: pan * (0.6 - n * 0.6), verb: 0.4, echo: 0.2,
    }));
    this.tuned('bell', tones[0] - 12, { at: now + 0.02, gain: 0.13, pan: pan * 0.5, verb: 0.3 });
  }

  hookRelease(side, speed) {
    const { pan, pitch } = SIDES[side] ?? SIDES.right;
    const s = unit(speed / 80);
    this.mixer.play('release', { rate: pitch * (0.8 + 0.4 * s) * this.vary(0.04), gain: 0.11 + 0.3 * s, pan, panTo: -pan * 0.6, verb: 0.12 });
  }

  gate(index, total) {
    const { mixer, now } = this;
    const { mood, chord } = this.score.harmony(now);
    const midi = gateNote(mood, chord, index, total);
    this.tuned('bell', midi, { gain: 0.31, verb: 0.42, echo: 0.12 });
    this.tuned('bell', midi - 12, { gain: 0.15, verb: 0.3, pan: -0.2 });
    const above = chordTones(chord, midi + 3, midi + 22).slice(0, 3);
    above.forEach((m, i) => this.tuned('glass', m, { at: now + 0.07 + i * 0.06, gain: 0.15 - i * 0.025, pan: 0.5 - i * 0.5, verb: 0.5, echo: 0.2 }));
    mixer.play('air', { gain: 0.42, rate: this.vary(0.05), verb: 0.3 });
    mixer.duck(0.25, 0.12, 0.25);
  }

  mote(chain) {
    const { now } = this;
    const { mood, chord } = this.score.harmony(now);
    // A dense trail is played softer, so ten a second stays a shimmer.
    const gap = Math.min(1, (now - this.lastMote) / 0.35);
    this.lastMote = now;
    this.tuned('glass', moteNote(mood, chord, chain), {
      gain: 0.045 + 0.065 * gap, pan: this.rand() * 0.8 - 0.4, verb: 0.25, echo: 0.1, length: 0.5, release: 0.5,
    });
  }

  burst() {
    const { mixer, now } = this;
    mixer.play('burst', { gain: 0.85, rate: this.vary(0.02), verb: 0.32 });
    mixer.play('air', { gain: 0.4, rate: 1.3, verb: 0.3, panTo: 0.3, pan: -0.3 });
    const { chord } = this.score.harmony(now);
    const root = 50 + pitchClass(chord.root - 50);
    [0, 7, 12].forEach((i, n) => this.tuned('bell', root + i, { at: now + 0.015, gain: 0.13, pan: n * 0.4 - 0.4, verb: 0.5 }));
    mixer.duck(0.55, 0.16, 0.4);
  }

  nearMiss(strength) {
    const s = unit(strength, 0.5);
    this.swishSide *= -1;
    this.mixer.play('swish', {
      gain: 0.22 + 0.34 * s, rate: (1.15 - 0.3 * s) * this.vary(0.04), pan: -0.9 * this.swishSide, panTo: 0.9 * this.swishSide, verb: 0.12,
    });
  }

  crash() {
    this.mixer.play('crash', { gain: 0.85, rate: this.vary(0.03), verb: 0.28 });
    this.mixer.duck(0.6, 0.25, 0.5);
  }

  fall() {
    this.mixer.play('plunge', { gain: 0.5, verb: 0.35 });
    this.mixer.duck(0.4, 0.3, 0.6);
  }

  respawn() {
    const { mixer, now } = this;
    const { chord } = this.score.harmony(now);
    // The swell is recorded on D. Shift it to the nearest octave of the current root.
    const shift = pitchClass(chord.root - 2 + 6) - 6;
    const rate = 2 ** (shift / 12);
    const arrive = now + 0.6 / rate;
    mixer.play('rewind', { rate, gain: 0.42, verb: 0.2 });
    chordTones(chord, 69, 88).slice(0, 3).forEach((m, i) => this.tuned('glass', m, { at: arrive + i * 0.05, gain: 0.14, pan: i * 0.4 - 0.4, verb: 0.4 }));
  }

  thunder(delay, distance) {
    const at = this.now + Math.max(0, Number.isFinite(delay) ? delay : 0);
    const far = unit(distance / 1500, 0.4);
    const pan = this.rand() * 1.2 - 0.6;
    const { mixer } = this;
    if (far < 0.75) {
      mixer.play('crack', { at, gain: 0.75 * (1 - far) ** 1.5, rate: this.vary(0.1), pan, verb: 0.3, filter: 12000 * (1 - far) ** 2 + 500 });
    }
    mixer.play('rumble', { at: at + 0.04 + far * 0.25, gain: 0.85 * (1 - 0.55 * far), rate: (1.05 - 0.2 * far) * this.vary(0.06), pan: pan * 0.4, verb: 0.2 });
    mixer.duck(0.25 * (1 - far), 0.5, 1, at);
  }

  whale() {
    this.mixer.play('whale', { gain: 0.34, rate: this.vary(0.05), pan: -0.35, panTo: 0.35, verb: 0.7, echo: 0.12 });
  }

  // `count` notes that ring with the music right now, from `low` up.
  tones(low, count) {
    return chordTones(this.score.harmony(this.now).chord, low, low + 36).slice(0, count);
  }

  run(inst, notes, { every, delay = 0, gain, fade = 0, ...options }) {
    notes.forEach((midi, i) => this.tuned(inst, midi, { at: this.now + delay + i * every, gain: gain * (1 - fade * i), ...options }));
  }

  // 3, 2 and 1 climb the chord and grow. Zero lands on all of it.
  count(n) {
    const { mixer } = this;
    const left = Number.isFinite(n) ? Math.min(3, Math.max(0, Math.round(n))) : 0;
    if (left) {
      const build = 3 - left;
      // Always above the last one, even when the chord changes in between.
      const [midi] = this.tones(build && this.counted ? this.counted + 1 : 62, 1);
      this.counted = midi;
      mixer.play('taiko', { gain: 0.26 + build * 0.12, rate: 1 + build * 0.06, verb: 0.2 });
      this.run('bell', [midi - 12, midi], { every: 0, gain: 0.12 + build * 0.05, length: 0.5, release: 0.6, verb: 0.3 });
      this.run('pluck', [midi], { every: 0, gain: 0.22 + build * 0.08, verb: 0.2 });
      return;
    }
    const tones = this.tones(62, 4);
    mixer.play('burst', { gain: 0.8, verb: 0.3 });
    mixer.play('cymbal', { gain: 0.3, verb: 0.3, pan: 0.2 });
    this.run('brass', [tones[0] - 12, tones[2] - 12, tones[0]], { every: 0, gain: 0.44, attack: 0.02, length: 0.6, release: 0.5, verb: 0.35 });
    this.run('bell', [tones[3]], { every: 0, gain: 0.36, verb: 0.4, echo: 0.15 });
    mixer.duck(0.4, 0.2, 0.4);
  }

  launch() {
    this.mixer.play('air', { gain: 0.55, rate: 1.25, pan: -0.4, panTo: 0.4, verb: 0.25 });
    this.run('pluck', this.tones(62, 4), { every: 0.045, gain: 0.3, verb: 0.25, echo: 0.2 });
    this.run('glass', this.tones(86, 1), { every: 0, delay: 0.18, gain: 0.26, verb: 0.45, echo: 0.2 });
    this.mixer.duck(0.25, 0.12, 0.25);
  }

  tow() {
    this.mixer.play('twang', { gain: 0.62, rate: this.vary(0.03), verb: 0.15 });
    this.mixer.play('clankB', { gain: 0.3, rate: 1.5 * this.vary(0.03), pan: 0.2, verb: 0.15 });
    this.run('pluck', this.tones(57, 2), { every: 0.09, delay: 0.02, gain: 0.3, verb: 0.2 });
    this.mixer.duck(0.15, 0.06, 0.15);
  }

  slingshot() {
    this.mixer.play('air', { gain: 0.6, rate: 1.55, pan: -0.8, panTo: 0.8, verb: 0.2 });
    this.mixer.play('twang', { gain: 0.42, rate: 1.7, verb: 0.15 });
    this.run('pluck', this.tones(69, 3), { every: 0.05, delay: 0.05, gain: 0.32, verb: 0.3, echo: 0.2 });
    this.mixer.duck(0.25, 0.1, 0.25);
  }

  relic() {
    const tones = this.tones(74, 4);
    this.run('marimba', tones, { every: 0.055, gain: 0.29, verb: 0.2 });
    this.run('glass', [tones[3], tones[2] + 12], { every: 0.11, delay: 0.165, gain: 0.2, verb: 0.45, echo: 0.25 });
  }

  // Climbs with `progress`, so a wheel that slows down still sounds as if it is getting somewhere.
  drawTick(progress) {
    const t = unit(progress);
    const { mood, chord } = this.score.harmony(this.now);
    const steps = ladder(mood, chord, 69, 93);
    this.mixer.play('tick', { kind: 'ui', gain: 0.1 + 0.08 * t, rate: 0.9 + 0.3 * t, verb: 0.05 });
    this.tuned('marimba', steps[Math.round(t * (steps.length - 1))], { kind: 'ui', gain: 0.2 + 0.12 * t, verb: 0.12, length: 0.2, release: 0.2 });
  }

  item(kind) {
    const { mixer } = this;
    const tones = this.tones(69, 5);
    if (kind === 'gale') {
      mixer.play('air', { gain: 0.4, rate: 1.1, pan: -0.5, panTo: 0.5, verb: 0.3 });
      this.run('glass', [tones[0], tones[2], tones[4]], { every: 0.09, gain: 0.24, verb: 0.4, echo: 0.15 });
    } else if (kind === 'bolt') {
      mixer.play('zap', { gain: 0.3, rate: 1.25, verb: 0.15 });
      this.run('pluck', [tones[3], tones[3] - 12, tones[3]], { every: 0.075, gain: 0.34, verb: 0.2 });
    } else if (kind === 'pulse') {
      mixer.play('shock', { gain: 0.3, rate: 1.3, verb: 0.2 });
      this.run('bell', [tones[0] - 12, tones[0] - 12], { every: 0.15, gain: 0.3, length: 0.5, release: 0.6, verb: 0.3 });
    } else {
      this.run('bell', [tones[0], tones[2]], { every: 0, gain: 0.2, verb: 0.45 });
      this.run('aurora', tones.slice(0, 3), { every: 0.02, gain: 0.2, attack: 0.08, length: 0.6, release: 0.6, verb: 0.4 });
    }
  }

  // Far away the hit loses its edge first and its weight last.
  useItem(kind, near) {
    const { mixer } = this;
    const n = unit(near, 1);
    const level = 0.32 + 0.68 * n ** 1.4;
    const air = { verb: 0.2 + 0.35 * (1 - n), filter: n > 0.95 ? undefined : 1300 * 10 ** n };
    const play = (name, gain, options) => mixer.play(name, { gain: gain * level, ...air, ...options });
    const tones = this.tones(62, 4);
    if (kind === 'gale') {
      play('air', 0.7, { rate: 0.75, pan: -0.5, panTo: 0.5 });
      play('air', 0.5, { rate: 1.3, at: this.now + 0.12, pan: 0.5, panTo: -0.3 });
      play('burst', 0.36, { rate: 1.3 });
      this.run('glass', [tones[0] + 12, tones[2] + 12], { every: 0.08, gain: 0.2 * level, ...air });
    } else if (kind === 'bolt') {
      play('zap', 0.62, { rate: this.vary(0.05) });
      play('crack', 0.42, { rate: 1.35 });
      this.run('pluck', [tones[2] + 12, tones[0]], { every: 0.06, gain: 0.32 * level, ...air });
    } else if (kind === 'pulse') {
      play('shock', 0.68, { rate: this.vary(0.03) });
      this.run('bell', [tones[0] - 12, tones[2] - 12], { every: 0, gain: 0.22 * level, ...air });
    } else {
      play('air', 0.32, { rate: 0.9 });
      this.run('aurora', tones.map((midi) => midi + 12), { every: 0.03, gain: 0.24 * level, attack: 0.06, length: 0.8, release: 0.8, ...air });
      this.run('bell', [tones[0]], { every: 0, gain: 0.26 * level, ...air });
    }
    mixer.duck(0.3 * n, 0.12, 0.3);
  }

  struck(kind) {
    const { mixer } = this;
    mixer.play('sever', { gain: 0.95, rate: this.vary(0.03), verb: 0.18 });
    if (kind === 'pulse') mixer.play('shock', { gain: 0.5, rate: 1.1, verb: 0.15 });
    else mixer.play('zap', { gain: 0.5, rate: 0.9, verb: 0.15 });
    const [root, , fifth] = this.tones(50, 3);
    this.run('brass', [fifth, root], { every: 0.11, gain: 0.4, attack: 0.01, length: 0.12, release: 0.2, verb: 0.2 });
    mixer.duck(0.7, 0.3, 0.45);
  }

  blocked() {
    const { mixer } = this;
    mixer.play('anvil', { gain: 0.5, rate: 1.2 * this.vary(0.02), verb: 0.35 });
    mixer.play('clankC', { gain: 0.35, rate: 1.4, verb: 0.2 });
    this.run('glass', this.tones(74, 3), { every: 0.03, gain: 0.24, verb: 0.45, echo: 0.15 });
    mixer.duck(0.25, 0.1, 0.25);
  }

  // Your own relic lands on somebody: dry and short, so it never sounds like being hit.
  hit() {
    const { mixer } = this;
    mixer.play('clankC', { gain: 0.42, rate: 1.7 * this.vary(0.03), verb: 0.12 });
    this.run('pluck', this.tones(76, 2), { every: 0.055, gain: 0.34, verb: 0.2, echo: 0.12 });
  }

  place(better) {
    const [low, high] = this.tones(better ? 72 : 67, 2);
    this.run('marimba', better ? [low, high] : [high, low], { every: 0.085, gain: better ? 0.32 : 0.3, verb: 0.2 });
    if (better) this.run('glass', [high], { every: 0, delay: 0.085, gain: 0.1, verb: 0.35, length: 0.4, release: 0.5 });
  }

  lastCall() {
    const [root, , fifth] = this.tones(69, 3);
    for (const [i, midi] of [fifth, root, fifth, root].entries()) {
      this.tuned('bell', midi, { at: this.now + i * 0.24, gain: 0.27 - i * 0.025, length: 0.4, release: 0.5, verb: 0.3, echo: 0.1 });
    }
    this.mixer.play('taiko', { gain: 0.5, verb: 0.25 });
    this.mixer.play('taiko', { at: this.now + 0.48, gain: 0.5, verb: 0.25 });
    this.mixer.duck(0.4, 0.8, 0.5);
  }

  uiMove() {
    this.mixer.play('tick', { kind: 'ui', gain: 0.13, rate: this.vary(0.02), verb: 0.05 });
  }

  uiSelect() {
    const { now } = this;
    this.mixer.play('tick', { kind: 'ui', gain: 0.16, rate: 0.75 });
    this.tuned('glass', 81, { kind: 'ui', gain: 0.16, verb: 0.2, length: 0.5, release: 0.6 });
    this.tuned('glass', 86, { kind: 'ui', at: now + 0.07, gain: 0.18, verb: 0.25, length: 0.7, release: 0.8 });
  }
}
