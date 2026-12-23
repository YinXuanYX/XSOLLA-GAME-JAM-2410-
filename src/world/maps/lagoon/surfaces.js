import { plainMaterial, rockMaterial } from './paint.js';
import { reliefTexture, tiles } from './tiles.js';

// Built only when a shader that reads them is first drawn, which on Low is never.
const own = () => ({ tLight: { get value() { return tiles().light; } }, tRelief: { get value() { return reliefTexture(); } } });
const pars = /* glsl */ `
uniform sampler2D tLight, tRelief;
// A triangle seen edge-on far away has no slope left to normalise, and one bad pixel blooms into a black square.
vec3 unit(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-20)); }
#define normalize unit
vec3 soft(vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
  return texture2D(tRelief, p.zy * s).rgb * w.x + texture2D(tRelief, p.xz * s + 0.37).rgb * w.y + texture2D(tRelief, p.xy * s + 0.71).rgb * w.z;
}
// The moving web of light a rippled surface throws on whatever is near it.
float web(vec2 p, float t) {
  vec2 a = p * 0.052 + vec2(t * 0.021, t * 0.013), b = mat2(0.8, -0.6, 0.6, 0.8) * p * 0.067 - vec2(t * 0.017, t * 0.024);
  return min(texture2D(tLight, a).r, texture2D(tLight, b).r) * 5.0;
}`;

