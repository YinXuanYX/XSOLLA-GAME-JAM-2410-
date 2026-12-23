import * as THREE from 'three';
import { ATMOS } from './atmosphere.js';
import { detailTexture, slopeTexture } from './textures.js';

const c = (hex) => new THREE.Color(hex);

export const PALETTES = {
  dawn: {
    grassA: c(0x5f8a2c), grassB: c(0xb4b04a), rockA: c(0x8a7468), rockB: c(0xc9a888), rockC: c(0x6f7f8c), dirt: c(0x7a5a3e), snow: 0,
    marble: c(0xe9dfce), marbleDark: c(0xa99a88), leafA: c(0xe0604a), leafB: c(0xffc27a), pine: c(0x4c7a3c), glow: c(0xffc070),
    foliage: 'round', treeDensity: 1, grass: 1,
  },
  storm: {
    grassA: c(0x4c5030), grassB: c(0x8a7038), rockA: c(0x35364a), rockB: c(0x5b5468), rockC: c(0x6a4a44), dirt: c(0x2e2a34), snow: 0,
    marble: c(0x9b94a0), marbleDark: c(0x55505f), leafA: c(0xb8482c), leafB: c(0xe08a3c), pine: c(0x3a4a40), glow: c(0xff9a3c),
    foliage: 'round', treeDensity: 0.6, grass: 0.8,
  },
  night: {
    grassA: c(0x4a6a78), grassB: c(0x7a98a0), rockA: c(0x3e4a62), rockB: c(0x6c7c98), rockC: c(0x4a5a7a), dirt: c(0x3a4256), snow: 1,
    marble: c(0xb8c4d6), marbleDark: c(0x66738c), leafA: c(0x9cc8dc), leafB: c(0xe8f6ff), pine: c(0x4a7484), glow: c(0x7fe0ff),
    foliage: 'pine', treeDensity: 1, grass: 0.5,
  },
};

// Shared by every surface so one palette write recolours the world.
const U = {
  tDetail: { value: null }, tSlope: { value: null },
  uGrassA: { value: new THREE.Color() }, uGrassB: { value: new THREE.Color() },
  uRockA: { value: new THREE.Color() }, uRockB: { value: new THREE.Color() }, uRockC: { value: new THREE.Color() },
  uDirt: { value: new THREE.Color() }, uMarble: { value: new THREE.Color() }, uMarbleDark: { value: new THREE.Color() },
  uLeafA: { value: new THREE.Color() }, uLeafB: { value: new THREE.Color() }, uGlowCol: { value: new THREE.Color() },
  uLamps: { value: new Float32Array(16) },
  uLive: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uChase: { value: new THREE.Vector4(1, 1, 1, 1) },
  uSnow: { value: 0 }, uBlades: { value: 200 }, uDetail: { value: 0 },
};
const LINKS = { uGrassA: 'grassA', uGrassB: 'grassB', uRockA: 'rockA', uRockB: 'rockB', uRockC: 'rockC', uDirt: 'dirt', uMarble: 'marble', uMarbleDark: 'marbleDark', uGlowCol: 'glow' };

export function applyPalette(p, other = p, t = 0) {
  for (const [u, key] of Object.entries(LINKS)) U[u].value.lerpColors(p[key], other[key], t);
  const a = p.foliage === 'pine' ? p.pine : p.leafA, b = other.foliage === 'pine' ? other.pine : other.leafA;
  U.uLeafA.value.lerpColors(a, b, t);
  U.uLeafB.value.lerpColors(p.leafB, other.leafB, t);
  U.uSnow.value = p.snow + (other.snow - p.snow) * t;
}

// Fragment shaders only, for the derivatives.
const SLOPE = /* glsl */ `
uniform sampler2D tSlope;
// The slope of \`red\` times the red channel plus \`blue\` times the blue one, seen the way tri() sees them. Gone past \`far\` metres.
// Most of a wall faces one way, so a side that hardly shows is not read, and nor is anything far.
vec3 triSlope(vec3 p, vec3 n, float s, float red, float blue, float far) {
  vec3 w = pow(abs(n), vec3(5.0)); w = max(w / (w.x + w.y + w.z) - 0.07, 0.0); w /= w.x + w.y + w.z;
  vec3 q = p * s, dx = dFdx(q), dy = dFdy(q);
  float k = 1.0 - smoothstep(far * 0.55, far, distance(cameraPosition, vW));
  vec3 g = vec3(0.0); vec4 t;
  if (k > 0.0) {
    if (w.x > 0.0) { t = textureGrad(tSlope, q.zy, dx.zy, dy.zy); g.zy += (t.xy * red + t.zw * blue) * w.x; }
    if (w.y > 0.0) { t = textureGrad(tSlope, q.xz + 0.37, dx.xz, dy.xz); g.xz += (t.xy * red + t.zw * blue) * w.y; }
    if (w.z > 0.0) { t = textureGrad(tSlope, q.xy + 0.71, dx.xy, dy.xy); g.xy += (t.xy * red + t.zw * blue) * w.z; }
  }
  return g * (s * k);
}
`;

