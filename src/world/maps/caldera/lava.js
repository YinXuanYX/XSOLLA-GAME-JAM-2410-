import * as THREE from 'three';
import { Pass, target } from '../../../render/pass.js';
import { LAKE } from './route.js';

export { LAKE };
export const FIRES = 6;

// Shared by the lake, the falls and every rock, so one write lights them all.
export const LAVA = {
  tLava: { value: null }, tCrust: { value: null }, tRock: { value: null }, tIron: { value: null }, tStone: { value: null },
  uFire: { value: Array.from({ length: FIRES }, () => new THREE.Vector4()) }, // x, bottom, top, z of a column of light
  uFirePower: { value: new Float32Array(FIRES) },
  uRage: { value: 0 }, // 0 while the mountain only breathes, 1 once it erupts
  uAbove: { value: 0 }, // 0 under the ash, 1 over it
};

// `t` runs from barely glowing to white hot.
export const EMBER_GLSL = /* glsl */ `
vec3 ember(float t) {
  t = clamp(t, 0.0, 1.25);
  return vec3(pow(t, 1.7) * 5.2, pow(t, 3.3) * 2.75, pow(t, 6.5) * 0.95);
}
`;

// Where the lake runs hot. Slow and broad, so it also lights the rock above it.
export const HEAT_GLSL = /* glsl */ `
float lakeHeat(vec2 p, float t) {
  float a = texture2D(tDetail, p * 0.00083 + t * 0.00035).r, b = texture2D(tDetail, p.yx * 0.0024 - t * 0.0009).r;
  return smoothstep(0.42, 0.70, a * 0.60 + b * 0.44);
}
`;

export const LIT_GLSL = /* glsl */ `
uniform sampler2D tRock, tIron, tCrust, tLava;
uniform vec4 uFire[${FIRES}]; uniform float uFirePower[${FIRES}], uRage;
const float LAKE = ${LAKE.toFixed(1)};
${EMBER_GLSL}${HEAT_GLSL}
// Relief from a baked map (slope, height, wear), laid on from three sides. push collects the slopes.
// A side that hardly shows is not read at all.
vec4 relief(sampler2D map, vec3 p, vec3 n, float s, inout vec3 push, float k) {
  vec3 w = pow(abs(n), vec3(5.0)); w = max(w / (w.x + w.y + w.z) - 0.07, 0.0); w /= w.x + w.y + w.z;
  p *= s;
  vec3 gx = dFdx(p), gy = dFdy(p); vec4 x = vec4(0.0), y = x, z = x;
  if (w.x > 0.0) x = textureGrad(map, p.zy, gx.zy, gy.zy);
  if (w.y > 0.0) y = textureGrad(map, p.xz + 0.37, gx.xz, gy.xz);
  if (w.z > 0.0) z = textureGrad(map, p.xy + 0.71, gx.xy, gy.xy);
  vec3 a = vec3(0.0, x.y - 0.5, x.x - 0.5) * w.x + vec3(y.x - 0.5, 0.0, y.y - 0.5) * w.y + vec3(z.xy - 0.5, 0.0) * w.z;
  push += a * k;
  return x * w.x + y * w.y + z * w.z;
}
// Light from the lake below and from the nearest falls and fountains.
vec3 moltenAt(vec3 p, vec3 n, vec3 albedo, float gloss, float t) {
  float h = max(p.y - LAKE, 0.0), warm = lakeHeat(p.xz, t);
  float reach = (exp(-h / 32.0) * 0.86 + exp(-h / 130.0) * 0.07) * (1.0 + 0.7 * uRage);
  vec3 tint = mix(vec3(1.0, 0.40, 0.085), vec3(1.0, 0.24, 0.05), smoothstep(5.0, 110.0, h));
  vec3 from = tint * reach * mix(0.55, 1.5, warm);
  float under = 0.5 - 0.5 * n.y;
  vec3 v = normalize(cameraPosition - p), r = reflect(-v, n);
  float fres = 0.045 + 0.955 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  vec3 lit = albedo * from * pow(under, 2.3) * 17.0 + from * smoothstep(0.15, -0.5, r.y) * fres * gloss * 3.4;
  for (int i = 0; i < ${FIRES}; i++) {
    float power = uFirePower[i];
    if (power <= 0.0) continue;
    vec4 f = uFire[i];
    vec3 l = vec3(f.x, clamp(p.y, f.y, f.z), f.w) - p;
    float d2 = dot(l, l);
    if (d2 > 14400.0) continue;
    l *= inversesqrt(max(d2, 0.01));
    float fall = power / (d2 + 60.0) * (1.0 - smoothstep(4900.0, 14400.0, d2));
    lit += vec3(1.0, 0.42, 0.10) * fall * (albedo * max(dot(n, l) * 0.85 + 0.15, 0.0) + pow(max(dot(r, l), 0.0), 9.0) * fres * gloss * 1.4);
  }
  return lit;
}
// Distance to the nearest of a net of jagged cracks, 0 on the crack. The same net the lake breaks along.
float cracked(vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
  return texture2D(tLava, p.zy * s).r * w.x + texture2D(tLava, p.xz * s + 0.37).r * w.y + texture2D(tLava, p.xy * s + 0.71).r * w.z;
}
#define molten(p, n, albedo, gloss) moltenAt(p, n, albedo, gloss, uClock.x)
`;

