import * as THREE from 'three';

// What things in the house are made of: a stack of tiling pictures, drawn once on the graphics card when the map opens.
// Colour as a share of the face's own tint, stored as square roots, and how high the surface stands in the last channel.
export const LAYER = { boards: 0, wood: 1, plaster: 2, weave: 3, wool: 4, paper: 5, smooth: 6, metal: 7, encaustic: 8, stone: 9, leaf: 10, brick: 11, wallpaper: 12, rug: 13, runner: 14, gingham: 15 };
// What draws each of them, in the same order.
const PAINTERS = ['boards', 'wood', 'plaster', 'weave', 'wool', 'paper', 'smoothed', 'metalled', 'encaustic', 'stone', 'leaf', 'brick', 'wallpaper', 'rug', 'runner', 'gingham'];
export const LAYERS = PAINTERS.length;
// The brightest share a texel can hold.
export const MOST = 1.6;

const DRAW = /* glsl */ `
precision highp float; varying vec2 vUv; uniform float uSize;
const float PI = 3.14159265;
float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 g2(vec2 p) { float a = h2(p) * 6.2831853; return vec2(cos(a), sin(a)); }
// Gradient noise that repeats after \`w\` cells.
float gn(vec2 p, vec2 w) { vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  #define G(o) dot(g2(mod(i + o, w)), f - o)
  return mix(mix(G(vec2(0.0)), G(vec2(1.0, 0.0)), u.x), mix(G(vec2(0.0, 1.0)), G(vec2(1.0)), u.x), u.y) * 1.5; }
float fbm(vec2 p, vec2 w, int n) { float s = 0.0, a = 0.5; for (int i = 0; i < n; i++) { s += a * gn(p, w); p *= 2.0; w *= 2.0; a *= 0.5; } return s; }
// Distance to the closest of scattered points, and that point's own number.
vec2 cells(vec2 p, vec2 w) { vec2 i = floor(p), f = p - i; float best = 9.0, id = 0.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 o = vec2(x, y), c = mod(i + o, w), q = o + vec2(h2(c), h2(c + 71.3)) - f; float d = dot(q, q); if (d < best) { best = d; id = h2(c + 13.7); } } return vec2(sqrt(best), id); }
float line(float d, float wide) { return smoothstep(wide, wide * 0.35, abs(d)); }
vec4 pack(vec3 share, float high) { return vec4(sqrt(clamp(share / ${MOST.toFixed(1)}, 0.0, 1.0)), clamp(high, 0.0, 1.0)); }

// Growth rings cut lengthways: straight at the sides of a board, arches in its middle. x across, y along, both 0 to 1.
vec2 grain(vec2 p, float id, float wide) {
  float sway = gn(vec2(id * 7.0 + 0.5, p.y * 3.0), vec2(997.0, 3.0)) * 0.24, heart = 0.5 + (h1(id * 5.7) - 0.5) * 0.9 + sway, x = p.x - heart, bow = 0.16 + 0.2 * h1(id * 2.3);
  float ring = sqrt(x * x + bow * bow * (0.5 + 0.5 * cos((p.y + h1(id)) * 2.0 * PI))) * (13.0 + 8.0 * h1(id * 9.1)) * wide, fine = fbm(vec2(p.x * 46.0 * wide + id * 31.0, p.y * 7.0), vec2(1999.0, 7.0), 3), broad = fbm(vec2(p.x * 9.0 * wide + id * 13.0, p.y * 3.0), vec2(1999.0, 3.0), 3);
  float saw = fract(ring + broad * 0.7); return vec2(smoothstep(0.0, 0.75, saw) * (1.0 - smoothstep(0.86, 1.0, saw)), fine);
}
vec4 boards(vec2 uv) {
  float n = 8.0, x = uv.x * n, id = floor(x), f = fract(x), y = fract(uv.y + h1(id * 3.7 + 1.0)); vec2 g = grain(vec2(f, uv.y), id + 1.0, 1.0);
  vec2 at = vec2(f - (0.25 + 0.5 * h1(id * 8.3)), (y - 0.2 - 0.6 * h1(id * 4.1)) * 32.0); float knot = length(at * vec2(1.0, 0.55)), k = step(0.45, h1(id * 6.7));
  float tone = 0.80 + 0.40 * h1(id * 5.1), c = tone * (0.74 + 0.34 * g.x) * (1.0 + 0.55 * g.y); c *= mix(1.0, 0.42 + 0.58 * smoothstep(0.04, 0.16, knot), k); c *= 1.0 + 0.10 * k * sin(knot * 60.0) * smoothstep(0.5, 0.1, knot);
  float side = min(f, 1.0 - f), end = min(y, 1.0 - y) * 32.0, gap = min(side, end), open = smoothstep(0.012, 0.030, gap); c *= mix(0.16, 1.0, open) * mix(0.86, 1.0, smoothstep(0.02, 0.09, gap));
  // Two nails at each end.
  float nail = min(length(vec2(side - 0.16, end - 0.22)), 9.0), head = smoothstep(0.050, 0.036, nail); c = mix(c, 0.30, head);
  return pack(vec3(c) * mix(vec3(1.06, 1.0, 0.92), vec3(0.96, 1.0, 1.05), h1(id * 1.9)), 0.62 * smoothstep(0.0, 0.06, gap) + 0.12 * g.x + 0.10 * g.y + 0.12 * h1(id) - 0.10 * head);
}
vec4 wood(vec2 uv) {
  // Long quiet figure, fine lines that follow it, and pores.
  float bend = fbm(uv * vec2(2.0, 2.0), vec2(2.0), 3), x = uv.x + bend * 0.055, lines = fbm(vec2(x * 90.0, uv.y * 3.0), vec2(90.0, 3.0), 3), broad = fbm(vec2(x * 12.0, uv.y * 2.0), vec2(12.0, 2.0), 3), pores = fbm(vec2(x * 220.0, uv.y * 14.0), vec2(220.0, 14.0), 2), cloud = fbm(uv * 3.0, vec2(3.0), 3);
  float open = smoothstep(0.14, 0.40, pores), c = (1.0 + 0.30 * broad) * (1.0 + 0.34 * lines) * (1.0 + 0.16 * cloud) * (1.0 - 0.24 * open); return pack(vec3(c) * mix(vec3(1.04, 1.0, 0.94), vec3(0.97, 1.0, 1.04), 0.5 + broad), 0.62 + 0.25 * lines - 0.5 * open);
}
vec4 plaster(vec2 uv) { float roll = fbm(uv * 34.0, vec2(34.0), 3), broad = fbm(uv * 3.0, vec2(3.0), 4), hair = line(gn(uv * vec2(5.0, 60.0), vec2(5.0, 60.0)), 0.05); return pack(vec3(1.0 + broad * 0.07 + roll * 0.04 - hair * 0.015), 0.5 + roll * 0.5 + broad * 0.3); }
// Threads over and under each other.
vec4 weave(vec2 uv) { vec2 n = vec2(72.0), p = uv * n, i = floor(p), f = fract(p) - 0.5; float over = mod(i.x + i.y, 2.0), a = sqrt(max(0.0, 0.25 - f.x * f.x)) * 2.0 * (0.62 + 0.38 * cos(f.y * PI)), b = sqrt(max(0.0, 0.25 - f.y * f.y)) * 2.0 * (0.62 + 0.38 * cos(f.x * PI)), top = over > 0.5 ? a : b, low = (over > 0.5 ? b : a) * 0.45, h = max(top, low); float yarn = over > 0.5 ? h1(i.x * 3.1) : h1(i.y * 5.3 + 40.0), fuzz = fbm(uv * 150.0, vec2(150.0), 2); return pack(vec3((0.50 + 0.58 * h) * (0.86 + 0.26 * yarn) * (1.0 + 0.3 * fuzz)), h * 0.9 + fuzz * 0.2); }
vec4 wool(vec2 uv) { vec2 c = cells(uv * 46.0, vec2(46.0)), d = cells(uv * 92.0 + 3.0, vec2(92.0)); float tuft = 1.0 - smoothstep(0.0, 0.75, c.x), fuzz = fbm(uv * 120.0, vec2(120.0), 2), worn = fbm(uv * 4.0, vec2(4.0), 3); return pack(vec3((0.42 + 0.62 * tuft) * (0.84 + 0.3 * c.y) * (1.0 + 0.45 * fuzz) * (1.0 + 0.2 * worn)), tuft * 0.75 + (1.0 - d.x) * 0.2 + fuzz * 0.2); }
vec4 paper(vec2 uv) { float fibre = fbm(uv * 60.0, vec2(60.0), 3), cloud = fbm(uv * 5.0, vec2(5.0), 4), fleck = smoothstep(0.10, 0.02, cells(uv * 24.0, vec2(24.0)).x); return pack(vec3(1.0 + cloud * 0.13 + fibre * 0.09 - fleck * 0.12) * vec3(1.0, 0.99, 0.96), 0.5 + fibre * 0.5); }
vec4 smoothed(vec2 uv) { float broad = fbm(uv * 4.0, vec2(4.0), 4), smear = fbm(uv * vec2(6.0, 14.0) + broad, vec2(6.0, 14.0), 3), scratch = 0.0; for (int i = 0; i < 5; i++) { float a = float(i); vec2 q = uv * vec2(3.0 + a, 40.0 + 9.0 * a); scratch = max(scratch, line(gn(q, vec2(3.0 + a, 40.0 + 9.0 * a)), 0.012) * step(0.1, gn(uv * 7.0 + a, vec2(7.0)))); } return pack(vec3(1.0 + broad * 0.05), clamp(0.5 + smear * 0.7 + scratch * 0.35, 0.0, 1.0)); }
vec4 metalled(vec2 uv) { float brush = fbm(uv * vec2(7.0, 170.0), vec2(7.0, 170.0), 3), tarnish = smoothstep(-0.05, 0.40, fbm(uv * 5.0, vec2(5.0), 5)), pit = smoothstep(0.12, 0.03, cells(uv * 30.0, vec2(30.0)).x); return pack(mix(vec3(1.05), vec3(0.62, 0.52, 0.42), tarnish * 0.65) * (1.0 + 0.16 * brush) * (1.0 - 0.3 * pit * tarnish), 0.5 + brush * 0.35 + tarnish * 0.3); }

// A Victorian hall floor: stars of black, cream, rust and slate, two tiles to a side.
vec4 encaustic(vec2 uv) {
  vec2 p = uv * 2.0, i = floor(p), f = fract(p) - 0.5, a = abs(f); float d = a.x + a.y, m = max(a.x, a.y), n = min(a.x, a.y); vec3 cream = vec3(0.74, 0.66, 0.50), black = vec3(0.055, 0.052, 0.050), rust = vec3(0.42, 0.13, 0.065), slate = vec3(0.17, 0.23, 0.27), buff = vec3(0.52, 0.36, 0.18), c; float e = 9.0;
  #define PIECE(k, colour) if (k) c = colour
  c = cream; PIECE(d < 0.5, slate); PIECE(m < 0.25, rust); PIECE(d < 0.25, cream); PIECE(d < 0.125, black); PIECE(d > 0.75, black); PIECE(d > 0.875, buff);
  e = min(min(abs(d - 0.5), abs(d - 0.25)) * 0.707, min(abs(d - 0.125), min(abs(d - 0.75), abs(d - 0.875))) * 0.707); if (d < 0.5 + 0.004) e = min(e, abs(m - 0.25)); e = min(e, 0.5 - m); if (d > 0.5) e = min(e, a.x > a.y ? a.y : a.x);
  float id = h2(floor(uv * 16.0) + floor(d * 8.0) * 3.0), wear = fbm(uv * 6.0, vec2(6.0), 4), speck = fbm(uv * 90.0, vec2(90.0), 2); c *= (0.88 + 0.22 * id) * (1.0 + 0.16 * wear + 0.18 * speck);
  float seam = smoothstep(0.0030, 0.0075, e); c = mix(vec3(0.20, 0.17, 0.14), c, seam); return pack(c, 0.75 * smoothstep(0.0, 0.012, e) + 0.1 * speck + 0.12 * id);
}
vec4 stone(vec2 uv) { vec2 w = uv + 0.09 * vec2(fbm(uv * 3.0, vec2(3.0), 4), fbm(uv * 3.0 + 1.7, vec2(3.0), 4)); float cloud = fbm(w * 3.0, vec2(3.0), 5), vein = line(gn(w * 4.0, vec2(4.0)), 0.06) + 0.5 * line(gn(w * 9.0, vec2(9.0)), 0.05), fleck = fbm(uv * 80.0, vec2(80.0), 2); return pack(vec3(1.0 + 0.22 * cloud + 0.10 * fleck) - vein * vec3(0.26, 0.25, 0.22), 0.6 + 0.2 * cloud - 0.3 * vein + 0.2 * fleck); }
vec4 leaf(vec2 uv) { vec2 p = vec2(abs(uv.x - 0.5) * 2.0, uv.y); float mid = line(p.x, 0.035), side = line(fract((p.y - p.x * 0.35) * 8.0) - 0.5, 0.06) * smoothstep(1.0, 0.4, p.x), blot = fbm(uv * 6.0, vec2(6.0), 4), net = cells(uv * 40.0, vec2(40.0)).x; return pack(vec3(0.95, 1.0, 0.85) * (0.90 + 0.35 * blot + 0.10 * net) + (mid * 0.45 + side * 0.22) * vec3(0.9, 1.0, 0.6), 0.5 - mid * 0.4 - side * 0.3 + net * 0.15); }
vec4 brick(vec2 uv) { vec2 n = vec2(4.0, 12.0), p = uv * n; float row = floor(p.y); p.x += 0.5 * mod(row, 2.0); vec2 id = vec2(mod(floor(p.x), n.x), row), f = fract(p), e = min(f, 1.0 - f) * vec2(3.0, 1.0); float rag = fbm(uv * 40.0, vec2(40.0), 3), in_ = smoothstep(0.035, 0.085, min(e.x, e.y) + rag * 0.05), tone = h2(id + 3.0); vec3 c = mix(vec3(1.25, 1.35, 1.5), vec3(1.0, 0.95, 0.9) * (0.62 + 0.7 * tone) * (1.0 + 0.5 * rag), in_); return pack(c, in_ * (0.72 + 0.2 * rag) + (1.0 - in_) * 0.15 * (1.0 + rag)); }

// Vines with paired leaves and round blossoms, light on dark. The share of the pale colour goes in every channel.
float vine(vec2 p) { float s = 0.0; for (int k = 0; k < 2; k++) { vec2 q = p + vec2(float(k) * 0.5, float(k) * 0.25); float x = fract(q.x) - 0.5 - 0.13 * sin(q.y * 2.0 * PI), stem = line(x, 0.014); s = max(s, stem); for (int j = 0; j < 4; j++) { float y = fract(q.y * 1.0 - float(j) * 0.25) - 0.5, on = 0.13 * sin((float(j) * 0.25 + 0.5) * 2.0 * PI); vec2 o = vec2(fract(q.x) - 0.5 - on, y); for (int m = 0; m < 2; m++) { float dir = m == 0 ? 1.0 : -1.0, a = dir * 0.75 + 0.2 * sin(float(j) * 2.0); vec2 r = vec2(o.x * cos(a) - o.y * sin(a) * dir * dir, o.x * sin(a) + o.y * cos(a)); r = vec2(o.x * dir, o.y); r = mat2(0.62, 0.78, -0.78, 0.62) * r; float l = r.y / 0.17, wide = 0.045 * sin(clamp(l, 0.0, 1.0) * PI) * (1.0 - 0.3 * l), in_ = smoothstep(0.004, -0.004, abs(r.x) - wide) * step(0.0, l) * step(l, 1.0); s = max(s, in_ * (1.0 - 0.55 * line(r.x, 0.005)) * (0.75 + 0.25 * step(0.0, r.x))); } } vec2 b = vec2(fract(q.x + 0.5) - 0.5 + 0.02, fract(q.y * 2.0 + 0.3) * 0.5 - 0.25); float r = length(b), a = atan(b.y, b.x), petal = 0.052 + 0.016 * cos(a * 5.0 + float(k)); s = max(s, smoothstep(0.003, -0.003, r - petal) * (0.72 + 0.28 * step(0.024, r))); } return s; }
vec4 wallpaper(vec2 uv) { float v = vine(uv * vec2(2.0, 1.0)), fibre = fbm(uv * 90.0, vec2(90.0), 2); return pack(vec3(1.0 + fibre * 0.10) * mix(vec3(0.92), vec3(1.6, 1.55, 1.35) * 0.98, v * 0.62), 0.45 + v * 0.35 + fibre * 0.2); }

// A Persian rug, drawn once over its whole face: borders, a field of small flowers and a medallion with pendants.
vec3 rugged(vec2 uv, vec2 size) {
  vec2 p = (uv - 0.5) * size, a = abs(p), e = size * 0.5 - a; float edge = min(e.x, e.y); vec3 wine = vec3(0.30, 0.035, 0.040), navy = vec3(0.030, 0.050, 0.120), ivory = vec3(0.66, 0.57, 0.41), gold = vec3(0.56, 0.32, 0.09), sage = vec3(0.17, 0.24, 0.16), c;
  float run = e.x < e.y ? a.y : a.x, k = step(0.45, edge);
  if (edge < 0.035) c = ivory * 0.9; else if (edge < 0.055) c = navy; else if (edge < 0.095) { c = mix(gold, wine, step(0.5, fract(run * 14.0 + floor(edge * 60.0) * 0.5))); }
  else if (edge < 0.26) { float y = (edge - 0.1775) / 0.0825, x = fract(run * 4.0) - 0.5; c = navy; float r = length(vec2(x * 1.55, y)), t = atan(y, x * 1.55), f = 0.52 + 0.15 * cos(t * 8.0); c = mix(c, wine * 1.5, step(r, f)); c = mix(c, ivory, step(r, f * 0.62)); c = mix(c, gold, step(r, 0.17)); float vine2 = abs(y - 0.66 * sin(run * 4.0 * PI)); c = mix(c, sage * 1.7, smoothstep(0.10, 0.06, vine2) * step(f + 0.05, r)); }
  else if (edge < 0.30) c = mix(ivory, wine, step(0.5, fract(run * 20.0))); else if (edge < 0.315) c = navy;
  else {
    vec2 g = p * 7.0, i = floor(g + 0.5), f = g - i; float r = length(f), t = atan(f.y, f.x), s = mod(i.x + i.y, 2.0); c = wine; c = mix(c, s < 0.5 ? gold * 1.1 : ivory, step(r, 0.17 + 0.07 * cos(t * 6.0))); c = mix(c, navy, step(r, 0.07)); c = mix(c, sage * 1.4, smoothstep(0.035, 0.02, abs(abs(f.x) + abs(f.y) - 0.40)) * 0.8);
    float m = length(p * vec2(1.0, 0.72)), q = atan(p.y * 0.72, p.x), lobe = 0.40 + 0.045 * cos(q * 16.0), pend = length((a - vec2(0.0, 0.76)) * vec2(1.5, 0.9)) - 0.105; m = min(m / lobe, (pend + 0.105) / 0.105 * 1.0);
    if (m < 1.0) c = navy; if (m < 0.94) c = gold; if (m < 0.90) c = navy; float ring = length(p * vec2(1.0, 0.72)); if (ring < 0.33) { float w = 0.23 + 0.07 * cos(q * 8.0); c = mix(navy, ivory, step(ring, w)); c = mix(c, wine * 1.3, step(ring, w * 0.80)); c = mix(c, gold, step(ring, w * 0.42)); c = mix(c, navy, step(ring, 0.05)); }
    vec2 z = size * 0.5 - 0.315 - a; float corner = length(z * vec2(1.0, 0.8)); if (corner < 0.36 + 0.03 * cos(atan(z.y, z.x) * 16.0)) { c = navy; if (corner < 0.30) c = sage * 1.2; if (corner < 0.24) c = ivory; if (corner < 0.17) c = wine * 1.4; if (corner < 0.08) c = gold; }
  }
  return c;
}
vec4 rug(vec2 uv) { vec2 knots = vec2(190.0, 260.0), i = floor(uv * knots), f = fract(uv * knots) - 0.5; vec3 c = rugged((i + 0.5) / knots, vec2(1.6, 2.2)); float pile = 1.0 - dot(f, f) * 1.6, age = fbm(uv * vec2(3.0, 4.0), vec2(3.0, 4.0), 4), row = h1(i.y * 1.7); c *= (0.72 + 0.40 * pile) * (0.85 + 0.26 * h2(i)) * (1.0 + 0.32 * age) * (0.90 + 0.18 * row); return pack(c, pile * 0.8 + 0.15 * h2(i)); }
// The carpet that runs down the stairs and along the hall. x across it, y repeats.
vec4 runner(vec2 uv) { vec2 knots = vec2(120.0, 240.0), i = floor(uv * knots), f = fract(uv * knots) - 0.5, p = (i + 0.5) / knots; float x = abs(p.x - 0.5) * 2.0, y = p.y * 2.0; vec3 red = vec3(0.34, 0.040, 0.034), ink = vec3(0.040, 0.050, 0.085), straw = vec3(0.60, 0.43, 0.19), c = red;
  if (x > 0.94) c = ink; else if (x > 0.90) c = straw; else if (x > 0.72) { float t = fract(y * 6.0) - 0.5, u = (x - 0.81) / 0.09; c = ink; if (abs(t) * 1.7 + abs(u) < 0.86) c = straw; if (abs(t) * 1.7 + abs(u) < 0.46) c = red; } else if (x > 0.68) c = straw; else { vec2 q = vec2(p.x - 0.5, (fract(y) - 0.5) * 0.98); float d = abs(q.x) * 1.35 + abs(q.y); if (d < 0.43) c = ink; if (d < 0.40) c = straw; if (d < 0.36) c = red * 1.15; if (d < 0.24) c = ink; if (d < 0.21) c = straw; float r = length(q), a = atan(q.y, q.x); if (r < 0.10 + 0.03 * cos(a * 8.0)) c = red; if (r < 0.035) c = straw; vec2 z = abs(vec2(q.x, abs(q.y) - 0.49)); if (z.x * 1.35 + z.y < 0.12) c = straw; if (z.x * 1.35 + z.y < 0.07) c = ink; }
  float pile = 1.0 - dot(f, f) * 1.6, worn = smoothstep(0.75, 0.0, x) * (0.5 + 0.5 * fbm(uv * vec2(3.0, 8.0), vec2(3.0, 8.0), 3)); c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.25, 1.05, 0.85), worn * 0.22); c *= (0.70 + 0.42 * pile) * (0.86 + 0.26 * h2(i)); return pack(c, pile * 0.8 + 0.15 * h2(i)); }
vec4 gingham(vec2 uv) { vec4 w = weave(uv); vec2 s = step(0.5, fract(uv * 4.0)); vec3 red = vec3(0.62, 0.075, 0.060), white = vec3(0.80, 0.77, 0.70), c = mix(white, red, 0.5 * (s.x + s.y)); vec3 k = w.rgb * w.rgb * ${MOST.toFixed(1)}; return pack(c * (0.45 + 0.62 * k), w.a); }
void main() {
  gl_FragColor = PAINT(vUv);
}`;

