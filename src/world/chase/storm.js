import * as THREE from 'three';
import { Pass, target } from '../../render/pass.js';
import { ATMOS, SKY_GLSL } from '../../render/atmosphere.js';
import { cloudVolume } from '../../render/textures.js';
import { smoothstep } from '../../core/noise.js';

// The storm behind you: one body of cloud, marched like the cloud sea and at the same small size. It lives in its own
// frame, `uAt` on the line and `uWay` the way it travels, so it comes on straight however the course winds.
export const BODY = /* glsl */ `
precision highp sampler3D;
uniform sampler3D tVolume;
uniform vec3 uEye, uAt, uWay, uYou;
uniform float uThreat, uFloor;
uniform vec4 uBolt[3];
vec3 toStorm(vec3 p) { vec3 q = p - uAt; return vec3(dot(q, vec3(-uWay.z, 0.0, uWay.x)), p.y - uAt.y, dot(q, uWay)); }
// How far ahead of the line its front stands: feet drawn back, a shelf jutting out over your head, arms that reach round. Its
// head leans away until it ends by itself, or its highest billows would hang in the sky, cut off flat.
float front(vec2 p) {
  float shelf = smoothstep(18.0, 105.0, p.y) * smoothstep(330.0, 130.0, p.y), top = smoothstep(180.0, 520.0, p.y);
  float arms = smoothstep(170.0, 700.0, abs(p.x)), close = uThreat * uThreat;
  return shelf * (70.0 + 95.0 * uThreat + 40.0 * close) - top * 210.0 - smoothstep(380.0, 640.0, p.y) * 340.0 + arms * (80.0 + 130.0 * uThreat + 260.0 * close) - 26.0 * smoothstep(10.0, -60.0, p.y);
}
float cloud(vec3 q, float lod, out float ahead) {
  ahead = q.z - front(q.xy);
  if (ahead > 74.0 || q.y > 660.0) return 0.0;
  // The whole thing turns: its upper part streams one way and its foot the other, and everything boils upward.
  float turn = uClock.x * (0.030 + 0.020 * smoothstep(0.0, 300.0, q.y));
  vec3 n = vec3(q.x * 0.0030 + turn, q.y * 0.0036 - uClock.x * 0.012, q.z * 0.0030);
  float big = textureLod(tVolume, n, lod).r;
  float mid = textureLod(tVolume, n * 2.7 + vec3(turn * 0.6, big * 0.18, 0.3), lod).r;
  float d = (big - 0.50) * 150.0 + (mid - 0.5) * 58.0 - ahead;
  if (d < -24.0) return 0.0;
  float fine = textureLod(tVolume, n * 8.3 + mid * 0.22, lod).g;
  d += (fine - 0.62) * 34.0;
  // Room to fly: the air round you and ahead of you stays open until the storm has you.
  vec3 y = toStorm(uYou);
  float open = length(q.xy - y.xy);
  d -= smoothstep(95.0, 40.0, open) * smoothstep(-30.0, 26.0, q.z) * 190.0;
  return clamp(d / 24.0, 0.0, 1.0);
}`;

