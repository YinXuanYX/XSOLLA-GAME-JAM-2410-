import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SceneryBatches } from '../../batches.js';
import { Glows } from '../skyline/glows.js';
import { King } from './king.js';
import { Life } from './life.js';
import { Lite } from './lite.js';
import { DISTANT, PIECES, build } from './pieces.js';
import { Rides } from './rides.js';
import { track } from './route.js';
import { Sky } from './sky.js';
import { candy } from './surfaces.js';
import { made } from '../../../core/made.js';

const DOT = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3));

// How finely the far copy of a piece is cut, and from how far away it is drawn, for each metre of the piece's size.
const FAR = 0.42, AWAY = { least: 150, per: 3.2 };

// One kind of piece as the bigger presets draw it.
export function sweetOf(name) {
  const { geometry, far, lamps } = made(`candy ${name}`, () => { const near = build(name, { q: 1 }); return { geometry: near.geometry(), far: build(name, { q: FAR }).geometry(), lamps: near.lamps }; });
  return { name, meshes: [{ kind: 'candy', geometry }], far: [far], lod: Math.max(AWAY.least, geometry.boundingSphere.radius * AWAY.per), lamps };
}

// Everything that stands still, as Ultra, High and Medium draw it: group far scenery together once all its pieces show their distant copies.
class Full {
  constructor(level) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    candy('candy', true);
    const kinds = new Map(), lamps = [], at = new THREE.Vector3();
    const visual = (name) => {
      if (!kinds.has(name)) kinds.set(name, sweetOf(name));
      return kinds.get(name);
    };
    const placements = level.placements.filter(({ name }) => PIECES[name.slice(3)]).map(({ name, matrix, scale }) => {
      const prefab = visual(name.slice(3));
      for (const [x, y, z, size, ...look] of prefab.lamps) lamps.push(...at.set(x, y, z).applyMatrix4(matrix).toArray(), size * scale, ...look);
      return { prefab, matrix, scale, item: { sphere: prefab.meshes[0].geometry.boundingSphere.clone().applyMatrix4(matrix) } };
    });
    this.glows = new Glows(Float32Array.from(lamps));
    this.fx.add(this.glows.mesh);
    // The court, springs and castle are visible together from the village. Draw each
    // in one call, using the same distant geometry as the individual pieces up close.
    this.stretches = [...DISTANT, undefined].map((section, i) => {
      const group = placements.filter(({ prefab }) => DISTANT.find((s) => s.PIECES[prefab.name]) === section);
      const props = group.map((p) => [null, track.project(p.item.sphere.center, 0, 0, track.length)]);
      const batches = new SceneryBatches({ placements: group, waymarks: [], track, course: { props } }, level.palette);
      this.root.add(batches.root);
      if (!section) return { batches };
      const distant = new THREE.Mesh(made(`candy distant ${i}`, () => mergeGeometries(group.map(({ prefab, matrix }) => prefab.far[0].clone().applyMatrix4(matrix)))), candy());
      this.root.add(distant);
      return { group, batches, distant };
    });
    this.kinds = kinds;
  }

  setQuality(q) { this.glows.setQuality(q); }

  // Batches take out of the scene what nobody sees. This puts all of it back without copies: its buffers travel, but
  // nothing of it is drawn.
  reveal() {
    for (const { batches, distant } of this.stretches) {
      if (distant && !distant.visible) distant.geometry.setDrawRange(0, 0);
      for (const { mesh } of batches.batches.values()) {
        if (!mesh.parent || distant?.visible) mesh.count = 0;
        if (!mesh.parent) batches.root.add(mesh);
      }
    }
  }

  update(camera, pipeline) {
    const q = pipeline.quality;
    let shadow = null;
    if (q.shadow) { this.shadow ??= pipeline.sun.shadow.clone(); this.shadow.camera.copy(pipeline.sun.shadow.camera); this.shadow.updateMatrices(pipeline.sun); shadow = this.shadow.getFrustum(); }
    const reach = q.lod < Infinity ? q.distance : Infinity;
    for (const { group, batches, distant } of this.stretches) {
      // Stay with individual pieces anywhere close enough to cast a shadow or show a near copy.
      if (distant) distant.visible = reach === Infinity && group.every(({ item, prefab }) =>
        item.sphere.distanceToPoint(camera.position) > Math.max(450, prefab.lod * (q.detail ? 1.6 : 1)));
      batches.root.visible = !distant?.visible;
      if (distant?.visible) distant.geometry.setDrawRange(0, Infinity);
      else batches.update(camera, shadow, q, reach, 0);
    }
  }

  dispose() {
    for (const { batches, distant } of this.stretches) { batches.dispose(); distant?.geometry.dispose(); }
    for (const { meshes, far } of this.kinds.values()) for (const g of [...meshes.map((m) => m.geometry), ...far]) g.dispose();
    this.glows.dispose();
  }
}

export class Decor {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.paint = new THREE.Group();   // never drawn, only there so that the game can ready the sky's shaders too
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
    this.paint.clear();
    this.paint.add(...(this.parts[0].brushes ?? []).map((brush) => new THREE.Mesh(DOT, brush)));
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
