import * as THREE from 'three';
import { CAMERA, FLIGHT, SEA_Y, COLORS } from './core/constants.js';
import { clamp, damp, smoothstep } from './core/noise.js';
import { FixedClock } from './core/clock.js';
import { ATMOS, Atmosphere, MOODS, blendMood, shareAtmosphere } from './render/atmosphere.js';
import { setLightMaterial } from './render/light.js';
import { Pipeline } from './render/pipeline.js';
import { casters } from './render/pass.js';
import { AutoQuality, softwareRenderer, startingPreset } from './render/auto.js';
import { resolveQuality, tierName } from './render/quality.js';
import { COURSES } from './world/courses.js';
import { Level } from './world/level.js';
import { ahead, opened, shared } from './world/ahead.js';
import { LevelView, shipSilhouette } from './world/view.js';
import { LOOKS } from './world/maps/looks.js';
import { PLAYER_UNIFORM, dress } from './world/foliage.js';
import { prefab } from './world/prefabs.js';
import { signShapes } from './world/signs.js';
import { PALETTES, surface, surfaceUniforms } from './render/surfaces.js';
import { Lightning, waterfall } from './world/scenery.js';
import { chaseOf } from './world/chase/index.js';
import { follow, newSeed, seedOf } from './world/chase/plan.js';
import { foresee } from './world/chase/Scene.js';
import { createAirship } from './world/setpieces.js';
import { sideColor } from './world/markers.js';
import baked from './world/bakes.js';
import { Run } from './game/run.js';
import { Pilot, eyeFor } from './game/pilot.js';
import { aimSlow, assist, turningToward } from './game/assist.js';
import { compileBinds, mouseCode, normaliseBinds } from './game/binds.js';
import { LOOK_SPEED_X, LOOK_SPEED_Y } from './game/pad.js';
import { ChaseCamera, Director, fovFor } from './game/camera.js';
import { Effects } from './game/effects.js';
import { Ghost, Recorder, medalFor, nextMedal, slotOf } from './game/save.js';
import { Guide, review } from './game/pace.js';
import { Room } from './game/room.js';
import { Wardrobe } from './game/wardrobe.js';
import { Avatar } from './actors/Avatar.js';
import { NOBODY, bodyOf } from './actors/bodies.js';
import { createBodyMaterial } from './actors/materials.js';
import { sew } from './actors/tailor.js';
import { Trails, strength } from './actors/Trails.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { RaceMode } from './race/RaceMode.js';
import { Racer } from './race/Racer.js';
import { account, courses, friends, handheld, pad, profile, save, take, uncover, ui } from './start.js';

const params = new URLSearchParams(location.search);
const GOLD = new THREE.Color(COLORS.GOLD), WHITE = new THREE.Color(1, 0.96, 0.88), EMBER = new THREE.Color(1, 0.38, 0.07), ICING = new THREE.Color(1, 0.42, 0.66);
const TOUCH_GAIN = 0.0075;
const BUZZ = { hook: 10, sync: 18, burst: 30, crash: 45, rapid: 20, vault: 30, pad: 35, slap: 90 };

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
renderer.debug.checkShaderErrors = import.meta.env.DEV;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').append(renderer.domElement);
const gl = renderer.getContext(), debug = gl.getExtension('WEBGL_debug_renderer_info');
const gpu = gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
const remembered = save.settings.autoGPU === gpu ? save.settings.autoPreset : null;
save.settings.autoPreset = startingPreset(gpu, 15, remembered, handheld);

// The menus are up already, so whatever takes long leaves them time to answer in between.
const breathe = () => new Promise((done) => setTimeout(done));
await shared(['detail', 'slopes', ...(resolveQuality(save.settings).light ? [] : ['clouds'])]);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.3, 6000);
const atmosphere = new Atmosphere(scene, renderer);
const pipeline = new Pipeline(renderer, scene, camera);
const chase = new ChaseCamera(camera);
const director = new Director(camera);
const effects = new Effects();
const trails = new Trails();
await breathe();
const avatar = new Avatar({ trail: trails.own });
await breathe();
const ghostAvatar = new Avatar({ ghost: true });
const audio = new AudioEngine();
const recorder = new Recorder();
const lightning = new Lightning();
scene.add(effects.root, avatar.object3D, avatar.scarf.mesh);
pipeline.fx.add(effects.fx, lightning.mesh, trails.mesh, avatar.vapour.mesh, ghostAvatar.object3D, ...ghostAvatar.worldObjects);
shareAtmosphere(scene);
shareAtmosphere(pipeline.fx);
avatar.object3D.traverse((o) => { if (o.isSkinnedMesh && !o.customDepthMaterial) o.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); });

const state = { mode: 'menu', up: false, picked: null, falls: [], level: null, view: null, run: null, pilot: null, ghost: null, time: 0, clock: new FixedClock(), slow: 1, burst: 0, veiled: false, hint: null, biome: null, thunder: 6, frozen: false, lockedAt: 0, lookedAt: 0 };
const keys = new Set();
const mouse = { burst: false, item: false };
let binds = normaliseBinds(save.settings.binds), bindMap = compileBinds(binds);
const calm = { time: 0, goal: null };
const drawn = new THREE.Vector3(), ghostP = new THREE.Vector3(), ghostV = new THREE.Vector3(), _v = new THREE.Vector3();
const input = { yaw: 0, pitch: 0, moveX: 0, moveZ: 0, left: false, right: false, burst: false, item: false, eye: new THREE.Vector3(), aim: new THREE.Vector3() };

for (const { id, medals } of courses) COURSES[id].medals = medals;

// Resolves once there is a world behind the menus.
let arrive;
const world = new Promise((done) => { arrive = done; });

let presentation = 0;
const begin = take({
  onStart: (id) => play(id),
  onRestart: () => restart(),
  onResume: () => resume(),
  onMenu: () => menu(),
  onHover: (id) => { audio.uiMove(); if (state.mode === 'menu' && Number.isFinite(id)) queuePreview(id); },
  onSelect: () => { audio.unlock(); audio.uiSelect(); },
  onLook: (dx, dy) => {
    if (state.mode !== 'playing' || state.pilot) return;
    calm.time = 0;
    state.lookedAt = state.time;
    chase.look(dx, dy, TOUCH_GAIN * save.settings.touchSensitivity);
  },
  onPress: (action) => press(action),
  onRace: (action, data) => race.act(action, data),
  // The dressing room opens as soon as there is a world to come back to. What somebody may put on is made before that.
  onProfile: async (action, data) => {
    if (action === 'fit') return fit(data);
    // A delayed spin must not turn the camera back after a different choice, drag or exit.
    const request = ++presentation;
    if (!state.up) await world;
    if (action === 'show' && dressed) {
      const pending = dressed;
      await pending;
      if (request !== presentation || pending !== dressed) return;
    }
    wardrobe[action](data);
  },
  onSound: (name, data) => { audio.unlock(); audio[name](data); },
  // The player goes on with another device.
  onDevice: (device) => {
    keys.clear();
    dropInput();
    state.letGo = device !== 'mouse' && Boolean(document.pointerLockElement);
    if (state.letGo) document.exitPointerLock();
  },
  // What a controller needs to know: whether its sticks fly or go through a menu.
  onPad: (mode) => {
    mode.flying = state.mode === 'playing' && !state.overlay;
    mode.finishing = state.mode === 'finishing';
    mode.solo = !race.active;
    mode.race = race.active;
    mode.watching = ui.root.classList.contains('is-watching');
    mode.paused = state.mode === 'paused' || state.overlay;
  },
  onUnplug: () => { if (state.mode === 'playing' && !state.overlay && !state.pilot && !race.active) pause(); },
  onEmote: (index) => { if (race.active && !state.overlay) race.act('emote', { index }); },
  onWatch: (step) => { if (race.active && !state.overlay) race.act('watch', { step }); },
});
const stand = new Room();
scene.add(stand.root);
const wardrobe = new Wardrobe({
  state, avatar, trail: trails.own, effects, camera, drawn, atmosphere, pipeline, stage: stand, suit: suitUp, box: () => ui.box, calm: matchMedia('(prefers-reduced-motion: reduce)'),
  outside() {
    const { shadow, radius } = pipeline.quality;
    atmosphere.setShadowQuality(shadow, radius);
    pipeline.setCourse(state.level.track);
    setBiome(state.biome);
  },
});
// Settings change here, in another tab or on another device.
save.listen((what) => { if (what === 'settings') applySettings(); });
profile.listen(() => { if (state.mode === 'menu') suitUp(); });

const PRESS = { burst: () => { mouse.burst = true; }, item: () => { mouse.item = true; }, restart, gate: () => state.run.reset(), pause };
function press(action) {
  if (race.active) {
    // A race never stops and never starts over, so Restart takes you to the last gate.
    if (action === 'restart') action = 'gate';
    if ((state.overlay && action !== 'pause') || (action === 'gate' && !race.flying)) return;
  }
  if (state.mode === 'playing' || (state.mode === 'finishing' && action === 'restart')) PRESS[action]?.();
}

const fps = document.createElement('div');
fps.className = 'fps';
ui.root.append(fps);
let elapsed = 0, frames = 0;

