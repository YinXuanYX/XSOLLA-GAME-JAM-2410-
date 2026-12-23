import { Color } from 'three';
import { Decor } from './decor.js';
import { SUN } from './sky.js';
import { surfaces } from './surfaces.js';

const v3 = (...n) => Float32Array.from(n), c = (hex) => new Color(hex);

export default {
  mood: {
    sunDir: v3(...SUN), sun: v3(1.0, 0.93, 0.82), sunPower: 4.4,
    zenith: v3(0.007, 0.010, 0.030), mid: v3(0.012, 0.022, 0.052), horizon: v3(0.030, 0.044, 0.088),
    glow: v3(0.52, 0.58, 0.90), glowPower: 0.20,
    // What fills the shadows is the nebula: blue from above, wine red from below.
    hemiSky: v3(0.24, 0.36, 0.72), hemiGround: v3(0.36, 0.20, 0.42), hemiPower: 0.55,
    // Nothing hangs between things out here, so there is next to no haze.
    fogDensity: 0.000018, fogFalloff: 0.0004, fogBase: 0,
    cloudLit: v3(0.1, 0.1, 0.16), cloudShade: v3(0.02, 0.02, 0.05), cloudCover: 0.4, clouds: 0,
    stars: 0, aurora: 0, cirrus: 0, moon: 0, overcast: 0,
    exposure: 1.18, saturation: 1.12, contrast: 1.06,
    shadowTint: v3(0.95, 0.98, 1.10), lightTint: v3(1.03, 1.0, 0.97), rays: 0.45,
  },
  palette: {
    grassA: c(0x2a2d38), grassB: c(0x4a4f5e), rockA: c(0x24222b), rockB: c(0x5a5254), rockC: c(0x3b3340), dirt: c(0x4a4444), snow: 0,
    marble: c(0x9aa3b4), marbleDark: c(0x3d4454), leafA: c(0x2a2d38), leafB: c(0x4a4f5e), pine: c(0x2a2d38), glow: c(0x7fe6ff),
    foliage: 'round', treeDensity: 0, grass: 0,
  },
  // Star dust. It hardly moves by itself, so what streams past you is your own speed.
  drift: { count: 1500, box: [92, 54, 92], size: [0.014, 0.034], fall: [0.35, -0.12, 0.5], tint: [2.2, 2.6, 3.4], streak: 0.7, spin: 0.25, alpha: 0.5 },
  surfaces,
  createDecor: (level) => new Decor(level),
};
