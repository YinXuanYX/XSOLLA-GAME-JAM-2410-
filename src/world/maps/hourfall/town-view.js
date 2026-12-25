import * as THREE from 'three';
import { surface } from '../../../render/surfaces.js';
import { treeKit } from '../../foliage.js';
import { matrixOf } from '../../level.js';
import { built, levels, reaches } from './build.js';
import { boat, post } from './houses.js';
import { BUILD, rock, town, townProps } from './town.js';

const LAMPS = 420, SMALL = 460;   // metres from which lamp posts show, and trees and boats

// The town: every kind of building once, with a matrix for each place it stands.
export class Town {
  constructor() { Object.assign(this, { root: new THREE.Group(), herds: [], posts: [], small: [], singles: [] }); }

  // A small step at a time, see `Decor.building`.
  *build(level, see) {
    const { light } = see, keep = (list, thing) => { if (thing) { list.push(thing); this.root.add(...thing.meshes); } };
    this.far = see.far;
    const { posts, boats, trees: planted } = town(), at = {}, over = new THREE.Matrix4().makeRotationX(Math.PI);
    yield;
    for (const [name, , , , { world, yaw, pitch }] of townProps()) (at[name] ??= []).push(matrixOf(new THREE.Vector3(...world), yaw, 0, 1, pitch));
    yield;
    for (const [name, build] of Object.entries(BUILD)) { keep(this.herds, see.herd(levels(name, build, light), at[`hf_${name}`], reaches(name.startsWith('house') ? [80, 300] : [170, 560], light))); yield; }
    const turned = ({ x, z, ground, yaw, size = 1 }) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, ground, z).multiply(over).scale(new THREE.Vector3(size, size, size));
    keep(this.posts, see.herd([() => built('post', post)], posts.map(turned), [], { far: LAMPS * 1.6 }));
    keep(this.small, see.herd([() => built('boat', boat)], boats.map(turned), [], { far: SMALL * 1.2 }));
    yield;
    const kit = treeKit(), { trunk: thin, leaves: few } = kit.small.round;   // on Low the small ones will do
    for (const [i, { trunk, leaves }] of kit.trees.round.entries()) {
      const spots = planted.filter((t) => t.kind === i).map(turned);
      for (const [fine, plain, options] of [[trunk, thin, { material: surface('bark', true), depth: kit.solidDepth }], [leaves, few, { material: kit.leaf, depth: kit.leafDepth }]]) {
        for (const g of [fine, plain]) g.boundingSphere ?? g.computeBoundingSphere();
        keep(this.small, see.herd(light ? [() => plain] : [() => fine, () => plain], spots, light ? [] : [120], { ...options, owned: false, far: SMALL * 1.2 }));
        yield;
      }
    }
    for (const z of [0, 1]) { keep(this.singles, see.single([() => built(`rock${z}`, (k) => rock(k, z))], [])); yield; }
  }

  update({ eye, frustum, shadow, q }) {
    const scale = q.lod < Infinity ? 0.5 : q.detail ? 1.6 : 1, { far } = this;
    for (const h of this.herds) h.update(eye, frustum, shadow, scale, far);
    for (const h of this.posts) h.update(eye, frustum, shadow, scale, Math.min(far, LAMPS * scale));
    for (const h of this.small) h.update(eye, frustum, shadow, scale, Math.min(far, SMALL * Math.min(1.2, scale)));
    for (const s of this.singles) s.update(eye, scale, far);
  }

  dispose() { for (const p of [...this.herds, ...this.posts, ...this.small, ...this.singles]) p.dispose(); }
}
