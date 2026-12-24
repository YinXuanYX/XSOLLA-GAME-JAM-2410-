import * as THREE from 'three';
import { smoothstep } from '../core/noise.js';
import { REACHES, TRAILS, cleanLook } from '../net/looks.js';
import { SEATS } from '../net/protocol.js';
import { ATMOS } from '../render/atmosphere.js';
import { detailTexture } from '../render/textures.js';
import { CYCLES, inkAt, stopsOf } from './inks.js';
import { ACCENT } from './paint.js';

const GAP = 1 / 40;           // seconds between two points
const POINTS = Math.ceil(Math.max(...REACHES.map((r) => r.seconds)) / GAP) + 4;
const STRIDE = POINTS + 2;    // the first and the last point are there twice, so that every piece can see its neighbours
const WIDTH = 8;              // numbers for each point
const INK = 64;               // steps of colour from the boots to the far end
const LEAP = 8;               // metres in one frame, beyond what the speed explains, that can only be a respawn
const PLAIN = 130;            // metres from which on the trail of a rival is only a line
const KIND = Object.fromEntries(TRAILS.map(({ id }, i) => [id, i]));

// What the air does to it: the share of the racer's speed that it takes along, and for about how many seconds. Things that
// float have to keep up for a moment, or they would be past the camera before anybody has seen them.
const SWEPT = {
  streaks: [0.4, 0.22], silk: [0.45, 0.25], comet: [0.36, 0.2], blaze: [0.5, 0.3], volt: [0.36, 0.2], aurora: [0.45, 0.25],
  stardust: [0.72, 0.4], petals: [0.78, 0.45], bubbles: [0.78, 0.45], none: [0, 1],
};
// Small things that fly along, for each point.
const CARDS = { streaks: 1, silk: 0, comet: 2, blaze: 4, volt: 2, aurora: 1, stardust: 5, petals: 3, bubbles: 3, none: 0 };

/** How strong a trail is. Flow feeds it, and a burst makes it flare. */
export const strength = (speed, flow = 0, burst = 0) => smoothstep(9, 36, speed) * (0.72 + 0.28 * flow + 0.8 * burst);

const DEFINES = `
  #define CARD 16
  ${TRAILS.map(({ id }, i) => `#define ${id.toUpperCase()} ${i}`).join('\n  ')}`;

