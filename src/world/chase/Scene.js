import * as THREE from 'three';
import { ATMOS, blendMood } from '../../render/atmosphere.js';
import { target } from '../../render/pass.js';
import { clamp, smoothstep } from '../../core/noise.js';
import { ahead } from '../ahead.js';
import { COURSES } from '../courses.js';
import { PLAYER_UNIFORM } from '../foliage.js';
import { LiteStorm } from './lite.js';
import { Place, complete, moodAt } from './Place.js';
import { BRUSHES } from './sights.js';
import { SQUALL } from './plan.js';
import { Storm } from './storm.js';

const v3 = (...n) => Float32Array.from(n);

// What it is like in the middle of a squall, whatever lies on either side.
const DARK = {
  sunDir: v3(0.2, 0.9, -0.3), sun: v3(0.55, 0.62, 0.95), sunPower: 0.9, zenith: v3(0.012, 0.015, 0.030), mid: v3(0.030, 0.036, 0.062), horizon: v3(0.062, 0.070, 0.110),
  glow: v3(0.30, 0.36, 0.70), glowPower: 0.25, hemiSky: v3(0.36, 0.42, 0.70), hemiGround: v3(0.24, 0.24, 0.38), hemiPower: 0.95, fogDensity: 0.0042, fogFalloff: 0.0008,
  cloudLit: v3(0.20, 0.22, 0.32), cloudShade: v3(0.030, 0.034, 0.060), cloudCover: 0.6, stars: 0, aurora: 0, cirrus: 0, moon: 0, overcast: 1,
  exposure: 1.18, saturation: 1.05, contrast: 1.10, shadowTint: v3(0.93, 0.97, 1.12), lightTint: v3(1, 1, 1.02), rays: 0,
};
// The light goes as the storm comes near.
const gloom = (m) => ({ ...m, sunPower: m.sunPower * 0.42, hemiPower: m.hemiPower * 0.72, zenith: m.zenith.map((v) => v * 0.45), mid: m.mid.map((v) => v * 0.50), horizon: m.horizon.map((v) => v * 0.55), glowPower: m.glowPower * 0.5, cloudLit: m.cloudLit.map((v) => v * 0.55), saturation: m.saturation * 0.92, rays: m.rays * 0.4 });
// The weather of a place as it is out here, where the place has been turned and moved.
const outside = (mood, { cos, sin, shift }) => { const [x, y, z] = mood.sunDir; return { ...mood, sunDir: v3(x * cos + z * sin, y, z * cos - x * sin), cloudLift: mood.cloudLift + shift[1], fogBase: mood.fogBase + shift[1] }; };
const moodOf = (stretch, s = (stretch.a + stretch.b) / 2) => outside(complete(moodAt(stretch.map, s)), stretch);

// A phone builds one shader after the other and stands still meanwhile. It does that for the first two places before you
// start, and for the others in the squalls, which carry you whatever you do.
const PHONE = globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches;

