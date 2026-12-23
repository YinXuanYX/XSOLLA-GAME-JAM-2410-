import {
  RATE, addMode, addModes, addNoise, addTone, decay, finish, highpass, lowpass, random, reverse, samples, saturate, spectralLoop, svf, sweep, swell,
} from './dsp.js';

const STEEL = [[1, 1, 1], [1.51, 0.5, 0.8], [2.27, 0.75, 0.7], [3.58, 0.45, 0.5], [5.33, 0.32, 0.34], [7.47, 0.2, 0.22], [9.9, 0.1, 0.14]];

// Steel hook into rock: crack, ring, a thud with weight behind it, then grit falling away.
function clank(hz, seed) {
  const out = samples(1);
  const rand = random(seed);
  const jitter = STEEL.map(([ratio, level, ring]) => [ratio * (1 + (rand() - 0.5) * 0.03), level * (0.7 + rand() * 0.6), ring]);
  addNoise(out, { length: 0.012, hz: 3600, q: 0.6, env: decay(0.0004, 0.01), amp: 1.3, rand });
  addModes(out, hz, jitter, { t60: 0.75, amp: 0.44 });
  addModes(out, hz * 1.013, jitter, { at: 0.017, t60: 0.5, amp: 0.24 });
  addTone(out, { length: 0.3, hz: sweep(170, 62, 0.5), env: decay(0.001, 0.2), amp: 1 });
  addNoise(out, { length: 0.16, hz: sweep(900, 200), q: 0.7, type: 'lp', env: decay(0.001, 0.12), amp: 1.3, rand });
  for (let i = 0; i < 16; i++) {
    const at = 0.03 + 0.34 * rand() ** 1.6;
    addNoise(out, { at, length: 0.02, hz: 1500 + rand() * 3200, q: 2.5, env: decay(0.0006, 0.012), amp: 0.35 * (1 - at * 2), rand });
  }
  saturate(out, 1.5);
  return finish(out, { fadeOut: 0.15 });
}

function launch(pitch, seed) {
  const out = samples(0.62);
  const rand = random(seed);
  addTone(out, { length: 0.2, hz: sweep(190 * pitch, 58 * pitch, 0.6), env: decay(0.0015, 0.15), amp: 1.1 });
  addNoise(out, { length: 0.14, hz: sweep(1500 * pitch, 260 * pitch), q: 0.8, env: decay(0.001, 0.11), amp: 1.5, rand });
  addModes(out, 940 * pitch, [[1, 1, 1], [1.83, 0.6, 0.6], [2.9, 0.4, 0.4]], { t60: 0.05, amp: 0.22 });
  // The cable paying out: a rising band of noise that flutters as the coils leave the drum.
  const flutter = (t) => 0.62 + 0.38 * Math.sin(2 * Math.PI * 46 * t + 5 * t);
  addNoise(out, { at: 0.02, length: 0.4, hz: (u) => pitch * (700 + 3400 * Math.sin(Math.PI * u ** 0.6)), q: 2.2, env: (t, u) => swell(0.22, 1.2, 2.2)(t, u) * flutter(t), amp: 1.5, rand });
  addTone(out, { at: 0.02, length: 0.3, hz: sweep(420 * pitch, 1250 * pitch, 0.7), shape: (p) => Math.sin(p + 1.6 * Math.sin(p * 1.01)), env: swell(0.2, 1.5, 3), amp: 0.09 });
  addNoise(out, { at: 0.05, length: 0.5, hz: 5200, q: 0.6, env: decay(0.02, 0.3), amp: 0.14, rand });
  saturate(out, 1.2);
  return finish(out, { fadeOut: 0.1 });
}

