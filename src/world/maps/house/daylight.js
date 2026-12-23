import { LOFT, SUN, WINDOWS } from './plan.js';

// The light of the map. The baker, the glass and the sun in the game all read it here, so they always agree.
// Late in the day the sun is gold and the sky it leaves behind is pale.
export const SUNLIGHT = { colour: [1.0, 0.70, 0.40], power: 11 };
export const SKY = { zenith: [0.11, 0.24, 0.50], mid: [0.44, 0.52, 0.62], horizon: [1.30, 0.86, 0.52], glow: [1.0, 0.52, 0.22], lawn: [0.16, 0.17, 0.07] };
// How much brighter the sky is as a lamp than as a picture. A real one is a hundred times brighter than a room.
export const SKY_GAIN = 14;
// The brightest light the picture can hold.
export const RANGE = 12;

const vec = (v) => `vec3(${v.map((x) => x.toFixed(4)).join(', ')})`, w = WINDOWS.find((q) => q.kind === 'stained');
export const STAINED = { x: w.at[0], y: w.at[1] - w.h / 2, z: LOFT.min[2], w: w.w, h: w.h };

export const SUN_GLSL = `const vec3 SUN_DIR = ${vec(SUN)}, SUN_E = ${vec(SUNLIGHT.colour.map((c) => c * SUNLIGHT.power))};`;

// What the sky looks like in a direction, and the garden below it.
export const SKY_GLSL = /* glsl */ `
vec3 heaven(vec3 d) {
  float h = max(d.y, 0.0), mu = max(dot(d, SUN_DIR), 0.0);
  vec3 c = mix(${vec(SKY.horizon)}, ${vec(SKY.mid)}, smoothstep(0.0, 0.30, h)); c = mix(c, ${vec(SKY.zenith)}, smoothstep(0.18, 0.85, h));
  c += ${vec(SKY.glow)} * (0.55 * pow(mu, 6.0) + 1.6 * pow(mu, 60.0));
  return mix(c, ${vec(SKY.lawn)} * (0.7 + 0.9 * mu), smoothstep(0.02, -0.06, d.y));
}`;

