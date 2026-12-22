import {
  RATE, addMode, addModes, addNoise, addTone, decay, ensemble, finish, highpass, lowpass, pluckString, random, samples, saturate, sweep,
} from './dsp.js';
import { midiToHz } from './theory.js';

const peakAt = (f, centre, width) => Math.exp(-(((f - centre) / width) ** 2));
const rolloff = (f, corner, order) => 1 / (1 + (f / corner) ** order);

const VOWEL = [[620, 170, 1], [1080, 190, 0.42], [2650, 320, 0.13], [3500, 420, 0.07]];
const vowel = (f) => VOWEL.reduce((sum, [centre, width, level]) => sum + level * peakAt(f, centre, width), 0.03);

const CHIME = [[1, 1, 1], [2.003, 0.36, 0.7], [3.01, 0.26, 0.5], [4.17, 0.15, 0.34], [5.43, 0.08, 0.22], [6.79, 0.05, 0.14]];
const BELL = [[0.5, 0.4, 1.3], [1, 1, 1], [1.5, 0.15, 0.6], [2, 0.55, 0.7], [3, 0.3, 0.45], [4.03, 0.18, 0.3], [5.2, 0.09, 0.18], [6.7, 0.05, 0.1]];

// Left and right are tuned a hair apart, so the ring slowly turns in the stereo field.
function struck(hz, modes, { t60, seconds, beat, strike }) {
  const rate = RATE;
  const rand = random(Math.round(hz));
  const channels = [-1, 1].map((side) => {
    const out = samples(seconds);
    addModes(out, hz + side * beat, modes, { t60, amp: 0.5 });
    addModes(out, hz, modes, { t60: t60 * 0.8, amp: 0.4 });
    addNoise(out, { length: 0.03, hz: Math.min(9000, hz * 5), q: 1, env: decay(0.0008, 0.02), amp: strike, rand });
    return out;
  });
  return { ...finish(channels, { rate, fadeOut: 0.3 }), hz };
}

function membrane({ seconds, hz, drop, dropTime, t60, modes, slap, slapHz, click, clickHz, drive, seed }) {
  const out = samples(seconds);
  const rand = random(seed);
  for (const [ratio, level, ring] of modes) {
    addTone(out, {
      length: seconds,
      hz: (u, t) => hz * ratio * (1 + drop * Math.exp(-t / dropTime)),
      env: decay(0.0015, t60 * ring),
      amp: level,
    });
  }
  addNoise(out, { length: 0.16, hz: sweep(slapHz, slapHz * 0.4), q: 0.8, env: decay(0.001, 0.09), amp: slap, rand });
  addNoise(out, { length: 0.02, hz: clickHz, q: 0.9, env: decay(0.0005, 0.012), amp: click, rand });
  saturate(out, drive);
  return finish(out, { fadeOut: 0.08 });
}

const SKIN = [[1, 1, 1], [1.59, 0.45, 0.55], [2.14, 0.28, 0.4], [2.65, 0.16, 0.3], [2.92, 0.1, 0.24]];

function cymbal(seconds, seed) {
  const rand = random(seed);
  const channels = [0, 1].map((side) => {
    const out = samples(seconds);
    addNoise(out, { length: seconds, hz: sweep(9000, 4200), q: 0.5, env: decay(0.004, seconds * 0.8), amp: 0.7, rand });
    addNoise(out, { length: seconds, hz: 3100, q: 1.1, env: decay(0.02, seconds * 0.95), amp: 0.35, rand });
    const partials = Array.from({ length: 14 }, () => [1 + rand() * 9, 0.05, 0.4 + rand() * 0.6]);
    return addModes(out, 640 + side * 7, partials, { t60: seconds * 0.7 });
  });
  channels.forEach((out) => highpass(out, 700));
  return finish(channels, { fadeIn: 0.002, fadeOut: 0.4 });
}

