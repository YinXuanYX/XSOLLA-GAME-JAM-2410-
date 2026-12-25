import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { cloudVolume, detailTexture } from '../../../render/textures.js';
import { Pass, target } from '../../../render/pass.js';
import { made } from '../../../core/made.js';
import { worley3 } from '../../../core/noise.js';
import { EMBER_GLSL, LAVA } from './lava.js';

const FRAG = /* glsl */ `
precision highp sampler3D;
varying vec3 vDir; varying vec2 vUv;
uniform sampler2D tDetail; uniform sampler3D tVolume;
uniform vec3 uEye, uVent, uHole; uniform vec4 uBolt; uniform float uSteps, uRage, uAbove;
${SKY_GLSL}${EMBER_GLSL}
const float TALL = 2700.0, WIDE = 2500.0, HIGH = 2500.0;
vec2 spine(float h) { float k = h / 1000.0; return vec2(95.0, 60.0) * k * k; }
float girth(float h) { return (112.0 + h * 0.24 + 560.0 * smoothstep(750.0, 2300.0, h) + 50.0 * exp(-h / 130.0)) * (1.0 + 0.34 * uRage); }

float puff(vec3 q, float lod) {
  float h = q.y, r = girth(h), t = uClock.x;
  float skin = length(q.xz - spine(h)) - r;
  if (skin > r * 0.9) return -skin;
  // A few great billows carry the shape. The small ones only roughen them.
  vec3 s = q * vec3(0.00118, 0.00098, 0.00118); s.y -= t * 0.0062;
  float big = textureLod(tVolume, s, lod).r;
  float mid = textureLod(tVolume, q * 0.0034 + vec3(0.2, -t * 0.012, 0.6), lod).r;
  float tiny = textureLod(tVolume, q * 0.0130 + vec3(0.0, -t * 0.026, 0.0), lod).g;
  float lump = min(r, 360.0);
  return -skin + (big - 0.56) * lump * 2.1 + (mid - 0.58) * lump * 0.42 + (tiny - 0.58) * lump * 0.11;
}
float boltAt(float h, float seed) {
  return (texture2D(tDetail, vec2(h * 0.0011 + seed, seed * 3.1)).r - 0.5) * 260.0 + (texture2D(tDetail, vec2(h * 0.0036, seed * 1.7)).r - 0.5) * 70.0 + (texture2D(tDetail, vec2(h * 0.012, seed * 2.9)).b - 0.5) * 9.0;
}

void main() {
  #if defined(PANORAMA)
    float spin = (vUv.x - 0.5) * 6.2831853, rise = vUv.y * vUv.y;
    vec3 d = vec3(sin(spin) * sqrt(1.0 - rise * rise), rise, cos(spin) * sqrt(1.0 - rise * rise));
  #elif defined(PORTRAIT)
    vec3 d = normalize(uVent + vec3((vUv.x - 0.5) * WIDE, vUv.y * HIGH - 60.0, 0.0) - uEye);
  #else
    vec3 d = normalize(vDir);
  #endif
  float up = max(d.y, 0.0), t = uClock.x;
  vec3 c = skyBase(d);
  float side = max(dot(normalize(vec3(d.x, 0.0001, d.z)), normalize(vec3(uVent.x - uEye.x, 0.0, uVent.z - uEye.z))), 0.0);

  // Ash ceiling, torn open where the last daylight falls in.
  vec2 p = d.xz / (up + 0.13), wind = vec2(t * 0.0021, t * 0.0009);
  float n1 = texture2D(tDetail, p * 0.050 + wind).r;
  float n2 = texture2D(tDetail, p * 0.121 + (n1 - 0.5) * 0.16 + wind * 1.7).r;
  float gap = dot(d, uHole) + (n1 - 0.5) * 0.22 + (n2 - 0.5) * 0.15;
    float n3 = texture2D(tDetail, p * 0.33 + (n2 - 0.5) * 0.20 + wind * 3.0).r, n4 = texture2D(tDetail, p * 0.95 + (n3 - 0.5) * 0.16 + wind * 5.0).r;
    float body = n1 * 0.40 + n2 * 0.31 + n3 * 0.19 + n4 * 0.10;
    vec2 toward = normalize(uHole.xz / (uHole.y + 0.13) - p) * 0.24;
    float lee = texture2D(tDetail, (p + toward) * 0.121 + (n1 - 0.5) * 0.16 + wind * 1.7).r * 0.5 + texture2D(tDetail, (p + toward * 0.4) * 0.33 + (n2 - 0.5) * 0.2 + wind * 3.0).r * 0.3;
    float relief = (n2 * 0.5 + n3 * 0.3) - lee;
    float cover = (1.0 - smoothstep(0.875, 0.965, gap + (n3 - 0.5) * 0.11)) * (1.0 - uAbove);
    vec3 ash = mix(vec3(0.016, 0.017, 0.023), vec3(0.082, 0.083, 0.098), smoothstep(0.36, 0.64, body));
    float silver = smoothstep(0.50, 0.86, gap);
    ash += vec3(0.31, 0.36, 0.46) * (silver * silver * 0.50 + 0.030) * clamp(0.45 + relief * 5.0, 0.0, 1.6);
    ash += vec3(1.0, 0.22, 0.045) * smoothstep(0.62, 0.36, body) * (exp(-up * 4.6) * (0.20 + 0.75 * pow(side, 3.0)) + 0.034 + uRage * (0.10 + 0.55 * exp(-up * 2.2) * (0.35 + 0.65 * side)));
    ash += uClock.y * vec3(0.55, 0.60, 0.95) * pow(side, 6.0) * (0.3 + body) * exp(-abs(up - 0.35) * 3.0);
    float wisp = smoothstep(0.50, 0.70, n2 * 0.35 + n3 * 0.40 + n4 * 0.25) * (1.0 - cover) * (1.0 - uAbove);
    c = mix(c, vec3(0.15, 0.165, 0.20) + vec3(0.26, 0.31, 0.40) * clamp(0.4 + relief * 5.0, 0.0, 1.2), wisp * 0.75);
    c = mix(c, ash, cover * smoothstep(-0.01, 0.085, d.y + (n2 - 0.5) * 0.05));
  c += vec3(0.95, 0.24, 0.05) * exp(-abs(d.y) * 13.0) * (0.10 + 0.50 * pow(side, 5.0)) * (1.0 + 1.4 * uRage) * (1.0 - uAbove);
  // Over the ash: clean air, the low sun, and ice cloud that still catches it.
  if (uAbove > 0.0) {
    float mu = max(dot(d, uSunDir), 0.0), high = smoothstep(0.02, 0.22, d.y);
    vec2 q = d.xz / (up + 0.10); float veil = smoothstep(0.46, 0.80, texture2D(tDetail, vec2(q.x * 0.30 + q.y * 0.10, q.y * 0.055) + n1 * 0.12 + wind).r * 0.6 + n3 * 0.42);
    c = mix(c, uAirGlow * (0.42 + 1.1 * pow(mu, 5.0)) + uMid * 0.75, veil * high * 0.55 * uAbove);
    c += (uSunCol * smoothstep(0.99945, 0.99975, mu) * 5.0 + uAirGlow * (pow(mu, 700.0) * 2.4 + pow(mu, 40.0) * 0.55)) * uAbove;
  }

  #ifndef PANORAMA
  // The eruption column.
  vec4 portrait = vec4(0.0);
  vec3 o = uEye - uVent;
  vec2 q = d.xz; float a = dot(q, q);
  vec2 axis = spine(700.0);
  float b = dot(o.xz - axis, q), far = b * b - a * (dot(o.xz - axis, o.xz - axis) - 1150.0 * 1150.0);
  if (far > 0.0 && b < 0.0) {
    float s = sqrt(far), t0 = max((-b - s) / a, 0.0), t1 = (-b + s) / a;
    if (abs(d.y) > 0.0001) { float y0 = -o.y / d.y, y1 = (TALL - o.y) / d.y; t0 = max(t0, min(y0, y1)); t1 = min(t1, max(y0, y1)); }
    if (t1 > t0) {
      vec3 col = vec3(0.0); float alpha = 0.0, rise = 0.0;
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
            float near = exp(-w.y / (230.0 + 330.0 * uRage)), k = 1.0 - exp(-dn * 0.055);
            vec3 lit = vec3(0.017, 0.016, 0.019) + vec3(0.110, 0.122, 0.150) * open * open;
            lit += vec3(1.0, 0.27, 0.055) * under * under * (near * 2.6 + exp(-w.y / 900.0) * (0.34 + 0.9 * uRage)) * (1.0 - 0.80 * uAbove);
            lit += ember(0.92 * near * near) * 0.45 * (1.0 - 0.90 * uAbove) + uAbove * (uSunCol * 0.075 * clamp((dn - puff(w + uSunDir * r * 0.30, 1.0)) / (r * 0.30) * 0.9 + 0.25, 0.0, 1.2) + uMid * 0.07);
            vec3 z = w - vec3(uBolt.x, uBolt.y, uBolt.z);
            lit += vec3(0.62, 0.60, 1.0) * uBolt.w * (1.1 * exp(-dot(z, z) / 90000.0) + 0.06);
            col += lit * k * (1.0 - alpha); rise += w.y * k * (1.0 - alpha); alpha += k * (1.0 - alpha);
            x += small * 0.8;
          } else x += max(-dn * 0.55, small);
        }
      // The top thins out into the ash it feeds.
      float thin = 1.0 - smoothstep(1000.0, 2350.0, rise / max(alpha, 0.001)) * 0.94;
      col *= thin; alpha *= thin;
      float haze = 0.30 - 0.14 * uAbove;
      vec3 air = skyBase(normalize(vec3(d.x, up * 0.45, d.z)));
      portrait = vec4(col / max(alpha, 0.001) * (1.0 - haze) + air * haze, alpha);
      c = mix(c, portrait.rgb, alpha);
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
  #endif
  gl_FragColor = vec4(min(c, vec3(18.0)), 1.0);
  #ifdef PORTRAIT
    gl_FragColor = vec4(portrait.rgb, portrait.a * smoothstep(0.99, 0.52, vUv.y) * smoothstep(0.5, 0.42, abs(vUv.x - 0.5)));
  #endif
}`;

