import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { surface } from '../../../render/surfaces.js';
import { lightTexture } from '../../../render/light.js';
import { VOLUME_GLSL } from './glows.js';
import { glyphTexture, windowTexture } from './textures.js';

// Glow of the streets by place: sodium amber first, with magenta and teal quarters. Smog and walls share it.
export const STREET = /* glsl */ `
vec3 cityTint(vec2 p) {
  float a = texture2D(tDetail, p * 0.00037 + 0.13).r, b = texture2D(tDetail, p * 0.00053 + 0.61).r;
  vec3 c = mix(vec3(1.0, 0.47, 0.17), vec3(0.90, 0.20, 0.36), smoothstep(0.52, 0.64, a));
  return mix(c, vec3(0.16, 0.42, 0.56), smoothstep(0.56, 0.68, b) * 0.85);
}`;

const SHARED = /* glsl */ `
varying vec4 vMat, vCol, vInst;
uniform sampler2D tWin, tGlyph;
float hash1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 neon(float slot) {
  if (slot > 3.5) return vec3(1.0, 0.66, 0.36);
  float k = mod(slot - 1.0 + floor(vInst.z * 2.99), 3.0);
  return k < 0.5 ? vec3(1.0, 0.075, 0.50) : k < 1.5 ? vec3(0.035, 0.78, 0.80) : vec3(1.0, 0.46, 0.08);
}
// Share of a pixel w wide that a stripe from lo to hi covers, repeating every unit.
float stripe(float x, float w, float lo, float hi) {
  w = max(w, 1e-4);
  float a = x - 0.5 * w, b = x + 0.5 * w, k = hi - lo;
  return (floor(b) * k + clamp(fract(b) - lo, 0.0, k) - floor(a) * k - clamp(fract(a) - lo, 0.0, k)) / w;
}
vec3 lampTone(float b) {
  vec3 c = mix(vec3(1.0, 0.47, 0.16), vec3(1.0, 0.76, 0.50), smoothstep(0.05, 0.75, b));
  c = mix(c, vec3(0.60, 0.82, 1.0), smoothstep(0.80, 0.86, b) * 0.85);
  return mix(c, neon(1.0 + floor(fract(b * 40.0) * 3.0)), smoothstep(0.955, 0.965, b));
}
vec2 glyphAt(vec2 id, vec2 f, float roll, vec2 dx, vec2 dy) {
  float k = floor(hash2(id + roll * 17.0) * 64.0);
  return textureGrad(tGlyph, (vec2(mod(k, 8.0), floor(k / 8.0)) + clamp(f, 0.02, 0.98)) / 8.0, dx / 8.0, dy / 8.0).rg;
}
// Moving pictures for the big screens. q runs 0..1, size is in metres.
vec3 eyePicture(vec2 p, float seed, float t, vec3 a, vec3 b) {
  vec2 look = vec2(sin(t * 0.7) + sin(t * 0.31) * 0.6, sin(t * 0.43)) * vec2(0.05, 0.02), e = p - look;
  float open = 0.20 + 0.10 * smoothstep(-0.97, -0.80, sin(t * 0.9 + seed * 9.0)), lid = open * (1.0 - pow(abs(p.x) / 0.47, 2.2));
  float r = length(e), ang = atan(e.y, e.x), white = smoothstep(0.012, -0.012, abs(p.y) - lid), fibre = texture2D(tDetail, vec2(ang * 0.95, r * 1.3 - t * 0.02)).r;
  vec3 iris = mix(a, b, smoothstep(0.08, 0.19, r + fibre * 0.08)) * (0.35 + 1.5 * fibre) * smoothstep(0.20, 0.185, r) * smoothstep(0.066, 0.078, r);
  iris += vec3(1.3) * smoothstep(0.030, 0.018, length(e - vec2(-0.055, 0.06)));
  vec3 c = mix(a * 0.05 + b * 0.02, mix(vec3(0.30, 0.34, 0.40), iris, smoothstep(0.205, 0.195, r)), white);
  c += a * smoothstep(0.016, 0.0, abs(abs(p.y) - lid)) * step(abs(p.x), 0.47) * 0.9;
  return c + b * 0.35 * smoothstep(0.02, 0.0, abs(abs(p.y) - 0.40 - 0.02 * sin(p.x * 20.0 + t * 3.0)));
}
vec3 sunPicture(vec2 p, float t, vec3 a, vec3 b) {
  float w = texture2D(tDetail, p * 0.17 + vec2(t * 0.010, -t * 0.016)).r, u = texture2D(tDetail, p * 0.31 + w * 0.6 + t * 0.007).r;
  vec3 c = mix(a * 0.75, b * 0.6, smoothstep(0.36, 0.62, u)) * smoothstep(0.18, 0.60, w + u * 0.4);
  float cut = step(0.30, fract(p.y * 13.0 - t * 0.25)) + step(0.06, p.y);
  return mix(c * 0.55, mix(vec3(1.25, 0.70, 0.28), a * 1.3, smoothstep(0.22, -0.20, p.y)), smoothstep(0.262, 0.255, length(p - vec2(0.0, 0.06))) * min(cut, 1.0));
}
vec3 textPicture(vec2 p, float seed, float t, vec3 a, vec3 b) {
  vec2 g = p * 5.2 + vec2(0.0, t * 0.55), id = floor(g), s = glyphAt(id, g - id, seed, dFdx(g), dFdy(g));
  vec3 c = mix(b, a, step(0.62, hash2(id * 1.7))) * smoothstep(0.42, 0.58, s.g) * (0.45 + 0.75 * hash2(id + floor(t * 1.5)));
  return mix(c, a * 0.95 * (1.0 - smoothstep(0.42, 0.58, s.g)), step(0.90, hash1(id.y * 3.1 + seed))) + a * 0.04;
}
vec3 markPicture(vec2 p, float seed, float t, vec3 a, vec3 b) {
  float r = length(p), rings = 0.0;
  for (int i = 0; i < 4; i++) { float k = fract(t * 0.10 + float(i) * 0.25); rings += smoothstep(0.018, 0.0, abs(r - k * 0.62)) * (1.0 - k); }
  vec2 g = p * 2.3 + 0.5, s = glyphAt(vec2(floor(t * 0.4), seed * 40.0), g, 0.0, dFdx(g), dFdy(g));
  float big = smoothstep(0.44, 0.56, s.g) * step(abs(g.x - 0.5), 0.5) * step(abs(g.y - 0.5), 0.5);
  return mix(b * 0.10 + b * rings * 1.1, vec3(1.0, 0.85, 0.80) * 1.1, big) + a * 0.5 * smoothstep(0.8, 0.0, r) * (1.0 - big) * 0.4;
}
vec3 picture(vec2 q, vec2 size, float seed, float t) {
  float aspect = size.x / size.y, pick = mod(floor(seed * 16.0), 4.0);
  vec2 p = (q - 0.5) * vec2(aspect, 1.0) * (aspect < 1.0 ? 1.0 / aspect : 1.0);
  vec3 a = neon(1.0), b = neon(2.0), c;
  if (pick < 0.5) c = eyePicture(p, seed, t, a, b);
  else if (pick < 1.5) c = sunPicture(p, t, a, b);
  else if (pick < 2.5) c = textPicture(p, seed, t, a, b);
  else c = markPicture(p, seed, t, a, b);
  return c;
}`;

