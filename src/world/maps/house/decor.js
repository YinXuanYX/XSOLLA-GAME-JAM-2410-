import * as THREE from 'three';
import { made } from '../../../core/made.js';
import { ATMOS } from '../../../render/atmosphere.js';
import { Pass, target } from '../../../render/pass.js';
import { Beams, Garden, greatWindow, readyGarden } from './air.js';
import { artSheet } from './art.js';
import { yard } from './garden/shade.js';
import { Yard, readyYard } from './garden/view.js';
import { house } from './rooms.js';
import { roomMaterial, shared } from './material.js';
import { Moving } from './moving.js';
import { GROUND, HALL, IRIS, KITCHEN, LOFT, PARLOUR, SEEN, UP, roomAt } from './plan.js';
import { drawStuff, readyStuff } from './stuff.js';

// Haze never hides a wall. Rings and lanterns keep to the usual distances.
const OPEN = [5000, 6000, 0];
// The box each room's mirrors fold their picture onto, and where that picture is taken from.
const BOXES = {
  loft: { ...LOFT, eye: [30, UP + 84, -300] }, stairs: { min: [-230, 0, LOFT.min[2]], max: [230, LOFT.max[1], -500], eye: [0, 200, -760] }, hall: { ...HALL, eye: [-250, 66, -940] },
  kitchen: { ...KITCHEN, eye: [-560, 104, -1230] }, parlour: { ...PARLOUR, eye: [-790, 92, -1650] }, garden: { min: [-3000, GROUND, -5400], max: [1500, 1600, -2060], eye: [-880, 90, -2200] },
};
const light = new URL('./light.webp', import.meta.url).href, sun = new URL('./sun.webp', import.meta.url).href;
export function preload(q, request) { request(light, 'fetch'); request(sun, 'fetch'); }
let built = null, stack = null, fine = false;

// Two pictures in one: light from all around in the colours, and how much sun gets there in the last channel.
const JOIN = 'varying vec2 vUv; uniform sampler2D tLight, tSun; void main() { gl_FragColor = vec4(texture2D(tLight, vUv).rgb, texture2D(tSun, vUv).r); }';
// Unpacked away from the page, so that it never has to wait for a picture.
const load = (url) => new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).loadAsync(url).then((image) => { const t = new THREE.Texture(image); Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true }); return t; });

