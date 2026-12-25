import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../../core/noise.js';
import { FISH } from './facade.js';
import { K, Kit, rect, scale, shift } from './kit.js';

const N = 256, ROADS = 7;
const add = (a) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...a });

// Every road as one row of points, so the graphics card can drive the cars.
function roads(track) {
  const data = new Float32Array(N * ROADS * 4), L = track.length;
  const high = [
    (t) => [-420 + 980 * t, 245 + 20 * Math.sin(t * 5), -300 - 260 * Math.sin(t * 2.4)],
    (t) => [520 - 1000 * t, 205, -900 - 330 * t],
    (t) => [-560 + 1100 * t, 172, -1660 - 60 * Math.sin(t * 6)],
    (t) => [260 + 70 * Math.sin(t * 7), 212, 200 - 3500 * t],
    (t) => [-330 + 90 * Math.sin(t * 6 + 1), 236, -3300 + 3500 * t],
    (t) => [520 - 1060 * t, 122, -2760 - 160 * t],
  ];
  for (let row = 0; row < ROADS; row++) for (let i = 0; i < N; i++) {
    const t = i / (N - 1), at = (row * N + i) * 4;
    if (row) data.set([...high[row - 1](t), 0], at);
    else data.set([...track.at(t * L).toArray(), 0], at);
  }
  const tex = new THREE.DataTexture(data, N, ROADS, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  return tex;
}

const DRIVE = /* glsl */ `
attribute vec4 aLane, aCar; // row, side, up, seed / from, length, offset, speed
uniform highp sampler2D tRoads; uniform vec3 uClock;
vec3 road(float s, float row) { float x = clamp(s, 0.0, 1.0) * ${N - 1}.0, i = min(floor(x), ${N - 2}.0); return mix(texelFetch(tRoads, ivec2(int(i), int(row)), 0).xyz, texelFetch(tRoads, ivec2(int(i) + 1, int(row)), 0).xyz, x - i); }
vec3 drive(out vec3 ahead, out vec3 side, out float on) {
  float k = fract(aCar.z + uClock.x * aCar.w), s = aCar.x + aCar.y * k, e = sign(aCar.w) * 0.004;
  vec3 a = road(s, aLane.x), b = road(s + abs(e), aLane.x);
  ahead = normalize(b - a); side = normalize(vec3(-ahead.z, 0.0, ahead.x)); ahead *= sign(aCar.w);
  on = smoothstep(0.0, 0.03, k) * smoothstep(1.0, 0.97, k);
  return a + side * aLane.y + vec3(0.0, aLane.z + sin(uClock.x * 0.8 + aLane.w * 40.0) * 0.7 - (1.0 - on) * 26.0, 0.0);
}`;

function carShape() {
  const k = new Kit();
  const part = (tint, build) => { k.use(K.METAL, { tint }); build(); };
  part([0.10, 0.11, 0.13], () => {
    // Wide at the wheels that are no longer there, drawn in at nose and tail, with a bubble on top.
    const low = [[-0.72, 2.6], [0.72, 2.6], [1.12, 1.5], [0.98, -1.3], [0.55, -2.75], [-0.55, -2.75], [-0.98, -1.3], [-1.12, 1.5]], mid = shift(scale(low, 0.80, 0.56), 0, 0.35), top = shift(scale(low, 0.50, 0.30), 0, 0.55);
    k.prism(scale(low, 0.62, 0.80), -0.42, 0, { to: low, solid: false }).prism(low, 0, 0.36, { to: scale(low, 0.90, 0.95), solid: false }).cap(scale(low, 0.62, 0.80), -0.42, { up: false, solid: false }).cap(scale(low, 0.90, 0.95), 0.36, { solid: false }).prism(mid, 0.36, 0.95, { to: top, solid: false }).cap(top, 0.95, { solid: false });
  });
  const g = k.geometry();
  for (const name of ['aMat', 'aCol', 'uv']) g.deleteAttribute(name);
  return g;
}

class Traffic {
  constructor(track) {
    const r = rng(505), cars = [], L = track.length, uniforms = { ...ATMOS, tRoads: { value: roads(track) }, uFar: { value: 1 } };
    const stream = (row, from, to, side, up, dir, gap, speed) => {
      const len = row ? 1300 : (to - from) * L, n = Math.floor(len / gap);
      for (let i = 0; i < n; i++) cars.push([row, side + r.range(-1.2, 1.2), up + r.range(-0.8, 0.8), r(), from, to - from, (i + r.range(-0.3, 0.3)) / n, (dir * speed * r.range(0.97, 1.03)) / len]);
    };
    // Under and over the race, then the high roads across the whole city.
    for (const [from, to] of [[20, 815], [975, 1600], [2470, 2700]]) for (const [side, up, dir] of [[-15, -30, 1], [-9, -30, 1], [9, -34, -1], [15, -34, -1]]) stream(0, from / L, to / L, side, up, dir, 21, 38);
    for (const [from, to] of [[20, 800], [980, 1540], [2790, 3300]]) for (const [side, up, dir] of [[-13, 76, 1], [13, 82, -1]]) stream(0, from / L, to / L, side, up, dir, 26, 46);
    for (let row = 1; row < ROADS; row++) for (const [side, up, dir] of [[-7, 0, 1], [-3, 4, 1], [4, 0, -1], [8, 4, -1]]) stream(row, 0, 1, side, up, dir, 15, 44);
    // Those round the race come first, every second one of them before the rest, so fewer cars still fill every road.
    const low = cars.filter((c) => !c[0]), high = cars.filter((c) => c[0]), half = (a, k) => a.filter((_, i) => i % 2 === k);
    this.count = cars.length; this.close = half(low, 0).length;
    cars.splice(0, cars.length, ...half(low, 0), ...half(high, 0), ...half(low, 1), ...half(high, 1));
    const lane = new THREE.InstancedBufferAttribute(Float32Array.from(cars.flatMap((c) => c.slice(0, 4))), 4), car = new THREE.InstancedBufferAttribute(Float32Array.from(cars.flatMap((c) => c.slice(4))), 4);
    const wear = (g) => { const i = new THREE.InstancedBufferGeometry(); i.index = g.index; Object.assign(i.attributes, g.attributes); i.setAttribute('aLane', lane); i.setAttribute('aCar', car); i.instanceCount = cars.length; return i; };
    this.bodies = new THREE.Mesh(wear(carShape()), new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `${DRIVE} varying vec3 vN, vW, vL;
        void main() { vec3 f, s; float on; vec3 p = drive(f, s, on); vec3 u = vec3(0.0, 1.0, 0.0), x = cross(f, u);
          vL = position; vN = x * normal.x + u * normal.y - f * normal.z; vW = p + x * position.x + u * position.y - f * position.z;
          float d = distance(p, cameraPosition); gl_Position = on > 0.02 && d < 520.0 ? projectionMatrix * viewMatrix * vec4(vW, 1.0) : vec4(0.0, 0.0, 9.0, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec3 vN, vW, vL; ${SKY_GLSL}
        void main() { vec3 n = normalize(vN), v = normalize(vW - cameraPosition); vec3 c = vec3(0.012, 0.014, 0.018) * (1.5 + n.y) + skyBase(reflect(v, n)) * (0.08 + 0.6 * pow(1.0 + min(dot(v, n), 0.0), 4.0));
          float glass = step(0.45, vL.y) * step(n.y, 0.8); c = mix(c, vec3(0.05, 0.10, 0.12), glass * 0.6);
          c += vec3(1.0, 0.82, 0.60) * 2.2 * step(vL.z, -2.40) * step(0.05, vL.y) * step(vL.y, 0.30) + vec3(1.0, 0.24, 0.05) * 2.0 * step(2.40, vL.z) * step(0.05, vL.y) * step(vL.y, 0.30);
          c += vec3(0.16, 0.42, 0.62) * step(vL.y, -0.41) * smoothstep(0.16, 0.0, abs(length(vL.xz * vec2(1.0, 1.0) - vec2(0.0, 1.35 * sign(vL.z))) - 0.40));
          gl_FragColor = vec4(applyAir(c, cameraPosition, vW - cameraPosition), 1.0); }`,
    }));
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1, -1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    // Each light faces one way: warm white ahead, amber behind, stretched along the road.
    this.lights = new THREE.Mesh(wear(quad), new THREE.ShaderMaterial(add({
      uniforms,
      vertexShader: /* glsl */ `${DRIVE} varying vec2 vQ; varying vec3 vC; uniform vec3 uFogParams; uniform float uFar;
        void main() { vec3 f, s; float on; vec3 p = drive(f, s, on) + f * position.z * 2.6 + vec3(0.0, 0.2, 0.0);
          vec3 v = p - cameraPosition; float d = length(v); v /= d; float face = -dot(v, f) * position.z;
          float shine = smoothstep(-0.25, 0.75, face); vQ = position.xy;
          vC = (position.z > 0.0 ? vec3(1.0, 0.80, 0.55) * 1.25 : vec3(1.0, 0.26, 0.06) * 0.85) * shine * on * exp(-uFogParams.x * d * 0.36) * uFar;
          vec4 mv = viewMatrix * vec4(p, 1.0), tail = viewMatrix * vec4(p - f * position.z * 6.0, 1.0);
          float r = max(0.62, d * 0.0021); mv.xy += position.xy * r * 1.5 + (tail.xy - mv.xy) * 0.10 * max(position.x, 0.0);
          gl_Position = shine * on > 0.01 ? projectionMatrix * mv : vec4(0.0, 0.0, 9.0, 1.0); }`,
      fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main() { float k = max(0.0, 1.0 - dot(vQ, vQ)); gl_FragColor = vec4(vC * (k * k * 0.35 + pow(k, 7.0) * 2.2), 1.0); }',
    })));
    this.bodies.frustumCulled = this.lights.frustumCulled = false;
    this.lights.renderOrder = 3;
    this.uniforms = uniforms;
  }

  setQuality(q) {
    this.lights.geometry.instanceCount = q.lod < Infinity ? this.count >> 1 : this.count;
    this.bodies.geometry.instanceCount = q.light ? this.close : this.count;
    this.bodies.visible = !q.flat;
  }

  dispose() { this.uniforms.tRoads.value.dispose(); this.bodies.geometry.dispose(); this.bodies.material.dispose(); }
}