function applySettings() {
  const s = save.settings;
  Object.assign(chase.settings, { sensitivity: s.sensitivity, invertY: s.invertY, fov: s.fov, shake: s.shake, steady: s.steady });
  audio.setVolumes(s);
  const adaptive = s.quality === 'auto' && !params.has('fixed');
  if (s.frameLimit !== state.limit) {
    state.limit = s.frameLimit;
    state.deadline = 0;
    state.auto?.reset();
  }
  if (adaptive !== state.adaptive) state.auto?.reset();
  state.adaptive = adaptive;
  const scale = adaptive ? state.auto?.probe?.scale ?? state.auto?.scale ?? 1 : 1;
  const q = resolveQuality(state.heldPreset ? { ...s, autoPreset: state.heldPreset } : s);
  if (!pipeline.w || scale !== pipeline.dynamic || Object.keys(q).some((key) => q[key] !== pipeline.quality[key])) {
    pipeline.dynamic = scale;
    if (q.light !== atmosphere.light) atmosphere.setLight(q);
    avatar.setQuality(q);
    ghostAvatar.setQuality(q);
    audio.setBudget(q.light ? (q.flat ? 2 : 1) : 0);
    for (const node of [avatar.body, avatar.scarf.mesh, effects.root]) node.traverse((mesh) => setLightMaterial(mesh, q));
    stand.setQuality(q);
    state.view?.setQuality(q);
    pipeline.setQuality(q);
    atmosphere.setShadowQuality(q.shadow, q.radius);
    surfaceUniforms.uBlades.value = q.blades;
    surfaceUniforms.uDetail.value = avatar.bodyMaterial.userData.uniforms.uDetail.value = q.detail;
    effects.particles = q.particles;
    trails.setQuality(q);
    const limit = q.lod === Infinity ? 6000 : q.distance;
    ATMOS.uRange.value.set([limit * 0.56, limit, 0]);
  }
  if (s.orientation !== state.orientation) {
    state.orientation = s.orientation;
    if (document.fullscreenElement) turnScreen();
  }
  fps.hidden = !s.fps;
  binds = normaliseBinds(s.binds);
  bindMap = compileBinds(binds);
  ui.settings.load(s);
}

function setBiome(name) {
  state.biome = name;
  atmosphere.setMood(MOODS[name]);
  pipeline.setMood(MOODS[name]);
}

// A race map flown alone keeps the race rules, so its rides and pads work.
const alone = (level) => (level.course.race ? new Racer(level, { solo: true }) : new Run(level));

const levels = new Map();
// Fetch pictures while the worker builds the scenery. Only ask for the selected preset.
const requested = new Set();
function preload(id, quality) {
  LOOKS[COURSES[id].biome]?.preload?.(quality, (href, as) => {
    if (requested.has(href)) return;
    requested.add(href);
    const link = document.createElement('link');
    Object.assign(link, { rel: 'preload', as, crossOrigin: 'anonymous', href });
    link.onerror = () => { requested.delete(href); link.remove(); };
    document.head.append(link);
  });
}

// Every chase is another one. It is drawn when somebody first asks for it, so that its first place can be made ahead.
// `?seed=` brings one back and `?maps=` keeps it to a few maps.
let nextChase = null;
function drawChase() {
  const only = params.get('maps')?.split(',').map(Number) ?? null;
  // `?legs=12:1856-3000,1:300-1160` flies exactly those stretches over and over, for whoever works on them.
  const own = import.meta.env.DEV && params.get('legs')?.split(',').map((text) => { const [map, a, b] = text.split(/[:-]/).map(Number); return { map, a, b, pace: 1, way: { kind: 'whirl', turn: 0.5, lift: 0, spin: 1, seed: 0.5 } }; });
  return chaseOf(seedOf(params.get('seed') ?? '') ?? newSeed(), baked, { only, source: own ? follow(own, baked) : null });
}

// Resolves once map `id` can be loaded without holding up the page, in the quality it will open with. `covered` resolves
// when nobody can see the picture any more.
function ready(id, covered = null) {
  const quality = resolveQuality(save.settings);
  if (COURSES[id].endless) { nextChase ??= drawChase(); return foresee(renderer, quality, nextChase.stretches[0], covered); }
  preload(id, quality);
  return ahead(id, quality);
}

function load(id) {
  if (state.level?.course.id === id) return;
  state.view?.dispose();
  state.view = null;
  state.auto?.reset();
  // A higher preset that is due starts here, before anything of the new map is built.
  state.heldPreset = null;
  if (state.adaptive && state.auto) applySettings();
  if (!COURSES[id].endless && !levels.has(id)) levels.set(id, new Level(COURSES[id], baked[id]));
  const level = COURSES[id].endless ? nextChase ?? drawChase() : levels.get(id);
  nextChase = null;
  setBiome(level.course.biome);
  const view = new LevelView(level, atmosphere);
  view.setQuality(pipeline.quality);
  opened(id, pipeline.quality);
  scene.add(view.root);
  pipeline.fx.add(view.fx);
  pipeline.setCourse(level.track);
  Object.assign(state, { level, view, run: alone(level) });
  lightning.life = 0;
  lightning.update(0);
  state.driftKey = null;
  pipeline.tick = 0;
}

// What compileAsync of Three does, except that a material may be thrown away while this waits. Leaving a match while its map
// loads does that, and Three then asks for the program the material no longer has, throws, and never comes to an end.
function built(object, camera, target = null) {
  let left = [...renderer.compile(object, camera, target)];
  const ready = (material) => renderer.properties.get(material).currentProgram?.isReady() ?? true;
  return new Promise((done) => {
    const look = () => { left = left.filter((material) => !ready(material)); if (left.length) setTimeout(look, 10); else done(); };
    // Without the extension it cannot be asked, so give the programs a moment.
    if (renderer.extensions.get('KHR_parallel_shader_compile') === null) setTimeout(look, 10); else look();
  });
}

// Programs depend on where they draw, so compile against the game's own target.
function compile() {
  renderer.setRenderTarget(pipeline.a);
  pipeline.fx.environment = scene.environment;
  // Scenery joins the scene when it comes into view, which is too late to build its shaders.
  const loose = new THREE.Group();
  if (state.view) loose.children.push(...[...state.view.batches.batches.values()].map((b) => b.mesh), ...state.view.batches.grass);
  return Promise.all([built(scene, camera), built(loose, camera, scene), pipeline.fx.parent ? null : built(pipeline.fx, camera),
    // What a map paints its own textures with, before it can show anything.
    state.view?.decor?.paint ? built(state.view.decor.paint, camera) : null,
    // Shadows know the lights of the scene, but no fog.
    renderer.shadowMap.enabled ? built(casters([scene, loose]), camera, Object.create(scene, { fog: { value: null } })) : null, pipeline.compile(built)]);
}

// Phones build shaders one after the other and cannot say when one is done, so asking for it stops the page. This waits
// until the graphics card has worked through all it was given, and the page goes on meanwhile.
function caughtUp() {
  const gl = renderer.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return new Promise((done) => {
    const look = () => { if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) return setTimeout(look, 16); gl.deleteSync(sync); done(); };
    look();
  });
}

// A worker makes somebody's body and the graphics card its shader, so nothing stands still when it is put on. `soon` goes
// before the others. On Low one shader serves every outfit, and rivals are drawn together there, see Crowd.
const trials = new Map();
async function fit(look, { soon = false, rival = false } = {}) {
  const { light } = pipeline.quality;
  await Promise.all([sew(look, soon), light && rival && sew({ ...look, crest: 'none' }, soon)]);
  if (light) return;
  // Paints and crests share programs. Hovering again or receiving another lobby update can reuse the same compile.
  const { kinds } = bodyOf(look).userData, key = [renderer.shadowMap.enabled, !!scene.environment, ...kinds].join();
  if (!trials.has(key)) {
    const mesh = new THREE.SkinnedMesh(NOBODY, createBodyMaterial()), before = renderer.getRenderTarget();
    mesh.material.userData.suit(kinds);
    renderer.setRenderTarget(pipeline.a);
    try {
      trials.set(key, { mesh, ready: built(mesh, camera, scene).then(caughtUp) });
    } finally {
      renderer.setRenderTarget(before);
    }
  }
  return trials.get(key).ready;
}

// Readies everything the map will show while it is still covered: first the shaders, with the world standing
// still because drawing with one that is not ready blocks the page, then one frame that sends every mesh and
// picture to the graphics card.
function settle() {
  const { view } = state;
  if (view.preparing?.quality === pipeline.quality) return view.preparing.done;
  const pending = view.preparing = { quality: pipeline.quality };
  pending.done = prepareView(view, pending).finally(() => {
    if (view.preparing === pending) {
      view.preparing = null;
      if (state.view === view) state.frozen = false;
    }
  });
  return pending.done;
}

