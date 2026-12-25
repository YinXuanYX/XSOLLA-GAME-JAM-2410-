import * as THREE from 'three';
import { registerSurface, surface } from '../../../render/surfaces.js';
import { M } from './kit.js';
import { RANGE, STAINED_GLSL, SUN_GLSL } from './daylight.js';
import { registerLight } from '../../../render/light.js';
import { liteMaterial } from './lite.js';
import { GROUND, HALL, KITCHEN, LOFT, PARLOUR, UP } from './plan.js';
import { LAYER as L, MOST } from './stuff.js';

const blank = new THREE.DataTexture(new Uint8Array([90, 84, 78, 0]), 1, 1);
blank.needsUpdate = true;
const none = new THREE.DataArrayTexture(new Uint8Array(4 * 16).fill(200), 1, 1, 16);
none.needsUpdate = true;
// The stack of materials and the light picture. decor.js fills them in, and every room shares them. `uEye` is how far the
// eye has opened, for Low, whose picture cannot hold anything brighter than white.
export const shared = { tStuff: { value: none }, tBaked: { value: blank }, tArt: { value: null }, uEye: { value: 1 } };

// Reads what each face is made of from its corners. \`gBaked\` is how much sun the light picture saw here, \`gStain\` the colour
// of glass on its way, \`gShut\` how closed in the place is.
const PARS = /* glsl */ `
varying vec4 vMat, vTint; varying vec2 vLight;
uniform mediump sampler2DArray tStuff; uniform sampler2D tBaked, tArt; uniform vec3 uBoxMin, uBoxMax, uBoxAt; uniform float uMirror;
float gBaked, gShut; vec3 gStain;
${SUN_GLSL} ${STAINED_GLSL}
float shadowReach(vec4 c) { vec3 q = c.xyz / c.w; vec2 e = abs(q.xy - 0.5); return smoothstep(0.495, 0.43, max(e.x, e.y)) * step(q.z, 1.0); }
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  #define sunHere(baked) mix(baked, 1.0, shadowReach(vDirectionalShadowCoord[0]))
#else
  #define sunHere(baked) (baked)
#endif
float hs1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hs2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Share of a pixel \`w\` wide that lies within \`half_\` of a line every \`step_\` metres.
float ruled(float x, float step_, float half_, float w) { float d = abs(fract(x / step_ + 0.5) - 0.5) * step_; return smoothstep(half_ + w, max(0.0, half_ - w), d) * min(1.0, half_ * 2.0 / max(w, 1e-4) + 0.25); }
// Tiles in rows: distance to the joint, and a number of the tile's own.
vec2 tiled(vec2 s, vec2 size, float shift) { float row = floor(s.y / size.y); vec2 p = vec2(s.x / size.x + shift * mod(row, 2.0), s.y / size.y), i = floor(p), f = (p - i) * size, e = min(f, size - f); return vec2(min(e.x, e.y), hs2(i + 7.0)); }
// Raised fields set into a wooden wall: how high it stands there.
float fielded(vec2 s, float wide, float high) { vec2 q = vec2(abs(fract(s.x / wide) - 0.5) * wide, abs(s.y - high * 0.54)), h = vec2(wide * 0.5 - 5.0, high * 0.5 - 13.0), e = h - q; float d = min(e.x, e.y); return d < 0.0 ? 1.0 : d < 0.7 ? 1.0 - d / 0.7 : d < 1.5 ? 0.0 : d < 5.5 ? (d - 1.5) / 5.5 : 0.75; }
// How high a face stands at a place on it, in metres.
float rise(int kind, vec2 s, float size, vec2 span, float layer, float deep) {
  float h = texture(tStuff, vec3(s / span, layer)).a * deep;
  if (kind == ${M.PANEL}) { if (size < 20.0) { float d = abs(fract(s.x / size + 0.5) - 0.5) * size; h += smoothstep(0.0, 0.42, d) * 0.40 - smoothstep(0.75, 0.55, d) * 0.12 * step(0.45, d); } else if (size < 100.0) h += fielded(s, size, size < 35.0 ? 74.0 : 66.0) * 0.8; }
  if (kind == ${M.TILE} && size != 1.0) { vec2 t = size < 0.5 ? tiled(s, vec2(15.0, 7.5), 0.5) : tiled(s, vec2(34.0), 0.0); h += smoothstep(0.10, 0.50, t.x) * 0.30; }
  if (kind == ${M.STONE} && size > 0.5) { vec2 t = tiled(s, vec2(74.0, 48.0), 0.37); h += smoothstep(0.3, 1.6, t.x) * 0.7; }
  return h;
}`;

