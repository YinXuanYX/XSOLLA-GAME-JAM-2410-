import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { Pass } from '../../../render/pass.js';
import { cloudVolume } from '../../../render/textures.js';

// Towering cumulus, marched once into a panorama when the map opens, then only looked up.
// Longitude runs along u. v holds the height of the view ray, with most of the lines near the horizon.
export const SKY_LOOKUP = /* glsl */ `
uniform sampler2D tSky;
vec2 skyUv(vec3 d) { return vec2(atan(d.x, -d.z) * 0.15915494 + 0.5, sqrt(clamp(d.y / 0.86, 0.0, 1.0))); }
vec4 cloudsAt(vec3 d, float lod) {
  vec2 q = skyUv(d);
  vec4 c = textureLod(tSky, q, lod);
  return c * smoothstep(-0.002, 0.004, d.y);
}`;

const TEETH = /* glsl */ `
float h11(float x) { return fract(sin(x * 127.1 + 11.3) * 43758.5453); }
// Rows of teeth too far away to be worth building, each paler than the one before.
vec4 teeth(float a, float y) {
  vec4 sum = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    float n = float(k), cells = 26.0 + n * 17.0, u = a * 0.15915494 * cells + n * 7.3, top = 0.0, side = 0.0;
    for (int i = -1; i <= 1; i++) {
      float id = floor(u) + float(i), wrap = mod(id, cells), r1 = h11(wrap + n * 40.0), r2 = h11(wrap * 1.7 + n * 13.0), x = (u - id - 0.5 - (r1 - 0.5) * 0.6) / (0.24 + 0.34 * r2);
      float notchy = 0.10 * sin(u * 23.0 + r1 * 30.0) + 0.06 * sin(u * 61.0), h = step(0.22, r2) * (0.35 + 0.65 * h11(wrap * 3.1 + n)) * (1.0 - pow(min(1.0, abs(x)), 3.4)) * (1.0 + notchy);
      if (h > top) { top = h; side = x; }
    }
    top *= 0.082 - n * 0.015;
    // The foot of each row is lost in sea haze.
    float cover = smoothstep(0.0014, -0.0014, y - top) * smoothstep(-0.001, 0.017 - n * 0.002, y) * (1.0 - sum.a);
    float sunward = smoothstep(-0.8, 0.8, side * sign(sin(a - atan(uSunDir.x, -uSunDir.z)) * -1.0));
    vec3 c = mix(mix(vec3(0.075, 0.115, 0.085), vec3(0.27, 0.27, 0.235), sunward * 0.7 + 0.2 * sin(u * 37.0)), uHorizon * 0.96 + uMid * 0.06, 0.50 + n * 0.125 + 0.22 * smoothstep(0.028, 0.0, y));
    sum += vec4(c * cover, cover);
  }
  return sum;
}`;

