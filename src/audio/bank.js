import { impulseResponse, RATE } from './dsp.js';
import { FOLEY } from './foley.js';
import { midiToHz } from './theory.js';
import { DRUMS, PITCHED } from './voices.js';

const UNPITCHED = { ...FOLEY, ...DRUMS, impulse: () => impulseResponse(RATE) };

export function renderSample(name) {
  const [family, root] = name.split(':');
  return root ? PITCHED[family].render(Number(root)) : UNPITCHED[family]();
}

const family = (name) => PITCHED[name].roots.map((root) => `${name}:${root}`);

// The menu needs these before it can make a sound.
const ESSENTIAL = ['impulse', 'tick', 'wind', 'winch', ...family('sub'), ...family('choir'), ...family('strings'), ...family('harp'), ...family('glass')];

export const RENDER_ORDER = [
  ...ESSENTIAL, 'launchA', 'clankA', 'release', 'air', 'launchB', 'clankB', 'clankC', 'plunge', 'crash', 'rewind', 'burst', 'swish',
  ...family('bell'), ...family('pizz'), ...family('bass'), ...Object.keys(DRUMS), ...family('horn'), ...family('flute'),
  ...family('aurora'), 'crack', 'rumble', 'whale', 'ion',
  'twang', 'sever', 'zap', 'shock', ...family('pluck'), ...family('marimba'), ...family('saw'), ...family('brass'),
];

const rendered = new Map();
const waiting = [];
let worker = null;
let warm = true;
let over = false;

function settle() {
  warm = true;
  waiting.splice(0).forEach((callback) => callback());
}

// Renders the whole set off the main thread. Without a worker, each sample is rendered on first use.
export function warmUp() {
  if (worker || typeof Worker === 'undefined') return;
  try {
    worker = new Worker(new URL('./bank.worker.js', import.meta.url), { type: 'module' });
  } catch {
    return;
  }
  warm = false;
  worker.onmessage = ({ data }) => {
    if (data.done) {
      over = true;
      worker.terminate();
      return;
    }
    if (!rendered.has(data.name)) rendered.set(data.name, data.sample);
    if (data.name === ESSENTIAL.at(-1)) settle();
  };
  worker.onerror = () => {
    over = true;
    worker.terminate();
    settle();
  };
}

export function whenWarm(callback) {
  if (warm) callback();
  else waiting.push(callback);
}

export class Bank {
  constructor(context) {
    this.context = context;
    this.entries = new Map();
  }

  get(name) {
    let entry = this.entries.get(name);
    if (!entry) {
      if (!rendered.has(name)) rendered.set(name, renderSample(name));
      const { channels, rate, loop = false, hz = 0 } = rendered.get(name);
      const buffer = this.context.createBuffer(channels.length, channels[0].length, rate);
      channels.forEach((data, i) => buffer.copyToChannel(data, i));
      entry = { buffer, loop, hz };
      this.entries.set(name, entry);
    }
    return entry;
  }

  // Moves the finished samples over one at a time. A long one takes a few milliseconds on a phone,
  // which should not fall on the moment the hook lands. The first copy is dropped, so nothing is kept twice.
  stock() {
    const name = RENDER_ORDER.find((n) => rendered.has(n));
    if (name) {
      this.get(name);
      rendered.delete(name);
    }
    if (name || !over) setTimeout(() => this.stock(), 60);
  }

  // The nearest recorded pitch, with the playback rate that lands exactly on `midi`.
  pitched(name, midi) {
    const root = PITCHED[name].roots.reduce((best, r) => (Math.abs(r - midi) < Math.abs(best - midi) ? r : best));
    const entry = this.get(`${name}:${root}`);
    return { ...entry, rate: midiToHz(midi) / entry.hz };
  }
}
