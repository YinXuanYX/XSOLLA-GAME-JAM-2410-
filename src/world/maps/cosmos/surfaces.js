import * as THREE from 'three';
import { surface } from '../../../render/surfaces.js';
import { VOLUME_GLSL } from '../skyline/glows.js';
import { CORE } from './hall.js';
import { HUES, M } from './kit.js';
import { BOW } from './route.js';

// The light every lamp throws, and the beat of the reactor. Filled in by the decor when a level is drawn.
const own = { tLight: { value: null }, uLightMin: { value: new THREE.Vector3() }, uLightSize: { value: new THREE.Vector3(1, 1, 1) }, uCore: { value: 0 } };
export const REACTOR = own.uCore;
// For whoever draws with a shader of its own and still wants to be lit by the lamps.
export const lampUniforms = own, LAMPS_GLSL = VOLUME_GLSL;
export const setLamps = (volume) => { for (const key in volume) own[key].value = volume[key].value; };

const vec3 = (v) => `vec3(${v.map((x) => x.toFixed(3)).join(', ')})`;
// Light of the reactor, and light from all round inside the ship. lite.js works out the same for each corner on Low.
const CORE_GLSL = /* glsl */ `
uniform float uCore;
vec3 coreLight(vec3 p, vec3 n) {
  vec3 q = vec3(${CORE.x.toFixed(1)}, clamp(p.y, ${CORE.bottom.toFixed(1)}, ${CORE.top.toFixed(1)}), ${CORE.z.toFixed(1)}) - p; float d = dot(q, q); if (d > 26000.0) return vec3(0.0);
  return mix(vec3(0.62, 0.20, 1.0), vec3(0.16, 0.72, 1.0), clamp(p.y / 95.0, 0.0, 1.0)) * (0.25 + 0.75 * max(0.0, dot(n, q) / sqrt(d))) * uCore * 2300.0 / (d + 600.0) * (1.0 - d / 26000.0);
}
// Light from all round inside the ship: cool in the hangar, green and violet up in the galleries, hot at the back.
vec3 indoors(vec3 p, vec3 n) {
  float a = smoothstep(${(BOW - 300).toFixed(1)}, ${(BOW - 345).toFixed(1)}, p.z), b = smoothstep(${(CORE.z + 135).toFixed(1)}, ${(CORE.z + 100).toFixed(1)}, p.z);
  return mix(mix(vec3(0.112, 0.120, 0.140), vec3(0.066, 0.108, 0.150), a), vec3(0.112, 0.070, 0.158), b) * (0.62 + 0.38 * n.y * n.y + 0.22 * n.y);
}`;

const PARS = /* glsl */ `
varying vec4 vMat, vCol; ${VOLUME_GLSL} ${CORE_GLSL}
float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hue(float slot) { ${HUES.slice(1).map((c, i) => `if (slot < ${i + 1}.5) return ${i ? '' : 'slot < 0.5 ? vCol.rgb : '}${vec3(c)};`).join(' ')} return vec3(1.0); }
// Share of a pixel w wide that a stripe from lo to hi covers, repeating every unit.
float stripe(float x, float w, float lo, float hi) { w = max(w, 1e-4); float a = x - 0.5 * w, b = x + 0.5 * w, k = hi - lo; return (floor(b) * k + clamp(fract(b) - lo, 0.0, k) - floor(a) * k - clamp(fract(a) - lo, 0.0, k)) / w; }
// Plates in rows, no two rows alike and some cut in two. x: metres to the nearest seam, y and z: numbers of its own.
vec3 plates(vec2 p, vec2 size, float seed) {
  float row = floor(p.y / size.y), x = p.x / size.x + h1(row * 3.7 + seed * 91.7) * 7.0, id = floor(x), r = h2(vec2(id, row) + seed * 13.0);
  vec2 q = vec2((x - id) * size.x, p.y - row * size.y), s = size; float cut = (0.28 + 0.44 * fract(r * 7.3)), part = 0.0;
  if (r > 0.42) { if (q.x > cut * s.x) { q.x -= cut * s.x; s.x *= 1.0 - cut; part = 0.37; } else s.x *= cut; }
  if (fract(r * 5.1) > 0.58) { if (q.y > 0.5 * s.y) { q.y -= 0.5 * s.y; part += 0.19; } s.y *= 0.5; }
  vec2 e = min(q, s - q); float k = h2(vec2(id + part, row + part * 3.0) + seed * 5.0); return vec3(min(e.x, e.y), k, fract(k * 57.31));
}`;

