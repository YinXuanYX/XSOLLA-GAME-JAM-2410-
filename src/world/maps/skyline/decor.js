import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { rng } from '../../../core/noise.js';
import { cityMaterial, setLightVolume } from './facade.js';
import { cityPlan } from './course.js';
import { PIECES, buildPiece } from './pieces.js';
import { buildTower } from './towers.js';
import { Glows, LightVolume, worldLamps } from './glows.js';
import { Air, Ceiling, NightDome, SmogSheet } from './air.js';
import { ROAD, Street } from './street.js';
import { Life, netsOf, netting } from './life.js';
import { LiteCity, liteMaterial, litStretches, skyline } from './lite.js';
import { Rides } from './rides.js';
import { made } from '../../../core/made.js';

// How far off the line a building may stand and still be seen on Low.
const SIGHT = 480;
// What far things fade to on Low, darker than the haze the other settings march through.
const DUSK = [0.030, 0.036, 0.072];
const kitCentre = (kit) => { const c = new THREE.Vector3(); for (let i = 0; i < kit.count * 3; i += 3) { c.x += kit.pos[i]; c.y += kit.pos[i + 1]; c.z += kit.pos[i + 2]; } return c.divideScalar(kit.count); };
const vp = new THREE.Matrix4(), frustum = new THREE.Frustum(), _v = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

// A lamp on a building that sleeps burns lower: [x, y, z, size, slot, power, blink].
const dim = (l, inst, k = 1) => (l[6] ? l : [l[0], l[1], l[2], l[3] * k, l[4], l[5] * Math.min(1, inst[1]), 0]);

// The same shape for one more stock, which adds a list of its own to it.
function shell(geometry) {
  const g = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) if (name !== 'aInst') g.setAttribute(name, attribute);
  g.setIndex(geometry.index);
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  g.boundingBox = geometry.boundingBox;
  return g;
}

// Every copy of one building. Two meshes, close and distant, repacked only when what you see changes.
class Stock {
  constructor(shapes, items, root, shadows) {
    this.items = items;
    this.state = new Uint8Array(items.length);
    this.far = new Float32Array(items.length);
    this.order = new Uint16Array(items.length).map((_, i) => i);
    this.meshes = shapes.map((shape) => {
      const geometry = shell(shape), mesh = new THREE.InstancedMesh(geometry, cityMaterial(), items.length);
      mesh.inst = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aInst', mesh.inst);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = shadows;
      mesh.count = 0;
      root.add(mesh);
      return mesh;
    });
    // What stands under the street is never seen.
    const { boundingBox } = this.meshes[0].geometry;
    for (const item of items) {
      item.box = boundingBox.clone().applyMatrix4(item.matrix);
      item.box.min.y = Math.max(item.box.min.y, ROAD - 2);
    }
  }