const NOISE = /* glsl */ `
varying vec2 vUv;
vec2 hash(vec2 p, vec2 P, float s) {
  p = mod(p, P);
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + s * 0.1371);
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float value(vec2 x, vec2 P, float s) {
  vec2 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  #define H(o) hash(i + o, P, s).x
  return mix(mix(H(vec2(0, 0)), H(vec2(1, 0)), f.x), mix(H(vec2(0, 1)), H(vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 uv, vec2 P, float s) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * value(uv * P, P, s + float(i)); P *= 2.0; a *= 0.5; }
  return v / 0.97;
}
float fbm(vec2 uv, float P, float s) { return fbm(uv, vec2(P), s); }
// Edge distance, centre distance, a number per cell, and the way to the cell's centre.
struct Cell { float edge, mid, id; vec2 to; };
Cell cells(vec2 x, vec2 P, float s) {
  vec2 n = floor(x), f = fract(x), mg, mr; float md = 8.0, bd = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), r = g + hash(n + g, P, s) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(i, j), r = g + hash(n + g, P, s) - f, e = r - mr;
    if (dot(e, e) > 0.00001) bd = min(bd, dot(0.5 * (mr + r), normalize(e)));
  }
  return Cell(bd, sqrt(md), hash(n + mg, P, s + 3.0).y, mr);
}
Cell cells(vec2 x, float P, float s) { return cells(x, vec2(P), s); }
vec2 swirl(vec2 uv, float P, float s) { return vec2(fbm(uv, P, s), fbm(uv, P, s + 21.0)) - 0.5; }
`;

// The crust in plan. R distance to a plate edge, G to a small crack (both square rooted), B relief, A a number per plate.
const PLATES = /* glsl */ `${NOISE}
void main() {
  vec2 uv = vUv, w1 = swirl(uv, 5.0, 1.0), w2 = swirl(uv, 26.0, 3.0);
  Cell big = cells((uv + w1 * 0.13 + w2 * 0.022) * 6.0, 6.0, 5.0), small = cells((uv + w1 * 0.03 + w2 * 0.018) * 22.0, 22.0, 9.0);
  float edge = big.edge * 2.0 + smoothstep(0.50, 0.70, fbm(uv, 9.0, 6.0)) * 0.10;
  float crack = small.edge * 2.0 + smoothstep(0.42, 0.60, fbm(uv, 13.0, 7.0)) * 0.35;
  float lift = smoothstep(0.0, 0.10, edge) * 0.25 + smoothstep(0.0, 0.22, crack) * 0.25 + fbm(uv, 40.0, 11.0) * 0.5;
  gl_FragColor = vec4(sqrt(clamp(edge, 0.0, 1.0)), sqrt(clamp(crack, 0.0, 1.0)), clamp(lift, 0.0, 1.0), big.id);
}`;