const MARCH = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tDepth;
uniform mat4 uInvViewProj;
uniform float uFrame, uSteps;
${SKY_GLSL}
${BODY}
vec4 storm(vec3 dir, float sceneT, float jitter, out float mean) {
  mean = 1.0e5;
  vec3 eye = toStorm(uEye), d = vec3(dot(dir, vec3(-uWay.z, 0.0, uWay.x)), dir.y, dot(dir, uWay));
  float reach = 260.0 + 225.0 * uThreat + 300.0 * uThreat * uThreat, t0 = 0.0, t1 = min(sceneT, 2600.0);
  // It hangs over the sea and not in it.
  if (uEye.y > uFloor && dir.y < -0.001) t1 = min(t1, (uFloor - uEye.y) / dir.y);
  // Ahead of the front there is nothing, and above it neither.
  if (eye.z > reach) { if (d.z >= -0.001) return vec4(0.0); t0 = (reach - eye.z) / d.z; }
  else if (d.z > 0.001) t1 = min(t1, (reach - eye.z) / d.z);
  if (d.y > 0.001) t1 = min(t1, (660.0 - eye.y) / d.y);
  if (d.y < -0.001) t1 = min(t1, (-190.0 - eye.y) / d.y);
  if (t1 <= t0) return vec4(0.0);
  vec3 sun = vec3(dot(uSunDir, vec3(-uWay.z, 0.0, uWay.x)), uSunDir.y, dot(uSunDir, uWay));
  float power = max(uSunCol.r, max(uSunCol.g, uSunCol.b)) + 0.001, mu = max(dot(dir, uSunDir), 0.0);
  // The sky it stands under colours it, but it stays the darkest thing in the world.
  vec3 day = uSunCol / power, sky = uMid * 0.55 + uHorizon * 0.45;
  float glare = max(sky.r, max(sky.g, sky.b)) + 0.02;
  vec3 deep = mix(vec3(0.010, 0.013, 0.026), sky * 0.05, 0.4), pale = mix(vec3(0.115, 0.125, 0.175), sky / glare * 0.20, 0.45) * (0.55 + 0.45 * min(1.0, glare * 1.6));
  float trans = 1.0, t = t0 + 5.0 * jitter, far = 0.0, weight = 0.0;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 90; i++) {
    if (float(i) >= uSteps || t > t1 || trans < 0.015) break;
    vec3 q = eye + d * t;
    float lod = clamp(t * 0.0013, 0.0, 2.5), ahead, dn = cloud(q, lod, ahead);
    if (dn > 0.002) {
      float x, s1 = cloud(q + sun * 16.0, lod + 0.4, x), s2 = cloud(q + sun * 46.0, lod + 0.8, x), up = cloud(q + vec3(0.0, 24.0, 10.0), lod + 0.6, x);
      float lit = exp(-(s1 * 1.3 + s2 * 2.0 + dn * 0.6)), round = 1.0 - 0.55 * up - 0.30 * dn;
      float high = smoothstep(-70.0, 380.0, q.y);
      vec3 c = mix(deep, pale, clamp(round * (0.30 + 0.70 * high), 0.0, 1.0)) + day * lit * (0.05 + 0.055 * power) * (0.35 + 0.65 * high);
      // A bruise of green low down where the hail is.
      c += vec3(0.010, 0.034, 0.030) * smoothstep(70.0, -40.0, q.y) * round;
      for (int b = 0; b < 3; b++) {
        vec3 v = q - uBolt[b].xyz;
        float near = exp(-dot(v, v) / 11000.0) + 0.11 * exp(-dot(v, v) / 120000.0);
        c += vec3(0.62, 0.70, 1.25) * uBolt[b].w * near * (0.35 + 0.9 * round);
      }
      float step = max(5.0, t * 0.016), a = 1.0 - exp(-dn * step * 0.13);
      sum += trans * a * c; far += trans * a * t; weight += trans * a;
      trans *= 1.0 - a;
      t += step;
    } else t += max(max(7.0, t * 0.022), (ahead - 74.0) * 0.8);
  }
  float alpha = 1.0 - trans;
  if (weight < 0.002) return vec4(0.0);
  mean = far / weight;
  vec3 col = sum / weight;
  // Haze lies on it as on everything, only less, or it would melt into a bright sky.
  float haze = airAmount(uEye, dir * mean) * 0.42;
  col = mix(col, skyBase(normalize(vec3(dir.x, abs(dir.y) * 0.45, dir.z))) * 0.55, haze);
  // Silver along its edge where the sun stands behind it.
  col += uSunCol * pow(mu, 10.0) * alpha * (1.0 - alpha) * 0.9;
  return vec4(col * alpha, alpha);
}