  update(eye, reach, lod) {
    const { items, state, far, order, meshes } = this;
    let changed = false, near = Infinity;
    for (let i = 0; i < items.length; i++) {
      const { box } = items[i], d = box.distanceToPoint(eye);
      const want = d > reach || !frustum.intersectsBox(box) ? 0 : d < lod ? 1 : 2;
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
export class FullCity {
  constructor(level, stock) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    // A building, close by or from afar. It is only put together when its shape or the light of the whole city is missing.
    const cuts = new Map(), called = (name, near) => `city ${name}${near ? '' : ' far'}`;
    const cut = (name, near) => { const key = called(name, near); if (!cuts.has(key)) cuts.set(key, PIECES[name] ? buildPiece(name, level.track, true, near) : buildTower(name, true, near)); return cuts.get(key); };
    this.stocks = [...stock].map(([name, items]) => new Stock([true, false].map((near) => made(called(name, near), () => cut(name, near).geometry())), items, this.root, /launch|hollow|plaza|crown/.test(name)));
    const { world, volume, net } = made('city light', () => {
      const lamps = [], nets = [];
      for (const [name, items] of stock) {
        const kits = [true, false].map((near) => cut(name, near));
        for (const { matrix, near, inst } of items) for (const l of kits[near ? 0 : 1].lamps) lamps.push([matrix, dim(l, inst), inst[2]]);
        if (kits[0].nets.length) for (const { matrix } of items) nets.push([matrix, kits[0].nets]);
      }
      const world = worldLamps(lamps);
      return { world, volume: new LightVolume(world, level.track.at(level.track.length / 2)).uniforms(), net: netsOf(nets) };
    });
    setLightVolume(volume);
    this.glows = new Glows(world);
    this.air = new Air(volume);
    this.ceiling = new Ceiling();
    this.street = new Street(level.track, false);
    this.root.add(this.ceiling.mesh, this.street.mesh);
    this.nets = netting(net);
    this.fx.add(this.air.mesh, this.glows.mesh, ...(this.nets ? [this.nets] : []));
  }

  setQuality(q) {
    this.reach = q.lod < Infinity ? q.distance : q.detail ? 4000 : 2800;
    this.lod = q.lod < Infinity ? 210 : q.detail ? 480 : 280;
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
    this.street.dispose();
    this.nets?.geometry.dispose();
    this.nets?.material.dispose();
    this.glows.dispose();
  }
}

function paintCity(level, stock) {
  const parts = [], lamps = [], halos = [], nets = [], { track } = level;
  for (const [name, items] of stock) {
    const kit = PIECES[name] ? buildPiece(name, track, true, false) : buildTower(name, true, false);
    for (const { matrix, inst, s, off } of items) {
      if (off > SIGHT) continue;
      let facing = null;
      if (off > 45) { facing = track.at(s, new THREE.Vector3()).sub(_v.setFromMatrixPosition(matrix)).setY(0).normalize(); facing.y = off > 160 ? 9 : 2.5; }
      parts.push({ kit, matrix, inst, facing, s: s ?? track.project(kitCentre(kit), 0, 0, track.length) });
      for (const l of kit.lamps) lamps.push([matrix, dim(l, inst), inst[2]]);
      if (kit.nets.length) nets.push([matrix, kit.nets]);
      if (!off) for (const l of kit.lamps) if (l[3] > 11 && !l[6]) halos.push([matrix, dim(l, inst, 0.75), inst[2]]);
    }
  }
  const volume = new LightVolume(worldLamps(lamps), track.at(track.length / 2), 12);
  return { stretches: litStretches(parts, volume.at), halos: worldLamps(halos), net: netsOf(nets) };
}

// The same plan painted for phones.
export class PhoneCity {
  constructor(level, stock) {
    this.fx = new THREE.Group();
    const { stretches, halos, net } = made('phone city', () => paintCity(level, stock)), { track } = level;
    this.glows = new Glows(halos);
    this.nets = netting(net);
    this.fx.add(this.glows.mesh, ...(this.nets ? [this.nets] : []));
    this.city = new LiteCity(stretches);
    this.parts = [new Street(track, true), new SmogSheet(), new NightDome()];
    this.root = this.city.root;
    this.far = new THREE.Mesh(made('far city', () => { const { near, far } = cityPlan(); return skyline([...near, ...far], temper); }), liteMaterial());
    this.far.frustumCulled = false;
    this.far.renderOrder = 720;
    this.root.add(this.far, ...this.parts.map((p) => p.mesh));
  }

  setQuality(q) {
    this.reach = q.distance;
    this.glows.setQuality(q);
    this.glows.mesh.visible = !q.flat;
  }

  update(camera) {
    ATMOS.uHorizon.value.set(DUSK);
    this.city.update(camera.position, this.reach);
  }

  dispose() { this.city.dispose(); this.far.geometry.dispose(); this.glows.dispose(); this.nets?.geometry.dispose(); this.nets?.material.dispose(); for (const p of this.parts) p.dispose(); }
}

// How awake a building is: [seed, window light, accent, share of windows that are dark]. Every stretch of the
// course has one bright landmark, and the towers beside it are quiet.
const STRETCH = 230, tempers = new Map();
let heroes = null;
const heroesOf = () => (heroes ??= new Set(Array.from({ length: Math.ceil(3400 / STRETCH) }, (_, k) => {
  const row = cityPlan().near.filter((t) => !t.off && Math.floor(t.s / STRETCH) === k);
  return ['screen', 'pagoda', 'octo', 'glass', 'drum'].map((n) => row.find((t) => t.name.startsWith(n))).find(Boolean);
})));
function temper(t) {
  if (!tempers.has(t)) {
    const r = rng(Math.round(Math.abs(t.x * 7 + t.z * 13))), seed = r(), accent = r(), quiet = r() < (t.off ? 0.7 : 0.52);
    tempers.set(t, heroesOf().has(t) ? [seed, 1.7, accent, 0] : t.name.startsWith('frame') ? [seed, 1, accent, 0.4] : quiet ? [seed, r.range(0.16, 0.34), accent, r.range(0.4, 0.6)] : [seed, r.range(0.75, 1.15), accent, r.range(0.1, 0.35)]);
  }
  return tempers.get(t);
}

// Everything that stands in the city, by kind: { matrix, near, s, off, flat, inst }.
export function stockOf(level) {
  const r = rng(31), stock = new Map();
  const add = (name, matrix, near, s, off = 0, inst = [r(), 1.1, 0.1, 0]) => {
    if (!stock.has(name)) stock.set(name, []);
    stock.get(name).push({ matrix, near, s, off, flat: new THREE.Vector3().setFromMatrixPosition(matrix).setY(20), inst });
  };
  const own = level.placements.length - cityPlan().near.length;
  level.placements.forEach((p, i) => { const name = p.name.slice(3), t = cityPlan().near[i - own]; add(name, p.matrix, true, PIECES[name] ? null : level.course.props[i][1], 0, t ? temper(t) : undefined); });
  for (const t of cityPlan().far) add(t.name, new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(_y, t.yaw), new THREE.Vector3().setScalar(t.scale)), false, t.s, t.off, temper(t));
  return stock;
}

export function createDecor(level) {
  const root = new THREE.Group(), fx = new THREE.Group(), stock = stockOf(level), built = {};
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
