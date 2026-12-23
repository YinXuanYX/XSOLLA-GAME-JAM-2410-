import { LAYER_NAMES, arrange, layerLevel } from './arrangement.js';
import { glide } from './mixer.js';
import { MOODS, STEPS_PER_BAR, chordAt, parseChord } from './theory.js';

const HORIZON = 0.4;
const CALM_AFTER_FINALE = 4.4;
const FINALE_LEVEL = 0.75;
// Who must be heard when a light budget has no room for the whole band.
const SOLOISTS = ['brass', 'choir', 'sub', 'horn', 'harp', 'taiko'];
const seat = ({ inst }) => (SOLOISTS.includes(inst) ? SOLOISTS.indexOf(inst) : SOLOISTS.length);

// `cutoff` is the lowpass at velocity 0 and 1, `ring` the longest a decaying note may last.
const INSTRUMENTS = {
  choir: { gain: 0.32, attack: 0.9, release: 1.3 },
  strings: { gain: 0.3, attack: 0.7, release: 1.1 },
  aurora: { gain: 0.26, attack: 1.3, release: 1.7 },
  spiccato: { sample: 'strings', gain: 0.62, attack: 0.012, release: 0.16, cutoff: [700, 4200] },
  horn: { gain: 0.62, attack: 0.07, release: 0.3, cutoff: [500, 2600], vibrato: 0.004 },
  flute: { gain: 0.42, attack: 0.09, release: 0.35, vibrato: 0.005 },
  bass: { gain: 0.7, attack: 0.008, release: 0.12, cutoff: [180, 900] },
  sub: { gain: 0.54, attack: 0.05, release: 0.35 },
  harp: { gain: 0.4, ring: 2, cutoff: [900, 9000] },
  pizz: { gain: 0.58, cutoff: [600, 5200] },
  glass: { gain: 0.3, ring: 1.7, release: 0.8 },
  saw: { gain: 0.42, attack: 0.03, release: 0.25, cutoff: [600, 4200], vibrato: 0.004 },
  brass: { gain: 0.6, attack: 0.045, release: 0.22, cutoff: [400, 3000], vibrato: 0.003 },
  pluck: { gain: 0.46, release: 0.12, cutoff: [500, 6500] },
  marimba: { gain: 0.5, ring: 0.75, release: 0.3 },
};

const DRUM_GAIN = {
  kick: 0.62, frame: 0.34, taiko: 0.52, taikoMid: 0.46, slap: 0.46, boom: 0.5, snare: 0.36, hat: 0.13, shaker: 0.12, rim: 0.12, cymbal: 0.22,
  clap: 0.24, conga: 0.34, congaLow: 0.34, anvil: 0.1,
};

// Reverb and echo sends, and how far each layer's filter opens between low and high energy.
// `spare` is the share of a light budget's voices a layer leaves for the ones that matter more.
const LAYER_MIX = {
  pad: { level: 1, verb: 0.5, echo: 0, cutoff: [1500, 5200], sway: 500, spare: 0.12 },
  bass: { level: 1, verb: 0.02, echo: 0, cutoff: [400, 2200], spare: 0.04 },
  pulse: { level: 1, verb: 0.16, echo: 0.12, cutoff: [1500, 6500], spare: 0.16 },
  arp: { level: 1, verb: 0.3, echo: 0.3, cutoff: [2400, 12000], sway: 300, spare: 0.2 },
  perc: { level: 1, verb: 0.2, echo: 0.04, cutoff: [16000, 16000], spare: 0.24 },
  drums: { level: 1, verb: 0.16, echo: 0, cutoff: [16000, 16000], spare: 0.04 },
  lead: { level: 1.25, verb: 0.38, echo: 0.24, cutoff: [6000, 11000] },
  hint: { level: 1.25, verb: 0.5, echo: 0.34, cutoff: [7000, 7000] },
};

const MOOD_LEVEL = { menu: 0.7, dawn: 0.54, storm: 0.5, night: 0.56, neon: 0.54, ember: 0.46, tide: 0.53, cosmos: 0.54 };

const stepSeconds = (mood) => 60 / MOODS[mood].bpm / 4;

// One mood playing from bar one, with its own fader so two can overlap during a crossfade.
class Player {
  constructor(mixer, sway, mood, start) {
    this.mixer = mixer;
    this.sway = sway;
    this.mood = mood;
    this.start = start;
    this.step = 0;
    this.layers = {};
    this.nodes = [];
    this.out = Object.fromEntries(['dry', 'verb', 'echo'].map((lane) => {
      const fader = this.node(mixer.gain(0));
      fader.connect(mixer.music[lane].input);
      return [lane, fader];
    }));
  }

  node(node) {
    this.nodes.push(node);
    return node;
  }

  fade(level, tau, at) {
    for (const fader of Object.values(this.out)) glide(fader.gain, level, tau, at);
  }

  layer(name) {
    if (this.layers[name]) return this.layers[name];
    const mix = LAYER_MIX[name];
    const input = this.node(this.mixer.gain(mix.level));
    const filter = this.node(this.mixer.filter('lowpass', mix.cutoff[0], -3));
    const fader = this.node(this.mixer.gain(0));
    if (mix.sway) {
      const depth = this.node(this.mixer.gain(mix.sway));
      this.sway.connect(depth).connect(filter.detune);
    }
    input.connect(filter).connect(fader).connect(this.out.dry);
    for (const lane of ['verb', 'echo']) {
      if (mix[lane]) fader.connect(this.node(this.mixer.gain(mix[lane]))).connect(this.out[lane]);
    }
    this.layers[name] = { input, fader: fader.gain, cutoff: filter.frequency, level: 0 };
    return this.layers[name];
  }