async function prepareView(view, pending) {
  state.frozen = true;
  // A map may have pictures of its own to fetch or draw first.
  await Promise.race([Promise.all([compile(), view.decor?.prepare?.(renderer)]).then(caughtUp), new Promise((r) => setTimeout(r, 6000))]);
  if (state.view !== view || view.preparing !== pending) return;
  view.ready = pending.quality;
  // Some scenery only makes its own render targets in its first update.
  view.update(0, state.time, state.run, camera, pipeline);
  const hide = view.reveal(pipeline.quality), undo = [];
  const show = (o) => {
    if (!o.isMesh || !o.frustumCulled) return;
    o.frustumCulled = false;
    undo.push(o);
  };
  scene.traverseVisible(show);
  pipeline.fx.traverseVisible(show);
  pipeline.render(state.time);
  for (const o of undo) o.frustumCulled = true;
  hide();
}

// Builds the shaders of every biome behind the boot screen, so no course hitches on first sight.
async function warmUp() {
  if (pipeline.quality.light) return;
  const kit = new THREE.Group(), dot = new THREE.TetrahedronGeometry(0.01);
  dot.setAttribute('color', new THREE.BufferAttribute(new Float32Array(dot.attributes.position.count * 3), 3));
  for (const kind of ['terrain', 'marble', 'statue', 'basalt', 'basaltRock', 'cave', 'gold', 'copper', 'glow', 'crystal', 'thorn', 'steel', 'bronze', 'brass', ...signShapes.map((name) => `sign_${name}`)]) {
    const mesh = new THREE.InstancedMesh(dot, surface(kind, true), 1);
    mesh.receiveShadow = true;
    kit.add(mesh);
    if (['terrain', 'basalt', 'copper', 'glow'].includes(kind)) kit.add(new THREE.Mesh(dot, surface(kind)));
  }
  for (const mood of ['dawn', 'night']) kit.add(dress({ prefab: prefab('island4') }, PALETTES[mood]));
  const ship = createAirship().object3D;
  kit.add(ship, shipSilhouette(ship).clone());
  for (const pass of [pipeline.aoPass, pipeline.aoBlur, pipeline.shafts]) kit.add(new THREE.Mesh(dot, pass.material));
  const extras = new THREE.Group();
  extras.add(waterfall({}));
  pipeline.fx.add(extras);
  kit.position.y = -400;
  scene.add(kit);
  await Promise.race([compile(), new Promise((r) => setTimeout(r, 9000))]);
  kit.removeFromParent();
  extras.removeFromParent();
  for (const m of extras.children) { m.geometry.dispose(); m.material.dispose(); }
  dot.dispose();
}

let previewTimer = 0, wanted = null;
function queuePreview(id) {
  clearTimeout(previewTimer);
  wanted = id;
  if (state.level?.course.id === id) return;
  const idle = () => state.up && state.mode === 'menu' && !state.loading && wanted === id;
  previewTimer = setTimeout(async () => {
    if (!idle()) return;
    await ready(id);
    // The endless course is only made ready. Its storm has no place behind the menu.
    if (id === 4 || !idle()) return;
    await ui.veil(true, { behind: true });
    if (idle()) {
      load(id);
      await settle();
      // Even when another card has been picked meanwhile, this map is the one behind the menu now.
      if (state.mode === 'menu' && !state.loading) { attract(); await steady(); }
    }
    // A course being started has put the veil on too, and takes it off itself.
    if (!state.veiled) ui.veil(false);
  }, 450);
}

// The first pictures of a map still send things to the graphics card. Resolves when they come evenly, for the cover to lift.
function steady() {
  return new Promise((done) => {
    let count = 0, even = 0, before = performance.now();
    const next = (now) => {
      even = now - before < 50 ? even + 1 : 0;
      before = now;
      if (++count > 3 && (even > 1 || count > 10)) done(); else requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  });
}

function attract() {
  // A plain run is enough to look at most maps. Where the race rules carry you along the way, the bot needs them too.
  const { bakedByRace } = state.level.course;
  if (state.run.constructor !== (bakedByRace ? Racer : Run) || (bakedByRace && !state.run.solo)) state.run = bakedByRace ? alone(state.level) : new Run(state.level);
  effects.reset();
  state.run.restart();
  state.pilot = new Pilot(state.run, { skill: 0.92, seed: Math.floor(Math.random() * 1e6) });
  suitUp();
  avatar.reset(state.run.flight.position, state.level.spawnYaw);
  avatar.setVisible(true);
  ghostAvatar.setVisible(false);
  state.view.reset();
  director.cut();
  ui.flying(state.level.course);
}

function menu() {
  state.mode = 'menu';
  if (document.pointerLockElement) document.exitPointerLock();
  if (state.level?.endless) load(1);
  attract();
  audio.setMood('menu');
  showMenu();
}

function showMenu() { ui.showMenu({ courses, records: save.records, settings: save.settings }); }

async function play(id) {
  if (state.loading) return;
  state.loading = true;
  state.picked = id;
  clearTimeout(previewTimer);
  audio.unlock();
  takeOver();
  if (!state.up || state.level.course.id !== id) {
    state.veiled = true;
    const covered = ui.veil(true);
    // A chase picked while the world was still on its way is the one behind the menus by now. Asked again it would be another.
    await Promise.all([covered, world.then(() => state.level.course.id === id || ready(id, covered))]);
  }
  load(id);
  // The menu's preview flew this map with a plain run.
  state.run = alone(state.level);
  if (state.view.ready !== pipeline.quality) await settle();
  state.loading = false;
  state.opening = state.veiled;
  state.mode = 'playing';
  state.pilot = params.has('auto') ? new Pilot(state.run, { skill: Number(params.get('auto')) || 1, seed: 5 }) : null;
  audio.setMood(state.level.endless ? 'storm' : state.level.course.biome);
  ui.showGame(state.level.course);
  restart();
  if (state.opening) await steady();
  state.opening = false;
}

// Starts and respawns look straight at the next lantern, so the first click always lands.
function faceNext() {
  const { run, level } = state, p = run.flight.position;
  const next = level.lanterns.find((l) => l.until > run.s + 14 && !l.low);
  let yaw = level.track.yaw(run.s + 30), pitch = 0.14;
  if (next) {
    const target = level.lanternAt(next, run.clock);
    for (let i = 0; i < 4; i++) {
      eyeFor(p, yaw, pitch, input.eye, input.aim);
      _v.subVectors(target, input.eye);
      yaw = Math.atan2(-_v.x, -_v.z);
      pitch = Math.atan2(_v.y, Math.hypot(_v.x, _v.z));
    }
  }
  chase.face(yaw, pitch);
  calm.time = 0;
}

function turnScreen() {
  const { orientation } = save.settings;
  if (orientation === 'auto') screen.orientation?.unlock?.();
  else screen.orientation?.lock?.(orientation).catch(() => {});
}

async function fillScreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    turnScreen();
  } catch { /* no permission: play inside the page */ }
}

function takeOver() {
  if (ui.input === 'touch') fillScreen();
  else if (ui.input === 'mouse') lockPointer();
}

function lockPointer() {
  if (params.has('auto') || document.pointerLockElement) return;
  const p = renderer.domElement.requestPointerLock?.({ unadjustedMovement: true });
  p?.catch?.(() => renderer.domElement.requestPointerLock()?.catch?.(() => {}));
}

// Puts on what the profile says, at once or as soon as the body for it is there. Then `dressed` resolves.
// A look from another device waits for the next start.
let dressed = null;
function suitUp() {
  const look = wardrobe.trying ?? profile.look, color = profile.color;
  if (avatar.fits(look)) { dressed = null; return wear(look, color); }
  const mine = dressed = fit(look, { soon: true }).then(() => { if (mine === dressed) wear(look, color); });
}
function wear(look, color) { for (const each of [avatar, ghostAvatar]) each.wear(look, color); }

// Puts the current run on its start line with a clean picture.
function stage() {
  const { run, level, view } = state;
  effects.reset();
  run.restart();
  if (!race.active) run.begin?.();
  run.drain();
  state.slow = 1;
  state.overlay = false;
  state.clock.reset();
  state.hint = null;
  view.reset();
  faceNext();
  camera.fov = fovFor(chase.settings.fov, camera.aspect);
  drawn.copy(run.flight.position);
  suitUp();
  avatar.reset(drawn, level.spawnYaw);
  avatar.setVisible(true);
  state.ghost = null;
  ghostAvatar.setVisible(false);
  ui.hint(null);
  cover(false);
}

function restart() {
  const { run, level, view } = state;
  state.mode = 'playing';
  state.driftKey = null;
  stage();
  recorder.clear();
  state.falls = [];
  const record = save.records[slotOf(level.course)];
  // An Endless run only keeps its ghost for the server to check. Nobody flies against it.
  state.ghost = record?.ghost && !level.endless ? new Ghost(record.ghost) : null;
  if (state.pilot) state.pilot = new Pilot(run, { skill: Number(params.get('auto')) || 1, seed: 5 });
  ghostAvatar.setVisible(Boolean(state.ghost));
  if (state.ghost) ghostAvatar.reset(drawn, level.spawnYaw);
  state.guide = state.guide?.fits(level, record) ? state.guide.restart() : null;
  ui.showGame(level.course);
  takeOver();
}

