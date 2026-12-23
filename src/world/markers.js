import * as THREE from 'three';
import { ATMOS } from '../render/atmosphere.js';
import { COLORS } from '../core/constants.js';
import { surface, surfaceUniforms } from '../render/surfaces.js';
import { join, crease } from './shapes.js';
import { damp } from '../core/noise.js';

const RED = new THREE.Color(COLORS.LEFT), BLUE = new THREE.Color(COLORS.RIGHT), GOLD = new THREE.Color(COLORS.GOLD);
export const sideColor = (side) => (side === 'left' ? RED : side === 'both' ? GOLD : BLUE);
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

const HALO = `void main() {
  float r = length(vQ), edge = 0.65 * fwidth(r) + 1e-4;
  if (r > 1.0) discard;
  float opacity = (1.0 - smoothstep(0.43 - edge, 0.43 + edge, r)) * min(1.0, vTint.a * 1.7);
  float fill = 1.0 - smoothstep(0.35 - edge, 0.35 + edge, r);
  vec3 color = mix(vec3(0.004, 0.009, 0.021) + vTint.rgb * 0.036, vTint.rgb * 1.35, fill);
  vec3 glow = vTint.rgb * (0.55 * pow(1.0 - r, 2.6) + 0.8 * exp(-r * r * 26.0)) * vTint.a;
  gl_FragColor = vec4(mix(glow, color, opacity), opacity);
}`;

function lanternFrame(simple = false) {
  const parts = [];
  const ring = (R, r, rx, ry) => { const g = new THREE.TorusGeometry(R, r, simple ? 4 : 8, simple ? 22 : 40); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0))); parts.push(g); };
  ring(1.75, 0.075, 0, 0);
  ring(1.75, 0.075, 0, Math.PI / 2);
  ring(1.42, 0.11, Math.PI / 2, 0);
  for (const s of [-1, 1]) {
    parts.push(new THREE.CylinderGeometry(s > 0 ? 0.12 : 0.5, s > 0 ? 0.5 : 0.12, 0.42, 12).translate(0, s * 1.82, 0));
    parts.push(new THREE.ConeGeometry(0.13, s > 0 ? 1.0 : 1.7, 10).rotateX(s > 0 ? 0 : Math.PI).translate(0, s * (s > 0 ? 2.5 : 2.85), 0));
    parts.push(new THREE.SphereGeometry(0.2, simple ? 6 : 12, simple ? 4 : 8).translate(0, s * 2.05, 0));
  }
  return crease(join(parts), 0.8);
}

