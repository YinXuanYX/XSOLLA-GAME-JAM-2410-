import * as THREE from 'three';
import { MeshBuilder, GLSL_BUMP, TAU, bump, clamp, curve, dataTexture, fbm3, hash3, lerp, noise3, rng, smoothstep } from './util.js';
import { made } from '../../core/made.js';

const NOSE = -45;
const BODY = 84;
const EYE_T = 0.226;
const TIP_Y = -1.1;

// Profile of the body along t, 0 at the nose and 1 where the flukes begin. Metres.
const top = curve([[0, 1.9], [0.04, 2.9], [0.1, 4.0], [0.16, 5.0], [0.2, 6.2], [0.225, 6.6], [0.26, 6.5], [0.35, 7.5], [0.45, 7.9], [0.56, 7.3], [0.67, 5.9], [0.77, 4.3], [0.87, 2.9], [0.95, 1.9], [1, 1.3]]);
const bottom = curve([[0, -3.4], [0.04, -5.2], [0.09, -6.9], [0.16, -8.5], [0.25, -9.3], [0.36, -9.2], [0.48, -7.9], [0.6, -5.8], [0.72, -3.8], [0.83, -2.5], [0.93, -1.6], [1, -0.7]]);
const half = curve([[0, 3.6], [0.04, 5.0], [0.1, 6.5], [0.17, 7.7], [0.26, 8.5], [0.36, 8.6], [0.47, 7.8], [0.6, 5.8], [0.72, 3.8], [0.83, 2.2], [0.93, 1.3], [1, 1.2]]);
const mid = curve([[0, -1.1], [0.05, -1.7], [0.15, -2.4], [0.3, -1.4], [0.5, -0.3], [0.8, 0.1], [1, 0.2]]);
// Mouth line height, from the tip of the snout to the corner below the eye.
const mouth = curve([[0, -0.9], [0.05, -0.35], [0.11, -0.2], [0.16, -0.8], [0.195, -2.1], [0.225, -4.0], [0.25, -5.4]]);
// Rounds the two ends off.
const closing = (t) => {
  const n = clamp(t / 0.055), e = clamp((1 - t) / 0.05);
  return Math.pow(1 - (1 - n) ** 2.4, 1 / 2.1) * Math.sqrt(1 - (1 - e) ** 2);
};

function sectionPoint(t, a, out) {
  const s = Math.sin(a), c = Math.cos(a);
  const k0 = closing(t), centre = t < 0.5 ? TIP_Y : 0.3;
  const m = centre + (mid(t) - centre) * k0, w = half(t) * k0;
  const hi = centre + (top(t) - centre) * k0, lo = centre + (bottom(t) - centre) * k0;
  const up = c > 0;
  const n = up ? lerp(2.15, 1.75, smoothstep(0.6, 0.9, t)) : lerp(2.35, 1.8, smoothstep(0.45, 0.85, t));
  const k = Math.pow(Math.pow(Math.abs(s), n) + Math.pow(Math.abs(c), n), -1 / n);
  out.x = s * k * w;
  out.y = m + c * k * (up ? hi - m : m - lo);
  return out;
}

const _s = { x: 0, y: 0 };
function mouthAngle(t) {
  const target = TIP_Y + (mouth(Math.min(t, 0.25)) - TIP_Y) * closing(t);
  let lo = 0.2, hi = Math.PI - 0.2;
  for (let i = 0; i < 18; i++) {
    const a = (lo + hi) / 2;
    if (sectionPoint(t, a, _s).y > target) lo = a;
    else hi = a;
  }
  return (lo + hi) / 2;
}

