import * as THREE from 'three';
import { SIDES } from '../core/flight.js';
import { ATMOS } from '../render/atmosphere.js';
import { billboards, sideColor } from '../world/markers.js';
import { surface } from '../render/surfaces.js';
import { crease, join } from '../world/shapes.js';
import { Drift } from '../world/scenery.js';
import { smoothstep } from '../core/noise.js';

const SEGMENTS = 28;
const _a = new THREE.Vector3();

Drift.KINDS.rush = { count: 420, box: [46, 34, 90], size: [0.022, 1.1], fall: [0, 0, 0], tint: [1.6, 1.6, 1.6], streak: 1, spin: 0, alpha: 0 };

// One hook line. RopeSet draws it.
class Rope {
  constructor(side) {
    this.side = side;
    this.state = 'idle';
    this.age = 0;
    this.shown = false;
    this.tip = new THREE.Vector3();
    this.from = new THREE.Vector3();
    this.way = new THREE.Vector3();
    this.length = this.wave = this.fade = 0;
    this.claw = 1;
  }

  attach(point) {
    this.state = 'out';
    this.age = 0;
    this.tip.copy(point);
  }

  release() {
    if (this.state === 'idle') return;
    this.state = 'back';
    this.age = 0;
  }

  update(dt, muzzle, hook) {
    this.age += dt;
    this.shown = false;
    if (this.state === 'idle') return;
    if (hook.active) this.tip.copy(hook.anchor);
    else if (this.state === 'out') this.release();
    let reach = 1;
    this.fade = this.claw = 1;
    if (this.state === 'out') {
      reach = Math.min(1, this.age / 0.055);
      this.wave = Math.exp(-this.age * 9) * 1.5;
    } else {
      this.claw = this.fade = reach = 1 - smoothstep(0, 0.2, this.age);
      this.wave = 0.8 * (1 - reach);
      if (this.age > 0.2) this.state = 'idle';
    }
    this.from.copy(muzzle);
    this.way.subVectors(this.tip, muzzle);
    this.length = this.way.length() * reach;
    this.way.normalize();
    this.shown = this.length >= 0.01;
  }
}

