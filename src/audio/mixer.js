const LIMITS = { world: 30, ui: 6 };
const LOW = { world: 14, ui: 4 };
const MINIMUM = { world: 8, ui: 3 };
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

// Open air with something large in the distance: a short scatter, then a soft tail that loses its top first.
function outdoors(context) {
  const seconds = 2.4;
  const rate = context.sampleRate;
  const buffer = context.createBuffer(2, Math.floor(seconds * rate), rate);
  for (const channel of [0, 1]) {
    const data = buffer.getChannelData(channel);
    let soft = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      soft += (Math.random() * 2 - 1 - soft) * (0.08 + 0.5 * Math.exp(-t / 0.35));
      data[i] = soft * (1 - Math.exp(-t / 0.03)) * Math.exp(-t / 0.45) * (1 - t / seconds);
    }
  }
  return buffer;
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
  constructor(context, bank) {
    this.context = context;
    this.bank = bank;
    this.voices = { world: new Set(), ui: new Set() };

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
    this.world = this.bus();
    this.ui = this.bus();
    this.music = this.musicBus();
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
      this.room.buffer = outdoors(this.context);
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

  // A bus is a dry lane and a reverb send under one fader.
  bus() {
    const lanes = {};
    for (const [lane, target] of [['dry', this.sum], ['verb', this.reverb]]) {
      const input = this.gain(1);
      const fader = this.gain(1);
      input.connect(fader).connect(target);
      lanes[lane] = { input, gain: input.gain, fader: fader.gain };
    }
    return lanes;
  }

  // A song brings its own room. It passes the tone filter, the lift with speed, the duck and the volume.
  musicBus() {
    const tone = this.filter('lowpass', 20000, -3);
    const [lift, duck, fader] = [this.gain(1), this.gain(1), this.gain(1)];
    tone.connect(lift).connect(duck).connect(fader).connect(this.sum);
    return { input: tone, hz: tone.frequency, lift: lift.gain, duck: duck.gain, fader: fader.gain };
  }

  setVolumes({ master, music, sfx }) {
    Object.assign(this.volumes, { master, music, sfx });
    const now = this.context.currentTime;
    // Squared, so the slider feels even to the ear.
    glide(this.master.gain, master * master, 0.03, now);
    glide(this.music.fader, music * music, 0.03, now);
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
    glide(this.music.hz, hz, tau, now);
    this.musicLevel = level;
    this.music.duck.cancelScheduledValues(now);
    glide(this.music.duck, level, tau, now);
  }

  // Music steps back a little when nothing is happening.
  setDrive(energy) {
    glide(this.music.lift, 0.74 + 0.26 * energy, 0.6, this.context.currentTime);
  }

  duck(depth, hold, recover, at = this.context.currentTime) {
    const level = this.musicLevel ?? 1;
    this.music.duck.cancelScheduledValues(at);
    glide(this.music.duck, level * (1 - depth), 0.012, at);
    glide(this.music.duck, level, recover, at + hold);
  }

  // Plays one recording through its own short chain, which is dropped when the sound ends.
  // `source` is a sound's name or an entry from the bank. `filter` is a lowpass cutoff in Hz.
  play(source, {
    kind = 'world', at = this.context.currentTime, rate = 1, gain = 1, pan = 0, panTo, verb = 0, filter, length, release = 0.05, priority = false,
  } = {}) {
    const { context } = this;
    const entry = typeof source === 'string' ? this.bank.take(source) : source;
    if (!entry) return;
    const voices = this.voices[kind];
    const start = Math.max(at, context.currentTime);
    if (voices.size >= this.limits[kind]) {
      // `ended` events can arrive late, so clear out what has already finished before judging.
      for (const voice of voices) if (voice.end < context.currentTime) voices.delete(voice);
      // Let the arena warning and impact ring through a dense trail of motes, even with eight voices.
      if (voices.size >= this.limits[kind]) {
        const oldest = voices.values().next().value;
        const stolen = oldest.priority ? [...voices].find((v) => !v.priority) ?? oldest : oldest;
        stolen.stop(start);
      }
    }
    const speed = (entry.rate ?? 1) * rate;
    const node = context.createBufferSource();
    node.buffer = entry.buffer;
    node.playbackRate.value = speed;

    const chain = [node];
    const add = (next) => {
      chain.at(-1).connect(next);
      chain.push(next);
      return next;
    };
    if (filter && !this.budget) add(this.filter('lowpass', filter, -3));
    const amp = add(this.gain(gain));
    const natural = (entry.buffer.duration - entry.start) / speed;
    const body = Math.min(length ?? natural, natural);
    if (pan || panTo !== undefined) {
      const panner = add(context.createStereoPanner());
      panner.pan.setValueAtTime(pan, start);
      if (panTo !== undefined) panner.pan.linearRampToValueAtTime(panTo, start + body);
    }
    const last = chain.at(-1);
    last.connect(this[kind].dry.input);
    if (verb > 0) {
      const send = this.gain(verb);
      last.connect(send).connect(this[kind].verb.input);
      chain.push(send);
    }

    const tail = body < natural ? (release / 4) * -Math.log(SILENT) : 0;
    const voice = {
      priority,
      setLevel: value => glide(amp.gain, value, 0.065, context.currentTime),
      end: start + body + tail,
      stop: (when) => {
        voice.end = when;
        voices.delete(voice);
        amp.gain.cancelScheduledValues(when);
        glide(amp.gain, 0, 0.015, when);
        node.stop(when + 0.1);
      },
    };
    node.onended = () => {
      voice.end = context.currentTime;
      voices.delete(voice);
      chain.forEach((n) => n.disconnect());
    };
    node.start(start, entry.start);
    if (tail) {
      glide(amp.gain, 0, release / 4, start + body);
      node.stop(start + body + tail);
    }
    voices.add(voice);
    return voice;
  }
}
