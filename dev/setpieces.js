// URL params
//   piece = whale | airship | birds | colossus | all
//   view  = named view below, or az,el,dist[,x,y,z] in degrees and metres. az 0 looks at the front.
//   grid  = views joined by "|", rendered as a contact sheet. view@7 renders that view at 7 seconds
//   time  = freeze the clock at this many seconds. Without it the clock runs and the mouse orbits.
//   mood  = dawn | storm | night renders under the game's own sky, light and fog instead
//   night = 1, sun = azimuth,elevation, fov, wire = 1, collider = 1, info = 0
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Atmosphere, MOODS } from '../src/render/atmosphere.js';
import { createWhale, createAirship, createBirds, createColossus } from '../src/world/setpieces.js';

const q = new URLSearchParams(location.search);
const night = q.get('night') === '1';
const piece = q.get('piece') || 'all';
const frozen = q.has('time') ? Number(q.get('time')) : null;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = night ? 1.15 : 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(Number(q.get('fov') || 50), 1, 0.3, 6000);

const [sunAz, sunEl] = (q.get('sun') || (night ? '-55,38' : '-48,24')).split(',').map(Number);
const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - sunEl), THREE.MathUtils.degToRad(180 - sunAz));

const skyUniforms = {
  uSun: { value: sunDir },
  uNight: { value: night ? 1 : 0 },
};
const SKY = /* glsl */ `
uniform vec3 uSun; uniform float uNight;
varying vec3 vDir;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<6;i++){ s+=a*n2(p); p=p*2.03+7.1; a*=.5; } return s; }
vec3 sky(vec3 d){
  float mu = max(dot(d, uSun), 0.);
  float h = max(d.y, 0.);
  vec3 day = mix(vec3(.98,.80,.62), vec3(.20,.42,.82), 1. - exp(-h * 4.2));
  day = mix(day, vec3(.09,.22,.58), smoothstep(.3, 1., h));
  day += vec3(1.,.62,.3) * (pow(mu, 6.) * .32 + pow(mu, 64.) * .6 + smoothstep(.9994,.9998,mu) * 40.);
  vec3 nt = mix(vec3(.055,.09,.17), vec3(.008,.014,.04), 1. - exp(-h * 4.));
  nt += vec3(.35,.5,.8) * (pow(mu, 12.) * .06 + pow(mu, 200.) * .25 + smoothstep(.9995,.9997,mu) * 5.);
  vec2 g = d.xz / (abs(d.y) + .25) * 90.;
  nt += step(.9965, h2(floor(g))) * smoothstep(.4, .0, length(fract(g) - .5)) * smoothstep(0., .3, d.y) * .9;
  vec3 c = mix(day, nt, uNight);
  if (d.y < 0.) {
    vec2 p = d.xz / (-d.y + .02) * 1.4;
    float n = fbm(p) , m = fbm(p + uSun.xz * .22);
    vec3 cl = mix(vec3(.42,.46,.62), vec3(1.25,1.02,.82), clamp(.5 + (n - m) * 3.2, 0., 1.));
    cl = mix(cl, vec3(.05,.075,.13) * (1. + 3. * clamp(.4 + (n - m) * 3., 0., 1.)), uNight);
    c = mix(c, cl, smoothstep(0., -.16, d.y) * .9);
  }
  return c;
}`;
const skyMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  depthTest: false,
  fog: false,
  toneMapped: false,
  uniforms: skyUniforms,
  vertexShader: `varying vec3 vDir; void main(){ vDir = (modelMatrix * vec4(position, 0.)).xyz; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); gl_Position = p; }`,
  fragmentShader: `${SKY} void main(){ gl_FragColor = vec4(min(sky(normalize(vDir)), vec3(30.)), 1.); }`,
});
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 32), skyMaterial);
skyMesh.renderOrder = -10;
skyMesh.frustumCulled = false;
scene.add(skyMesh);

