import { LOOP_START, SOUNDS } from './library.js';

const DECODE_RATE = 44100;

const fileNames = (name) => {
  const { takes, notes } = SOUNDS[name];
  return notes ? notes.map((midi) => `${name}-${midi}`) : Array.from({ length: takes }, (_, i) => `${name}-${i + 1}`);
};

// The menu's own sounds come first.
const ORDER = [...new Set(['tick', 'tock', 'marimba', 'placeDawn', ...Object.keys(SOUNDS)])].flatMap((name) => fileNames(name).map((file) => [file, SOUNDS[name].loop]));

// An mp3 may open with a few hundredths of silence, which would make every hook land late.
function onset(buffer) {
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  const first = data.findIndex((x) => Math.abs(x) > peak * 0.02);
  return Math.max(0, first / buffer.sampleRate - 0.001);
}

// Loads and decodes every sound once per page. Decoding needs no click, only playing does.
let library;
function loadLibrary() {
  if (library || typeof OfflineAudioContext === 'undefined') return library;
  const decoder = new OfflineAudioContext(1, 1, DECODE_RATE);
  library = new Map(ORDER.map(([file, loop]) => [file, fetch(`audio/sfx/${file}.mp3`)
    .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(`${response.status} for ${file}`))))
    .then((data) => decoder.decodeAudioData(data))
    .then((buffer) => ({ buffer, start: loop ? LOOP_START : onset(buffer), loop }))]));
  // A sound that fails to load stays silent.
  for (const entry of library.values()) entry.catch((error) => console.warn('sound', error.message));
  return library;
}

export class Bank {
  constructor() {
    this.entries = new Map();
    this.last = new Map();
    this.loading = loadLibrary();
    this.ready = Promise.allSettled([...(this.loading ?? [])].map(([file, entry]) => entry.then((e) => this.entries.set(file, e))));
  }

  // A take of this sound, never the same one twice in a row. Nothing while it is still loading.
  take(name) {
    const { takes } = SOUNDS[name];
    const last = this.last.get(name) ?? 0;
    const next = takes > 1 ? ((last + Math.floor(Math.random() * (takes - 1))) % takes) + 1 : 1;
    this.last.set(name, next);
    return this.entries.get(`${name}-${next}`);
  }

  exact(name, take) {
    return this.entries.get(`${name}-${take}`);
  }

  // The nearest recorded note, with the playback rate that lands on `midi`.
  note(name, midi) {
    const root = SOUNDS[name].notes.reduce((best, n) => (Math.abs(n - midi) < Math.abs(best - midi) ? n : best));
    const entry = this.entries.get(`${name}-${root}`);
    return entry && { ...entry, rate: 2 ** ((midi - root) / 12) };
  }

  // Resolves when a loop can start.
  loop(name) {
    return this.loading?.get(`${name}-1`) ?? new Promise(() => {});
  }
}
