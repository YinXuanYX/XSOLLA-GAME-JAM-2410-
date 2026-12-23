import { PLUG, openWater, plain } from './lite.js';

// Where the shadow map has nothing to say, the sun that `daylight.js` worked out takes over.
const pars = /* glsl */ `
float hash1(float x) { return fract(sin(x * 91.17 + 4.1) * 43758.5453); }
float shadowReach(vec4 c) { vec3 q = c.xyz / c.w; vec2 e = abs(q.xy - 0.5); return smoothstep(0.495, 0.43, max(e.x, e.y)) * step(q.z, 1.0); }
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  #define sunHere(baked) mix(baked, 1.0, shadowReach(vDirectionalShadowCoord[0]))
#else
  #define sunHere(baked) (baked)
#endif`;

// The stone. Beds of old dunes lie one on the other: dark red and ledgy low down, massive and orange above, pale at
// the rim. Vertex colours: open sky, sun, light thrown back by the rock across, and how much of a slot it is.
const STONE = /* glsl */ `
  float open = vColor.r, flow = vColor.a, spot = max(length(dFdx(vW)), length(dFdy(vW))), far = distance(cameraPosition, vW);
  float near = 1.0 - smoothstep(0.02, 0.08, spot), middle = 1.0 - smoothstep(0.07, 0.30, spot), wide = 1.0 - smoothstep(0.4, 1.6, spot);
  vec4 a = tri(vW, n, 0.0083);
  float side = vW.x * 0.71 + vW.z * 0.70, across = vW.x * 0.70 - vW.z * 0.71, steep = 1.0 - smoothstep(0.35, 0.80, abs(n.y));
  // Height in the pile of beds. They dip a little, and in the slot the water has cut them into curves.
  float h = vW.y + vW.x * 0.016 - vW.z * 0.009 + (a.r - 0.5) * 6.0 + flow * (texture2D(tDetail, vec2(side * 0.0042, vW.y * 0.0034)).r - 0.5) * 15.0;
  vec3 warped = vW + (a.rrb - 0.5) * vec3(3.0, 2.0, 3.0), flatA = vec3(0.34, 1.0, 0.34), tallA = vec3(1.0, 0.36, 1.0);
  vec4 b = tri(warped * mix(flatA, tallA, 0.35), n, 0.060), d = tri(vW * vec3(0.6, 1.0, 0.6), n, 0.21);
  float broad = texture2D(tDetail, vec2(side * 0.0011, h * 0.0125)).r, band = texture2D(tDetail, vec2(side * 0.0026 + 0.3, h * 0.049)).a, thin = texture2D(tDetail, vec2(across * 0.006 + 0.6, h * 0.155)).a;
  // Above the mesa the pile goes on: the same red ledges at the feet of the buttes, orange cliffs, a pale lid.
  float over = smoothstep(117.0, 121.0, vW.y), lowBeds = max(smoothstep(62.0, 44.0, h), over * smoothstep(176.0, 150.0, h)) * (1.0 - flow);
  float cap = max(smoothstep(101.0, 114.0, h + (b.r - 0.5) * 6.0) * (1.0 - over), smoothstep(226.0, 238.0, h) * 0.8);
  // Seen flat on, one bed fills a whole ledge.
  float edge = mix(0.30, 1.0, steep); broad = mix(0.5, broad, edge); band = mix(0.5, band, edge); thin = mix(0.5, thin, edge);
  vec3 orange = mix(vec3(0.470, 0.165, 0.066), vec3(0.655, 0.315, 0.150), smoothstep(0.30, 0.68, broad * 0.6 + band * 0.42));
  orange = mix(orange, vec3(0.690, 0.440, 0.270), smoothstep(0.60, 0.80, band * 0.55 + broad * 0.5) * 0.75);
  vec3 red = mix(vec3(0.295, 0.090, 0.044), vec3(0.455, 0.175, 0.083), smoothstep(0.25, 0.75, broad * 0.4 + band * 0.6));
  red = mix(red, vec3(0.540, 0.315, 0.195), smoothstep(0.60, 0.80, broad * 0.6 + band * 0.4) * 0.55);
  vec3 pale = mix(vec3(0.590, 0.360, 0.215), vec3(0.760, 0.590, 0.420), smoothstep(0.35, 0.65, band));
  vec3 rock = mix(mix(orange, red, lowBeds), pale, cap * 0.72 * (1.0 - flow));
  // In the slot the colours run from gold where light comes in to plum where it does not.
  rock = mix(rock, mix(vec3(0.560, 0.215, 0.110), vec3(0.720, 0.360, 0.165), smoothstep(0.32, 0.66, band * 0.6 + broad * 0.4)), flow * 0.75);
  // Old dunes: fine lines that lean one way in one bed and the other way in the next.
  float bed = h / 7.5 + (a.r - 0.5) * 1.2, id = floor(bed), lean = (hash1(id) - 0.5) * 0.95, lineAt = h + lean * side * (1.0 - flow * 0.7);
  float lines = mix(0.5, texture2D(tDetail, vec2(across * 0.012 + id * 0.37, lineAt * 0.21)).a, edge), seam = smoothstep(0.0, 0.09, min(fract(bed), 1.0 - fract(bed)) + (d.r - 0.5) * 0.07);
  rock *= mix(1.0, 0.70 + 0.62 * lines, middle * (0.62 + 0.38 * flow)) * mix(1.0, mix(0.70, 1.0, seam), wide * 0.8 * (1.0 - flow * 0.6) * steep);
  rock *= mix(0.86, 1.10, thin) * mix(0.88, 1.10, d.b);
  float crack = mix(1.0, smoothstep(0.0, 0.13, b.g), smoothstep(0.47, 0.64, a.a * 0.5 + b.r * 0.5) * 0.85 * (1.0 - flow * 0.8) * mix(0.35, 1.0, steep));
  rock *= mix(0.62, 1.0, crack);
  // Desert varnish: black and wine-red curtains hung from the rim and from every ledge.
  float turn = smoothstep(0.3, 0.7, n.x * n.x / (n.x * n.x + n.z * n.z + 1e-4));
  vec4 runA = mix(texture2D(tDetail, vec2(vW.x * 0.043, vW.y * 0.0017)), texture2D(tDetail, vec2(vW.z * 0.043 + 0.3, vW.y * 0.0017)), turn);
  vec4 runB = mix(texture2D(tDetail, vec2(vW.x * 0.16, vW.y * 0.0036)), texture2D(tDetail, vec2(vW.z * 0.16 + 0.6, vW.y * 0.0036)), turn);
  float hang = runA.r * 0.56 + runB.r * 0.36 + (a.r - 0.5) * 0.85 + smoothstep(56.0, 108.0, vW.y) * 0.07;
  float varnish = smoothstep(0.50, 0.76, hang) * steep * (1.0 - flow * 0.42) * (1.0 - lowBeds * 0.45) * mix(0.6, 1.0, crack);
  rock = mix(rock, mix(vec3(0.150, 0.058, 0.044), vec3(0.050, 0.036, 0.038), smoothstep(0.62, 0.80, hang)), varnish * 0.80);
  // Salt, white under the seeps.
  rock = mix(rock, vec3(0.640, 0.520, 0.420), smoothstep(0.52, 0.86, runA.a * 0.6 + a.a * 0.4) * steep * (1.0 - varnish) * (1.0 - flow) * 0.32);
  bump = crack * 0.12 * wide + lines * 0.035 * near + seam * 0.10 * middle * (1.0 - flow);
  slope = triSlope(warped * tallA, n, 0.060, 1.15, 0.0, 330.0) * tallA * wide * (1.0 - flow * 0.72)
    + triSlope(vW * flatA, n, 0.150, 0.55, 0.0, 200.0) * flatA * middle * (1.0 - flow * 0.55);
  if (near > 0.01) {
    vec4 grain = tri(vW * vec3(0.7, 1.4, 0.7), n, 0.83);
    rock *= 1.0 + (grain.b - 0.5) * 0.42 * near + (grain.r - 0.5) * 0.30 * near;
    slope += triSlope(vW * vec3(0.7, 1.3, 0.7), n, 0.83, 0.075, 0.02, 60.0) * near;
  }
  // Sand lies on everything flat enough to hold it, rippled by the wind.
  vec4 s = texture2D(tDetail, vW.xz * 0.013), f = texture2D(tDetail, vW.xz * 0.11);
  float level = n.y + (b.r - 0.5) * 0.16 + (d.r - 0.5) * 0.10, bare = smoothstep(0.50, 0.62, a.r + (b.a - 0.5) * 0.35) * smoothstep(90.0, 106.0, vW.y), sandy = smoothstep(0.80, 0.93, level - bare * 0.30);
  float dune = sin(dot(vW.xz + (s.rb - 0.5) * 26.0, vec2(1.9, 1.1)) + f.r * 5.0) * 0.5 + 0.5;
  vec3 sand = mix(vec3(0.560, 0.275, 0.135), vec3(0.690, 0.420, 0.240), s.r * 0.75 + f.b * 0.3) * (0.88 + 0.22 * f.r) * mix(1.0, 0.86 + 0.2 * dune, near);
  col = mix(rock, sand, sandy);
  bump = mix(bump, dune * 0.028 * near + f.b * 0.03 * middle, sandy); slope *= 1.0 - sandy * 0.9;
  rough = mix(0.93 - varnish * 0.38, 0.98, sandy);
  // Wet at the water's edge.
  float wet = smoothstep(1.1, 0.25, vW.y + (f.r - 0.5) * 0.7) * (1.0 - flow);
  col *= mix(1.0, 0.42, wet); rough = mix(rough, 0.34, wet);
  // Sunlit stone across the canyon lights this one, and its colour deepens every time.
  vec3 back = mix(vec3(1.0, 0.56, 0.32), vec3(1.0, 0.44, 0.20), flow);
  glow = col * uSunCol * back * vColor.b * mix(0.75, 1.35, flow) * mix(0.55, 1.0, open);
`;

