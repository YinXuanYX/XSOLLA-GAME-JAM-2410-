import * as THREE from 'three';
import { surface } from '../../../render/surfaces.js';
import { treeKit } from '../../foliage.js';
import { built, levels, reaches } from './build.js';
import { Herd, Single } from './herd.js';
import { boat, post } from './houses.js';
import { BUILD, rock, town } from './town.js';

// The town: every kind of building once, with a matrix for each place it stands.
export class Town {
  constructor(level, light) {
    this.root = new THREE.Group();
    this.herds = [];
    for (const [name, build] of Object.entries(BUILD)) {
      const at = level.placements.filter((p) => p.name === `hf_${name}`).map((p) => p.matrix);
      if (at.length) this.herds.push(new Herd(levels(name, build, light), at, reaches(name.startsWith('house') ? [80, 300] : [170, 560], light)));
    }
    const over = new THREE.Matrix4().makeRotationX(Math.PI);
    this.herds.push(new Herd([built('post', post)], town().posts.map(({ x, z, ground, yaw }) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, ground, z).multiply(over)), []));
    const turned = ({ x, z, ground, yaw, size = 1 }) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, ground, z).multiply(over).scale(new THREE.Vector3(size, size, size));
    this.small = [new Herd([built('boat', boat)], town().boats.map(turned), [])];
    const trees = treeKit();   // on Low the small ones will do

    trees.trees.round.forEach(({ trunk, leaves }, i) => {
      const at = town().trees.filter((t) => t.kind === i).map(turned), { trunk: thin, leaves: few } = trees.small.round;
      for (const g of [trunk, leaves, thin, few]) g.boundingSphere ?? g.computeBoundingSphere();
      this.small.push(new Herd(light ? [thin] : [trunk, thin], at, light ? [] : [120], { material: surface('bark', true), depth: trees.solidDepth, owned: false }), new Herd(light ? [few] : [leaves, few], at, light ? [] : [120], { material: trees.leaf, depth: trees.leafDepth, owned: false }));
    });
    for (const p of this.small) this.root.add(...p.meshes);
    this.singles = [0, 1].map((z) => new Single([built(`rock${z}`, (k) => rock(k, z))], []));
    for (const p of [...this.herds, ...this.singles]) this.root.add(...p.meshes);
  }

  update({ eye, frustum, shadow, q }) {
    const scale = q.lod < Infinity ? 0.5 : q.detail ? 1.6 : 1;
    this.herds.forEach((h, i) => h.update(eye, frustum, shadow, scale, i === this.herds.length - 1 ? 420 * scale : Infinity));
    for (const h of this.small) h.update(eye, frustum, shadow, scale, 460 * Math.min(1.2, scale));
    for (const s of this.singles) s.update(eye, scale);
  }

  dispose() { for (const p of [...this.herds, ...this.small, ...this.singles]) p.dispose(); }
}
