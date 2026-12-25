import * as THREE from 'three';
import { ATMOS, MOODS, blendMood } from '../../../render/atmosphere.js';
import { lerp, rng, smoothstep } from '../../../core/noise.js';
import { Vents, Wake } from './breath.js';
import { Blaze, HITS, HookBombs } from './burning.js';
import { Bombs, Draft, Fountains, SITES, Sparks } from './fire.js';
import { Falls } from './falls.js';
import { Lake } from './lake.js';
import { EmberSky } from './sky.js';
import { FIRES, LAKE, LAVA, bakeTextures, brushes } from './lava.js';
import { farRocks } from './prefabs.js';
import { coarsen } from './shapes.js';
import { Haze, Smoke } from './smoke.js';
import { Lite, litBands } from './lite.js';
import { River } from './river.js';
import { Shot } from './shot.js';
import { Crater, VENT, plainCrater, runs, spills } from './wall.js';
import { made } from '../../../core/made.js';

const HOLE = new THREE.Vector3(0.46, 0.66, -0.76).normalize();
const JETS = [1, 2, 3], SHADES = 48;
const DOT = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
const DIM = [0.105, 0.066, 0.066], OPEN = [5000, 6000, 0], RED = [0.42, 0.125, 0.070];

// All the lava that falls: off pieces, down the mountain and down the crater wall.
export const pour = (level) => new Falls(level.placements.flatMap(({ prefab, matrix, scale }) => (prefab.falls ?? []).map((f) => ({
  at: new THREE.Vector3(...f.at).applyMatrix4(matrix), dir: new THREE.Vector3(...f.dir).transformDirection(matrix).setY(0).normalize(),
  width: f.width * scale, thick: f.thick, speed: f.speed, lift: f.lift ?? 0,
}))), runs(), made('caldera spills', spills));
// The lake, hot where something pours into it.
export const basin = (level, falls) => new Lake(level, [
  ...falls.list.map(({ foot, width }) => ({ x: foot.x, z: foot.z, reach: 26 + width * 1.6 })),
  ...made('caldera spills', spills).map(({ foot, width }) => ({ x: foot.x, z: foot.z, reach: 40 + width * 2.4 })),
  ...level.pads.filter((p) => p.kind === 'vent').map(({ position: p, radius }) => ({ x: p.x, z: p.z, reach: radius * 2.7 })),
]);
// Every fall as a column of light.
export const torches = (falls) => falls.list.map((f) => ({ x: f.foot.x * 0.4 + f.at.x * 0.6, y0: LAKE, y1: f.at.y, z: f.foot.z * 0.4 + f.at.z * 0.6, power: 430 * f.width ** 0.7, d: 0 }));
// Hands the nearest columns of light to the rock shaders.
export function shine(lights, time, eye) {
  const { uFire, uFirePower } = LAVA;
  for (const l of lights) l.d = l.power > 0 ? (l.x - eye.x) ** 2 + (l.z - eye.z) ** 2 : Infinity;
  for (let i = 0; i < FIRES; i++) {
    let best = null;
    for (const l of lights) if (l.d < Infinity && (!best || l.d < best.d)) best = l;
    uFirePower.value[i] = best ? best.power * (0.92 + 0.08 * Math.sin(time * 7.3 + i * 2) * Math.sin(time * 3.1 + i)) : 0;
    if (!best) continue;
    uFire.value[i].set(best.x, best.y0, best.y1, best.z);
    best.d = Infinity;
  }
}
export const far = (level) => farRocks(level.course.distant);
// The whole place as phones draw it. `conesOf` gives the vents.
export const plainly = (level, falls, conesOf) => made('caldera lite', () => {
  const m = new THREE.Matrix4(), cones = conesOf(), vents = level.pads.filter((p) => p.kind === 'vent').map((p, i) => ({ kind: 'cinderRock', geometry: cones.geometry, matrix: cones.getMatrixAt(i, m) ?? m.clone(), s: p.s }));
  const pieces = level.placements.flatMap(({ prefab, matrix, item }) => { const s = level.track.project(item.sphere.center, 0, 0, level.track.length); return prefab.lite.map((part) => ({ ...part, matrix, s })); });
  const back = [...plainCrater().map((part) => ({ ...part, matrix: new THREE.Matrix4(), s: null })), ...far(level).map(({ prefab, matrix }) => ({ kind: 'cinderRock', geometry: coarsen(prefab.lite[0].geometry, 9), matrix, s: null }))];
  return litBands([...pieces, ...vents, ...back], torches(falls));
});

