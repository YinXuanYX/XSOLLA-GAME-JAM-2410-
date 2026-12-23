import { Color } from 'three';
import { SUN } from './daylight.js';
import { createDecor } from './decor.js';
import { surfaces } from './surfaces.js';

const c = (hex) => new Color(hex);
const v3 = (...n) => Float32Array.from(n);

const mood = {
  sunDir: SUN, sun: v3(1.0, 0.80, 0.55), sunPower: 5.6,
  zenith: v3(0.038, 0.135, 0.42), mid: v3(0.165, 0.345, 0.62), horizon: v3(0.80, 0.68, 0.56),
  glow: v3(1.0, 0.66, 0.34), glowPower: 0.75,
  hemiSky: v3(0.42, 0.60, 1.0), hemiGround: v3(0.62, 0.36, 0.22), hemiPower: 1.0,
  fogDensity: 0.00046, fogFalloff: 0.0052, fogBase: 0,
  cloudLit: v3(1.55, 1.34, 1.08), cloudShade: v3(0.42, 0.44, 0.60), cloudCover: 0.4, clouds: 0,
  stars: 0, aurora: 0, cirrus: 0.45, moon: 0, overcast: 0,
  exposure: 0.92, saturation: 1.10, contrast: 1.10,
  shadowTint: v3(0.96, 0.98, 1.08), lightTint: v3(1.04, 1.0, 0.95), rays: 0.8,
};

const palette = {
  grassA: c(0x7d7a34), grassB: c(0xb8a04c), rockA: c(0x9a4a28), rockB: c(0xd08850), rockC: c(0x6a3422), dirt: c(0x8a5a34), snow: 0,
  marble: c(0xd8c0a0), marbleDark: c(0x8b7058), leafA: c(0x8a7a24), leafB: c(0xd8a83a), pine: c(0x4a5a30), glow: c(0xffb060),
  foliage: 'round', treeDensity: 1, grass: 1,
};

// Dust that hangs in the light.
const drift = { count: 520, box: [84, 40, 84], size: [0.035, 0.035], fall: [1.4, -0.15, 0.5], tint: [1.9, 1.35, 0.85], streak: 0.20, spin: 1, alpha: 0.42 };

export default { mood, palette, drift, surfaces, createDecor };
