import { TRACKS } from './library.js';
import { glide } from './mixer.js';
import { keyAt } from './scale.js';

const LEVEL = 0.95;

// One streaming player with its own fader. A song decoded whole would take 60 MB on a phone.
export class Deck {
  constructor(mixer) {
    this.element = new Audio();
    this.element.preload = 'auto';
    this.fader = mixer.gain(0);
    mixer.context.createMediaElementSource(this.element).connect(this.fader).connect(mixer.music.input);
    // Loading inside the click is what lets a phone start this player later without one.
    this.element.load();
  }

  get seconds() {
    return this.element.currentTime;
  }

  open(name) {
    this.element.src = `audio/music/${name}.mp3`;
  }

  play() {
    return this.element.play();
  }

  pause() {
    this.element.pause();
  }

  rewind() {
    this.element.currentTime = 0;
  }

  onEnd(callback) {
    this.element.onended = callback;
  }
}

// Plays one track at a time over two decks, so any two can overlap in a crossfade.
export class Music {
  constructor(mixer, { DeckType = Deck } = {}) {
    this.mixer = mixer;
    this.decks = [new DeckType(mixer), new DeckType(mixer)];
    this.name = null;
    this.turn = 0;
    this.awake = true;
    for (const deck of this.decks) {
      deck.onEnd(() => {
        if (deck !== this.deck) return;
        const { then } = TRACKS[this.name];
        if (then) this.play(then, { fade: 0.8 });
        else {
          deck.rewind();
          deck.play().catch(() => {});
        }
      });
    }
  }

  get deck() {
    return this.decks[this.turn % 2];
  }

  // The old track keeps going until the new one really sounds, however slow the network is.
  play(name, { fade = 0.5, leave = fade } = {}) {
    if (name === this.name) return;
    const old = this.deck;
    const turn = ++this.turn;
    this.name = name;
    const { deck, mixer } = this;
    glide(deck.fader.gain, 0, 0.005, mixer.context.currentTime);
    deck.open(name);
    this.start = () => deck.play().then(() => {
      if (turn !== this.turn) return;
      this.start = null;
      const now = mixer.context.currentTime;
      glide(deck.fader.gain, LEVEL, fade / 3, now);
      glide(old.fader.gain, 0, leave / 3, now);
      setTimeout(() => turn === this.turn && old.pause(), leave * 2500);
      // Phones show this beside their own play button.
      if (globalThis.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: TRACKS[name].title, artist: 'Scott Buckley', album: 'AERO-HOOK' });
    }).catch(() => {});
    if (this.awake) this.start();
  }

  // A browser that refused to play before the first click gets asked again, and so does one that paused us.
  resume() {
    this.awake = true;
    if (this.start) this.start();
    else if (this.name) this.deck.play().catch(() => {});
  }

  sleep() {
    this.awake = false;
    this.decks.forEach((deck) => deck.pause());
  }

  get key() {
    return this.name ? keyAt(TRACKS[this.name].keys, this.deck.seconds) : 0;
  }
}