// Pitched instruments are sampled every few semitones and repitched in between.
export const PITCHED = {
  choir: {
    roots: [52, 58, 64, 70, 76],
    render: (midi) => ensemble({
      hz: midiToHz(midi),
      cents: 24,
      seed: 100 + midi,
      partial: (n, f) => vowel(f) / n ** 0.55,
      noise: (f) => 0.0009 * peakAt(f, 3200, 1800),
    }),
  },
  strings: {
    roots: [38, 45, 52, 59, 66, 74, 82],
    render: (midi) => ensemble({
      hz: midiToHz(midi),
      cents: 22,
      seed: 200 + midi,
      width: 0.85,
      partial: (n, f) => (n ** -1.05) * (0.6 + 0.8 * peakAt(f, 320, 160) + 0.5 * peakAt(f, 1150, 500)) * rolloff(f, 4200, 2.4),
    }),
  },
  aurora: {
    roots: [66, 74, 82, 90],
    render: (midi) => ensemble({
      hz: midiToHz(midi),
      cents: 34,
      seed: 300 + midi,
      partial: (n) => ({ 1: 1, 2: 0.5, 3: 0.2, 5: 0.12, 8: 0.05 })[n] || 0,
      noise: (f) => 0.0004 * peakAt(f, 6200, 2200),
    }),
  },
  horn: {
    roots: [45, 52, 59, 66, 73],
    render: (midi) => ensemble({
      hz: midiToHz(midi),
      cents: 9,
      seed: 400 + midi,
      width: 0.5,
      partial: (n, f) => (n ** -0.7) * (0.55 + peakAt(f, 480, 260)) * rolloff(f, 1700, 3),
    }),
  },
  flute: {
    roots: [68, 75, 82, 89],
    render: (midi) => ensemble({
      hz: midiToHz(midi),
      cents: 7,
      seed: 500 + midi,
      width: 0.6,
      partial: (n) => [0, 1, 0.34, 0.13, 0.05, 0.02][n] || 0,
      noise: (f) => 0.0011 * peakAt(f, midiToHz(midi) * 2.2, 900),
    }),
  },
  bass: {
    roots: [33, 40],
    render: (midi) => ensemble({
      hz: midiToHz(midi),
      cents: 7,
      seed: 600 + midi,
      width: 0.25,
      partial: (n, f) => (n === 1 ? 1.3 : n ** -0.95) * rolloff(f, 1500, 2),
    }),
  },
  // Race colours. Their notes are short, so half the usual loop is plenty.
  saw: {
    roots: [52, 61, 70, 79],
    render: (midi) => ensemble({
      hz: midiToHz(midi),
      cents: 15,
      seed: 700 + midi,
      size: 1 << 16,
      width: 0.8,
      partial: (n, f) => (n ** -0.95) * rolloff(f, 4200, 2.2),
    }),
  },
  brass: {
    roots: [38, 47, 56, 65, 74],
    render: (midi) => ensemble({
      hz: midiToHz(midi),
      cents: 10,
      seed: 800 + midi,
      size: 1 << 16,
      width: 0.6,
      partial: (n, f) => (n ** -0.55) * (0.5 + peakAt(f, 620, 330) + 0.35 * peakAt(f, 1500, 600)) * rolloff(f, 2600, 3),
    }),
  },
  pluck: {
    roots: [31, 40, 49, 58, 67, 76, 85],
    render: (midi) => {
      const hz = midiToHz(midi);
      const out = samples(0.8);
      const bright = Math.min(60, Math.floor(9000 / hz));
      // The upper harmonics die first, which is a synth filter closing.
      for (let n = 1; n <= bright; n++) {
        addMode(out, { hz: hz * n * 0.9992, t60: 1.1 / (1 + n * 0.17), amp: 0.5 / n });
        addMode(out, { hz: hz * n * 1.0011, t60: 0.9 / (1 + n * 0.2), amp: 0.35 / n });
      }
      return { ...finish(out, { fadeIn: 0.0015, fadeOut: 0.2 }), hz };
    },
  },
  marimba: {
    roots: [45, 54, 63, 72, 81, 90],
    render: (midi) => {
      const hz = midiToHz(midi);
      const out = samples(1);
      const t60 = 1.2 * (220 / hz) ** 0.4;
      addModes(out, hz, [[1, 1, 1], [1.004, 0.3, 0.9], [3.93, 0.3, 0.3], [9.2, 0.1, 0.12]], { t60 });
      addNoise(out, { length: 0.03, hz: Math.min(2400, hz * 3), q: 1, env: decay(0.0008, 0.02), amp: 0.4, rand: random(midi) });
      return { ...finish(out, { fadeIn: 0.0012, fadeOut: 0.25 }), hz };
    },
  },
  sub: {
    roots: [33],
    render: () => {
      const rate = 24000;
      const out = samples(1, rate);
      const shape = (p) => Math.sin(p) + 0.36 * Math.sin(2 * p) + 0.14 * Math.sin(3 * p) + 0.05 * Math.sin(4 * p);
      addTone(out, { length: 1, hz: 55, env: () => 0.2, shape, rate });
      return { rate, channels: [out], loop: true, hz: 55 };
    },
  },
  harp: {
    roots: [45, 51, 57, 63, 69, 75, 81, 87],
    render: (midi) => {
      const hz = midiToHz(midi);
      const string = { t60: 3.6 * (110 / hz) ** 0.3, seconds: 2.8, tone: 0.42, damp: 0.38, pick: 0.27 };
      const out = pluckString({ ...string, hz: hz * 0.9994, seed: midi });
      const twin = pluckString({ ...string, hz: hz * 1.0006, seed: midi + 1 });
      for (let i = 0; i < out.length; i++) out[i] += twin[i] * 0.7;
      const rand = random(midi);
      addNoise(out, { length: 0.05, hz: 420, q: 1.4, env: decay(0.001, 0.05), amp: 0.25, rand });
      finish(out);
      // Rounds off the pick so the string body, not the click, sets the level.
      saturate(out, 2);
      return { ...finish(out, { peak: 0.75, fadeIn: 0.0015, fadeOut: 0.3 }), hz };
    },
  },
  pizz: {
    roots: [45, 52, 59, 66],
    render: (midi) => {
      const hz = midiToHz(midi);
      const out = pluckString({ hz, t60: 0.75, seconds: 0.9, tone: 0.3, damp: 0.5, pick: 0.18, seed: midi });
      addTone(out, { length: 0.12, hz: hz * 0.5, env: decay(0.002, 0.1), amp: 0.25 });
      addNoise(out, { length: 0.04, hz: 700, q: 1, env: decay(0.0008, 0.025), amp: 0.3, rand: random(midi) });
      return { ...finish(out, { fadeIn: 0.0012, fadeOut: 0.15 }), hz };
    },
  },
  glass: {
    roots: [69, 75, 81, 87, 93, 99],
    render: (midi) => {
      const hz = midiToHz(midi);
      const t60 = 3 * (880 / hz) ** 0.5;
      return struck(hz, CHIME, { t60, seconds: Math.min(3.4, t60 * 1.05), beat: 0.7, strike: 0.1 });
    },
  },
  bell: {
    roots: [57, 64, 71, 78, 85],
    render: (midi) => {
      const hz = midiToHz(midi);
      return struck(hz, BELL, { t60: 4.4 * (440 / hz) ** 0.35, seconds: 4.4, beat: 0.45, strike: 0.35 });
    },
  },
};

