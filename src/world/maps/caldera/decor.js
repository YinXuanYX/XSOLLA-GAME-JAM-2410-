import * as THREE from 'three';
import { ATMOS, MOODS } from '../../../render/atmosphere.js';
import { lerp, rng } from '../../../core/noise.js';
import { OreLine, Vents, Wake } from './breath.js';
import { Bombs, Draft, Fountains, Sparks, SITES } from './fire.js';
import { Falls } from './falls.js';
import { Lake } from './lake.js';
import { EmberSky } from './sky.js';
import { FIRES, LAKE, LAVA, bakeTextures } from './lava.js';
import { SKYLIGHTS, farRocks } from './prefabs.js';
import { coarsen } from './shapes.js';
import { Haze, Shafts, Smoke } from './smoke.js';
import { Lite, litBands } from './lite.js';
import { Crater, VENT, coneRuns, plainCrater, spills } from './wall.js';
import { made } from '../../../core/made.js';

const HOLE = new THREE.Vector3(0.46, 0.66, -0.76).normalize();
const JETS = [1, 2, 3];
const DIM = [0.105, 0.066, 0.066], OPEN = [5000, 6000, 0], RED = [0.42, 0.125, 0.070];

export class Decor {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    const sheets = this.sheets = spills();
    this.falls = new Falls(level.placements.flatMap(({ prefab, matrix, scale }) => (prefab.falls ?? []).map((f) => ({
      at: new THREE.Vector3(...f.at).applyMatrix4(matrix), dir: new THREE.Vector3(...f.dir).transformDirection(matrix).setY(0).normalize(),
      width: f.width * scale, thick: f.thick, speed: f.speed, lift: f.lift ?? 0,
    }))), coneRuns(), sheets);
    this.lake = new Lake(level, [
      ...this.falls.list.map(({ foot, width }) => ({ x: foot.x, z: foot.z, reach: 26 + width * 1.6 })),
      ...sheets.map(({ foot, width }) => ({ x: foot.x, z: foot.z, reach: 40 + width * 2.4 })),
      ...level.pads.map(({ position: p, radius }) => ({ x: p.x, z: p.z, reach: radius * 2.7 })),
    ]);
    this.sky = new EmberSky(VENT, HOLE);
    this.fountains = new Fountains();
    this.bombs = new Bombs(VENT);
    this.sparks = new Sparks();
    this.vents = new Vents(level);
    this.ore = new OreLine(level);
    this.wake = new Wake();
    this.draft = new Draft(level, level.currents.filter((c) => c.speed > 80));
    this.haze = new Haze();
    this.smoke = new Smoke(this.#banks());
    const [from, to] = level.course.tube;
    this.shafts = new Shafts(SKYLIGHTS.map(({ at, turn, size }) => {
      const s = from + (to - from) * at;
      return { at: level.track.place(s, Math.cos(turn) * 34, 6 + Math.sin(turn) * 34).clone(), size };
    }), HOLE);
    this.root.add(this.lake.mesh, this.falls.mesh, this.vents.cones, this.vents.bubble, this.ore.root, this.sky.mesh, this.sky.card);
    this.fx.add(this.haze.mesh, this.shafts.mesh, this.bombs.mesh, this.fountains.mesh, this.smoke.mesh, this.sparks.mesh, this.draft.mesh, this.vents.ash, this.vents.jet, this.ore.glow, this.wake.mesh);
    // Every column of light in the place: falls first, then the vents that are blowing.
    this.lights = this.falls.list.map((f) => ({ x: f.foot.x * 0.4 + f.at.x * 0.6, y0: LAKE, y1: f.at.y, z: f.foot.z * 0.4 + f.at.z * 0.6, power: 430 * f.width ** 0.7, d: 0 }));
    this.jets = level.pads.map(({ position: p, lift }) => ({ x: p.x, y0: LAKE, y1: LAKE + 26 + lift, z: p.z, power: 0, d: 0 }));
    this.lights.push(...this.jets);
    this.held = [];
    this.turn = level.course.turn?.at ?? Infinity;
    this.falls.list.slice(0, 8).forEach(({ foot, width }, i) => this.fountains.set(4 + i, foot.x, LAKE, foot.z, 7 + width * 0.7, { spread: 0.62, size: 0.8 }));
  }