// The way from one place to the next: a tube of cloud that opens like a trumpet at both ends. Its walls are thick enough
// to hide one world going and another coming, and in its middle hangs a mist you cannot see through, where they change
// places. Seen in its own frame, uSeam in the middle and uAlong the way through. The tube bends as the course does: uBend
// says how far to the side and up it lies, every 32 m.
uniform vec3 uSeam, uAlong;
uniform vec3 uLit[2], uShade[2], uGlow[2];   // clouds in the sun and in the shade, and the light of the sky, on either side
uniform vec2 uBend[17];
uniform vec2 uVein;   // where in the tube it flashes, and how brightly
uniform float uShow;  // how much of it there is yet
uniform vec4 uLook;   // how much it whirls and which way, how pale it is, how much light runs in its arms, how much it crackles
const float MIST = 28.0;
float swell(vec3 q, float wide, float rho, out float big, out float mid, out float fine, out float arm) {
  // The arms of the whirl are wound once and for all. It only turns.
  float spin = uLook.x * (uClock.x * 0.37 + q.z * 0.0068 - log(max(rho, 12.0) / 30.0)), c = cos(spin), s = sin(spin);
  vec2 turned = mat2(c, s, -s, c) * q.xy;
  vec3 n = vec3(turned * mix(0.0105, 0.0056, wide), q.z * mix(0.0088, 0.0050, wide) - uClock.x * 0.035);
  arm = turned.x / max(rho, 1.0);
  big = textureLod(tVolume, n, 0.0).r; mid = textureLod(tVolume, n * 2.9 + big * 0.25, 0.0).r; fine = textureLod(tVolume, n * 7.7 + mid * 0.2, 0.0).g;
  return (big - 0.5) * 1.35 + (mid - 0.5) * 0.60 + (fine - 0.62) * 0.30;
}
vec2 middle(float z) { float at = clamp(z / 32.0 + 8.0, 0.0, 15.999); int k = int(at); return mix(uBend[k], uBend[k + 1], fract(at)); }
float open(float z) { float f = clamp((abs(z) - 108.0) / 128.0, 0.0, 1.0); return 30.0 + 205.0 * f * f; }
// What stands in the way through belongs to the places outside. In here there is only cloud, and you. At both ends it
// comes out of the mist bit by bit. Says how much of it is hidden.
float hides(vec3 p, vec3 you) {
  if (abs(p.z) > 150.0 || distance(p, you) < 5.0) return 0.0;
  float ragged = (textureLod(tVolume, p * vec3(0.017, 0.017, 0.012), 0.0).r - 0.5) * 70.0, wide = length(p.xy - middle(p.z)) - open(p.z);
  return smoothstep(132.0, 98.0, abs(p.z) + ragged) * smoothstep(80.0, 40.0, wide + ragged);
}
// The colour of the mist, by the light of either side.
vec3 mistOf(float side, float wisp, float wisp2) {
  vec3 lit = mix(uLit[0], uLit[1], side), glow = mix(uGlow[0], uGlow[1], side), dim = mix(vec3(0.075, 0.086, 0.140), lit * 0.10 + glow * 0.34, 0.45);
  return mix(dim, lit * 0.62 + glow * 0.12, uLook.y) * (0.55 + 0.75 * wisp * wisp2 + 0.25 * wisp) + glow * uLook.z * 0.5 * wisp + vec3(0.50, 0.62, 1.25) * uVein.y * 0.22;
}
vec4 squall(vec3 dir, float sceneT, float jitter, out float mean) {
  mean = 1.0e5;
  if (uShow < 0.004) return vec4(0.0);
  vec3 e = uEye - uSeam; float b = dot(e, dir), h = b * b - dot(e, e) + 340.0 * 340.0;
  if (h <= 0.0) return vec4(0.0);
  h = sqrt(h);
  if (-b + h <= 0.0) return vec4(0.0);
  vec3 right = normalize(vec3(-uAlong.z, 0.0, uAlong.x)), up = cross(right, uAlong), o = uYou - uSeam;
  mat3 turn = mat3(right, up, uAlong);
  vec3 eye = e * turn, d = dir * turn;
  // The sea is solid too.
  if (uEye.y > uFloor && dir.y < -0.001) sceneT = min(sceneT, (uFloor - uEye.y) / dir.y);
  vec3 hit = eye + d * sceneT;
  float hide = hides(hit, o * turn), t0 = max(0.0, -b - h), t1 = min(hide > 0.004 ? 1.0e5 : sceneT, -b + h);
  if (t1 <= t0) return vec4(0.0);
  float trans = 1.0, t = t0 + 4.0 * jitter, far = 0.0, weight = 0.0; vec3 sum = vec3(0.0);
  for (int i = 0; i < 80; i++) {
    if (float(i) >= uSteps * 0.9 || t > t1 || trans < 0.015) break;
    vec3 q = eye + d * t;
    q.xy -= middle(q.z);
    float rho = length(q.xy), f = clamp((abs(q.z) - 108.0) / 128.0, 0.0, 1.0), bore = 30.0 + 205.0 * f * f, wide = smoothstep(0.0, 0.5, f);
    float gap = bore - rho - mix(17.0, 44.0, wide), past = rho - bore - 135.0;
    if (gap > 5.0 || past > 5.0) { t += max(gap, past) * 0.72 + 1.0; continue; }
    float big, mid, fine, arm, bulk = swell(q, wide, rho, big, mid, fine, arm), deep = rho - bore + bulk * mix(24.0, 58.0, wide);
    float dn = clamp(deep / mix(5.0, 13.0, wide), 0.0, 1.0) * smoothstep(100.0, 30.0, deep + bulk * 34.0) * (1.0 - smoothstep(0.34, 0.92, f + bulk * 0.62));
    float step = max(mix(3.2, 6.0, wide), t * 0.02);
    if (dn > 0.004) {
      // Each end is lit by the world it opens on, and the light gets in as far as it can.
      float side = smoothstep(-90.0, 90.0, q.z), near = smoothstep(20.0, 210.0, abs(q.z));
      float hollow = clamp(1.0 - deep / mix(15.0, 44.0, wide), 0.0, 1.0), light = hollow * (0.35 + 0.65 * fine) * (0.45 + 0.9 * big);
      vec3 lit = mix(uLit[0], uLit[1], side), shade = mix(uShade[0], uShade[1], side), glow = mix(uGlow[0], uGlow[1], side);
      vec3 dark = mix(vec3(0.012, 0.015, 0.030), vec3(0.165, 0.185, 0.290), light * light) + shade * 0.10 + (lit * 0.12 + glow * 0.42) * light * (0.12 + 0.88 * near);
      vec3 pale = mix(shade * 0.42, lit * 0.74 + glow * 0.10, clamp(light * 1.15 + 0.10 * near, 0.0, 1.0));
      vec3 c = mix(dark, pale, uLook.y) + uSunCol * 0.016 * light * wide;
      float vein = pow(clamp(1.0 - abs(mid - 0.52) * 11.0, 0.0, 1.0), 4.0), here = exp(-pow((q.z - uVein.x) / 46.0, 2.0));
      // Arms of light, wound in with the arms of cloud.
      float ribbon = max(0.0, arm * (4.0 * arm * arm - 3.0));
      c += (glow * 0.9 + vec3(0.16, 0.22, 0.42)) * uLook.z * (ribbon * ribbon * (0.35 + 1.3 * mid) + 0.8 * vein) * (0.30 + 0.70 * hollow);
      c += vec3(0.50, 0.62, 1.25) * uVein.y * (0.08 * light + here * (0.55 * light + 1.5 * vein)) * (0.5 + uLook.w);
      // Hoops of lightning that come toward you along the walls.
      if (uLook.w > 0.6) { float z = q.z + (mid - 0.5) * 34.0 + (big - 0.5) * 22.0, hoop = (fract(z / 78.0 + uClock.x * 0.62) - 0.5) * 78.0; c += vec3(0.42, 0.60, 1.40) * (exp(-hoop * hoop / 3.0) * 2.1 + exp(-hoop * hoop / 160.0) * 0.16) * hollow * smoothstep(0.40, 0.62, fine) * (0.55 + 0.45 * sin(uClock.x * 31.0 + floor(z / 78.0 + uClock.x * 0.62) * 9.0)); }
      float a = (1.0 - exp(-dn * step * 0.20)) * (t > sceneT ? hide : 1.0);
      sum += trans * a * c; far += trans * a * t; weight += trans * a;
      trans *= 1.0 - a;
    }
    t += step;
  }
  vec3 col = weight > 0.002 ? sum / weight : vec3(0.0);
  float at = weight > 0.002 ? far / weight : t1, alpha = weight > 0.002 ? 1.0 - trans : 0.0;
  at = mix(min(at, sceneT), at, hide);
  if (weight > 0.002) col = mix(col, skyBase(normalize(vec3(dir.x, abs(dir.y) * 0.45, dir.z))) * 0.7, airAmount(uEye, dir * at) * 0.6 * smoothstep(120.0, 500.0, at));
  // The mist, summed up along the ray instead of walked through.
  // It keeps clear of you, or it would swallow you too.
  float from = 12.0, z0 = (eye.z + d.z * from) / MIST, z1 = (eye.z + d.z * at) / MIST, slab = at < from ? 0.0 : abs(d.z) > 0.02 ? (tanh(1.2 * z1) - tanh(1.2 * z0)) * MIST * 0.886 / d.z : exp(-z0 * z0) * (at - from);
  if (slab > 0.05) {
    vec3 cross0 = eye + d * clamp(-eye.z / (abs(d.z) > 0.02 ? d.z : 0.02), 0.0, at);
    float within = smoothstep(16.0, -6.0, length(cross0.xy - middle(cross0.z)) - 30.0);
    float wisp = textureLod(tVolume, vec3(cross0.xy * 0.016, cross0.z * 0.012 + uClock.x * 0.10), 0.0).r, wisp2 = textureLod(tVolume, vec3(cross0.yx * 0.047, uClock.x * 0.16), 0.0).g;
    float veil = (1.0 - exp(-slab * 0.17 * (0.55 + 0.9 * wisp))) * within;
    vec3 mist = mistOf(smoothstep(-30.0, 30.0, eye.z), wisp, wisp2);
    // The light of the world to come breaks through from ahead.
    vec3 dawn = uLit[1] * 0.42 + uGlow[1] * 0.46;
    mist += dawn / (1.0 + max(dawn.r, max(dawn.g, dawn.b))) * pow(max(d.z, 0.0), 7.0) * smoothstep(-46.0, 6.0, eye.z) * (0.55 + 0.75 * wisp);
    col = mix(col * alpha, mist, veil); alpha = 1.0 - (1.0 - alpha) * (1.0 - veil); col /= max(alpha, 0.001);
    at = min(at, max(at * (1.0 - veil), 1.0));
  }
  // Where something is hidden there is bright haze above and mist below.
  if (hide > 0.004) {
    float side = step(0.0, hit.z), puff = textureLod(tVolume, hit * 0.014, 0.0).r;
    vec3 rest = mix(mix(skyBase(normalize(vec3(dir.x, abs(dir.y) * 0.45, dir.z))), mix(uLit[0], uLit[1], side) * 0.5, 0.35), mistOf(side, puff, puff), smoothstep(0.02, -0.20, dir.y));
    float under = hide * (1.0 - alpha);
    col = (col * alpha + rest * under) / max(alpha + under, 0.001); alpha += under;
    at = mix(at, min(at, 130.0), hide);
  }
  if (alpha < 0.002) return vec4(0.0);
  mean = at;
  return vec4(col * alpha, alpha) * uShow;
}