export const DRUMS = {
  kick: () => membrane({
    seconds: 0.45, hz: 47, drop: 2.6, dropTime: 0.022, t60: 0.42, modes: [[1, 1, 1], [2, 0.12, 0.3]],
    slap: 0.18, slapHz: 900, click: 0.5, clickHz: 3200, drive: 1.6, seed: 1,
  }),
  frame: () => membrane({
    seconds: 0.7, hz: 92, drop: 0.35, dropTime: 0.03, t60: 0.55, modes: SKIN,
    slap: 0.5, slapHz: 1300, click: 0.35, clickHz: 4200, drive: 1.1, seed: 2,
  }),
  taiko: () => membrane({
    seconds: 1.2, hz: 58, drop: 0.8, dropTime: 0.035, t60: 0.75, modes: SKIN,
    slap: 1.5, slapHz: 800, click: 1.1, clickHz: 2800, drive: 1.8, seed: 3,
  }),
  taikoMid: () => membrane({
    seconds: 0.9, hz: 104, drop: 0.5, dropTime: 0.03, t60: 0.6, modes: SKIN,
    slap: 0.9, slapHz: 1100, click: 0.8, clickHz: 3100, drive: 1.6, seed: 4,
  }),
  slap: () => {
    const out = membrane({
      seconds: 0.5, hz: 176, drop: 0.4, dropTime: 0.015, t60: 0.2, modes: SKIN,
      slap: 1.6, slapHz: 1900, click: 1, clickHz: 4600, drive: 1.4, seed: 5,
    }).channels[0];
    addNoise(out, { length: 0.4, hz: 1500, q: 0.6, env: decay(0.002, 0.3), amp: 0.5, rand: random(51) });
    return finish(out);
  },
  boom: () => {
    const out = samples(2.6);
    addTone(out, { length: 2.6, hz: sweep(82, 31, 0.4), env: decay(0.004, 2.1) });
    addNoise(out, { length: 0.5, hz: sweep(420, 90), q: 0.7, type: 'lp', env: decay(0.003, 0.4), amp: 0.9, rand: random(6) });
    saturate(out, 1.5);
    return finish(out, { fadeOut: 0.4 });
  },
  snare: () => {
    const out = samples(0.42);
    const rand = random(7);
    addModes(out, 186, [[1, 0.5, 1], [1.72, 0.25, 0.7]], { t60: 0.16 });
    for (const at of [0, 0.009, 0.019]) addNoise(out, { at, length: 0.35, hz: 1750, q: 0.7, env: decay(0.001, 0.05), amp: 0.7, rand });
    addNoise(out, { at: 0.019, length: 0.38, hz: 3200, q: 0.5, env: decay(0.001, 0.26), amp: 0.55, rand });
    return finish(lowpass(out, 9500));
  },
  hat: () => {
    const out = samples(0.14);
    addNoise(out, { length: 0.14, hz: 8200, q: 0.8, env: decay(0.0008, 0.075), rand: random(8) });
    addModes(out, 3170, [[1, 0.08, 1], [1.48, 0.07, 0.8], [1.93, 0.06, 0.7]], { t60: 0.06 });
    return finish(highpass(out, 5200));
  },
  shaker: () => {
    const out = samples(0.13);
    const rand = random(9);
    addNoise(out, { length: 0.06, hz: 5600, q: 0.8, env: (t, u) => u ** 1.5 * (1 - u), rand });
    addNoise(out, { at: 0.035, length: 0.09, hz: 6400, q: 0.7, env: decay(0.004, 0.07), rand });
    return finish(out);
  },
  rim: () => {
    const out = samples(0.22);
    addModes(out, 830, [[1, 1, 1], [1.51, 0.6, 0.7], [2.74, 0.3, 0.4]], { t60: 0.11 });
    addNoise(out, { length: 0.02, hz: 3800, q: 0.8, env: decay(0.0004, 0.012), amp: 0.7, rand: random(10) });
    return finish(out);
  },
  cymbal: () => cymbal(2.6, 11),
  clap: () => {
    const out = samples(0.3);
    const rand = random(12);
    for (const at of [0, 0.011, 0.021, 0.03]) addNoise(out, { at, length: 0.05, hz: 1500, q: 1, env: decay(0.0006, 0.018), rand });
    addNoise(out, { at: 0.03, length: 0.27, hz: 1900, q: 0.7, env: decay(0.001, 0.17), amp: 0.75, rand });
    return finish(highpass(out, 500));
  },
  conga: () => membrane({
    seconds: 0.5, hz: 196, drop: 0.14, dropTime: 0.02, t60: 0.34, modes: [[1, 1, 1], [1.59, 0.3, 0.4], [2.14, 0.14, 0.25]],
    slap: 0.4, slapHz: 1500, click: 0.4, clickHz: 3400, drive: 1.1, seed: 13,
  }),
  congaLow: () => membrane({
    seconds: 0.6, hz: 139, drop: 0.14, dropTime: 0.025, t60: 0.42, modes: [[1, 1, 1], [1.59, 0.3, 0.4], [2.14, 0.14, 0.25]],
    slap: 0.45, slapHz: 1200, click: 0.3, clickHz: 3000, drive: 1.1, seed: 14,
  }),
  anvil: () => {
    const out = samples(0.9);
    addModes(out, 523, [[1, 0.7, 1], [2.32, 1, 0.8], [3.88, 0.6, 0.6], [5.1, 0.5, 0.45], [7.4, 0.25, 0.3]], { t60: 0.65, amp: 0.5 });
    addNoise(out, { length: 0.02, hz: 4200, q: 0.7, env: decay(0.0004, 0.012), amp: 0.9, rand: random(15) });
    saturate(out, 1.3);
    return finish(out, { fadeOut: 0.2 });
  },
};
