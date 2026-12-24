import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { rng, smoothstep } from '../../../../core/noise.js';
import { track } from '../route.js';
import { lilies } from './land.js';
import { BIRCHES, LAWN, LOG, OAK, RING, STOOLS, WATER, YARD, depthAt, landAt } from './plan.js';
import { lit, logFar } from './shade.js';
import { clearance } from './trees.js';

// Grass and flowers. The grass is a carpet that goes along with the eye: each blade keeps its place in the garden and turns
// up again on the far side once you have left it behind, so there is as much of it wherever you are.
const RINGS = [{ size: 250, count: 30000, blades: 1, wide: 1, tall: 1, rows: 4 }, { size: 760, count: 26000, blades: 3, wide: 2.1, tall: 1.06, rows: 2 }, { size: 2300, count: 17000, blades: 3, wide: 6.0, tall: 1.2, rows: 1 }];

function blades({ count, blades: n, rows, size }, seed) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], index = [], r = rng(seed), own = new Float32Array(count * 4);
  // position: across -1 to 1, up 0 to 1, and which blade of the tuft it is.
  for (let b = 0; b < n; b++) { const base = pos.length / 3; for (let j = 0; j < rows; j++) pos.push(-1, j / rows, b, 1, j / rows, b); pos.push(0, 1, b); for (let j = 0; j < rows - 1; j++) { const a = base + j * 2; index.push(a, a + 1, a + 3, a, a + 3, a + 2); } const a = base + (rows - 1) * 2; index.push(a, a + 1, a + 2); }
  for (let i = 0; i < count; i++) own.set([r() * size, r() * size, r(), r()], i * 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.setAttribute('iOwn', new THREE.InstancedBufferAttribute(own, 4)); g.instanceCount = g.userData.all = count;
  return g;
}

const GRASS = {
  vertex: /* glsl */ `
    attribute vec4 iOwn; uniform vec4 uRing; uniform vec3 uHub, uYou; uniform vec2 uKeep; uniform sampler2D tLie, tLand, tDetail; uniform vec4 uYard; uniform float uTime; varying vec3 vP, vN; varying vec4 vHow; varying vec3 vTone;
    float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
    void main() {
      float size = uRing.x; vec2 xz = iOwn.xy + size * floor((uHub.xz - iOwn.xy) / size + 0.5), at = (xz - uYard.xy) * uYard.zw, off = abs(xz - uHub.xz) / size * 2.0; vec4 how = texture2D(tLie, at), light = texture2D(tLand, at); float out_ = step(0.0, min(min(at.x, at.y), 1.0 - max(at.x, at.y)));
      if (out_ < 0.5) { how = vec4(${LAWN.toFixed(1)}, -500.0, 200.0, step(at.y, 1.0) * 0.8); light = vec4(0.9, 0.9, 0.0, 0.0); }
      float wild = how.a, tuft = texture2D(tDetail, xz * 0.0036).r, seed = iOwn.z, b = position.z, k = h1(iOwn.w * 91.7 + b * 7.3);
      // A mown trail, knee high at its edges, and tall grass beside it. None grows in the water or where feet have worn it away.
      float high = mix(4.2 + 3.6 * k, (15.0 + 25.0 * k) * (0.55 + 0.9 * tuft), wild) * uRing.w, stand = mix(0.55 * smoothstep(5.0, 26.0, how.b), 1.0, wild) * smoothstep(-6.0, -20.0, how.g) * smoothstep(-70.0, -130.0, at.y > 1.0 ? 1.0 : -200.0);
      float edge = smoothstep(1.0, 0.82, max(off.x, off.y)) * smoothstep(uRing.y - 0.06, uRing.y + 0.06, max(off.x, off.y)); high *= edge * step(seed, stand * uKeep.x);
      float yaw = h1(iOwn.w * 33.1 + b * 3.7) * 6.2831853, c = cos(yaw), s = sin(yaw), t = position.y, lean = (0.25 + 0.75 * h1(k * 51.0)) * 0.55; vec2 foot = xz + vec2(h1(k * 13.0) - 0.5, h1(k * 29.0) - 0.5) * (b > 0.0 ? 7.0 : 0.0) * uRing.z * 0.5;
      vec3 go = vec3(c, 0.0, s); float bend = lean * t * t; vP = vec3(foot.x, how.r - 0.5, foot.y) + (go * bend + vec3(0.0, t - bend * 0.35 * t, 0.0)) * high;
      float gust = texture2D(tDetail, xz * 0.0013 + uTime * vec2(0.030, 0.013)).r - 0.40; vP += vec3(1.0, -0.15, 0.45) * (gust * 1.1 + 0.07 * sin(uTime * 3.1 + seed * 50.0)) * t * t * high * 0.42;
      vec3 from = vP - uYou; float push = smoothstep(15.0, 2.0, length(from)) * t; vP.xz += normalize(from.xz + 0.001) * push * 9.0; vP.y -= push * high * 0.25;
      float wide = (0.34 + 0.36 * h1(k * 77.0)) * uRing.z * mix(0.8, 1.25, wild) * (1.0 - pow(t, 2.2)); vP += vec3(-s, 0.0, c) * position.x * wide * step(0.01, high); vN = normalize(go * (1.0 - lean * t) * -1.0 + vec3(0.0, 0.35 + lean * t * 1.6, 0.0) + vec3(-s, 0.0, c) * position.x * 0.45);
      vHow = vec4(t, light.r, light.g, wild); float dry = smoothstep(0.60, 0.95, h1(k * 19.0 + 3.0)) * wild; vTone = mix(mix(vec3(0.070, 0.135, 0.022), vec3(0.120, 0.180, 0.034), h1(k * 7.0) * 0.6 + tuft * 0.5), vec3(0.330, 0.270, 0.105), dry * 0.8);
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
    }`,
  fragment: /* glsl */ `
    varying vec3 vP, vN; varying vec4 vHow; varying vec3 vTone;
    void main() {
      vec3 v = normalize(vP - cameraPosition), n = normalize(vN); if (dot(n, v) > 0.0) n = -n; float t = vHow.x, sun = mix(vHow.y, 1.0, 0.35 * t * vHow.w * vHow.y) * mix(0.30, 1.0, smoothstep(0.0, 0.75, t)), open = vHow.z * mix(0.22, 1.0, t); vec3 col = vTone * mix(0.55, 1.30, t);
      vec3 c = col * (SUN_E * max(dot(n, SUN_DIR), 0.0) * sun + skyLight(normalize(n + vec3(0.0, 0.8, 0.0)), open)) / PI + (col * vec3(1.5, 1.5, 0.55) + vec3(0.02, 0.025, 0.0)) * through(v, n, sun) * 1.15 / PI;
      #ifndef LIGHT
        vec3 h = normalize(SUN_DIR - v); c += SUN_E * sun * 0.014 * pow(max(dot(n, h), 0.0), 22.0) * t;
      #endif
      gl_FragColor = vec4(air(c, vP), 1.0);
    }`,
};