// Made the first time somebody plays here, and kept while the page is open.
// Every picture has a shader of its own. One for all of them takes ten times as long to build, and they can be built side by side.
let stage = null;
const camera = new THREE.Camera(), size = { value: 1 };
function set() {
  if (stage) return stage;
  const plane = new THREE.PlaneGeometry(2, 2); stage = new THREE.Scene();
  for (const PAINT of PAINTERS) {
    const quad = new THREE.Mesh(plane, new THREE.ShaderMaterial({ defines: { PAINT }, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: DRAW, uniforms: { uSize: size }, depthTest: false, depthWrite: false }));
    quad.frustumCulled = false; stage.add(quad);
  }
  return stage;
}

// Builds the shader of a scene without holding up the page. It has to be drawn into a target like any that comes later.
const aside = new THREE.WebGLRenderTarget(1, 1);
export function readied(renderer, scene, eye = camera) { const was = renderer.getRenderTarget(); renderer.setRenderTarget(aside); const done = renderer.compileAsync(scene, eye); renderer.setRenderTarget(was); return done; }
export const readyStuff = (renderer) => readied(renderer, set());

// The stack before anything is drawn on it. `side` is how many texels a picture has along each side.
export function stackOf(renderer, side) {
  const stack = new THREE.WebGLArrayRenderTarget(side, side, LAYERS, { depthBuffer: false });
  Object.assign(stack.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  return stack;
}
export const painters = () => set().children.map((quad) => quad.material);

// Draws it, one picture a step for whoever cannot wait.
export function* strokes(renderer, stack) {
  const { texture, width } = stack, gl = renderer.getContext(), quads = set().children;
  for (let i = 0; i < LAYERS; i++) {
    const was = renderer.getRenderTarget(); size.value = width;
    quads.forEach((quad, k) => { quad.visible = k === i; }); renderer.setRenderTarget(stack, i); renderer.render(stage, camera); for (const quad of quads) quad.visible = true;
    renderer.setRenderTarget(was); yield;
  }
  // Three makes smaller copies of flat pictures only.
  renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); renderer.state.unbindTexture();
}
export function drawStuff(renderer, side) { const stack = stackOf(renderer, side); for (const step of strokes(renderer, stack)) void step; return stack; }