function pause() {
  if (state.mode !== 'playing' || state.overlay) return;
  if (race.active) state.overlay = true;
  else state.mode = 'paused';
  dropInput();
  if (document.pointerLockElement) document.exitPointerLock();
  ui.showPause({ race: race.active });
}

function resume() {
  state.overlay = false;
  if (!race.active) state.mode = 'playing';
  ui.showGame(state.level.course);
  if (!race.active || race.flying) takeOver();
}

function dropInput() {
  for (const code of keys) if (code.startsWith('Mouse')) keys.delete(code);
  mouse.item = false;
  ui.touch.release();
  pad.resetState();
}

function cover(on) {
  if (state.veiled === on || state.opening) return;
  state.veiled = on;
  ui.veil(on);
}

function readInput() {
  if (state.pilot) return;
  chaseEye();
  input.yaw = chase.yaw;
  input.pitch = chase.pitch;
  const down = (id) => { const s = binds[id]; return Boolean((s[0] && keys.has(s[0])) || (s[1] && keys.has(s[1]))); };
  const thumbs = ui.touch.state, gp = pad.state;
  input.moveX = clamp((down('steerRight') ? 1 : 0) - (down('steerLeft') ? 1 : 0) + thumbs.moveX + gp.moveX, -1, 1);
  input.moveZ = clamp((down('forward') ? 1 : 0) - (down('back') ? 1 : 0) + thumbs.moveZ + gp.moveZ, -1, 1);
  input.left = down('left') || thumbs.left || gp.left;
  input.right = down('right') || thumbs.right || gp.right;
  input.burst = mouse.burst;
  input.item = mouse.item;
  if (chase.over > 0.5) input.moveX *= -1;   // right on the screen is left in a world on its head
  if (state.overlay) Object.assign(input, { moveX: 0, moveZ: 0, left: false, right: false, burst: false, item: false });
}

// The aim ray starts at the camera, turned to where the mouse points right now.
function chaseEye() {
  const cp = Math.cos(chase.pitch);
  input.aim.set(-Math.sin(chase.yaw) * cp, Math.sin(chase.pitch), -Math.cos(chase.yaw) * cp);
  if (state.mode === 'playing' && chase.eye.lengthSq()) input.eye.copy(chase.eye);
  else eyeFor(state.run.flight.position, chase.yaw, chase.pitch, input.eye, input.aim);
}

function simulate(dt) {
  const { run } = state;
  readInput();
  const alpha = state.clock.advance(dt * state.slow, (step) => {
    const command = state.pilot ? state.pilot.step(step) : input;
    run.step(step, command);
    if (state.mode === 'playing' && run.state === 'running') { recorder.sample(run.time, run.flight.position); if (!recorder.full) state.shown = run.farthest; }
    input.burst = mouse.burst = input.item = mouse.item = false;
  });
  drawn.lerpVectors(run.flight.previous, run.flight.position, alpha);
}

const PRAISE = ['Sync', 'Sync', 'In rhythm', 'In rhythm', 'Flowing', 'Flowing', 'Perfect line'];

function react(e) {
  if (race.react(e)) return;
  const { run, view, level } = state, p = run.flight.position, live = state.mode === 'playing', v = run.flight.velocity;
  const buzz = BUZZ[e.sync ? 'sync' : e.type];
  if (buzz && live && ui.input === 'touch' && save.settings.haptics) navigator.vibrate?.(buzz);
  if (live && !state.overlay && ui.input === 'pad' && save.settings.padVibration) pad.rumble(e.type === 'hook' && e.sync ? 'sync' : e.type);
  switch (e.type) {
    case 'fire': if (live) audio.hookFire(e.side); break;
    case 'hook': {
      effects.ropes[e.side].attach(e.point);
      const color = sideColor(e.side);
      effects.spray(e.point, color, { count: e.sync ? 26 : 16, normal: e.lantern ? null : e.normal, speed: e.sync ? 16 : 11 });
      effects.ring(e.point, e.sync ? WHITE : color, e.sync ? 9 : 4.5, e.sync ? 0.5 : 0.35);
      if (e.lantern) view.lanterns.flare(e.lantern);
      if (live) {
        audio.hookHit(e.side, { sync: e.sync });
        chase.shake(0.12);
        chase.kick = Math.min(1, chase.kick + 0.16);
        if (e.sync && e.chain % 5 === 0) ui.toast(`${PRAISE[Math.min(6, e.chain / 5)]} ×${e.chain}`, 'sync');
      }
      break;
    }
    case 'release': effects.ropes[e.side].release(); if (live) audio.hookRelease(e.side, e.speed); break;
    case 'gate': {
      if (e.hit) view.gates.hit(e.index);
      if (e.hit) effects.spray(p, GOLD, { count: 46, speed: 24, carry: _v.copy(v).multiplyScalar(0.7), size: 0.2, life: 0.8, gravity: 6 });
      if (!live) break;
      if (e.hit) { audio.gate(e.index, e.total); chase.kick = 1; chase.shake(0.18); }
      const best = save.records[slotOf(level.course)]?.splits?.[e.index];
      if (!level.endless && !race.active) ui.split({ index: e.index + 1, total: e.total, delta: best === undefined ? null : e.time - best });
      break;
    }
    case 'mote': if (live) audio.mote(e.chain); effects.spray(p, GOLD, { count: 3, speed: 5, carry: _v.copy(v).multiplyScalar(0.85), size: 0.09, life: 0.4, gravity: 0 }); break;
    case 'burst':
      state.burst = 1;
      effects.ring(p, WHITE, 11, 0.4);
      effects.spray(p, WHITE, { count: 34, speed: 20, size: 0.14, life: 0.5, gravity: 0 });
      if (live) { audio.burst(); chase.kick = 1; chase.shake(0.45); }
      break;
    case 'tow': if (live) audio.tow(); break;
    case 'rideBoost':
      if (live) { audio.burst(); chase.kick = 1; ui.toast(e.name + ' boost', 'flow'); }
      effects.ring(p, WHITE, 12, 0.45);
      state.burst = 1;
      break;
    case 'slingshot': if (live) { audio.slingshot(); chase.kick = 1; chase.shake(0.2 + e.power * 0.3); ui.toast(e.power > 0.8 ? 'Full slingshot' : 'Slingshot', 'near'); } effects.ring(p, WHITE, 9 + e.power * 7, 0.4); break;
    case 'pad': {
      const { fire, kind } = e.pad, wet = kind === 'pond' || kind === 'sprinkler', hard = fire ? 0.45 + clamp((e.fall ?? 0) / 70, 0, 1) * 0.55 : 0.35;
      if (live) {
        audio.pad(kind, e.pad.note);
        if (kind === 'heart') { audio.thunder(0, 60); audio.launch(); }
        else if (kind === 'vent') audio.thunder(0, 420);
        chase.kick = 1;
        chase.shake(kind === 'veil' ? 0.3 : hard);
      }
      state.burst = 1;
      if (kind !== 'veil') effects.ring(p, fire ? EMBER : WHITE, fire ? 24 : 14, 0.5);
      effects.spray(p, fire ? EMBER : WHITE, { count: fire || wet ? 60 : 36, speed: fire ? 30 : 22, size: fire ? 0.26 : 0.18, life: fire || wet ? 0.9 : 0.6, gravity: fire ? 9 : wet ? 34 : 0, normal: wet ? _up : null, carry: _v.copy(v).multiplyScalar(0.8) });
      break;
    }
    case 'zip': if (live) { audio.zip(e.side); chase.kick = Math.min(1, chase.kick + 0.5); ui.toast('On the string', 'flow'); } break;
    case 'ignite': if (live) ui.toast(e.heat > 1 ? `Still burning ×${e.heat}` : 'On fire', 'flow'); break;
    case 'skim': if (live && !level.skim.fire) ui.toast('Skimming', 'flow'); break;
    case 'swell': if (live && !e.plan?.toll) { audio.thunder(0, 900); chase.shake(0.45); ui.toast('Here it comes', 'warn'); } break;
    case 'toll': if (live) { const away = state.level.track.at(e.plan.from, _v).distanceTo(p); audio.toll(away); if (away < 420) chase.shake(0.35 * (1 - away / 420)); } break;
    case 'cityRise': if (live) audio.cityRise(); break;
    case 'clashCharge': if (live) audio.clashCharge(e.duration); break;
    case 'clash':
      if (live && e.strength > 0) audio.clash(e.strength);
      effects.spray(e.position, GOLD, { count: 88, speed: 66, size: 0.48, life: 0.9, gravity: 12 });
      effects.spray(e.position, WHITE, { count: 64, speed: 44, size: 0.34, life: 0.6, gravity: -6 });
      break;
    case 'shockwave':
      if (live) {
        chase.shake(e.strength);
        chase.kick = e.strength;
        effects.spray(p, WHITE, { count: 46, speed: 28, size: 0.23, life: 0.42, gravity: -6 });
      }
      break;
    case 'breach': if (live) audio.breach(); break;
    case 'toss': if (live) { audio.crash(); chase.shake(0.5); ui.toast('Thrown back up', 'warn'); } effects.spray(p, WHITE, { count: 50, speed: 20, size: 0.3, life: 0.8, gravity: 14, carry: _v.copy(v).multiplyScalar(0.4) }); break;
    case 'surf': if (live) { ui.toast(e.plan?.toll ? 'Riding the bell' : 'On the wave', 'flow'); chase.kick = 1; } break;
    case 'rapid':
      effects.spray(p, WHITE, { count: 45, speed: 14, size: 0.24, life: 0.6, carry: _v.copy(v).multiplyScalar(0.65) });
      if (live) { audio.tow(); chase.kick = 0.65; }
      break;
    case 'vault':
      effects.ring(p, WHITE, 12);
      effects.spray(p, WHITE, { count: 36, speed: 18, size: 0.2, life: 0.55 });
      if (live) { audio.slingshot(); chase.kick = 1; ui.toast('River vault', 'flow'); }
      break;
    case 'giant': if (live) { audio.windup(0.6); chase.shake(0.4); if (!race.active) ui.toast(e.title, 'warn'); } break;
    case 'windup': if (live) { audio.windup(e.near); chase.shake(0.22 * e.near); } break;
    case 'swing': if (live) { audio.swing(e.near, e.back); chase.shake(0.4 * e.near); } break;
    case 'dodge': if (live) { audio.dodge(e.strength); chase.shake(0.3); chase.kick = Math.min(1, chase.kick + 0.4); ui.toast('Dodged', 'near'); } effects.ring(p, WHITE, 8, 0.4); break;
    case 'braced': if (live) { audio.blocked(); chase.shake(0.6); if (!race.active) ui.toast('Blocked', 'near'); } effects.ring(p, GOLD, 12, 0.5); break;
    case 'slap': {
      if (live) {
        audio.slap();
        chase.shake(1);
        chase.kick = 1;
        // The view is knocked over the way you fly.
        chase.roll -= Math.sign(e.way.x * Math.cos(chase.yaw) - e.way.z * Math.sin(chase.yaw)) * 0.9;
        if (!race.active) ui.toast('Smack!', 'warn');
      }
      state.burst = 1;
      effects.ring(e.position, WHITE, 26, 0.55);
      effects.ring(e.position, ICING, 15, 0.7);
      effects.spray(e.position, ICING, { count: 70, speed: 34, size: 0.42, life: 1.1, gravity: 16, carry: _v.copy(e.way).multiplyScalar(0.55) });
      effects.spray(e.position, GOLD, { count: 34, speed: 26, size: 0.26, life: 0.9, gravity: 8, carry: _v });
      break;
    }
    case 'turn': if (live) { audio.thunder(0, 200); chase.shake(1); if (!race.active) ui.toast(e.title, 'warn'); } break;
    case 'fling':
      if (live) state.whirled = true;
      if (e.side != null) {
        effects.ring(p, WHITE, 11, 0.45);
        effects.spray(p, GOLD, { count: 26, speed: 16, size: 0.16, life: 0.6, gravity: 2, carry: _v.copy(v).multiplyScalar(0.8) });
        if (live) { audio.fling(e.side); chase.kick = 1; chase.shake(0.25); }
        break;
      }
      if (e.kind === 'snapped') { effects.spray(p, WHITE, { count: 14, speed: 12 }); if (live) { audio.crash(); chase.shake(0.3); ui.toast('The rope snapped', 'warn'); } break; }
      if (e.kind === 'early') break;
      effects.ring(p, GOLD, 13, 0.45);
      effects.spray(p, GOLD, { count: 34, speed: 20, size: 0.18, life: 0.55, gravity: 0, carry: _v.copy(v).multiplyScalar(0.75) });
      if (live) { audio.slingshot(); chase.kick = 1; chase.shake(0.25); ui.toast(e.kind === 'perfect' ? 'Perfect release' : 'Clean release', e.kind === 'perfect' ? 'sync' : 'flow'); }
      break;
    case 'dial':
      drawn.copy(p);
      avatar.reset(p, e.yaw);
      effects.ropes.left.release();
      effects.ropes.right.release();
      effects.ring(p, GOLD, 40, 0.8);
      if (live) { chase.face(e.yaw, 0.02); chase.kick = 1; chase.shake(0.6); audio.burst(); state.burst = 1; }
      break;
    case 'shortcut': if (live) ui.toast('The second dial', 'sync'); break;
    case 'bat': if (live) { audio.blocked(); chase.shake(0.7); ui.toast('Hit by the hand', 'warn'); } effects.spray(p, WHITE, { count: 24, speed: 16 }); break;
    case 'impact': if (live) { audio.thunder(0, 250 + e.distance * 2); chase.shake(Math.max(0, 0.5 - e.distance / 500)); } break;
    case 'leap': if (live) audio.hookRelease('left', 50); effects.ring(p, WHITE, 5, 0.35); break;
    case 'empty': if (live) ui.toast('No Burst. Build Flow.', 'warn'); break;
    case 'charge': if (live) ui.toast('Burst ready', 'flow'); break;
    case 'near': if (live) { audio.nearMiss(e.strength); chase.shake(0.2); ui.toast('Close call', 'near'); } break;
    case 'crash': if (live) { audio.crash(); chase.shake(Math.min(0.9, e.strength / 60)); } effects.spray(p, WHITE, { count: 18, speed: 12 }); break;
    case 'die':
      avatar.setVisible(false);
      effects.spray(e.position, WHITE, { count: 60, speed: 18, size: 0.3, life: 0.9, gravity: 4, carry: _v.copy(e.velocity).multiplyScalar(0.25) });
      effects.ring(e.position, e.cause === 'thorn' ? sideColor('left') : WHITE, 16, 0.6);
      if (live) { e.cause === 'thorn' ? audio.crash() : audio.fall(); chase.shake(0.7); state.falls.push(run.nextGate); }
      break;
    case 'respawn':
      avatar.reset(p, e.yaw);
      avatar.setVisible(true);
      drawn.copy(p);
      if (live) { faceNext(); audio.respawn(); }
      break;
    case 'finish': case 'caught': if (live) complete(e); else state.menuDone = 2.2; break;
  }
}

