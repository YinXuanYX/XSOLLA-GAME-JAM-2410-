import * as THREE from 'three';
import { ATMOS, LIGHT_AIR_GLSL } from '../../render/atmosphere.js';
import { registerLight } from '../../render/light.js';
import { registerSurface, surfaceUniforms } from '../../render/surfaces.js';
import { LAVA, LIT_GLSL } from '../maps/caldera/lava.js';
import { M } from '../maps/candy/kit.js';
import { CHEVRONS, MADE, SLOPE } from './kit.js';

// `vS` is the place on the arrow in metres, so every material knows its chevrons. Light runs through them toward
// the tip, once every PACE seconds, on every map.
const PACE = 1.5, GAP = CHEVRONS[1] - CHEVRONS[0];
const WAY = /* glsl */ `
float alongWay(vec2 m) { return (m.x + ${SLOPE.toFixed(4)} * abs(m.y) - ${CHEVRONS[0].toFixed(2)}) / ${GAP.toFixed(2)}; }
// 0.25 at rest and 1 as the light comes through.
float pulseAt(float lane, float t) { float x = fract(t / ${PACE.toFixed(2)} - lane / 5.0); return 0.25 + 0.75 * smoothstep(0.0, 0.05, x) * exp(-x * 3.4); }
// Distance in metres to the middle of the closest chevron.
float chevronGap(vec2 m) { return abs(alongWay(m) - clamp(floor(alongWay(m) + 0.5), 0.0, 4.0)) * ${(GAP / Math.hypot(1, SLOPE)).toFixed(3)}; }
// The clock is declared further down in some shaders, so it is named where these are used.
#define pulse(lane) pulseAt(lane, uClock.x)
#define chevronPulse(m) pulse(clamp(floor(alongWay(m) + 0.5), 0.0, 4.0))
`;
const own = (body, extra = {}) => ({ flat: 0, uniforms: () => ({}), pars: WAY, body, ...extra });

const SWEET = /* glsl */ `
// Share of a pixel \`w\` wide that a band from 0 to \`k\` covers, repeating every unit.
float band(float x, float w, float k) { w = max(w, 1e-4); float a = x - 0.5 * w, b = x + 0.5 * w; return clamp((floor(b) * k + min(fract(b), k) - floor(a) * k - min(fract(a), k)) / w, 0.0, 1.0); }
float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Hundreds and thousands, a stick in most cells. Returns how much of one is here and which.
float sticks(vec2 p, out float id) {
  float best = 0.0; id = 0.0; vec2 cell = floor(p);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = cell + vec2(i, j); float r = dice(c); if (r > 0.62) continue;
    vec2 o = p - c - 0.5 - (vec2(dice(c + 7.1), dice(c + 13.7)) - 0.5) * 0.7; float a = r * 41.0, s = sin(a), k = cos(a); o = vec2(o.x * k + o.y * s, o.y * k - o.x * s);
    float here = smoothstep(0.125, 0.085, length(vec2(max(0.0, abs(o.x) - 0.25), o.y))); if (here > best) { best = here; id = fract(r * 91.7); }
  }
  return best;
}`;