export class Lanterns {
  constructor(level) {
    this.level = level;
    const n = level.lanterns.length;
    this.group = new THREE.Group();
    this.full = lanternFrame();
    this.simple = lanternFrame(true);
    this.frames = new THREE.InstancedMesh(this.full, surface('gold', true), n);
    this.frames.castShadow = true;
    this.cores = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.98, 3), new THREE.MeshBasicMaterial({ fog: false }), n);
    this.cores.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.halos = billboards(n, HALO, { blending: THREE.NormalBlending, premultipliedAlpha: true });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, true), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, uColor: { value: new THREE.Color() }, uPower: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec3 nn = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(nn, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec2 vUv; varying float vF; uniform vec3 uColor, uClock; uniform float uPower; void main(){ float fall = pow(1.0 - abs(vUv.y - 0.5) * 2.0, 2.0); float run = 0.75 + 0.25 * sin(vUv.y * 60.0 - uClock.x * 7.0); gl_FragColor = vec4(uColor * fall * run * pow(vF, 2.0) * uPower, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.beam.scale.set(1.5, 110, 1.5);
    for (const m of [this.frames, this.cores]) m.frustumCulled = false;
    this.group.add(this.frames, this.cores);
    this.heat = new Float32Array(n);
  }

  flare(lantern) { this.heat[lantern.index] = 1; }

  update(dt, time, run, camera, quality) {
    const { level, heat } = this, { aPos, aTint, aSize } = this.halos.geometry.attributes;
    let next = null, count = 0, lamp = 0;
    const lamps = surfaceUniforms.uLamps.value;
    if (quality.detail) lamps.fill(0);
    const reachLimit = Math.min(900, quality.distance, level.sight), fade = reachLimit > 350 ? Math.min(400, reachLimit - 350) : 70;
    for (const l of level.lanterns) {
      const ahead = l.s - run.s;
      if (ahead > level.sight || l.to - run.s < -level.sight) continue;
      if (Math.abs(ahead) > reachLimit && l.home.distanceToSquared(camera.position) > 380 ** 2) continue;
      const i = count++, p = level.lanternAt(l, run.clock);
      const used = run.clock - (run.used.get(l) ?? -99) < 1.4;
      if (!next && !used && ahead > 6) next = l;
      const isNext = next === l, distance = p.distanceTo(camera.position);
      heat[l.index] *= Math.exp(-dt * 3.2);
      const flare = heat[l.index];
      // A signed intensity carries the hook colour without adding lights to the scene.
      if (quality.detail && lamp < lamps.length && distance < 120) {
        p.toArray(lamps, lamp);
        const near = 1 - THREE.MathUtils.smoothstep(distance, 78, 120);
        lamps[lamp + 3] = (l.side === 'left' ? -1 : 1) * near * (1 + flare);
        lamp += 4;
      }
      const reach = Math.min(1, Math.max(0, (reachLimit - Math.abs(ahead)) / fade));
      const size = (l.swing ? 2.4 : 1) * (1 + flare * 0.55) * (isNext ? 1.12 + 0.06 * Math.sin(time * 6) : 1) * (level.sight < Infinity ? reach : 1);
      _q.setFromEuler(_e.set(Math.sin(time * 0.7 + l.index) * 0.12, time * (isNext ? 1.5 : 0.5) + l.index, Math.cos(time * 0.6 + l.index) * 0.12));
      _m.compose(_v.set(p.x, p.y + Math.sin(time * 1.1 + l.index) * 0.25, p.z), _q, _s.setScalar(size));
      this.frames.setMatrixAt(i, _m);
      this.cores.setMatrixAt(i, _m);
      const color = sideColor(l.side), dim = ahead < 0 ? 0.45 : 1, power = (isNext ? 1.9 : 1.35) * dim + flare * 4;
      this.cores.instanceColor.setXYZ(i, color.r * power + flare, color.g * power + flare, color.b * power + flare);

      const pass = l.swing ? 1 : THREE.MathUtils.smoothstep(ahead, -18, 6);
      const visibility = reach * pass * THREE.MathUtils.smoothstep(distance, 9, 22) * (1 - THREE.MathUtils.smoothstep(distance, 175, 310));
      if (!visibility) { aSize.setXY(i, 0, 0); continue; }
      const angular = THREE.MathUtils.lerp(isNext ? 0.068 : 0.058, isNext ? 0.034 : 0.026, THREE.MathUtils.smoothstep(distance, 95, 225));
      aPos.setXYZ(i, _v.x, _v.y, _v.z);
      aTint.setXYZW(i, color.r, color.g, color.b, ((isNext ? 1 : 0.62) + flare) * visibility);
      aSize.setXY(i, 6.2 + flare * 2.2, angular * pass);
    }
    this.frames.geometry = quality.lod < Infinity ? this.simple : this.full;
    this.frames.count = this.cores.count = this.halos.geometry.instanceCount = count;
    this.frames.castShadow = quality.shadow > 1024;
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

export class Gates {
  constructor(level, detail) {
    this.level = level;
    this.group = new THREE.Group();
    const rings = level.gates.flatMap((gate, index) => [gate, ...gate.also].map(({ position, radius }) => ({ gate, index, position, radius })));
    const n = rings.length + 1;
    this.shapes = [false, true].map((simple) => ({ frame: gateFrame(simple), rotor: gateRotor(simple) }));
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
    this.items = rings.map(({ gate, index, position, radius }) => {
      const root = new THREE.Object3D();
      root.position.copy(position);
      root.lookAt(_v.copy(position).add(gate.normal));
      root.scale.setScalar(radius);
      root.updateMatrix();
      return { gate, index, home: root.matrix.clone(), matrix: root.matrix, spin: 0, pop: 1, on: 1, next: 0, show: 1 };
    });
  }

  hit(index) { for (const g of this.items) if (g.index === index) g.pop = 0; }

  reset() { for (const g of this.items) { g.on = 1; g.pop = 1; } }

  update(dt, time, run, camera, quality) {
    let count = 0, discs = 0;
    const { sight } = this.level, shape = this.shapes[quality.light ? 1 : 0];
    this.frames.geometry = shape.frame;
    this.rotors.geometry = shape.rotor;
    this.items.forEach((g) => {
      const passed = g.index < run.nextGate, next = g.index === run.nextGate, ahead = g.gate.s - run.s;
      if (sight < Infinity) {
        g.show += (Number(next || g.gate.finish || (ahead < sight && ahead > -70)) - g.show) * damp(6, dt);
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
    this.group = this.mesh = billboards(Math.max(1, level.motes.length), MOTE);
    this.fade = new Float32Array(level.motes.length).fill(1);
    this.shown = new Uint8Array(level.motes.length).fill(1);
  }

  reset() { this.fade.fill(1); }

  update(dt, time, run) {
    const { aPos, aTint, aSize } = this.mesh.geometry.attributes, p = run.flight.position, far = Math.min(420, this.level.sight);
    let any = false;
    this.level.motes.forEach((m, i) => {
      const ahead = m.s - run.s;
      if (ahead < -40 || ahead > far) return this.shown[i] && (this.shown[i] = 0, aSize.setXY(i, 0, 0));
      this.shown[i] = 1;
      any = true;
      if (run.taken[i]) this.fade[i] = Math.max(0, this.fade[i] - dt * 5);
      const f = this.fade[i], pull = run.taken[i] ? 1 - f : 0;
      _v.copy(m.position).lerp(p, pull);
      _v.y += Math.sin(time * 2.4 + i * 0.9) * 0.22;
      aPos.setXYZ(i, _v.x, _v.y, _v.z);
      const fade = Math.min(1, (far - ahead) / 160);
      aTint.setXYZW(i, 1.0, 0.70, 0.30, fade * (run.taken[i] ? f * 2 : 0.85 + 0.15 * Math.sin(time * 5 + i)));
      aSize.setXY(i, run.taken[i] ? 1.6 * f : 0.95, 0.0045);
    });
    this.mesh.visible = any;
    if (any) aPos.needsUpdate = aTint.needsUpdate = aSize.needsUpdate = true;
  }
}

// Visible wind: long streaks that spiral along the flown line. `show` draws it narrower than it reaches.
export function windTunnel(level, current, detail) {
  const points = [];
  for (let s = current.from - 20; s <= current.to + 10; s += 12) points.push(level.flown(Math.max(0, s)).clone());
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 5, (current.show ?? current.radius) * 0.8, 40, false);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tDetail: { value: detail }, uLength: { value: current.to - current.from } },
    vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vD; uniform sampler2D tDetail; uniform vec3 uClock, uSunCol, uHorizon; uniform float uLength;
      void main() {
        #ifdef LIGHT
        float band = fract(vUv.y*17.0 + vUv.x*3.0 - uClock.x*0.72);
        float strength = smoothstep(0.76,1.0,band) * smoothstep(1.0,16.0,vD) * sin(vUv.x*3.14159);
        gl_FragColor = vec4((uHorizon + 0.16) * 0.27 * strength,1.0);
      #else
      float along = vUv.x * uLength / 260.0, t = uClock.x;
        float a = texture2D(tDetail, vec2(along * 0.35 - t * 0.42, vUv.y * 3.0 + along * 0.8)).r;
        float b = texture2D(tDetail, vec2(along * 0.16 - t * 0.30, vUv.y * 7.0 + along * 1.7)).r;
        float streak = smoothstep(0.56, 0.80, a) * 0.55 + smoothstep(0.62, 0.82, b) * 0.8;
        float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        gl_FragColor = vec4((uHorizon * 0.5 + uSunCol * 0.13) * streak * ends * smoothstep(1.0, 14.0, vD) * 0.55, 1.0);
      #endif
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  return mesh;
}