// Body surface at t with s running 0 at the spine, 0.5 on the mouth line, 1 at the belly.
// The lattice line at s = 0.5 follows the mouth, so the lip stays a clean crease.
function bodyPoint(t, s, side) {
  const am = lerp(mouthAngle(t), Math.PI * 0.55, smoothstep(0.26, 0.42, t));
  const a = s < 0.5 ? am * (1 - Math.pow(1 - s * 2, 1.12)) : am + (Math.PI - am) * Math.pow(s * 2 - 1, 1.12);
  sectionPoint(t, a, _s);
  let x = _s.x, y = _s.y;
  const cy = mid(t);
  const nx = Math.sin(a), ny = Math.cos(a);
  const lip = smoothstep(0.262, 0.2, t) * smoothstep(0, 0.02, t);
  const ds = (s - 0.5) * 2;
  let push = 0;
  // Upper jaw sits inside the lower one, and the lower lip rolls outward.
  if (ds < 0) push -= lip * 0.62 * Math.exp(ds * 5.5);
  else push += lip * (0.55 * bump(ds, 0.13, 0.12) - 0.75 * Math.exp(-ds * 34));
  // Brow over the eye, a socket under it and the fold that runs back from the mouth corner.
  const de = (t - EYE_T) * BODY, eyeY = y + 0.9;
  push += 0.62 * Math.exp(-((de / 3.4) ** 2) - ((eyeY - 1.5) / 1.15) ** 2) - 0.42 * Math.exp(-((de / 1.5) ** 2) - (eyeY / 1.0) ** 2);
  push += 0.3 * Math.exp(-((de / 3.0) ** 2) - ((eyeY + 1.7) / 0.8) ** 2);
  // Knuckles along the spine behind the fin, and the keel under the tail.
  const crest = Math.exp(-((s / 0.07) ** 2));
  const knuckle = smoothstep(0.66, 0.72, t) * smoothstep(1.0, 0.93, t) * (0.35 + 0.65 * Math.pow(Math.abs(Math.cos((t * BODY * Math.PI) / 2.5)), 1.5));
  push += crest * (knuckle * 0.75 + 0.35 * smoothstep(0.3, 0.6, t) * smoothstep(0.98, 0.8, t));
  // Rostral ridge and blowhole mound.
  push += crest * 0.45 * smoothstep(0.02, 0.07, t) * smoothstep(0.2, 0.15, t);
  push -= Math.exp(-(((s - 0.045) / 0.022) ** 2) - ((t - 0.222) / 0.013) ** 2) * 0.5;
  // Muscle and blubber: broad, soft and never symmetric enough to look lathed.
  const z = NOSE + t * BODY;
  push *= smoothstep(0, 0.02, t);
  push += 0.3 * fbm3(x * 0.11 + 9, y * 0.13, z * 0.07, 2) * smoothstep(0.02, 0.1, t);
  push += 0.35 * Math.exp(-(((s - 0.42) / 0.09) ** 2)) * smoothstep(0.35, 0.5, t) * smoothstep(0.98, 0.7, t);
  const pleat = pleatMask(t, s);
  x += nx * push;
  y += ny * push;
  return { x: side * x, y, z, a, s, t, pleat, cy, lip };
}

function pleatMask(t, s) {
  return smoothstep(0.53, 0.58, s) * smoothstep(0.52, 0.44, t + 0.1 * Math.abs(s - 0.82)) * smoothstep(0.012, 0.05, t);
}

// aRig: pectoral span (signed by side), chord offset from the fin axis, fluke span, unused
// aSkin: paleness, crust, glow line coordinate, occlusion
// aLine: pattern coordinates in metres (along, across), pleat coordinate, pleat mask
const ATTR = { aRig: 3, aSkin: 4, aLine: 4 };
const DEFAULTS = { aRig: [0, 0, 0], aSkin: [0, 0, 0, 1], aLine: [0, 0, 0, 0] };

const paleness = (s, z, t) => smoothstep(0.5, 0.74, s + 0.06 * Math.sin(z * 0.16)) * lerp(1, 0.55, smoothstep(0.6, 0.95, t));

// Where shells settle: chin, lip, brow, behind the fin, along the spine.
const CLUSTERS = [
  [0.045, 0.66, 14, 0.022, 0.09], [0.085, 0.16, 8, 0.02, 0.06], [0.135, 0.56, 13, 0.03, 0.05], [0.2, 0.16, 11, 0.03, 0.06],
  [0.3, 0.36, 11, 0.035, 0.06], [0.45, 0.13, 12, 0.04, 0.06], [0.58, 0.34, 9, 0.03, 0.05], [0.86, 0.12, 8, 0.03, 0.08],
];
function crustAt(t, s, side) {
  let c = 0;
  CLUSTERS.forEach(([t0, s0, , dt, ds], i) => {
    const w = 1.5 + 0.4 * Math.sin(i * 2.3 + side);
    c += Math.exp(-(((t - t0) / (dt * w)) ** 2) - ((s - s0) / (ds * w)) ** 2);
  });
  return Math.min(c, 1);
}

function addBody(b) {
  const rows = 124, cols = 84;
  const us = [];
  for (let i = 0; i <= rows; i++) {
    const u = i / rows;
    us.push(u < 0.1 ? 0.04 * Math.pow(u / 0.1, 2.1) : u > 0.95 ? 1 - 0.035 * Math.pow((1 - u) / 0.05, 1.8) : 0.04 + 0.925 * ((u - 0.1) / 0.85));
  }
  b.grid(rows, cols, (t, v) => {
    const side = v < 0.5 ? 1 : -1;
    const s = v < 0.5 ? v * 2 : 2 - v * 2;
    const p = bodyPoint(t, s, side);
    const around = p.a * (half(t) + top(t) - bottom(t)) * 0.42;
    const pale = paleness(s, p.z, t);
    let ao = 1 - 0.75 * p.lip * Math.exp(-(((s - 0.505) / 0.025) ** 2));
    ao *= 1 - 0.45 * Math.exp(-(((p.z + 15) / 5) ** 2) - ((p.y + 6.6) / 2.4) ** 2);
    p.aSkin = [pale, 0, crustAt(t, s, side), ao];
    p.aLine = [p.z, side * around, s * 46, p.pleat];
    p.uv = [t, v];
    return p;
  }, { closed: true, us });
}

