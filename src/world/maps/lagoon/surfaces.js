import { tiles } from './tiles.js';

const own = () => ({ tLight: { value: tiles().light } });
const pars = /* glsl */ `
uniform sampler2D tLight;
// Relief reads softer mips than colour does. Its slope is taken per pixel, and sharp mips turn that into grit.
vec4 soft(vec3 p, vec3 n, float s) {
  vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
  return texture2D(tDetail, p.zy * s, 1.6) * w.x + texture2D(tDetail, p.xz * s + 0.37, 1.6) * w.y + texture2D(tDetail, p.xy * s + 0.71, 1.6) * w.z;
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
  vec3 warped = vW + (a.rrb - 0.5) * vec3(8.0, 5.0, 8.0);
  vec4 b = tri(warped * vec3(1.0, 0.36, 1.0), n, 0.047), d = tri(vW * vec3(1.0, 0.62, 1.0), n, 0.19);
  float steep = 1.0 - smoothstep(0.25, 0.75, abs(n.y)), across = smoothstep(0.3, 0.7, n.x * n.x / (n.x * n.x + n.z * n.z + 1e-4));
  // Rain runs: long stains that start somewhere up the wall and fade on the way down.
  vec4 runA = mix(texture2D(tDetail, vec2(vW.x * 0.075, vW.y * 0.0052)), texture2D(tDetail, vec2(vW.z * 0.075 + 0.3, vW.y * 0.0052)), across);
  vec4 runB = mix(texture2D(tDetail, vec2(vW.x * 0.26, vW.y * 0.011)), texture2D(tDetail, vec2(vW.z * 0.26 + 0.6, vW.y * 0.011)), across);
  float black = smoothstep(0.56, 0.80, runA.r * 0.66 + runB.r * 0.30 + (a.b - 0.5) * 0.5 + (a.r - 0.5) * 0.75) * steep;
  float rust = smoothstep(0.47, 0.70, runA.a * 0.36 + b.r * 0.34 + a.a * 0.36) * steep * smoothstep(0.45, -0.25, n.y);
  vec3 pale = mix(vec3(0.60, 0.50, 0.375), vec3(0.70, 0.655, 0.56), smoothstep(0.34, 0.66, a.r));
  pale = mix(pale, vec3(0.40, 0.395, 0.385), smoothstep(0.44, 0.70, b.r) * 0.62);
  vec3 rock = mix(pale, vec3(0.62, 0.31, 0.115), rust * 0.72);
  rock = mix(rock, vec3(0.085, 0.088, 0.094), black * 0.78);
  rock *= 1.0 - 0.22 * smoothstep(0.52, 0.72, runB.r) * steep;
  float crack = smoothstep(0.0, 0.17, b.g);
  rock *= mix(0.74, 1.0, crack) * mix(0.80, 1.16, d.b) * mix(0.80, 1.12, d.r);
  vec4 bs = soft(warped * vec3(1.0, 0.36, 1.0), n, 0.047), ds = soft(vW * vec3(1.0, 0.62, 1.0), n, 0.19);
  bump = (smoothstep(0.0, 0.3, bs.g) * 0.26 + bs.r * 1.6) * wide + ds.r * 0.40 * middle;
  if (near > 0.01) {
    vec4 grain = tri(warped, n, 0.71);
    rock *= 1.0 + (grain.r - 0.5) * 0.62 * near;
    bump += soft(warped, n, 0.71).r * 0.075 * near;
  }
  // Plants take every shelf the rain can reach.
  vec4 g = tri(vW, vec3(0.0, 1.0, 0.0), 0.021);
  float shelf = n.y + (b.r - 0.5) * 0.62 + (d.r - 0.5) * 0.26, lush = smoothstep(0.30, 0.52, shelf) * smoothstep(3.0, 7.5, vW.y + b.r * 4.0) * (1.0 - cave) * smoothstep(0.12, 0.4, open);
  vec3 plants = mix(vec3(0.022, 0.060, 0.012), vec3(0.105, 0.185, 0.030), smoothstep(0.3, 0.75, g.r * 0.6 + d.b * 0.5)) * mix(0.45, 1.15, d.r);
  col = mix(rock, plants, lush);
  // The tide line: weed below, a pale crust of shells above it.
  float tide = vW.y + (b.r - 0.5) * 1.5 + (d.b - 0.5) * 0.7;
  col = mix(col, vec3(0.055, 0.058, 0.036) * (0.6 + 0.8 * d.b), smoothstep(2.9, 1.5, tide) * 0.88);
  col = mix(col, vec3(0.46, 0.44, 0.38) * (0.55 + 0.7 * d.b), smoothstep(0.5, 0.95, tide) * smoothstep(1.75, 1.1, tide) * 0.55);
  float wet = smoothstep(1.3, 0.2, tide);
  rough = mix(mix(0.90, 0.97, lush), 0.34, wet); rough = mix(rough, 0.55, black * 0.6 + cave * 0.5);
  bump *= mix(1.0, 0.5, lush);
  col *= mix(0.24, 1.0, smoothstep(0.02, 0.85, open)) * mix(1.0, 0.62, cave);
  // Light thrown up from the water: gold dancing under the ledges outside, blue-green in the cave.
  float low = exp(-max(vW.y, 0.0) * mix(0.17, 0.075, cave));
  float dance = web(vW.xz + vW.y * vec2(0.6, 0.35) + n.xz * 3.0, uClock.x * 1.6);
  glow = rock * uSunCol * (0.018 + 0.085 * dance) * low * smoothstep(0.35, -0.3, n.y) * (1.0 - cave) * step(0.0, vW.y);
  glow += vec3(0.010, 0.215, 0.235) * (0.22 + 0.95 * dance) * low * cave * mix(0.55, 1.0, crack) * (0.5 + rock);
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
  // Reef: dark heads of coral with colour in them, thick where the slow noise says so.
  float patchy = a.r * 0.62 + b.r * 0.46 + d.r * 0.16, reef = smoothstep(0.60, 0.70, patchy) * smoothstep(0.9, 2.2, deep) * vS.y;
  vec3 coral = mix(vec3(0.075, 0.085, 0.045), vec3(0.23, 0.155, 0.085), d.r);
  coral = mix(coral, vec3(0.40, 0.15, 0.17), smoothstep(0.62, 0.78, texture2D(tDetail, vW.xz * 0.077 + 0.6).r) * 0.7);
  coral = mix(coral, vec3(0.13, 0.20, 0.30), smoothstep(0.62, 0.78, texture2D(tDetail, vW.xz * 0.061 + 0.1).a) * 0.6);
  coral *= 0.45 + 1.05 * d.g * (0.6 + 0.7 * g.r);
  float weed = smoothstep(0.55, 0.68, texture2D(tDetail, vW.xz * 0.011 + 0.55).r + (d.a - 0.5) * 0.3) * smoothstep(1.4, 3.0, deep) * (1.0 - reef);
  col = mix(sand, vec3(0.085, 0.125, 0.045) * (0.6 + 0.8 * d.a), weed * 0.72);
  col = mix(col, coral, reef);
  bump += reef * (d.g * 0.5 * near + b.r * 0.8);
  // Wet sand near the edge, dry and pale higher up.
  float wet = smoothstep(0.75, 0.12, vW.y + (b.r - 0.5) * 0.35);
  col *= mix(1.12, 0.66, wet * step(-0.4, vW.y)) * mix(0.35, 1.0, vS.x);
  col = mix(col, col * vec3(0.86, 0.90, 0.84), smoothstep(0.62, 0.78, b.a) * 0.4);
  rough = mix(0.96, 0.38, wet);
  // Caustics fall with the sun, so they follow the shadows.
  float web1 = web(vW.xz + uSunDir.xz * deep, uClock.x), focus = smoothstep(0.0, 1.2, deep) * exp(-deep * 0.055);
  col *= mix(1.0, 0.46 + 0.92 * web1, focus * 0.9 * vS.x);
`;

export const surfaces = {
  karst: {
    flat: 0.3, body: KARST, pars, uniforms: own, textured: true,
    light: 'mix(mix(vec3(0.40,0.37,0.33), vec3(0.74,0.67,0.56), t) * mix(vec3(1.0), vec3(1.0,0.72,0.46), smoothstep(0.1,-0.6,n.y)), vec3(0.075,0.15,0.028) * (0.7 + 0.8 * t), smoothstep(0.34,0.60,n.y) * smoothstep(3.0,8.0,p.y) * (1.0 - uv.y)) * mix(0.30, 1.05, smoothstep(0.05,0.8,uv.x)) * mix(vec3(1.0), vec3(0.13,0.16,0.18), smoothstep(2.6,1.4,p.y)) * (1.0 - 0.5 * uv.y) + vec3(0.0,0.10,0.115) * uv.y * exp(-max(p.y,0.0) * 0.06)',
  },
  seabed: {
    flat: 0, body: SEABED, pars, uniforms: own, textured: true,
    light: 'mix(vec3(0.95,0.80,0.58), vec3(1.05,0.92,0.70), t) * mix(0.72, 1.0, smoothstep(0.1,0.9,p.y))',
  },
};
