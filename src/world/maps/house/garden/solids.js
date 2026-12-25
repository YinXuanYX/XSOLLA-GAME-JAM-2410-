import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { registerPrefab } from '../../../prefabs.js';
import { Joiner, TAU } from '../kit.js';
import { SODS, WATER, YARD, depthAt, landAt } from './plan.js';
import { THINGS } from './things.js';
import { barked, trees } from './trees.js';

// What can be touched in the garden. Everything you see is drawn by view.js.
const solid = (list, index = null) => { const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(list, 3)); g.setIndex(index ?? Array.from({ length: list.length / 3 }, (_, i) => i)); return { meshes: [], geometry: g }; };

// Corner for corner the ground in land.js, or people sink into it.
function ground() {
  const [x0, z0] = YARD.min, [x1, z1] = YARD.max, n = SODS, at = [], index = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = x0 + (i / n) * (x1 - x0), z = z0 + (j / n) * (z1 - z0); at.push(x, landAt(x, z), z); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, c = a + n + 1; index.push(a, c, a + 1, a + 1, c, c + 1); }
  return solid(at, index);
}
// Somebody two centimetres tall walks on water.
function pond() {
  const at = [], step = 30;
  for (let x = -1620; x < -800; x += step) for (let z = -4940; z < -4280; z += step) if (Math.max(depthAt(x, z), depthAt(x + step, z), depthAt(x, z + step), depthAt(x + step, z + step)) > 0) at.push(x, WATER, z, x, WATER, z + step, x + step, WATER, z + step, x, WATER, z, x + step, WATER, z + step, x + step, WATER, z);
  return solid(at);
}
// The trunk, the limbs and the roots, shut at both ends. Only the log is open, because the way leads through it.
function wood(tree) {
  const at = [], index = [], p = new Vector3();
  for (const [own, l] of tree.limbs.entries()) {
    if (l.level > 1) continue;
    const bark = barked(tree, own, true), n = bark.sides, rings = bark.rings.filter((_, j, all) => bark.old || j % 2 === 0 || j === all.length - 1), base = at.length / 3;
    for (const ring of rings) for (let s = 0; s < n; s++) { bark.corner(ring, (s / n) * TAU, p); at.push(p.x, p.y, p.z); }
    for (let j = 0; j < rings.length - 1; j++) for (let s = 0; s < n; s++) { const a = base + j * n + s, b = base + j * n + ((s + 1) % n); index.push(a, b, b + n, a, b + n, a + n); }
    if (l.hollow) continue;
    for (const j of [0, rings.length - 1]) { const hub = at.length / 3, from = base + j * n; at.push(...rings[j].at); for (let s = 0; s < n; s++) { const a = from + s, b = from + ((s + 1) % n); index.push(hub, ...(j ? [a, b] : [b, a])); } }
  }
  return solid(at, index);
}
const thing = (name) => { const k = new Joiner(false); THINGS[name](k); return { meshes: [], geometry: k.collision() }; };

const PIECES = { hs_lawn: ground, hs_pond: pond, ...Object.fromEntries(['oak', 'willow', 'birch0', 'birch1', 'birch2', 'birch3'].map((name, i) => [`hs_${name}`, () => wood(trees()[i])])), ...Object.fromEntries(Object.keys(THINGS).map((name) => [`hs_${name}`, () => thing(name)])) };
for (const [name, build] of Object.entries(PIECES)) registerPrefab(name, build);
export const GARDEN = Object.keys(PIECES);
