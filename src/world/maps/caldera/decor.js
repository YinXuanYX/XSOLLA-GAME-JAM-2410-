import * as THREE from 'three';
import { rng } from '../../../core/noise.js';
import { Bombs, Draft, Fountains, Sparks, SITES } from './fire.js';
import { Falls } from './falls.js';
import { Lake } from './lake.js';
import { EmberSky } from './sky.js';
import { FIRES, LAKE, LAVA, bakeTextures } from './lava.js';
import { Haze, Smoke } from './smoke.js';
import { Crater, VENT, runs } from './wall.js';

const HOLE = new THREE.Vector3(0.46, 0.66, -0.76).normalize();
const GEYSER = { slots: [1, 2, 3], length: 4.6, rest: 15 };

export class Decor {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.falls = new Falls(level.placements.flatMap(({ prefab, matrix, scale }) => (prefab.falls ?? []).map((f) => ({
      at: new THREE.Vector3(...f.at).applyMatrix4(matrix), dir: new THREE.Vector3(...f.dir).transformDirection(matrix).setY(0).normalize(),
      width: f.width * scale, thick: f.thick, speed: f.speed, lift: f.lift ?? 0,
    }))), runs());
    this.geysers = (level.course.geysers ?? []).map(([s, r, height]) => ({ s, height, spot: level.track.place(s, r, 0).clone().setY(LAKE - 1), last: -99, slot: 0 }));
    this.lake = new Lake(level, [
      ...this.falls.list.map(({ foot, width }) => ({ x: foot.x, z: foot.z, reach: 26 + width * 1.6 })),
      ...this.geysers.map(({ spot, height }) => ({ x: spot.x, z: spot.z, reach: 16 + height * 0.45 })),
    ]);
    this.sky = new EmberSky(VENT, HOLE);
    this.crater = new Crater();
    this.fountains = new Fountains();
    this.bombs = new Bombs(VENT);
    this.sparks = new Sparks();
    this.draft = new Draft(level, level.currents.filter((c) => c.speed > 80));
    this.haze = new Haze();
    this.smoke = new Smoke(this.#banks());
    this.root.add(this.lake.mesh, this.falls.mesh, this.crater.root, this.sky.mesh);
    this.fx.add(this.haze.mesh, this.bombs.mesh, this.fountains.mesh, this.smoke.mesh, this.sparks.mesh, this.draft.mesh);
    // Every column of light in the place: falls first, then the geyser slots.
    this.lights = this.falls.list.map((f) => ({ x: f.foot.x * 0.4 + f.at.x * 0.6, y0: LAKE, y1: f.at.y, z: f.foot.z * 0.4 + f.at.z * 0.6, power: 430 * f.width ** 0.7, d: 0 }));
    this.jets = GEYSER.slots.map(() => ({ x: 0, y0: LAKE, y1: 0, z: 0, power: 0, d: 0, start: -99, peak: 0 }));
    this.lights.push(...this.jets);
    this.fountains.set(0, VENT.x, VENT.y, VENT.z, 300, { spread: 0.24, size: 13 });
    this.falls.list.slice(0, SITES - 4).forEach(({ foot, width }, i) => this.fountains.set(4 + i, foot.x, LAKE, foot.z, 7 + width * 0.7, { spread: 0.62, size: 0.8 }));
  }

  // Smoke that stays put: round the top of the climb, at the feet of the falls and over the geysers.
  #banks() {
    const { level } = this, r = rng(17), out = [];
    const add = (p, spread, size) => out.push([p.x + r.range(-1, 1) * spread, p.y + r.range(-0.5, 0.5) * spread, p.z + r.range(-1, 1) * spread, size * r.range(0.75, 1.3)]);
    for (const [s, side, u, spread, size, n] of level.course.smoke ?? []) for (let i = 0; i < n; i++) add(level.track.place(s + r.range(-20, 20), side, u), spread, size);
    for (const { foot } of this.falls.list) for (let i = 0; i < 3; i++) add(_v.copy(foot).setY(LAKE + 9), 15, 21);
    return out;
  }

  setQuality(q) {
    this.lake.setQuality(q);
    this.falls.setQuality(q);
    this.sky.setQuality(q);
    this.haze.mesh.visible = this.smoke.mesh.visible = this.bombs.mesh.visible = !q.light;
    this.fountains.mesh.visible = this.sparks.mesh.visible = this.draft.mesh.visible = !q.flat;
    this.draft.mesh.geometry.instanceCount = Math.round(this.draft.count * (q.light ? 0.3 : q.particles));
    this.smoke.mesh.geometry.instanceCount = q.particles < 1 ? Math.round(this.smoke.count * 0.7) : this.smoke.count;
    this.sparks.mesh.geometry.instanceCount = Math.round(this.sparks.count * (q.light ? 0.12 : q.particles));
    if (this.light !== !!q.light) { this.light = !!q.light; this.stale = true; }
  }

  update(dt, time, run, camera, pipeline) {
    if (this.stale) {
      this.stale = false;
      this.unbake?.();
      this.unbake = bakeTextures(pipeline.renderer, this.light);
    }
    this.sky.update(dt, camera);
    this.sparks.uniforms.uVel.value.copy(run.flight.velocity);
    if (this.haze.mesh.visible) { this.haze.update(camera, pipeline); this.smoke.update(pipeline); }
    this.#erupt(time, run.s);
    this.#shine(time, camera.position);
  }

  // Geysers wait for the player, then go off just ahead.
  #erupt(time, s) {
    for (const g of this.geysers) {
      const ahead = g.s - s;
      if (ahead < 70 || ahead > 230 || time - g.last < GEYSER.rest) continue;
      const k = this.jets.findIndex((j) => time - j.start > GEYSER.length + 2.5);
      if (k < 0) return;
      const jet = this.jets[k];
      g.last = jet.start = time;
      Object.assign(jet, { x: g.spot.x, y1: LAKE + g.height * 0.7, z: g.spot.z, peak: g.height * 95 });
      this.fountains.set(GEYSER.slots[k], g.spot.x, g.spot.y, g.spot.z, g.height, { start: time, length: GEYSER.length, spread: 0.17, size: 1 + g.height * 0.022 });
    }
    for (const jet of this.jets) {
      const x = time - jet.start;
      jet.power = x < GEYSER.length + 2 ? jet.peak * Math.min(1, x * 1.6) * Math.max(0, Math.min(1, (GEYSER.length + 2 - x) / 2.5)) : 0;
    }
  }

  // Hands the nearest columns of light to the rock shaders.
  #shine(time, eye) {
    const { uFire, uFirePower } = LAVA;
    for (const l of this.lights) l.d = l.power > 0 ? (l.x - eye.x) ** 2 + (l.z - eye.z) ** 2 : Infinity;
    for (let i = 0; i < FIRES; i++) {
      let best = null;
      for (const l of this.lights) if (l.d < Infinity && (!best || l.d < best.d)) best = l;
      uFirePower.value[i] = best ? best.power * (0.92 + 0.08 * Math.sin(time * 7.3 + i * 2) * Math.sin(time * 3.1 + i)) : 0;
      if (!best) continue;
      uFire.value[i].set(best.x, best.y0, best.y1, best.z);
      best.d = Infinity;
    }
  }

  dispose() {
    for (const part of [this.lake, this.falls, this.sky, this.crater]) part.dispose();
    this.unbake?.();
    LAVA.uFirePower.value.fill(0);
  }
}

const _v = new THREE.Vector3();