// uv.x says how open the point is, uv.y how deep in a cave.
const KARST = /* glsl */ `
  float open = vS.x, cave = vS.y, spot = max(length(dFdx(vW)), length(dFdy(vW)));
  // Fine relief leaves before it gets smaller than a pixel.
  float near = 1.0 - smoothstep(0.02, 0.07, spot), middle = 1.0 - smoothstep(0.06, 0.26, spot), wide = 1.0 - smoothstep(0.35, 1.4, spot);
  vec4 a = tri(vW, n, 0.0105);
  vec3 warped = vW + (a.rrb - 0.5) * vec3(3.6, 2.4, 3.6), flat1 = vec3(1.0, 0.36, 1.0), flat2 = vec3(1.0, 0.62, 1.0);
  vec4 b = tri(warped * flat1, n, 0.047), d = tri(vW * flat2, n, 0.19);
  float steep = 1.0 - smoothstep(0.25, 0.75, abs(n.y)), across = smoothstep(0.3, 0.7, n.x * n.x / (n.x * n.x + n.z * n.z + 1e-4));
  // Rain runs: long stains that start somewhere up the wall and fade on the way down.
  vec4 runA = mix(texture2D(tDetail, vec2(vW.x * 0.075, vW.y * 0.0052)), texture2D(tDetail, vec2(vW.z * 0.075 + 0.3, vW.y * 0.0052)), across);
  vec4 runB = mix(texture2D(tDetail, vec2(vW.x * 0.26, vW.y * 0.011)), texture2D(tDetail, vec2(vW.z * 0.26 + 0.6, vW.y * 0.011)), across);
  float black = smoothstep(0.56, 0.80, runA.r * 0.66 + runB.r * 0.30 + (a.b - 0.5) * 0.5 + (a.r - 0.5) * 0.75) * steep;
  float rust = smoothstep(0.47, 0.70, runA.a * 0.36 + b.r * 0.34 + a.a * 0.36) * steep * smoothstep(0.45, -0.25, n.y);
  vec3 pale = mix(vec3(0.56, 0.435, 0.30), vec3(0.66, 0.60, 0.495), smoothstep(0.32, 0.62, a.r));
  pale = mix(pale, vec3(0.335, 0.335, 0.33), smoothstep(0.42, 0.66, b.r * 0.7 + a.b * 0.3) * 0.78);
  // Beds: broad bands of slightly different stone with a worn parting between them, close to level.
  float layerAt = vW.y * 0.118 + a.r * 0.85, part = abs(fract(layerAt) - 0.5) * 2.0;
  pale *= mix(0.80, 1.0, smoothstep(0.0, 0.16, part + (d.r - 0.5) * 0.16)) * (0.90 + 0.20 * fract(sin(floor(layerAt + 0.5) * 12.7) * 43.7));
  vec3 rock = mix(pale, vec3(0.62, 0.31, 0.115), rust * 0.72);
  rock = mix(rock, vec3(0.085, 0.088, 0.094), black * 0.78);
  rock *= 1.0 - 0.22 * smoothstep(0.52, 0.72, runB.r) * steep;
  float crack = mix(1.0, smoothstep(0.0, 0.15, b.g), smoothstep(0.46, 0.62, a.a * 0.5 + b.r * 0.5) * 0.9);
  rock *= mix(0.74, 1.0, crack) * mix(0.80, 1.16, d.b) * mix(0.80, 1.12, d.r);
  bump = crack * 0.16 * wide;
  if (wide > 0.0) slope = triSlope(warped * flat1, n, 0.047, 1.7, 0.0) * flat1 * wide;
  if (middle > 0.0) slope += triSlope(vW * flat2, n, 0.19, 0.52, 0.0) * flat2 * middle;
  // Pockets the rain has eaten into the face, thick in some places and missing in others.
  float eaten = smoothstep(0.54, 0.74, a.r * 0.55 + b.a * 0.30 + a.b * 0.25) * steep, pocket = smoothstep(0.66, 0.90, soft(vW * vec3(1.0, 0.72, 1.0) + b.r * 2.0, n, 0.052).g) * eaten * mix(0.30, 1.0, middle) * wide;
  rock *= 1.0 - 0.52 * pocket; bump -= pocket * 0.55;
  if (near > 0.01) {
    vec4 grain = tri(warped, n, 0.71);
    rock *= 1.0 + (grain.r - 0.5) * 0.62 * near;
    slope += triSlope(warped, n, 0.71, 0.115, 0.0) * near;
  }
  // Plants take every shelf the rain can reach.
  vec4 g = texture2D(tDetail, vW.xz * 0.021);
  float shelf = n.y + (b.r - 0.5) * 0.62 + (d.r - 0.5) * 0.26, lush = smoothstep(0.30, 0.52, shelf) * smoothstep(3.0, 7.5, vW.y + b.r * 4.0) * (1.0 - cave) * smoothstep(0.12, 0.4, open);
  vec3 plants = mix(vec3(0.022, 0.060, 0.012), vec3(0.105, 0.185, 0.030), smoothstep(0.3, 0.75, g.r * 0.6 + d.b * 0.5)) * mix(0.45, 1.15, d.r);
  if (open > 1.5) { lush = 1.0; plants *= 1.25; open = 0.75; }
  col = mix(rock, plants, lush);
  // The tide line: weed below, a pale crust of shells above it.
  float tide = vW.y + (b.r - 0.5) * 1.5 + (d.b - 0.5) * 0.7;
  col = mix(col, vec3(0.055, 0.058, 0.036) * (0.6 + 0.8 * d.b), smoothstep(2.9, 1.5, tide) * 0.88);
  col = mix(col, vec3(0.46, 0.44, 0.38) * (0.55 + 0.7 * d.b), smoothstep(0.5, 0.95, tide) * smoothstep(1.75, 1.1, tide) * 0.55);
  float wet = smoothstep(1.3, 0.2, tide);
  rough = mix(mix(0.90, 0.97, lush), 0.34, wet); rough = mix(rough, 0.55, black * 0.6 + cave * 0.5);
  bump *= mix(1.0, 0.5, lush); slope *= mix(1.0, 0.5, lush);
  col *= mix(0.24, 1.0, smoothstep(0.02, 0.85, open)) * mix(1.0, 0.30, cave);
  // Light thrown up from the water: gold dancing under the ledges outside, blue-green in the cave.
  float low = exp(-max(vW.y, 0.0) * mix(0.17, 0.075, cave));
  float dance = web(vW.xz + vW.y * vec2(0.6, 0.35) + n.xz * 3.0, uClock.x * 1.6);
  glow = rock * uSunCol * (0.018 + 0.085 * dance) * low * smoothstep(0.35, -0.3, n.y) * (1.0 - cave) * step(0.0, vW.y);
  glow += vec3(0.010, 0.215, 0.235) * (0.30 + 1.45 * dance) * low * cave * mix(0.55, 1.0, crack) * (0.5 + rock);
  glow += vec3(0.010, 0.030, 0.036) * cave * rock;
`;