// Every rope of one owner in a single draw, and every claw in another. The graphics card bends the ropes.
export class RopeSet {
  // `shy` ropes belong to others and fade before they cross the lens.
  constructor(sides, { shy = false } = {}) {
    this.ropes = sides.map((side) => new Rope(side));
    const g = new THREE.InstancedBufferGeometry(), along = [], index = [];
    for (let i = 0; i <= SEGMENTS; i++) along.push(i / SEGMENTS, 0, 0, i / SEGMENTS, 1, 0);
    for (let i = 0; i < SEGMENTS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(along, 3));
    g.setIndex(index);
    // from and length, way and wave, colour and age
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(sides.length * 13), 13).setUsage(THREE.DynamicDrawUsage);
    [['aFrom', 4, 0], ['aWay', 4, 4], ['aColor', 3, 8], ['aTime', 2, 11]].forEach(([name, size, at]) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.data, size, at)));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, uShy: { value: Number(shy) } },
      vertexShader: /* glsl */ `attribute vec4 aFrom, aWay; attribute vec3 aColor; attribute vec2 aTime; varying vec3 vUv, vColor; varying float vD, vFade;
        void main() {
          float t = position.x, w = sin(t * 3.14159265) * aWay.w; vec3 way = aWay.xyz, p = aFrom.xyz + way * aFrom.w * t;
          p += normalize(vec3(-way.z, 0.0, way.x) + vec3(1e-6, 0.0, 0.0)) * sin(t * 22.0 - aTime.x * 60.0) * w * 0.55;
          p.y += cos(t * 17.0 - aTime.x * 48.0) * w * 0.55;
          vec3 eye = cameraPosition - p; float d = length(eye);
          p += normalize(cross(eye, way)) * (0.075 + d * 0.0021) * (1.0 - 2.0 * position.y);
          vUv = vec3(position.xy, aFrom.w); vColor = aColor; vFade = aTime.y; vec4 mv = viewMatrix * vec4(p, 1.0); vD = length(mv.xyz); gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `varying vec3 vUv, vColor; varying float vD, vFade; uniform vec3 uClock; uniform float uShy;
        void main() {
          float y = abs(vUv.y * 2.0 - 1.0), core = smoothstep(0.34, 0.16, y), halo = pow(1.0 - y, 2.4);
          float pulse = smoothstep(0.86, 1.0, fract(vUv.x * vUv.z * 0.045 + uClock.x * 3.2));
          vec3 c = vColor * (halo * 0.9 + core * 1.5) + core * (0.75 + pulse * 1.6);
          gl_FragColor = vec4(c, clamp(core + halo * 0.55, 0.0, 1.0) * vFade * mix(1.0, smoothstep(5.0, 13.0, vD), uShy));
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.mesh.renderOrder = 8;
    const parts = [new THREE.OctahedronGeometry(0.2, 0)];
    for (let i = 0; i < 3; i++) parts.push(new THREE.ConeGeometry(0.075, 0.75, 5).rotateX(Math.PI / 2 - 0.55).translate(0, 0.2, 0.18).rotateZ((i / 3) * Math.PI * 2));
    this.claws = new THREE.InstancedMesh(crease(join(parts), 0.4), surface('gold', true), sides.length);
    this.claws.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = this.claws.frustumCulled = false;
    this.flush();
  }

  // Drops every rope at once.
  reset() {
    for (const rope of this.ropes) { rope.state = 'idle'; rope.shown = false; }
    this.flush();
  }

  // Call once a frame, after every rope has moved.
  flush() {
    const a = this.data.array;
    let n = 0;
    for (const { side, shown, from, way, length, wave, age, fade, claw } of this.ropes) {
      if (!shown) continue;
      const color = sideColor(side), o = n * 13;
      from.toArray(a, o); a[o + 3] = length;
      way.toArray(a, o + 4); a[o + 7] = wave;
      color.toArray(a, o + 8); a[o + 11] = age; a[o + 12] = fade;
      _claw.position.copy(from).addScaledVector(way, length);
      _claw.lookAt(_a.copy(_claw.position).add(way));
      _claw.scale.setScalar(claw);
      _claw.updateMatrix();
      this.claws.setMatrixAt(n++, _claw.matrix);
    }
    this.mesh.geometry.instanceCount = this.claws.count = n;
    this.mesh.visible = this.claws.visible = n > 0;
    if (n) this.data.needsUpdate = this.claws.instanceMatrix.needsUpdate = true;
  }
}
const _claw = new THREE.Object3D();

const SPARK = `void main() { float r = length(vQ); if (r > 1.0) discard; float c = pow(1.0 - r, 2.2); gl_FragColor = vec4((vTint.rgb * c * 1.6 + pow(c, 5.0) * 1.5) * vTint.a, 1.0); }`;
const RING = `void main() { float r = length(vQ); if (r > 1.0) discard; float w = vTint.a; float c = smoothstep(0.24 * w + 0.02, 0.0, abs(r - (1.0 - 0.22 * w))) * w; gl_FragColor = vec4(vTint.rgb * c * 2.2, 1.0); }`;

export class Effects {
  constructor() {
    this.particles = 1;
    this.root = new THREE.Group();
    this.lines = new RopeSet(SIDES);
    this.ropes = Object.fromEntries(this.lines.ropes.map((rope) => [rope.side, rope]));
    this.root.add(this.lines.claws);
    this.sparks = billboards(320, SPARK);
    this.pool = Array.from({ length: 320 }, () => ({ life: 0, max: 1, size: 0.1, p: new THREE.Vector3(), v: new THREE.Vector3(), color: new THREE.Color(), drag: 1, g: 0 }));
    this.cursor = 0;
    this.rings = billboards(24, RING);
    this.ringPool = Array.from({ length: 24 }, () => ({ life: 0, max: 1, size: 1, p: new THREE.Vector3(), color: new THREE.Color() }));
    this.ringCursor = 0;
    this.rush = new Drift('rush');
    this.fx = new THREE.Group();
    this.fx.add(this.sparks, this.rings, this.rush.mesh, this.lines.mesh);
  }