// Where things go onto the graphics card before anybody sees them: a scene as light as any other, in a picture of a few dots.
// There is one for all chases, because what it has built stays.
class Dock {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xffffff, 0.001);
    const sun = new THREE.DirectionalLight();
    sun.castShadow = true;
    sun.shadow.mapSize.set(16, 16);
    this.scene.add(sun, new THREE.HemisphereLight());
    this.target = target(8, 8, { depthBuffer: true });
    this.eye = new THREE.PerspectiveCamera();
    this.known = new WeakMap();
    this.shelf = new Map();
    this.last = Promise.resolve();
  }

  // The brushes for `what`, built once and kept, so they are ready whenever that is painted again. Resolves when they are.
  keep(what, make) {
    if (!this.shelf.has(what)) {
      const materials = make(), one = async () => { for (const m of materials) { this.dab(m); await this.settled(); } };
      this.shelf.set(what, { materials, done: PHONE ? (this.last = this.last.then(one)) : this.brushes(materials) });
    }
    return this.shelf.get(what).done;
  }

  // Something with the same shape and paint that draws nothing.
  #stand(mesh) {
    const stand = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, mesh.material, 0) : mesh.isPoints ? new THREE.Points(mesh.geometry, mesh.material) : new THREE.Mesh(mesh.geometry, mesh.material);
    if (mesh.isInstancedMesh) { stand.instanceMatrix = mesh.instanceMatrix; stand.instanceColor = mesh.instanceColor; stand.count = 0; }
    Object.assign(stand, { frustumCulled: false, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, customDepthMaterial: mesh.customDepthMaterial });
    return stand;
  }

  // Builds shaders without waiting for them. Resolves when they are done.
  compile(meshes, environment = null) {
    const { renderer, scene, eye, known } = this, was = renderer.getRenderTarget(), fresh = meshes.filter((m) => {
      const { material } = m, key = `${m.isInstancedMesh}${Boolean(m.instanceColor)}`, ways = renderer.properties.get(material).programs && known.get(material);
      return ways ? !ways.has(key) && ways.add(key) : known.set(material, new Set([key]));
    });
    if (!fresh.length) return null;
    scene.environment = environment;
    renderer.setRenderTarget(this.target);
    const sets = fresh.map((m) => renderer.compile(this.#stand(m), eye, scene));
    renderer.setRenderTarget(was);
    return this.#done(sets);
  }

  // Shaders are built by the graphics driver. This looks in on it now and then. What has been thrown away meanwhile is done.
  // The slowest take many seconds on an old laptop. Using one too soon would stop the page until it is there.
  #done(sets) {
    const { properties } = this.renderer, until = performance.now() + 60000;
    return new Promise((resolve) => {
      const look = () => (performance.now() > until || sets.every((set) => [...set].every((m) => properties.get(m).currentProgram?.isReady() ?? true)) ? resolve() : setTimeout(look, 12));
      look();
    });
  }
  // The same for paint that covers a picture.
  brushes(materials) {
    const { renderer, eye } = this, was = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    const sets = materials.map((m) => renderer.compile(new THREE.Mesh(DOT, m), eye));
    renderer.setRenderTarget(was);
    return this.#done(sets);
  }

  // Sends a mesh, all its pictures included.
  send(mesh, environment = null) {
    const { renderer, scene, eye } = this, was = renderer.getRenderTarget(), stand = this.#stand(mesh), { drawRange } = mesh.geometry, { count } = drawRange, { shadowMap } = renderer, due = shadowMap.needsUpdate;
    scene.environment = environment;
    scene.add(stand);
    if (!mesh.isInstancedMesh) drawRange.count = 0;
    shadowMap.needsUpdate = shadowMap.enabled;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, eye);
    renderer.setRenderTarget(was);
    shadowMap.needsUpdate = due;
    drawRange.count = count;
    stand.removeFromParent();
  }

  // Uses a material once, on next to nothing. Some drivers only finish a shader when it is first used.
  dab(material) {
    const { renderer, eye } = this, was = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(Object.assign(new THREE.Mesh(DOT, material), { frustumCulled: false }), eye);
    renderer.setRenderTarget(was);
  }

  // Resolves when the graphics card has worked through all it was given. Asking it for anything sooner would stop the page.
  settled() {
    const gl = this.renderer.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), until = performance.now() + 4000;
    gl.flush();
    return new Promise((resolve) => {
      const look = () => { if (performance.now() < until && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) return setTimeout(look, 8); gl.deleteSync(sync); resolve(); };
      setTimeout(look, 8);
    });
  }

}
let dock = null;
const dockOf = (renderer) => (dock ??= new Dock(renderer));
const brushesOf = (map, q) => [`${COURSES[map].biome} ${q.light} ${q.detail}`, () => BRUSHES[COURSES[map].biome]?.(q) ?? []], stormOf = (q) => [`storm ${q.light}`, () => (q.light ? LiteStorm : Storm).brushes()];

// Starts on all that takes long before `stretch` can be shown first: its shapes, which the worker makes, and at the same
// time the shaders. Resolves when the chase can be opened. A phone must be `covered` for shaders, or the cover would stick.
export function foresee(renderer, q, stretch, covered = null) {
  const dock = dockOf(renderer), brew = () => { for (const [what, make] of [stormOf(q), brushesOf(stretch.map, q)]) dock.keep(what, make); };
  if (PHONE) covered?.then(brew); else brew();
  return ahead(stretch.map, q, true);
}