const SEABED = /* glsl */ `
  float deep = -vW.y, spot = max(length(dFdx(vW.xz)), length(dFdy(vW.xz))), near = 1.0 - smoothstep(0.12, 0.5, spot), fine = 1.0 - smoothstep(0.05, 0.2, spot);
  vec4 a = texture2D(tDetail, vW.xz * 0.0063), b = texture2D(tDetail, vW.xz * 0.031 + 0.2), d = texture2D(tDetail, vW.xz * 0.17), g = texture2D(tDetail, vW.xz * 0.93);
  vec2 bend = vW.xz + (b.rb - 0.5) * 7.0;
  float ripple = sin(dot(bend, vec2(1.9, 0.75)) + b.r * 9.0) * 0.5 + 0.5;
  vec3 sand = mix(vec3(0.62, 0.50, 0.345), vec3(0.76, 0.665, 0.50), a.r * 0.6 + b.r * 0.5) * (0.90 + 0.16 * d.b + 0.10 * (g.r - 0.5));
  sand *= 1.0 - 0.10 * (1.0 - ripple) * near;
  bump = ripple * 0.07 * near + d.b * 0.03 * fine;
  // The sinkhole floor is dark shingle with moss on it, not beach.
  float shade = max(smoothstep(128.0, 108.0, distance(vW.xz, vec2(0.0, -1200.0))), smoothstep(-822.0, -850.0, vW.z) * smoothstep(-1175.0, -1140.0, vW.z) * smoothstep(75.0, 60.0, abs(vW.x - 40.0)));
  sand = mix(sand, mix(vec3(0.17, 0.155, 0.13), vec3(0.36, 0.32, 0.26), smoothstep(0.25, 0.75, g.g * 0.55 + d.r * 0.55)) * mix(0.6, 1.1, d.r), shade * 0.92);
  sand = mix(sand, vec3(0.075, 0.115, 0.030), shade * smoothstep(0.46, 0.62, b.r) * smoothstep(0.7, 1.6, vW.y) * 0.85);
  bump += shade * near * g.g * 0.06;
  // Reef: dark heads of coral with colour in them, thick where the slow noise says so.
  float patchy = a.r * 0.66 + b.r * 0.42 + (d.r - 0.5) * 0.30 + 0.08, reef = smoothstep(0.615, 0.70, patchy) * smoothstep(0.9, 2.2, deep) * vS.y;
  vec3 coral = mix(vec3(0.075, 0.085, 0.045), vec3(0.23, 0.155, 0.085), d.r);
  coral = mix(coral, vec3(0.40, 0.15, 0.17), smoothstep(0.62, 0.78, texture2D(tDetail, vW.xz * 0.077 + 0.6).r) * 0.7);
  coral = mix(coral, vec3(0.13, 0.20, 0.30), smoothstep(0.62, 0.78, texture2D(tDetail, vW.xz * 0.061 + 0.1).a) * 0.6);
  coral *= 0.45 + 1.05 * d.g * (0.6 + 0.7 * g.r);
  float weed = smoothstep(0.55, 0.68, texture2D(tDetail, vW.xz * 0.011 + 0.55).r + (d.a - 0.5) * 0.3) * smoothstep(1.4, 3.0, deep) * (1.0 - reef);
  col = mix(sand, vec3(0.085, 0.125, 0.045) * (0.6 + 0.8 * d.a), weed * 0.55);
  col = mix(col, coral, reef);
  bump += reef * (d.g * 0.5 * near + b.r * 0.8);
  // Wet sand near the edge, dry and pale higher up.
  float wet = smoothstep(0.80, 0.26, vW.y + (b.r - 0.5) * 0.45);
  col *= mix(1.12, 0.50, wet * smoothstep(-1.2, 0.1, vW.y)) * mix(0.35, 1.0, vS.x);
  col = mix(col, col * vec3(0.86, 0.90, 0.84), smoothstep(0.62, 0.78, b.a) * 0.4);
  rough = mix(0.96, 0.38, wet);
  // Caustics fall with the sun, so they follow the shadows.
  float web1 = web(vW.xz + uSunDir.xz * deep, uClock.x), focus = smoothstep(0.0, 1.2, deep) * exp(-deep * 0.055);
  col *= mix(1.0, 0.46 + 0.92 * web1, focus * 0.9 * vS.x);
`;

