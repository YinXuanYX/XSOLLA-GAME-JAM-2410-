import * as THREE from 'three';
import { routeLayers } from '../render/pipeline.js';
import { shareAtmosphere } from '../render/atmosphere.js';
import { detailTexture } from '../render/textures.js';
import { PALETTES, applyPalette, surface } from '../render/surfaces.js';
import { prefab } from './prefabs.js';
import { dress } from './foliage.js';
import { Gates, Lanterns, Motes, windTunnel } from './markers.js';
import { Drift, Mist, StormWall, waterfall } from './scenery.js';
import { createBirds, createWhale } from './setpieces.js';

const DRAW = 1500, DRAW_ENDLESS = 950;

// Everything you see for one level. The rules live in Level and Run.
export class LevelView {
  constructor(level, { density = 1 } = {}) {
    this.level = level;
    this.root = new THREE.Group();
    this.moving = [];
    this.solids = [];
    const { biome } = level.course;
    this.palette = PALETTES[biome];
    applyPalette(this.palette);

    for (const p of level.placements) this.#solid(p, density);
    for (const [name, s, r, u, scale = 3] of level.course.vistas ?? []) this.#vista(name, s, r, u, scale);

    this.lanterns = new Lanterns(level);
    this.gates = new Gates(level, detailTexture());
    this.motes = new Motes(level);
    this.root.add(this.lanterns.group, this.gates.group, this.motes.group);
    for (const c of level.currents) this.root.add(windTunnel(level, c, detailTexture()));

    this.mist = new Mist();
    this.root.add(this.mist.mesh);
    // The endless course passes through every biome, so it carries all three kinds of weather.
    this.drifts = (level.endless ? ['dawn', 'storm', 'night'] : [biome]).map((kind) => ({ kind, drift: new Drift(kind), share: kind === biome ? 1 : 0 }));
    for (const d of this.drifts) this.root.add(d.drift.mesh);
    if (level.endless) this.root.add((this.wall = new StormWall()).mesh);

    this.#creatures();
    routeLayers(shareAtmosphere(this.root));
  }

  #solid(placement, density) {
    const { prefab: p, matrix, options } = placement;
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.matrix.copy(matrix);
    for (const { kind, geometry } of p.meshes) {
      const mesh = new THREE.Mesh(geometry, surface(kind));
      mesh.castShadow = kind !== 'glow';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    if (p.build) {
      const piece = p.build();
      group.add(piece.object3D);
      this.moving.push(piece);
    }
    let dressing = null;
    if (p.green) group.add(dressing = dress(placement, this.palette, density));
    if (options.waterfall) {
      const w = waterfall({ width: 8, height: 120 / placement.scale, seed: placement.position.x });
      const box = new THREE.Box3().setFromBufferAttribute(p.geometry.attributes.position);
      const toLine = this.level.track.at(this.level.track.project(placement.position, 0, 0, this.level.track.length)).sub(placement.position).setY(0);
      if (toLine.length() < 20) toLine.copy(this.level.track.tangent(this.level.track.project(placement.position, 0, 0, this.level.track.length)));
      const a = Math.atan2(toLine.x, toLine.z) - placement.yaw;
      const reach = rimDistance(p.geometry, a) ?? box.max.x * 0.8;
      w.position.set(Math.sin(a) * reach, -1.2, Math.cos(a) * reach);
      w.rotation.y = a;
      group.add(w);
    }
    this.root.add(group);
    group.updateMatrixWorld(true);
    if (!p.build) freeze(group);
    this.solids.push({ group, dressing, center: placement.item.sphere.center, radius: placement.item.sphere.radius });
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
    freeze(group);
  }

  #creatures() {
    const { level } = this, { track } = level;
    for (let i = 0; i < 3; i++) {
      const flock = createBirds(34);
      flock.object3D.position.copy(track.place(track.length * (0.16 + i * 0.32), i % 2 ? 90 : -80, 34));
      flock.object3D.rotation.y = i * 2.1;
      this.root.add(flock.object3D);
      this.moving.push({ update: (dt, time) => flock.update(dt, time + i * 17) });
    }
    const whale = createWhale();
    this.whale = { ...whale, plan: level.course.whale ?? { from: track.length * 0.2, to: track.length * 0.75, r: 230, u: -30 } };
    this.root.add(whale.object3D);
  }

  reset() {
    this.gates.reset();
    this.motes.reset();
  }

  // Blends to another palette, used when the endless course changes biome.
  recolour(from, to, t) {
    applyPalette(PALETTES[from], PALETTES[to], t);
    for (const d of this.drifts) d.share = (d.kind === from ? 1 - t : 0) + (d.kind === to ? t : 0);
  }

  update(dt, time, run, camera, pipeline) {
    this.lanterns.update(dt, time, run, camera);
    this.gates.update(dt, time, run);
    this.motes.update(dt, time, run);
    for (const m of this.moving) m.update(dt, time);
    const eye = camera.position, reach = this.level.endless ? DRAW_ENDLESS : DRAW, trees = this.level.endless ? 480 : 700;
    for (const s of this.solids) {
      const d = s.center.distanceTo(eye) - s.radius;
      s.group.visible = d < reach;
      if (!s.dressing) continue;
      s.dressing.visible = d < trees;
      const { grass, rocks } = s.dressing.userData;
      if (rocks) rocks.visible = d < 260;
      grass.visible = d < 200;
      grass.count = Math.round(grass.userData.full * Math.min(1, Math.max(0.10, (1.12 - d / 200) ** 1.8)));
    }
    this.mist.uniforms.tDepth.value = pipeline.linear.texture;
    this.mist.uniforms.uScreen.value.set(pipeline.w, pipeline.h);
    for (const { kind, drift, share } of this.drifts) {
      drift.mesh.visible = share > 0.02;
      drift.uniforms.uVel.value.copy(run.flight.velocity);
      drift.uniforms.uK.value.z = Drift.KINDS[kind].alpha * share;
    }
    this.wall?.update(this.level.track, run.wall, run.threat);
    if (this.whale) this.#swim(dt, time, run);
  }

  // The whale keeps pace just ahead of the player through its stretch of the course.
  #swim(dt, time, run) {
    const { whale } = this, { from, to, r, u } = whale.plan, { track } = this.level;
    const t = THREE.MathUtils.clamp((run.s - from) / (to - from), -0.25, 1.4);
    const s = THREE.MathUtils.clamp(from + 50 + (to - from + 160) * t * 0.92, 0, track.length);
    const surface = Math.sin(THREE.MathUtils.clamp(t, 0, 1) * Math.PI);
    whale.object3D.visible = Math.abs(run.s - (from + to) / 2) < (to - from) * 0.5 + 420;
    track.place(s, r, u - 44 + surface * 44 + Math.sin(time * 0.35) * 5, _p);
    whale.object3D.position.lerp(_p, this.whaleSet ? 1 - Math.exp(-dt * 1.4) : 1);
    this.whaleSet = true;
    const yaw = track.yaw(s) + Math.sin(time * 0.2) * 0.08;
    whale.object3D.rotation.set(Math.sin(time * 0.35 + 1.2) * 0.07 + (0.5 - Math.min(1, Math.max(0, t))) * 0.22, yaw, Math.sin(time * 0.23) * 0.09, 'YXZ');
    whale.update(dt, time);
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((o) => {
      if (o.isInstancedMesh && o.geometry && !o.userData.full) o.dispose();
    });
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

const _p = new THREE.Vector3();