// ---- flowers and other things that grow ----

// Shapes for plants: corners with a colour, how thin they are, and how much they sway. `lean` ones are for far away.
class Plant {
  static lean = false;
  constructor() { Object.assign(this, { pos: [], nor: [], col: [], how: [], index: [] }); }
  grid(rows, tint, { thin = 0, tip = tint } = {}) {
    const base = this.pos.length / 3, h = rows.length - 1, w = rows[0].length - 1, q = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), of = (p, o) => o.set(p[0], p[1], p[2]);
    rows.forEach((row, j) => row.forEach((p, i) => { of(row[Math.min(w, i + 1)], a).sub(of(row[Math.max(0, i - 1)], q)); of(rows[Math.min(h, j + 1)][i], b).sub(of(rows[Math.max(0, j - 1)][i], q)); const n = a.cross(b); if (n.lengthSq() < 1e-12) n.set(0, 1, 0); n.normalize(); this.pos.push(...p); this.nor.push(n.x, n.y, n.z); const t = h ? j / h : 0; this.col.push(...tint.map((c, k) => c + (tip[k] - c) * t)); this.how.push(thin); }));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = base + j * (w + 1) + i; this.index.push(c, c + 1, c + w + 2, c, c + w + 2, c + w + 1); }
    return this;
  }
  stem(points, r, tint, sides = 5) { if (Plant.lean) { sides = 3; points = points.length > 3 ? [points[0], points[points.length >> 1], points.at(-1)] : points; } return this.grid(points.map((p, j) => Array.from({ length: sides + 1 }, (_, i) => { const a = (-i / sides) * 6.2832, k = r * (1 - 0.35 * (j / (points.length - 1))); return [p[0] + Math.cos(a) * k, p[1], p[2] + Math.sin(a) * k]; })), tint, { thin: 0.15 }); }
  round(x, y, z, r, tint, { sides = 8, rows = 5, squash = 1, tip = tint, thin = 0 } = {}) { if (Plant.lean) { sides = Math.max(4, sides >> 1); rows = Math.max(2, rows >> 1); } return this.grid(Array.from({ length: rows + 1 }, (_, j) => { const u = -Math.PI / 2 + (Math.PI * j) / rows; return Array.from({ length: sides + 1 }, (_, i) => { const a = (-i / sides) * 6.2832; return [x + Math.cos(a) * Math.cos(u) * r, y + Math.sin(u) * r * squash, z + Math.sin(a) * Math.cos(u) * r]; }); }), tint, { tip, thin }); }
  // Petals round a middle: `long` and `wide`, lifted by `rise` at their tips.
  petals(x, y, z, n, long, wide, rise, tint, { tip = tint, from = 0, turn = 0, cup = 0.15, rows = 3 } = {}) { const over = Plant.lean ? [-1, 1] : [-1, 0, 1]; if (Plant.lean) { rows = 2; if (n > 9) { wide *= n / 8; n = 8; } } for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832 + turn, c = Math.cos(a), s = Math.sin(a); this.grid(Array.from({ length: rows + 1 }, (_, j) => { const t = j / rows, w = wide * Math.sin(Math.PI * Math.min(0.97, 0.14 + 0.80 * t)) ** 0.7, d = from + long * t; return over.map((o) => [x + c * d - s * o * w, y + rise * t * t + Math.abs(o) * cup * w, z + s * d + c * o * w]); }), tint, { tip, thin: 0.75 }); } return this; }
  blade(x, z, yaw, long, wide, droop, tint, { tip = tint, y = 0, rows = 4 } = {}) { const over = Plant.lean ? [-1, 1] : [-1, 0, 1]; if (Plant.lean) rows = 2; const c = Math.cos(yaw), s = Math.sin(yaw); return this.grid(Array.from({ length: rows + 1 }, (_, j) => { const t = j / rows, w = wide * Math.sin(Math.PI * Math.min(0.98, 0.10 + 0.88 * t)) ** 0.8, d = long * 0.62 * t * (0.35 + 0.65 * t), h = long * (t - droop * t * t); return over.map((o) => [x + c * d - s * o * w, y + h + Math.abs(o) * w * 0.25, z + s * d + c * o * w]); }), tint, { tip, thin: 0.6 }); }
  done() { const g = new THREE.InstancedBufferGeometry(); for (const [name, list, size] of [['position', this.pos, 3], ['normal', this.nor, 3], ['aCol', this.col, 3], ['aHow', this.how, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size)); g.setIndex(this.index); return g; }
}
const STEM = [0.10, 0.19, 0.045], GREEN = [0.09, 0.19, 0.035], bent = (h, x = 0) => [[0, -1, 0], [x * 0.2, h * 0.4, 0], [x * 0.6, h * 0.75, 0], [x, h, 0]];
// Every plant is drawn at the size it has at `scale` 1, standing on y = 0.
const PLANTS = {
  daisy: () => new Plant().stem(bent(19, 2), 0.34, STEM).petals(2, 19, 0, 15, 3.7, 0.62, 0.7, [0.86, 0.85, 0.80], { from: 0.9, tip: [0.92, 0.90, 0.88] }).round(2, 19.1, 0, 1.5, [0.82, 0.52, 0.03], { squash: 0.55, sides: 9, rows: 4, tip: [0.90, 0.66, 0.06] }).blade(0, 0, 0.5, 7, 0.9, 0.5, GREEN).blade(0, 0, 3.4, 6, 0.9, 0.5, GREEN),
  poppy: () => new Plant().stem(bent(36, -4), 0.42, STEM).petals(-4, 36, 0, 4, 5.6, 4.0, 3.8, [0.52, 0.018, 0.012], { tip: [0.82, 0.07, 0.03], cup: 0.42, rows: 4 }).petals(-4, 36.4, 0, 4, 4.8, 3.4, 3.8, [0.44, 0.012, 0.012], { tip: [0.80, 0.055, 0.025], turn: 0.785, cup: 0.42, rows: 4 }).round(-4, 37.8, 0, 1.1, [0.05, 0.06, 0.03], { sides: 7, rows: 4 }).blade(0, 0, 1.2, 14, 1.6, 0.55, GREEN).blade(0, 0, 4.0, 12, 1.4, 0.55, GREEN),
  buttercup: () => new Plant().stem(bent(24, 3), 0.28, STEM).petals(3, 24, 0, 5, 2.2, 1.5, 1.4, [0.86, 0.58, 0.01], { tip: [0.95, 0.74, 0.03], cup: 0.35 }).stem([[1.2, 13, 0], [-2, 17, 1.5], [-3.4, 21, 2.4]], 0.2, STEM, 4).petals(-3.4, 21, 2.4, 5, 1.9, 1.3, 1.2, [0.86, 0.58, 0.01], { tip: [0.95, 0.74, 0.03], cup: 0.35 }).blade(0, 0, 2.2, 9, 1.4, 0.6, GREEN),
  cornflower: () => new Plant().stem(bent(33, 2), 0.32, STEM).petals(2, 33.5, 0, 9, 3.6, 1.1, 2.2, [0.055, 0.10, 0.62], { tip: [0.14, 0.26, 0.90], from: 0.6, cup: 0.4 }).petals(2, 34.2, 0, 7, 1.9, 0.5, 1.8, [0.26, 0.05, 0.42], { turn: 0.3 }).round(2, 32, 0, 1.4, [0.11, 0.15, 0.05], { sides: 7, rows: 4 }).blade(0, 0, 0.2, 16, 0.6, 0.4, GREEN).blade(0, 0, 2.7, 14, 0.6, 0.4, GREEN),
  clover: () => new Plant().stem(bent(11, 1), 0.26, STEM).round(1, 12, 0, 1.9, [0.55, 0.20, 0.34], { sides: 8, rows: 5, tip: [0.82, 0.62, 0.70], thin: 0.4 }).petals(0, 5, 0, 3, 3.0, 1.9, 0.4, GREEN, { turn: 0.4 }).petals(-3, 4, 2, 3, 2.7, 1.7, 0.4, GREEN, { turn: 1.4 }),
  // A clock of a hundred small parachutes.
  dandelion: () => { const p = new Plant(), many = Plant.lean ? 26 : 64, big = Plant.lean ? 1.7 : 1; p.stem(bent(30, 2), 0.42, [0.30, 0.26, 0.13]).round(2, 30.4, 0, 0.8, [0.34, 0.28, 0.16], { sides: 6, rows: 4 }); for (let i = 0; i < many; i++) { const u = 1 - (2 * (i + 0.5)) / many, a = i * 2.39996, s = Math.sqrt(1 - u * u), d = [Math.cos(a) * s, u, Math.sin(a) * s], at = (r) => [2 + d[0] * r, 30.4 + d[1] * r, d[2] * r], x = [-d[2], 0, d[0]], w = 0.9 * big, e = at(4.4), f = at(3.5); p.grid([[at(0.8), at(0.8)], [f, f.map((c, k) => c + x[k] * 0.05)]], [0.7, 0.66, 0.55], { thin: 0.9 }); p.grid([[[e[0] - x[0] * w, e[1] - w * 0.4, e[2] - x[2] * w], [e[0] + x[0] * w, e[1] + w * 0.4, e[2] + x[2] * w]], [f, f]], [0.92, 0.90, 0.84], { thin: 1 }); } return p.blade(0, 0, 1, 13, 1.7, 0.7, GREEN).blade(0, 0, 3.6, 12, 1.7, 0.7, GREEN); },
  // Grass gone to seed, high over everything else.
  plume: () => { const p = new Plant().stem([[0, -1, 0], [0.8, 22, 0], [2.6, 44, 0], [7, 60, 0]], 0.30, [0.30, 0.29, 0.10], 4); for (let i = 0; i < 15; i++) { const t = i / 14, x = 2.8 + 5.2 * t ** 1.4, y = 44 + 18 * t, a = i * 2.4; p.blade(x, 0, a, 5.2 * (1 - 0.5 * t), 0.42, 0.55, [0.42, 0.34, 0.15], { y, rows: 2, tip: [0.62, 0.50, 0.25] }); } return p; },
  fern: () => { const p = new Plant(); for (let f = 0; f < 7; f++) { const yaw = (f / 7) * 6.28 + 0.3, c = Math.cos(yaw), s = Math.sin(yaw), L = 34 + (f % 3) * 6; for (let i = 1, n = Plant.lean ? 7 : 13; i < n; i++) { const t = i / n, d = L * 0.85 * t, y = L * (0.9 * t - 0.75 * t * t), w = 9.5 * Math.sin(Math.PI * Math.min(0.97, 0.18 + 0.8 * t)); for (const o of [-1, 1]) p.grid([[[c * d, y, s * d], [c * (d + 2.0), y + 0.2, s * (d + 2.0)]], [[c * (d + 2.4) - s * o * w, y - 1.6, s * (d + 2.4) + c * o * w], [c * (d + 2.9) - s * o * w, y - 1.6, s * (d + 2.9) + c * o * w]]].map((row) => (o > 0 ? row : [row[1], row[0]])), [0.055, 0.125, 0.022], { tip: [0.115, 0.205, 0.040], thin: 0.7 }); } } return p; },
  reed: () => { const p = new Plant(); for (let i = 0; i < 6; i++) p.blade(Math.cos(i * 2.4) * 2.4, Math.sin(i * 2.4) * 2.4, i * 1.9, 62 + (i % 3) * 16, 0.95, 0.16, [0.075, 0.150, 0.035], { tip: [0.24, 0.28, 0.085], rows: 5 }); return p.stem([[1, 0, 1], [1.4, 40, 1], [2, 84, 1.4]], 0.5, [0.24, 0.24, 0.09]).stem([[1.8, 68, 1.2], [1.95, 76, 1.3], [2.05, 83, 1.4]], 1.5, [0.115, 0.055, 0.022], 8); },
  foxglove: () => { const p = new Plant().stem(bent(84, 4), 0.8, STEM); for (let i = 0, n = Plant.lean ? 13 : 20; i < n; i++) { const t = i / n, y = 34 + 48 * t, a = i * 1.75, c = Math.cos(a), s = Math.sin(a), r = 3.1 * (1 - 0.72 * t), x0 = 4 * (y / 84) ** 2; p.grid((Plant.lean ? [0, 1] : [0, 0.45, 0.85, 1]).map((u) => Array.from({ length: Plant.lean ? 5 : 7 }, (_, q, ) => { const b = (-q / (Plant.lean ? 4 : 6)) * 6.2832, w = r * (0.35 + 0.65 * u ** 0.6) * (u === 1 ? 1.22 : 1), d = 1 + u * r * 2.0; return [x0 + c * d - s * Math.cos(b) * w, y - u * r * 1.5 + Math.sin(b) * w * 0.9, s * d + c * Math.cos(b) * w]; })), [0.42, 0.075, 0.34], { tip: [0.74, 0.30, 0.62], thin: 0.7 }); } for (let i = 0; i < 7; i++) p.blade(0, 0, i * 0.9, 24, 3.6, 0.72, GREEN); return p; },
  sunflower: () => { const p = new Plant().stem([[0, -2, 0], [0, 60, 0], [2, 120, 0], [7, 146, 0], [13, 149, 0]], 1.9, STEM, 7), add = (n, long, wide, rise, tint, tip, turn) => { const q = new Plant().petals(0, 0, 0, n, long, wide, rise, tint, { tip, from: 8.6, turn, cup: 0.2 }); const base = p.pos.length / 3, tilt = (v) => { const [x, y, z] = v, k = -1.15; return [x * Math.cos(k) - y * Math.sin(k), x * Math.sin(k) + y * Math.cos(k), z]; }; for (let i = 0; i < q.pos.length; i += 3) { const a = tilt([q.pos[i], q.pos[i + 1], q.pos[i + 2]]), b = tilt([q.nor[i], q.nor[i + 1], q.nor[i + 2]]); p.pos.push(a[0] + 14, a[1] + 149, a[2]); p.nor.push(...b); } p.col.push(...q.col); p.how.push(...q.how); p.index.push(...q.index.map((k) => k + base)); }; add(21, 11, 2.3, 2, [0.86, 0.42, 0.01], [0.96, 0.66, 0.03], 0); add(21, 10, 2.1, 4, [0.84, 0.38, 0.01], [0.94, 0.60, 0.02], 0.15); const base = p.pos.length / 3, disc = new Plant().round(0, 0, 0, 9.4, [0.055, 0.028, 0.012], { sides: 18, rows: 6, squash: 0.3, tip: [0.20, 0.10, 0.03] }); for (let i = 0; i < disc.pos.length; i += 3) { const k = -1.15, x = disc.pos[i], y = disc.pos[i + 1]; p.pos.push(x * Math.cos(k) - y * Math.sin(k) + 14, x * Math.sin(k) + y * Math.cos(k) + 149, disc.pos[i + 2]); const nx = disc.nor[i], ny = disc.nor[i + 1]; p.nor.push(nx * Math.cos(k) - ny * Math.sin(k), nx * Math.sin(k) + ny * Math.cos(k), disc.nor[i + 2]); } p.col.push(...disc.col); p.how.push(...disc.how); p.index.push(...disc.index.map((k) => k + base)); for (let i = 0; i < 7; i++) p.blade(0.4, 0, i * 2.4, 30, 9.5, 0.75, GREEN, { y: 24 + i * 15 }); return p; },
  lavender: () => { const p = new Plant(), spikes = Plant.lean ? 7 : 13, beads = Plant.lean ? 2 : 5; for (let i = 0; i < spikes; i++) { const a = i * 2.4, o = 1.2 * Math.sqrt(i), h = 34 - o * 1.5, x = Math.cos(a) * o * 2.8, z = Math.sin(a) * o * 2.8; p.stem([[x * 0.3, 0, z * 0.3], [x * 0.7, h * 0.6, z * 0.7], [x, h, z]], 0.2, [0.19, 0.24, 0.13], 3); for (let j = 0; j < beads; j++) p.round(x, h + j * (Plant.lean ? 4.4 : 1.9), z, (Plant.lean ? 1.7 : 1.25) - j * 0.14, [0.24, 0.15, 0.50], { squash: Plant.lean ? 1.9 : 1, sides: 5, rows: 3, tip: [0.44, 0.32, 0.74], thin: 0.4 }); } return p; },
  pad: () => { const p = new Plant(), n = 20; return p.grid([0.02, 0.55, 0.94, 1].map((r) => Array.from({ length: n + 1 }, (_, i) => { const a = -(0.22 + (i / n) * 5.84); return [Math.cos(a) * r, 0.05 + (r > 0.97 ? 0.07 : 0) + 0.02 * Math.sin(a * 5) * r, Math.sin(a) * r]; })), [0.12, 0.205, 0.045], { tip: [0.085, 0.165, 0.032], thin: 0.25 }); },
  lily: () => new Plant().petals(0, 0.10, 0, 9, 0.72, 0.20, 0.26, [0.88, 0.62, 0.70], { tip: [0.94, 0.88, 0.88], cup: 0.4 }).petals(0, 0.14, 0, 8, 0.56, 0.17, 0.40, [0.90, 0.70, 0.76], { tip: [0.95, 0.91, 0.90], turn: 0.35, cup: 0.4 }).petals(0, 0.18, 0, 6, 0.36, 0.12, 0.42, [0.92, 0.80, 0.80], { turn: 0.1, cup: 0.4 }).round(0, 0.24, 0, 0.13, [0.88, 0.58, 0.05], { sides: 8, rows: 4 }),
};

