import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { cloudVolume, detailTexture } from '../../../render/textures.js';
import { EMBER_GLSL } from './lava.js';

const FRAG = /* glsl */ `
precision highp sampler3D;
varying vec3 vDir;
uniform sampler2D tDetail; uniform sampler3D tVolume;
uniform vec3 uEye, uVent, uHole; uniform vec4 uBolt; uniform float uSteps;
${SKY_GLSL}${EMBER_GLSL}
const float TALL = 2700.0;
vec2 spine(float h) { float k = h / 1000.0; return vec2(95.0, 60.0) * k * k; }
float girth(float h) { return 118.0 + h * 0.20 + 520.0 * smoothstep(850.0, 2300.0, h) + 40.0 * exp(-h / 130.0); }

float puff(vec3 q, float lod) {
  float h = q.y, r = girth(h), t = uClock.x;
  float skin = length(q.xz - spine(h)) - r;
  if (skin > r * 0.9) return -skin;
  vec3 s = q * 0.00155; s.y -= t * 0.0075;
  float big = textureLod(tVolume, s, lod).r;
  float mid = textureLod(tVolume, q * 0.0052 + vec3(0.2, -t * 0.014, 0.6), lod).r;
  float tiny = textureLod(tVolume, q * 0.0165 + vec3(0.0, -t * 0.030, 0.0), lod).g;
  float lump = min(r, 330.0);
  return -skin + (big - 0.58) * lump * 1.5 + (mid - 0.58) * lump * 0.62 + (tiny - 0.58) * lump * 0.15;
}
float boltAt(float h, float seed) {
  return (texture2D(tDetail, vec2(h * 0.0011 + seed, seed * 3.1)).r - 0.5) * 260.0 + (texture2D(tDetail, vec2(h * 0.0036, seed * 1.7)).r - 0.5) * 70.0 + (texture2D(tDetail, vec2(h * 0.012, seed * 2.9)).b - 0.5) * 9.0;
}

void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0), t = uClock.x;
  vec3 c = skyBase(d);
  float side = max(dot(normalize(vec3(d.x, 0.0001, d.z)), normalize(vec3(uVent.x - uEye.x, 0.0, uVent.z - uEye.z))), 0.0);

  // Ash ceiling, torn open where the last daylight falls in.
  vec2 p = d.xz / (up + 0.13), wind = vec2(t * 0.0021, t * 0.0009);
  float n1 = texture2D(tDetail, p * 0.050 + wind).r;
  float n2 = texture2D(tDetail, p * 0.121 + (n1 - 0.5) * 0.16 + wind * 1.7).r;
  float gap = dot(d, uHole) + (n1 - 0.5) * 0.22 + (n2 - 0.5) * 0.15;
  #ifdef LIGHT
    float body = n1 * 0.55 + n2 * 0.45, cover = 1.0 - smoothstep(0.70, 0.93, gap);
    vec3 ash = mix(vec3(0.055, 0.058, 0.075), vec3(0.19, 0.19, 0.22), smoothstep(0.35, 0.66, body));
    ash += vec3(0.75, 0.16, 0.035) * exp(-up * 5.5) * (0.35 + 0.65 * side) * smoothstep(0.68, 0.38, body);
    c = mix(c, ash, cover * smoothstep(0.0, 0.10, d.y) * 0.95);
  #else
    float n3 = texture2D(tDetail, p * 0.33 + (n2 - 0.5) * 0.20 + wind * 3.0).r, n4 = texture2D(tDetail, p * 0.95 + (n3 - 0.5) * 0.16 + wind * 5.0).r;
    float body = n1 * 0.40 + n2 * 0.31 + n3 * 0.19 + n4 * 0.10;
    vec2 toward = normalize(uHole.xz / (uHole.y + 0.13) - p) * 0.24;
    float lee = texture2D(tDetail, (p + toward) * 0.121 + (n1 - 0.5) * 0.16 + wind * 1.7).r * 0.5 + texture2D(tDetail, (p + toward * 0.4) * 0.33 + (n2 - 0.5) * 0.2 + wind * 3.0).r * 0.3;
    float relief = (n2 * 0.5 + n3 * 0.3) - lee;
    float cover = 1.0 - smoothstep(0.80, 0.90, gap + (n3 - 0.5) * 0.09);
    vec3 ash = mix(vec3(0.016, 0.017, 0.023), vec3(0.082, 0.083, 0.098), smoothstep(0.36, 0.64, body));
    float silver = smoothstep(0.50, 0.86, gap);
    ash += vec3(0.30, 0.38, 0.52) * (silver * silver * 0.55 + 0.045) * clamp(0.45 + relief * 5.0, 0.0, 1.6);
    ash += vec3(1.0, 0.22, 0.045) * smoothstep(0.62, 0.36, body) * (exp(-up * 4.6) * (0.16 + 0.75 * pow(side, 3.0)) + 0.028);
    ash += uClock.y * vec3(0.55, 0.60, 0.95) * pow(side, 6.0) * (0.3 + body) * exp(-abs(up - 0.35) * 3.0);
    float wisp = smoothstep(0.50, 0.70, n2 * 0.35 + n3 * 0.40 + n4 * 0.25) * (1.0 - cover);
    c = mix(c, vec3(0.15, 0.165, 0.20) + vec3(0.26, 0.31, 0.40) * clamp(0.4 + relief * 5.0, 0.0, 1.2), wisp * 0.75);
    c = mix(c, ash, cover * smoothstep(-0.01, 0.085, d.y + (n2 - 0.5) * 0.05));
  #endif
  c += vec3(0.95, 0.24, 0.05) * exp(-abs(d.y) * 13.0) * (0.10 + 0.50 * pow(side, 5.0));

  // The eruption column.
  vec3 o = uEye - uVent;
  vec2 q = d.xz; float a = dot(q, q);
  vec2 axis = spine(700.0);
  float b = dot(o.xz - axis, q), far = b * b - a * (dot(o.xz - axis, o.xz - axis) - 1150.0 * 1150.0);
  if (far > 0.0 && b < 0.0) {
    float s = sqrt(far), t0 = max((-b - s) / a, 0.0), t1 = (-b + s) / a;
    if (abs(d.y) > 0.0001) { float y0 = -o.y / d.y, y1 = (TALL - o.y) / d.y; t0 = max(t0, min(y0, y1)); t1 = min(t1, max(y0, y1)); }
    if (t1 > t0) {
      vec3 col = vec3(0.0); float alpha = 0.0;
      #ifdef LIGHT
        float mid = -dot(o.xz - axis, q) / a, h = o.y + d.y * mid; vec3 w = o + d * mid;
        vec2 e = w.xz - spine(h); float r = girth(h), off = dot(e, normalize(vec2(-q.y, q.x))) / r;
        float n = texture2D(tDetail, vec2(off * 0.10, h * 0.00026 - t * 0.0035)).r * 0.6 + texture2D(tDetail, vec2(off * 0.31, h * 0.0008 - t * 0.008)).r * 0.4;
        alpha = smoothstep(1.02, 0.80, abs(off) + (0.5 - n) * 1.0) * smoothstep(TALL, TALL * 0.55, h);
        col = mix(vec3(0.07, 0.065, 0.075), vec3(0.24, 0.23, 0.26), smoothstep(0.32, 0.68, n + off * 0.12)) + vec3(1.0, 0.30, 0.07) * exp(-h / 230.0) * (0.4 + n);
      #else
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float x = t0, small = (t1 - t0) / uSteps * 0.42; x += small * jitter;
        vec3 sun = normalize(vec3(uHole.x, 0.75, uHole.z));
        for (int i = 0; i < 64; i++) {
          if (float(i) >= uSteps || x > t1 || alpha > 0.985) break;
          vec3 w = o + d * x;
          float dn = puff(w, 0.0);
          if (dn > 0.0) {
            float r = girth(w.y), open = clamp((dn - puff(w + sun * r * 0.34, 1.0)) / (r * 0.34) * 0.9 + 0.35, 0.0, 1.3);
            float under = clamp((dn - puff(w - vec3(0.0, r * 0.30, 0.0), 1.0)) / (r * 0.30) * 0.9 + 0.30, 0.0, 1.2);
            float near = exp(-w.y / 210.0), k = (1.0 - exp(-dn * 0.055)) * (1.0 - smoothstep(1050.0, 2500.0, w.y) * 0.93);
            vec3 lit = vec3(0.030, 0.029, 0.034) + vec3(0.20, 0.235, 0.30) * open * open * 0.95;
            lit += vec3(1.0, 0.27, 0.055) * under * (near * 2.4 + exp(-w.y / 900.0) * 0.16);
            lit += ember(0.95 * near * near) * 0.5;
            vec3 z = w - vec3(uBolt.x, uBolt.y, uBolt.z);
            lit += vec3(0.62, 0.60, 1.0) * uBolt.w * (1.1 * exp(-dot(z, z) / 90000.0) + 0.06);
            col += lit * k * (1.0 - alpha); alpha += k * (1.0 - alpha);
            x += small * 0.8;
          } else x += max(-dn * 0.55, small);
        }
      #endif
      float haze = 0.30;
      vec3 air = skyBase(normalize(vec3(d.x, up * 0.45, d.z)));
      c = mix(c, col / max(alpha, 0.001) * (1.0 - haze) + air * haze, alpha);
      if (uBolt.w > 0.01) {
        float mid = -dot(o.xz - axis, q) / a, h = o.y + d.y * mid;
        vec3 w = o + d * mid; float u = dot(w.xz - uBolt.xz, normalize(vec2(-q.y, q.x)));
        float seed = fract(uBolt.y * 0.137 + uBolt.x * 0.071), span = smoothstep(uBolt.y - 520.0, uBolt.y - 380.0, h) * smoothstep(uBolt.y + 420.0, uBolt.y + 300.0, h);
        float l1 = abs(u - boltAt(h, seed)), l2 = abs(u - boltAt(h, seed) - max(0.0, uBolt.y - h) * 0.55 - (boltAt(h, seed + 0.31) - boltAt(uBolt.y, seed + 0.31)));
        float lower = smoothstep(uBolt.y + 5.0, uBolt.y - 10.0, h) * smoothstep(uBolt.y - 330.0, uBolt.y - 180.0, h);
        float line = exp(-l1 / 3.4) + 0.12 * exp(-l1 / 42.0) + lower * (0.55 * exp(-l2 / 2.6) + 0.06 * exp(-l2 / 30.0));
        c += vec3(1.5, 1.45, 2.4) * line * uBolt.w * span * 2.2;
      }
    }
  }
  gl_FragColor = vec4(min(c, vec3(18.0)), 1.0);
}`;

