import { Color } from 'three';
import { PALETTES } from '../../../render/surfaces.js';
import { cityRecipe } from './facade.js';
import { createDecor } from './decor.js';

const v3 = (...n) => Float32Array.from(n);
const c = (hex) => new Color(hex);
const dir = (azimuth, elevation) => {
  const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180;
  return v3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

export default {
  mood: {
    sunDir: dir(24, 38), sun: v3(0.52, 0.66, 1.0), sunPower: 0.75,
    zenith: v3(0.005, 0.008, 0.020), mid: v3(0.015, 0.027, 0.055), horizon: v3(0.060, 0.082, 0.125),
    glow: v3(0.95, 0.40, 0.32), glowPower: 0.22,
    hemiSky: v3(0.16, 0.24, 0.52), hemiGround: v3(0.55, 0.26, 0.22), hemiPower: 0.75,
    fogDensity: 0.00165, fogFalloff: 0.0090, fogBase: -60,
    cloudLit: v3(0.4, 0.3, 0.4), cloudShade: v3(0.05, 0.05, 0.1), cloudCover: 0.5, clouds: 0,
    stars: 0, aurora: 0, cirrus: 0, moon: 0, overcast: 1,
    exposure: 1.30, saturation: 1.12, contrast: 1.08,
    shadowTint: v3(0.90, 0.97, 1.16), lightTint: v3(1.03, 1.0, 0.98), rays: 0,
  },
  palette: { ...PALETTES.storm, glow: c(0xffa060), marble: c(0x8a8f9c), marbleDark: c(0x3b3f4c) },
  drift: { count: 5200, box: [64, 44, 64], size: [0.011, 0.60], fall: [-6, -58, 4], tint: [2.6, 2.8, 3.6], streak: 1, spin: 0, alpha: 0.34 },
  surfaces: { sk_city: cityRecipe() },
  createDecor,
};
