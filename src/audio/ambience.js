import { glide } from './mixer.js';

// What you hear standing still. The menu hangs over the first island.
const PLACES = { menu: 'placeDawn', dawn: 'placeDawn', storm: 'placeStorm', night: 'placeNight', neon: 'placeNeon', ember: 'placeEmber', tide: 'placeTide', cosmos: 'placeCosmos', gorge: 'placeNight', candy: 'placeCandy', clock: 'placeClock', home: 'placeHome' };
const PLACE_LEVEL = { placeDawn: 0.1, placeStorm: 0.17, placeNight: 0.2, placeNeon: 0.15, placeEmber: 0.2, placeTide: 0.18, placeCosmos: 0.2, placeCandy: 0.18, placeClock: 0.2, placeHome: 0.16 };
// How much of the wind there is. In open space it is only what your own speed suggests, and there is not much of it indoors.
const AIR = { cosmos: 0.45, home: 0.75 };

// Everything that sounds all the time. The nodes are built once and only their parameters move.
export class Ambience {
  constructor(mixer) {
    this.mixer = mixer;
    this.reels = {
      left: { ...this.loop('reel', { spread: 0, pan: -0.4 }), pitch: 1.06, held: 0 },
      right: { ...this.loop('reel', { spread: 0, pan: 0.4 }), pitch: 0.94, held: 0 },
    };
    this.wind = this.loop('wind', { spread: 0.7, hz: 400 });
    this.rush = this.loop('rush', { spread: 0.8, hz: 1500 });
    this.places = {};
    this.air = 1;
  }

  // A mono recording heard twice, at two points far apart, is as wide as the sky it was made under.
  loop(name, { spread, pan = 0, hz }) {
    const { context, bank, world } = this.mixer;
    const amp = this.mixer.gain(0);
    const input = hz ? this.mixer.filter('lowpass', hz, -3) : amp;
    if (hz) input.connect(amp);
    amp.connect(world.dry.input);
    const rates = [];
    const entry = { amp: amp.gain, hz: hz && input.frequency, rates };
    bank.loop(name).then(({ buffer, start, loop }) => {
      for (const side of spread ? [-spread, spread] : [pan]) {
        const source = context.createBufferSource();
        const panner = context.createStereoPanner();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = start;
        source.loopEnd = start + loop;
        panner.pan.value = side;
        source.connect(panner).connect(input);
        source.start(0, start + (Math.random() * 0.4 + (side > 0 ? 0.5 : 0)) * loop);
        rates.push(source.playbackRate);
      }
    }, () => {});
    return entry;
  }

  setPlace(mood) {
    this.place = PLACES[mood];
    this.air = AIR[mood] ?? 1;
    this.places[this.place] ??= this.loop(this.place, { spread: 0.75 });
    const now = this.mixer.context.currentTime;
    for (const [name, { amp }] of Object.entries(this.places)) glide(amp, name === this.place ? PLACE_LEVEL[name] : 0, 0.8, now);
  }

  update(dt, { speed, left, right, altitude, moving }) {
    const now = this.mixer.context.currentTime;
    const s = moving ? Math.min(1.2, speed / 75) : 0;
    const near = Math.exp(-Math.max(0, altitude) / 45);
    glide(this.wind.amp, this.air * (0.03 + 0.5 * s ** 1.6 + 0.08 * near * s), 0.08, now);
    glide(this.wind.hz, 500 + 2600 * s, 0.12, now);
    glide(this.rush.amp, this.air * 0.56 * s ** 2.2, 0.08, now);
    glide(this.rush.hz, 1200 + 9000 * s ** 1.5, 0.12, now);
    for (const rate of this.rush.rates) glide(rate, 0.85 + 0.3 * s, 0.2, now);
    this.reel(this.reels.left, left, s, dt, now);
    this.reel(this.reels.right, right, s, dt, now);
  }

  // The ratchet runs faster as the cable comes in.
  reel(reel, on, s, dt, now) {
    reel.held = on ? reel.held + dt : 0;
    const strain = 1 - Math.exp(-reel.held / 0.8);
    glide(reel.amp, on ? 0.23 + 0.14 * strain : 0, on ? 0.03 : 0.04, now);
    if (on) for (const rate of reel.rates) glide(rate, reel.pitch * (0.8 + 0.45 * strain + 0.2 * s), 0.06, now);
  }
}
