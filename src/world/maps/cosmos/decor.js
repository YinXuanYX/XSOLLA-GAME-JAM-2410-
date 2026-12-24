import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { SceneryBatches } from '../../batches.js';
import { Glows, LightVolume } from '../skyline/glows.js';
import { Crew } from './crew.js';
import { Fleet } from './fleet.js';
import { VIEWPORT } from './hall.js';
import { lines } from './hull.js';
import { flood, lampsOf } from './kit.js';
import { Lite, lite } from './lite.js';
import { PIECES, build } from './pieces.js';
import { Plasma } from './plasma.js';
import { Rides } from './rides.js';
import { ROCKS, crystals, rock } from './rocks.js';
import { BOW, STERN, track } from './route.js';
import { Heavens } from './sky.js';
import { REACTOR, hullMaterial, setLamps } from './surfaces.js';

import { made } from '../../../core/made.js';

const OPEN = [5000, 6000, 0];
const nameOf = (placement) => placement.name.slice(3);
export const insideShip = ({ x, y, z }, spare = 2) => {
  if (z > BOW - 6 || z < STERN + 4) return false;
  const [w, top, low] = lines(z);
  return Math.abs(x) < w - spare && y < top - spare && y > low + spare;
};

// One kind of piece as the bigger presets draw it.
export const shapeOf = (name) => made(`space ${name}`, () => {
  let p;
  if (ROCKS[name]) {
    const meshes = [{ kind: 'cs_rock', geometry: rock(name, 15) }], far = [rock(name, 6)];
    if (ROCKS[name].veins) { const g = crystals(name); meshes.push({ kind: 'cs_crystal', geometry: g }); far.push(g); }
    p = { name, meshes, far, lod: 190, lamps: [] };
  } else {
    const full = build(name, true, true), far = build(name, true, false);
    p = { name, meshes: [{ kind: 'cs_hull', geometry: full.geometry() }], far: [far.geometry()], lod: PIECES[name].room === 'hall' ? 330 : 420, lamps: full.lamps };
  }
  for (const { geometry } of p.meshes) if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  p.sphere = p.meshes[0].geometry.boundingSphere;
  return p;
});

// Everything that stands still, as ultra, high and medium draw it. Three lots of batches: out in the open, the outside
// of the mothership and its inside. You never see much of two of them at once, so the others rest.
class Full {
  constructor(level) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    hullMaterial();
    const shapes = new Map(), lots = { open: [], shell: [], hall: [] }, lamps = [], gain = [];
    for (const placement of level.placements) {
      const name = nameOf(placement), prefab = shapeOf(name), { matrix, scale } = placement;
      shapes.set(name, prefab);
      lots[PIECES[name]?.room ?? 'open'].push({ prefab, matrix, scale, item: { sphere: prefab.sphere.clone().applyMatrix4(matrix) } });
      for (const l of prefab.lamps) { lamps.push([matrix, l]); gain.push(flood(l) ? 0 : PIECES[name]?.room === 'hall' && !l[6] ? 0.4 : 1); }
    }
    const world = lampsOf(lamps), volume = new LightVolume(world, track.at(track.length / 2)).uniforms();
    setLamps(volume);
    this.volume = volume.tLight.value;
    // In a hall the air is clean, so its lamps get next to no halo.
    const halos = world.slice();
    gain.forEach((k, i) => { if (k < 1) for (let j = 3; j < 7; j++) halos[i * 8 + j] *= j > 3 ? k : 0.55; });
    this.glows = new Glows(halos);
    this.fx.add(this.glows.mesh);
    this.lots = Object.fromEntries(Object.entries(lots).map(([room, placements]) => {
      const s = (p) => track.project(p.item.sphere.center, 0, 0, track.length), batches = new SceneryBatches({ placements, waymarks: [], track, course: { props: placements.map((p) => [null, s(p)]) } }, level.palette);
      this.root.add(batches.root);
      return [room, batches];
    }));
    this.shapes = shapes;
  }

  setQuality(q) { this.glows.setQuality(q); this.glows.mesh.material.uniforms.uReach.value = 2600; }

  // Batches take out of the scene what nobody sees. This puts all of it back without copies: its buffers travel, but
  // nothing of it is drawn.
  reveal() { for (const lot of Object.values(this.lots)) for (const { mesh } of lot.batches.values()) if (!mesh.parent) { mesh.count = 0; lot.root.add(mesh); } }

  update(camera, inside, pipeline) {
    const { position: eye } = camera, q = pipeline.quality, { open, shell, hall } = this.lots;
    let shadow = null;
    if (q.shadow) { this.shadow ??= pipeline.sun.shadow.clone(); this.shadow.camera.copy(pipeline.sun.shadow.camera); this.shadow.updateMatrices(pipeline.sun); shadow = this.shadow.getFrustum(); }
    const show = (lot, on, reach = Infinity) => { lot.root.visible = on; if (on) lot.update(camera, shadow, q, reach, 0); };
    // From inside you see out through the maw behind you, or through the stern ahead.
    show(open, !inside || eye.z > BOW - 70 || eye.z < STERN + 330);
    show(shell, !inside || eye.z > BOW - 70 || eye.z < STERN + 170);
    show(hall, inside || (eye.z > BOW - 10 && eye.z < BOW + 620) || (eye.z < STERN + 10 && eye.z > STERN - 160), inside ? Infinity : 560);
  }

  dispose() {
    for (const lot of Object.values(this.lots)) lot.dispose();
    for (const { meshes, far } of this.shapes.values()) for (const g of [...meshes.map((m) => m.geometry), ...far]) g.dispose();
    this.glows.dispose();
    this.volume.dispose();
  }
}