export class Decor {
  constructor(level) {
    this.level = level;
    this.iris = 1;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    built = made('house', house);
    // Each room is a list of meshes, drawn only when they are in sight.
    this.rooms = Object.fromEntries(Object.entries(built.parts).map(([name, parts]) => [name, parts.map((geometry) => {
      const mesh = new THREE.Mesh(geometry, roomMaterial(name, BOXES[name]));
      mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = name;
      this.root.add(mesh);
      return mesh;
    })]));
    const shell = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(built.blind, 3));
    this.shell = new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
    Object.assign(this.shell, { castShadow: true, matrixAutoUpdate: false, name: 'shell' });
    this.root.add(this.shell);
    this.beams = new Beams();
    this.garden = new Garden();
    this.window = greatWindow();
    this.moving = new Moving(level);
    this.yard = new Yard(level);
    this.root.add(this.window, this.garden.mesh, this.moving.root, this.yard.root);
    this.fx.add(this.beams.mesh, this.moving.fx, this.yard.fx);
    // The worker that builds the map ahead of time has no pictures to show.
    if (typeof document === 'undefined') return;
    shared.tArt.value ??= artSheet();
    this.ready = Promise.all([load(light), load(sun)]).then((pair) => { this.pair = pair; })
      .catch((error) => console.warn('Small Wonder lighting unavailable', error));
  }

  // What the page would have to wait for in its first picture. The game asks for it while the map is still covered.
  prepare(renderer) { return Promise.all([this.ready, readyStuff(renderer), readyGarden(renderer), readyYard(renderer)]); }

  setQuality(q) {
    this.light = Boolean(q.light);
    for (const { geometry: g } of Object.values(this.rooms).flat()) g.setDrawRange(g.userData.start, this.light ? g.userData.main : g.userData.all);
    this.near = q.lod < Infinity ? q.distance : 0;
    this.beams.setQuality(q);
    this.moving.setQuality(q);
    this.yard.setQuality(q);
    this.#air(false);
  }

  #air(open) { ATMOS.uRange.value.set(open ? OPEN : this.near ? [this.near * 0.56, this.near, 0] : [6000 * 0.56, 6000, 0]); }

  // The light picture goes to the graphics card once it has arrived, and the materials are drawn there.
  #light(renderer) {
    const [a, b] = this.pair, was = renderer.getRenderTarget();
    this.pair = null;
    this.baked = target(built.wide, built.high, { type: THREE.UnsignedByteType });
    const join = new Pass(JOIN, { tLight: a, tSun: b });
    join.render(renderer, this.baked);
    join.material.dispose(); a.dispose(); b.dispose();
    shared.tBaked.value = this.baked.texture;
    renderer.setRenderTarget(was);
    this.mirrored = false;
  }

  // The room you are in goes first, because it hides most of the others. Deep in the garden Low only draws the front of the
  // house, with a few panes where you would look into the parlour.
  #show(from, far = false) {
    const deep = far && this.light, seen = deep ? ['garden'] : SEEN[from];
    for (const [name, parts] of Object.entries(this.rooms)) for (const mesh of parts) { mesh.visible = mesh.geometry.drawRange.count > 0 && seen.includes(name); mesh.renderOrder = name === from ? 0 : 1; }
    this.yard.front.visible = deep;
    // From the kitchen Low only shows the painted garden.
    this.yard.root.visible = this.yard.fx.visible = SEEN[from].includes('garden') && !(this.light && from === 'kitchen');
  }

  // Hands `show` all that cannot be seen from where a race begins. The game draws it once while the map is still covered, so
  // that nothing has to go to the graphics card halfway through a race.
  unveil(show) {
    this.yard.whole(); const { tiles, rough } = this.yard.land, spare = this.light ? tiles : [rough];
    for (const root of [this.root, this.fx]) root.traverse((o) => { if (!spare.includes(o)) show(o); });
  }

  // Takes a picture all round from the middle of every room, for whatever shines in it.
  #mirror(pipeline) {
    const { renderer, scene } = pipeline, was = renderer.getRenderTarget(), hidden = [], pmrem = new THREE.PMREMGenerator(renderer), camera = new THREE.CubeCamera(2, 4000, null);
    this.moving.root.visible = false; this.yard.whole();
    for (const o of scene.children) if (o.visible && !o.isLight && o !== this.root.parent && !(o.isMesh && o.renderOrder === 900)) { o.visible = false; hidden.push(o); }
    for (const o of this.root.parent.children) if (o.visible && o !== this.root) { o.visible = false; hidden.push(o); }
    this.mirrors?.forEach((m) => m.dispose());
    this.cubes = {}; this.mirrors = Object.entries(this.rooms).flatMap(([name, [{ material }]]) => {
      const cube = camera.renderTarget = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
      this.#show(name); camera.position.set(...BOXES[name].eye); camera.updateMatrixWorld(true);
      camera.update(renderer, scene);
      const picture = pmrem.fromCubemap(cube.texture);
      material.userData.env = picture.texture;
      this.cubes[name] = cube.texture;
      return [picture, cube];
    });
    for (const [{ material: m }] of Object.values(this.rooms)) { m.envMap = m.userData.env; m.userData.room.uMirror.value = 1; }
    for (const o of hidden) o.visible = true;
    this.moving.root.visible = true; this.moving.mirror(this.cubes);
    pmrem.dispose(); renderer.setRenderTarget(was);
    this.mirrored = true;
  }

  // The pond mirrors the garden and the sky, and nobody who flies there.
  #pond({ renderer, scene }) {
    const hidden = [], hide = (list, keep) => { for (const o of list) if (o.visible && !keep.includes(o)) { o.visible = false; hidden.push(o); } }, seen = this.yard.root.visible; this.yard.root.visible = true;
    hide(scene.children, [this.root.parent, ...scene.children.filter((o) => o.isLight)]); hide(this.root.parent.children, [this.root]); hide(this.root.children, [this.yard.root, this.garden.mesh]);
    this.yard.mirror(renderer, scene); for (const o of hidden) o.visible = true; this.yard.root.visible = seen;
  }

  update(dt, time, run, camera, pipeline) {
    this.#air(true);
    if (!stack || (!fine && !this.light)) { stack?.dispose(); fine = !this.light; stack = drawStuff(pipeline.renderer, fine ? 1024 : 512); shared.tStuff.value = stack.texture; }
    this.garden.paint(pipeline.renderer, this.light ? 256 : 512);
    if (this.pair) this.#light(pipeline.renderer);
    if (!this.yard.drawn) this.yard.draw(pipeline.renderer);
    this.beams.update(pipeline);
    this.moving.update(dt, time, run, camera);
    // Coming out into the garden dazzles for a moment, then the eye gets used to it.
    const { position: eye } = camera, here = roomAt(eye), door = Math.min(1, Math.max(0, (PARLOUR.min[2] + 90 - eye.z) / 110)), want = here === 'parlour' ? IRIS.parlour + (IRIS.garden - IRIS.parlour) * door : IRIS[here];
    this.iris += (want - this.iris) * (dt && this.here ? 1 - Math.exp(-dt * (want < this.iris ? 5 : 3)) : 1);
    this.outside = here === 'garden' ? 1 : here === 'parlour' ? door * 0.6 : 0;
    this.#show(this.here = here, eye.z < PARLOUR.min[2] - 700); if (this.yard.root.visible) this.yard.update(dt, time, run, camera, pipeline);
    this.garden.uniforms.uFade.value.set(this.yard.root.visible ? 1 : 0, here === 'garden' ? 1 : 0);
    // On Low the eye works in the shaders: what they write is cut off at white.
    shared.uEye.value = yard.uEye.value = pipeline.light ? this.iris : 1;
    (pipeline.light ? pipeline.finish : pipeline.final).uniforms.uExposure.value = pipeline.mood.exposure * (pipeline.light ? 1 : this.iris);
    if (this.baked && !this.mirrored && !this.light) this.#mirror(pipeline);
    if (!this.yard.seen) this.#pond(pipeline);
  }

  dispose() {
    this.#air(false);
    this.mirrors?.forEach((m) => m.dispose());
    this.baked?.dispose();
    this.beams.dispose();
    this.moving.dispose();
    this.garden.dispose();
    this.yard.dispose();
    this.shell.geometry.dispose();
    this.shell.material.dispose();
    this.window.geometry.dispose();
    this.window.material.dispose();
  }
}
