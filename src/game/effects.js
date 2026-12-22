import * as THREE from 'three';
import { SIDES } from '../core/flight.js';
import { ATMOS } from '../render/atmosphere.js';
import { billboards, sideColor } from '../world/markers.js';
import { surface } from '../render/surfaces.js';
import { crease, join } from '../world/shapes.js';
import { Drift } from '../world/scenery.js';
import { smoothstep } from '../core/noise.js';

const SEGMENTS = 28;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

Drift.KINDS.rush = { count: 420, box: [46, 34, 90], size: [0.022, 1.1], fall: [0, 0, 0], tint: [1.6, 1.6, 1.6], streak: 1, spin: 0, alpha: 0 };

export class Rope {
  // `shy` ropes belong to others and fade before they cross the lens.
  constructor(side, { shy = false } = {}) {
    const color = sideColor(side);
    this.side = side;
    this.out = 0;
    this.state = 'idle';
    this.age = 0;
    this.tip = new THREE.Vector3();
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array((SEGMENTS + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.position);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: SEGMENTS + 1 }, (_, i) => [i / SEGMENTS, 0, i / SEGMENTS, 1]).flat(), 2));
    const idx = [];
    for (let i = 0; i < SEGMENTS; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, uColor: { value: color }, uLen: { value: 1 }, uFade: { value: 1 }, uShy: { value: Number(shy) } },
      vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = viewMatrix * vec4(position, 1.0); vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vD; uniform vec3 uColor, uClock; uniform float uLen, uFade, uShy;
        void main() {
          float y = abs(vUv.y * 2.0 - 1.0), core = smoothstep(0.34, 0.16, y), halo = pow(1.0 - y, 2.4);
          float pulse = smoothstep(0.86, 1.0, fract(vUv.x * uLen * 0.045 + uClock.x * 3.2));
          vec3 c = uColor * (halo * 0.9 + core * 1.5) + core * (0.75 + pulse * 1.6);
          gl_FragColor = vec4(c, clamp(core + halo * 0.55, 0.0, 1.0) * uFade * mix(1.0, smoothstep(5.0, 13.0, vD), uShy));
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    const parts = [new THREE.OctahedronGeometry(0.2, 0)];
    for (let i = 0; i < 3; i++) parts.push(new THREE.ConeGeometry(0.075, 0.75, 5).rotateX(Math.PI / 2 - 0.55).translate(0, 0.2, 0.18).rotateZ((i / 3) * Math.PI * 2));
    this.claw = new THREE.Mesh(crease(join(parts), 0.4), surface('gold'));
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

  update(dt, muzzle, hook, eye) {
    this.age += dt;
    if (this.state === 'idle') { this.mesh.visible = this.claw.visible = false; return; }
    if (hook.active) this.tip.copy(hook.anchor);
    else if (this.state === 'out') this.release();
    let reach = 1, wave = 0, fade = 1;
    if (this.state === 'out') {
      reach = Math.min(1, this.age / 0.055);
      wave = Math.exp(-this.age * 9) * 1.5;
    } else {
      reach = 1 - smoothstep(0, 0.2, this.age);
      fade = reach;
      wave = 0.8 * (1 - reach);
      if (this.age > 0.2) this.state = 'idle';
    }
    this.mesh.visible = this.claw.visible = true;
    _a.copy(muzzle);
    _b.copy(this.tip).sub(muzzle);
    const len = _b.length() * reach;
    if (len < 0.01) { this.mesh.visible = this.claw.visible = false; return; }
    _b.normalize();
    _c.crossVectors(_b, _up).normalize();
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS, w = Math.sin(t * Math.PI) * wave;
      _d.copy(_a).addScaledVector(_b, len * t);
      _d.addScaledVector(_c, Math.sin(t * 22 - this.age * 60) * w * 0.55);
      _d.y += Math.cos(t * 17 - this.age * 48) * w * 0.55;
      const toEye = _side.subVectors(eye, _d), dist = toEye.length();
      toEye.cross(_b).normalize().multiplyScalar(0.075 + dist * 0.0021);
      this.position.setXYZ(i * 2, _d.x + toEye.x, _d.y + toEye.y, _d.z + toEye.z);
      this.position.setXYZ(i * 2 + 1, _d.x - toEye.x, _d.y - toEye.y, _d.z - toEye.z);
    }
    this.position.needsUpdate = true;
    this.mesh.material.uniforms.uLen.value = len;
    this.mesh.material.uniforms.uFade.value = fade;
    this.claw.scale.setScalar(this.state === 'back' ? reach : 1);
    this.claw.position.copy(_a).addScaledVector(_b, len);
    this.claw.lookAt(_d.copy(this.claw.position).add(_b));
  }
}
const _side = new THREE.Vector3();

