import * as THREE from 'three';
import { SKINS } from '../net/looks.js';
import { PAINT, PARTS, colour } from './paint.js';

// What the finest skins do besides having colours, numbered as `enchant` in materials.js has them.
const MAGIC = ['none', 'sprinkles', 'pulse', 'lanterns', 'cracks', 'corona', 'film'];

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
  sugar: {
    shell: [0xfff3f8, 0.62], suit: [0xff9ccb, 0.9], trim: [0x6fdcc4, 0.8], boots: [0x3fae9c, 0.8], metal: [0xfff0c9, 0.6, -0.5],
    visor: [0x36d6c0, 1, 0, 1.5], core: [0xfff0a8, 1, 0, 1], wash: 0.5, magic: 'sprinkles',
  },
  cyberneon: {
    shell: [0x1a1826, 0.4, 0.35], suit: [0x0d0c16, 0.7], trim: [0xff2fc8, 0.7, -0.1, 1, 0.9], boots: [0x0a0a12, 0.5], metal: [0xd8ff3d, 1, -0.75, 1, 1],
    visor: [0xff3fd0, 1, 0, 2.6], core: [0xe6ff8a, 1, 0, 1.2], accents: [null, 0.8, 0, 1.6, 0.4], wash: 0.16, magic: 'pulse',
  },
  abyssal: {
    shell: [0x0f4450, 0.55, 0.25], suit: [0x08232f, 0.8], trim: [0x15706a, 0.7, 0.1], boots: [0x04161d, 0.7], metal: [0x5dffd2, 1.1, -0.7, 1, 0.75],
    visor: [0x22ffc4, 1, 0, 2], core: [0xb6ffe6, 1, 0, 1.2], accents: [null, 1, 0, 1.4, 0.2], wash: 0.2, magic: 'lanterns',
  },
  obsidian: {
    shell: [0x15121b, 0.2, 0.35], suit: [0x1b1118, 0.7], trim: [0x7a1022, 0.6, 0.1], boots: [0x09070b, 0.5], metal: [0xffbf3f, 0.6],
    visor: [0xff1c36, 1, 0, 2.6], core: [0xff6a52, 1, 0, 1.2], accents: [null, 0.7, 0.1, 1.2, 0.1], wash: 0.12, magic: 'cracks',
  },
  solaris: {
    shell: [0xfff0cf, 0.5, 0.25, 1, 0.12], suit: [0xb23a0c, 0.8], trim: [0xffa21f, 0.5, 0.5, 1, 0.15], boots: [0x5b1c08, 0.7], metal: [0xffd75a, 0.7, -0.2, 1, 0.5],
    visor: [0xff7a08, 1, 0, 3], core: [0xfff1b8, 1, 0, 1.6], accents: [null, 0.8, 0, 1.3, 0.15], wash: 0.22, magic: 'corona',
  },
  prismatic: {
    shell: [0xe9e2ff, 0.4, 0.45], suit: [0x3a3752, 0.7, 0.15], trim: [0x9fe9e0, 0.5, 0.4], boots: [0x232136, 0.6], metal: [0xffc4ea, 0.6],
    visor: [0xf2ecff, 1, 0, 1.1], core: [0xffffff, 1, 0, 1.2], accents: [null, 0.8, 0.1, 1.3, 0.1], wash: 0.25, magic: 'film',
  },
};

// The paint each dye is mixed for. Lighter and darker paint of the same part keeps its distance to it.
const BASE = { shell: 'ivory', suit: 'slateLight', trim: 'leather', boots: 'boot', metal: 'bronze', visor: 'visor', core: 'core' };
/** The plain colour of each part, for drawing a courier flat. */
export const swatches = (id) => Object.fromEntries(Object.entries(BASE).map(([part, paint]) => [part, DYES[id][part]?.[0] ?? PAINT[paint][1]]));
const luma = ({ r, g, b }) => 0.3 * r + 0.6 * g + 0.1 * b;

// A skin as the shaders take it. dye: colour for each part, then 0 to keep its paint, 1 to dye it, more to let it shine.
// finish: roughness times, metal plus, glow times. magic: a place in MAGIC.
export const OUTFITS = Object.fromEntries(SKINS.map(({ id }) => {
  const { wash, accents, magic = 'none', ...skin } = DYES[id], dye = new Float32Array(PARTS.length * 4), finish = new Float32Array(PARTS.length * 3);
  PARTS.forEach((part, i) => {
    const [hex, rough = 1, metal = 0, glow = 1, shine = 0] = (BASE[part] ? skin[part] : accents) ?? [null];
    if (hex !== null) new THREE.Color(hex).multiplyScalar(1 / luma(colour(BASE[part]))).toArray(dye, i * 4);
    dye[i * 4 + 3] = hex === null && !shine ? 0 : 1 + shine;
    finish.set([rough, metal, glow], i * 3);
  });
  return [id, { dye, finish, wash, magic: MAGIC.indexOf(magic) }];
}));
