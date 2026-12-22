import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../../core/noise.js';
import { CYAN, K, Kit, WARM, rect, scale, shift } from './kit.js';
import { DARK, PALE, lit, metal, neon } from './parts.js';
import { railCurve } from './pieces.js';

const N = 256, ROADS = 7;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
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
    const low = rect(2.1, 5.2), mid = shift(rect(2.1, 3.2), 0, 0.4), top = shift(rect(1.5, 1.9), 0, 0.5);
    k.prism(scale(low, 0.8, 0.9), -0.45, 0, { to: low, solid: false }).prism(low, 0, 0.42, { to: scale(low, 0.95, 0.98), solid: false }).cap(scale(low, 0.8, 0.9), -0.45, { up: false, solid: false }).cap(scale(low, 0.95, 0.98), 0.42, { solid: false }).prism(mid, 0.42, 1.0, { to: top, solid: false }).cap(top, 1.0, { solid: false });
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
    for (const [from, to] of [[20, 815], [975, 1600], [2470, 3240]]) for (const [side, up, dir] of [[-15, -30, 1], [-9, -30, 1], [9, -34, -1], [15, -34, -1]]) stream(0, from / L, to / L, side, up, dir, 21, 38);
    for (const [from, to] of [[20, 800], [980, 1900], [2790, 3300]]) for (const [side, up, dir] of [[-13, 76, 1], [13, 82, -1]]) stream(0, from / L, to / L, side, up, dir, 26, 46);
    for (let row = 1; row < ROADS; row++) for (const [side, up, dir] of [[-7, 0, 1], [-3, 4, 1], [4, 0, -1], [8, 4, -1]]) stream(row, 0, 1, side, up, dir, 15, 44);
    this.count = cars.length;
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
          c += vec3(1.0, 0.82, 0.60) * 2.2 * step(vL.z, -2.42) * step(0.10, vL.y) * step(vL.y, 0.32) + vec3(1.0, 0.24, 0.05) * 2.0 * step(2.42, vL.z) * step(0.14, vL.y) * step(vL.y, 0.32);
          c += vec3(0.10, 0.55, 0.60) * 1.3 * step(vL.y, -0.44) * step(abs(abs(vL.x) - 0.62), 0.09) * step(abs(vL.z), 1.7);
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
          float r = max(0.75, d * 0.0017); vec2 dir = tail.xy / -tail.z - mv.xy / -mv.z; float len = length(dir); dir = len > 1e-5 ? dir / len : vec2(1.0, 0.0);
          mv.xy += (dir * position.x * (1.0 + min(len * d / r, 2.0) * 0.5) + vec2(-dir.y, dir.x) * position.y) * r * 1.7;
          gl_Position = shine * on > 0.01 ? projectionMatrix * mv : vec4(0.0, 0.0, 9.0, 1.0); }`,
      fragmentShader: 'varying vec2 vQ; varying vec3 vC; void main() { float k = max(0.0, 1.0 - dot(vQ, vQ)); gl_FragColor = vec4(vC * (k * k * 0.35 + pow(k, 7.0) * 2.2), 1.0); }',
    })));
    this.bodies.frustumCulled = this.lights.frustumCulled = false;
    this.lights.renderOrder = 3;
    this.uniforms = uniforms;
  }

  setQuality(q) {
    const n = Math.round(this.count * (q.flat ? 0.3 : q.light ? 0.5 : q.lod < Infinity ? 0.75 : 1));
    this.lights.geometry.instanceCount = n;
    this.bodies.geometry.instanceCount = q.flat ? 0 : n;
    this.bodies.visible = !q.flat;
  }

  dispose() { this.uniforms.tRoads.value.dispose(); this.bodies.geometry.dispose(); this.bodies.material.dispose(); }
}

// One wagon of the maglev. The nose is the same wagon drawn to a point.
function wagon(nose) {
  const k = new Kit(), L = 21, a = [[-1.7, 0.4], [1.7, 0.4], [2.0, 1.5], [1.75, 3.2], [1.0, 3.9], [-1.0, 3.9], [-1.75, 3.2], [-2.0, 1.5]];
  const cuts = nose ? [[10.5, 1, 0], [-3, 1, 0], [-7, 0.86, -0.1], [-9.6, 0.56, -0.2], [-11, 0.22, -0.2]] : [[10.3, 1, 0], [-10.3, 1, 0]];
  for (let i = 0; i < cuts.length - 1; i++) for (let j = 0; j < 8; j++) {
    const e = (j + 1) % 8, [z0, s0, d0] = cuts[i], [z1, s1, d1] = cuts[i + 1], at = (p, z, s, d) => [p[0] * s, 0.4 + (p[1] - 0.4) * s + d, z], len = z0 - z1;
    if ((j === 2 || j === 6) && i === 0) { k.use(K.LIT, { tint: [1.0, 0.86, 0.66], w: 1.35, h: 3 }); }
    else if (j === 1 || j === 7) metal(k, [0.50, 0.52, 0.55]); else metal(k, j === 0 ? DARK : [0.42, 0.44, 0.47]);
    const q = [at(a[e], z0, s0, d0), at(a[j], z0, s0, d0), at(a[j], z1, s1, d1), at(a[e], z1, s1, d1)];
    k.quad([q[1], q[2], q[3], q[0]].reverse(), [[0, 2.2], [len, 2.2], [len, 0.2], [0, 0.2]]);
  }
  for (const s of [-1, 1]) neon(k, CYAN, 1.7).bar([s * 2.02, 1.5, nose ? 10.3 : 10.2], [s * 2.02, 1.5, nose ? -3 : -10.2], 0.07);
  metal(k, DARK).box(0, 0.6, 10.4, 2.8, 2.9, 0.5);
  if (nose) { neon(k, WARM, 3).box(0, 0.75, -10.9, 1.5, 0.22, 0.3); k.lamp(0, 0.8, -12, 10, WARM, 1); }
  return k.geometry();
}

class Train {
  constructor(track, material) {
    this.curve = railCurve(track);
    this.length = this.curve.getLength();
    this.cars = 8;
    this.trains = 2;
    this.meshes = [true, false].map((nose) => {
      const n = this.trains * (nose ? 2 : this.cars - 2), mesh = new THREE.InstancedMesh(wagon(nose), material, n);
      mesh.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => [0.31, 1.4, 0, 0][i % 4]), 4));
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return mesh;
    });
  }

  update(time) {
    const loop = this.length + 420, span = 21.4;
    for (let t = 0; t < this.trains; t++) {
      const head = ((time * 82 + (t * loop) / this.trains) % loop);
      for (let c = 0; c < this.cars; c++) {
        const s = head - c * span, u = Math.min(1, Math.max(0, s / this.length)), nose = c === 0 || c === this.cars - 1, mesh = this.meshes[nose ? 0 : 1];
        const i = nose ? t * 2 + (c ? 1 : 0) : t * (this.cars - 2) + c - 1;
        this.curve.getPointAt(u, _p); this.curve.getTangentAt(u, _t);
        _p.y += 0.6;
        _q.setFromEuler(_e.set(Math.asin(_t.y) * (c && nose ? -1 : 1), Math.atan2(-_t.x, -_t.z) + (c && nose ? Math.PI : 0), 0, 'YXZ'));
        mesh.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(s > 0 && s < this.length ? 1 : 0)));
      }
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  }
}

// Carp made of light, swimming round the projector in the square.
function carp() {
  const pos = [], uv = [], idx = [], S = 40, R = 18;
  const girth = (t) => Math.sin(Math.min(1, t * 1.06 + 0.02) * Math.PI) ** 0.62 * (1 - 0.72 * t ** 1.7) * 0.112;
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
    const c = track.place(1712, 0, 0).clone(), g = carp();
    // radius, height, angular speed, start / length, phase, colour, depth of the weave
    const fish = [[50, 24, 0.125, 0.2, 58, 0, 0, 10], [41, 6, -0.15, 2.4, 44, 2, 1, 8]];
    const r = rng(12);
    for (let i = 0; i < 12; i++) fish.push([15 + r() * 9, -22 + i * 6.4, 0.42 + r() * 0.12, i * 0.55, 8 + r() * 4, r() * 6, i % 3 === 0 ? 1 : 0, 2.5]);
    g.setAttribute('aRing', new THREE.InstancedBufferAttribute(Float32Array.from(fish.flatMap((f) => f.slice(0, 4))), 4));
    g.setAttribute('aFish', new THREE.InstancedBufferAttribute(Float32Array.from(fish.flatMap((f) => f.slice(4))), 4));
    g.instanceCount = fish.length;
    this.full = fish.length;
    this.uniforms = { ...ATMOS, uCentre: { value: c }, uMast: { value: track.place(1712, 27, 0).clone() }, tDetail: { value: detailTexture() } };
    this.fish = new THREE.Mesh(g, new THREE.ShaderMaterial(add({
      uniforms: this.uniforms, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec4 aRing, aFish; uniform vec3 uCentre, uMast, uClock; varying vec2 vUv; varying vec3 vN, vW; varying float vHue, vFar;
        vec3 path(float a) { return (aFish.x > 20.0 ? uCentre : uMast) + vec3(cos(a) * aRing.x, aRing.y + sin(a * 2.0 + aFish.y) * aFish.w, sin(a) * aRing.x); }
        void main() {
          float t = uClock.x, len = aFish.x, a0 = aRing.w + t * aRing.z, dir = sign(aRing.z), z = position.z;
          float swim = sin(z * 6.5 - t * (2.0 + 30.0 / len) + aFish.y) * 0.085 * smoothstep(0.05, 1.1, z);
          float a = a0 - dir * z * len / aRing.x; vec3 p = path(a), q = path(a - dir * 0.02), f = normalize(p - q), s = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(s, f);
          vec3 fine = position; fine.x += swim + (uv.x > 1.05 ? sin(uv.y * 4.0 - t * 2.6 + uv.x * 7.0) * 0.020 * uv.y : 0.0);
          vW = p + (s * fine.x + u * fine.y) * len; vN = normalize(s * normal.x + u * normal.y - f * normal.z); vUv = uv; vHue = aFish.z; vFar = distance(vW, cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vN, vW; varying float vHue, vFar; uniform sampler2D tDetail; uniform vec3 uClock, uFogParams;
        void main() {
          float t = uClock.x; vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float rim = pow(1.0 - abs(dot(n, v)), 2.2);
          vec3 a = vHue < 0.5 ? vec3(1.0, 0.30, 0.10) : vec3(0.06, 0.78, 0.85), b = vHue < 0.5 ? vec3(1.0, 0.10, 0.42) : vec3(0.25, 0.42, 1.0), c; float k;
          if (vUv.x > 1.05) {
            float ray = 0.5 + 0.5 * cos((vUv.x - 1.1) * 90.0); c = mix(a, b, vUv.y); k = (0.10 + 0.42 * ray * ray) * (1.0 - vUv.y * 0.62) + smoothstep(0.93, 1.0, vUv.y) * 0.30;
          } else {
            vec2 q = vec2(vUv.x * 26.0, vUv.y * 24.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 e = fract(q) - vec2(0.0, 0.5); float scale = smoothstep(0.62, 0.50, abs(length(e * vec2(1.0, 1.1)) - 0.52) * 4.0 + 0.3);
            float patches = smoothstep(0.49, 0.56, texture2D(tDetail, vec2(vUv.x * 0.42 + vHue * 0.3, abs(vUv.y - 0.25) * 0.55)).r);
            c = mix(vec3(0.75, 0.70, 0.72), a * 1.25, patches); k = 0.10 + 0.20 * scale + rim * 0.95; c = mix(c, b, rim * 0.6);
            vec2 eye = vec2((vUv.x - 0.085) * 9.0, (abs(vUv.y - 0.25) - 0.18) * 9.0); float o = length(eye); k = mix(k, 1.4 * smoothstep(0.16, 0.12, o) * smoothstep(0.05, 0.09, o), smoothstep(0.20, 0.18, o));
          }
          float fw = fwidth(vW.y * 2.2), lines = mix(0.55 + 0.45 * smoothstep(0.2, 0.5, abs(fract(vW.y * 2.2 - t * 0.7) - 0.5) * 1.6), 0.8, clamp(fw * 1.6, 0.0, 1.0));
          float sweep = 1.0 + 1.1 * smoothstep(0.93, 1.0, fract(vW.y * 0.016 - t * 0.16)), flick = 0.92 + 0.08 * sin(t * 31.0 + vW.y);
          gl_FragColor = vec4(c * k * lines * sweep * flick * 0.62 * exp(-uFogParams.x * vFar * 0.25) * smoothstep(3.0, 16.0, vFar), 1.0);
        }`,
    })));
    this.fish.frustumCulled = false;
    this.fish.renderOrder = 4;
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
      fragmentShader: 'varying float vY, vF, vD; void main() { gl_FragColor = vec4(vec3(0.60, 0.72, 0.95) * 0.060 * pow(1.0 - vY, 1.6) * vF * vF * smoothstep(8.0, 60.0, vD), 1.0); }',
    })));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
}