  // Drops ropes at once, for restarts and course changes.
  reset() { this.lines.reset(); }

  spray(point, color, { count = 20, speed = 12, size = 0.16, life = 0.5, gravity = 14, normal = null, carry = null, drag = 2 } = {}) {
    count = Math.ceil(count * this.particles);
    for (let i = 0; i < count; i++) {
      const s = this.pool[this.cursor = (this.cursor + 1) % Math.ceil(this.pool.length * this.particles)];
      s.v.randomDirection().multiplyScalar(speed * (0.35 + Math.random() * 0.8));
      if (normal && s.v.dot(normal) < 0) s.v.addScaledVector(normal, -2 * s.v.dot(normal));
      if (carry) s.v.add(carry);
      s.p.copy(point);
      s.color.copy(color);
      s.max = s.life = life * (0.5 + Math.random() * 0.8);
      s.size = size * (0.5 + Math.random());
      s.g = gravity;
      s.drag = drag;
    }
  }

  ring(point, color, size, life = 0.45) {
    const r = this.ringPool[this.ringCursor = (this.ringCursor + 1) % this.ringPool.length];
    r.p.copy(point);
    r.color.copy(color);
    r.size = size;
    r.life = r.max = life;
  }

  update(dt, { muzzle, hooks, velocity }) {
    for (const side of SIDES) this.ropes[side].update(dt, muzzle(side, _m), hooks[side]);
    this.lines.flush();
    const S = this.sparks.geometry.attributes;
    const count = Math.ceil(this.pool.length * this.particles);
    this.sparks.geometry.instanceCount = count;
    this.sparks.visible = this.rings.visible = false;
    for (let i = 0; i < count; i++) {
      const s = this.pool[i];
      if (s.life > 0) {
        this.sparks.visible = true;
        s.life -= dt;
        s.v.y -= s.g * dt;
        s.v.multiplyScalar(Math.exp(-s.drag * dt));
        s.p.addScaledVector(s.v, dt);
      }
      const k = Math.max(0, s.life / s.max);
      S.aPos.setXYZ(i, s.p.x, s.p.y, s.p.z);
      S.aTint.setXYZW(i, s.color.r, s.color.g, s.color.b, k * 2);
      S.aSize.setXY(i, s.size * k, k > 0 ? 0.0016 : 0);
    }
    const R = this.rings.geometry.attributes;
    this.ringPool.forEach((r, i) => {
      if (r.life > 0) this.rings.visible = true;
      r.life = Math.max(0, r.life - dt);
      const k = r.life / r.max, grow = 1 - k * k;
      R.aPos.setXYZ(i, r.p.x, r.p.y, r.p.z);
      R.aTint.setXYZW(i, r.color.r, r.color.g, r.color.b, k);
      R.aSize.setXY(i, k > 0 ? r.size * (0.15 + grow) : 0, 0);
    });
    for (const { visible, geometry: { attributes: a } } of [this.sparks, this.rings]) if (visible) a.aPos.needsUpdate = a.aTint.needsUpdate = a.aSize.needsUpdate = true;
    this.rush.mesh.visible = this.particles >= 0.1;
    this.rush.mesh.geometry.instanceCount = Math.round(Drift.KINDS.rush.count * this.particles);
    this.rush.uniforms.uVel.value.copy(velocity);
    this.rush.uniforms.uK.value.z = smoothstep(34, 90, velocity.length()) * 0.30;
  }
}
const _m = new THREE.Vector3();
