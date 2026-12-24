import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { lit } from './shade.js';

// Bumblebees, dragonflies, butterflies and the winged seeds of the sycamore. Each is one shape that is drawn many times.
// They are about one long and look along -z. What a corner is made of travels with it, and the shaders do the rest.
const TAU = Math.PI * 2, FUR = 0, HORN = 1, POLLEN = 2, MAIL = 3, TAIL = 4, GEM = 5, SCALES = 6, DOWN = 7, KEY = 8, NUT = 9, CLEAR = 10, BLUR = 11;

// aIs: what it is made of, how far a hair stands out, and two numbers that say where on its part a corner lies.
// aHinge: how far along a wing a corner is, which pair the wing is in, and on which side. All 0 for what does not move.
class Shape {
  constructor() { Object.assign(this, { pos: [], nor: [], is: [], hinge: [], index: [] }); }
  put(p, n, is, hinge = [0, 0, 0]) { this.pos.push(...p); this.nor.push(...n); this.is.push(...is); this.hinge.push(...hinge); }
  grid(rows, normal, is, hinge) {
    const base = this.pos.length / 3, h = rows.length - 1, w = rows[0].length - 1;
    rows.forEach((row, j) => row.forEach((p, i) => this.put(p, normal(i, j, p), is(i, j, p), hinge?.(i, j, p))));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = base + j * (w + 1) + i; this.index.push(a, a + 1, a + w + 2, a, a + w + 2, a + w + 1); }
    return this;
  }
  ball([x, y, z], [a, b, c], what, { sides = 12, rows = 8, hair = 0 } = {}) {
    const dir = (i, j) => { const u = (i / sides) * TAU, v = (j / rows) * Math.PI; return [Math.cos(u) * Math.sin(v), Math.sin(u) * Math.sin(v), -Math.cos(v)]; };
    return this.grid(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: sides + 1 }, (_, i) => { const d = dir(i, j); return [x + d[0] * a, y + d[1] * b, z + d[2] * c]; })), (i, j) => { const d = dir(i, j), n = [d[0] / a, d[1] / b, d[2] / c], l = Math.hypot(...n); return n.map((v) => v / l); }, (i, j) => [what, hair, i / sides, j / rows]);
  }
  tube(points, r, what, sides = 5) {
    const ring = points.map((p, j) => { const q = points[Math.min(points.length - 1, j + 1)], o = points[Math.max(0, j - 1)], t = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(), x = new THREE.Vector3(0, 1, 0).cross(t); if (x.lengthSq() < 0.01) x.set(1, 0, 0); x.normalize(); return [x, t.clone().cross(x)]; });
    const out = (i, j) => { const a = (i / sides) * TAU, [x, y] = ring[j]; return x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); };
    return this.grid(points.map((p, j) => Array.from({ length: sides + 1 }, (_, i) => { const d = out(i, j), k = typeof r === 'function' ? r(j / (points.length - 1)) : r; return [p[0] + d.x * k, p[1] + d.y * k, p[2] + d.z * k]; })), (i, j) => out(i, j).toArray(), (i, j) => [what, 0, i / sides, j / (points.length - 1)]);
  }
  // A flat wing in the plane y = 0. `edge` gives its front and back edge at a place from root to tip.
  wing({ from, long, edge, what, pair, side, steps = 8, across = 2 }) {
    return this.grid(Array.from({ length: steps + 1 }, (_, j) => { const u = j / steps, [f, b] = edge(u); return Array.from({ length: across + 1 }, (_, i) => [side * (from[0] + u * long), from[1], from[2] + f + (b - f) * (i / across)]); }), () => [0, 1, 0], (i, j) => [what, 0, j / steps, i / across], (i, j) => [Math.max(0.0001, j / steps), pair, side]);
  }
  done() { return { position: Float32Array.from(this.pos), normal: Float32Array.from(this.nor), aIs: Float32Array.from(this.is), aHinge: Float32Array.from(this.hinge), index: Uint16Array.from(this.index) }; }
}

