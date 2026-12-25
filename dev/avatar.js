// Courier preview. With no parameters it plays a scripted loop.
//   pose=idle|run|slide|left|right|dual|swing|release|fall|rise|apex|dive|steep|turn|burst   freeze one pose
//   view=game|back|front|side|left|three|top|face|pack|feet   t=seconds simulated before freezing   fps=60
//   sheet=pose,pose&views=view,view   contact sheet      mood=day|storm|night   ghost=1   flow=0..1
//   fov=75  yaw=degrees  dist=metres  bg=sky|cloud|grass  turntable=1
//   skin=midnight  crest=horns  scarf=dots  vapour=ember  color=0..7  own (their colour, not red and blue)  team=0..7 (dressed for a race)
//   trail=comet  tint=sunset  reach=long   what they leave behind, best seen in pose=turn from view=wake
//   over=skin,crest,scarf,vapour,team,trail,tint,reach   one tile for each of them   cols=tiles in a row   plain (no names on the tiles)
//   air=dawn|storm|night|<a map's biome>|room  the game's own light, sky and picture. room is the dressing room   quality=ultra|high|medium|low|ultraLow
//   settle=frames drawn for each tile, 24 unless given   studio (the lamps of the dressing room)
//   crowd=metres,metres   seven rivals as a race draws them, that far ahead
//   fabrics   a ball and a tile of every material in src/actors/fabrics.js, or fabrics=lava,scales   ink=ff8800,ffee99 (the colours of what glows)   twist=0.5
//   faces   the flat drawing of every skin and crest, large and as small as in a list   ground=css colour behind them
import * as THREE from 'three';
import { Avatar } from '../src/actors/Avatar.js';
import { Trails, strength } from '../src/actors/Trails.js';
import { CRESTS, REACHES, SCARVES, SKINS, TINTS, TRAILS, VAPOURS, cleanLook } from '../src/net/looks.js';
import { COLORS, packMotion, unpackMotion } from '../src/net/protocol.js';
import { Rivals } from '../src/race/Rivals.js';
import { MOODS as AIRS, Atmosphere } from '../src/render/atmosphere.js';
import { Room, skyOf } from '../src/game/room.js';
import { setLightMaterial } from '../src/render/light.js';
import { Pipeline } from '../src/render/pipeline.js';
import { resolveQuality } from '../src/render/quality.js';
import { face } from '../src/ui/face.js';
import { Builder, bakeOcclusion, emptySolid, fill } from '../src/actors/build.js';
import { FABS } from '../src/actors/fabrics.js';
import { box, panel, onFlat } from '../src/actors/kit.js';
import { PART } from '../src/actors/paint.js';
import { Loft } from '../src/actors/shapes.js';

const params = new URLSearchParams(location.search);
const num = (k, d) => (params.has(k) ? Number(params.get(k)) : d);
const mood = params.get('mood') || 'day';
const flow = num('flow', 0.4);
const fps = num('fps', 60);

const MOODS = {
  day: { top: 0x3f8fdc, mid: 0xa9d3f0, low: 0xf6ecd6, sun: 0xffe6bd, sunI: 3.4, sky: 0xbfdcf7, ground: 0xa79a80, hemi: 1.5 },
  storm: { top: 0x2c2950, mid: 0x6d6797, low: 0xb79fb4, sun: 0xd9c4ff, sunI: 1.5, sky: 0x9b93cf, ground: 0x3b3650, hemi: 1.3 },
  night: { top: 0x071026, mid: 0x1d3b63, low: 0x5b86a5, sun: 0xbfd8ff, sunI: 1.5, sky: 0x5a82b8, ground: 0x26384c, hemi: 1.1 },
}[mood];

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(num('dpr', Math.min(devicePixelRatio, 2)));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.info.autoReset = false;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
const backdrop = params.get('bg') || 'sky';
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: { top: { value: new THREE.Color(MOODS.top) }, mid: { value: new THREE.Color(MOODS.mid) }, low: { value: new THREE.Color(MOODS.low) } },
  vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 d;
    void main() {
      vec3 c = d.y > 0.0 ? mix(mid, top, smoothstep(0.0, 0.7, d.y)) : mix(mid, low, smoothstep(0.0, -0.25, d.y));
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
}));
sky.frustumCulled = false;
if (backdrop === 'sky') scene.add(sky);
else scene.background = new THREE.Color(backdrop === 'cloud' ? 0xf7f8fa : 0x6f9a45);