// A slow advertising ship, one bright side for each half of the city.
function blimp() {
  const k = new Kit(), n = 18, m = 16, L = 74, R = 13, at = (i, j) => { const t = i / n, a = (j / m) * Math.PI * 2, r = Math.sin(Math.PI * (0.02 + 0.96 * t)) ** 0.55 * (1 - 0.22 * t) * R; return [Math.cos(a) * r, Math.sin(a) * r, (t - 0.5) * L]; };
  metal(k, [0.20, 0.21, 0.24]);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], nn = q.map(([x, y, z]) => { const v = new THREE.Vector3(x, y, z * 0.12).normalize(); return v.toArray(); }); k.quad(q, [[j * 5, i * 4], [j * 5 + 5, i * 4], [j * 5 + 5, i * 4 + 4], [j * 5, i * 4 + 4]], { normals: nn }); }
  for (const a of [0.25, 0.75, 1.25, 1.75]) { const c = Math.cos(a * Math.PI), s = Math.sin(a * Math.PI), p = [[c * 5, s * 5, 26], [c * 16, s * 16, 33], [c * 16, s * 16, 40], [c * 3, s * 3, 38]]; metal(k, PALE).quad(p, [[0, 0], [9, 0], [9, 9], [0, 9]]); k.quad([...p].reverse(), [[0, 0], [9, 0], [9, 9], [0, 9]]); }
  metal(k, DARK).box(0, -16.4, -4, 5, 3.6, 22, { bottom: true }); lit(k, { slot: WARM, w: 1.2, h: 3 }).box(0, -15.2, -4, 5.1, 1.3, 21, { bottom: false, top: false });
  for (const s of [-1, 1]) k.at(s * 12.6, 0, -1, (s * Math.PI) / 2, () => { metal(k, DARK).box(0, -8, 0, 42, 16, 0.8, { bottom: true }); k.use(K.SCREEN, { w: 40, h: 14.4, seed: s > 0 ? 0.02 : 0.14 }).panel(0, -7.2, 0.6, 40, 14.4, 40, 14.4, false); });
  for (let i = 1; i < n; i += 4) neon(k, WARM, 2).box(...at(i, m * 0.75), 0.8, 0.5, 0.8);
  return k.geometry();
}

