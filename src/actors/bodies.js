import * as THREE from 'three';
import { Builder, bakeOcclusion, emptySolid, fill } from './build.js';
import { CROWNS } from './crests.js';
import { FABS, FREE } from './fabrics.js';
import { MODELS } from './models/index.js';
import { HELMET } from './models/parts.js';
import { forget, made, names } from '../core/made.js';
import { outfitOf } from '../net/looks.js';
import { simplify } from '../world/batches.js';

// What a courier is before anything is put on.
export const NOBODY = new Builder().build();
const bare = new Map(), BARE = 2;

// Every size of triangle, in metres, that a preset or a distance asks for.
export const CELLS = [0.011, 0.019, 0.021, 0.038, 0.055, 0.07, 0.12];
const KEEP = 20;       // bodies at once: eight racers, those on Low without their crests too, and a few from the wardrobe
const recent = [];     // their names, the one used last at the end

// Every material on it, for the shader. The rough copies have no others. Crests are of cloth and metal, and an outfit
// brings the shader for both, so that another crest does not take another shader.
const kindsOf = ({ attributes: { aFab: { array } } }) => { const kinds = new Set([FABS.plain.id, FABS.cloth.id, FABS.metal.id]); for (let i = 2; i < array.length; i += 4) kinds.add(Math.floor(array[i] + 0.001)); return [...kinds].sort((a, b) => a - b); };

// An outfit without a crest. It is kept for a while, because the next look often only has another crest on it.
function body(outfit) {
  if (bare.has(outfit)) return bare.get(outfit);
  if (bare.size >= BARE) bare.delete(bare.keys().next().value);
  const b = new Builder();
  MODELS[outfit].build(b);
  const geometry = b.build(), solid = fill(emptySolid(), geometry, b.groups);
  bakeOcclusion(geometry, b.groups, solid);
  geometry.userData.kinds = kindsOf(geometry);
  const made = { geometry, solid, groups: b.groups };
  bare.set(outfit, made);
  return made;
}

// The first crest is the one that an outfit brings along. The others are made for the courier's helmet, and `fit` says how
// much bigger they have to be, and where, to sit on another head.
function crest(b, id, { crest: own, fit }) {
  if (id === 'wings' && own) return own(b);
  CROWNS[id](b, HELMET);
  if (!fit) return;
  const { about: [x, y, z] = [0, 1.67, 0], size = 1, shift: [dx, dy, dz] = [0, 0, 0] } = fit, { pos } = b;
  for (let i = 0; i < pos.length; i += 3) {
    pos[i] = x + (pos[i] - x) * size + dx;
    pos[i + 1] = y + (pos[i + 1] - y) * size + dy;
    pos[i + 2] = z + (pos[i + 2] - z) * size + dz;
  }
}

function crown(outfit, id) {
  const { geometry: from, solid, groups } = body(outfit);
  if (id === 'none') return from.clone();
  const b = new Builder();
  crest(b, id, MODELS[outfit]);
  const top = b.build(), count = from.attributes.position.count, g = new THREE.BufferGeometry();
  for (const [name, { array, itemSize }] of Object.entries(from.attributes)) {
    const joined = new array.constructor(array.length + top.attributes[name].array.length);
    joined.set(array);
    joined.set(top.attributes[name].array, array.length);
    g.setAttribute(name, new THREE.BufferAttribute(joined, itemSize));
  }
  g.setIndex([...from.index.array, ...top.index.array.map((i) => i + count)]);
  g.boundingSphere = from.boundingSphere.clone();
  g.userData.kinds = kindsOf(g);
  top.computeBoundingBox();
  bakeOcclusion(g, [...groups, ...b.groups], fill(solid.slice(), top, b.groups), top.boundingBox);
  return g;
}

// Merged points have lost their place in a pattern, so a rough copy only keeps the materials that do without.
function rough(shape) {
  if (shape.userData.rough) return shape;
  const fab = shape.attributes.aFab.array;
  for (let i = 2; i < fab.length; i += 4) if (!FREE.has(Math.floor(fab[i] + 0.001))) fab[i] = 0;
  shape.userData.rough = true;
  return shape;
}

const nameOf = ({ skin = 'courier', crest: id = 'wings' } = {}) => `body ${outfitOf(skin)} ${id}`;
export const sewn = (look) => names().includes(nameOf(look));

// Lets go of the body that nobody has asked for the longest. Whoever still wears it keeps it.
function use(name) {
  if (recent.at(-1) === name) return;
  const at = recent.indexOf(name);
  if (at >= 0) recent.splice(at, 1);
  recent.push(name);
  if (recent.length <= KEEP) return;
  const old = recent.shift();
  if (!names().includes(old)) return;   // a worker has sent it away
  const whole = made(old);
  forget((each) => each === old);
  for (const shape of [whole, ...whole.reduced?.values() ?? []]) shape.dispose();
}

/**
 * What somebody in this look is, as one skinned geometry that everyone who looks like it shares. `cell` drops what is
 * smaller, in metres. The first time it takes a while, so src/actors/tailor.js has a worker make it ahead.
 */
export function bodyOf(look = {}, cell = 0) {
  const { skin = 'courier', crest: id = 'wings' } = look, name = nameOf(look), whole = made(name, () => crown(outfitOf(skin), id));
  use(name);
  if (!cell) return whole;
  const copy = rough(simplify(whole, cell));
  copy.userData.kinds = whole.userData.kinds;
  return copy;
}
