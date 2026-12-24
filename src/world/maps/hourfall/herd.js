import { DynamicDrawUsage, InstancedMesh, Mesh } from 'three';
import { masonry } from './masonry.js';

// Many copies of one thing, each drawn with as much detail as its distance asks for. `kits` run from the finest to the
// plainest and `until` says how far each one reaches. Repacked only when what you see changes.
export class Herd {
  constructor(geometries, matrices, until, { cast = true, material = masonry(true), depth = null, owned = true } = {}) {
    this.owned = owned;
    this.items = matrices;
    this.until = until;
    this.cast = cast;
    this.state = new Int8Array(matrices.length).fill(-2);
    this.meshes = geometries.map((geometry) => {
      const mesh = new InstancedMesh(geometry, material, matrices.length);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = true;
      if (depth) mesh.customDepthMaterial = depth;
      mesh.count = 0;
      return mesh;
    });
    const ball = geometries[0].boundingSphere;
    this.balls = matrices.map((m) => ball.clone().applyMatrix4(m));
  }

  // `scale` stretches every distance: below 1 for weaker graphics.
  update(eye, frustum, shadow, scale = 1, reach = Infinity) {
    const { items, balls, state, until, meshes } = this;
    let changed = false;
    for (let i = 0; i < items.length; i++) {
      const b = balls[i], d = Math.max(0, b.center.distanceTo(eye) - b.radius), seen = d < reach && (frustum.intersectsSphere(b) || (shadow && this.cast && shadow.intersectsSphere(b)));
      let want = -1;
      if (seen) { want = 0; while (want < meshes.length - 1 && d > until[want] * scale) want++; }
      if (state[i] !== want) { state[i] = want; changed = true; }
    }
    if (!changed) return;
    meshes.forEach((mesh, k) => {
      let n = 0;
      for (let i = 0; i < items.length; i++) if (state[i] === k) mesh.instanceMatrix.array.set(items[i].elements, n++ * 16);
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.castShadow = this.cast;
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  dispose() { for (const m of this.meshes) { if (this.owned) m.geometry.dispose(); m.dispose(); } }
}

// One big thing that stands once, with a finer and a plainer version.
export class Single {
  constructor(geometries, until, { cast = true, matrix = null } = {}) {
    this.until = until;
    this.meshes = geometries.map((geometry) => {
      const mesh = new Mesh(geometry, masonry());
      if (matrix) mesh.applyMatrix4(matrix);
      mesh.updateMatrixWorld(true);
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.visible = false;
      return mesh;
    });
    this.ball = geometries[0].boundingSphere.clone().applyMatrix4(this.meshes[0].matrixWorld);
  }

  update(eye, scale = 1, reach = Infinity) {
    const d = Math.max(0, this.ball.center.distanceTo(eye) - this.ball.radius);
    let want = 0;
    while (want < this.meshes.length - 1 && d > this.until[want] * scale) want++;
    this.meshes.forEach((m, i) => { m.visible = i === want && d < reach; });
  }

  dispose() { for (const m of this.meshes) m.geometry.dispose(); }
}
