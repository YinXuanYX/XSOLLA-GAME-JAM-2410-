import * as THREE from 'three';
import { Pass, target } from './pass.js';
import { CloudSea } from './clouds.js';

export const FX_LAYER = 1;

const LINEAR_DEPTH = /* glsl */ `
varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInvProj;
void main() {
  float z = texture2D(tDepth, vUv).r;
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
  gl_FragColor = vec4(z >= 0.9999999 ? 1.0e5 : length(v.xyz / v.w), 0.0, 0.0, 1.0);
}`;

const OCCLUSION = /* glsl */ `
varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInvProj; uniform vec2 uTexel; uniform float uScale, uFrame;
vec3 viewAt(vec2 uv) {
  vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  return normalize(v.xyz / v.w) * texture2D(tDepth, uv).r;
}
void main() {
  vec3 p = viewAt(vUv);
  float dist = length(p);
  if (dist > 420.0) { gl_FragColor = vec4(1.0); return; }
  vec3 dx1 = viewAt(vUv + vec2(uTexel.x, 0.0)) - p, dx2 = p - viewAt(vUv - vec2(uTexel.x, 0.0));
  vec3 dy1 = viewAt(vUv + vec2(0.0, uTexel.y)) - p, dy2 = p - viewAt(vUv - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2));
  float spin = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float world = 2.6 + dist * 0.012;
  float radius = clamp(world * uScale / dist, 0.004, 0.14);
  float occ = 0.0;
  for (int i = 0; i < 12; i++) {
    float r = sqrt((float(i) + 0.5) / 12.0), a = spin + float(i) * 2.3999632;
    vec2 o = vec2(cos(a), sin(a)) * r * radius;
    o.x *= uTexel.x / uTexel.y;
    vec3 q = viewAt(vUv + o) - p;
    float l = length(q);
    occ += max(0.0, dot(q / (l + 0.001), n) - 0.10) * smoothstep(world * 2.4, 0.0, l);
  }
  gl_FragColor = vec4(vec3(clamp(1.0 - occ / 12.0 * 2.5, 0.0, 1.0)), 1.0);
}`;

const OCC_BLUR = /* glsl */ `
varying vec2 vUv; uniform sampler2D tAo, tDepth; uniform vec2 uTexel;
void main() {
  float c = texture2D(tDepth, vUv).r, s = 0.0, w = 0.0;
  for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) {
    vec2 uv = vUv + (vec2(x, y) + 0.5) * uTexel;
    float k = exp(-abs(texture2D(tDepth, uv).r - c) * 1.4 / (1.0 + c * 0.04));
    s += texture2D(tAo, uv).r * k; w += k;
  }
  gl_FragColor = vec4(vec3(w > 0.001 ? s / w : 1.0), 1.0);
}`;

const MERGE = /* glsl */ `
varying vec2 vUv; uniform sampler2D tScene, tClouds, tDepth, tAo; uniform vec2 uLow; uniform float uAo;
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  float d = texture2D(tDepth, vUv).r;
  float ao = mix(1.0, texture2D(tAo, vUv).r, uAo * smoothstep(420.0, 160.0, d));
  c *= mix(vec3(ao), vec3(1.0), clamp(dot(c, vec3(0.12)), 0.0, 0.5));
  vec2 g = vUv * uLow - 0.5, f = fract(g), base = (floor(g) + 0.5) / uLow;
  vec4 s = vec4(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1);
    vec2 uv = base + o / uLow;
    float ld = texture2D(tDepth, uv).r;
    float k = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) + 0.001;
    k *= 1.0 / (0.02 + abs(min(ld, 5000.0) - min(d, 5000.0)) / min(min(ld, d), 5000.0));
    s += texture2D(tClouds, uv) * k; w += k;
  }
  s /= w;
  gl_FragColor = vec4(c * (1.0 - s.a) + s.rgb, 1.0);
}`;

