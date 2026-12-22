import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';

const COLOURS = [[1, 1, 1], [1.0, 0.075, 0.50], [0.035, 0.78, 0.80], [1.0, 0.46, 0.08], [1.0, 0.66, 0.36]];

// The bloom that wet air puts round every sign and lamp. One draw for the whole city.
export class Glows {
  constructor(lamps) {
    const n = lamps.length, at = new Float32Array(n * 4), tint = new Float32Array(n * 4), v = new THREE.Vector3();
    lamps.forEach(([matrix, [x, y, z, size, slot, power, blink], accent], i) => {
      v.set(x, y, z).applyMatrix4(matrix);
      const k = slot > 0 && slot < 4 ? ((slot - 1 + Math.floor(accent * 2.99)) % 3) + 1 : slot, c = COLOURS[k];
      at.set([v.x, v.y, v.z, size * matrix.getMaxScaleOnAxis()], i * 4);
      tint.set([c[0] * power, c[1] * power, c[2] * power, blink], i * 4);
    });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 4));
    g.instanceCount = n;
    this.uniforms = { ...ATMOS, uReach: { value: 1600 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aAt, aTint; uniform vec3 uClock, uFogParams; uniform float uReach; varying vec2 vQ; varying vec3 vC;
        void main() {
          vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); float d = -mv.z;
          float on = aTint.w > 0.0 ? smoothstep(0.55, 0.75, sin(uClock.x * 6.2832 / aTint.w + aAt.x)) : 1.0;
          float fade = smoothstep(4.0, 30.0, d) * smoothstep(uReach, uReach * 0.6, d) * exp(-uFogParams.x * d * 0.55) * on;
          vQ = position.xy; vC = aTint.rgb * fade;
          mv.xyz += vec3(position.xy, 0.0) * max(aAt.w, d * (aTint.w > 0.0 ? 0.0055 : 0.0)) + normalize(-mv.xyz) * min(aAt.w * 0.35, d * 0.3);
          gl_Position = fade > 0.004 ? projectionMatrix * mv : vec4(0.0, 0.0, 9.0, 1.0);
        }`,
      fragmentShader: `varying vec2 vQ; varying vec3 vC; void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; float k = 1.0 - r; gl_FragColor = vec4(vC * (k * k * 0.30 + pow(k, 12.0) * 0.5), 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  setQuality(q) { this.uniforms.uReach.value = q.light ? q.distance : q.lod < Infinity ? 900 : 1700; }
}