// Cooled skin seen close: ropes dragged into arcs, slabs, blisters. Height in R, how glassy in G.
const SKIN = /* glsl */ `${NOISE}
void main() {
  vec2 uv = vUv, w1 = swirl(uv, 3.0, 1.0), w2 = swirl(uv, 12.0, 4.0);
  Cell slab = cells((uv + w1 * 0.10 + w2 * 0.02) * 5.0, 5.0, 2.0), chip = cells((uv + w2 * 0.03) * 17.0, 17.0, 8.0);
  float a = slab.id * 6.2831853;
  vec2 k = floor(vec2(cos(a), sin(a)) * 21.0 + 0.5);
  float pull = fbm(uv, 4.0, 6.0) - 0.5, fold = sin(6.2831853 * dot(k, uv) + pull * 52.0 + w2.x * 9.0);
  float rope = pow(0.5 + 0.5 * fold, 0.6) * smoothstep(0.30, 0.55, fbm(uv, 6.0, 9.0) + slab.id * 0.25 - 0.1);
  float tooth = fbm(uv, 42.0, 12.0), blister = smoothstep(0.42, 0.1, chip.mid) * step(0.72, chip.id);
  float edge = smoothstep(0.0, 0.05, slab.edge), split = smoothstep(0.0, 0.05, chip.edge + smoothstep(0.42, 0.52, fbm(uv, 10.0, 15.0)) * 0.3);
  float h = slab.id * 0.30 + dot(slab.to, vec2(cos(a), sin(a))) * 0.20 + rope * 0.20 * edge + blister * 0.10 + tooth * 0.13;
  h -= (1.0 - edge) * 0.34 + (1.0 - split) * 0.13;
  gl_FragColor = vec4(h, clamp(rope * 0.6 + blister + slab.id * 0.5 - tooth * 0.5, 0.0, 1.0), 0.0, 1.0);
}`;

// Broken rock. Faces are flat because each is one side of a wide V, and the lowest of several wins, so
// no two are the same size. Beds run along v. Height in R, fresh glassy breaks in G.
const ROCK = /* glsl */ `${NOISE}
float fold(vec2 uv, vec2 k, float o) { return abs(fract(dot(k, uv) + o) * 2.0 - 1.0) / length(k); }
void main() {
  vec2 uv = vUv, w1 = swirl(uv, 4.0, 1.0), w2 = swirl(uv, 19.0, 4.0);
  vec2 p = uv + w1 * 0.050 + w2 * 0.006, q = uv + w1 * 0.020 + w2 * 0.010;
  float big = fold(p, vec2(4, 1), 0.13);
  big = min(big, fold(p, vec2(-2, 3), 0.61) + 0.030); big = min(big, fold(p, vec2(1, 5), 0.37) + 0.012);
  big = min(big, fold(p, vec2(5, -4), 0.80) + 0.045); big = min(big, fold(p, vec2(3, 2), 0.22) + 0.055);
  float mid = fold(q, vec2(11, 4), 0.3);
  mid = min(mid, fold(q, vec2(-7, 9), 0.7) + 0.010); mid = min(mid, fold(q, vec2(2, 13), 0.1) + 0.004);
  mid = min(mid, fold(q, vec2(13, -10), 0.5) + 0.016); mid = min(mid, fold(q, vec2(6, 8), 0.9) + 0.020);
  float tiny = min(min(fold(q, vec2(31, 12), 0.2), fold(q, vec2(-19, 27), 0.6) + 0.004), min(fold(q, vec2(8, 37), 0.4) + 0.002, fold(q, vec2(29, -23), 0.8) + 0.005));
  float ragged = smoothstep(0.36, 0.60, fbm(uv, 6.0, 3.0));
  float h = big * 6.5 + mid * mix(4.0, 9.5, ragged) + tiny * mix(3.0, 12.0, ragged);
  float bed = uv.y * 9.0 + (fbm(uv, 4.0, 13.0) - 0.5) * 1.6, rise = fract(bed);
  h += (smoothstep(0.0, 0.9, rise) - smoothstep(0.93, 1.0, rise)) * 0.34 * smoothstep(0.40, 0.60, fbm(uv, 5.0, 17.0));
  Cell crack = cells((uv + w1 * 0.10 + w2 * 0.015) * vec2(5.0, 3.0), vec2(5.0, 3.0), 2.0);
  h -= (1.0 - smoothstep(0.0, 0.016, crack.edge)) * 0.32 * smoothstep(0.50, 0.62, fbm(uv, 7.0, 29.0));
  float pit = cells(uv * 96.0, 96.0, 11.0).mid, pits = smoothstep(0.47, 0.62, fbm(uv, 8.0, 19.0));
  h -= smoothstep(0.32, 0.10, pit) * 0.05 * pits;
  h += (fbm(uv, 64.0, 23.0) - 0.5) * mix(0.06, 0.16, pits) + (fbm(uv, 12.0, 27.0) - 0.5) * 0.30;
  float fresh = smoothstep(0.55, 0.62, fbm(uv, 9.0, 41.0)) * (1.0 - pits) * smoothstep(0.004, 0.012, mid);
  gl_FragColor = vec4(h, fresh, 0.0, 1.0);
}`;

