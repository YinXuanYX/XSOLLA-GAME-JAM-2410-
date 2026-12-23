import * as THREE from 'three';
import { Pass, target } from './pass.js';
import { ATMOS, SKY_GLSL } from './atmosphere.js';
import { cloudVolume } from './textures.js';

const MARCH = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv;
uniform sampler2D tDepth, tCourse;
uniform sampler3D tVolume;
uniform mat4 uInvViewProj;
uniform vec3 uEye, uLit, uShade;
uniform vec4 uCourseRect; // minX, minZ, 1/width, 1/depth
uniform float uFrame, uCover, uSteps, uLift, uFade;
${SKY_GLSL}
const float BOTTOM = -105.0;
const float CEIL = 96.0;

// From high above, the one tile the clouds are made of would show. Then wide slow shapes bend and lift it.
float gHigh;
float crown(vec2 p) {
  vec2 q = (p - uCourseRect.xy) * uCourseRect.zw;
  float far = textureLod(tCourse, clamp(q, 0.0, 1.0), 0.0).r;
  float mass = textureLod(tVolume, vec3(p * 0.00105, 0.31), 0.0).r;
  return smoothstep(0.50, 0.80, mass) * far;
}
float topAt(vec2 p, out float tower) {
  tower = crown(p);
  float swell = textureLod(tVolume, vec3(p * 0.0021 + uClock.x * 0.0004, 0.13), 0.0).r;
  float top = -52.0 + swell * 20.0 + tower * 118.0;
  if (gHigh > 0.0) top = min(top + (textureLod(tVolume, vec3(p.y * 0.00023 + p.x * 0.00012, p.x * 0.00027 - p.y * 0.00009, 0.57), 0.0).r - 0.56) * 190.0 * gHigh, 78.0);
  return top;
}
float density(vec3 p, float lod) {
  float tower;
  float top = topAt(p.xz, tower);
  if (p.y > top + 24.0) return 0.0;
  vec3 q = p * vec3(0.0072, 0.0088, 0.0072) + vec3(uClock.x * 0.0011, -uClock.x * 0.0004, 0.0);
  if (gHigh > 0.0) q.xz += (vec2(textureLod(tVolume, vec3(p.xz * 0.00061, 0.23), 0.0).r, textureLod(tVolume, vec3(p.zx * 0.00053, 0.71), 0.0).r) - 0.55) * 1.5 * gHigh;
  float billow = textureLod(tVolume, q, lod).r;
  float d = top + (billow - 0.60 + uCover * 0.14) * (62.0 + tower * 46.0) - p.y;
  if (d <= 0.0) return 0.0;
  float wisps = textureLod(tVolume, q * 3.7 + 0.2, lod).g;
  d -= (1.0 - wisps) * 7.5;
  if (uSteps > 56.0) {
    float curls = textureLod(tVolume, q * 8.5 + wisps * 0.35, lod + 0.25).r;
    d += (curls - 0.5) * 6.5 + (wisps - 0.5) * 9.0;
  }
  return clamp(d / 15.0, 0.0, 1.0);
}
void main() {
  gHigh = smoothstep(150.0, 330.0, uEye.y);
  vec4 far = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 ray = far.xyz / far.w - uEye;
  vec3 dir = normalize(ray), eye = uEye - vec3(0.0, uLift, 0.0);
  float sceneT = texture2D(tDepth, vUv).r;
  float t0 = 0.0, t1 = min(sceneT, 4800.0);
  if (eye.y > CEIL) { if (dir.y >= -0.0001) { gl_FragColor = vec4(0.0); return; } t0 = (CEIL - eye.y) / dir.y; }
  else if (dir.y > 0.0001) t1 = min(t1, (CEIL - eye.y) / dir.y);
  if (dir.y < -0.0001) t1 = min(t1, (BOTTOM - eye.y) / dir.y);
  if (t1 <= t0) { gl_FragColor = vec4(0.0); return; }

  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uFrame * 0.61803399);
  float mu = dot(dir, uSunDir);
  float silver = 0.30 + 0.9 * pow(max(mu, 0.0), 6.0) + 1.6 * pow(max(mu, 0.0), 48.0);
  float light = 0.0, trans = 1.0, amb = 0.0, meanT = 0.0, weight = 0.0;
  float t = t0;
  float stride = 56.0 / uSteps;
  float stepLen = max(3.0, t0 * 0.03) * stride;
  t += stepLen * jitter;
  for (int i = 0; i < 80; i++) {
    if (float(i) >= uSteps) break;
    if (t > t1 || trans < 0.012) break;
    vec3 p = eye + dir * t;
    float lod = clamp(t * 0.0016, 0.0, 3.0);
    float dn = density(p, lod);
    if (dn > 0.001) {
      float shade = density(p + uSunDir * 9.0, lod) * 9.0 + density(p + uSunDir * 26.0, lod + 0.5) * 20.0;
      if (uSteps > 56.0) {
        shade += density(p + uSunDir * 49.0, lod + 0.8) * 12.0;
        shade *= 0.78 + 0.28 * density(p + uSunDir * 4.0, lod);
      }
      float sunT = exp(-shade * 0.11) * 0.88 + 0.12 * exp(-shade * 0.018);
      float powder = 1.0 - 0.55 * exp(-dn * 5.0);
      float a = 1.0 - exp(-dn * stepLen * 0.16);
      float w = trans * a;
      if (uSteps > 56.0) sunT += 0.18 * exp(-shade * 0.35) * (1.0 - dn);
      light += w * sunT * powder;
      amb += w * smoothstep(-96.0, -18.0 + 60.0 * smoothstep(0.0, 60.0, p.y), p.y);
      meanT += w * t; weight += w;
      trans *= 1.0 - a;
      stepLen = max(3.2, t * 0.022) * stride;
    } else {
      stepLen = max(5.0, t * 0.045) * stride;
    }
    t += stepLen;
  }
  if (weight < 0.0005) { gl_FragColor = vec4(0.0); return; }
  float alpha = 1.0 - trans;
  if (trans < 0.03) alpha = 1.0;
  vec3 sunCol = uSunCol / max(max(uSunCol.r, uSunCol.g), max(uSunCol.b, 0.001));
  float power = max(uSunCol.r, max(uSunCol.g, uSunCol.b));
  light /= weight; amb /= weight; meanT /= weight;
  vec3 col = uShade * (0.34 + 0.80 * amb * amb) + uLit * sunCol * light * (0.22 + 0.13 * power) + uSunCol * light * silver * 0.07;
  col += uClock.y * vec3(0.26, 0.29, 0.48) * (0.15 + amb * amb);
  col = applyAir(col, uEye, dir * meanT);
  gl_FragColor = vec4(col * alpha, alpha) * uFade;
}`;

const RESOLVE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tNow, tPast;
uniform mat4 uInvViewProj, uPrevViewProj;
uniform vec3 uEye; uniform vec2 uTexel; uniform float uKeep, uLift;
void main() {
  vec4 now = texture2D(tNow, vUv);
  vec4 lo = now, hi = now, sum = now;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    if (x == 0 && y == 0) continue;
    vec4 s = texture2D(tNow, vUv + vec2(x, y) * uTexel);
    lo = min(lo, s); hi = max(hi, s); sum += s;
  }
  vec4 f = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(f.xyz / f.w - uEye);
  float t = dir.y < -0.01 ? clamp((uLift - 40.0 - uEye.y) / dir.y, 40.0, 1600.0) : 1600.0;
  vec4 q = uPrevViewProj * vec4(uEye + dir * t, 1.0);
  vec2 p = q.xy / q.w * 0.5 + 0.5;
  bool ok = q.w > 0.0 && p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0;
  vec4 mean = sum / 9.0;
  vec4 past = ok ? clamp(texture2D(tPast, p), lo, hi) : mean;
  gl_FragColor = mix(mix(now, mean, 0.45), past, ok ? uKeep : 0.0);
}`;

