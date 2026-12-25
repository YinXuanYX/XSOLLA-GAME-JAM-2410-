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

// How tall somebody is in it, from the soles to the tip of the crest.
const topOf = ({ attributes: { position: { array } } }) => { let top = 0; for (let i = 1; i < array.length; i += 3) top = Math.max(top, array[i]); return top; };

// An outfit without a crest. It is kept for a while, because the next look often only has another crest on it.
function body(outfit) {
  if (bare.has(outfit)) return bare.get(outfit);
  if (bare.size >= BARE) bare.delete(bare.keys().next().value);
  const b = new Builder();
  MODELS[outfit].build(b);
  const geometry = b.build(), solid = fill(emptySolid(), geometry, b.groups);
  bakeOcclusion(geometry, b.groups, solid);
  Object.assign(geometry.userData, { kinds: kindsOf(geometry), top: topOf(geometry) });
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
  Object.assign(g.userData, { kinds: kindsOf(g), top: topOf(g) });
  g.userData.coats = Uint32Array.from([...from.userData.coats, ...top.userData.coats.map((i) => i + count)]);
  top.computeBoundingBox();
  bakeOcclusion(g, [...groups, ...b.groups], fill(solid.slice(), top, b.groups), top.boundingBox);
  return g;
}

// A point of a rough copy stands for all that was near it. It takes the paint of what was put on last there, unless that is
// next to nothing, like a stitch. Without this a patch or an eye shows as specks of itself and of the cloth below.
function rough(copy, whole, cell) {
  if (copy.userData.rough) return copy;
  const { position: { array: p }, skinIndex: { array: bone }, normal: { array: n }, aSurf: { array: surf } } = whole.attributes, index = whole.index.array, { coats } = whole.userData, area = new Float32Array(p.length / 3), cells = new Map();
  const at = (q, b, i) => ((Math.round(q[i * 3] / cell) + 512) * 1048576 + (Math.round(q[i * 3 + 1] / cell) + 512) * 1024 + Math.round(q[i * 3 + 2] / cell) + 512) * 64 + b[i * 4];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3], [ux, uy, uz, vx, vy, vz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const size = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    for (let k = 0; k < 3; k++) area[index[t + k]] += size;
  }
  // In each cell: how much there is of every thing that was added, and its biggest point. The first point is the one that
  // stays, and a lining that faces the other way or lies in the dark has no say in its colour.
  for (let i = 0, coat = 0; i < area.length; i++) {
    while (coats[coat + 1] <= i) coat++;
    const key = at(p, bone, i), here = cells.get(key) ?? [], f = (here.first ??= i) * 3, last = here.at(-1);
    const size = area[i] *= surf[i * 4 + 3] ** 2 * Math.max(0, n[i * 3] * n[f] + n[i * 3 + 1] * n[f + 1] + n[i * 3 + 2] * n[f + 2]);
    if (last?.coat !== coat) here.push({ coat, size, i });
    else { last.size += size; if (size > area[last.i]) last.i = i; }
    if (here.length === 1) cells.set(key, here);
  }
  const { position: { array: q }, skinIndex: { array: own } } = copy.attributes;
  for (let j = 0; j < q.length / 3; j++) {
    const here = cells.get(at(q, own, j)), most = Math.max(...here.map((one) => one.size)) * 0.4, { i } = here.findLast((one) => one.size >= most);
    for (const name of ['color', 'aSurf', 'aPart', 'aFab']) { const { array, itemSize } = copy.attributes[name], from = whole.attributes[name].array; for (let k = 0; k < itemSize; k++) array[j * itemSize + k] = from[i * itemSize + k]; }
  }
  // Merged points have lost their place in a pattern, so only the materials that do without are left.
  const fab = copy.attributes.aFab.array;
  for (let i = 2; i < fab.length; i += 4) if (!FREE.has(Math.floor(fab[i] + 0.001))) fab[i] = 0;
  copy.userData.rough = true;
  return copy;
}

export const bodyName = ({ skin = 'courier', crest: id = 'wings' } = {}) => `body ${outfitOf(skin)} ${id}`;
export const sewn = (look) => names().includes(bodyName(look));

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
  const { skin = 'courier', crest: id = 'wings' } = look, name = bodyName(look), whole = made(name, () => crown(outfitOf(skin), id));
  use(name);
  if (!cell) return whole;
  const copy = rough(simplify(whole, cell), whole, cell);
  copy.userData.kinds = whole.userData.kinds;
  return copy;
}