// Forged iron: hammer dents, lifting scale, pits of rust. Height in R, rust in G.
const IRON = /* glsl */ `${NOISE}
void main() {
  vec2 uv = vUv, w = swirl(uv, 14.0, 2.0);
  Cell dent = cells((uv + w * 0.012) * 19.0, 19.0, 3.0), pit = cells((uv + w * 0.01) * 66.0, 66.0, 9.0);
  float scaly = fbm(uv + w * 0.03, 5.0, 5.0), flake = smoothstep(0.52, 0.535, scaly), flake2 = smoothstep(0.60, 0.612, scaly + (fbm(uv, 24.0, 8.0) - 0.5) * 0.10);
  float rust = smoothstep(0.42, 0.64, fbm(uv, 7.0, 15.0) * 0.7 + fbm(uv, 31.0, 18.0) * 0.36);
  float h = dent.mid * dent.mid * 0.85 + flake * 0.13 + flake2 * 0.11 - smoothstep(0.34, 0.08, pit.mid) * step(0.45, pit.id) * 0.13 * rust;
  h += (fbm(uv, 80.0, 22.0) - 0.5) * mix(0.03, 0.20, rust);
  gl_FragColor = vec4(h, rust, 0.0, 1.0);
}`;

// The lake for phones: one picture. R crust, G how hot the seams are, B melt for where the lake runs open.
const SIMPLE = /* glsl */ `${NOISE}
void main() {
  vec2 uv = vUv, w1 = swirl(uv, 5.0, 1.0), w2 = swirl(uv, 22.0, 3.0);
  Cell big = cells((uv + w1 * 0.13 + w2 * 0.022) * 3.0, 3.0, 5.0), mid = cells((uv + w1 * 0.05 + w2 * 0.018) * 11.0, 11.0, 9.0);
  float b = big.edge + (fbm(uv, 30.0, 14.0) - 0.5) * 0.030 + smoothstep(0.50, 0.70, fbm(uv, 7.0, 6.0)) * 0.05, m = mid.edge + (fbm(uv, 50.0, 17.0) - 0.5) * 0.05 + smoothstep(0.40, 0.56, fbm(uv, 6.0, 7.0)) * 0.30;
  float seam = max(1.0 - smoothstep(0.004, 0.020, b), exp(-max(b, 0.0) * 34.0) * 0.52);
  seam = max(seam, max((1.0 - smoothstep(0.008, 0.045, m)) * 0.72, exp(-max(m, 0.0) * 16.0) * 0.26));
  float fold = abs(sin(6.2831853 * dot(vec2(17.0, 9.0), uv) + (fbm(uv, 6.0, 8.0) - 0.5) * 46.0));
  float crust = 0.25 + 0.42 * fbm(uv, 26.0, 11.0) + 0.24 * mid.id * smoothstep(0.0, 0.1, mid.edge) + 0.18 * (1.0 - fold);
  float melt = smoothstep(0.30, 0.72, fbm(uv + w2 * 0.05, 9.0, 31.0)) * 0.6 + (1.0 - smoothstep(0.02, 0.10, mid.edge)) * 0.45;
  gl_FragColor = vec4(crust, seam, melt, 1.0);
}`;

