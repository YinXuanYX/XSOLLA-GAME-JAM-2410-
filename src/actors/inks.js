import { clamp } from '../core/noise.js';

// The colours of a trail from the boots to its far end, in sRGB.
const INKS = {
  sunset: [0xffe39a, 0xff9d4d, 0xff4f7e, 0x8b3dff],
  ember: [0xfff2b8, 0xffb531, 0xff5a1f, 0x9c1212],
  gold: [0xfff8d8, 0xffdb70, 0xeda52e, 0x96601a],
  meadow: [0xf6ffb8, 0xaeea4c, 0x2fc070, 0x0e7c74],
  lagoon: [0xdafff3, 0x45e3cf, 0x1f9fe8, 0x2a45cf],
  frost: [0xffffff, 0xd4f1ff, 0x93ceff, 0x5a8be6],
  blossom: [0xffeef8, 0xff9ccf, 0xf05fb4, 0x8c3fd0],
  midnight: [0xe6d9ff, 0x8a5bff, 0x3a2390, 0x120c33],
  rainbow: [0xff5656, 0xffa23f, 0xffe34d, 0x58e07c, 0x43b9ff, 0x8d62ff, 0xff62c4, 0xff5656],
};
// These do not run from end to end. The boots go through all of them, so many times a second, and what they leave keeps its colour.
export const CYCLES = { rainbow: 0.9 };

const channels = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255];
const blend = (a, b, t) => channels(a).reduce((all, c, i) => (all << 8) | Math.round(c + (channels(b)[i] - c) * t), 0);

/** The stops of a tint. `hex` is what the courier wears, for the tint that goes along with it: pale at the boots, deeper behind. */
export const stopsOf = (tint, hex) => INKS[tint] ?? [blend(hex, 0xffffff, 0.55), hex, hex, blend(hex, 0x000000, 0.35)];

/** The colour at `t`, 0 at the boots and 1 at the far end, as three numbers up to 255. */
export function inkAt(stops, t) {
  const x = clamp(t, 0, 1) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), a = channels(stops[i]), b = channels(stops[i + 1]);
  return a.map((c, k) => c + (b[k] - c) * (x - i));
}
