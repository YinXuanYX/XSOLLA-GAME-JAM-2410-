import * as THREE from 'three';
import { Decor } from './decor.js';
import { LAKE } from './lava.js';
import surfaces from './surfaces.js';

const v3 = (...n) => Float32Array.from(n), c = (hex) => new THREE.Color(hex);
const dir = (x, y, z) => { const l = Math.hypot(x, y, z); return v3(x / l, y / l, z / l); };

export default {
  mood: {
    sunDir: dir(0.46, 0.62, -0.76), sun: v3(0.62, 0.76, 1.0), sunPower: 2.5,
    zenith: v3(0.030, 0.050, 0.098), mid: v3(0.082, 0.120, 0.190), horizon: v3(0.190, 0.200, 0.255),
    glow: v3(0.44, 0.56, 0.80), glowPower: 0.30,
    hemiSky: v3(0.36, 0.47, 0.74), hemiGround: v3(0.46, 0.155, 0.055), hemiPower: 0.95,
    fogDensity: 0.00052, fogFalloff: 0.0042, fogBase: LAKE,
    cloudLit: v3(0.20, 0.20, 0.24), cloudShade: v3(0.05, 0.05, 0.07), cloudCover: 0.5, clouds: 0,
    stars: 0, aurora: 0, cirrus: 0, moon: 0, overcast: 0,
    exposure: 1.08, saturation: 1.08, contrast: 1.10,
    shadowTint: v3(0.95, 0.98, 1.09), lightTint: v3(1.04, 1.0, 0.95), rays: 0.55,
  },
  palette: {
    grassA: c(0x3a3634), grassB: c(0x57504a), rockA: c(0x1e1e22), rockB: c(0x464449), rockC: c(0x3a2a24), dirt: c(0x77716e), snow: 0,
    marble: c(0x7a7678), marbleDark: c(0x302e33), leafA: c(0x3a3634), leafB: c(0x57504a), pine: c(0x3a3634), glow: c(0xffa040),
    foliage: 'round', treeDensity: 0, grass: 0,
  },
  drift: { count: 1000, box: [84, 48, 84], size: [0.05, 0.045], fall: [-1.4, -1.5, 1.9], tint: [1.5, 1.45, 1.4], streak: 0.3, spin: 0.7, alpha: 0.8 },
  surfaces,
  createDecor: (level) => new Decor(level),
};