const RECIPES = {
  // Hammered gold, dark in the dents, with chevrons of blue enamel set between thin gold walls.
  wayGold: own(/* glsl */ `
    vec4 b = tri(vW, n, 0.17), d = tri(vW, n, 0.44), f = tri(vW, n, 2.3);
    float gap = chevronGap(vS), gem = step(0.55, abs(n.z)) * smoothstep(13.4, 12.6, abs(vS.x)) * step(abs(vS.y), 3.2 + 6.0 * step(1.0, vS.x));
    float cut = smoothstep(0.62, 0.56, gap) * gem, wall = smoothstep(0.10, 0.05, abs(gap - 0.68)) * gem, dent = smoothstep(0.30, 0.70, d.r), soot = smoothstep(0.50, 0.78, b.r * 0.6 + b.a * 0.45);
    vec3 enamel = mix(vec3(0.003, 0.012, 0.085), vec3(0.010, 0.060, 0.270), smoothstep(0.30, 0.75, b.r * 0.6 + d.r * 0.4)) * (0.8 + 0.4 * f.r);
    vec3 metalTone = mix(vec3(0.84, 0.43, 0.105), vec3(1.0, 0.60, 0.19), dent) * mix(1.0, 0.66, soot) + vec3(0.10, 0.07, 0.03) * wall;
    col = mix(metalTone, enamel, cut);
    metal = 1.0 - cut; rough = mix(mix(0.44, 0.25, dent) + soot * 0.16 - wall * 0.10, 0.34, cut);
    slope = triSlope(vW, n, 0.30, 0.38, 0.0, 190.0) * (1.0 - cut * 0.85); bump = wall * 0.05 - cut * 0.03;
    float lit = chevronPulse(vS) - 0.25;
    glow = metalTone * vec3(1.0, 0.72, 0.42) * gem * (1.0 - cut) * (0.27 + 1.0 * lit) + vec3(0.004, 0.040, 0.30) * cut * (0.10 + 1.3 * lit);`),
  // Polished lapis: deep blue with paler clouds and flecks of pyrite.
  wayLapis: own(/* glsl */ `
    vec4 a = tri(vW, n, 0.10), b = tri(vW, n, 0.37), f = tri(vW, n, 1.6);
    col = mix(vec3(0.008, 0.030, 0.170), vec3(0.030, 0.105, 0.420), smoothstep(0.32, 0.70, a.r * 0.6 + b.r * 0.4));
    col = mix(col, vec3(0.30, 0.38, 0.54), smoothstep(0.62, 0.78, a.a * 0.55 + b.a * 0.45) * 0.45);
    float fleck = smoothstep(0.76, 0.82, f.b) * smoothstep(0.45, 0.62, b.r);
    col = mix(col, vec3(0.95, 0.62, 0.22), fleck); metal = fleck; rough = 0.13 + fleck * 0.15; bump = b.r * 0.004;`),
  // A thicket of crystal. Light wells up from the root of each point.
  wayCrystal: own(/* glsl */ `
    vec4 b = tri(vW, n, 0.23), d = tri(vW, n, 0.95);
    vec3 v = normalize(cameraPosition - vW); float rim = pow(1.0 - abs(dot(v, n)), 2.6), hue = smoothstep(-6.0, 10.0, vS.x + b.r * 5.0);
    vec3 tint = mix(vec3(0.30, 0.24, 1.0), vec3(0.03, 0.72, 1.0), hue), light = tint * tint + 0.02;
    float power = chevronPulse(vS) * smoothstep(1.05, 0.45, chevronGap(vS));
    col = tint * mix(0.07, 0.34, smoothstep(1.3, 0.5, chevronGap(vS))) + 0.02; rough = 0.07 + d.b * 0.10; metal = 0.0; bump = b.g * 0.03;
    glow = light * (0.03 + rim * 0.30 + smoothstep(0.6, 0.8, b.r) * 0.10) + mix(light, vec3(0.45, 0.86, 1.0), 0.30) * power * (1.05 + 2.1 * rim + 0.45 * b.r);`),
  // The floor the crystals grow on.
  wayVein: own(/* glsl */ `
    vec4 b = tri(vW, n, 0.21); float power = chevronPulse(vS) * smoothstep(1.3, 0.3, chevronGap(vS));
    col = vec3(0.012, 0.022, 0.060); rough = 0.5; glow = vec3(0.02, 0.36, 0.85) * (0.02 + 0.10 * b.r + 1.1 * power);`),
  // Enamelled steel out in the rain: wet, scuffed at the edges, streaked under every screw.
  wayCabinet: own(/* glsl */ `
    vec4 a = tri(vW, n, 0.07), b = tri(vW, n, 0.31), d = tri(vW, n, 1.2);
    float run = texture2D(tDetail, vec2((abs(n.x) > abs(n.z) ? vW.z : vW.x) * 0.42, vW.y * 0.03 + uClock.x * 0.012)).r * (1.0 - abs(n.y)), wet = smoothstep(0.42, 0.62, run * 0.7 + a.r * 0.35);
    float chip = smoothstep(0.66, 0.70, b.r * 0.5 + d.r * 0.4 + a.a * 0.16);
    col = mix(vec3(0.030, 0.034, 0.045), vec3(0.060, 0.066, 0.082), b.r) * (0.8 + 0.4 * d.b); col = mix(col, vec3(0.20, 0.19, 0.185), chip * 0.8);
    metal = mix(0.35, 0.85, chip); rough = mix(0.46, 0.10, wet) + chip * 0.15; bump = d.r * 0.006 * (1.0 - wet) + chip * -0.01;
    glow = vec3(1.0, 0.42, 0.07) * 0.10 * chevronPulse(vS) * smoothstep(-0.6, 0.6, n.z) * smoothstep(16.0, 6.0, length(vS)) * smoothstep(5.0, 1.0, abs(vS.y) - 5.0) * 0.6;`),
  // Glass tube full of lit gas, hottest along its core, seen through wet glass.
  wayTube: own(/* glsl */ `
    vec3 v = normalize(cameraPosition - vW); float f = clamp(abs(dot(v, n)), 0.0, 1.0), power = pulse(clamp(floor(alongWay(vS) + 0.5), 0.0, 4.0));
    float hum = 0.96 + 0.04 * sin(uClock.x * 61.0 + floor(alongWay(vS) + 0.5) * 2.0);
    col = vec3(0.10, 0.05, 0.02); rough = 0.05; metal = 0.0;
    glow = mix(vec3(1.0, 0.27, 0.015), vec3(1.0, 0.74, 0.34), pow(f, 3.0)) * mix(0.34, 1.0, f) * (power * 1.28 - 0.16) * hum * 4.4;`),
  wayEdge: own(/* glsl */ `
    vec3 v = normalize(cameraPosition - vW); float f = clamp(abs(dot(v, n)), 0.0, 1.0);
    col = vec3(0.02, 0.06, 0.08); rough = 0.06; glow = mix(vec3(0.0, 0.34, 0.62), vec3(0.34, 0.95, 1.0), pow(f, 2.5)) * mix(0.35, 1.0, f) * 1.9;`),
  // A wall of LEDs behind the tubes. The dots only part when you come close.
  wayLed: own(/* glsl */ `
    float spot = max(length(dFdx(vS)), length(dFdy(vS))), near = smoothstep(0.16, 0.05, spot);
    vec2 g = vS / 0.30, c = fract(g) - 0.5, id = floor(g) + 0.5; vec2 at = mix(vS, id * 0.30, near);
    float dot1 = mix(0.42, smoothstep(0.40, 0.22, length(c)), near), lane = alongWay(at), wave = fract(uClock.x / ${PACE.toFixed(2)} - lane / 5.0);
    float dead = step(0.985, fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5)) * near, spill = smoothstep(2.0, 0.2, chevronGap(vS)) * chevronPulse(vS);
    vec4 b = tri(vW, n, 0.4); col = vec3(0.010, 0.011, 0.014) + 0.012 * b.r; rough = 0.22; metal = 0.1;
    glow = vec3(1.0, 0.36, 0.03) * (dot1 * (0.10 + 0.55 * exp(-wave * 5.0)) * (1.0 - dead) + spill * 0.42);`),
  // Molten metal under a broken skin, running down the arrow.
  wayLava: { flat: 0, uniforms: () => LAVA, pars: LIT_GLSL + WAY, body: /* glsl */ `
    float t = uClock.x, lane = alongWay(vS); vec2 q = vec2(vS.y * 0.050, lane * 0.23 - t * 0.055);
    float a = texture2D(tDetail, q).a, b = texture2D(tDetail, q * vec2(2.3, 1.9) + a * 0.13 - vec2(0.0, t * 0.05)).r, c = texture2D(tDetail, vS * 0.31 + a * 0.2).g;
    float skin = smoothstep(0.50, 0.66, a * 0.55 + b * 0.5) * smoothstep(0.03, 0.16, c);
    col = vec3(0.02); rough = 0.75; glow = ember(mix(0.80, 0.34, skin) + 0.34 * (chevronPulse(vS) - 0.25)) * 1.12;` },
  // Boat paint: thick, chalky from the sun, gone where the grain stands up.
  wayPlank: own(/* glsl */ `
    float row = floor(vS.y / 1.32 + 0.5), id = fract(sin(row * 91.7) * 437.5), spot = max(length(dFdx(vW)), length(dFdy(vW))), near = 1.0 - smoothstep(0.015, 0.07, spot);
    vec4 a = tri(vW, n, 0.085), d = tri(vW, n, 0.5), grain = texture2D(tDetail, vec2(vS.x * 0.075 + id * 7.0, vS.y * 0.30 + id)), hair = texture2D(tDetail, vec2(vS.x * 0.30 + id, vS.y * 1.10 + id * 3.0));
    vec3 wood = mix(vec3(0.20, 0.155, 0.11), vec3(0.40, 0.34, 0.265), grain.a) * (0.75 + 0.5 * hair.a), paint = mix(vec3(0.80, 0.150, 0.022), vec3(0.86, 0.245, 0.055), id) * (0.84 + 0.30 * d.r);
    paint = mix(paint, vec3(0.88, 0.46, 0.26), smoothstep(0.50, 0.75, a.r) * 0.35);
    float worn = smoothstep(0.565, 0.62, grain.a * 0.40 + a.r * 0.34 + hair.a * 0.26 + abs(n.y) * 0.14) * mix(1.0, 0.25, smoothstep(0.10, 0.30, spot));
    col = mix(paint, wood, worn);
    vec2 nail = vec2(fract(vS.x / 3.4 + 0.5 + id * 0.1) - 0.5, abs(fract(vS.y / 1.32 + 0.5) - 0.5) - 0.24) * vec2(3.4, 1.32);
    float head = smoothstep(0.085, 0.06, length(nail)) * near, rust = smoothstep(0.20, 0.0, abs(nail.x)) * smoothstep(-0.55, 0.0, nail.y) * step(nail.y, 0.05) * near;
    col = mix(col, vec3(0.22, 0.085, 0.035), rust * 0.45); col = mix(col, vec3(0.05, 0.04, 0.036), head);
    bump = (1.0 - worn) * 0.022 + grain.a * 0.020 * near + hair.a * 0.008 * near; rough = mix(0.62, 0.92, worn); glow = col * mix(0.34, 0.08, worn);`),
  wayTrim: own(/* glsl */ `
    vec4 a = tri(vW, n, 0.11), d = tri(vW, n, 0.55); vec4 grain = texture2D(tDetail, vec2(vS.x * 0.10, vS.y * 0.36));
    float worn = smoothstep(0.60, 0.66, grain.a * 0.45 + a.r * 0.35 + d.a * 0.28) * mix(1.0, 0.25, smoothstep(0.10, 0.30, max(length(dFdx(vW)), length(dFdy(vW)))));
    col = mix(vec3(0.86, 0.80, 0.66) * (0.82 + 0.30 * d.r), vec3(0.34, 0.27, 0.19) * (0.7 + 0.5 * grain.a), worn);
    bump = (1.0 - worn) * 0.02 + grain.a * 0.015; rough = 0.72; glow = col * (0.30 + 0.60 * (chevronPulse(vS) - 0.25)) * (1.0 - worn * 0.7);`),
  wayEnamel: own(/* glsl */ `
    vec4 b = tri(vW, n, 0.13), d = tri(vW, n, 0.55); 
    col = mix(vec3(0.88, 0.33, 0.030), vec3(0.42, 0.15, 0.03), smoothstep(0.45, 0.75, b.r)) * (0.75 + 0.4 * d.r); rough = 0.3; metal = 0.0;
    glow = col * vec3(1.0, 0.60, 0.25) * chevronPulse(vS) * 0.6;`),
  wayBulb: own(/* glsl */ `
    vec3 v = normalize(cameraPosition - vW); float f = clamp(abs(dot(v, n)), 0.0, 1.0);
    col = vec3(0.3, 0.12, 0.02); rough = 0.08; glow = mix(vec3(1.0, 0.33, 0.04), vec3(1.0, 0.74, 0.38), f * f) * pulse(alongWay(vS)) * 4.6;`),
  // Dark alloy that has seen some space: hexagonal plates, fine scratches, and a cold rim so that its shape holds
  // against the black.
  wayAlloy: own(/* glsl */ `
    vec4 a = tri(vW, n, 0.10), d = tri(vW, n, 0.62); vec2 q = vS / 1.7, r = vec2(1.0, 1.732), e = mod(q, r) - r * 0.5, h = mod(q - r * 0.5, r) - r * 0.5, c = dot(e, e) < dot(h, h) ? e : h;
    float near = 1.0 - smoothstep(0.02, 0.10, max(length(dFdx(vS)), length(dFdy(vS)))), cell = max(abs(c.x), dot(abs(c), vec2(0.5, 0.866))), seam = smoothstep(0.455, 0.485, cell) * near * step(0.6, abs(n.z)), chip = smoothstep(0.62, 0.70, a.r * 0.55 + d.r * 0.5);
    col = mix(vec3(0.050, 0.058, 0.080), vec3(0.105, 0.118, 0.150), a.r) * (0.75 + 0.5 * d.b) * (1.0 - seam * 0.7); col = mix(col, vec3(0.34, 0.36, 0.40), chip * 0.6);
    metal = 0.75; rough = 0.34 + 0.25 * d.r - chip * 0.1; bump = -seam * 0.03 + d.r * 0.004;
    vec3 v = normalize(cameraPosition - vW); float rim = pow(1.0 - clamp(abs(dot(v, n)), 0.0, 1.0), 3.0);
    glow = vec3(0.05, 0.30, 0.44) * (rim * 0.55 + 0.012) + vec3(0.05, 0.55, 0.75) * 0.05 * chevronPulse(vS) * smoothstep(-0.2, 0.8, n.z) * smoothstep(16.0, 9.0, length(vS));`),
  // Bars of held light, cool at the tail and hot at the tip. Bright lines crawl through them and their edges burn.
  wayHolo: own(/* glsl */ `
    float lane = clamp(floor(alongWay(vS) + 0.5), 0.0, 4.0), power = pulse(lane), heat = smoothstep(0.6, 2.6, lane + vS.x * 0.02), spot = length(fwidth(vS));
    vec3 tint = mix(vec3(0.02, 0.62, 0.95), vec3(1.0, 0.44, 0.06), heat), core = mix(vec3(0.55, 0.95, 1.0), vec3(1.0, 0.82, 0.50), heat);
    float lines = mix(0.72 + 0.42 * smoothstep(0.25, 0.5, abs(fract(vS.y * 1.9 - uClock.x * 0.8) - 0.5)), 0.93, clamp(spot * 3.0, 0.0, 1.0)), edge = smoothstep(0.55, 1.10, chevronGap(vS));
    vec3 v = normalize(cameraPosition - vW); float side = 1.0 - clamp(abs(dot(v, n)), 0.0, 1.0);
    col = tint * 0.10; rough = 0.2; metal = 0.0;
    glow = mix(tint, core, clamp(power * 0.75 - edge * 0.45, 0.0, 1.0)) * (0.62 + 2.7 * power) * lines * (1.0 + 0.5 * side);`),
  // The field behind the bars: a faint net of light in dark glass.
  wayField: own(/* glsl */ `
    float spot = max(length(dFdx(vS)), length(dFdy(vS))), near = 1.0 - smoothstep(0.04, 0.16, spot); vec2 g = abs(fract(vS / 1.1) - 0.5); float net = smoothstep(0.455, 0.49, max(g.x, g.y)) * near;
    float spill = smoothstep(2.4, 0.4, chevronGap(vS)) * chevronPulse(vS), heat = smoothstep(-2.0, 6.0, vS.x);
    col = vec3(0.006, 0.010, 0.018); rough = 0.12; metal = 0.0; glow = vec3(0.01, 0.10, 0.16) * (0.10 + net * 0.9) + mix(vec3(0.01, 0.22, 0.36), vec3(0.42, 0.15, 0.02), heat) * spill * 0.55;`),
  // Everything sweet, built with the candy kit: each corner carries its colour and what it is made of. On glass and icing
  // `vS` is the place on the arrow. The glass is dark and the icing bright, so it reads against pink clouds and pale sky.
  waySweet: own(/* glsl */ `
    int kind = int(floor(floor(vColor.a * 255.0 + 0.5) / 16.0) + 0.5); vec3 tint = vColor.rgb * vColor.rgb, v = normalize(cameraPosition - vW);
    float look = clamp(abs(dot(v, n)), 0.0, 1.0), rim = pow(1.0 - look, 3.0); vec4 b = tri(vW, n, 0.09), d = tri(vW, n, 0.55); vec2 w = fwidth(vS);
    col = tint; rough = 0.3; metal = 0.0; glow = tint * 0.05;
    if (kind == ${M.STRIPE}) {
      float x = vS.x + vS.y, wide = band(x, w.x + (w.y > 0.5 ? 0.0 : w.y), 0.5); col = mix(vec3(0.95, 0.90, 0.85), tint, wide); rough = 0.10 + 0.05 * d.r; bump = -wide * 0.01; glow = col * 0.07;
    } else if (kind == ${M.JELLY}) {
      float gap = chevronGap(vS), spill = smoothstep(2.9, 0.9, gap) * chevronPulse(vS), id, s = sticks(vS * 0.95, id) * (1.0 - smoothstep(0.10, 0.45, max(w.x, w.y))) * smoothstep(1.25, 1.5, gap);
      vec3 stick = id < 0.25 ? vec3(0.98, 0.78, 0.16) : id < 0.5 ? vec3(0.20, 0.80, 0.62) : id < 0.75 ? vec3(0.95, 0.92, 0.88) : vec3(0.98, 0.44, 0.10);
      col = mix(tint * mix(0.75, 1.2, b.r), stick, s); rough = mix(0.13 + 0.05 * d.r, 0.30, s); bump = b.r * 0.04 + s * 0.06; glow = mix(tint * (0.12 + 0.40 * rim) + vec3(0.85, 0.12, 0.05) * spill * 0.30, stick * 0.16, s);
    } else if (kind == ${M.GLAZE}) {
      // Combed along its length, and lit from inside as the light goes by.
      float lit = chevronPulse(vS) - 0.25; col = tint * mix(0.92, 1.05, b.r); rough = 0.30 + 0.12 * d.r; bump = 0.030 * cos(chevronGap(vS) * 11.0); glow = tint * vec3(1.0, 0.88, 0.60) * (0.30 + 1.75 * lit);
    } else if (kind == ${M.CREAM}) {
      col *= mix(0.94, 1.04, b.r); rough = 0.48 + 0.10 * d.r; bump = b.r * 0.10; glow = tint * (0.07 + 0.06 * rim);
    } else if (kind == ${M.WAFER}) {
      vec2 c = abs(fract(vS) - 0.5), q = smoothstep(vec2(0.36) + w, vec2(0.30) - w, c); float pit = q.x * q.y * (1.0 - smoothstep(0.5, 1.4, max(w.x, w.y))); col *= mix(1.08, 0.60, pit) * mix(0.88, 1.08, b.r); rough = 0.82; bump = -pit * 0.20;
    } else if (kind == ${M.CHOC}) {
      col *= mix(0.80, 1.20, b.r); rough = 0.26 + 0.14 * d.r; bump = b.r * 0.05; glow = tint * vec3(1.0, 0.6, 0.45) * rim * 0.4;
    } else { col *= mix(1.15, 0.72, b.r); rough = 0.86; bump = d.r * 0.05; }`, { colors: true, pars: WAY + SWEET }),
  // Only drawn on Low and Ultra Low, by the material below.
  wayPlain: own('col = vec3(0.3);'),
};