function whoosh(seconds, peak, from, top, to, seed) {
  const rand = random(seed);
  const channels = [0, 1].map(() => {
    const out = samples(seconds);
    const arc = (u) => (u < peak ? from * (top / from) ** (u / peak) : top * (to / top) ** ((u - peak) / (1 - peak)));
    addNoise(out, { length: seconds, hz: arc, q: 1.1, env: swell(peak, 2, 1.8), rand });
    addNoise(out, { length: seconds, hz: (u) => arc(u) * 0.42, q: 0.8, env: swell(peak, 1.6, 1.6), amp: 0.8, rand });
    return out;
  });
  return finish(channels, { fadeOut: 0.05 });
}

// Two periods are rendered and the second kept, so every tail wraps and the loop has no seam.
function winch() {
  const seconds = 1;
  const n = RATE * seconds;
  const out = samples(seconds * 2);
  const clicks = 26;
  for (let i = 0; i < clicks * 2; i++) {
    const at = i / clicks;
    const accent = i % 2 ? 0.7 : 1;
    addMode(out, { at, hz: 1870, t60: 0.02, amp: 0.3 * accent });
    addMode(out, { at, hz: 3240, t60: 0.012, amp: 0.2 * accent });
    addMode(out, { at, hz: 310, t60: 0.045, amp: 0.5 * accent });
  }
  const teeth = (t) => 0.75 + 0.25 * Math.sin(2 * Math.PI * clicks * t);
  const motor = (p) => Math.sin(p) + 0.6 * Math.sin(2 * p) + 0.45 * Math.sin(3 * p) + 0.3 * Math.sin(5 * p) + 0.2 * Math.sin(7 * p);
  addTone(out, { length: 2, hz: 104, shape: motor, env: teeth, amp: 0.22 });
  addTone(out, { length: 2, hz: 728, shape: (p) => Math.sin(p) + 0.3 * Math.sin(2 * p), env: teeth, amp: 0.07 });
  highpass(out, 40);
  return { rate: RATE, channels: [out.slice(n)], loop: true };
}

function whale() {
  const rate = 24000;
  const out = samples(7, rate);
  const rand = random(21);
  const levels = [1, 0.62, 0.42, 0.24, 0.15, 0.08, 0.05];
  const call = (at, length, points, amp) => {
    const pitch = (u) => {
      const i = Math.max(1, points.findIndex(([end]) => end >= u));
      const [t0, f0] = points[i - 1];
      const [t1, f1] = points[i];
      const x = (u - t0) / (t1 - t0);
      return f0 * (f1 / f0) ** (x * x * (3 - 2 * x));
    };
    const start = Math.floor(at * rate);
    const n = Math.floor(length * rate);
    const gains = levels.map(() => 0);
    let phase = 0;
    let hz = points[0][1];
    let growl = 1;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const t = i / rate;
      if ((i & 15) === 0) {
        hz = pitch(u) * (1 + 0.012 * u * Math.sin(2 * Math.PI * 4.3 * t));
        growl = 1 - 0.35 * (1 - u) ** 2 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 17 * t));
      }
      // The throat opens and closes again, moving weight between low and high harmonics.
      const open = Math.sin(Math.PI * u);
      let x = 0;
      for (let h = 0; h < levels.length; h++) {
        gains[h] += 0.01 * (levels[h] * open ** (0.7 + h * 0.35) - gains[h]);
        x += Math.sin(phase * (h + 1)) * gains[h];
      }
      out[start + i] += x * growl * amp;
      phase += (2 * Math.PI * hz) / rate;
    }
    addNoise(out, { at, length, hz: (u) => pitch(u) * 3, q: 3, env: swell(0.4, 1.5, 1.5), amp: 0.09 * amp, rand, rate });
  };
  call(0, 3.6, [[0, 82], [0.25, 98], [0.55, 196], [0.75, 185], [1, 73]], 1);
  call(3.3, 3.4, [[0, 147], [0.3, 165], [0.6, 294], [0.72, 330], [1, 110]], 0.75);
  return finish(out, { rate, fadeIn: 0.02, fadeOut: 0.3 });
}

