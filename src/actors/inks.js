import { clamp } from '../core/noise.js';

// The colours of a trail from the boots to its far end, in sRGB. The first two matter most, because you see little more of your own.
const INKS = {
  sunset: [0xffc94f, 0xff8a3d, 0xff3f78, 0x7d2fff],
  ember: [0xffe27a, 0xffa31a, 0xff4a14, 0x930f10],
  gold: [0xffe68f, 0xffc42e, 0xe08f17, 0x8c5411],
  meadow: [0xd8ff5c, 0x86dd36, 0x1db866, 0x0a706c],
  lagoon: [0x7ff5df, 0x25d6c8, 0x158fe6, 0x2340cc],
  frost: [0xeafaff, 0xb4e4ff, 0x76baff, 0x4678de],
  blossom: [0xffa9d6, 0xff6fba, 0xe544a6, 0x8234c8],
  midnight: [0xa583ff, 0x6236ff, 0x2e1990, 0x0e0930],
  rainbow: [0xff5656, 0xffa23f, 0xffe34d, 0x58e07c, 0x43b9ff, 0x8d62ff, 0xff62c4, 0xff5656],
};
// These do not run from end to end. The boots go through all of them, so many times a second, and what they leave keeps its colour.
export const CYCLES = { rainbow: 1.7 };

const channels = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255];
const blend = (a, b, t) => channels(a).reduce((all, c, i) => (all << 8) | Math.round(c + (channels(b)[i] - c) * t), 0);

/** The stops of a tint. `hex` is what the courier wears, for the tint that goes along with it: pale at the boots, deeper behind. */
export const stopsOf = (tint, hex) => INKS[tint] ?? [blend(hex, 0xffffff, 0.3), hex, hex, blend(hex, 0x000000, 0.3)];

/** The colour at `t`, 0 at the boots and 1 at the far end, as three numbers up to 255. */
export function inkAt(stops, t) {
  const x = clamp(t, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), a = channels(stops[i]), b = channels(stops[i + 1]);
  return a.map((c, k) => c + (b[k] - c) * (x - i));
}