export class CloudSea {
  constructor() {
    this.shared = { uInvViewProj: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() } };
    this.march = new Pass(MARCH, {
      ...ATMOS, ...this.shared,
      tDepth: null, tCourse: null, tVolume: cloudVolume(),
      uLit: new THREE.Vector3(1, 1, 1), uShade: new THREE.Vector3(0.4, 0.4, 0.6),
      uCourseRect: new THREE.Vector4(0, 0, 0.001, 0.001), uFrame: 0, uCover: 0.5, uSteps: 56, uLift: 0, uFade: 1,
    });
    this.resolve = new Pass(RESOLVE, {
      ...this.shared, uLift: this.march.uniforms.uLift, tNow: null, tPast: null, uPrevViewProj: new THREE.Matrix4(), uTexel: new THREE.Vector2(), uKeep: 0.86,
    });
    this.viewProj = new THREE.Matrix4();
    this.frame = 0;
    this.history = [];
    this.setCourse([[0, 0, 0]]);
  }

  dispose() {
    for (const target of [this.now, ...this.history]) target?.dispose();
    this.march.uniforms.tCourse.value.dispose();
    this.march.material.dispose();
    this.resolve.material.dispose();
  }

  setSize(w, h) {
    for (const t of [this.now, ...this.history]) t?.dispose();
    this.now = target(w, h);
    this.history = [target(w, h), target(w, h)];
    this.resolve.uniforms.uTexel.value.set(1 / w, 1 / h);
  }

  setQuality(steps) {
    this.march.uniforms.uSteps.value = steps;
  }

  setMood(mood) {
    const u = this.march.uniforms;
    u.uLit.value.fromArray(mood.cloudLit);
    u.uShade.value.fromArray(mood.cloudShade);
    u.uCover.value = mood.cloudCover;
    u.uLift.value = mood.cloudLift ?? 0;
    u.uFade.value = mood.cloudFade ?? 1;
  }

  // Bakes distance from the racing line so tall cloud towers never sit on the course.
  setCourse(points) {
    const pad = 900, n = 96;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, , z] of points) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    minX -= pad; maxX += pad; minZ -= pad; maxZ += pad;
    const data = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = minX + ((i + 0.5) / n) * (maxX - minX), z = minZ + ((j + 0.5) / n) * (maxZ - minZ);
      let best = Infinity;
      for (const p of points) best = Math.min(best, (p[0] - x) ** 2 + (p[2] - z) ** 2);
      data[(j * n + i) * 4] = Math.min(1, Math.max(0, (Math.sqrt(best) - 170) / 260)) * 255;
    }
    const u = this.march.uniforms;
    u.tCourse.value?.dispose();
    const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    u.tCourse.value = tex;
    u.uCourseRect.value.set(minX, minZ, 1 / (maxX - minX), 1 / (maxZ - minZ));
  }

  render(renderer, camera, depth) {
    this.resolve.uniforms.uPrevViewProj.value.copy(this.viewProj);
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.shared.uInvViewProj.value.copy(this.viewProj).invert();
    this.shared.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    this.march.uniforms.tDepth.value = depth;
    this.march.uniforms.uFrame.value = this.frame++ % 64;
    this.march.render(renderer, this.now);
    const [past, next] = this.history;
    this.resolve.uniforms.tNow.value = this.now.texture;
    this.resolve.uniforms.tPast.value = past.texture;
    this.resolve.render(renderer, next);
    this.history.reverse();
    return next.texture;
  }
}