// The great window over the stairs: a bird rising out of the sun. `q` is a place on it from its lower left corner, in
// metres. Gives the colour light takes on going through. Lead is black. `soft` blurs the leads away with distance.
export const STAINED_GLSL = /* glsl */ `
float glassHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float leadLine(float d, float wide, float soft) { return smoothstep(wide - soft, wide + soft + 0.001, abs(d)); }
vec3 stained(vec2 q, float soft) {
  const float W = ${STAINED.w.toFixed(1)}, H = ${STAINED.h.toFixed(1)};
  vec2 c = vec2(q.x - W * 0.5, q.y - 96.0); float r = length(c), a = atan(c.y, c.x), lead = 1.0; vec3 col;
  float edge = min(min(q.x, W - q.x), q.y), arch = q.y > H - W * 0.5 ? W * 0.5 - length(vec2(c.x, q.y - (H - W * 0.5))) : 1e3; edge = min(edge, arch);
  if (edge < 9.0) {
    // A border of small squares, amber and sea green by turns.
    float along = arch < 1e2 ? a * 60.0 : (min(q.x, W - q.x) < 9.0 ? q.y : q.x), id = floor(along / 11.0);
    col = mod(id, 2.0) < 1.0 ? vec3(0.95, 0.52, 0.10) : vec3(0.08, 0.50, 0.42); col *= 0.75 + 0.4 * glassHash(vec2(id, 3.0));
    lead *= leadLine((fract(along / 11.0 + 0.5) - 0.5) * 11.0, 0.75, soft) * leadLine(edge - 9.0, 1.0, soft);
  } else if (c.y < -14.0 + 7.0 * sin(q.x * 0.075 + 0.6)) {
    // Hills.
    float hill = floor((c.y + 14.0 - 7.0 * sin(q.x * 0.075 + 0.6)) / -20.0), bend = c.y + 14.0 - 7.0 * sin(q.x * 0.075 + 0.6) + 20.0 * hill;
    float id = floor((q.x + hill * 17.0) / 23.0);
    col = mix(vec3(0.10, 0.42, 0.12), vec3(0.02, 0.20, 0.20), clamp(hill * 0.34, 0.0, 1.0)) * (0.7 + 0.6 * glassHash(vec2(id, hill)));
    lead *= leadLine(bend, 0.9, soft) * leadLine(bend + 20.0, 0.9, soft) * leadLine((fract((q.x + hill * 17.0) / 23.0 + 0.5) - 0.5) * 23.0, 0.7, soft);
  } else if (r < 23.0) { col = vec3(1.0, 0.70, 0.22) * (0.9 + 0.25 * step(12.0, r)); lead *= leadLine(r - 23.0, 1.1, soft) * leadLine(r - 12.0, 0.7, soft);
  } else {
    // Rays, cut by rings that get wider as they go. Gold near the sun, then rose, then a deep evening blue.
    float ring = r < 50.0 ? 0.0 : r < 86.0 ? 1.0 : r < 130.0 ? 2.0 : r < 184.0 ? 3.0 : 4.0, turn = a * 9.0 / 3.14159265 + 0.5 * mod(ring, 2.0), id = floor(turn), side = (fract(turn + 0.5) - 0.5) * r * 3.14159265 / 9.0;
    vec3 near = mix(vec3(1.0, 0.62, 0.14), vec3(0.98, 0.34, 0.09), mod(id, 2.0)), far = mix(vec3(0.10, 0.22, 0.72), vec3(0.04, 0.34, 0.62), glassHash(vec2(id, ring)));
    col = mix(near, vec3(0.88, 0.16, 0.24), smoothstep(0.5, 1.6, ring) * 0.8); col = mix(col, far, smoothstep(1.4, 2.6, ring)); col *= 0.72 + 0.5 * glassHash(vec2(id * 3.0, ring + 9.0));
    lead *= leadLine(side, 0.8, soft); for (int i = 0; i < 4; i++) lead *= leadLine(r - (i == 0 ? 50.0 : i == 1 ? 86.0 : i == 2 ? 130.0 : 184.0), 0.8, soft);
    lead *= leadLine(r - 23.0, 1.1, soft);
  }
  // The bird, in milky glass: a body and two wings swept up and back.
  vec2 b = vec2(abs(c.x + (c.y - 128.0) * 0.10), c.y - 128.0); float wing = 30.0 * pow(clamp(b.x / 38.0, 0.0, 1.0), 0.62), under = wing - 10.0 * (1.0 - b.x / 38.0) - 3.5;
  float body = length(vec2(b.x * 2.6, b.y + 5.0) / vec2(1.0, 1.7)) - 11.0, bird = max(b.x - 38.0, max(b.y - wing - 1.5, under - b.y)); bird = min(bird, body);
  if (bird < 0.0 && edge > 9.0) col = vec3(0.95, 0.93, 0.84) * (0.82 + 0.2 * glassHash(floor(b / 9.0)));
  if (edge > 9.0) lead *= leadLine(bird, 1.0, soft);
  return col * lead;
}
// The same from a point in the house looking along \`d\`: what the glass does to light coming down that way.
vec3 throughGlass(vec3 p, vec3 d, float soft) {
  if (d.z > -0.05 || p.z > -380.0) return vec3(1.0);
  float t = (${STAINED.z.toFixed(1)} - p.z) / d.z; if (t < 0.0) return vec3(1.0);
  vec2 q = p.xy + d.xy * t - vec2(${(STAINED.x - STAINED.w / 2).toFixed(1)}, ${STAINED.y.toFixed(1)});
  if (q.x < 0.0 || q.y < 0.0 || q.x > ${STAINED.w.toFixed(1)} || q.y > ${STAINED.h.toFixed(1)}) return vec3(1.0);
  return stained(q, soft + t * 0.0045);
}`;
