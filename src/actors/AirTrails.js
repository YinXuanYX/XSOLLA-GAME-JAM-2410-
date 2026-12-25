import * as THREE from 'three';
import { VAPOURS } from '../net/looks.js';

const SAMPLES = 22;
const SPACING = 1 / 75;
// By id: metres wide where a line begins and where it ends, and the speeds between which it comes up. Vapour needs speed,
// what somebody paid for shows sooner.
const CUTS = {
  vapour: { wide: [0.012, 0.045], speed: [45, 68] },
  ember: { wide: [0.045, 0.16], speed: [26, 46] },
  neon: { wide: [0.05, 0.075], speed: [26, 46] },
  aurora: { wide: [0.08, 0.62], speed: [26, 46] },
  stardust: { wide: [0.07, 0.40], speed: [26, 46] },
};
export const STYLES = Object.keys(CUTS);

/** Two lines left hanging in the air by the wrists: thin vapour, or what somebody wears instead. */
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
    const hand = new Float32Array(count);
    const idx = [];
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < SAMPLES; i++) {
        const v = (t * SAMPLES + i) * 2;
        uv.set([i / (SAMPLES - 1), -1, i / (SAMPLES - 1), 1], v * 2);
        hand.fill(t, v, v + 2);
        if (i < SAMPLES - 1) idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
      }
    }
    g.setAttribute('position', this.position);
    g.setAttribute('aAlong', this.along);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aHand', new THREE.BufferAttribute(hand, 1));
    g.setIndex(idx);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uStrength: { value: 0 }, uStyle: { value: 0 }, uWide: { value: new THREE.Vector2(...CUTS.vapour.wide) }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 aAlong;
        attribute float aHand;
        uniform vec2 uWide;
        varying vec2 vUv;
        varying float vNear, vHand;
        void main() {
          vUv = uv;
          vHand = aHand;
          vec4 mv = viewMatrix * vec4(position, 1.0);
          vec3 dir = mat3(viewMatrix) * aAlong;
          vec3 side = cross(dir, mv.xyz);
          float l = length(side);
          // On a rival far away a line still gets about a pixel.
          float width = max(mix(uWide.x, uWide.y, uv.x), -mv.z * 0.001);
          mv.xyz += l > 1e-5 ? side / l * uv.y * width : vec3(0.0);
          vNear = smoothstep(2.0, 6.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uStrength, uTime;
        uniform int uStyle;
        varying vec2 vUv;
        varying float vNear, vHand;
        float lot(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float cloud(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f *= f * (3.0 - 2.0 * f);
          return mix(mix(lot(i), lot(i + vec2(1.0, 0.0)), f.x), mix(lot(i + vec2(0.0, 1.0)), lot(i + 1.0), f.x), f.y);
        }
        void main() {
          float body = 1.0 - vUv.y * vUv.y;
          float fade = smoothstep(0.0, 0.06, vUv.x) * pow(1.0 - vUv.x, 1.6);
          vec3 color = vec3(1.05, 1.08, 1.12);
          float show = body * fade * 0.6;
          // When this bit of the line was laid, in seconds. What goes by it stays where it is in the air.
          float laid = uTime - vUv.x * ${((SAMPLES - 1) * SPACING).toFixed(4)};
          if (uStyle == 1) {
            // A glowing thread that breaks up into sparks and goes out.
            float n = cloud(vec2(laid * 75.0, vUv.y * 2.4 + vHand * 9.0)), left = 1.0 - vUv.x;
            float thread = exp(-9.0 * vUv.y * vUv.y) * left * left, spark = smoothstep(0.60 + 0.25 * vUv.x, 0.74 + 0.25 * vUv.x, n) * body;
            color = mix(vec3(1.0, 0.10, 0.015), vec3(2.6, 1.25, 0.32), clamp(thread * 1.1 + spark * left * 0.8, 0.0, 1.0));
            show = (thread * 1.25 + spark * 1.1 * sqrt(left)) * smoothstep(0.0, 0.04, vUv.x);
          } else if (uStyle == 2) {
            // A white-hot line in a tube of colour, one colour for each hand, with a hum in it.
            float d = abs(vUv.y), core = smoothstep(0.30, 0.16, d), tube = exp(-2.6 * d * d) * body;
            vec3 hue = mix(vec3(1.7, 0.16, 1.25), vec3(0.72, 1.7, 0.10), vHand);
            color = mix(hue, vec3(2.0) * mix(vec3(1.0), hue, 0.18), core);
            show = max(core, tube * 0.85) * smoothstep(0.0, 0.03, vUv.x) * smoothstep(1.0, 0.72, vUv.x) * (0.90 + 0.10 * sin(uTime * 41.0 + vUv.x * 60.0));
          } else if (uStyle == 3) {
            // A curtain: bright along the lower hem, in folds, green that goes over into violet.
            float up = vUv.y * 0.5 + 0.5, fold = cloud(vec2(laid * 38.0, uTime * 0.9 + vHand * 7.0)), ray = 0.45 + 0.55 * cloud(vec2(laid * 190.0, uTime * 2.0 + vHand * 5.0));
            float hem = smoothstep(0.0, 0.10, up) * pow(1.0 - up, 1.1) * 1.9;
            color = mix(vec3(0.05, 1.45, 0.60), vec3(0.72, 0.16, 1.60), clamp(up * 0.95 + (fold - 0.5) * 0.7 + vUv.x * 0.35, 0.0, 1.0));
            show = hem * (0.55 + 0.8 * fold) * (0.35 + 0.65 * ray) * smoothstep(0.0, 0.08, vUv.x) * pow(1.0 - vUv.x, 0.7) * 1.25;
          } else if (uStyle == 4) {
            // Grains of light in two sizes. Each flares up once in a while, and a faint gold band holds them together.
            float dust = 0.0;
            for (int k = 0; k < 2; k++) {
              vec2 q = vec2(laid * (k == 0 ? 110.0 : 190.0), vUv.y * (k == 0 ? 2.2 : 4.0) + vHand * 13.0), cell = floor(q);
              float a = lot(cell + float(k) * 31.0), b = lot(cell + 9.0);
              vec2 d = (fract(q) - 0.5 - 0.3 * vec2(a - 0.5, b - 0.5)) * vec2(1.0, 1.15);
              float flare = pow(0.5 + 0.5 * sin(uTime * (3.0 + 5.0 * a) + b * 40.0), 3.0), size = length(d);
              dust += (smoothstep(0.22, 0.02, size) + smoothstep(0.05, 0.0, min(abs(d.x), abs(d.y))) * smoothstep(0.48, 0.05, size) * 0.8) * flare * step(0.25, a);
            }
            float left = pow(1.0 - vUv.x, 0.7), thread = exp(-26.0 * vUv.y * vUv.y);
            color = mix(vec3(1.35, 0.62, 0.08), vec3(3.0, 2.7, 1.9), clamp(dust + thread * (1.0 - vUv.x), 0.0, 1.0));
            show = (clamp(dust * 1.3, 0.0, 1.0) * sqrt(body) + 0.34 * exp(-3.2 * vUv.y * vUv.y) * body + thread * 0.5 * left) * left * smoothstep(0.0, 0.05, vUv.x);
          }
          gl_FragColor = vec4(color, min(1.0, show) * uStrength * vNear);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.wear(VAPOURS[0].id);
  }

  wear(trail) {
    const { uStyle, uWide } = this.material.uniforms;
    this.cut = CUTS[trail];
    uStyle.value = STYLES.indexOf(trail);
    uWide.value.set(...this.cut.wide);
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

  // `wind` carries off what the wrists of somebody who stands still leave behind, in metres a second. So a line can be seen without flying.
  update(dt, speed, left, right, wind = null) {
    const want = wind ? 1 : THREE.MathUtils.smoothstep(speed, ...this.cut.speed);
    this.strength += (want - this.strength) * (1 - Math.exp(-6 * dt));
    this.material.uniforms.uTime.value = (this.material.uniforms.uTime.value + dt) % 1000;
    if (wind) {
      for (const h of this.history) for (let i = 0; i < h.length; i += 3) { h[i] += wind.x * dt; h[i + 1] += wind.y * dt; h[i + 2] += wind.z * dt; }
      for (const p of this.last) p.addScaledVector(wind, dt);
    }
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
