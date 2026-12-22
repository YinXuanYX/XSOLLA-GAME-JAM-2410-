import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../setpieces/util.js';

// White water in the air: the racer's own spray and the blowholes. Every drop is worked out on the GPU from the
// clock and a seed, so nothing is uploaded while you fly.
const FOAM = /* glsl */ `vec3 foamLight() { return uSunCol * 0.17 + uMid * 0.62 + uHorizon * 0.10; }`;

const quads = (count, seed) => {
  const g = new THREE.InstancedBufferGeometry(), r = rng(seed);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => r()), 4));
  g.instanceCount = count;
  return g;
};
const layer = (geometry, options, order = 4) => {
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...options }));
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
};

const BLOB = /* glsl */ `
varying vec2 vQ; varying vec4 vS; varying float vA; varying vec3 vW; uniform sampler2D tDetail;
${SKY_GLSL} ${FOAM}
void main() {
  float r = dot(vQ, vQ); if (r > 1.0) discard;
  float n = texture2D(tDetail, vQ * (0.10 + 0.08 * vS.x) + vS.yz + uClock.x * 0.05).r;
  float a = vA * smoothstep(1.0, 0.15, r + (0.5 - n) * 1.5);
  gl_FragColor = vec4(applyAir(foamLight() * (0.80 + 0.45 * n), cameraPosition, vW - cameraPosition), a);
}`;

