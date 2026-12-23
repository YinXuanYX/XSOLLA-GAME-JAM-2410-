import * as THREE from 'three';
import { surface } from '../../../render/surfaces.js';
import { noise3, rng, smoothstep } from '../../../core/noise.js';
import { land } from './land.js';
import { DAM_AT, FINISH_AT, beside, gorge, track } from './route.js';

// What grows here and what has fallen down. Cottonwoods turn gold along the water, junipers hold on to the ledges,
// sage covers the sand.
export const TONE = /* glsl */ `
vec3 leafTone(float seed, float hue, float bright) {
  vec3 c;
  if (hue > 1.5) c = mix(vec3(0.330, 0.215, 0.022), vec3(0.560, 0.330, 0.030), smoothstep(0.1, 0.9, seed * 0.6 + (hue - 2.0) * 0.4));
  else c = mix(vec3(0.105, 0.125, 0.052), vec3(0.340, 0.330, 0.205), smoothstep(0.20, 0.70, seed));
  if (hue > 1.5 && seed < 0.28) c = mix(c, vec3(0.170, 0.205, 0.030), 0.7);
  return c * (0.55 + 1.05 * bright);
}`;
export const dress = (name, g) => { if (name.startsWith('tree')) { const a = g.attributes.aLeaf; for (let i = 0; i < a.count; i++) a.setY(i, a.getY(i) + 2); } return g; };

let sown = null;
// Every plant as [kind, matrix elements], and every loose stone as [kind, matrix elements], in a fixed random order.
export function sow() {
  if (sown) return sown;
  const r = rng(23), plants = [], stones = [], p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), t = new THREE.Quaternion(), s = new THREE.Vector3(), m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const put = (list, names, size, sink, lean) => {
    const k = size[0] + (size[1] - size[0]) * r() ** 1.7;
    q.setFromAxisAngle(UP, r() * 6.283); if (lean) q.premultiply(t.setFromUnitVectors(UP, s.copy(n).lerp(UP, 1 - lean).normalize()));
    list.push([pick(names), m.compose(s.copy(p).addScaledVector(n, -sink * k).clone(), q, new THREE.Vector3(k, k * (0.85 + 0.3 * r()), k)).elements.slice()]);
  };
  for (const name of ['gorge', 'wash']) {
    const { pos, normal, void1, wide, count, J, along } = land(name);
    for (let i = 1; i < count - 1; i++) for (let j = 1; j < wide - 1; j++) {
      const k = i * wide + j;
      if (void1[k]) continue;
      const k3 = k * 3, y = pos[k3 + 1], up = normal[k3 + 1];
      if (up < 0.35) continue;
      const cell = Math.hypot(pos[k3] - pos[k3 + 3], pos[k3 + 1] - pos[k3 + 4], pos[k3 + 2] - pos[k3 + 5]) * Math.hypot(pos[k3] - pos[k3 + wide * 3], pos[k3 + 2] - pos[k3 + wide * 3 + 2]);
      p.set(pos[k3], y, pos[k3 + 2]); n.set(normal[k3], up, normal[k3 + 2]);
      const some = (per) => r() < cell * per, patch = noise3(p.x * 0.021, 3.3, p.z * 0.021) + 0.4 * noise3(p.x * 0.09, 1.3, p.z * 0.09);
      if (name === 'gorge' && y < 26 && Math.abs(j - J) < J * 0.4) {
        if (along[i] < DAM_AT + 60 || along[i] > FINISH_AT + 260 || y < 0.75) { if (y > 0.2 && some(0.004)) put(stones, ['rock1', 'rock2'], [0.5, 1.6], 0.3, 0.5); continue; }
        // The low banks, where roots reach water.
        if (y < 4.6) {
          if (patch > 0.02 && some(0.0085)) put(plants, ['treeA', 'treeB', 'treeC'], [0.62, 1.25], 0.05, 0);
          if (some(0.030 + 0.05 * Math.max(0, patch))) put(plants, ['bushA', 'bushB'], [0.45, 1.25], 0.2, 0.2);
          if (some(0.010)) put(stones, ['rock1', 'rock2', 'rock3'], [0.4, 1.5], 0.3, 0.5);
        } else {
          // Broken rock under the cliffs, with something green wherever soil has caught.
          if (some(0.055)) put(stones, ['rock1', 'rock2', 'rock3'], [0.4, 2.9], 0.34, 0.6);
          if (some(0.013)) put(plants, ['bushA', 'bushB'], [0.4, 1.0], 0.2, 0.4);
        }
      } else if (name === 'gorge') {
        if (up > 0.75 && some(y > 100 ? 0.006 : 0.015)) put(plants, ['bushA', 'bushB'], [0.5, 1.4], 0.2, 0.3);
        if (up > 0.6 && some(0.007)) put(stones, ['rock1', 'rock3'], [0.4, 1.7], 0.3, 0.5);
      } else if (y > 96) {
        const near = Math.abs(beside(track, p.x, p.z, 0, 1300).r);
        if (up > 0.86 && near < 190) {
          if (some((0.0065 + 0.014 * Math.max(0, patch)) * smoothstep(190, 60, near))) put(plants, ['bushA', 'bushB'], [0.28, 0.95], 0.2, 0.2);
          if (some(0.0028 * smoothstep(190, 60, near))) put(stones, ['rock1', 'rock2', 'rock3'], [0.3, 1.8], 0.3, 0.4);
        }
      } else if (up > 0.7 && some(0.010)) put(stones, ['rock1', 'rock2'], [0.25, 0.9], 0.3, 0.4);
    }
  }
  for (const list of [plants, stones]) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return (sown = { plants, stones });
}