const SPARK = `void main() { float r = length(vQ); if (r > 1.0) discard; float c = pow(1.0 - r, 2.2); gl_FragColor = vec4((vTint.rgb * c * 1.6 + pow(c, 5.0) * 1.5) * vTint.a, 1.0); }`;
const RING = `void main() { float r = length(vQ); if (r > 1.0) discard; float w = vTint.a; float c = smoothstep(0.24 * w + 0.02, 0.0, abs(r - (1.0 - 0.22 * w))) * w; gl_FragColor = vec4(vTint.rgb * c * 2.2, 1.0); }`;

export class Effects {
  constructor() {
    this.particles = 1;
    this.root = new THREE.Group();
    this.ropes = { left: new Rope('left'), right: new Rope('right') };
    for (const r of Object.values(this.ropes)) this.root.add(r.claw);
    this.sparks = billboards(320, SPARK);
    this.pool = Array.from({ length: 320 }, () => ({ life: 0, max: 1, size: 0.1, p: new THREE.Vector3(), v: new THREE.Vector3(), color: new THREE.Color(), drag: 1, g: 0 }));
    this.cursor = 0;
    this.rings = billboards(24, RING);
    this.ringPool = Array.from({ length: 24 }, () => ({ life: 0, max: 1, size: 1, p: new THREE.Vector3(), color: new THREE.Color() }));
    this.ringCursor = 0;
    this.rush = new Drift('rush');
    this.fx = new THREE.Group();
    this.fx.add(this.sparks, this.rings, this.rush.mesh, this.ropes.left.mesh, this.ropes.right.mesh);
  }

  // Drops ropes at once, for restarts and course changes.
  reset() {
    for (const r of Object.values(this.ropes)) r.state = 'idle';
  }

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

  update(dt, { muzzle, hooks, eye, velocity }) {
    for (const side of SIDES) this.ropes[side].update(dt, muzzle(side, _m), hooks[side], eye);
    const S = this.sparks.geometry.attributes;
    const count = Math.ceil(this.pool.length * this.particles);
    this.sparks.geometry.instanceCount = count;
    for (let i = 0; i < count; i++) {
      const s = this.pool[i];
      if (s.life > 0) {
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
      r.life = Math.max(0, r.life - dt);
      const k = r.life / r.max, grow = 1 - k * k;
      R.aPos.setXYZ(i, r.p.x, r.p.y, r.p.z);
      R.aTint.setXYZW(i, r.color.r, r.color.g, r.color.b, k);
      R.aSize.setXY(i, k > 0 ? r.size * (0.15 + grow) : 0, 0);
    });
    for (const attrs of [S, R]) for (const name of ['aPos', 'aTint', 'aSize']) attrs[name].needsUpdate = true;
    this.rush.mesh.visible = this.particles >= 0.1;
    this.rush.mesh.geometry.instanceCount = Math.round(Drift.KINDS.rush.count * this.particles);
    this.rush.uniforms.uVel.value.copy(velocity);
    this.rush.uniforms.uK.value.z = smoothstep(34, 90, velocity.length()) * 0.30;
  }
}
const _m = new THREE.Vector3();