function addPectoral(b, side) {
  const rows = 34, cols = 26;
  const root = new THREE.Vector3(5.8, -5.4, -17);
  const L = 27;
  b.grid(rows, cols, (u, v) => {
    const s = Math.pow(u, 0.9);
    const flare = Math.exp(-s * 16);
    const chord = lerp(6.6, 1.5, Math.pow(s, 0.85)) * Math.sqrt(Math.max(1 - Math.pow(s, 9), 0)) * (1 + 0.55 * flare) + 0.05;
    const thick = (lerp(1.6, 0.2, Math.pow(s, 0.7)) * (1 + 1.6 * flare)) * Math.sqrt(Math.max(1 - Math.pow(s, 12), 0)) + 0.02;
    const a = v * TAU;
    // Airfoil: blunt leading edge at c = -0.5, thin trailing edge at c = 0.5.
    const c = -Math.cos(a) * 0.5;
    const h = Math.sin(a) * Math.pow(Math.max(0.5 - c, 0), 0.55) * 0.86;
    const lead = Math.max(-c * 2, 0);
    const knob = 0.55 * Math.pow(lead, 3) * Math.pow(Math.abs(Math.sin(s * 9.5 * Math.PI)), 1.5) * smoothstep(0.1, 0.25, s) * (1 - 0.5 * s);
    const spanOut = s * L;
    const sweep = 0.30 * spanOut + 7.5 * s * s - 1.6 * Math.sin(s * Math.PI);
    const x = root.x + spanOut * 0.86;
    const y = root.y - spanOut * 0.27 - 2.6 * Math.sin(s * 2.0) + 2.6 * s * s + h * thick;
    const along = c * chord - knob;
    const z = root.z + sweep + along + chord * 0.12;
    return {
      x: side * x, y, z, uv: [s, v],
      aRig: [side * Math.max(s, 1e-4), along, 0],
      aSkin: [Math.sin(a) < 0 ? 0.85 : 0.32 * smoothstep(0.3, 0.9, lead) + 0.12, 0, 0, 1 - 0.5 * flare],
      aLine: [200 + spanOut, side * (c * chord + 3) + (Math.sin(a) < 0 ? 40 : 0), 0, 0],
    };
  }, { closed: true });
}

function addFluke(b, side) {
  const rows = 30, cols = 26;
  const lead = curve([[0, 30.0], [0.08, 32.4], [0.2, 34.0], [0.45, 36.6], [0.75, 40.6], [0.92, 43.6], [1, 45.6]]);
  const trail = curve([[0, 38.6], [0.05, 40.4], [0.14, 41.9], [0.35, 42.2], [0.6, 42.6], [0.85, 44.2], [1, 45.75]]);
  b.grid(rows, cols, (u, v) => {
    const s = Math.pow(u, 1.15);
    const z0 = lead(s), z1 = trail(s), chord = Math.max(z1 - z0, 0.06);
    const a = v * TAU;
    const c = 0.5 - Math.cos(a) * 0.5;
    const thick = lerp(1.5, 0.16, Math.pow(s, 0.5)) + 1.5 * Math.exp(-s * 13);
    const h = Math.sin(a) * Math.pow(1 - c, 0.6) * thick;
    const wave = 0.22 * Math.sin(s * 21) * Math.pow(c, 5) * smoothstep(0.08, 0.2, s);
    return {
      x: side * s * 16.2, y: 0.4 + h * 0.6 + 1.5 * s * s, z: z0 + c * chord + wave, uv: [s, v],
      aRig: [0, 0, Math.max(s, 1e-4)],
      aSkin: [Math.sin(a) < 0 ? 0.6 * smoothstep(0.1, 0.4, s) * smoothstep(0, 0.2, c) * smoothstep(1, 0.8, c) : 0.05, 0, 0, 1],
      aLine: [300 + s * 16.2, side * (c * chord + 4) + (Math.sin(a) < 0 ? 40 : 0), 0, 0],
    };
  }, { closed: true });
}

// Hooked fin on the back, or the small pair under the tail.
function addSmallFin(b, base, height, length, lean, tilt, side, pale) {
  const rows = 14, cols = 16;
  b.grid(rows, cols, (u, v) => {
    const s = u, a = v * TAU, c = 0.5 - Math.cos(a) * 0.5;
    const flare = Math.exp(-s * 9);
    const chord = length * (lerp(1, 0.16, Math.pow(s, 0.75)) + 0.35 * flare) * Math.sqrt(Math.max(1 - s ** 8, 0)) + 0.03;
    const h = Math.sin(a) * Math.pow(1 - c, 0.6) * (lerp(0.75, 0.1, Math.pow(s, 0.6)) + 0.9 * flare) * length * 0.13;
    const up = s * height;
    const z = base.z + lean * Math.pow(s, 1.5) + (c - 0.42) * chord;
    const x = base.x * side + side * Math.sin(tilt) * up + Math.cos(tilt) * h, y = base.y + Math.cos(tilt) * up - side * Math.sin(tilt) * h;
    return { x, y, z, uv: [s, v], aSkin: [pale, 0, 0, 1 - 0.3 * flare], aLine: [400 + up, c * chord, 0, 0] };
  }, { closed: true });
}