// A block that has come off a cliff: flat faces, corners knocked off.
export function rock(seed, detail = 2) {
  const r = rng(seed * 91), g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), cuts = Array.from({ length: 9 }, () => [new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.9, r() - 0.5).normalize(), 0.52 + 0.34 * r()]);
  const wide = 1.05 + 0.5 * r(), flat = 0.62 + 0.25 * r();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const [n, d] of cuts) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over * 0.92); }
    v.multiplyScalar(1 + 0.05 * noise3(v.x * 3 + seed, v.y * 3, v.z * 3));
    p.setXYZ(i, v.x * wide, v.y * flat, v.z);
  }
  g.computeVertexNormals(); g.deleteAttribute('uv');
  const c = new Uint8Array(p.count * 4); for (let i = 0; i < p.count; i++) c.set([150 + 100 * smoothstep(-0.6, 0.5, p.getY(i)), 255, 38, 0], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(c, 4, true));
  return g;
}

const _f = new THREE.Frustum(), _v = new THREE.Matrix4(), CHUNK = 60;
export const ROCKS = { rock1: () => rock(3), rock2: () => rock(4), rock3: () => rock(5) };
// Many small things, packed into one draw per shape from the chunks in view. `share` is how many of them and `reach` how
// far, for a preset.
export class Pack {
  constructor(stones, shapes, kind, plan) {
    this.root = new THREE.Group();
    this.plan = plan;
    this.names = Object.keys(shapes);
    const chunks = new Map(), totals = {};
    for (const [name, e] of stones) {
      const key = `${Math.floor(e[12] / CHUNK)},${Math.floor(e[14] / CHUNK)}`, c = chunks.get(key) ?? { box: new THREE.Box3(), kinds: {} };
      chunks.set(key, c); c.box.expandByPoint(new THREE.Vector3(e[12], e[13], e[14])); (c.kinds[name] ??= []).push(...e); totals[name] = (totals[name] ?? 0) + 1;
    }
    this.chunks = [...chunks.values()].map((c) => { const sphere = c.box.getBoundingSphere(new THREE.Sphere()); sphere.radius += 4; return { sphere, seen: false, kinds: this.names.map((n) => Float32Array.from(c.kinds[n] ?? [])) }; });
    this.meshes = this.names.map((name) => { const mesh = new THREE.InstancedMesh(shapes[name](), surface(kind, true), totals[name] ?? 1); mesh.frustumCulled = mesh.matrixAutoUpdate = false; mesh.receiveShadow = mesh.castShadow = true; mesh.count = 0; this.root.add(mesh); return mesh; });
  }

  setQuality(q) { Object.assign(this, this.plan(q)); for (const c of this.chunks) c.seen = null; for (const m of this.meshes) m.castShadow = q.shadow > 1024; }

  update(camera) {
    _f.setFromProjectionMatrix(_v.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let changed = false;
    for (const c of this.chunks) { const seen = c.sphere.distanceToPoint(camera.position) < this.reach && _f.intersectsSphere(c.sphere); if (seen !== c.seen) { c.seen = seen; changed = true; } }
    if (!changed) return;
    this.meshes.forEach((mesh, i) => {
      let at = 0;
      for (const c of this.chunks) if (c.seen) { const n = Math.round((c.kinds[i].length / 16) * this.share) * 16; mesh.instanceMatrix.array.set(c.kinds[i].subarray(0, n), at); at += n; }
      mesh.count = at / 16; mesh.visible = at > 0;
      mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, at); mesh.instanceMatrix.needsUpdate = true;
    });
  }

  dispose() { for (const m of this.meshes) { m.geometry.dispose(); m.dispose(); } }
}
export { gorge };
