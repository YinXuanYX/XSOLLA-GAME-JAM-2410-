import { Bank } from './bank.js';

const LIMITS = { music: 96, world: 30, ui: 6 };
const LOW = { music: 40, world: 14, ui: 4 };
const MINIMUM = { music: 26, world: 8, ui: 3 };
const SILENT = 0.001;

export const glide = (param, value, tau, at) => param.setTargetAtTime(value, at, tau);

// Straight up to 0.8, then bends so that nothing reaches full scale.
function ceilingCurve() {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 2048 - 1) * 2;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.16 * Math.tanh((a - 0.8) / 0.16));
  }
  return curve;
}

function compressor(context, { threshold, knee, ratio, attack, release }) {
  const node = context.createDynamicsCompressor();
  node.threshold.value = threshold;
  node.knee.value = knee;
  node.ratio.value = ratio;
  node.attack.value = attack;
  node.release.value = release;
  return node;
}

export class Mixer {
  constructor(context) {
    this.context = context;
    this.bank = new Bank(context);
    this.voices = { music: new Set(), world: new Set(), ui: new Set() };

    this.master = this.gain(1);
    this.curtain = this.gain(1);
    const glue = compressor(context, { threshold: -15, knee: 10, ratio: 2, attack: 0.02, release: 0.25 });
    const limiter = compressor(context, { threshold: -4, knee: 3, ratio: 20, attack: 0.002, release: 0.12 });
    // Sets where the limiter levels off: 1.5 dB under full scale, make-up gain included.
    const trim = this.gain(0.94);
    const ceiling = context.createWaveShaper();
    ceiling.curve = ceilingCurve();
    const halve = this.gain(0.5);
    this.sum = this.gain(1);
    this.sum.connect(glue).connect(limiter).connect(trim).connect(halve).connect(ceiling).connect(this.master).connect(this.curtain).connect(context.destination);

    this.reverb = this.gain(1);
    this.buildEcho();

    this.world = this.bus();
    this.ui = this.bus();
    this.music = this.bus();
    this.duckGain = this.music.dry.gain;
    this.tone = [this.insertTone(this.music.dry), this.insertTone(this.music.verb)];
    this.volumes = { master: 1, music: 1, sfx: 1 };
  }

  setBudget(budget) {
    if (budget === this.budget) return;
    this.budget = budget;
    this.limits = budget === 2 ? MINIMUM : budget ? LOW : LIMITS;
    this.reverb.disconnect();
    this.room?.disconnect();
    if (budget) {
      this.room = this.context.createDelay(0.1);
      this.room.delayTime.value = 0.067;
    } else {
      this.room = this.context.createConvolver();
      this.room.buffer = this.bank.get('impulse').buffer;
    }
    this.reverb.connect(this.room).connect(this.gain(budget ? 0.26 : 0.9)).connect(this.sum);
  }

  gain(value) {
    const node = this.context.createGain();
    node.gain.value = value;
    return node;
  }

  // Filters move once per audio block. Per-sample coefficients cost far more and sound the same.
  filter(type, hz, q) {
    const node = this.context.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    for (const param of [node.frequency, node.detune, node.Q, node.gain]) param.automationRate = 'k-rate';
    return node;
  }

  // A bus is three parallel lanes under one fader: dry, reverb send and echo send.
  bus() {
    const lanes = {};
    for (const [lane, target] of [['dry', this.sum], ['verb', this.reverb], ['echo', this.echoIn]]) {
      const input = this.gain(1);
      const fader = this.gain(1);
      const hold = this.gain(1);
      input.connect(hold).connect(fader).connect(target);
      lanes[lane] = { input, gain: hold.gain, fader: fader.gain, hold };
    }
    return lanes;
  }

  insertTone({ input, hold }) {
    const filter = this.filter('lowpass', 20000, -3);
    input.disconnect();
    input.connect(filter).connect(hold);
    return filter.frequency;
  }

  // Ping-pong delay whose repeats darken as they go.
  buildEcho() {
    const { context } = this;
    this.echoIn = this.gain(1);
    this.echoOut = this.gain(0.8);
    this.echoTimes = [];
    const merge = context.createChannelMerger(2);
    const [left, right] = [0, 1].map((side) => {
      const delay = context.createDelay(2);
      const damp = this.filter('bandpass', 1300, 0.35);
      delay.connect(damp).connect(merge, 0, side);
      this.echoTimes.push(delay.delayTime);
      return { delay, damp };
    });
    this.echoIn.connect(left.delay);
    left.damp.connect(this.gain(0.62)).connect(right.delay);
    right.damp.connect(this.gain(0.62)).connect(left.delay);
    merge.connect(this.echoOut).connect(this.sum);
    this.echoOut.connect(this.gain(0.3)).connect(this.reverb);
  }

  // The repeats are muted while the delay length jumps, so the change is never heard as a pitch bend.
  setEchoTime(seconds) {
    const now = this.context.currentTime;
    const { gain } = this.echoOut;
    gain.cancelScheduledValues(now);
    glide(gain, 0, 0.05, now);
    glide(gain, 0.8, 0.15, now + 0.4);
    this.echoTimes.forEach((time) => time.setValueAtTime(seconds, now + 0.35));
  }

