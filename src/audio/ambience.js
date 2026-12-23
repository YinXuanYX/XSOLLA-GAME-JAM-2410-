import { glide } from './mixer.js';

const WIND_LEVEL = 0.62;

// Everything that sounds all the time. The nodes are built once and only their parameters move.
export class Ambience {
  constructor(mixer) {
    this.mixer = mixer;
    this.time = 0;
    this.reels = {
      left: { ...this.loop('winch', { type: 'bandpass', q: 0.4, pan: -0.4, verb: 0.08 }), pitch: 1.24, held: 0 },
      right: { ...this.loop('winch', { type: 'bandpass', q: 0.4, pan: 0.4, verb: 0.08 }), pitch: 0.86, held: 0 },
    };
    this.wind = {
      low: this.loop('wind', { type: 'lowpass', q: -3, verb: 0 }),
      mid: this.loop('wind', { type: 'bandpass', q: 0.75, verb: 0.05 }),
      air: this.loop('wind', { type: 'bandpass', q: 0.5, verb: 0.08 }),
    };
  }

  // Space carries no wind, only what rubs off your own speed. What you hear out there is the hum of the ships.
  setMood(mood) {
    this.space = mood === 'cosmos';
    if (this.space) this.ion ??= { hum: this.loop('ion', { type: 'lowpass', q: -3, verb: 0.12 }), static: this.loop('ion', { type: 'highpass', q: -3, verb: 0.2 }) };
  }

  loop(name, { type, q, pan = 0, verb }) {
    const { context, bank, world } = this.mixer;
    const { buffer } = bank.get(name);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.mixer.filter(type, 400, q);
    const amp = this.mixer.gain(0);
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    source.connect(filter).connect(amp).connect(panner).connect(world.dry.input);
    if (verb) panner.connect(this.mixer.gain(verb)).connect(world.verb.input);
    source.start(0, Math.random() * buffer.duration);
    return { rate: source.playbackRate, hz: filter.frequency, amp: amp.gain, pan: panner.pan };
  }

  update(dt, { speed, left, right, altitude, moving }) {
    this.time += dt;
    const now = this.mixer.context.currentTime;
    const t = this.time;
    const s = moving ? Math.min(1.2, speed / 75) : 0;
    // Incommensurate sines wander without ever repeating audibly.
    const gust = 0.5 + 0.22 * Math.sin(t * 0.53) + 0.17 * Math.sin(t * 1.27 + 1) + 0.11 * Math.sin(t * 2.9 + 2);
    const buffet = 1 + 0.28 * s * s * Math.sin(t * 31 + 2.4 * Math.sin(t * 7.3)) * (0.4 + gust);
    const near = Math.exp(-Math.max(0, altitude) / 45);
    const { low, mid, air } = this.wind;
    const level = WIND_LEVEL * (this.space ? 0.4 : 1);

    glide(low.amp, level * (0.1 + 0.07 * gust + 0.85 * s ** 1.7 + 0.12 * near * s) * buffet, 0.05, now);
    glide(low.hz, 170 + 260 * s + 60 * gust, 0.12, now);
    glide(mid.amp, level * (0.05 + 0.08 * gust + 0.75 * s ** 1.5) * (0.75 + 0.5 * gust), 0.08, now);
    glide(mid.hz, 330 + 640 * s * (0.75 + 0.5 * gust) + 90 * gust, 0.12, now);
    glide(mid.pan, 0.45 * Math.sin(t * 0.37) * (0.5 + 0.5 * s), 0.15, now);
    glide(air.amp, level * (0.014 + 0.32 * s ** 2.1 * (0.6 + 0.6 * gust)), 0.08, now);
    glide(air.hz, 2100 + 1500 * s, 0.15, now);
    glide(air.pan, -0.5 * Math.sin(t * 0.51 + 0.7), 0.15, now);
    if (this.ion) {
      // It keeps its pitch, so it stays in tune with the music, and opens up as you go faster.
      const { hum, static: fizz } = this.ion;
      const on = this.space ? 1 : 0;
      glide(hum.amp, on * (0.085 + 0.02 * Math.sin(t * 0.7) + 0.22 * s), 0.3, now);
      glide(hum.hz, 150 + 520 * s + 40 * gust, 0.2, now);
      glide(hum.pan, 0.35 * Math.sin(t * 0.23), 0.3, now);
      glide(fizz.amp, on * (0.05 + 0.10 * s * gust), 0.3, now);
      glide(fizz.hz, 1500 + 900 * s, 0.3, now);
      glide(fizz.pan, -0.5 * Math.sin(t * 0.31 + 1), 0.3, now);
    }

    this.reel(this.reels.left, left, s, dt, now);
    this.reel(this.reels.right, right, s, dt, now);
  }

  reel(reel, on, s, dt, now) {
    reel.held = on ? reel.held + dt : 0;
    const strain = 1 - Math.exp(-reel.held / 0.8);
    glide(reel.amp, on ? 0.2 + 0.14 * strain : 0, on ? 0.04 : 0.05, now);
    if (!on) return;
    glide(reel.rate, reel.pitch * (0.78 + 0.62 * strain + 0.2 * s), 0.06, now);
    glide(reel.hz, 900 + 1300 * strain, 0.08, now);
  }
}