// `horizon` is GLSL for `vec4 teeth(float a, float y)`: what stands on the skyline at angle `a`, height `y`, premultiplied.
const march = (horizon) => /* glsl */ `
precision highp sampler3D;
varying vec2 vUv; uniform sampler3D tVolume; uniform vec2 uStrip; uniform float uSteps; uniform vec3 uLit, uShade;
${SKY_GLSL}
const float BASE = 640.0, TOP = 5600.0;
float density(vec3 p, float lod) {
  float h = (p.y - BASE) / (TOP - BASE);
  if (h < 0.0 || h > 1.0) return 0.0;
  // Where clouds stand and how tall each one grows.
  float field = textureLod(tVolume, vec3(p.xz * 0.000029 + 0.21, 0.17), 0.0).r * 0.74 + textureLod(tVolume, vec3(p.zx * 0.000071 + 0.37, 0.61), 0.0).r * 0.32;
  // Nothing overhead: every cloud is seen from the side.
  float grow = smoothstep(0.53, 0.80, field) * smoothstep(5400.0, 10500.0, length(p.xz));
  if (grow <= 0.0) return 0.0;
  float tall = mix(0.10, 1.0, pow(grow, 1.6));
  float hull = grow * 1.25 - pow(h / tall, 1.7) * 0.95 - (1.0 - smoothstep(0.0, 0.035, h)) * 0.5;
  if (hull < -0.25) return 0.0;
  float bulk = textureLod(tVolume, p * 0.00031 + vec3(0.0, 0.2, 0.0), lod).r;
  float knots = textureLod(tVolume, p * 0.00092 + bulk * 0.05, lod).r;
  float curls = textureLod(tVolume, p * 0.0033, lod).g;
  float d = hull + (bulk - 0.56) * 1.30 + (knots - 0.55) * 0.85 - (1.0 - curls) * 0.34;
  return clamp(d * 1.9, 0.0, 1.0);
}
${horizon}
void main() {
  vec2 q = vec2(vUv.x, mix(uStrip.x, uStrip.y, vUv.y));
  float a = (q.x - 0.5) * 6.2831853, y = q.y * q.y * 0.86, flatten = sqrt(max(0.0, 1.0 - y * y));
  vec3 d = vec3(sin(a) * flatten, y, -cos(a) * flatten);
  vec4 front = y < 0.09 ? teeth(a, y) : vec4(0.0);
  if (y < 0.004) { gl_FragColor = front; return; }
  float t0 = max(BASE / y, 5200.0 / flatten), t1 = min(TOP / y, 54000.0);
  if (t0 > 50000.0 || t1 < t0) { gl_FragColor = front; return; }
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float t = t0, clear = 1.0, seen = 0.0, weight = 0.0, mu = dot(d, uSunDir), silver = 0.45 * pow(max(mu, 0.0), 5.0) + 1.3 * pow(max(mu, 0.0), 40.0);
  vec3 light = vec3(0.0); bool inside = false;
  // Long strides through clear air, short ones once a cloud is touched.
  for (int i = 0; i < 260; i++) {
    if (float(i) >= uSteps || clear < 0.01 || t > t1) break;
    float fine = 34.0 + t * 0.0034; vec3 p = d * t; float lod = clamp(log2(max(1.0, t / 15000.0)), 0.0, 2.0), here = density(p, lod);
    if (here <= 0.002) { t += inside ? fine * 1.6 : fine * 6.0; if (inside && here <= 0.0) inside = false; continue; }
    if (!inside) { inside = true; t = max(t0, t - fine * (5.0 + jitter * 0.9)); continue; }
    float shade = density(p + uSunDir * 60.0, lod) * 60.0 + density(p + uSunDir * 170.0, lod) * 140.0 + density(p + uSunDir * 420.0, lod) * 320.0 + density(p + uSunDir * 1000.0, lod + 1.0) * 760.0;
    float sun = exp(-shade * 0.0068) * 0.80 + exp(-shade * 0.0012) * 0.20, powder = 1.0 - 0.6 * exp(-here * 3.0);
    float h = (p.y - BASE) / (TOP - BASE), body = 1.0 - exp(-here * fine * 0.011), w = clear * body;
    light += (uLit * sun * powder * (1.0 + silver) + uShade * (0.46 + 0.80 * smoothstep(0.0, 0.35, h))) * w; weight += w; seen += t * w;
    clear *= 1.0 - body;
    t += fine;
  }
  if (weight < 0.004) { gl_FragColor = front; return; }
  light /= weight; seen /= weight;
  // Miles of wet air between here and there.
  float haze = 1.0 - exp(-seen * 0.000042);
  vec3 low = normalize(vec3(d.x, max(d.y, 0.02) * 0.6, d.z));
  light = mix(light, skyBase(low) * 1.03, haze);
  float cover = (1.0 - clear) * smoothstep(52000.0, 30000.0, seen);
  gl_FragColor = front + vec4(light * cover, cover) * (1.0 - front.a);
}`;