const PARS = /* glsl */ `${SHARED}${STREET}${VOLUME_GLSL}
vec3 skyBase(vec3 d);
float ripples(vec2 p, float t) {
  float k = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 q = p * (0.9 + float(i) * 0.35) + float(i) * 17.3, id = floor(q), f = q - id;
    float h = hash2(id), age = fract(t * 0.9 + h * 7.0), r = length(f - 0.5 - (vec2(h, fract(h * 13.0)) - 0.5) * 0.4);
    k += sin((r - age * 0.42) * 46.0) * smoothstep(0.09, 0.0, abs(r - age * 0.42)) * (1.0 - age);
  }
  return k;
}
// Lights of the buildings opposite, in a pane or a puddle: x and y are metres on an imagined street front.
vec3 opposite(float x, float y, vec3 r, float lod) {
  float plot = floor(x / 37.0), h = hash1(plot + 5.0), top = 24.0 + 190.0 * h * h, gap = smoothstep(0.02, 0.05, abs(fract(x / 37.0) - 0.5) * -1.0 + 0.47);
  vec4 w = textureLod(tWin, vec2(x / 3.4 + plot * 19.0, y / 3.7) / 256.0, lod);
  vec3 front = vec3(0.012, 0.016, 0.030) + lampTone(w.b) * pow(w.r, 1.5) * 0.85;
  float sign = smoothstep(0.60, 0.72, texture2D(tDetail, vec2(x, y * 0.45) * 0.0062).r);
  front += neon(1.0 + floor(h * 2.99)) * sign * 0.75;
  return mix(skyBase(r), front, gap * smoothstep(top + 3.0, top - 3.0, y));
}
// A room behind the pane. d is the view ray along the wall, up and inwards.
vec3 room(vec2 f, vec2 size, vec3 d, vec4 k, vec3 tone) {
  float deep = 4.2 + 3.5 * k.b;
  vec3 p = vec3(f * size, 0.0), inv = 1.0 / (abs(d) + 1e-4);
  float tx = (d.x > 0.0 ? size.x - p.x : p.x) * inv.x, ty = (d.y > 0.0 ? size.y - p.y : p.y) * inv.y, tz = deep * inv.z;
  float t = min(tx, min(ty, tz));
  vec3 h = p + d * t, c, paint = mix(vec3(0.80, 0.68, 0.54), vec3(0.46, 0.56, 0.62), step(0.62, fract(k.a * 7.0)));
  float lamp = 0.0;
  if (t == ty) {
    c = paint * (d.y > 0.0 ? 0.62 : 0.26);
    if (d.y > 0.0) lamp = smoothstep(0.30, 0.22, abs(h.z - deep * 0.42)) * smoothstep(size.x * 0.36, size.x * 0.33, abs(h.x - size.x * 0.5));
  } else if (t == tz) {
    vec2 s = floor(h.xy * vec2(1.6, 1.9)); float box = step(0.58, hash2(s + k.a * 90.0)) * step(h.y, size.y * 0.72);
    c = paint * mix(1.0, 0.30 + 0.5 * hash2(s + 3.0), box);
  } else c = paint * 0.72 * (0.85 + 0.15 * step(0.5, fract(h.z * 0.7)));
  vec3 l = h - vec3(size.x * 0.5, size.y - 0.2, deep * 0.42);
  c *= 0.24 + 1.25 / (1.0 + 0.16 * dot(l, l));
  float z = deep * 0.30; vec2 q = p.xy + d.xy * z * inv.z;
  float who = floor(q.x * 1.15 + k.a * 60.0), tall = hash1(who + k.a * 300.0), body = abs(fract(q.x * 1.15 + k.a * 60.0) - 0.5);
  float shape = tall > 0.74 ? 0.95 + 0.75 * step(body, 0.20) : tall * 1.3;
  if (z * inv.z < t && q.y < shape) c *= 0.12;
  return (c + lamp * 2.4) * tone;
}`;

