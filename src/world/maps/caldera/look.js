import * as THREE from 'three';
import { Decor } from './decor.js';
import { ASH, LAKE } from './route.js';
import surfaces from './surfaces.js';

const v3 = (...n) => Float32Array.from(n), c = (hex) => new THREE.Color(hex);
const dir = (x, y, z) => { const l = Math.hypot(x, y, z); return v3(x / l, y / l, z / l); };

// The ash hangs like a sea of cloud. Under it the crater has its own dusk, over it the sun is still up.
const sea = { cloudLift: ASH + 42, cloudCover: 0.52 };
export const above = {
  sunDir: dir(-0.60, 0.17, -0.78), sun: v3(1.0, 0.64, 0.34), sunPower: 4.4,
  zenith: v3(0.040, 0.075, 0.23), mid: v3(0.36, 0.27, 0.40), horizon: v3(1.10, 0.55, 0.27),
  glow: v3(1.0, 0.46, 0.17), glowPower: 1.25,
  hemiSky: v3(0.62, 0.55, 0.80), hemiGround: v3(0.72, 0.40, 0.25), hemiPower: 1.15,
  fogDensity: 0.00080, fogFalloff: 0.0040, fogBase: LAKE,
  cloudLit: v3(1.0, 0.72, 0.48), cloudShade: v3(0.33, 0.22, 0.31), clouds: 1, cloudFade: 1, ...sea,
  stars: 0, aurora: 0, cirrus: 0, moon: 0, overcast: 0,
  exposure: 0.96, saturation: 1.14, contrast: 1.08,
  shadowTint: v3(0.96, 0.97, 1.08), lightTint: v3(1.05, 1.0, 0.94), rays: 0.75,
};

export default {
  mood: {
    sunDir: dir(0.46, 0.62, -0.76), sun: v3(0.62, 0.76, 1.0), sunPower: 2.5,
    zenith: v3(0.028, 0.040, 0.070), mid: v3(0.070, 0.090, 0.128), horizon: v3(0.172, 0.160, 0.186),
    glow: v3(0.44, 0.56, 0.80), glowPower: 0.30,
    hemiSky: v3(0.39, 0.47, 0.68), hemiGround: v3(0.46, 0.155, 0.055), hemiPower: 0.95,
    fogDensity: 0.00052, fogFalloff: 0.0042, fogBase: LAKE,
    cloudLit: v3(0.20, 0.20, 0.24), cloudShade: v3(0.05, 0.05, 0.07), clouds: 0, cloudFade: 0, ...sea,
    stars: 0, aurora: 0, cirrus: 0, moon: 0, overcast: 0,
    exposure: 1.08, saturation: 1.08, contrast: 1.10,
    shadowTint: v3(0.95, 0.98, 1.09), lightTint: v3(1.04, 1.0, 0.95), rays: 0.55,
  },
  palette: {
    grassA: c(0x3a3634), grassB: c(0x57504a), rockA: c(0x1e1e22), rockB: c(0x464449), rockC: c(0x2d2829), dirt: c(0x77716e), snow: 0,
    marble: c(0x7a7678), marbleDark: c(0x302e33), leafA: c(0x3a3634), leafB: c(0x57504a), pine: c(0x3a3634), glow: c(0xffa040),
    foliage: 'round', treeDensity: 0, grass: 0,
  },
  drift: { count: 1000, box: [84, 48, 84], size: [0.05, 0.045], fall: [-1.4, -1.5, 1.9], tint: [1.5, 1.45, 1.4], streak: 0.3, spin: 0.7, alpha: 0.8 },
  surfaces,
  createDecor: (level, atmosphere) => new Decor(level, atmosphere, above),
};