// Nothing at all, with corners packed the way the maps for phones pack theirs: a driver may finish a shader for each way.
const DOT = new THREE.BufferGeometry();
for (const [name, array, size] of [['position', new Float32Array(9), 3], ['normal', new Int8Array(12), 4], ['uv', new Float32Array(6), 2], ['color', new Uint8Array(12), 4]]) DOT.setAttribute(name, new THREE.BufferAttribute(array, size, array.BYTES_PER_ELEMENT === 1));
const FRAME = 'frame';
const labelOf = (mesh) => `${mesh.material.userData.kind ?? mesh.material.type} ${mesh.geometry.attributes.position?.count ?? 0}`;

// All there is to see in a chase: the places, the squalls between them and the storm behind. A place is drawn in its own
// map, by an eye that stands there as you stand here.
export class ChaseScene {
  constructor(level, atmosphere) {
    Object.assign(this, { level, atmosphere, renderer: atmosphere.renderer, root: new THREE.Group(), fx: new THREE.Group(), places: new Map(), storm: new Storm(), leg: -1, here: null, job: null, waiting: false, held: 0, usual: 1, slow: [] });
    this.eye = new THREE.PerspectiveCamera();
    this.eye.matrixAutoUpdate = this.eye.matrixWorldAutoUpdate = false;
    this.sun = atmosphere.sun.clone();
    this.sun.target = new THREE.Object3D();
    this.hemi = atmosphere.hemi.clone();
    this.dock = dockOf(this.renderer);
    // What the parts of a map ask of a run and of the picture, as things are where that map is.
    this.run = { s: 0, time: 0, state: 'ready', whirl: null, strain: () => -1, flight: { position: new THREE.Vector3(), velocity: new THREE.Vector3() } };
    this.pipeline = null;
  }

  setQuality(q) {
    if (this.q && this.q.light === q.light) { this.q = q; return; }
    this.q = q;
    for (const i of [...this.places.keys()]) this.#close(i);
    this.job = this.here = null;
    // Low has a storm of its own.
    this.lite?.dispose();
    this.lite = q.light ? new LiteStorm(this.storm) : null;
    if (this.lite) this.fx.add(this.lite.root);
    const at = Math.max(0, this.leg);
    this.leg = -1;
    // The place you start in. Those after it are built on the way.
    this.job = this.#build(at);
    for (let step = this.job.next(); !step.done && step.value !== FRAME; step = this.job.next()) void step;
  }

  // Everything it takes for the first picture, while it is still covered. The graphics card gets it bit by bit, because a
  // phone gives up on one that is asked for all of it at once. One that is quickly done with a bite gets a bigger one.
  async prepare() {
    // Nobody else goes on with it meanwhile.
    this.waiting = true;
    for (let bite = 1, left = 1; this.job;) {
      const { job } = this, { done, value } = job.next();
      if (this.job !== job) break;
      if (done) this.job = null; else if (value?.then) await value; else if (value === FRAME && --left < 1) {
        const start = performance.now();
        await this.dock.settled();
        left = bite = performance.now() - start < 14 ? Math.min(64, bite * 2) : Math.max(1, bite >> 1);
      }
    }
    this.waiting = false;
  }

  // Gets place `i` ready out of turn. For looking at it.
  async reach(i) {
    if (this.places.get(i)?.ready) return;
    await this.prepare();
    if (this.places.get(i)?.ready) return;
    this.job = this.#build(i);
    await this.prepare();
  }