const BODY = /* glsl */ `
  int kind = int(vMat.x + 0.5);
  vec3 ray = vW - cameraPosition; float dist = length(ray); vec3 v = ray / dist;
  vec3 T = normalize(vec3(n.z, 0.0, -n.x) + vec3(1e-5, 0.0, 0.0)), B = cross(n, T);
  vec2 px = max(abs(dFdx(vS)), abs(dFdy(vS)));
  float slot = floor(vCol.a * 8.0 + 0.5), seed = vInst.x + vMat.y * 0.173, face = clamp(-dot(v, n), 0.0, 1.0);
  vec4 broad = texture2D(tDetail, vS * 0.017 + seed), fine = texture2D(tDetail, vS * 0.19 + seed);
  float run = clamp(texture2D(tDetail, vec2(vS.x * 0.23 + seed, vS.y * 0.012)).r * 0.75 + fine.r * 0.25, 0.0, 1.0);
  float low = exp(-max(vW.y + 66.0, 0.0) / 46.0);
  vec3 bounce = cityTint(vW.xz) * low * (0.75 - 0.6 * n.y);
  float close = 1.0 - smoothstep(70.0, 170.0, dist), age = fract(vInst.x * 7.3);
  col = vCol.rgb * mix(0.55, 0.95, broad.r) * mix(0.80, 1.10, fine.b) * mix(vec3(0.72, 0.80, 0.92), vec3(1.20, 1.04, 0.88), age);
  float film = close * smoothstep(0.50, 0.72, texture2D(tDetail, vec2(vS.x * 0.61 + seed, vS.y * 0.035 + uClock.x * 0.022)).a);
  if (kind == 1 || kind == 2 || kind == 9 || kind == 11) {
    bool pane = kind == 2 || kind == 11;
    vec2 size = vMat.zw, cell = vS / size, fw = px / size, id = floor(cell), f = cell - id, seat = floor(vec2(seed * 251.0, seed * 97.0));
    float wide = pane ? 3.0 : 1.0, style = fract(vInst.x * 3.7 + vMat.y * 0.61);
    vec2 group = vec2(cell.x / wide, cell.y), gid = floor(group);
    vec4 w = textureGrad(tWin, (gid + 0.5 + seat) / 256.0, dFdx(group) / 256.0, dFdy(group) / 256.0);
    vec4 lo = pane ? vec4(0.045, 0.20, 0.955, 0.975) : kind == 9 ? vec4(0.10, 0.10, 0.90, 0.90) : style < 0.4 ? vec4(0.17, 0.27, 0.83, 0.84) : style < 0.7 ? vec4(0.07, 0.33, 0.93, 0.82) : vec4(0.24, 0.17, 0.76, 0.88);
    float hole = stripe(cell.x, fw.x, lo.x, lo.z) * stripe(cell.y, fw.y, lo.y, lo.w);
    vec3 d = vec3(dot(v, T), dot(v, B), max(-dot(v, n), 0.07));
    // The glass sits back in the wall, so the sides of the opening slide into view as you pass.
    vec2 g = f + d.xy / d.z * ((pane ? 0.17 : 0.36) * close) / size, soft = max(fw, vec2(0.003)), h = (g - lo.xy) / (lo.zw - lo.xy);
    if (kind == 9) { vec2 c = (vec2(f.x, f.y) - 0.5) * size, q = (g - 0.5) * size; float R = 0.42 * size.y, e = max(px.y, 0.01); hole *= smoothstep(R + e, R - e, length(c)); h = q / (2.0 * R) + 0.5; }
    vec2 bound = smoothstep(-soft, soft, h) * smoothstep(1.0 + soft, 1.0 - soft, h);
    float glass = kind == 9 ? hole * smoothstep(0.5 + soft.y, 0.5 - soft.y, length(h - 0.5)) : mix(hole, hole * bound.x * bound.y, close);
    float lit = max((pane ? w.g : w.r) - 0.05, 0.0) * vInst.y, dice = hash2(id + seat + 3.0), blind = max(fract(w.a * 13.0) - 0.55, 0.0) * 1.9;
    vec3 tone = lampTone(w.b);
    float shade = smoothstep(1.0 - blind, 1.0 - blind + 0.04, g.y), level = mix(0.20 + 0.75 * f.y * f.y, 0.42, shade) * (0.70 + 0.6 * dice);
    vec3 inside = tone * lit * mix(level, 0.48, clamp(max(fw.x, fw.y) * 2.0, 0.0, 1.0));
    float near = 1.0 - smoothstep(60.0, 150.0, dist);
    if (near > 0.0 && glass > 0.0) {
      vec3 seen = room(vec2((mod(id.x, wide) + g.x) / wide, g.y), vec2(size.x * wide, size.y), d, w, tone) * (lit * 1.2 + 0.010);
      seen = mix(seen, tone * lit * (0.24 + 0.16 * stripe(vS.y * 7.0, px.y * 7.0, 0.0, 0.6)), shade * 0.96);
      if (!pane) {
        float cloth = step(0.45, dice) * step(min(h.x, 1.0 - h.x), 0.10 + 0.22 * fract(dice * 7.0));
        seen = mix(seen, mix(tone, neon(1.0 + floor(dice * 9.0)), 0.25) * lit * (0.16 + 0.10 * sin(h.x * 70.0)), cloth);
      }
      inside = mix(inside, seen, near);
    }
    vec2 tilt = (vec2(hash2(id + seat), hash2(id + seat + 9.0)) - 0.5) * (pane ? 0.030 : 0.05) * (1.0 - smoothstep(200.0, 500.0, dist));
    vec3 m = normalize(n + T * tilt.x + B * tilt.y + (fine.r - 0.5) * 0.02 * close * B), r = reflect(v, m);
    float away = max(dot(r, n), 0.10), path = 58.0 / away, lod = 0.8 + log2(1.0 + (dist + path) * 0.0011), fresnel = (pane ? 0.11 : 0.05) + 0.89 * pow(1.0 - face, 5.0);
    vec3 hit = vW + r * path, mirror = dist < 420.0 ? opposite(dot(hit, T), hit.y, r, lod) : skyBase(r) * 0.6 + 0.01;
    // Frames in the plane of the glass, then the reveal round it.
    vec2 rim = 0.055 / (size * (lo.zw - lo.xy)); float bar = pane ? 0.0 : max(step(min(h.x, 1.0 - h.x), rim.x), step(min(h.y, 1.0 - h.y), rim.y));
    if (!pane && kind != 9) bar = max(bar, max(step(abs(h.x - 0.5), rim.x * 0.5), step(abs(h.y - 0.74), rim.y * 0.5) * step(0.5, style)));
    bar *= close * glass;
    vec3 wall = col * (kind == 9 ? 1.0 : 1.0 - 0.30 * smoothstep(0.35, 0.75, run) * step(lo.x, f.x) * step(f.x, lo.z) * smoothstep(0.0, lo.y, f.y) * step(f.y, lo.y));
    wall *= 1.0 + 0.55 * stripe(cell.y, fw.y, lo.y - 0.045, lo.y) * (pane ? 0.0 : 1.0) * step(lo.x - 0.03, f.x) * step(f.x, lo.z + 0.03);
    float reveal = max(hole - glass, 0.0), side = h.y < 0.0 ? 1.35 : h.y > 1.0 ? 0.22 : 0.55;
    float clean = glass * (1.0 - bar);
    glow = (inside * (1.0 - fresnel) + mirror * fresnel * mix(1.0, 0.75, run)) * clean + wall * tone * lit * reveal * 1.1;
    col = mix(mix(wall, wall * side, reveal / max(hole, 1e-3)), mix(vec3(0.010, 0.013, 0.018), dice > 0.5 && !pane ? vec3(0.20) : vec3(0.035), bar), glass);
    rough = mix(mix(0.62, 0.42, run) - 0.32 * film, mix(0.07 + 0.10 * fine.r, 0.35, bar), glass); metal = pane ? 0.35 * (1.0 - glass) : 0.0;
    col *= 1.0 - (pane ? 0.35 : 0.5) * stripe(cell.y, fw.y, 0.0, pane ? 0.05 : 0.045);
    if (!pane && kind != 9) col *= 1.0 - 0.35 * stripe(cell.x * 0.25, fw.x * 0.25, 0.0, 0.012);
    bump = -hole * (pane ? 0.03 : 0.05) * (1.0 - smoothstep(40.0, 110.0, dist)) + (1.0 - hole) * fine.r * 0.02;
    if (kind == 11) {
      float rib = stripe(vS.x / 14.0, px.x / 14.0, 0.0, 0.035), wave = fract(vS.y / 190.0 - uClock.x * 0.42);
      glow += neon(slot) * rib * (0.30 + 2.6 * pow(wave, 9.0)) + neon(slot) * hole * 0.10 * pow(wave, 5.0);
    }
  } else if (kind == 3 || kind == 10) {
    float pool = smoothstep(0.46, 0.56, broad.r * 0.62 + texture2D(tDetail, vW.xz * 0.055).r * 0.42 + (kind == 10 ? -0.02 : 0.03));
    float near = 1.0 - smoothstep(12.0, 70.0, dist), wave = near > 0.0 ? ripples(vW.xz, uClock.x) * near : 0.0;
    vec3 m = normalize(n + vec3(wave * 0.10, 0.0, wave * 0.07)), r = reflect(v, m);
    vec3 mirror = opposite(atan(r.x, r.z) * 95.0, vW.y + r.y / max(length(r.xz), 0.05) * 95.0, r, 2.0 + 2.5 * (1.0 - pool));
    float fresnel = 0.03 + 0.97 * pow(1.0 - face, 5.0);
    col *= mix(0.75, 0.42, pool); rough = mix(0.55, 0.06, pool); bump = wave * 0.012 * pool + fine.b * 0.006 * (1.0 - pool);
    float seam = max(stripe(vS.x / 6.0, px.x / 6.0, 0.0, 0.012), stripe(vS.y / 6.0, px.y / 6.0, 0.0, 0.012));
    col *= 1.0 - seam * 0.5;
    glow = mirror * fresnel * mix(0.22, 0.95, pool);
    if (kind == 10) {
      float r2 = length(vS), aa = max(px.x, px.y), R = vMat.z;
      float ring = smoothstep(0.42 + aa, 0.42, abs(r2 - R * 0.82)) + smoothstep(0.24 + aa, 0.24, abs(r2 - R * 0.55));
      vec2 q = abs(vS); float mark = step(q.y, R * 0.24) * step(q.x, R * 0.20) * max(step(R * 0.13, q.x), step(q.y, R * 0.045));
      float worn = smoothstep(0.30, 0.55, fine.r * 0.6 + broad.r * 0.5);
      col = mix(col, vec3(0.62, 0.58, 0.50), clamp(ring + mark, 0.0, 1.0) * worn * 0.85);
    }
  } else if (kind == 5) {
    float gain = vMat.z, buzz = hash1(floor(seed * 700.0)) > 0.90 ? 0.55 + 0.45 * step(0.12, fract(sin(floor(uClock.x * 13.0) * 12.9) * 437.5)) : 1.0;
    vec3 c = slot > 0.5 ? neon(slot) : vCol.rgb;
    glow = mix(c, vec3(1.0), pow(face, 3.0) * 0.30) * gain * buzz; col = c * 0.2; rough = 0.3;
  } else if (kind == 6) {
    vec2 id = floor(vS), f = vS - id;
    vec2 g = glyphAt(id, f, floor(seed * 60.0) + floor(uClock.x * 0.11 + hash2(id + 4.0)), dFdx(vS), dFdy(vS));
    float w = clamp(max(px.x, px.y) * 1.6, 0.03, 0.4), s = smoothstep(0.5 - w, 0.5 + w, mix(g.r, g.g, step(0.5, fract(seed * 9.0))));
    vec3 c = slot > 0.5 ? neon(slot) : vCol.rgb;
    float buzz = hash2(id + seed * 50.0) > 0.93 ? step(0.25, fract(sin(floor(uClock.x * 9.0) * 78.2) * 437.5)) : 1.0;
    bool solid = fract(seed * 5.0) > 0.62;
    glow = solid ? mix(c * 0.85, vec3(0.010), s) * vMat.z : (c * (s * 1.25 + g.r * 0.12) + vec3(0.40) * s * s) * vMat.z * buzz + c * 0.012;
    col = vec3(0.02); rough = 0.22;
  } else if (kind == 7) {
    vec2 q = vS / vMat.zw;
    float t = uClock.x + seed * 31.0, dots = 3.2, tear = step(0.985, hash2(vec2(floor(q.y * 24.0), floor(t * 9.0)))) * 0.03;
    vec3 c = picture(q + vec2(tear, 0.0), vMat.zw, seed, t);
    float led = stripe(vS.x * dots, px.x * dots, 0.12, 0.88) * stripe(vS.y * dots, px.y * dots, 0.12, 0.88) * 1.7;
    vec2 e = smoothstep(vec2(0.0), vec2(0.02), q) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - q);
    glow = c * led * e.x * e.y * 0.95; col = vec3(0.015); rough = 0.25;
  } else if (kind == 8) {
    float bars = stripe(vS.x / 1.6, px.x / 1.6, 0.0, 0.92) * stripe(vS.y / 3.5, px.y / 3.5, 0.0, 0.94), high = vMat.w > 3.5 ? 1.0 : bars * (0.35 + 0.85 * fract(vS.y / 3.5) * fract(vS.y / 3.5));
    glow = (slot > 0.5 ? neon(slot) : vCol.rgb) * vMat.z * high; col = vCol.rgb * 0.2; rough = 0.4;
  } else if (kind == 4) {
    float rust = smoothstep(0.60, 0.78, broad.r * 0.35 + run * 0.45 + fine.r * 0.30);
    col = mix(col * mix(0.7, 1.1, fine.b), vec3(0.17, 0.070, 0.030) * (0.6 + fine.r), rust * 0.75); rough = mix(0.30 + 0.20 * fine.r, 0.75, rust) - 0.15 * film; metal = 0.55 * (1.0 - rust); bump = fine.r * 0.012 + rust * fine.b * 0.012;
  } else {
    vec2 g = vS / vec2(4.8, 3.2), fw = px / vec2(4.8, 3.2), f = fract(g);
    float seam = max(stripe(g.x, fw.x, 0.0, 0.012), stripe(g.y, fw.y, 0.0, 0.018)), pick = hash2(floor(g) + seat0());
    vec2 bolt = abs(abs(f - 0.5) * vec2(4.8, 3.2) - vec2(1.95, 1.2));
    float hole = close * smoothstep(0.10, 0.06, length(bolt)), leak = smoothstep(0.48, 0.80, run) * smoothstep(0.0, 0.9, 1.0 - f.y);
    col *= (1.0 - 0.60 * max(seam, hole)) * (0.80 + 0.36 * pick) * mix(1.12, 0.70, run);
    col = mix(col, vec3(0.115, 0.060, 0.032), leak * 0.45 * step(0.55, fract(pick * 5.0)));
    rough = mix(0.66, 0.40, run) - 0.30 * film; bump = -max(seam, hole) * 0.05 + fine.r * 0.03;
  }
  vec3 spill = lightAt(vW + n * 5.0);
  glow += col * (bounce * 1.9 + spill * 2.0) + spill * (1.0 - rough) * (0.025 + 0.22 * pow(1.0 - face, 4.0));`;