// Stone for phones, a channel for each kind. R broken rock and B masonry as daylight from above finds them, so what is
// dark there is what the lake lights from below. G distance to a crack, square rooted. A beaten iron.
const STONE = /* glsl */ `${NOISE}
float fold(vec2 uv, vec2 k, float o) { return abs(fract(dot(k, uv) + o) * 2.0 - 1.0) / length(k); }
float rock(vec2 uv) {
  vec2 w1 = swirl(uv, 4.0, 1.0), w2 = swirl(uv, 17.0, 4.0), p = uv + w1 * 0.055 + w2 * 0.008, q = uv + w1 * 0.02 + w2 * 0.012;
  float big = min(min(fold(p, vec2(2, 1), 0.13), fold(p, vec2(-1, 3), 0.61) + 0.030), min(fold(p, vec2(1, 4), 0.37) + 0.012, fold(p, vec2(3, -2), 0.80) + 0.045));
  float mid = min(min(fold(q, vec2(7, 3), 0.3), fold(q, vec2(-4, 8), 0.7) + 0.012), min(fold(q, vec2(2, 11), 0.1) + 0.006, fold(q, vec2(9, -6), 0.5) + 0.018));
  float bed = uv.y * 5.0 + (fbm(uv, 3.0, 13.0) - 0.5) * 1.3, rise = fract(bed);
  return big * 3.4 + mid * 5.0 + (smoothstep(0.0, 0.85, rise) - smoothstep(0.90, 1.0, rise)) * 0.42 + (fbm(uv, 24.0, 23.0) - 0.5) * 0.20;
}
void main() {
  vec2 uv = vUv, e = vec2(0.0, 0.0028), w1 = swirl(uv, 5.0, 1.0), w2 = swirl(uv, 26.0, 3.0);
  Cell crack = cells((uv + w1 * 0.13 + w2 * 0.022) * vec2(4.0, 3.0), vec2(4.0, 3.0), 5.0), fine = cells((uv + w1 * 0.05 + w2 * 0.02) * vec2(11.0, 9.0), vec2(11.0, 9.0), 9.0);
  float gap = min(crack.edge * 1.7, fine.edge * 2.2 + 0.05 + smoothstep(0.40, 0.55, fbm(uv, 6.0, 7.0)) * 0.5);
  float s = (rock(uv + e) - rock(uv - e)) * 9.0, h = rock(uv), broad = fbm(uv, 3.0, 41.0);
  float lit = 0.47 - 0.42 * s / (1.0 + abs(s)) + (h - 0.75) * 0.35 + (broad - 0.5) * 0.35;
  lit *= mix(0.30, 1.0, smoothstep(0.0, 0.09, gap));
  // Eight courses of four blocks.
  vec2 g = vec2(uv.x * 4.0, uv.y * 8.0 + (fbm(uv, 16.0, 51.0) - 0.5) * 0.10); float row = floor(g.y); g.x += 0.5 * mod(row, 2.0) + 0.23 * sin(row * 2.4);
  vec2 id = vec2(mod(floor(g.x), 4.0), mod(row, 8.0)), c = fract(g) - 0.5, f = (0.5 - abs(c)) * vec2(4.6, 2.3);
  float tone = hash(id, vec2(64.0), 7.0).x, chip = (fbm(uv, 22.0, 55.0) - 0.5) * 0.9, d = min(f.x, f.y) + chip * 0.5;
  float wall = 0.36 + 0.30 * tone + (fbm(uv, 32.0, 57.0) - 0.5) * 0.5 + 0.20 * (1.0 - smoothstep(0.0, 0.42, (0.5 - c.y) * 2.3)) - 0.16 * (1.0 - smoothstep(0.0, 0.5, (0.5 + c.y) * 2.3));
  wall *= mix(0.22, 1.0, smoothstep(0.05, 0.20, d)) * mix(1.0, 0.55, smoothstep(0.50, 0.72, fbm(uv, vec2(9.0, 2.0), 61.0)));
  Cell dent = cells((uv + w2 * 0.02) * 9.0, 9.0, 3.0); float rust = smoothstep(0.42, 0.62, fbm(uv, 5.0, 15.0));
  float iron = 0.30 + 0.42 * dent.mid + (fbm(uv, 40.0, 22.0) - 0.5) * 0.4 + rust * 0.12;
  gl_FragColor = vec4(clamp(lit, 0.0, 1.0), sqrt(clamp(gap, 0.0, 1.0)), clamp(wall, 0.0, 1.0), clamp(iron, 0.0, 1.0));
}`;

