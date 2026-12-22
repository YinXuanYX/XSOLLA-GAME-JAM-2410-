import { LAVA, LIT_GLSL } from './lava.js';

const own = { uniforms: () => LAVA, pars: LIT_GLSL, shade: true, flat: 0 };

// Phones: one colour per corner, no light sums in the pixel. Cool daylight from above, the lake from below,
// and a bright line where rock meets lava. `uv.x` says what the corner is made of, see prefabs.js.
const AT = 'max(p.y + 34.0, 0.0)';
const low = (albedo, reach = 30) => ({
  bright: true, textured: true,
  light: `(${albedo}) * (mix(vec3(0.10,0.105,0.14), vec3(0.62,0.74,1.0), smoothstep(-0.35, 1.0, n.y)) + max(0.0, dot(n, uSunDir)) * uSunCol * 0.34 + uClock.y)
    + (${albedo}) * vec3(1.0,0.36,0.065) * 11.0 * pow(0.5 - 0.5 * n.y, 1.1) * (exp(-${AT} / ${reach.toFixed(1)}) + 0.05)
    + vec3(1.15,0.30,0.02) * exp(-${AT} * 0.42)`,
});
const ROCKY = 'mix(vec3(0.034,0.033,0.040), vec3(0.125,0.122,0.130), smoothstep(0.45,0.9,n.y) * 0.85 + t * 0.15)';
const PLAIN = `uv.x < 0.5 ? mix(vec3(0.052,0.048,0.052), vec3(0.13,0.127,0.135), smoothstep(0.5,0.95,n.y) * 0.8 + t * 0.25)
  : uv.x < 1.5 ? mix(vec3(0.034,0.034,0.040), vec3(0.090,0.046,0.030), t) : ${ROCKY}`;
const mask = (from, to, value) => `smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, ${value})`;

// Three sizes of broken rock: the cliff, the ledge you could stand on, the edge you could cut a hand on.
const FACET = (k) => /* glsl */ `{ vec3 f = normalize(cross(dFdx(vW), dFdy(vW))); n = normalize(mix(n, dot(f, n) < 0.0 ? -f : f, ${k.toFixed(2)})); }
`;
const ROCK = (size) => /* glsl */ `${FACET(0.55)}
  float h = vW.y - LAKE, eye = distance(cameraPosition, vW), close = 1.0 - smoothstep(35.0, 150.0, eye);
  vec4 a = tri(vW, n, ${(0.0105 * size).toFixed(5)}), b = tri(vW, n, ${(0.052 * size).toFixed(5)});
  vec3 push = vec3(0.0);
  vec4 r1 = relief(tRock, vW, n, ${(0.021 * size).toFixed(5)}, push, 1.55);
  vec4 r2 = relief(tRock, vW, n, ${(0.083 * size).toFixed(5)}, push, 1.25), r3 = r2;
  if (close > 0.0) r3 = relief(tRock, vW, n, ${(0.31 * size).toFixed(5)}, push, 0.85 * close);
  float cavity = r1.b * 0.45 + r2.b * 0.38 + r3.b * 0.17;
  float band = 0.5 + 0.5 * sin(vW.y * ${(0.33 * size).toFixed(3)} + a.r * 10.0 + r1.b * 2.0);
  vec3 rock = mix(uRockA, uRockB, smoothstep(0.25, 0.80, b.r * 0.40 + band * 0.26 + cavity * 0.34));
  rock = mix(rock, uRockC, ${mask(0.55, 0.72, 'a.a * 0.62 + b.a * 0.38')} * 0.65);
  rock *= mix(0.30, 1.35, smoothstep(0.28, 0.70, cavity));
  shade = normalize(n + push);
  float glass = smoothstep(0.35, 0.8, r2.a * 0.65 + r1.a * 0.45) * smoothstep(0.42, 0.58, a.a) * smoothstep(0.42, 0.52, cavity);
  rock = mix(rock, vec3(0.008, 0.009, 0.012), glass * 0.85);
`;
const ASH = (from, to) => /* glsl */ `
  float ash = smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, shade.y * 0.55 + n.y * 0.45 + (b.r - 0.5) * 0.45 - (cavity - 0.5) * 0.35);
  rock = mix(rock, uDirt * (0.62 + 0.5 * b.r + 0.35 * (cavity - 0.5)), ash);
  rough = mix(mix(0.80, 0.27, glass), 0.97, ash);
  shade = normalize(mix(shade, n + push * 0.35, ash));
`;
// Cracks that reach the heat, and the bright line where the rock stands in the lake.
const FISSURES = /* glsl */ `
  float seam = tri(vW + (a.rrb - 0.5) * 11.0, n, 0.0125).g + (0.5 - cavity) * 0.10;
  float alive = smoothstep(0.55, 0.72, a.a * 0.55 + a.r * 0.35 + 0.36 * exp(-h / 20.0)) * exp(-h / 38.0);
  float hot = smoothstep(0.060, 0.0, seam) * alive;
  glow += ember(hot * (0.72 + 0.1 * sin(uClock.x * 1.1 + vW.x * 0.2))) + vec3(0.9, 0.10, 0.012) * smoothstep(0.26, 0.0, seam) * alive * 0.16;
  glow += ember((0.90 - cavity * 0.75) * exp(-h * 0.95 + 0.30)) * smoothstep(5.0, 0.0, h);
`;

