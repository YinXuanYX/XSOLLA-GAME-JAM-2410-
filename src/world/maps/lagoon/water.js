import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { lightTexture } from '../../../render/light.js';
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
  float lip = smoothstep(1.7 + breathe * 0.45 + n, 0.25, d);
  float ring = smoothstep(0.9, 0.0, abs(d - 3.1 - breathe * 1.3 - n * 2.2)) * 0.52 + smoothstep(1.0, 0.0, abs(d - 6.6 - sin(t * 0.43 + n * 21.0) * 1.6)) * 0.22;
  return clamp(lip * (0.45 + lace) + ring * smoothstep(0.30, 0.75, lace + 0.12), 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
${SHARED}
uniform sampler2D tScene, tLinear, tShadow, tWake;
uniform vec2 uScreen; uniform mat4 uViewProj, uRayMat, uShadowMat; uniform float uMarch, uShadowOn; uniform vec4 uRacer;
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
  vec3 w = layer(bent, 0.0067, 0.030, vec2(0.0052, 0.0017)) + layer(TURN_C * bent, 0.0143, 0.046, vec2(0.0062, 0.0021)) + layer(TURN_A * bent, 0.0331, 0.060, vec2(-0.0101, 0.0137));
  w += layer(TURN_B * p, 0.0970, 0.070, vec2(0.0230, -0.0170)) + layer(TURN_C * p, 0.311, 0.058, vec2(-0.047, 0.052));
  // Gusts paint darker cat's-paws on open water.
  float gust = smoothstep(0.35, 0.70, texture2D(tDetail, p * 0.0027 + t * 0.0017).r);
  w.xy *= shelter * mix(0.70, 1.25, gust); w.z = w.z * shelter * shelter * mix(0.6, 1.5, gust) + 0.00035 + dist * 0.0000012;
  vec4 wake = vec4(0.0);
  {
    // The racer's draught presses a trough into the water and tears spray off its edges.
    vec2 q = p - uRacer.xy; float along = dot(q, uRacer.zw), side = dot(q, vec2(-uRacer.w, uRacer.z));
    wake = vec4(along, side, 0.0, 0.0);
  }
  vec3 N = normalize(vec3(-w.x, 1.0, -w.y));

  float sig = sqrt(w.z), c = max(dot(N, V), 0.001);
  float fresnel = 0.02 + 0.98 * pow(1.0 - c, 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5));

  // Look through the surface. Anything that sticks out of the water in front is left alone.
  float here = texture2D(tLinear, uv).r, through = max(here - dist, 0.0);
  vec2 push = (viewMatrix * vec4(N.x, 0.0, N.z, 0.0)).xy * vec2(1.0, 1.4) * min(1.0, through * 0.16) * clamp(9.0 / dist, 0.015, 0.16);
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
  vec3 R = reflect(dir, normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.62)));
  R.y = max(R.y, 0.015); R = normalize(R);
  vec3 up = skyBase(R); vec4 cloud = cloudsAt(R, 1.0 + sig * 18.0);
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
  foam = max(foam, smoothstep(0.55, 0.05, depth + (lace - 0.4) * 0.5) * 0.75 * step(here, 9.0e4));
  foam *= smoothstep(650.0, 200.0, dist) * mix(0.55, 1.0, sky);
  col = mix(col, (uSunCol * 0.155 * mix(0.22, 1.0, lit) + uMid * 0.55) * mix(0.25, 1.0, sky), clamp(foam, 0.0, 0.92));

  gl_FragColor = vec4(applyAir(col, cameraPosition, ray), 1.0);
}`;

// Low has no picture to look through, so depth and shade come from the chart.
const PLAIN = /* glsl */ `
${SHARED}
void main() {
  vec3 ray = vW - cameraPosition; float dist = length(ray); vec3 dir = ray / dist; vec2 p = vW.xz; float t = uClock.x;
  vec4 chart = chartAt(p); float depth = chart.r * 40.0, sky = chart.a;
  vec2 m = (texture2D(tWaves, p * 0.021 + vec2(t * 0.011, t * 0.006)).xy - 0.5) * 0.52 + (texture2D(tWaves, TURN_B * p * 0.083 - vec2(t * 0.02, t * 0.017)).xy - 0.5) * 0.46;
  vec3 N = normalize(vec3(-m.x, 1.0, -m.y));
  float fresnel = 0.02 + 0.78 * pow(1.0 - max(dot(N, -dir), 0.0), 5.0), sun = mix(0.42, 1.0, chart.b);
  vec4 stain = texture2D(tDetail, p * 0.0121);
  float reef = smoothstep(0.52, 0.66, stain.r) * smoothstep(1.5, 3.0, depth) * smoothstep(17.0, 6.0, depth);
  vec3 ground = mix(vec3(0.80, 0.70, 0.50), vec3(0.16, 0.17, 0.10), reef * 0.8) * (0.86 + 0.5 * texture2D(tLight, p * 0.045 + m * 0.25).r * 3.0 * exp(-depth * 0.2));
  vec3 below = ground * sun * exp(-SOAK * depth * 1.9) + body(depth) * (uHorizon * 0.42 + uSunCol * 0.115 * sun) * (1.0 - exp(-depth * 0.17));
  below = mix(vec3(0.0, 0.13, 0.15), below, mix(0.25, 1.0, sky));
  vec3 R = reflect(dir, N); R.y = abs(R.y) + 0.02; R = normalize(R);
  vec4 cloud = cloudsAt(R, 1.0);
  vec3 col = mix(below, (skyBase(R) * (1.0 - cloud.a) + cloud.rgb) * mix(0.10, 1.0, sky), fresnel);
  float glint = pow(max(dot(R, uSunDir), 0.0), 190.0);
  col += uSunCol * glint * 0.55 * chart.b * sky;
  col = mix(col, vec3(0.95) * mix(0.5, 1.0, chart.b) * mix(0.3, 1.0, sky), shoreFoam(chart.g * 32.0, p, t, texture2D(tLight, p * 0.083 + t * 0.008).b * 1.2) * 0.85 * smoothstep(420.0, 120.0, dist));
  float haze = mix(min(0.75, dist * uFogParams.x * 0.78), 1.0, smoothstep(uRange.x, uRange.y, dist));
  gl_FragColor = vec4(mix(col, uHorizon, haze), 1.0);
}`;

export class Water {
  constructor(chart) {
    const { waves, light } = tiles();
    this.shared = { ...ATMOS, tWaves: { value: waves }, tLight: { value: light }, tChart: { value: chart }, tDetail: { value: detailTexture() }, tSky: { value: null }, uArea: { value: new THREE.Vector4(...AREA) } };
    this.uniforms = {
      ...this.shared, tScene: { value: null }, tLinear: { value: null }, tShadow: { value: null },
      uScreen: { value: new THREE.Vector2(1, 1) }, uViewProj: { value: new THREE.Matrix4() }, uRayMat: { value: new THREE.Matrix4() }, uShadowMat: { value: new THREE.Matrix4() },
      uMarch: { value: 16 }, uShadowOn: { value: 0 }, uRacer: { value: new THREE.Vector4(0, 0, 0, -1) },
    };
    this.full = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG });
    this.plain = new THREE.ShaderMaterial({ uniforms: this.shared, vertexShader: VERT, fragmentShader: PLAIN });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(11000, 11000, 8, 8).rotateX(-Math.PI / 2), this.full);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -20;
  }

  setQuality(q) {
    this.mesh.material = q.light ? this.plain : this.full;
    this.shared.tDetail.value = q.light ? lightTexture() : detailTexture();
    this.uniforms.tDetail.value = this.shared.tDetail.value;
    this.uniforms.uMarch.value = q.detail ? 18 : q.samples ? 15 : 7;
  }

  update(camera, pipeline, sky) {
    this.mesh.position.set(camera.position.x, 0, camera.position.z);
    this.shared.tSky.value = sky;
    if (pipeline.quality.light) return;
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
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.full.dispose();
    this.plain.dispose();
    this.shared.tChart.value.dispose();
  }
}