const VERTEX = /* glsl */ `
  ${DEFINES}
  attribute vec4 aBefore, aFrom, aTo, aAfter;  // where, and when it was left there
  attribute vec4 aSideA, aSideB;               // the way to the right, and how strong it was
  uniform vec4 uTrail[SEATS];                  // kind, clock, seconds it lasts, which way is up
  uniform vec4 uWho[SEATS];                    // the racer's colour, and 1 for everybody but you
  uniform float uCycle[SEATS];
  uniform vec3 uSunDir;
  uniform sampler2D tInk;
  varying vec4 vAt;             // a strip: how old from 0 to 1, across from -1 to 1, when it was left, its side. A card: the place on it and two numbers of its own
  varying vec4 vMore;           // how much of it there is, its strength, a number that each kind uses in its own way, how coarse the grain is
  varying vec3 vInkA, vInkB;    // the colours at both edges
  flat varying int vKind, vWho;
  const int CARDS[${TRAILS.length}] = int[${TRAILS.length}](${TRAILS.map(({ id }) => CARDS[id]).join(', ')});

  vec4 dice(float n) {
    vec4 q = fract(n * vec4(0.1031, 0.1030, 0.0973, 0.1099));
    q += dot(q, q.wzxy + 33.33);
    return fract((q.xxyz + q.yzzw) * q.zywx);
  }
  // Straight from one random point to the next, as lightning goes.
  vec2 zigzag(float x, float n) {
    float i = floor(x);
    return mix(dice(i + n).xy, dice(i + n + 1.0).xy, x - i) * 2.0 - 1.0;
  }
  vec3 ink(int who, float side, float u, float born) {
    float q = uCycle[who] > 0.0 ? fract(born * uCycle[who]) : clamp(u, 0.0, 1.0);
    return textureLod(tInk, vec2((0.5 + q * float(INK - 1)) / float(INK), (float(who * 2) + (side > 0.0 ? 1.5 : 0.5)) / float(SEATS * 2)), 0.0).rgb;
  }

  void main() {
    int who = gl_InstanceID / STRIDE, piece = gl_InstanceID - who * STRIDE, kind = int(uTrail[who].x + 0.5), card = int(position.z + 0.5) - 2;
    float now = uTrail[who].y, life = uTrail[who].z, other = uWho[who].w, h = aFrom.w - aTo.w;
    vec3 lift = vec3(0.0, uTrail[who].w, 0.0);
    vAt = vMore = vec4(0.0);
    vInkA = vInkB = vec3(0.0);
    vKind = kind;
    vWho = who;
    gl_Position = vec4(0.0, 0.0, 9.0, 1.0);
    // Whether something is drawn is always up to the whole piece, strip or card, never to one of its corners.
    if (kind == NONE || piece > STRIDE - 4 || h < 1e-4 || now - aFrom.w >= life || distance(aFrom.xyz, aTo.xyz) < 1e-3) return;
    if (other > 0.5 && distance(cameraPosition, aTo.xyz) > float(PLAIN)) kind = vKind = STREAKS;

    // A smooth curve through the points, by the time between them, because the first piece is still growing.
    vec4 luck = card < 0 ? vec4(0.0) : dice(mod(floor(aTo.w * 911.0 + 0.5), 8191.0) + float(card) * 37.0);
    float t = card < 0 ? position.x : luck.x, t2 = t * t, t3 = t2 * t;
    vec3 b = aFrom.xyz, c = aTo.xyz;
    vec3 m0 = (c - aBefore.xyz) * h / max(aBefore.w - aTo.w, h), m1 = (aAfter.xyz - b) * h / max(aFrom.w - aAfter.w, h);
    vec3 p = (2.0 * t3 - 3.0 * t2 + 1.0) * b + (t3 - 2.0 * t2 + t) * m0 + (3.0 * t2 - 2.0 * t3) * c + (t3 - t2) * m1;
    vec3 back = 6.0 * (t2 - t) * (b - c) + (3.0 * t2 - 4.0 * t + 1.0) * m0 + (3.0 * t2 - 2.0 * t) * m1;
    back = dot(back, back) > 1e-9 ? normalize(back) : normalize(c - b);
    vec3 right = mix(aSideA.xyz, aSideB.xyz, t);
    right = normalize(right - back * dot(right, back) + vec3(1e-4, 0.0, 0.0));
    vec3 up = cross(back, right);
    float born = mix(aFrom.w, aTo.w, t), age = max(now - born, 0.0), power = mix(aSideA.w, aSideB.w, t), grow = smoothstep(0.0, 0.32, age);

    if (card < 0) {
      float v = position.y, k = position.z * 2.0 - 1.0, u = min(age / life, 1.0), wide = 0.0, hold = pow(1.0 - u, 1.4), extra = 1.0, mark = k;
      vec3 shift = vec3(0.0), axis = vec3(0.0);   // without an axis of its own a strip faces the camera
      bool twin = true;
      if (kind == STREAKS) {
        shift = right * k * (0.09 + 0.24 * grow);
        wide = 0.05 + 0.17 * sqrt(u);
      } else if (kind == SILK) {
        float wave = born * 8.0 + k * 1.1, turn = k * 0.45 + 1.1 * sin(wave * 0.9 + now * 1.2) * grow + k * age * 1.4;
        shift = right * k * (0.10 + 0.20 * grow) + (up * sin(wave * 1.9 - now * 3.1) * 0.20 + right * sin(wave * 1.3 - now * 2.3 + 1.7) * 0.15) * smoothstep(0.04, 0.6, age);
        axis = right * cos(turn) + up * sin(turn);
        wide = (0.045 + 0.13 * smoothstep(0.0, 0.14, age)) * (1.0 - u * u * u);
        hold = 1.0 - smoothstep(0.5, 1.0, u);
      } else if (kind == COMET) {
        wide = (k < 0.0 ? 0.44 : 0.17) * smoothstep(-0.05, 0.07, age) * pow(1.0 - u, 0.8) + 0.015;
        twin = false;
      } else if (kind == BLAZE) {
        shift = lift * (0.20 * age + 0.75 * age * age);
        wide = k < 0.0 ? 0.20 + 0.62 * sqrt(u) : 0.13 + 0.28 * sqrt(u);
        hold = 1.0 - smoothstep(0.35, 1.0, u);
        twin = false;
      } else if (kind == VOLT) {
        float beat = floor(now * 14.0 + k * 0.25) + k * 40.0;
        vec2 bend = zigzag(born * 62.0, beat * 7.0) * (0.03 + 0.15 * grow) + zigzag(born * 19.0, beat * 3.0) * 0.30 * grow;
        shift = right * (k * 0.10 + bend.x) + up * bend.y;
        wide = 0.17;
        extra = 0.7 + 0.45 * dice(beat).x;
      } else if (kind == AURORA) {
        float tall = (0.35 + 1.15 * smoothstep(0.0, 0.5, age)) * (k < 0.0 ? 1.0 : 0.7);
        shift = right * (k * 0.13 + (0.30 * sin(born * 5.3 + now * 1.3 + k * 0.8) + 0.13 * sin(born * 12.1 - now * 2.0 + k)) * grow) + lift * (tall * 0.5 - 0.2);
        axis = lift;
        wide = tall * 0.5;
      } else {
        // Stars, petals and bubbles come along a thread, which is easier to see from further off.
        if (k > 0.0) return;
        wide = 0.05 + 0.10 * u;
        extra = mix(0.2, 0.8, other * smoothstep(20.0, 80.0, distance(cameraPosition, p)));
        twin = false;
      }
      p += shift;
      vec3 eye = cameraPosition - p;
      float far = length(eye), near = mix(smoothstep(1.2, 4.2, far), smoothstep(3.0, 12.0, far), other), thin = far * mix(0.0009, 0.0026, other);
      vec3 across = normalize(cross(back, eye) + vec3(0.0, 1e-5, 0.0));
      wide *= (0.4 + 0.6 * near) * (0.72 + 0.34 * power);
      if (kind == SILK) {
        vec3 n = normalize(cross(back, axis) + vec3(0.0, 1e-5, 0.0));
        extra = 0.46 + 0.54 * abs(dot(n, uSunDir));
        mark = pow(max(0.0, 1.0 - abs(dot(n, eye / far))), 2.5);
      }
      // One with an axis of its own still never gets thinner than a line.
      if (kind == SILK || kind == AURORA) p += (axis * wide + across * thin * (dot(axis, across) < 0.0 ? -1.0 : 1.0)) * v;
      else p += across * (wide + thin) * v;
      float known = other * smoothstep(55.0, 170.0, far);
      vInkA = mix(ink(who, twin ? k : -1.0, u, born), uWho[who].rgb, known);
      vInkB = mix(kind == AURORA ? ink(who, k, u + 0.45, born + 0.35) : ink(who, twin ? k : 1.0, u, born), uWho[who].rgb, known);
      vAt = vec4(u, v, born, mark);
      vMore = vec4(near * hold * min(power, 1.0) * smoothstep(0.0, 0.03, age), power, extra, clamp(log2(far * 0.1), 0.0, 5.0));
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      return;
    }

    // Cards are never on the piece that is still growing, or they would be dragged along by it.
    float own = life * mix(0.5, 1.0, luck.y) * (kind == VOLT ? 0.4 : 1.0), u = age / own;
    if (piece == 0 || card >= CARDS[kind] || u >= 1.0) return;
    vec4 more = dice(luck.z * 977.0 + luck.w * 131.0 + 3.0);
    float angle = more.x * 6.2831853, out_ = sqrt(more.y), size = 0.03, turn = 0.0, flat_ = 1.0, extra = 1.0;
    vec3 way = right * cos(angle) + up * sin(angle), needle = vec3(0.0);
    if (kind == STREAKS) {
      p += way * (0.05 + out_ * 0.4 * grow);
      size = 0.012;
      needle = back * 16.0;
      extra = 0.7 * step(0.4, luck.w);
    } else if (kind == COMET) {
      p += way * (0.05 + out_ * 0.9 * age);
      size = mix(0.018, 0.042, more.z * more.z);
      needle = back * 2.4;
      extra = 0.6 + 0.4 * sin(now * 19.0 + luck.w * 40.0);
    } else if (kind == BLAZE) {
      p += way * (0.10 + out_ * (0.10 + 0.55 * age)) + lift * (0.45 * age + 1.2 * age * age) + right * sin(now * 6.0 + luck.z * 40.0) * 0.06;
      size = mix(0.014, 0.036, more.z);
      extra = 0.65 + 0.45 * sin(now * 21.0 + luck.w * 40.0);
    } else if (kind == VOLT) {
      p += way * out_ * (0.08 + 2.4 * age) - lift * 1.5 * age * age;
      size = mix(0.010, 0.022, more.z);
      needle = normalize(way + back * 0.6) * 4.0;
    } else if (kind == AURORA) {
      p += right * (out_ * 0.7 - 0.35) + lift * (0.15 + 1.1 * more.z * grow + 0.3 * age);
      size = mix(0.018, 0.04, more.w);
      extra = 0.4 + 0.3 * sin(now * 4.0 + luck.w * 40.0);
    } else if (kind == STARDUST) {
      p += way * (0.05 + out_ * (0.15 + 0.60 * sqrt(u)));
      size = 0.055 + 0.15 * luck.w * luck.w * luck.w;
      extra = 0.35 + 0.75 * pow(0.5 + 0.5 * sin(now * (5.0 + 7.0 * luck.z) + luck.w * 40.0), 3.0);
    } else if (kind == PETALS) {
      p += way * (0.07 + out_ * (0.16 + 0.70 * u)) - lift * (0.2 * age + 0.8 * age * age) + right * sin(now * 2.6 + luck.z * 9.0) * 0.16 * u;
      size = mix(0.065, 0.11, more.z);
      turn = now * (more.w - 0.5) * 7.0 + luck.w * 6.2831853;
      flat_ = cos(now * (3.0 + 4.0 * more.w) + luck.z * 6.2831853);
      extra = 0.80 + 0.28 * flat_;
      flat_ = abs(flat_) * 0.85 + 0.15;
    } else {
      p += way * (0.08 + out_ * (0.12 + 0.60 * u)) + lift * (0.30 * age + 0.5 * age * age) + right * sin(now * 3.4 + luck.z * 9.0) * 0.06;
      size = (0.035 + 0.11 * luck.w * luck.w) * (1.0 + 0.3 * u);
    }
    vec3 eye = cameraPosition - p, ex, ey;
    float far = length(eye), near = mix(smoothstep(0.7, 2.4, far), smoothstep(2.5, 8.0, far), other);
    size = max(size, far * 0.0012) * smoothstep(0.0, 0.06, age) * smoothstep(1.0, 0.7, u);
    if (dot(needle, needle) > 0.0) {
      ex = normalize(cross(needle, eye) + vec3(0.0, 1e-5, 0.0));
      ey = needle;
    } else {
      vec3 sx = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), sy = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      ex = sx * cos(turn) + sy * sin(turn);
      ey = (sy * cos(turn) - sx * sin(turn)) * flat_;
    }
    p += (ex * position.x + ey * position.y) * size;
    vInkA = vInkB = mix(ink(who, cos(angle), u + (luck.z - 0.5) * 0.4, born), uWho[who].rgb, other * smoothstep(55.0, 170.0, far));
    vKind = kind + CARD;
    vAt = vec4(position.xy, luck.w, more.w);
    vMore = vec4(near * min(power, 1.0), power, extra, 0.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

// `cover` hides what is behind and `light` is added to it, so a trail shows on a bright sky as well as in the dark.
const FRAGMENT = /* glsl */ `
  ${DEFINES}
  uniform sampler2D tDetail, tInk;
  uniform vec3 uClock;
  varying vec4 vAt, vMore;
  varying vec3 vInkA, vInkB;
  flat varying int vKind, vWho;
  #ifdef LIGHT
    // Low has little to spend, so waves stand in for the picture.
    vec4 grain(vec2 at) { return vec4(0.5 + 0.24 * sin(at.x * 31.0 + 2.0 * sin(at.y * 23.0)) + 0.18 * sin(at.y * 47.0 - at.x * 17.0)); }
    vec3 glowing(float q, float v) { return mix(vInkA, vInkB, v * 0.5 + 0.5) * (1.3 - 0.6 * q); }
  #else
    vec4 grain(vec2 at) { return textureLod(tDetail, at, vMore.w); }
    vec3 glowing(float q, float v) {
      float x = (0.5 + clamp(q, 0.0, 1.0) * float(INK - 1)) / float(INK), row = float(vWho * 2);
      return mix(textureLod(tInk, vec2(x, (row + 0.5) / float(SEATS * 2)), 0.0).rgb, textureLod(tInk, vec2(x, (row + 1.5) / float(SEATS * 2)), 0.0).rgb, smoothstep(-0.6, 0.6, v));
    }
  #endif

  void main() {
    float u = vAt.x, v = vAt.y, y = min(abs(v), 1.0), born = vAt.z, power = vMore.y, extra = vMore.z, cover = 0.0;
    vec3 ink = mix(vInkA, vInkB, v * 0.5 + 0.5), light = vec3(0.0);
    if (vKind >= CARD) {
      vec2 q = vAt.xy;
      float r = length(q);
      if (r > 1.0) discard;
      if (vKind == CARD + STARDUST) {
        float star = max(0.0, 1.0 - abs(q.x * q.y) * 30.0) * (1.0 - r) * (1.0 - r), core = exp(-r * r * 26.0);
        cover = min(1.0, star * 0.8 + core) * 0.6;
        light = (ink * (star * 1.2 + pow(1.0 - r, 3.0) * 0.45) + core * 1.1) * extra;
      } else if (vKind == CARD + PETALS) {
        // Round, narrow at the stem and notched at the tip.
        float half_ = 0.74 * sqrt(max(0.0, 1.0 - q.y * q.y)) * (0.80 + 0.20 * q.y), tip = 0.94 - 0.30 * exp(-q.x * q.x * 34.0);
        cover = smoothstep(0.0, 0.08, half_ - abs(q.x)) * smoothstep(0.0, 0.06, tip - q.y);
        ink = mix(ink * 0.82, mix(ink, vec3(1.0), 0.42), smoothstep(-0.9, 0.7, q.y)) * (1.0 - 0.14 * exp(-q.x * q.x * 260.0)) * extra;
        light = ink * 0.12 * cover;
      } else if (vKind == CARD + BUBBLES) {
        float rim = smoothstep(0.62, 0.92, r) * smoothstep(1.0, 0.95, r), glint = exp(-dot(q - vec2(-0.38, 0.42), q - vec2(-0.38, 0.42)) * 40.0) + 0.5 * exp(-dot(q - vec2(0.44, -0.46), q - vec2(0.44, -0.46)) * 60.0);
        ink = mix(ink, 0.55 + 0.45 * cos(6.2831853 * (r * 1.3 + q.y * 0.5 + vAt.z) + vec3(0.0, 2.1, 4.2)), 0.30);
        cover = rim * 0.55 + 0.08;
        light = ink * rim * 0.8 + glint;
      } else {
        float g = (1.0 - r) * (1.0 - r);
        cover = g * 0.4;
        light = (ink * 1.5 + g) * g * extra;
      }
    } else if (vKind == STREAKS) {
      float n = grain(vec2(born * 1.1, v * 0.09 + vAt.w * 0.31 + 0.4)).a, core = smoothstep(0.45, 0.0, y) * exp(-u * 4.5);
      cover = min(1.0, pow(1.0 - y, 1.5) * mix(1.0, smoothstep(0.30, 0.66, n) * 1.35, smoothstep(0.03, 0.3, u)) * 0.72 + core * 0.4);
      light = (ink * 0.9 + 0.3) * core * (0.35 + 0.65 * power);
      ink *= 1.15;
    } else if (vKind == SILK) {
      cover = smoothstep(1.0, 0.94, y) * 0.96;
      light = (ink * 0.5 + 0.22) * vAt.w * 0.7 + ink * 0.22 * power;
      ink *= extra * (0.95 + 0.05 * sin(v * 48.0)) * mix(1.0, 0.74, smoothstep(0.80, 0.88, y));
      light *= cover;
    } else if (vKind == COMET) {
      if (vAt.w < 0.0) {
        cover = pow(1.0 - y, 2.2) * 0.34 * (0.5 + grain(vec2(born * 1.6, v * 0.16 + 0.2)).a);
        light = ink * cover * 0.6;
      } else {
        cover = pow(1.0 - y, 1.3) * 0.85;
        light = (ink * 0.8 + 0.8 * exp(-u * 5.0)) * exp(-y * y * 9.0) * (1.0 - y) * (0.5 + 0.7 * power);
      }
    } else if (vKind == BLAZE) {
      float n = grain(vec2(born * 7.0 - uClock.x * 0.8, v * 0.23 + vAt.w * 0.37)).r, m = grain(vec2(born * 15.0 - uClock.x * 1.9, v * 0.5 + vAt.w * 0.2)).b;
      float heat = (1.0 - v * v) * 1.15 - u * 1.05 + (n - 0.5) * 1.6 + (m - 0.5) * 0.6, a = smoothstep(0.10, 0.42, heat);
      ink = glowing(1.0 - smoothstep(0.1, 1.15, heat), v);
      cover = a * (vAt.w < 0.0 ? 0.62 : 0.85);
      light = ink * a * (0.25 + 1.1 * max(heat, 0.0) * max(heat, 0.0));
    } else if (vKind == VOLT) {
      float core = smoothstep(0.20, 0.04, y), halo = pow(1.0 - y, 2.6);
      cover = core * 0.55 + halo * 0.22;
      light = (ink * halo * 0.9 + (ink * 0.5 + 0.8) * core * 1.5) * extra;
    } else if (vKind == AURORA) {
      float b = v * 0.5 + 0.5, n = grain(vec2(born * 3.0 + vAt.w * 0.3, 0.37 + u * 0.06)).r, ray = smoothstep(0.32, 0.72, n) * 0.7 + smoothstep(0.40, 0.75, grain(vec2(born * 9.0, 0.11 + vAt.w * 0.2)).r) * 0.5;
      float sheet = smoothstep(0.0, 0.06, b) * pow(max(0.0, 1.0 - b / mix(0.55, 1.0, n)), 1.4);
      cover = sheet * (0.28 + 0.45 * ray);
      light = ink * sheet * (0.3 + 1.3 * ray) + 0.3 * ray * smoothstep(0.16, 0.04, b) * smoothstep(0.0, 0.05, b);
    } else {
      cover = (1.0 - y) * (1.0 - y) * extra;
      light = ink * cover * 0.3;
    }
    gl_FragColor = vec4(ink * cover + light, cover) * vMore.x;
  }`;

// One piece of a trail: two strips of `steps` quads and then `cards` small ones. Every pair of points draws a copy of it.
function piece(points, steps, cards) {
  const at = [], index = [], g = new THREE.InstancedBufferGeometry();
  for (let strip = 0; strip < 2; strip++) for (let i = 0; i <= steps; i++) {
    const n = at.length / 3;
    at.push(i / steps, -1, strip, i / steps, 1, strip);
    if (i < steps) index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  }
  for (let card = 2; card < cards + 2; card++) {
    const n = at.length / 3;
    at.push(-1, -1, card, 1, -1, card, 1, 1, card, -1, 1, card);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  ['aBefore', 'aFrom', 'aTo', 'aAfter'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(points, 4, i * WIDTH)));
  ['aSideA', 'aSideB'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(points, 4, (i + 1) * WIDTH + 4)));
  g.instanceCount = 0;
  return g;
}

/** What one racer has left behind. `out` is its stretch of the points that all trails share. */
class Track {
  look = cleanLook();
  other = false;                     // somebody else's, which must not get in your way
  origin = new THREE.Vector3();      // taken off every point. The dressing room lets the air stream past with it

  constructor(out, paint) {
    Object.assign(this, { out, paint });
    this.at = new Float32Array(POINTS * 3);
    this.speed = new Float32Array(POINTS * 3);
    this.side = new Float32Array(POINTS * 3);
    this.born = new Float32Array(POINTS);
    this.power = new Float32Array(POINTS);
    this.team = new THREE.Color();
    this.cut();
  }

  // Lets go of all that is there, for a respawn or a new race.
  cut() {
    this.head = this.filled = this.carry = this.now = 0;
    this.live = false;
  }

  /** look: from cleanLook. left, right: the colours worn on each side. team: the racer's colour when it is somebody else. */
  dress(look, left, right, team = left) {
    this.look = look;
    this.team.set(team);
    this.paint([left, right].map((hex) => stopsOf(look.tint, hex)));
  }

  // Rivals always leave something, because others can fly in it. It is what everybody starts with.
  get kind() { return this.look.trail === 'none' && this.other ? TRAILS[0].id : this.look.trail; }
  get life() { return REACHES.find((r) => r.id === this.look.reach).seconds; }
  // Whether anything of it is still in the air.
  get shown() { return this.kind !== 'none' && this.filled > 1 && this.now - this.born[this.head] < this.life; }

  /** Once a frame. `at` is where the boots are, or null when there is nobody to see: then the rest hangs on and fades. */
  feed(dt, at, side, velocity, power = 1, up = 1) {
    this.now += dt;
    if (!at) { this.live = false; return; }
    const h = this.head * 3, leap = LEAP + 3 * dt * velocity.length();
    if (!this.live || Math.hypot(at.x - this.at[h], at.y - this.at[h + 1], at.z - this.at[h + 2]) > leap) this.#begin();
    this.up = up;
    this.#put(at, side, velocity, power);
    if ((this.carry += dt) < GAP) return;
    // The youngest point goes along with the boots. This one stays where it is, and the next one takes over.
    this.carry %= GAP;
    this.#step();
    this.#put(at, side, velocity, power);
  }

  #begin() {
    this.cut();
    this.live = true;
    this.#step();
  }

  #step() {
    this.head = (this.head + 1) % POINTS;
    this.filled = Math.min(POINTS, this.filled + 1);
  }

  #put(at, side, velocity, power) {
    const i = this.head, j = i * 3;
    at.toArray(this.at, j);
    side.toArray(this.side, j);
    velocity.toArray(this.speed, j);
    this.born[i] = this.now;
    this.power[i] = power;
  }

  // Lays the points out for the graphics card, youngest first, where the air has taken them by now.
  write() {
    const { out, at, speed, side, born, power, origin } = this, [share, fade] = SWEPT[this.kind];
    for (let k = 0; k < STRIDE; k++) {
      const i = (this.head + POINTS - Math.min(Math.max(k - 1, 0), this.filled - 1)) % POINTS, j = i * 3, o = k * WIDTH;
      const swept = share * fade * (1 - Math.exp((born[i] - this.now) / fade));
      out[o] = at[j] + speed[j] * swept - origin.x;
      out[o + 1] = at[j + 1] + speed[j + 1] * swept - origin.y;
      out[o + 2] = at[j + 2] + speed[j + 2] * swept - origin.z;
      out[o + 3] = born[i];
      out[o + 4] = side[j];
      out[o + 5] = side[j + 1];
      out[o + 6] = side[j + 2];
      out[o + 7] = power[i];
    }
  }
}

/**
 * The trails of everybody, in a single draw. The first track is yours, the others belong to rivals. Each piece between two
 * points is a copy of one small mesh, and the graphics card bends it into what the racer has picked. See docs/TRAILS.md.
 */
export class Trails {
  constructor() {
    const all = new Float32Array((SEATS * STRIDE + 3) * WIDTH), vectors = () => Array.from({ length: SEATS }, () => new THREE.Vector4());
    this.points = new THREE.InstancedInterleavedBuffer(all, WIDTH).setUsage(THREE.DynamicDrawUsage);
    this.ink = new THREE.DataTexture(new Uint8Array(INK * SEATS * 2 * 4).fill(255), INK, SEATS * 2);
    Object.assign(this.ink, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
    this.tracks = Array.from({ length: SEATS }, (_, i) => new Track(all.subarray(i * STRIDE * WIDTH, (i + 1) * STRIDE * WIDTH), (sides) => this.#paint(i, sides)));
    this.shapes = new Map();
    this.material = new THREE.ShaderMaterial({
      defines: { SEATS, STRIDE, INK, PLAIN },
      uniforms: { ...ATMOS, tDetail: { value: null }, tInk: { value: this.ink }, uTrail: { value: vectors() }, uWho: { value: vectors() }, uCycle: { value: new Float32Array(SEATS) } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.#shape(4, 5), this.material);
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = 6;
    for (const track of this.tracks) track.dress(track.look, ACCENT.L, ACCENT.R);
  }

  get own() { return this.tracks[0]; }

  setQuality(q) {
    this.mesh.geometry = q.light ? this.#shape(q.flat ? 1 : 2, q.flat ? 1 : 2) : this.#shape(4, q.particles < 1 ? 3 : 5);
    if (!q.light) this.material.uniforms.tDetail.value ??= detailTexture();
    if (Boolean(this.material.defines.LIGHT) === Boolean(q.light)) return;
    if (q.light) this.material.defines.LIGHT = 1; else delete this.material.defines.LIGHT;
    this.material.needsUpdate = true;
  }

  cut() { for (const track of this.tracks) track.cut(); }

  // Once a frame, after everybody has moved.
  update() {
    const { uTrail, uWho, uCycle } = this.material.uniforms, { geometry } = this.mesh;
    let last = 0;
    this.tracks.forEach((track, i) => {
      const { look, now, life, up = 1, team, other, shown } = track;
      uTrail.value[i].set(KIND[shown ? track.kind : 'none'], now, life, up < 0 ? -1 : 1);
      if (!shown) return;
      uWho.value[i].set(team.r, team.g, team.b, Number(other));
      uCycle.value[i] = CYCLES[look.tint] ?? 0;
      track.write();
      last = i + 1;
    });
    geometry.instanceCount = last * STRIDE;
    this.mesh.visible = last > 0;
    if (last) this.points.needsUpdate = true;
  }

  #shape(steps, cards) {
    const key = `${steps} ${cards}`;
    if (!this.shapes.has(key)) this.shapes.set(key, piece(this.points, steps, cards));
    return this.shapes.get(key);
  }

  #paint(track, sides) {
    const { data } = this.ink.image;
    sides.forEach((stops, side) => { for (let i = 0; i < INK; i++) data.set([...inkAt(stops, i / (INK - 1)), 255], ((track * 2 + side) * INK + i) * 4); });
    this.ink.needsUpdate = true;
  }
}