export class Life {
  constructor(track, material) {
    this.traffic = new Traffic(track);
    this.train = new Train(track, material);
    this.holo = new Holograms(track);
    this.beams = new Beams(track);
    this.ship = new THREE.InstancedMesh(blimp(), material, 1);
    this.ship.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 0.1, 0]), 4));
    this.ship.frustumCulled = false;
    this.centre = track.place(1500, 0, 0).clone();
    this.solid = [this.traffic.bodies, ...this.train.meshes, this.ship];
    this.clear = [this.traffic.lights, this.holo.fish, this.beams.mesh];
  }

  setMaterial(m) { for (const mesh of [...this.train.meshes, this.ship]) mesh.material = m; }

  setQuality(q) {
    this.traffic.setQuality(q);
    this.holo.fish.geometry.instanceCount = q.flat ? 2 : q.light ? 5 : this.holo.full;
    this.beams.mesh.visible = !q.flat;
  }

  update(time, eye) {
    this.train.update(time);
    const a = time * 0.012 + 0.9;
    _p.set(this.centre.x + Math.cos(a) * 300, 196 + Math.sin(time * 0.2) * 3, this.centre.z + Math.sin(a) * 420);
    _q.setFromEuler(_e.set(0, Math.atan2(Math.sin(a) * 300, -Math.cos(a) * 420), Math.sin(time * 0.17) * 0.02, 'YXZ'));
    this.ship.setMatrixAt(0, _m.compose(_p, _q, _s.setScalar(1)));
    this.ship.instanceMatrix.needsUpdate = true;
    this.holo.fish.visible = this.holo.uniforms.uCentre.value.distanceTo(eye) < 900;
  }

  dispose() {
    for (const m of [...this.train.meshes, this.ship]) { m.geometry.dispose(); m.dispose(); }
    this.traffic.dispose();
  }
}