const sun = new THREE.DirectionalLight(MOODS.sun, MOODS.sunI);
const sunOffset = new THREE.Vector3(7, 11, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 40 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.015;
const inRoom = params.get('air') === 'room', room = inRoom && new Room();
const air = params.has('air') && (inRoom ? skyOf(params.get('skin')) : AIRS[params.get('air')]), quality = resolveQuality({ quality: params.get('quality') || 'high' });
let atmosphere, pipeline;
if (air) {
  sky.removeFromParent();
  atmosphere = new Atmosphere(scene, renderer);
  pipeline = new Pipeline(renderer, scene, new THREE.PerspectiveCamera());
  if (quality.light) atmosphere.setLight(quality);
  atmosphere.setShadowQuality(quality.shadow, inRoom ? 3 : quality.radius);
  if (inRoom) Object.assign(atmosphere.sun.shadow, { normalBias: 0.008 });
  if (room) atmosphere.envScene.add(room.lamps);
  atmosphere.setMood(air);
  pipeline.setQuality(quality);
  pipeline.setMood(air);
} else scene.add(sun, sun.target, new THREE.HemisphereLight(MOODS.sky, MOODS.ground, MOODS.hemi));

const floor = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.5, 64), new THREE.MeshStandardMaterial({ color: 0xe6dfd2, roughness: 0.8 }));
floor.receiveShadow = true;
scene.add(floor);
if (room) { floor.removeFromParent(); scene.add(room.root); room.setQuality(quality); }

const trails = new Trails(), avatar = new Avatar({ ghost: params.has('ghost'), trail: params.has('ghost') ? null : trails.own });
trails.setQuality(quality);
avatar.setQuality(quality);
if (air) avatar.bodyMaterial.userData.uniforms.uDetail.value = quality.detail;
if (params.has('studio')) avatar.bodyMaterial.userData.uniforms.uStudio.value = num('studio', 1) || 1;
for (const mesh of [avatar.body, avatar.scarf.mesh]) setLightMaterial(mesh, quality);
scene.add(avatar.object3D, avatar.scarf.mesh);
(pipeline?.fx ?? scene).add(trails.mesh);
if (avatar.vapour) (pipeline?.fx ?? scene).add(avatar.vapour.mesh);

const wanted = cleanLook({ ...Object.fromEntries(['skin', 'crest', 'scarf', 'vapour', 'trail', 'tint', 'reach'].map((part) => [part, params.get(part)])), duo: !params.has('own') });
function dress({ team, ...look }) {
  avatar.wear({ ...wanted, ...look }, num('color', 0));
  avatar.setTeam(team === undefined ? null : new THREE.Color(COLORS[team].hex));
}
const race = params.has('team') ? { team: num('team', 0) } : {};
dress(race);