// Phones look at two pictures of the same sky: a panorama without the eruption, and the eruption on its
// own card so it still grows as you fly toward it.
const PLAIN = /* glsl */ `
varying vec3 vDir; uniform sampler2D tPanorama; uniform vec3 uClock, uHorizon, uMid, uZenith, uSunDir, uAirGlow; uniform float uRage, uAbove;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = texture2D(tPanorama, vec2(0.5 + atan(d.x, d.z) * 0.15915494, sqrt(max(d.y, 0.0)))).rgb;
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  c = mix(c, vec3(0.72, 0.120, 0.028) * (0.30 + 2.4 * dot(c, vec3(0.4))), uRage * (0.45 + 0.45 * exp(-max(d.y, 0.0) * 3.0)));
  float h = max(d.y, 0.0), mu = max(dot(d, uSunDir), 0.0);
  vec3 clear = mix(mix(uHorizon, uMid, smoothstep(0.0, 0.24, h)), uZenith, smoothstep(0.14, 0.8, h)) + uAirGlow * (0.44 * pow(mu, 7.0) + 0.9 * pow(mu, 90.0)) + smoothstep(0.9994, 0.9998, mu);
  c = mix(c, clear, uAbove);
  gl_FragColor = vec4(c + uClock.y * 0.10 + dither * 0.006, 1.0);
}`;

