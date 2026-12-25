import * as THREE from 'three';
import { Builder, bakeOcclusion, emptySolid, fill } from './build.js';
import { CROWNS } from './crests.js';
import { FREE } from './fabrics.js';
import { MODELS } from './models/index.js';
import { HELMET } from './models/parts.js';
import { outfitOf } from '../net/looks.js';
import { simplify } from '../world/batches.js';

const bare = new Map(), crowned = new Map();

// Every material on it, for the shader. The rough copies have no others.
const kindsOf = ({ attributes: { aFab: { array } } }) => { const kinds = new Set([0]); for (let i = 2; i < array.length; i += 4) kinds.add(Math.floor(array[i] + 0.001)); return [...kinds].sort((a, b) => a - b); };

// An outfit without a crest. Its shading is the slow part, so it is done once.
function body(outfit) {
  if (bare.has(outfit)) return bare.get(outfit);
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
  if (id === 'none') return from;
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

/** What somebody in this look is, as one skinned geometry that everyone who looks like it shares. `cell` drops what is smaller, in metres. */
export function bodyOf({ skin = 'courier', crest: id = 'wings' } = {}, cell = 0) {
  const outfit = outfitOf(skin), key = `${outfit} ${id}`;
  if (!crowned.has(key)) crowned.set(key, crown(outfit, id));
  const whole = crowned.get(key);
  if (!cell) return whole;
  const copy = rough(simplify(whole, cell));
  copy.userData.kinds = whole.userData.kinds;
  return copy;
}
