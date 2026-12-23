import * as THREE from 'three';
import { ATMOS } from '../render/atmosphere.js';
import { detailTexture } from '../render/textures.js';
import { billboards } from '../world/markers.js';
import { damp } from '../core/noise.js';
import { ITEMS, PULSE_REACH, SEATS } from '../net/protocol.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const dynamic = (count, size) => new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);

const SAMPLES = 44, GAP = 1 / 40, STRIDE = SAMPLES + 2;

// The wake each racer leaves in their own colour. One mesh holds all of them: a copy of one short strip for
// every pair of points. Each track repeats its first and last point, so every strip can see its neighbours.
export class Wakes {
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), all = new Float32Array((SEATS * STRIDE + 3) * 3);
    this.tracks = Array.from({ length: SEATS }, (_, i) => ({ points: all.subarray(i * STRIDE * 3, (i + 1) * STRIDE * 3), filled: 0, carry: 0, power: 0, color: new THREE.Color(), look: new THREE.Vector4() }));
    this.points = new THREE.InstancedInterleavedBuffer(all, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    ['aBefore', 'aFrom', 'aTo', 'aAfter'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.points, 3, i * 3)));
    g.instanceCount = SEATS * STRIDE;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, tDetail: { value: detailTexture() }, uTint: { value: this.tracks.map((t) => t.look) } },
      vertexShader: /* glsl */ `
        attribute vec3 aBefore, aFrom, aTo, aAfter; uniform vec4 uTint[${SEATS}]; varying vec2 vUv; varying vec4 vTint; varying float vD;
        void main() {
          int step = gl_InstanceID % ${STRIDE}; vTint = uTint[gl_InstanceID / ${STRIDE}];
          vUv = vec2((float(step) + position.x) / ${SAMPLES - 1}.0, position.y);
          if (step > ${SAMPLES - 2} || vTint.a <= 0.0) { gl_Position = vec4(0.0, 0.0, 9.0, 1.0); return; }
          bool end = position.x > 0.5;
          vec4 mv = viewMatrix * vec4(end ? aTo : aFrom, 1.0);
          vec3 side = cross(mat3(viewMatrix) * (end ? aAfter - aFrom : aTo - aBefore), mv.xyz);
          float l = length(side);
          mv.xyz += l > 1e-4 ? side / l * vUv.y * (mix(0.16, 1.35, pow(vUv.x, 0.7)) + -mv.z * 0.0034) : vec3(0.0);
          vD = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDetail; uniform vec3 uClock; varying vec2 vUv; varying vec4 vTint; varying float vD;
        void main() {
          float across = 1.0 - abs(vUv.y), n = texture2D(tDetail, vec2(vUv.x * 1.4 + uClock.x * 0.5, vUv.y * 0.12 + vTint.r)).a;
          float body = pow(across, 1.6) * mix(1.0, smoothstep(0.25, 0.75, n), vUv.x);
          float core = smoothstep(0.72, 1.0, across) * exp(-vUv.x * 5.0);
          float fade = smoothstep(0.0, 0.04, vUv.x) * pow(1.0 - vUv.x, 1.8) * smoothstep(3.0, 12.0, vD) * vTint.a;
          gl_FragColor = vec4(vTint.rgb * 1.35 + core * 0.8, clamp(body * 0.72 + core * 0.4, 0.0, 1.0) * fade);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  reset(i, color) {
    Object.assign(this.tracks[i], { filled: 0, carry: 0, power: 0 });
    if (color !== undefined) this.tracks[i].color.set(color);
  }

  // Call once a frame per track, `at` null when the racer is out of sight.
  feed(i, dt, at, speed) {
    const t = this.tracks[i], { points } = t;
    const want = at ? THREE.MathUtils.smoothstep(speed, 22, 60) : 0;
    t.power += (want - t.power) * damp(want > t.power ? 3 : 5, dt);
    if (!at) { if (t.power < 0.02) t.filled = 0; return; }
    if (t.filled && _v.fromArray(points, 3).distanceToSquared(at) > 3600) t.filled = 0;
    // A new wake starts with every point in one place and grows out of it.
    if (!t.filled) for (let k = 0; k < STRIDE; k++) at.toArray(points, k * 3);
    t.carry += dt;
    while (t.carry > GAP || !t.filled) {
      t.carry = Math.max(0, t.carry - GAP);
      points.copyWithin(6, 3, SAMPLES * 3);
      at.toArray(points, 3);
      t.filled = Math.min(SAMPLES, t.filled + 1);
    }
    at.toArray(points, 3);
    at.toArray(points);
    points.copyWithin((SAMPLES + 1) * 3, SAMPLES * 3, (SAMPLES + 1) * 3);
  }

  update() {
    let any = false;
    for (const { filled, power, color, look } of this.tracks) {
      const on = power > 0.01 && filled > 2;
      any ||= on;
      look.set(color.r, color.g, color.b, on ? power : 0);
    }
    this.mesh.visible = any;
    if (any) this.points.needsUpdate = true;
  }
}

const RELIC_HALO = `void main() { float r = length(vQ); if (r > 1.0) discard; float a = atan(vQ.y, vQ.x) + uClock.x * 0.6;
  vec3 hue = 0.55 + 0.45 * cos(a + vec3(0.0, 2.1, 4.2));
  float ring = smoothstep(0.10, 0.0, abs(r - 0.62)) * 0.75, glow = pow(1.0 - r, 2.2);
  gl_FragColor = vec4((hue * (ring + glow * 0.9) + pow(glow, 3.0)) * vTint.a, 1.0); }`;

// Item pickups: a slow prism in a halo that holds every colour, so it is never taken for a lantern or a mote.
export class Relics {
  constructor(level) {
    this.level = level;
    const n = Math.max(1, level.relics.length), gem = new THREE.OctahedronGeometry(1.15, 0).scale(1, 1.45, 1);
    this.gems = new THREE.InstancedMesh(gem, new THREE.ShaderMaterial({
      uniforms: { ...ATMOS },
      vertexShader: 'varying vec3 vN, vV; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vN = normalize(mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vN, vV; uniform vec3 uClock, uHorizon, uZenith;
        void main() {
          vec3 n = normalize(vN); float f = pow(1.0 - abs(dot(n, vV)), 2.0);
          vec3 hue = 0.5 + 0.5 * cos(dot(n, vec3(3.1, 4.7, 2.3)) + uClock.x * 0.8 + vec3(0.0, 2.1, 4.2));
          vec3 r = reflect(-vV, n);
          gl_FragColor = vec4(mix(uHorizon, uZenith, r.y * 0.5 + 0.5) * 0.35 + hue * (0.55 + f * 1.6) + pow(max(r.y, 0.0), 24.0) * 2.0, 1.0);
        }`,
    }), n);
    this.gems.frustumCulled = false;
    this.halos = billboards(n, RELIC_HALO);
    this.shown = new Float32Array(n).fill(1);
    this.root = new THREE.Group();
    this.root.add(this.gems);
    this.fx = new THREE.Group();
    this.fx.add(this.halos);
  }

  reset() { this.shown.fill(1); }

  // `taken` is the racer's own list: everyone gets their own relics. `full` dims them while the slot is in use.
  update(dt, time, s, taken, full) {
    const { aPos, aTint, aSize } = this.halos.geometry.attributes;
    let count = 0;
    this.level.relics.forEach((r, i) => {
      const goal = taken[i] ? 0 : full ? 0.42 : 1;
      this.shown[i] += (goal - this.shown[i]) * damp(taken[i] ? 14 : 5, dt);
      const ahead = r.s - s, show = this.shown[i] * Math.min(1, Math.max(0, (460 - ahead) / 90));
      if (ahead < -30 || show < 0.02) return;
      _v.copy(r.position).y += Math.sin(time * 1.7 + i) * 0.5;
      _q.setFromEuler(_e.set(0.25, time * 1.4 + i * 2.1, 0.2));
      this.gems.setMatrixAt(count, _m.compose(_v, _q, _s.setScalar(0.55 + show * 0.75)));
      aPos.setXYZ(count, _v.x, _v.y, _v.z);
      aTint.setXYZW(count, 1, 1, 1, show * 0.8);
      aSize.setXY(count++, 3.9 * (0.5 + show * 0.5), 0.010);
    });
    this.gems.count = this.halos.geometry.instanceCount = count;
    this.gems.visible = this.halos.visible = count > 0;
    if (count) this.gems.instanceMatrix.needsUpdate = aPos.needsUpdate = aTint.needsUpdate = aSize.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    this.fx.removeFromParent();
    for (const m of [this.gems, this.halos]) { m.geometry.dispose(); m.material.dispose(); }
    this.gems.dispose();
  }
}