const BODY = /* glsl */ `
  int kind = int(vMat.x + 0.5); float seed = vMat.y, gain = vMat.z, slot = floor(vCol.a * 8.0 + 0.5), inside = step(vMat.w, -0.0001), t = uClock.x;
  vec3 ray = vW - cameraPosition, tint = vCol.rgb; float dist = length(ray); vec3 v = ray / dist; float look = clamp(-dot(v, n), 0.0, 1.0);
  vec2 sx = dFdx(vS), sy = dFdy(vS), px = max(abs(sx), abs(sy)) + 1e-4; float spot = max(px.x, px.y), close = 1.0 - smoothstep(90.0, 230.0, dist);
  vec4 broad = texture2D(tDetail, vS * 0.019 + seed * 7.0), fine = vec4(0.5), run = texture2D(tDetail, vec2(vS.x * 0.012 + seed, vS.y * 0.17));
  if (close > 0.0) fine = mix(vec4(0.5), textureGrad(tDetail, vS * 0.27 + seed * 3.0, sx * 0.27, sy * 0.27), close);
  float worn = smoothstep(0.52, 0.76, broad.r * 0.55 + run.a * 0.30 + fine.r * 0.30);
  bool lamp = false; vec3 sheen = vec3(1.0); col = tint; rough = 0.5;
  if (kind == ${M.PLATE} || kind == ${M.PANEL} || kind == ${M.METAL}) {
    vec2 size = kind == ${M.PLATE} ? vec2(15.0, 8.4) : kind == ${M.PANEL} ? vec2(10.4, 6.6) : vec2(4.6, 2.8);
    vec3 a = plates(vS, size, seed), b = vec3(1.0, 0.5, 0.5); if (close > 0.0) b = plates(vS + 3.3, size * vec2(0.29, 0.34), seed + 0.31);
    float few = step(0.62, a.z), seam = smoothstep(0.055 + spot, 0.02, a.x) * smoothstep(1.6, 0.3, spot), small = smoothstep(0.03 + spot, 0.01, b.x) * close * few, lip = smoothstep(0.40, 0.08, a.x) * (1.0 - seam) * close;
    float tone = (kind == ${M.METAL} ? 0.68 + 0.52 * a.y : 0.90 + 0.18 * a.y) * mix(1.0, 0.91 + 0.18 * b.y, close * few);
    col *= tone * mix(1.07, kind == ${M.PANEL} ? 0.80 : 0.68, worn) * (0.86 + 0.28 * fine.b); col += tint * lip * (0.20 + 0.5 * fine.r) * 0.55;
    col *= 1.0 - 0.52 * seam - 0.26 * small; bump = -seam * 0.10 - small * 0.03 + step(0.5, fract(a.z * 7.0)) * 0.035 + fine.r * 0.012 * close;
    metal = kind == ${M.PANEL} ? 0.12 : kind == ${M.METAL} ? 0.62 : 0.38; rough = (kind == ${M.PANEL} ? 0.46 : 0.40) + 0.26 * worn + 0.10 * fine.r;
    if (kind == ${M.PLATE} && a.z > 0.80) col *= mix(vec3(1.0), vec3(1.10, 0.98, 0.86), 0.7);
    if (kind == ${M.PANEL}) {
      // Slats in some of them.
      if (a.y > 0.86) { float s = stripe(vS.y / 0.42, px.y / 0.42, 0.0, 0.42); col *= mix(1.0, 0.34, s * step(0.4, a.x)); bump -= s * 0.04 * close * step(0.4, a.x); }
    }
    // Little lights on the plating. They are what tells you how big the ship is.
    if (kind == ${M.PLATE} && inside < 0.5) { vec2 c = vS / vec2(2.9, 2.15), id = floor(c), f = abs(c - id - 0.5) * vec2(2.9, 2.15); float on = step(0.945, h2(id + seed * 31.0)) * step(0.30, h2(floor(id / 9.0) + seed * 7.0)); vec2 e = smoothstep(vec2(0.52, 0.20) + px, vec2(0.52, 0.20) - px * 0.5, f); glow += mix(vec3(1.0, 0.72, 0.42), vec3(0.45, 0.85, 1.0), step(0.8, h2(id + 9.0))) * on * e.x * e.y * 2.3; }
  } else if (kind == ${M.WINDOW}) {
    vec2 size = vec2(vMat.z, abs(vMat.w)), c = vS / size, w = px / size, id = floor(c), f = c - id; float r = h2(id + seed * 53.0), deck = h1(id.y * 1.7 + seed * 19.0), block = h2(floor(id / vec2(7.0, 2.0)) + seed * 3.0);
    vec2 lo = smoothstep(vec2(0.17, 0.30) - w, vec2(0.17, 0.30) + w, f), hi = smoothstep(vec2(0.83, 0.74) + w, vec2(0.83, 0.74) - w, f); float hole = lo.x * lo.y * hi.x * hi.y; hole = mix(hole, 0.29, clamp(max(w.x, w.y) * 1.4 - 0.5, 0.0, 1.0));
    float lit = step(r, 0.16 + 0.60 * step(0.45, block)) * step(0.14, deck) * (0.45 + 0.75 * fract(r * 13.0)); lit = mix(lit, 0.26, clamp(max(w.x, w.y) - 0.55, 0.0, 1.0));
    float belt = stripe(c.y, w.y, 0.0, 0.09); col = tint * (0.72 + 0.5 * broad.r) * mix(1.1, 0.7, worn) * (1.0 - 0.45 * belt); col = mix(col, vec3(0.012, 0.016, 0.022), hole); rough = mix(0.48, 0.10, hole); metal = 0.3;
    vec3 warm = mix(vec3(1.0, 0.70, 0.40), vec3(0.42, 0.82, 1.0), step(0.84, fract(r * 29.0))); glow = warm * lit * hole * (0.75 + 0.35 * f.y) * 1.35; bump = -hole * 0.05 * close;
  } else if (kind == ${M.DECK}) {
    vec3 a = plates(vS, vec2(6.0, 6.0), 0.17); float seam = smoothstep(0.07 + spot, 0.03, a.x) * smoothstep(1.6, 0.3, spot);
    vec2 g = abs(fract(vS / 0.55) - 0.5); float grip = smoothstep(0.30, 0.20, g.x + g.y) * close * (1.0 - smoothstep(0.03, 0.12, spot));
    col *= (0.82 + 0.32 * a.y) * mix(1.08, 0.76, worn) * (1.0 - 0.6 * seam) * (1.0 + 0.22 * grip); rough = 0.26 + 0.34 * worn + 0.12 * a.z; metal = 0.45; bump = -seam * 0.06 + grip * 0.012 + fine.r * 0.006;
    if (gain > -50.0) {
      // A lane of arrows of light, running the way you fly.
      float m = vS.y - gain, q = fract((vS.x + abs(m) * 0.95) / 15.0 - t * 0.85), bar = smoothstep(0.0, 0.02, q) * smoothstep(0.24, 0.20, q) * smoothstep(4.7 + spot, 4.7 - spot, abs(m)), edge = smoothstep(0.16 + spot, 0.10, abs(abs(m) - 6.0));
      glow = vec3(1.0, 0.56, 0.14) * bar * (0.55 + 1.3 * smoothstep(0.24, 0.0, q)) + vec3(0.05, 0.60, 0.80) * edge * 1.1;
      float bay = smoothstep(0.14 + spot, 0.07, abs(abs(abs(m) - 13.0) - 5.4)) * step(0.10, fract(vS.x / 4.0)); col = mix(col, vec3(0.62, 0.42, 0.10), bay * 0.55 * (1.0 - worn * 0.6));
    }
  } else if (kind == ${M.GLOW}) {
    vec3 c = hue(slot); float beat = seed > 1.0 ? 0.42 + 1.5 * pow(1.0 - fract(-vW.z / seed - t * 1.35), 5.0) : 1.0; glow = mix(c, vec3(1.0), 0.10 + 0.26 * pow(look, 3.0)) * gain * beat; col = c * 0.1; rough = 0.3; lamp = true;
  } else if (kind == ${M.HAZARD}) {
    float s = stripe((vS.x + vS.y) / 2.4, (px.x + px.y) / 2.4, 0.0, 0.5); col = mix(vec3(0.030, 0.031, 0.036), tint, s) * mix(1.1, 0.5, worn); rough = 0.55; metal = 0.1; glow = tint * s * 0.05;
  } else if (kind == ${M.VENT}) {
    float s = stripe(vS.y / 0.5, px.y / 0.5, 0.0, 0.5); col = tint * mix(0.25, 1.5, s) * (0.7 + 0.6 * broad.r); rough = 0.5; metal = 0.5; bump = s * 0.05 * close; glow = vec3(1.0, 0.36, 0.08) * (1.0 - s) * 0.10 * step(0.6, broad.a);
  } else if (kind == ${M.HOT}) {
    vec3 c = hue(slot); float n1 = texture2D(tDetail, vS * 0.05 + vec2(t * 0.23, -t * 0.17)).r, n2 = texture2D(tDetail, vS * 0.13 - vec2(t * 0.31, t * 0.11)).r; float k = 0.55 + 1.1 * smoothstep(0.30, 0.72, n1 * 0.6 + n2 * 0.4);
    glow = mix(c, vec3(1.0), 0.35 + 0.3 * k) * gain * k; col = vec3(0.02); lamp = true;
  } else if (seed < 0.0) {
    // Solar cells.
    vec2 c = vS / vec2(1.3, 0.9), e = abs(fract(c) - 0.5); float wire = smoothstep(0.44, 0.48, max(e.x, e.y)) * smoothstep(0.5, 0.1, spot); col = mix(vec3(0.010, 0.018, 0.070), vec3(0.30, 0.32, 0.38), wire) * (0.7 + 0.6 * h2(floor(c))); rough = 0.16 + wire * 0.3; metal = 0.6; glow = vec3(0.01, 0.02, 0.07);
  } else {
    // A screen: rows of signs nobody here can read, a trace that never stops, a slow sweep.
    vec3 c = hue(slot); vec2 q = vS * vec2(1.0, 1.0), id = floor(q / vec2(0.55, 0.62)), f = fract(q / vec2(0.55, 0.62)); float near = 1.0 - smoothstep(0.10, 0.45, spot);
    float word = step(0.34, h2(id + floor(t * 0.6 + h1(id.y) * 5.0))) * step(h1(id.y + seed * 9.0), 0.78) * step(0.18, f.y) * step(f.y, 0.72) * step(0.08, f.x) * step(f.x, 0.92), wave = sin(vS.x * 0.9 + t * 2.0) * 0.6 + sin(vS.x * 2.3 - t * 3.1) * 0.3;
    float panel = step(0.55, h2(floor(vS / 6.5) + seed * 17.0)), trace = smoothstep(0.16 + spot, 0.05, abs(mod(vS.y, 6.5) - 3.2 - wave)); float k = mix(mix(0.42, word, near), trace * 1.5, panel);
    glow = c * (0.16 + 1.25 * k) * (0.88 + 0.12 * sin(vS.y * 18.0 - t * 9.0) * near) * (1.0 + 0.6 * smoothstep(0.94, 1.0, fract(vS.y * 0.06 - t * 0.21))); col = vec3(0.010); rough = 0.15; lamp = true;
  }
  // A lamp lights the side that faces it and not the one behind.
  vec3 spill = lightAt(vW + n * 5.0), behind = lightAt(vW - n * 9.0); float facing = dot(spill, vec3(1.0)), away = dot(behind, vec3(1.0)); spill *= smoothstep(0.34, 0.70, facing / (facing + away + 0.02));
  if (!lamp) {
    vec3 light = spill * 1.55;
    if (inside > 0.5) {
      light += indoors(vW, n) + coreLight(vW, n);
      // Polished floors and pipes give back the lamps beyond them.
      vec3 r = reflect(v, normalize(n + (fine.rbg - 0.5) * 0.10 * close)); float edge = 0.05 + 0.95 * pow(1.0 - look, 4.0), shine = (1.0 - rough) * (1.0 - rough);
      glow += (lightAt(vW + r * 11.0) * 0.55 + lightAt(vW + r * 26.0) * 0.45) * (edge + metal * 0.30) * shine * mix(vec3(1.0), col * 2.4, metal) * 1.9;
    }
    // Out in the open the nebula fills the shadows: teal from behind you, wine red from below.
    else light += (vec3(0.055, 0.115, 0.165) * (0.45 + 0.55 * n.z) + vec3(0.13, 0.035, 0.115) * max(0.0, -n.y)) * 1.15;
    glow += col * light;
  }
  col *= 1.0 - inside;`;