export class Decor {
  // `above` is the light over the ash.
  constructor(level, atmosphere, above) {
    this.level = level;
    this.atmosphere = atmosphere;
    this.above = above;
    this.air = MOODS.ember;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.paint = new THREE.Group();   // never drawn, only there so that the game can ready these shaders too
    this.sheets = made('caldera spills', spills);
    this.falls = pour(level);
    this.lake = basin(level, this.falls);
    this.river = new River();
    this.sky = new EmberSky(VENT, HOLE);
    this.fountains = new Fountains();
    this.bombs = new Bombs(VENT);
    this.sparks = new Sparks();
    this.vents = new Vents(level);
    this.shot = new Shot(level);
    this.hooks = new HookBombs(level);
    this.blaze = new Blaze();
    this.wake = new Wake();
    this.draft = new Draft(level, level.currents.filter((c) => c.speed > 80));
    this.haze = new Haze();
    this.smoke = new Smoke(this.#banks());
    this.root.add(this.lake.mesh, this.river.mesh, this.falls.mesh, this.vents.cones, this.vents.bubble, this.shot.dome, this.hooks.rocks, this.sky.mesh, this.sky.card);
    this.fx.add(this.haze.mesh, this.bombs.mesh, this.fountains.mesh, this.smoke.mesh, this.sparks.mesh, this.draft.mesh, this.vents.ash, this.vents.jet, this.shot.fire, this.shot.ball, this.hooks.tail, this.hooks.glow, this.blaze.mesh, this.wake.mesh);
    // Every column of light in the place: falls first, then the vents that are blowing and the fire in the shaft.
    this.lights = torches(this.falls);
    this.jets = this.vents.pads.map(({ position: p }) => ({ x: p.x, y0: LAKE, y1: LAKE + 46, z: p.z, power: 0, d: 0 }));
    this.lights.push(...this.jets, this.shot.light);
    this.held = [];
    this.blew = -99;
    this.falls.list.slice(0, 8).forEach(({ foot, width }, i) => this.fountains.set(4 + i, foot.x, LAKE, foot.z, 7 + width * 0.7, { spread: 0.62, size: 0.8 }));
  }

  // Smoke that stays put: where the course asks for it and at the feet of the falls.
  #banks() {
    const { level } = this, r = rng(17), out = [];
    const add = (p, spread, size) => out.push([p.x + r.range(-1, 1) * spread, p.y + r.range(-0.5, 0.5) * spread, p.z + r.range(-1, 1) * spread, size * r.range(0.75, 1.3)]);
    for (const [s, side, u, spread, size, n] of level.course.smoke ?? []) for (let i = 0; i < n; i++) add(level.track.place(s + r.range(-20, 20), side, u), spread, size);
    for (const { foot } of this.falls.list) for (let i = 0; i < 3; i++) add(_v.copy(foot).setY(LAKE + 9), 15, 21);
    for (const { foot } of this.sheets) for (let i = 0; i < 4; i++) add(_v.copy(foot).setY(LAKE + 16), 34, 40);
    return out;
  }

  setQuality(q) {
    for (const part of [this.lake, this.river, this.falls, this.fountains, this.sky, this.vents, this.shot, this.hooks, this.blaze]) part.setQuality(q);
    this.#rocks(Boolean(q.light));
    this.haze.mesh.visible = this.smoke.mesh.visible = this.bombs.mesh.visible = !q.light;
    this.sparks.mesh.visible = this.fountains.mesh.visible = !q.flat;
    this.draft.mesh.visible = !q.light;
    this.draft.mesh.geometry.instanceCount = Math.round(this.draft.count * q.particles);
    this.smoke.mesh.geometry.instanceCount = q.particles < 1 ? Math.round(this.smoke.count * 0.7) : this.smoke.count;
    this.sparks.mesh.geometry.instanceCount = Math.round(this.sparks.count * (q.light ? 0.12 : q.particles));
    if (this.light !== !!q.light) {
      this.light = !!q.light;
      this.#putAway();
      this.brush = { ...brushes(this.light), ...(this.light ? this.sky.brushes() : {}) };
      this.paint.add(...Object.values(this.brush).map(({ material }) => new THREE.Mesh(DOT, material)));
    }
    this.#clearAir();
    this.near = q.lod < Infinity ? q.distance : 0;
  }

