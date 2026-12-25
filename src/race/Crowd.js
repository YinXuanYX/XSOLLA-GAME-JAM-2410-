import * as THREE from 'three';
import { bodyOf } from '../actors/bodies.js';
import { outfitOf } from '../net/looks.js';
import { SEATS } from '../net/protocol.js';
import { crowdMaterial } from '../render/light.js';
import { inRace } from '../actors/skins.js';
import { PARTS } from '../actors/paint.js';

// How far a rival may be for each size of triangle, in metres. The sizes stay under two pixels on Low.
const SHAPES = [[14, 0.019], [32, 0.038], [80, 0.07], [Infinity, 0.12]];
const TEXELS = 3;
const _vp = new THREE.Matrix4(), _frustum = new THREE.Frustum(), _ball = new THREE.Sphere(), _v = new THREE.Vector3();

// The body of one outfit again, for as many racers as there are seats, with each of `crests` on its head.
function copies(skin, crests, cell) {
  const bare = bodyOf({ skin, crest: 'none' }, cell), size = bare.attributes.position.count, more = [], index = [...bare.index.array], g = new THREE.InstancedBufferGeometry();
  crests.forEach((crest, k) => {
    // A crest comes after the body, so what follows the body's triangles is the crest.
    const whole = bodyOf({ skin, crest }, cell), place = new Map();
    for (const v of whole.index.array.subarray(bare.index.count)) {
      if (!place.has(v)) { place.set(v, size + more.length); more.push([whole, v, k + 1]); }
      index.push(place.get(v));
    }
  });
  for (const [name, { array, itemSize }] of Object.entries(bare.attributes)) {
    const out = new array.constructor((size + more.length) * itemSize);
    out.set(array);
    more.forEach(([{ attributes }, v], i) => { for (let c = 0; c < itemSize; c++) out[(size + i) * itemSize + c] = attributes[name].array[v * itemSize + c]; });
    g.setAttribute(name, new THREE.BufferAttribute(out, itemSize));
  }
  const whose = new Float32Array(size + more.length);
  more.forEach(([, , k], i) => { whose[size + i] = k; });
  g.setAttribute('aCrest', new THREE.BufferAttribute(whose, 1));
  g.setIndex(index);
  g.setAttribute('aWho', new THREE.InstancedBufferAttribute(new Float32Array(SEATS), 1).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

// All rivals on Low and Ultra Low: one draw for each outfit at each level of detail, and one for every scarf.
// Their avatars still do the thinking. This copies the bones and cloth of whoever has a new pose.
export class Crowd {
  constructor(avatars, flat) {
    this.root = new THREE.Group();
    this.at = Array.from({ length: SEATS }, () => new THREE.Vector4());
    this.teams = Array.from({ length: SEATS }, () => new THREE.Vector4());
    this.dyes = new Float32Array(SEATS * PARTS.length * 4);
    this.glows = Array.from({ length: SEATS * 2 }, () => new THREE.Color());
    this.crests = [...new Set(avatars.map((a) => a.look.crest))];
    this.worn = new Float32Array(SEATS);
    this.outfits = [];
    const shared = { uAt: { value: this.at }, uTeams: { value: this.teams } };
    const { length } = avatars[0].bone;
    this.row = length * TEXELS * 4;
    this.bones = new THREE.DataTexture(new Float32Array(this.row * SEATS), length * TEXELS, SEATS, THREE.RGBAFormat, THREE.FloatType);
    const body = crowdMaterial('body', SEATS, { ...shared, tBones: { value: this.bones }, uDyes: { value: this.dyes }, uFxs: { value: this.glows }, uCrests: { value: this.worn } });
    const sizes = SHAPES.filter(([, cell]) => !flat || cell > 0.02), outfits = new Map(avatars.map(({ look: { skin } }) => [outfitOf(skin), skin]));
    this.bodies = [...outfits].flatMap(([outfit, skin]) => {
      const crests = [...new Set(avatars.filter((a) => outfitOf(a.look.skin) === outfit).map((a) => a.look.crest))];
      return sizes.map(([far, cell]) => ({ outfit, far, mesh: new THREE.Mesh(copies(skin, this.crests.map((c) => (crests.includes(c) ? c : 'none')), cell), body) }));
    });
    this.cloth = crowdMaterial('cloth', SEATS, shared);
    this.root.add(...this.bodies.map((b) => b.mesh));
    this.seat(avatars);
    for (const mesh of this.root.children) mesh.frustumCulled = mesh.matrixAutoUpdate = false;
  }

  // Joins the scarves of everyone in the race. Each scarf keeps writing to its own stretch of the shared arrays.
  seat(avatars) {
    if (this.scarves) { this.scarves.geometry.dispose(); this.scarves.removeFromParent(); }
    const parts = avatars.map((a) => a.scarf.mesh.geometry), size = parts[0].attributes.position.count, n = parts.length, g = new THREE.BufferGeometry(), who = new Float32Array(size * n), index = [];
    for (const name of ['position', 'normal', 'color', 'aPart']) {
      const wide = parts[0].attributes[name].itemSize, moves = name === 'position' || name === 'normal', all = new THREE.BufferAttribute(new Float32Array(size * n * wide), wide);
      parts.forEach((p, i) => {
        all.array.set(p.attributes[name].array, i * size * wide);
        if (moves) p.attributes[name].array = all.array.subarray(i * size * wide, (i + 1) * size * wide);
      });
      g.setAttribute(name, moves ? all.setUsage(THREE.DynamicDrawUsage) : all);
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

  // Everyone here is dressed for a race, so they all wear a team colour.
  dress(i, { look, team }) {
    const { dye, wash, fx } = inRace(look.skin, team);
    fx.forEach((color, k) => this.glows[i * 2 + k].copy(color));
    this.outfits[i] = outfitOf(look.skin);
    this.teams[i].set(team.r, team.g, team.b, wash);
    this.dyes.set(dye, i * dye.length);
    this.worn[i] = this.crests.indexOf(look.crest) + 1;
  }

  // Copies the pose the avatar has just taken.
  pose(i, { bone, skeleton: { boneInverses }, object3D: { position: { x, y, z } } }) {
    const out = this.bones.image.data;
    let o = i * this.row;
    for (let b = 0; b < bone.length; b++) {
      const e = bone[b].matrixWorld.elements, { 12: rx, 13: ry, 14: rz } = boneInverses[b].elements;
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
    const { geometry } = this.bodies.find((b) => b.outfit === this.outfits[i] && far < b.far).mesh;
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
