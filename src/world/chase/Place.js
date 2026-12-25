import * as THREE from 'three';
import { SEA_Y } from '../../core/constants.js';
import { ask, forget } from '../../core/made.js';
import { MOODS, blendMood, shareAtmosphere } from '../../render/atmosphere.js';
import { setLightMaterial } from '../../render/light.js';
import { PALETTES, applyPalette } from '../../render/surfaces.js';
import { SceneryBatches } from '../batches.js';
import { COURSES } from '../courses.js';
import { Solids } from '../../core/solids.js';
import { Level, matrixOf } from '../level.js';
import { sweetOf } from '../maps/candy/decor.js';
import { shapeOf } from '../maps/cosmos/decor.js';
import { LOOKS } from '../maps/looks.js';
import { prefab } from '../prefabs.js';
import { showSigns } from '../waymarks/index.js';
import { native } from './plan.js';
import { SIGHTS } from './sights.js';

const FOG = new THREE.FogExp2(0xffffff, 0.001), LAYERS = ['scene', 'under', 'fx'];

const maps = new Map();
// A map with everything on it, for those that draw themselves from that. Putting it up takes many small steps once.
function* whole(id, bakes) {
  if (!maps.has(id)) {
    const level = new Level(COURSES[id], bakes[id], { props: false });
    yield;
    yield* level.furnishing();
    maps.set(id, level);
  }
  return maps.get(id);
}

// Moods leave out what they do not need. To blend any two, both have to say everything.
export const complete = (mood) => { const clouds = mood.clouds === 0 ? 0 : 1; return { ...mood, clouds, cloudFade: clouds && (mood.cloudFade ?? 1), cloudLift: mood.cloudLift ?? 0, fogBase: mood.fogBase ?? SEA_Y }; };

// Between which two hours of its day map `id` is at distance `s`, and how much of that has gone by.
function hourAt(id, s) {
  const { hours } = LOOKS[COURSES[id].biome], i = Math.max(0, hours.findLastIndex((h) => s >= h.s)), a = hours[i], b = hours[i + 1] ?? a;
  return { i, a, b, t: a.mood === b.mood ? 0 : Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s))) };
}
// The weather of map `id` at distance `s` along it. Most have one, some run through a day.
export function moodAt(id, s) {
  const { biome } = COURSES[id];
  if (!LOOKS[biome]?.hours) return MOODS[biome];
  const { a, b, t } = hourAt(id, s);
  return t ? blendMood(a.mood, b.mood, t) : a.mood;
}
const HOUR = 20;   // metres to the next step of a day

// What the shape of a piece looks like, for maps that keep that apart from what you bump into.
function lookOf(name, light) {
  const p = prefab(name);
  if (p.meshes.length || light) return p.meshes.length ? p : null;
  return name.startsWith('cd_') ? sweetOf(name.slice(3)) : name.startsWith('cs_') ? shapeOf(name.slice(3)) : null;
}

// One leg as you see it. It is a piece of its own map in scenes of its own, where everything is where that map has it, so
// each map can be drawn by its own code. Only the eye is moved there, see `Scene.js`.
export class Place {
  constructor(level, index) {
    const stretch = level.stretches[index], course = COURSES[stretch.map];
    Object.assign(this, { level, index, stretch, course, biome: course.biome, mood: complete(moodAt(stretch.map, (stretch.a + stretch.b) / 2)), name: `${stretch.map}:${stretch.a}-${stretch.b}`, parts: [], range: null, floor: -1e5, airAt: null, mirrorAt: null, ready: false });
    this.layers = Object.fromEntries(LAYERS.map((name) => { const scene = new THREE.Scene(); scene.fog = FOG; return [name, scene]; }));
    // From here to there: `out` is the way from its own map into the chase.
    this.out = new THREE.Matrix4().makeRotationY(stretch.turn).setPosition(...stretch.shift);
    this.back = this.out.clone().invert();
    this.track = native(stretch.map, level.bakes).track;
    // Its air where the eye is at height `y` and distance `s` of its own map, if that is not the same everywhere: a `step`
    // that changes with it and the mood then.
    if (LOOKS[course.biome]?.hours) {
      this.airAt = (y, s) => { const step = Math.round(s / HOUR); return { step, mood: () => moodAt(stretch.map, step * HOUR) }; };
      // What polished things mirror is dear to redo, so it follows the day in bigger steps.
      this.mirrorAt = (s) => { const { i, a, b, t } = hourAt(stretch.map, s), part = Math.round(t * 4); return { step: `${i}:${part}`, mood: () => complete(blendMood(a.mood, b.mood, part / 4)) }; };
    }
  }

  add(part) {
    for (const name of LAYERS) if (part[name]) this.layers[name].add(part[name]);
    this.parts.push(part);
    return part;
  }

  // Its whole map, for those that draw themselves from that: `yield*` this.
  whole() { return whole(this.stretch.map, this.level.bakes); }

