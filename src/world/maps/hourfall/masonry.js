import { Vector4 } from 'three';
import { surface } from '../../../render/surfaces.js';
import { plainMasonry } from './lite.js';
import { M } from './mason.js';
import { GLASS, SHAFT, TOWER } from './route.js';

// Shared by everything built on this map: how far the day has gone to night, which lights lamps and windows.
// `uSol` is where the captive sun hangs.
export const own = { uNight: { value: 0 }, uSol: { value: new Vector4(0, 0, 0, 0) } };
const f = (v) => v.toFixed(2);

const PARS = /* glsl */ `
varying vec4 vMat, vCol; varying vec3 vHome; uniform float uNight; uniform vec4 uSol; float gOpen, gSun;
vec3 skyBase(vec3 d);
float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Share of a pixel w wide that a stripe from lo to hi covers, repeating every unit.
float stripe(float x, float w, float lo, float hi) { w = max(w, 1e-4); float a = x - 0.5 * w, b = x + 0.5 * w, k = hi - lo; return (floor(b) * k + clamp(fract(b) - lo, 0.0, k) - floor(a) * k - clamp(fract(a) - lo, 0.0, k)) / w; }
// Every house has its own colour wash.
vec3 washOf(float k) { return k < 0.18 ? vec3(0.66, 0.50, 0.27) : k < 0.34 ? vec3(0.70, 0.62, 0.47) : k < 0.48 ? vec3(0.60, 0.36, 0.25) : k < 0.60 ? vec3(0.45, 0.50, 0.40) : k < 0.72 ? vec3(0.72, 0.67, 0.58) : k < 0.84 ? vec3(0.62, 0.42, 0.34) : vec3(0.44, 0.47, 0.50); }
// A room behind a pane. d is the view ray along the wall, up and inwards, f where on the pane it enters.
vec3 room(vec2 f, vec2 size, vec3 d, float k) {
  float deep = 3.2 + 2.0 * k; vec3 p = vec3(f * size, 0.0), inv = 1.0 / (abs(d) + 1e-4);
  float tx = (d.x > 0.0 ? size.x - p.x : p.x) * inv.x, ty = (d.y > 0.0 ? size.y - p.y : p.y) * inv.y, tz = deep * inv.z, t = min(tx, min(ty, tz)); vec3 h = p + d * t, paint = mix(vec3(0.80, 0.62, 0.42), vec3(0.62, 0.60, 0.46), step(0.5, fract(k * 7.0)));
  vec3 c = paint * (t == ty ? (d.y > 0.0 ? 0.85 : 0.35) : t == tz ? 0.95 - 0.5 * step(0.55, h2(floor(h.xy * vec2(1.2, 1.5)) + k * 90.0)) * step(h.y, size.y * 0.62) : 0.68);
  vec3 l = h - vec3(size.x * 0.5, size.y * 0.78, deep * 0.45); return c * (0.22 + 1.5 / (1.0 + 0.30 * dot(l, l)));
}
// Stones laid in courses. xy: metres into the stone, zw: its size. id gives it a number of its own.
vec4 course(vec2 p, vec2 size, float seed, out vec2 id) {
  float row = floor(p.y / size.y), x = p.x / size.x + 0.5 * mod(row, 2.0) + (h1(row * 1.7 + seed * 91.0) - 0.5) * 0.5, c = floor(x); vec2 q = vec2((x - c) * size.x, p.y - row * size.y), s = size; id = vec2(c, row);
  float r = h2(id + seed * 13.0); if (r > 0.62) { float cut = 0.36 + 0.28 * fract(r * 9.1); if (q.x > cut * s.x) { q.x -= cut * s.x; s.x *= 1.0 - cut; id.x += 0.43; } else s.x *= cut; }
  return vec4(q, s);
}`;