// Volcano shaped shells and smooth head knobs, grown on the hide.
function addCrust(b) {
  const R = rng(4471);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), scale = new THREE.Vector3(), pos = new THREE.Vector3();
  const shell = new THREE.LatheGeometry([[0.6, -0.2], [0.44, 0.26], [0.27, 0.46], [0.12, 0.12]].map(([x, y]) => new THREE.Vector2(x, y)), 6);
  const knob = new THREE.SphereGeometry(1, 10, 4, 0, TAU, 0, Math.PI / 2);
  const surface = (t, s, side) => {
    const p = bodyPoint(t, s, side), dt = bodyPoint(t + 0.004, s, side), ds = bodyPoint(t, s + 0.01, side);
    pos.set(p.x, p.y, p.z);
    n.subVectors(new THREE.Vector3(dt.x, dt.y, dt.z), pos).cross(new THREE.Vector3(ds.x, ds.y, ds.z).sub(pos)).normalize();
    if (n.x * side < -0.2 || (n.x * p.x + n.y * (p.y - p.cy)) < 0) n.negate();
    return p;
  };
  const place = (geometry, size, squash, attrs, spin) => {
    q.setFromUnitVectors(up, n).multiply(new THREE.Quaternion().setFromAxisAngle(up, spin));
    m.compose(pos, q, scale.set(size, size * squash, size));
    b.add(geometry, m, attrs);
  };
  for (const [t0, s0, count, dt, ds] of CLUSTERS) {
    for (const side of [1, -1]) {
      const shift = (R() - 0.5) * 0.03;
      for (let i = 0; i < count; i++) {
        const r = Math.sqrt(R()), a = R() * TAU;
        surface(clamp(t0 + shift + r * Math.cos(a) * dt, 0.012, 0.95), clamp(s0 + r * Math.sin(a) * ds, 0.03, 0.97), side);
        place(shell, lerp(0.7, 0.22, r) * lerp(0.7, 1.15, R()), lerp(0.8, 1.2, R()), { aSkin: [0.2, 1, 0, 1], aLine: [900, 900, 0, 0] }, R() * TAU);
      }
    }
  }
  // Rows of knobs along the snout and lower lip, as on a humpback.
  const ROWS = [[0.3, 0.028, 0.0205, 0.3], [0.13, 0.034, 0.0205, 0.24], [0.6, 0.026, 0.0215, 0.24]];
  for (const side of [1, -1]) {
    ROWS.forEach(([s0, t0, step, size], row) => {
      for (let i = 0; i < 7; i++) {
        const s = s0 + 0.013 * Math.sin(i * 1.7 + row);
        const p = surface(t0 + i * step + 0.004 * R(), s, side);
        place(knob, size * (0.8 + 0.6 * R()), 0.55, { aSkin: [paleness(s, p.z, 0), 0, 0, 1], aLine: [900, 900, 0, 0] }, 0);
      }
    });
  }
}

function addEyes(b) {
  const m = new THREE.Matrix4();
  const ball = new THREE.SphereGeometry(1, 16, 10);
  const upper = new THREE.SphereGeometry(1, 16, 5, 0, TAU, 0, Math.PI * 0.46);
  const lower = new THREE.SphereGeometry(1, 16, 5, 0, TAU, Math.PI * 0.62, Math.PI * 0.38);
  for (const side of [1, -1]) {
    let best = null;
    for (let s = 0.2; s < 0.6; s += 0.004) {
      const p = bodyPoint(EYE_T, s, side);
      if (!best || Math.abs(p.y + 0.9) < Math.abs(best.y + 0.9)) best = p;
    }
    const at = [best.x - side * 0.2, best.y, best.z];
    m.makeScale(0.6, 0.74, 0.92).setPosition(...at);
    b.add(ball, m, { aSkin: [0, 2, 0, 1], aLine: [900, 900, 0, 0] });
    for (const [geometry, tilt] of [[upper, 0.34], [lower, -0.38]]) {
      m.makeRotationZ(side * tilt).scale(new THREE.Vector3(0.78, 0.92, 1.3)).setPosition(...at);
      b.add(geometry, m, { aSkin: [0.06, 0, 0, 0.72], aLine: [900, 900, 0, 0] });
    }
  }
}

