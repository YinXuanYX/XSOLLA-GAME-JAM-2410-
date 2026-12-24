import { Color } from 'three';
import { SKY, SUNLIGHT } from './daylight.js';
import { Decor, preload } from './decor.js';
import { SUN } from './plan.js';

const c = (hex) => new Color(hex), v3 = (v) => Float32Array.from(v);

export default {
  mood: {
    sunDir: v3(SUN), sun: v3(SUNLIGHT.colour), sunPower: SUNLIGHT.power,
    zenith: v3(SKY.zenith), mid: v3(SKY.mid), horizon: v3(SKY.horizon), glow: v3(SKY.glow), glowPower: 1.0,
    // What lights the racers, the lanterns and the rings. The rooms have their own light picture.
    hemiSky: v3([0.86, 0.80, 0.74]), hemiGround: v3([0.62, 0.42, 0.28]), hemiPower: 1.5,
    fogDensity: 0.00006, fogFalloff: 0.0002, fogBase: 0,
    cloudLit: v3([1.3, 1.0, 0.8]), cloudShade: v3([0.5, 0.45, 0.55]), cloudCover: 0.4, clouds: 0,
    stars: 0, aurora: 0, cirrus: 0.6, moon: 0, overcast: 0,
    exposure: 1.22, saturation: 1.06, contrast: 1.06,
    shadowTint: v3([0.98, 0.98, 1.04]), lightTint: v3([1.03, 1.0, 0.96]), rays: 0.55,
  },
  palette: {
    grassA: c(0x5f7a34), grassB: c(0x9a9a4a), rockA: c(0x8a6a4a), rockB: c(0xc9a878), rockC: c(0x6a4a34), dirt: c(0x6a4a30), snow: 0,
    marble: c(0xe9dfce), marbleDark: c(0xa99a88), leafA: c(0x5f7a34), leafB: c(0x9aaa4a), pine: c(0x4c6a3c), glow: c(0xffc070),
    foliage: 'round', treeDensity: 0, grass: 0,
  },
  // Dust in the sunbeams. Next to it you can tell how small you are.
  drift: { count: 520, box: [70, 40, 70], size: [0.05, 0.05], fall: [0.5, -0.10, 0.25], tint: [2.2, 1.7, 1.15], streak: 0.12, spin: 0.6, alpha: 0.36 },
  preload, createDecor: (level) => new Decor(level),
};