// ---- the shapes ----

function bee(full) {
  const s = new Shape(), body = [[[0, 0.02, -0.16], [0.20, 0.19, 0.20]], [[0, -0.02, 0.20], [0.225, 0.21, 0.30]], [[0, -0.04, -0.385], [0.12, 0.13, 0.095]]], size = full ? { sides: 16, rows: 11 } : { sides: 9, rows: 6 };
  // Fur is the same body again and again, a little bigger each time, with fewer hairs left.
  for (const hair of full ? [0, 0.2, 0.4, 0.6, 0.8, 1] : [0]) for (const [c, r] of body) s.ball(c, r, FUR, { ...size, hair });
  for (const x of [-1, 1]) {
    s.ball([x * 0.098, -0.02, -0.415], [0.042, 0.088, 0.054], HORN, { sides: 8, rows: 6 });
    if (!full) continue;
    s.tube([[x * 0.035, 0.05, -0.455], [x * 0.085, 0.10, -0.55], [x * 0.16, 0.05, -0.62]], 0.012, HORN, 4);
    for (const [z, out, low, back] of [[-0.24, 0.20, -0.30, -0.06], [-0.12, 0.25, -0.33, 0.03], [0.0, 0.26, -0.36, 0.20]]) s.tube([[x * 0.09, -0.12, z], [x * out, -0.19, z + back * 0.4], [x * (out + 0.02), low, z + back], [x * (out - 0.03), low - 0.06, z + back * 1.5]], (t) => 0.022 - 0.012 * t, HORN, 5);
    // It has been busy.
    s.ball([x * 0.272, -0.30, 0.13], [0.045, 0.058, 0.052], POLLEN, { sides: 8, rows: 5 });
  }
  return s.done();
}
function beeWings() {
  const s = new Shape();
  for (const side of [-1, 1]) {
    s.wing({ from: [0.10, 0.165, -0.17], long: 0.62, what: CLEAR, pair: 0, side, steps: 7, edge: (u) => [-0.025 - 0.05 * Math.sin(u * 3), -0.025 + 0.24 * Math.sin(Math.PI * Math.min(1, 0.08 + 0.92 * u) ** 1.4) ** 0.8] });
    s.wing({ from: [0.10, 0.16, -0.06], long: 0.42, what: CLEAR, pair: 1, side, steps: 6, edge: (u) => [-0.02, -0.02 + 0.17 * Math.sin(Math.PI * Math.min(1, 0.08 + 0.92 * u) ** 1.3) ** 0.8] });
    // What the eye sees of wings that fast: a fan of air.
    const n = 12, root = [side * 0.10, 0.17, -0.13];
    s.grid(Array.from({ length: 4 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => { const a = (-0.42 + (i / n) * 0.84) * Math.PI, r = 0.08 + (j / 3) * 0.56; return [root[0] + side * Math.cos(a) * r, root[1] + 0.10 * (j / 3), root[2] + Math.sin(a) * r]; })), () => [0, 1, 0], (i, j) => [BLUR, 0, j / 3, i / n]);
  }
  return s.done();
}