const DEFORM = /* glsl */ `
uniform float uTime;
attribute vec3 aRig;
const float SWIM = 0.74;
void whaleDeform(inout vec3 p, inout vec3 n, float time) {
  float ph = time * SWIM;
  float span = abs(aRig.x), side = sign(aRig.x);
  if (span > 0.) {
    float lag = ph - 1.0 - 1.5 * span;
    float rise = 5.2 * pow(span, 1.7) * sin(lag) + 1.0 * span;
    float slope = (8.8 * pow(span, .7) * sin(lag) - 7.8 * pow(span, 1.7) * cos(lag)) / 27.;
    float twist = -.34 * span * cos(lag) - .05;
    p.y += rise - aRig.y * sin(twist);
    p.z -= aRig.y * (1. - cos(twist));
    p.x -= side * abs(slope * rise) * .45;
    p.z += .8 * span * span * sin(lag * .5);
    float ca = cos(slope), sa = sin(slope) * side;
    n = vec3(n.x * ca - n.y * sa, n.x * sa + n.y * ca, n.z);
    float ct = cos(twist), st = sin(twist);
    n = vec3(n.x, n.y * ct + n.z * st, n.z * ct - n.y * st);
  }
  if (aRig.z > 0.) {
    float f = aRig.z;
    p.y += 1.9 * f * f * cos(ph - 3.0 - .5 * f);
  }
  float u = clamp((p.z + 45.) / 90., -.1, 1.1);
  float w = 3.5 * u - ph;
  float amp = .45 + 4.6 * u * u, damp = 9.2 * u;
  float yc = amp * sin(w);
  float a = atan((damp * sin(w) + amp * 3.5 * cos(w)) / 90.);
  float ca = cos(a), sa = sin(a);
  float sway = .9 * u * u * sin(1.9 * u - ph * .5);
  p = vec3(p.x + sway, yc + p.y * ca, p.z - p.y * sa);
  n = vec3(n.x, n.y * ca + n.z * sa, n.z * ca - n.y * sa);
}
`;

const SKIN_PARS = /* glsl */ `
uniform float uTime;
uniform sampler2D uSkin;
varying vec3 vRest;
varying vec3 vRestN;
varying vec4 vSkin;
varying vec4 vLine;
float crustMask = 0.;
vec3 glowColor = vec3(0.);
${GLSL_BUMP}
vec4 skinTri(float scale) {
  vec3 w = pow(abs(normalize(vRestN)), vec3(3.));
  w /= w.x + w.y + w.z;
  return texture2D(uSkin, vRest.zy * scale) * w.x + texture2D(uSkin, vRest.zx * scale + .37) * w.y + texture2D(uSkin, vRest.xy * scale + .71) * w.z;
}
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// One soft dot per cell, thinned out by a hash.
float dots(vec2 p, float cell, float keep, float r) {
  vec2 q = p / cell, id = floor(q);
  float h = hash21(id);
  vec2 c = vec2(.3) + .4 * vec2(hash21(id + 7.7), hash21(id + 3.1));
  float d = length(fract(q) - c) * cell;
  float rad = r * (.55 + .9 * hash21(id + 1.3));
  float aa = max(fwidth(p.x) + fwidth(p.y), .02);
  vec2 edge = abs(fract(q) - .5);
  return step(h, keep) * (smoothstep(rad + aa, rad * .35, d) + .22 * exp(-d * d / (rad * rad * 6.)) * smoothstep(.5, .32, max(edge.x, edge.y)));
}
float strand(float x, float width) {
  float aa = max(fwidth(x), .015);
  return smoothstep(width + aa, 0., abs(x)) + .22 * exp(-x * x / (width * width * 30.));
}
`;

// Order matters: colour first, then bump, then glow, all from the same samples.
const SKIN_COLOR = /* glsl */ `
vec4 sA = skinTri(.031), sB = skinTri(.17);
float isEye = step(1.5, vSkin.y);
float shell = clamp(vSkin.y, 0., 1.) * (1. - isEye);
float mottled = vSkin.x + (sA.r - .5) * .75 + (sB.r - .5) * .22;
float pale = smoothstep(.34, .66, mottled);
vec3 deep = mix(vec3(.022, .040, .066), vec3(.060, .098, .135), smoothstep(.25, .8, sA.r + .35 * sB.r - .1));
deep = mix(deep, vec3(.115, .165, .20), .55 * smoothstep(.0, .5, vSkin.x));
vec3 belly = mix(vec3(.44, .47, .47), vec3(.70, .69, .64), sB.r);
vec3 hide = mix(deep, belly, pale);
float scar = smoothstep(.62, .9, sA.g) * (1. - .6 * pale);
hide = mix(hide, vec3(.33, .38, .40), scar * .55);
float freckle = smoothstep(.45, .85, sB.a) * smoothstep(.35, .6, sA.r);
hide = mix(hide, hide * mix(1.9, .62, pale), freckle * .6);
float upward = normalize(vRestN).y;
crustMask = smoothstep(.62, .92, vSkin.z + .55 * (sB.r - .5) + .75 * (sB.b - .4)) * (1. - isEye);
hide = mix(hide, mix(vec3(.10, .11, .10), vec3(.46, .43, .36), sB.b), crustMask * .8);
float mossy = smoothstep(.42, .72, upward * .55 + (sA.a - .5) * 1.25 + (sB.r - .5) * .35 + .04) * mix(smoothstep(13., 8., abs(vLine.y)) * smoothstep(-40., -26., vRest.z), smoothstep(16., 3., mod(vLine.x, 100.)) * .75, step(150., vLine.x)) * step(vLine.x, 700.);
mossy *= smoothstep(.1, .5, upward) * (1. - isEye);
vec3 moss = mix(vec3(.030, .055, .014), vec3(.13, .165, .040), smoothstep(.25, .85, sB.a * .6 + sB.r * .5));
hide = mix(hide, moss, mossy * .92);
hide = mix(hide, mix(vec3(.20, .19, .16), vec3(.50, .46, .38), sB.r) * mix(1., .75, mossy), shell * .9);
float groove = cos(vLine.z * 6.2831853);
float gfade = vLine.w * (1. - smoothstep(.25, .75, fwidth(vLine.z)));
hide *= 1. - .62 * gfade * smoothstep(.35, 1., groove);
hide *= mix(.35, 1., vSkin.w);
vec3 eyeN = normalize(vRestN);
float iris = length(vec2(eyeN.z - .12, eyeN.y * 1.15 + .02));
float pupil = length(vec2((eyeN.z - .12) * .8, (eyeN.y + .02) * 1.7));
vec3 eyeColor = mix(vec3(.10, .055, .022), vec3(.028, .032, .042), smoothstep(.25, .5, iris)) * (.8 + .25 * sin(atan(eyeN.y, eyeN.z) * 31.));
eyeColor = mix(vec3(.003), eyeColor, smoothstep(.27, .34, pupil)) * smoothstep(.72, .52, iris);
hide = mix(hide, eyeColor, isEye);
diffuseColor.rgb = hide;
`;

