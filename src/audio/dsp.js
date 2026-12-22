export const RATE = 48000;

export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const samples = (seconds, rate = RATE) => new Float32Array(Math.ceil(seconds * rate));

// Topology-preserving state variable filter. Stays stable while the cutoff sweeps.
export function svf(rate = RATE) {
  let s1 = 0;
  let s2 = 0;
  let a1 = 0;
  let a2 = 0;
  let a3 = 0;
  let k = 1;
  return {
    lp: 0,
    bp: 0,
    hp: 0,
    set(hz, q) {
      const g = Math.tan((Math.PI * Math.min(rate * 0.45, Math.max(10, hz))) / rate);
      k = 1 / q;
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
      a3 = g * a2;
    },
    run(x) {
      const v3 = x - s2;
      const v1 = a1 * s1 + a2 * v3;
      const v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      this.lp = v2;
      this.bp = v1 * k;
      this.hp = x - k * v1 - v2;
    },
  };
}

// Percussive envelope: linear attack, then 60 dB of decay over t60 seconds.
export const decay = (attack, t60) => (t) => (t < attack ? t / attack : 10 ** ((-3 * (t - attack)) / t60));

// Rises to 1 at `peak` (0..1 of the length) and falls to 0 at the end.
export const swell = (peak, rise = 2, fall = 2) => (t, u) => (u < peak ? (u / peak) ** rise : ((1 - u) / (1 - peak)) ** fall);

export const sweep = (from, to, curve = 1) => (u) => from * (to / from) ** (u ** curve);

const asFunction = (value) => (typeof value === 'function' ? value : () => value);

export function addNoise(out, { at = 0, length, hz, q = 0.7, type = 'bp', env, amp = 1, rand, rate = RATE }) {
  const start = Math.floor(at * rate);
  const n = Math.min(out.length - start, Math.floor(length * rate));
  const cutoff = asFunction(hz);
  const filter = svf(rate);
  for (let i = 0; i < n; i++) {
    const u = i / n;
    if ((i & 15) === 0) filter.set(cutoff(u), q);
    filter.run(rand() * 2 - 1);
    out[start + i] += filter[type] * env(i / rate, u) * amp;
  }
  return out;
}

export function addTone(out, { at = 0, length, hz, env, amp = 1, shape = Math.sin, rate = RATE }) {
  const start = Math.floor(at * rate);
  const n = Math.min(out.length - start, Math.floor(length * rate));
  const pitch = asFunction(hz);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    out[start + i] += shape(phase) * env(i / rate, u) * amp;
    phase += (2 * Math.PI * pitch(u, i / rate)) / rate;
  }
  return out;
}

// One ringing mode. The two-term recurrence is what makes long bells cheap to render.
export function addMode(out, { at = 0, hz, t60, amp = 1, rate = RATE }) {
  if (hz > rate * 0.45) return out;
  const w = (2 * Math.PI * hz) / rate;
  const r = 10 ** (-3 / (t60 * rate));
  const c1 = 2 * r * Math.cos(w);
  const c2 = -r * r;
  let y1 = 0;
  let y2 = (-amp * Math.sin(w)) / r;
  const end = Math.min(out.length, Math.floor((at + t60 * 1.2) * rate));
  for (let i = Math.floor(at * rate); i < end; i++) {
    out[i] += y1;
    const y = c1 * y1 + c2 * y2;
    y2 = y1;
    y1 = y;
  }
  return out;
}

export function addModes(out, base, modes, { at = 0, amp = 1, t60 = 1, rate = RATE } = {}) {
  for (const [ratio, level, ring] of modes) addMode(out, { at, hz: base * ratio, t60: t60 * ring, amp: amp * level, rate });
  return out;
}

export function saturate(out, drive) {
  const scale = 1 / Math.tanh(drive);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * drive) * scale;
  return out;
}

export function highpass(out, hz, rate = RATE) {
  const filter = svf(rate);
  filter.set(hz, 0.707);
  for (let i = 0; i < out.length; i++) {
    filter.run(out[i]);
    out[i] = filter.hp;
  }
  return out;
}

export function lowpass(out, hz, rate = RATE) {
  const filter = svf(rate);
  filter.set(hz, 0.707);
  for (let i = 0; i < out.length; i++) {
    filter.run(out[i]);
    out[i] = filter.lp;
  }
  return out;
}

export function reverse(out) {
  return out.reverse();
}

// Removes rumble and DC, trims the ends to zero, and sets the peak.
export function finish(channels, { peak = 0.9, floor = 24, fadeIn = 0.0008, fadeOut = 0.03, rate = RATE } = {}) {
  const list = Array.isArray(channels) ? channels : [channels];
  const rise = Math.floor(fadeIn * rate);
  const fall = Math.floor(fadeOut * rate);
  let max = 1e-9;
  for (const out of list) {
    highpass(out, floor, rate);
    for (let i = 0; i < rise; i++) out[i] *= i / rise;
    for (let i = 0; i < fall; i++) out[out.length - 1 - i] *= i / fall;
    for (const x of out) max = Math.max(max, Math.abs(x));
  }
  for (const out of list) for (let i = 0; i < out.length; i++) out[i] *= peak / max;
  return { rate, channels: list };
}