const DYE = /* glsl */ `vec3 dye(float k) {
  if (k < 0.5) return vec3(0.075, 0.115, 0.215); if (k < 1.5) return vec3(0.62, 0.60, 0.54); if (k < 2.5) return vec3(0.30, 0.095, 0.045); if (k < 3.5) return vec3(0.52, 0.33, 0.085);
  if (k < 4.5) return vec3(0.045, 0.24, 0.235); if (k < 5.5) return vec3(0.52, 0.30, 0.26); if (k < 6.5) return vec3(0.21, 0.27, 0.31); if (k < 7.5) return vec3(0.58, 0.50, 0.36);
  if (k < 8.5) return vec3(0.34, 0.145, 0.070); if (k < 9.5) return vec3(0.46, 0.27, 0.085); return vec3(0.33, 0.125, 0.050);
}`;
// uv.x runs along the grain in metres. uv.y holds what the piece is made of, which board it is and the way across it.
const TIMBER_PARS = `${pars}
float rand(float x) { return fract(sin(x * 127.1 + 3.7) * 43758.5453); }
${DYE}`;
const TIMBER = /* glsl */ `
  float code = floor(vS.y / 64.0), board = floor(mod(vS.y, 64.0)), across = fract(vS.y), run = vS.x, id = rand(board + code * 7.0);
  float spot = max(length(dFdx(vW)), length(dFdy(vW))), near = 1.0 - smoothstep(0.012, 0.05, spot), middle = 1.0 - smoothstep(0.05, 0.22, spot);
  vec4 a = tri(vW, n, 0.055), d = tri(vW, n, 0.41);
  vec4 grain = texture2D(tDetail, vec2(run * 0.10 + id * 5.0, across * 0.085 + id * 3.1)), hair = texture2D(tDetail, vec2(run * 0.33 + id, across * 0.33 + id * 7.0));
  float edge = smoothstep(0.0, 0.10, across) * smoothstep(1.0, 0.90, across), wet = smoothstep(1.7, 0.35, vW.y + (a.r - 0.5) * 1.2);
  rough = 0.88;
  if (code < 1.5) {
    vec3 old = mix(vec3(0.225, 0.180, 0.135), vec3(0.430, 0.375, 0.300), id), raw = mix(vec3(0.115, 0.075, 0.046), vec3(0.205, 0.135, 0.080), id);
    col = code < 0.5 ? mix(old, raw, smoothstep(0.50, 0.72, a.r + (d.r - 0.5) * 0.3) * 0.7) : raw * 0.62;
    float lines = smoothstep(0.36, 0.62, grain.a), knot = smoothstep(0.80, 0.92, texture2D(tDetail, vec2(run * 0.21 + id * 9.0, across * 0.11 + id)).r);
    col *= mix(0.62, 1.10, lines) * mix(0.86, 1.10, hair.a) * mix(1.0, 0.45, knot);
    // Iron nails near the joists, each with a run of rust under it.
    vec2 nail = vec2(fract(run * 1.15 + id) - 0.5, abs(across - 0.5) - 0.27); nail *= vec2(0.87, 0.28);
    float head = smoothstep(0.022, 0.014, length(nail)) * near, stain = smoothstep(0.05, 0.0, length(nail * vec2(0.35, 1.0))) * middle;
    col = mix(col, vec3(0.16, 0.062, 0.028), stain * 0.45); col = mix(col, vec3(0.028, 0.024, 0.022), head);
    col *= mix(0.38, 1.0, edge);
    bump = (lines * 0.010 + hair.a * 0.004) * middle + edge * 0.02 * middle - head * 0.004;
    col = mix(col, vec3(0.085, 0.125, 0.038) * (0.5 + d.b), smoothstep(0.54, 0.70, a.a * 0.6 + d.r * 0.4) * smoothstep(0.0, 0.7, n.y) * 0.45);
  } else if (code < 2.5) {
    float straw = texture2D(tDetail, vec2(run * 0.09 + id * 3.0, across * 0.36 + id * 5.0)).a, fine = texture2D(tDetail, vec2(run * 0.16 + id, across * 1.05 + id * 2.0)).a;
    col = mix(vec3(0.155, 0.115, 0.066), vec3(0.47, 0.375, 0.225), smoothstep(0.28, 0.70, straw * 0.55 + fine * 0.5)) * mix(0.70, 1.14, id);
    col = mix(col, vec3(0.105, 0.120, 0.045), smoothstep(0.52, 0.68, a.r) * smoothstep(0.2, 0.8, n.y) * 0.6);
    if (board > 58.5) col *= 0.34;
    bump = (straw * 0.05 + fine * 0.03) * middle; rough = 0.97;
  } else if (code < 3.5) {
    bool dyed = board > 8.5 && board < 10.5;
    vec3 canvas = dyed ? dye(board) : mix(vec3(0.50, 0.44, 0.335), vec3(0.62, 0.565, 0.455), id);
    float seam = smoothstep(0.03, 0.0, abs(fract(across * 6.0) - 0.5) - 0.47), weave = mix(1.0, 0.90 + 0.2 * texture2D(tDetail, vec2(run, across * 10.0) * 0.9).b, near);
    col = canvas * weave * mix(1.0, 0.72, seam) * mix(0.68, 1.12, a.r) * mix(0.86, 1.08, d.r);
    col = mix(col, canvas * vec3(0.52, 0.46, 0.36), smoothstep(0.55, 0.75, grain.r) * 0.55);
    float back = max(0.0, -dot(n, uSunDir));
    glow = col * uSunCol * (0.035 + 0.115 * back);
    bump = d.r * 0.03 * middle; rough = 0.95;
  } else if (code < 4.5) {
    float lay = 0.5 + 0.5 * sin((run * 22.0 + across * 2.0) * 6.2831853);
    col = vec3(0.36, 0.285, 0.18) * mix(0.62, 1.1, mix(0.6, lay, near)) * mix(0.7, 1.1, d.r); bump = lay * 0.006 * near; rough = 0.95;
  } else if (code < 5.5) {
    float worn = smoothstep(0.50, 0.72, grain.a * 0.45 + a.r * 0.35 + hair.a * 0.3) * step(0.5, board > 7.5 || code < 4.5 ? 0.0 : 1.0);
    col = mix(dye(board), vec3(0.27, 0.225, 0.17), worn * 0.6) * mix(0.72, 1.12, d.r) * mix(0.8, 1.05, edge);
    glow = col * uSunCol * 0.05 * max(0.0, -dot(n, uSunDir)); rough = 0.8; bump = d.r * 0.01 * middle;
  } else if (code < 6.5) { col = mix(vec3(0.055, 0.050, 0.048), vec3(0.23, 0.092, 0.038), smoothstep(0.40, 0.65, d.r * 0.6 + a.r * 0.5)); metal = 0.45; rough = 0.62; bump = d.b * 0.01 * middle;
  } else if (code < 7.5) { float worn = smoothstep(0.42, 0.66, a.r * 0.5 + d.r * 0.5); col = mix(vec3(0.85, 0.52, 0.16), vec3(0.20, 0.13, 0.07), worn); metal = 0.85 - worn * 0.7; rough = 0.36 + worn * 0.4; bump = d.r * 0.02 * middle;
  } else if (code < 8.5) { float ring = smoothstep(0.035, 0.0, abs(fract(run * 2.6 + id) - 0.5) * 0.4); col = mix(vec3(0.33, 0.265, 0.135), vec3(0.52, 0.44, 0.255), id) * mix(0.72, 1.08, hair.a) * mix(1.0, 0.45, ring); bump = ring * 0.012 * near; rough = 0.6;
  } else if (code < 9.5) { col = vec3(0.020, 0.030, 0.036); rough = 0.12; metal = 0.0;
  } else { col = vec3(0.6, 0.4, 0.2); glow = vec3(2.1, 1.05, 0.34) * (0.85 + 0.15 * sin(uClock.x * 7.0 + vW.x * 3.0)); }
  // Weed and barnacles up to the tide line.
  vec3 slime = mix(vec3(0.030, 0.042, 0.018), vec3(0.30, 0.29, 0.25), smoothstep(0.62, 0.74, tri(vW, n, 1.3).g) * smoothstep(0.2, 0.7, vW.y));
  col = mix(col, slime, wet * 0.86 * step(code, 9.5)); rough = mix(rough, 0.36, wet * 0.8);
`;