// Seven rivals, side by side at each distance, with no server behind them.
const far = params.get('crowd')?.split(',').map(Number);
let rivals;
if (far) {
  rivals = new Rivals({ scene, fx: pipeline?.fx ?? scene, trails, effects: { spray() {}, ring() {} } });
  rivals.setQuality(quality);
  const pick = (list, key, i) => (params.get('over')?.includes(key) ? list[i % list.length].id : wanted[key]);
  rivals.seat(Array.from({ length: 7 }, (_, i) => ({ id: i + 1, color: i, racing: true, look: { skin: pick(SKINS, 'skin', i), crest: pick(CRESTS, 'crest', i), scarf: pick(SCARVES, 'scarf', i), trail: pick(TRAILS, 'trail', i), tint: pick(TINTS, 'tint', i), reach: pick(REACHES, 'reach', i) } })), 0);
}
let clock = 0;
function fly(dt) {
  clock += dt * 1000;
  const h = (side) => ({ x: state.hooks[side].anchor.x, y: state.hooks[side].anchor.y, z: state.hooks[side].anchor.z });
  const flags = (state.hooks.left.active ? 1 : 0) + (state.hooks.right.active ? 2 : 0) + (state.grounded ? 4 : 0);
  const snaps = Array.from({ length: 7 }, (_, i) => {
    const d = far[i % far.length], p = state.position;
    return { id: i + 1, t: clock, flags, position: { x: p.x + ((i % 4) - 1.5) * d * 0.42, y: p.y + (i > 3 ? 1 : -0.4) * d * 0.24, z: p.z - d }, velocity: state.velocity, yaw: state.yaw, s: 0, flow, left: h('left'), right: h('right') };
  });
  rivals.push(unpackMotion(packMotion(1, snaps), 1), clock);
  rivals.move(dt, clock);
  rivals.draw(dt, camera);
}

const state = {
  position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, pitch: 0, grounded: false, flow, burst: 0,
  hooks: { left: { active: false, anchor: new THREE.Vector3() }, right: { active: false, anchor: new THREE.Vector3() } },
};
const ropes = ['left', 'right'].map((side) => {
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), new THREE.MeshBasicMaterial({ color: side === 'left' ? 0xff3b4e : 0x2f9bff }));
  scene.add(line);
  return line;
});

const hook = (side, x, y, z) => {
  const h = state.hooks[side];
  if (!h.active) h.anchor.set(x, y, z).add(state.position);
  h.active = true;
};
const pulse = (t, start) => (t >= start ? Math.max(0, 1 - (t - start) / 0.6) : 0);

// Each pose sets velocity and hooks from its own clock. Hooks are anchored once, relative to where they fired.
const POSES = {
  idle: () => { state.grounded = true; },
  run: () => { state.grounded = true; state.velocity.set(0, 0, -6); },
  slide: () => { state.grounded = true; state.velocity.set(0, 0, -22); },
  left: (t) => { state.velocity.set(-4, 3, -42); hook('left', -14, 14, -40 - 42 * num('t', 1)); },
  right: (t) => { state.velocity.set(4, 3, -42); hook('right', 14, 14, -40 - 42 * num('t', 1)); },
  dual: () => { state.velocity.set(0, 6, -55); hook('left', -11, 14, -40 - 55 * num('t', 1)); hook('right', 11, 14, -40 - 55 * num('t', 1)); },
  swing: (t) => { state.velocity.set(-18 * Math.sin(t * 1.2), -6, -30); hook('left', -10, 24, -30 - 30 * num('t', 1)); },
  release: (t) => { state.velocity.set(-2, 6, -40); if (t < 0.75) hook('left', -10, 14, -50); else state.hooks.left.active = false; },
  fall: () => { state.velocity.set(0, -26, -5); },
  rise: () => { state.velocity.set(0, 17, -9); },
  apex: () => { state.velocity.set(0, 0.5, -8); },
  dive: () => { state.velocity.set(0, -8, -80); },
  steep: () => { state.velocity.set(0, -50, -50); },
  turn: (t) => { const a = t * 1.5; state.velocity.set(-Math.sin(a) * 45, 0, -Math.cos(a) * 45); state.yaw = a; },
  burst: (t) => { state.velocity.set(0, 0, -62); state.burst = pulse(t, num('t', 1) - num('phase', 0.14)); },
};

