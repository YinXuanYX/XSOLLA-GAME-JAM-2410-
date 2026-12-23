import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { AREA } from './chart.js';
import { SKY_LOOKUP } from './sky.js';
import { tiles } from './tiles.js';

const VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const SHARED = /* glsl */ `
varying vec3 vW;
uniform sampler2D tWaves, tLight, tChart, tDetail;
uniform vec4 uArea;
${SKY_GLSL}
${SKY_LOOKUP}
vec4 chartAt(vec2 p) {
  vec2 q = (p - uArea.xy) * uArea.zw, e = smoothstep(vec2(0.0), vec2(0.03), q) * smoothstep(vec2(1.0), vec2(0.97), q);
  return mix(vec4(0.62, 1.0, 1.0, 1.0), texture2D(tChart, q), e.x * e.y);
}
const mat2 TURN_A = mat2(0.857, 0.515, -0.515, 0.857), TURN_B = mat2(0.602, -0.799, 0.799, 0.602), TURN_C = mat2(-0.326, 0.945, -0.945, -0.326);
// Mean slope in xy, how much slope was averaged away in z.
vec3 layer(vec2 p, float scale, float amp, vec2 drift) {
  vec4 s = texture2D(tWaves, p * scale + drift * uClock.x);
  vec2 m = (s.xy - 0.5) * 6.0;
  return vec3(m * amp, max(0.0, dot(s.zw * 9.0 - m * m, vec2(0.5))) * amp * amp);
}
// What the water does to light on the way down and back, per metre of path.
const vec3 SOAK = vec3(0.235, 0.040, 0.030);
const vec3 DEEP = vec3(0.004, 0.078, 0.150), CLEAR = vec3(0.022, 0.285, 0.330);
vec3 body(float depth) { return mix(CLEAR, DEEP, 1.0 - exp(-depth * 0.085)); }
float foamLace(vec2 p, float t) {
  float a = texture2D(tLight, p * 0.071 + vec2(t * 0.011, -t * 0.008)).b, b = texture2D(tLight, TURN_B * p * 0.19 - vec2(t * 0.017, t * 0.013)).b;
  return a * 0.62 + b * 0.55;
}
// Swash: rings of foam that ride in, thin out against the rock and let go.
float shoreFoam(float d, vec2 p, float t, float lace) {
  float n = texture2D(tDetail, p * 0.013).r, breathe = sin(t * 0.55 + n * 16.0);
  float lip = smoothstep(1.5 + breathe * 0.45 + n, 0.2, d);
  float ring = smoothstep(0.8, 0.0, abs(d - 3.1 - breathe * 1.3 - n * 2.2)) * 0.42 + smoothstep(0.8, 0.0, abs(d - 6.6 - sin(t * 0.43 + n * 21.0) * 1.6)) * 0.14;
  return clamp(lip * (0.40 + lace) + ring * smoothstep(0.34, 0.80, lace + 0.12), 0.0, 1.0);
}
// Small waves on a beach: a thin line runs up the sand, leaves lace behind and fades, then the next one comes.
float beachFoam(float depth, vec2 p, float t, float lace) {
  float n = texture2D(tDetail, p * 0.021).r, sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float k = fract(t * 0.13 + n * 1.7 + float(i) * 0.5), front = mix(1.25, 0.03, sqrt(k)), behind = depth - front;
    sum += (smoothstep(0.10, 0.0, abs(behind)) + smoothstep(0.75, 0.0, behind) * step(0.0, behind) * smoothstep(0.42, 0.95, lace + 0.10) * 0.8) * smoothstep(0.0, 0.25, k) * smoothstep(1.0, 0.62, k);
  }
  return clamp(sum + smoothstep(0.10, 0.0, depth) * 0.35, 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
${SHARED}
uniform sampler2D tScene, tLinear, tShadow, tWake;
uniform vec2 uScreen; uniform mat4 uViewProj, uRayMat, uShadowMat; uniform float uMarch, uShadowOn, uWake; uniform vec4 uRacer;
float unpackDepth(vec4 v) { return dot(v, vec4(0.99609375, 0.00389099121, 0.0000151991844, 0.0000000596046448)); }
vec3 rayAt(vec2 uv) { return normalize((uRayMat * vec4(uv * 2.0 - 1.0, 1.0, 1.0)).xyz); }
float sunOn(vec3 p, float baked) {
  if (uShadowOn < 0.5) return baked;
  vec4 q = uShadowMat * vec4(p, 1.0); vec2 e = abs(q.xy - 0.5);
  float inside = smoothstep(0.5, 0.42, max(e.x, e.y)) * step(q.z, 1.0);
  if (inside <= 0.0) return baked;
  float s = 0.0;
  for (int i = 0; i < 4; i++) { vec2 o = (vec2(i & 1, i >> 1) - 0.5) * 0.0011; s += step(q.z - 0.0012, unpackDepth(textureLod(tShadow, q.xy + o, 0.0))); }
  return mix(baked, s * 0.25, inside);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uScreen;
  vec3 ray = vW - cameraPosition; float dist = length(ray); vec3 dir = ray / dist, V = -dir;
  float t = uClock.x; vec2 p = vW.xz;
  vec4 chart = chartAt(p);
  float rock = chart.g * 32.0, sky = chart.a, shelter = mix(0.30, 1.0, sky) * mix(0.55, 1.0, smoothstep(0.02, 0.35, chart.r));

  // Four sizes of wave, each turned its own way so nothing lines up.
  // The two big ones are bent by slow noise first, which hides their repeat from high up.
  vec2 bent = p + (texture2D(tDetail, p * 0.0019).rb + texture2D(tDetail, p.yx * 0.00063).br - 1.0) * 46.0;
  vec3 w = layer(bent, 0.0058, 0.030, vec2(0.0042, 0.0014)) + layer(TURN_C * bent, 0.0127, 0.040, vec2(0.0052, 0.0018)) + layer(TURN_A * bent, 0.0290, 0.040, vec2(-0.0081, 0.0110));
  w += layer(TURN_B * p, 0.0830, 0.034, vec2(0.0180, -0.0130)) + layer(TURN_C * p, 0.271, 0.022, vec2(-0.036, 0.040));
  // Gusts paint darker cat's-paws on open water.
  float gust = smoothstep(0.35, 0.70, texture2D(tDetail, p * 0.0027 + t * 0.0017).r);
  w.xy *= shelter * mix(0.70, 1.25, gust); w.z = w.z * shelter * shelter * mix(0.6, 1.5, gust) + 0.00035 + dist * 0.0000012;
  // The racer's draught presses a trough into the water, with an arm of foam running off each side.
  float churn = 0.0;
  if (uWake > 0.02) {
    vec2 q = p - uRacer.xy; float back = -dot(q, uRacer.zw), side = dot(q, vec2(-uRacer.w, uRacer.z)), out1 = abs(side);
    if (back > -2.0 && back < 80.0) {
      float fade = uWake * smoothstep(80.0, 12.0, back) * smoothstep(-2.0, 1.0, back), arm = 0.7 + back * 0.19, ridge = exp(-pow((out1 - arm) / (0.45 + back * 0.030), 2.0));
      float n = texture2D(tDetail, vec2(back * 0.045 - t * 0.2, side * 0.10)).r;
      w.xy += vec2(-uRacer.w, uRacer.z) * sign(side) * (ridge * 0.42 - smoothstep(arm, 0.0, out1) * 0.10) * fade + (n - 0.5) * 0.5 * smoothstep(arm, arm * 0.4, out1) * fade * exp(-back * 0.05);
      churn = fade * (ridge * smoothstep(0.30, 0.62, n + 0.12) + smoothstep(arm * 0.8, 0.0, out1) * exp(-back * 0.045) * smoothstep(0.34, 0.66, n + 0.10) * 0.9);
    }
  }
  vec3 N = normalize(vec3(-w.x, 1.0, -w.y));

  float sig = sqrt(w.z), c = max(dot(N, V), 0.001);
  float fresnel = 0.02 + 0.98 * pow(1.0 - c, 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5));

  // Look through the surface. Anything that sticks out of the water in front is left alone.
  float here = texture2D(tLinear, uv).r, through = max(here - dist, 0.0);
  vec2 push = (viewMatrix * vec4(N.x, 0.0, N.z, 0.0)).xy * vec2(1.0, 1.4) * min(1.0, through * 0.16) * clamp(7.0 / dist, 0.012, 0.12);
  vec2 ruv = clamp(uv + push, 0.001, 0.999);
  float there = texture2D(tLinear, ruv).r; vec3 rdir = rayAt(ruv);
  float enter = -cameraPosition.y / min(rdir.y, -0.0001);
  if (there < enter || rdir.y > -0.0001) { ruv = uv; there = here; enter = dist; rdir = dir; }
  float path = max(there - enter, 0.0), depth = path * max(-rdir.y, 0.0);
  float lit = sunOn(vW, chart.b), sun = mix(0.26, 1.0, lit) * mix(0.10, 1.0, sky);
  vec3 floorCol = texture2D(tScene, ruv).rgb;
  float steep = min(path, depth * 2.6 + 1.0);
  vec3 keep = exp(-SOAK * (steep + depth * 0.75));
  float turbid = 1.0 - exp(-steep * 0.115);
  vec3 scatter = body(max(depth, 0.0)) * (uHorizon * 0.42 + uSunCol * 0.115 * sun) * mix(0.30, 1.0, sky);
  scatter += vec3(0.0, 0.10, 0.115) * (1.0 - sky) * smoothstep(12.0, 1.0, depth) * 0.8;
  // Light coming through the backs of the waves.
  scatter += CLEAR * uSunCol * 0.05 * sun * max(0.0, dot(normalize(vec3(dir.x, 0.0, dir.z)), -vec3(N.x, 0.0, N.z)) * 3.0);
  vec3 below = floorCol * keep + scatter * turbid;

  // Reflection: march the picture first, then ask the sky.
  vec3 R = reflect(dir, normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.50)));
  R.y = max(R.y, 0.015); R = normalize(R);
  // Clouds only as a soft sheen. Broken into every wave they read as foam.
  vec3 up = skyBase(R); vec4 cloud = cloudsAt(R, 4.6 + sig * 30.0) * 0.6;
  vec3 mirror = up * (1.0 - cloud.a) + cloud.rgb;
  mirror = mix(vec3(0.012, 0.030, 0.034), mirror, sky);
  if (uMarch > 0.5 && fresnel > 0.028) {
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float s = 0.6 + dist * 0.012, grow = uMarch > 12.0 ? 1.34 : 1.62; s *= 0.75 + 0.5 * jitter;
    float last = 0.0;
    for (int i = 0; i < 20; i++) {
      if (float(i) >= uMarch) break;
      vec3 q = vW + R * s; vec4 h = uViewProj * vec4(q, 1.0); vec2 e = h.xy / h.w * 0.5 + 0.5;
      if (h.w <= 0.0 || e.x < 0.0 || e.x > 1.0 || e.y > 1.0) break;
      float far = distance(cameraPosition, q), seen = textureLod(tLinear, e, 0.0).r;
      if (far > seen && far - seen < s * 0.55 + 3.0) {
        float lo = last, hi = s;
        for (int k = 0; k < 4; k++) {
          float m = (lo + hi) * 0.5; q = vW + R * m; h = uViewProj * vec4(q, 1.0); e = h.xy / h.w * 0.5 + 0.5;
          if (distance(cameraPosition, q) > textureLod(tLinear, e, 0.0).r) hi = m; else lo = m;
        }
        vec2 edge = smoothstep(vec2(0.0), vec2(0.07), e) * smoothstep(vec2(1.0), vec2(0.93), e);
        mirror = mix(mirror, textureLod(tScene, e, 0.0).rgb, edge.x * edge.y);
        break;
      }
      last = s; s *= grow;
    }
  }

  vec3 col = mix(below, mirror, fresnel);

  // Sun glitter from the slope statistics, so far water keeps a steady shine instead of sparkle noise.
  vec3 H = normalize(V + uSunDir); vec2 want = -H.xz / H.y, off = want - (-N.xz / N.y);
  float spread = w.z * 1.5 + 0.0011, shine = exp(-dot(off, off) / (2.0 * spread)) / (6.2831853 * spread * H.y * H.y * H.y * H.y);
  float fSun = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  col += uSunCol * min(shine * fSun * 0.25 / max(c, 0.12), 9.0) * lit * sky;

  // Foam against rock, hulls and posts.
  float lace = foamLace(p, t), touch = smoothstep(1.5, 0.0, depth) * step(here, 9.0e4) * smoothstep(0.0, 0.25, rock / 8.0 + 0.2);
  float foam = shoreFoam(rock, p, t, lace);
  foam = max(foam, beachFoam(depth, p, t, lace) * 0.85 * step(here, 9.0e4) * smoothstep(1.5, 3.5, rock));
  foam = max(foam, churn);
  foam *= smoothstep(650.0, 200.0, dist) * mix(0.55, 1.0, sky);
  col = mix(col, (uSunCol * 0.155 * mix(0.22, 1.0, lit) + uMid * 0.55) * mix(0.25, 1.0, sky), clamp(foam, 0.0, 0.92));

  gl_FragColor = vec4(applyAir(col, cameraPosition, ray), 1.0);
}`;