const BODY = /* glsl */ `
  int kind = int(vMat.x + 0.5); float seed = vMat.y; vec3 tint = vCol.rgb;
  vec3 ray = vW - cameraPosition; float dist = length(ray); vec3 v = ray / dist;
  vec2 sx = dFdx(vS), sy = dFdy(vS), px = max(abs(sx), abs(sy)) + 1e-4; float spot = max(px.x, px.y), close = 1.0 - smoothstep(60.0, 220.0, dist), turn = sign(sx.x * sy.y - sy.x * sx.y);
  vec3 wx = dFdx(vW), wy = dFdy(vW), T = normalize((wx * sy.y - wy * sx.y) * turn + 1e-6), B = normalize((wy * sx.x - wx * sy.x) * turn + 1e-6);
  vec4 broad = tri(vW, n, 0.0085), mid = tri(vW + (broad.rrb - 0.5) * 6.0, n, 0.047), fine = tri(vW, n, 0.31);
  float up = n.y, steep = 1.0 - abs(up);
  // Rain runs down in curtains. Where it never gets to, a black crust stays.
  float run = texture2D(tDetail, vec2((abs(n.x) > abs(n.z) ? vW.z : vW.x) * 0.055 + broad.r * 0.3, vW.y * 0.0065)).r * steep;
  gOpen = 1.0; gSun = 1.0; rough = 0.85; float whose = h2(floor(vHome.xz * 0.37) + 3.0); if (vCol.a > 0.02) tint = washOf(fract(whose * 13.7 + seed));
  if (kind == ${M.ASHLAR} || kind == ${M.RUBBLE} || kind == ${M.MARBLE}) {
    vec2 id = vec2(0.0); float melt = 0.0, joint = 9.0, own1 = mid.b; vec2 lip = vec2(0.0);
    if (kind != ${M.RUBBLE}) {
      vec4 c = course(vS, vMat.zw, seed, id); vec2 q = c.xy, s = c.zw, e = min(q, s - q); joint = min(e.x, e.y); melt = 1.0 - smoothstep(0.10, 0.50, spot / vMat.w);
      vec3 heart = vW + T * (s.x * 0.5 - q.x) + B * (s.y * 0.5 - q.y);
      own1 = fract(texture2D(tDetail, heart.xz * 0.0413 + heart.y * 0.0271).b * 3.7 + h2(id) * 0.6);
      lip = e.x < e.y ? vec2(sign(q.x - s.x * 0.5), 0.0) : vec2(0.0, sign(q.y - s.y * 0.5));
    }
    float mortar = smoothstep(0.050 + spot * 0.6, 0.018, joint) * melt, bevel = smoothstep(0.20, 0.03, joint) * melt * (1.0 - smoothstep(20.0, 110.0, dist));
    col = tint * mix(1.0, 0.80 + 0.42 * own1, melt) * mix(vec3(1.0), mix(vec3(1.06, 0.95, 0.80), vec3(0.90, 0.96, 1.04), fract(own1 * 5.3)), 0.75 * melt);
    if (kind == ${M.MARBLE}) {
      float vein = 1.0 - smoothstep(0.0, 0.07, tri(vW * vec3(1.0, 1.3, 1.0) + (mid.rrb - 0.5) * 5.0, n, 0.075).g); col = mix(col, col * vec3(0.42, 0.40, 0.42), vein * 0.65); col *= 1.0 - 0.45 * mortar;
      rough = 0.22 + 0.25 * mid.r + 0.3 * mortar;
    } else {
      float worn = smoothstep(0.30, 0.72, broad.r * 0.55 + mid.r * 0.45); col *= mix(1.08, 0.80, worn) * (0.84 + 0.32 * fine.b) * (0.90 + 0.20 * fine.r);
      // Soot gathers under ledges and in long drips, thinly, and never in blots.
      float drip = smoothstep(0.50, 0.30, run) * steep, under = smoothstep(-0.1, -0.7, up), crust = clamp(drip * (0.30 + 0.50 * smoothstep(0.35, 0.65, broad.r)) + under * 0.65, 0.0, 1.0), washed = smoothstep(0.55, 0.76, run) * steep;
      col = mix(col, vec3(0.150, 0.130, 0.110) * (0.7 + 0.6 * fine.b), crust * 0.72); col = mix(col, tint * vec3(1.14, 1.12, 1.08), washed * 0.35);
      // Lichen likes the tops of things.
      float moss = smoothstep(0.30, 0.85, up) * smoothstep(0.40, 0.62, mid.r); col = mix(col, mix(vec3(0.20, 0.21, 0.09), vec3(0.42, 0.36, 0.16), fine.r) * 0.8, moss * 0.75);
      col = mix(col, vec3(0.30, 0.27, 0.23) * (0.7 + 0.5 * fine.b), mortar * 0.62);
      float pit = smoothstep(0.10, 0.0, fine.g) * close * smoothstep(0.45, 0.6, mid.b); col *= 1.0 - 0.42 * pit;
      rough = 0.90 - 0.12 * washed; slope = triSlope(vW, n, 0.31, 0.19, 0.07, 130.0) + triSlope(vW, n, 0.047, 0.40, 0.0, 300.0) * ${`(kind == ${M.RUBBLE} ? 3.2 : 1.0)`};
    }
    slope -= (T * lip.x + B * lip.y) * bevel * 0.60; slope += (T * (own1 - 0.5) + B * (fract(own1 * 7.7) - 0.5)) * 0.10 * melt * close;
  } else if (kind == ${M.BRASS} || kind == ${M.GILT}) {
    float aged = smoothstep(0.42, 0.74, mid.r * 0.5 + broad.r * 0.25 + fine.b * 0.25), scratch = texture2D(tDetail, vec2(vS.x * 0.9, vS.y * 0.05) + seed).a;
    if (kind == ${M.GILT}) { col = mix(vec3(1.0, 0.70, 0.29), vec3(0.72, 0.42, 0.15), aged * 0.6); rough = 0.17 + 0.22 * aged; glow = vec3(1.0, 0.56, 0.18) * 0.03; }
    else { col = mix(tint, tint * vec3(0.42, 0.34, 0.26), aged * 0.85); float green = smoothstep(0.62, 0.80, mid.a * 0.6 + fine.g * 0.4) * aged; col = mix(col, vec3(0.13, 0.27, 0.22), green * 0.45); rough = 0.24 + 0.34 * aged + 0.12 * (scratch - 0.5); metal = 1.0 - 0.55 * green; }
    if (kind == ${M.GILT}) metal = 1.0; slope = triSlope(vW, n, 0.31, 0.012, 0.006, 60.0) + B * (texture2D(tDetail, vec2(vS.x * 0.004, vS.y * 1.7) + seed).a - 0.5) * 0.05 * close;
  } else if (kind == ${M.IRON}) {
    float rust = smoothstep(0.60, 0.86, mid.r * 0.55 + fine.r * 0.45); col = mix(tint * (0.75 + 0.5 * fine.b), vec3(0.17, 0.070, 0.030), rust * 0.35); metal = 0.85 - 0.5 * rust; rough = 0.30 + 0.16 * mid.r + 0.35 * rust; slope = triSlope(vW, n, 0.31, 0.06, 0.03, 60.0);
  } else if (kind == ${M.ENAMEL}) {
    float crack = (1.0 - smoothstep(0.0, 0.035, tri(vW, n, 0.10).g)) * smoothstep(0.50, 0.66, broad.r) * close; col = tint * mix(1.0, 0.90, smoothstep(0.4, 0.75, mid.r)) * (1.0 - 0.38 * crack); rough = 0.12 + 0.10 * mid.r; glow = tint * vec3(1.0, 0.80, 0.52) * (0.04 + 0.55 * uNight);
  } else if (kind == ${M.GLOW}) {
    float look = max(0.0, -dot(v, n)); glow = tint * vMat.z * (0.55 + 0.75 * look * look) * (0.35 + 0.65 * max(uNight, step(vMat.w, 0.0))); col = tint * 0.25; rough = 0.3;
  } else if (kind == ${M.SLATE}) {
    vec2 s = vMat.zw; float row = floor(vS.y / s.y), x = vS.x / s.x + 0.5 * mod(row, 2.0) + 0.12 * (h1(row + seed) - 0.5), c = floor(x); vec2 q = vec2(x - c, vS.y / s.y - row); float melt = 1.0 - smoothstep(0.16, 0.60, spot / s.y), k = h2(vec2(c, row) + seed * 7.0);
    float gap = max(smoothstep(0.06, 0.02, min(q.x, 1.0 - q.x)) * step(0.0, q.y), smoothstep(0.16, 0.02, q.y)) * melt;
    col = tint * mix(1.0, 0.62 + 0.72 * k, melt * 0.8 + 0.1) * mix(vec3(1.0), mix(vec3(1.12, 0.98, 0.86), vec3(0.86, 0.98, 1.14), fract(k * 7.1)), 0.7 * melt) * (0.78 + 0.44 * fine.b) * (1.0 - 0.60 * gap);
    float moss = smoothstep(0.50, 0.72, broad.r * 0.5 + mid.r * 0.5) ; col = mix(col, vec3(0.16, 0.17, 0.08), moss * 0.45); rough = 0.58 + 0.2 * moss - 0.16 * k; slope = -(B * 0.24 * (1.0 - 1.4 * q.y) + T * (k - 0.5) * 0.10) * melt * close + triSlope(vW, n, 0.31, 0.12, 0.06, 70.0);
  } else if (kind == ${M.COPPER}) {
    float rib = stripe(vS.x / 1.4, px.x / 1.4, 0.0, 0.07), bare = smoothstep(0.62, 0.84, run + mid.r * 0.25); col = mix(vec3(0.235, 0.430, 0.355), vec3(0.34, 0.52, 0.43), mid.r) * (0.75 + 0.5 * fine.b); col = mix(col, vec3(0.20, 0.115, 0.070), bare * 0.65); col *= 1.0 - 0.35 * rib; metal = 0.15 + 0.35 * bare; rough = 0.62; slope = T * rib * 0.2 * close;
  } else if (kind == ${M.WOOD}) {
    float g = texture2D(tDetail, vec2(vS.x * 0.55 + seed, vS.y * 0.045)).a, plank = stripe(vS.x / 0.42, px.x / 0.42, 0.0, 0.05); col = tint * (0.55 + 0.9 * g) * (0.85 + 0.3 * h1(floor(vS.x / 0.42) + seed)) * (1.0 - 0.6 * plank); rough = 0.62; slope = T * (g - 0.5) * 0.25 * close;
  } else if (kind == ${M.LEAD}) {
    // Coloured glass between strips of lead. What you see is the light behind it.
    vec2 p = vS / 0.95, id = floor(p), g = p - id; float d1 = 9.0, d2 = 9.0; vec2 pick = id;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(i, j), c = id + o, w = o + vec2(h2(c + seed), h2(c + seed + 7.7)) * 0.8 + 0.1 - g; float d = dot(w, w); if (d < d1) { d2 = d1; d1 = d; pick = c; } else d2 = min(d2, d); }
    float came = smoothstep(0.075 + spot, 0.03, sqrt(d2) - sqrt(d1)) * (1.0 - smoothstep(0.35, 0.9, spot)), k = h2(pick * 1.31 + seed), l = h2(pick + 3.1);
    vec3 hue = k < 0.30 ? vec3(1.0, 0.62, 0.16) : k < 0.50 ? vec3(0.10, 0.52, 0.46) : k < 0.66 ? vec3(0.62, 0.16, 0.42) : k < 0.80 ? vec3(0.20, 0.50, 0.16) : vec3(0.95, 0.86, 0.62);
    hue = mix(hue, vec3(0.62, 0.50, 0.32), smoothstep(0.35, 0.9, spot)); float toSun = max(dot(v, uSunDir), 0.0);
    glow = hue * (0.55 + 0.7 * l) * (skyBase(v) * 0.75 + uSunCol * (0.30 * pow(toSun, 24.0) + 0.05 * pow(toSun, 3.0))) * (1.0 - came) * (0.8 + 0.4 * fine.r); col = mix(hue * 0.04, vec3(0.05), came); rough = mix(0.10, 0.5, came); metal = came * 0.6;
  } else if (kind == ${M.WATER}) {
    // Still water in a canal. u runs across from the middle, v along it, so what it mirrors can be worked out: the house
    // fronts on the far quay, their lit windows, and the sky above them.
    float t = uClock.x; vec2 w = (texture2D(tDetail, vS * 0.045 + vec2(t * 0.010, t * 0.006)).rb - 0.5) * 0.10 + (texture2D(tDetail, vS * 0.19 - vec2(t * 0.016, t * 0.022)).rb - 0.5) * 0.07 * close;
    vec3 m = normalize(n + T * w.x + B * w.y), r = reflect(v, m); float across = dot(r, T), along = dot(r, B), high = max(0.02, dot(r, n)), way = ((across > 0.0 ? 35.0 : -35.0) - vS.x) / (abs(across) < 0.02 ? 0.02 * sign(across + 1e-4) : across), y = way * high, x = vS.y + way * along;
    float plot = floor(x / 15.5), k = h1(plot + step(0.0, across) * 41.0), eave = 17.0 + 9.0 * k, gable = eave + 8.0 * (1.0 - abs(fract(x / 15.5) - 0.5) * 2.0); vec3 sky = mix(uHorizon, uMid, 0.35) * 0.80;
    vec2 cell = vec2(x / 2.9, y / 3.9), id = floor(cell), g = fract(cell); float pane = smoothstep(0.22, 0.30, g.x) * smoothstep(0.78, 0.70, g.x) * smoothstep(0.18, 0.26, g.y) * smoothstep(0.84, 0.76, g.y) * step(y, eave), lit = step(h2(id + 5.0), 0.62) * uNight;
    vec3 front = (y > eave ? vec3(0.22, 0.085, 0.05) : washOf(k) * 0.42) * (uHorizon * 0.30 + 0.05); front = mix(front, vec3(0.02), pane * 0.8) + vec3(1.0, 0.60, 0.25) * pane * lit * 0.95 + washOf(k) * vec3(1.0, 0.5, 0.19) * exp(-y / 8.0) * 0.20 * uNight;
    vec3 mirror = mix(front, sky, smoothstep(gable - 0.5, gable + 0.5, y)); float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(-v, m), 0.0, 1.0), 4.0);
    col = tint * 0.5; rough = 0.34; glow = mirror * f + tint * (0.25 + 0.4 * uNight) * (1.0 - f); slope = -(T * w.x + B * w.y);
  } else if (kind == ${M.SAND}) {
    float wave = texture2D(tDetail, vec2(vS.x * 0.012 + mid.r * 0.10, vS.y * 0.16)).a, grit = step(0.93, h2(floor(vW.xz * 9.0) + floor(vW.y * 9.0))); col = tint * (0.72 + 0.5 * wave) * (0.85 + 0.3 * fine.b); rough = 0.95; slope = B * (wave - 0.5) * 0.35 * close + triSlope(vW, n, 0.31, 0.10, 0.06, 80.0);
    glow = vec3(1.0, 0.72, 0.36) * grit * close * 0.25; vec2 q = vW.xz - vec2(GX, GZ); glow += col * vec3(1.0, 0.62, 0.28) * 0.75 * exp(-max(0.0, length(q) - 44.0) / 14.0);
  } else if (kind == ${M.COBBLE}) {
    vec2 id; vec4 c = course(vS, vMat.zw, seed, id); vec2 e = min(c.xy, c.zw - c.xy), o = (c.xy / c.zw - 0.5) * 2.0; float melt = 1.0 - smoothstep(0.12, 0.5, spot / vMat.w), k = h2(id), gap = smoothstep(0.05, 0.01, min(e.x, e.y)) * melt;
    col = tint * mix(1.0, 0.65 + 0.7 * k, melt) * (0.8 + 0.4 * fine.b) * mix(1.1, 0.75, mid.r) * (1.0 - 0.55 * gap); float wet = smoothstep(0.52, 0.70, broad.r * 0.6 + mid.b * 0.4); rough = mix(0.72, 0.22, wet); col *= 1.0 - 0.35 * wet; slope = (T * o.x + B * o.y) * 0.30 * melt * close;
  } else if (kind == ${M.WINDOW}) {
    vec2 size = vMat.zw, c = vS / size, fw = px / size, id = floor(c), g0 = c - id; float k = h2(id + floor(whose * 97.0) + seed * 31.0), melt = 1.0 - smoothstep(0.25, 0.8, max(fw.x, fw.y));
    float patchy = smoothstep(0.35, 0.70, broad.r * 0.5 + mid.r * 0.5), soaked = smoothstep(0.55, 0.78, run); vec3 wall = tint * mix(1.10, 0.74, patchy) * (0.86 + 0.26 * fine.b); wall = mix(wall, wall * 0.52, soaked * 0.55);
    vec2 lo = vec2(0.25, 0.21), hi = vec2(0.75, 0.80), inset = 0.24 / size; vec3 d = vec3(dot(v, T), dot(v, B), max(-dot(v, n), 0.08));
    float hole = stripe(c.x, fw.x, lo.x, hi.x) * stripe(c.y, fw.y, lo.y, hi.y), rim = stripe(c.x, fw.x, lo.x - 0.055, hi.x + 0.055) * stripe(c.y, fw.y, lo.y - 0.04, hi.y + 0.055) - hole;
    vec2 g = g0 + d.xy / d.z * inset * close, soft = max(fw, vec2(0.004)), h = (g - lo) / (hi - lo), in2 = smoothstep(-soft, soft, h) * smoothstep(1.0 + soft, 1.0 - soft, h); float glass = mix(hole, hole * in2.x * in2.y, close);
    vec2 w = 0.055 / (size * (hi - lo)); float bar = max(max(step(min(h.x, 1.0 - h.x), w.x * 1.5), step(min(h.y, 1.0 - h.y), w.y * 1.4)), max(step(abs(h.x - 0.5), w.x), max(step(abs(h.y - 0.66), w.y), step(abs(h.y - 0.33), w.y * 0.6)))) * glass * close;
    float lit = step(k, 0.62) * uNight, cloth = step(0.35, fract(k * 17.0)) * step(min(h.x, 1.0 - h.x), 0.12 + 0.16 * fract(k * 5.0)) * step(h.y, 0.95); vec3 warm = mix(vec3(1.0, 0.56, 0.20), vec3(1.0, 0.76, 0.44), fract(k * 11.0));
    vec3 seen = close > 0.02 ? room(clamp(h, 0.0, 1.0), size * (hi - lo), d, k) : vec3(0.55); seen = mix(seen, vec3(0.62, 0.52, 0.40) * (0.7 + 0.3 * sin(h.x * 60.0)), cloth * 0.85); seen = mix(vec3(0.42), seen, close);
    glow = warm * seen * lit * glass * (1.0 - bar) * 2.0 + warm * lit * max(hole - glass, 0.0) * 0.35;
    float shut = step(0.55, fract(seed * 7.3 + whose * 3.0)) * (stripe(c.x, fw.x, 0.075, 0.225) + stripe(c.x, fw.x, 0.775, 0.925)) * stripe(c.y, fw.y, 0.20, 0.81), slat = stripe(vS.y / 0.14, px.y / 0.14, 0.0, 0.4) * close; vec3 board = mix(vec3(0.075, 0.130, 0.105), vec3(0.20, 0.12, 0.075), step(0.5, fract(whose * 5.0)));
    wall = mix(wall, board * (1.0 - 0.5 * slat), shut); vec3 frame = vec3(0.60, 0.56, 0.48) * (0.8 + 0.3 * fine.b); col = mix(wall, frame, clamp(rim, 0.0, 1.0)); col = mix(col, frame * 0.42, max(hole - glass, 0.0)); col = mix(col, mix(vec3(0.020, 0.024, 0.030), vec3(0.50, 0.46, 0.38), bar), glass);
    rough = mix(0.90, mix(0.07 + 0.06 * k, 0.5, bar), glass); slope = triSlope(vW, n, 0.31, 0.08, 0.04, 90.0) * (1.0 - glass) + (T * (k - 0.5) + B * (fract(k * 9.0) - 0.5)) * 0.05 * glass;
    slope += (T * (stripe(c.x + 0.012, 0.024, lo.x - 0.055, hi.x + 0.055) - stripe(c.x - 0.012, 0.024, lo.x - 0.055, hi.x + 0.055))) * 0.5 * close * melt * step(lo.y - 0.04, g0.y) * step(g0.y, hi.y + 0.055);
    // Lamps in the street light the lower floors.
    glow += col * vec3(1.0, 0.50, 0.19) * exp(-max(vS.y, 0.0) / 9.0) * 0.55 * uNight * (1.0 - glass);
  } else {
    // Rendered walls: old colour washes over brick.
    float patchy = smoothstep(0.35, 0.70, broad.r * 0.5 + mid.r * 0.5); col = tint * mix(1.10, 0.72, patchy) * (0.86 + 0.26 * fine.b); float soaked = smoothstep(0.55, 0.78, run); col = mix(col, col * vec3(0.52, 0.50, 0.48), soaked * 0.6);
    rough = 0.92; slope = triSlope(vW, n, 0.31, 0.10, 0.05, 90.0);
  }
  // The captive sun warms whatever stands near it.
  vec3 sol = uSol.xyz - vW; float far2 = dot(sol, sol); if (far2 < 62000.0) { sol *= inversesqrt(far2); float lit = max(0.0, dot(n, sol) * 0.85 + 0.15) * 5200.0 / (far2 + 900.0) * (1.0 - far2 / 62000.0) * uSol.w; glow += col * vec3(1.0, 0.52, 0.20) * lit; vec3 hv = normalize(sol - v); glow += mix(vec3(0.04), col, metal) * vec3(1.0, 0.55, 0.22) * pow(max(dot(n, hv), 0.0), 60.0) * lit * (1.0 - rough) * 4.0; }
  // Inside the tower only what comes through the windows lights the walls.
  vec2 axis = vW.xz - vec2(${f(TOWER.x)}, ${f(TOWER.z)}); float r = length(axis), in1 = smoothstep(${f(SHAFT.radius + 3)}, ${f(SHAFT.radius - 1)}, r) * smoothstep(${f(TOWER.roof + 6)}, ${f(TOWER.roof - 70)}, vW.y) * smoothstep(${f(TOWER.floor + 20)}, ${f(TOWER.floor + 80)}, vW.y);
  gOpen = mix(1.0, 0.40, in1);`;

export const surfaces = {
  hf_masonry: {
    flat: 0, uniforms: () => own, pars: `#define GX ${f(GLASS.x)}\n#define GZ ${f(GLASS.z)}\n${PARS}`, body: BODY, ambient: 'gOpen',
    light: 'vec3(0.6, 0.52, 0.42)', make: (flat) => plainMasonry(own, flat),
  },
};

const VARY = 'attribute vec4 aMat, aCol;\nvarying vec4 vMat, vCol; varying vec3 vHome;\n', made = new Map();
export function masonry(instanced = false) {
  if (!made.has(instanced)) {
    const m = surface('hf_masonry', instanced), before = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => { before(shader, renderer); shader.vertexShader = VARY + shader.vertexShader.replace('vS = uv;', 'vS = uv; vMat = aMat; vCol = aCol; vHome = vec3(0.0);\n#ifdef USE_INSTANCING\nvHome = instanceMatrix[3].xyz;\n#endif\n'); };
    made.set(instanced, m);
  }
  return made.get(instanced);
}
