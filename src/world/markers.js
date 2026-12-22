import * as THREE from 'three';
import { ATMOS } from '../render/atmosphere.js';
import { COLORS } from '../core/constants.js';
import { surface } from '../render/surfaces.js';
import { join, crease } from './shapes.js';
import { damp } from '../core/noise.js';

const RED = new THREE.Color(COLORS.LEFT), BLUE = new THREE.Color(COLORS.RIGHT), GOLD = new THREE.Color(COLORS.GOLD);
export const sideColor = (side) => (side === 'left' ? RED : BLUE);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();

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
  const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aPos', attr(3));
  g.setAttribute('aTint', attr(4));
  g.setAttribute('aSize', attr(2));
  g.instanceCount = count;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...ATMOS }, vertexShader: BILLBOARD, fragmentShader: `uniform vec3 uClock; varying vec2 vQ; varying vec4 vTint; ${fragment}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...extra,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

const HALO = `void main() { float r = length(vQ); if (r > 1.0) discard;
  float core = exp(-r * r * 26.0), halo = pow(1.0 - r, 2.6);
  gl_FragColor = vec4(vTint.rgb * (halo * 0.55 + core * 0.8) * vTint.a, 1.0); }`;

function lanternFrame() {
  const parts = [];
  const ring = (R, r, rx, ry) => { const g = new THREE.TorusGeometry(R, r, 8, 40); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0))); parts.push(g); };
  ring(1.75, 0.075, 0, 0);
  ring(1.75, 0.075, 0, Math.PI / 2);
  ring(1.42, 0.11, Math.PI / 2, 0);
  for (const s of [-1, 1]) {
    parts.push(new THREE.CylinderGeometry(s > 0 ? 0.12 : 0.5, s > 0 ? 0.5 : 0.12, 0.42, 12).translate(0, s * 1.82, 0));
    parts.push(new THREE.ConeGeometry(0.13, s > 0 ? 1.0 : 1.7, 10).rotateX(s > 0 ? 0 : Math.PI).translate(0, s * (s > 0 ? 2.5 : 2.85), 0));
    parts.push(new THREE.SphereGeometry(0.2, 12, 8).translate(0, s * 2.05, 0));
  }
  return crease(join(parts), 0.8);
}

export class Lanterns {
  constructor(level) {
    this.level = level;
    const n = level.lanterns.length;
    this.group = new THREE.Group();
    this.frames = new THREE.InstancedMesh(lanternFrame(), surface('gold', true), n);
    this.frames.castShadow = true;
    this.cores = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.98, 3), new THREE.MeshBasicMaterial({ fog: false }), n);
    this.cores.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.halos = billboards(n, HALO);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, true), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, uColor: { value: new THREE.Color() }, uPower: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec3 nn = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(nn, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec2 vUv; varying float vF; uniform vec3 uColor, uClock; uniform float uPower; void main(){ float fall = pow(1.0 - abs(vUv.y - 0.5) * 2.0, 2.0); float run = 0.75 + 0.25 * sin(vUv.y * 60.0 - uClock.x * 7.0); gl_FragColor = vec4(uColor * fall * run * pow(vF, 2.0) * uPower, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.beam.scale.set(1.5, 110, 1.5);
    for (const m of [this.frames, this.cores]) m.frustumCulled = false;
    this.group.add(this.frames, this.cores, this.halos, this.beam);
    this.heat = new Float32Array(n);
    this.shown = new Uint8Array(n).fill(1);
  }

  flare(lantern) { this.heat[lantern.index] = 1; }

  update(dt, time, run, camera) {
    const { level, heat } = this, { aPos, aTint, aSize } = this.halos.geometry.attributes;
    let next = null;
    for (const l of level.lanterns) {
      const i = l.index, near = l.s > run.s - 120 && l.s < run.s + 900;
      if (!near && !this.shown[i]) continue;
      this.shown[i] = near ? 1 : 0;
      const p = level.lanternAt(l, run.clock);
      const used = run.clock - (run.used.get(l) ?? -99) < 1.4;
      const ahead = l.s - run.s;
      if (!next && !used && ahead > 6) next = l;
      const isNext = next === l;
      heat[i] *= Math.exp(-dt * 3.2);
      const size = near ? (1 + heat[i] * 0.55) * (isNext ? 1.12 + 0.06 * Math.sin(time * 6) : 1) : 0.0001;
      _q.setFromEuler(_e.set(Math.sin(time * 0.7 + i) * 0.12, time * (isNext ? 1.5 : 0.5) + i, Math.cos(time * 0.6 + i) * 0.12));
      _m.compose(_v.set(p.x, p.y + Math.sin(time * 1.1 + i) * 0.25, p.z), _q, _s.setScalar(size));
      this.frames.setMatrixAt(i, _m);
      this.cores.setMatrixAt(i, _m);
      const color = sideColor(l.side), dim = ahead < 0 ? 0.45 : 1, power = (isNext ? 1.9 : 1.35) * dim + heat[i] * 4;
      this.cores.instanceColor.setXYZ(i, color.r * power + heat[i], color.g * power + heat[i], color.b * power + heat[i]);
      aPos.setXYZ(i, p.x, p.y, p.z);
      const reach = near ? Math.min(1, Math.max(0, (900 - Math.abs(ahead)) / 400)) : 0;
      aTint.setXYZW(i, color.r, color.g, color.b, (isNext ? 1.0 : 0.62) * dim * reach + heat[i]);
      aSize.setXY(i, near ? 6.2 + heat[i] * 9 : 0, near ? (isNext ? 0.026 : 0.012) : 0);
    }
    this.frames.instanceMatrix.needsUpdate = this.cores.instanceMatrix.needsUpdate = this.cores.instanceColor.needsUpdate = true;
    aPos.needsUpdate = aTint.needsUpdate = aSize.needsUpdate = true;
    this.beam.visible = Boolean(next);
    if (next) {
      const u = this.beam.material.uniforms;
      this.beam.position.copy(next.position);
      u.uColor.value.copy(sideColor(next.side));
      u.uPower.value += (0.55 - u.uPower.value) * damp(4, dt);
      if (this.last !== next) u.uPower.value = 0;
      this.last = next;
    }
  }
}

function gateFrame() {
  const parts = [new THREE.TorusGeometry(1.05, 0.034, 14, 96)];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const g = i % 3 === 0 ? new THREE.OctahedronGeometry(0.10, 0).scale(0.75, 1.6, 0.8) : new THREE.BoxGeometry(0.05, 0.085, 0.11);
    parts.push(g.translate(0, 1.08, 0).rotateZ(a));
  }
  return crease(join(parts), 0.5);
}

function gateRotor() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.TorusGeometry(0.955, 0.012, 8, 28, Math.PI * 0.38).rotateZ((i / 4) * Math.PI * 2);
    parts.push(g, new THREE.SphereGeometry(0.026, 10, 8).translate(0.955, 0, 0).rotateZ((i / 4) * Math.PI * 2));
  }
  return join(parts);
}

const MEMBRANE = {
  vertexShader: 'varying vec2 vP; varying float vNear; void main(){ vP = position.xy; vNear = length((modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    varying vec2 vP; varying float vNear; uniform vec3 uColor, uClock; uniform float uPop, uOn, uNext; uniform sampler2D tDetail;
    void main() {
      float r = length(vP), a = atan(vP.y, vP.x), t = uClock.x;
      if (r > 1.0) discard;
      float n = texture2D(tDetail, vec2(a * 0.318 + t * 0.03, r * 0.35 - t * 0.10)).r;
      float rim = pow(r, 11.0) * (0.35 + 0.65 * n);
      float waves = smoothstep(0.86, 1.0, sin((r + n * 0.12) * 26.0 + t * 4.0)) * smoothstep(0.35, 1.0, r) * 0.16;
      float pop = smoothstep(0.16, 0.0, abs(r - uPop * 1.1)) * (1.0 - uPop) * 4.0;
      gl_FragColor = vec4(uColor * ((rim + waves) * (0.35 + 0.65 * uNext) * uOn * smoothstep(12.0, 48.0, vNear) + pop * 0.6), 1.0);
    }`,
};