void main() {
  vec4 end = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(end.xyz / end.w - uEye);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uFrame * 0.61803399), scene = texture2D(tDepth, vUv).r, a, b;
  vec4 back = storm(dir, scene, jitter, a), way = squall(dir, scene, jitter, b);
  gl_FragColor = a < b ? back + way * (1.0 - back.a) : way + back * (1.0 - way.a);
}`;

// It keeps pace with you, so what was at a place on the screen last time is what your turning has moved there.
const RESOLVE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tNow, tPast; uniform mat4 uInvViewProj, uPrevViewProj; uniform vec3 uEye; uniform vec2 uTexel; uniform float uKeep;
void main() {
  vec4 now = texture2D(tNow, vUv), lo = now, hi = now, sum = now;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { if (x == 0 && y == 0) continue; vec4 s = texture2D(tNow, vUv + vec2(x, y) * uTexel); lo = min(lo, s); hi = max(hi, s); sum += s; }
  vec4 f = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0), q = uPrevViewProj * vec4(normalize(f.xyz / f.w - uEye), 0.0);
  vec2 p = q.xy / q.w * 0.5 + 0.5;
  bool ok = q.w > 0.0 && p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0;
  gl_FragColor = mix(mix(now, sum / 9.0, 0.5), ok ? clamp(texture2D(tPast, p), lo, hi) : sum / 9.0, ok ? uKeep : 0.0);
}`;