// Low: one colour for each corner, one draw for a whole arrow.
const PAINT = {
  stone: [0.72, 0.66, 0.56], blue: [0.020, 0.075, 0.36], gold: [1.0, 0.60, 0.17], rock: [0.20, 0.25, 0.36], crystal: [0.05, 0.42, 0.85], cabinet: [0.055, 0.060, 0.080], tube: [1.0, 0.50, 0.10], iron: [0.050, 0.046, 0.050],
  lava: [1.4, 0.52, 0.07], paint: [0.88, 0.235, 0.045], wood: [0.36, 0.29, 0.21], rope: [0.36, 0.29, 0.18], steel: [0.20, 0.19, 0.19], earth: [0.11, 0.10, 0.12], cyan: [0.08, 0.85, 1.15], cream: [0.95, 0.89, 0.74],
  ion: [0.06, 0.74, 1.10], alloy: [0.070, 0.080, 0.110], teal: [0.015, 0.190, 0.200],
  choco: [0.060, 0.024, 0.013], sugar: [0.52, 0.012, 0.115], icing: [0.95, 0.90, 0.85], berry: [0.62, 0.030, 0.150], lemon: [1.0, 0.78, 0.15], mint: [0.24, 0.78, 0.55], wafer: [0.78, 0.50, 0.22],
};
// How much of the colour is its own light at rest, and how much more the running light adds.
const SHINE = { gold: [0.12, 0.8], crystal: [0.5, 1.7], tube: [0.45, 1.7], lava: [0.9, 0.7], cyan: [1, 0], cream: [0.05, 0.5], ion: [0.45, 1.7], sugar: [0.20, 0.12], lemon: [0.34, 1.3] };
const names = Object.entries(MADE).sort((a, b) => a[1] - b[1]).map(([name]) => name);
const list = (of) => names.map(of).join(', ');
let low = null;
const plainMaterial = () => (low ??= new THREE.ShaderMaterial({
  uniforms: { ...ATMOS, ...surfaceUniforms },
  vertexShader: /* glsl */ `
    uniform vec3 uSunCol, uRange, uFogParams, uFillSky, uFillGround;
    ${LIGHT_AIR_GLSL}${WAY}
    const vec3 PAINT[${names.length}] = vec3[](${list((k) => `vec3(${PAINT[k].map((v) => v.toFixed(3))})`)});
    const vec2 SHINE[${names.length}] = vec2[](${list((k) => `vec2(${(SHINE[k] ?? [0, 0]).map((v) => v.toFixed(2))})`)});
    varying vec4 vC, vAir;
    void main() {
      vec4 p = vec4(position, 1.0); vec3 n = normal;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      p = modelMatrix * p; n = normalize(mat3(modelMatrix) * n);
      int made = int(uv.x / 64.0); vec2 m = vec2(mod(uv.x, 64.0) - 32.0, uv.y);
      vec3 c = PAINT[made], light = mix(uFillGround, uFillSky, n.y * 0.5 + 0.5) + max(0.0, dot(n, uSunDir)) * uSunCol * 0.31 + uClock.y;
      c *= 0.86 + 0.22 * sin(p.x * 0.9 + p.y * 1.7 + p.z * 0.6);
      float run = pulse(floor(clamp(alongWay(m), 0.0, 4.0) + 0.5));
      vec3 ray = p.xyz - cameraPosition; float d = length(ray), haze = mix(min(0.75, d * uFogParams.x * 0.78), 1.0, smoothstep(uRange.x, uRange.y, d));
      vAir = vec4(lightAir(ray / d) * haze, 1.0 - haze);
      vC = vec4(c * min(light, vec3(2.2)) + PAINT[made] * (SHINE[made].x + SHINE[made].y * (run - 0.25)), 1.0);
      gl_Position = projectionMatrix * viewMatrix * p;
    }`,
  fragmentShader: 'varying vec4 vC, vAir; void main() { gl_FragColor = vec4(vC.rgb * vAir.a + vAir.rgb, 1.0); }',
}));

for (const [kind, recipe] of Object.entries(RECIPES)) {
  registerSurface(kind, recipe);
  registerLight(kind, 'vec3(1.0)', { make: plainMaterial });
}
