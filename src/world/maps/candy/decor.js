import * as THREE from 'three';
import { SceneryBatches } from '../../batches.js';
import { Glows } from '../skyline/glows.js';
import { King } from './king.js';
import { Life } from './life.js';
import { Lite } from './lite.js';
import { PIECES, build } from './pieces.js';
import { Rides } from './rides.js';
import { track } from './route.js';
import { Sky } from './sky.js';
import { candy } from './surfaces.js';

// How finely the far copy of a piece is cut, and from how far away it is drawn, for each metre of the piece's size.
const FAR = 0.42, AWAY = { least: 150, per: 3.2 };

// Everything that stands still, as Ultra, High and Medium draw it: one draw for each kind of piece in view.
class Full {
  constructor(level) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    candy('candy', true);
    const made = new Map(), lamps = [], at = new THREE.Vector3();
    const visual = (name) => {
      if (!made.has(name)) {
        const near = build(name, { q: 1 }), geometry = near.geometry();
        made.set(name, { name, meshes: [{ kind: 'candy', geometry }], far: [build(name, { q: FAR }).geometry()], lod: Math.max(AWAY.least, geometry.boundingSphere.radius * AWAY.per), lamps: near.lamps });
      }
      return made.get(name);
    };
    const placements = level.placements.filter(({ name }) => PIECES[name.slice(3)]).map(({ name, matrix, scale }) => {
      const prefab = visual(name.slice(3));
      for (const [x, y, z, size, ...look] of prefab.lamps) lamps.push(...at.set(x, y, z).applyMatrix4(matrix).toArray(), size * scale, ...look);
      return { prefab, matrix, scale, item: { sphere: prefab.meshes[0].geometry.boundingSphere.clone().applyMatrix4(matrix) } };
    });
    this.glows = new Glows(Float32Array.from(lamps));
    this.fx.add(this.glows.mesh);
    this.batches = new SceneryBatches({ placements, waymarks: [], track, course: { props: placements.map((p) => [null, track.project(p.item.sphere.center, 0, 0, track.length)]) } }, level.palette);
    this.root.add(this.batches.root);
    this.made = made;
  }

  setQuality(q) { this.glows.setQuality(q); }

  // Batches take out of the scene what nobody sees. This puts all of it back without copies: its buffers travel, but
  // nothing of it is drawn.
  reveal() { for (const { mesh } of this.batches.batches.values()) if (!mesh.parent) { mesh.count = 0; this.batches.root.add(mesh); } }

  update(camera, pipeline) {
    const q = pipeline.quality;
    let shadow = null;
    if (q.shadow) { this.shadow ??= pipeline.sun.shadow.clone(); this.shadow.camera.copy(pipeline.sun.shadow.camera); this.shadow.updateMatrices(pipeline.sun); shadow = this.shadow.getFrustum(); }
    // Where the preset's wall of haze stands nothing behind it can be seen.
    this.batches.update(camera, shadow, q, q.lod < Infinity ? q.distance : Infinity, 0);
  }

  dispose() {
    this.batches.dispose();
    for (const { meshes, far } of this.made.values()) for (const g of [...meshes.map((m) => m.geometry), ...far]) g.dispose();
    this.glows.dispose();
  }
}

export class Decor {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.made = {};
    this.shown = [];
    // Each has root, fx, setQuality(q), update(dt, time, run, camera, pipeline) and dispose().
    this.parts = [new Sky(level), new King(level), new Rides(level), new Life(level)];
    for (const part of this.parts) { this.root.add(part.root); this.fx.add(part.fx); }
  }

  setQuality(q) {
    this.light = Boolean(q.light);
    // Each kind of map is built the first time it is needed, so a phone never pays for the big one.
    const kind = this.light ? 'phone' : 'full', next = this.made[kind] ??= this.light ? new Lite(this.level) : new Full(this.level);
    if (this.map !== next) {
      this.map?.root.removeFromParent();
      this.map?.fx.removeFromParent();
      this.map = next;
      this.root.add(next.root);
      this.fx.add(next.fx);
    }
    next.setQuality(q);
    for (const part of this.parts) part.setQuality(q);
    this.fresh = true;
  }

  // The first picture after a change is drawn behind the veil. Everything on the map joins it once, seen or not, so that
  // nothing has to be sent to the graphics card in the middle of a flight.
  #reveal() {
    this.fresh = false;
    this.map.reveal?.();
    for (const root of [this.root, this.fx]) root.traverse((o) => { if (!o.visible) { o.visible = true; this.shown.push(o); } });
  }

  update(dt, time, run, camera, pipeline) {
    for (const o of this.shown.splice(0)) o.visible = false;
    camera.updateMatrixWorld();
    this.map.update(camera, pipeline);
    for (const part of this.parts) part.update(dt, time, run, camera, pipeline);
    if (this.fresh) this.#reveal();
  }

  dispose() { for (const part of [...Object.values(this.made), ...this.parts]) part.dispose(); }
}