const BODY = /* glsl */ `
  int kind = int(vMat.x + 0.5); float seed = vMat.y / 255.0, polish = vMat.z / 255.0, size = floor(vMat.w + 0.5);
  vec3 tint = vTint.rgb * vTint.rgb, ray = vW - cameraPosition; float dist = length(ray); vec3 v = ray / dist; vec2 s = vS, sx = dFdx(vS), sy = dFdy(vS); float spot = max(length(sx), length(sy));
  float layer = ${L.smooth}.0, deep = 0.03; vec2 span = vec2(50.0); rough = 0.6;
  if (kind == ${M.PAINT}) { layer = ${L.plaster}.0; span = vec2(42.0); deep = 0.07; rough = mix(0.90, 0.30, polish); }
  else if (kind == ${M.BOARDS}) { layer = ${L.boards}.0; span = vec2(size * 8.0, size * 32.0); deep = 0.42; rough = mix(0.72, 0.17, polish); }
  else if (kind == ${M.WOOD}) { layer = ${L.wood}.0; span = vec2(34.0, 120.0); s += seed * vec2(97.0, 311.0); deep = 0.05; rough = mix(0.76, 0.20, polish); }
  else if (kind == ${M.CLOTH}) { layer = size > 0.5 ? ${L.gingham}.0 : ${L.weave}.0; span = vec2(size > 0.5 ? 26.0 : 15.0); deep = 0.12; rough = 0.94; }
  else if (kind == ${M.RUG}) { layer = size > 1.5 ? ${L.runner}.0 : size > 0.5 ? ${L.rug}.0 : ${L.wool}.0; span = vec2(size > 0.5 ? 1.0 : 30.0); deep = 0.30; rough = 0.98; }
  else if (kind == ${M.PAPER}) { layer = ${L.paper}.0; span = vec2(40.0); s += seed * 53.0; deep = 0.04; rough = mix(0.90, 0.42, polish); }
  else if (kind == ${M.GLOSS}) { s += seed * 31.0; rough = mix(0.55, 0.10, polish); }
  else if (kind == ${M.LACQUER}) { rough = 0.045; deep = 0.004; }
  else if (kind == ${M.METAL}) { layer = ${L.metal}.0; span = vec2(34.0); s += seed * 61.0; deep = 0.02; metal = 1.0; rough = size > 0.5 ? 0.03 : mix(0.62, 0.20, polish); }
  else if (kind == ${M.TILE}) { if (size > 0.5 && size < 1.5) { layer = ${L.encaustic}.0; span = vec2(44.0); deep = 0.16; } rough = mix(0.6, 0.12, polish); }
  else if (kind == ${M.STONE}) { layer = ${L.stone}.0; span = vec2(96.0); s += seed * 80.0; deep = 0.12; rough = mix(0.90, 0.14, polish); }
  else if (kind == ${M.LEAF}) { layer = ${L.leaf}.0; span = vec2(1.0); deep = 0.10; rough = 0.46; }
  else if (kind == ${M.PANEL}) { layer = size > 100.0 ? ${L.wallpaper}.0 : ${L.plaster}.0; span = vec2(size > 100.0 ? 62.0 : 42.0); deep = size > 100.0 ? 0.06 : 0.05; rough = mix(0.90, 0.34, polish); }
  else if (kind == ${M.BRICK}) { layer = ${L.brick}.0; span = vec2(72.0); deep = 0.9; rough = 0.95; }
  vec4 t = texture(tStuff, vec3(s / span, layer)); vec3 share = t.rgb * t.rgb * ${MOST.toFixed(1)}; col = tint * share;
  // Under a coat of paint the grain hardly shows.
  if (kind == ${M.WOOD} && size > 0.5) col = tint * mix(vec3(1.0), share, 0.28);
  float fine = 1.0 - smoothstep(0.02, 0.10, spot); vec4 grain = texture2D(tDetail, s * 0.19), broad = texture2D(tDetail, vS * 0.0063 + seed);
  // Up close the pictures run out of detail, so a finer grain takes over.
  col *= 1.0 + (grain.b - 0.5) * 0.24 * fine * (kind == ${M.LACQUER} || kind == ${M.GLOSS} || kind == ${M.METAL} ? 0.15 : 1.0);
  if (kind == ${M.BOARDS} || kind == ${M.TILE} || kind == ${M.WOOD} || kind == ${M.STONE} || kind == ${M.GLOSS}) rough = clamp(rough + (broad.r - 0.5) * 0.30 * polish + (grain.r - 0.5) * 0.10 * polish, 0.04, 1.0);
  if (kind == ${M.PANEL} && size < 20.0) col *= 1.0 - 0.55 * ruled(vS.x, size, 0.16, spot);
  else if (kind == ${M.TILE} && size < 0.5) { vec2 k = tiled(vS, vec2(15.0, 7.5), 0.5); float joint = smoothstep(0.34, 0.16, k.x) * smoothstep(2.4, 0.6, spot); col *= 0.90 + 0.16 * k.y; col = mix(col, vec3(0.42, 0.40, 0.35), joint); rough = mix(rough, 0.9, joint); }
  else if (kind == ${M.TILE} && size > 1.5) { vec2 k = tiled(vS, vec2(34.0), 0.0), id = floor(vS / 34.0); float dark = mod(id.x + id.y, 2.0), joint = smoothstep(0.40, 0.20, k.x); col = mix(col, vec3(0.070, 0.115, 0.095), dark) * (0.90 + 0.18 * k.y) * (0.92 + 0.16 * broad.r); col = mix(col, vec3(0.24, 0.22, 0.19), joint); rough = mix(rough, 0.9, joint); }
  else if (kind == ${M.STONE} && size > 0.5) { vec2 k = tiled(vS, vec2(74.0, 48.0), 0.37); col *= (0.82 + 0.3 * k.y) * mix(0.42, 1.0, smoothstep(0.2, 1.3, k.x)); }
  else if (kind == ${M.PAPER} && size > 0.5) col *= 0.80 + 0.22 * hs1(floor(vS.x * 5.0) + seed * 91.0) * smoothstep(0.5, 0.05, spot) + 0.10 * smoothstep(0.05, 0.5, spot);
  else if (kind == ${M.ART}) { vec2 cell = vec2(mod(size, 4.0), floor(size / 4.0)); col = texture2D(tArt, (cell + clamp(vec2(vS.x, 1.0 - vS.y), 0.006, 0.994)) / 4.0).rgb; col *= col * (0.9 + 0.2 * share.r); rough = 0.75; }
  if (kind == ${M.GLOW}) { glow = tint * size * 0.4; glow *= min(1.0, 1.7 / max(glow.r, max(glow.g, glow.b))); col = tint * 0.2; }
  // Which way the pattern runs, in the world. Flat faces give the same answer in every pixel.
  vec3 px = dFdx(vW), py = dFdy(vW), ry = cross(py, n), rx = cross(n, px); float det = dot(px, ry);
  if (fine > 0.0 || dist < 160.0) if (abs(det) > 1e-9) {
    vec3 du = (ry * sx.x + rx * sy.x) / det, dv = (ry * sx.y + rx * sy.y) / det; float e = max(0.05, spot * 0.8), here = rise(kind, s, size, span, layer, deep);
    if (kind == ${M.PANEL} || kind == ${M.TILE} || kind == ${M.STONE}) here = rise(kind, vS, size, span, layer, deep), s = vS;
    slope = (du * (rise(kind, s + vec2(e, 0.0), size, span, layer, deep) - here) + dv * (rise(kind, s + vec2(0.0, e), size, span, layer, deep) - here)) / e * smoothstep(1.6, 0.25, spot);
  }
  vec4 lit = texture2D(tBaked, vLight); vec3 around = lit.rgb * lit.rgb * ${RANGE.toFixed(1)}; around = around / (1.0 + 0.20 * max(0.0, dot(around, vec3(0.33)) - 2.2)) + vec3(0.110, 0.098, 0.088); gBaked = lit.a; gStain = throughGlass(vW, SUN_DIR, 0.5);
  // Relief catches light from the side it leans to. The picture only knows the flat face, so its slopes are shaded by hand.
  around *= 1.0 - 0.30 * clamp(dot(slope, vec3(0.3, 0.7, 0.5)), -0.8, 0.8); gShut = clamp(dot(around, vec3(0.33)) * 0.55, 0.0, 1.3); if (kind == ${M.METAL}) gShut = 0.40 + 0.6 * gShut; if (kind == ${M.LACQUER}) gShut = 2.2 + 0.9 * gShut;
  if (kind != ${M.GLOW}) glow += col * (1.0 - metal) * around / 3.14159265;`;

