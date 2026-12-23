import * as THREE from 'three';
import { courierGeometry } from '../actors/courier.js';
import { SEATS } from '../net/protocol.js';
import { crowdMaterial } from '../render/light.js';
import { simplify } from '../world/batches.js';

// How far a rival may be for each size of triangle, in metres. The sizes stay under two pixels on Low.
const SHAPES = [[14, 0.019], [32, 0.038], [80, 0.07], [Infinity, 0.12]];
const TEXELS = 3;
const _vp = new THREE.Matrix4(), _frustum = new THREE.Frustum(), _ball = new THREE.Sphere(), _v = new THREE.Vector3();

// Keeps only the vertices the triangles use.
function compact(source) {
  const g = new THREE.InstancedBufferGeometry(), old = source.index, at = new Map(), index = new Uint16Array(old.count);
  for (let i = 0; i < old.count; i++) { const v = old.getX(i); if (!at.has(v)) at.set(v, at.size); index[i] = at.get(v); }
  for (const [name, { array, itemSize, normalized }] of Object.entries(source.attributes)) {
    if (name === 'aSurf') continue;
    const out = new array.constructor(at.size * itemSize);
    for (const [from, to] of at) for (let k = 0; k < itemSize; k++) out[to * itemSize + k] = array[from * itemSize + k];
    g.setAttribute(name, new THREE.BufferAttribute(out, itemSize, normalized));
  }
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.setAttribute('aWho', new THREE.InstancedBufferAttribute(new Float32Array(SEATS), 1).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

// All rivals on Low and Ultra Low: one draw for the bodies at each level of detail and one for every scarf.
// Their avatars still do the thinking. This copies the bones and cloth of whoever has a new pose.
export class Crowd {
  constructor(avatars, flat) {
    this.root = new THREE.Group();
    this.at = Array.from({ length: SEATS }, () => new THREE.Vector4());
    this.teams = Array.from({ length: SEATS }, () => new THREE.Vector4());
    const shared = { uAt: { value: this.at }, uTeams: { value: this.teams } };
    const rest = this.rest = avatars[0].body.skeleton.boneInverses.map(({ elements: e }) => [e[12], e[13], e[14]]);
    this.row = rest.length * TEXELS * 4;
    this.bones = new THREE.DataTexture(new Float32Array(this.row * SEATS), rest.length * TEXELS, SEATS, THREE.RGBAFormat, THREE.FloatType);
    const body = crowdMaterial('body', SEATS, { ...shared, tBones: { value: this.bones } });
    this.bodies = SHAPES.filter(([, cell]) => !flat || cell > 0.02).map(([far, cell]) => ({ far, mesh: new THREE.Mesh(compact(simplify(courierGeometry(), cell)), body) }));
    this.cloth = crowdMaterial('cloth', SEATS, shared);
    this.root.add(...this.bodies.map((b) => b.mesh));
    this.seat(avatars);
    for (const mesh of this.root.children) mesh.frustumCulled = mesh.matrixAutoUpdate = false;
  }

  // Joins the scarves of everyone in the race. Each scarf keeps writing to its own stretch of the shared arrays.
  seat(avatars) {
    if (this.scarves) { this.scarves.geometry.dispose(); this.scarves.removeFromParent(); }
    const parts = avatars.map((a) => a.scarf.mesh.geometry), size = parts[0].attributes.position.count, n = parts.length, g = new THREE.BufferGeometry(), who = new Float32Array(size * n), index = [];
    for (const name of ['position', 'normal', 'color']) {
      const all = new THREE.BufferAttribute(new Float32Array(size * n * 3), 3);
      parts.forEach((p, i) => {
        all.array.set(p.attributes[name].array, i * size * 3);
        if (name !== 'color') p.attributes[name].array = all.array.subarray(i * size * 3, (i + 1) * size * 3);
      });
      g.setAttribute(name, name === 'color' ? all : all.setUsage(THREE.DynamicDrawUsage));
    }
    parts.forEach((p, i) => { who.fill(i, i * size, (i + 1) * size); for (const v of p.index.array) index.push(v + i * size); });
    g.setAttribute('aWho', new THREE.BufferAttribute(who, 1));
    g.setIndex(index);
    this.scarves = new THREE.Mesh(g, this.cloth);
    this.scarves.frustumCulled = this.scarves.matrixAutoUpdate = false;
    this.root.add(this.scarves);
  }

  look(camera) {
    camera.updateMatrixWorld();
    _frustum.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const at of this.at) at.w = 0;
    for (const b of this.bodies) b.mesh.geometry.instanceCount = 0;
    this.any = this.posed = false;
  }

  sees(position) { return _frustum.intersectsSphere(_ball.set(position, 4)); }

  dye(i, color) { this.teams[i].set(color.r, color.g, color.b, 1); }

  // Copies the pose the avatar has just taken.
  pose(i, { bone, object3D: { position: { x, y, z } } }) {
    const { rest } = this, out = this.bones.image.data;
    let o = i * this.row;
    for (let b = 0; b < bone.length; b++) {
      const e = bone[b].matrixWorld.elements, [rx, ry, rz] = rest[b];
      for (let r = 0; r < 3; r++) {
        const a = e[r], c = e[r + 4], d = e[r + 8];
        out[o++] = a; out[o++] = c; out[o++] = d;
        out[o++] = a * rx + c * ry + d * rz + e[r + 12] - (r === 0 ? x : r === 1 ? y : z);
      }
    }
    this.posed = true;
  }

  show(i, position, far) {
    this.at[i].set(position.x, position.y, position.z, 1);
    const { geometry } = this.bodies.find((b) => far < b.far).mesh;
    geometry.attributes.aWho.setX(geometry.instanceCount++, i);
    geometry.attributes.aWho.needsUpdate = true;
    this.any = true;
  }

  flush() {
    const { position, normal } = this.scarves.geometry.attributes;
    for (const { mesh } of this.bodies) mesh.visible = mesh.geometry.instanceCount > 0;
    this.scarves.visible = this.any;
    if (this.posed) this.bones.needsUpdate = position.needsUpdate = normal.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    for (const mesh of this.root.children) { mesh.geometry.dispose(); mesh.material.dispose(); }
    this.bones.dispose();
  }
}