// Two curtains thrown out sideways, a rooster tail behind, and a cloud of drops.
export class Spray {
  constructor() {
    this.root = new THREE.Group();
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, uAt: { value: new THREE.Vector3() }, uGo: { value: new THREE.Vector3(0, 0, -1) }, uPower: { value: 0 }, uDust: { value: 0 } };
    const pos = [], idx = [], rows = 26;
    // x: which sheet (-1 left, 0 tail, 1 right), y: 0 at the water to 1 at the crest, z: 0 at the feet to 1 far behind.
    [-1, 1, 0].forEach((sheet, k) => {
      for (let i = 0; i <= rows; i++) for (const y of [0, 0.5, 1]) pos.push(sheet, y, i / rows);
      for (let i = 0; i < rows; i++) for (const j of [0, 1]) { const a = k * (rows + 1) * 3 + i * 3 + j; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.sheets = layer(g, {
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `uniform vec3 uAt, uGo, uClock; uniform float uPower; varying vec2 vQ; varying float vA, vTail; varying vec3 vW;
        void main() {
          float back = position.z, up = position.y, side = position.x, wob = sin(back * 19.0 - uClock.x * 17.0 + side * 2.0) * 0.16 * back;
          vec3 across = vec3(-uGo.z, 0.0, uGo.x); float reach = side == 0.0 ? 15.0 : 21.0;
          vec3 p = vec3(uAt.x, 0.05, uAt.z) - uGo * (back * reach - 5.5);
          float crest = side == 0.0 ? 4.6 * sin(min(1.0, back * 1.25) * 3.1416) * (1.0 - 0.35 * back) : 3.1 * smoothstep(0.0, 0.30, back) * pow(1.0 - back, 0.6);
          p.y += up * crest * uPower * (1.0 + wob);
          p += across * (side * (0.25 + back * 8.5 + up * (0.5 + back * 4.5)) + (side == 0.0 ? wob * 2.0 : 0.0));
          vQ = vec2(back * reach * 0.16, up); vTail = 1.0 - abs(side); vA = uPower * smoothstep(0.0, 0.06, back) * smoothstep(1.0, 0.45, back); vW = p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vA, vTail; varying vec3 vW; uniform sampler2D tDetail; uniform float uDust; ${SKY_GLSL} ${FOAM}
        void main() {
          float t = uClock.x, a = texture2D(tDetail, vec2(vQ.x * 0.7 + t * 2.1, vQ.y * 0.30 - t * 0.6 + vTail * 0.4)).r;
          #ifndef LIGHT
            a = a * 0.62 + texture2D(tDetail, vec2(vQ.x * 2.3 + t * 5.0, vQ.y * 0.9 - t * 1.7)).a * 0.44;
          #endif
          float body = smoothstep(0.26 + vQ.y * 0.42, 0.60 + vQ.y * 0.36, a) * smoothstep(1.0, 0.72, vQ.y);
          gl_FragColor = vec4(mix(foamLight(), foamLight() * vec3(0.88, 0.74, 0.54), uDust) * (0.78 + 0.5 * a), body * vA * mix(0.86, 0.38, uDust));
        }`,
    });
    this.drops = layer(quads(230, 5), {
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `attribute vec4 aSeed; uniform vec3 uAt, uGo; uniform float uPower, uDust; varying vec2 vQ; varying vec4 vS; varying float vA; varying vec3 vW; uniform vec3 uClock;
        void main() {
          float life = 0.35 + 0.55 * aSeed.w, age = fract(uClock.x / life + aSeed.x) * life, s = sign(aSeed.y - 0.5), out1 = 1.0 + 9.0 * aSeed.z;
          vec3 across = vec3(-uGo.z, 0.0, uGo.x), p = vec3(uAt.x, 0.1, uAt.z) - uGo * (age * 46.0 - 5.0 - 3.0 * aSeed.z);
          p += across * s * (0.4 + out1 * age) + vec3(0.0, (4.0 + 11.0 * fract(aSeed.x * 7.7)) * age - 13.0 * age * age, 0.0);
          float k = age / life, size = mix(0.05, 0.40 * aSeed.z + 0.10, k) * step(0.0, p.y + 0.2) * (1.0 - uDust);
          vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * size;
          vQ = position.xy; vS = aSeed; vA = uPower * (1.0 - k) * mix(0.80, 0.26, smoothstep(0.08, 0.36, size)) * smoothstep(0.6, 2.4, -mv.z); vW = p;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: BLOB,
    });
    this.root.add(this.sheets, this.drops);
    this.power = 0;
  }

  setQuality(q) {
    swapLight(this.sheets, q.light);
    this.light = q.light;
    this.drops.geometry.instanceCount = Math.round(230 * Math.min(1, q.particles + 0.2));
  }

  // `ground` is the height of the sea floor below. Over a dry bar you raise sand, not water.
  update(dt, run, ground) {
    const { position: p, velocity: v } = run.flight, speed = Math.hypot(v.x, v.z), skim = run.skim ?? 0;
    // Spray starts a little before the rule does, so you can feel for the right height.
    const want = run.state === 'dead' || speed < 30 ? 0 : Math.max(0, Math.min(1, (13 - p.y) / 6)) * Math.min(1, (speed - 30) / 28) * (0.55 + 0.45 * skim);
    this.power += (want - this.power) * (1 - Math.exp(-dt * 9));
    this.uniforms.uDust.value += (Math.max(0, Math.min(1, (ground - 0.2) * 3)) - this.uniforms.uDust.value) * (1 - Math.exp(-dt * 14));
    this.root.visible = this.power > 0.02;
    this.drops.visible = !this.light;
    if (!this.root.visible) return;
    this.uniforms.uPower.value = this.power;
    this.uniforms.uAt.value.copy(p);
    this.uniforms.uGo.value.set(v.x / speed, 0, v.z / speed);
  }

  dispose() { free(this.root); }
}

// Jets that answer to `beat`. The same rule the racer uses, written once more for the GPU.
const BEAT = /* glsl */ `
attribute vec4 aBeat; attribute vec3 aAt; uniform float uRace;
// x: how hard it blows, 0 to 1. y: how close it is to blowing, for the hiss and foam that warn you.
vec2 breath() {
  float every = aBeat.x, on = aBeat.y, now = mod(mod(uRace + aBeat.z, every) + every, every);
  float blow = smoothstep(-0.03, 0.14, now) * smoothstep(on + 0.35, on - 0.12, now);
  return vec2(max(blow, smoothstep(every - 0.05, every, now) * 0.3), max(blow, smoothstep(every - 1.25, every, now)));
}`;

export class Jets {
  constructor(level) {
    this.root = new THREE.Group();
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, uRace: { value: 0 } };
    const pads = level.pads.filter((p) => p.column), beat = [], at = [];
    for (const p of pads) { beat.push(p.beat?.every ?? 1, p.beat?.on ?? 1, p.beat?.phase ?? 0, p.column + p.position.y); at.push(p.position.x, 0.2, p.position.z); }
    this.count = pads.length;
    const attach = (g, repeat) => {
      const b = [], a = [];
      for (let i = 0; i < pads.length; i++) for (let k = 0; k < repeat; k++) { b.push(...beat.slice(i * 4, i * 4 + 4)); a.push(...at.slice(i * 3, i * 3 + 3)); }
      g.setAttribute('aBeat', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
      g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(a), 3));
      return g;
    };
    // The column: a strip that always turns its face to you.
    const strip = new THREE.InstancedBufferGeometry(), pos = [], idx = [], rows = 14;
    for (let i = 0; i <= rows; i++) for (const x of [-1, 0, 1]) pos.push(x, i / rows, 0);
    for (let i = 0; i < rows; i++) for (const j of [0, 1]) { const a = i * 3 + j; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    // And a disc of foam round its foot.
    const base = pos.length / 3;
    pos.push(0, 0, 1);
    for (let i = 0; i <= 18; i++) pos.push(Math.cos((i / 18) * 6.2832), Math.sin((i / 18) * 6.2832), 2);
    for (let i = 0; i < 18; i++) idx.push(base, base + 1 + i, base + 2 + i);
    strip.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    strip.setIndex(idx);
    strip.instanceCount = pads.length;
    this.columns = layer(attach(strip, 1), {
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `${BEAT} varying vec3 vQ; varying vec2 vPow; varying vec3 vW; varying float vTall;
        void main() {
          vec2 b = breath(); vec3 p = aAt; float tall = (aBeat.w + 5.0) * mix(0.0, 1.0, b.x) + 2.4 * b.y;
          if (position.z < 0.5) {
            vec3 side = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])); float h = position.y;
            p += side * position.x * (1.7 + 3.3 * pow(h, 0.8)) * (0.45 + 0.55 * max(b.x, b.y * 0.6)) + vec3(0.0, h * tall, 0.0);
            vQ = vec3(position.x, h, 0.0);
          } else { float r = position.z - 1.0; p += vec3(position.x, 0.0, position.y) * r * (5.0 + 6.5 * b.x + 2.0 * b.y); vQ = vec3(position.xy * r, 1.0); }
          vPow = b; vTall = tall; vW = p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec3 vQ; varying vec2 vPow; varying vec3 vW; varying float vTall; uniform sampler2D tDetail; ${SKY_GLSL} ${FOAM}
        void main() {
          float t = uClock.x, a; vec3 c;
          if (vQ.z > 0.5) {
            float r = length(vQ.xy); a = texture2D(tDetail, vQ.xy * 0.34 + vec2(t * 0.11, -t * 0.09) * sign(vQ.x)).r;
            a = smoothstep(0.30 + r * 0.5, 0.62 + r * 0.45, a + 0.16 * vPow.y) * smoothstep(1.0, 0.7, r) * (0.30 + 0.70 * vPow.y); c = foamLight() * 0.98;
          } else {
            float run = vQ.y * vTall, edge = 1.0 - abs(vQ.x), n = texture2D(tDetail, vec2(vQ.x * 0.26 + 0.5, run * 0.022 - t * 1.05)).r;
            #ifndef LIGHT
              n = n * 0.55 + texture2D(tDetail, vec2(vQ.x * 0.62 + 0.1, run * 0.064 - t * 2.3)).r * 0.30 + texture2D(tDetail, vec2(vQ.x * 1.4, run * 0.12 - t * 3.1)).a * 0.22;
            #endif
            a = smoothstep(0.10, 0.62, n + edge * 0.55 - 0.32 - vQ.y * 0.18) * smoothstep(1.0, 0.72 - 0.1 * n, vQ.y) * max(vPow.x, vPow.y * 0.5) * smoothstep(0.0, 0.35, edge);
            c = foamLight() * (0.66 + 0.62 * n) + vec3(0.0, 0.05, 0.06) * edge;
          }
          gl_FragColor = vec4(applyAir(c, cameraPosition, vW - cameraPosition), a * 0.94);
        }`,
    });
    const per = 58, puffs = attach(quads(pads.length * per, 23), per);
    this.puffs = layer(puffs, {
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `${BEAT} attribute vec4 aSeed; varying vec2 vQ; varying vec4 vS; varying float vA; varying vec3 vW; uniform vec3 uClock;
        void main() {
          vec2 b = breath(); float life = 1.1 + 1.3 * aSeed.w, age = fract(uClock.x / life + aSeed.x) * life, k = age / life, a = aSeed.y * 6.2832;
          float top = aBeat.w * (0.35 + 0.75 * aSeed.z), y = top * (1.0 - pow(1.0 - min(1.0, k * 1.8), 2.0)) - 9.0 * max(0.0, k - 0.45) * k * (1.0 + aSeed.w);
          vec3 p = aAt + vec3(cos(a), 0.0, sin(a)) * (0.6 + (1.5 + 4.5 * aSeed.w) * k) + vec3(0.9 * age, max(0.2, y), 0.5 * age);
          float size = 0.35 + (1.2 + 3.0 * aSeed.w) * k; vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * size;
          vQ = position.xy; vS = aSeed; vA = b.x * (1.0 - k) * 0.42 * smoothstep(1.0, 5.0, -mv.z); vW = p;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: BLOB,
    }, 5);
    this.root.add(this.columns, this.puffs);
    this.where = pads.map((p) => p.position);
  }

  setQuality(q) {
    swapLight(this.columns, q.light);
    this.light = q.light;
    this.puffs.geometry.instanceCount = Math.round(this.count * 58 * (q.particles < 1 ? 0.55 : 1));
  }

  update(run, eye) {
    this.uniforms.uRace.value = run.time;
    this.root.visible = this.where.some((p) => p.distanceTo(eye) < 520);
    this.puffs.visible = !this.light;
  }

  dispose() { free(this.root); }
}

export function swapLight(mesh, light) {
  const { defines } = mesh.material;
  if (Boolean(defines.LIGHT) === Boolean(light)) return;
  if (light) defines.LIGHT = 1; else delete defines.LIGHT;
  mesh.material.needsUpdate = true;
}

export function free(root) {
  root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); if (o.isInstancedMesh) o.dispose(); });
}
export { FOAM, layer, quads, BLOB };