  balance(energy, now) {
    for (const name of LAYER_NAMES) {
      const level = layerLevel(this.mood, name, energy);
      if (level < 0.01 && !this.layers[name]) continue;
      const layer = this.layer(name);
      if (Math.abs(level - layer.level) > 0.004 || energy !== layer.energy) {
        const [closed, open] = LAYER_MIX[name].cutoff;
        glide(layer.fader, level, 0.12, now);
        glide(layer.cutoff, closed * (open / closed) ** energy, 0.2, now);
      }
      layer.level = level;
      layer.energy = energy;
    }
  }

  schedule(until, energy, rand) {
    const length = stepSeconds(this.mood);
    const now = this.mixer.context.currentTime;
    for (;;) {
      const at = this.start + this.step * length;
      if (at >= until) return;
      // After a stall, skip what was missed instead of playing it all at once.
      if (at > now - 0.02) {
        for (const note of arrange(this.mood, this.step, energy, rand)) {
          if (layerLevel(this.mood, note.layer, energy) < 0.03) continue;
          const human = note.layer === 'pad' ? 0 : rand() * 0.007;
          playNote(this.mixer, { dry: this.layer(note.layer) }, {
            ...note,
            owner: this,
            at: at + note.late + human,
            length: note.beats * length * 4,
            spare: LAYER_MIX[note.layer].spare,
            vel: note.vel * (0.93 + rand() * 0.14),
          }, rand);
        }
      }
      this.step++;
    }
  }

  leave(tau, now) {
    this.fade(0, tau, now);
    this.mixer.release(this, now + tau * 6);
    this.goneAt = now + tau * 7;
  }

  dispose() {
    this.nodes.forEach((node) => node.disconnect());
  }
}

function playNote(mixer, out, { inst, midi, vel, at, length, pan, verb, echo, owner, spare }, rand = Math.random) {
  if (midi === null) {
    return mixer.play(inst, {
      out, owner, spare, kind: 'music', at, pan, verb, echo,
      gain: DRUM_GAIN[inst] * vel ** 1.3,
      rate: 0.975 + rand() * 0.05,
      filter: vel < 0.7 ? 2500 + 14000 * vel : undefined,
    });
  }
  const { sample = inst, gain, attack = 0, release = 0.3, cutoff, vibrato, ring } = INSTRUMENTS[inst];
  const source = mixer.bank.pitched(sample, midi);
  return mixer.play(source, {
    out, owner, spare, kind: 'music', at, pan, verb, echo, attack, release, vibrato,
    gain: gain * vel,
    length: source.loop ? length : ring && Math.min(ring, length + 0.4),
    filter: cutoff && cutoff[0] * (cutoff[1] / cutoff[0]) ** vel,
  });
}

export class Score {
  constructor(mixer, rand) {
    this.mixer = mixer;
    this.rand = rand;
    this.energy = 0;
    this.retiring = [];
    this.player = null;
    this.finale = null;
    this.sway = mixer.context.createOscillator();
    this.sway.frequency.value = 0.07;
    this.sway.start();
  }

  begin(mood, { delay = 0.06, fade = 0.5, leave = 0.5, level = 1 } = {}) {
    const now = this.mixer.context.currentTime;
    if (this.player) {
      this.player.leave(leave, now);
      this.retiring.push(this.player);
    }
    this.finale = null;
    this.player = new Player(this.mixer, this.sway, mood, now + delay);
    this.player.fade(level * MOOD_LEVEL[mood], fade, now + delay);
    this.mixer.setEchoTime(stepSeconds(mood) * 3);
  }

  // The course's music gives way to D major, whatever key it was in, and stays calm after.
  resolve() {
    if (this.finale) return;
    const now = this.mixer.context.currentTime;
    this.begin('menu', { delay: CALM_AFTER_FINALE, fade: 1.2, leave: 0.14, level: 0.8 });
    this.finale = { start: now + 0.1 };
  }

  celebrate(notes) {
    const { mixer } = this;
    const now = mixer.context.currentTime;
    // In a race the podium can follow the finish line at once. It takes over from that fanfare and from the calm after it.
    if (this.party) mixer.release(this.party, now, 0.08);
    this.party = {};
    this.finale = null;
    this.resolve();
    const start = now + 0.1;
    for (const note of [...notes].sort((a, b) => seat(a) - seat(b))) {
      const drum = note.midi === null;
      playNote(mixer, mixer.music, { ...note, owner: this.party, at: start + note.at, vel: note.vel * FINALE_LEVEL, verb: drum ? 0.3 : 0.45, echo: drum ? 0 : 0.15 }, this.rand);
    }
  }

  setTarget(energy, dt) {
    const rate = energy > this.energy ? 0.7 : 0.2;
    const step = Math.min(Math.abs(energy - this.energy), rate * dt);
    this.energy += Math.sign(energy - this.energy) * step;
  }

  // Mood and chord sounding at a time, so effects can be tuned to it.
  harmony(at) {
    if (!this.player) return { mood: 'menu', chord: chordAt('menu', 0) };
    if (this.finale && at < this.player.start) return { mood: 'menu', chord: parseChord('Dadd9') };
    const { mood, start } = this.player;
    const step = Math.max(0, Math.floor((at - start) / stepSeconds(mood)));
    return { mood, chord: chordAt(mood, Math.floor(step / STEPS_PER_BAR), step % STEPS_PER_BAR) };
  }

  tick() {
    if (!this.player) return;
    const now = this.mixer.context.currentTime;
    this.retiring = this.retiring.filter((player) => {
      if (player.goneAt > now) return true;
      player.dispose();
      return false;
    });
    this.player.balance(this.energy, now);
    if (this.mixer.volumes.music > 0) this.player.schedule(now + HORIZON, this.energy, this.rand);
  }
}
