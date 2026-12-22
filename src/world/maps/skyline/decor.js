import * as THREE from 'three';
import { rng } from '../../../core/noise.js';
import { cityMaterial, setLightVolume } from './facade.js';
import { CITY } from './course.js';
import { PIECES, buildPiece } from './pieces.js';
import { buildTower } from './towers.js';
import { Glows, LightVolume, worldLamps } from './glows.js';
import { Air, Ceiling, SmogSheet } from './air.js';
import { Life } from './life.js';
import { LiteCity } from './lite.js';
import { Rides } from './rides.js';

// How far off the line a building may stand and still be seen on Low.
const SIGHT = 480;
const kitCentre = (kit) => { const c = new THREE.Vector3(); for (let i = 0; i < kit.count * 3; i += 3) { c.x += kit.pos[i]; c.y += kit.pos[i + 1]; c.z += kit.pos[i + 2]; } return c.divideScalar(kit.count); };
const vp = new THREE.Matrix4(), frustum = new THREE.Frustum(), _v = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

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

// The city as ultra, high and medium draw it: every building in full, lit in the shader.
class FullCity {
  constructor(level, stock) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.stocks = [];
    const lamps = [];
    for (const [name, items] of stock) {
      const kits = PIECES[name] ? [buildPiece(name, level.track, true)] : [buildTower(name, true, true), buildTower(name, true, false)];
      this.stocks.push(new Stock(kits, items, this.root, /launch|hollow|plaza|crown/.test(name)));
      for (const { matrix, near, inst } of items) for (const l of kits[near ? 0 : 1].lamps) lamps.push([matrix, l, inst[2]]);
    }
    const world = worldLamps(lamps), volume = new LightVolume(world, level.track.at(level.track.length / 2)).uniforms();
    setLightVolume(volume);
    this.glows = new Glows(world);
    this.air = new Air(volume);
    this.ceiling = new Ceiling();
    this.root.add(this.ceiling.mesh);
    this.fx.add(this.air.mesh, this.glows.mesh);
  }

  setQuality(q) {
    this.reach = q.lod < Infinity ? q.distance : q.detail ? 4000 : 2800;
    this.lod = q.lod < Infinity ? 210 : q.detail ? 560 : 280;
    this.glows.setQuality(q);
    this.air.setQuality(q);
  }

  update(camera, pipeline) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const s of this.stocks) s.update(camera.position, this.reach, this.lod);
    this.air.update(camera, pipeline);
    this.ceiling.update(camera);
  }

  dispose() {
    for (const s of this.stocks) for (const m of s.meshes) { m.geometry.dispose(); m.dispose(); }
    this.air.dispose();
    this.ceiling.dispose();
    this.glows.mesh.geometry.dispose();
    this.glows.mesh.material.dispose();
  }
}

// The same plan painted for phones.
class PhoneCity {
  constructor(level, stock) {
    this.fx = new THREE.Group();
    const parts = [], lamps = [], { track } = level;
    for (const [name, items] of stock) {
      const kit = PIECES[name] ? buildPiece(name, track, true, false) : buildTower(name, true, false);
      for (const { matrix, inst, s, off } of items) {
        if (off > SIGHT) continue;
        let facing = null;
        if (off > 45) { facing = track.at(s, new THREE.Vector3()).sub(_v.setFromMatrixPosition(matrix)).setY(0).normalize(); facing.y = off > 160 ? 9 : 2.5; }
        parts.push({ kit, matrix, inst, facing, s: s ?? track.project(kitCentre(kit), 0, 0, track.length) });
        for (const l of kit.lamps) lamps.push([matrix, l, inst[2]]);
      }
    }
    const volume = new LightVolume(worldLamps(lamps), track.at(track.length / 2), 12);
    this.city = new LiteCity(parts, volume.at);
    this.floor = new SmogSheet(track);
    this.root = this.city.root;
    this.root.add(this.floor.mesh);
  }

  setQuality(q) { this.reach = q.distance; }

  update(camera) { this.city.update(camera.position, this.reach); }

  dispose() { this.city.dispose(); this.floor.dispose(); }
}

export function createDecor(level) {
  const root = new THREE.Group(), fx = new THREE.Group(), r = rng(31), stock = new Map(), built = {};
  const add = (name, matrix, near, s, off = 0) => {
    if (!stock.has(name)) stock.set(name, []);
    stock.get(name).push({ matrix, near, s, off, flat: new THREE.Vector3().setFromMatrixPosition(matrix).setY(20), inst: PIECES[name] ? [r(), 1.1, 0.1, 0] : [r(), r.range(0.75, 1.3), r(), 0] });
  };
  level.placements.forEach((p, i) => { const name = p.name.slice(3); add(name, p.matrix, true, PIECES[name] ? null : level.course.props[i][1]); });
  for (const t of CITY.far) add(t.name, new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(_y, t.yaw), new THREE.Vector3().setScalar(t.scale)), false, t.s, t.off);
  const life = new Life(level.track), rides = new Rides(level);
  root.add(...life.solid, ...rides.solid);
  fx.add(...life.clear, ...rides.clear);
  let city = null;

  return {
    root, fx,
    // Each kind of city is built the first time it is needed, so a phone never pays for the big one.
    setQuality(q) {
      const kind = q.light ? 'phone' : 'full';
      const next = built[kind] ??= q.light ? new PhoneCity(level, stock) : new FullCity(level, stock);
      if (city !== next) {
        city?.root.removeFromParent();
        city?.fx.removeFromParent();
        city = next;
        root.add(city.root);
        fx.add(city.fx);
      }
      rides.material = q.light ? null : cityMaterial();
      for (const part of [city, life, rides]) part.setQuality(q);
    },
    update(dt, time, run, camera, pipeline) {
      city.update(camera, pipeline);
      life.update(camera.position);
      rides.update(dt, time, run, camera.position);
    },
    dispose() {
      for (const part of [...Object.values(built), life, rides]) part.dispose();
    },
  };
}
