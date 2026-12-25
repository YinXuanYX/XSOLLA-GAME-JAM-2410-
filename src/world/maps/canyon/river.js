import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { clamp, lerp, smoothstep } from '../../../core/noise.js';
import { AIR } from '../lagoon/paint.js';
import { SKY_LOOKUP } from '../lagoon/sky.js';
import { smallTile, tiles } from '../lagoon/tiles.js';
import { sunAt } from './daylight.js';
import { RIVER, land } from './land.js';
import { DAM_AT, FINISH_AT, gorge, track } from './route.js';
import { made } from '../../../core/made.js';

// Where a front is seen, in race metres. It runs `lead` metres before the part that carries you, so whoever rides the
// flood has its crest in view. The first one spreads through the basin from the moment the dam goes.
export function frontOf({ from, at, speed, lead = 0, fill }, time) {
  const run = from + lead + (time - at) * speed, since = time - at + fill;
  if (fill && time < at) return since < 0 ? -1e6 : lerp(1560, from + lead, (since / fill) ** 4);
  return run < 1560 ? -1e6 : run;
}

// The river is a ribbon laid along the gorge. Every point knows how far down the race it is, so the flood can come
// through it: the ribbon rises behind the front and stays up.

// Metres along the race for a place along the gorge. Under the dam, where racers turn round, it runs on ahead of them.
const FROM = DAM_AT + 236, START = track.project({ x: gorge.at(FROM).x + 60, y: 40, z: gorge.at(FROM).z }, 1780, 80, 120);
const raceOf = (() => { let hint = START; return (a) => (a < FROM ? lerp(1570, START, (a - DAM_AT) / (FROM - DAM_AT)) : a > FINISH_AT ? track.length + a - FINISH_AT : (hint = track.project(gorge.at(a, _p).setY(29), hint, 10, 60))); })();
const _p = new THREE.Vector3();
let table = null;
// The other way round: where on the gorge the race is `s` metres old.
export function gorgeOf(s) {
  if (!table) { table = []; for (let a = DAM_AT; a < gorge.length; a += 4) table.push(raceOf(a)); }
  let lo = 0, hi = table.length - 1;
  while (lo < hi - 1) { const m = (lo + hi) >> 1; if (table[m] <= s) lo = m; else hi = m; }
  return DAM_AT + 4 * (lo + clamp((s - table[lo]) / Math.max(0.01, table[hi] - table[lo]), 0, 1));
}