const VARY = 'attribute vec4 aMat, aCol; attribute vec2 aLight;\nvarying vec4 vMat, vTint; varying vec2 vLight;\n';
// Mirrors show the room itself. Its picture was taken from the middle, so the ray is first followed to the walls.
const BOXED = THREE.ShaderChunk.envmap_physical_pars_fragment
  .replace('#ifdef USE_ENVMAP', '#ifdef USE_ENVMAP\nvec3 boxed(vec3 r) { vec3 t = max((uBoxMax - vW) / r, (uBoxMin - vW) / r); return mix(r, vW + r * max(0.0, min(min(t.x, t.y), t.z)) - uBoxAt, uMirror); }')
  .replace('vec4 envMapColor = textureCubeUV( envMap, reflectVec, roughness );', 'vec4 envMapColor = textureCubeUV( envMap, normalize( boxed( reflectVec ) ), roughness ) * uMirror;');

export const recipe = {
  flat: 0, uniforms: () => shared, pars: PARS, body: BODY, sunlight: 'gStain * sunHere(gBaked)', ambient: 'gShut',
};

// The box each room's mirrors fold their picture onto, and where that picture is taken from.
export const BOXES = {
  loft: { ...LOFT, eye: [30, UP + 84, -300] }, stairs: { min: [-230, 0, LOFT.min[2]], max: [230, LOFT.max[1], -500], eye: [0, 200, -760] }, hall: { ...HALL, eye: [-250, 66, -940] },
  kitchen: { ...KITCHEN, eye: [-560, 104, -1230] }, parlour: { ...PARLOUR, eye: [-790, 92, -1650] }, garden: { min: [-3000, GROUND, -5400], max: [1500, 1600, -2060], eye: [-880, 90, -2200] },
};