const envScene = new THREE.Scene();
const envSky = skyMesh.clone();
envSky.material = skyMaterial.clone();
envSky.material.uniforms = skyUniforms;
envSky.material.fragmentShader = `${SKY} void main(){ gl_FragColor = vec4(min(sky(normalize(vDir)), vec3(3.)), 1.); }`;
envScene.add(envSky);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(envScene, 0, 1, 3000).texture;

scene.fog = new THREE.FogExp2(night ? 0x182236 : 0xd9c3b0, night ? 0.0011 : 0.0009);

const sun = new THREE.DirectionalLight(night ? 0x9db8ff : 0xffd2a0, night ? 1.1 : 4.2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.12;
scene.add(sun, sun.target);

const mood = MOODS[q.get('mood')];
let atmosphere = null;
if (mood) {
  scene.remove(sun, sun.target, skyMesh);
  atmosphere = new Atmosphere(scene, renderer);
  atmosphere.setMood(mood);
  renderer.toneMappingExposure = mood.exposure;
}

const D = { whale: 60, airship: 32, birds: 65, colossus: 58, all: 130 }[piece];
const centre = new THREE.Vector3(0, { colossus: 38, airship: 0 }[piece] ?? 0, 0);
Object.assign(sun.shadow.camera, { left: -D, right: D, top: D, bottom: -D, near: 10, far: 600 });
sun.position.copy(centre).addScaledVector(sunDir, 300);
sun.target.position.copy(centre);

// Stand-in for the game's stone. Triplanar grain and bump over the vertex colour.
function previewStone() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vP;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float grain(vec3 p){ return n3(p*.9)*.5 + n3(p*2.3)*.28 + n3(p*6.1)*.13 + n3(p*15.)*.05; }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat gr = grain(vP); diffuseColor.rgb *= .72 + .6 * gr;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 e = vec3(.05, 0., 0.); vec3 g = vec3(grain(vP+e.xyy), grain(vP+e.yxy), grain(vP+e.yyx)) - gr; g = (g / .05) * .28; g -= dot(g, inverseTransformDirection(normal, viewMatrix)) * inverseTransformDirection(normal, viewMatrix); normal = normalize(normal - (viewMatrix * vec4(g, 0.)).xyz); }`);
  };
  return m;
}

const pieces = [];
const lines = [];
const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
function add(name, make, place = [0, 0, 0]) {
  const t0 = performance.now();
  const p = make();
  const ms = performance.now() - t0;
  if (p.geometry) p.object3D = new THREE.Mesh(p.geometry, p.material || previewStone());
  p.object3D.position.set(...place);
  let total = 0, calls = 0;
  p.object3D.traverse((o) => {
    if (o.isMesh || o.isPoints) {
      calls++;
      total += tris(o.geometry) * (o.geometry.instanceCount && o.geometry.instanceCount !== Infinity ? o.geometry.instanceCount : o.isInstancedMesh ? o.count : 1);
      if (p.geometry) o.castShadow = o.receiveShadow = true;
      if (q.get('wire') === '1') o.material.wireframe = true;
    }
  });
  scene.add(p.object3D);
  if (q.get('collider') && p.collider) {
    const c = new THREE.Mesh(p.collider, new THREE.MeshNormalMaterial({ side: THREE.DoubleSide, flatShading: true }));
    c.position.set(...place);
    scene.add(c);
    p.object3D.visible = q.get('collider') !== 'only';
  }
  lines.push(`${name}: ${total} tris, ${calls} draws${p.collider ? `, collider ${tris(p.collider)}` : ''}, ${ms.toFixed(0)} ms`);
  pieces.push(p);
}
const want = (n) => piece === n || piece === 'all';
if (want('whale')) add('whale', createWhale, piece === 'all' ? [-70, 60, -30] : [0, 0, 0]);
if (want('airship')) add('airship', createAirship, piece === 'all' ? [70, 40, 30] : [0, 0, 0]);
if (want('birds')) add('birds', () => createBirds(Number(q.get('count') || 60)), piece === 'all' ? [20, 90, 40] : [0, 0, 0]);
if (want('colossus')) add('colossus', createColossus);
if (q.get('info') !== '0') document.getElementById('info').textContent = lines.join('\n');
window.STATS = lines;

const VIEWS = {
  whale: {
    far: [-52, 10, 170], front: [-14, 2, 80, 0, -2, -10], side: [-90, 0, 105], below: [-50, -38, 80], above: [-130, 38, 95],
    near: [-48, 4, 30, 0, 0, -30], eye: [-78, 0, 13, -8, -1, -24], back: [-155, 14, 85], tail: [-150, 16, 32, 0, 2, 34], fin: [-80, 30, 34, -14, -8, -8],
  },
  airship: {
    far: [-55, 8, 100], front: [-18, -2, 46], side: [-90, 0, 56], below: [-45, -35, 46], above: [-140, 35, 50], stern: [-160, 2, 26, 0, -8, 12],
    near: [-60, -5, 20, 0, -8, -6], deck: [-140, 22, 16, 0, -6, 0], back: [-150, 6, 52], far2: [-70, 3, 200],
  },
  birds: { far: [-40, 5, 130], near: [-40, 0, 30], side: [-90, 0, 80], below: [0, -50, 70] },
  colossus: {
    far: [-30, 0, 200], front: [0, 0, 110], side: [-90, 0, 110], back: [170, 5, 110], q: [35, -8, 100], below: [-22, -20, 62, 0, 48, 0],
    face: [-14, -4, 26, 0, 67, 3], face2: [28, 2, 24, 0, 67, 3], hand: [-30, 0, 26, -20, 66, 6], base: [-30, 14, 46, 0, 12, 0], chest: [20, 4, 40, 0, 48, 0],
  },
  all: { far: [-30, 4, 260, 0, 60, 0] },
}[piece];

function place(view) {
  const v = VIEWS[view] || view.split(',').map(Number);
  const az = THREE.MathUtils.degToRad(v[0]), el = THREE.MathUtils.degToRad(v[1]);
  const front = piece === 'colossus' ? 1 : -1;
  const target = v.length > 3 ? new THREE.Vector3(v[3], v[4], v[5]) : centre;
  camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), front * Math.cos(az) * Math.cos(el)).multiplyScalar(v[2]).add(target);
  camera.lookAt(target);
  return target;
}

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.6, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function size(w, h) {
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
function tick(dt, t) {
  for (const p of pieces) p.update?.(dt, t);
}

if (q.has('grid')) {
  const views = q.get('grid').split('|');
  const cols = views.length > 4 ? 3 : views.length > 1 ? 2 : 1, rows = Math.ceil(views.length / cols);
  const w = Math.floor(innerWidth / cols), h = Math.floor(innerHeight / rows);
  size(w, h);
  const sheet = document.createElement('canvas');
  sheet.width = innerWidth;
  sheet.height = innerHeight;
  const ctx = sheet.getContext('2d');
  views.forEach((v, i) => {
    const [view, at] = v.split('@');
    place(view);
    tick(0.016, Number(at ?? frozen ?? 3));
    camera.updateMatrixWorld();
    atmosphere?.update(0.016, 3, camera, centre);
    composer.render();
    ctx.drawImage(renderer.domElement, (i % cols) * w, Math.floor(i / cols) * h);
  });
  renderer.domElement.replaceWith(sheet);
} else {
  size(innerWidth, innerHeight);
  const target = place(q.get('view') || 'far');
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  addEventListener('resize', () => size(innerWidth, innerHeight));
  const clock = new THREE.Clock();
  let t = frozen ?? 0;
  window.setTime = (v) => { t = v; };
  let frames = 0, since = performance.now();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (frozen === null) t += dt;
    tick(dt, t);
    controls.update();
    camera.updateMatrixWorld();
    atmosphere?.update(dt, t, camera, centre);
    composer.render();
    if (++frames === 60) {
      window.FPS = 60000 / (performance.now() - since);
      frames = 0;
      since = performance.now();
    }
  });
}
window.READY = true;
