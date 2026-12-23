import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../../core/noise.js';

// Soft billows that face the eye: spray, mist and dust. Where each one is follows from the time alone, so there is
// nothing to simulate and every screen sees the same cloud.
export class Puffs {
  constructor(count, tint) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.mood = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aAt', this.at); g.setAttribute('aMood', this.mood);
    const r = rng(count * 7 + 1);
    this.seeds = Array.from({ length: count }, () => [r(), r(), r(), r(), r()]);
    this.count = count;
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, tLinear: { value: null }, uScreen: { value: new THREE.Vector2(1, 1) }, uTint: { value: new THREE.Color(...tint) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, defines: {},
      vertexShader: /* glsl */ `
        attribute vec4 aAt, aMood; varying vec2 vQ; varying vec4 vMood; varying vec3 vW; varying float vSize;
        void main() {
          vec4 c = viewMatrix * vec4(aAt.xyz, 1.0); float a = aMood.y * 6.283 + aMood.x * 0.6, s = sin(a), k = cos(a);
          vQ = position.xy; vMood = aMood; vSize = aAt.w; vec2 q = mat2(k, s, -s, k) * position.xy; vW = aAt.xyz;
          // Whoever flies through the cloud still has to see where they are going.
          vMood.z *= smoothstep(aAt.w * 1.2, aAt.w * 1.2 + 34.0, -c.z);
          gl_Position = projectionMatrix * (c + vec4(q * aAt.w, 0.0, 0.0)); if (vMood.z < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vMood; varying vec3 vW; varying float vSize; uniform sampler2D tDetail, tLinear; uniform vec2 uScreen; uniform vec3 uTint;
        ${SKY_GLSL}
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          vec4 n = texture2D(tDetail, vQ * 0.16 + vMood.yx * vec2(3.1, 0.12)); float m = texture2D(tDetail, vQ * 0.43 + vMood.y * 7.0).r;
          float a = smoothstep(1.0, 0.25, r + (n.r - 0.5) * 0.9 + (m - 0.5) * 0.5) * vMood.z;
          #ifdef SOFT
            a *= smoothstep(0.0, vSize * 0.6, texture2D(tLinear, gl_FragCoord.xy / uScreen).r - distance(cameraPosition, vW));
          #endif
          // Thick puffs are brightest on the side of the sun, and glow when it stands behind them.
          vec3 ray = vW - cameraPosition; float mu = max(dot(normalize(ray), uSunDir), 0.0), top = 0.62 + 0.5 * vQ.y * 0.6 + (n.r - 0.5) * 0.9;
          vec3 c = uTint * (uSunCol * (0.14 * clamp(top, 0.0, 1.4) + 0.16 * pow(mu, 6.0)) * vMood.w + mix(uHorizon, uMid, 0.55) * 0.52);
          gl_FragColor = vec4(applyAir(c, cameraPosition, ray), a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  setQuality(q) {
    this.share = q.flat ? 0.2 : q.light ? 0.34 : q.particles < 1 ? 0.65 : 1;
    const soft = !q.light;
    if (Boolean(this.mesh.material.defines.SOFT) !== soft) { if (soft) this.mesh.material.defines.SOFT = 1; else delete this.mesh.material.defines.SOFT; this.mesh.material.needsUpdate = true; }
  }

  // `place(seed, i)` returns { x, y, z, size, age, alpha, sun } or null for one that is not out.
  update(pipeline, place) {
    const n = Math.round(this.count * this.share), { array } = this.at, mood = this.mood.array;
    let shown = 0;
    for (let i = 0; i < n; i++) {
      const p = place(this.seeds[i], i, n);
      if (!p || p.alpha < 0.005) continue;
      const k = shown++ * 4;
      array[k] = p.x; array[k + 1] = p.y; array[k + 2] = p.z; array[k + 3] = p.size * (this.share < 0.5 ? 1.35 : 1);
      mood[k] = p.age; mood[k + 1] = this.seeds[i][4]; mood[k + 2] = p.alpha; mood[k + 3] = p.sun ?? 1;
    }
    this.mesh.geometry.instanceCount = shown;
    this.mesh.visible = shown > 0;
    this.at.needsUpdate = this.mood.needsUpdate = true;
    this.uniforms.tLinear.value = pipeline.linear?.texture ?? null;
    this.uniforms.uScreen.value.set(pipeline.w, pipeline.h);
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