const own = { tLight: { value: null }, uLightMin: { value: new THREE.Vector3() }, uLightSize: { value: new THREE.Vector3(1, 1, 1) } };
// The city's own light, filled in when a level is drawn.
export const setLightVolume = (volume) => { for (const key in volume) own[key].value = volume[key].value; };
export function cityRecipe() {
  return {
    uniforms: () => { own.tWin ??= { value: windowTexture() }; own.tGlyph ??= { value: glyphTexture() }; return own; },
    pars: PARS.replace('// A room behind', 'float seat0() { return floor(vInst.x * 90.0); }\n// A room behind'), body: BODY, light: 'vec3(0.03,0.035,0.05)',
  };
}

const VARY = 'attribute vec4 aMat, aCol, aInst;\nvarying vec4 vMat, vCol, vInst;\n';
let full, light;

// The whole city is one material: what a face is made of travels in its vertices.
export function cityMaterial() {
  if (full) return full;
  const base = surface('sk_city', true);
  full = new THREE.MeshStandardMaterial();
  full.userData = base.userData;
  full.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer);
    shader.vertexShader = VARY + shader.vertexShader.replace('vS = uv;', 'vS = uv; vMat = aMat; vCol = aCol; vInst = aInst;');
  };
  full.customProgramCacheKey = () => 'sk-city';
  return full;
}