const SKIN_NORMAL = /* glsl */ `
float lodFade = 1. - smoothstep(.02, .22, length(fwidth(vRest)));
float dGroove = gfade * .95 * sin(vLine.z * 6.2831853) * smoothstep(-.35, .5, groove);
float height = lodFade * (.05 * (sB.r - .5) + .10 * mossy * sB.a + .16 * crustMask * sB.b - .035 * scar) * (1. - isEye);
normal = bumpNormal(-vViewPosition, normal, vec2(dFdx(height), dFdy(height)) + dGroove * vec2(dFdx(vLine.z), dFdy(vLine.z)), faceDirection);
`;

const SKIN_GLOW = /* glsl */ `
if (vLine.x < 700.) {
  float along = vLine.x, across = abs(vLine.y);
  float body = step(along, 100.), fin = step(100., along);
  float wander = .55 * sin(along * .21) + .3 * sin(along * .47 + 1.7);
  float reach = smoothstep(-31., -24., along) * smoothstep(40., 26., along);
  float mainLine = across - 10.8 - wander + 3.8 * smoothstep(-5., 34., along);
  float beat = .45 + .55 * smoothstep(-.2, .7, sin(along * .62 + sin(along * .23) * 2.));
  float bodyGlow = strand(mainLine, .05) * reach * beat * .8;
  bodyGlow += dots(vec2(along, mainLine + .75), 1.5, .8, .20) * smoothstep(1.1, .5, abs(mainLine)) * reach;
  bodyGlow += dots(vec2(along + 3., across), 2.9, .40, .17) * smoothstep(2.6, 5., across) * smoothstep(11., 8., across) * smoothstep(-38., -20., along) * .8;
  float lower = across - 14.2 + .7 * sin(along * .16 + 2.) + 5. * smoothstep(0., 34., along);
  bodyGlow += strand(lower, .04) * smoothstep(-22., -10., along) * smoothstep(30., 14., along) * .4;
  float s = along - (along > 290. ? 300. : 200.);
  float chordPos = mod(across, 40.);
  float ribs = strand(chordPos - 2.2 - .05 * s, .045) + strand(chordPos - 3.6 + .06 * s, .04) + strand(chordPos - 5. + .10 * s, .035);
  float finGlow = ribs * smoothstep(1.5, 6., s) * smoothstep(24., 14., s) * .4 + dots(vec2(s, chordPos), 1.5, .38, .15) * smoothstep(3., 9., s);
  float pulse = .55 + .45 * sin(along * .13 - uTime * 1.15) * sin(along * .031 + uTime * .37);
  float g = (bodyGlow * body + finGlow * fin * step(along, 390.)) * pulse * (1. - mossy) * (1. - crustMask * .8);
  glowColor = mix(vec3(.05, .62, .95), vec3(.30, 1.0, .82), smoothstep(.2, .9, sA.r)) * g * 2.7;
}
glowColor += vec3(.05, .40, .50) * isEye * smoothstep(.66, .5, iris) * smoothstep(.34, .5, iris) * .16;
`;

// The hide glows at full strength in the dark and fades back where the sun hits it.
const GLOW_ADD = /* glsl */ `
float litHide = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(.333)) / max(dot(diffuseColor.rgb, vec3(.333)), .01);
totalEmissiveRadiance += glowColor * mix(1., .15, smoothstep(.06, .9, litHide));
`;

