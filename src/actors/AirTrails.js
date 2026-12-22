import * as THREE from 'three';

const SAMPLES = 22;
const SPACING = 1 / 75;

/** Two thin vapour lines left hanging in the air by the wrists. */
export class AirTrails {
  constructor() {
    const count = SAMPLES * 4;
    this.history = [new Float32Array(SAMPLES * 3), new Float32Array(SAMPLES * 3)];
    this.last = [new THREE.Vector3(), new THREE.Vector3()];
    this.carry = 0;
    this.strength = 0;
    this.shown = true;
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.along = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(count * 2);
    const idx = [];
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < SAMPLES; i++) {
        const v = (t * SAMPLES + i) * 2;
        uv.set([i / (SAMPLES - 1), -1, i / (SAMPLES - 1), 1], v * 2);
        if (i < SAMPLES - 1) idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
      }
    }
    g.setAttribute('position', this.position);
    g.setAttribute('aAlong', this.along);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uStrength: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 aAlong;
        varying vec2 vUv;
        varying float vNear;
        void main() {
          vUv = uv;
          vec4 mv = viewMatrix * vec4(position, 1.0);
          vec3 dir = mat3(viewMatrix) * aAlong;
          vec3 side = cross(dir, mv.xyz);
          float l = length(side);
          float width = mix(0.012, 0.045, uv.x);
          mv.xyz += l > 1e-5 ? side / l * uv.y * width : vec3(0.0);
          vNear = smoothstep(2.0, 6.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uStrength;
        varying vec2 vUv;
        varying float vNear;
        void main() {
          float body = 1.0 - vUv.y * vUv.y;
          float fade = smoothstep(0.0, 0.06, vUv.x) * pow(1.0 - vUv.x, 1.6);
          gl_FragColor = vec4(vec3(1.05, 1.08, 1.12), body * fade * uStrength * vNear * 0.6);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  reset(left, right) {
    for (let t = 0; t < 2; t++) {
      const p = t ? right : left;
      this.last[t].copy(p);
      for (let i = 0; i < SAMPLES; i++) p.toArray(this.history[t], i * 3);
    }
    this.carry = 0;
    this.strength = 0;
    this.mesh.visible = false;
  }

  update(dt, speed, left, right) {
    const want = THREE.MathUtils.smoothstep(speed, 45, 68);
    this.strength += (want - this.strength) * (1 - Math.exp(-6 * dt));
    this.carry += dt;
    const steps = Math.min(SAMPLES, Math.floor(this.carry / SPACING));
    for (let t = 0; t < 2; t++) {
      const now = t ? right : left;
      const h = this.history[t];
      if (steps > 0) {
        h.copyWithin(steps * 3, 0, (SAMPLES - steps) * 3);
        for (let i = 0; i < steps; i++) {
          const f = 1 - i / steps;
          h[i * 3] = this.last[t].x + (now.x - this.last[t].x) * f;
          h[i * 3 + 1] = this.last[t].y + (now.y - this.last[t].y) * f;
          h[i * 3 + 2] = this.last[t].z + (now.z - this.last[t].z) * f;
        }
        this.last[t].copy(now);
      }
    }
    this.carry -= Math.floor(this.carry / SPACING) * SPACING;
    this.mesh.visible = this.shown && this.strength > 0.01;
    this.material.uniforms.uStrength.value = this.strength;
    if (this.mesh.visible) this.write(left, right);
  }

  write(left, right) {
    const pos = this.position.array;
    const dir = this.along.array;
    for (let t = 0; t < 2; t++) {
      const h = this.history[t];
      const now = t ? right : left;
      for (let i = 0; i < SAMPLES; i++) {
        const v = (t * SAMPLES + i) * 6;
        const a = Math.max(0, i - 1) * 3;
        const b = Math.min(SAMPLES - 1, i + 1) * 3;
        const j = i * 3;
        const x = i ? h[j] : now.x;
        const y = i ? h[j + 1] : now.y;
        const z = i ? h[j + 2] : now.z;
        for (let e = 0; e < 6; e += 3) {
          pos[v + e] = x;
          pos[v + e + 1] = y;
          pos[v + e + 2] = z;
          dir[v + e] = h[b] - h[a];
          dir[v + e + 1] = h[b + 1] - h[a + 1];
          dir[v + e + 2] = h[b + 2] - h[a + 2];
        }
      }
    }
    this.position.needsUpdate = true;
    this.along.needsUpdate = true;
  }
}
