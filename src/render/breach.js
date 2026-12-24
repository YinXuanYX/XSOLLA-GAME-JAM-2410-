// Water on the lens. The same optics run in the two finishing shaders so
// mobiles need no extra framebuffer and the HUD stays sharp over the glare.
export const BREACH = /* glsl */ `
uniform float uBreach;

// xy refracts the scene, z darkens the meniscus, w catches the light.
vec4 beads(vec2 p, float scale, float slide) {
  vec2 grid = p * scale;
  float column = floor(grid.x);
  float speed = fract(sin(column * 12.31 + scale) * 317.2);
  grid.y += speed * 21.0 + slide * (0.2 + speed * speed) * scale;
  vec3 h = fract(floor(grid).xyx * vec3(.1031,.1030,.0973));
  h += dot(h, h.yzx + 33.33);
  vec3 seed = fract((h.xxy + h.yzz) * h.zyx);
  vec2 q = fract(grid) - .5;
  q -= (seed.xy - .5) * vec2(.56, .31);
  q.y += .055;
  q.x += .018 * sin(q.y * 17.0 + p.y * 13.0 + seed.x * 6.28);
  float size = .036 + .128 * seed.z * seed.z;
  vec2 d = q / size;
  d.y *= mix(.91, .58, speed * smoothstep(-.3, .7, d.y));
  d.x *= 1. + .23 * smoothstep(.0, 1.2, d.y);
  float r = length(d);
  float lens = 1. - smoothstep(.78, 1.07, r);
  float trail = smoothstep(.04, .16, q.y) * (1. - smoothstep(.16, .37, q.y));
  trail *= (1. - smoothstep(.06, .35, abs(d.x))) * speed * seed.z;
  float gleam = 1. - smoothstep(.03, .39, length(d - vec2(.28,.48)));
  float lip = smoothstep(.52, .98, r) * lens;
  vec2 bend = (d * lens + vec2(3. * d.x, .3) * trail) * size / scale;
  return vec4(bend, lip, gleam + lip * max(-d.y, 0.) + .36 * trail);
}

vec4 wetLens(vec2 uv) {
  if (uBreach <= 0.) return vec4(0.);
  float age = 1. - uBreach;
  vec2 aspect = vec2(uAspect, 1.);
  vec2 p = (uv - .5) * aspect;
  // The initial sheet runs down quickly. Big beads accelerate, spray hangs on.
  float slide = age * (.16 + .42 * age);
  vec4 water = beads(p, 6.5, slide) + beads(p + 2.71, 19., slide * .17);
  vec2 flow = p + vec2(.0, .64 * age);
  vec2 ripple = sin(flow.yx * vec2(35.,21.) + sin(flow.xy * vec2(31.,8.)));
  ripple += .5 * sin(flow * 91. + ripple.yx * 3.);
  water.xy = (1.42 * water.xy + .013 * ripple * smoothstep(.38, .98, uBreach)) / aspect;
  // Clear the centre of the view first to keep the next grapple in sight.
  float edge = smoothstep(.06, .47, length(p));
  return water * smoothstep(.0, .54 - .32 * edge, uBreach);
}

vec3 sunlight(vec3 color, vec4 water) {
  if (uBreach <= 0.) return color;
  float dazzle = smoothstep(.06, .95, uBreach);
  vec3 warm = vec3(1., .988, .914);
  vec3 glare = mix(color, warm, .78 * dazzle);
  return glare * (1. - .33 * water.z) + vec3(.34,.43,.48) * water.w;
}`;
