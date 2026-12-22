import { LAVA, LIT_GLSL } from './lava.js';

const own = { uniforms: () => LAVA, pars: LIT_GLSL };

// On Low a surface is one colour per corner, so the light from below is worked out there too.
const low = (albedo, { reach = 48, power = 9 } = {}) => ({
  bright: true, textured: true,
  light: `(${albedo}) * (mix(vec3(0.16,0.17,0.21), vec3(0.95,1.15,1.5), n.y * 0.5 + 0.5) + max(0.0, dot(n, uSunDir)) * uSunCol * 0.5 + uClock.y)
    + (${albedo}) * vec3(1.0,0.36,0.07) * ${power.toFixed(1)} * pow(0.5 - 0.5 * n.y, 1.2) * exp(-max(p.y + 34.0, 0.0) / ${reach.toFixed(1)})
    + vec3(1.0,0.30,0.03) * exp(-max(p.y + 34.0, 0.0) * 0.35)`,
});

const ROCK = (size) => /* glsl */ `
  const float Z = ${size.toFixed(3)};
  float h = vW.y - LAKE, eye = distance(cameraPosition, vW);
  vec4 a = tri(vW, n, 0.0115 * Z);
  vec3 q = vW + (a.rrb - 0.5) * vec3(9.0, 4.0, 9.0) / Z;
  vec4 b = tri(q * vec3(1.0, 0.62, 1.0), n, 0.046 * Z), d = tri(vW, n, 0.21 * Z);
  float crack = smoothstep(0.0, 0.15, b.g), close = 1.0 - smoothstep(26.0, 130.0, eye);
  float strata = 0.5 + 0.5 * sin(vW.y * 0.47 * Z + a.r * 9.0 + b.a * 2.4);
  vec3 rock = mix(uRockA, uRockB, smoothstep(0.30, 0.78, a.r * 0.45 + strata * 0.30 + d.b * 0.25));
  rock = mix(rock, uRockC, smoothstep(0.56, 0.74, a.a * 0.6 + b.r * 0.4) * 0.6);
  rock *= mix(0.42, 1.0, crack) * mix(0.66, 1.24, d.r) * mix(0.82, 1.12, b.r);
  bump = crack * 0.42 + b.r * 1.7 + d.r * 0.46 + d.b * 0.12;
  if (close > 0.0) {
    vec4 grain = tri(q + d.g * 0.2, n, 0.83 * Z);
    rock *= 1.0 + (grain.r - 0.5) * 0.7 * close;
    bump += (grain.r * 0.10 + grain.g * 0.05) * close;
  }
  float glass = smoothstep(0.50, 0.64, b.r + (a.a - 0.5) * 0.4) * (1.0 - smoothstep(0.35, 0.7, n.y));
  rock = mix(rock, vec3(0.007, 0.008, 0.011), glass * 0.75);
`;
const ASH = (from, to) => /* glsl */ `
  float ash = smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, n.y + (d.r - 0.5) * 0.55 + (b.r - 0.5) * 0.35);
  rock = mix(rock, uDirt * (0.74 + 0.5 * d.b), ash);
  rough = mix(mix(0.84, 0.20, glass), 0.96, ash);
  bump *= 1.0 - ash * 0.55;
`;
const FISSURES = /* glsl */ `
  float seam = tri(vW + (a.rrb - 0.5) * 11.0, n, 0.0125).g + (d.r - 0.5) * 0.10;
  float alive = smoothstep(0.52, 0.70, a.a * 0.55 + a.r * 0.35 + 0.42 * exp(-h / 24.0)) * exp(-h / 46.0);
  float hot = smoothstep(0.075, 0.0, seam) * alive;
  glow += ember(hot * (0.72 + 0.1 * sin(uClock.x * 1.1 + vW.x * 0.2))) + vec3(0.9, 0.10, 0.012) * smoothstep(0.34, 0.0, seam) * alive * 0.22;
  glow += ember(0.86 * exp(-h * 0.55 - b.r * 1.6 + 0.4)) * smoothstep(9.0, 0.0, h);
`;