const PREFILTER = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;
vec3 tap(vec2 o) { vec3 c = min(texture2D(tMap, vUv + o * uTexel).rgb, vec3(28.0)); return c / (1.0 + max(c.r, max(c.g, c.b))); }
void main() {
  vec3 c = tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1));
  c *= 0.25; c = c / max(1.0 - max(c.r, max(c.g, c.b)), 0.03);
  float b = max(c.r, max(c.g, c.b));
  float k = max(b - 1.05, 0.0); k = max(k, pow(clamp(b - 0.70, 0.0, 0.7), 2.0) * 0.35);
  gl_FragColor = vec4(c * k / max(b, 0.001), 1.0);
}`;

const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 0.125;
  for (int i = 0; i < 4; i++) {
    vec2 s = vec2(i & 1, i >> 1) * 2.0 - 1.0;
    c += texture2D(tMap, vUv + s * uTexel).rgb * 0.125;
    c += texture2D(tMap, vUv + s * uTexel * 2.0).rgb * 0.03125;
  }
  c += (texture2D(tMap, vUv + vec2(2, 0) * uTexel).rgb + texture2D(tMap, vUv - vec2(2, 0) * uTexel).rgb
      + texture2D(tMap, vUv + vec2(0, 2) * uTexel).rgb + texture2D(tMap, vUv - vec2(0, 2) * uTexel).rgb) * 0.0625;
  gl_FragColor = vec4(c, 1.0);
}`;

const UP = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uGain;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 4.0;
  c += (texture2D(tMap, vUv + vec2(1, 0) * uTexel).rgb + texture2D(tMap, vUv - vec2(1, 0) * uTexel).rgb
      + texture2D(tMap, vUv + vec2(0, 1) * uTexel).rgb + texture2D(tMap, vUv - vec2(0, 1) * uTexel).rgb) * 2.0;
  for (int i = 0; i < 4; i++) c += texture2D(tMap, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uTexel).rgb;
  gl_FragColor = vec4(c / 16.0 * uGain, 1.0);
}`;

const SHAFTS = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap, tDepth; uniform vec2 uSun; uniform float uAspect;
void main() {
  vec2 delta = (uSun - vUv) / 36.0 * 0.92;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 uv = vUv + delta * j; vec3 s = vec3(0.0); float w = 1.0;
  for (int i = 0; i < 36; i++) {
    vec2 q = clamp(uv, 0.001, 0.999);
    float sky = step(5000.0, texture2D(tDepth, q).r);
    vec2 e = (q - uSun) * vec2(uAspect, 1.0);
    s += min(texture2D(tMap, q).rgb, vec3(5.0)) * sky * exp(-dot(e, e) * 9.0) * w;
    w *= 0.968; uv += delta;
  }
  gl_FragColor = vec4(s / 36.0, 1.0);
}`;