function rumble() {
  const seconds = 7.5;
  const rand = random(31);
  const claps = Array.from({ length: 9 }, () => [rand() ** 1.4 * 4.6, 0.5 + rand() * 0.5, 0.5 + rand() * 1.6]);
  const roll = (t) => claps.reduce((sum, [at, level, ring]) => {
    const d = t - at;
    return d < 0 ? sum : sum + level * Math.min(1, d / 0.09) * Math.exp(-d / ring);
  }, 0);
  const channels = [0, 1].map(() => {
    const out = samples(seconds);
    const deep = svf();
    const body = svf();
    let brown = 0;
    let level = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      if ((i & 63) === 0) {
        level = roll(t) * Math.exp(-t / 3);
        deep.set(150 * Math.exp(-t / 5) + 45, 0.7);
        body.set(420 * Math.exp(-t / 2) + 90, 0.6);
      }
      const x = rand() * 2 - 1;
      brown = brown * 0.985 + x * 0.17;
      deep.run(brown);
      body.run(x);
      out[i] = (deep.lp * 1.6 + body.lp * 0.55) * level;
    }
    return saturate(out, 0.9);
  });
  return finish(channels, { fadeIn: 0.02, fadeOut: 1.2 });
}

// Current jumping a gap: a buzz whose pitch leaps at random, falling as it dies.
function zap() {
  const out = samples(0.7);
  const rand = random(151);
  let leap = 1;
  let next = 0;
  const hz = (u, t) => {
    if (t >= next) {
      leap = 0.6 + rand() * 1.1;
      next = t + 0.012 + rand() * 0.03;
    }
    return 620 * leap * (1 - 0.72 * u ** 0.6);
  };
  const buzz = (p) => Math.sin(p + 2.4 * Math.sin(p * 3) + 1.2 * Math.sin(p * 7));
  addTone(out, { length: 0.6, hz, shape: buzz, env: decay(0.0015, 0.5), amp: 0.8 });
  addNoise(out, { length: 0.03, hz: 4200, q: 0.5, env: decay(0.0004, 0.02), amp: 1.6, rand });
  for (let i = 0; i < 26; i++) {
    const at = 0.55 * rand() ** 1.5;
    addNoise(out, { at, length: 0.02, hz: 2600 + rand() * 4200, q: 1.4, env: decay(0.0004, 0.01), amp: 1.1 * (1 - at), rand });
  }
  saturate(out, 1.4);
  return finish(lowpass(out, 9000), { fadeOut: 0.15 });
}

// A steel cable parting: the snap, a whip of noise, and the ends singing as they fall slack.
function sever() {
  const out = samples(0.95);
  const rand = random(161);
  addNoise(out, { length: 0.02, hz: 3000, q: 0.5, env: decay(0.0004, 0.014), amp: 2, rand });
  addTone(out, { length: 0.35, hz: sweep(210, 48, 0.45), env: decay(0.001, 0.28), amp: 1.4 });
  addNoise(out, { at: 0.004, length: 0.3, hz: sweep(5200, 500, 0.7), q: 1.2, env: decay(0.002, 0.2), amp: 1.5, rand });
  const slack = sweep(1250, 190, 0.55);
  addTone(out, { at: 0.006, length: 0.9, hz: slack, shape: (p) => Math.sin(p) + 0.5 * Math.sin(2.76 * p) + 0.25 * Math.sin(5.4 * p), env: decay(0.002, 0.7), amp: 0.5 });
  addModes(out, 470, STEEL, { t60: 0.3, amp: 0.25 });
  saturate(out, 1.8);
  return finish(out, { fadeOut: 0.2 });
}

