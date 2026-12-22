import * as THREE from 'three';
import { Pass, target } from '../../../render/pass.js';

export const LAKE = -34;
export const FIRES = 6;

// Shared by the lake, the falls and every rock, so one write lights them all.
export const LAVA = {
  tLava: { value: null },
  uFire: { value: Array.from({ length: FIRES }, () => new THREE.Vector4()) }, // x, bottom, top, z of a column of light
  uFirePower: { value: new Float32Array(FIRES) },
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
float lakeHeat(vec2 p) {
  float t = uClock.x;
  float a = texture2D(tDetail, p * 0.00083 + t * 0.00035).r, b = texture2D(tDetail, p.yx * 0.0024 - t * 0.0009).r;
  return smoothstep(0.42, 0.70, a * 0.60 + b * 0.44);
}
`;

export const LIT_GLSL = /* glsl */ `
uniform sampler2D tLava;
uniform vec4 uFire[${FIRES}]; uniform float uFirePower[${FIRES}];
const float LAKE = ${LAKE.toFixed(1)};
${EMBER_GLSL}${HEAT_GLSL}
vec3 bumped(vec3 p, vec3 n, float h, float k) {
  vec3 px = dFdx(p), py = dFdy(p), r1 = cross(py, n), r2 = cross(n, px);
  float det = dot(px, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * k);
}
// Light from the lake below and from the nearest falls and fountains.
vec3 molten(vec3 p, vec3 n, vec3 albedo, float gloss) {
  float h = max(p.y - LAKE, 0.0), warm = lakeHeat(p.xz);
  float reach = exp(-h / 34.0) * 0.86 + exp(-h / 150.0) * 0.14;
  vec3 tint = mix(vec3(1.0, 0.40, 0.085), vec3(1.0, 0.24, 0.05), smoothstep(5.0, 110.0, h));
  vec3 from = tint * reach * mix(0.55, 1.5, warm);
  float under = 0.5 - 0.5 * n.y;
  vec3 v = normalize(cameraPosition - p), r = reflect(-v, n);
  float fres = 0.045 + 0.955 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  vec3 lit = albedo * from * pow(under, 1.25) * 13.0 + from * smoothstep(0.12, -0.55, r.y) * fres * gloss * 2.6;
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
`;

// One tiling texture holds the crust: R distance to a plate edge, G to a small crack (both square rooted),
// B relief, A a number per plate.
const BAKE = /* glsl */ `
varying vec2 vUv;
vec2 hash(vec2 p, float P, float s) {
  p = mod(p, P);
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973) + s * 0.1371);
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float value(vec2 x, float P, float s) {
  vec2 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i, P, s).x, hash(i + vec2(1, 0), P, s).x, f.x), mix(hash(i + vec2(0, 1), P, s).x, hash(i + vec2(1, 1), P, s).x, f.x), f.y);
}
float fbm(vec2 x, float P, float s) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * value(x, P, s); x *= 2.0; P *= 2.0; a *= 0.5; }
  return v / 0.97;
}
vec3 plates(vec2 x, float P, float s) {
  vec2 n = floor(x), f = fract(x), mg, mr; float md = 8.0, bd = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), r = g + hash(n + g, P, s) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(i, j), r = g + hash(n + g, P, s) - f, e = r - mr;
    if (dot(e, e) > 0.00001) bd = min(bd, dot(0.5 * (mr + r), normalize(e)));
  }
  return vec3(bd, sqrt(md), hash(n + mg, P, s + 3.0).y);
}
void main() {
  vec2 uv = vUv;
  vec2 w1 = vec2(fbm(uv * 5.0, 5.0, 1.0), fbm(uv * 5.0, 5.0, 2.0)) - 0.5;
  vec2 w2 = vec2(fbm(uv * 26.0, 26.0, 3.0), fbm(uv * 26.0, 26.0, 4.0)) - 0.5;
  vec3 big = plates((uv + w1 * 0.13 + w2 * 0.022) * 6.0, 6.0, 5.0);
  vec3 small = plates((uv + w1 * 0.03 + w2 * 0.018) * 22.0, 22.0, 9.0);
  float shut = smoothstep(0.50, 0.70, fbm(uv * 9.0, 9.0, 6.0));
  float edge = big.x * 2.0 + shut * 0.10, crack = small.x * 2.0 + smoothstep(0.42, 0.60, fbm(uv * 13.0, 13.0, 7.0)) * 0.35;
  float a = big.z * 6.2831853;
  vec2 k = floor(vec2(cos(a), sin(a)) * 34.0 + 0.5);
  float fold = sin(6.2831853 * dot(k, uv) + (fbm(uv * 7.0, 7.0, 8.0) - 0.5) * 34.0 + w2.x * 16.0);
  float rope = pow(1.0 - abs(fold), 0.7) * smoothstep(0.35, 0.65, fbm(uv * 11.0, 11.0, 10.0));
  float grain = fbm(uv * 60.0, 60.0, 11.0);
  float lift = smoothstep(0.0, 0.10, edge) * 0.20 + smoothstep(0.0, 0.22, crack) * 0.22 + rope * 0.24 + grain * 0.42 - 0.06;
  gl_FragColor = vec4(sqrt(clamp(edge, 0.0, 1.0)), sqrt(clamp(crack, 0.0, 1.0)), clamp(lift, 0.0, 1.0), big.z);
}`;

export function bakeCrust(renderer, size) {
  const map = target(size, size, {
    type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: size > 1024 ? 12 : 4,
  });
  const pass = new Pass(BAKE), before = renderer.getRenderTarget();
  pass.render(renderer, map);
  renderer.setRenderTarget(before);
  pass.material.dispose();
  return map;
}