export class Water {
  constructor(chart) {
    const { waves, light } = tiles();
    this.uniforms = {
      ...ATMOS, tWaves: { value: waves }, tLight: { value: light }, tChart: { value: chart }, tDetail: { value: detailTexture() }, tSky: { value: null }, uArea: { value: new THREE.Vector4(...AREA) },
      tScene: { value: null }, tLinear: { value: null }, tShadow: { value: null },
      uScreen: { value: new THREE.Vector2(1, 1) }, uViewProj: { value: new THREE.Matrix4() }, uRayMat: { value: new THREE.Matrix4() }, uShadowMat: { value: new THREE.Matrix4() },
      uMarch: { value: 16 }, uShadowOn: { value: 0 }, uRacer: { value: new THREE.Vector4(0, 0, 0, -1) }, uWake: { value: 0 },
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(11000, 11000, 8, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -20;
  }

  setQuality(q) { this.uniforms.uMarch.value = q.detail ? 18 : q.samples ? 13 : 7; }

  update(camera, pipeline, sky, spray) {
    this.mesh.position.set(camera.position.x, 0, camera.position.z);
    const u = this.uniforms, map = pipeline.sun?.shadow.map;
    u.tSky.value = sky;
    u.tScene.value = pipeline.a.texture;
    u.tLinear.value = pipeline.linear.texture;
    u.uScreen.value.set(pipeline.w, pipeline.h);
    u.uViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // Rotation only: turns a screen position into a direction.
    u.uRayMat.value.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(camera.projectionMatrix).invert();
    u.uShadowOn.value = pipeline.quality.shadow && map ? 1 : 0;
    u.tShadow.value = map?.texture ?? null;
    if (map) u.uShadowMat.value.copy(pipeline.sun.shadow.matrix);
    const { uAt, uGo, uPower } = spray.uniforms;
    u.uRacer.value.set(uAt.value.x, uAt.value.z, uGo.value.x, uGo.value.z);
    u.uWake.value = spray.root.visible ? uPower.value : 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.uniforms.tChart.value.dispose();
  }
}
