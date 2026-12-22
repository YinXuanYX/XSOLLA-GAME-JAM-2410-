import * as THREE from 'three';
import * as S from './shapes.js';
import { rng } from '../core/noise.js';

// A prefab is a collision geometry plus one or more meshes, built once and placed many times.
const cache = new Map();

function solid(kind, geometry, extra = {}) {
  return { meshes: [{ kind, geometry }], geometry, ...extra };
}

function layered(layers, extra = {}) {
  const geometry = S.join(layers.map((l) => l.geometry.clone()));
  return { meshes: layers, geometry, ...extra };
}

const RECIPES = {
  ...Object.fromEntries([
    [1, { radius: 30, depth: 46 }], [2, { radius: 24, depth: 58, hill: 4.2 }], [3, { radius: 40, depth: 54, hill: 5 }],
    [4, { radius: 20, depth: 34 }], [5, { radius: 34, depth: 38, lobes: 0.6 }], [6, { radius: 15, depth: 30, hill: 2 }],
    [7, { radius: 52, depth: 80, hill: 8 }],
  ].map(([seed, o]) => [`island${seed}`, () => solid('terrain', S.island({ seed, ...o }), { green: true })])),
  plateau: () => solid('terrain', S.island({ seed: 11, radius: 26, depth: 40, hill: 0.7, lobes: 0.22 }), { green: true }),
  ...Object.fromEntries([1, 2, 3, 4].map((seed) => [`stack${seed}`, () => solid('terrain', S.stack({ seed, radius: 9 + seed * 1.6, height: 120 }), { green: true })])),
  ...Object.fromEntries([1, 2, 3].map((seed) => [`arch${seed}`, () => solid('terrain', S.rockArch({ seed, span: 54 + seed * 5, rise: 34 + seed * 5, thick: 8 + seed }), { green: true })])),
  column: () => solid('marble', S.column({ radius: 1.7, height: 20 })),
  columnBroken: () => solid('marble', S.column({ radius: 1.7, height: 20, broken: 0.55, seed: 4 })),
  columnStump: () => solid('marble', S.column({ radius: 1.7, height: 20, broken: 0.28, seed: 9 })),
  archway: () => layered([{ kind: 'marble', geometry: S.archway({ legs: 6 }) }, { kind: 'gold', geometry: S.archTrim({}) }]),
  archwayRuin: () => solid('marble', S.archway({ broken: true, legs: 6 })),
  greatArch: () => layered([{ kind: 'marble', geometry: S.archway({ span: 62, spring: 34, scale: 1.7, legs: 90 }) }, { kind: 'gold', geometry: S.archTrim({ span: 62, spring: 34, scale: 1.7 }) }]),
  wall1: () => solid('marble', S.wall({ seed: 1 })),
  wall2: () => solid('marble', S.wall({ seed: 2, length: 16, height: 7 })),
  rotunda: () => solid('marble', S.rotunda({})),
  obelisk: () => solid('marble', S.obelisk({})),
  ...Object.fromEntries([1, 2, 3, 4].map((seed) => [`basalt${seed}`, () => solid('basalt', S.basalt({ seed, radius: 11 + seed * 3.2, height: 34 + seed * 10, below: 112, dome: 0.4 + seed * 0.06 }))])),
  basaltPad: () => solid('basalt', S.basalt({ seed: 6, radius: 25, height: 0.01, below: 52, dome: 0 })),
  spire: () => {
    const { stone, trim, glow } = S.spire({});
    return layered([{ kind: 'basalt', geometry: stone }, { kind: 'copper', geometry: trim }, { kind: 'glow', geometry: glow }]);
  },
  ...Object.fromEntries([1, 2, 3].map((seed) => [`crystal${seed}`, () => solid('crystal', S.crystals({ seed, count: 7 + seed * 2, size: 8 + seed * 3 }))])),
  ...Object.fromEntries([1, 2].map((seed) => [`thorns${seed}`, () => solid('thorn', S.thorns({ seed }), { lethal: true, hookable: false })])),
  ...Object.fromEntries([1, 2, 3].map((seed) => [`boulder${seed}`, () => solid('rock', S.boulder({ seed, size: 3 }))])),
};

// The same code may register a name again: a tunnel is rebuilt with its level. Two different things under one
// name would quietly put one map's rock into another.
export function registerPrefab(name, build) {
  if (RECIPES[name] && String(RECIPES[name]) !== String(build)) throw new Error(`Two prefabs are called "${name}"`);
  RECIPES[name] = build;
}

export function prefab(name) {
  let p = cache.get(name);
  if (!p) {
    if (!RECIPES[name]) throw new Error(`Unknown prefab "${name}"`);
    p = RECIPES[name]();
    p.name = name;
    p.geometry.computeBoundingSphere();
    for (const m of p.meshes) m.geometry.computeBoundingSphere();
    cache.set(name, p);
  }
  return p;
}

// Evenly random points on the upward faces of a prefab, in local space.
export function scatterPoints(p, count, seed, { minUp = 0.82, minY = -Infinity } = {}) {
  const g = p.meshes[0].geometry, pos = g.attributes.position, idx = g.index;
  const tris = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  let total = 0;
  const faces = idx ? idx.count / 3 : pos.count / 3;
  const v = (i, out) => out.fromBufferAttribute(pos, idx ? idx.getX(i) : i);
  for (let f = 0; f < faces; f++) {
    v(f * 3, a); v(f * 3 + 1, b); v(f * 3 + 2, c);
    n.subVectors(b, a).cross(c.clone().sub(a));
    const area = n.length() / 2;
    if (area < 1e-5 || n.y / (area * 2) < minUp || a.y < minY) continue;
    total += area;
    tris.push([f, total, n.clone().normalize()]);
  }
  const random = rng(seed), out = [];
  if (!tris.length) return { points: out, area: 0 };
  for (let i = 0; i < count; i++) {
    const r = random() * total;
    let lo = 0, hi = tris.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; tris[m][1] < r ? (lo = m + 1) : (hi = m); }
    const [f, , normal] = tris[lo];
    v(f * 3, a); v(f * 3 + 1, b); v(f * 3 + 2, c);
    let u = random(), w = random();
    if (u + w > 1) { u = 1 - u; w = 1 - w; }
    out.push({ position: a.clone().multiplyScalar(1 - u - w).addScaledVector(b, u).addScaledVector(c, w), normal });
  }
  return { points: out, area: total };
}


