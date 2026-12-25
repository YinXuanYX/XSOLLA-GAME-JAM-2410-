import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { smoothstep } from '../../../core/noise.js';
import { EMBER_GLSL, HEAT_GLSL, LAKE, LAVA } from './lava.js';
import { made } from '../../../core/made.js';

const CELL = 3.6, RING = 28;

// Distance from every rock that stands in the lake, so the crust can break and ripple round it.
// R falls from 1 at the rock to 0 at RING metres, G marks places where something hot pours in.
function shoreMap(level, hot) {
  const box = new THREE.Box2();
  for (const p of level.track.points) box.expandByPoint(_c.set(p.x, p.z));
  box.expandByScalar(260);
  const w = Math.ceil((box.max.x - box.min.x) / CELL), h = Math.ceil((box.max.y - box.min.y) / CELL);
  const near = new Float32Array(w * h).fill(RING), data = new Uint8Array(w * h * 4), noise = detailTexture().image.data;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), cut = [];
  const stamp = (ax, az, bx, bz, reach, write) => {
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - box.min.x) / CELL)), x1 = Math.min(w - 1, Math.ceil((Math.max(ax, bx) + reach - box.min.x) / CELL));
    const z0 = Math.max(0, Math.floor((Math.min(az, bz) - reach - box.min.y) / CELL)), z1 = Math.min(h - 1, Math.ceil((Math.max(az, bz) + reach - box.min.y) / CELL));
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const px = box.min.x + (x + 0.5) * CELL - ax, pz = box.min.y + (z + 0.5) * CELL - az, t = Math.min(1, Math.max(0, (px * dx + pz * dz) / l2));
      write(z * w + x, Math.hypot(px - dx * t, pz - dz * t));
    }
  };
  for (const { prefab, matrix, item } of level.placements) {
    if (item.sphere.center.y - item.sphere.radius > LAKE || prefab.name === 'throat') continue;
    for (const { geometry: g } of prefab.lite) for (let i = 0, p = g.attributes.position, idx = g.index, n = idx ? idx.count : p.count; i < n; i += 3) {
      const at = (k, out) => out.fromBufferAttribute(p, idx ? idx.getX(i + k) : i + k).applyMatrix4(matrix);
      at(0, a); at(1, b); at(2, c);
      cut.length = 0;
      for (const [u, v] of [[a, b], [b, c], [c, a]]) if ((u.y > LAKE) !== (v.y > LAKE)) {
        const t = (LAKE - u.y) / (v.y - u.y);
        cut.push(u.x + (v.x - u.x) * t, u.z + (v.z - u.z) * t);
      }
      if (cut.length === 4 && Math.hypot(cut[0] - cut[2], cut[1] - cut[3]) > 0.4) stamp(...cut, RING, (k, d) => { if (d < near[k]) near[k] = d; });
    }
  }
  const slow = (u, v) => noise[((Math.floor((v - Math.floor(v)) * 512) * 512) + Math.floor((u - Math.floor(u)) * 512)) * 4] / 255;
  for (let i = 0; i < near.length; i++) {
    const x = box.min.x + ((i % w) + 0.5) * CELL, z = box.min.y + (Math.floor(i / w) + 0.5) * CELL;
    data[i * 4] = (1 - near[i] / RING) * 255;
    data[i * 4 + 2] = smoothstep(0.42, 0.70, slow(x * 0.00083, z * 0.00083) * 0.60 + slow(z * 0.0024, x * 0.0024) * 0.44) * 255;
  }
  for (const { x, z, reach } of hot) stamp(x, z, x, z, reach, (k, d) => { data[k * 4 + 1] = Math.max(data[k * 4 + 1], Math.min(1, 1.35 * (1 - d / reach)) * 255); });
  const map = new THREE.DataTexture(data, w, h);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return { map, rect: new THREE.Vector4(box.min.x, box.min.y, 1 / (w * CELL), 1 / (h * CELL)) };
}

// Fine underfoot and coarse at the horizon, so one mesh can follow the eye.
function sheet(n) {
  const g = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2), p = g.attributes.position;
  const warp = (v) => Math.sign(v) * (Math.abs(v) * 0.03 + Math.abs(v) ** 3.4 * 0.97) * 3600;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, warp(p.getX(i)), 0, warp(p.getZ(i)));
  return g;
}