const VARY = 'attribute vec4 aMat, aCol;\nvarying vec4 vMat, vCol;\n';
const hulls = new Map();
// The hull material with what each face is made of taken from its corners, the way Skyline's city does it.
export function hullMaterial(instanced = true) {
  if (!hulls.has(instanced)) {
    const m = surface('cs_hull', instanced), before = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => { before(shader, renderer); shader.vertexShader = VARY + shader.vertexShader.replace('vS = uv;', 'vS = uv; vMat = aMat; vCol = aCol;'); };
    hulls.set(instanced, m);
  }
  return hulls.get(instanced);
}

export const surfaces = {
  cs_hull: { flat: 0, uniforms: () => own, pars: PARS, body: BODY, light: 'vec3(0.16, 0.17, 0.20)' },
  // Old rock: dark skin over paler stone, pits, and here and there a seam where something inside glows.
  cs_rock: { flat: 0.42, uniforms: () => own, pars: VOLUME_GLSL, light: 'mix(vec3(0.085, 0.078, 0.092), vec3(0.20, 0.178, 0.170), t)', textured: true, body: /* glsl */ `
    vec4 a = tri(vW, n, 0.0135); vec3 q = vW + (a.rrb - 0.5) * 7.0; vec4 b = tri(q, n, 0.052), d = tri(vW, n, 0.24);
    float pits = smoothstep(0.02, 0.20, b.g), crack = mix(1.0, pits, smoothstep(0.40, 0.62, a.a * 0.5 + b.r * 0.5)), pale = smoothstep(0.34, 0.70, a.r * 0.55 + b.r * 0.45);
    col = mix(vec3(0.062, 0.056, 0.070), vec3(0.235, 0.205, 0.190), pale); col = mix(col, vec3(0.20, 0.120, 0.095), smoothstep(0.56, 0.76, b.a) * 0.55);
    col *= mix(0.50, 1.0, crack) * mix(0.72, 1.20, d.r) * mix(0.84, 1.14, d.b); rough = 0.94; metal = 0.0; bump = crack * 0.42;
    slope = triSlope(q, n, 0.052, 1.55, 0.0, 420.0) + triSlope(vW, n, 0.24, 0.50, 0.10, 170.0);
    float where = smoothstep(0.55, 0.70, tri(vW, n, 0.0042).r), seam = tri(vW + (a.rrb - 0.5) * 9.0, n, 0.0105).g; vec3 heat = mix(vec3(0.05, 0.70, 0.86), vec3(0.80, 0.16, 0.72), smoothstep(0.42, 0.58, texture2D(tDetail, vW.xz * 0.0016).r));
    glow = heat * where * (smoothstep(0.040, 0.0, seam) * (1.05 + 0.45 * sin(uClock.x * 1.1 + vW.x * 0.05)) + smoothstep(0.30, 0.0, seam) * 0.085) + col * lightAt(vW + n * 5.0) * 1.3;` },
  cs_crystal: { flat: 0, bright: true, light: 'mix(vec3(0.06, 0.62, 0.95), vec3(0.95, 0.22, 0.95), t)', body: /* glsl */ `
    vec4 b = tri(vW, n, 0.09), d = tri(vW, n, 0.42); vec3 tint = mix(vec3(0.05, 0.62, 0.90), vec3(0.82, 0.18, 0.86), smoothstep(0.40, 0.60, texture2D(tDetail, vW.xz * 0.0016).r)), v = normalize(cameraPosition - vW); float rim = pow(1.0 - abs(dot(v, n)), 2.2);
    col = tint * 0.35 + 0.05; rough = 0.08 + d.b * 0.12; metal = 0.0; glow = tint * (0.24 + 1.7 * rim + 0.7 * smoothstep(0.55, 0.8, b.r)) * (0.85 + 0.15 * sin(uClock.x * 1.2 + vW.x * 0.2)); bump = b.g * 0.08;` },
};