const TIMBER_LOW = /* glsl */ `${DYE}
vec3 timber(vec2 at, float high) {
  float code = floor(at.y / 64.0), board = floor(mod(at.y, 64.0)), id = fract(at.y * 0.618);
  if (code > 9.5) return vec3(2.2, 1.1, 0.4);
  vec3 c = vec3(0.42, 0.35, 0.27) * (0.62 + 0.75 * id);
  if (code > 7.5) c = code > 8.5 ? vec3(0.03, 0.045, 0.05) : vec3(0.50, 0.43, 0.25) * (0.7 + 0.5 * id);
  else if (code > 5.5) c = code > 6.5 ? vec3(0.75, 0.46, 0.15) : vec3(0.15, 0.08, 0.05);
  else if (code > 4.5) c = dye(board) * 1.25;
  else if (code > 2.5) c = code > 3.5 ? vec3(0.36, 0.29, 0.18) : board > 8.5 && board < 10.5 ? dye(board) * 1.15 : vec3(0.70, 0.63, 0.50);
  else if (code > 1.5) c = vec3(0.50, 0.40, 0.24) * (0.55 + 0.7 * fract(at.y * 0.37)) * (board > 58.5 ? 0.4 : 1.0);
  else if (code > 0.5) c = vec3(0.15, 0.10, 0.065);
  return c * mix(vec3(1.0), vec3(0.24, 0.28, 0.17), smoothstep(1.6, 0.6, high));
}`;