const BLOOM = {
  vertex: /* glsl */ `
    attribute vec3 aCol; attribute float aHow; attribute vec4 iAt, iOwn; uniform float uTime; uniform vec3 uYou; uniform sampler2D tDetail, tLand; uniform vec4 uYard; varying vec3 vP, vN, vCol; varying vec4 vHow;
    void main() {
      float c = cos(iOwn.x), s = sin(iOwn.x), k = iAt.w, up = position.y * k; vec3 p = vec3(c * position.x - s * position.z, position.y, s * position.x + c * position.z) * k; vP = iAt.xyz + p; vN = vec3(c * normal.x - s * normal.z, normal.y, s * normal.x + c * normal.z);
      float t = max(0.0, up) * 0.018, gust = texture2D(tDetail, iAt.xz * 0.0013 + uTime * vec2(0.030, 0.013)).r - 0.40; vP += (vec3(1.0, 0.0, 0.45) * (gust * 7.0 + 0.8 * sin(uTime * 2.3 + iOwn.x * 9.0)) * t * t + vec3(0.0, sin(uTime * 1.1 + iOwn.x * 5.0) * 0.25, 0.0) * iOwn.z) * (1.0 - iOwn.z * 0.9);
      vec3 from = vP - uYou; float push = smoothstep(17.0, 3.0, length(from)) * min(1.0, up * 0.05); vP.xz += normalize(from.xz + 0.001) * push * 9.0;
      vec4 light = texture2D(tLand, (iAt.xz - uYard.xy) * uYard.zw); vCol = aCol * (0.82 + 0.36 * iOwn.y); vHow = vec4(aHow, mix(light.r, 1.0, 0.25 * smoothstep(10.0, 60.0, up)), light.g, clamp(up / 14.0, 0.0, 1.0)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
    }`,
  fragment: /* glsl */ `
    varying vec3 vP, vN, vCol; varying vec4 vHow;
    void main() {
      vec3 v = normalize(vP - cameraPosition), n = normalize(vN); if (dot(n, v) > 0.0) n = -n; float sun = vHow.y * mix(0.45, 1.0, vHow.w), open = vHow.z * mix(0.4, 1.0, vHow.w); vec3 c = vCol * (SUN_E * max(dot(n, SUN_DIR), 0.0) * sun + skyLight(n, open)) / PI + vCol * mix(vec3(1.0), vec3(1.25, 1.15, 0.85), 0.6) * through(v, n, sun) * vHow.x * 1.1 / PI;
      #ifndef LIGHT
        vec3 h = normalize(SUN_DIR - v); c += SUN_E * sun * 0.012 * pow(max(dot(n, h), 0.0), 30.0);
      #endif
      gl_FragColor = vec4(air(c, vP), 1.0);
    }`,
};