  // Smoke that stays put: round the top of the climb and at the feet of the falls.
  #banks() {
    const { level } = this, r = rng(17), out = [];
    const add = (p, spread, size) => out.push([p.x + r.range(-1, 1) * spread, p.y + r.range(-0.5, 0.5) * spread, p.z + r.range(-1, 1) * spread, size * r.range(0.75, 1.3)]);
    for (const [s, side, u, spread, size, n] of level.course.smoke ?? []) for (let i = 0; i < n; i++) add(level.track.place(s + r.range(-20, 20), side, u), spread, size);
    for (const { foot } of this.falls.list) for (let i = 0; i < 3; i++) add(_v.copy(foot).setY(LAKE + 9), 15, 21);
    for (const { foot } of this.sheets) for (let i = 0; i < 4; i++) add(_v.copy(foot).setY(LAKE + 16), 34, 40);
    return out;
  }

  setQuality(q) {
    this.lake.setQuality(q);
    this.falls.setQuality(q);
    this.fountains.setQuality(q);
    this.#rocks(Boolean(q.light));
    this.sky.setQuality(q);
    this.vents.setQuality(q);
    this.haze.mesh.visible = this.shafts.mesh.visible = this.smoke.mesh.visible = this.bombs.mesh.visible = !q.light;
    this.sparks.mesh.visible = this.fountains.mesh.visible = !q.flat;
    this.draft.mesh.visible = !q.light;
    this.draft.mesh.geometry.instanceCount = Math.round(this.draft.count * q.particles);
    this.smoke.mesh.geometry.instanceCount = q.particles < 1 ? Math.round(this.smoke.count * 0.7) : this.smoke.count;
    this.sparks.mesh.geometry.instanceCount = Math.round(this.sparks.count * (q.light ? 0.12 : q.particles));
    if (this.light !== !!q.light) { this.light = !!q.light; this.stale = true; }
    this.#clearAir();
    this.near = q.lod < Infinity ? q.distance : 0;
  }

  // Only the version a preset needs is ever built.
  #rocks(light) {
    const { level, vents } = this, far = farRocks(level.course.distant);
    if (light && !this.lite) {
      this.lite = new Lite(made('caldera lite', () => {
        const m = new THREE.Matrix4(), cones = level.pads.map((p, i) => ({ kind: 'cinderRock', geometry: vents.cones.geometry, matrix: vents.cones.getMatrixAt(i, m) ?? m.clone(), s: p.s }));
        const pieces = level.placements.flatMap(({ prefab, matrix, item }) => { const s = level.track.project(item.sphere.center, 0, 0, level.track.length); return prefab.lite.map((part) => ({ ...part, matrix, s })); });
        const back = [...plainCrater().map((geometry) => ({ kind: 'craterWall', geometry, matrix: new THREE.Matrix4(), s: null })), ...far.map(({ prefab, matrix }) => ({ kind: 'cinderRock', geometry: coarsen(prefab.lite[0].geometry, 9), matrix, s: null }))];
        return litBands([...pieces, ...cones, ...back], this.lights.slice(0, this.falls.list.length));
      }));
      this.root.add(this.lite.root);
    }
    if (!light && !this.crater) this.root.add((this.crater = new Crater(far)).root);
    if (this.lite) this.lite.root.visible = light;
    if (this.crater) this.crater.root.visible = !light;
    vents.cones.visible = !light;
  }

  update(dt, time, run, camera, pipeline) {
    this.#rage(run.time);
    this.#air();
    if (this.stale) {
      this.stale = false;
      this.unbake?.();
      this.unbake = bakeTextures(pipeline.renderer, this.light);
      if (this.light) this.sky.bake(pipeline.renderer);
    }
    this.sky.update(dt, camera);
    this.sparks.uniforms.uVel.value.copy(run.flight.velocity);
    if (this.haze.mesh.visible) { this.haze.update(camera, pipeline); this.smoke.update(pipeline); }
    this.vents.update(time, run.time);
    this.ore.update(time, run);
    this.wake.update(dt, time, run);
    this.#breathe(time, camera.position);
    this.haze.uniforms.uSkim.value = run.skim ?? 0;
    this.lake.uniforms.uBreath.value = run.time;
    this.#warm(run.skim ?? 0, pipeline);
    if (this.light) this.#flash(camera.position); else this.#shine(time, camera.position);
  }

  // The crater and the cone stay in view at every quality, so only phones fade things out early, and they
  // fade to the dim red of the lake's haze.
  #air() {
    const { value: rage } = LAVA.uRage, { uHorizon, uMid, uRange } = ATMOS, calm = this.light ? DIM : MOODS.ember.horizon;
    for (let i = 0; i < 3; i++) { uHorizon.value[i] = lerp(calm[i], this.light ? DIM[i] * [2.0, 1.15, 0.8][i] : RED[i], rage * 0.85); uMid.value[i] = lerp(MOODS.ember.mid[i], RED[i] * 0.55, rage * 0.7); }
    if (!this.light && this.near) uRange.value.set(OPEN);
  }

  // The eruption: everything red and hot turns up within a second and stays there.
  #rage(race) {
    const since = race - this.turn, rage = LAVA.uRage.value = since > 0 ? Math.min(1, since / 0.9) : 0, burst = since > 0 ? Math.exp(-since / 1.6) : 0;
    this.fountains.set(0, VENT.x, VENT.y, VENT.z, 300 + 330 * rage + 420 * burst, { spread: 0.24 + 0.16 * rage, size: 13 + 9 * rage });
    if (since > 0 && since < 0.7) ATMOS.uClock.value[1] = Math.max(ATMOS.uClock.value[1], 0.45 * (1 - since / 0.7));
  }

  #clearAir() {
    ATMOS.uHorizon.value.set(MOODS.ember.horizon);
    ATMOS.uMid.value.set(MOODS.ember.mid);
    if (this.near) ATMOS.uRange.value.set([this.near * 0.56, this.near, 0]);
  }

  // A blast lights the rock round it, and the three nearest vents also throw clots of lava.
  #breathe(time, eye) {
    const { pads, state, size } = this.vents;
    this.jets.forEach((jet, i) => { const x = state[i].y; jet.power = 3000 * Math.min(1, x * 9) * Math.max(0, 1 - x / 1.9) + state[i].z ** 2 * 900; });
    for (const slot of JETS) {
      let best = -1, near = 420;
      pads.forEach((p, i) => { const d = p.position.distanceTo(eye); if (d < near && !JETS.some((k) => k < slot && this.held[k] === i)) { near = d; best = i; } });
      this.held[slot] = best;
      if (best < 0) { this.fountains.sites[slot].w = this.fountains.sites[slot + 11].w = 0; continue; }
      const start = time - state[best].y;
      this.fountains.set(slot + 11, state[best].x, LAKE + 1, state[best].w, 8 + size[best].x * 0.5, { start, length: 0.7, spread: 1.25, size: 1.5 });
      this.fountains.set(slot, state[best].x, LAKE, state[best].w, size[best].y * 0.8, { start, length: 1.25, spread: 0.27, size: 1.15 });
    }
  }

  // Skimming turns the light from below up, so the hero glows with the heat they are taking.
  #warm(skim, { scene }) {
    this.hemi ??= scene.children.find((o) => o.isHemisphereLight);
    if (!this.hemi || this.light) return;
    const { value: rage } = LAVA.uRage, hot = skim + rage * 0.45;
    this.hemi.groundColor.setRGB(0.46 + 1.7 * hot, 0.155 + 0.50 * hot, 0.055 + 0.10 * hot);
    this.hemi.color.setRGB(...MOODS.ember.hemiSky.map((v, i) => lerp(v, [0.95, 0.42, 0.30][i], rage * 0.75)));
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

  // Phones only get the light of the three nearest blasts. The rest is in the corners already.
  #flash(eye) {
    this.lite.update(eye);
    const near = this.jets.filter((j) => j.power > 0).sort((a, b) => (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 - (b.x - eye.x) ** 2 - (b.z - eye.z) ** 2);
    this.lite.uniforms.uBlast.value.forEach((b, i) => { const j = near[i]; j ? b.set(j.x, j.y1, j.z, j.power * 0.5) : b.set(0, 0, 0, 0); });
  }

  dispose() {
    this.#clearAir();
    for (const part of [this.lake, this.falls, this.sky, this.crater, this.lite, this.vents, this.ore]) part?.dispose();
    this.unbake?.();
    LAVA.uFirePower.value.fill(0);
    LAVA.uRage.value = 0;
  }
}

const _v = new THREE.Vector3();