function inverseFft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const stride = n / size;
    for (let start = 0; start < n; start += size) {
      for (let j = 0, k = 0; j < half; j++, k += stride) {
        const a = start + j;
        const b = a + half;
        const tr = re[b] * cos[k] - im[b] * sin[k];
        const ti = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

// Turns a magnitude spectrum into a stereo loop with random phases. The transform is periodic,
// so the loop has no seam, and independent phases per ear give natural width.
export function spectralLoop(magnitude, { size, rate, seed, width = 1, level = 0.12 }) {
  const rand = random(seed);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let k = 1; k < size / 2; k++) {
    const m = magnitude[k];
    if (m < 1e-7) continue;
    const p = rand() * 2 * Math.PI;
    const q = p + (rand() * 2 - 1) * Math.PI * width;
    const a = m * Math.cos(p);
    const b = m * Math.sin(p);
    const c = m * Math.cos(q);
    const d = m * Math.sin(q);
    re[k] = a - d;
    im[k] = b + c;
    re[size - k] = a + d;
    im[size - k] = c - b;
  }
  inverseFft(re, im);
  let sum = 0;
  for (let i = 0; i < size; i++) sum += re[i] * re[i] + im[i] * im[i];
  const gain = level / Math.sqrt(sum / (2 * size));
  const left = new Float32Array(size);
  const right = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    left[i] = re[i] * gain;
    right[i] = im[i] * gain;
  }
  return { rate, channels: [left, right], loop: true };
}

// Each harmonic becomes a narrow gaussian band instead of a line, which is what a section of
// players a few cents apart looks like.
export function ensemble({ hz, partial, cents, noise, size = 1 << 17, rate = 32000, ...rest }) {
  const magnitude = new Float32Array(size / 2);
  const bin = rate / size;
  for (let n = 1; n * hz < rate * 0.42; n++) {
    const amp = partial(n, n * hz);
    if (amp < 1e-5) continue;
    const sigma = Math.max(0.6, ((2 ** (cents / 1200) - 1) * hz * n) / bin / 2);
    const centre = (n * hz) / bin;
    const reach = Math.ceil(sigma * 3.5);
    for (let k = Math.max(1, Math.floor(centre) - reach); k <= centre + reach && k < magnitude.length; k++) {
      magnitude[k] += (amp / Math.sqrt(sigma)) * Math.exp(-0.5 * ((k - centre) / sigma) ** 2);
    }
  }
  if (noise) for (let k = 1; k < magnitude.length; k++) magnitude[k] += noise(k * bin);
  return { ...spectralLoop(magnitude, { size, rate, ...rest }), hz };
}

// Karplus-Strong string with fractional tuning and a pick-position comb.
export function pluckString({ hz, t60, seconds, tone, damp, pick, seed, rate = RATE }) {
  const out = samples(seconds, rate);
  const rand = random(seed);
  const period = rate / hz - damp;
  const n = Math.floor(period - 0.1);
  const fraction = period - n;
  const allpass = (1 - fraction) / (1 + fraction);
  const line = new Float64Array(n);
  let low = 0;
  let mean = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      low += tone * ((pass ? line[i] : rand() * 2 - 1) - low);
      line[i] = low;
    }
  }
  const comb = Math.max(1, Math.floor(n * pick));
  const excitation = line.map((x, i) => x - line[(i - comb + n) % n]);
  for (const x of excitation) mean += x / n;
  for (let i = 0; i < n; i++) line[i] = excitation[i] - mean;
  const loss = 10 ** (-3 / (hz * t60));
  let last = 0;
  let apIn = 0;
  let apOut = 0;
  for (let i = 0, p = 0; i < out.length; i++) {
    const x = line[p];
    out[i] = x;
    const damped = (1 - damp) * x + damp * last;
    last = x;
    apOut = allpass * (damped - apOut) + apIn;
    apIn = damped;
    line[p] = apOut * loss;
    p = p + 1 === n ? 0 : p + 1;
  }
  return out;
}

export function impulseResponse(rate) {
  const seconds = 3.4;
  const rand = random(77);
  const predelay = Math.floor(0.018 * rate);
  const channels = [0, 1].map(() => {
    const out = samples(seconds, rate);
    const low = svf(rate);
    const high = svf(rate);
    low.set(420, 0.6);
    high.set(3200, 0.6);
    for (let i = predelay; i < out.length; i++) {
      const t = (i - predelay) / rate;
      const x = rand() * 2 - 1;
      low.run(x);
      high.run(x);
      const middle = x - low.lp - high.hp;
      const bloom = 1 - Math.exp(-t / 0.05);
      out[i] = bloom * (low.lp * 0.9 * 10 ** ((-3 * t) / 3) + middle * 10 ** ((-3 * t) / 3.6) + high.hp * 0.6 * 10 ** ((-3 * t) / 1.7));
    }
    for (let tap = 0; tap < 16; tap++) {
      const t = 0.007 + 0.1 * rand() ** 1.3;
      out[predelay + Math.floor(t * rate)] += (rand() < 0.5 ? -1 : 1) * 1.6 * Math.exp(-t / 0.05);
    }
    highpass(out, 140, rate);
    const fade = Math.floor(0.4 * rate);
    for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
    return out;
  });
  return { rate, channels };
}
