import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { Pass, target } from '../../../render/pass.js';
import light from './light.webp';
import sun from './sun.webp';
import { Beams, Garden, greatWindow } from './air.js';
import { artSheet } from './art.js';
import { house } from './rooms.js';
import { roomMaterial, shared } from './material.js';
import { GROUND, HALL, HIGH, KITCHEN, LOFT, PARLOUR, UP } from './plan.js';
import { drawStuff } from './stuff.js';

// Haze never hides a wall. Rings and lanterns keep to the usual distances.
const OPEN = [5000, 6000, 0];
// The box each room's mirrors fold their picture onto, and where that picture is taken from.
const BOXES = {
  loft: { ...LOFT, eye: [30, UP + 84, -300] }, stairs: { min: [-230, 0, LOFT.min[2]], max: [230, LOFT.max[1], -500], eye: [0, 200, -760] }, hall: { ...HALL, eye: [-250, 66, -940] },
  kitchen: { ...KITCHEN, eye: [-560, 104, -1230] }, parlour: { ...PARLOUR, eye: [-790, 92, -1650] }, garden: { min: [-3000, GROUND, -4000], max: [1500, 1600, -2060], eye: [-880, 90, -2200] },
};
let built = null, stack = null;

// Two pictures in one: light from all around in the colours, and how much sun gets there in the last channel.
const JOIN = 'varying vec2 vUv; uniform sampler2D tLight, tSun; void main() { gl_FragColor = vec4(texture2D(tLight, vUv).rgb, texture2D(tSun, vUv).r); }';
const load = (url) => new THREE.ImageLoader().loadAsync(url).then((image) => { const t = new THREE.Texture(image); Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true }); return t; });

export class Decor {
  constructor(level) {
    this.level = level;
    this.iris = 1;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    built ??= house();
    this.rooms = Object.fromEntries(Object.entries(built.rooms).map(([name, geometry]) => {
      const mesh = new THREE.Mesh(geometry, roomMaterial(name, BOXES[name]));
      mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = name;
      this.root.add(mesh);
      return [name, mesh];
    }));
    const shell = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(built.blind, 3));
    this.shell = new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
    Object.assign(this.shell, { castShadow: true, matrixAutoUpdate: false, name: 'shell' });
    this.root.add(this.shell);
    this.beams = new Beams();
    this.garden = new Garden();
    this.window = greatWindow();
    this.root.add(this.window, this.garden.mesh);
    this.fx.add(this.beams.mesh);
    shared.tArt.value ??= artSheet();
    this.ready = Promise.all([load(light), load(sun)]).then((pair) => { this.pair = pair; });
  }

  setQuality(q) {
    this.light = Boolean(q.light);
    this.near = q.lod < Infinity ? q.distance : 0;
    this.beams.setQuality(q);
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

  // Takes a picture all round from the middle of every room, for whatever shines in it.
  #mirror(pipeline) {
    const { renderer, scene } = pipeline, was = renderer.getRenderTarget(), hidden = [], pmrem = new THREE.PMREMGenerator(renderer), cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), camera = new THREE.CubeCamera(2, 4000, cube);
    for (const o of scene.children) if (o.visible && !o.isLight && o !== this.root.parent && !(o.isMesh && o.renderOrder === 900)) { o.visible = false; hidden.push(o); }
    for (const o of this.root.parent.children) if (o.visible && o !== this.root) { o.visible = false; hidden.push(o); }
    this.mirrors?.forEach((m) => m.dispose());
    this.mirrors = Object.entries(this.rooms).map(([name, mesh]) => {
      camera.position.set(...BOXES[name].eye); camera.updateMatrixWorld(true);
      camera.update(renderer, scene);
      const picture = pmrem.fromCubemap(cube.texture);
      mesh.userData.env = picture.texture;
      return picture;
    });
    for (const mesh of Object.values(this.rooms)) { mesh.material.envMap = mesh.userData.env; mesh.material.userData.room.uMirror.value = 1; }
    for (const o of hidden) o.visible = true;
    cube.dispose(); pmrem.dispose(); renderer.setRenderTarget(was);
    this.mirrored = true;
  }

  update(dt, time, run, camera, pipeline) {
    this.#air(true);
    if (!stack) { stack = drawStuff(pipeline.renderer, 1024); shared.tStuff.value = stack.texture; }
    this.garden.paint(pipeline.renderer, this.light ? 256 : 512);
    if (this.pair) this.#light(pipeline.renderer);
    this.beams.update(pipeline);
    // Coming out into the garden dazzles for a moment, then the eye gets used to it.
    const outside = Math.min(1, Math.max(0, (PARLOUR.min[2] + 60 - camera.position.z) / 200)) * (camera.position.y < 230 ? 1 : 0), want = 1 - 0.46 * outside;
    this.iris += (want - this.iris) * (dt ? 1 - Math.exp(-dt * (want < this.iris ? 2.2 : 4)) : 1);
    (pipeline.light ? pipeline.finish : pipeline.final).uniforms.uExposure.value = pipeline.mood.exposure * this.iris;
    if (this.baked && !this.mirrored && !this.light) this.#mirror(pipeline);
  }

  dispose() {
    this.#air(false);
    this.mirrors?.forEach((m) => m.dispose());
    this.baked?.dispose();
    this.beams.dispose();
    this.garden.dispose();
    this.shell.geometry.dispose();
    this.shell.material.dispose();
    this.window.geometry.dispose();
    this.window.material.dispose();
  }
}
export { HIGH };