const SHELL_VERT = 'varying vec3 vN, vV, vP; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vP = position; vN = normalize(mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }';
const shell = (count, fragment) => {
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 4), new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tDetail: { value: detailTexture() } }, vertexShader: SHELL_VERT.replace('varying', 'attribute vec4 aState; varying vec4 vState; varying').replace('void main(){', 'void main(){ vState = aState;'),
    fragmentShader: `varying vec4 vState; varying vec3 vN, vV, vP; uniform vec3 uClock; uniform sampler2D tDetail; ${fragment}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }), count);
  mesh.geometry.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
};

const BOLT_POINTS = 26, BOLTS = 5, PULSES = 4;

// What items look like, on you and on everyone else.
export class ItemFx {
  constructor() {
    this.wards = shell(SEATS, /* glsl */ `void main() {
      float rim = pow(1.0 - abs(dot(normalize(vN), vV)), 2.4);
      float cells = smoothstep(0.16, 0.02, texture2D(tDetail, vP.xy * 0.13 + vP.z * 0.09 + uClock.x * 0.012).g);
      gl_FragColor = vec4(vec3(1.0, 0.78, 0.36) * (rim * 0.62 + cells * (0.03 + rim * 0.55)) * vState.x, 1.0); }`);
    this.pulses = shell(PULSES, /* glsl */ `void main() {
      float rim = pow(1.0 - abs(dot(normalize(vN), vV)), 1.6), n = texture2D(tDetail, vP.xz * 0.22 + vP.y * 0.17 - uClock.x * 0.05).r;
      gl_FragColor = vec4(mix(vec3(0.62, 0.42, 1.0), vec3(1.0), pow(rim, 5.0)) * rim * (0.5 + n) * vState.x * 1.4, 1.0); }`);
    this.pulseLife = Array.from({ length: PULSES }, () => ({ age: 9, at: new THREE.Vector3() }));
    this.bolts = Array.from({ length: BOLTS }, () => ({ age: 9, from: null, to: null }));
    const g = new THREE.BufferGeometry(), n = BOLTS * BOLT_POINTS * 2, index = [], uv = new Float32Array(n * 2);
    for (let b = 0; b < BOLTS; b++) for (let i = 0; i < BOLT_POINTS; i++) {
      const v = (b * BOLT_POINTS + i) * 2;
      uv.set([i / (BOLT_POINTS - 1), -1, i / (BOLT_POINTS - 1), 1], v * 2);
      if (i < BOLT_POINTS - 1) index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    }
    g.setAttribute('position', this.points = dynamic(n, 3));
    g.setAttribute('aPower', this.power = dynamic(n, 1));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    this.arcs = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: 'attribute float aPower; varying float vP; varying vec2 vUv; void main(){ vP = aPower; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vP; varying vec2 vUv; void main(){ float y = abs(vUv.y); gl_FragColor = vec4((vec3(0.45, 0.62, 1.0) * pow(1.0 - y, 2.0) + vec3(1.6, 1.7, 2.2) * smoothstep(0.34, 0.08, y)) * vP * 2.4, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.arcs.frustumCulled = this.arcs.visible = false;
    this.fx = new THREE.Group();
    this.fx.add(this.wards, this.pulses, this.arcs);
    this.shield = new Float32Array(SEATS);
  }

  reset() {
    for (const p of [...this.pulseLife, ...this.bolts]) p.age = 9;
    this.shield.fill(0);
  }

  pulse(at) {
    const p = this.pulseLife.reduce((a, b) => (b.age > a.age ? b : a));
    p.age = 0;
    p.at.copy(at);
  }

  // `from` and `to` are live positions, so the arc stays on both racers.
  bolt(from, to) { Object.assign(this.bolts.reduce((a, b) => (b.age > a.age ? b : a)), { age: 0, from, to }); }

  // racers: [{ slot, position, ward }]
  update(dt, eye, racers) {
    const state = this.wards.geometry.attributes.aState;
    let n = 0;
    for (const r of racers) {
      const k = this.shield[r.slot] += ((r.ward ? 1 : 0) - this.shield[r.slot]) * damp(9, dt);
      if (k < 0.02 || !r.position) continue;
      this.wards.setMatrixAt(n, _m.compose(_v.copy(r.position).setY(r.position.y + 0.1), _q.identity(), _s.setScalar(1.55 + (1 - k) * 1.4)));
      state.setX(n++, k * THREE.MathUtils.smoothstep(r.position.distanceTo(eye), 1.5, 5.5));
    }
    this.wards.count = n;
    this.wards.visible = n > 0;
    if (n) this.wards.instanceMatrix.needsUpdate = state.needsUpdate = true;

    const waves = this.pulses.geometry.attributes.aState;
    n = 0;
    for (const p of this.pulseLife) {
      p.age += dt;
      const t = p.age / 0.6;
      if (t >= 1) continue;
      this.pulses.setMatrixAt(n, _m.compose(p.at, _q.identity(), _s.setScalar(3 + (PULSE_REACH - 3) * (1 - (1 - t) ** 2.4))));
      waves.setX(n++, (1 - t) ** 1.6);
    }
    this.pulses.count = n;
    this.pulses.visible = n > 0;
    if (n) this.pulses.instanceMatrix.needsUpdate = waves.needsUpdate = true;
    this.#arc(dt, eye);
  }

  #arc(dt, eye) {
    this.arcs.visible = false;
    this.bolts.forEach((b, k) => {
      b.age += dt;
      const power = b.age < 0.45 ? (1 - b.age / 0.45) * (0.6 + 0.4 * Math.sin(b.age * 90)) : 0;
      const lit = b.lit;
      b.lit = power > 0;
      if (b.lit) this.arcs.visible = true;
      else if (!lit) return;
      for (let i = 0; i < BOLT_POINTS; i++) {
        const v = (k * BOLT_POINTS + i) * 2, t = i / (BOLT_POINTS - 1);
        this.power.setX(v, power);
        this.power.setX(v + 1, power);
        if (!power) continue;
        const far = b.from.distanceTo(b.to), wild = Math.sin(t * Math.PI) * Math.min(7, far * 0.09);
        _v.lerpVectors(b.from, b.to, t);
        _v.x += (Math.random() - 0.5) * wild; _v.y += (Math.random() - 0.4) * wild; _v.z += (Math.random() - 0.5) * wild;
        _w.subVectors(b.to, b.from).cross(_s.subVectors(eye, _v)).normalize().multiplyScalar(0.16 + _s.length() * 0.0042);
        this.points.setXYZ(v, _v.x + _w.x, _v.y + _w.y, _v.z + _w.z);
        this.points.setXYZ(v + 1, _v.x - _w.x, _v.y - _w.y, _v.z - _w.z);
      }
    });
    if (this.arcs.visible) this.points.needsUpdate = this.power.needsUpdate = true;
  }
}

export const ITEM_COLOR = Object.fromEntries(Object.keys(ITEMS).map((kind, i) => [kind, new THREE.Color([0x9ff0ff, 0x8fb0ff, 0xb48bff, 0xffc75c][i])]));