function skinTexture() {
  return dataTexture(256, (u, v, out) => {
    const p = 6;
    out[0] = clamp(0.5 + fbm3(u * p, v * p, 1.5, 5, p) * 0.95);
    // Long rake marks: thin ridges of stretched noise.
    const warp = fbm3(u * 4, v * 4, 8.2, 3, 4) * 0.7;
    const line = Math.abs(noise3(u * 5 + warp, v * 24 + warp * 6, 3.3, 0) * 1.0);
    const tile = smoothstep(0, 0.06, u) * smoothstep(1, 0.94, u) * smoothstep(0, 0.06, v) * smoothstep(1, 0.94, v);
    out[1] = clamp((1 - line * 9) * smoothstep(0.02, 0.3, fbm3(u * 5, v * 5, 4.1, 2, 5))) * tile;
    // Barnacle beds: cell cones gated by a slow mask.
    const n = 20;
    const cx = Math.floor(u * n), cy = Math.floor(v * n);
    let d = 9;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const gx = (cx + i + n) % n, gy = (cy + j + n) % n;
        const dx = cx + i + 0.15 + 0.7 * hash3(gx, gy, 1) - u * n, dy = cy + j + 0.15 + 0.7 * hash3(gx, gy, 2) - v * n;
        d = Math.min(d, Math.hypot(dx, dy) / (0.6 + 0.5 * hash3(gx, gy, 3)));
      }
    }
    const bed = smoothstep(0.1, 0.32, fbm3(u * 5, v * 5, 12.7, 3, 5));
    out[2] = clamp(smoothstep(0.75, 0.3, d) - 0.55 * smoothstep(0.28, 0.1, d)) * (0.45 + 0.55 * bed) + 0.3 * bed;
    out[3] = clamp(0.5 + fbm3(u * 9, v * 9, 21.4, 5, 9) * 1.0);
  });
}

