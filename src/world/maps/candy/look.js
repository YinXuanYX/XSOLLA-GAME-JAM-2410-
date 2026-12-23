import { Color } from 'three';
import { Decor } from './decor.js';
import { surfaces } from './surfaces.js';

const c = (hex) => new Color(hex);
const v3 = (...n) => Float32Array.from(n);
const dir = (azimuth, elevation) => { const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180; return v3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

export default {
  mood: {
    // Late morning. The sun stands behind you and to the right, so the King and the castle face it.
    sunDir: dir(128, 38), sun: v3(1.0, 0.87, 0.70), sunPower: 3.6,
    // Turquoise overhead, peach and pink along the skyline. sky.js paints on top of these, and far things sink into them.
    zenith: v3(0.055, 0.40, 0.56), mid: v3(0.56, 0.66, 0.84), horizon: v3(1.0, 0.60, 0.57),
    glow: v3(1.0, 0.70, 0.50), glowPower: 0.55,
    // Light thrown back by a sea of pink floss is warm, so shadows are too.
    hemiSky: v3(0.90, 0.80, 0.92), hemiGround: v3(1.0, 0.56, 0.60), hemiPower: 0.52,
    fogDensity: 0.00036, fogFalloff: 0.0060,
    // The sea of clouds is candyfloss: pink with lilac hollows.
    cloudLit: v3(1.0, 0.68, 0.78), cloudShade: v3(0.66, 0.36, 0.72), cloudCover: 0.52,
    stars: 0, aurora: 0, cirrus: 0, moon: 0, overcast: 0,
    exposure: 0.84, saturation: 1.18, contrast: 1.10,
    shadowTint: v3(1.03, 0.97, 1.03), lightTint: v3(1.02, 1.0, 0.98), rays: 0.5,
  },
  palette: {
    grassA: c(0xf29cb8), grassB: c(0xffd9e4), rockA: c(0xb8743c), rockB: c(0xe8b878), rockC: c(0x7a4422), dirt: c(0x8a5230), snow: 0,
    marble: c(0xfff2e6), marbleDark: c(0xd9b8a8), leafA: c(0xf07a9c), leafB: c(0xffd0de), pine: c(0x7fd6b4), glow: c(0xffd27a),
    foliage: 'round', treeDensity: 0, grass: 0,
  },
  // Icing sugar on the wind.
  drift: { count: 640, box: [84, 44, 84], size: [0.030, 0.030], fall: [1.1, -0.9, 0.5], tint: [1.8, 1.55, 1.65], streak: 0.22, spin: 1, alpha: 0.5 },
  surfaces,
  createDecor: (level) => new Decor(level),
};
