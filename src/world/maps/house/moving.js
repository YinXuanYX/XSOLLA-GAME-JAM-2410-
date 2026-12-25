import * as THREE from 'three';
import { made } from '../../../core/made.js';
import { ATMOS } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { Joiner, M, TAU, V, pose } from './kit.js';
import { SUN_GLSL } from './daylight.js';
import { Draught } from './draught.js';
import { MARBLES, RADIUS } from './marbles.js';
import { reach } from './piano.js';
import { GROUND, KITCHEN, PARLOUR, PIANO, SUN, TOASTER, UP, roomAt } from './plan.js';
import { STRINGS, lineOf, trolley } from './strings.js';
import { DRUM, LOOP } from './toys.js';
import { BEECH, BLUE, GREEN, IVORY, RED, YELLOW } from './things.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), LIFT = new THREE.Vector3(0, 1, 0), TO_SUN = new THREE.Vector3(...SUN);

// Something built with the kit that moves, so it carries plain colours and takes the light of the moment.
function bare(draw) {
  const k = new Joiner(true); draw(k);
  const g = k.geometry(k.charts.map(() => [0, 0]), 64, 64), { aCol } = g.attributes, c = new Float32Array(aCol.count * 3);
  for (let i = 0; i < aCol.count; i++) for (let j = 0; j < 3; j++) c[i * 3 + j] = aCol.array[i * 4 + j] ** 2 / 65025;
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  for (const key of ['uv', 'aMat', 'aCol', 'aLight']) g.deleteAttribute(key);
  return g;
}

// ---- marbles ----

const MARBLE = {
  vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  // The eye looks through the glass: the ray bends on its way in, meets the coloured vanes and shows the room upside down.
  fragmentShader: /* glsl */ `
    varying vec3 vW; uniform samplerCube tRoom; uniform float uCube, uSunny; uniform mat3 uSpin; uniform vec3 uHeart, uA, uB;
    ${SUN_GLSL}
    vec3 plainRoom(vec3 d) { vec3 c = mix(vec3(0.20, 0.115, 0.06), vec3(0.66, 0.58, 0.47), smoothstep(-0.35, 0.45, d.y)); float w = max(dot(d, normalize(vec3(0.62, 0.36, -0.70))), 0.0); return c + vec3(2.4, 2.0, 1.5) * smoothstep(0.90, 0.95, w); }
    vec3 about(vec3 d) {
      #ifdef LIGHT
        return plainRoom(d);
      #else
        return mix(plainRoom(d), textureCube(tRoom, d * vec3(-1.0, 1.0, 1.0)).rgb, uCube);
      #endif
    }
    void main() {
      vec3 v = normalize(vW - cameraPosition), n = normalize(vW - uHeart); float facing = clamp(-dot(v, n), 0.0, 1.0), rim = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
      vec3 bent = refract(v, n, 0.66), seen = vec3(0.0), r = reflect(v, n); float way = -2.0 * dot(n, bent), clear = 1.0;
      #ifdef LIGHT
        const int STEPS = 6;
      #else
        const int STEPS = 22;
      #endif
      float hop = way / float(STEPS);
      for (int i = 0; i < STEPS; i++) {
        vec3 q = uSpin * (n + bent * hop * (float(i) + 0.5)); float out_ = length(q.xz), a = atan(q.z, q.x) + q.y * 1.9, wide = 0.70 * sqrt(max(0.0, 1.0 - q.y * q.y * 1.12));
        // Three ribbons twist round the middle, each with a thread of white along its edge.
        float vane = smoothstep(0.80, 0.93, cos(a * 3.0)) * smoothstep(wide, wide - 0.07, out_), edge = smoothstep(wide - 0.20, wide - 0.10, out_);
        float which = mod(floor(a / 2.0943951 + 0.5), 3.0); vec3 c = which < 0.5 ? uA : which < 1.5 ? uB : mix(uA, vec3(0.92, 0.90, 0.84), 0.75); c = mix(c, vec3(0.94, 0.92, 0.86), edge * 0.7);
        float thick = 1.0 - exp(-vane * hop * 13.0); float lit = 0.62 + 0.38 * n.y + 0.9 * uSunny; seen += c * lit * thick * clear; clear *= 1.0 - thick;
      }
      vec3 gone = refract(bent, -normalize(n + bent * way), 1.5); if (dot(gone, gone) < 0.01) gone = bent;
      vec3 c = seen + about(gone) * vec3(0.88, 0.97, 0.93) * clear; c = mix(c, about(r), rim);
      // The sun in it, and the glow it gathers on the far side.
      c += SUN_E * uSunny * (1.6 * smoothstep(0.9975, 0.9992, dot(r, SUN_DIR)) + 0.10 * pow(max(dot(bent, SUN_DIR), 0.0), 8.0));
      gl_FragColor = vec4(c, 1.0);
    }`,
};
// The colours of the medal each one rolls for. The author's has both hooks in it.
const VANES = { author: [[0.95, 0.045, 0.075], [0.03, 0.20, 0.95]], gold: [[1.0, 0.56, 0.03], [1.0, 0.76, 0.16]], silver: [[0.60, 0.68, 0.78], [0.86, 0.90, 0.94]], bronze: [[0.62, 0.20, 0.05], [0.82, 0.38, 0.13]] };