const reachOf = (a) => RIVER.wall(a) + (a > FINISH_AT + 90 ? 40 : 14);
function ribbon(step, across) {
  gorgeOf(0);
  const along = [];
  for (let a = DAM_AT - 14; a < gorge.length - 4; a += a < FINISH_AT + 60 ? step : step * 4) along.push(a);
  const n = along.length * (across + 1), pos = new Float32Array(n * 3), flow = new Float32Array(n * 4), index = [], q = new THREE.Vector3(), r = new THREE.Vector3(), t = new THREE.Vector3(), way = new Float32Array(n * 2);
  along.forEach((a, i) => {
    gorge.at(a, q); gorge.right(a, r); gorge.tangent(a, t);
    const s = a < DAM_AT ? 1560 : lerp(table[Math.min(table.length - 1, Math.floor((a - DAM_AT) / 4))], table[Math.min(table.length - 1, Math.floor((a - DAM_AT) / 4) + 1)], ((a - DAM_AT) / 4) % 1), wide = reachOf(a);
    for (let j = 0; j <= across; j++) {
      const k = i * (across + 1) + j, u = (j / across) * 2 - 1, d = Math.sign(u) * Math.abs(u) ** 0.9 * wide;
      pos.set([q.x + r.x * d, 0, q.z + r.z * d], k * 3); flow.set([s, d, a / gorge.length, u * 0.5 + 0.5], k * 4); way.set([t.x, t.z], k * 2);
      if (i && j) index.push(k - across - 2, k - across - 1, k - 1, k - across - 1, k, k - 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.BufferAttribute(flow, 4)); g.setAttribute('aWay', new THREE.BufferAttribute(way, 2));
  g.setIndex(index);
  return g;
}

// What the water needs to know about the land, along the gorge and across it. R sun, G open sky, B depth of the bed, A rapids.
const riverChart = () => made('river chart', () => {
  const W = 768, H = 24, data = new Uint8Array(W * H * 4), p = new THREE.Vector3(), r = new THREE.Vector3(), { pos, sky, wide, J, along } = land('gorge');
  let column = 0;
  for (let i = 0; i < W; i++) {
    const a = ((i + 0.5) / W) * gorge.length, reach = reachOf(a), river = RIVER.width(a);
    gorge.at(a, p); gorge.right(a, r);
    while (column < along.length - 2 && along[column + 1] < a) column++;
    const swift = clamp(1.25 - river / 34 + 0.55 * Math.sin(a * 0.021) + 0.3 * Math.sin(a * 0.053 + 2), 0, 1) * smoothstep(DAM_AT + 180, DAM_AT + 330, a) * smoothstep(FINISH_AT + 40, FINISH_AT - 120, a);
    for (let j = 0; j < H; j++) {
      const u = ((j + 0.5) / H) * 2 - 1, d = Math.sign(u) * Math.abs(u) ** 0.9 * reach, x = p.x + r.x * d, z = p.z + r.z * d;
      // Height of the bed here, from the nearest row of the sheet.
      let best = 1e9, row = 0;
      for (let q = J - 14; q <= J + 14; q++) { const k = (column * wide + q) * 3, e = (pos[k] - x) ** 2 + (pos[k + 2] - z) ** 2; if (e < best) { best = e; row = column * wide + q; } }
      data.set([sunAt(x, 1, z) * 255, clamp(sky[column * wide + J] * 1.2, 0, 1) * 255, clamp(-pos[row * 3 + 1] / 8, 0, 1) * 255, swift * 255], (j * W + i) * 4);
    }
  }
  const chart = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  chart.minFilter = chart.magFilter = THREE.LinearFilter;
  chart.needsUpdate = true;
  return chart;
});

// Height of the water, and how fresh the flood is. x height, y mud, z white water.
const FLOOD_GLSL = /* glsl */ `
uniform vec4 uFronts; uniform float uDepth;
float wob(float r, float t) { return 4.5 * sin(r * 0.085 + t * 1.7) + 2.6 * sin(r * 0.21 - t * 2.3) + 0.8 * sin(r * 0.43 + t * 3.7); }
// Boils and haystacks: lumps that ride down with the current.
float roll(float s, float r, float t) { float q = s - t * 26.0; return sin(q * 0.19 + 2.2 * sin(r * 0.071)) * sin(r * 0.16 + q * 0.043) + 0.36 * sin(q * 0.41 + r * 0.23) * sin(r * 0.37 - q * 0.17) + 0.14 * sin(q * 0.83 - r * 0.61); }
vec3 floodAt(float s, float r, float t) {
  vec3 o = vec3(0.0); float lumps = roll(s, r, t);
  for (int i = 0; i < 4; i++) {
    float d = uFronts[i] - s + wob(r, t + float(i) * 9.0);
    if (d < -14.0) continue;
    float face = smoothstep(-9.0, 3.5, d), body = exp(-max(d - 3.5, 0.0) / 44.0), stir = exp(-max(d, 0.0) / 210.0);
    o.x = max(o.x, face * (uDepth + body * (10.0 + 1.25 * lumps) + (0.55 + 1.35 * stir) * lumps));
    o.y = max(o.y, smoothstep(-6.0, 5.0, d));
    o.z = max(o.z, face * (exp(-max(d - 6.0, 0.0) / 30.0) + 0.52 * exp(-max(d, 0.0) / 240.0)));
  }
  return o;
}`;

const VERT = /* glsl */ `
attribute vec4 aFlow; attribute vec2 aWay; varying vec3 vW, vFlood; varying vec4 vFlow; varying vec2 vWay; varying vec3 vUp;
uniform vec3 uClock;
${FLOOD_GLSL}
void main() {
  vFlow = aFlow; vWay = aWay; vFlood = floodAt(aFlow.x, aFlow.y, uClock.x);
  vec3 along = floodAt(aFlow.x + 1.5, aFlow.y, uClock.x), beside = floodAt(aFlow.x, aFlow.y + 1.5, uClock.x);
  vec2 slope = vec2(along.x - vFlood.x, beside.x - vFlood.x) / 1.5, side = vec2(-aWay.y, aWay.x);
  vUp = normalize(vec3(-(aWay * slope.x + side * slope.y).x, 1.0, -(aWay * slope.x + side * slope.y).y));
  vec4 w = modelMatrix * vec4(position, 1.0); w.y += vFlood.x; vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
varying vec3 vW, vFlood, vUp; varying vec4 vFlow; varying vec2 vWay;
uniform sampler2D tWaves, tLight, tChart, tDetail, tScene, tLinear, tShadow; uniform vec2 uScreen; uniform mat4 uViewProj, uRayMat, uShadowMat; uniform float uMarch, uShadowOn;
${SKY_GLSL}
${SKY_LOOKUP}
// three keeps the biggest part of a depth in the last channel.
float unpackDepth(vec4 v) { return dot(v, vec4(0.0000000593718141, 0.0000151991844, 0.00389099121, 0.99609375)); }
vec3 rayAt(vec2 uv) { return normalize((uRayMat * vec4(uv * 2.0 - 1.0, 1.0, 1.0)).xyz); }
float sunOn(vec3 p, float baked) {
  if (uShadowOn < 0.5) return baked;
  vec4 q = uShadowMat * vec4(p, 1.0); vec2 e = abs(q.xy - 0.5); float inside = smoothstep(0.5, 0.42, max(e.x, e.y)) * step(q.z, 1.0);
  if (inside <= 0.0) return baked;
  float s = 0.0;
  for (int i = 0; i < 4; i++) { vec2 o = (vec2(i & 1, i >> 1) - 0.5) * 0.0011; s += step(q.z - 0.0012, unpackDepth(textureLod(tShadow, q.xy + o, 0.0))); }
  return mix(baked, s * 0.25, inside);
}
// Mean slope in xy, how much slope was averaged away in z. Two copies drift in turn, so the current never smears.
vec3 layer(vec2 p, float scale, float amp, float speed) {
  float t = uClock.x * 0.35, a = fract(t), b = fract(t + 0.5); vec2 go = vec2(0.0, -speed / 0.35 * scale);
  vec4 s = mix(texture2D(tWaves, p * scale + go * a), texture2D(tWaves, p * scale + go * b + 0.37), abs(a * 2.0 - 1.0));
  vec2 m = (s.xy - 0.5) * 6.0; return vec3(m * amp, max(0.0, dot(s.zw * 9.0 - m * m, vec2(0.5))) * amp * amp);
}
float foamAt(vec2 p, float speed) {
  float t = uClock.x * 0.5, a = fract(t), b = fract(t + 0.5); vec2 go = vec2(0.0, -speed / 0.5);
  vec2 q = p * vec2(0.075, 0.042), r = p * vec2(0.23, 0.12);
  float x = texture2D(tLight, q + go * a * 0.042).b * 0.6 + texture2D(tDetail, r + go * a * 0.12).r * 0.55, y = texture2D(tLight, q + go * b * 0.042 + 0.5).b * 0.6 + texture2D(tDetail, r + go * b * 0.12 + 0.3).r * 0.55;
  return mix(x, y, abs(a * 2.0 - 1.0));
}
void main() {
  vec2 uv = gl_FragCoord.xy / uScreen; vec3 ray = vW - cameraPosition; float dist = length(ray); vec3 dir = ray / dist, V = -dir;
  vec4 land = texture2D(tChart, vFlow.zw); float mud = vFlood.y, white = vFlood.z, swift = max(land.a, mud * 0.8), lake = smoothstep(${(track.length + 60).toFixed(1)}, ${(track.length + 260).toFixed(1)}, vFlow.x);
  vec2 p = mix(vFlow.yx, vW.xz, lake); float run = mix(mix(3.0, 9.0, swift), 0.6, lake) + mud * 9.0;
  const mat2 TURN = mat2(0.86, 0.5, -0.5, 0.86); // Bent by sines and not by a texture: the steps of a texture show up in the glitter as combed lines.
  vec2 bent = p + 6.0 * vec2(sin(p.y * 0.031 + 2.1 * sin(p.x * 0.047)), sin(p.x * 0.053 + 1.7 * sin(p.y * 0.023)));
  vec3 calm = layer(bent, 0.021, 0.050, run * 0.7) + layer(bent * TURN, 0.067, 0.055, run) + layer(p, 0.21, 0.040, run) * (1.0 - smoothstep(35.0, 130.0, dist)), wild = layer(bent, 0.0068, 0.19, run * 0.9) + layer(bent.yx, 0.0105, 0.13, run * 0.4) + layer(bent * TURN, 0.029, 0.060, run) * (1.0 - smoothstep(90.0, 260.0, dist)) + layer(p, 0.11, 0.022, run) * (1.0 - smoothstep(30.0, 110.0, dist));
  vec3 w = mix(calm, wild, mud);
  float chop = mix(mix(0.42, 1.5, swift) * mix(1.0, 0.8, lake), 1.0, mud);
  w.xy *= chop; w.z = w.z * chop * chop + 0.0004 + dist * 0.0000014;
  vec2 across = vec2(-vWay.y, vWay.x), tilt = mix(across * w.x + vWay * w.y, w.xy, lake);
  vec3 N = normalize(vUp + vec3(-tilt.x, 0.0, -tilt.y));
  float sig = sqrt(w.z), c = clamp(dot(N, V), 0.001, 1.0), fresnel = 0.02 + 0.98 * pow(1.0 - c, 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5));
  float here = texture2D(tLinear, uv).r, through = max(here - dist, 0.0);
  vec2 push = (viewMatrix * vec4(N.x, 0.0, N.z, 0.0)).xy * min(1.0, through * 0.2) * clamp(6.0 / dist, 0.010, 0.10), ruv = clamp(uv + push, 0.001, 0.999);
  float there = texture2D(tLinear, ruv).r; if (there < dist) { ruv = uv; there = here; }
  // Toward the open lake the bed drops out of sight. The sheet that stands for the lake begins at 250, just below this one.
  float path = max(there - dist, 0.0) + 45.0 * smoothstep(150.0, 245.0, vW.z), depth = path * max(-rayAt(ruv).y, 0.02);
  float lit = sunOn(vW, land.r), sky = land.g;
  // Snowmelt green over sand the colour of the walls.
  float steep = min(path, depth * 2.4 + 0.8);
  vec3 keep = exp(-vec3(0.42, 0.105, 0.150) * (steep + depth * 0.8));
  vec3 scatter = mix(vec3(0.045, 0.255, 0.205), vec3(0.008, 0.112, 0.118), 1.0 - exp(-depth * 0.22)) * (uHorizon * 0.30 * sky + uSunCol * 0.105 * mix(0.10, 1.0, lit));
  vec3 below = texture2D(tScene, ruv).rgb * keep + scatter * (1.0 - exp(-steep * 0.30));
  // The flood carries the canyon with it.
  vec4 roil = texture2D(tDetail, vec2(bent.x * 0.010, bent.y * 0.0038 - uClock.x * 0.060));
  vec3 silt = mix(vec3(0.200, 0.080, 0.038), vec3(0.340, 0.165, 0.085), smoothstep(0.30, 0.72, roil.r)) * (uHorizon * 0.42 * mix(0.4, 1.0, sky) + uSunCol * 0.30 * lit * max(dot(N, uSunDir), 0.12));
  below = mix(below, silt, mud);
  vec3 R = reflect(dir, normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.55))); R.y = max(R.y, 0.02); R = normalize(R);
  // In a gorge most of what the water mirrors is rock.
  vec3 mirror = mix(vec3(0.30, 0.125, 0.060) * (uHorizon * 0.5 + uSunCol * 0.07), skyBase(R), smoothstep(0.10, 0.62, R.y + sky * 0.35 + lake));
  if (uMarch > 0.5 && fresnel > 0.026) {
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), s = (0.6 + dist * 0.012) * (0.75 + 0.5 * jitter), grow = uMarch > 12.0 ? 1.34 : 1.62, last = 0.0;
    for (int i = 0; i < 20; i++) {
      if (float(i) >= uMarch) break;
      vec3 q = vW + R * s; vec4 h = uViewProj * vec4(q, 1.0); vec2 e = h.xy / h.w * 0.5 + 0.5;
      if (h.w <= 0.0 || e.x < 0.0 || e.x > 1.0 || e.y > 1.0) break;
      float far = distance(cameraPosition, q), seen = textureLod(tLinear, e, 0.0).r;
      if (far > seen && far - seen < s * 0.55 + 3.0) {
        float lo = last, hi = s;
        for (int k = 0; k < 4; k++) { float m = (lo + hi) * 0.5; q = vW + R * m; h = uViewProj * vec4(q, 1.0); e = h.xy / h.w * 0.5 + 0.5; if (distance(cameraPosition, q) > textureLod(tLinear, e, 0.0).r) hi = m; else lo = m; }
        vec2 edge = smoothstep(vec2(0.0), vec2(0.07), e) * smoothstep(vec2(1.0), vec2(0.93), e);
        mirror = mix(mirror, textureLod(tScene, e, 0.0).rgb, edge.x * edge.y);
        break;
      }
      last = s; s *= grow;
    }
  }
  vec3 col = mix(below, mirror, fresnel * mix(1.0, 0.75, mud));
  vec3 H = normalize(V + uSunDir); vec2 off = -H.xz / H.y + N.xz / N.y; float spread = w.z * 1.5 + 0.0012, shine = exp(-dot(off, off) / (2.0 * spread)) / (6.2831853 * spread * pow(H.y, 4.0));
  col += uSunCol * min(shine * (0.02 + 0.98 * pow(1.0 - clamp(dot(V, H), 0.0, 1.0), 5.0)) * 0.25 / max(c, 0.12), 9.0) * lit * mix(mix(1.0, 0.55, lake), 0.35, mud);
  // White water: streaks in the rapids, a lip along the banks, and the whole face of the flood.
  float lace = foamAt(p, run), edge = smoothstep(0.9, 0.05, depth) * step(here, 9.0e4) * (1.0 - lake * 0.6);
  float foam = smoothstep(0.66 - swift * 0.17, 0.92 - swift * 0.14, lace) * land.a * (1.0 - mud) * 0.95 + edge * (0.25 + lace * 0.6) * mix(0.6, 1.0, swift);
  // Behind the front the froth is drawn out into long streaks and lines between the boils.
  float run2 = uClock.x * 24.0, long1 = texture2D(tDetail, vec2(bent.x * 0.021, (bent.y - run2) * 0.0066)).r, long2 = texture2D(tLight, vec2(bent.x * 0.030 + long1 * 0.3, (bent.y - run2) * 0.016 + long1 * 0.2)).b, torn = long1 * 0.70 + long2 * 0.40 + (lace - 0.5) * 0.30;
  foam = max(foam, smoothstep(0.86 - white * 0.72, 1.12 - white * 0.62, torn + white * 0.12) * mud);
  lace = mix(lace, 0.35 + 0.75 * torn, mud);
  foam *= smoothstep(1100.0, 260.0, dist);
  vec3 froth = mix(vec3(0.80, 0.84, 0.84), mix(vec3(0.86, 0.72, 0.58), vec3(0.96, 0.91, 0.84), white), mud) * (uSunCol * 0.17 * mix(0.14, 1.0, lit) * (0.55 + 0.6 * mix(max(dot(N, uSunDir), 0.0), 0.55, white * mud * 0.65)) + uMid * 0.55 * mix(0.35, 1.0, sky)) * mix(mix(0.72, 1.12, lace), mix(0.62, 1.45, smoothstep(0.2, 0.9, lace)), mud);
  // Fresh froth is a heap of clots with brown water between them.
  vec2 clot = vec2(bent.x, bent.y - uClock.x * 26.0); float heap = texture2D(tDetail, clot * vec2(0.050, 0.026)).r * 0.52 + texture2D(tDetail, clot * vec2(0.150, 0.085) + long1 * 0.2).r * 0.34 + texture2D(tDetail, clot * 0.42).r * 0.20 * (1.0 - smoothstep(60.0, 200.0, dist)) + 0.10 * smoothstep(60.0, 200.0, dist);
  float fresh = white * mud; froth *= mix(1.0, 0.70 + 0.75 * smoothstep(0.34, 0.74, heap), fresh); foam *= mix(1.0, 0.70 + 0.30 * smoothstep(0.36, 0.56, heap), fresh);
  col = mix(col, froth, clamp(foam, 0.0, 0.95));
  // Far out it gives way to the open lake.
  float shore = abs(vFlow.w * 2.0 - 1.0);
  gl_FragColor = vec4(applyAir(col, cameraPosition, ray), 1.0 - smoothstep(0.86, 0.985, max(vFlow.z, shore * step(0.79, vFlow.z))));
}`;

const LOW_VERT = VERT.replace('void main() {', `varying vec4 vAir; ${AIR.replace(', uClock;', ';')}\nvoid main() {`).replace(/}$/, 'vAir = air(vW);\n}');
const LOW_FRAG = /* glsl */ `
varying vec3 vW, vFlood, vUp; varying vec4 vFlow, vAir; varying vec2 vWay;
uniform sampler2D tTile, tChart; uniform vec3 uClock, uSunDir, uSunCol, uHorizon, uMid;
void main() {
  vec4 land = texture2D(tChart, vFlow.zw); float mud = vFlood.y, white = vFlood.z, t = uClock.x;
  vec4 a = texture2D(tTile, vec2(vFlow.y * 0.034, vFlow.x * 0.024 - t * mix(0.10, 0.34, mud))); float torn = a.b;
  // The flood draws its froth out into streaks, long ones and short ones.
  if (mud > 0.01) { float q = vFlow.x - t * 24.0, bend = vFlow.y + 5.0 * sin(q * 0.021 + vFlow.y * 0.03); torn = texture2D(tTile, vec2(bend * 0.021, q * 0.0036)).b * 0.55 + texture2D(tTile, vec2(bend * 0.052 + 0.4, q * 0.0105)).b * 0.45; }
  vec2 m = (a.xy - 0.5) * mix(0.45, 1.1, max(mud, land.a)); vec3 dir = normalize(vW - cameraPosition), N = normalize(vUp + vec3(-m.x, 0.0, -m.y)), R = reflect(dir, N);
  float graze = 1.0 - max(dot(N, -dir), 0.0), f = 0.02 + 0.62 * graze * graze * graze * graze, depth = land.b * 8.0, sun = mix(0.30, 1.0, land.r);
  vec3 c = mix(vec3(0.62, 0.36, 0.19) * exp(-depth * 1.1), mix(vec3(0.026, 0.190, 0.158), vec3(0.008, 0.105, 0.105), min(1.0, depth * 0.2)), 1.0 - exp(-depth * 0.85)) * (0.35 + 0.9 * sun);
  c = mix(c, mix(vec3(0.235, 0.098, 0.046), vec3(0.385, 0.190, 0.098), torn) * (0.45 + 1.1 * sun), mud);
  c = mix(c, mix(vec3(0.34, 0.15, 0.075) * (0.5 + sun), mix(uHorizon, uMid, 0.5), smoothstep(0.15, 0.6, R.y + land.g * 0.3)), f * mix(1.0, 0.4, mud));
  float g = max(dot(R, uSunDir), 0.0); g *= g; g *= g; g *= g; g *= g; g *= g; g *= g; c += uSunCol * g * 0.5 * land.r;
  float foam = max(smoothstep(0.72, 1.05, a.b + land.a * 0.30) * land.a * (1.0 - mud), smoothstep(1.0 - white * 0.95, 1.4 - white * 0.8, torn * 0.9 + white * 0.4));
  c = mix(c, mix(vec3(0.95), vec3(0.86, 0.66, 0.48), mud) * (0.35 + 0.85 * sun), min(0.92, foam));
  gl_FragColor = vec4(c * vAir.a + vAir.rgb, 1.0);
}`;

export class River {
  // The one that phones paint it with, for whoever wants that ready ahead.
  static brush(shared, tile = null) { return new THREE.ShaderMaterial({ uniforms: { ...shared, tTile: { value: tile } }, vertexShader: LOW_VERT, fragmentShader: LOW_FRAG }); }

  constructor(level) {
    this.plans = level.waves;
    this.root = new THREE.Group();
    this.fronts = new THREE.Vector4(-1e6, -1e6, -1e6, -1e6);
    this.shared = { ...ATMOS, uFronts: { value: this.fronts }, uDepth: { value: this.plans[0]?.depth ?? 0 }, tChart: { value: riverChart() } };
  }

  setQuality(q) {
    const key = q.light ? 'low' : 'full';
    if (this.key !== key) {
      this.key = key;
      if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
      const { waves, light } = tiles();
      const uniforms = q.light ? null : {
        ...this.shared, tWaves: { value: waves }, tLight: { value: light }, tDetail: { value: detailTexture() }, tSky: { value: null }, tScene: { value: null }, tLinear: { value: null }, tShadow: { value: null },
        uScreen: { value: new THREE.Vector2(1, 1) }, uViewProj: { value: new THREE.Matrix4() }, uRayMat: { value: new THREE.Matrix4() }, uShadowMat: { value: new THREE.Matrix4() }, uMarch: { value: 16 }, uShadowOn: { value: 0 },
      };
      this.mesh = new THREE.Mesh(ribbon(q.light ? 6 : 3, q.light ? 10 : 44), q.light ? River.brush(this.shared, smallTile()) : new THREE.ShaderMaterial({ uniforms, transparent: true, vertexShader: VERT, fragmentShader: FRAG }));
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = -20;
      this.root.add(this.mesh);
    }
    if (!q.light) this.mesh.material.uniforms.uMarch.value = q.detail ? 18 : q.samples ? 13 : 7;
  }

  update(run, camera, pipeline, sky) {
    this.plans.forEach((plan, i) => this.fronts.setComponent(i, frontOf(plan, run.time)));
    if (this.key === 'low') return;
    const u = this.mesh.material.uniforms, map = pipeline.sun?.shadow.map;
    u.tSky.value = sky; u.tScene.value = pipeline.a.texture; u.tLinear.value = pipeline.linear.texture; u.uScreen.value.set(pipeline.w, pipeline.h);
    u.uViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    u.uRayMat.value.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(camera.projectionMatrix).invert();
    u.uShadowOn.value = pipeline.quality.shadow && map ? 1 : 0;
    u.tShadow.value = map?.texture ?? null;
    if (map) u.uShadowMat.value.copy(pipeline.sun.shadow.matrix);
  }

  dispose() { this.mesh?.geometry.dispose(); this.mesh?.material.dispose(); }
}