// A line taking someone's weight: a low string pulled up to pitch, with the steel creaking round it.
function twang() {
  const out = samples(0.7);
  const rand = random(171);
  const wobble = (u, t) => 147 * (1 + 0.5 * u ** 0.5) * (1 + 0.05 * Math.exp(-t * 7) * Math.sin(2 * Math.PI * 24 * t));
  addTone(out, { length: 0.65, hz: wobble, shape: (p) => Math.sin(p) + 0.7 * Math.sin(2 * p) + 0.5 * Math.sin(3 * p) + 0.3 * Math.sin(5 * p), env: decay(0.003, 0.5), amp: 0.6 });
  addModes(out, 890, STEEL, { t60: 0.16, amp: 0.3 });
  addNoise(out, { length: 0.02, hz: 2800, q: 0.7, env: decay(0.0005, 0.014), amp: 1, rand });
  saturate(out, 1.4);
  return finish(out, { fadeOut: 0.15 });
}

// Rings of pressure leaving one point, each wider and duller than the last.
function shock() {
  const rand = random(181);
  const channels = [0, 1].map((side) => {
    const out = samples(1.3);
    for (const [at, level] of [[0, 1], [0.13, 0.62], [0.27, 0.4], [0.42, 0.24]]) {
      addTone(out, { at, length: 0.6, hz: sweep(190 + side * 3, 44, 0.5), env: decay(0.003, 0.36), amp: level * 1.2 });
      addNoise(out, { at, length: 0.5, hz: sweep(2600 * level + 300, 220), q: 1.1, env: decay(0.004, 0.3), amp: level * 1.3, rand });
    }
    return saturate(out, 1.3);
  });
  return finish(channels, { fadeOut: 0.3 });
}