// Where everything grows. `at` is [x, y, z, size, turn, shade, floats].
function beds() {
  const r = rng(2024), out = Object.fromEntries(Object.keys(PLANTS).map((k) => [k, []])), p = new THREE.Vector3(), free = (x, y, z, keep) => clearance(p.set(x, y, z), keep + 1) > keep;
  const put = (kind, x, z, scale, { keep = 16, tall = 30, water = false } = {}) => { const y = landAt(x, z), deep = depthAt(x, z); if ((!water && deep > -8) || !free(x, y + tall * scale, z, keep) || z > YARD.max[1] - 12 || logFar(x, z) < LOG.r + 8 || [...STOOLS, ...RING].some(([a, b, , w]) => Math.hypot(x - a, z - b) < w + 6)) return; out[kind].push([x, y - 0.5, z, scale, r() * 6.28, r(), 0]); };
  const beside = (s, off) => { const a = track.at(Math.min(s, track.length), new THREE.Vector3()), q = track.right(Math.min(s, track.length)); return [a.x + q.x * off, a.z + q.z * off]; }, side = (from, to) => (r() < 0.5 ? -1 : 1) * r.range(from, to);
  // The meadow: drifts of one kind, each running into the next.
  for (let i = 0; i < 1500; i++) { const s = 3300 + 900 * r(), [x, z] = beside(s, side(20, 330) * Math.sqrt(r()) + side(8, 22)), drift = Math.sin(x * 0.011 + 1.3) + Math.sin(z * 0.013) + r.range(-0.9, 0.9), kind = drift > 1.1 ? 'poppy' : drift > 0.4 ? 'cornflower' : drift > -0.4 ? 'daisy' : drift > -1.1 ? 'buttercup' : 'clover'; put(kind, x, z, r.range(0.8, 1.3), { tall: { poppy: 40, cornflower: 36, daisy: 22, buttercup: 27, clover: 14 }[kind], keep: 13 }); }
  for (let i = 0; i < 520; i++) { const [x, z] = beside(3290 + 920 * r(), side(26, 300)); put('plume', x, z, r.range(0.7, 1.25), { tall: 62, keep: 17 }); }
  for (let i = 0; i < 70; i++) { const [x, z] = beside(3300 + 900 * r(), side(22, 120)); put('dandelion', x, z, r.range(0.8, 1.2), { tall: 35, keep: 15 }); }
  // Short flowers in the lawn by the terrace and all along the way home.
  for (let i = 0; i < 420; i++) { const x = r.range(-1500, -260), z = r.range(-2900, -2400); put(r() < 0.6 ? 'daisy' : 'clover', x, z, r.range(0.45, 0.8), { tall: 14, keep: 12 }); }
  // Ferns in the shade of the oak and round the log.
  for (let i = 0; i < 260; i++) { const a = r() * 6.28, d = 120 + 420 * Math.sqrt(r()); put('fern', OAK.x + Math.cos(a) * d, OAK.z + Math.sin(a) * d, r.range(0.7, 1.5), { tall: 26, keep: 22 }); }
  // Reeds stand with their feet in the water.
  for (let i = 0; i < 900; i++) { const x = r.range(-1660, -800), z = r.range(-4980, -4260), deep = depthAt(x, z); if (deep < -10 || deep > 20 || Math.sin(x * 0.02) + Math.sin(z * 0.027) < -0.35) continue; put('reed', x, z, r.range(0.7, 1.15), { tall: 70, keep: 24, water: true }); }
  // The border, tall at the back and low at the front, on both sides of the way.
  for (let i = 0; i < 520; i++) { const s = 8190 + 640 * r(), back = r(), o = 22 + 92 * back, [x, z] = beside(s, r() < 0.5 ? -o : o), kind = back > 0.62 ? (r() < 0.26 ? 'sunflower' : 'foxglove') : back > 0.30 ? (r() < 0.5 ? 'foxglove' : r() < 0.5 ? 'poppy' : 'cornflower') : (r() < 0.55 ? 'lavender' : 'daisy'); put(kind, x, z, r.range(0.8, 1.2), { tall: { sunflower: 150, foxglove: 86, poppy: 40, cornflower: 36, lavender: 40, daisy: 20 }[kind], keep: kind === 'sunflower' ? 26 : 17 }); }
  for (const b of BIRCHES) for (let i = 0; i < 40; i++) { const a = r() * 6.28, d = 24 + 120 * r(); put(r() < 0.35 ? 'fern' : r() < 0.5 ? 'cornflower' : 'daisy', b.x + Math.cos(a) * d, b.z + Math.sin(a) * d, r.range(0.6, 1.0), { tall: 26, keep: 30 }); }
  const { pads, blooms } = lilies(); for (const [x, z, s, a] of [...pads, ...blooms]) out.pad.push([x, WATER + 0.4, z, s, a, r(), 1]); for (const [x, z, s, a] of blooms) out.lily.push([x + 1, WATER + 0.8, z + 1, s * 0.62, a, r(), 1]);
  return out;
}