const LAY = /* glsl */ `
varying vec2 vUv; uniform sampler2D tStorm, tDepth; uniform vec2 uLow;
void main() {
  float d = texture2D(tDepth, vUv).r;
  vec2 g = vUv * uLow - 0.5, f = fract(g), base = (floor(g) + 0.5) / uLow; vec4 s = vec4(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1), uv = base + o / uLow; float ld = texture2D(tDepth, uv).r;
    float k = (mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) + 0.001) / (0.02 + abs(min(ld, 5000.0) - min(d, 5000.0)) / min(min(ld, d), 5000.0));
    s += texture2D(tStorm, uv) * k; w += k;
  }
  gl_FragColor = s / w;
}`;

const FLASHES = 3;
const pair = () => [new THREE.Vector3(), new THREE.Vector3()];

// The looks a squall can have: how much it whirls, how pale it is, how much light runs in its arms, how much it crackles.
const LOOKS = {
  whirl: [1.5, 0.22, 0, 0.35],
  bank: [0.22, 0.92, 0, 0.05],
  thunder: [0.55, 0.02, 0, 1],
  rift: [1.05, 0.10, 0.85, 0.25],
};

export class Storm {
  // The shaders it is drawn with, for whoever wants them ready ahead.
  static brushes() { return [new Pass(MARCH), new Pass(RESOLVE), new Pass(LAY)].map(({ material }) => material); }