const VIEWS = {
  game: { offset: [0.65, 1.8, 6.5], fov: 78 },
  wide: { offset: [0.65, 1.8, 6.5], fov: 98 },
  back: { offset: [0, 0.5, 3.4], fov: 40 },
  front: { offset: [0, 0.3, -3.4], fov: 40 },
  side: { offset: [3.6, 0.2, 0], fov: 40 },
  left: { offset: [-3.6, 0.2, 0], fov: 40 },
  three: { offset: [2.1, 0.9, 2.7], fov: 40 },
  frontq: { offset: [-1.9, 0.5, -2.7], fov: 40 },
  top: { offset: [0, 4, 0.5], fov: 40 },
  face: { offset: [-0.5, 0.85, -1.1], fov: 40, look: [0, 0.62, 0] },
  nape: { offset: [0.35, 0.95, 1.2], fov: 40, look: [0, 0.5, 0] },
  pack: { offset: [0.3, 0.55, 1.4], fov: 40, look: [0, 0.3, 0] },
  feet: { offset: [0.8, -0.4, 1.2], fov: 40, look: [0, -0.7, 0] },
  wake: { offset: [9, 3, 6], fov: 56, look: [1.5, 0, 9] },
  hand: { offset: [-0.9, 0.2, -0.5], fov: 40, look: [-0.2, 0, 0] },
  chest: { offset: [-0.45, 0.45, -1.25], fov: 40, look: [0, 0.3, 0] },
  near: { offset: [0.3, 1.15, 3.6], fov: 50 },
  card: { offset: [-0.78, 0.76, -1.76], fov: 22.5, look: [0.005, 0.635, 0] },   // the pictures in the wardrobe, see tools/portraits.mjs
  stage: { offset: [-2.0, 0.55, -4.14], fov: 34, look: [0, -0.04, 0] },   // about what the dressing room shows
};

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 900);
if (pipeline) { pipeline.camera = camera; camera.near = 0.3; camera.far = 6000; }
const look = new THREE.Vector3();
const spin = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);

function aimCamera(name, aspect, turn = 0) {
  const v = VIEWS[name];
  spin.setFromAxisAngle(up, state.yaw + THREE.MathUtils.degToRad(num('yaw', 0)) + turn);
  camera.position.fromArray(v.offset).multiplyScalar(params.has('dist') ? num('dist', 1) / Math.hypot(...v.offset) : 1).applyQuaternion(spin).add(state.position);
  if (v.look) camera.lookAt(look.fromArray(v.look).applyQuaternion(spin).add(state.position));
  else if (name === 'game' || name === 'wide') camera.lookAt(look.set(0.65, 1.0, -20).applyQuaternion(spin).add(state.position));
  else camera.lookAt(state.position);
  camera.fov = num('fov', v.fov);
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
}

const muzzle = new THREE.Vector3(), boots = new THREE.Vector3(), side = new THREE.Vector3();
function step(dt) {
  state.position.addScaledVector(state.velocity, dt);
  avatar.update(dt, state);
  if (avatar.trail) avatar.trail.feed(dt, avatar.tread(boots, side), side, state.velocity, strength(state.velocity.length(), flow, state.burst));
  if (rivals) { aimCamera('game', innerWidth / innerHeight); fly(dt); }
  sun.position.copy(state.position).add(sunOffset);
  sun.target.position.copy(state.position);
  sky.position.copy(state.position);
  floor.visible = state.grounded;
  if (room) { room.root.visible = state.grounded; room.place(state.position); room.glow(avatar.bodyMaterial.userData.uniforms.uFx.value[0], 3); }
  floor.position.copy(state.position).y -= 1.25;
  ropes.forEach((rope, i) => {
    const side = i ? 'right' : 'left';
    rope.visible = state.hooks[side].active;
    if (!rope.visible) return;
    avatar.getMuzzle(side, muzzle);
    const { anchor } = state.hooks[side];
    rope.scale.y = muzzle.distanceTo(anchor);
    rope.position.lerpVectors(muzzle, anchor, 0.5);
    rope.quaternion.setFromUnitVectors(up, look.subVectors(anchor, muzzle).normalize());
  });
}

function begin() {
  state.position.set(0, 0, 0);
  state.velocity.set(0, 0, 0);
  state.yaw = 0;
  state.burst = 0;
  state.grounded = false;
  state.hooks.left.active = state.hooks.right.active = false;
  avatar.reset(state.position, 0);
  trails.cut();
}