// The clouds' noise takes a phone seconds to work out, and one picture of the plume does not need it that fine.
function smallVolume(n = 32) {
  const data = new Uint8Array(n * n * n * 2);
  for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const big = 1 - worley3((x / n) * 4, (y / n) * 4, (z / n) * 4, 4)[0], small = 1 - worley3((x / n) * 9, (y / n) * 9, (z / n) * 9, 9)[0];
    data[i++] = Math.min(1, Math.max(0, big * 0.62 + small * 0.30)) * 255;
    data[i++] = Math.min(1, Math.max(0, small * 0.9 + 0.05)) * 255;
  }
  const map = new THREE.Data3DTexture(data, n, n, n);
  Object.assign(map, { format: THREE.RGFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  return map;
}

export const puffs = () => made('caldera puffs', smallVolume);

// Drawn over the stock sky at the same depth, so it only ever fills what nothing else covers.
export class EmberSky {
  constructor(vent, hole) {
    this.uniforms = {
      ...ATMOS, tDetail: { value: detailTexture() }, tVolume: { value: null }, uInvViewProj: { value: new THREE.Matrix4() },
      uEye: { value: new THREE.Vector3() }, uVent: { value: vent }, uHole: { value: hole }, uBolt: { value: new THREE.Vector4() }, uSteps: { value: 34 }, uRage: LAVA.uRage, uAbove: LAVA.uAbove,
    };
    const vertexShader = (z) => /* glsl */ `
      uniform mat4 uInvViewProj; uniform vec3 uEye; varying vec3 vDir; varying vec2 vUv;
      void main() { vec4 p = uInvViewProj * vec4(position.xy, 1.0, 1.0); vUv = vec2(0.0); vDir = p.xyz / p.w - uEye; gl_Position = vec4(position.xy, ${z}, 1.0); }`;
    this.full = new THREE.ShaderMaterial({ uniforms: this.uniforms, depthWrite: false, fog: false, fragmentShader: FRAG, vertexShader: vertexShader('1.0') });
    this.pictures = { tPanorama: { value: null }, tPortrait: { value: null } };
    // A hair nearer than the stock sky, and drawn first, so that one is never shaded underneath.
    this.plain = new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, ...this.pictures }, fog: false, fragmentShader: PLAIN, vertexShader: vertexShader('0.999999') });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.full);
    this.mesh.frustumCulled = false;
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, ...this.pictures, uVent: { value: vent }, uRage: LAVA.uRage }, transparent: true, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `
        uniform vec3 uVent; uniform float uRage; varying vec2 vUv;
        void main() {
          vUv = uv; vec3 position = position * vec3(1.0 + 0.45 * uRage, 1.0 + 0.25 * uRage, 1.0); vec2 way = normalize(cameraPosition.xz - uVent.xz);
          gl_Position = projectionMatrix * viewMatrix * vec4(uVent + vec3(way.y * position.x * 2500.0, position.y * 2500.0 - 60.0, -way.x * position.x * 2500.0), 1.0);
        }`,
      fragmentShader: 'varying vec2 vUv; uniform sampler2D tPortrait; uniform vec3 uClock; uniform float uRage; void main() { vec4 c = texture2D(tPortrait, vUv); float low = 1.0 - vUv.y; vec3 k = c.rgb / (1.0 + 1.6 * max(c.r - 0.45, 0.0)) * vec3(1.0, 0.92, 0.88); k = mix(k, vec3(1.15, 0.30, 0.055) * (0.10 + 1.7 * k.r * (0.35 + low)), uRage * 0.8); gl_FragColor = vec4(k + uClock.y * vec3(0.5, 0.5, 0.8), c.a); }',
    }));
    this.card.frustumCulled = false;
    this.card.visible = false;
    this.wait = 1.5;
    this.life = 0;
  }

  setQuality(q) {
    this.uniforms.uSteps.value = q.steps >= 80 ? 60 : q.steps >= 56 ? 38 : 26;
    this.mesh.material = q.light ? this.plain : this.full;
    this.mesh.renderOrder = q.light ? 899 : 901;
    this.card.visible = q.light;
    if (!q.light) this.uniforms.tVolume.value = cloudVolume();
  }

  // Two pictures for phones, and the brushes that paint them. See `brushes` in lava.js.
  brushes() { return Object.fromEntries(['PANORAMA', 'PORTRAIT'].map((way) => [way, new Pass(FRAG, this.uniforms, { defines: { [way]: 1 } })])); }

  bake(renderer, brush) { for (const strip of this.strokes(renderer, brush)) void strip; }

  // The same in `fine` strips for whoever plays on meanwhile.
  *strokes(renderer, brush, fine = 1) {
    if (this.pictures.tPanorama.value) return;
    const eye = this.uniforms.uEye.value.clone(), { uVent, uEye, uSteps, tVolume } = this.uniforms, volume = puffs();
    this.maps = [];
    for (const [w, h, way] of [[1024, 256, 'PANORAMA'], [384, 384, 'PORTRAIT']]) {
      const map = target(w, h);
      map.texture.wrapS = way === 'PANORAMA' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      map.scissorTest = true;
      this.maps.push(map);
      for (let i = 0; i < fine; i++) {
        const before = renderer.getRenderTarget();
        eye.copy(uEye.value);
        tVolume.value = volume;
        uSteps.value = 60;
        uEye.value.set(uVent.value.x, uVent.value.y + 260, uVent.value.z + 2600);
        map.scissor.set(0, (i * h) / fine, w, h / fine);
        brush[way].render(renderer, map);
        uEye.value.copy(eye);
        tVolume.value = null;
        renderer.setRenderTarget(before);
        yield;
      }
      map.scissorTest = false;
    }
    volume.dispose();
    this.pictures.tPanorama.value = this.maps[0].texture;
    this.pictures.tPortrait.value = this.maps[1].texture;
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
    for (const mesh of [this.mesh, this.card]) mesh.geometry.dispose();
    for (const material of [this.full, this.plain, this.card.material]) material.dispose();
    for (const map of this.maps ?? []) map.dispose();
  }
}