const made = new Map(), lite = new Map();
export const onLow = (flat) => { if (!lite.has(flat)) lite.set(flat, liteMaterial(flat, shared)); return lite.get(flat); };
// One material for each room, because each room mirrors itself. They all share one program.
export function roomMaterial(name, room) {
  if (made.has(name)) return made.get(name);
  const kind = `hs_${name}`, own = { uBoxMin: { value: new THREE.Vector3(...room.min) }, uBoxMax: { value: new THREE.Vector3(...room.max) }, uBoxAt: { value: new THREE.Vector3(...(room.eye ?? room.min.map((v, i) => (v + room.max[i]) / 2))) }, uMirror: { value: 0 } };
  registerSurface(kind, recipe);
  registerLight(kind, 'vec3(1.0)', { make: onLow });
  const m = surface(kind), before = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, own);
    shader.vertexShader = VARY + shader.vertexShader.replace('vS = uv;', 'vS = uv; vMat = aMat; vTint = aCol; vLight = aLight;');
    // Light from all around comes from the light picture alone, so what is left of it here is what mirrors show.
    shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', BOXED).replace('reflectedLight.indirectDiffuse *= gShut;', 'reflectedLight.indirectDiffuse *= 0.0;');
  };
  m.customProgramCacheKey = () => 'surface-house';
  m.userData.room = own;
  made.set(name, m);
  return m;
}