  // One place, from nothing until it can be shown. Yields a promise when it has to wait, and FRAME when a frame has had
  // enough.
  *#build(i) {
    const place = new Place(this.level, i), { dock, renderer, lite, q } = this, { map } = place.stretch, covered = this.leg < 0;
    this.places.set(i, place);
    // Shaders are built while the worker is busy.
    const storm = dock.keep(...stormOf(q)), brushes = dock.keep(...brushesOf(map, q));
    yield ahead(map, q, true);
    if (PHONE && covered) dock.keep(...brushesOf(this.level.stretches[i + 1].map, q));
    yield* place.raise(this.q);
    yield FRAME;
    place.doing = 'mirror';
    this.#mirror(place, place.stretch.a);
    const env = place.env?.texture ?? null;
    yield FRAME;
    yield Promise.all([storm, brushes, PHONE && covered ? dock.last : null]);
    if (lite && !lite.maps) for (const step of lite.paint(renderer)) { if (step) yield dock.brushes(step); yield FRAME; }
    // It paints its skies and the like in its own weather, not in that of where you are now.
    place.doing = 'paint';
    for (const part of place.parts) if (part.paint) for (let paint = part.paint(renderer), step; !(step = this.atmosphere.under(place.mood, () => paint.next())).done;) { if (step.value) { yield dock.brushes(step.value); yield dock.settled(); } yield FRAME; }
    yield dock.settled();
    const meshes = [...place.meshes().keys()], waits = [];
    for (const mesh of meshes) { place.doing = `compile ${labelOf(mesh)}`; const wait = dock.compile([mesh], env); if (wait) { waits.push(wait); yield dock.settled(); yield FRAME; } }
    yield Promise.all(waits);
    for (const mesh of meshes) { place.doing = `send ${labelOf(mesh)}`; dock.send(mesh, env); yield FRAME; }
    place.ready = true;
  }

  // Goes on with the place that comes next, for a little while: until `budget` milliseconds are gone or the graphics card
  // has got `parts` things to do.
  #work(budget, parts) {
    if (!this.job || this.waiting) return;
    const { job } = this, start = performance.now();
    for (;;) {
      const t = performance.now(), { done, value } = job.next(), took = performance.now() - t;
      if (took > 6) this.slow.push(`${Math.round(took)} ms ${[...this.places.values()].at(-1)?.stretch.map} ${[...this.places.values()].at(-1)?.doing}`);
      if (done) { this.job = null; return; }
      if (value?.then) { this.waiting = true; value.then(() => {}, () => {}).finally(() => { if (this.job === job) this.waiting = false; }); return; }
      if ((value === FRAME && --parts < 1) || performance.now() - start > budget) return;
    }
  }

  // What polished things mirror in a place, for somebody `s` metres along its map. Says whether that is another picture now.
  #mirror(place, s) {
    const now = place.mirrorAt?.(s);
    if (place.env !== undefined && now?.step === place.mirrored) return false;
    place.env?.dispose();
    place.env = this.atmosphere.environmentOf(now?.mood() ?? place.mood);
    place.mirrored = now?.step;
    return true;
  }

  #hang({ layers: { scene, under, fx }, env }) { scene.environment = under.environment = fx.environment = this.atmosphere.scene.environment = env?.texture ?? null; }

  #close(i) { this.places.get(i)?.dispose(); this.places.delete(i); }

  // Lets go of a place that is still being built when nobody is on the way to it any more.
  #drop(leg) {
    const [i, last] = [...this.places].at(-1) ?? [];
    if (this.job && !last?.ready && (i < leg || i > leg + 2)) { this.job = null; this.waiting = false; this.#close(i); }
  }

  #enter(leg) {
    const { places, sun, hemi, atmosphere } = this;
    this.#drop(leg);
    if (!places.get(leg)?.ready) {
      // It is needed now, finished or not.
      if (!this.job || !places.has(leg)) { for (const [i, p] of [...places]) if (!p.ready) this.#close(i); this.job = this.#build(leg); }
      for (const step of this.job) void step;
      this.job = null;
      this.waiting = false;
    }
    this.leg = leg;
    const here = this.here = places.get(leg), { scene, under, fx } = here.layers;
    scene.add(sun, sun.target, hemi, atmosphere.sky);
    for (const layer of [under, fx]) if (!layer.children.includes(sun)) layer.children.push(sun, hemi);
    this.#hang(here);
    here.wear();
  }

  // Whether you have to wait in the mist, because this device is not done with the place behind it. Nothing moves meanwhile,
  // the storm neither. A slow device takes you ten metres further with every picture, so it has to stop you in time.
  hold(run) {
    const { level, places } = this, leg = level.legAt(run.s), next = leg + 1, wait = run.state === 'running' && next < level.stretches.length && !places.get(next)?.ready && run.s > level.stretches[leg].to - 14;
    if (!wait) this.held = 0;
    else if (!this.held) this.held = performance.now();
    return wait && performance.now() - this.held < 12000;
  }

  // The sky at distance `s`: that of the place, that of the squall, or something between.
  sky(s, threat) {
    const { level, here } = this, leg = level.legAt(s), stretch = level.stretches[leg], deep = Math.abs(level.squallAt(s));
    const inside = smoothstep(0.45, 1, deep) * 0.7, near = smoothstep(0.35, 1, threat), air = here?.stretch === stretch ? here.airAt?.(this.eye.position.y, s - stretch.at + stretch.a) : null;
    return { key: `${leg}:${Math.round(inside * 40)}:${Math.round(near * 16)}:${air?.step ?? ''}`, biome: COURSES[stretch.map].biome, mood: () => {
      const own = air ? outside(complete(air.mood()), stretch) : moodOf(stretch);
      let mood = near > 0.01 ? blendMood(own, gloom(own), near * 0.75) : own;
      if (inside > 0) mood = blendMood(mood, { ...complete(DARK), clouds: 1, cloudFade: own.cloudFade, cloudLift: own.cloudLift, fogBase: own.fogBase }, inside);
      return { ...mood, clouds: mood.cloudFade > 0.01 ? 1 : 0 };
    } };
  }

  update(dt, time, run, camera, pipeline) {
    const { level, places, dock, storm, eye, sun, hemi, atmosphere } = this, { s } = run, leg = level.legAt(s), { stretches } = level;
    if (leg !== this.leg) this.#enter(leg);
    const { here } = this, { from, to } = stretches[leg], deep = Math.abs(level.squallAt(s)), { back } = here;
    // The next place, and the one after it while you still have plenty of time. The first one stays for whoever starts over.
    if (!this.job && s - from > SQUALL.half + 30) {
      for (const i of [...places.keys()]) if (i && (i < leg || i > leg + 2)) this.#close(i);
      const next = [leg + 1, leg + 2].find((i) => i < stretches.length && !places.has(i));
      if (next) this.job = this.#build(next);
    }
    if (PHONE && deep > 0.15) dock.keep(...brushesOf(stretches[level.squallAt(s) < 0 ? leg + 2 : leg + 1].map, this.q));
    // One thing a frame, more only where frames are long by nature: as much as a slow frame allows would make the next one
    // slower still. More too when time runs short, and nothing in a squall while all is well.
    this.usual = Math.min(dt, this.usual * 1.001);
    const late = leg + 1 < stretches.length && !places.get(leg + 1)?.ready, rush = this.held ? 12 : late && to - s < 600 ? 3 : 1;
    if (deep === 0 || late) this.#work(clamp(this.usual * 240, 3, 7) * rush, clamp(Math.floor(this.usual * 90), 1, 3) * rush);

    camera.updateMatrixWorld();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    eye.matrix.multiplyMatrices(back, camera.matrixWorld);
    eye.matrixWorld.copy(eye.matrix);
    eye.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, here.out);
    eye.matrix.decompose(eye.position, eye.quaternion, eye.scale);
    Object.assign(eye, { near: camera.near, far: camera.far, fov: camera.fov, aspect: camera.aspect });
    atmosphere.skyUniforms.uInvViewProj.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).invert();
    atmosphere.skyUniforms.uEye.value.copy(eye.position);

    const own = this.run, { flight } = own;
    own.s = s - here.stretch.at + here.stretch.a;
    if (!this.lite && this.#mirror(here, own.s)) this.#hang(here);
    own.time = run.time;
    own.state = run.state;
    // The swing you hold, as the lantern it is on its own map.
    own.whirl = run.whirl?.own ?? null;
    own.strain = () => run.strain();
    flight.position.copy(run.flight.position).applyMatrix4(back);
    flight.velocity.copy(run.flight.velocity).transformDirection(back).multiplyScalar(run.flight.velocity.length());
    this.#light(flight.position);

    if (!this.pipeline) this.pipeline = Object.create(pipeline, { sun: { value: sun }, scene: { value: null, writable: true } });
    this.pipeline.scene = here.layers.scene;
    let shadow = null;
    if (pipeline.quality.shadow) { this.shadow ??= sun.shadow.clone(); this.shadow.camera.copy(sun.shadow.camera); this.shadow.updateMatrices(sun); shadow = this.shadow.getFrustum(); }
    if (here.range) ATMOS.uRange.value.set(here.range); else { const { lod, distance } = pipeline.quality, limit = lod === Infinity ? 6000 : distance; ATMOS.uRange.value.set([limit * 0.56, limit, 0]); }
    here.update({ dt, time, run: own, eye, pipeline: this.pipeline, shadow, q: pipeline.quality });
    // Glows are laid over the clouds, so they wait until you are out of them.
    here.layers.fx.visible = deep < 0.12;

    // The squall ahead stands there from afar. The one you came through stays until you are well away from it.
    const next = !leg || s - from > 420 ? leg + 1 : leg, seam = next === leg ? from : to;
    storm.lead(dt, level.track, stretches[next] ? seam : null, seam - s, camera.position, () => [moodOf(stretches[next - 1], stretches[next - 1].b), moodOf(stretches[next], stretches[next].a), stretches[next].way]);
    storm.crackle(dt, s - (storm.seam ?? Infinity));
    storm.uniforms.uFloor.value = here.floor + here.stretch.shift[1];
    this.bolt = storm.update(dt, level.track, run.wall, clamp(run.threat, 0, 1), run.flight.position, s);
    this.off = s - (storm.seam ?? Infinity);
    this.lite?.update(level.track, this.off, pipeline);
    this.camera = camera;
    pipeline.elsewhere = this;
  }

  // The sun over there. It stands where that map has it, as bright as it is here.
  #light(you) {
    const { sun, hemi, atmosphere, eye } = this, { sun: ours, hemi: sky, shadowRadius } = atmosphere, { mapSize } = ours.shadow;
    sun.color.copy(ours.color);
    sun.intensity = ours.intensity;
    hemi.color.copy(sky.color);
    hemi.groundColor.copy(sky.groundColor);
    hemi.intensity = sky.intensity;
    if (sun.shadow.mapSize.x !== mapSize.x) { sun.shadow.mapSize.copy(mapSize); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    if (sun.shadow.camera.right !== shadowRadius) { sun.shadow.camera.copy(ours.shadow.camera); sun.shadow.camera.updateProjectionMatrix(); }
    if (mapSize.x) this.#there(() => atmosphere.aimShadow(sun, ATMOS.uSunDir.value, _f.copy(eye.position).addScaledVector(eye.getWorldDirection(_d).setY(0).normalize(), shadowRadius * 0.62).setY(you.y - 8)));
  }

  // The weather is the same over there, but the sun stands where that map has it, and so do the haze and you.
  #there(work) {
    const sun = ATMOS.uSunDir.value, fog = ATMOS.uFogParams.value, you = PLAYER_UNIFORM.value, { cos, sin, shift } = this.here.stretch, [x, y, z] = sun, base = fog[2], held = you.slice(), { position: p } = this.run.flight;
    sun[0] = x * cos - z * sin;
    sun[2] = x * sin + z * cos;
    fog[2] = base - shift[1];
    you.set([p.x, p.y, p.z]);
    work();
    sun[0] = x;
    sun[2] = z;
    fog[2] = base;
    you.set(held);
  }

  // Called by the pipeline for the layers of the place you are in.
  draw(renderer, names) {
    const { here, eye, lite, camera, storm } = this;
    // On the way to the middle of a squall there is soon nothing left of the old place, unless you look back.
    const gone = this.off < 0 && this.off > (lite ? -84 : -100) && camera.getWorldDirection(_d).dot(storm.uniforms.uAlong.value) > 0.3;
    if (here && !gone) this.#there(() => { for (const name of names) if (here.layers[name].visible) renderer.render(here.layers[name], eye); });
    if (here && lite && names.includes('fx')) renderer.render(lite.front, camera);
  }

  // A bolt out of the front of the storm.
  strike(lightning, eye) {
    const { uAt, uWay } = this.storm.uniforms, side = (Math.random() - 0.5) * 900;
    _f.copy(uAt.value).addScaledVector(uWay.value, 40).add({ x: -uWay.value.z * side, y: 0, z: uWay.value.x * side });
    lightning.strike(eye, Math.atan2(_f.x - eye.x, eye.z - _f.z), Math.max(160, Math.hypot(_f.x - eye.x, _f.z - eye.z)));
  }

  reset() { this.storm.on = false; this.storm.uniforms.uShow.value = 0; }

  dispose() {
    this.atmosphere.scene.add(this.atmosphere.sky);
    this.job = null;
    for (const i of [...this.places.keys()]) this.#close(i);
    if (this.pipeline) Object.getPrototypeOf(this.pipeline).elsewhere = null;
    this.sun.shadow.map?.dispose();
    this.lite?.dispose();
    this.storm.dispose();
  }
}

const _f = new THREE.Vector3(), _d = new THREE.Vector3();