export class Gates {
  constructor(level, detail) {
    this.group = new THREE.Group();
    const frame = gateFrame(), rotor = gateRotor(), disc = new THREE.CircleGeometry(1.0, 64);
    const z = new THREE.Vector3(0, 0, 1);
    this.items = level.gates.map((g) => {
      const root = new THREE.Group();
      root.position.copy(g.position);
      root.quaternion.setFromUnitVectors(z, g.normal);
      root.up.set(0, 1, 0);
      root.lookAt(_v.copy(g.position).add(g.normal));
      root.scale.setScalar(g.radius);
      const f = new THREE.Mesh(frame, surface('gold'));
      f.castShadow = true;
      const glow = new THREE.Mesh(rotor, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const membrane = new THREE.Mesh(disc, new THREE.ShaderMaterial({
        ...MEMBRANE, uniforms: { ...ATMOS, tDetail: { value: detail }, uColor: { value: g.finish ? GOLD.clone() : new THREE.Color(1.0, 0.86, 0.62) }, uPop: { value: 1 }, uOn: { value: 1 }, uNext: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      }));
      root.add(f, glow, membrane);
      if (g.finish) {
        const outer = new THREE.Mesh(frame, surface('gold'));
        outer.scale.setScalar(1.24);
        outer.rotation.z = 0.26;
        const outerGlow = new THREE.Mesh(rotor, glow.material);
        outerGlow.scale.setScalar(1.24);
        root.add(outer, outerGlow);
        root.userData.outer = outer;
      }
      this.group.add(root);
      return { gate: g, root, glow, membrane, pop: 1, on: 1 };
    });
  }

  hit(index) {
    this.items[index].pop = 0;
  }

  reset() { for (const g of this.items) { g.on = 1; g.pop = 1; } }

  update(dt, time, run) {
    this.items.forEach((g, i) => {
      const passed = i < run.nextGate, next = i === run.nextGate, u = g.membrane.material.uniforms;
      g.root.visible = Math.abs(g.gate.s - run.s) < 1100;
      if (!g.root.visible) return;
      g.pop = Math.min(1, g.pop + dt * 1.7);
      g.on += ((passed ? 0 : 1) - g.on) * damp(5, dt);
      u.uPop.value = g.pop;
      u.uOn.value = g.on;
      u.uNext.value += ((next ? 1 : 0) - u.uNext.value) * damp(4, dt);
      g.glow.rotation.z += dt * (next ? 1.1 : 0.4) + (1 - g.pop) * dt * 9;
      const k = (next ? 2.6 : 1.3) * (0.25 + 0.75 * g.on) + (1 - g.pop) * 5;
      g.glow.material.color.setRGB(k, k * 0.74, k * 0.42);
      if (g.root.userData.outer) g.root.userData.outer.rotation.z -= dt * 0.15;
    });
  }
}

const MOTE = `void main() { float r = length(vQ); if (r > 1.0) discard;
  float star = max(0.0, 1.0 - abs(vQ.x * vQ.y) * 34.0) * pow(1.0 - r, 2.0), core = exp(-r * r * 30.0);
  gl_FragColor = vec4(vTint.rgb * (star * 0.65 + pow(1.0 - r, 3.0) * 0.35) + core * vec3(1.5, 1.35, 1.1), 1.0) * vTint.a; }`;

export class Motes {
  constructor(level) {
    this.level = level;
    this.group = this.mesh = billboards(Math.max(1, level.motes.length), MOTE);
    this.fade = new Float32Array(level.motes.length).fill(1);
    this.shown = new Uint8Array(level.motes.length).fill(1);
  }

  reset() { this.fade.fill(1); }

  update(dt, time, run) {
    const { aPos, aTint, aSize } = this.mesh.geometry.attributes, p = run.flight.position;
    this.level.motes.forEach((m, i) => {
      const ahead = m.s - run.s;
      if (ahead < -40 || ahead > 420) return this.shown[i] && (this.shown[i] = 0, aSize.setXY(i, 0, 0));
      this.shown[i] = 1;
      if (run.taken[i]) this.fade[i] = Math.max(0, this.fade[i] - dt * 5);
      const f = this.fade[i], pull = run.taken[i] ? 1 - f : 0;
      _v.copy(m.position).lerp(p, pull);
      _v.y += Math.sin(time * 2.4 + i * 0.9) * 0.22;
      aPos.setXYZ(i, _v.x, _v.y, _v.z);
      const fade = Math.min(1, (420 - ahead) / 160);
      aTint.setXYZW(i, 1.0, 0.70, 0.30, fade * (run.taken[i] ? f * 2 : 0.85 + 0.15 * Math.sin(time * 5 + i)));
      aSize.setXY(i, run.taken[i] ? 1.6 * f : 0.95, 0.0045);
    });
    aPos.needsUpdate = aTint.needsUpdate = aSize.needsUpdate = true;
  }
}

// Visible wind: long streaks that spiral along the flown line.
export function windTunnel(level, current, detail) {
  const points = [];
  for (let s = current.from - 20; s <= current.to + 10; s += 12) points.push(level.flown(Math.max(0, s)).clone());
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 5, current.radius * 0.8, 40, false);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tDetail: { value: detail }, uLength: { value: current.to - current.from } },
    vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vD; uniform sampler2D tDetail; uniform vec3 uClock, uSunCol, uHorizon; uniform float uLength;
      void main() {
        float along = vUv.x * uLength / 260.0, t = uClock.x;
        float a = texture2D(tDetail, vec2(along * 0.35 - t * 0.42, vUv.y * 3.0 + along * 0.8)).r;
        float b = texture2D(tDetail, vec2(along * 0.16 - t * 0.30, vUv.y * 7.0 + along * 1.7)).r;
        float streak = smoothstep(0.56, 0.80, a) * 0.55 + smoothstep(0.62, 0.82, b) * 0.8;
        float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        gl_FragColor = vec4((uHorizon * 0.5 + uSunCol * 0.13) * streak * ends * smoothstep(1.0, 14.0, vD) * 0.55, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  return mesh;
}