function complete(e) {
  const { run, level } = state, { course } = level;
  // Only as far as the ghost shows it, or nobody could check it.
  const value = level.endless ? Math.round(recorder.full ? state.shown : e.distance ?? run.farthest) : run.time;
  const before = save.records[slotOf(course)];
  // The autopilot is no player, so its runs stay out of accounts. Our own browser checks need them there.
  const auto = Boolean(state.pilot) && !import.meta.env.DEV;
  const { better, medal, run: flown } = save.submit(course, value, run.splits.slice(), recorder.data.slice(), auto, level.seed ?? null);
  const sent = account.finish(course, flown), placed = auto ? null : sent;
  const shown = level.endless ? medalFor(course, value) : medal;
  state.mode = 'finishing';
  state.slow = 0.22;
  audio.finish(shown);
  effects.ring(run.flight.position, GOLD, 30, 1);
  setTimeout(() => {
    if (state.mode !== 'finishing') return;
    state.mode = 'results';
    if (document.pointerLockElement) document.exitPointerLock();
    ui.hint(null);
    const next = courses[(courses.findIndex((c) => c.id === course.id) + 1) % courses.length].id;
    ready(next);
    ui.showResults({
      course, placed, time: run.time, best: before?.best ?? null, isBest: better, medal: shown, nextMedal: nextMedal(course, value),
      // A chase is another course every time, so there are no times to compare. It has places instead.
      review: level.endless ? null : review(level, run.splits, before, state.falls),
      places: level.endless ? level.legAt(run.farthest) + 1 : 0,
      topSpeed: run.topSpeed, bestFlow: run.bestFlow, falls: run.falls, motes: run.motes, totalMotes: level.endless ? 0 : level.motes.length,
      distance: Math.round(run.farthest), nextCourseId: next,
    });
  }, level.endless ? 900 : 1500);
}

const LOST = 5;   // seconds without getting any further
function hints() {
  const { run, level } = state, here = !race.active || race.flying;
  let text = race.active ? race.hint() : null;
  // A map tells what is special about it until you have flown it home, once alone or in two races.
  const known = !level.endless && (save.records[slotOf(level.course)] || profile.toured[level.course.id] > 1);
  if (!text && here && !known) {
    for (const h of level.hints) if (run.s >= h.s && run.s < h.s + 190) text = (ui.input === 'touch' && h.touch) || h.text;
  }
  if (level.endless && run.state === 'running') text = level.tipAt(run.s, state.whirled) ?? text;
  if (level.course.rapids && run.state === 'running' && here) {
    // Short, because there are under two seconds to read them in. It comes once the split ring is the next one.
    const next = level.gates[run.nextGate];
    if (run.rapid > 0) text = '<b>Hook</b> to vault out';
    else if (Number.isFinite(run.water) && next.also.length && next.s - run.s > 110) text = '<b>Let go</b> and ride the flood';
  }
  // Whoever gets nowhere hears of the way back.
  if (here && run.state === 'running' && run.checkpoint >= 0 && state.view.pointer.still > LOST) text = 'Stuck? <kbd>F</kbd> takes you back to the last ring';
  // On a swing it says when, because the moment is short.
  if (run.whirl && here) text = run.strain() < 0 ? 'Hold on' : '<b>Let go</b>';
  if (run.state === 'finished') text = null;
  if (text !== state.hint) ui.hint(state.hint = text);
}

