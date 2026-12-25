import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { lightTexture } from '../../../render/light.js';
import { Pass, target } from '../../../render/pass.js';
import { cloudVolume, detailTexture } from '../../../render/textures.js';
import { STREET } from './facade.js';
import { VOLUME_GLSL } from './glows.js';
import { ROAD } from './street.js';

// Neon caught by the haze and the lit smog that hides the streets, marched at half size.
const THICK = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv;
uniform sampler2D tDetail, tDepth; uniform sampler3D tVolume; uniform mat4 uInvViewProj; uniform vec3 uEye; uniform float uSteps, uHaze;
${SKY_GLSL}${STREET}${VOLUME_GLSL}
const float TOP = -34.0, FLOOR = ${ROAD.toFixed(1)};

float thick(vec3 p, out float lid) {
  float swell = texture2D(tDetail, p.xz * 0.00115 + uClock.x * 0.0004).r, puff = texture(tVolume, vec3(p.xz * 0.0052 + uClock.x * 0.0009, p.y * 0.0075)).r;
  lid = mix(-168.0, -62.0, smoothstep(0.47, 0.66, swell)) + (puff - 0.5) * 50.0;
  if (p.y >= lid) return 0.0;
  float curl = texture(tVolume, vec3(p.xz * 0.019 - uClock.x * 0.0012, p.y * 0.021)).g;
  return clamp((lid - p.y - curl * 9.0) / 13.0, 0.0, 1.0);
}

void main() {
  vec4 far = uInvViewProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 eye = uEye, d = normalize(far.xyz / far.w - eye);
  float scene = texture2D(tDepth, vUv).r, jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

  vec3 haze = vec3(0.0);
  float reach = min(scene, 300.0), past = 0.0;
  for (int i = 0; i < 14; i++) {
    if (float(i) >= uHaze) break;
    float k = (float(i) + 1.0) / uHaze, next = reach * k * k, t = mix(past, next, jitter);
    vec3 p = eye + d * t;
    vec3 lp = lightAt(p);
    if (dot(lp, lp) > 1e-6) {
      float wisp = 0.35 + 1.5 * smoothstep(0.35, 0.75, texture(tVolume, p * 0.0085 + vec3(uClock.x * 0.004, -uClock.x * 0.002, 0.0)).r);
      haze += lp * (next - past) * wisp * exp(-t * 0.0035);
    }
    past = next;
  }
  haze *= 0.0030;

  float a = (TOP - eye.y) / d.y, b = (FLOOR - eye.y) / d.y, t0 = max(min(a, b), 0.0), t1 = min(max(a, b), min(scene, 3600.0));
  float trans = 1.0; vec3 smog = vec3(0.0);
  if (t1 > t0) {
    float dt = min(t1 - t0, 760.0) / uSteps, t = t0 + dt * jitter, lid, mean = 0.0, weight = 0.0; vec3 sum = vec3(0.0);
    for (int i = 0; i < 40; i++) {
      if (float(i) >= uSteps || trans < 0.02) break;
      vec3 p = eye + d * t;
      float n = thick(p, lid);
      if (n > 0.001) {
        float k = 1.0 - exp(-n * dt * 0.075), depth = clamp((lid - p.y) / 40.0, 0.0, 1.0);
        vec3 up = mix(cityTint(p.xz), vec3(0.34, 0.33, 0.40), 0.45) * (0.010 + 0.24 * depth * depth) + lightAt(p + vec3(0.0, 9.0, 0.0)) * 0.10;
        vec3 c = up + mix(uMid, uHorizon, 0.5) * 0.55 * (1.0 - depth);
        sum += trans * k * c; mean += trans * k * t; weight += trans * k; trans *= 1.0 - k;
      }
      t += dt;
    }
    if (weight > 0.001) smog = applyAir(sum / weight, eye, d * (mean / weight)) * (1.0 - trans);
  }
  gl_FragColor = vec4(smog + haze, trans);
}`;

// Lays that over the picture without bleeding across edges, after mirroring the city in every puddle.
const WET = /* glsl */ `
varying vec3 vRay;
uniform sampler2D tDetail, tDepth, tScene, tThick; uniform mat4 uViewProj; uniform vec2 uScreen, uHalf; uniform float uMirror; uniform vec3 uClock;
vec3 at(vec2 uv, vec2 o, vec3 ray, vec3 rx, vec3 ry) { return normalize(ray + rx * o.x + ry * o.y) * texture2D(tDepth, uv + o / uScreen).r; }