const COMMON = /* glsl */ `
uniform sampler2D tDetail;
uniform vec3 uGrassA, uGrassB, uRockA, uRockB, uRockC, uDirt, uMarble, uMarbleDark, uLeafA, uLeafB, uGlowCol;
uniform float uSnow, uDetail, uBlades;
uniform vec4 uLamps[4];
varying vec3 vW, vWN;
vec4 tri(vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
  return texture2D(tDetail, p.zy * s) * w.x + texture2D(tDetail, p.xz * s + 0.37) * w.y + texture2D(tDetail, p.xy * s + 0.71) * w.z;
}
vec3 grassTone(vec4 a, float fine) {
  vec3 g = mix(uGrassA, uGrassB, smoothstep(0.30, 0.72, a.r));
  return g * (0.72 + 0.5 * fine);
}
`;

const VERT_PARS = 'varying vec3 vW, vWN;\n';
const VERT_BODY = /* glsl */ `
#include <project_vertex>
{
  vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
  #endif
  vW = (modelMatrix * wp).xyz; vWN = normalize(mat3(modelMatrix) * wn);
}`;

// Each recipe sets `col`, `rough`, `metal`, `bump` (height, metres-ish) and `glow`. `slope` is relief whose steepness is
// known, from triSlope, and stays smooth up close where `bump` does not. With `shade: true`
// it sets `shade` instead of `bump`: the finished normal in world space.
// `colors: true` hands the mesh's vertex colours to the body as `vColor`. `sunlight` and `ambient` are how much of the
// sun and of the light from all around gets here, for places that know it beforehand.
const ROCK = /* glsl */ `
  vec4 a = tri(vW, n, 0.013);
  vec3 warped = vW + (a.rrb - 0.5) * vec3(9.0, 4.0, 9.0);
  vec4 b = tri(warped * vec3(1.0, 0.5, 1.0), n, 0.050), d = tri(vW, n, 0.23);
  float crack = mix(1.0, smoothstep(0.0, 0.16, b.g), smoothstep(0.42, 0.62, a.a * 0.5 + b.r * 0.5) * 0.8);
  float strata = 0.5 + 0.5 * sin(vW.y * 0.62 + a.r * 9.0 + b.a * 2.2);
  vec3 rock = mix(uRockA, uRockB, smoothstep(0.25, 0.75, a.r * 0.55 + strata * 0.45));
  rock = mix(rock, uRockC, smoothstep(0.55, 0.78, b.r) * 0.55);
  rock *= mix(0.62, 1.0, crack) * mix(0.80, 1.18, d.b) * mix(0.78, 1.14, d.r) * mix(0.88, 1.06, b.r);
  rock *= mix(0.50, 1.0, smoothstep(-0.95, 0.15, n.y));
  slope = triSlope(warped * vec3(1.0, 0.5, 1.0), n, 0.050, 1.5, 0.0, 320.0) * vec3(1.0, 0.5, 1.0) + triSlope(vW, n, 0.23, 0.42, 0.10, 150.0);
  bump = crack * 0.40;
  if (uDetail > 0.5) {
    vec4 grain = tri(warped + vec3(b.a, a.r, d.g) * 0.18, n, 0.74);
    float closeUp = 1.0 - smoothstep(32.0, 155.0, distance(cameraPosition, vW));
    float mineral = smoothstep(0.64, 0.82, grain.a) * smoothstep(0.44, 0.60, b.r);
    rock *= 1.0 + (grain.r - 0.5) * 0.55 * closeUp;
    rock += uRockB * mineral * 0.45 * closeUp;
    bump += (grain.r * 0.07 + mineral * 0.025) * closeUp;
  }
`;
const SURFACES = {
  terrain: { flat: 0.45, body: /* glsl */ `${ROCK}
    float lush = smoothstep(0.56, 0.74, n.y + (b.r - 0.5) * 0.42);
    float edge = smoothstep(0.40, 0.58, n.y + (b.r - 0.5) * 0.4) * (1.0 - lush);
    vec3 green = grassTone(tri(vW, vec3(0,1,0), 0.011), d.b);
    float moss = smoothstep(0.10, 0.6, n.y) * smoothstep(0.50, 0.66, a.r) * 0.7;
    col = mix(rock, green * 0.62, moss);
    col = mix(col, uDirt * (0.7 + 0.5 * d.b), edge * 0.8);
    vec3 top = mix(green * 0.80, vec3(0.80, 0.90, 1.0) * (0.84 + 0.2 * d.r), uSnow * smoothstep(0.32, 0.5, b.r * 0.6 + n.y * 0.4));
    col = mix(col, top, lush);
    col = mix(col, vec3(0.78, 0.88, 1.0), uSnow * smoothstep(0.35, 0.62, n.y + (b.r - 0.5) * 0.5) * 0.9);
    rough = mix(0.92, 0.98, lush); bump *= 1.0 - lush * 0.85; slope *= 1.0 - lush * 0.85;` },
  rock: { flat: 0.4, body: `${ROCK} col = mix(rock, uGrassA * 0.6, smoothstep(0.55, 0.9, n.y) * 0.5 * (1.0 - uSnow)); col = mix(col, vec3(0.78,0.88,1.0), uSnow * smoothstep(0.4, 0.7, n.y)); rough = 0.93;` },
  basaltRock: { flat: 0.5, body: `${ROCK} col = rock * 0.8; col = mix(col, uGrassB * 0.5, smoothstep(0.6, 0.9, n.y) * 0.6); rough = 0.75;` },
  cave: { flat: 0.45, body: /* glsl */ `${ROCK}
    col = rock * 0.85; rough = 0.62;
    float seam = tri(vW + (a.rrb - 0.5) * 8.0, n, 0.0095).g, where = smoothstep(0.46, 0.64, a.r);
    float vein = smoothstep(0.045, 0.0, seam) * where, aura = smoothstep(0.42, 0.0, seam) * where;
    vec3 hue = mix(vec3(0.06, 0.62, 0.95), vec3(0.50, 0.20, 0.95), smoothstep(0.35, 0.65, a.a));
    glow = hue * (vein * (1.1 + 0.4 * sin(uClock.x * 1.2 + vW.z * 0.05)) + aura * 0.13);
    glow += hue * 0.018 + vec3(0.010, 0.016, 0.034);
    col = mix(col, vec3(0.78, 0.88, 1.0), uSnow * smoothstep(0.62, 0.85, n.y) * 0.75);` },
  marble: { flat: 0, body: /* glsl */ `
    vec4 a = tri(vW, n, 0.021), b = tri(vW, n, 0.11), d = tri(vW, n, 0.42);
    float grime = smoothstep(0.38, 0.72, a.r * 0.6 + b.r * 0.4) ;
    col = mix(uMarble, uMarbleDark, grime * 0.55 + smoothstep(0.06, 0.0, abs(b.a - 0.5)) * 0.12);
    float crackle = smoothstep(0.0, 0.05, tri(vW, n, 0.035).g) ; col *= mix(1.0, mix(0.72, 1.0, crackle), smoothstep(0.45, 0.6, a.r)) * mix(0.93, 1.05, d.b);
    float streak = smoothstep(0.50, 0.80, texture2D(tDetail, vec2((abs(n.x) > abs(n.z) ? vW.z : vW.x) * 0.09, vW.y * 0.006)).r) * (1.0 - abs(n.y));
    col = mix(col, uMarbleDark * 0.55, streak * 0.55);
    float moss = smoothstep(0.35, 0.85, n.y) * smoothstep(0.45, 0.62, a.r) + smoothstep(0.62, 0.8, a.r) * 0.35;
    col = mix(col, mix(uGrassA * 0.7, vec3(0.82, 0.9, 1.0), uSnow), clamp(moss, 0.0, 1.0) * 0.75);
    rough = 0.58 + grime * 0.28; bump = b.r * 0.30 + d.r * 0.07 + d.b * 0.018;
    if (uDetail > 0.5) {
      float veins = tri(vW * vec3(0.55, 1.7, 0.8) + d.r * 0.16, n, 0.14).g;
      float quartz = (1.0 - smoothstep(0.0, 0.055, veins)) * (1.0 - smoothstep(20.0, 90.0, distance(cameraPosition, vW)));
      col = mix(col, uMarbleDark, quartz * 0.6);
      rough -= 0.2 * (1.0 - grime);
      bump = bump * 0.72 - quartz * 0.006;
    }` },
  statue: { flat: 0, body: /* glsl */ `
    vec4 a = tri(vW, n, 0.012), b = tri(vW, n, 0.055), d = tri(vW, n, 0.24);
    float grime = smoothstep(0.35, 0.7, a.r * 0.6 + b.r * 0.4);
    col = mix(uMarble, uMarbleDark, 0.18 + grime * 0.55) * vColor * 1.35;
    col *= mix(0.62, 1.05, smoothstep(0.0, 0.16, b.g)) * mix(0.88, 1.08, d.b);
    float streak = smoothstep(0.48, 0.80, texture2D(tDetail, vec2((abs(n.x) > abs(n.z) ? vW.z : vW.x) * 0.05, vW.y * 0.004)).r) * (1.0 - abs(n.y));
    col = mix(col, uMarbleDark * 0.5, streak * 0.5);
    col = mix(col, uGrassA * 0.65, smoothstep(0.45, 0.9, n.y) * smoothstep(0.4, 0.6, b.r) * 0.85);
    rough = 0.82; bump = b.r * 0.9 + d.r * 0.22 + d.b * 0.05;` },
  basalt: { flat: 0, body: /* glsl */ `
    vec4 a = tri(vW, n, 0.018), b = tri(vW, n, 0.09), d = tri(vW, n, 0.36);
    col = mix(uRockA, uRockB, smoothstep(0.3, 0.75, a.r)) * mix(0.72, 1.12, d.b) * mix(0.70, 1.0, smoothstep(0.0, 0.25, b.g));
    float tiers = smoothstep(0.42, 0.5, abs(fract(vW.y * 0.11 + a.r * 0.35) - 0.5));
    col *= 1.0 - tiers * 0.28;
    col = mix(col, uRockC, smoothstep(0.56, 0.75, b.r) * 0.35);
    float cap = smoothstep(0.7, 0.92, n.y);
    col = mix(col, uGrassB * 0.55, cap * smoothstep(0.42, 0.6, b.r) * 0.85);
    rough = mix(0.46, 0.8, cap) + d.b * 0.12; bump = b.r * 0.5 + d.r * 0.16 + d.b * 0.04;
    if (uDetail > 0.5) {
      vec4 rain = tri(vW * vec3(1.0, 0.18, 1.0) + d.b * 0.12, n, 0.68);
      float wet = smoothstep(0.38, 0.68, rain.r) * (1.0 - cap) * (1.0 - smoothstep(75.0, 220.0, distance(cameraPosition, vW)));
      rough = mix(rough, 0.21, wet);
      col *= 1.0 - 0.18 * wet;
      bump += rain.r * 0.038 * wet;
    }` },
  // Clean brass. A soft tarnish and fine scratches, never patches.
  gold: { flat: 0, body: `vec4 b = tri(vW, n, 0.09), d = tri(vW, n, 0.6); float tarnish = smoothstep(0.46, 0.78, b.r); col = mix(vec3(1.0, 0.63, 0.25), vec3(0.74, 0.44, 0.17), tarnish * 0.75); metal = 1.0; rough = 0.25 + tarnish * 0.20 + (d.b - 0.5) * 0.10; bump = d.b * 0.004; glow = vec3(1.0, 0.58, 0.22) * (1.0 - tarnish * 0.6) * (0.035 + 0.045 * uSnow);` },
  copper: { flat: 0, body: `vec4 b = tri(vW, n, 0.1), d = tri(vW, n, 0.5); float worn = smoothstep(0.38, 0.62, b.r + (1.0 - n.y) * 0.05); col = mix(vec3(0.86, 0.42, 0.22), vec3(0.20, 0.48, 0.42), worn); metal = 1.0 - worn * 0.75; rough = 0.3 + worn * 0.45; bump = d.b * 0.07;` },
  steel: { flat: 0, body: /* glsl */ `
    vec4 a = tri(vW, n, 0.045), b = tri(vW, n, 0.21), d = tri(vW, n, 0.85);
    float run = texture2D(tDetail, vec2((abs(n.x) > abs(n.z) ? vW.z : vW.x) * 0.31, vW.y * 0.021)).r * (1.0 - abs(n.y));
    float rust = smoothstep(0.52, 0.86, a.r * 0.30 + b.r * 0.26 + run * 0.46 + d.r * 0.16 + (d.b - 0.5) * 0.18);
    vec3 paint = mix(vec3(0.115, 0.125, 0.135), vec3(0.165, 0.180, 0.188), smoothstep(0.3, 0.7, b.r)) * (0.80 + 0.40 * d.b) * mix(0.72, 1.0, smoothstep(0.62, 0.40, run));
    col = mix(paint, mix(vec3(0.105, 0.045, 0.024), vec3(0.25, 0.105, 0.042), d.r), rust);
    metal = mix(0.55, 0.08, rust); rough = mix(0.36, 0.88, rust) + (d.b - 0.5) * 0.16; bump = d.r * 0.016 + rust * d.b * 0.035;` },
  bronze: { flat: 0, body: /* glsl */ `
    vec4 a = tri(vW, n, 0.06), b = tri(vW, n, 0.26), d = tri(vW, n, 1.1);
    float run = texture2D(tDetail, vec2((abs(n.x) > abs(n.z) ? vW.z : vW.x) * 0.4, vW.y * 0.026)).r * (1.0 - abs(n.y));
    float aged = smoothstep(0.50, 0.82, a.r * 0.34 + b.r * 0.34 + run * 0.42 + (d.b - 0.5) * 0.2);
    col = mix(mix(vec3(0.34, 0.185, 0.085), vec3(0.50, 0.29, 0.135), d.r), vec3(0.115, 0.165, 0.140), aged * 0.8);
    metal = mix(0.95, 0.35, aged); rough = mix(0.30, 0.74, aged) + (d.b - 0.5) * 0.14; bump = d.b * 0.012 + aged * d.r * 0.012;` },
  brass: { flat: 0, body: `vec4 b = tri(vW, n, 0.3), d = tri(vW, n, 1.3); float worn = smoothstep(0.42, 0.70, b.r); col = mix(vec3(0.92, 0.60, 0.24), vec3(0.24, 0.15, 0.08), worn * 0.85); metal = 1.0 - worn * 0.45; rough = 0.24 + worn * 0.4 + d.b * 0.10; bump = d.b * 0.012;` },
  glow: { flat: 0, body: `col = uGlowCol * 0.3; glow = uGlowCol * uGlowCol * 3.4 * (0.75 + 0.25 * sin(uClock.x * 1.7 + vW.y)); rough = 0.4;` },
  crystal: { flat: 0, body: /* glsl */ `
    vec4 b = tri(vW, n, 0.08), d = tri(vW, n, 0.4);
    float hue = smoothstep(0.35, 0.65, texture2D(tDetail, vW.xz * 0.004).r);
    vec3 tint = mix(vec3(0.08, 0.62, 0.95), vec3(0.55, 0.20, 0.95), hue);
    vec3 vd = normalize(cameraPosition - vW);
    float rim = pow(1.0 - abs(dot(vd, n)), 2.2);
    col = tint * 0.45 + 0.12; rough = 0.10 + d.b * 0.12; metal = 0.0;
    glow = tint * (0.28 + rim * 1.9 + smoothstep(0.55, 0.8, b.r) * 0.8) * (0.85 + 0.15 * sin(uClock.x * 1.3 + vW.x * 0.2)); bump = b.g * 0.12;` },
  thorn: { flat: 0, body: /* glsl */ `
    vec3 vd = normalize(cameraPosition - vW); float rim = pow(1.0 - abs(dot(vd, n)), 2.0);
    float pulse = 0.65 + 0.35 * sin(uClock.x * 3.4 + vW.x * 0.3);
    col = vec3(0.018, 0.010, 0.022); rough = 0.22; metal = 0.3;
    glow = vec3(1.0, 0.07, 0.26) * (rim * 2.6 + 0.10) * pulse;` },
  bark: { flat: 0.3, body: `vec4 b = tri(vW * vec3(3.0, 0.7, 3.0), n, 0.16); col = mix(vec3(0.20, 0.13, 0.10), vec3(0.42, 0.31, 0.24), b.r) * (1.0 - uSnow * 0.25); rough = 0.95; bump = b.g * 0.2;` },
};

