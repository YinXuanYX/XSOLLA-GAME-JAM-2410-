import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { made } from '../../../core/made.js';
import { lerp } from '../../../core/noise.js';
import { EMBER_GLSL, LAKE, LAVA } from './lava.js';
import { CHUTE, chuteAt, ground } from './route.js';

const HALF = 21, SPAN = 2.4; // metres to either side, seconds between two looks at the flow

// The river of lava in the chute. It lies level across, so the banks cut its shore.
function ribbon(across, along) {
  const position = [], flow = [], index = [], was = new THREE.Vector3(), p = new THREE.Vector3();
  let far = 0;
  for (let j = 0; j <= along; j++) {
    const z = lerp(CHUTE.from + 96, CHUTE.to - 46, j / along), x = chuteAt(z), y = Math.max(ground(x, z, 0) + 1.7, LAKE - 0.4), turn = Math.atan2(chuteAt(z - 3) - chuteAt(z + 3), 6);
    p.set(x, y, z);
    if (j) far += p.distanceTo(was);
    was.copy(p);
    for (let i = 0; i <= across; i++) {
      const u = (i / across) * 2 - 1;
      position.push(x + u * HALF * Math.cos(turn), y + 0.35 * (1 - u * u), z + u * HALF * Math.sin(turn));
      flow.push(u, far, j / along);
    }
  }
  for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) { const a = j * (across + 1) + i, b = a + across + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

export class River {
  constructor() {
    this.mesh = new THREE.Mesh(made('caldera river', () => ribbon(10, 150)), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, tLava: LAVA.tLava, tDetail: { value: detailTexture() }, uRage: LAVA.uRage },
      vertexShader: 'attribute vec3 aFlow; varying vec3 vF, vW; void main() { vF = aFlow; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec3 vF, vW; uniform sampler2D tLava, tDetail; uniform float uRage; ${SKY_GLSL}${EMBER_GLSL}
        // R distance to the edge of a plate, B its relief. The middle runs faster than the sides, so the plates are looked
        // up twice and the two pictures take turns before either is pulled out of shape.
        vec4 plates(vec2 p, float k, float speed) {
          #ifdef LIGHT
            return texture2D(tLava, vec2(p.x, p.y - uClock.x * speed) * k);
          #else
            float a = fract(uClock.x / ${SPAN.toFixed(1)}), b = fract(a + 0.5);
            vec4 A = texture2D(tLava, vec2(p.x + 3.1, p.y - speed * a * ${SPAN.toFixed(1)}) * k), B = texture2D(tLava, vec2(p.x + 41.0, p.y - speed * b * ${SPAN.toFixed(1)} + 17.0) * k);
            return mix(A, B, abs(a * 2.0 - 1.0));
          #endif
        }
        void main() {
          float u = vF.x, off = abs(u), fast = mix(34.0, 9.0, off * off * 2.2);
          float wave = texture2D(tDetail, vec2(u * 0.3, vF.y * 0.011 - uClock.x * 0.30)).r;
          vec2 p = vec2(u * ${HALF.toFixed(1)} + (wave - 0.5) * 6.0, vF.y);
          vec4 big = plates(p, 1.0 / 62.0, fast), small = plates(p * vec2(1.0, 0.62), 1.0 / 23.0, fast * 0.62);
          #ifdef LIGHT
            float K = clamp(big.g * 0.95 + small.b * 0.45 + (wave - 0.45) * 0.5 + smoothstep(0.42, 0.62, off) * 0.35, 0.0, 1.0);
            gl_FragColor = vec4(mix(vec3(0.030, 0.022, 0.022), vec3(1.75 * K, 1.25 * K * K * K, 0.42 * K * K * K * K * K), smoothstep(0.16, 0.52, K)), 1.0); return;
          #endif
          float melt = smoothstep(0.64, 0.92, wave + (big.b - 0.5) * 0.9 - off * 0.10 + uRage * 0.03), seam = min(big.r * 1.1, small.r + 0.12);
          // Skin that has cooled on top, the gaps between the plates, and open melt where the current tears it.
          float T = max(smoothstep(0.30, 0.02, seam) * 0.86, 0.16 + small.b * 0.20);
          T = mix(T, 0.70 + (small.b - 0.5) * 0.55, melt);
          T = max(T, smoothstep(0.42, 0.62, off) * (0.60 + (small.b - 0.5) * 0.7));
          vec3 skin = vec3(0.028, 0.024, 0.026) * (0.4 + small.b * 1.5) * (uMid * 6.0 + 0.4) * (1.0 - melt);
          gl_FragColor = vec4(applyAir(skin + ember(T), cameraPosition, vW - cameraPosition), 1.0);
        }`,
    }));
  }

  setQuality(q) {
    const { material } = this.mesh;
    if (!!material.defines.LIGHT === !!q.light) return;
    if (q.light) material.defines.LIGHT = 1;
    else delete material.defines.LIGHT;
    material.needsUpdate = true;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
