import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { rng, smoothstep } from '../../../../core/noise.js';
import { track } from '../route.js';
import { lilies } from './land.js';
import { BIRCHES, LAWN, LOG, OAK, RING, STOOLS, WATER, YARD, depthAt, landAt } from './plan.js';
import { lit, logFar } from './shade.js';
import { clearance } from './trees.js';

// Grass and flowers. The grass is a carpet that goes along with the eye: each blade keeps its place in the garden and turns
// up again on the far side once you have left it behind, so there is as much of it wherever you are. Each carpet lies in the
// hole of the next one, and most of it lies ahead, by `lead`.
const RINGS = [{ size: 250, lead: 90, count: 30000, blades: 1, wide: 1, tall: 1, rows: 3 }, { size: 760, lead: 240, count: 21000, blades: 3, wide: 2.3, tall: 1.06, rows: 2 }, { size: 2300, lead: 800, count: 17000, blades: 3, wide: 6.0, tall: 1.2, rows: 1 }];

function blades({ count, blades: n, rows, size }, seed) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], index = [], r = rng(seed), own = new Float32Array(count * 4);
  // position: across -1 to 1, up 0 to 1, and which blade of the tuft it is.
  for (let b = 0; b < n; b++) { const base = pos.length / 3; for (let j = 0; j < rows; j++) pos.push(-1, j / rows, b, 1, j / rows, b); pos.push(0, 1, b); for (let j = 0; j < rows - 1; j++) { const a = base + j * 2; index.push(a, a + 1, a + 3, a, a + 3, a + 2); } const a = base + (rows - 1) * 2; index.push(a, a + 1, a + 2); }
  for (let i = 0; i < count; i++) own.set([r() * size, r() * size, r(), r()], i * 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.setAttribute('iOwn', new THREE.InstancedBufferAttribute(own, 4)); g.instanceCount = g.userData.all = count;
  return g;
}

// Whatever grows here leans away from the way between the eye and the racer it follows, so that no flower ever fills the
// picture. Gives how far the plant moves over and how high up it has done so. `room` is kept free round the racer, and more
// close to the eye.
const ASIDE = /* glsl */ `
uniform vec3 uYou, uTail;
vec3 aside(vec3 foot, float tall, float room) {
  vec3 way = uYou - uTail; float l = dot(way, way), t = l > 0.01 ? clamp(dot(foot + vec3(0.0, tall * 0.5, 0.0) - uTail, way) / l, -0.3, 1.25) : 0.0; vec3 at = uTail + way * t; vec2 off = foot.xz - at.xz; float far = length(off), over = max(0.0, at.y - foot.y - tall); room *= 1.0 + 0.65 * smoothstep(0.7, 0.0, t);
  return vec3(off / max(far, 0.01) * max(0.0, room - length(vec2(far, over))), clamp(at.y - foot.y, 5.0, max(5.0, tall)));
}`;