function dragonfly(full) {
  const s = new Shape(), n = full ? 1 : 0.6, q = (k) => Math.max(5, Math.round(k * n));
  s.ball([0, 0.0, -0.40], [0.062, 0.058, 0.045], MAIL, { sides: q(10), rows: q(7) });
  for (const x of [-1, 1]) { s.ball([x * 0.038, 0.014, -0.418], [0.052, 0.056, 0.055], GEM, { sides: q(12), rows: q(9) }); for (const [z, f] of [[-0.32, -0.10], [-0.27, -0.02], [-0.22, 0.06]]) if (full) s.tube([[x * 0.03, -0.07, z], [x * 0.09, -0.12, z + f * 0.5], [x * 0.05, -0.17, z + f]], 0.007, HORN, 4); }
  s.ball([0, 0.0, -0.245], [0.074, 0.094, 0.135], MAIL, { sides: q(12), rows: q(9) });
  // A long tail of ten joints.
  const joints = full ? 21 : 9; s.grid(Array.from({ length: joints }, (_, j) => { const t = j / (joints - 1), r = (0.036 + 0.018 * Math.exp(-(((t - 0.10) / 0.12) ** 2)) + 0.010 * Math.exp(-(((t - 0.88) / 0.10) ** 2)) - 0.004 * (j % 2)) * (t > 0.99 ? 0.3 : 1), w = q(9); return Array.from({ length: w + 1 }, (_, i) => { const a = (i / w) * TAU; return [Math.cos(a) * r, Math.sin(a) * r + 0.005 - 0.03 * t * t, -0.13 + 0.72 * t]; }); }), (i) => { const a = (i / q(9)) * TAU; return [Math.cos(a), Math.sin(a), 0]; }, (i, j) => [TAIL, 0, i / q(9), j / (joints - 1)]);
  return s.done();
}
function dragonflyWings() {
  const s = new Shape();
  for (const side of [-1, 1]) for (const pair of [0, 1]) s.wing({ from: [0.045, 0.075, pair ? -0.215 : -0.30], long: pair ? 0.62 : 0.66, what: CLEAR, pair: 2 + pair, side, steps: 10, edge: (u) => { const w = (pair ? 0.175 - 0.055 * u : 0.075 + 0.055 * Math.sin(u * 2.6)) * Math.min(1, 0.30 + 2.4 * u) * Math.sqrt(Math.max(0, 1 - (Math.max(0, u - 0.86) / 0.14) ** 2)); return [-0.018 + 0.03 * u * u, -0.018 + 0.03 * u * u + w]; } });
  return s.done();
}

function butterfly(full) {
  const s = new Shape(), a = full ? 7 : 4, r = full ? 3 : 2;
  s.ball([0, 0, 0.02], [0.036, 0.036, 0.23], DOWN, { sides: 6, rows: 6 }); s.ball([0, 0.006, -0.235], [0.038, 0.036, 0.04], DOWN, { sides: 6, rows: 4 });
  if (full) for (const x of [-1, 1]) s.tube([[x * 0.012, 0.02, -0.26], [x * 0.08, 0.08, -0.40], [x * 0.14, 0.10, -0.50]], (t) => (t > 0.9 ? 0.014 : 0.006), HORN, 4);
  // Two wings on each side, cut like slices: from the front edge round to the back one.
  for (const side of [-1, 1]) for (const [pair, from, to, at, reach] of [[0, 1.12, -0.24, -0.07, (t) => 0.94 + 0.10 * Math.sin(t * 3.0) - 0.34 * t ** 1.6], [1, 0.12, -1.42, 0.03, (t) => 0.50 + 0.30 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.80)) + 0.022 * Math.cos(t * 26)]]) {
    s.grid(Array.from({ length: r + 1 }, (_, j) => Array.from({ length: a + 1 }, (_, i) => { const t = i / a, q = from + (to - from) * t, l = (j / r) * reach(t); return [side * (0.022 + Math.cos(q) * l), pair ? -0.004 : 0.004, at - Math.sin(q) * l]; })), () => [0, 1, 0], (i, j) => [SCALES, pair, i / a, j / r], (i, j) => [Math.max(0.0001, j / r), 4 + pair, side]);
  }
  return s.done();
}

