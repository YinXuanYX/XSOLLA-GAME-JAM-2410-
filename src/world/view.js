import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createBlob, setLightMaterial } from '../render/light.js';
import { SceneryBatches, simplify } from './batches.js';
import { shareAtmosphere } from '../render/atmosphere.js';
import { detailTexture } from '../render/textures.js';
import { PALETTES, applyPalette, surface } from '../render/surfaces.js';
import { prefab } from './prefabs.js';
import { Gates, Motes, windTunnel } from './markers.js';
import { Lanterns } from './lanterns.js';
import { SignLights } from './bulbs.js';
import { Drift, Mist, waterfall } from './scenery.js';
import { createBirds, createWhale } from './setpieces.js';
import { LOOKS } from './maps/looks.js';
import { COURSES } from './courses.js';
import { ChaseScene } from './chase/Scene.js';
import { Ribbon } from './ribbon.js';
import { grownAt } from './waymarks/index.js';
import { Pointer } from './waymarks/pointer.js';
import './waymarks/surfaces.js';

let distantShip;
export function shipSilhouette(ship) {
  if (distantShip) return distantShip;
  const parts = ship.children.filter((m) => m.name !== 'propeller' && m.name !== 'glow').map((m) => {
    const g = simplify(m.geometry, 1.05);
    for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(key)) g.deleteAttribute(key);
    return g;
  });
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  distantShip = new THREE.Mesh(mergeGeometries(parts), material);
  return distantShip;
}

// Everything you see for one level. The rules live in Level and Run.
export class LevelView {
  constructor(level, atmosphere) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.ships = [];
    this.vistas = [];
    this.falls = [];
    const { biome } = level.course;
    this.palette = PALETTES[biome];
    applyPalette(this.palette);

    this.batches = new SceneryBatches(level, this.palette);
    this.root.add(this.batches.root);
    for (const p of level.placements) this.#extras(p);
    for (const [name, s, r, u, scale = 3] of level.course.vistas ?? []) this.#vista(name, s, r, u, scale);

    this.lanterns = new Lanterns(level);
    this.gates = new Gates(level, detailTexture());
    this.motes = new Motes(level);
    this.signs = new SignLights(level);
    this.pointer = new Pointer(level);
    this.ribbon = level.course.ribbon ? new Ribbon(level) : null;
    this.root.add(this.lanterns.group, this.gates.group, this.signs.group, this.pointer.root);
    if (this.ribbon) this.fx.add(this.ribbon.mesh);
    this.fx.add(this.signs.glow, this.lanterns.halos, this.lanterns.beam, this.gates.membrane, this.motes.group);
    this.tunnels = new Map();
    this.#blow();

    this.mist = new Mist();
    this.fx.add(this.mist.mesh);
    // A chase passes through many places, so it carries the weather of each, and rain for the squalls.
    this.drifts = (level.endless ? [...new Set(['storm', ...level.book.maps.map((id) => COURSES[id].biome)])] : [biome]).filter((kind) => Drift.KINDS[kind]).map((kind) => ({ kind, drift: new Drift(kind), share: kind === biome ? 1 : 0 }));
    for (const d of this.drifts) this.fx.add(d.drift.mesh);

