import * as THREE from 'three';
import { rng } from '../../../core/noise.js';
import { cityLight, cityMaterial, setLightVolume } from './facade.js';
import { CITY } from './course.js';
import { PIECES, buildPiece } from './pieces.js';
import { buildTower } from './towers.js';
import { Glows, lightVolume, worldLamps } from './glows.js';
import { Air, Ceiling } from './air.js';
import { Life } from './life.js';

const vp = new THREE.Matrix4(), frustum = new THREE.Frustum(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

// Every copy of one building. Two meshes, close and distant, repacked only when what you see changes.
class Stock {
  constructor(kits, items, root, shadows) {
    this.items = items;
    this.state = new Uint8Array(items.length);
    this.far = new Float32Array(items.length);
    this.order = new Uint16Array(items.length).map((_, i) => i);
    this.meshes = kits.map((kit) => {
      const geometry = kit.geometry(), mesh = new THREE.InstancedMesh(geometry, cityMaterial(), items.length);
      mesh.inst = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aInst', mesh.inst);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = shadows;
      mesh.count = 0;
      root.add(mesh);
      return mesh;
    });
    const ball = this.meshes[0].geometry.boundingSphere;
    for (const item of items) item.ball = ball.clone().applyMatrix4(item.matrix);
  }

  update(eye, reach, lod) {
    const { items, state, far, order, meshes } = this;
    let changed = false, near = Infinity;
    for (let i = 0; i < items.length; i++) {
      const { ball } = items[i], d = ball.center.distanceTo(eye) - ball.radius;
      const want = d > reach || !frustum.intersectsSphere(ball) ? 0 : meshes.length < 2 || d < lod ? 1 : 2;
      far[i] = items[i].flat.distanceTo(eye);
      if (want && far[i] < near) near = far[i];
      if (state[i] !== want) { state[i] = want; changed = true; }
    }
    // Near buildings first, so the depth test spares the ones behind them.
    for (const mesh of meshes) mesh.renderOrder = Math.min(800, near * 0.5);
    if (!changed) return;
    for (let i = 1; i < order.length; i++) {
      const k = order[i];
      let j = i - 1;
      while (j >= 0 && far[order[j]] > far[k]) { order[j + 1] = order[j]; j--; }
      order[j + 1] = k;
    }
    for (let k = 0; k < meshes.length; k++) {
      const mesh = meshes[k];
      let n = 0;
      for (let o = 0; o < order.length; o++) {
        const i = order[o];
        if (state[i] !== k + 1) continue;
        mesh.instanceMatrix.array.set(items[i].matrix.elements, n * 16);
        mesh.inst.array.set(items[i].inst, n * 4);
        n++;
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = mesh.inst.needsUpdate = true;
    }
  }
}

export function createDecor(level) {
  const root = new THREE.Group(), fx = new THREE.Group(), r = rng(31), byName = new Map(), stocks = [];
  root.matrixAutoUpdate = fx.matrixAutoUpdate = false;
  const add = (name, matrix, near) => {
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push({ matrix, near, flat: new THREE.Vector3().setFromMatrixPosition(matrix).setY(20), inst: [r(), r.range(0.75, 1.3), r(), 0] });
  };
  for (const p of level.placements) if (p.name.startsWith('sk_')) add(p.name.slice(3), p.matrix, true);
  for (const t of CITY.far) add(t.name, new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(_y, t.yaw), new THREE.Vector3().setScalar(t.scale)), false);
  const lamps = [];
  for (const [name, items] of byName) {
    const kits = PIECES[name] ? [buildPiece(name, level.track, true)] : [buildTower(name, true, true), buildTower(name, true, false)];
    stocks.push(new Stock(kits, items, root, /launch|hollow|plaza|crown/.test(name)));
    for (const { matrix, near, inst } of items) for (const l of kits[near ? 0 : 1].lamps) lamps.push([matrix, l, inst[2]]);
  }
  const world = worldLamps(lamps), volume = lightVolume(world, level.track.at(level.track.length / 2));
  setLightVolume(volume);
  const glows = new Glows(world), air = new Air(volume), ceiling = new Ceiling(), life = new Life(level.track, cityMaterial());
  fx.add(air.mesh, glows.mesh, ...life.clear);
  root.add(air.floor, ceiling.mesh, ...life.solid);

  return {
    root, fx,
    setQuality(q) {
      const material = q.light ? cityLight() : cityMaterial();
      for (const s of stocks) { for (const m of s.meshes) m.material = material; s.state.fill(255); }
      life.setMaterial(material);
      for (const part of [glows, air, life]) part.setQuality(q);
      ceiling.mesh.visible = !q.light;
    },
    update(dt, time, run, camera, pipeline) {
      const q = pipeline.quality;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const reach = q.light ? q.distance : q.lod < Infinity ? q.distance : 4000, lod = q.light ? 60 : q.lod < Infinity ? 210 : q.detail ? 620 : 380;
      for (const s of stocks) s.update(camera.position, reach, lod);
      air.update(camera, pipeline);
      ceiling.update(camera);
      life.update(time, camera.position);
    },
    dispose() {
      for (const s of stocks) for (const m of s.meshes) { m.geometry.dispose(); m.dispose(); }
      for (const part of [air, ceiling, life]) part.dispose();
    },
  };
}