// Old laterite and sandstone. uv.x is how open the block sits, uv.y its own shade.
const TEMPLE = /* glsl */ `
  float spot = max(length(dFdx(vW)), length(dFdy(vW))), near = 1.0 - smoothstep(0.015, 0.06, spot), middle = 1.0 - smoothstep(0.06, 0.25, spot);
  vec4 a = tri(vW, n, 0.027), b = tri(vW, n, 0.13), d = tri(vW, n, 0.55);
  float kept = step(1.5, vS.y);
  col = mix(mix(vec3(0.36, 0.285, 0.205), vec3(0.53, 0.46, 0.355), min(vS.y, 1.0)), mix(vec3(0.62, 0.47, 0.27), vec3(0.80, 0.70, 0.50), vS.y - 2.0), kept) * mix(0.66, 1.14, b.r) * mix(0.78, 1.16, d.r);
  col = mix(col, vec3(0.42, 0.185, 0.095), smoothstep(0.50, 0.70, a.a * 0.6 + fract(vS.y) * 0.4) * 0.45 * (1.0 - kept));
  col = mix(col, vec3(0.50, 0.50, 0.44), smoothstep(0.60, 0.72, b.g * 0.35 + d.r * 0.55) * 0.35);
  float rain = smoothstep(0.42, 0.68, mix(texture2D(tDetail, vec2(vW.x * 0.21, vW.y * 0.02)).r, texture2D(tDetail, vec2(vW.z * 0.21, vW.y * 0.02)).r, step(abs(n.z), abs(n.x)))) * (1.0 - abs(n.y));
  col = mix(col, vec3(0.055, 0.055, 0.050), rain * mix(0.60, 0.38, kept));
  float moss = smoothstep(0.42, 0.66, a.r * 0.6 + b.r * 0.45 + n.y * 0.16);
  col = mix(col, mix(vec3(0.050, 0.085, 0.018), vec3(0.145, 0.175, 0.045), d.r), moss * mix(0.72, 0.16, kept));
  col *= mix(0.30, 1.0, vS.x);
  bump = b.r * 0.10 * middle + d.r * 0.035 * middle + tri(vW, n, 2.1).r * 0.008 * near; rough = 0.92;
`;