// Two nuts back to back, each with a wing of thin paper that is stiff along its front edge.
function key(full) {
  const s = new Shape(), n = full ? 10 : 5;
  for (const side of [-1, 1]) {
    s.ball([side * 0.085, 0, 0], [0.088, 0.052, 0.062], NUT, { sides: full ? 9 : 5, rows: full ? 6 : 4 });
    s.grid(Array.from({ length: n + 1 }, (_, j) => { const u = j / n, x = 0.13 + 0.87 * u, front = -0.050 - 0.085 * Math.sin(u * 2.5), wide = 0.09 + 0.25 * Math.sin(Math.PI * Math.min(1, 0.10 + u * 0.78)) ** 1.1 * Math.sqrt(Math.max(0, 1 - (Math.max(0, u - 0.80) / 0.2) ** 2)); return Array.from({ length: 4 }, (_, i) => { const v = i / 3; return [side * x, 0.05 * u - 0.10 * u * u + 0.030 * Math.sin(v * 3 + u * 2), side * (front + wide * v)]; }); }), (i, j) => { const u = j / n; return [-side * (0.05 - 0.20 * u), 1, -side * 0.06]; }, (i, j) => [KEY, 0, j / n, i / 3], (i, j) => [Math.max(0.0001, j / n), 6, side]);
  }
  return s.done();
}
const SHAPES = { bee: () => bee(true), 'bee plain': () => bee(false), 'bee wings': beeWings, dragonfly: () => dragonfly(true), 'dragonfly plain': () => dragonfly(false), 'dragonfly wings': dragonflyWings, butterfly: () => butterfly(true), 'butterfly plain': () => butterfly(false), key: () => key(true), 'key plain': () => key(false) };

// ---- how they look ----