const GRASS = {
  vertex: /* glsl */ `
    attribute vec4 iOwn; uniform vec4 uRing; uniform vec3 uHub, uHole; uniform vec2 uKeep; uniform sampler2D tLie, tLand, tDetail; uniform vec4 uYard; uniform float uTime; varying vec3 vP, vN; varying vec4 vHow; varying vec3 vTone; ${ASIDE}
    float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
    void main() {
      float size = uRing.x; vec2 xz = iOwn.xy + size * floor((uHub.xz - iOwn.xy) / size + 0.5), at = (xz - uYard.xy) * uYard.zw, off = abs(xz - uHub.xz) / size * 2.0, in_ = abs(xz - uHole.xy); vec4 how = texture2D(tLie, at), light = texture2D(tLand, at); float out_ = step(0.0, min(min(at.x, at.y), 1.0 - max(at.x, at.y)));
      if (out_ < 0.5) { how = vec4(${LAWN.toFixed(1)}, -500.0, 200.0, step(at.y, 1.0) * 0.8); light = vec4(0.9, 0.9, 0.0, 0.0); }
      float wild = how.a, tuft = texture2D(tDetail, xz * 0.0036).r, seed = iOwn.z, b = position.z, k = h1(iOwn.w * 91.7 + b * 7.3);
      // A mown trail, knee high at its edges, and tall grass beside it. None grows in the water or where feet have worn it away.
      float high = mix(4.2 + 3.6 * k, (15.0 + 25.0 * k) * (0.55 + 0.9 * tuft), wild) * uRing.w, stand = mix(0.55 * smoothstep(5.0, 26.0, how.b), 1.0, wild) * smoothstep(-6.0, -20.0, how.g) * smoothstep(-70.0, -130.0, at.y > 1.0 ? 1.0 : -200.0);
      float edge = smoothstep(1.0, 0.82, max(off.x, off.y)) * smoothstep(uHole.z * 0.80, uHole.z * 0.96, max(in_.x, in_.y) + 0.001); high *= edge * step(seed, stand * uKeep.x);
      float yaw = h1(iOwn.w * 33.1 + b * 3.7) * 6.2831853, c = cos(yaw), s = sin(yaw), t = position.y, lean = (0.25 + 0.75 * h1(k * 51.0)) * 0.55; vec2 foot = xz + vec2(h1(k * 13.0) - 0.5, h1(k * 29.0) - 0.5) * (b > 0.0 ? 7.0 : 0.0) * uRing.z * 0.5;
      vec3 go = vec3(c, 0.0, s); float bend = lean * t * t; vP = vec3(foot.x, how.r - 0.5, foot.y) + (go * bend + vec3(0.0, t - bend * 0.35 * t, 0.0)) * high;
      float gust = texture2D(tDetail, xz * 0.0013 + uTime * vec2(0.030, 0.013)).r - 0.40; vP += vec3(1.0, -0.15, 0.45) * (gust * 1.1 + 0.07 * sin(uTime * 3.1 + seed * 50.0)) * t * t * high * 0.42;
      vec3 give = aside(vec3(foot.x, how.r, foot.y), high, 12.0); vP.xz += give.xy * min(1.0, t * high / give.z) * t; vP.y -= length(give.xy) * t * 0.30;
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

// What a face wears: nothing, the veins of a petal, those of a leaf, a head of many small florets, or the ribs of a lily pad.
const PETAL = 1, LEAFY = 2, HEAD = 3, PAD = 4;
const wave = (t) => Math.sin(Math.PI * t);
// Shapes for plants. A corner has a colour, how thin it is, where on its petal it lies, across from -1 to 1 and along from
// 0 to 1, and what it wears. `lean` ones are for far away.
class Plant {
  static lean = false;
  constructor() { Object.assign(this, { pos: [], nor: [], col: [], how: [], index: [] }); }
  // `heart` is the colour at the foot of a petal, and `tone` makes single corners lighter or darker.
  grid(rows, tint, { thin = 0, tip = tint, heart = null, wears = 0, tone = null } = {}) {
    const base = this.pos.length / 3, h = rows.length - 1, w = rows[0].length - 1, q = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), of = (p, o) => o.set(p[0], p[1], p[2]);
    rows.forEach((row, j) => row.forEach((p, i) => { of(row[Math.min(w, i + 1)], a).sub(of(row[Math.max(0, i - 1)], q)); of(rows[Math.min(h, j + 1)][i], b).sub(of(rows[Math.max(0, j - 1)][i], q)); const n = a.cross(b); if (n.lengthSq() < 1e-12) n.set(0, 1, 0); n.normalize(); this.pos.push(...p); this.nor.push(n.x, n.y, n.z); const t = h ? j / h : 0, k = heart ? smoothstep(0.42, 0.0, t) : 0, m = tone?.(i, j) ?? 1; this.col.push(...tint.map((c, e) => { const v = c + (tip[e] - c) * t; return (heart ? v + (heart[e] - v) * k : v) * m; })); this.how.push(thin, w ? (i / w) * 2 - 1 : 0, t, wears); }));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = base + j * (w + 1) + i; this.index.push(c, c + 1, c + w + 2, c, c + w + 2, c + w + 1); }
    return this;
  }
  stem(points, r, tint, sides = 5) { if (Plant.lean) { sides = 3; points = points.length > 3 ? [points[0], points[points.length >> 1], points.at(-1)] : points; } return this.grid(points.map((p, j) => Array.from({ length: sides + 1 }, (_, i) => { const a = (-i / sides) * 6.2832, k = r * (1 - 0.35 * (j / (points.length - 1))); return [p[0] + Math.cos(a) * k, p[1], p[2] + Math.sin(a) * k]; })), tint, { thin: 0.15 }); }
  round(x, y, z, r, tint, { sides = 8, rows = 5, squash = 1, tip = tint, thin = 0, wears = 0 } = {}) { if (Plant.lean) { sides = Math.max(4, sides >> 1); rows = Math.max(2, rows >> 1); } return this.grid(Array.from({ length: rows + 1 }, (_, j) => { const u = -Math.PI / 2 + (Math.PI * j) / rows; return Array.from({ length: sides + 1 }, (_, i) => { const a = (-i / sides) * 6.2832; return [x + Math.cos(a) * Math.cos(u) * r, y + Math.sin(u) * r * squash, z + Math.sin(a) * Math.cos(u) * r]; }); }), tint, { tip, thin, wears }); }
  // Something turned round its stem: `profile` lists how wide it is and how high, from the bottom up.
  turned(x, z, profile, tint, { sides = 7, ...more } = {}) { return this.grid(profile.map(([r, y]) => Array.from({ length: sides + 1 }, (_, i) => { const a = (-i / sides) * 6.2832; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; })), tint, more); }
  // Petals round a middle: `long` and `wide`, lifted by `rise` at their tips. `broad` ones stay wide to a round rim, and
  // `ripple` crumples that rim like thin paper.
  petals(x, y, z, n, long, wide, rise, tint, { tip = tint, from = 0, turn = 0, cup = 0.15, rows = 3, broad = 0, ripple = 0, heart = null, thin = 0.75, across = 1 } = {}) {
    let half = broad ? 2 : across; if (Plant.lean) { half = broad ? 1 : 0; rows = broad ? 3 : 2; if (n > 9) { wide *= n / 8; n = 8; } }
    const over = half ? Array.from({ length: half * 2 + 1 }, (_, i) => i / half - 1) : [-1, 1];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.2832 + turn, c = Math.cos(a), s = Math.sin(a);
      this.grid(Array.from({ length: rows + 1 }, (_, j) => {
        const t = j / rows, slim = wave(Math.min(0.97, 0.14 + 0.80 * t)) ** 0.7, full = 0.26 + 0.74 * Math.sin(Math.min(1, t * 1.35) * 1.5708), w = wide * (slim + (full - slim) * broad), d = from + long * t;
        return over.map((o) => { const e = d - long * 0.24 * broad * t * t * o * o, up = y + rise * t * t + Math.abs(o) ** 1.5 * cup * w + ripple * t * t * Math.sin(o * 5.1 + k * 2.3 + t * 2); return [x + c * e - s * o * w, up, z + s * e + c * o * w]; });
      }), tint, { tip, heart, thin, wears: PETAL });
    }
    return this;
  }
  blade(x, z, yaw, long, wide, droop, tint, { tip = tint, y = 0, rows = 4 } = {}) { const over = Plant.lean ? [-1, 1] : [-1, 0, 1]; if (Plant.lean) rows = 2; const c = Math.cos(yaw), s = Math.sin(yaw); return this.grid(Array.from({ length: rows + 1 }, (_, j) => { const t = j / rows, w = wide * wave(Math.min(0.98, 0.10 + 0.88 * t)) ** 0.8, d = long * 0.62 * t * (0.35 + 0.65 * t), h = long * (t - droop * t * t); return over.map((o) => [x + c * d - s * o * w, y + h + Math.abs(o) * w * 0.25, z + s * d + c * o * w]); }), tint, { tip, thin: 0.6, wears: LEAFY }); }
  // Takes over another plant, tilted about the z axis and moved.
  take(other, tilt, [x, y, z]) {
    const base = this.pos.length / 3, c = Math.cos(tilt), s = Math.sin(tilt), { pos, nor } = other;
    for (let i = 0; i < pos.length; i += 3) { this.pos.push(pos[i] * c - pos[i + 1] * s + x, pos[i] * s + pos[i + 1] * c + y, pos[i + 2] + z); this.nor.push(nor[i] * c - nor[i + 1] * s, nor[i] * s + nor[i + 1] * c, nor[i + 2]); }
    for (const v of other.col) this.col.push(v); for (const v of other.how) this.how.push(v); for (const k of other.index) this.index.push(k + base);
    return this;
  }
  done() { const g = new THREE.InstancedBufferGeometry(); for (const [name, list, size] of [['position', this.pos, 3], ['normal', this.nor, 3], ['aCol', this.col, 3], ['aHow', this.how, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size)); g.setIndex(this.index); return g; }
}
const STEM = [0.10, 0.19, 0.045], GREEN = [0.09, 0.19, 0.035], bent = (h, x = 0) => [[0, -1, 0], [x * 0.2, h * 0.4, 0], [x * 0.6, h * 0.75, 0], [x, h, 0]];
// Every plant is drawn at the size it has at `scale` 1, standing on y = 0.
const PLANTS = {
  daisy: () => new Plant().stem(bent(19, 2), 0.30, STEM).petals(2, 19, 0, 19, 3.5, 0.46, 0.55, [0.84, 0.83, 0.78], { from: 0.9, tip: [0.92, 0.90, 0.88], across: 0, thin: 0.6 }).round(2, 19.1, 0, 1.55, [0.80, 0.46, 0.02], { squash: 0.55, sides: 10, rows: 4, tip: [0.92, 0.68, 0.06], wears: HEAD }).blade(0, 0, 0.5, 7, 0.9, 0.5, GREEN).blade(0, 0, 3.4, 6, 0.9, 0.5, GREEN),
  // Two petals inside two others, crumpled like silk that has only just been unpacked, with a black heart.
  poppy: () => { const p = new Plant().stem(bent(36, -4), 0.40, STEM), look = { tip: [0.86, 0.075, 0.025], heart: [0.030, 0.006, 0.012], broad: 1, rows: 5, thin: 0.95 }; p.petals(-4, 35.6, 0, 2, 6.3, 6.4, 2.9, [0.62, 0.030, 0.014], { ...look, cup: 0.30, ripple: 0.55 }).petals(-4, 36.0, 0, 2, 5.7, 6.0, 3.9, [0.58, 0.024, 0.012], { ...look, turn: 1.5708, cup: 0.36, ripple: 0.45 }); if (!Plant.lean) p.petals(-4, 36.3, 0, 11, 1.9, 0.16, 1.9, [0.03, 0.02, 0.03], { from: 0.6, across: 0, rows: 2, thin: 0 }); return p.round(-4, 37.3, 0, 1.15, [0.13, 0.18, 0.08], { sides: 8, rows: 4, squash: 1.2 }).blade(0, 0, 1.2, 14, 1.6, 0.55, GREEN).blade(0, 0, 4.0, 12, 1.4, 0.55, GREEN); },
  buttercup: () => new Plant().stem(bent(24, 3), 0.24, STEM).petals(3, 24, 0, 5, 2.4, 1.55, 1.5, [0.84, 0.50, 0.005], { tip: [0.96, 0.74, 0.02], broad: 0.9, rows: 3, cup: 0.35 }).round(3, 24.5, 0, 0.55, [0.62, 0.50, 0.03], { sides: 6, rows: 3, wears: HEAD }).stem([[1.2, 13, 0], [-2, 17, 1.5], [-3.4, 21, 2.4]], 0.18, STEM, 4).petals(-3.4, 21, 2.4, 5, 2.0, 1.3, 1.3, [0.84, 0.50, 0.005], { tip: [0.96, 0.74, 0.02], broad: 0.9, rows: 3, cup: 0.35 }).blade(0, 0, 2.2, 9, 1.4, 0.6, GREEN),
  // Outer florets like small trumpets round a tuft of violet, on a scaly bud.
  cornflower: () => new Plant().stem(bent(33, 2), 0.30, STEM).petals(2, 33.4, 0, 9, 3.9, 1.25, 1.7, [0.050, 0.085, 0.58], { tip: [0.15, 0.27, 0.95], from: 0.5, broad: 0.8, ripple: 0.5, rows: 3, cup: 0.5 }).petals(2, 34.0, 0, 9, 1.7, 0.30, 1.9, [0.24, 0.04, 0.40], { tip: [0.42, 0.12, 0.62], turn: 0.3, across: 0, rows: 2 }).round(2, 32.0, 0, 1.35, [0.10, 0.13, 0.045], { sides: 8, rows: 5, squash: 1.2, wears: HEAD }).blade(0, 0, 0.2, 16, 0.6, 0.4, GREEN).blade(0, 0, 2.7, 14, 0.6, 0.4, GREEN),
  // A ball of narrow florets, the lower ones already hanging.
  clover: () => { const p = new Plant().stem(bent(11, 1), 0.24, STEM).round(1, 12.2, 0, 1.25, [0.44, 0.13, 0.26], { sides: 8, rows: 4, tip: [0.70, 0.46, 0.56], wears: HEAD }); if (!Plant.lean) for (const [y, from, n, long, rise, turn] of [[11.7, 0.5, 9, 1.4, -0.5, 0], [12.2, 0.5, 10, 1.6, 0.5, 0.3], [12.7, 0.3, 9, 1.4, 1.1, 0.1], [13.1, 0.1, 6, 1.0, 1.3, 0.5]]) p.petals(1, y, 0, n, long, 0.30, rise, [0.62, 0.22, 0.38], { from, turn, tip: [0.88, 0.70, 0.78], across: 0, rows: 2 }); return p.petals(0, 5, 0, 3, 3.0, 1.9, 0.4, GREEN, { turn: 0.4, broad: 0.7 }).petals(-3, 4, 2, 3, 2.7, 1.7, 0.4, GREEN, { turn: 1.4, broad: 0.7 }); },
  // A clock of a hundred small parachutes.
  dandelion: () => { const p = new Plant(), many = Plant.lean ? 26 : 72, big = Plant.lean ? 1.7 : 1; p.stem(bent(30, 2), 0.42, [0.30, 0.26, 0.13]).round(2, 30.4, 0, 0.8, [0.34, 0.28, 0.16], { sides: 6, rows: 4, wears: HEAD }); for (let i = 0; i < many; i++) { const u = 1 - (2 * (i + 0.5)) / many, a = i * 2.39996, s = Math.sqrt(1 - u * u), d = [Math.cos(a) * s, u, Math.sin(a) * s], at = (r) => [2 + d[0] * r, 30.4 + d[1] * r, d[2] * r], x = [-d[2], 0, d[0]], w = 0.9 * big, e = at(4.4), f = at(3.5); p.grid([[at(0.8), at(0.8)], [f, f.map((c, k) => c + x[k] * 0.05)]], [0.7, 0.66, 0.55], { thin: 0.9 }); p.grid([[[e[0] - x[0] * w, e[1] - w * 0.4, e[2] - x[2] * w], [e[0] + x[0] * w, e[1] + w * 0.4, e[2] + x[2] * w]], [f, f]], [0.92, 0.90, 0.84], { thin: 1, wears: PETAL }); } return p.blade(0, 0, 1, 13, 1.7, 0.7, GREEN).blade(0, 0, 3.6, 12, 1.7, 0.7, GREEN); },
  // Grass gone to seed, high over everything else.
  plume: () => { const p = new Plant().stem([[0, -1, 0], [0.8, 22, 0], [2.6, 44, 0], [7, 60, 0]], 0.26, [0.30, 0.29, 0.10], 4), n = Plant.lean ? 9 : 22; for (let i = 0; i < n; i++) { const t = i / (n - 1), x = 2.8 + 5.2 * t ** 1.4, y = 42 + 20 * t, a = i * 2.4; p.blade(x, 0, a, 5.6 * (1 - 0.55 * t), Plant.lean ? 0.6 : 0.34, 0.55, [0.44, 0.35, 0.15], { y, rows: 2, tip: [0.66, 0.54, 0.28] }); } return p; },
  fern: () => { const p = new Plant(); for (let f = 0; f < 7; f++) { const yaw = (f / 7) * 6.28 + 0.3, c = Math.cos(yaw), s = Math.sin(yaw), L = 34 + (f % 3) * 6; for (let i = 1, n = Plant.lean ? 7 : 13; i < n; i++) { const t = i / n, d = L * 0.85 * t, y = L * (0.9 * t - 0.75 * t * t), w = 9.5 * wave(Math.min(0.97, 0.18 + 0.8 * t)); for (const o of [-1, 1]) p.grid([[[c * d, y, s * d], [c * (d + 2.0), y + 0.2, s * (d + 2.0)]], [[c * (d + 2.4) - s * o * w, y - 1.6, s * (d + 2.4) + c * o * w], [c * (d + 2.9) - s * o * w, y - 1.6, s * (d + 2.9) + c * o * w]]].map((row) => (o > 0 ? row : [row[1], row[0]])), [0.055, 0.125, 0.022], { tip: [0.115, 0.205, 0.040], thin: 0.7, wears: LEAFY }); } } return p; },
  reed: () => { const p = new Plant(); for (let i = 0; i < 6; i++) p.blade(Math.cos(i * 2.4) * 2.4, Math.sin(i * 2.4) * 2.4, i * 1.9, 62 + (i % 3) * 16, 0.95, 0.16, [0.075, 0.150, 0.035], { tip: [0.24, 0.28, 0.085], rows: 5 }); p.stem([[1, 0, 1], [1.4, 40, 1], [2, 84, 1.4]], 0.5, [0.24, 0.24, 0.09]); return p.turned(1.95, 1.3, [[0.3, 66.6], [1.35, 67.6], [1.55, 71], [1.55, 80], [1.3, 83], [0.3, 84]], [0.105, 0.050, 0.020], { sides: Plant.lean ? 4 : 9, wears: HEAD, tip: [0.150, 0.075, 0.030] }); },
  // Bells hang all to one side of a tall stem, big ones below and buds on top, each with a freckled lip.
  foxglove: () => {
    const p = new Plant().stem(bent(86, 4), 0.75, STEM), n = Plant.lean ? 15 : 24, sides = Plant.lean ? 4 : 8, cuts = Plant.lean ? [0, 0.35, 1] : [0, 0.20, 0.78, 1];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), y = 32 + 53 * t, a = 0.6 + ((i % 3) - 1) * 1.05 + 0.35 * Math.sin(i * 3.7), c = Math.cos(a), s = Math.sin(a), r = 2.7 * (1 - 0.80 * t ** 1.3), long = r * 2.5, x0 = 4 * (y / 86) ** 2;
      p.grid(cuts.map((u) => Array.from({ length: sides + 1 }, (_, q) => { const b = (-q / sides) * 6.2832, low = Math.max(0, -Math.sin(b)), w = r * (0.30 + 0.62 * Math.min(1, u * 1.6) ** 0.7) * (u === 1 ? 1.30 : 1), d = 0.7 + u * long * 0.80 + (u === 1 ? low * r * 0.45 : 0); return [x0 + c * d - s * Math.cos(b) * w, y - u * long * 0.72 + Math.sin(b) * w * 0.92 + 0.7, s * d + c * Math.cos(b) * w]; })), [0.46, 0.085, 0.36], { tip: [0.80, 0.42, 0.70], thin: 0.85, wears: PETAL });
      if (!Plant.lean && i < 14) p.petals(x0 + c * 0.6, y + 0.4, s * 0.6, 3, 1.5 * (1 - 0.6 * t), 0.5, -0.3, GREEN, { turn: a, across: 0, rows: 2 });
    }
    for (let i = 0; i < 9; i++) p.blade(0, 0, i * 0.72, 26 - i * 0.8, 4.2, 0.74, GREEN, { y: i * 0.9, tip: [0.13, 0.25, 0.05] });
    return p;
  },
  sunflower: () => {
    const p = new Plant().stem([[0, -2, 0], [0, 60, 0], [2, 120, 0], [7, 146, 0], [13, 149, 0]], 1.9, STEM, 7), head = new Plant();
    head.petals(0, 0, 0, 21, 11.5, 2.2, 1.2, [0.88, 0.42, 0.006], { tip: [0.97, 0.66, 0.02], heart: [0.52, 0.17, 0.005], from: 8.4, cup: 0.25 }).petals(0, 0.4, 0, 21, 10.2, 2.0, 3.4, [0.86, 0.38, 0.006], { tip: [0.95, 0.60, 0.015], heart: [0.48, 0.14, 0.005], from: 8.4, turn: 0.15, cup: 0.25 });
    head.round(0, 0, 0, 9.4, [0.050, 0.026, 0.012], { sides: 20, rows: 8, squash: 0.3, tip: [0.24, 0.125, 0.035], wears: HEAD }).petals(0, -1.4, 0, 14, 11, 2.0, 0.6, GREEN, { from: 2, across: 0, rows: 2 });
    p.take(head, -1.15, [14, 149, 0]); for (let i = 0; i < 7; i++) p.blade(0.4, 0, i * 2.4, 30, 9.5, 0.75, GREEN, { y: 24 + i * 15, tip: [0.13, 0.26, 0.05], rows: 5 });
    return p;
  },
  // Spikes of small flowers in whorls, dark where one whorl ends and the next begins.
  lavender: () => {
    const p = new Plant(), n = Plant.lean ? 9 : 14, rows = Plant.lean ? 5 : 10;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, o = 1.05 * Math.sqrt((i * 17) / n), h = 31 - o * 1.7 + 3 * Math.sin(i * 5.3), x = Math.cos(a) * o * 2.8, z = Math.sin(a) * o * 2.8, tall = 9.5 + 2.5 * Math.sin(i * 3.1), fat = Plant.lean ? 1.15 : 1;
      p.stem([[x * 0.3, 0, z * 0.3], [x * 0.7, h * 0.6, z * 0.7], [x, h + 0.5, z]], 0.17, [0.20, 0.25, 0.15], 3);
      p.turned(x, z, Array.from({ length: rows }, (_, j) => { const t = j / (rows - 1); return [fat * (0.22 + 0.86 * wave(Math.min(1, 0.16 + 0.84 * t)) ** 0.7) * (Plant.lean ? 1 : j % 3 === 0 ? 0.66 : j % 3 === 1 ? 1.12 : 1), h + tall * t]; }), [0.20, 0.125, 0.43], { sides: Plant.lean ? 4 : 6, tip: [0.47, 0.34, 0.80], thin: 0.45, wears: HEAD, tone: Plant.lean ? null : (_, j) => (j % 3 === 0 ? 0.42 : 1.08) });
      if (i % 3 === 0) p.blade(x * 0.2, z * 0.2, a, 17, 0.5, 0.25, [0.20, 0.26, 0.16], { rows: 2, tip: [0.30, 0.36, 0.24] });
    }
    return p;
  },
  pad: () => { const n = Plant.lean ? 14 : 26; return new Plant().grid([0.02, 0.35, 0.70, 0.93, 1].map((r) => Array.from({ length: n + 1 }, (_, i) => { const a = -(0.22 + (i / n) * 5.84); return [Math.cos(a) * r, 0.05 + (r > 0.97 ? 0.07 : 0) + 0.02 * Math.sin(a * 5) * r, Math.sin(a) * r]; })), [0.12, 0.215, 0.045], { tip: [0.085, 0.165, 0.032], thin: 0.25, wears: PAD }); },
  lily: () => new Plant().petals(0, 0.10, 0, 9, 0.72, 0.20, 0.26, [0.88, 0.62, 0.70], { tip: [0.94, 0.88, 0.88], cup: 0.4 }).petals(0, 0.14, 0, 8, 0.56, 0.17, 0.40, [0.90, 0.70, 0.76], { tip: [0.95, 0.91, 0.90], turn: 0.35, cup: 0.4 }).petals(0, 0.18, 0, 6, 0.36, 0.12, 0.42, [0.92, 0.80, 0.80], { turn: 0.1, cup: 0.4 }).round(0, 0.24, 0, 0.13, [0.88, 0.58, 0.05], { sides: 8, rows: 4, wears: HEAD }),
};

const BLOOM = {
  vertex: /* glsl */ `
    attribute vec3 aCol; attribute vec4 aHow, iAt, iOwn; uniform float uTime, uNear; uniform sampler2D tDetail, tLand; uniform vec4 uYard; varying vec3 vP, vN, vCol; varying vec4 vHow, vSpan; ${ASIDE}
    void main() {
      float c = cos(iOwn.x), s = sin(iOwn.x), k = iAt.w, up = position.y * k; vec3 p = vec3(c * position.x - s * position.z, position.y, s * position.x + c * position.z) * k; vP = iAt.xyz + p; vN = vec3(c * normal.x - s * normal.z, normal.y, s * normal.x + c * normal.z);
      float t = max(0.0, up) * 0.018, gust = texture2D(tDetail, iAt.xz * 0.0013 + uTime * vec2(0.030, 0.013)).r - 0.40; vP += (vec3(1.0, 0.0, 0.45) * (gust * 7.0 + 0.8 * sin(uTime * 2.3 + iOwn.x * 9.0)) * t * t + vec3(0.0, sin(uTime * 1.1 + iOwn.x * 5.0) * 0.25, 0.0) * iOwn.z) * (1.0 - iOwn.z * 0.9);
      if (iOwn.z < 0.5) { vec3 give = aside(iAt.xyz, iOwn.w, 16.0); float bow = clamp(up / give.z, 0.0, 1.0); vP.xz += give.xy * bow * bow * (3.0 - 2.0 * bow); vP.y -= length(give.xy) * bow * 0.22; }
      vec4 light = texture2D(tLand, (iAt.xz - uYard.xy) * uYard.zw); vCol = aCol * (0.82 + 0.36 * iOwn.y); vHow = vec4(aHow.x, mix(light.r, 1.0, 0.25 * smoothstep(10.0, 60.0, up)), light.g, clamp(up / 14.0, 0.0, 1.0)); vSpan = vec4(aHow.yzw, iOwn.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
      // Up close the full shape stands here instead.
      if (distance(iAt.xyz, cameraPosition) <= uNear) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragment: /* glsl */ `
    varying vec3 vP, vN, vCol; varying vec4 vHow, vSpan;
    void main() {
      vec3 v = normalize(vP - cameraPosition), n = normalize(vN), col = vCol; if (dot(n, v) > 0.0) n = -n; float sun = vHow.y * mix(0.45, 1.0, vHow.w), open = vHow.z * mix(0.4, 1.0, vHow.w), thin = vHow.x;
      #ifndef LIGHT
        int wears = int(vSpan.z + 0.5); float x = vSpan.x, y = vSpan.y, own = vSpan.w * 7.0, near = smoothstep(260.0, 60.0, distance(vP, cameraPosition));
        if (near > 0.0) {
          float m = 1.0, vein = 0.0;
          if (wears == ${PETAL}) { float fine = texture2D(tDetail, vec2(y * 0.10 + own, x * 0.21 + own * 0.3)).a, fold = texture2D(tDetail, vec2(y * 0.05 + own, x * 0.055)).r; vein = smoothstep(0.52, 0.30, fine); m = (0.62 + 0.52 * fine + 0.26 * fold) * mix(0.84, 1.05, smoothstep(0.0, 0.6, y)); n = normalize(n + (fine - 0.5) * 0.35 * normalize(cross(n, vec3(0.31, 0.83, 0.46)))); }
          else if (wears == ${LEAFY}) { float rib = smoothstep(0.10, 0.02, abs(x)), side = smoothstep(0.36, 0.48, abs(fract(y * 8.0 - abs(x) * 1.1) - 0.5)), blot = texture2D(tDetail, vec2(x * 0.16, y * 0.5) + own).r; vein = max(rib, side * 0.7); m = 0.72 + 0.55 * blot + 0.55 * rib - 0.20 * side; }
          else if (wears == ${HEAD}) { vec2 g = vec2(x * 7.0, y * 13.0); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 f = fract(g) - 0.5; m = (0.42 + 0.98 * smoothstep(0.62, 0.10, length(f * vec2(1.0, 0.9)))) * (0.78 + 0.42 * hash12(floor(g) + own)); }
          else if (wears == ${PAD}) { float rib = smoothstep(0.16, 0.04, abs(fract(x * 11.0) - 0.5) * (0.35 + y)), blot = texture2D(tDetail, vP.xz * 0.045).r; m = 0.72 + 0.50 * blot + 0.42 * rib * (1.0 - 0.6 * y); col = mix(col, vec3(0.20, 0.075, 0.035), smoothstep(0.90, 1.0, y) * 0.6); vein = rib * 0.6; }
          col *= mix(1.0, m, near); thin *= 1.0 - 0.45 * vein * near;
        }
      #endif
      vec3 c = col * (SUN_E * max(dot(n, SUN_DIR), 0.0) * sun + skyLight(n, open)) / PI + col * mix(vec3(1.0), vec3(1.25, 1.15, 0.85), 0.6) * through(v, n, sun) * thin * 1.1 / PI;
      #ifndef LIGHT
        vec3 h = normalize(SUN_DIR - v); float facing = 1.0 - abs(dot(n, v)); c += SUN_E * sun * 0.012 * pow(max(dot(n, h), 0.0), 30.0) + skyLight(reflect(v, n), open) * 0.012 * facing * facing;
      #endif
      gl_FragColor = vec4(air(c, vP), 1.0);
    }`,
};

// Where everything grows. `at` is [x, y, z, size, turn, shade, floats, how high it stands].
function beds() {
  const r = rng(2024), out = Object.fromEntries(Object.keys(PLANTS).map((k) => [k, []])), p = new THREE.Vector3(), free = (x, y, z, keep) => clearance(p.set(x, y, z), keep + 1) > keep;
  const put = (kind, x, z, scale, { keep = 16, tall = 30, water = false } = {}) => { const y = landAt(x, z), deep = depthAt(x, z); if ((!water && deep > -8) || !free(x, y + tall * scale, z, keep) || z > YARD.max[1] - 12 || logFar(x, z) < LOG.r + 8 || [...STOOLS, ...RING].some(([a, b, , w]) => Math.hypot(x - a, z - b) < w + 6)) return; out[kind].push([x, y - 0.5, z, scale, r() * 6.28, r(), 0, tall * scale]); };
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

// Plants of one kind in one stretch of the garden are one draw, in their lean shape. Those close to the eye are picked out
// one by one and drawn in full instead: `NEAR` is how far that goes, and `FAR` how far any of them are drawn.
const CLUMP = 420;
const FAR = { daisy: 520, clover: 380, buttercup: 520, cornflower: 620, poppy: 900, dandelion: 800, plume: 900, fern: 900, reed: 1500, foxglove: 1200, sunflower: 2400, lavender: 900, pad: 1300, lily: 1000 };
const NEAR = { daisy: 100, clover: 90, buttercup: 110, cornflower: 120, poppy: 160, dandelion: 150, plume: 110, fern: 130, reed: 200, foxglove: 150, sunflower: 260, lavender: 125, pad: 220, lily: 220 }, MOST = 140;
const shapeOf = (kind, lean) => { Plant.lean = lean; const g = PLANTS[kind]().done(); Plant.lean = false; return g; };
const listed = (lot) => { const at = new Float32Array(lot.length * 4), own = new Float32Array(lot.length * 4); lot.forEach(([x, y, z, s, turn, shade, floats, tall = 0], i) => { at.set([x, y, z, s], i * 4); own.set([turn, shade, floats, tall], i * 4); }); return { at, own }; };
const plots = () => made('garden plots', () => Object.entries(beds()).filter(([, spots]) => spots.length).map(([kind, spots]) => {
  const lean = shapeOf(kind, true), lots = new Map(), p = new THREE.Vector3();
  for (const q of spots) { const key = `${Math.floor(q[0] / CLUMP)},${Math.floor(q[2] / CLUMP)}`; if (!lots.has(key)) lots.set(key, []); lots.get(key).push(q); }
  const clumps = [...lots.values()].map((lot) => {
    const g = new THREE.InstancedBufferGeometry(), { at, own } = listed(lot), box = new THREE.Box3(); for (const [name, a] of Object.entries(lean.attributes)) g.setAttribute(name, a);
    for (const [x, y, z] of lot) box.expandByPoint(p.set(x, y + 40, z));
    g.setIndex(lean.index); g.setAttribute('iAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('iOwn', new THREE.InstancedBufferAttribute(own, 4)); g.instanceCount = lot.length; g.boundingSphere = box.expandByScalar(90).getBoundingSphere(new THREE.Sphere()); return g;
  });
  return { kind, clumps, full: shapeOf(kind, false), ...listed(spots) };
}));

export class Meadow {
  constructor() {
    this.root = new THREE.Group(); const way = this.way = { uYou: { value: new THREE.Vector3(0, -999, 0) }, uTail: { value: new THREE.Vector3(0, -999, 0) } }; this.hubs = RINGS.map(() => new THREE.Vector3()); this.holes = RINGS.map(() => new THREE.Vector3(0, 0, -1));
    const add = (geometry, material) => { const mesh = new THREE.Mesh(geometry, material); mesh.matrixAutoUpdate = false; this.root.add(mesh); return mesh; };
    this.rings = RINGS.map((ring, i) => Object.assign(add(made(`garden grass ${i}`, () => blades(ring, 60 + i)), lit({ ...GRASS, uniforms: { uRing: { value: new THREE.Vector4(ring.size, 0, ring.wide, ring.tall) }, uHub: { value: this.hubs[i] }, uHole: { value: this.holes[i] }, ...way, uKeep: { value: new THREE.Vector2(1, 0) } }, side: THREE.DoubleSide })), { frustumCulled: false }));
    const bloom = (near) => lit({ ...BLOOM, uniforms: { ...way, uNear: { value: near } }, side: THREE.DoubleSide });
    this.beds = plots().map(({ kind, clumps, full, at, own }) => {
      const far = bloom(0), g = new THREE.InstancedBufferGeometry(); for (const [name, a] of Object.entries(full.attributes)) g.setAttribute(name, a);
      g.setIndex(full.index); const picked = ['iAt', 'iOwn'].map((name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; }); g.instanceCount = 0;
      return { kind, at, own, picked, far, clumps: clumps.map((c) => add(c, far)), close: Object.assign(add(g, bloom(-1)), { frustumCulled: false, visible: false }) };
    });
  }

  get materials() { return [...this.rings.map((r) => r.material), ...this.beds.flatMap((b) => [b.far, b.close.material])]; }

  setQuality(q) {
    this.fine = !q.light; this.reach = q.light ? 0.45 : q.lod < Infinity ? 0.75 : 1; const grass = q.light ? (q.flat ? 0.10 : 0.20) : Math.min(1.35, 0.3 + 0.7 * q.grass);
    this.rings.forEach((mesh, i) => { mesh.geometry.instanceCount = Math.min(mesh.geometry.userData.all, Math.round(mesh.geometry.userData.all * grass)); mesh.material.uniforms.uRing.value.z = RINGS[i].wide * Math.min(2.3, grass ** -0.5); });
    for (const m of this.materials) if (Boolean(m.defines.LIGHT) !== Boolean(q.light)) { if (q.light) m.defines.LIGHT = 1; else delete m.defines.LIGHT; m.needsUpdate = true; }
  }

  update(camera, you) {
    // Nobody is followed when the eye is somewhere else, as in the menu.
    const { hubs, holes } = this, eye = camera.position; this.way.uYou.value.copy(you); this.way.uTail.value.copy(eye.distanceTo(you) < 48 ? eye : you); camera.getWorldDirection(_way);
    hubs.forEach((hub, i) => { hub.copy(_way).setY(0).normalize().multiplyScalar(RINGS[i].lead).add(eye); if (i) holes[i].set(hubs[i - 1].x, hubs[i - 1].z, RINGS[i - 1].size / 2); });
    for (const { kind, at, own, picked: [a, b], far, clumps, close } of this.beds) {
      const near = this.fine ? NEAR[kind] * this.reach : 0; let n = 0, any = false;
      for (const mesh of clumps) { const { center, radius } = mesh.geometry.boundingSphere, off = eye.distanceTo(center) - radius; mesh.visible = off < FAR[kind] * this.reach; any ||= off < near; }
      if (any) for (let i = 0; i < at.length && n < MOST; i += 4) { const x = at[i] - eye.x, y = at[i + 1] - eye.y, z = at[i + 2] - eye.z; if (x * x + y * y + z * z > near * near || x * _way.x + y * _way.y + z * _way.z < -40) continue; for (let k = 0; k < 4; k++) { a.array[n * 4 + k] = at[i + k]; b.array[n * 4 + k] = own[i + k]; } n++; }
      far.uniforms.uNear.value = near; close.visible = n > 0; close.geometry.instanceCount = n; if (n) a.needsUpdate = b.needsUpdate = true;
    }
  }

  dispose() { for (const m of this.rings) m.geometry.dispose(); for (const { clumps, close } of this.beds) { for (const m of clumps) m.geometry.dispose(); close.geometry.dispose(); } for (const m of this.materials) m.dispose(); }
}
const _way = new THREE.Vector3();
export { smoothstep };
