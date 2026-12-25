import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { TUBES } from './kit.js';

const _v = new THREE.Vector3();

// Every lamp of the city in world space: x, y, z, size, r, g, b, blink.
export function worldLamps(list) {
  const out = new Float32Array(list.length * 8);
  list.forEach(([matrix, [x, y, z, size, slot, power, blink], accent], i) => {
    _v.set(x, y, z).applyMatrix4(matrix);
    const k = slot > 0 && slot < 4 ? ((slot - 1 + Math.floor(accent * 2.99)) % 3) + 1 : slot, c = TUBES[k];
    out.set([_v.x, _v.y, _v.z, size * matrix.getMaxScaleOnAxis(), c[0] * power, c[1] * power, c[2] * power, blink], i * 8);
  });
  return out;
}

// What the lamps throw on walls, floors and wet air: one coarse 3D picture of light round the line.
const CELL = 8, NX = 64, NY = 44, NZ = 424;
export const VOLUME_GLSL = /* glsl */ `
uniform highp sampler3D tLight; uniform vec3 uLightMin, uLightSize;
vec3 lightAt(vec3 p) { vec3 q = (p - uLightMin) / uLightSize; if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0)))) return vec3(0.0); vec3 c = texture(tLight, q).rgb; return c * c * 2.2; }`;

// Many lamps together never wash a wall out.
const soft = (v) => v / (1 + 0.55 * v);
export class LightVolume {
  constructor(lamps, centre, cell = CELL) {
    const nx = Math.round((NX * CELL) / cell), ny = Math.round((NY * CELL) / cell), nz = Math.round((NZ * CELL) / cell), min = new THREE.Vector3(centre.x - (nx * cell) / 2, -76, 60 - nz * cell), sum = new Float32Array(nx * ny * nz * 3);
    Object.assign(this, { nx, ny, nz, cell, min, sum });
    for (let i = 0; i < lamps.length; i += 8) {
      if (lamps[i + 7] > 0) continue;
      const reach = Math.min(64, 12 + lamps[i + 3] * 2.1), x = (lamps[i] - min.x) / cell - 0.5, y = (lamps[i + 1] - min.y) / cell - 0.5, z = (lamps[i + 2] - min.z) / cell - 0.5, r = reach / cell;
      for (let c = Math.max(0, Math.ceil(z - r)); c <= Math.min(nz - 1, z + r); c++) for (let b = Math.max(0, Math.ceil(y - r)); b <= Math.min(ny - 1, y + r); b++) for (let a = Math.max(0, Math.ceil(x - r)); a <= Math.min(nx - 1, x + r); a++) {
        const d = ((a - x) ** 2 + (b - y) ** 2 + (c - z) ** 2) / (r * r);
        if (d >= 1) continue;
        const k = ((1 - d) * (1 - d)) / (1 + 5 * d), at = (c * ny * nx + b * nx + a) * 3;
        for (let j = 0; j < 3; j++) sum[at + j] += lamps[i + 4 + j] * k;
      }
    }
  }

  at = (x, y, z, out) => {
    const { nx, ny, nz, cell, min, sum } = this, a = Math.floor((x - min.x) / cell), b = Math.floor((y - min.y) / cell), c = Math.floor((z - min.z) / cell), i = (c * ny * nx + b * nx + a) * 3;
    if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) out[0] = out[1] = out[2] = 0;
    else for (let j = 0; j < 3; j++) out[j] = soft(sum[i + j]) * 0.73;
    return out;
  };

  uniforms() {
    const { nx, ny, nz, cell, min, sum } = this, data = new Uint8Array(nx * ny * nz * 4);
    for (let i = 0; i < nx * ny * nz; i++) for (let j = 0; j < 3; j++) data[i * 4 + j] = 255 * Math.sqrt(Math.min(1, soft(sum[i * 3 + j]) / 3));
    const t = new THREE.Data3DTexture(data, nx, ny, nz);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.sum = null;
    return { tLight: { value: t }, uLightMin: { value: min }, uLightSize: { value: new THREE.Vector3(nx, ny, nz).multiplyScalar(cell) } };
  }
}

// The bloom that wet air puts round every sign and lamp. One draw for the whole city.
export class Glows {
  constructor(lamps) {
    const n = lamps.length / 8, g = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(lamps, 8);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', new THREE.InterleavedBufferAttribute(data, 4, 0));
    g.setAttribute('aTint', new THREE.InterleavedBufferAttribute(data, 4, 4));
    g.instanceCount = n;
    this.uniforms = { ...ATMOS, uReach: { value: 1600 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aAt, aTint; uniform vec3 uClock, uFogParams; uniform float uReach; varying vec2 vQ; varying vec3 vC; varying float vSpark;
        void main() {
          vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); float d = -mv.z, flash = step(0.001, aTint.w);
          float on = flash > 0.0 ? smoothstep(0.35, 0.8, sin(uClock.x * 6.2832 / aTint.w + aAt.x)) : 1.0;
          float fade = smoothstep(4.0, 30.0, d) * smoothstep(uReach, uReach * 0.6, d) * exp(-uFogParams.x * d * 0.30) * on;
          vQ = position.xy; vC = aTint.rgb * fade; vSpark = flash;
          float size = flash > 0.0 ? max(aAt.w * 0.30, d * 0.0042) : aAt.w;
          mv.xyz += vec3(position.xy, 0.0) * size + normalize(-mv.xyz) * min(aAt.w * 0.35, d * 0.3);
          gl_Position = fade > 0.004 ? projectionMatrix * mv : vec4(0.0, 0.0, 9.0, 1.0);
        }`,
      fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vSpark; void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; float k = 1.0 - r; gl_FragColor = vec4(vC * (k * k * k * 0.20 + vSpark * (pow(k, 14.0) * 2.4 + k * k * 0.16)), 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  setQuality(q) { this.uniforms.uReach.value = q.light ? 300 : q.lod < Infinity ? 800 : q.detail ? 1700 : 1200; }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