export default {
  cinderRock: { ...own, ...low('mix(vec3(0.055,0.052,0.060), vec3(0.17,0.165,0.17), smoothstep(0.35,0.85,n.y) * 0.8 + t * 0.2)'), flat: 0.42, body: /* glsl */ `${ROCK(1)}${ASH(0.52, 0.80)}
    vec3 N = bumped(vW, n, bump, smoothstep(300.0, 60.0, eye) * 0.85 + 0.15);
    col = rock; glow = molten(vW, N, rock, 1.0 - rough);
    ${FISSURES}` },
  craterWall: { ...own, ...low('mix(vec3(0.050,0.048,0.058), vec3(0.15,0.15,0.16), smoothstep(0.3,0.8,n.y) * 0.8 + t * 0.2)', { reach: 80 }), flat: 0.55, body: /* glsl */ `${ROCK(0.22)}${ASH(0.42, 0.74)}
    col = rock; glow = molten(vW, n, rock, (1.0 - rough) * 0.4);
    float drain = texture2D(tDetail, vec2((abs(n.x) > abs(n.z) ? vW.z : vW.x) * 0.0043, vW.y * 0.0006)).r;
    col *= mix(1.0, 0.5, smoothstep(0.5, 0.75, drain));` },
  lavaTube: { ...own, ...low('mix(vec3(0.075,0.062,0.062), vec3(0.12,0.10,0.10), t)', { reach: 30, power: 13 }), flat: 0.3, body: /* glsl */ `${ROCK(1)}
    vec4 drip = tri(vW * vec3(1.0, 0.16, 1.0), n, 0.16);
    glass = max(glass, smoothstep(0.42, 0.66, drip.r) * 0.8);
    rock *= mix(0.7, 1.15, drip.r); bump += drip.r * 0.7;
    rough = mix(0.72, 0.16, glass);
    vec3 N = bumped(vW, n, bump, 0.8);
    col = rock; glow = molten(vW, N, rock * 1.5, 1.2 - rough);
    ${FISSURES}` },
  cinderColumns: { ...own, ...low('mix(vec3(0.060,0.060,0.072), vec3(0.18,0.18,0.19), smoothstep(0.5,0.9,n.y) * 0.8 + t * 0.2)'), flat: 0, body: /* glsl */ `
    float h = vW.y - LAKE, eye = distance(cameraPosition, vW);
    vec4 a = tri(vW, n, 0.017), b = tri(vW, n, 0.083), d = tri(vW, n, 0.33);
    vec3 rock = mix(uRockA, uRockB, smoothstep(0.3, 0.75, a.r * 0.6 + d.b * 0.4)) * mix(0.62, 1.15, d.r) * mix(0.6, 1.0, smoothstep(0.0, 0.22, b.g));
    float joint = smoothstep(0.455, 0.5, abs(fract(vW.y * 0.155 + floor(vW.x * 0.24) * 0.37 + floor(vW.z * 0.27) * 0.61 + a.r * 0.3) - 0.5));
    rock *= 1.0 - joint * 0.6;
    float glass = smoothstep(0.44, 0.66, tri(vW * vec3(1.0, 0.14, 1.0), n, 0.21).r);
    bump = b.r * 0.55 + d.r * 0.2 + d.b * 0.05 - joint * 0.3;
    float cap = smoothstep(0.62, 0.9, n.y + (d.r - 0.5) * 0.3);
    rock = mix(rock, uDirt * (0.75 + 0.5 * d.b), cap);
    rough = mix(mix(0.62, 0.20, glass), 0.95, cap);
    vec3 N = bumped(vW, n, bump, 0.9);
    col = rock; glow = molten(vW, N, rock, 1.0 - rough);
    glow += ember(0.85 * exp(-h * 0.5 - b.r * 1.4 + 0.3)) * smoothstep(9.0, 0.0, h);` },
  forgeStone: { ...own, ...low('mix(vec3(0.088,0.078,0.078), vec3(0.20,0.19,0.19), smoothstep(0.5,0.9,n.y) * 0.7 + t * 0.3)'), flat: 0, body: /* glsl */ `
    float eye = distance(cameraPosition, vW);
    vec4 a = tri(vW, n, 0.018), b = tri(vW, n, 0.088), d = tri(vW, n, 0.37);
    vec2 g = vec2(vS.x / 5.2, vS.y / 2.7); g.x += floor(g.y) * 0.5 + 0.13;
    vec2 id = floor(g), f = abs(fract(g) - 0.5);
    float joint = max(smoothstep(0.470, 0.496, f.x), smoothstep(0.445, 0.492, f.y)) * (1.0 - smoothstep(140.0, 420.0, eye)) * step(abs(n.y), 0.7);
    float tone = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5);
    vec3 rock = mix(uMarbleDark, uMarble, clamp(a.r * 0.5 + tone * 0.34 + d.b * 0.2 - 0.12, 0.0, 1.0)) * mix(0.68, 1.12, d.r) * mix(0.62, 1.0, smoothstep(0.0, 0.18, b.g));
    float soot = texture2D(tDetail, vec2((abs(n.x) > abs(n.z) ? vW.z : vW.x) * 0.045, vW.y * 0.006)).r;
    rock *= mix(1.0, 0.36, smoothstep(0.46, 0.74, soot * 0.7 + a.a * 0.35)) * (1.0 - joint * 0.72);
    float ash = smoothstep(0.62, 0.88, n.y + (d.r - 0.5) * 0.45);
    rock = mix(rock, uDirt * (0.8 + 0.4 * d.b), ash * 0.85);
    rough = 0.80 - smoothstep(0.5, 0.7, b.r) * 0.25;
    bump = b.r * 0.42 + d.r * 0.20 + d.b * 0.05 - joint * 0.42;
    vec3 N = bumped(vW, n, bump, 0.9);
    col = rock; glow = molten(vW, N, rock, 1.0 - rough);
    float h = vW.y - LAKE, vein = smoothstep(0.60, 0.80, a.r * 0.6 + a.a * 0.5) * exp(-h / 60.0);
    glow += ember(joint * vein * 0.62);
    glow += ember(0.85 * exp(-h * 0.5 - b.r * 1.4 + 0.3)) * smoothstep(9.0, 0.0, h);` },
  forgeIron: { ...own, ...low('mix(vec3(0.052,0.050,0.056), vec3(0.12,0.078,0.060), t * t)', { power: 11 }), flat: 0, body: /* glsl */ `
    float h = vW.y - LAKE;
    vec4 a = tri(vW, n, 0.03), b = tri(vW, n, 0.15), d = tri(vW, n, 0.62);
    float rust = smoothstep(0.46, 0.72, a.r * 0.45 + b.r * 0.35 + d.r * 0.25);
    float dent = tri(vW, n, 0.24).g;
    vec3 rock = mix(vec3(0.050, 0.052, 0.058) * (0.7 + 0.6 * d.b), mix(vec3(0.060, 0.026, 0.016), vec3(0.135, 0.060, 0.030), d.r), rust * 0.85);
    float worn = smoothstep(0.58, 0.74, b.r * 0.7 + d.b * 0.3) * (1.0 - rust);
    rock = mix(rock, vec3(0.20, 0.205, 0.22), worn * 0.5);
    float ash = smoothstep(0.70, 0.95, n.y + (d.r - 0.5) * 0.4) * smoothstep(0.35, 0.6, a.r + d.r * 0.2);
    rock = mix(rock, uDirt * 0.8, ash * 0.7);
    metal = mix(0.75, 0.1, max(rust, ash)); rough = mix(mix(0.30, 0.78, rust), 0.95, ash) + (d.b - 0.5) * 0.12;
    bump = smoothstep(0.0, 0.5, dent) * 0.085 + d.r * 0.03 + rust * d.b * 0.05;
    vec3 N = bumped(vW, n, bump, 1.0);
    col = rock; glow = molten(vW, N, rock, 1.5 - rough);
    glow += ember(0.62 * exp(-max(h - 2.0, 0.0) / 5.0) * (0.75 + 0.5 * d.r));` },
  lavaRun: { ...own, light: 'vec3(1.25,0.52,0.08)', bright: true, textured: true, flat: 0, body: /* glsl */ `
    float t = uClock.x;
    vec2 q = vec2(vS.x * 0.030, vS.y * 0.011 - t * 0.055);
    float a = texture2D(tDetail, q).a, b = texture2D(tDetail, q * vec2(2.1, 2.6) + a * 0.12 - vec2(0.0, t * 0.05)).r;
    float skin = smoothstep(0.50, 0.68, a * 0.6 + b * 0.5);
    col = vec3(0.02); rough = 0.8;
    glow = ember(mix(0.98, 0.42, skin) - 0.12 * smoothstep(0.55, 0.7, b));` },
};