// Plants of one kind in one stretch of the garden are one draw.
const CLUMP = 380;
const plots = () => made('garden plots', () => {
  const list = [];
  for (const [kind, spots] of Object.entries(beds())) {
    if (!spots.length) continue;
    const [plant, lean] = [false, true].map((far) => { Plant.lean = far; const made = PLANTS[kind]().done(); Plant.lean = false; return made; }), lots = new Map(); for (const q of spots) { const key = `${Math.floor(q[0] / CLUMP)},${Math.floor(q[2] / CLUMP)}`; if (!lots.has(key)) lots.set(key, []); lots.get(key).push(q); }
    for (const lot of lots.values()) { const at = new Float32Array(lot.length * 4), own = new Float32Array(lot.length * 4); lot.forEach(([x, y, z, s, turn, shade, floats], i) => { at.set([x, y, z, s], i * 4); own.set([turn, shade, floats, 0], i * 4); }); const iAt = new THREE.InstancedBufferAttribute(at, 4), iOwn = new THREE.InstancedBufferAttribute(own, 4), box = new THREE.Box3(), p = new THREE.Vector3(); for (const [x, y, z] of lot) box.expandByPoint(p.set(x, y + 40, z));
      const [near, far] = [plant, lean].map((shape) => { const g = new THREE.InstancedBufferGeometry(); for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a); g.setIndex(shape.index); g.setAttribute('iAt', iAt); g.setAttribute('iOwn', iOwn); g.instanceCount = lot.length; g.boundingSphere = box.clone().expandByScalar(90).getBoundingSphere(new THREE.Sphere()); g.userData = { kind }; return g; }); list.push({ near, far }); }
  }
  return list;
});
const FAR = { daisy: 520, clover: 380, buttercup: 520, cornflower: 620, poppy: 900, dandelion: 800, plume: 900, fern: 900, reed: 1500, foxglove: 1200, sunflower: 2400, lavender: 900, pad: 1300, lily: 1000 };

