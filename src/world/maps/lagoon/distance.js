import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface } from '../../../render/surfaces.js';
import { simplify } from '../../batches.js';
import { prefab } from '../../prefabs.js';
import { rng } from '../../setpieces/util.js';
import { locate } from './route.js';
import { made } from '../../../core/made.js';

// The rest of the bay: teeth out to the horizon, drawn from cheap copies of the near ones.
const KINDS = ['tooth2', 'tooth3', 'tooth4', 'tooth7'];

function far(name, bald) {
  const g = simplify(prefab(name).geometry, 6.6), p = g.attributes.position, n = g.attributes.normal, r = rng(name.charCodeAt(5) * 7), idx = g.index, crowns = [];
  const rock = new THREE.BufferGeometry();
  for (const key of ['position', 'normal', 'uv']) rock.setAttribute(key, g.attributes[key].clone());
  rock.setIndex(idx.clone());
  // Trees shrink to lumps of green. uv.x above 1.5 tells the surface they are leaves.
  for (let i = 0; i < idx.count && !bald; i += 3) {
    const a = idx.getX(i);
    if (n.getY(a) < 0.34 || p.getY(a) < 9 || r() > 0.36) continue;
    const s = 2.8 + 3.0 * r(), lump = new THREE.IcosahedronGeometry(1, 0).scale(s * (1 + 0.4 * r()), s * 0.72, s).rotateY(r() * 6).translate(p.getX(a), p.getY(a) + s * 0.5, p.getZ(a));
    lump.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: lump.attributes.position.count }, () => [2, 0]).flat(), 2));
    const m = lump.attributes.normal, q = lump.attributes.position;
    for (let k = 0; k < q.count; k++) { const v = _v.set(q.getX(k) - p.getX(a), q.getY(k) - p.getY(a), q.getZ(k) - p.getZ(a)).normalize(); m.setXYZ(k, v.x, v.y, v.z); }
    lump.setIndex(Array.from({ length: q.count }, (_, k) => k));
    crowns.push(lump);
  }
  // Only vertices that are still used.
  return mergeGeometries([rock, ...crowns]);
}

// Teeth within this many metres of the line wear real plants, the rest painted lumps.
const PLANTED = 560;

// Where they stand: [{ name, matrix, close }].
let found = null;
export function spots() {
  if (found) return found;
  const r = rng(52), all = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  found = [];
  for (let tries = 0; all.length < 92 && tries < 4000; tries++) {
    const z = 420 - r() * 4700, wide = r(), x = (r() < 0.5 ? -1 : 1) * (240 + 1500 * wide ** 1.7), past = Math.max(0, -3140 - z), px = past > 0 ? (r() - 0.5) * 2400 : x, off = past > 0 ? Math.hypot(px, past) : Math.abs(locate(px, z).r);
    if ((past === 0 && off < 250) || (past > 0 && past < 150) || (z > 120 && Math.abs(px) < 260)) continue;
    const scale = 0.75 + 0.75 * r() + (past ? 0.25 : 0);
    if (all.some(([a, b, s]) => Math.hypot(a - px, b - z) < 62 * (scale + s))) continue;
    all.push([px, z, scale]);
    const kind = Math.floor(r() * KINDS.length), matrix = new THREE.Matrix4().compose(new THREE.Vector3(px, -2 - 3 * r(), z), q.setFromAxisAngle(up, r() * 6.283), new THREE.Vector3(scale * (0.9 + 0.3 * r()), scale * (0.75 + 0.45 * r()), scale));
    found.push({ name: KINDS[kind], matrix, close: off < PLANTED });
  }
  return found;
}

export class Horizon {
  constructor() {
    this.root = new THREE.Group();
    this.planted = spots().filter((s) => s.close).map(({ name, matrix }) => ({ prefab: prefab(name), matrix }));
    this.groups = KINDS.flatMap((name) => [false, true].map((close) => {
      const list = spots().filter((s) => s.name === name && s.close === close);
      if (!list.length) return null;
      const mesh = new THREE.InstancedMesh(made(`bay far ${name} ${close}`, () => far(name, close)), surface('karst', true), list.length), ball = prefab(name).geometry.boundingSphere;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.root.add(mesh);
      return { mesh, list: list.map(({ matrix }) => ({ data: matrix.elements, ball: ball.clone().applyMatrix4(matrix) })) };
    })).filter(Boolean);
  }

  update(frustum) {
    for (const { mesh, list } of this.groups) {
      let n = 0;
      for (const { data, ball } of list) if (frustum.intersectsSphere(ball)) mesh.instanceMatrix.array.set(data, n++ * 16);
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() { for (const mesh of this.root.children) { mesh.geometry.dispose(); mesh.dispose(); } }
}
const _v = new THREE.Vector3();