const SLOPE = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform float uTexel, uDeep;
float at(vec2 o) { return texture2D(tMap, vUv + o * uTexel).r; }
void main() {
  vec2 g = vec2(at(vec2(1, 0)) - at(vec2(-1, 0)), at(vec2(0, 1)) - at(vec2(0, -1))) * 0.5 / uTexel * uDeep;
  float around = (at(vec2(5, 0)) + at(vec2(-5, 0)) + at(vec2(0, 5)) + at(vec2(0, -5)) + at(vec2(11, 11)) + at(vec2(-11, 11)) + at(vec2(11, -11)) + at(vec2(-11, -11))) / 8.0;
  vec4 m = texture2D(tMap, vUv);
  gl_FragColor = vec4(0.5 - g / (1.0 + length(g) * 0.55) * 0.5, clamp(0.5 + (m.r - around) * 2.6, 0.0, 1.0), m.g);
}`;

const TILE = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
const MIPS = { ...TILE, type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };

// The brushes for the textures below. They are made ahead, so that their shaders can be readied while the map is still
// covered. Compiling them on first use would hold the page up for seconds.
export function brushes(light) {
  if (light) return { plates: new Pass(SIMPLE), stone: new Pass(STONE) };
  return { plates: new Pass(PLATES), tCrust: new Pass(SKIN), tRock: new Pass(ROCK), tIron: new Pass(IRON), slope: new Pass(SLOPE, { tMap: null, uTexel: 1, uDeep: 1 }) };
}

// Draws every texture the place needs once, on the graphics card. RG hold the slope, B how proud a spot
// stands of what is round it, A the second channel of the drawing.
export function bakeTextures(renderer, light, brush) {
  const steps = bakeSteps(renderer, light, brush);
  for (;;) { const { value, done } = steps.next(); if (done) return value; }
}

// The same, one texture at a time, or in `fine` strips of one. Hands back what throws them all away.
export function* bakeSteps(renderer, light, brush, fine = 1) {
  const made = [], size = light ? 1024 : 2048;
  const draw = function* (pass, size, options) {
    const map = target(size, size, { ...options, generateMipmaps: false });
    map.scissorTest = true;
    for (let i = 0; i < fine; i++) {
      const before = renderer.getRenderTarget();
      map.scissor.set(0, (i * size) / fine, size, size / fine);
      // Smaller copies are made of the whole picture, so with its last strip.
      map.texture.generateMipmaps = i === fine - 1 && Boolean(options.generateMipmaps);
      pass.render(renderer, map);
      renderer.setRenderTarget(before);
      yield;
    }
    map.scissorTest = false;
    return map;
  };
  const plates = yield* draw(brush.plates, size, { ...MIPS, anisotropy: light ? 4 : 12 });
  made.push(plates);
  LAVA.tLava.value = plates.texture;
  if (light) { const stone = yield* draw(brush.stone, size, { ...MIPS, anisotropy: 4 }); made.push(stone); LAVA.tStone.value = stone.texture; }
  if (!light) for (const [name, px, deep] of [['tCrust', 1024, 0.055], ['tRock', 2048, 0.060], ['tIron', 1024, 0.030]]) {
    const height = yield* draw(brush[name], px, TILE), { uniforms: u } = brush.slope;
    u.tMap.value = height.texture; u.uTexel.value = 1 / px; u.uDeep.value = deep;
    const map = yield* draw(brush.slope, px, { ...MIPS, anisotropy: 8 });
    height.dispose();
    made.push(map);
    LAVA[name].value = map.texture;
  }
  return () => {
    for (const map of made) map.dispose();
    for (const name of ['tLava', 'tCrust', 'tRock', 'tIron', 'tStone']) LAVA[name].value = null;
  };
}
