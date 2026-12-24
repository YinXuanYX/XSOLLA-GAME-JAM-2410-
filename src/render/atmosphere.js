import * as THREE from 'three';
import { detailTexture } from './textures.js';
import { SEA_Y } from '../core/constants.js';
import { lerp } from '../core/noise.js';

const v3 = (...n) => Float32Array.from(n);
const dir = (azimuthDeg, elevationDeg) => {
  const a = (azimuthDeg * Math.PI) / 180, e = (elevationDeg * Math.PI) / 180;
  return v3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

// Colours are linear HDR. Azimuth 0 is straight ahead (-Z), positive is to the right.
export const MOODS = {
  dawn: {
    sunDir: dir(38, 17), sun: v3(1.0, 0.74, 0.46), sunPower: 4.6,
    zenith: v3(0.050, 0.19, 0.47), mid: v3(0.24, 0.47, 0.66), horizon: v3(0.92, 0.60, 0.44),
    glow: v3(1.0, 0.50, 0.22), glowPower: 1.0,
    hemiSky: v3(0.50, 0.68, 0.95), hemiGround: v3(0.62, 0.46, 0.40), hemiPower: 1.15,
    fogDensity: 0.00078, fogFalloff: 0.0085,
    cloudLit: v3(1.0, 0.84, 0.70), cloudShade: v3(0.36, 0.40, 0.66), cloudCover: 0.50,
    stars: 0, aurora: 0, cirrus: 0.75, moon: 0, overcast: 0,
    exposure: 0.94, saturation: 1.16, contrast: 1.10,
    shadowTint: v3(0.94, 0.99, 1.10), lightTint: v3(1.05, 1.0, 0.94), rays: 0.75,
  },
  storm: {
    sunDir: dir(-32, 9), sun: v3(1.0, 0.56, 0.34), sunPower: 3.4,
    zenith: v3(0.030, 0.040, 0.095), mid: v3(0.085, 0.095, 0.19), horizon: v3(0.27, 0.225, 0.33),
    glow: v3(1.0, 0.44, 0.16), glowPower: 1.25,
    hemiSky: v3(0.42, 0.44, 0.80), hemiGround: v3(0.36, 0.25, 0.34), hemiPower: 1.15,
    fogDensity: 0.00155, fogFalloff: 0.0055,
    cloudLit: v3(0.74, 0.52, 0.50), cloudShade: v3(0.105, 0.115, 0.235), cloudCover: 0.68,
    stars: 0, aurora: 0, cirrus: 0, moon: 0, overcast: 1,
    exposure: 1.12, saturation: 1.10, contrast: 1.08,
    shadowTint: v3(0.93, 0.95, 1.12), lightTint: v3(1.06, 1.0, 0.93), rays: 0.65,
  },
  night: {
    sunDir: dir(-28, 27), sun: v3(0.58, 0.76, 1.0), sunPower: 2.7,
    zenith: v3(0.010, 0.022, 0.070), mid: v3(0.030, 0.085, 0.17), horizon: v3(0.13, 0.30, 0.42),
    glow: v3(0.30, 0.52, 0.72), glowPower: 0.40,
    hemiSky: v3(0.30, 0.52, 0.90), hemiGround: v3(0.20, 0.24, 0.42), hemiPower: 0.95,
    fogDensity: 0.00095, fogFalloff: 0.0075,
    cloudLit: v3(0.46, 0.66, 0.90), cloudShade: v3(0.055, 0.095, 0.20), cloudCover: 0.50,
    stars: 1, aurora: 1, cirrus: 0.25, moon: 1, overcast: 0,
    exposure: 1.25, saturation: 1.12, contrast: 1.05,
    shadowTint: v3(0.92, 0.98, 1.14), lightTint: v3(0.97, 1.0, 1.05), rays: 0.35,
  },
};

// Float32Arrays are passed by reference through three's uniform cloning, so every built-in
// material shares these values and one write updates the whole scene.
export const ATMOS = {
  uSunDir: { value: v3(0, 1, 0) },
  uSunCol: { value: v3(1, 1, 1) },
  uZenith: { value: v3(0, 0, 0) },
  uMid: { value: v3(0, 0, 0) },
  uHorizon: { value: v3(0, 0, 0) },
  uAirGlow: { value: v3(0, 0, 0) },
  uRange: { value: v3(6000, 6500, 0) },
  uFogParams: { value: v3(0.001, 0.008, SEA_Y) },
  uClock: { value: v3(0, 0, 0) }, // time, lightning flash, flash heading
  uOvercast: { value: 0 },
  uFillSky: { value: v3(0, 0, 0) }, uFillGround: { value: v3(0, 0, 0) }, // light from all around, for Low
};

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uZenith, uMid, uHorizon, uAirGlow, uFogParams, uClock, uRange;
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.0);
  float sunSide = max(dot(normalize(vec3(d.x, 0.0001, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
  vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
  c = mix(c, uZenith, smoothstep(0.12, 0.75, h));
  c += uAirGlow * pow(sunSide, 3.0) * exp(-h * 6.5) * 0.34;
  float mu = max(dot(d, uSunDir), 0.0);
  c += uAirGlow * (0.17 * pow(mu, 8.0) + 0.42 * pow(mu, 80.0));
  return c + uClock.y * vec3(0.16, 0.18, 0.32) * (0.35 + 0.65 * exp(-h * 3.0));
}
float airAmount(vec3 origin, vec3 ray) {
  float k = uFogParams.y;
  float dist = length(ray);
  float a = exp(-max(origin.y - uFogParams.z, -20.0) * k);
  float t = ray.y * k;
  float integral = abs(t) > 0.001 ? (1.0 - exp(-t)) / t : 1.0;
  return 1.0 - (1.0 - smoothstep(uRange.x, uRange.y, dist)) * exp(-uFogParams.x * dist * clamp(a * integral, 0.05, 6.0) * smoothstep(0.0, 90.0, dist));
}
vec3 applyAir(vec3 color, vec3 origin, vec3 ray) {
  float f = airAmount(origin, ray);
  vec3 d = normalize(ray);
  d.y = abs(d.y) * 0.45;
  return mix(color, skyBase(normalize(d)), f);
}
`;

// What Low fades into: its own sky (SIMPLE_SKY) in the direction of `d`, without the clouds.
export const LIGHT_AIR_GLSL = /* glsl */ `
uniform vec3 uSunDir, uZenith, uMid, uHorizon, uAirGlow, uClock;
uniform float uOvercast;
vec3 lightAir(vec3 d) {
  float h = max(d.y, 0.0), mu = max(dot(d, uSunDir), 0.0);
  vec3 c = mix(mix(uHorizon, uMid, smoothstep(0.0, 0.24, h)), uZenith, smoothstep(0.14, 0.8, h));
  c = mix(c, vec3(0.11, 0.105, 0.205), uOvercast * smoothstep(0.0, 0.32, h));
  return c + uAirGlow * 0.44 * pow(mu, 7.0) + uClock.y * vec3(0.4, 0.4, 0.7);
}
`;

const SKY = ['uZenith', 'uMid', 'uHorizon', 'uAirGlow'];
let installed = false;

// Replaces three's flat fog with height fog that takes its colour from the sky behind it.
export function installAtmosphere() {
  if (installed) return;
  installed = true;
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vAirView;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vAirView = mvPosition.xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vAirView;\n${SKY_GLSL}\n#endif`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
    gl_FragColor.rgb = applyAir(gl_FragColor.rgb, cameraPosition, vAirView * mat3(viewMatrix));
  #endif`;
  for (const lib of Object.values(THREE.ShaderLib)) Object.assign(lib.uniforms, ATMOS);
}

// Raw ShaderMaterials that use the fog chunks need the shared uniforms added by hand.
export function shareAtmosphere(root) {
  root.traverse?.((o) => {
    for (const m of [].concat(o.material ?? [])) if (m.isShaderMaterial) Object.assign(m.uniforms, ATMOS);
  });
  return root;
}

export function blendMood(a, b, t) {
  const out = {};
  for (const key of Object.keys(a)) {
    out[key] = typeof a[key] === 'number' ? lerp(a[key], b[key], t) : a[key].map((v, i) => lerp(v, b[key][i], t));
  }
  const len = Math.hypot(...out.sunDir) || 1;
  out.sunDir = out.sunDir.map((v) => v / len);
  return out;
}

export class Atmosphere {
  constructor(scene, renderer) {
    installAtmosphere();
    this.scene = scene;
    this.renderer = renderer;
    this.mood = null;
    scene.fog = new THREE.FogExp2(0xffffff, 0.001);

    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.09;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    scene.add(this.sun, this.sun.target, this.hemi);
    this.setShadowQuality(4096, 150);

    this.skyUniforms = {
      ...ATMOS,
      uInvViewProj: { value: new THREE.Matrix4() },
      uEye: { value: new THREE.Vector3() },
      uFeatures: { value: new THREE.Vector4() }, // stars, aurora, cirrus, moon
      uCloudLit: { value: new THREE.Vector3() },
    };
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      depthWrite: false,
      fog: false,
    }));
    this.fullSky = this.sky.material;
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 900;
    scene.add(this.sky);

    this.envScene = new THREE.Scene();
    this.envDome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
      uniforms: ATMOS,
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vD; ${SKY_GLSL}
        void main(){ vec3 d = normalize(vD); vec3 c = skyBase(vec3(d.x, abs(d.y), d.z));
          if (d.y < 0.0) c = mix(c, uHorizon * 0.62 + uMid * 0.3, smoothstep(0.0, -0.3, d.y));
          gl_FragColor = vec4(min(c, vec3(4.0)), 1.0); }`,
    }));
    this.envScene.add(this.envDome);

    this.env = null;
  }

  setLight(q) {
    this.light = q.light;
    if (q.light) {
      this.skyUniforms.tSky ??= { value: bakeSky() };
      this.simpleSky ??= new THREE.ShaderMaterial({
        uniforms: this.skyUniforms, vertexShader: SKY_VERT, fragmentShader: SIMPLE_SKY,
        depthWrite: false, fog: false,
      });
      this.sky.material = this.simpleSky;
      this.scene.environment = null;
      this.env?.dispose();
      this.env = null;
    } else {
      this.sky.material = this.fullSky;
      if (this.mood && !this.env) this.refreshEnvironment();
    }
  }

  setShadowQuality(size, radius) {
    const { shadow } = this.sun;
    this.shadowRadius = radius;
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.set(size, size);
      shadow.map?.dispose();
      shadow.map = null;
    }
    Object.assign(shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: 900 });
    shadow.camera.updateProjectionMatrix();
  }

  setMood(mood, { environment = true } = {}) {
    this.mood = mood;
    ATMOS.uSunDir.value.set(mood.sunDir);
    ATMOS.uSunCol.value.set(mood.sun.map((c) => c * mood.sunPower));
    ATMOS.uZenith.value.set(mood.zenith);
    ATMOS.uMid.value.set(mood.mid);
    ATMOS.uHorizon.value.set(mood.horizon);
    ATMOS.uAirGlow.value.set(mood.glow.map((c) => c * mood.glowPower));
    ATMOS.uFogParams.value.set([mood.fogDensity, mood.fogFalloff, mood.fogBase ?? SEA_Y]);
    this.sun.color.setRGB(...mood.sun);
    this.sun.intensity = mood.sunPower;
    this.hemi.color.setRGB(...mood.hemiSky);
    this.hemi.groundColor.setRGB(...mood.hemiGround);
    this.hemi.intensity = mood.hemiPower;
    ATMOS.uFillSky.value.set(mood.hemiSky.map((c) => c * mood.hemiPower * 0.76));
    ATMOS.uFillGround.value.set(mood.hemiGround.map((c) => c * mood.hemiPower * 0.36));
    this.skyUniforms.uFeatures.value.set(mood.stars, mood.aurora, mood.cirrus, mood.moon);
    this.skyUniforms.uCloudLit.value.fromArray(mood.cloudLit);
    this.skyUniforms.uOvercast.value = mood.overcast;
    if (environment) this.refreshEnvironment();
  }

  refreshEnvironment() {
    if (this.light) return;
    const next = this.#picture();
    this.scene.environment = next.texture;
    this.env?.dispose();
    this.env = next;
  }

  #picture() {
    this.pmrem ??= new THREE.PMREMGenerator(this.renderer);
    return this.pmrem.fromScene(this.envScene, 0.02);
  }

  // What polished things mirror under another mood. Whoever asks for it throws it away.
  environmentOf(mood) {
    if (this.light) return null;
    const held = [...SKY, 'uSunDir', 'uSunCol'].map((key) => [ATMOS[key].value, ATMOS[key].value.slice()]);
    for (const [key, value] of [['uSunDir', mood.sunDir], ['uSunCol', mood.sun.map((c) => c * mood.sunPower)], ['uZenith', mood.zenith], ['uMid', mood.mid], ['uHorizon', mood.horizon], ['uAirGlow', mood.glow.map((c) => c * mood.glowPower)]]) ATMOS[key].value.set(value);
    const picture = this.#picture();
    for (const [value, was] of held) value.set(was);
    return picture;
  }

  flash(amount, heading = ATMOS.uClock.value[2]) {
    ATMOS.uClock.value[1] = Math.max(ATMOS.uClock.value[1], amount);
    ATMOS.uClock.value[2] = heading;
  }

  update(dt, time, camera, focus) {
    ATMOS.uClock.value[0] = time;
    ATMOS.uClock.value[1] *= Math.exp(-dt * 9);
    this.hemi.intensity = this.mood.hemiPower * (1 + ATMOS.uClock.value[1] * 2.2);
    this.skyUniforms.uInvViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    this.skyUniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    this.aimShadow(this.sun, this.mood.sunDir, focus);
  }

  // Shadow map follows the player in whole texels, so edges never crawl.
  aimShadow(sun, [sx, sy, sz], focus) {
    const r = this.shadowRadius;
    if (!sun.shadow.mapSize.x) return;
    const texel = (r * 2) / sun.shadow.mapSize.x;
    const side = _a.set(sz, 0, -sx).normalize();
    const up = _b.set(sx, sy, sz).cross(side).normalize();
    const u = Math.round(focus.dot(side) / texel) * texel - focus.dot(side);
    const v = Math.round(focus.dot(up) / texel) * texel - focus.dot(up);
    sun.target.position.copy(focus).addScaledVector(side, u).addScaledVector(up, v);
    sun.position.copy(sun.target.position).add(_c.set(sx, sy, sz).multiplyScalar(420));
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

const SKY_VERT = /* glsl */ `
uniform mat4 uInvViewProj; uniform vec3 uEye; varying vec3 vDir;
void main() {
  vec4 p = uInvViewProj * vec4(position.xy, 1.0, 1.0);
  vDir = p.xyz / p.w - uEye;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;

const SKY_FRAG = /* glsl */ `
varying vec3 vDir; uniform vec4 uFeatures; uniform vec3 uCloudLit; uniform float uOvercast;
${SKY_GLSL}
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyBase(d);
  float mu = max(dot(d, uSunDir), 0.0);
  float t = uClock.x;
  float up = max(d.y, 0.0);

  if (uFeatures.x > 0.01) {
    vec2 g = vec2(atan(d.x, d.z) * 90.0, asin(clamp(d.y, -1.0, 1.0)) * 90.0);
    vec2 id = floor(g); float r = h21(id);
    vec2 o = fract(g) - 0.5 - (vec2(h21(id + 7.0), h21(id + 13.0)) - 0.5) * 0.7;
    float tw = 0.65 + 0.35 * sin(t * (1.5 + r * 4.0) + r * 80.0);
    float star = smoothstep(0.10 * (0.4 + r), 0.0, length(o)) * step(0.90, r) * tw;
    float band = pow(max(0.0, 1.0 - abs(dot(d, normalize(vec3(0.5, 0.35, 0.3))))), 5.0);
    c += uFeatures.x * smoothstep(0.02, 0.3, d.y) * (vec3(0.75, 0.88, 1.0) * star * 2.4
       + vec3(0.12, 0.14, 0.26) * band * (0.35 + fbm(g * 0.06)) * 0.9);
  }

  if (uFeatures.w > 0.01) {
    vec3 mx = normalize(cross(vec3(0, 1, 0), uSunDir)), my = cross(uSunDir, mx);
    vec2 q = vec2(dot(d, mx), dot(d, my)) / 0.085;
    float r = length(q);
    float disc = smoothstep(1.0, 0.97, r) * step(0.0, dot(d, uSunDir));
    float crater = fbm(q * 2.2 + 4.0) * 0.55 + fbm(q * 6.0) * 0.25;
    float limb = sqrt(max(0.0, 1.0 - r * r));
    c = mix(c, vec3(1.5, 1.72, 1.95) * (0.42 + 0.75 * smoothstep(0.25, 0.65, crater)) * (0.45 + 0.55 * limb), disc * uFeatures.w);
    c += uFeatures.w * vec3(0.32, 0.52, 0.80) * (exp(-max(r - 1.0, 0.0) * 1.3) * 0.26 + exp(-max(r - 1.0, 0.0) * 0.28) * 0.09) * (1.0 - disc);
  } else {
    float disc = smoothstep(0.99955, 0.99978, mu);
    c += uSunCol * disc * 6.0 + uAirGlow * pow(mu, 900.0) * 3.0;
  }

  if (uFeatures.y > 0.01 && d.y > 0.02) {
    vec3 a = vec3(0.0);
    for (int i = 0; i < 22; i++) {
      float hgt = 1.0 + float(i) * 0.055;
      vec2 p = d.xz / (d.y + 0.14) * hgt;
      float wav = sin(p.x * 0.9 + t * 0.06 + fbm(p * 0.7 + t * 0.03) * 4.0);
      float curtain = exp(-abs(p.y * 0.55 + 1.35 + wav * 0.55 + 0.4 * sin(p.x * 0.35)) * 6.5);
      curtain += 0.6 * exp(-abs(p.y * 0.5 + 2.7 + 0.7 * sin(p.x * 0.6 - t * 0.05)) * 5.0);
      float ray = 0.45 + 0.55 * vn(vec2(p.x * 9.0 + t * 0.5, 0.0));
      float k = float(i) / 22.0;
      a += curtain * ray * mix(vec3(0.10, 0.95, 0.55), vec3(0.42, 0.22, 0.95), smoothstep(0.1, 0.9, k)) * (1.0 - k) * 0.085;
    }
    c += a * uFeatures.y * smoothstep(0.02, 0.22, d.y) * 1.5;
  }

  if (d.y > 0.015 && uFeatures.z > 0.01) {
    vec2 p = d.xz / (d.y + 0.09);
    vec2 wind = vec2(t * 0.012, t * 0.004);
    float warp = fbm(p * 0.55 + wind);
    float n = fbm(vec2(p.x * 0.9 + p.y * 0.35, p.y * 0.55) * 1.35 + warp * 1.6 + wind * 2.0);
    float cov = smoothstep(0.47, 0.86, n) * uFeatures.z * smoothstep(0.015, 0.16, d.y);
    vec3 lit = mix(uCloudLit * 0.86 + uHorizon * 0.12, uSunCol * 0.30 + uAirGlow * 0.6, pow(mu, 5.0) * 0.75);
    c = mix(c, lit * (0.72 + 0.4 * smoothstep(0.5, 0.8, n)), cov * 0.62);
  }
  if (uOvercast > 0.01 && d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.16), wind = vec2(t * 0.020, t * 0.007);
    vec2 warp = vec2(fbm(p * 0.55 + wind), fbm(p * 0.55 - wind + 9.0));
    float big = fbm(p * 0.62 + warp * 1.7 + wind), small = fbm(p * 2.1 + warp * 2.4 + wind * 2.0);
    float body = big * 0.72 + small * 0.34;
    float cover = smoothstep(0.045, 0.20, d.y + (big - 0.5) * 0.16) * uOvercast;
    float side = max(dot(normalize(vec3(d.x, 0.0001, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
    float under = smoothstep(0.62, 0.30, body) * exp(-d.y * 3.2);
    vec3 dark = mix(vec3(0.020, 0.026, 0.060), vec3(0.115, 0.115, 0.205), smoothstep(0.34, 0.74, body));
    vec3 deck = dark + uAirGlow * under * pow(side, 2.0) * 0.85 + uHorizon * 0.24 * exp(-d.y * 4.0);
    float strike = pow(max(dot(normalize(vec3(d.x, 0.0001, d.z)), vec3(sin(uClock.z), 0.0, -cos(uClock.z))), 0.0), 9.0) * exp(-abs(d.y - 0.22) * 4.0);
    deck += uClock.y * vec3(0.70, 0.74, 1.15) * (0.10 + strike * 2.2) * (0.25 + smoothstep(0.35, 0.8, body));
    c = mix(c, deck, cover * 0.97);
  }
  gl_FragColor = vec4(min(c, vec3(24.0)), 1.0);
}`;

// Longitude wraps, elevation is linear in the vertical component of the view ray.
// Store independent masks so the endless course can blend weather without rebaking.
function bakeSky() {
  const w = 1024, h = 256, pixels = new Uint8Array(w*h*4);
  const source = detailTexture().image.data;
  let seed = 5;
  for (let x = 0; x < w; x++) {
    const a = x * Math.PI * 2 / w;
    const offset = 0.36 + 0.13 * Math.sin(a*4 + Math.sin(a*7)) + 0.08 * Math.cos(a*13);
    for (let y = 0; y < h; y++) {
      const i = (y*w+x)*4, k = ((y*2)*512 + (x >> 1))*4;
      const v = y / h;
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      pixels[i] = source[k];
      pixels[i+1] = v > 0.08 && seed > 4280000000 ? 255 : 0;
      pixels[i+2] = Math.min(255, (130 + source[(x >> 1)*4+2]) * Math.exp(-Math.abs(v-offset)*12));
      pixels[i+3] = source[k+3];
    }
  }
  const map = new THREE.DataTexture(pixels,w,h);
  map.wrapS = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const SIMPLE_SKY = /* glsl */ `
varying vec3 vDir;
uniform sampler2D tSky;
uniform vec3 uHorizon, uMid, uZenith, uSunDir, uAirGlow, uClock, uCloudLit;
uniform float uOvercast;
uniform vec4 uFeatures;
void main() {
  vec3 d = normalize(vDir);
  float h = max(0.0,d.y);
  vec4 mask = texture2D(tSky,vec2(0.5 + atan(d.x,d.z)*0.15915494,h));
  vec3 c = mix(uHorizon,uMid,smoothstep(0.0,0.24,h));
  c = mix(c,uZenith,smoothstep(0.14,0.8,h));
  c += uFeatures.x * mask.g + mask.b * uFeatures.y * mix(vec3(0.04,0.58,0.45),vec3(0.35,0.12,0.9),h);
  c = mix(c,uCloudLit,smoothstep(0.49,0.84,mask.r)*0.5*uFeatures.z*smoothstep(0.0,0.24,h));
  c = mix(c,vec3(0.04,0.04,0.11) + mask.r*vec3(0.14,0.13,0.19),uOvercast*smoothstep(0.0,0.32,h));
  float mu = max(0.0,dot(d,uSunDir));
  float disc = smoothstep(mix(0.99945,0.9962,uFeatures.w),mix(0.9998,0.9967,uFeatures.w),mu);
  c += uAirGlow * (0.44*pow(mu,7.0) + 0.66*pow(mu,78.0));
  c += disc*mix(vec3(1.0),vec3(0.69,0.79,0.94)+mask.a*0.2,uFeatures.w);
  gl_FragColor = vec4(c+uClock.y*vec3(0.4,0.4,0.7),1.0);
}`;