const FRAG = /* glsl */ `
varying vec3 vP;
uniform sampler2D tDetail, tLava, tCrust, tShore; uniform vec4 uShore; uniform float uBreath, uRage;
${SKY_GLSL}${EMBER_GLSL}${HEAT_GLSL}
float seam(float d, float w, float f) { return (1.0 - smoothstep(w * 0.35, w + f, d)) * w / (w + f * 0.6); }
void main() {
  vec3 ray = vP - cameraPosition; float dist = length(ray); vec3 v = -ray / dist;
  float t = uClock.x;
  vec2 p = vP.xz;
  vec2 s = (p - uShore.xy) * uShore.zw, k = step(abs(s - 0.5), vec2(0.5));
  vec2 shore = texture2D(tShore, s).rg * k.x * k.y;
  float edge = (1.0 - shore.r) * ${RING.toFixed(1)} * step(0.003, shore.r) + 99.0 * step(shore.r, 0.003);
  float heat = lakeHeat(p, t);
  // Each breath runs down the lake as a wave of light, in step with the vents.
  float wave = fract(uBreath / 4.4 + p.y / 343.0), breath = smoothstep(0.90, 1.0, wave) + smoothstep(0.24, 0.0, wave);
  heat += breath * 0.16 + uRage * 0.20;
  vec2 warp = vec2(texture2D(tDetail, p * 0.0036 + t * 0.0010).r, texture2D(tDetail, p * 0.0036 + vec2(0.41, 0.77) - t * 0.0008).r) - 0.5;
  vec2 drift = vec2(-0.25, 1.05) * t;
  float px = dist * 0.0011, foot = sqrt(px * px / max(v.y, 0.04));

  // The crust stands proud of the melt. Close to the eye the view ray is walked down into the cracks.
  float close = 1.0 - smoothstep(40.0, 110.0, dist);
  if (close > 0.01) {
    vec2 slope = v.xz / max(v.y, 0.16) * 0.95 * close;
    vec2 gx = dFdx(p), gy = dFdy(p);
    float level = 1.0; vec2 q = p, held = p; float was = 0.0;
    for (int i = 0; i < 9; i++) {
      vec2 m = q + warp * 9.0 - drift * 1.05;
      float e = textureGrad(tLava, m.yx / 168.0 + 0.37, gx.yx / 168.0, gy.yx / 168.0).r;
      float top = smoothstep(0.02, 0.30, e) * 0.62 + textureGrad(tLava, (q + warp * 4.0 - drift * 1.1) / 47.0, gx / 47.0, gy / 47.0).b * 0.38;
      if (top > level) { float f = (top - level) / max(top - level + 0.111 - was, 0.001); q = mix(q, held, clamp(f, 0.0, 1.0)); break; }
      was = level - top; held = q; level -= 0.111; q -= slope * 0.111;
    }
    p = q;
  }

  vec4 B = texture2D(tLava, (p + warp * 22.0 - drift) / 640.0);
  vec4 M = texture2D(tLava, (p + warp * 9.0 - drift * 1.05).yx / 168.0 + 0.37);
  float dB = B.r * B.r * 53.0 + (M.b - 0.5) * 3.4, dM = M.r * M.r * 14.0;
  float T;
    vec2 fine = p + warp * 4.0 - drift * 1.1;
    vec4 N = texture2D(tLava, fine / 47.0), R = texture2D(tLava, fine.yx / 11.3 + 0.2);
    float jag = (N.b - 0.5) * 1.5 + (R.b - 0.5) * 0.35;
    dB += jag; dM += jag * 0.45;
    float dS = M.g * M.g * 3.8 + jag * 0.12, dN = N.g * N.g * 1.07;
    heat = clamp(heat + shore.g * 0.9 + smoothstep(16.0, 0.0, edge) * 0.24, 0.0, 1.25);
    float churn = texture2D(tLava, p / 90.0 + warp * 0.7 + vec2(t * 0.004, -t * 0.006)).b;
    float open = smoothstep(0.86, 1.16, heat + (churn - 0.5) * 0.7 + (M.b - 0.5) * 0.45 - smoothstep(0.0, 6.0, dM) * 0.10);
    float wide = mix(0.22, 2.5, heat * heat) * mix(0.55, 1.3, B.a);
    float mid = mix(0.02, 0.62, heat * heat), slim = smoothstep(0.42, 1.0, heat);
    float ripple = sin(edge * 1.35 - t * 2.1 + warp.x * 9.0) * exp(-edge / 8.0);

    T = seam(dB, wide, foot) * mix(0.70, 1.02, heat);
    T = max(T, seam(dM, mid, foot) * mix(0.42, 0.94, heat));
    T = max(T, seam(dS, 0.13 * slim + 0.004, foot * 0.7) * slim * 0.70);
    T = max(T, seam(dN, 0.045 * slim, foot * 0.5) * slim * open * 0.8);
    float glowB = exp(-max(dB, 0.0) / mix(1.0, 6.5, heat)), glowM = exp(-dM / mix(0.35, 2.4, heat)) * heat;
    T = max(T, (0.40 * glowB + 0.32 * glowM) * (0.45 + 0.8 * N.b));
    // Open melt still carries rafts of skin, dark in the middle and torn at the rim.
    vec4 K = texture2D(tLava, p / 74.0 + warp * 1.1 + vec2(-t * 0.0045, t * 0.0062));
    float skin = smoothstep(0.10, 0.34, K.g + (N.b - 0.5) * 0.35) * smoothstep(0.22, 0.62, K.a * 0.7 + churn * 0.4);
    T = mix(T, max(T * 0.9, mix(0.90 + (churn - 0.5) * 0.25, 0.30 + 0.16 * N.b, skin)), open);
    T = max(T, smoothstep(2.6, 0.2, edge + jag) * 0.92);
    T += ripple * 0.10 * smoothstep(0.1, 0.4, T);

    vec4 S1 = texture2D(tCrust, fine / 58.0 + 0.1), S2 = texture2D(tCrust, fine.yx / 13.7 + 0.6), S3 = texture2D(tCrust, fine / 3.9);
    vec2 tilt = (S1.xy - 0.5) * 1.05 + (S2.yx - 0.5) * 0.95 * smoothstep(420.0, 60.0, dist) + (S3.xy - 0.5) * 0.7 * smoothstep(70.0, 12.0, dist);
    vec3 n = normalize(vec3(tilt.x, 1.0, tilt.y) * vec3(1.0 - open * 0.6, 1.0, 1.0 - open * 0.6));
    float cavity = S1.b * 0.4 + S2.b * 0.4 + S3.b * 0.2, sheen = smoothstep(0.35, 0.8, S1.a * 0.5 + S2.a * 0.5) * (1.0 - open);
    float ashy = smoothstep(0.35, 0.8, B.a * 0.55 + M.a * 0.25 + N.b * 0.4);
    vec3 crust = mix(vec3(0.0105, 0.0100, 0.0115), vec3(0.052, 0.050, 0.053), ashy * 0.75) * mix(0.28, 1.45, smoothstep(0.28, 0.72, cavity));
    vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.02;
    float fres = 0.05 + 0.95 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0), sun = max(dot(n, uSunDir), 0.0);
    vec3 col = crust * ((uZenith + uMid) * 1.7 * (0.4 + cavity) + uSunCol * sun * 0.36 + uClock.y * 2.0);
    col += skyBase(normalize(r)) * fres * mix(0.05, 0.42, sheen);
    col += uSunCol * pow(max(dot(r, uSunDir), 0.0), 14.0) * fres * 0.22 * sheen;
    // Light from bright cracks catches the broken lips beside them.
    col += crust * vec3(1.0, 0.33, 0.06) * (glowB * 5.0 + glowM * 3.0) * (0.35 + max(1.0 - n.y, 0.0) * 7.0);
    // Cracks thinner than a pixel still add up to light.
    float far = smoothstep(140.0, 900.0, dist);
    T = mix(T, max(T * 0.92, 0.16 + 0.40 * heat), far * 0.55);
    col += ember(T) * mix(0.86, 1.08, N.b);
    gl_FragColor = vec4(applyAir(col, cameraPosition, ray), 1.0);
}`;