  #putAway() {
    for (const { material } of Object.values(this.brush ?? {})) material.dispose();
    this.paint.clear();
    this.brush = null;
  }

  // Only the version a preset needs is ever built.
  #rocks(light) {
    const { level, vents } = this;
    if (light && !this.lite) this.root.add((this.lite = new Lite(plainly(level, this.falls, () => vents.cones))).root);
    if (!light && !this.crater) this.root.add((this.crater = new Crater(far(level))).root);
    if (this.lite) this.lite.root.visible = light;
    if (this.crater) this.crater.root.visible = !light;
    vents.cones.visible = !light;
  }

  update(dt, time, run, camera, pipeline) {
    this.#rise(run, camera.position, pipeline);
    this.#rage(time, run);
    if (this.brush) {
      this.unbake?.();
      this.unbake = bakeTextures(pipeline.renderer, this.light, this.brush);
      if (this.light) this.sky.bake(pipeline.renderer, this.brush);
      this.#putAway();
    }
    this.sky.update(dt, camera);
    this.sparks.uniforms.uVel.value.copy(run.flight.velocity);
    if (this.haze.mesh.visible) { this.haze.update(camera, pipeline); this.smoke.update(pipeline); }
    this.vents.update(time, run);
    this.shot.update(time, run);
    this.hooks.update(time, run);
    this.blaze.update(dt, run);
    this.wake.update(dt, time, run);
    this.#breathe(time, camera.position);
    this.#splash();
    const heat = Math.max(run.skim ?? 0, this.blaze.own);
    this.haze.uniforms.uSkim.value = heat;
    this.lake.uniforms.uBreath.value = run.time;
    this.#warm(heat, pipeline);
    if (this.light) this.#flash(camera.position); else shine(this.lights, time, camera.position);
  }

  // The light changes twice: hidden by the shaft on the way up, and by the ash itself on the way down.
  #rise(run, eye, pipeline) {
    const { heart, mouth, ash } = this.level.course.mountain, out = run.s > heart, k = out ? smoothstep(ash - 34, ash + 34, eye.y) : 0;
    // The ash itself is only there once you are out, or it would drift through the rock into the shaft.
    const fade = run.s > mouth - 16 ? smoothstep(ash - 72, ash - 22, eye.y) : 0;
    const key = `${Math.round(k * SHADES)} ${Math.round(fade * SHADES)}`;
    LAVA.uAbove.value = k;
    if (key === this.shade) return;
    const first = this.shade === undefined, lit = k > 0.5;
    this.shade = key;
    if (first && !out) return;
    this.air = blendMood(MOODS.ember, this.above, Math.round(k * SHADES) / SHADES);
    Object.assign(this.air, { clouds: Number(fade > 0), cloudLit: this.above.cloudLit, cloudShade: this.above.cloudShade, cloudFade: fade });
    this.atmosphere.setMood(this.air, { environment: lit !== this.lit });
    pipeline.setMood(this.air);
    this.lit = lit;
  }

  // The eruption: everything red and hot turns up as you leave the mountain, and stays that way.
  #rage(time, run) {
    const { mouth } = this.level.course.mountain, rage = LAVA.uRage.value = smoothstep(mouth - 20, mouth + 70, run.s), above = LAVA.uAbove.value;
    if (rage > 0.3 && !this.raging) this.blew = time;
    this.raging = rage > 0.3;
    const since = time - this.blew, burst = this.raging ? Math.exp(-since / 1.6) : 0;
    this.fountains.set(0, VENT.x, VENT.y, VENT.z, 220 + 260 * rage + 380 * burst, { spread: 0.24 + 0.16 * rage, size: 6 + 3 * rage });
    if (this.raging && since < 0.7) ATMOS.uClock.value[1] = Math.max(ATMOS.uClock.value[1], 0.45 * (1 - since / 0.7));
    // The crater and the mountain stay in view at every quality, so only phones fade things out early, and they fade to
    // the dim red of the lake's haze.
    const { uHorizon, uMid, uRange } = ATMOS, calm = this.light ? DIM : MOODS.ember.horizon;
    for (let i = 0; i < 3; i++) {
      uHorizon.value[i] = lerp(lerp(calm[i], this.light ? DIM[i] * [2.0, 1.15, 0.8][i] : RED[i], rage * 0.85), this.above.horizon[i], above);
      uMid.value[i] = lerp(lerp(MOODS.ember.mid[i], RED[i] * 0.55, rage * 0.7), this.above.mid[i], above);
    }
    if (!this.light && this.near) uRange.value.set(OPEN);
  }

  #clearAir() {
    ATMOS.uHorizon.value.set(MOODS.ember.horizon);
    ATMOS.uMid.value.set(MOODS.ember.mid);
    if (this.near) ATMOS.uRange.value.set([this.near * 0.56, this.near, 0]);
  }

  // A blast lights the rock round it. The three nearest vents also throw clots of lava, a few while they burn and a great
  // many as they burst.
  #breathe(time, eye) {
    const { pads, state, size, last } = this.vents;
    this.jets.forEach((jet, i) => { const x = state[i].y; jet.power = Math.max(3000 * Math.min(1, x * 9) * Math.max(0, 1 - x / 1.9), 420 + state[i].z ** 2 * 1100); });
    for (const slot of JETS) {
      let best = -1, near = 460;
      pads.forEach((p, i) => { const d = p.position.distanceTo(eye); if (d < near && !JETS.some((k) => k < slot && this.held[k] === i)) { near = d; best = i; } });
      this.held[slot] = best;
      if (best < 0) { this.fountains.sites[slot].w = this.fountains.sites[slot + 11].w = 0; continue; }
      const { x, y: since, z: swell, w: z } = state[best], calm = since > 1.6;
      this.fountains.set(slot + 11, x, LAKE + 1, z, 8 + size[best].x * 0.5, calm ? { spread: 1.0, size: 1.0 } : { start: last[best], length: 0.7, spread: 1.25, size: 1.5 });
      this.fountains.set(slot, x, LAKE, z, calm ? 15 + 14 * swell : size[best].y * 0.8, calm ? { spread: 0.22, size: 0.85 } : { start: last[best], length: 1.25, spread: 0.27, size: 1.15 });
    }
  }

  // Where a loose bomb goes in, the lake jumps.
  #splash() { this.hooks.loose.forEach(({ to, hit }, i) => this.fountains.set(SITES - HITS + i, to.x, LAKE, to.z, 46, { start: hit, length: 0.55, spread: 0.55, size: 1.9 })); }

  // Fire turns the light from below up, so the hero glows with the heat they are taking.
  #warm(heat, { scene }) {
    this.hemi ??= scene.children.find((o) => o.isHemisphereLight);
    if (!this.hemi || this.light) return;
    const { uRage: { value: rage }, uAbove: { value: above } } = LAVA, hot = heat + rage * 0.45 * (1 - above);
    this.hemi.groundColor.setRGB(...[0.46 + 1.7 * hot, 0.155 + 0.50 * hot, 0.055 + 0.10 * hot].map((v, i) => lerp(v, this.above.hemiGround[i] + heat * [1.2, 0.36, 0.07][i], above)));
    this.hemi.color.setRGB(...MOODS.ember.hemiSky.map((v, i) => lerp(lerp(v, [0.95, 0.42, 0.30][i], rage * 0.75), this.above.hemiSky[i], above)));
  }

  // Phones only get the light of the three nearest blasts. The rest is in the corners already.
  #flash(eye) {
    this.lite.update(eye);
    const near = [...this.jets, this.shot.light].filter((j) => j.power > 0).sort((a, b) => (a.x - eye.x) ** 2 + (a.z - eye.z) ** 2 - (b.x - eye.x) ** 2 - (b.z - eye.z) ** 2);
    this.lite.uniforms.uBlast.value.forEach((b, i) => { const j = near[i]; j ? b.set(j.x, j.y1, j.z, j.power * 0.5) : b.set(0, 0, 0, 0); });
  }

  dispose() {
    this.#clearAir();
    for (const part of [this.lake, this.river, this.falls, this.sky, this.crater, this.lite, this.vents, this.shot, this.hooks]) part?.dispose();
    this.unbake?.();
    this.#putAway();
    LAVA.uFirePower.value.fill(0);
    LAVA.uRage.value = LAVA.uAbove.value = 0;
  }
}

const _v = new THREE.Vector3();
