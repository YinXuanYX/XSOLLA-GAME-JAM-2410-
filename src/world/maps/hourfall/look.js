import { Color } from 'three';
import { Decor } from './decor.js';
import { preload } from './planets.js';
import { surfaces } from './masonry.js';
import { S } from './route.js';

const c = (hex) => new Color(hex), v3 = (...n) => Float32Array.from(n);
const dir = (azimuth, elevation) => { const a = azimuth * Math.PI / 180, e = elevation * Math.PI / 180; return v3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

// One race is one day. Every sky has the same fields, so any two can blend.
const sky = (o) => ({ fogDensity: 0.00042, fogFalloff: 0.0046, cloudCover: 0.5, stars: 0, aurora: 0, cirrus: 0.6, moon: 0, overcast: 0, saturation: 1.12, contrast: 1.08, shadowTint: v3(0.95, 0.99, 1.08), lightTint: v3(1.04, 1.0, 0.95), rays: 0.7, ...o });
const dawn = sky({
  sunDir: dir(52, 11), sun: v3(1.0, 0.66, 0.44), sunPower: 4.4, zenith: v3(0.07, 0.20, 0.36), mid: v3(0.34, 0.46, 0.52), horizon: v3(1.0, 0.62, 0.48), glow: v3(1.0, 0.46, 0.26), glowPower: 1.1,
  hemiSky: v3(0.56, 0.66, 0.86), hemiGround: v3(0.70, 0.48, 0.44), hemiPower: 1.15, cloudLit: v3(1.10, 0.82, 0.70), cloudShade: v3(0.42, 0.40, 0.58), exposure: 0.96,
});
const noon = sky({
  sunDir: dir(20, 58), sun: v3(1.0, 0.95, 0.84), sunPower: 5.2, zenith: v3(0.030, 0.17, 0.34), mid: v3(0.16, 0.44, 0.54), horizon: v3(0.66, 0.80, 0.78), glow: v3(1.0, 0.86, 0.62), glowPower: 0.5,
  hemiSky: v3(0.55, 0.78, 0.92), hemiGround: v3(0.62, 0.58, 0.48), hemiPower: 1.1, cloudLit: v3(1.25, 1.18, 1.06), cloudShade: v3(0.42, 0.52, 0.60), exposure: 0.92,
});
const dusk = sky({
  sunDir: dir(-70, 7), sun: v3(1.0, 0.44, 0.22), sunPower: 4.4, zenith: v3(0.035, 0.050, 0.17), mid: v3(0.26, 0.16, 0.34), horizon: v3(1.05, 0.42, 0.24), glow: v3(1.0, 0.36, 0.14), glowPower: 1.3,
  hemiSky: v3(0.52, 0.46, 0.86), hemiGround: v3(0.78, 0.40, 0.32), hemiPower: 1.15, cloudLit: v3(1.15, 0.58, 0.42), cloudShade: v3(0.26, 0.18, 0.36), exposure: 1.02,
});
const midnight = sky({
  sunDir: dir(-30, 40), sun: v3(0.60, 0.80, 1.0), sunPower: 2.6, zenith: v3(0.006, 0.016, 0.050), mid: v3(0.018, 0.060, 0.11), horizon: v3(0.08, 0.22, 0.30), glow: v3(0.30, 0.52, 0.72), glowPower: 0.4,
  hemiSky: v3(0.30, 0.55, 0.90), hemiGround: v3(0.24, 0.24, 0.36), hemiPower: 0.95, cloudLit: v3(0.40, 0.62, 0.80), cloudShade: v3(0.05, 0.09, 0.17), stars: 1, moon: 1, cirrus: 0.2, exposure: 1.25,
});

const palette = {
  grassA: c(0x4f7d6a), grassB: c(0x8fb59a), rockA: c(0x5c6a70), rockB: c(0x9fb0b0), rockC: c(0x4f6a70), dirt: c(0x5a5048), snow: 0,
  marble: c(0xf2ece0), marbleDark: c(0x8fa3a4), leafA: c(0x5a7a2e), leafB: c(0xc9a038), pine: c(0x3f6a5a), glow: c(0xffc46a), foliage: 'round', treeDensity: 0, grass: 0,
};

export default {
  mood: dawn, palette, surfaces, preload, createDecor: (level) => new Decor(level),
  // Gilt that the great works grind off themselves.
  drift: { count: 560, box: [84, 44, 84], size: [0.026, 0.026], fall: [0.6, -0.4, 0.5], tint: [2.2, 1.6, 0.8], streak: 0.2, spin: 1, alpha: 0.42 },
  hours: [{ s: 0, mood: dawn }, { s: 420, mood: dawn }, { s: S.door - 160, mood: noon }, { s: S.roof - 220, mood: noon }, { s: S.over + 90, mood: dusk }, { s: S.over + 520, mood: dusk }, { s: S.under, mood: midnight }, { s: S.face - 2, mood: midnight }, { s: S.face, mood: dawn }, { s: S.finish, mood: noon }],
};