const plain = low(PLAIN);
export default {
  // Only ever drawn on Low and Ultra Low, where the colour below is all there is to it.
  cinderPlain: { flat: 0, body: 'col = vec3(0.05);', ...plain, light: `uv.x > 4.5 && uv.x < 5.5 ? mix(vec3(0.10,0.05,0.04), vec3(1.4,0.60,0.10), exp(-uv.y * uv.y / 800.0)) : uv.x > 3.5 && uv.x < 4.5 ? vec3(1.3,0.50,0.06) : ${plain.light}` },
  cinderRock: { ...own, ...low(ROCKY), body: /* glsl */ `${ROCK(1)}${ASH(0.54, 0.80)}
    col = rock; glow = molten(vW, shade, rock, 1.0 - rough);
    ${FISSURES}` },
  craterWall: { ...own, ...low(ROCKY, 60), body: /* glsl */ `${FACET(0.45)}
    float h = vW.y - LAKE;
    vec4 a = tri(vW, n, 0.0021), b = tri(vW, n, 0.011);
    vec3 push = vec3(0.0);
    vec4 r1 = relief(tRock, vW, n, 0.0036, push, 1.6), r2 = relief(tRock, vW, n, 0.0170, push, 1.3);
    float cavity = r1.b * 0.55 + r2.b * 0.45, band = 0.5 + 0.5 * sin(vW.y * 0.085 + a.r * 9.0 + r1.b);
    vec3 rock = mix(uRockA, uRockB, smoothstep(0.3, 0.8, b.r * 0.4 + band * 0.4 + cavity * 0.2)) * mix(0.18, 1.15, smoothstep(0.28, 0.72, cavity));
    rock = mix(rock, uRockC, ${mask(0.54, 0.70, 'a.a * 0.6 + band * 0.4')} * 0.6);
    shade = normalize(n + push);
    float ash = smoothstep(0.60, 0.92, n.y * 0.6 + shade.y * 0.4 + (b.r - 0.5) * 0.5);
    rock = mix(rock, uDirt * (0.22 + 0.3 * b.r), ash * 0.8); rough = 0.93;
    col = rock; glow = molten(vW, shade, rock, 0.1);` },
  lavaTube: { ...own, ...low(ROCKY), body: /* glsl */ `
    float h = vW.y - LAKE, eye = distance(cameraPosition, vW), close = 1.0 - smoothstep(30.0, 120.0, eye);
    vec4 a = tri(vW, n, 0.0105), b = tri(vW, n, 0.052), drip = tri(vW * vec3(1.0, 0.10, 1.0) + b.r * 0.6, n, 0.19);
    vec3 push = vec3(0.0);
    vec4 r1 = relief(tRock, vW, n, 0.024, push, 1.35), r2 = relief(tCrust, vW, n, 0.072, push, 1.05);
    if (close > 0.0) relief(tCrust, vW, n, 0.24, push, 0.7 * close);
    float cavity = r1.b * 0.5 + r2.b * 0.5;
    float ledge = smoothstep(0.80, 0.98, sin(vW.y * 1.15 + a.r * 5.0) * 0.5 + 0.5);
    vec3 rock = mix(uRockA, uRockB, smoothstep(0.3, 0.75, b.r * 0.5 + cavity * 0.5)) * mix(0.20, 1.30, smoothstep(0.26, 0.74, cavity));
    rock = mix(rock, uRockC, smoothstep(0.54, 0.72, a.a) * 0.5);
    float glass = smoothstep(0.46, 0.62, drip.r + (r2.a - 0.5) * 0.3);
    rock = mix(rock, vec3(0.012, 0.010, 0.011), glass * 0.8) * (1.0 + ledge * 0.5);
    shade = normalize(n + push); rough = mix(0.85, 0.24, glass);
    col = rock; glow = molten(vW, shade, rock * 0.85, 1.05 - rough);
    ${FISSURES}` },
  cinderColumns: { ...own, ...low(ROCKY), body: /* glsl */ `
    float h = vW.y - LAKE, eye = distance(cameraPosition, vW);
    vec4 a = tri(vW, n, 0.017), b = tri(vW, n, 0.083);
    vec3 push = vec3(0.0);
    vec4 r1 = relief(tRock, vW, n, 0.060, push, 0.80), r2 = relief(tRock, vW, n, 0.27, push, 0.60 * smoothstep(150.0, 40.0, eye));
    float cavity = r1.b * 0.6 + r2.b * 0.4;
    float lift = floor(vW.x * 0.24) * 0.37 + floor(vW.z * 0.27) * 0.61, y = abs(fract(vW.y * 0.155 + lift) - 0.5);
    float joint = smoothstep(0.462, 0.494, y + (b.b - 0.5) * 0.02), chipped = smoothstep(0.40, 0.49, y + (r1.b - 0.5) * 0.12);
    vec3 rock = mix(uRockA, uRockB, smoothstep(0.3, 0.75, a.r * 0.5 + cavity * 0.5)) * mix(0.35, 1.30, smoothstep(0.3, 0.7, cavity)) * mix(0.86, 1.2, fract(lift * 5.7));
    rock *= (1.0 - joint * 0.55) * (1.0 + chipped * (1.0 - joint) * 0.35);
    push.y += (fract(vW.y * 0.155 + lift) > 0.5 ? 1.0 : -1.0) * chipped * 0.7;
    float glass = smoothstep(0.46, 0.62, tri(vW * vec3(1.0, 0.14, 1.0), n, 0.21).r) * (1.0 - chipped);
    shade = normalize(n + push);
    float cap = smoothstep(0.55, 0.86, shade.y * 0.5 + n.y * 0.5 + (b.r - 0.5) * 0.3);
    rock = mix(rock, uDirt * (0.66 + 0.5 * b.r), cap);
    rough = mix(mix(0.70, 0.30, glass), 0.96, cap);
    col = rock; glow = molten(vW, shade, rock, 1.0 - rough);
    glow += ember((0.95 - cavity * 0.8) * exp(-h * 0.55 + 0.35)) * smoothstep(8.0, 0.0, h);` },
  // Masonry. Blocks are drawn on the face in metres, then worn, chipped, shifted and stained.
  forgeStone: { ...own, ...low(ROCKY), body: /* glsl */ `
    float h = vW.y - LAKE, eye = distance(cameraPosition, vW), sharp = 1.0 - smoothstep(170.0, 420.0, eye);
    vec4 a = tri(vW, n, 0.018), b = tri(vW, n, 0.088);
    vec3 push = vec3(0.0);
    vec4 r1 = relief(tRock, vW, n, 0.055, push, 0.42), r2 = relief(tRock, vW, n, 0.21, push, 0.62 * smoothstep(170.0, 50.0, eye));
    vec2 g = vec2(vS.x / 4.6, vS.y / 2.3 + 0.17 * sin(vS.y * 1.37) + (b.b - 0.5) * 0.05); float row = floor(g.y);
    g.x = g.x * mix(0.62, 1.25, fract(sin(row * 3.9) * 91.7)) + fract(sin(row * 12.7) * 437.5) + 0.22 * sin(g.x * 2.1 + row);
    vec2 id = floor(g), c = fract(g) - 0.5, f = (0.5 - abs(c)) * vec2(4.6, 2.3);
    float tone = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5), side = step(abs(n.y), 0.7) * sharp;
    float chip = (r2.b - 0.5) * 0.30 + (r1.b - 0.5) * 0.42 * step(0.55, tone), d = min(f.x, f.y) + chip;
    float mortar = (1.0 - smoothstep(0.05, 0.15, d)) * side, worn = (1.0 - smoothstep(0.12, 0.62, d)) * side;
    float gone = step(0.978, fract(tone * 17.3)) * side * smoothstep(0.0, 0.2, d);
    vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), n) + 0.0001);
    vec2 bevel = f.x < f.y ? vec2(sign(c.x), 0.0) : vec2(0.0, sign(c.y));
    float turn = dot(across, dFdx(vW)) * dFdx(vS.x) + dot(across, dFdy(vW)) * dFdy(vS.x);
    push += (across * bevel.x * sign(turn) + vec3(0.0, bevel.y, 0.0)) * worn * 0.8 * (1.0 - mortar);
    push += (across * (fract(tone * 9.1) - 0.5) + vec3(0.0, fract(tone * 5.3) - 0.5, 0.0)) * 0.13 * side;
    float cavity = r1.b * 0.5 + r2.b * 0.5;
    vec3 rock = mix(uMarbleDark, uMarble, clamp(a.r * 0.45 + tone * 0.42 + b.b * 0.2 - 0.14, 0.0, 1.0)) * mix(0.45, 1.25, smoothstep(0.3, 0.7, cavity));
    rock = mix(rock, uRockC, ${mask(0.54, 0.70, 'a.a * 0.7 + b.a * 0.3')} * 0.35);
    rock *= 1.0 + worn * 0.35 * (1.0 - mortar);
    float soot = texture2D(tDetail, vec2((abs(n.x) > abs(n.z) ? vW.z : vW.x) * 0.045, vW.y * 0.006)).r;
    rock *= mix(1.0, 0.30, smoothstep(0.44, 0.72, soot * 0.7 + a.a * 0.35)) * (1.0 - mortar * 0.80) * (1.0 - gone * 0.72);
    shade = normalize(n + push * (1.0 - gone));
    float ash = smoothstep(0.62, 0.86, shade.y * 0.4 + n.y * 0.6 + (b.r - 0.5) * 0.4);
    rock = mix(rock, uDirt * (0.70 + 0.4 * b.r), ash * 0.9);
    rough = mix(0.86, 0.55, smoothstep(0.52, 0.7, b.r) * (1.0 - ash));
    col = rock; glow = molten(vW, shade, rock, 1.0 - rough);
    float vein = smoothstep(0.62, 0.78, a.r * 0.6 + a.a * 0.5) * exp(-h / 42.0);
    glow += ember(mortar * vein * 0.60);
    glow += ember((0.95 - cavity * 0.8) * exp(-h * 0.5 + 0.35)) * smoothstep(8.0, 0.0, h);
    if (vS.x > 9000.0) { col = vec3(0.02); glow = ember(0.46 + 0.07 * sin(uClock.x * 5.1 + vW.y + vW.x) * sin(uClock.x * 2.3 + vW.z)) * 1.2; }` },
  forgeIron: { ...own, ...low(ROCKY), body: /* glsl */ `
    float h = vW.y - LAKE, eye = distance(cameraPosition, vW);
    vec4 a = tri(vW, n, 0.03), b = tri(vW, n, 0.15);
    vec3 push = vec3(0.0);
    vec4 r1 = relief(tIron, vW, n, 0.105, push, 0.85), r2 = relief(tIron, vW, n, 0.41, push, 0.55 * smoothstep(110.0, 25.0, eye));
    float drip = texture2D(tDetail, vec2((abs(n.x) > abs(n.z) ? vW.z : vW.x) * 0.19, vW.y * 0.015)).r * (1.0 - abs(n.y));
    float rust = smoothstep(0.34, 0.66, a.r * 0.34 + r1.a * 0.30 + drip * 0.36 + (r2.a - 0.5) * 0.14);
    float cavity = r1.b * 0.6 + r2.b * 0.4;
    vec3 rock = mix(vec3(0.036, 0.038, 0.044), vec3(0.075, 0.078, 0.086), b.r);
    rock = mix(rock, mix(vec3(0.052, 0.020, 0.012), vec3(0.165, 0.070, 0.030), r2.a * 0.6 + b.r * 0.5), rust * 0.92);
    float edge = smoothstep(0.58, 0.74, cavity) * (1.0 - rust);
    rock = mix(rock, vec3(0.26, 0.27, 0.29), edge * 0.6) * mix(0.40, 1.2, smoothstep(0.3, 0.62, cavity));
    shade = normalize(n + push);
    float ash = smoothstep(0.72, 0.95, n.y * 0.7 + shade.y * 0.3 + (b.r - 0.5) * 0.4) * smoothstep(0.35, 0.6, a.r + b.r * 0.2);
    rock = mix(rock, uDirt * 0.7, ash * 0.75);
    metal = mix(0.72, 0.08, max(rust, ash)); rough = mix(mix(0.38, 0.86, rust), 0.96, ash);
    col = rock; glow = molten(vW, shade, rock * 1.1, 1.35 - rough);
    glow += ember(0.60 * exp(-max(h - 1.5, 0.0) / 4.0) * (0.55 + 0.9 * (1.0 - cavity)));` },
  // vS.x is metres along the blade from where the smith was working.
  hotIron: { ...own, light: 'mix(vec3(0.10,0.07,0.06), vec3(1.3,0.62,0.12), exp(-uv.x * uv.x / 900.0))', bright: true, textured: true, body: /* glsl */ `
    vec3 push = vec3(0.0);
    vec4 a = tri(vW, n, 0.05), r1 = relief(tIron, vW, n, 0.13, push, 0.9), r2 = relief(tIron, vW, n, 0.47, push, 0.5);
    float heat = exp(-pow(abs(vS.x + (a.r - 0.5) * 12.0) / 36.0, 1.8)), flake = smoothstep(0.50, 0.62, r1.a * 0.5 + a.r * 0.35 + r2.a * 0.2);
    vec3 rock = mix(vec3(0.045, 0.046, 0.052), vec3(0.11, 0.055, 0.03), flake * 0.7) * mix(0.5, 1.3, r1.b);
    shade = normalize(n + push); metal = 0.7 * (1.0 - heat); rough = mix(0.42, 0.8, flake);
    col = rock * (1.0 - heat * 0.8); glow = molten(vW, shade, rock, 0.8) + ember(heat * mix(0.92, 0.50, flake) * mix(0.82, 1.06, r1.b));` },
  lavaRun: { uniforms: () => LAVA, pars: LIT_GLSL, light: 'vec3(1.25,0.52,0.08)', bright: true, textured: true, flat: 0, body: /* glsl */ `
    float t = uClock.x;
    vec2 q = vec2(vS.x * 0.030, vS.y * 0.011 - t * 0.055);
    float a = texture2D(tDetail, q).a, b = texture2D(tDetail, q * vec2(2.1, 2.6) + a * 0.12 - vec2(0.0, t * 0.05)).r;
    float skin = smoothstep(0.48, 0.62, a * 0.6 + b * 0.5);
    col = vec3(0.02); rough = 0.8;
    glow = ember(mix(0.86, 0.30, skin) - 0.12 * smoothstep(0.55, 0.7, b));` },
};