// iAt: where and how big. iTurn: which way. iOwn: how far the wings are through their beat, how hard they beat, which kind
// it is, and a number of its own.
const VERTEX = /* glsl */ `
attribute vec4 aIs, iAt, iTurn, iOwn; attribute vec3 aHinge; varying vec3 vP, vN, vQ; varying vec4 vIs, vOwn; varying float vHinge;
vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 p = position, n = normal; float beat = iOwn.x, hard = iOwn.y;
  if (aIs.x < 0.5) p += n * aIs.y * 0.062;
  if (aHinge.x > 0.0) {
    float side = aHinge.z, a = 0.0, pair = aHinge.y, sweep = 0.0;
    // Bees row to and fro, dragonflies beat one pair after the other, butterflies clap.
    if (pair < 1.5) { sweep = 1.15 * sin(beat) * hard - 0.25; a = 0.20 + 0.22 * cos(beat) * hard; } else if (pair < 3.5) a = 0.10 + 0.42 * sin(beat - (pair - 2.0) * 1.9) * hard; else if (pair < 5.5) a = mix(0.12, 1.42, 0.5 + 0.5 * sin(beat - (pair - 4.0) * 0.22) * hard) * (0.86 + 0.14 * aHinge.x); else a = 0.06 * sin(beat * 2.0 + aHinge.x * 3.0) * hard;
    vec2 root = pair < 1.5 ? vec2(0.10, 0.165) : pair < 3.5 ? vec2(0.045, 0.075) : vec2(0.0); float z = pair < 0.5 ? -0.17 : -0.06; float x = p.x * side - root.x, y = p.y - root.y;
    if (pair < 1.5) { float dz = p.z - z, c = cos(sweep), s = sin(sweep); float x2 = x * c - dz * s; p.z = z + x * s + dz * c; x = x2; }
    float c = cos(a), s = sin(a); p.x = (root.x + x * c - y * s) * side; p.y = root.y + x * s + y * c; n = vec3(-s * side, c, n.z);
  }
  vQ = position; vIs = aIs; vOwn = iOwn; vHinge = aHinge.x; vP = iAt.xyz + spin(iTurn, p) * iAt.w; vN = spin(iTurn, n); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;

const LOOKS = /* glsl */ `
varying vec3 vP, vN, vQ; varying vec4 vIs, vOwn; varying float vHinge;
float round_(vec2 p, vec2 at, float r, float soft) { return smoothstep(r + soft, r - soft, length(p - at)); }
// The wing of a butterfly seen from above: x out from the body, y back from the head, both about 1 at the tips.
vec3 scales(vec2 p, float hind, float edge, float around, int kind) {
  vec3 c; float veins = smoothstep(0.10, 0.02, abs(fract(around * (hind > 0.5 ? 6.0 : 7.0)) - 0.5)) * smoothstep(0.2, 0.7, edge);
  if (kind == 0) {
    // Peacock: rust, with an eye at the tip of every wing.
    c = mix(vec3(0.42, 0.075, 0.025), vec3(0.62, 0.14, 0.035), around); c = mix(c, vec3(0.055, 0.035, 0.028), smoothstep(0.86, 0.95, edge)); vec2 at = hind > 0.5 ? vec2(0.56, 0.20) : vec2(0.70, -0.58); float r = hind > 0.5 ? 0.19 : 0.20;
    c = mix(c, vec3(0.80, 0.58, 0.20), round_(p, at, r, 0.03)); c = mix(c, vec3(0.020, 0.018, 0.030), round_(p, at, r * 0.80, 0.03)); c = mix(c, vec3(0.10, 0.20, 0.72), round_(p, at + vec2(-0.02, 0.02), r * 0.46, 0.04)); if (hind < 0.5) c = mix(c, vec3(0.030, 0.022, 0.020), max(round_(p, vec2(0.40, -0.58), 0.08, 0.02), round_(p, vec2(0.18, -0.36), 0.06, 0.02)));
  } else if (kind == 1) {
    // Red admiral: black velvet with a ribbon of fire and white spots at the tip.
    c = vec3(0.022, 0.016, 0.014); float ribbon = hind > 0.5 ? smoothstep(0.80, 0.86, edge) * smoothstep(0.98, 0.94, edge) : smoothstep(0.075, 0.045, abs(p.y + 0.36 - 0.52 * (p.x - 0.42))); c = mix(c, vec3(0.78, 0.125, 0.020), ribbon); if (hind < 0.5) c = mix(c, vec3(0.82, 0.80, 0.76), max(max(round_(p, vec2(0.62, -0.74), 0.075, 0.02), round_(p, vec2(0.80, -0.62), 0.045, 0.02)), round_(p, vec2(0.86, -0.50), 0.035, 0.02)));
  } else if (kind == 2) {
    // Common blue, with a white fringe.
    c = mix(vec3(0.13, 0.20, 0.66), vec3(0.24, 0.34, 0.82), edge); c = mix(c, vec3(0.03, 0.03, 0.05), smoothstep(0.90, 0.93, edge)); c = mix(c, vec3(0.80, 0.80, 0.82), smoothstep(0.955, 0.965, edge)); c *= 1.0 - 0.25 * veins;
  } else if (kind == 3) {
    // Brimstone, the colour of butter.
    c = mix(vec3(0.72, 0.68, 0.10), vec3(0.80, 0.76, 0.20), edge) * (1.0 - 0.10 * veins); c = mix(c, vec3(0.72, 0.28, 0.03), round_(p, hind > 0.5 ? vec2(0.36, 0.24) : vec2(0.46, -0.40), 0.030, 0.012));
  } else {
    // Orange tip.
    c = vec3(0.82, 0.81, 0.76) * (1.0 - 0.10 * veins); if (hind < 0.5) { c = mix(c, vec3(0.86, 0.33, 0.03), smoothstep(0.52, 0.60, edge) * smoothstep(0.62, 0.40, around)); c = mix(c, vec3(0.05, 0.045, 0.04), max(smoothstep(0.92, 0.96, edge) * smoothstep(0.62, 0.45, around), round_(p, vec2(0.42, -0.46), 0.03, 0.01))); }
  }
  return c * (0.90 + 0.20 * hash12(floor(vec2(edge * 60.0, around * 90.0))));
}`;

const BODY = LOOKS + /* glsl */ `
void main() {
  int what = int(vIs.x + 0.5); vec3 v = normalize(vP - cameraPosition), n = normalize(vN); if (dot(n, v) > 0.0 && what != ${FUR}) n = -n; float sun = yardSun(vP + SUN_DIR * 0.6), open = 0.92, thin = 0.0, gloss = 0.0; vec3 c, extra = vec3(0.0);
  float facing = abs(dot(n, v)), rim = pow(1.0 - facing, 3.0), mu = max(dot(v, SUN_DIR), 0.0);
  if (what == ${FUR}) {
    // Hairs stand in a grid of cells, some long, some short.
    vec2 cell = vec2(vIs.z * 74.0, vIs.w * 46.0); float hair = hash12(floor(cell) + 3.0), spot = length(fract(cell) - 0.5); if (vIs.y > 0.01 && (hair < vIs.y * 0.92 || spot > 0.62 - 0.40 * vIs.y)) discard;
    float z = vQ.z + 0.012 * (hair - 0.5); vec3 gold = vec3(0.82, 0.46, 0.025), coal = vec3(0.016, 0.013, 0.012); c = coal; if (z < -0.235 && z > -0.355) c = gold; if (z > 0.085 && z < 0.205) c = gold * 0.96; if (z > 0.345) c = vec3(0.80, 0.75, 0.66);
    c *= 0.40 + 0.75 * vIs.y + 0.25 * hair; thin = 0.55 * vIs.y; extra = (c * 0.7 + 0.020) * rim * SUN_E * sun * (0.05 + 0.30 * mu * mu); n = normalize(n + 0.35 * (vec3(hair, fract(hair * 7.0), fract(hair * 13.0)) - 0.5)); open = 0.55 + 0.45 * vIs.y;
  } else if (what == ${HORN}) { c = vec3(0.018, 0.014, 0.012); gloss = 0.8; }
  else if (what == ${POLLEN}) { c = vec3(0.86, 0.44, 0.03) * (0.75 + 0.5 * hash12(floor(vIs.zw * 24.0))); thin = 0.3; }
  else if (what == ${MAIL}) { float line = smoothstep(0.030, 0.012, abs(abs(vQ.x) - 0.040)) * step(0.0, vQ.y); c = mix(vec3(0.16, 0.40, 0.07), vec3(0.030, 0.050, 0.018), max(line, smoothstep(0.02, -0.02, abs(vQ.y + vQ.z * 0.5 + 0.13) - 0.012))); gloss = 0.45; }
  else if (what == ${TAIL}) { float joint = fract(vIs.w * 9.6), up = sin(vIs.z * 6.2831853); c = mix(vec3(0.05, 0.26, 0.66), vec3(0.09, 0.42, 0.72), fract(vOwn.w * 5.0)); c = mix(c, vec3(0.012, 0.014, 0.020), max(smoothstep(0.72, 0.92, up), smoothstep(0.86, 0.95, joint))); if (vIs.w < 0.10) c = mix(c, vec3(0.16, 0.40, 0.07), 0.8); gloss = 0.5; }
  else if (what == ${GEM}) { float hex = hash12(floor(vIs.zw * vec2(60.0, 40.0))); c = mix(vec3(0.03, 0.20, 0.26), vec3(0.05, 0.34, 0.20), 0.5 + 0.5 * vQ.y * 14.0) * (0.85 + 0.3 * hex); gloss = 1.0; }
  else if (what == ${SCALES}) { vec2 p = vec2(abs(vQ.x), vQ.z); c = scales(p, vIs.y, vIs.w, vIs.z, int(vOwn.z + 0.5)); float under = step(dot(normalize(vN), v), 0.0); if (under < 0.5) c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.1, 0.95, 0.75) + 0.02, 0.62); thin = 0.75; }
  else if (what == ${DOWN}) { c = vOwn.z > 2.5 ? vec3(0.30, 0.28, 0.22) : vec3(0.05, 0.036, 0.028); extra = 0.05 * rim * SUN_E * sun * (0.1 + mu); }
  else if (what == ${KEY}) {
    // Veins leave the stiff edge one after the other and bend away to the other side.
    float u = vIs.z, t = vIs.w, vein = smoothstep(0.16, 0.03, abs(fract((u - 0.34 * t * t) * 15.0) - 0.5)) * smoothstep(0.05, 0.25, t) * (1.0 - 0.45 * t), stiff = smoothstep(0.22, 0.06, t), blotch = texture2D(tDetail, vec2(u * 0.7 + vOwn.w * 3.0, t * 0.5)).r; c = mix(vec3(0.62, 0.46, 0.17), vec3(0.42, 0.50, 0.13), fract(vOwn.w * 3.7)); c = mix(c, vec3(0.62, 0.25, 0.14), 0.40 * smoothstep(0.35, 0.75, blotch)); c = mix(c, vec3(0.26, 0.14, 0.05), max(stiff * 0.75, vein * 0.60)); thin = (1.0 - 0.75 * stiff) * (1.0 - 0.45 * vein); gloss = 0.25; }
  else { c = vec3(0.30, 0.23, 0.08); gloss = 0.4; }
  vec3 col = c * (SUN_E * max(0.0, (dot(n, SUN_DIR) + 0.15) / 1.15) * sun + skyLight(n, open)) / PI + c * vec3(1.3, 1.2, 0.8) * through(v, n, sun) * thin * 1.25 / PI + extra;
  #ifndef LIGHT
    if (gloss > 0.0) { vec3 h = normalize(SUN_DIR - v); float f = 0.04 + 0.96 * pow(1.0 - facing, 5.0); col += SUN_E * sun * gloss * gloss * 0.9 * pow(max(dot(n, h), 0.0), mix(20.0, 160.0, gloss)) * (0.08 + f) + skyLight(reflect(v, n), 1.0) / PI * f * gloss * (what == ${GEM} ? 1.8 : 0.9); }
  #endif
  gl_FragColor = vec4(air(col, vP), 1.0);
}`;

// Wings of clear film: hardly there, but the sun catches them and shows every vein.
const FILM = LOOKS + /* glsl */ `
void main() {
  vec3 v = normalize(vP - cameraPosition), n = normalize(vN); if (dot(n, v) > 0.0) n = -n; float sun = yardSun(vP), u = vIs.z, t = vIs.w, mu = max(dot(v, SUN_DIR), 0.0), facing = abs(dot(n, v)), a; vec3 c;
  if (vIs.x > ${BLUR}.0 - 0.5) { float ends = pow(abs(t * 2.0 - 1.0), 2.0); a = (0.06 + 0.16 * ends) * smoothstep(0.0, 0.3, u) * smoothstep(1.0, 0.75, u) * vOwn.y; c = vec3(0.55, 0.50, 0.42) * (0.5 + 1.6 * sun * (0.3 + mu)); }
  else {
    float net = max(smoothstep(0.10, 0.02, abs(fract(t * 3.0 + 0.4 * sin(u * 9.0)) - 0.5)), smoothstep(0.10, 0.02, abs(fract(u * 9.0 + t * 1.5) - 0.5))) * 0.75, edge = max(smoothstep(0.10, 0.03, t), smoothstep(0.95, 0.99, t)), mark = smoothstep(0.02, 0.0, abs(u - 0.86) - 0.035) * smoothstep(0.22, 0.16, t);
    float ink = clamp(max(max(net * 0.8, edge), mark), 0.0, 1.0), film = 5.0 + 9.0 * fract(u * 0.7 + t * 0.4 + vOwn.w); vec3 sheen = 0.5 + 0.5 * cos(film + vec3(0.0, 2.1, 4.2)); vec3 h = normalize(SUN_DIR - v); float flash_ = pow(max(dot(n, h), 0.0), 40.0) + 0.35 * pow(mu, 6.0);
    c = mix(vec3(0.40, 0.42, 0.40) * sheen * (0.5 + 0.8 * sun) + sheen * SUN_E * sun * flash_ * 0.045, vec3(0.05, 0.035, 0.02) + 0.03 * SUN_E * sun * mu, ink * 0.85); a = clamp(0.10 + 0.55 * ink + 0.30 * pow(1.0 - facing, 3.0) + flash_ * 0.35 * sun, 0.0, 0.92);
  }
  gl_FragColor = vec4(air(c, vP), a);
}`;

// A shimmer where the two tips of a turning seed have just been. It makes a ring of it that you can aim for.
const TRACE = {
  vertex: /* glsl */ `attribute vec4 iAt, iTurn, iOwn; varying vec2 vR; varying float vA; varying vec3 vP; vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); } void main() { vR = position.xz; vA = iOwn.y; vP = iAt.xyz + spin(iTurn, vec3(position.x, -0.05, position.z) * 1.02) * iAt.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
  fragment: /* glsl */ `varying vec2 vR; varying float vA; varying vec3 vP; void main() { float r = length(vR), a = atan(vR.y, vR.x) / 3.14159265, tail = fract(a), rim = exp(-pow((r - 0.90) * 9.0, 2.0)) + 0.16 * smoothstep(0.2, 0.95, r) * smoothstep(1.0, 0.95, r); float k = rim * pow(1.0 - tail, 1.6) * vA; vec3 v = normalize(vP - cameraPosition); gl_FragColor = vec4(vec3(1.5, 1.15, 0.5) * k * (0.35 + 0.9 * pow(max(dot(v, SUN_DIR), 0.0), 2.0)) * uEye, 1.0); }`,
};