export class Meadow {
  constructor() {
    this.root = new THREE.Group(); this.you = { value: new THREE.Vector3(0, -999, 0) }; this.mid = { value: new THREE.Vector3() };
    this.rings = RINGS.map((ring, i) => { const mesh = new THREE.Mesh(made(`garden grass ${i}`, () => blades(ring, 60 + i)), lit({ ...GRASS, uniforms: { uRing: { value: new THREE.Vector4(ring.size, i ? RINGS[i - 1].size / ring.size - 0.03 : -1, ring.wide, ring.tall) }, uHub: this.mid, uYou: this.you, uKeep: { value: new THREE.Vector2(1, 0) } }, side: THREE.DoubleSide })); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.root.add(mesh); return mesh; });
    this.bloom = lit({ ...BLOOM, uniforms: { uYou: this.you }, side: THREE.DoubleSide });
    this.plots = plots().map((both) => { const mesh = new THREE.Mesh(both.far, this.bloom); mesh.userData = both; mesh.matrixAutoUpdate = false; this.root.add(mesh); return mesh; });
  }

  setQuality(q) {
    this.reach = q.light ? 0.45 : q.lod < Infinity ? 0.75 : 1; const grass = q.light ? (q.flat ? 0.10 : 0.20) : Math.min(1.35, 0.3 + 0.7 * q.grass);
    this.rings.forEach((mesh, i) => { mesh.geometry.instanceCount = Math.min(mesh.geometry.userData.all, Math.round(mesh.geometry.userData.all * grass)); mesh.material.uniforms.uRing.value.z = RINGS[i].wide * Math.min(2.3, grass ** -0.5); });
    for (const m of [this.bloom, ...this.rings.map((r) => r.material)]) if (Boolean(m.defines.LIGHT) !== Boolean(q.light)) { if (q.light) m.defines.LIGHT = 1; else delete m.defines.LIGHT; m.needsUpdate = true; }
  }

  update(camera, you) {
    this.you.value.copy(you); camera.getWorldDirection(this.mid.value).setY(0).normalize().multiplyScalar(90).add(camera.position);
    for (const mesh of this.plots) { const { near, far } = mesh.userData, { center, radius } = near.boundingSphere, off = camera.position.distanceTo(center) - radius; mesh.visible = off < FAR[near.userData.kind] * this.reach; mesh.geometry = off < 10 && this.reach > 0.5 ? near : far; }
  }

  dispose() { for (const m of this.rings) m.geometry.dispose(); for (const m of this.plots) { m.userData.near.dispose(); m.userData.far.dispose(); } for (const m of [this.bloom, ...this.rings.map((r) => r.material)]) m.dispose(); }
}
export { smoothstep };