function settle(pose, seconds) {
  begin();
  const n = Math.round(seconds * fps);
  for (let i = 1; i <= n; i++) {
    POSES[pose](i / fps);
    step(1 / fps);
  }
}

const _at = new THREE.Vector3(), _ahead = new THREE.Vector3();
function render() {
  trails.update();
  if (!pipeline) return renderer.render(scene, camera);
  atmosphere.update(0, 0, camera, room ? state.position : _at.copy(camera.position).addScaledVector(camera.getWorldDirection(_ahead).setY(0).normalize(), atmosphere.shadowRadius * 0.62).setY(state.position.y - 8));
  pipeline.tick = 0;
  pipeline.render(0);
}
const resize = (w, h) => (pipeline ? pipeline.resize(w, h) : renderer.setSize(w, h));

// Every look in every pose from every view, each drawn by itself and then put on one sheet.
function sheet() {
  const list = (key, d) => (params.get(key) || d).split(','), poses = list('sheet', 'dive'), views = list('views', 'game,back,three,side,front');
  const over = { skin: SKINS.map(({ id }) => ({ skin: id })), crest: CRESTS.map(({ id }) => ({ crest: id })), scarf: SCARVES.map(({ id }) => ({ scarf: id })), vapour: VAPOURS.map(({ id }) => ({ vapour: id })), trail: TRAILS.map(({ id }) => ({ trail: id })), tint: TINTS.map(({ id }) => ({ tint: id })), reach: REACHES.map(({ id }) => ({ reach: id })), team: COLORS.map(({ id }) => ({ team: id })) };
  const looks = params.has('over') && !far ? list('over').reduce((all, key) => all.flatMap((a) => over[key].map((b) => ({ ...a, ...b }))), [race]) : [race];
  const each = poses.length * views.length, tiles = looks.length * each, cols = num('cols', views.length > 1 ? views.length : Math.min(4, tiles)), rows = Math.ceil(tiles / cols);
  const w = Math.floor(innerWidth / cols), h = Math.floor(innerHeight / rows), page = document.createElement('canvas'), g = page.getContext('2d');
  page.width = innerWidth;
  page.height = innerHeight;
  resize(w, h);
  let i = 0;
  for (const look of looks) for (const pose of poses) {
    dress(look);
    settle(pose, num('t', 1));
    for (const view of views) {
      const x = (i % cols) * w, y = Math.floor(i++ / cols) * h;
      aimCamera(view, w / h);
      // Clouds are blended with the frames before, so the last tile would shine through whatever is thin in this one.
      for (let n = air && !quality.light ? num('settle', 24) : 1; n > 0; n--) render();
      g.drawImage(renderer.domElement, x, y, w, h);
      if (params.has('plain')) continue;
      g.font = '600 13px system-ui, sans-serif';
      g.lineWidth = 3;
      g.strokeStyle = 'rgb(0 0 0 / 0.6)';
      g.fillStyle = '#fff';
      const name = [...Object.entries(look).map(([key, id]) => (key === 'team' ? COLORS[id].name : id)), poses.length > 1 && pose, views.length > 1 && view].filter(Boolean).join('  ');
      g.strokeText(name, x + 8, y + 18);
      g.fillText(name, x + 8, y + 18);
    }
  }
  renderer.domElement.replaceWith(page);
}

function report() {
  const g = avatar.body.geometry;
  // Count what the courier alone costs in the main pass.
  const others = scene.children.filter((o) => o.isMesh && !avatar.worldObjects.includes(o));
  others.forEach((o) => { o.visible = false; });
  settle('dive', 1);
  others.forEach((o) => { o.visible = false; });
  aimCamera('game', 16 / 9);
  renderer.shadowMap.enabled = false;
  renderer.info.reset();
  renderer.render(scene, camera);
  renderer.shadowMap.enabled = true;
  others.forEach((o) => { o.visible = true; });
  window.__stats = {
    bodyTriangles: g.index.count / 3,
    bodyVertices: g.attributes.position.count,
    scarfTriangles: avatar.scarf.mesh.geometry.index.count / 3,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  };
}
if (!air) report();
else resize(innerWidth, innerHeight);