// The sky of a chase is that of the place you are in, darker the nearer the storm is, and darkest in a squall.
function drift(s) {
  const now = state.view.decor.sky(s, state.run.threat);
  if (now.key === state.driftKey) return;
  state.driftKey = now.key;
  const mood = now.mood();
  // Every place brings its own picture for polished things to mirror.
  atmosphere.setMood(mood, { environment: false });
  pipeline.setMood(mood);
  state.biome = now.biome;
}

// A map can run through a day. `hours` lists which sky stands over which distance, and between two they blend.
function daytime(s) {
  const { hours } = state.view, i = Math.max(0, hours.findLastIndex((h) => s >= h.s)), a = hours[i], b = hours[i + 1] ?? a;
  const t = a === b ? 0 : clamp((s - a.s) / (b.s - a.s), 0, 1), key = `${i}:${Math.round(t * 50)}`;
  if (key === state.driftKey) return;
  // The light that things mirror is dear to redo, so it follows in bigger steps.
  const part = `${i}:${Math.round(t * 4)}`, environment = part !== state.dayPart;
  state.driftKey = key;
  state.dayPart = part;
  const mood = blendMood(a.mood, b.mood, t);
  atmosphere.setMood(mood, { environment });
  pipeline.setMood(mood);
}

// What the HUD holds a run against when you fly alone.
function guided(record) {
  if (race.active || state.level.endless) return null;
  if (!state.guide?.fits(state.level, record)) state.guide = new Guide(state.level, record, record && state.ghost);
  return state.guide.read(state.run, save.settings.liveGap);
}

const hud = { target: { locked: false, x: 0, y: 0, side: null, sync: false, distance: 0, kind: null } };
function updateHud(dt) {
  const { run, level } = state, h = run.flight.hooks, record = save.records[slotOf(level.course)];
  const L = run.targets.left, R = run.targets.right;
  const t = [L, R].filter((x) => x.kind).sort((a, b) => b.score - a.score || (a.kind === 'lantern' ? -1 : 1))[0];
  const target = hud.target;
  target.locked = Boolean(t) && run.state !== 'dead' && !(h.left.active && h.right.active);
  if (target.locked) {
    _v.copy(t.point).project(camera);
    target.locked = _v.z < 1;
    target.x = (_v.x * 0.5 + 0.5) * innerWidth;
    target.y = (-_v.y * 0.5 + 0.5) * innerHeight;
    target.side = t.lantern?.swing ? null : t.lantern?.side ?? null;
    target.kind = t.kind;
    // Only a race has rivals. A ride, like the train, has no name of its own.
    target.rival = t.kind === 'rival' ? t.rival.player?.name ?? t.rival.plan?.name ?? 'a ride' : null;
    target.colour = t.kind === 'rival' ? `#${(t.rival.color ?? GOLD).getHexString()}` : null;
    target.distance = t.distance;
  }
  const attached = h.left.lantern ? 'left' : h.right.lantern ? 'right' : null;
  target.sync = Boolean(attached && h[attached].lantern.side === attached && h[attached].time < 0.25);
  Object.assign(hud, {
    time: run.time, speed: run.flight.speed, flow: run.flow, charges: run.charges, maxCharges: 3, gate: run.nextGate, totalGates: level.gates.length,
    distance: Math.round(run.farthest), threat: run.threat, best: race.active ? null : record?.best ?? null, left: h.left.active, right: h.right.active, light: pipeline.quality.light,
    guide: guided(record),
  });
  ui.update(dt, hud);
}

// A `wild` wind throws you where you may not be looking. The view turns along with it for as long as you leave it alone.
function lookAlong(dt) {
  const { run, level } = state, wind = run.inCurrent;
  if (!wind?.wild || run.state !== 'running') return;
  const way = level.track.tangent(Math.min(run.s + 26, wind.to), _dir), k = damp(5 * smoothstep(0.15, 0.7, state.time - state.lookedAt), dt), turn = level.track.yaw(run.s + 26) - chase.yaw;
  chase.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
  chase.pitch += (clamp(Math.asin(way.y), -CAMERA.PITCH_LIMIT, CAMERA.PITCH_LIMIT) - chase.pitch) * k;
}

const avatarState = { position: drawn, velocity: null, yaw: 0, pitch: 0, hooks: null, grounded: false, flow: 0, burst: 0 };
const ghostState = { position: ghostP, velocity: ghostV, yaw: 0, pitch: 0, hooks: { left: { active: false, anchor: new THREE.Vector3() }, right: { active: false, anchor: new THREE.Vector3() } }, grounded: false, flow: 0, burst: 0 };

// There is nothing of the map in the dressing room, so it stands still meanwhile.
function dressingRoom(dt) {
  wardrobe.update(dt);
  atmosphere.update(dt, state.time, camera, drawn);
  trails.update();
  race.idle();
  pipeline.rush = pipeline.breach = 0;
  pipeline.vignette = 0.5;
  pipeline.render(state.time);
  audio.update(dt, { state: 'menu', speed: 12, flow: 0, altitude: drawn.y - SEA_Y });
}

function frame(dt) {
  state.time += dt;
  if (wardrobe.open) return dressingRoom(dt);
  if (state.mode === 'playing' && ui.input === 'touch' && !state.pilot && state.run.state !== 'dead' && !state.overlay) {
    chaseEye();
    assist(chase, state.run, input.eye, dt, race.assist(save.settings.touchAssist), calm);
  } else if (state.mode === 'playing' && ui.input === 'pad' && !state.pilot && state.run.state !== 'dead' && !state.overlay) {
    chaseEye();
    const strength = race.assist(save.settings.padAssist), gp = pad.state;
    if (gp.lookMag > 0) {
      const slow = aimSlow(chase, state.run, input.eye, strength), yaw0 = chase.yaw, pitch0 = chase.pitch;
      state.lookedAt = state.time;
      chase.look(gp.lookX * LOOK_SPEED_X * slow, gp.lookY * LOOK_SPEED_Y * slow, dt * save.settings.padSensitivity);
      if (!turningToward(chase, state.run, input.eye, chase.yaw - yaw0, chase.pitch - pitch0)) calm.time = 0;
      chaseEye();
    }
    assist(chase, state.run, input.eye, dt, strength, calm);
  }
  if (state.mode === 'playing' && !state.pilot && !state.overlay) lookAlong(dt);
  const flown = race.before(dt);
  if (state.mode !== 'paused') {
    if (flown && !(state.level.endless && state.mode === 'playing' && state.view.decor.hold(state.run))) simulate(dt);
    for (const e of state.run.drain()) react(e);
  }
  const { level, view, run } = state;
  const live = state.mode === 'playing' || state.mode === 'finishing' || state.mode === 'results';
  const step = state.mode === 'paused' ? 0 : dt * state.slow;
  const { flight } = run;
  // The view comes round with you on a swing, and rolls over where the world does.
  if (state.mode === 'playing' && !state.pilot) chase.yaw += run.turned;
  run.turned = 0;
  chase.up = level.upAt(run.s);

  if (state.mode === 'menu') {
    director.update(dt, drawn, flight.velocity, level, run.s, state.time);
    if (run.state === 'finished' && (state.menuDone -= dt) < 0) attract();
  } else if (state.mode !== 'paused') {
    if (state.pilot) {
      chase.yaw += clamp(Math.atan2(Math.sin(state.pilot.yaw - chase.yaw), Math.cos(state.pilot.yaw - chase.yaw)), -0.2, 0.2) * Math.min(1, dt * 14);
      chase.pitch += (state.pilot.pitch * 0.85 - chase.pitch) * Math.min(1, dt * 12);
    }
    if (state.mode === 'results') chase.yaw += dt * 0.10;
    if (run.state !== 'dead') chase.update(dt, drawn, flight.velocity, level.solids, state.time);
    if (run.state === 'dead') {
      camera.lookAt(flight.position);
      cover(run.deadTimer > 0.42);
    } else cover(false);
  }

  state.burst = Math.max(0, state.burst - step * 1.8);
  Object.assign(avatarState, { velocity: flight.velocity, yaw: chase.yaw, pitch: chase.pitch, hooks: flight.hooks, grounded: flight.grounded, flow: run.flow, burst: state.burst, over: state.mode === 'menu' ? Number(flight.up < 0) : chase.tipped });
  if (state.mode === 'menu') { avatarState.yaw = state.pilot.yaw; avatarState.pitch = state.pilot.pitch; }
  if (step > 0 && avatar.object3D.visible && !(race.active && state.mode === 'results')) avatar.update(step, avatarState);
  leaveTrail(step);
  race.camera(dt);
  if (state.ghost && live) {
    const on = state.ghost.sample(run.time, ghostP, ghostV) && ghostP.distanceTo(drawn) > 5;
    ghostAvatar.setVisible(on);
    if (on && step > 0) ghostAvatar.update(step, ghostState);
  }
  if (run.rapid > 0 && step > 0) {
    effects.spray(_v.copy(drawn).setY(drawn.y - 1), WHITE, { count: Math.ceil(step * 240), speed: 7, size: 0.11, life: 0.28, carry: _dir.copy(flight.velocity).multiplyScalar(0.74) });
  }
  effects.update(step, { muzzle: (side, out) => avatar.getMuzzle(side, out), hooks: flight.hooks, velocity: state.mode === 'menu' ? _zero : flight.velocity });
  PLAYER_UNIFORM.value.set([drawn.x, drawn.y - 1, drawn.z, 0]);
  atmosphere.update(dt, state.time, camera, _v.copy(camera.position).addScaledVector(camera.getWorldDirection(_dir).setY(0).normalize(), atmosphere.shadowRadius * 0.62).setY(drawn.y - 8));
  view.guiding = state.mode === 'playing' && !state.overlay && (!race.active || race.flying);
  view.update(step, state.time, run, camera, pipeline);
  if (level.endless) drift(run.s);
  else if (view.hours) daytime(run.s);
  race.draw(step);
  trails.update();
  race.idle();

  weather(dt);

  const speed = flight.speed;
  const wake = race.flying ? race.racer.draft * 0.35 : 0;
  pipeline.rush = state.mode === 'playing' ? Math.min(1.25, Math.max(0, (speed - 42) / 46)) * 0.8 + state.burst * 0.5 + wake : 0;
  pipeline.breach = state.mode === 'playing' && run.state === 'running' ? run.breach ?? 0 : 0;
  pipeline.vignette = 0.30 + (level.endless ? run.threat * 0.5 : 0);
  pipeline.render(state.time);

  if (state.mode === 'playing') { hints(); updateHud(dt); }
  audio.update(dt, {
    arenaDistance: live && run.clash ? camera.position.distanceTo(run.clash.center) : Infinity,
    speed: state.mode === 'menu' ? 12 : speed, flow: run.flow, left: live && flight.hooks.left.active, right: live && flight.hooks.right.active, altitude: drawn.y - SEA_Y, outside: state.view?.decor?.outside,
    state: state.mode === 'menu' ? 'menu' : state.mode === 'paused' ? 'paused' : state.mode === 'results' || state.mode === 'finishing' ? 'finished' : run.state === 'dead' ? 'dead' : run.state === 'ready' || run.state === 'grid' ? 'ready' : 'running',
  });
}
const _zero = new THREE.Vector3(), _dir = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _boots = new THREE.Vector3(), _side = new THREE.Vector3();