const cache = new Map();

// Adds a surface with its own textures. `uniforms` is built on first use and the mesh's uv reaches the body as `vS`.
export function registerSurface(kind, recipe) { SURFACES[kind] = recipe; }

// A material shared by instanced and plain meshes makes three re-resolve its program on every
// switch, so each use gets its own copy.
// `held` is for a thing that moves with the eye: its texture sticks to it and not to the world.
export function surface(kind, instanced = false) {
  const held = instanced === 'held', key = held ? `${kind}~` : instanced ? `${kind}*` : kind;
  if (cache.has(key)) return cache.get(key);
  const recipe = SURFACES[kind];
  if (!recipe) throw new Error(`Unknown surface "${kind}"`);
  U.tDetail.value = detailTexture();
  U.tSlope.value = slopeTexture();
  const m = new THREE.MeshStandardMaterial({ vertexColors: kind === 'statue' || Boolean(recipe.colors) });
  m.userData.kind = kind;
  const own = m.userData.own = recipe.uniforms?.(), pars = own ? 'varying vec2 vS;\n' : '';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, ATMOS, own);
    shader.vertexShader = VERT_PARS + pars + shader.vertexShader.replace('#include <project_vertex>', VERT_BODY + (own ? '\nvS = uv;' : '') + (held ? '\nvW = transformed;' : ''));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${held ? '#define cameraPosition vec3(0.0, 0.0, 24.0)\n' : ''}${COMMON}${recipe.body?.includes('slope') ? SLOPE : ''}${pars}${recipe.pars ?? ''}`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', /* glsl */ `
        vec4 diffuseColor = vec4(1.0);
        vec3 n = normalize(vWN), col = vec3(0.5), glow = vec3(0.0); vec3 slope = vec3(0.0); float rough = 0.9, metal = 0.0, bump = 0.0; ${recipe.shade ? 'vec3 shade = n;' : ''}
        #ifdef DOUBLE_SIDED
          if (!gl_FrontFacing) n = -n;
        #endif
        { ${recipe.body} }`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = col;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          float near = smoothstep(320.0, 30.0, length(vViewPosition));
          ${recipe.flat ? `vec3 facet = normalize(cross(px, py)); normal = normalize(mix(normal, dot(facet, normal) < 0.0 ? -facet : facet, ${recipe.flat.toFixed(2)} * smoothstep(0.75, 0.5, n.y)));` : ''}
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          vec3 g = sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2);
          normal = normalize(abs(det) * normal - g * near);
          ${recipe.body.includes('slope') ? 'normal = normalize(normal - mat3(viewMatrix) * (slope - dot(slope, n) * n) * near);' : ''}
          ${recipe.shade ? 'normal = normalize(mat3(viewMatrix) * shade);' : ''}
        }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = glow;')
      .replace('#include <lights_fragment_begin>', recipe.sunlight ? THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `$& directLight.color *= ${recipe.sunlight};`) : '#include <lights_fragment_begin>')
      .replace('#include <aomap_fragment>', recipe.ambient ? `reflectedLight.indirectDiffuse *= ${recipe.ambient}; reflectedLight.indirectSpecular *= ${recipe.ambient};` : '#include <aomap_fragment>')
      .replace('#include <opaque_fragment>', /* glsl */ `
        if (uDetail > 0.5 && length(vViewPosition) < 165.0) {
          vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
          for (int i = 0; i < 4; i++) {
            vec4 lamp = uLamps[i];
            vec3 ray = lamp.xyz - vW;
            float d2 = dot(ray, ray);
            if (d2 >= 900.0 || lamp.w == 0.0) continue;
            vec3 L = ray * inversesqrt(max(0.01, d2));
            float diffuse = max(dot(worldNormal, L), 0.0);
            vec3 H = normalize(L + normalize(cameraPosition - vW));
            float spec = pow(max(dot(worldNormal, H), 0.0), 20.0) * (1.0 - rough);
            vec3 tint = lamp.w < 0.0 ? vec3(1.0, 0.07, 0.10) : vec3(0.06, 0.46, 1.0);
            float strength = (1.0 - smoothstep(144.0, 900.0, d2)) * abs(lamp.w) / (1.0 + 0.033 * d2);
            outgoingLight += tint * (col * diffuse * 3.2 + spec * 0.65) * strength;
          }
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `surface-${held ? key : kind}`;
  cache.set(key, m);
  return m;
}

// How strongly the sign around a world point is lit. uLive holds the centre and power of each sign that is on.
export const LIVE_GLSL = /* glsl */ `
uniform vec4 uLive[4];
float livePower(vec3 p) {
  float k = 0.0;
  for (int i = 0; i < 4; i++) { vec3 d = p - uLive[i].xyz; if (dot(d, d) < 1600.0) k = max(k, uLive[i].w); }
  return k;
}
`;
export const surfaceUniforms = U;
export { COMMON as SURFACE_GLSL };
