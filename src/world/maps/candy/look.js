import { Color } from 'three';
import { Decor } from './decor.js';
import { surfaces } from './surfaces.js';

const c = (hex) => new Color(hex);
const v3 = (...n) => Float32Array.from(n);
const dir = (azimuth, elevation) => { const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180; return v3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

export default {
  mood: {
    // Late morning. The sun stands behind you and to the right, so the King and the castle face it.
    sunDir: dir(128, 38), sun: v3(1.0, 0.90, 0.76), sunPower: 4.6,
    zenith: v3(0.085, 0.30, 0.62), mid: v3(0.34, 0.56, 0.76), horizon: v3(0.98, 0.70, 0.74),
    glow: v3(1.0, 0.72, 0.58), glowPower: 0.55,
    hemiSky: v3(0.62, 0.74, 1.0), hemiGround: v3(0.92, 0.58, 0.68), hemiPower: 1.15,
    fogDensity: 0.00042, fogFalloff: 0.0060,
    // The sea of clouds is candyfloss.
    cloudLit: v3(1.0, 0.74, 0.84), cloudShade: v3(0.62, 0.38, 0.66), cloudCover: 0.52,
    stars: 0, aurora: 0, cirrus: 0.5, moon: 0, overcast: 0,
    exposure: 0.92, saturation: 1.14, contrast: 1.06,
    shadowTint: v3(1.0, 0.97, 1.05), lightTint: v3(1.02, 1.0, 0.98), rays: 0.5,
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
