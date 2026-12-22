import { createDecor } from './decor.js';
import { surfaces } from './surfaces.js';
import { Color } from 'three';

const c = (hex) => new Color(hex);
const v3 = (...n) => Float32Array.from(n);
const dir = (azimuth, elevation) => { const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180; return v3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

const mood = {
  sunDir: dir(112, 43), sun: v3(1.0, 0.90, 0.735), sunPower: 5.2,
  zenith: v3(0.040, 0.165, 0.50), mid: v3(0.155, 0.385, 0.72), horizon: v3(0.60, 0.76, 0.88),
  glow: v3(1.0, 0.86, 0.62), glowPower: 0.42,
  hemiSky: v3(0.46, 0.68, 1.0), hemiGround: v3(0.40, 0.44, 0.36), hemiPower: 1.05,
  fogDensity: 0.00052, fogFalloff: 0.0050, fogBase: 0,
  cloudLit: v3(1.62, 1.52, 1.38), cloudShade: v3(0.40, 0.50, 0.68), cloudCover: 0.4, clouds: 0,
  stars: 0, aurora: 0, cirrus: 0.34, moon: 0, overcast: 0,
  exposure: 0.90, saturation: 1.13, contrast: 1.09,
  shadowTint: v3(0.95, 0.99, 1.09), lightTint: v3(1.03, 1.0, 0.965), rays: 0.5,
};

const palette = {
  grassA: c(0x3f6b22), grassB: c(0x8aa03a), rockA: c(0x9a8f7e), rockB: c(0xc9bca2), rockC: c(0x6f6a62), dirt: c(0x6d5740), snow: 0,
  marble: c(0xd8ccb4), marbleDark: c(0x8b8371), leafA: c(0x3c6b22), leafB: c(0x86a83a), pine: c(0x3e6d2a), glow: c(0xffc070),
  foliage: 'round', treeDensity: 1, grass: 1,
};

// Fine spray and pollen, just enough to give the air some depth.
const drift = { count: 420, box: [84, 40, 84], size: [0.030, 0.030], fall: [0.9, -0.25, 0.6], tint: [1.5, 1.5, 1.35], streak: 0.22, spin: 1, alpha: 0.42 };

export default { mood, palette, drift, surfaces, createDecor };