// How a kit is drawn: with everything the hull material can do, or painted once for phones.
const whole = (kit) => ({ geometry: kit.geometry(), material: hullMaterial() });

export class Decor {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.made = {};
    this.shown = [];
    this.heavens = new Heavens();
    this.root.add(this.heavens.dome);
    this.fx.add(this.heavens.stars);
    Object.assign(this, { crew: new Crew(), fleet: new Fleet(), rides: new Rides(level), plasma: new Plasma(level) });
    for (const part of [this.crew, this.fleet, this.rides, this.plasma]) { this.root.add(part.root); this.fx.add(part.fx); }
  }

  setQuality(q) {
    this.light = Boolean(q.light);
    this.near = q.lod < Infinity ? q.distance : 0;
    this.heavens.setQuality(q);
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
    for (const part of [this.crew, this.fleet, this.rides, this.plasma]) part.setQuality(q, this.light ? lite : whole);
    this.fresh = true;
    this.#air(false);
  }

  // The first picture after a change is drawn behind the veil. Everything on the map joins it once, seen or not, so that
  // nothing has to be sent to the graphics card in the middle of a flight.
  #reveal() {
    this.fresh = false;
    this.map.reveal?.();
    for (const root of [this.root, this.fx]) root.traverse((o) => { if (!o.visible) { o.visible = true; this.shown.push(o); } });
  }

  // In a vacuum far things do not fade, so the haze that hides where Medium stops drawing is held off. Low keeps it for
  // rings and lanterns, and what it draws of the map itself pays no heed to it.
  #air(open) { if (this.near) ATMOS.uRange.value.set(open && !this.light ? OPEN : [this.near * 0.56, this.near, 0]); }

  update(dt, time, run, camera, pipeline) {
    for (const o of this.shown.splice(0)) o.visible = false;
    this.#air(true);
    camera.updateMatrixWorld();
    REACTOR.value = 1 + 0.16 * Math.sin(time * 2.1) + 0.07 * Math.sin(time * 5.3);
    this.heavens.update(camera, pipeline);
    const { position: eye } = camera, inside = insideShip(eye), aft = eye.z < STERN + 330, window = run.s > VIEWPORT.from - 70 && run.s < VIEWPORT.to + 10;
    this.map.update(camera, inside, pipeline);
    this.crew.update(run.flight.position, inside, eye);
    this.fleet.update(time, eye, !inside || eye.z > BOW - 90 || aft || window);
    this.rides.update(dt, time, run, eye);
    this.plasma.update(time, eye, inside);
    if (this.fresh) this.#reveal();
  }

  dispose() {
    this.#air(false);
    this.heavens.dispose();
    for (const part of [...Object.values(this.made), this.crew, this.fleet, this.rides, this.plasma]) part.dispose();
  }
}