// ---- drawing them ----

const EACH = ['iAt', 'iTurn', 'iOwn'];
export const bodies = () => lit({ vertex: VERTEX, fragment: BODY, side: THREE.DoubleSide });
export const films = () => lit({ vertex: VERTEX, fragment: FILM, side: THREE.DoubleSide, transparent: true, depthWrite: false });
export const traces = () => lit({ ...TRACE, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

// As many of one kind as `most`. What goes with it, like its wings, is drawn from the same list.
export class Swarm {
  constructor(name, most, body, { wings = null, trace = null } = {}) {
    this.most = most; this.data = EACH.map(() => new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage)); this.shapes = {};
    const mesh = (geometry, material) => { const m = new THREE.Mesh(geometry, material); m.frustumCulled = false; m.matrixAutoUpdate = false; return m; };
    for (const key of [name, `${name} plain`]) this.shapes[key] = this.#geometry(key); this.name = name;
    this.mesh = mesh(this.shapes[name], body); this.extra = [];
    if (wings) this.extra.push(mesh(this.#geometry(`${name} wings`), wings));
    if (trace) { const ring = new THREE.RingGeometry(0.25, 1, 48, 3).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', ring.attributes.position); g.setIndex(ring.index); EACH.forEach((k, i) => g.setAttribute(k, this.data[i])); this.extra.push(mesh(g, trace)); }
  }

  #geometry(key) {
    const g = new THREE.InstancedBufferGeometry(), s = made(`garden ${key}`, SHAPES[key]);
    for (const [k, size] of [['position', 3], ['normal', 3], ['aIs', 4], ['aHinge', 3]]) g.setAttribute(k, new THREE.BufferAttribute(s[k], size));
    g.setIndex(new THREE.BufferAttribute(s.index, 1)); EACH.forEach((k, i) => g.setAttribute(k, this.data[i])); g.instanceCount = 0; return g;
  }

  plain(on) { this.mesh.geometry = this.shapes[on ? `${this.name} plain` : this.name]; }
  begin() { this.count = 0; }
  // `beat` is how far the wings are, `hard` how much of a beat it is, `kind` which sort and `tone` a number of its own.
  write(p, q, size, beat, hard, kind, tone) {
    const i = this.count; if (i >= this.most) return; this.count++;
    const [at, turn, own] = this.data; at.setXYZW(i, p.x, p.y, p.z, size); turn.setXYZW(i, q.x, q.y, q.z, q.w); own.setXYZW(i, beat, hard, kind, tone);
  }
  end() { for (const m of [this.mesh, ...this.extra]) { m.geometry.instanceCount = this.count; m.visible = this.count > 0; } for (const a of this.data) a.needsUpdate = true; }
  dispose() { for (const g of [...Object.values(this.shapes), ...this.extra.map((m) => m.geometry)]) g.dispose(); }
}
