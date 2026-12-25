import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { STAINED, STAINED_GLSL, SKY_GLSL, SUN_GLSL } from './daylight.js';
import { HALL, KITCHEN, LOFT, OPEN, PARLOUR, SUN, WINDOWS } from './plan.js';
import { shared } from './material.js';
import { GLOW_GLSL, yard } from './garden/shade.js';
import { allRound } from './round.js';
import { readied } from './stuff.js';

const ROOMS = { loft: LOFT, hall: { min: HALL.min, max: [HALL.max[0], LOFT.max[1], -560] }, kitchen: KITCHEN, parlour: PARLOUR };
const V = (v) => new THREE.Vector3(...v);

// Sunbeams. Each is the slanted box of air behind one window. A ray through it is cut to the box, to the room and to what
// stands in the way, and the light along what is left is added up with the shadows of the window's bars in it.
export class Beams {
  constructor(list = [...WINDOWS, ...OPEN]) {
    const g = new THREE.InstancedBufferGeometry(), n = list.length, put = (name, size, of) => { const a = new Float32Array(n * size); list.forEach((w, i) => a.set(of(w), i * size)); g.setAttribute(name, new THREE.InstancedBufferAttribute(a, size)); };
    const corner = [];
    for (let i = 0; i < 8; i++) corner.push(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : 0);
    g.setAttribute('position', new THREE.Float32BufferAttribute(corner, 3));
    g.setIndex([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5]);
    const frame = (w) => { const out = V(w.face), right = w.kind === 'roof' ? V([0, 0, 1]) : new THREE.Vector3().crossVectors(out, V([0, 1, 0])).normalize(), up = new THREE.Vector3().crossVectors(right, out).normalize(); if (up.y < 0) up.negate(); return { right: right.multiplyScalar(w.w / 2 - 2), up: up.multiplyScalar(w.h / 2 - 2) }; };
    put('aAt', 3, (w) => w.at); put('aRight', 3, (w) => frame(w).right.toArray()); put('aUp', 3, (w) => frame(w).up.toArray());
    put('aMin', 3, (w) => ROOMS[w.room].min); put('aMax', 3, (w) => ROOMS[w.room].max);
    // How far down the light goes before it meets the floor, how the window is cut up, and which one is the great window.
    put('aCut', 4, (w) => [Math.min(900, (w.at[1] + w.h / 2 - ROOMS[w.room].min[1]) / SUN[1] + 20), w.x, w.y, w.kind === 'stained' ? 1 : 0]);
    g.instanceCount = n;
    this.uniforms = { ...ATMOS, tDepth: { value: null }, tDetail: { value: detailTexture() }, uScreen: { value: new THREE.Vector2(1, 1) }, uSteps: { value: 8 }, uPower: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aAt, aRight, aUp, aMin, aMax; attribute vec4 aCut; varying vec3 vP; flat varying vec3 vAt, vMin, vMax; flat varying vec4 vCut; flat varying mat3 vIn;
        ${SUN_GLSL}
        void main() { vec3 p = aAt + aRight * position.x + aUp * position.y - SUN_DIR * position.z * aCut.x; vP = p; vAt = aAt; vMin = aMin; vMax = aMax; vCut = aCut; vIn = inverse(mat3(aRight, aUp, -SUN_DIR)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP; flat varying vec3 vAt, vMin, vMax; flat varying vec4 vCut; flat varying mat3 vIn; uniform sampler2D tDepth, tDetail; uniform vec2 uScreen; uniform float uSteps, uPower; uniform vec3 uClock;
        ${SUN_GLSL} ${STAINED_GLSL}
        void main() {
          vec3 d = normalize(vP - cameraPosition), a = vIn * (cameraPosition - vAt), b = vIn * d, lo = vec3(-1.0, -1.0, 0.0), hi = vec3(1.0, 1.0, vCut.x);
          vec3 p = (lo - a) / b, q = (hi - a) / b, s = min(p, q), e = max(p, q); float near = max(max(s.x, s.y), max(s.z, 0.0)), far = min(min(e.x, e.y), e.z);
          p = (vMin - cameraPosition) / d; q = (vMax - cameraPosition) / d; s = min(p, q); e = max(p, q); near = max(near, max(s.x, max(s.y, s.z))); far = min(far, min(e.x, min(e.y, e.z)));
          far = min(far, texture2D(tDepth, gl_FragCoord.xy / uScreen).r); if (far <= near) discard;
          float step_ = (far - near) / uSteps, jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 sum = vec3(0.0);
          for (int i = 0; i < 12; i++) {
            if (float(i) >= uSteps) break;
            vec3 w = cameraPosition + d * (near + step_ * (float(i) + jit)), l = vIn * (w - vAt); float soft = 0.02 + l.z * 0.00035;
            vec2 pane = abs(fract((l.xy * 0.5 + 0.5) * vCut.yz) - 0.5) / vCut.yz * 2.0, bar = smoothstep(vec2(1.0) / vCut.yz + 0.001, vec2(1.0) / vCut.yz - 0.05 - soft, pane), edge = smoothstep(vec2(1.0), vec2(1.0 - soft * 2.0 - 0.04), abs(l.xy));
            vec3 c = vec3(edge.x * edge.y * mix(bar.x * bar.y, 1.0, vCut.w));
            if (vCut.w > 0.5) c *= stained((l.xy * 0.5 + 0.5) * vec2(${STAINED.w.toFixed(1)}, ${STAINED.h.toFixed(1)}), 3.0 + l.z * 0.010) * 1.7;
            // Dust hangs in slow swirls.
            float dust = texture2D(tDetail, w.xz * 0.0052 + vec2(uClock.x * 0.004, w.y * 0.003)).r * texture2D(tDetail, w.xy * 0.011 - uClock.x * 0.006).r;
            sum += c * (0.35 + 3.2 * dust * dust) * smoothstep(0.0, 26.0, l.z) * mix(1.0, 0.45, l.z / vCut.x);
          }
          float mu = dot(d, SUN_DIR), phase = 0.34 + 1.9 * pow(max(mu, 0.0), 3.0) + 0.30 * pow(max(-mu, 0.0), 2.0);
          // Close to the eye it is thin, and it never gets so bright that you cannot see through it.
          vec3 glow = sum * step_ * phase * SUN_E * 0.000085 * uPower * smoothstep(0.0, 60.0, far); gl_FragColor = vec4(glow / (1.0 + 2.6 * dot(glow, vec3(0.33))), 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2;
  }

  setQuality(q) { this.on = !q.light; this.uniforms.uSteps.value = q.detail ? 12 : q.lod < Infinity ? 5 : 8; }
  update(pipeline) { this.mesh.visible = this.on; this.uniforms.tDepth.value = pipeline.linear?.texture; this.uniforms.uScreen.value.set(pipeline.w, pipeline.h); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// The great window itself, lit from behind.
export function greatWindow() {
  const { x, y, z, w, h } = STAINED, g = new THREE.PlaneGeometry(w, h).translate(x, y + h / 2, z - 8);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tDetail: { value: detailTexture() } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vP; uniform sampler2D tDetail; ${SUN_GLSL} ${SKY_GLSL} ${STAINED_GLSL}
      void main() {
        vec2 q = vP.xy - vec2(${(x - w / 2).toFixed(1)}, ${y.toFixed(1)}); vec3 d = normalize(vP - cameraPosition); float spot = max(length(dFdx(q)), length(dFdy(q)));
        // Old glass is never even: it bends what is behind it and holds bubbles.
        vec4 a = texture2D(tDetail, q * 0.013), b = texture2D(tDetail, q * 0.07); vec3 bent = normalize(d + vec3((a.r - 0.5) * 0.5, (a.a - 0.5) * 0.4, 0.0));
        vec3 c = stained(q, 0.06 + spot * 0.7), light = heaven(bent) * 1.5 + SUN_E * 0.055 * pow(max(dot(bent, SUN_DIR), 0.0), 2.0);
        gl_FragColor = vec4(c * light * (0.80 + 0.45 * b.r) + vec3(0.010, 0.009, 0.008), 1.0);
      }`,
  }));
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// What you see through the other windows and at the end: a garden out of focus, the way a camera sees it from close to
// the ground. It is painted once into a cube, so it costs one read.
export class Garden {
  constructor() {
    this.uniforms = { tCube: { value: null }, uEye: shared.uEye, uGold: yard.uGold, uFade: { value: new THREE.Vector2() } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthWrite: false,
      vertexShader: 'uniform mat4 uBack; varying vec3 vDir; void main() { vec4 p = inverse(projectionMatrix * viewMatrix) * vec4(position.xy, 1.0, 1.0); vDir = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      // Low down it fades into the air of the real garden wherever that stands in front of it: to the north when you look out of
      // a window, x, and all around once you are outside, y.
      fragmentShader: `
        varying vec3 vDir; uniform samplerCube tCube; uniform float uEye; uniform vec2 uFade; ${SUN_GLSL} ${GLOW_GLSL} void main() { vec3 d = normalize(vDir), c = textureCube(tCube, d * vec3(-1.0, 1.0, 1.0)).rgb; gl_FragColor = vec4(mix(c, glowOf(d), smoothstep(0.34, 0.02, d.y) * 0.92 * max(uFade.y, uFade.x * smoothstep(0.15, 0.5, -d.z))) * uEye, 1.0); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 901;
  }

  paint(renderer, size) {
    if (!easel.cube) {
      easel.cube = cubeOf(size);
      for (const step of strokes(renderer, easel.cube)) void step;
    }
    this.uniforms.tCube.value = easel.cube.texture;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// Painted from back to front: the sky, three rows of trees and the ground. As one shader it takes three times as long to build.
const PAINTING = /* glsl */ `
  uniform float uDepth;
  float gh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float gv(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1.0, 0.0)), f.x), mix(gh(i + vec2(0.0, 1.0)), gh(i + vec2(1.0)), f.x), f.y); }
  float gf(vec2 p) { return gv(p) * 0.5 + gv(p * 2.1 + 3.0) * 0.28 + gv(p * 4.3 + 9.0) * 0.14 + gv(p * 8.7) * 0.08; }
  // Lights out of focus are discs, each with a brighter rim.
  vec3 bokeh(vec2 p, float scale, float share, vec3 tint) { vec3 s = vec3(0.0); vec2 i = floor(p * scale); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 c = i + vec2(x, y); float k = gh(c + scale); if (k > share) continue; vec2 o = c + 0.5 + (vec2(gh(c + 3.1), gh(c + 5.7)) - 0.5) * 0.8; float r = length(p * scale - o), R = 0.26 + 0.34 * gh(c + 8.8); s += tint * (0.4 + 0.9 * gh(c + 1.3)) * smoothstep(R + 0.03, R - 0.03, r) * (0.62 + 0.5 * smoothstep(R * 0.6, R, r)); } return s; }
  void main() {
    vec3 d = normalize(vD); float a = atan(d.x, -d.z), h = asin(clamp(d.y, -1.0, 1.0)), mu = max(dot(d, SUN_DIR), 0.0), full = 1.0; vec3 c;
    #if PART == 0
    c = heaven(vec3(d.x, max(d.y, 0.012), d.z));
    // Clouds, thin and gold on the side of the sun.
    if (d.y > 0.0) { vec2 q = d.xz / (d.y + 0.16); float n = gf(q * 0.9 + gf(q * 0.6) * 1.4); c = mix(c, vec3(1.35, 1.02, 0.78) + vec3(1.0, 0.45, 0.16) * pow(mu, 5.0), smoothstep(0.50, 0.80, n) * smoothstep(0.02, 0.20, d.y) * 0.7); }
    c += vec3(1.0, 0.62, 0.30) * (7.0 * smoothstep(0.9975, 0.9990, dot(d, SUN_DIR)) + 1.1 * pow(mu, 220.0));
    #elif PART == 1
    // Trees at three depths, each layer darker and crisper than the one behind. This is one of them.
    {
      float k = uDepth, top = (0.215 - 0.045 * k) * (0.35 + 1.05 * gf(vec2(a * (2.4 + 1.9 * k) + k * 17.0, 1.7 + k))) + 0.02 * gf(vec2(a * 26.0 + k * 5.0, h * 20.0)), soft = 0.040 - 0.010 * k;
      float clump = gf(vec2(a * 7.0 + k * 3.0, h * 13.0)), fine = gf(vec2(a * 21.0 + k, h * 34.0)); vec3 leaf = mix(vec3(0.46, 0.42, 0.17), vec3(0.075, 0.125, 0.036), k * 0.5) * (0.30 + 1.1 * smoothstep(0.30, 0.72, clump) + 0.5 * fine); leaf = mix(leaf, vec3(0.70, 0.55, 0.22), smoothstep(0.60, 0.80, clump * 0.6 + fine * 0.4) * 0.45); leaf += vec3(1.0, 0.56, 0.20) * pow(mu, 3.0) * (0.46 - 0.13 * k);
      float in_ = smoothstep(top + soft, top - soft, h); c = leaf * in_; full = in_;
      vec2 b = vec2(a * 1.0, h); c += bokeh(b + k * 0.37, 26.0 + 9.0 * k, 0.15, vec3(1.0, 0.74, 0.34)) * in_ * smoothstep(-0.02, 0.05, h) * (0.35 + 1.6 * mu * mu) * 0.8;
    }
    #else
    // A hedge, a border in flower and the lawn, with long shadows across it.
    float hedge = 0.055 + 0.018 * gf(vec2(a * 11.0, 4.0)); vec3 green = vec3(0.070, 0.115, 0.036) * (0.7 + 1.0 * gf(vec2(a * 22.0, h * 60.0))) + vec3(0.55, 0.32, 0.10) * pow(mu, 4.0) * 0.35; full = smoothstep(hedge + 0.012, hedge - 0.012, h); c = green * full;
    vec3 bloom = bokeh(vec2(a, h * 1.0), 40.0, 0.30, vec3(0.92, 0.26, 0.40)) + bokeh(vec2(a + 0.7, h), 48.0, 0.26, vec3(1.0, 0.80, 0.42)) + bokeh(vec2(a + 1.9, h), 44.0, 0.18, vec3(0.62, 0.50, 0.95)); c += bloom * smoothstep(-0.045, -0.02, h) * smoothstep(0.030, 0.005, h) * 0.75;
    if (h < -0.012) { vec2 g = d.xz / max(0.03, -d.y); float shade = smoothstep(0.42, 0.62, gf(vec2(a * 5.0, 1.0 / max(0.05, -h) * 0.09))); vec3 lawn = mix(vec3(0.105, 0.150, 0.038), vec3(0.50, 0.44, 0.11), shade * (0.35 + 0.65 * mu)) * (0.8 + 0.45 * gf(g * 3.0)); lawn += vec3(0.9, 0.62, 0.22) * pow(max(0.0, dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(SUN_DIR.x, 0.0, SUN_DIR.z)))), 8.0) * 0.20; float near = smoothstep(-0.012, -0.040, h); c = mix(c, lawn, near); full = mix(full, 1.0, near); }
    #endif
    gl_FragColor = vec4(c, full);
  }`;

// The picture stays for as long as the page is open.
const easel = { scene: null, cube: null };
function canvas() {
  if (easel.scene) return easel.scene;
  const ball = new THREE.SphereGeometry(10, 48, 32);
  easel.scene = new THREE.Scene();
  for (const [i, [PART, depth]] of [[0, 0], [1, 0], [1, 1], [1, 2], [2, 0]].entries()) {
    const layer = new THREE.Mesh(ball, new THREE.ShaderMaterial({ defines: { PART }, uniforms: { uDepth: { value: depth } }, side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec3 vD; ${SUN_GLSL} ${SKY_GLSL} ${PAINTING}` }));
    layer.renderOrder = i; easel.scene.add(layer);
  }
  return easel.scene;
}
export const readyGarden = (renderer) => readied(renderer, canvas());
export const brushes = () => canvas().children.map((layer) => layer.material);
export const cubeOf = (size) => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
// One side a step.
export const strokes = (renderer, cube) => allRound(renderer, canvas(), cube, { x: 0, y: 0, z: 0 }, 0.1, 100);
// The picture that map 13 has painted, if it has.
export const painted = () => easel.cube;
