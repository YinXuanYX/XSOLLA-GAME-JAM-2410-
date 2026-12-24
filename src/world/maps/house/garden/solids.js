import { BufferGeometry, Float32BufferAttribute } from 'three';
import { registerPrefab } from '../../../prefabs.js';
import { Joiner } from '../kit.js';
import { LAWN, WATER, YARD, depthAt, landAt } from './plan.js';
import { THINGS } from './things.js';
import { skin, trees } from './trees.js';

// What can be touched in the garden. Everything you see is drawn by view.js.
const solid = (list, index = null) => { const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(list, 3)); g.setIndex(index ?? Array.from({ length: list.length / 3 }, (_, i) => i)); return { meshes: [], geometry: g }; };

const CELL = 42;
function ground() {
  const [x0, z0] = YARD.min, [x1, z1] = YARD.max, w = Math.ceil((x1 - x0) / CELL), h = Math.ceil((z1 - z0) / CELL), at = [], index = [];
  for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const x = x0 + (i / w) * (x1 - x0), z = z0 + (j / h) * (z1 - z0); at.push(x, landAt(x, z), z); }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + 1, c = a + w + 2, d = a + w + 1; index.push(a, c, b, a, d, c); }
  return solid(at, index);
}
// Somebody two centimetres tall walks on water.
function pond() {
  const at = [], step = 30;
  for (let x = -1620; x < -800; x += step) for (let z = -4940; z < -4280; z += step) if (Math.max(depthAt(x, z), depthAt(x + step, z), depthAt(x, z + step), depthAt(x + step, z + step)) > 0) at.push(x, WATER, z, x, WATER, z + step, x + step, WATER, z + step, x, WATER, z, x + step, WATER, z + step, x + step, WATER, z);
  return solid(at);
}
const wood = (tree) => { const out = []; for (const l of tree.limbs) if (l.level < 2) skin(l.points, l.radii, l.level ? 7 : 12, out); return solid(out); };
const thing = (name) => { const k = new Joiner(false); THINGS[name](k); return { meshes: [], geometry: k.collision() }; };

const PIECES = { hs_lawn: ground, hs_pond: pond, ...Object.fromEntries(['oak', 'willow', 'birch0', 'birch1', 'birch2', 'birch3'].map((name, i) => [`hs_${name}`, () => wood(trees()[i])])), ...Object.fromEntries(Object.keys(THINGS).map((name) => [`hs_${name}`, () => thing(name)])) };
for (const [name, build] of Object.entries(PIECES)) registerPrefab(name, build);
export const GARDEN = Object.keys(PIECES);
export { LAWN };