// Drawn over the stock sky at the same depth, so it only ever fills what nothing else covers.
export class EmberSky {
  constructor(vent, hole) {
    this.uniforms = {
      ...ATMOS, tDetail: { value: detailTexture() }, tVolume: { value: cloudVolume() }, uInvViewProj: { value: new THREE.Matrix4() },
      uEye: { value: new THREE.Vector3() }, uVent: { value: vent }, uHole: { value: hole }, uBolt: { value: new THREE.Vector4() }, uSteps: { value: 34 },
    };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthWrite: false, fog: false, fragmentShader: FRAG,
      vertexShader: /* glsl */ `
        uniform mat4 uInvViewProj; uniform vec3 uEye; varying vec3 vDir;
        void main() { vec4 p = uInvViewProj * vec4(position.xy, 1.0, 1.0); vDir = p.xyz / p.w - uEye; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 901;
    this.wait = 1.5;
    this.life = 0;
  }

  setQuality(q) {
    const { material } = this.mesh;
    this.uniforms.uSteps.value = q.steps >= 80 ? 46 : q.steps >= 56 ? 34 : 24;
    if (!!material.defines.LIGHT === !!q.light) return;
    if (q.light) material.defines.LIGHT = 1;
    else delete material.defines.LIGHT;
    material.needsUpdate = true;
  }

  update(dt, camera) {
    const { uBolt, uInvViewProj, uEye } = this.uniforms;
    uInvViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    uEye.value.setFromMatrixPosition(camera.matrixWorld);
    this.life = Math.max(0, this.life - dt);
    if ((this.wait -= dt) < 0) {
      this.wait = 0.9 + Math.random() * 3.6;
      this.life = 0.5;
      uBolt.value.set((Math.random() - 0.5) * 260, 520 + Math.random() * 620, (Math.random() - 0.3) * 200, 0);
      ATMOS.uClock.value[1] = Math.max(ATMOS.uClock.value[1], 0.16);
    }
    uBolt.value.w = this.life > 0 ? (0.3 + 0.7 * Math.abs(Math.sin(this.life * 41))) * Math.min(1, this.life * 4.5) : 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