// The same buildings for phones: one texture read for the windows, no light sources.
export function cityLight() {
  return light ??= new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, ...cityRecipe().uniforms(), tDetail: { value: lightTexture() } },
    vertexShader: /* glsl */ `${VARY}
      varying vec2 vS; varying vec3 vLit; varying float vHaze;
      uniform vec3 uFogParams, uRange, uSunDir; uniform sampler2D tDetail; ${STREET}
      void main() {
        vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(instanceMatrix) * normal);
        vS = uv; vMat = aMat; vCol = aCol; vInst = aInst;
        float d = distance(cameraPosition, p.xyz);
        vHaze = mix(min(0.80, d * uFogParams.x * 0.9), 1.0, smoothstep(uRange.x, uRange.y, d));
        float low = exp(-max(p.y + 66.0, 0.0) / 46.0);
        vLit = aCol.rgb * (mix(vec3(0.10, 0.09, 0.12), vec3(0.16, 0.20, 0.32), n.y * 0.5 + 0.5) + max(0.0, dot(n, uSunDir)) * vec3(0.20, 0.24, 0.36) + cityTint(p.xz) * low * (0.9 - 0.7 * n.y) * 0.8);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vS; varying vec3 vLit; varying float vHaze;
      uniform sampler2D tDetail; uniform vec3 uHorizon, uMid, uClock;
      ${SHARED}
      void main() {
        int kind = int(vMat.x + 0.5); float slot = floor(vCol.a * 8.0 + 0.5), seed = vInst.x + vMat.y * 0.173;
        vec3 c = vLit;
        if (kind == 1 || kind == 2 || kind == 9 || kind == 11) {
          bool pane = kind == 2 || kind == 11;
          vec2 cell = vS / vMat.zw, id = floor(cell), f = cell - id, seat = floor(vec2(seed * 251.0, seed * 97.0));
          vec2 fw = max(abs(dFdx(cell)), abs(dFdy(cell)));
          vec4 w = textureGrad(tWin, (id + 0.5 + seat) / 256.0, dFdx(cell) / 256.0, dFdy(cell) / 256.0);
          float hole = pane ? stripe(cell.x, fw.x, 0.05, 0.95) * stripe(cell.y, fw.y, 0.2, 0.97) : stripe(cell.x, fw.x, 0.18, 0.82) * stripe(cell.y, fw.y, 0.26, 0.84);
          vec3 lit = lampTone(w.b) * max((pane ? w.g : w.r) - 0.05, 0.0) * vInst.y * (0.62 + 0.38 * f.y);
          c = mix(c, uMid * 0.20 + lit * 0.80, hole);
          if (kind == 11) c += neon(slot) * stripe(vS.x / 14.0, max(abs(dFdx(vS.x)), abs(dFdy(vS.x))) / 14.0, 0.0, 0.05) * (0.4 + pow(fract(vS.y / 190.0 - uClock.x * 0.42), 6.0));
        } else if (kind == 5 || kind == 8) c = (slot > 0.5 ? neon(slot) : vCol.rgb) * min(vMat.z, 1.15) + 0.06;
        else if (kind == 6) {
          vec2 id = floor(vS), g = glyphAt(id, vS - id, floor(seed * 60.0), dFdx(vS), dFdy(vS));
          float s = smoothstep(0.38, 0.62, g.g); vec3 t = slot > 0.5 ? neon(slot) : vCol.rgb;
          c = fract(seed * 5.0) > 0.62 ? mix(t * 0.8, vec3(0.01), s) : t * (s + 0.05) + 0.25 * s;
        } else if (kind == 7) c = picture(vS / vMat.zw, vMat.zw, seed, uClock.x + seed * 31.0);
        else if (kind == 3 || kind == 10) {
          float pool = smoothstep(0.42, 0.60, texture2D(tDetail, vS * 0.03).r);
          c = mix(c, uMid * 0.8 + 0.01, pool * 0.6);
          if (kind == 10) c = mix(c, vec3(0.5, 0.46, 0.38), step(abs(length(vS) - vMat.z * 0.82), 0.45) * 0.7);
        } else c *= 0.55 + 0.9 * texture2D(tDetail, vS * 0.03).r;
        gl_FragColor = vec4(mix(c, uHorizon, vHaze), 1.0);
      }`,
  });
}