// Rows are skins, columns are crests. The colours take turns, and every other row has the accents in the racer's own colour.
function faces() {
  const row = (size, skin, r) => CRESTS.map((crest, c) => `<i style="width:${size}px;height:${size}px">${face({ look: { skin: skin.id, crest: crest.id, duo: r % 2 === 0 }, color: (r + c) % COLORS.length })}</i>`).join('');
  document.body.innerHTML = `<style>body { background: ${params.get('ground') || '#16202c'}; color: #9ab; font: 600 13px system-ui; padding: 12px; overflow: auto } div { display: flex; gap: 8px; align-items: center; margin-bottom: 8px } b { width: 70px } i { display: block; margin-right: 2px } svg { display: block }</style>
    ${SKINS.map((skin, r) => `<div><b>${skin.name}</b>${row(96, skin, r)}<span style="width:16px"></span>${row(32, skin, r)}</div>`).join('')}`;
}

// Every material on a ball, a sleeve and a tile, in the colour it is mostly used in.
function fabrics() {
  const TONES = { plain: [0xcccccc, 0.6, 0], cloth: [0xe9dcc3, 0.8, 0], knit: [0xb8905e, 0.85, 0], leather: [0x6d4026, 0.55, 0], strap: [0x6d4026, 0.55, 0], metal: [0xd9a441, 0.26, 1], lacquer: [0x8c1220, 0.35, 0], cord: [0xa01624, 0.62, 0], scales: [0x1f9a5a, 0.35, 0.35], lava: [0x2a2422, 0.85, 0], cosmos: [0x140a3a, 0.7, 0], fur: [0xd8cfc0, 0.8, 0], filigree: [0xaab6c6, 0.3, 0.95], panels: [0xf2b81c, 0.4, 0.1], suit: [0xcfd0cc, 0.8, 0], porcelain: [0xd9dbd8, 0.25, 0], plush: [0xc98a4a, 0.95, 0], glass: [0x9a4a08, 0.05, 0], energy: [0x1a8fc0, 0.4, 0], flame: [0xffaa44, 0.5, 0], membrane: [0x8c2f1c, 0.6, 0], horn: [0xe6d6b4, 0.45, 0], feather: [0xd6d0c4, 0.6, 0] };
  const names = params.getAll('fabrics').at(-1) ? params.getAll('fabrics').at(-1).split(',') : Object.keys(FABS), cols = num('cols', Math.min(8, names.length)), rows = Math.ceil(names.length / cols), page = document.createElement('canvas'), g = page.getContext('2d'), w = Math.floor(innerWidth / cols), h = Math.floor(innerHeight / rows);
  page.width = innerWidth; page.height = innerHeight;
  resize(w, h);
  const { uFx } = avatar.bodyMaterial.userData.uniforms;
  if (params.has('ink')) uFx.value = params.get('ink').split(',').map((c) => new THREE.Color(`#${c}`));
  avatar.setVisible(false);
  avatar.bodyMaterial.userData.suit(Object.values(FABS).map(({ id }) => id));
  names.forEach((name, i) => {
    const [color, rough, metal] = TONES[name], b = new Builder(), paint = [PART.shell, color, rough, metal, 0, { of: name, twist: num('twist', 0) }];
    const ball = new Loft(Array.from({ length: 13 }, (_, k) => { const a = -Math.PI / 2 + (k / 12) * Math.PI, r = Math.max(0.002, Math.cos(a) * 0.17); return [1.32 + Math.sin(a) * 0.17, r, r, r]; })), sleeve = new Loft([[0.78, 0.075, 0.075, 0.075], [0.95, 0.09, 0.09, 0.09], [1.09, 0.07, 0.07, 0.07]]);
    b.add(ball.mesh(40, 26), paint, 'hips');
    b.add(sleeve.mesh(28, 14, { capStart: true, capEnd: true }), paint, 'hips');
    b.add(panel(onFlat([0, 0.62, -0.1], [0, 0.35, -1]), box(0.34, 0.2, 0.02), { height: 0.02, bevel: 0.006, inner: 5, step: 0.02 }), paint, 'hips');
    const shape = b.build();
    bakeOcclusion(shape, b.groups, fill(emptySolid(), shape, b.groups));
    const mesh = new THREE.Mesh(shape, avatar.bodyMaterial);
    mesh.position.y = -1;
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    state.position.set(0, 0, 0);
    state.yaw = 0;
    camera.position.set(-0.35, 0.25, -1.75);
    camera.lookAt(0, -0.02, 0);
    camera.fov = 34; camera.aspect = w / h; camera.updateProjectionMatrix();
    for (let n = 6; n > 0; n--) render();
    g.drawImage(renderer.domElement, (i % cols) * w, Math.floor(i / cols) * h, w, h);
    g.font = '600 15px system-ui'; g.lineWidth = 3; g.strokeStyle = 'rgb(0 0 0 / .6)'; g.fillStyle = '#fff';
    g.strokeText(name, (i % cols) * w + 8, Math.floor(i / cols) * h + 20); g.fillText(name, (i % cols) * w + 8, Math.floor(i / cols) * h + 20);
    mesh.removeFromParent();
  });
  renderer.domElement.replaceWith(page);
}