function skyBand() {
  const pos = [], idx = [], n = 28, rows = [-0.01, 0.12, 0.34, 0.62];
  for (const y of rows) for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, r = Math.sqrt(1 - y * y); pos.push(Math.sin(a) * r * 50, y * 50, -Math.cos(a) * r * 50); }
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// The marcher dithers its steps. Averaging four by four texels turns that back into smooth cloud.
const SOFTEN = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;
void main() {
  vec4 c = vec4(0.0);
  for (int i = 0; i < 4; i++) c += texture2D(tMap, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uTexel);
  gl_FragColor = c * 0.25;
}`;

export class CloudDome {
  // The shaders it paints with, for whoever wants them ready ahead.
  static brushes(horizon = TEETH) { return [new Pass(march(horizon), { ...ATMOS, tVolume: null, uStrip: new THREE.Vector2(), uSteps: 1, uLit: new THREE.Vector3(), uShade: new THREE.Vector3() }), new Pass(SOFTEN, { tMap: null, uTexel: new THREE.Vector2() })].map(({ material }) => material); }

  constructor(horizon = TEETH) {
    this.horizon = horizon;
    this.volume = cloudVolume();
    this.root = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, tSky: { value: null }, uUnproject: { value: new THREE.Matrix4() } },
      vertexShader: `uniform mat4 uUnproject; varying vec3 vDir;
        void main() {
          #ifdef BAND
            vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w; return;
          #endif
          vec4 p = uUnproject * vec4(position.xy, 1.0, 1.0); vDir = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
      fragmentShader: `varying vec3 vDir; ${SKY_LOOKUP}
        void main() { vec3 d = normalize(vDir); if (d.y < -0.002) discard; gl_FragColor = cloudsAt(d, 0.0); }`,
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.whole = this.root.geometry;
    this.root.frustumCulled = false;
    this.root.renderOrder = 901;
    this.size = 0;
  }

  setQuality(q) {
    // On Low only the strip of sky that holds clouds is drawn.
    this.band ??= skyBand();
    this.root.geometry = q.light ? this.band : this.whole;
    if (Boolean(this.root.material.defines.BAND) !== q.light) { if (q.light) this.root.material.defines.BAND = 1; else delete this.root.material.defines.BAND; this.root.material.needsUpdate = true; }
    this.wide = q.flat ? 1024 : q.light ? 1536 : q.detail ? 4096 : q.samples ? 3072 : 2048;
    this.steps = q.light ? 110 : q.samples ? 250 : 170;
  }

  get texture() { return this.target?.texture ?? null; }

  bake(renderer, mood) { for (const strip of this.strokes(renderer, mood)) void strip; }

  // Paints the panorama one strip at a time. `fine` strips are for whoever plays on meanwhile.
  *strokes(renderer, mood, fine = 1) {
    if (this.size === this.wide) return;
    this.size = this.wide;
    this.target?.dispose();
    const w = this.wide, h = w / 4, strips = Math.max(4, h / 64) * fine, options = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, magFilter: THREE.LinearFilter };
    const raw = new THREE.WebGLRenderTarget(w, h, { ...options, minFilter: THREE.LinearFilter });
    this.target = new THREE.WebGLRenderTarget(w, h, { ...options, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
    const pass = new Pass(march(this.horizon), { ...ATMOS, tVolume: this.volume, uStrip: new THREE.Vector2(), uSteps: this.steps, uLit: new THREE.Vector3(...mood.cloudLit), uShade: new THREE.Vector3(...mood.cloudShade) });
    const soften = new Pass(SOFTEN, { tMap: raw.texture, uTexel: new THREE.Vector2(1 / w, 1 / h) });
    yield [pass.material, soften.material];
    // In strips, so a slow GPU never sits on one long draw.
    for (let i = 0; i < strips; i++) {
      pass.uniforms.uStrip.value.set(i / strips, (i + 1) / strips);
      raw.viewport.set(0, (i * h) / strips, w, h / strips);
      const was = renderer.getRenderTarget();
      pass.render(renderer, raw);
      renderer.setRenderTarget(was);
      yield;
    }
    const was = renderer.getRenderTarget();
    soften.render(renderer, this.target);
    renderer.setRenderTarget(was);
    pass.material.dispose();
    soften.material.dispose();
    raw.dispose();
    this.root.material.uniforms.tSky.value = this.target.texture;
  }

  update(camera) {
    this.root.material.uniforms.uUnproject.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
  }

  dispose() {
    this.target?.dispose();
    this.whole.dispose();
    this.band?.dispose();
    this.root.material.dispose();
  }
}