export const FOLEY = {
  zap,
  sever,
  twang,
  shock,
  wind: () => {
    const size = 1 << 18;
    const magnitude = new Float32Array(size / 2);
    const bin = RATE / size;
    for (let k = 8; k < magnitude.length; k++) magnitude[k] = Math.sqrt(1 / (k * bin + 40));
    return spectralLoop(magnitude, { size, rate: RATE, seed: 41 });
  },
  // Engines that need no air: hums stacked on F, each a little unsteady, under a breath of static.
  ion: () => {
    const size = 1 << 17;
    const rate = 24000;
    const magnitude = new Float32Array(size / 2);
    const bin = rate / size;
    for (let k = 8; k < magnitude.length; k++) magnitude[k] = 0.0035 * Math.exp(-1.6 * Math.log2((k * bin) / 2600) ** 2);
    for (const [hz, level] of [[43.65, 0.8], [87.31, 1], [130.8, 0.55], [174.6, 0.4], [261.6, 0.2], [349.2, 0.14], [523.3, 0.07], [698.5, 0.04]]) {
      for (let k = Math.ceil((hz - 3) / bin); k <= (hz + 3) / bin; k++) magnitude[k] += level * Math.exp(-(((k * bin - hz) / 0.55) ** 2));
    }
    return spectralLoop(magnitude, { size, rate, seed: 47 });
  },
  winch,
  launchA: () => launch(1, 61),
  launchB: () => launch(1.05, 62),
  clankA: () => clank(618, 71),
  clankB: () => clank(655, 72),
  clankC: () => clank(590, 73),
  release: () => whoosh(0.55, 0.2, 500, 2100, 380, 81),
  air: () => whoosh(1.1, 0.35, 380, 2600, 700, 82),
  swish: () => {
    const out = samples(0.6);
    const rand = random(83);
    // Doppler: the pitch drops through the closest point.
    const pass = (top, bottom) => (u) => bottom + (top - bottom) / (1 + Math.exp((u - 0.42) * 16));
    addNoise(out, { length: 0.6, hz: pass(2600, 900), q: 2.4, env: swell(0.42, 3, 2.4), rand });
    addNoise(out, { length: 0.6, hz: pass(700, 260), q: 1.6, env: swell(0.42, 2.4, 2), amp: 1.2, rand });
    return finish(out, { fadeIn: 0.01 });
  },
  burst: () => {
    const out = samples(1.5);
    const rand = random(91);
    addTone(out, { length: 1.1, hz: sweep(150, 33, 0.35), env: decay(0.002, 0.85), amp: 1.25 });
    addNoise(out, { length: 0.03, hz: 2600, q: 0.6, env: decay(0.0006, 0.02), amp: 1.4, rand });
    addNoise(out, { length: 0.5, hz: sweep(2400, 260, 0.6), q: 0.7, env: decay(0.002, 0.34), amp: 1.5, rand });
    addNoise(out, { at: 0.03, length: 1.3, hz: sweep(5200, 1400), q: 0.6, env: decay(0.03, 1), amp: 0.3, rand });
    saturate(out, 1.7);
    return finish(out, { fadeOut: 0.3 });
  },
  crash: () => {
    const out = samples(1.6);
    const rand = random(101);
    addTone(out, { length: 0.8, hz: sweep(120, 36, 0.45), env: decay(0.0015, 0.6), amp: 1.4 });
    addNoise(out, { length: 0.45, hz: sweep(1900, 180, 0.6), q: 0.6, type: 'lp', env: decay(0.001, 0.32), amp: 1.7, rand });
    addModes(out, 211, STEEL, { t60: 0.7, amp: 0.17 });
    addModes(out, 337, STEEL, { at: 0.045, t60: 0.5, amp: 0.1 });
    for (let i = 0; i < 46; i++) {
      const at = 0.05 + 0.95 * rand() ** 1.8;
      addNoise(out, { at, length: 0.05, hz: 500 + rand() * 2600, q: 2, env: decay(0.001, 0.035), amp: 0.6 * (1.1 - at), rand });
    }
    saturate(out, 1.6);
    return finish(lowpass(out, 6500), { fadeOut: 0.3 });
  },
  plunge: () => {
    const rand = random(111);
    const channels = [0, 1].map((side) => {
      const out = samples(1.7);
      addNoise(out, { length: 1.7, hz: sweep(1700, 150, 0.8), q: 1.3, env: swell(0.16, 1.4, 1.5), amp: 1.2, rand });
      addTone(out, { length: 1.6, hz: sweep(294 + side, 73, 0.9), shape: (p) => Math.sin(p) + 0.3 * Math.sin(2 * p), env: swell(0.12, 1.5, 1.8), amp: 0.3 });
      return out;
    });
    return finish(channels, { fadeOut: 0.2 });
  },
  rewind: () => {
    const rand = random(121);
    const channels = [0, 1].map((side) => {
      const out = samples(0.62);
      addModes(out, 293.66 + side * 0.8, [[1, 1, 1], [1.5, 0.7, 1], [2, 0.8, 0.9], [3, 0.5, 0.8], [4, 0.3, 0.6], [6, 0.15, 0.5]], { t60: 0.6, amp: 0.4 });
      addNoise(out, { length: 0.62, hz: sweep(4600, 700), q: 0.8, env: decay(0.004, 0.55), amp: 0.7, rand });
      return reverse(out);
    });
    return finish(channels, { fadeIn: 0.05, fadeOut: 0.012 });
  },
  crack: () => {
    const out = samples(1.3);
    const rand = random(131);
    for (const [at, level] of [[0, 1], [0.021, 0.6], [0.047, 0.8], [0.09, 0.5], [0.15, 0.35], [0.24, 0.2]]) {
      addNoise(out, { at, length: 0.35, hz: sweep(5200, 700, 0.5), q: 0.5, env: decay(0.0007, 0.12), amp: level * 1.6, rand });
    }
    addNoise(out, { length: 1.2, hz: sweep(1200, 160), q: 0.6, type: 'lp', env: decay(0.003, 0.8), amp: 0.9, rand });
    saturate(out, 1.4);
    return finish(highpass(out, 60), { fadeOut: 0.3 });
  },
  rumble,
  whale,
  tick: () => {
    const out = samples(0.12);
    addModes(out, 1174.7, [[1, 1, 1], [2.76, 0.35, 0.5], [5.4, 0.12, 0.25]], { t60: 0.07 });
    addNoise(out, { length: 0.01, hz: 3000, q: 0.8, env: decay(0.0006, 0.006), amp: 0.3, rand: random(141) });
    return finish(out);
  },
};