// Old concrete, poured in lifts between wooden forms. The colour's last channel tells what a piece is made of:
// 0 the shell, 30 where it has broken, 60 painted steel, 120 an opening, 180 a lamp.
const CONCRETE = /* glsl */ `
  float stuff = vColor.a * 255.0, spot = max(length(dFdx(vW)), length(dFdy(vW))), near = 1.0 - smoothstep(0.02, 0.09, spot), middle = 1.0 - smoothstep(0.08, 0.4, spot);
  vec4 a = tri(vW, n, 0.012), b = tri(vW, n, 0.071), d = tri(vW, n, 0.43);
  float turn = (vW.x - HUB_X) / 150.0, along = asin(clamp(turn, -1.0, 1.0)) * 150.0, wall = 1.0 - smoothstep(0.4, 0.8, abs(n.y));
  rough = 0.90;
  if (stuff < 45.0) {
    float lift = vW.y / 3.0, bay = along / 15.0, pour = hash1(floor(lift) + floor(bay) * 17.0);
    col = mix(vec3(0.335, 0.300, 0.255), vec3(0.485, 0.445, 0.385), a.r * 0.5 + b.r * 0.5) * (0.90 + 0.18 * pour) * mix(0.90, 1.08, d.b);
    float line = smoothstep(0.055, 0.0, abs(fract(lift) - 0.5) - 0.455) , joint = smoothstep(0.010, 0.0, 0.5 - abs(fract(bay) - 0.5));
    float gap = (1.0 - line) + joint; gap = clamp(max(smoothstep(0.445, 0.5, abs(fract(lift) - 0.5)), joint), 0.0, 1.0) * wall;
    col *= 1.0 - 0.42 * gap * middle;
    // Tie holes, and the grain of the boards.
    vec2 q = vec2(fract(along / 1.5) - 0.5, fract(lift * 2.0) - 0.5) * vec2(1.5, 1.5);
    col *= 1.0 - 0.5 * smoothstep(0.075, 0.045, length(q)) * near * wall;
    // Eighty years of rain and leaks: black curtains from the crest, white lime under the joints, rust under steel, moss by the water.
    float runA = texture2D(tDetail, vec2(along * 0.060, vW.y * 0.0030)).r, runB = texture2D(tDetail, vec2(along * 0.21 + 0.4, vW.y * 0.0058)).r, hang = runA * 0.55 + runB * 0.40;
    float black = smoothstep(0.47, 0.66, hang + smoothstep(30.0, 104.0, vW.y) * 0.10 - 0.04) * wall;
    col = mix(col, vec3(0.062, 0.054, 0.047), black * 0.72);
    col = mix(col, vec3(0.66, 0.63, 0.57), smoothstep(0.60, 0.72, texture2D(tDetail, vec2(along * 0.13 + 0.7, vW.y * 0.0042)).r) * wall * 0.55 * smoothstep(96.0, 70.0, vW.y));
    col = mix(col, vec3(0.30, 0.125, 0.050), smoothstep(0.62, 0.74, runB) * smoothstep(0.55, 0.40, runA) * wall * 0.45);
    col = mix(col, vec3(0.085, 0.095, 0.045), smoothstep(20.0, 2.0, vW.y + b.r * 14.0) * 0.72);
    // Red dust from the canyon settles on everything.
    col = mix(col, vec3(0.46, 0.235, 0.125), 0.16 + 0.35 * smoothstep(0.6, 0.95, n.y));
    bump = -gap * 0.10 * middle + d.r * 0.012 * near + b.r * 0.05 * middle;
    if (stuff > 15.0) { col = mix(vec3(0.38, 0.320, 0.250), vec3(0.62, 0.55, 0.455), d.r * 0.6 + b.r * 0.4) * mix(0.84, 1.0, d.g); bump = d.r * 0.05 + b.r * 0.24; }
    #ifdef STRAIN
    if (stuff < 15.0) {
      float split = texture2D(tDetail, vec2(along, vW.y) * 0.016 + b.r * 0.02).g, split2 = texture2D(tDetail, vec2(along, vW.y) * 0.047 + 0.3).g;
      float open2 = smoothstep(0.03 + uStrain * 0.10, 0.0, split) + smoothstep(uStrain * 0.10, 0.0, split2) * uStrain;
      col = mix(col, vec3(0.012), clamp(open2, 0.0, 1.0) * smoothstep(0.02, 0.3, uStrain)); col *= 1.0 - 0.5 * uStrain * smoothstep(0.25, 0.0, split);
    }
    #endif
  } else if (stuff < 90.0) {
    float worn = smoothstep(0.50, 0.68, b.r * 0.5 + d.r * 0.5);
    col = mix(vec3(0.115, 0.165, 0.150), vec3(0.235, 0.105, 0.050), worn) * mix(0.8, 1.15, d.b); metal = 0.35 * (1.0 - worn); rough = 0.55 + 0.3 * worn;
  } else if (stuff < 150.0) { col = vec3(0.022, 0.024, 0.026); rough = 0.25;
  } else { col = vec3(0.8, 0.6, 0.35); glow = vec3(2.6, 1.5, 0.6) * 0.5; }
  col *= mix(0.45, 1.0, vColor.r);
`;