if (params.has('fabrics')) {
  fabrics();
  window.__ready = true;
} else if (params.has('faces')) {
  faces();
  window.__ready = true;
} else if (params.has('sheet')) {
  sheet();
  window.__ready = true;
} else if (params.has('pose')) {
  const pose = params.get('pose');
  settle(pose, num('t', 1));
  const frame = (ms) => {
    aimCamera(params.get('view') || 'game', innerWidth / innerHeight, params.has('turntable') ? ms * 0.0006 : 0);
    render();
    window.__ready = true;
    if (params.has('turntable')) requestAnimationFrame(frame);
  };
  frame(0);
} else {
  playLoop();
}

function playLoop() {
  const label = document.getElementById('label');
  const goal = new THREE.Vector3();
  // [name, seconds, on enter, target velocity]
  const beats = [
    ['idle', 3.2, () => begin(), [0, 0, 0], true],
    ['run', 1.6, null, [0, 0, -7], true],
    ['hook left', 1.1, () => hook('left', -14, 22, -60), [-14, 14, -40]],
    ['hook right', 1.1, () => { release(); hook('right', 14, 18, -62); }, [14, 8, -48]],
    ['dual', 1.2, () => { release(); hook('left', -12, 14, -90); hook('right', 12, 14, -90); }, [0, 10, -66]],
    ['rise', 0.8, () => release(), [0, 16, -20]],
    ['fall', 2.0, null, [0, -30, -8]],
    ['dive', 2.2, null, [0, -14, -80]],
    ['burst', 1.4, () => { state.burst = 1; }, [6, 0, -85]],
    ['turn', 1.8, () => hook('left', -40, 12, -50), [-60, 4, -30]],
    ['glide', 1.4, () => release(), [0, 2, -24]],
  ];
  function release() {
    state.hooks.left.active = state.hooks.right.active = false;
  }
  let i = -1;
  let clock = 0;
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    clock -= dt;
    if (clock <= 0) {
      i = (i + 1) % beats.length;
      clock = beats[i][1];
      state.grounded = !!beats[i][4];
      beats[i][2]?.();
      label.textContent = beats[i][0];
    }
    goal.fromArray(beats[i][3]);
    state.velocity.lerp(goal, 1 - Math.exp(-4 * dt));
    if (state.grounded) state.velocity.y = 0;
    state.burst = Math.max(0, state.burst - dt * 1.6);
    step(dt);
    aimCamera(params.get('view') || 'game', innerWidth / innerHeight);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