    this.#creatures();
    this.decor = level.endless ? new ChaseScene(level, atmosphere) : LOOKS[biome]?.createDecor?.(level, atmosphere) ?? null;
    this.hours = LOOKS[biome]?.hours ?? null;
    if (this.decor) {
      this.root.add(this.decor.root);
      this.fx.add(this.decor.fx);
    }
    shareAtmosphere(this.root);
    shareAtmosphere(this.fx);
  }

  // Winds you can see. On a course without an end they come and go, so the light set below may have to be given to a new one.
  #blow() {
    const { level, tunnels } = this, now = new Set(level.currents.filter((c) => c.show !== 0));
    for (const [c, mesh] of tunnels) if (!now.has(c)) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); tunnels.delete(c); }
    for (const c of now) if (!tunnels.has(c)) {
      const mesh = windTunnel(level, c, detailTexture());
      if (this.light) mesh.material.defines.LIGHT = 1;
      shareAtmosphere(mesh);
      this.fx.add(mesh);
      tunnels.set(c, mesh);
    }
  }

  // What has to follow a course that grows: its winds, and where no cloud may tower up.
  #follow(pipeline) {
    const { level } = this;
    level.tend();
    if (this.laid === level.way.version) return;
    this.laid = level.way.version;
    this.#blow();
    if (this.leg !== level.leg) { this.leg = level.leg; pipeline.setCourse(level.track); }
  }

  #extras(placement) {
    const { prefab: p, matrix, options } = placement;
    if (p.build) {
      const piece = p.build();
      piece.object3D.applyMatrix4(matrix);
      this.root.add(piece.object3D);
      const far = shipSilhouette(piece.object3D).clone();
      far.applyMatrix4(matrix);
      this.root.add(far);
      this.ships.push({ ...piece, far, bounds: placement.item.sphere });
    }
    if (options.waterfall) {
      const w = waterfall({ width: 8, height: 120 / placement.scale, seed: placement.position.x });
      const box = new THREE.Box3().setFromBufferAttribute(p.geometry.attributes.position);
      const toLine = this.level.track.at(this.level.track.project(placement.position, 0, 0, this.level.track.length)).sub(placement.position).setY(0);
      if (toLine.length() < 20) toLine.copy(this.level.track.tangent(this.level.track.project(placement.position, 0, 0, this.level.track.length)));
      const a = Math.atan2(toLine.x, toLine.z) - placement.yaw;
      const reach = rimDistance(p.geometry, a) ?? box.max.x * 0.8;
      w.position.set(Math.sin(a) * reach, -1.2, Math.cos(a) * reach);
      w.rotation.y = a;
      w.applyMatrix4(matrix);
      this.fx.add(w);
      this.falls.push({ mesh: w, bounds: placement.item.sphere });
    }
  }

  #vista(name, s, r, u, scale) {
    const p = prefab(name), { track } = this.level, over = Math.max(0, s - track.length);
    const group = new THREE.Group();
    group.position.copy(track.place(Math.min(s, track.length), r, u)).addScaledVector(track.tangent(track.length), over);
    group.scale.setScalar(scale);
    group.rotation.y = s * 0.7;
    for (const { kind, geometry } of p.meshes) group.add(new THREE.Mesh(geometry, surface(kind)));
    this.root.add(group);
    group.updateMatrixWorld(true);
    const bounds = p.geometry.boundingSphere.clone().applyMatrix4(group.matrixWorld);
    this.vistas.push({ group, bounds });
    for (const mesh of group.children) mesh.userData.original = mesh.geometry;
    freeze(group);
  }

  #creatures() {
    const { level } = this, { track } = level;
    this.flocks = [];
    for (let i = 0; i < (level.course.birds ?? 3); i++) {
      const flock = createBirds(34);
      flock.object3D.position.copy(track.place(track.length * (0.16 + i * 0.32), i % 2 ? 90 : -80, 34));
      flock.object3D.rotation.y = i * 2.1;
      this.root.add(flock.object3D);
      this.flocks.push(flock);
    }
    if (level.course.whale === false) return;
    const whale = createWhale();
    this.whale = { ...whale, plan: level.course.whale ?? { from: track.length * 0.2, to: track.length * 0.75, r: 230, u: -30 } };
    this.root.add(whale.object3D);
    this.wake = new THREE.Group();
    this.wake.add(...whale.object3D.children.filter((m) => m.material.transparent));
    this.wake.matrixAutoUpdate = false;
    this.wake.matrix = whale.object3D.matrix;
    this.fx.add(this.wake);
  }

  setQuality(q) {
    this.light = Boolean(q.light);
    for (const mesh of [this.gates.membrane, this.ribbon?.mesh, ...this.tunnels.values()]) {
      if (!mesh || !!mesh.material.defines.LIGHT === !!q.light) continue;
      if (q.light) mesh.material.defines.LIGHT = 1;
      else delete mesh.material.defines.LIGHT;
      mesh.material.needsUpdate = true;
    }
    this.lanterns.setQuality(q);
    if (q.shadow === 0 && !this.blob) this.fx.add(this.blob = createBlob());
    if (this.blob) this.blob.visible = false;
    this.decor?.setQuality(q);
    this.#dress(q);
  }

  // Puts everything a preset can show into the scene at once and returns the way back.
  // Scenery comes without copies, so its buffers travel but nothing of it is drawn.
  reveal(q) {
    const back = [], show = (mesh) => { if (!mesh.visible) { mesh.visible = true; back.push(mesh); } };
    const { root } = this.batches, loose = this.batches.used(q).filter((mesh) => !mesh.parent);
    for (const mesh of loose) { mesh.count = 0; root.add(mesh); show(mesh); }
    for (const { group } of this.vistas) if (q.vistas > 0) {
      show(group);
      if (q.lod < Infinity) for (const m of group.children) m.geometry = simplify(m.userData.original, 1.8);
    }
    for (const { mesh } of this.falls) if (!q.flat) show(mesh);
    for (const { bulbs, glow } of this.signs.items) { show(bulbs); show(glow); }
    if (this.ribbon) show(this.ribbon.mesh);
    if (this.whale && !q.flat) { show(this.whale.object3D); if (!q.light) show(this.wake); }
    this.decor?.unveil?.(show);
    for (const ship of this.ships) { show(ship.object3D); if (q.lod < Infinity) show(ship.far); }
    return () => {
      for (const mesh of back) mesh.visible = false;
      for (const mesh of loose) mesh.removeFromParent();
    };
  }

  // Gives every surface the material of a preset.
  #dress(q) {
    const swap = (mesh) => setLightMaterial(mesh, q);
    this.root.traverse(swap);
    for (const batch of this.batches.batches.values()) swap(batch.mesh);
    for (const mesh of this.batches.grass) swap(mesh);
  }

  reset() {
    this.gates.reset();
    this.motes.reset();
    this.pointer.reset();
    this.decor?.reset?.();
  }

  update(dt, time, run, camera, pipeline) {
    const q = pipeline.quality, eye = camera.position;
    if (this.blob && !q.shadow) {
      const p = run.flight.position;
      this.blob.visible = run.flight.grounded;
      if (this.blob.visible) this.blob.position.copy(p).y -= 0.95;
    }
    if (this.level.endless) this.#follow(pipeline);
    const reach = this.level.endless ? q.endless : q.distance;
    const trees = this.level.endless ? Math.min(q.trees, q.endless * 0.51) : q.trees;
    this.lanterns.update(dt, time, run, camera, q);
    this.gates.update(dt, time, run, camera, q);
    this.motes.update(dt, time, run);
    this.signs.update(dt, time, run, camera, q);
    this.pointer.update(dt, run, camera, q, this.guiding);
    this.ribbon?.update(dt, run, this.guiding);
    const sun = pipeline.sun;
    if (q.shadow) {
      this.shadow ??= sun.shadow.clone();
      this.shadow.camera.copy(sun.shadow.camera);
      this.shadow.updateMatrices(sun);
    }
    const shadow = q.shadow ? this.shadow.getFrustum() : null;
    this.#signposts(run);
    this.batches.update(camera, shadow, q, reach, trees);
    for (const [c, mesh] of this.tunnels) { mesh.frustumCulled = q.light; mesh.visible = !this.level.hidden(c.from, run.s); }
    for (const { mesh, bounds } of this.falls) mesh.visible = !q.flat && bounds.distanceToPoint(eye) < reach;
    for (const { group, bounds } of this.vistas) {
      group.visible = q.vistas > 0 && bounds.distanceToPoint(eye) < q.vistas;
      if (!group.visible) continue;
      for (const m of group.children) m.geometry = q.lod < Infinity ? simplify(m.userData.original, 1.8) : m.userData.original;
    }
    for (const ship of this.ships) {
      const d = ship.bounds.distanceToPoint(eye);
      ship.far.visible = d < reach && d > q.lod;
      ship.object3D.visible = d < reach && !ship.far.visible;
      ship.far.castShadow = q.shadow > 1024 && !!shadow && shadow.intersectsSphere(ship.bounds);
      if (ship.object3D.visible) ship.update(dt, time);
      for (const m of ship.object3D.children) {
        m.castShadow = m.name !== 'glow' && !!shadow && shadow.intersectsSphere(ship.bounds);
      }
    }
    this.flocks.forEach((flock, i) => {
      flock.object3D.visible = !q.light && flock.object3D.position.distanceTo(eye) < q.vistas;
      if (flock.object3D.visible) flock.update(dt, time + i * 17);
    });
    if (this.whale) {
      const [body] = this.whale.object3D.children;
      body.userData.original ??= body.geometry;
      body.geometry = q.light ? simplify(body.userData.original, 1.3) : body.userData.original;
      body.castShadow = q.shadow > 1024;
    }
    this.mist.mesh.geometry.instanceCount = Math.round(90 * q.particles);
    this.mist.mesh.visible = !q.light && this.level.course.mist !== false;
    if (this.level.endless) {
      // Its white puffs would be blots on the dark of a squall or of the storm, so there are none on that side.
      const { level } = this, { clamp } = THREE.MathUtils, ahead = camera.getWorldDirection(_p).dot(level.track.tangent(run.s, _q));
      this.mist.uniforms.uAmount.value = MISTY.has(level.biomeAt(run.s)) ? clamp((level.seamFrom(run.s) - 230) / 150, 0, 1) * clamp(ahead * 2, 0, 1) * clamp((0.85 - run.threat) * 4, 0, 1) : 0;
    }
    this.mist.uniforms.tDepth.value = pipeline.linear?.texture;
    this.mist.uniforms.uScreen.value.set(pipeline.w, pipeline.h);
    if (this.level.endless) {
      const here = this.level.biomeAt(run.s), wet = Math.max(Math.abs(this.level.squallAt(run.s)), run.threat * 0.8);
      for (const d of this.drifts) d.share = d.kind === 'storm' ? Math.max(wet, Number(here === 'storm')) : d.kind === here ? 1 - wet : 0;
    }
    for (const { kind, drift, share } of this.drifts) {
      drift.mesh.geometry.instanceCount = Math.round(Drift.KINDS[kind].count * (q.light ? 0.07 : q.particles));
      drift.mesh.visible = !q.flat && share > 0.02;
      drift.uniforms.uVel.value.copy(run.flight.velocity);
      drift.uniforms.uK.value.z = Drift.KINDS[kind].alpha * share;
    }
    this.decor?.update(dt, time, run, camera, pipeline);
    if (this.whale) {
      if (q.flat) this.whale.object3D.visible = false;
      else this.#swim(dt, time, run);
      if (q.light) this.wake.visible = false;
    }
  }

  // A sign that is not shown is not there to bump into either.
  #signposts(run) {
    for (const w of this.level.waymarks) {
      const { part } = w, grown = grownAt(this.level, w, run.s);
      if (grown === part.grown) continue;
      part.grown = grown;
      w.item.off = part.off = !grown;
      const { elements } = grown < 1 ? w.matrix.clone().scale(_p.setScalar(grown)) : w.matrix;
      for (const drawn of [...part.items, part.light]) if (drawn) drawn.data = elements;
    }
  }

  // The whale keeps pace just ahead of the player through its stretch of the course.
  #swim(dt, time, run) {
    const { whale } = this, { from, to, r, u } = whale.plan, { track } = this.level;
    const t = THREE.MathUtils.clamp((run.s - from) / (to - from), -0.25, 1.4);
    const s = THREE.MathUtils.clamp(from + 50 + (to - from + 160) * t * 0.92, 0, track.length);
    const surface = Math.sin(THREE.MathUtils.clamp(t, 0, 1) * Math.PI);
    this.wake.visible = whale.object3D.visible = Math.abs(run.s - (from + to) / 2) < (to - from) * 0.5 + 420;
    track.place(s, r, u - 44 + surface * 44 + Math.sin(time * 0.35) * 5, _p);
    whale.object3D.position.lerp(_p, this.whaleSet ? 1 - Math.exp(-dt * 1.4) : 1);
    this.whaleSet = true;
    const yaw = track.yaw(s) + Math.sin(time * 0.2) * 0.08;
    whale.object3D.rotation.set(Math.sin(time * 0.35 + 1.2) * 0.07 + (0.5 - Math.min(1, Math.max(0, t))) * 0.22, yaw, Math.sin(time * 0.23) * 0.09, 'YXZ');
    whale.update(dt, time);
  }

  dispose() {
    // Light materials are shared by every course, so they come off before anything is thrown away.
    this.#dress({ light: false });
    this.root.removeFromParent();
    this.fx.removeFromParent();
    this.batches.dispose();
    this.decor?.dispose();
    const { frames, full, simple } = this.lanterns;
    (frames.geometry === full ? simple : full).dispose();
    for (const { frame, rotor } of this.gates.shapes) { frame.dispose(); rotor.dispose(); }
    this.whale?.object3D.children[0].userData.original?.dispose();
    // Only these subtrees own geometry. Prefab and foliage buffers live across courses.
    for (const node of [this.fx, this.gates.group, this.lanterns.group, ...(this.whale ? [this.whale.object3D] : []), ...this.flocks.map((f) => f.object3D)]) {
      node.traverse((o) => {
        o.geometry?.dispose();
        if (o.isInstancedMesh) o.dispose();
        if (o.material && ![surface('gold', true), surface('gilt', true)].includes(o.material)) o.material.dispose();
        o.customDepthMaterial?.dispose();
      });
    }
    this.signs.dispose();
    this.whale?.dispose();
  }
}

// Scenery never moves, so its matrices are settled once.
function freeze(root) {
  root.traverse((o) => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; });
}

// How far the top rim reaches in one direction, so water starts exactly at the lip.
function rimDistance(geometry, angle) {
  const p = geometry.attributes.position, dx = Math.sin(angle), dz = Math.cos(angle);
  let best = null;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < -3 || y > 1) continue;
    const along = x * dx + z * dz, off = Math.abs(x * dz - z * dx);
    if (along > 0 && off < 3.5 && (best === null || along > best)) best = along;
  }
  return best;
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3();
const MISTY = new Set(['dawn', 'storm', 'night']);