// Vapour that peels off the fin tips. Each ribbon replays the tip's own motion, delayed along its length.
function createWake(uTime) {
  const b = new MeshBuilder({ aRig: 3, aTrail: 4 });
  const n = { x: 0, y: 1, z: 0 };
  const tips = [
    { p: { x: 29.2, y: -11.6, z: 4 }, rig: 1, lift: 0, width: 1.5, length: 46 },
    { p: { x: 24.8, y: -12.2, z: 1.5 }, rig: 0.82, lift: 0, width: 0.8, length: 26 },
    { p: { x: 15.8, y: 1.8, z: 45 }, rig: 0, lift: 0.98, width: 1.3, length: 42 },
    { p: { x: 9.5, y: 1.0, z: 43 }, rig: 0, lift: 0.6, width: 0.8, length: 24 },
  ];
  const steps = 28;
  let seed = 0;
  for (const tip of tips) {
    for (const side of [1, -1]) {
      seed++;
      for (let i = 0; i <= steps; i++) {
        for (const e of [-1, 1]) {
          const k = b.vertex({ x: tip.p.x * side, y: tip.p.y, z: tip.p.z }, n, seed * 0.37, e, { aRig: [tip.rig * side, 0, tip.lift], aTrail: [i / steps, e * tip.width, tip.length, seed] });
          if (i < steps && e > 0) b.index.push(k - 1, k, k + 1, k, k + 2, k + 1);
        }
      }
    }
  }
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
${DEFORM}
attribute vec4 aTrail; varying vec4 vTrail;
vec3 wakePoint(vec3 rest, float k) {
  vec3 p = rest, n = vec3(0., 1., 0.);
  whaleDeform(p, n, uTime - k * 2.6);
  float drift = k * k;
  return p + vec3(sin(aTrail.w * 9. + k * 5. + uTime * .3) * drift * 1.2, sin(aTrail.w * 4. + k * 4. - uTime * .4) * drift * 1.4, k * aTrail.z);
}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', `
vec3 a = wakePoint(position, aTrail.x), c = wakePoint(position, aTrail.x + .02);
vec3 eye = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz;
vec3 across = normalize(cross(c - a, eye - a));
vec3 transformed = a + across * aTrail.y * (.12 + 1.6 * aTrail.x);
vTrail = vec4(aTrail.x, sign(aTrail.y), aTrail.w, aTrail.z);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime; uniform sampler2D uSkin; varying vec4 vTrail;`)
      .replace('#include <color_fragment>', `
float k = clamp(vTrail.x, 0., 1.), e = vTrail.y;
vec2 q = vec2(k * vTrail.w * .030 - uTime * .012, e * .09 + vTrail.z * .23);
float puff = texture2D(uSkin, q).r * .65 + texture2D(uSkin, q * 2.7 + .3).a * .45;
float body = (1. - e * e) * smoothstep(0., .06, k) * pow(1. - k, 1.4);
diffuseColor = vec4(vec3(.92, .95, 1.), .42 * body * smoothstep(.25, .85, puff + .25 * (1. - k)));`);
    s.uniforms.uSkin = material.userData.uSkin;
  };
  material.customProgramCacheKey = () => 'setpiece-whale-wake';
  const mesh = new THREE.Mesh(b.build(), material);
  mesh.geometry.boundingSphere.set(new THREE.Vector3(0, 0, 30), 85);
  mesh.name = 'whaleWake';
  return mesh;
}

// Glowing spores shed from the back, carried off behind the tail.
function createSpores(uTime, count = 130) {
  const R = rng(90210);
  const pos = new Float32Array(count * 3), seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const t = 0.12 + 0.86 * R(), side = R() < 0.5 ? 1 : -1;
    const p = bodyPoint(t, 0.45 * R(), side);
    pos.set([p.x * 1.06, p.y * 1.06 + 0.4, p.z], i * 3);
    seed.set([R(), 0.6 + R() * 0.8, R() * TAU, R()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 14), 75);
  const material = new THREE.PointsMaterial({ sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec4 aSeed; varying float vLife; varying float vTint;')
      .replace('#include <begin_vertex>', `
float k = fract(aSeed.x + uTime * .045 * aSeed.y);
vec3 transformed = position;
transformed.y += k * 7. + sin(uTime * .7 + aSeed.z) * .7;
transformed.x += sin(uTime * .5 + aSeed.z * 2.) * (1. + 3. * k) + sign(position.x) * k * 2.5;
transformed.z += k * 34.;
vLife = smoothstep(0., .15, k) * smoothstep(1., .35, k) * (.6 + .4 * sin(uTime * 2.1 + aSeed.z * 5.));
vTint = aSeed.w;`)
      .replace('gl_PointSize = size;', 'gl_PointSize = clamp((.22 + .3 * aSeed.w) * projectionMatrix[1][1] * 520. / -mvPosition.z, 1.5, 16.);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLife; varying float vTint;')
      .replace('#include <color_fragment>', `
float d = length(gl_PointCoord - .5) * 2.;
float g = smoothstep(1., 0., d); g = g * g * .5 + smoothstep(.35, .1, d) * .8;
diffuseColor.rgb = mix(vec3(.10, .66, 1.), vec3(.40, 1., .62), vTint) * 1.25 * g * vLife;`)
      // Additive light must fade into haze without adding the haze colour.
      .replace('#include <fog_fragment>', 'vec3 clearGlow = gl_FragColor.rgb;\n#include <fog_fragment>\ngl_FragColor.rgb = min(clearGlow, gl_FragColor.rgb);');
  };
  material.customProgramCacheKey = () => 'setpiece-whale-spores';
  const points = new THREE.Points(g, material);
  points.name = 'whaleSpores';
  return points;
}

export function createWhale() {
  const geometry = made('whale', () => {
    const b = new MeshBuilder(ATTR, DEFAULTS);
    addBody(b);
    for (const side of [1, -1]) {
      addPectoral(b, side);
      addFluke(b, side);
      addSmallFin(b, { x: 2.0, y: -3.2, z: 15.5 }, 5.6, 4.6, 6.0, 2.2, side, 0.35);
    }
    addSmallFin(b, { x: 0, y: 5.4, z: 10.5 }, 5.4, 10.5, 7.4, 0, 1, 0.05);
    addCrust(b);
    addEyes(b);
    const g = b.build();
    g.boundingSphere.radius += 9;
    g.boundingBox.expandByScalar(9);
    return g;
  });

  const uTime = { value: 0 }, uSkin = { value: made('whale skin', skinTexture) };
  const material = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.uniforms.uSkin = uSkin;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${DEFORM}\nattribute vec4 aSkin; attribute vec4 aLine; varying vec3 vRest; varying vec3 vRestN; varying vec4 vSkin; varying vec4 vLine;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vRest = position; vRestN = normal; vSkin = aSkin; vLine = aLine;
vec3 swum = position;
whaleDeform(swum, objectNormal, uTime);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = swum;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${SKIN_PARS}`)
      .replace('#include <color_fragment>', SKIN_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.50, .62, pale) + .22 * (sB.r - .5), .96, max(max(mossy, crustMask), shell)); roughnessFactor = mix(roughnessFactor, .08, isEye);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SKIN_NORMAL}`)
      .replace('#include <emissivemap_fragment>', SKIN_GLOW)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${GLOW_ADD}`);
  };
  material.customProgramCacheKey = () => 'setpiece-whale';

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${DEFORM}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position; vec3 unusedN = normal; whaleDeform(transformed, unusedN, uTime);');
  };
  depth.customProgramCacheKey = () => 'setpiece-whale-depth';

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'whale';
  mesh.customDepthMaterial = depth;
  mesh.castShadow = mesh.receiveShadow = true;
  const object3D = new THREE.Group();
  const wake = createWake(uTime);
  wake.material.userData.uSkin = uSkin;
  object3D.add(mesh, wake, createSpores(uTime));
  return {
    object3D,
    dispose() { uSkin.value.dispose(); },
    update(dt, time) {
      uTime.value = time;
    },
  };
}