// Reflections in anything flat and wet. The floor is found from depth, the picture is this frame's.
vec4 puddle(vec2 uv, vec3 ray, float dist) {
  if (dist > 260.0 || ray.y > -0.02 * length(ray)) return vec4(0.0);
  vec3 rx = dFdx(ray), ry = dFdy(ray), p = normalize(ray) * dist;
  vec3 a = at(uv, vec2(1.0, 0.0), ray, rx, ry) - p, b = p - at(uv, vec2(-1.0, 0.0), ray, rx, ry), c = at(uv, vec2(0.0, 1.0), ray, rx, ry) - p, d = p - at(uv, vec2(0.0, -1.0), ray, rx, ry);
  vec3 n = normalize(cross(dot(a, a) < dot(b, b) ? a : b, dot(c, c) < dot(d, d) ? c : d));
  if (n.y < 0.985) return vec4(0.0);
  vec3 w = cameraPosition + p, v = normalize(p);
  float pool = smoothstep(0.40, 0.54, texture2D(tDetail, w.xz * 0.017).r * 0.62 + texture2D(tDetail, w.xz * 0.055).r * 0.42);
  vec2 rough = texture2D(tDetail, w.xz * 0.31 + uClock.x * 0.05).rg - 0.5;
  vec3 r = reflect(v, normalize(vec3(rough.x * mix(0.09, 0.012, pool), 1.0, rough.y * mix(0.09, 0.012, pool))));
  float fresnel = 0.04 + 0.96 * pow(1.0 - max(-v.y, 0.0), 4.0), t = 0.6, jump = 0.6;
  if (fresnel * mix(0.40, 1.15, pool) < 0.05) return vec4(0.0);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  t += jump * j;
  for (int i = 0; i < 18; i++) {
    vec4 q = uViewProj * vec4(w + r * t, 1.0);
    vec2 s = q.xy / q.w * 0.5 + 0.5;
    if (q.w < 0.0 || s.x < 0.0 || s.x > 1.0 || s.y > 1.0 || s.y < 0.0) break;
    float far = distance(w + r * t, cameraPosition), gap = far - texture2D(tDepth, s).r;
    if (gap > 0.0 && gap < jump * 2.2 + 0.4) {
      for (int k = 0; k < 4; k++) { jump *= 0.5; t += gap > 0.0 ? -jump : jump; q = uViewProj * vec4(w + r * t, 1.0); s = q.xy / q.w * 0.5 + 0.5; gap = distance(w + r * t, cameraPosition) - texture2D(tDepth, s).r; }
      vec2 e = smoothstep(vec2(0.0), vec2(0.08), s) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - s);
      float k = clamp(fresnel * mix(0.40, 1.15, pool), 0.0, 0.92) * e.x * e.y * smoothstep(260.0, 160.0, dist);
      return vec4(min(texture2D(tScene, s).rgb, vec3(6.0)) * k, k);
    }
    t += jump; jump *= 1.36;
  }
  return vec4(0.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uScreen;
  float d = min(texture2D(tDepth, uv).r, 4000.0), w = 0.0; vec4 s = vec4(0.0);
  // Four soft taps, wide enough to wash the marching noise out.
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1) * 2.0 - 1.0, q = uv + o * 0.95 / uHalf; float e = min(texture2D(tDepth, q).r, 4000.0);
    float k = 1.0 / (0.03 + abs(e - d) / min(e, d));
    s += texture2D(tThick, q) * k; w += k;
  }
  s /= w;
  vec4 wet = uMirror > 0.5 && vRay.y < 0.0 ? puddle(uv, vRay, d) : vec4(0.0);
  gl_FragColor = vec4(s.rgb + wet.rgb * s.a, 1.0 - s.a * (1.0 - wet.a));
}`;

export class Air {
  constructor(volume) {
    const scene = { tDetail: { value: detailTexture() }, tDepth: { value: null } };
    this.thick = new Pass(THICK, { ...ATMOS, ...volume, ...scene, tVolume: cloudVolume(), uInvViewProj: new THREE.Matrix4(), uEye: new THREE.Vector3(), uSteps: 20, uHaze: 10 });
    this.volume = volume.tLight.value;
    this.uniforms = { ...ATMOS, ...scene, tScene: { value: null }, tThick: { value: null }, uScreen: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(1, 1) }, uMirror: { value: 1 }, uViewProj: { value: new THREE.Matrix4() }, uInvViewProj: this.thick.uniforms.uInvViewProj };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, fragmentShader: WET,
      vertexShader: 'uniform mat4 uInvViewProj; varying vec3 vRay; void main() { vec4 p = uInvViewProj * vec4(position.xy, 1.0, 1.0); vRay = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -20;
    // Drawn from inside the frame, once this frame's depth is ready.
    this.mesh.onBeforeRender = (renderer) => {
      if (!this.half) return; // the frame that readies a map comes before the first update
      const back = renderer.getRenderTarget();
      this.thick.render(renderer, this.half);
      renderer.setRenderTarget(back);
    };
  }

  setQuality(q) {
    const u = this.thick.uniforms;
    this.scale = q.detail ? 0.6 : 0.44;
    u.uSteps.value = q.detail ? 36 : q.ao ? 16 : 12;
    u.uHaze.value = q.detail ? 14 : q.ao ? 8 : 6;
    this.uniforms.uMirror.value = q.ao ? 1 : 0;
  }

  update(camera, pipeline) {
    const { uniforms: u, thick: { uniforms: t } } = this, w = Math.round(pipeline.w * this.scale), h = Math.round(pipeline.h * this.scale);
    if (this.half?.width !== w || this.half.height !== h) { this.half?.dispose(); this.half = target(w, h); u.uHalf.value.set(w, h); }
    u.tThick.value = this.half.texture;
    u.tDepth.value = pipeline.linear.texture;
    u.tScene.value = pipeline.a.texture;
    u.uScreen.value.set(pipeline.w, pipeline.h);
    u.uViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    t.uInvViewProj.value.copy(u.uViewProj.value).invert();
    t.uEye.value.copy(camera.position);
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.volume.dispose(); this.half?.dispose(); this.thick.material.dispose(); }
}

// Low has no depth to march through, so there the smog is a rolling sheet, coloured once per corner. It lies
// under the avenue and shows between the towers beyond it.
export class SmogSheet {
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800, 40, 40).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, tDetail: { value: lightTexture() } },
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vGlow, vTop; uniform sampler2D tDetail; uniform vec3 uHorizon, uClock; ${STREET}
        void main() {
          vec3 p = position + vec3(floor(cameraPosition.x / 45.0) * 45.0, -126.0, floor(cameraPosition.z / 45.0) * 45.0); float swell = texture2D(tDetail, p.xz * 0.0015).r, keep = exp(-distance(cameraPosition, p) * 0.0032);
          vUv = p.xz * 0.0052 + uClock.x * 0.0008; vGlow = cityTint(p.xz) * smoothstep(0.72, 0.30, swell) * 0.20 * keep; vTop = mix(uHorizon + vec3(0.085, 0.040, 0.014), vec3(0.050, 0.034, 0.030), keep);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'varying vec2 vUv; varying vec3 vGlow, vTop; uniform sampler2D tDetail; void main() { float n = texture2D(tDetail, vUv).r, open = smoothstep(0.66, 0.30, n); gl_FragColor = vec4(vTop * (0.75 + 0.5 * n) + vGlow * open * open, 1.0); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 800;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// The night over the phone's city: low cloud lit from below. It is nearer than the plain sky, which it hides.
export class NightDome {
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, tDetail: { value: lightTexture() } }, side: THREE.BackSide,
      vertexShader: /* glsl */ `varying vec3 vD, vDeck, vTint; uniform sampler2D tDetail; uniform vec3 uHorizon, uMid, uZenith, uClock; ${STREET}
        void main() {
          vec3 d = position; float h = max(d.y, 0.0), low = exp(-h * 7.0); vD = d;
          vDeck = mix(uZenith, uMid, exp(-h * 3.0)) * 0.75 + uHorizon * exp(-h * 9.0) * 0.8 + vec3(0.085, 0.040, 0.014) * exp(-h * 16.0) + uClock.y * vec3(0.4, 0.4, 0.7);
          vTint = mix(cityTint((d.xz * (700.0 / (h + 0.2)) + cameraPosition.xz) * 0.45), vec3(0.5, 0.55, 0.85), 0.35) * (0.030 + 0.13 * low) * smoothstep(0.0, 0.10, d.y);
          vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * d * 100.0, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w);
        }`,
      fragmentShader: `varying vec3 vD, vDeck, vTint; uniform sampler2D tDetail; uniform vec3 uClock; void main() { float n = texture2D(tDetail, vD.xz * (0.20 / (abs(vD.y) + 0.12)) + uClock.x * 0.0011).r, under = smoothstep(0.66, 0.30, n); gl_FragColor = vec4(vDeck * (0.55 + 0.75 * n) + vTint * under * under, 1.0); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 890;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// Low cloud over the city, lit from underneath by whatever quarter lies below it.
export class Ceiling {
  constructor() {
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, uInvViewProj: { value: new THREE.Matrix4() } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthWrite: false, fog: false,
      vertexShader: 'uniform mat4 uInvViewProj; varying vec3 vRay; void main() { vec4 p = uInvViewProj * vec4(position.xy, 1.0, 1.0); vRay = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: /* glsl */ `varying vec3 vRay; uniform sampler2D tDetail; ${SKY_GLSL}${STREET}
        void main() {
          vec3 d = normalize(vRay), c = skyBase(d);
          if (d.y > 0.0) {
            vec2 p = d.xz * (700.0 / (d.y + 0.10)) + cameraPosition.xz, w = vec2(uClock.x * 4.0, uClock.x * 1.5);
            float a = texture2D(tDetail, (p + w) * 0.00021).r, b = texture2D(tDetail, (p + w * 1.6) * 0.00063 + a * 0.12).r, e = texture2D(tDetail, (p + w * 2.0) * 0.0021 + b * 0.10).r;
            float body = a * 0.52 + b * 0.32 + e * 0.16, under = smoothstep(0.66, 0.36, body);
            float cover = smoothstep(0.02, 0.20, d.y);
            vec3 tint = mix(cityTint(p * 0.45), vec3(0.55, 0.60, 0.85), 0.35);
            vec3 deck = vec3(0.007, 0.010, 0.020) + mix(uMid, uHorizon, 0.55) * (0.25 + 0.75 * (1.0 - under)) * 0.8 + tint * under * under * (0.030 + 0.17 * exp(-d.y * 4.5));
            c = mix(c, deck, cover);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 901;
  }

  update(camera) { this.uniforms.uInvViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert(); }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