const plain = (light, o) => ({ light, make: () => plainMaterial(light, o) });

export const surfaces = {
  karst: {
    flat: 0.3, body: KARST, pars, uniforms: own,
    light: 'vec3(0.6,0.55,0.45)', make: () => rockMaterial(),
  },
  seabed: {
    flat: 0, body: SEABED, pars, uniforms: own,
    ...plain('mix(mix(vec3(0.72,0.66,0.545), vec3(0.82,0.765,0.65), t), mix(vec3(0.36,0.34,0.28), vec3(0.15,0.21,0.07), smoothstep(0.35,0.75,t)), max(step(distance(p.xz,vec2(0.0,-1200.0)),122.0), step(p.z,-832.0)*step(-1160.0,p.z)))', { sand: true }),
  },
  timber: {
    flat: 0, body: TIMBER, pars: TIMBER_PARS, uniforms: own,
    ...plain('timber(uv, p.y)', { pars: TIMBER_LOW }),
  },
  root: {
    flat: 0, body: /* glsl */ `
      vec4 a = tri(vW * vec3(1.0, 0.35, 1.0), n, 0.21), d = tri(vW * vec3(1.0, 0.4, 1.0), n, 0.8); float spot = max(length(dFdx(vW)), length(dFdy(vW))), middle = 1.0 - smoothstep(0.05, 0.25, spot);
      col = mix(vec3(0.30, 0.255, 0.20), vec3(0.50, 0.455, 0.385), a.r) * mix(0.62, 1.12, d.r) * mix(0.35, 1.0, vS.x);
      col = mix(col, vec3(0.07, 0.10, 0.025), smoothstep(0.50, 0.68, a.a) * smoothstep(-0.1, 0.7, n.y) * 0.7);
      bump = a.r * 0.14 * middle + d.r * 0.03 * middle; rough = 0.9;`, pars, uniforms: own,
    ...plain('mix(vec3(0.34,0.28,0.22), vec3(0.54,0.49,0.41), t) * mix(0.45, 1.0, uv.x)'),
  },
  temple: {
    flat: 0, body: TEMPLE, pars, uniforms: own,
    ...plain('mix(mix(mix(vec3(0.46,0.37,0.27), vec3(0.64,0.56,0.43), min(uv.y,1.0)), vec3(0.80,0.67,0.44), step(1.5,uv.y)), vec3(0.16,0.22,0.07), smoothstep(0.55,0.95,n.y) * (0.25 + 0.5 * t) * step(uv.y,1.5)) * mix(0.4, 1.0, uv.x)'),
  },
};