// Doped cloth and painted metal, a little dusty. The colour is the vertex's own, its last channel the gloss.
const ENAMEL = /* glsl */ `
  vec4 b = tri(vW, n, 0.31), d = tri(vW, n, 1.7); float gloss = vColor.a;
  col = vColor.rgb * vColor.rgb * mix(0.86, 1.06, d.r); col = mix(col, vec3(0.36, 0.20, 0.11), smoothstep(0.62, 0.86, b.r) * 0.30);
  rough = mix(0.92, 0.24, gloss) + (b.r - 0.5) * 0.12; metal = 0.0; bump = d.b * 0.002;
`;
// Balloon silk: light comes through it, and every seam pulls it into a fold.
const SILK = /* glsl */ `
  vec4 b = tri(vW, n, 0.11), d = tri(vW, n, 0.9);
  col = vColor.rgb * vColor.rgb * mix(0.90, 1.05, b.r) * mix(0.94, 1.03, d.b); rough = 0.62;
  float behind = max(0.0, -dot(n, uSunDir));
  glow = col * uSunCol * (0.030 + 0.105 * behind) * vColor.a + col * vec3(1.0, 0.62, 0.30) * 0.10 * vColor.a;
`;

export const surfaces = {
  // The lake beyond the last bend, seen from afar only. The river lies over it wherever anyone flies.
  lake: {
    flat: 0, light: 'vec3(0.04,0.16,0.15)', make: () => openWater(),
    body: /* glsl */ `
      float far = distance(cameraPosition, vW), calm = smoothstep(300.0, 2600.0, far); vec4 a = texture2D(tDetail, vW.xz * 0.0021 + uClock.x * 0.0009), b = texture2D(tDetail, vW.xz * 0.013 - uClock.x * 0.004);
      col = mix(vec3(0.010, 0.095, 0.090), vec3(0.018, 0.120, 0.110), a.r); rough = mix(0.16, 0.30, calm); metal = 0.0; bump = (b.r - 0.5) * 1.1 * (1.0 - calm);`,
  },
  enamel: { flat: 0, body: ENAMEL, colors: true, light: 'vec3(0.6,0.3,0.2)', make: (flat) => plain('paint', flat) },
  silk: { flat: 0, body: SILK, colors: true, light: 'vec3(0.7,0.4,0.2)', make: (flat) => plain('paint', flat, { silk: true }) },
  concrete: {
    flat: 0, body: CONCRETE, pars: `#define HUB_X 50.0\n${pars}`, colors: true, sunlight: 'sunHere(vColor.g)', ambient: 'mix(0.3, 1.0, vColor.r)',
    light: 'vec3(0.42,0.38,0.32)', make: (flat) => plain('concrete', flat),
  },
  damPlug: {
    flat: 0, body: CONCRETE, pars: `#define HUB_X 50.0\n#define STRAIN\nuniform float uStrain;\n${pars}`, colors: true, uniforms: () => PLUG, sunlight: 'sunHere(vColor.g)', ambient: 'mix(0.3, 1.0, vColor.r)',
    light: 'vec3(0.42,0.38,0.32)', make: (flat) => plain('concrete', flat, { fly: true }),
  },
  sandstone: {
    flat: 0.12, body: STONE, pars, colors: true, sunlight: 'sunHere(vColor.g)', ambient: 'mix(0.10, 1.0, vColor.r)',
    light: 'vec3(0.6,0.3,0.15)', make: (flat) => plain('sandstone', flat),
  },
};
