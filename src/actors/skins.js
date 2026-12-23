import * as THREE from 'three';
import { SKINS } from '../net/looks.js';
import { PAINT, PARTS, colour } from './paint.js';

// [colour, roughness times, metal plus, glow times, light of its own]. What a skin leaves out stays as the Courier has it.
// `wash` is how much of a racer's colour the pale shell takes on in a race. `accents` have a finish but never a colour.
const DYES = {
  courier: { wash: 0.62 },
  midnight: {
    shell: [0x31489a, 0.8, 0.1], suit: [0x222c56], trim: [0x8d9ab4, 0.9, 0.2], boots: [0x10152b], metal: [0xdfe8f5, 0.75],
    visor: [0x12b9dc, 1, 0, 1.6], core: [0x7feaff, 1, 0, 1], wash: 0.3,
  },
  cinder: {
    shell: [0x554f4c, 0.9], suit: [0x74371f], trim: [0xb0562a, 0.75, 0.3], boots: [0x221c1a], metal: [0xf07c3e, 0.85],
    visor: [0xff4206, 1, 0, 2.4], core: [0xff5a18, 1, 0, 1.2], wash: 0.3,
  },
  frost: {
    shell: [0xf7fcff, 0.8], suit: [0x86b4d2], trim: [0x4f86ad, 0.8], boots: [0x5c86a6], metal: [0xe4f3fc, 0.7],
    visor: [0x6fd0f5, 1, 0, 0.8], core: [0xc4f1ff, 1, 0, 1], wash: 0.55,
  },
  ranger: {
    shell: [0x878c50], suit: [0x64502f], trim: [0x8a5326], boots: [0x33261a], metal: [0xe3b04a, 0.9],
    visor: [0xc99a12, 1, 0, 0.9], core: [0xd6ec6a, 1, 0, 0.9], wash: 0.4,
  },
  blossom: {
    shell: [0xffb0cb, 0.9], suit: [0x9a3f6e], trim: [0xd0708f], boots: [0x5e2745], metal: [0xf0ab93, 0.85],
    visor: [0xd63a86, 1, 0, 1.4], core: [0xffa6cf, 1, 0, 0.9], wash: 0.5,
  },
  gilded: {
    shell: [0xffa81f, 0.5, 0.8, 1, 0.1], suit: [0x26211b], trim: [0x26201a, 0.8], boots: [0x12100e, 0.7], metal: [0xffd98c, 0.55],
    visor: [0x2a1a05, 1, 0, 0.5], core: [0xffe2a0, 1, 0, 1], accents: [null, 0.8, 0.1], wash: 0.12,
  },
  phantom: {
    shell: [0x1b2027, 0.75, 0.1], suit: [0x0c0f14], trim: [0x12161c, 0.8], boots: [0x080a0d], metal: [0xa9e4ff, 1.2, -0.7, 1, 1.1],
    visor: [0x58c8f0, 1, 0, 2], core: [0xc9f5ff, 1, 0, 1.3], accents: [null, 1, 0, 1.6, 0.3], wash: 0.15,
  },
};

// The paint each dye is mixed for. Lighter and darker paint of the same part keeps its distance to it.
const BASE = { shell: 'ivory', suit: 'slateLight', trim: 'leather', boots: 'boot', metal: 'bronze', visor: 'visor', core: 'core' };
/** The plain colour of each part, for drawing a courier flat. */
export const swatches = (id) => Object.fromEntries(Object.entries(BASE).map(([part, paint]) => [part, DYES[id][part]?.[0] ?? PAINT[paint][1]]));
const luma = ({ r, g, b }) => 0.3 * r + 0.6 * g + 0.1 * b;

// A skin as the shaders take it. dye: colour for each part, then 0 to keep its paint, 1 to dye it, more to let it shine.
// finish: roughness times, metal plus, glow times.
export const OUTFITS = Object.fromEntries(SKINS.map(({ id }) => {
  const { wash, accents, ...skin } = DYES[id], dye = new Float32Array(PARTS.length * 4), finish = new Float32Array(PARTS.length * 3);
  PARTS.forEach((part, i) => {
    const [hex, rough = 1, metal = 0, glow = 1, shine = 0] = (BASE[part] ? skin[part] : accents) ?? [null];
    if (hex !== null) new THREE.Color(hex).multiplyScalar(1 / luma(colour(BASE[part]))).toArray(dye, i * 4);
    dye[i * 4 + 3] = hex === null && !shine ? 0 : 1 + shine;
    finish.set([rough, metal, glow], i * 3);
  });
  return [id, { dye, finish, wash }];
}));