  setVolumes({ master, music, sfx }) {
    Object.assign(this.volumes, { master, music, sfx });
    const now = this.context.currentTime;
    // Squared, so the slider feels even to the ear.
    glide(this.master.gain, master * master, 0.03, now);
    for (const lane of Object.values(this.music)) glide(lane.fader, music * music, 0.03, now);
    for (const bus of [this.world, this.ui]) for (const lane of Object.values(bus)) glide(lane.fader, sfx * sfx, 0.03, now);
  }

  setCurtain(open) {
    glide(this.curtain.gain, open ? 1 : 0, 0.02, this.context.currentTime);
  }

  setWorldLevel(level, tau) {
    for (const lane of Object.values(this.world)) glide(lane.gain, level, tau, this.context.currentTime);
  }

  setMusicTone(hz, level, tau) {
    const now = this.context.currentTime;
    this.tone.forEach((frequency) => glide(frequency, hz, tau, now));
    glide(this.music.verb.gain, level, tau, now);
    glide(this.music.echo.gain, level, tau, now);
    this.musicLevel = level;
    this.duckGain.cancelScheduledValues(now);
    glide(this.duckGain, level, tau, now);
  }

  duck(depth, hold, recover, at = this.context.currentTime) {
    const level = this.musicLevel ?? 1;
    this.duckGain.cancelScheduledValues(at);
    glide(this.duckGain, level * (1 - depth), 0.012, at);
    glide(this.duckGain, level, recover, at + hold);
  }

  // Ends everything one owner has playing or queued, and frees its slots at once.
  release(owner, at, tau = 0.02) {
    for (const voice of this.voices.music) if (voice.owner === owner) voice.stop(at, tau);
  }

  // Plays one buffer through its own short chain, which is dropped when the sound ends.
  // `filter` is a lowpass cutoff in Hz. A light budget keeps the share `spare` of the slots free of this sound.
  play(source, {
    out, owner, kind = 'world', at = this.context.currentTime, rate = 1, gain = 1, pan = 0, panTo, verb = 0, echo = 0,
    filter, attack = 0, length, release = 0.05, vibrato, spare = 0,
  } = {}) {
    const { context } = this;
    const voices = this.voices[kind];
    const start = Math.max(at, context.currentTime);
    const limit = this.limits[kind] * (this.budget ? 1 - spare : 1);
    if (voices.size >= limit) {
      // `ended` events can arrive late, so clear out what has already finished before judging.
      for (const voice of voices) if (voice.end < context.currentTime) voices.delete(voice);
    }
    if (voices.size >= limit) {
      if (kind === 'music') return null;
      voices.values().next().value.stop(start, 0.015);
    }
    const entry = typeof source === 'string' ? this.bank.get(source) : source;
    const speed = (entry.rate ?? 1) * rate;
    const node = context.createBufferSource();
    node.buffer = entry.buffer;
    node.loop = entry.loop;
    node.playbackRate.setValueAtTime(speed, start);

    const chain = [node];
    const add = (next) => {
      chain[chain.length - 1].connect(next);
      chain.push(next);
      return next;
    };
    if (filter && !this.budget) {
      add(this.filter('lowpass', filter, -3));
    }
    const amp = add(this.gain(0));
    const natural = entry.loop ? Infinity : entry.buffer.duration / speed;
    const body = length ?? natural;
    if (attack > 0) {
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(gain, start + Math.min(attack, body * 0.9));
    } else {
      amp.gain.setValueAtTime(gain, start);
    }
    if (pan || panTo !== undefined) {
      const panner = add(context.createStereoPanner());
      panner.pan.setValueAtTime(pan, start);
      if (panTo !== undefined) panner.pan.linearRampToValueAtTime(panTo, start + body);
    }
    const last = chain[chain.length - 1];
    const lanes = out ?? this[kind];
    last.connect(lanes.dry.input);
    for (const [lane, level] of [['verb', verb], ['echo', echo]]) {
      if (level > 0) {
        const send = this.gain(level);
        last.connect(send).connect(lanes[lane].input);
        chain.push(send);
      }
    }
    let wobble;
    if (vibrato && !this.budget) {
      wobble = context.createOscillator();
      const depth = this.gain(0);
      wobble.frequency.value = 5.1;
      depth.gain.setValueAtTime(0, start + 0.25);
      depth.gain.linearRampToValueAtTime(speed * vibrato, start + 0.8);
      wobble.connect(depth).connect(node.playbackRate);
      wobble.start(start);
      chain.push(depth, wobble);
    }

    const voice = {
      owner,
      end: start + body + (body < natural ? (release / 4) * -Math.log(SILENT) : 0),
      stop: (when, tau = release / 3) => {
        voices.delete(voice);
        // Holding keeps a note that is still swelling from snapping back to silence.
        if (amp.gain.cancelAndHoldAtTime) amp.gain.cancelAndHoldAtTime(when);
        else amp.gain.cancelScheduledValues(when);
        glide(amp.gain, 0, tau, when);
        node.stop(when + tau * 7);
      },
    };
    node.onended = () => {
      voices.delete(voice);
      wobble?.stop();
      chain.forEach((n) => n.disconnect());
    };
    // A random entry point makes every note of a looped ensemble a different take.
    node.start(start, entry.loop ? Math.random() * entry.buffer.duration : 0);
    if (body < natural) {
      const end = start + body;
      const tau = release / 4;
      amp.gain.setValueAtTime(gain, end);
      glide(amp.gain, 0, tau, end);
      node.stop(end + tau * -Math.log(SILENT));
    }
    voices.add(voice);
    return voice;
  }
}
