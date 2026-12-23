import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../setpieces/util.js';
import { bed } from './bay.js';
import { free, layer } from './engine.js';
import { AIR } from './paint.js';
import { track } from './route.js';
import { SUMMIT } from './ruins.js';

// Fires burn in bowls round the last court and on the great tower's rock: [x, y, z, height].
export const FIRES = [[-22.5, 6.4, -2936, 4.2], [22.5, 6.4, -2936, 4.2], [-22.5, 6.4, -2966, 4.2], [22.5, 6.4, -2966, 4.2], ...[-1, 1].flatMap((s) => [[s * 15, SUMMIT.y + 3.4, SUMMIT.z + 21, 7.5], [s * 19.5, SUMMIT.y + 3.4, SUMMIT.z + 4, 6.5]])];

// Rays as wide as a boat glide over the reef under the line, each on its own slow ring.
function mantas() {
  const r = rng(140), list = [], p = new THREE.Vector3();
  for (let tries = 0; list.length < 15 && tries < 4000; tries++) {
    const s = r() < 0.75 ? 2030 + 800 * r() : 60 + 420 * r(), off = (r() < 0.5 ? -1 : 1) * (14 + 32 * r()), ring = 9 + 13 * r(), turn = r() * 6.283;
    track.place(s, off, 0, p);
    let deep = true;
    for (let k = 0; k < 10 && deep; k++) deep = bed(p.x + Math.cos(k * 0.628) * ring, p.z + Math.sin(k * 0.628) * ring) < -2.1;
    if (deep && list.every(([x, z]) => Math.hypot(x - p.x, z - p.z) > 34)) list.push([p.x, p.z, ring * (r() < 0.5 ? -1 : 1), turn]);
  }
  return list;
}

export class Life {
  constructor() {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    // Half a wing is five points deep and five wide, mirrored. x runs out along the wing, z back to the tail.
    const pos = [], idx = [], rows = [[0, -1.5, 1.7], [0.9, -1.35, 1.25], [2.0, -0.75, 0.85], [3.1, 0.15, 0.80], [3.9, 0.95, 1.05]];
    for (const s of [-1, 1]) {
      const first = pos.length / 3;
      for (const [x, z0, z1] of rows) for (let k = 0; k < 4; k++) { const t = k / 3; pos.push(s * x, 0.34 * Math.sin(t * Math.PI) * (1 - x / 4.2), z0 + (z1 - z0) * t); }
      for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { const a = first + i * 4 + k, b = a + 4; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const tail = pos.length / 3;
    pos.push(-0.12, 0, 1.6, 0.12, 0, 1.6, 0, 0, 5.4); idx.push(tail, tail + 1, tail + 2);
    const g = new THREE.InstancedBufferGeometry(), swim = mantas();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g.setAttribute('aSwim', new THREE.InstancedBufferAttribute(new Float32Array(swim.flat()), 4)); g.instanceCount = swim.length;
    const glide = (deep) => /* glsl */ `attribute vec4 aSwim; uniform vec3 uClock; varying float vBelly; varying vec4 vP;
      void main() {
        float way = sign(aSwim.z), a = aSwim.w + way * uClock.x * 3.4 / abs(aSwim.z), beat = uClock.x * 1.5 + aSwim.w * 5.0;
        vec2 out1 = vec2(cos(a), sin(a)), go = vec2(-out1.y, out1.x) * way; vec3 q = position * 1.15; float wing = abs(q.x);
        q.y += sin(beat - wing * 0.45) * 0.055 * wing * wing;
        vec3 p = vec3(aSwim.x, ${deep}, aSwim.y) + vec3(out1.x, 0.0, out1.y) * abs(aSwim.z) + vec3(-go.y, 0.0, go.x) * q.x + vec3(0.0, q.y, 0.0) - vec3(go.x, 0.0, go.y) * q.z;
        vBelly = smoothstep(2.6, 4.2, wing); vP = vec4(p, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`;
    this.rays = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...ATMOS }, side: THREE.DoubleSide, vertexShader: glide('-1.5 + 0.5 * sin(uClock.x * 0.4 + aSwim.w * 3.0)'), fragmentShader: 'varying float vBelly; void main() { gl_FragColor = vec4(mix(vec3(0.010, 0.016, 0.024), vec3(0.16, 0.18, 0.18), vBelly * 0.5), 1.0); }' }));
    // The sea is solid on Low, so there they are shades lying on it.
    this.shades = layer(g, { uniforms: { ...ATMOS }, vertexShader: glide('0.10').replace('q.y += sin', 'q.y = 0.0 * sin').replace('vP = vec4(p, 0.0)', 'vP = vec4(p, air(p))').replace('void main', `${AIR}\nvoid main`), fragmentShader: 'varying float vBelly; varying vec4 vP; void main() { gl_FragColor = vec4(0.004, 0.050, 0.085, (0.62 - 0.2 * vBelly) * (1.0 - vP.w)); }' }, -19);
    this.rays.frustumCulled = false;
    this.root.add(this.rays);
    this.fx.add(this.shades);

    const flame = new THREE.InstancedBufferGeometry();
    flame.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); flame.setIndex([0, 1, 2, 0, 2, 3]);
    flame.setAttribute('aFire', new THREE.InstancedBufferAttribute(new Float32Array(FIRES.flat()), 4)); flame.instanceCount = FIRES.length;
    this.fires = layer(flame, {
      uniforms: { ...ATMOS, tDetail: { value: detailTexture() } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aFire; varying vec2 vQ; varying float vSeed;
        void main() { vQ = position.xy; vSeed = fract(aFire.x * 0.137 + aFire.z * 0.071); vec3 p = aFire.xyz + vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) * position.x * aFire.w * 0.42 + vec3(0.0, position.y * aFire.w, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying vec2 vQ; varying float vSeed; uniform sampler2D tDetail; ${SKY_GLSL}
        void main() {
          float t = uClock.x, n = texture2D(tDetail, vec2(vQ.x * 0.14 + vSeed, vQ.y * 0.22 - t * 0.55)).r, h = vQ.y, x = abs(vQ.x + (n - 0.5) * 1.1 * h), wide = (0.62 - 0.55 * h) * smoothstep(-0.02, 0.10, h), body = smoothstep(wide, wide * 0.35, x + (0.5 - n) * 0.7 * h) * smoothstep(1.0, 0.55, h + (0.5 - n) * 0.5);
          vec3 c = mix(vec3(2.6, 0.50, 0.06), vec3(5.2, 2.6, 0.62), smoothstep(0.35, 0.95, body - h * 0.35));
          gl_FragColor = vec4(c * body, body * 0.8);
        }`,
    }, 4);
    this.fx.add(this.fires);
  }

  setQuality(q) { this.light = q.light; }

  update(eye) {
    const reef = (eye.z < -1500 && eye.z > -2560) || eye.z > -560;
    this.rays.visible = !this.light && reef;
    this.shades.visible = this.light && reef;
    this.fires.visible = eye.z < -2350;
  }

  dispose() { free(this.root); free(this.fx); }
}
