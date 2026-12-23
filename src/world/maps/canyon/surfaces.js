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
  float h = vW.y + vW.x * 0.016 - vW.z * 0.009 + (a.r - 0.5) * 6.0 + flow * (texture2D(tDetail, vec2(side * 0.0042, vW.y * 0.0060)).r - 0.5) * 34.0;
  vec3 warped = vW + (a.rrb - 0.5) * vec3(3.0, 2.0, 3.0), flatA = vec3(0.34, 1.0, 0.34), tallA = vec3(1.0, 0.36, 1.0);
  vec4 b = tri(warped * mix(flatA, tallA, 0.35), n, 0.060), d = tri(vW * vec3(0.6, 1.0, 0.6), n, 0.21);
  float broad = texture2D(tDetail, vec2(side * 0.0011, h * 0.0125)).r, band = texture2D(tDetail, vec2(side * 0.0026 + 0.3, h * 0.049)).a, thin = texture2D(tDetail, vec2(across * 0.006 + 0.6, h * 0.155)).a;
  float lowBeds = smoothstep(62.0, 44.0, h) * (1.0 - flow), cap = smoothstep(101.0, 114.0, h + (b.r - 0.5) * 6.0);
  vec3 orange = mix(vec3(0.470, 0.165, 0.066), vec3(0.655, 0.315, 0.150), smoothstep(0.30, 0.68, broad * 0.6 + band * 0.42));
  orange = mix(orange, vec3(0.690, 0.440, 0.270), smoothstep(0.60, 0.80, band * 0.55 + broad * 0.5) * 0.75);
  vec3 red = mix(vec3(0.295, 0.090, 0.044), vec3(0.455, 0.175, 0.083), smoothstep(0.25, 0.75, broad * 0.4 + band * 0.6));
  red = mix(red, vec3(0.540, 0.315, 0.195), smoothstep(0.60, 0.80, broad * 0.6 + band * 0.4) * 0.55);
  vec3 pale = mix(vec3(0.590, 0.360, 0.215), vec3(0.760, 0.590, 0.420), smoothstep(0.35, 0.65, band));
  vec3 rock = mix(mix(orange, red, lowBeds), pale, cap * 0.72 * (1.0 - flow));
  // In the slot the colours run from gold where light comes in to plum where it does not.
  rock = mix(rock, mix(vec3(0.560, 0.215, 0.110), vec3(0.720, 0.360, 0.165), smoothstep(0.32, 0.66, band * 0.6 + broad * 0.4)), flow * 0.75);
  // Old dunes: fine lines that lean one way in one bed and the other way in the next.
  float bed = h / 7.5 + (a.b - 0.5) * 1.6, id = floor(bed), lean = (hash1(id) - 0.5) * 0.95, lineAt = h + lean * side * (1.0 - flow * 0.7);
  float lines = texture2D(tDetail, vec2(across * 0.012 + id * 0.37, lineAt * 0.21)).a, seam = smoothstep(0.0, 0.09, min(fract(bed), 1.0 - fract(bed)) + (d.r - 0.5) * 0.10);
  rock *= mix(1.0, 0.70 + 0.62 * lines, middle * (0.62 + 0.38 * flow)) * mix(1.0, mix(0.70, 1.0, seam), wide * 0.8 * (1.0 - flow * 0.6));
  rock *= mix(0.86, 1.10, thin) * mix(0.88, 1.10, d.b);
  float crack = mix(1.0, smoothstep(0.0, 0.13, b.g), smoothstep(0.47, 0.64, a.a * 0.5 + b.r * 0.5) * 0.85 * (1.0 - flow * 0.8));
  rock *= mix(0.62, 1.0, crack);
  // Desert varnish: black and wine-red curtains hung from the rim and from every ledge.
  float turn = smoothstep(0.3, 0.7, n.x * n.x / (n.x * n.x + n.z * n.z + 1e-4));
  vec4 runA = mix(texture2D(tDetail, vec2(vW.x * 0.043, vW.y * 0.0017)), texture2D(tDetail, vec2(vW.z * 0.043 + 0.3, vW.y * 0.0017)), turn);
  vec4 runB = mix(texture2D(tDetail, vec2(vW.x * 0.16, vW.y * 0.0036)), texture2D(tDetail, vec2(vW.z * 0.16 + 0.6, vW.y * 0.0036)), turn);
  float hang = runA.r * 0.56 + runB.r * 0.36 + (a.r - 0.5) * 0.85 + smoothstep(56.0, 108.0, vW.y) * 0.07;
  float varnish = smoothstep(0.50, 0.76, hang) * steep * (1.0 - flow * 0.92) * (1.0 - lowBeds * 0.45) * mix(0.6, 1.0, crack);
  rock = mix(rock, mix(vec3(0.150, 0.058, 0.044), vec3(0.050, 0.036, 0.038), smoothstep(0.62, 0.80, hang)), varnish * 0.80);
  // Salt, white under the seeps.
  rock = mix(rock, vec3(0.640, 0.520, 0.420), smoothstep(0.60, 0.82, runB.r * 0.7 + runA.b * 0.35) * steep * (1.0 - varnish) * (1.0 - flow) * 0.30);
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

export const surfaces = {
  sandstone: {
    flat: 0.12, body: STONE, pars, colors: true, sunlight: 'sunHere(vColor.g)', ambient: 'mix(0.10, 1.0, vColor.r)',
    light: 'vec3(0.6,0.3,0.15)',
  },
};
