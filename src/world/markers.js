import * as THREE from 'three';
import { ATMOS } from '../render/atmosphere.js';
import { COLORS } from '../core/constants.js';
import { surface } from '../render/surfaces.js';
import { join, crease } from './shapes.js';
import { damp } from '../core/noise.js';
import { made } from '../core/made.js';

const RED = new THREE.Color(COLORS.LEFT), BLUE = new THREE.Color(COLORS.RIGHT), GOLD = new THREE.Color(COLORS.GOLD);
export const sideColor = (side) => (side === 'left' ? RED : side === 'both' ? GOLD : BLUE);
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

const BILLBOARD = /* glsl */ `
attribute vec3 aPos; attribute vec4 aTint; attribute vec2 aSize; varying vec2 vQ; varying vec4 vTint;
void main() {
  vQ = position.xy; vTint = aTint;
  vec4 mvPosition = viewMatrix * vec4(aPos, 1.0);
  float d = -mvPosition.z;
  mvPosition.xy += position.xy * max(aSize.x, aSize.y * d);
  gl_Position = projectionMatrix * mvPosition;
}`;

export function billboards(count, fragment, extra = {}) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  // One buffer for all three, so moving them is one upload.
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(count * 9), 9).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aPos', new THREE.InterleavedBufferAttribute(data, 3, 0));
  g.setAttribute('aTint', new THREE.InterleavedBufferAttribute(data, 4, 3));
  g.setAttribute('aSize', new THREE.InterleavedBufferAttribute(data, 2, 7));
  g.instanceCount = count;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...ATMOS }, vertexShader: BILLBOARD, fragmentShader: `uniform vec3 uClock; varying vec2 vQ; varying vec4 vTint; ${fragment}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...extra,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

function gateFrame(simple = false) {
  const parts = [new THREE.TorusGeometry(1.05, 0.034, simple ? 5 : 14, simple ? 64 : 96)];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const g = i % 3 === 0 ? new THREE.OctahedronGeometry(0.10, 0).scale(0.75, 1.6, 0.8) : new THREE.BoxGeometry(0.05, 0.085, 0.11);
    parts.push(g.translate(0, 1.08, 0).rotateZ(a));
  }
  return crease(join(parts), 0.5);
}

function gateRotor(simple = false) {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.TorusGeometry(0.955, 0.012, simple ? 3 : 8, simple ? 14 : 28, Math.PI * 0.38).rotateZ((i / 4) * Math.PI * 2);
    parts.push(g, new THREE.SphereGeometry(0.026, simple ? 6 : 10, simple ? 4 : 8).translate(0.955, 0, 0).rotateZ((i / 4) * Math.PI * 2));
  }
  return join(parts);
}

const MEMBRANE = {
  vertexShader: `
    attribute vec4 aGate; varying vec2 vP; varying float vNear; varying vec4 vGate;
    void main() {
      vP = position.xy; vGate = aGate;
      mat4 mv = modelViewMatrix * instanceMatrix;
      vNear = length(mv[3].xyz);
      gl_Position = projectionMatrix * mv * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vP; varying float vNear; varying vec4 vGate; uniform vec3 uClock, uGold; uniform sampler2D tDetail;
    void main() {
      float uPop = vGate.x, uOn = vGate.y, uNext = vGate.z;
      vec3 uColor = mix(vec3(1.0, 0.86, 0.62), uGold, vGate.w);
      #ifdef LIGHT
        float r2 = dot(vP, vP);
        float edge = smoothstep(0.48,1.0,r2);
        float pop = max(0.0, 1.0 - abs(r2 - uPop*1.15)*3.4) * (1.0-uPop);
        gl_FragColor = vec4(uColor * (edge * edge * (0.24 + uNext * 0.62) * uOn * smoothstep(8.0,36.0,vNear) + pop*pop*1.8),1.0);
      #else
      float r = length(vP), a = atan(vP.y, vP.x), t = uClock.x;
      if (r > 1.0) discard;
      float n = texture2D(tDetail, vec2(a * 0.318 + t * 0.03, r * 0.35 - t * 0.10)).r;
      float rim = pow(r, 11.0) * (0.35 + 0.65 * n);
      float waves = smoothstep(0.86, 1.0, sin((r + n * 0.12) * 26.0 + t * 4.0)) * smoothstep(0.35, 1.0, r) * 0.16;
      float pop = smoothstep(0.16, 0.0, abs(r - uPop * 1.1)) * (1.0 - uPop) * 4.0;
      gl_FragColor = vec4(uColor * ((rim + waves) * (0.35 + 0.65 * uNext) * uOn * smoothstep(12.0, 48.0, vNear) + pop * 0.6), 1.0);
      #endif
    }`,
};

// On a course without an end only what is near has a place here: so many rings and motes, and rings from so far behind you
// to so far ahead, in metres.
const ROOM = { rings: 32, motes: 256 }, NEAR = [700, 1500];

export class Gates {
  constructor(level, detail) {
    this.level = level;
    this.group = new THREE.Group();
    const n = level.endless ? ROOM.rings : level.gates.reduce((sum, gate) => sum + 1 + gate.also.length, 1);
    this.shapes = [false, true].map((simple) => made(`gate ${simple}`, () => ({ frame: gateFrame(simple), rotor: gateRotor(simple) })));
    this.frames = new THREE.InstancedMesh(this.shapes[0].frame, surface('gold', true), n);
    this.rotors = new THREE.InstancedMesh(this.shapes[0].rotor, new THREE.MeshBasicMaterial(), n);
    this.rotors.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    const disc = new THREE.CircleGeometry(1, 64);
    this.data = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    disc.setAttribute('aGate', this.data);
    this.membrane = new THREE.InstancedMesh(disc, new THREE.ShaderMaterial({
      ...MEMBRANE, uniforms: { ...ATMOS, tDetail: { value: detail }, uGold: { value: GOLD } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }), n);
    this.group.add(this.frames, this.rotors);
    for (const m of [this.frames, this.rotors, this.membrane]) m.frustumCulled = false;
    this.items = [];
    this.met = 0;
    this.#meet(level.endless ? NEAR[1] : Infinity);
  }

  // Takes in every ring up to distance `to`.
  #meet(to) {
    const { gates } = this.level;
    for (; this.met < gates.length && gates[this.met].s < to; this.met++) {
      const gate = gates[this.met], index = this.met;
      for (const { position, radius } of [gate, ...gate.also]) {
        const root = new THREE.Object3D();
        root.position.copy(position);
        root.lookAt(_v.copy(position).add(gate.normal));
        root.scale.setScalar(radius);
        root.updateMatrix();
        this.items.push({ gate, index, home: root.matrix.clone(), matrix: root.matrix, spin: 0, pop: 1, on: 1, next: 0, show: 1 });
      }
    }
  }

  hit(index) { for (const g of this.items) if (g.index === index) g.pop = 0; }

  reset() {
    if (this.level.endless) { this.items = []; this.met = 0; }
    for (const g of this.items) { g.on = 1; g.pop = 1; }
  }

  update(dt, time, run, camera, quality) {
    let count = 0, discs = 0;
    if (this.level.endless) {
      this.#meet(run.s + NEAR[1]);
      while (this.items.length && this.items[0].gate.s < run.s - NEAR[0]) this.items.shift();
    }
    const { sight } = this.level, shape = this.shapes[quality.light ? 1 : 0];
    this.frames.geometry = shape.frame;
    this.rotors.geometry = shape.rotor;
    this.items.forEach((g) => {
      const passed = g.index < run.nextGate, next = g.index === run.nextGate, ahead = g.gate.s - run.s;
      if (sight < Infinity) {
        g.show += (Number((next || g.gate.finish || (ahead < sight && ahead > -70)) && !this.level.hidden(g.gate.s, run.s)) - g.show) * damp(6, dt);
        if (g.show < 0.02) return;
        g.matrix.copy(g.home).scale(_s.setScalar(g.show));
      }
      if (Math.abs(g.gate.s - run.s) > Math.min(1100, quality.distance)
        && g.gate.position.distanceToSquared(camera.position) > (350 + g.gate.radius) ** 2) return;
      g.pop = Math.min(1, g.pop + dt * 1.7);
      g.on += ((passed ? 0 : 1) - g.on) * damp(5, dt);
      g.next += ((next ? 1 : 0) - g.next) * damp(4, dt);
      g.spin += dt * (next ? 1.1 : 0.4) + (1 - g.pop) * dt * 9;
      const k = (next ? 2.6 : 1.3) * (0.25 + 0.75 * g.on) + (1 - g.pop) * 5;
      this.data.setXYZW(discs, g.pop, g.on, g.next, Number(g.gate.finish));
      this.membrane.setMatrixAt(discs++, g.matrix);
      this.frames.setMatrixAt(count, g.matrix);
      this.rotors.setMatrixAt(count, _m.makeRotationZ(g.spin).premultiply(g.matrix));
      this.rotors.instanceColor.setXYZ(count++, k, k * 0.74, k * 0.42);
      if (g.gate.finish) {
        this.frames.setMatrixAt(count, _m.makeRotationZ(0.26 - time * 0.15).scale(_s.setScalar(1.24)).premultiply(g.matrix));
        this.rotors.setMatrixAt(count, _m.makeScale(1.24, 1.24, 1.24).premultiply(g.matrix));
        this.rotors.instanceColor.setXYZ(count++, k, k * 0.74, k * 0.42);
      }
    });
    this.frames.castShadow = quality.shadow > 1024;
    this.frames.count = this.rotors.count = count;
    this.membrane.count = discs;
    this.frames.instanceMatrix.needsUpdate = this.rotors.instanceMatrix.needsUpdate = this.membrane.instanceMatrix.needsUpdate = true;
    this.rotors.instanceColor.needsUpdate = this.data.needsUpdate = true;
  }
}

const MOTE = `void main() { float r = length(vQ); if (r > 1.0) discard;
  float star = max(0.0, 1.0 - abs(vQ.x * vQ.y) * 34.0) * pow(1.0 - r, 2.0), core = exp(-r * r * 30.0);
  gl_FragColor = vec4(vTint.rgb * (star * 0.65 + pow(1.0 - r, 3.0) * 0.35) + core * vec3(1.5, 1.35, 1.1), 1.0) * vTint.a; }`;

export class Motes {
  constructor(level) {
    this.level = level;
    this.room = level.endless ? ROOM.motes : Math.max(1, level.motes.length);
    this.group = this.mesh = billboards(this.room, MOTE);
    this.fade = new Float32Array(this.room).fill(1);
    this.whose = new Int32Array(this.room).fill(-1);
    this.from = 0;
    this.shown = [];
  }

  reset() { this.fade.fill(1); }

  update(dt, time, run) {
    const { aPos, aTint, aSize } = this.mesh.geometry.attributes, p = run.flight.position, far = Math.min(420, this.level.sight);
    const { level: { motes }, room, shown } = this, before = shown.length;
    for (const k of shown) aSize.setXY(k, 0, 0);
    shown.length = 0;
    // They lie in the order they are flown, so what can be seen is one stretch of the list.
    while (this.from < motes.length && motes[this.from].s < run.s - 40) this.from++;
    while (this.from > 0 && motes[this.from - 1].s >= run.s - 40) this.from--;
    for (let i = this.from; i < motes.length && motes[i].s <= run.s + far; i++) {
      const m = motes[i], ahead = m.s - run.s, k = i % room;
      if (this.level.hidden(m.s, run.s)) continue;
      if (this.whose[k] !== i) { this.whose[k] = i; this.fade[k] = 1; }
      shown.push(k);
      if (run.taken[i]) this.fade[k] = Math.max(0, this.fade[k] - dt * 5);
      const f = this.fade[k], pull = run.taken[i] ? 1 - f : 0;
      _v.copy(m.position).lerp(p, pull);
      _v.y += Math.sin(time * 2.4 + i * 0.9) * 0.22;
      aPos.setXYZ(k, _v.x, _v.y, _v.z);
      const fade = Math.min(1, (far - ahead) / 160);
      aTint.setXYZW(k, 1.0, 0.70, 0.30, fade * (run.taken[i] ? f * 2 : 0.85 + 0.15 * Math.sin(time * 5 + i)));
      aSize.setXY(k, run.taken[i] ? 1.6 * f : 0.95, 0.0045);
    }
    this.mesh.visible = shown.length > 0;
    if (shown.length || before) aPos.needsUpdate = aTint.needsUpdate = aSize.needsUpdate = true;
  }
}

// Visible wind: long streaks that spiral along the flown line. `show` draws it narrower than it reaches, `faint` thinner.
export function windTunnel(level, current, detail) {
  const points = [];
  for (let s = current.from - 20; s <= current.to + 10; s += 12) points.push(level.flown(Math.max(0, s)).clone());
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 5, (current.show ?? current.radius) * 0.8, 40, false);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tDetail: { value: detail }, uLength: { value: current.to - current.from }, uFaint: { value: current.faint ?? 1 } },
    vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vD; uniform sampler2D tDetail; uniform vec3 uClock, uSunCol, uHorizon; uniform float uLength, uFaint;
      void main() {
        #ifdef LIGHT
        float band = fract(vUv.y*17.0 + vUv.x*3.0 - uClock.x*0.72);
        float strength = smoothstep(0.76,1.0,band) * smoothstep(1.0,16.0,vD) * sin(vUv.x*3.14159);
        gl_FragColor = vec4((uHorizon + 0.16) * 0.27 * strength * uFaint,1.0);
      #else
      float along = vUv.x * uLength / 260.0, t = uClock.x;
        float a = texture2D(tDetail, vec2(along * 0.35 - t * 0.42, vUv.y * 3.0 + along * 0.8)).r;
        float b = texture2D(tDetail, vec2(along * 0.16 - t * 0.30, vUv.y * 7.0 + along * 1.7)).r;
        float streak = smoothstep(0.56, 0.80, a) * 0.55 + smoothstep(0.62, 0.82, b) * 0.8;
        float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        gl_FragColor = vec4((uHorizon * 0.5 + uSunCol * 0.13) * streak * ends * smoothstep(1.0, 14.0, vD) * 0.55 * uFaint, 1.0);
      #endif
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  return mesh;
}