// Under a marble on the floor: its shadow, and the light it has gathered in the middle of that.
const SPOT = {
  vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    varying vec2 vP; uniform vec3 uA, uB; uniform float uSunny, uOn; ${SUN_GLSL}
    void main() {
      vec2 s = normalize(-SUN_DIR.xz), q = vec2(dot(vP, s), dot(vP, vec2(-s.y, s.x))); float touch = smoothstep(6.5, 0.0, length(vP)), far = length((q - vec2(11.4, 0.0)) / vec2(7.4, 3.4)), bright = exp(-far * far * 1.7), core = exp(-far * far * 9.0);
      vec3 glow = (mix(uA, uB, 0.5 + 0.5 * sin(q.x * 0.9 + q.y)) * bright * 1.5 + vec3(1.0, 0.86, 0.62) * core * 1.8) * uSunny; float dark = 0.62 * touch * touch; gl_FragColor = vec4(glow * uOn, dark * uOn);
    }`,
};

// ---- the rest ----

// A page from an exercise book, folded into a dart. Its nose points along -z.
const dart = (k) => {
  const page = [0.80, 0.79, 0.73], back = [0.70, 0.70, 0.67], ink = [0.30, 0.42, 0.68];
  k.use(M.PAPER, { tint: page });
  for (const s of [-1, 1]) {
    const wing = [[s * 0.35, 0.9, -9], [s * 0.6, 0.9, 7.5], [s * 7.4, 2.2, 7.5], [s * 2.4, 1.2, -3.4]], order = s > 0 ? [0, 1, 2, 3] : [0, 3, 2, 1];
    k.use(M.PAPER, { tint: page }); k.face(...order.map((i) => wing[i]), { twoSided: true });
    k.use(M.PAPER, { tint: back }); k.patch([[[0, -2.6, 7.5], [0, -1.0, -9]], [[s * 0.6, 0.9, 7.5], [s * 0.35, 0.9, -9]]], { twoSided: true });
    // The lines of the page, and the red one down its margin.
    for (let i = 0; i < 7; i++) { const x = 1.2 + i * 0.86, z = -9 + (x - 0.35) * 2.9, y = 0.98 + (x / 7.4) * 1.3; k.use(M.PAPER, { tint: i === 5 ? [0.72, 0.12, 0.10] : ink }); const a = [s * x, y, 7.4], b = [s * (x + 0.10), y + 0.02, 7.4], c = [s * (x + 0.10), y + 0.02, Math.max(z, -8.4)], d = [s * x, y, Math.max(z, -8.4)]; k.face(...(s > 0 ? [a, b, c, d] : [b, a, d, c]), { twoSided: true }); }
  }
};

const toast = (k) => {
  const shape = (s) => Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU, x = Math.cos(a), y = Math.sin(a); return [Math.sign(x) * Math.abs(x) ** 0.5 * 6.2 * s, Math.sign(y) * Math.abs(y) ** (y > 0 ? 0.72 : 0.35) * 5.6 * s]; });
  for (const [s, z, flip] of [[1, 0.9, false], [1, -0.9, true]]) { k.use(M.RUG, { tint: [0.56, 0.30, 0.10] }); k.sheet(shape(0.90 * s), [], (x, y) => [x, y, z * 1.02], { flip }); k.use(M.RUG, { tint: [0.30, 0.125, 0.035] }); k.sheet(shape(s), [], (x, y) => [x, y, z], { flip }); }
  k.use(M.RUG, { tint: [0.24, 0.095, 0.028] }); k.skin([shape(1), shape(1)].map((r, j) => r.map(([x, y]) => [x, y, j ? 0.9 : -0.9])), { crease: 9 });
};

// A wooden train: an engine and what it pulls. Everything runs along -z, on wheels in the two grooves of the rails.
const paint = (k, tint) => k.use(M.WOOD, { tint });
const wheels = (k, zs, r = 2.5) => { for (const z of zs) for (const s of [-1, 1]) k.within(pose(s * 3.9, r + 0.7, z, 0, 0, Math.PI / 2), () => { paint(k, RED); k.turned([[0.01, -0.6], [r, -0.6], [r, 0.6], [0.01, 0.6]], 16); paint(k, BEECH); k.turned([[0.01, -0.8], [0.7, -0.8], [0.7, 0.8], [0.01, 0.8]], 8); }); };
const engine = (k) => {
  paint(k, BEECH); k.box(0, 3.4, 0, 7, 2.2, 21, { bevel: 0.5 }); wheels(k, [-7, 0, 7]);
  k.within(pose(0, 9.2, -3.2, 0, Math.PI / 2, 0), () => { paint(k, GREEN); k.turned([[0.01, -7.6], [3.0, -7.6], [3.6, -7.0], [3.6, 6.4], [0.01, 6.4]], 24); paint(k, YELLOW); for (const y of [-4, 2]) k.turned([[3.62, y], [3.75, y + 0.2], [3.75, y + 1], [3.62, y + 1.2]], 24); });
  paint(k, RED); k.box(0, 5.6, 7, 7.4, 8.6, 6.4, { bevel: 0.4 }); paint(k, BEECH); k.box(0, 14.2, 6.6, 9, 1.4, 8.6, { bevel: 0.5 });
  k.at(0, 12.2, -8, 0, () => { paint(k, RED); k.turned([[1.1, 0], [1.1, 3], [1.9, 5], [1.9, 5.8], [1.2, 5.8]], 14); }); k.at(0, 12.4, -2, 0, () => { paint(k, YELLOW); k.turned([[1.4, 0], [1.4, 0.9], [0.8, 1.9], [0.01, 2.1]], 14); });
};
const wagon = (tint, load) => (k) => { paint(k, BEECH); k.box(0, 3.4, 0, 7, 2.0, 17, { bevel: 0.5 }); wheels(k, [-5.4, 5.4]); paint(k, tint); for (const s of [-1, 1]) { k.box(s * 3.6, 5.4, 0, 0.9, 3.4, 16, { bevel: 0.25 }); k.box(0, 5.4, s * 7.6, 6.4, 3.4, 0.9, { bevel: 0.25 }); } load(k); };
const blocks = (k) => { paint(k, YELLOW); k.box(0, 5.4, -4.2, 5.4, 5.4, 5.4, { bevel: 0.4 }); paint(k, BLUE); k.at(0.2, 5.4, 2.4, 0.3, () => k.box(0, 0, 0, 5, 5, 5, { bevel: 0.4 })); paint(k, RED); k.at(-0.3, 10.6, -1.2, 0.7, () => k.box(0, 0, 0, 4.6, 4.6, 4.6, { bevel: 0.4 })); };
const balls = (k) => { for (const [x, z, y, tint] of [[-1, -4.6, 8, RED], [1.2, -0.6, 8, IVORY], [-0.8, 3.4, 8, BLUE], [0.4, 1.4, 11.4, YELLOW]]) { paint(k, tint); k.ball(x, y, z, 2.6, 16); } };
const GAPS = [0, 22.5, 42.5];

// What shines on the things you can be thrown by, so that you find them.
const SHINE = /* glsl */ `varying vec3 vP; varying vec2 vQ; uniform float uTime, uHit[7]; uniform sampler2D tDetail;`;
const flat = (fragment, uniforms) => new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec3 vP; varying vec2 vQ; void main() { vP = position; vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SHINE + fragment });

const shapes = () => made('house moving', () => ({ dart: bare(dart), toast: bare(toast), trolleys: STRINGS.filter((s) => !s.bird).map((s) => bare((k) => trolley(k, s.drop))), train: [engine, wagon(BLUE, blocks), wagon(YELLOW, balls)].map(bare) }));
const loose = (geometry, material) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; return mesh; };
const painted = (roughness) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness });

// The wooden train, round and round on its rails.
export class Train {
  constructor() {
    this.wood = painted(0.42); this.cars = shapes().train.map((g) => loose(g, this.wood));
    // How far along the rails each of their points lies.
    this.rail = LOOP.map((p) => new THREE.Vector3(...p)); this.miles = [0];
    this.rail.forEach((p, i) => this.miles.push(this.miles[i] + p.distanceTo(this.rail[(i + 1) % this.rail.length])));
  }

  #onRails(d, out) {
    const { miles, rail } = this, all = miles.at(-1), at = ((d % all) + all) % all; let i = 0; while (miles[i + 1] < at) i++;
    return out.lerpVectors(rail[i], rail[(i + 1) % rail.length], (at - miles[i]) / (miles[i + 1] - miles[i]));
  }

  update(now) { this.cars.forEach((mesh, i) => { const d = GAPS[i] - now * 30; this.#onRails(d + 7, _a); this.#onRails(d - 7, _b); mesh.matrix.makeRotationY(Math.atan2(_a.x - _b.x, _a.z - _b.z)).setPosition(_a.add(_b).multiplyScalar(0.5)); mesh.matrixWorldNeedsUpdate = true; }); }
  set visible(on) { for (const mesh of this.cars) mesh.visible = on; }
  dispose() { for (const { geometry } of this.cars) geometry.dispose(); this.wood.dispose(); }
}

// Two slices that jump out of the toaster and drop back in. Its slots glow while it works.
export class Toast {
  constructor(level) {
    this.beat = level.pads.find((p) => p.kind === 'toaster').beat; this.dull = painted(0.92);
    this.slices = [-2.6, 2.6].map((z) => ({ z, mesh: loose(shapes().toast, this.dull) }));
    this.slots = new THREE.Mesh(new THREE.PlaneGeometry(17, 7.6).rotateX(-Math.PI / 2), flat(/* glsl */ `
      uniform float uGlow; void main() { float z = abs(abs(vP.z) - 2.6); gl_FragColor = vec4(vec3(1.0, 0.20, 0.03) * uGlow * (smoothstep(1.3, 0.7, z) * 1.6 + 0.10 * smoothstep(3.8, 0.0, z)) * smoothstep(8.6, 7.0, abs(vP.x)), 1.0); }`, { uGlow: { value: 0 } }));
    this.slots.position.set(TOASTER.x, TOASTER.y + 16.0, TOASTER.z); this.slots.rotation.y = 1.35;
  }

  // Up with a jolt, a moment in the air, and back down.
  update(now) {
    const { every, on, phase } = this.beat, t = (((now + phase) % every) + every) % every, up = t < on ? 4 * 46 * (t / on) * (1 - t / on) : 0; this.slots.material.uniforms.uGlow.value = t < on ? 0.35 : 0.35 + 0.65 * (t - on) / (every - on);
    this.slices.forEach(({ z, mesh }, i) => { _m.makeRotationY(1.35); _a.set(0, 0, z).applyMatrix4(_m); mesh.matrix.compose(_b.set(TOASTER.x + _a.x, TOASTER.y + 12.4 + up * (i ? 0.88 : 1), TOASTER.z + _a.z), _q.setFromRotationMatrix(_m).multiply(_r.setFromAxisAngle(_c.set(0, 0, 1), (i ? -1 : 1) * up * 0.006)), _c.set(1, 1, 1)); mesh.matrixWorldNeedsUpdate = true; });
  }
  set visible(on) { this.slots.visible = on; for (const { mesh } of this.slices) mesh.visible = on; }
  dispose() { this.slices[0].mesh.geometry.dispose(); this.slots.geometry.dispose(); this.slots.material.dispose(); this.dull.dispose(); }
}

export class Moving {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    const dull = this.dull = painted(0.92), brass = this.brass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.9 });
    this.shapes = shapes(); this.train = new Train(); this.toast = new Toast(level);
    const add = (geometry, material) => { const mesh = loose(geometry, material); this.root.add(mesh); return mesh; };
    this.darts = level.rides.map((plan, i) => ({ plan, i })).filter(({ plan }) => plan.kind === 'plane').map((d) => ({ ...d, mesh: add(this.shapes.dart, dull) }));
    this.root.add(...this.toast.slices.map(({ mesh }) => mesh));
    this.trolleys = this.shapes.trolleys.map((g) => add(g, brass));   // the last string is a bird, see garden/wings.js
    this.root.add(...this.train.cars);

    this.ball = new THREE.SphereGeometry(RADIUS, 40, 28); this.floor = new THREE.PlaneGeometry(56, 56).rotateX(-Math.PI / 2);
    this.marbles = MARBLES.map((which) => {
      const [a, b] = VANES[which].map((c) => new THREE.Vector3(...c)), shared = { uA: { value: a }, uB: { value: b }, uSunny: { value: 0 } };
      const glass = new THREE.ShaderMaterial({ ...MARBLE, uniforms: { ...shared, tRoom: { value: null }, uCube: { value: 0 }, uSpin: { value: new THREE.Matrix3() }, uHeart: { value: new THREE.Vector3() } } });
      const spot = new THREE.Mesh(this.floor, new THREE.ShaderMaterial({ ...SPOT, uniforms: { ...shared, uOn: { value: 0 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      this.fx.add(spot);
      return { which, i: level.rides.findIndex((r) => r.which === which), mesh: add(this.ball, glass), glass, spot, turn: new THREE.Quaternion(), was: new THREE.Vector3(1e9), sunny: 0 };
    });

    const u = this.uniforms = { uTime: { value: 0 }, uHit: { value: new Array(7).fill(-9) }, tDetail: { value: detailTexture() } };
    // Rings run in over the skin of the drum, one after the other.
    this.skin = new THREE.Mesh(new THREE.CircleGeometry(DRUM.r - 1, 40).rotateX(-Math.PI / 2).translate(DRUM.x, UP + DRUM.h + 0.4, DRUM.z), flat(/* glsl */ `
      void main() { float r = length(vQ - 0.5) * 2.0, age = uTime - uHit[0], run = fract(uTime * 0.7), ring = exp(-pow((r - 1.0 + run) * 9.0, 2.0)) * smoothstep(0.0, 0.25, run) * (1.0 - run * 0.4), hit = age > 0.0 && age < 1.2 ? exp(-age * 4.0) * (0.6 + 0.6 * cos(r * 24.0 - age * 40.0)) : 0.0;
        gl_FragColor = vec4(vec3(1.0, 0.66, 0.22) * (ring * 0.75 + hit * 1.4 + 0.10 * (1.0 - r)), 1.0); }`, u));
    // The strings of the piano hum where you may touch them, and ring when you do.
    const n = 30, x0 = -PIANO.w / 2 + 8, x1 = PIANO.w / 2 - 8, pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, end = Math.min(-64, reach(x, 12)); for (const [z, v] of [[-62, 0], [end, 1]]) { pos.push(x, 0, z); uv.push(i / n, v); } if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const sheet = this.sheet = new THREE.BufferGeometry(); sheet.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sheet.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sheet.setIndex(idx);
    this.harp = new THREE.Mesh(sheet, flat(/* glsl */ `
      void main() {
        float spot = fwidth(vP.x), wire = mix(smoothstep(0.34, 0.10, abs(fract(vP.x / 1.55) - 0.5) * 1.55), 0.22, smoothstep(0.3, 1.2, spot)), c = 0.0, ring = 0.0;
        for (int i = 0; i < 5; i++) {
          float d = vP.z + 66.0 + float(i) * 30.0, age = uTime - uHit[i + 2], call = 0.5 + 0.5 * cos((uTime * 0.55 - float(i) * 0.12) * 6.2831853); c += exp(-d * d * 0.012) * (0.22 + 0.70 * call * call * call);
          if (age > 0.0 && age < 2.4) ring += exp(-age * 2.1) * (exp(-d * d * 0.004) * 1.5 + 0.9 * exp(-pow((abs(d) - age * 170.0) * 0.06, 2.0))) * (0.75 + 0.25 * sin(vP.x * 2.0 + uTime * 60.0));
        }
        float ends = smoothstep(0.0, 0.06, vQ.y) * smoothstep(1.0, 0.94, vQ.y); gl_FragColor = vec4((vec3(1.0, 0.60, 0.20) * c + vec3(1.0, 0.84, 0.50) * ring * 1.6) * wire * ends, 1.0);
      }`, u));
    this.harp.position.set(PIANO.x, PIANO.strings + 0.7, PIANO.front);
    this.draught = new Draught(level);
    this.root.add(this.draught.scraps.mesh);
    this.fx.add(this.skin, this.harp, this.toast.slots, this.draught.bubbles);
  }

  setQuality(q) {
    for (const { glass } of this.marbles) if (Boolean(glass.defines.LIGHT) !== Boolean(q.light)) { if (q.light) glass.defines.LIGHT = 1; else delete glass.defines.LIGHT; glass.needsUpdate = true; }
    this.light = Boolean(q.light);
    this.draught.setQuality(q);
  }

  // What a marble mirrors: the picture taken in the room it is in.
  mirror(cubes) { this.cubes = cubes; this.draught.mirror(cubes.stairs); }

  update(dt, time, run, camera) {
    const { uniforms: u } = this, now = run.time ?? time;
    u.uTime.value = now;
    if (run.padAt) for (let i = 0; i < Math.min(7, run.padAt.length); i++) u.uHit.value[i] = run.padAt[i];

    this.draught.update(now, run, camera);

    for (const m of this.marbles) {
      const ride = run.rides?.[m.i], { mesh, glass, spot, turn, was } = m;
      if (!ride) { mesh.visible = spot.visible = false; continue; }
      const p = ride.position;
      // It rolls: turned about the axle across its way, by as much as it has moved.
      _a.subVectors(p, was); const far = _a.length();
      if (far > 0.0005 && far < 30) { _b.crossVectors(LIFT, _a).normalize(); turn.premultiply(_q.setFromAxisAngle(_b, far / RADIUS)).normalize(); }
      was.copy(p); mesh.matrix.makeTranslation(p.x, p.y, p.z); mesh.matrixWorldNeedsUpdate = true;
      glass.uniforms.uHeart.value.copy(p); glass.uniforms.uSpin.value.setFromMatrix4(_m.makeRotationFromQuaternion(_r.copy(turn).invert()));
      const near = p.distanceTo(camera.position) < 420, cube = this.cubes?.[roomAt(p)];
      if (cube) { glass.uniforms.tRoom.value = cube; glass.uniforms.uCube.value = 1; }
      const lit = near && !this.level.solids.blocked(p, _b.copy(p).addScaledVector(TO_SUN, 900), RADIUS + 1) ? 1 : 0; m.sunny += (lit - m.sunny) * (dt ? 1 - Math.exp(-dt * 14) : 1); glass.uniforms.uSunny.value = m.sunny;
      const ground = p.z < PARLOUR.min[2] - 40 ? GROUND : 0, on = near && p.z > -2390 && p.y < ground + RADIUS + 3; spot.visible = on; spot.material.uniforms.uOn.value = on ? 1 - Math.max(0, p.y - ground - RADIUS - 1.2) / 1.8 : 0; spot.position.set(p.x, p.y - RADIUS + 0.25, p.z);
    }

    for (const { mesh, plan, i } of this.darts) {
      const ride = run.rides?.[i]; mesh.visible = Boolean(ride && !ride.out);
      if (!mesh.visible) continue;
      const { track } = this.level; track.tangent(Math.min(ride.s + 12, plan.to), _a); track.tangent(Math.max(0, ride.s - 12), _b);
      const bank = THREE.MathUtils.clamp((_a.x * _b.z - _a.z * _b.x) * 2.2, -0.7, 0.7) + 0.10 * Math.sin(now * 2.1 + i), go = _c.copy(ride.velocity).normalize();
      _m.lookAt(V(), go, LIFT); _q.setFromRotationMatrix(_m).multiply(_r.setFromAxisAngle(_b.set(0, 0, 1), bank)).multiply(_r.setFromAxisAngle(_b.set(1, 0, 0), 0.05 * Math.sin(now * 1.7 + i)));
      mesh.matrix.compose(_a.copy(ride.position).setY(ride.position.y + 0.8 * Math.sin(now * 1.3 + i)), _q, _b.set(1, 1, 1)); mesh.matrixWorldNeedsUpdate = true;
    }

    this.toast.update(now); this.train.update(now);
    // The wheel each lantern hangs on. Yours goes where you go.
    this.trolleys.forEach((mesh, i) => { const s = STRINGS[i], line = lineOf(s), at = run.zip && this.level.course.strings.indexOf(run.zip.string) === i ? Math.min(line.length, run.zip.at) : s.along; line.at(at, _a); line.at(Math.max(0, at - 2), _b); _c.subVectors(_a, _b); mesh.matrix.makeRotationY(Math.atan2(_c.x, _c.z)).setPosition(_a); mesh.matrixWorldNeedsUpdate = true; });

    const upstairs = camera.position.y > UP - 60; this.train.visible = this.skin.visible = upstairs; this.harp.visible = !upstairs && camera.position.z < KITCHEN.min[2] + 200; this.toast.visible = !upstairs && camera.position.z > PARLOUR.min[2];
  }

  dispose() {
    for (const part of [this.draught, this.train, this.toast]) part.dispose();
    for (const g of [this.shapes.dart, ...this.shapes.trolleys, this.ball, this.floor, this.sheet, this.skin.geometry]) g.dispose();
    for (const m of [this.dull, this.brass, this.skin.material, this.harp.material, ...this.marbles.flatMap(({ glass, spot }) => [glass, spot.material])]) m.dispose();
  }
}