// Two reads and no loops. The world map says where it is hot, the picture says where it is cracked.
const PLAIN = /* glsl */ `
varying vec3 vP; varying vec2 vUv, vMap; varying vec2 vFar;
uniform sampler2D tLava, tShore; uniform float uBreath, uRage;
uniform vec3 uHorizon, uClock;
void main() {
  vec3 tile = texture2D(tLava, vUv).rgb, map = texture2D(tShore, vMap).rgb;
  float wave = fract(uBreath / 4.4 + vP.z / 343.0), breath = smoothstep(0.88, 1.0, wave) + smoothstep(0.26, 0.0, wave);
  float heat = map.b + map.g + breath * 0.14 + uRage * 0.18, edge = map.r * map.r * map.r;
  float T = tile.g * (0.66 + 0.55 * heat) + max(0.0, heat - 0.44) * tile.b * 1.7 + edge * (0.35 + 0.8 * tile.b);
  T = clamp(max(T, vFar.x * (0.16 + 0.34 * heat)), 0.0, 1.0);
  float T2 = T * T;
  vec3 col = vec3(0.012, 0.011, 0.014) + tile.r * vec3(0.060, 0.058, 0.068);
  col = mix(col, vec3(1.75 * T, 1.25 * T2 * T, 0.42 * T2 * T2 * T), smoothstep(0.16, 0.52, T));
  col = mix(col, vec3(0.50, 0.155, 0.040), vFar.x * 0.42);
  gl_FragColor = vec4(mix(col, vec3(0.235, 0.115, 0.095), vFar.y), 1.0);
}`;
const PLAIN_VERTEX = /* glsl */ `
varying vec3 vP; varying vec2 vUv, vMap; varying vec2 vFar; uniform vec3 uClock; uniform vec4 uShore;
void main() {
  vec3 p = position + vec3(cameraPosition.x, ${LAKE.toFixed(1)}, cameraPosition.z);
  vec2 bend = vec2(sin(p.z * 0.011 + uClock.x * 0.07), sin(p.x * 0.013 - uClock.x * 0.06)) * 9.0;
  vP = p; vUv = (p.xz + bend - vec2(-0.25, 1.05) * uClock.x) / 236.0; vMap = clamp((p.xz - uShore.xy) * uShore.zw, 0.0, 1.0);
  float d = distance(p, cameraPosition); vFar = vec2(smoothstep(90.0, 620.0, d), smoothstep(700.0, 2800.0, d) * 0.85);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

export class Lake {
  constructor(level, hot) {
    this.shore = made('caldera shore', () => shoreMap(level, hot));
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, tLava: LAVA.tLava, tCrust: LAVA.tCrust, tShore: { value: this.shore.map }, uShore: { value: this.shore.rect }, uBreath: { value: 0 }, uRage: LAVA.uRage };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vP; uniform vec3 uClock;
        void main() {
          vec3 p = position + vec3(cameraPosition.x, ${LAKE.toFixed(1)}, cameraPosition.z);
          float t = uClock.x;
          p.y += (sin(p.x * 0.047 + t * 0.52) * sin(p.z * 0.039 - t * 0.44) + 0.6 * sin(dot(p.xz, vec2(0.021, -0.031)) + t * 0.31)) * 0.42;
          vP = p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: FRAG,
    });
    this.full = made('lava lake', () => sheet(150));
    this.simple = made('lava lake light', () => sheet(34));
    this.rich = material;
    this.plain = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: PLAIN_VERTEX, fragmentShader: PLAIN });
    this.mesh = new THREE.Mesh(this.full, material);
    this.mesh.frustumCulled = false;
  }

  setQuality(q) {
    this.mesh.material = q.light ? this.plain : this.rich;
    this.mesh.geometry = q.light ? this.simple : this.full;
  }

  dispose() {
    this.full.dispose();
    this.simple.dispose();
    this.rich.dispose();
    this.plain.dispose();
    this.shore.map.dispose();
  }
}

const _c = new THREE.Vector2();
