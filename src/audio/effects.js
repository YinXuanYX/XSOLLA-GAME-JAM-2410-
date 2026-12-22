import { chordTones, gateNote, moteNote, pitchClass } from './theory.js';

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