// From the boots of the pose that this frame shows.
function leaveTrail(dt) {
  if (dt <= 0) return;
  const { flight, flow } = state.run, there = avatar.object3D.visible && !(race.active && state.mode === 'results');
  trails.own.feed(dt, there ? avatar.tread(_boots, _side) : null, _side, flight.velocity, strength(flight.speed, flow, state.burst), flight.up);
}

function weather(dt) {
  lightning.update(dt);
  const bolt = state.view.decor?.bolt;
  if (bolt && state.mode === 'playing') {
    // It flashes inside the cloud. Now and then a bolt comes out of it, and you hear that one.
    atmosphere.flash(0.10 + 0.35 * state.run.threat);
    if (Math.random() < 0.3) { state.view.decor.strike(lightning, camera.position); audio.thunder(0.3 + (1 - state.run.threat), 300 + 900 * (1 - state.run.threat)); }
  }
  if (state.level.endless || !state.biome?.startsWith('storm')) return;
  if ((state.thunder -= dt) > 0) return;
  state.thunder = 3.5 + Math.random() * 7;
  strike(300 + Math.random() * 1500, (Math.random() - 0.5) * 1.5);
}

function strike(distance, offset) {
  camera.getWorldDirection(_dir);
  const heading = Math.atan2(_dir.x, -_dir.z) + offset, power = 1.1 - distance / 2600;
  lightning.strike(camera.position, heading, distance);
  atmosphere.flash(power, heading);
  setTimeout(() => atmosphere.flash(power * 0.6), 110);
  if (state.mode !== 'menu') audio.thunder(distance / 700, distance);
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  if (state.limit !== 'off') {
    const step = 1000 / Number(state.limit);
    if (now < state.deadline - 0.5) return;
    state.deadline = Math.max(now - step * 0.5, state.deadline) + step;
  }
  // After a slow load the first frame can carry a time from before `last`, and time must never run backwards.
  const ms = Math.max(0, now - last);
  last = now;
  if (state.frozen) return;
  // Android stops drawing seconds before it reports the page hidden, so a long gap in flight means the player left.
  if (ms > 1000 && ui.input === 'touch' && state.run.state === 'running' && !state.pilot && !race.active) pause();
  if (!fps.hidden) {
    elapsed += ms;
    frames++;
    if (elapsed >= 500) {
      const { quality, autoPreset } = save.settings;
      const preset = quality === 'auto' ? 'Auto · ' + tierName(state.heldPreset ?? autoPreset) : tierName(quality);
      fps.textContent = Math.round(frames * 1000 / elapsed) + ' FPS · ' + preset + ' · ' + gpuName;
      elapsed = frames = 0;
    }
  }
  if (state.adaptive && state.mode === 'playing' && state.run.state === 'running' && document.visibilityState === 'visible') {
    const change = state.auto.sample(ms, state.limit === 'off' ? 0 : 1000 / Number(state.limit));
    if (change?.tier) {
      // Saving calls applySettings immediately. Keep the current shaders until the next map.
      if (change.later) state.heldPreset = save.settings.autoPreset;
      else if (change.tier !== save.settings.autoPreset) state.heldPreset = null;
      save.change({ autoPreset: change.tier, autoScale: change.scale });
      if (!change.later) applySettings();
    } else if (change) {
      pipeline.dynamic = change.scale;
      pipeline.resize();
    }
  }
  frame(Math.min(0.1, ms / 1000));
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  pipeline.resize();
  // Resizing clears the canvas, so a frame limit must not skip the next draw.
  state.deadline = 0;
});
addEventListener('contextmenu', (e) => e.preventDefault());
// Chrome can report one huge jump as it grabs the pointer, which would spin the view at the start.
addEventListener('mousemove', (e) => {
  // A race starts on the signal, not on a click, so it can be flown before the pointer is caught.
  if (ui.input !== 'mouse' || !(document.pointerLockElement || race.flying) || state.overlay || state.mode !== 'playing' || performance.now() - state.lockedAt < 120) return;
  if (Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return;
  state.lookedAt = state.time;
  chase.look(e.movementX, e.movementY);
});
// Both buttons on the side of a mouse do the same, until one of them gets a job of its own.
const buttonOf = ({ button }) => (button === 4 && !bindMap.has('Mouse4') ? 'Mouse3' : mouseCode(button));
addEventListener('mousedown', (e) => {
  audio.unlock();
  if (state.mode !== 'playing' || state.pilot || ui.input !== 'mouse') return;
  if (state.overlay) return;
  if (!document.pointerLockElement) {
    lockPointer();
    if (!race.flying) return;
  }
  // Or the browser goes back a page with them.
  if (e.button > 2) e.preventDefault();
  const code = buttonOf(e);
  if (!code) return;
  keys.add(code);
  const act = bindMap.get(code);
  if (act && PRESS[act]) press(act);
});
addEventListener('mouseup', (e) => {
  if (e.button > 2 && state.mode === 'playing') e.preventDefault();
  keys.delete(buttonOf(e));
});
addEventListener('keydown', (e) => {
  if (pad.owns(e) || e.defaultPrevented) return;
  audio.unlock();
  const act = e.code === 'Escape' ? 'pause' : bindMap.get(e.code);
  if (state.mode === 'finishing') return press(act);
  if (state.mode !== 'playing') return;
  // The browser keeps its own shortcuts, like Ctrl and R.
  if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code) || (act && !e.ctrlKey && !e.metaKey && !e.altKey)) e.preventDefault();
  if (e.repeat) return;
  if (state.overlay) return;
  keys.add(e.code);
  const digit = race.active && /^Digit([1-6])$/.exec(e.code)?.[1];
  if (digit) race.act('emote', { index: digit - 1 });
  if (act && PRESS[act]) press(act);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); dropInput(); });
document.addEventListener('pointerlockchange', () => {
  state.lockedAt = performance.now();
  const { letGo } = state;
  state.letGo = false;
  // Esc always frees the pointer. While someone types it only ends the typing.
  if (!document.pointerLockElement && !letGo && ui.race.chat.typing) return void ui.race.chat.close();
  if (!document.pointerLockElement && ui.input === 'mouse' && !state.pilot && !letGo) pause();
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && ui.input === 'touch' && !state.pilot) pause();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && !state.pilot) pause(); });

