import * as THREE from 'three';
import { OUTFITS, outfitOf } from '../net/looks.js';
import { MODELS } from './models/index.js';
import { PARTS } from './paint.js';

// What the finest skins do besides having colours, numbered as `enchant` in materials.js has them.
const MAGIC = ['none', 'sprinkles', 'pulse', 'lanterns', 'cracks', 'corona', 'film'];

const luma = ({ r, g, b }) => 0.3 * r + 0.6 * g + 0.1 * b;
const FX = [0xff9a3c, 0xffd27a], WASH = 0.4;
const DYED = ['shell', 'suit', 'trim', 'boots', 'metal', 'visor', 'core'];
const base = {}, dyes = {};
for (const { id: outfit, skins } of OUTFITS) for (const { id } of skins) { base[id] = MODELS[outfit].base; dyes[id] = MODELS[outfit].skins[id] ?? {}; }

/** The plain colour of each part, for drawing a courier flat. */
export const swatches = (id) => Object.fromEntries(DYED.map((part) => [part, dyes[id][part]?.[0] ?? base[id][part]]));

// A skin as the shaders take it. dye: colour for each part, then 0 to keep its paint, 1 to dye it, more to let it shine.
// finish: roughness times, metal plus, glow times. What the numbers of a skin mean stands in models/index.js.
export const LIVERIES = Object.fromEntries(Object.entries(dyes).map(([id, { wash = WASH, accents, magic = 'none', fx = FX, ...skin }]) => {
  const dye = new Float32Array(PARTS.length * 4), finish = new Float32Array(PARTS.length * 3);
  PARTS.forEach((part, i) => {
    const [hex, rough = 1, metal = 0, glow = 1, shine = 0] = (DYED.includes(part) ? skin[part] : accents) ?? [null];
    // Lighter and darker paint of the same part keeps its distance to the plain one.
    if (hex !== null) new THREE.Color(hex).multiplyScalar(1 / luma(new THREE.Color(base[id][part]))).toArray(dye, i * 4);
    dye[i * 4 + 3] = hex === null && !shine ? 0 : 1 + shine;
    finish.set([rough, metal, glow], i * 3);
  });
  return [id, { dye, finish, wash, magic: MAGIC.indexOf(magic), fx: fx.map((hex) => new THREE.Color(hex)), pale: outfitOf(id) === OUTFITS[0].id }];
}));

const raced = new Map(), SHELL = PARTS.indexOf('shell') * 4, CORE = PARTS.indexOf('core') * 4;
const mix = (a, b, t) => new THREE.Color().copy(a).lerp(b, t);

/**
 * A skin as it is worn in a race, in the racer's colour. On the courier that only tints what is pale, by `wash`. On every
 * other outfit the shell is dyed in it, and what glows leans to it.
 */
export function inRace(id, team) {
  const plain = LIVERIES[id], key = `${id} ${team.getHex()}`;
  if (plain.pale) return plain;
  if (!raced.has(key)) {
    const dye = plain.dye.slice(), own = (at, part) => (dye[at + 3] ? new THREE.Color().fromArray(dye, at).multiplyScalar(luma(new THREE.Color(base[id][part]))) : new THREE.Color(base[id][part]));
    for (const [at, part, share, light] of [[SHELL, 'shell', plain.wash, 0.62], [CORE, 'core', 0.75, 1]]) {
      mix(own(at, part), team.clone().multiplyScalar(light), share).multiplyScalar(1 / luma(new THREE.Color(base[id][part]))).toArray(dye, at);
      dye[at + 3] = Math.max(1, dye[at + 3]);
    }
    raced.set(key, { ...plain, dye, wash: 0, fx: [mix(plain.fx[0], team, 0.8), mix(plain.fx[1], mix(team, new THREE.Color(1, 1, 1), 0.45), 0.8)] });
  }
  return raced.get(key);
}