  constructor() {
    this.bolts = Array.from({ length: FLASHES }, () => new THREE.Vector4(0, 0, 0, 0));
    this.shared = { uInvViewProj: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() } };
    this.uniforms = {
      ...ATMOS, ...this.shared, tDepth: { value: null }, tVolume: { value: null }, uAt: { value: new THREE.Vector3() }, uWay: { value: new THREE.Vector3(0, 0, -1) }, uYou: { value: new THREE.Vector3() },
      uThreat: { value: 0 }, uFloor: { value: -1e5 }, uFrame: { value: 0 }, uSteps: { value: 56 }, uBolt: { value: this.bolts },
      uSeam: { value: new THREE.Vector3(0, -1e5, 0) }, uAlong: { value: new THREE.Vector3(0, 0, -1) }, uBend: { value: Array.from({ length: 17 }, () => new THREE.Vector2()) },
      uLit: { value: pair() }, uShade: { value: pair() }, uGlow: { value: pair() }, uVein: { value: new THREE.Vector2() }, uLook: { value: new THREE.Vector4() }, uShow: { value: 0 },
    };
    this.was = new THREE.Vector3();   // where on the course it stood last
    this.seam = null;
    this.flash = 0;
    this.on = false;
    this.wait = 1;
    this.viewProj = new THREE.Matrix4();
  }

  #make() {
    this.uniforms.tVolume.value = cloudVolume();
    this.march = new Pass(MARCH, this.uniforms);
    this.resolve = new Pass(RESOLVE, { ...this.shared, tNow: null, tPast: null, uPrevViewProj: new THREE.Matrix4(), uTexel: new THREE.Vector2(), uKeep: 0.82 });
    this.lay = new Pass(LAY, { tStorm: null, tDepth: null, uLow: new THREE.Vector2() }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  }

  // `s` is where on the course the front stands, `yours` where you are at `you`.
  update(dt, track, s, threat, you, yours) {
    const { uAt, uWay, uThreat, uYou } = this.uniforms, over = Math.min(0, s), on = Math.max(0, s), lead = yours - on;
    // From afar it looks at you. Close by, the course leads it, or it would swing about with every move you make.
    track.at(on, _a);
    _way.subVectors(track.at(on + 60, _b), track.at(Math.max(0, on - 60), _c)).setY(0).normalize();
    _b.subVectors(you, _a).setY(0);
    const far = _b.length(), jumped = !this.on || this.was.distanceToSquared(_a) > 150 * 150;
    this.was.copy(_a);
    _way.lerp(_b.multiplyScalar(1 / (far || 1)), smoothstep(70, 190, far)).normalize();
    // Where the course winds round something, a front that stands on it would be beside you or in your way. The shorter the
    // straight way back to it is against the way you have flown, or the more you are heading for it, the more it just comes
    // from behind you.
    _b.subVectors(track.at(yours + 15, _b), track.at(Math.max(0, yours - 45), _c)).setY(0);
    if (_b.lengthSq() < 25) _b.copy(uWay.value);
    const wound = lead < 40 ? 0 : Math.max(smoothstep(0.06, 0.30, 1 - far / lead), smoothstep(0.80, 0.30, _b.normalize().dot(_way)));
    // It turns slowly, unless it has fallen behind in a bend.
    const late = lead < 40 ? 0 : smoothstep(0.80, 0.40, _b.dot(uWay.value));
    _way.lerp(_b, wound).normalize();
    uWay.value.lerp(_way, jumped ? 1 : 1 - Math.exp(-dt * (1.4 + 4 * wound + 8 * late))).normalize();
    _a.lerp(_b.copy(you).addScaledVector(uWay.value, -lead), wound);
    // Nor is it ever much nearer than the bar on the screen says.
    const near = lead * 0.85 - _b.subVectors(you, _a).setY(0).dot(uWay.value);
    if (lead > 40 && near > 0) _a.addScaledVector(uWay.value, -near);
    _a.addScaledVector(uWay.value, over);
    if (!jumped) _a.y += (uAt.value.y - _a.y) * Math.exp(-dt * 0.8);
    uAt.value.copy(_a);
    uThreat.value += (threat - uThreat.value) * (!jumped ? 1 - Math.exp(-dt * 2) : 1);
    uYou.value.copy(you);
    this.on = true;
    for (const b of this.bolts) b.w *= Math.exp(-dt * (5 + b.w));
    if ((this.wait -= dt) < 0) {
      this.wait = 0.25 + Math.random() * (2.1 - 1.4 * threat);
      const b = this.bolts.reduce((x, y) => (x.w < y.w ? x : y));
      b.set((Math.random() - 0.5) * 900, 30 + Math.random() * 330, -30 - Math.random() * 90, 1.3 + Math.random() * 2.2);
      return b;
    }
    return null;
  }

  // Puts the squall at distance `seam`, between the places with these moods. `way` says what kind it is. Null takes it away.
  open(track, seam, from, to, way) {
    if (seam === this.seam) return;
    this.seam = seam;
    const { uSeam, uAlong, uBend, uLit, uShade, uGlow, uLook } = this.uniforms;
    if (seam === null) return void uSeam.value.set(0, -1e5, 0);
    track.at(seam, uSeam.value);
    track.tangent(seam, uAlong.value);
    const right = _b.set(-uAlong.value.z, 0, uAlong.value.x).normalize().clone(), up = new THREE.Vector3().crossVectors(right, uAlong.value);
    // Steps are taken along the way through, not along the course, which may bend.
    const spots = [];
    for (let s = seam - 460; s <= seam + 460; s += 6) { track.at(s, _a).sub(uSeam.value); spots.push([_a.dot(uAlong.value), _a.dot(right), _a.dot(up)]); }
    const half = spots.length >> 1;
    uBend.value.forEach((v, i) => {
      const z = (i - 8) * 32, sign = Math.sign(z);
      let k = half;
      while (k > 0 && k < spots.length - 1 && (spots[k][0] - z) * sign < 0) k += sign;
      const p = spots[k - sign] ?? spots[k], q = spots[k], f = q[0] === p[0] ? 0 : (z - p[0]) / (q[0] - p[0]);
      v.set(p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f);
    });
    [from, to].forEach((mood, i) => {
      uLit.value[i].fromArray(mood.cloudLit);
      uShade.value[i].fromArray(mood.cloudShade);
      uGlow.value[i].set(...mood.horizon).multiplyScalar(0.7).addScaledVector(_a.set(...mood.glow), 0.12 * mood.glowPower);
    });
    const [whirl, ...rest] = LOOKS[way?.kind] ?? LOOKS.whirl;
    uLook.value.set(whirl * (way?.spin ?? 1), ...rest);
  }

  // Shows the squall at `seam`, or lets it go first when that is another one than there is now. `way` is how far you still
  // have to it along the course. Where that winds past the place long before, there is nothing yet, or you would be in it.
  lead(dt, track, seam, way, eye, moods) {
    const { uShow, uSeam } = this.uniforms, wanted = seam !== null && seam === this.seam && (Math.abs(way) < 330 || eye.distanceTo(uSeam.value) > 410);
    uShow.value += (Number(wanted) - uShow.value) * (1 - Math.exp(-dt * 4.5));
    if (seam !== this.seam && uShow.value < 0.02) { uShow.value = 0; seam === null ? this.open(track, null) : this.open(track, seam, ...moods()); }
  }

  // `off` is how far you are past the middle of the squall.
  crackle(dt, off) {
    const { value } = this.uniforms.uVein;
    value.y *= Math.exp(-dt * 7);
    if ((this.flash -= dt) > 0) return;
    this.flash = 0.12 + Math.random() * 0.7;
    value.set(Math.abs(off) < 170 ? off + 20 + Math.random() * 110 : (Math.random() - 0.5) * 300, 0.6 + Math.random());
  }

  // Lays the storm over the finished scene. Costs next to nothing while it is out of sight.
  render(renderer, camera, depth, onto, q) {
    if (!this.on) return;
    if (!this.march) this.#make();
    const w = Math.round(onto.width * q.cloud), h = Math.round(onto.height * q.cloud);
    if (this.now?.width !== w || this.now?.height !== h) {
      for (const t of [this.now, ...(this.history ?? [])]) t?.dispose();
      this.now = target(w, h);
      this.history = [target(w, h), target(w, h)];
      this.resolve.uniforms.uTexel.value.set(1 / w, 1 / h);
      this.lay.uniforms.uLow.value.set(w, h);
    }
    this.resolve.uniforms.uPrevViewProj.value.copy(this.viewProj);
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.shared.uInvViewProj.value.copy(this.viewProj).invert();
    this.shared.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    this.uniforms.tDepth.value = this.lay.uniforms.tDepth.value = depth;
    this.uniforms.uFrame.value = (this.uniforms.uFrame.value + 1) % 64;
    this.uniforms.uSteps.value = q.steps;
    this.march.render(renderer, this.now);
    const [past, next] = this.history;
    this.resolve.uniforms.tNow.value = this.now.texture;
    this.resolve.uniforms.tPast.value = past.texture;
    this.resolve.render(renderer, next);
    this.history.reverse();
    this.lay.uniforms.tStorm.value = next.texture;
    this.lay.render(renderer, onto);
  }

  dispose() {
    this.on = false;
    for (const t of [this.now, ...(this.history ?? [])]) t?.dispose();
    for (const pass of [this.march, this.resolve, this.lay]) pass?.material.dispose();
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _way = new THREE.Vector3();