const FINAL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap, tBloom, tShafts;
uniform vec3 uShadowTint, uLightTint, uTint; uniform vec2 uCenter;
uniform float uExposure, uSaturation, uContrast, uBloom, uShafts, uRush, uTime, uAspect, uVignette, uFade;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 curve(vec3 x) {
  const float a = 1.0, m = 0.22, l = 0.40, c = 1.28;
  float l0 = (1.0 - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a / (1.0 - S1);
  vec3 w0 = 1.0 - smoothstep(vec3(0.0), vec3(m), x), w2 = step(vec3(m + l0), x), w1 = 1.0 - w0 - w2;
  vec3 T = m * pow(max(x, 0.0) / m, vec3(c));
  vec3 S = 1.0 - (1.0 - S1) * exp(-C2 * (x - S0));
  return T * w0 + (m + a * (x - m)) * w1 + S * w2;
}
void main() {
  vec2 v = vUv - uCenter;
  float r = length(v * vec2(uAspect, 1.0));
  float pull = uRush * smoothstep(0.30, 1.1, r) * 0.055;
  vec3 c = vec3(0.0), wsum = vec3(0.0);
  float j = hash(gl_FragCoord.xy + fract(uTime) * 61.0);
  for (int i = 0; i < 9; i++) {
    float k = (float(i) + j) / 9.0;
    vec3 w = vec3(1.0 + 0.8 * (1.0 - k), 1.0, 1.0 + 0.8 * k);
    c += texture2D(tMap, vUv - v * (pull + uRush * 0.003 * r) * k).rgb * w; wsum += w;
  }
  c /= wsum;
  c += texture2D(tBloom, vUv).rgb * uBloom + texture2D(tShafts, vUv).rgb * uShafts;
  c = c * uExposure + uTint;
  float vig = 1.0 - uVignette * smoothstep(0.35, 1.25, r);
  c *= vig;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(lum), c, uSaturation), 0.0);
  c *= mix(uShadowTint, uLightTint, smoothstep(0.05, 0.75, lum));
  c = 0.18 * pow(c / 0.18, vec3(uContrast));
  c = clamp(curve(c), 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c += (hash(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0) - 0.5) * 0.018;
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

// Edge smoothing on the finished picture. MSAA alone cannot fix rock against an HDR sky,
// because the bright side wins the average. A light sharpen restores texture detail.
const SMOOTH = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec3 m = texture2D(tMap, vUv).rgb;
  vec3 n = texture2D(tMap, vUv + vec2(0, 1) * uTexel).rgb, s = texture2D(tMap, vUv - vec2(0, 1) * uTexel).rgb;
  vec3 e = texture2D(tMap, vUv + vec2(1, 0) * uTexel).rgb, w = texture2D(tMap, vUv - vec2(1, 0) * uTexel).rgb;
  float lm = luma(m), ln = luma(n), ls = luma(s), le = luma(e), lw = luma(w);
  float lo = min(lm, min(min(ln, ls), min(le, lw))), hi = max(lm, max(max(ln, ls), max(le, lw))), range = hi - lo;
  if (range < max(0.045, hi * 0.11)) {
    vec3 sharp = m + (m * 4.0 - n - s - e - w) * 0.10;
    gl_FragColor = vec4(clamp(sharp, min(m, min(min(n, s), min(e, w))), max(m, max(max(n, s), max(e, w)))), 1.0);
    return;
  }
  float nw = luma(texture2D(tMap, vUv + vec2(-1, 1) * uTexel).rgb), ne = luma(texture2D(tMap, vUv + uTexel).rgb);
  float sw = luma(texture2D(tMap, vUv - uTexel).rgb), se = luma(texture2D(tMap, vUv + vec2(1, -1) * uTexel).rgb);
  float horz = abs(nw + ne - 2.0 * ln) + 2.0 * abs(lw + le - 2.0 * lm) + abs(sw + se - 2.0 * ls);
  float vert = abs(nw + sw - 2.0 * lw) + 2.0 * abs(ln + ls - 2.0 * lm) + abs(ne + se - 2.0 * le);
  bool isH = vert >= horz;
  float l1 = isH ? ls : lw, l2 = isH ? ln : le;
  float g1 = abs(l1 - lm), g2 = abs(l2 - lm);
  vec2 stepDir = (isH ? vec2(0, uTexel.y) : vec2(uTexel.x, 0)) * (g1 >= g2 ? -1.0 : 1.0);
  float avg = 0.5 * ((g1 >= g2 ? l1 : l2) + lm), grad = 0.25 * max(g1, g2);
  vec2 along = isH ? vec2(uTexel.x, 0) : vec2(0, uTexel.y), base = vUv + stepDir * 0.5;
  float d1 = 0.0, d2 = 0.0, e1 = 0.0, e2 = 0.0; bool done1 = false, done2 = false;
  for (int i = 0; i < 9; i++) {
    float hop = i < 4 ? 1.0 : 2.0;
    if (!done1) { d1 += hop; e1 = luma(texture2D(tMap, base - along * d1).rgb) - avg; done1 = abs(e1) >= grad; }
    if (!done2) { d2 += hop; e2 = luma(texture2D(tMap, base + along * d2).rgb) - avg; done2 = abs(e2) >= grad; }
    if (done1 && done2) break;
  }
  bool near1 = d1 < d2; float endE = near1 ? e1 : e2;
  float off = (endE < 0.0) != (lm - avg < 0.0) ? 0.5 - min(d1, d2) / (d1 + d2) : 0.0;
  float sub = clamp(abs((2.0 * (ln + ls + le + lw) + nw + ne + sw + se) / 12.0 - lm) / range, 0.0, 1.0);
  sub = sub * sub * (3.0 - 2.0 * sub); off = max(off, sub * sub * 0.6);
  gl_FragColor = vec4(texture2D(tMap, vUv + stepDir * off).rgb, 1.0);
}`;

export const QUALITY = {
  high: { scale: 1, samples: 4, cloud: 0.5, steps: 56, shadow: 3072, ao: 1, grass: 1 },
  medium: { scale: 0.85, samples: 4, cloud: 0.42, steps: 44, shadow: 2048, ao: 1, grass: 0.6 },
  low: { scale: 0.68, samples: 0, cloud: 0.34, steps: 34, shadow: 2048, ao: 0, grass: 0.3 },
};

export class Pipeline {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera });
    renderer.autoClear = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.info.autoReset = false;
    this.clouds = new CloudSea();
    this.depthPass = new Pass(LINEAR_DEPTH, { tDepth: null, uInvProj: camera.projectionMatrixInverse });
    this.aoPass = new Pass(OCCLUSION, { tDepth: null, uInvProj: camera.projectionMatrixInverse, uTexel: new THREE.Vector2(), uScale: 1, uFrame: 0 });
    this.aoBlur = new Pass(OCC_BLUR, { tAo: null, tDepth: null, uTexel: new THREE.Vector2() });
    this.merge = new Pass(MERGE, { tScene: null, tClouds: null, tDepth: null, tAo: null, uLow: new THREE.Vector2(), uAo: 1 });
    this.prefilter = new Pass(PREFILTER, { tMap: null, uTexel: new THREE.Vector2() });
    this.down = new Pass(DOWN, { tMap: null, uTexel: new THREE.Vector2() });
    this.up = new Pass(UP, { tMap: null, uTexel: new THREE.Vector2(), uGain: 1 }, { blending: THREE.AdditiveBlending, transparent: true });
    this.shafts = new Pass(SHAFTS, { tMap: null, tDepth: null, uSun: new THREE.Vector2(), uAspect: 1 });
    this.final = new Pass(FINAL, {
      tMap: null, tBloom: null, tShafts: null, uCenter: new THREE.Vector2(0.5, 0.5),
      uShadowTint: new THREE.Vector3(1, 1, 1), uLightTint: new THREE.Vector3(1, 1, 1), uTint: new THREE.Vector3(),
      uExposure: 1, uSaturation: 1, uContrast: 1, uBloom: 0.16, uShafts: 0.5, uRush: 0, uTime: 0, uAspect: 1, uVignette: 0.32, uFade: 1,
    });
    this.smooth = new Pass(SMOOTH, { tMap: null, uTexel: new THREE.Vector2() });
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.white.needsUpdate = true;
    this.quality = QUALITY.high;
    this.dynamic = 1;
    this.rush = 0;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this._sun = new THREE.Vector3();
  }

  setQuality(q) {
    this.quality = q;
    this.clouds.setQuality(q.steps);
    this.resize();
  }

  setMood(mood) {
    this.clouds.setMood(mood);
    this.sunDir.fromArray(mood.sunDir);
    const u = this.final.uniforms;
    u.uExposure.value = mood.exposure;
    u.uSaturation.value = mood.saturation;
    u.uContrast.value = mood.contrast;
    u.uShadowTint.value.fromArray(mood.shadowTint);
    u.uLightTint.value.fromArray(mood.lightTint);
    this.shaftPower = mood.rays;
  }

  resize(width = innerWidth, height = innerHeight) {
    const { renderer, quality: q } = this;
    const pr = Math.min(devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(pr);
    renderer.setSize(width, height);
    const w = Math.max(320, Math.round(width * pr * q.scale * this.dynamic));
    const h = Math.max(180, Math.round(height * pr * q.scale * this.dynamic));
    if (this.w === w && this.h === h && this.samples === q.samples && this.cloudScale === q.cloud) return;
    Object.assign(this, { w, h, samples: q.samples, cloudScale: q.cloud });
    for (const t of [this.a, this.b, this.ldr, this.linear, this.ao, this.ao2, this.rays, ...(this.mips ?? [])]) t?.dispose();
    this.depthTexture?.dispose();
    this.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.a = target(w, h, { depthBuffer: true, depthTexture: this.depthTexture, samples: q.samples });
    this.b = target(w, h, { depthBuffer: true, depthTexture: this.depthTexture });
    this.linear = target(w, h, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.ldr = target(w, h, { type: THREE.UnsignedByteType });
    this.smooth.uniforms.uTexel.value.set(1 / w, 1 / h);
    const aw = Math.round(w / 2), ah = Math.round(h / 2);
    this.ao = target(aw, ah, { type: THREE.UnsignedByteType });
    this.ao2 = target(aw, ah, { type: THREE.UnsignedByteType });
    this.rays = target(w / 4, h / 4);
    this.mips = [];
    for (let i = 1; i <= 6; i++) this.mips.push(target(w / 2 ** i, h / 2 ** i));
    const cw = Math.round(w * q.cloud), ch = Math.round(h * q.cloud);
    this.clouds.setSize(cw, ch);
    this.aoPass.uniforms.uTexel.value.set(1 / aw, 1 / ah);
    this.aoBlur.uniforms.uTexel.value.set(1 / aw, 1 / ah);
    this.merge.uniforms.uLow.value.set(cw, ch);
    this.final.uniforms.uAspect.value = this.shafts.uniforms.uAspect.value = w / h;
  }

  // Trades resolution for frame rate in small steps, so a slow GPU stays playable.
  adapt(frameMs, budgetMs) {
    this.avg = (this.avg ?? frameMs) * 0.96 + frameMs * 0.04;
    this.hold = (this.hold ?? 90) - 1;
    if (this.hold > 0) return;
    let next = this.dynamic;
    if (this.avg > budgetMs * 1.18) next = Math.max(0.5, this.dynamic - 0.08);
    else if (this.avg < budgetMs * 0.62 && this.dynamic < 1) next = Math.min(1, this.dynamic + 0.05);
    if (next !== this.dynamic) {
      this.dynamic = next;
      this.resize();
    }
    this.hold = 90;
  }

  render(time) {
    const { renderer, scene, camera } = this;
    renderer.info.reset();
    camera.updateMatrixWorld();

    camera.layers.set(0);
    // Every other frame is enough: the map and its matrix stay in step, and it halves the cost.
    this.tick = (this.tick ?? 0) + 1;
    renderer.shadowMap.needsUpdate = this.tick % 2 === 1;
    renderer.setRenderTarget(this.a);
    renderer.clear();
    renderer.render(scene, camera);

    this.depthPass.uniforms.tDepth.value = this.depthTexture;
    this.depthPass.render(renderer, this.linear);
    const depth = this.linear.texture;

    let ao = this.white;
    if (this.quality.ao) {
      this.aoPass.uniforms.tDepth.value = this.aoBlur.uniforms.tDepth.value = depth;
      this.aoPass.uniforms.uScale.value = 0.5 * camera.projectionMatrix.elements[5];
      this.aoPass.render(renderer, this.ao);
      this.aoBlur.uniforms.tAo.value = this.ao.texture;
      this.aoBlur.render(renderer, this.ao2);
      ao = this.ao2.texture;
    }

    const m = this.merge.uniforms;
    m.tClouds.value = this.clouds.render(renderer, camera, depth);
    m.tScene.value = this.a.texture;
    m.tDepth.value = depth;
    m.tAo.value = ao;
    this.merge.render(renderer, this.b);

    camera.layers.set(FX_LAYER);
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(this.b);
    renderer.render(scene, camera);
    camera.layers.set(0);

    this.#bloom();
    this.#shafts(depth);

    const f = this.final.uniforms;
    f.tMap.value = this.b.texture;
    f.tBloom.value = this.mips[0].texture;
    f.tShafts.value = this.rays.texture;
    f.uTime.value = time % 100;
    f.uRush.value = this.rush;
    this.final.render(renderer, this.ldr);
    this.smooth.uniforms.tMap.value = this.ldr.texture;
    this.smooth.render(renderer, null);
  }

  #bloom() {
    const { renderer, mips } = this;
    const texel = (pass, t) => pass.uniforms.uTexel.value.set(1 / t.width, 1 / t.height);
    this.prefilter.uniforms.tMap.value = this.b.texture;
    texel(this.prefilter, this.b);
    this.prefilter.render(renderer, mips[0]);
    for (let i = 1; i < mips.length; i++) {
      this.down.uniforms.tMap.value = mips[i - 1].texture;
      texel(this.down, mips[i - 1]);
      this.down.render(renderer, mips[i]);
    }
    for (let i = mips.length - 1; i > 0; i--) {
      this.up.uniforms.tMap.value = mips[i].texture;
      this.up.uniforms.uGain.value = 0.9;
      texel(this.up, mips[i]);
      this.up.render(renderer, mips[i - 1]);
    }
  }

  #shafts(depth) {
    const s = this._sun.copy(this.sunDir).multiplyScalar(1000).add(this.camera.position).project(this.camera);
    const facing = this.camera.getWorldDirection(_dir).dot(this.sunDir);
    const edge = Math.max(Math.abs(s.x), Math.abs(s.y));
    const power = facing > 0 ? this.shaftPower * Math.min(1, Math.max(0, 1.9 - edge)) : 0;
    this.final.uniforms.uShafts.value = power;
    if (power <= 0) return;
    const u = this.shafts.uniforms;
    u.tMap.value = this.b.texture;
    u.tDepth.value = depth;
    u.uSun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5);
    this.shafts.render(this.renderer, this.rays);
  }
}

const _dir = new THREE.Vector3();

// Transparent objects draw after the clouds, so they need their own layer.
export function routeLayers(root) {
  root.traverse((o) => {
    const mats = [].concat(o.material ?? []);
    if (mats.length && mats.every((m) => m.transparent)) o.layers.set(FX_LAYER);
    if (o.isLight) o.layers.enable(FX_LAYER);
  });
  return root;
}