// Carp made of light, swimming round the projector in the square.
function carp() {
  const pos = [], uv = [], idx = [], S = 40, R = 18;
  const girth = (t) => Math.sin(Math.min(1, t * 1.06 + 0.02) * Math.PI) ** 0.62 * (1 - 0.72 * t ** 1.7) * 0.084;
  for (let i = 0; i <= S; i++) for (let j = 0; j <= R; j++) {
    const t = i / S, a = (j / R) * Math.PI * 2, g = girth(t), y = Math.sin(a), belly = y < 0 ? 0.86 : 1;
    pos.push(Math.cos(a) * g * 0.72, y * g * 1.18 * belly + 0.012 * Math.sin(t * 3), t * 0.86); uv.push(t, j / R);
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  // Fins are sheets of rays. u above 1 marks them, v runs root to tip.
  const fin = (root, tip, n = 14, m = 6) => {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = i / n, v = j / m, a = root(u), b = tip(u); pos.push(...a.map((x, k) => x + (b[k] - x) * v)); uv.push(1.1 + u, v); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base + i * (m + 1) + j; idx.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); }
  };
  fin((u) => [0, 0.105 - 0.03 * u, 0.26 + u * 0.34], (u) => [0.012 * Math.sin(u * 9), 0.225 - 0.10 * u + 0.02 * Math.sin(u * 16), 0.33 + u * 0.38]);
  fin((u) => [0, -0.05 - 0.01 * u, 0.60 + u * 0.10], (u) => [0, -0.15, 0.70 + u * 0.10], 8);
  for (const s of [1, -1]) {
    fin((u) => [0, s * 0.02 * u, 0.83 + 0.02 * u], (u) => [0.03 * s * Math.sin(u * 5), s * (0.02 + 0.21 * u), 1.20 - 0.14 * Math.abs(u - 0.75)], 16, 8);
    fin((u) => [s * 0.066, -0.035 - 0.01 * u, 0.21 + u * 0.07], (u) => [s * (0.19 + 0.05 * u), -0.11 - 0.03 * u, 0.30 + u * 0.13], 10);
    fin((u) => [s * 0.045, -0.075, 0.46 + u * 0.05], (u) => [s * 0.10, -0.135, 0.53 + u * 0.07], 8);
    fin((u) => [s * 0.022, -0.02 - 0.003 * u, 0.02], (u) => [s * (0.05 + 0.004 * u), -0.075 - 0.004 * u, 0.045], 2, 8);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

class Holograms {
  constructor(track) {
    const c = track.place(1735, 0, 0).clone(), g = carp();
    // radius, height, angular speed, start / length, phase, colour, depth of the weave
    const fish = [[50, 24, 0.125, 0.2, 58, 0, 0, 10], [41, 6, -0.15, 2.4, 44, 2, 1, 8]];
    const r = rng(12);
    for (let i = 0; i < 9; i++) fish.push([15 + r() * 9, -22 + i * 8, 0.42 + r() * 0.12, i * 0.75, 12 + r() * 5, r() * 6, i % 3 === 0 ? 1 : 0, 2.5]);
    g.setAttribute('aRing', new THREE.InstancedBufferAttribute(Float32Array.from(fish.flatMap((f) => f.slice(0, 4))), 4));
    g.setAttribute('aFish', new THREE.InstancedBufferAttribute(Float32Array.from(fish.flatMap((f) => f.slice(4))), 4));
    g.instanceCount = fish.length;
    this.full = fish.length;
    this.big = fish.slice(0, 2);
    this.uniforms = { ...ATMOS, uCentre: { value: c }, uMast: { value: track.place(1774, 30, 0).clone() }, tDetail: { value: detailTexture() } };
    this.fish = new THREE.Mesh(g, new THREE.ShaderMaterial(add({
      uniforms: this.uniforms, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 aRing, aFish; uniform vec3 uCentre, uMast, uClock; varying vec2 vUv; varying vec3 vN, vW; varying float vHue, vFar;
        vec3 path(float a) { return (aFish.x > 20.0 ? uCentre : uMast) + vec3(cos(a) * aRing.x, aRing.y + sin(a * 2.0 + aFish.y) * aFish.w, sin(a) * aRing.x); }
        void main() {
          float t = uClock.x, len = aFish.x, a0 = aRing.w + t * aRing.z, dir = sign(aRing.z), z = position.z; float torn = step(0.965, fract(sin(floor(t * 7.0) + aFish.y * 13.0) * 437.5)) * step(0.5, fract(position.y * 9.0 + t * 3.0)) * 0.05;
          float swim = sin(z * 6.5 - t * (2.0 + 30.0 / len) + aFish.y) * 0.085 * smoothstep(0.05, 1.1, z);
          float a = a0 - dir * z * len / aRing.x; vec3 p = path(a), q = path(a - dir * 0.02), f = normalize(p - q), s = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(s, f);
          vec3 fine = position; fine.z += torn; fine.x += swim + (uv.x > 1.05 ? sin(uv.y * 4.0 - t * 2.6 + uv.x * 7.0) * 0.020 * uv.y : 0.0);
          vW = p + (s * fine.x + u * fine.y) * len; vN = normalize(s * normal.x + u * normal.y - f * normal.z); vUv = uv; vHue = aFish.z; vFar = distance(vW, cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vN, vW; varying float vHue, vFar; uniform sampler2D tDetail; uniform vec3 uClock, uFogParams;
        void main() {
          float t = uClock.x; vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float rim = pow(1.0 - abs(dot(n, v)), 3.0);
          vec3 a = vHue < 0.5 ? vec3(1.0, 0.26, 0.05) : vec3(0.05, 0.66, 0.85), b = vHue < 0.5 ? vec3(1.0, 0.62, 0.16) : vec3(0.18, 0.95, 0.80), c; float k;
          // Drawn in light: bright outline, bones of light inside, next to nothing between them.
          if (vUv.x > 1.05) {
            float ray = 0.5 + 0.5 * cos((vUv.x - 1.1) * 90.0); c = mix(a, b, vUv.y); k = 0.04 + 0.42 * ray * ray * ray * (1.0 - vUv.y * 0.6) + smoothstep(0.90, 1.0, vUv.y) * 1.1;
          } else {
            vec2 q = vec2(vUv.x * 26.0, vUv.y * 24.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 e = fract(q) - vec2(0.0, 0.5); float scale = smoothstep(0.62, 0.50, abs(length(e * vec2(1.0, 1.1)) - 0.52) * 4.0 + 0.3);
            #ifdef LIGHT
              float patches = smoothstep(-0.1, 0.2, sin(vUv.x * 17.0 + vHue * 2.0) + sin(vUv.y * 12.6 + vUv.x * 9.0) * 0.6);
            #else
              float patches = smoothstep(0.50, 0.54, texture2D(tDetail, vec2(vUv.x * 0.36 + vHue * 0.3, abs(vUv.y - 0.25) * 0.50)).r);
            #endif
            float spine = smoothstep(0.022, 0.0, abs(vUv.y - 0.25)) + smoothstep(0.022, 0.0, abs(vUv.y - 0.75));
            c = mix(b, a, patches); k = 0.030 + 0.13 * patches + 0.16 * scale + 1.5 * rim + 0.5 * spine;
            float gill = smoothstep(0.012, 0.0, abs(length(vec2((vUv.x - 0.13) * 1.0, (abs(vUv.y - 0.25) - 0.22) * 0.42)) - 0.085)) * step(0.13, vUv.x); k += gill * 0.9;
            vec2 eye = vec2((vUv.x - 0.085) * 9.0, (abs(vUv.y - 0.25) - 0.18) * 9.0); float o = length(eye); k = mix(k, 1.8 * smoothstep(0.16, 0.12, o) * smoothstep(0.05, 0.09, o), smoothstep(0.20, 0.18, o));
          }
          float fw = fwidth(vW.y * 2.2), lines = mix(0.25 + 0.95 * smoothstep(0.15, 0.45, abs(fract(vW.y * 2.2 - t * 0.7) - 0.5)), 0.75, clamp(fw * 1.6, 0.0, 1.0));
          float sweep = 1.0 + 1.6 * smoothstep(0.93, 1.0, fract(vW.y * 0.016 - t * 0.16)), beat = fract(sin(floor(t * 11.0) + vHue * 7.0) * 437.5), flick = (0.90 + 0.10 * sin(t * 31.0 + vW.y)) * (beat > 0.93 ? 0.35 : 1.0);
          gl_FragColor = vec4(c * k * lines * sweep * flick * 1.5 * exp(-uFogParams.x * vFar * 0.25) * smoothstep(12.0, 48.0, vFar), 1.0);
        }`,
    })));
    this.fish.frustumCulled = false;
    this.fish.renderOrder = 4;
  }

  setQuality(q) {
    const m = this.fish.material;
    this.fish.geometry.instanceCount = q.light ? 2 : this.full;
    if (!!m.defines.LIGHT === !!q.light) return;
    if (q.light) m.defines.LIGHT = 1; else delete m.defines.LIGHT;
    m.side = q.light ? THREE.FrontSide : THREE.DoubleSide;
    m.needsUpdate = true;
  }
}

// Searchlights: long cones that sweep over the roofs.
class Beams {
  constructor(track) {
    const end = track.at(track.length).clone().addScaledVector(track.tangent(track.length).clone().setY(0).normalize(), 84), spots = [];
    for (const [x, z] of [[-46, 30], [46, 30], [-46, -34], [46, -34]]) spots.push([end.x + x, end.y - 34, end.z + z, 460, spots.length * 1.7, 0.30]);
    for (const [s, r, u] of [[1712, -70, -38], [1712, 70, -38], [2335, -40, 40], [2335, 40, 40], [430, 190, 40], [1200, -210, 60]]) { const p = track.place(s, r, u); spots.push([p.x, p.y, p.z, 520, spots.length * 2.1, 0.55]); }
    const g = new THREE.InstancedBufferGeometry(), cone = new THREE.CylinderGeometry(1, 0.035, 1, 24, 1, true).translate(0, 0.5, 0);
    g.index = cone.index; g.setAttribute('position', cone.attributes.position); g.setAttribute('normal', cone.attributes.normal);
    g.setAttribute('aBase', new THREE.InstancedBufferAttribute(Float32Array.from(spots.flatMap((p) => p.slice(0, 4))), 4));
    g.setAttribute('aTurn', new THREE.InstancedBufferAttribute(Float32Array.from(spots.flatMap((p) => p.slice(4))), 2));
    g.instanceCount = spots.length;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial(add({
      uniforms: { ...ATMOS }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 aBase; attribute vec2 aTurn; uniform vec3 uClock; varying float vY, vF, vD;
        void main() { float t = uClock.x * 0.16 + aTurn.x, lean = aTurn.y * (0.55 + 0.45 * sin(t * 1.3 + aTurn.x)); vec3 u = normalize(vec3(cos(t) * lean, 1.0, sin(t) * lean)), x = normalize(cross(u, vec3(0.0, 0.0, 1.0))), z = cross(x, u);
          float w = 15.0; vec3 p = aBase.xyz + (x * position.x + z * position.z) * w + u * position.y * aBase.w, n = x * normal.x + z * normal.z;
          vY = position.y; vF = abs(dot(n, normalize(cameraPosition - p))); vD = distance(p, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'varying float vY, vF, vD; void main() { gl_FragColor = vec4(vec3(0.66, 0.74, 0.92) * 0.085 * pow(1.0 - vY, 1.6) * vF * vF * smoothstep(8.0, 60.0, vD), 1.0); }',
    })));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
}

// Netting over the building sites, thin enough to see the lamps behind it, torn, and moving in the wind. First its shape.
export function netsOf(list) {
  if (!list.length) return null;
  const at = [], net = [], v = new THREE.Vector3();
  for (const [matrix, nets] of list) for (let i = 0; i < nets.length; i += 7) { at.push(...v.set(nets[i], nets[i + 1], nets[i + 2]).applyMatrix4(matrix).toArray()); net.push(nets[i + 3], nets[i + 4], nets[i + 5], nets[i + 6]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aNet', new THREE.Float32BufferAttribute(net, 4));
  return g;
}
export function netting(shape) {
  if (!shape) return null;
  const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tDetail: { value: detailTexture() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec4 aNet; uniform vec3 uClock, uFogParams; varying vec4 vNet; varying float vFar, vFold;
      void main() { vec3 p = position; float free = 1.0 - aNet.w * aNet.w, w = sin(uClock.x * 2.1 + aNet.x * 0.7 + aNet.z * 30.0) * sin(uClock.x * 1.3 + aNet.y * 0.4); p += vec3(w, 0.25 * w, -w) * 0.55 * free; vNet = aNet; vFold = 0.5 + 0.5 * sin(aNet.x * 2.3 + aNet.z * 20.0 + w); vFar = exp(-uFogParams.x * distance(p, cameraPosition)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec4 vNet; varying float vFar, vFold; uniform sampler2D tDetail; uniform vec3 uHorizon;
      void main() { vec4 n = texture2D(tDetail, vNet.xy * 0.045 + vNet.z); float hem = smoothstep(0.0, 0.32, vNet.w + (n.r - 0.5) * 0.7), torn = smoothstep(0.60, 0.565, n.r) * hem;
        vec2 cell = abs(fract(vNet.xy * 2.6) - 0.5), fw = fwidth(vNet.xy * 2.6); float weave = mix(smoothstep(0.30, 0.44, max(cell.x, cell.y)), 0.42, clamp(max(fw.x, fw.y) * 1.5, 0.0, 1.0));
        vec3 c = mix(vec3(0.020, 0.070, 0.045), vec3(0.16, 0.20, 0.085), vFold * vFold) + vec3(0.30, 0.15, 0.05) * pow(1.0 - abs(fract(vNet.y * 0.1) - 0.5) * 2.0, 3.0) * 0.5; float a = torn * (0.30 + 0.45 * weave) * (0.65 + 0.35 * vFold); if (a < 0.02) discard; gl_FragColor = vec4(mix(uHorizon, c, vFar), a); }`,
  }));
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export class Life {
  constructor(track) {
    this.traffic = new Traffic(track);
    this.holo = new Holograms(track);
    this.beams = new Beams(track);
    this.solid = [this.traffic.bodies];
    this.clear = [this.traffic.lights, this.holo.fish, this.beams.mesh];
  }

  setQuality(q) {
    this.traffic.setQuality(q);
    this.holo.setQuality(q);
    this.beams.mesh.visible = !q.light;
  }

  update(eye) {
    // The two great carp light whatever they swim past.
    const t = ATMOS.uClock.value[0], { value: c } = this.holo.uniforms.uCentre;
    this.holo.big.forEach(([r, h, w, from, , phase, , weave], i) => { const a = from + t * w; FISH[i].set(c.x + Math.cos(a) * r, c.y + h + Math.sin(a * 2 + phase) * weave, c.z + Math.sin(a) * r); });
    this.holo.fish.visible = this.holo.uniforms.uCentre.value.distanceTo(eye) < 900;
  }

  dispose() { this.traffic.dispose(); }
}