// Runs the bot to a point on a course and holds the frame. Used by the screenshot tools.
function seek(id, s, { skill = 1, look = null } = {}) {
  load(id);
  state.mode = 'playing';
  ui.showGame(state.level.course);
  state.run.restart();
  state.run.begin?.();
  state.pilot = new Pilot(state.run, { skill, seed: 5 });
  avatar.reset(state.run.flight.position, state.level.spawnYaw);
  avatar.setVisible(true);
  chase.face(state.level.spawnYaw, 0.16);
  for (let i = 0; i < 60000 && state.run.s < s && state.run.state !== 'finished' && state.run.state !== 'over'; i++) {
    if (state.run.s > s - 130) frameSim(1 / 60); else { state.run.step(FLIGHT.STEP, state.pilot.step(FLIGHT.STEP)); state.run.drain(); chase.yaw = state.pilot.yaw; chase.pitch = state.pilot.pitch * 0.85; }
  }
  if (look) { chase.yaw += look[0]; chase.pitch += look[1]; chase.update(0.016, drawn, state.run.flight.velocity, state.level.solids, state.time); }
  state.frozen = true;
  const keep = state.mode;
  for (let i = 0; i < 24; i++) hold(1 / 60);
  state.mode = keep;
  return { s: state.run.s, speed: state.run.flight.speed, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
}

function frameSim(dt) {
  state.time += dt;
  simulate(dt);
  for (const e of state.run.drain()) react(e);
  chase.yaw += Math.atan2(Math.sin(state.pilot.yaw - chase.yaw), Math.cos(state.pilot.yaw - chase.yaw)) * 0.24;
  chase.pitch += (state.pilot.pitch * 0.85 - chase.pitch) * 0.2;
  chase.up = state.run.flight.up;
  chase.update(dt, drawn, state.run.flight.velocity, state.level.solids, state.time);
  Object.assign(avatarState, { velocity: state.run.flight.velocity, yaw: chase.yaw, pitch: chase.pitch, hooks: state.run.flight.hooks, grounded: state.run.flight.grounded, flow: state.run.flow, over: chase.tipped, burst: state.burst = Math.max(0, state.burst - dt * 1.8) });
  avatar.update(dt, avatarState);
  leaveTrail(dt);
  trails.update();
  effects.update(dt, { muzzle: (side, out) => avatar.getMuzzle(side, out), hooks: state.run.flight.hooks, velocity: state.run.flight.velocity });
}

function hold(dt) {
  atmosphere.update(dt, state.time, camera, _v.copy(camera.position).addScaledVector(camera.getWorldDirection(_dir).setY(0).normalize(), atmosphere.shadowRadius * 0.62).setY(drawn.y - 8));
  state.view.update(dt, state.time, state.run, camera, pipeline);

  if (state.level.endless) drift(state.run.s);
  else if (state.view.hours) daytime(state.run.s);
  pipeline.rush = Math.min(1.25, Math.max(0, (state.run.flight.speed - 42) / 46)) * 0.8;
  pipeline.breach = state.run.breach ?? 0;
  pipeline.render(state.time);
  updateHud(dt);
}

// Free look from any point beside the course: s along, r right, u up, then yaw and pitch offsets.
function view(id, s, r = 0, u = 6, yaw = 0, pitch = 0, fov = 65, still = false) {
  load(id);
  state.level.enter(s);
  state.frozen = true;
  avatar.setVisible(false);
  trails.cut();
  trails.update();
  state.run.restart();
  state.run.s = s;
  state.level.track.place(s, r, u, camera.position);
  camera.rotation.set(pitch, state.level.track.yaw(s) + yaw, 0, 'YXZ');
  camera.fov = fov;
  camera.updateProjectionMatrix();
  drawn.copy(camera.position);
  for (let i = 0; i < 24; i++) {
    state.time += 1 / 60;
    state.run.time = state.time;
    state.run.carry?.();
    atmosphere.update(1 / 60, state.time, camera, _v.copy(camera.position).addScaledVector(camera.getWorldDirection(_dir).setY(0).normalize(), atmosphere.shadowRadius * 0.62).setY(drawn.y - 8));
    state.view.update(1 / 60, state.time, state.run, camera, pipeline);

    if (state.level.endless) drift(s);
    else if (state.view.hours) daytime(s);
    pipeline.rush = 0;
    pipeline.breach = 0;
    // For a still on a software renderer, settle the full animation but draw only the final shadow interval.
    if (!still || i >= 22) pipeline.render(state.time);
  }
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
}

// Plays n real frames as fast as the GPU allows and returns the cost of each part in milliseconds.
function bench(id = 1, from = 200, n = 90) {
  seek(id, from);
  const gl = renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const total = [];
  sync();
  for (let i = 0; i < n; i++) { const t = performance.now(); frame(1 / 60); sync(); total.push(performance.now() - t); }
  total.sort((a, b) => a - b);
  return { median: total[n >> 1], p95: total[Math.floor(n * 0.95)], size: [pipeline.w, pipeline.h], calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
}

const race = new RaceMode({
  profile, account, friends, state, ui, audio, chase, effects, trails, avatar, camera, scene, pipeline, drawn, load, stage, takeOver,
  // The first world comes before the bodies of the others, or a phone would have to make it beside them.
  ready: (id) => world.then(() => ready(id)), fit: (look, how) => world.then(() => fit(look, how)),
  // `?auto=0.8` lets a bot fly the local racer too. The race tests use it.
  run(run) {
    state.run = run;
    state.pilot = params.has('auto') && run === race.racer ? new Pilot(run, { skill: Number(params.get('auto')) || 0.8, seed: Math.floor(Math.random() * 1e6) }) : null;
  },
  attract() { state.mode = 'menu'; state.overlay = false; attract(); },
  home() { state.overlay = false; menu(); },
  // `keep` leaves an open pause menu alone.
  release({ keep = false } = {}) {
    if (!keep) state.overlay = false;
    dropInput();
    // Letting the pointer go normally means the player pressed Esc. Here the race did it.
    state.letGo = Boolean(document.pointerLockElement);
    if (state.letGo) document.exitPointerLock();
  },
  compile: settle,
});

window.game = { race, bench, frame, wardrobe, strike, lightning, state, play, menu, restart, seek, view, chase, pipeline, atmosphere, renderer, scene, camera, audio, ui, save, profile, account, friends, avatar, trails, pad, THREE };

function measureBoot() {
  const gl = renderer.getContext(), pixel = new Uint8Array(4), times = [];
  drawn.copy(state.level.spawn);
  avatar.reset(drawn, state.level.spawnYaw);
  chase.face(state.level.spawnYaw);
  chase.update(1 / 60, drawn, _zero, state.level.solids, 0);
  for (let i = 0; i < 7; i++) {
    const start = performance.now();
    hold(0);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const ms = performance.now() - start;
    if (i >= 2 && ms > 80) return ms;
    if (i >= 2) times.push(ms);
  }
  return times.sort((a, b) => a - b)[2];
}

const gpuName = gpu.replace(/^ANGLE \([^,]+,\s*/, '').replace(/\s*\(0x[0-9a-f]+\).*| Direct3D.*|, D3D.*|, OpenGL.*|, Vulkan.*/i, '');
if (softwareRenderer(gpu)) {
  const notice = document.createElement('button');
  notice.className = 'gpu-notice';
  notice.innerHTML = 'Your browser isn’t using the graphics card. Turn on hardware acceleration in browser settings and restart the browser.<b>Dismiss</b>';
  notice.onclick = () => notice.remove();
  ui.$('.menu').append(notice);
}
applySettings();
await breathe();
// From here on the menus talk to the game. A lobby needs no world, so whoever follows a link to one is in it at once.
begin();
if (params.has('room')) race.enter(params.get('room'));
if (params.has('party')) race.rank(params.get('party'));
if (race.open) uncover();

// Learn the display rate, but never wait on a tab that is in the background.
const rate = new Promise((done) => {
  const stamps = [];
  const tick = (t) => { stamps.push(t); stamps.length < 12 ? requestAnimationFrame(tick) : done(1000 / ((stamps.at(-1) - stamps[1]) / (stamps.length - 2))); };
  requestAnimationFrame(tick);
  setTimeout(() => done(60), 900);
});
// The worker makes the first map too, so that the menus stay awake meanwhile. It is the one the player has picked by then.
// No picture is up yet that shaders could hold up. Another worker makes their body.
const startCourse = COURSES[Number(params.get('course'))]?.id ?? 1, first = () => state.picked ?? startCourse;
sew(profile.look);
let id;
do await ready(id = first(), Promise.resolve()); while (id !== first());
load(id);
// They may have changed since.
await sew(profile.look, true);
wear(profile.look, profile.color);
await settle();
const bootMs = !remembered && state.adaptive ? measureBoot() : 15;
const initial = startingPreset(gpu, bootMs, remembered, handheld);
const previousScale = remembered === initial ? save.settings.autoScale : 1;
state.auto = new AutoQuality(initial, await rate, [0.84, 0.72].includes(previousScale) ? previousScale : 1, handheld);
const found = { autoGPU: gpu, autoPreset: initial, autoScale: state.auto.scale };
Object.assign(save.settings, found);
if (state.adaptive) save.change(found);
applySettings();
if (state.view.ready !== pipeline.quality) await settle();
state.up = true;
if (!state.loading) { attract(); audio.setMood('menu'); }
arrive();
if (params.has('course')) await play(startCourse);
document.getElementById('boot').classList.add('done');
setTimeout(() => document.getElementById('boot')?.remove(), 900);
last = performance.now();
requestAnimationFrame(loop);