  // Of what `pack` made, everything within `reach` of the leg, as a list of [kind, matrix elements] again. In small steps.
  *near({ kinds, which, at }, reach) {
    this.spots ??= Array.from({ length: Math.ceil((this.stretch.b - this.stretch.a) / 90) + 1 }, (_, i) => this.track.at(this.stretch.a + i * 90).clone());
    const out = [], { spots } = this, most = reach * reach;
    for (let i = 0, k = 0; i < which.length; i++, k += 16) {
      const x = at[k + 12], z = at[k + 14];
      for (const p of spots) if ((p.x - x) ** 2 + (p.z - z) ** 2 < most) { out.push([kinds[which[i]], at.subarray(k, k + 16)]); break; }
      if (i % 6000 === 5999) yield;
    }
    yield;
    return out;
  }

  // Builds it in small steps. The worker runs through them at once, so that here they have little left to do.
  *raise(q) {
    const { level, stretch, course, biome } = this, pieces = [], signs = [], ships = [];
    this.doing = 'solids';
    yield* level.raising(this.index);
    const solids = level.raised.get(this.index) ?? [];
    let k = 0;
    this.doing = 'pieces';
    for (const [name, from, to, x, y, z, yaw, tilt, scale, pitch, far] of level.rowsOf(stretch)) {
      const solid = far ? undefined : solids[k++], look = lookOf(name, q.light);
      if (!look) continue;
      const matrix = matrixOf(_a.set(x, y, z), yaw, tilt, scale, pitch);
      if (look.build) { ships.push([look, matrix]); continue; }
      if (!look.name) look.name = name;
      const ball = look.geometry?.boundingSphere ?? look.meshes[0].geometry.boundingSphere;
      // The range of a sign is written the wrong way round, see tools/legs.mjs.
      (from > to ? signs : pieces).push({ prefab: look, matrix, scale, item: { sphere: ball.clone().applyMatrix4(matrix) }, solid, s: (from + to) / 2 });
      yield;
    }
    if (pieces.length + signs.length) {
      const seen = { sight: course.sight ?? Infinity, hidden: () => false }, batches = new SceneryBatches({ placements: pieces, waymarks: signs, track: this.track, course: { props: pieces.map((p) => [null, p.s]) } }, PALETTES[biome], { slow: true });
      this.doing = 'batches';
      yield* batches.filling;
      this.add({ scene: batches.root, meshes: () => batches.used(this.q), update: ({ run, eye, shadow, q: now }) => { showSigns(seen, signs, run.s); batches.update(eye, shadow, now, now.lod < Infinity ? now.distance : 2600, now.trees); }, dispose: () => batches.dispose() });
    }
    for (const [look, matrix] of ships) {
      const ship = look.build();
      ship.object3D.applyMatrix4(matrix);
      this.add({ scene: ship.object3D, update: ({ dt, time }) => ship.update(dt, time) });
      yield;
    }
    this.q = q;
    if (SIGHTS[biome]) { let step = 0; for (const each of SIGHTS[biome](this, q)) { this.doing = `sight ${++step}`; yield each; } }
    this.doing = 'dress';
    for (const layer of Object.values(this.layers)) shareAtmosphere(layer);
    if (q.light) for (const mesh of this.meshes().keys()) setLightMaterial(mesh, q);
    yield;
  }

  // Every lamp on the pieces of its map: [matrix, lamp].
  lampsOfMap() {
    return this.level.rowsOf({ ...this.stretch, a: 0, b: Infinity }).flatMap(([name, , , x, y, z, yaw, tilt, scale, pitch]) => { const lamps = lookOf(name, false)?.lamps ?? []; return lamps.length ? lamps.map((lamp) => [matrixOf(_a.set(x, y, z), yaw, tilt, scale, pitch), lamp]) : []; });
  }

  // Every mesh it can ever show, and the layer it shows in.
  meshes() {
    const out = new Map();
    for (const [name, layer] of Object.entries(this.layers)) layer.traverse((o) => { if (o.isMesh) out.set(o, name); });
    for (const part of this.parts) for (const mesh of part.meshes?.() ?? []) out.set(mesh, 'scene');
    return out;
  }

  // Its palette and lamps are shared with every other place, so they go on when it comes in sight.
  wear() {
    applyPalette(PALETTES[this.biome]);
    for (const part of this.parts) part.wear?.();
  }

  update(now) { for (const part of this.parts) part.update?.(now); }

  dispose() {
    for (const part of this.parts) part.dispose?.();
    this.env?.dispose();
    this.parts.length = 0;
  }
}

const _a = new THREE.Vector3();

// Runs through all it takes to show map `id`, so that every shape and picture is made. For the worker. What only served
// to make something else stays with it: long lists take longer to send than they are worth.
export function rehearse(id, book, bakes, q) {
  const { length } = native(id, bakes).track, stretch = { map: id, a: 0, b: length, turn: 0, cos: 1, sin: 0, shift: [0, 0, 0] };
  const solids = new Solids(), rows = book.props[id], level = { stretches: [stretch], bakes, book, rowsOf: () => rows, raised: new Map(), *raising() { for (const [name] of rows) solids.add(prefab(name), _still); } };
  const place = new Place(level, 0);
  for (const step of place.raise(q)) void step;
  for (const mesh of place.meshes().keys()) ask(mesh);
  forget((name) => name === 'canyon plants');
}
const _still = new THREE.Matrix4();
