import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { cloudVolume, detailTexture } from '../../../render/textures.js';
import { STREET } from './facade.js';

// The floor of the city: thick air over streets you never see, lit from underneath.
const MARCH = /* glsl */ `
precision highp sampler3D;
varying vec3 vRay;
uniform sampler2D tDetail, tDepth; uniform sampler3D tVolume; uniform vec2 uScreen; uniform float uSteps;
${SKY_GLSL}${STREET}
const float TOP = -34.0, FLOOR = -120.0;
float thick(vec3 p, out float lid) {
  float swell = texture2D(tDetail, p.xz * 0.00115 + uClock.x * 0.0004).r, puff = texture(tVolume, vec3(p.xz * 0.0052 + uClock.x * 0.0009, p.y * 0.0075)).r;
  lid = -88.0 + swell * 62.0 + (puff - 0.5) * 46.0;
  return clamp((lid - p.y) / 17.0, 0.0, 1.0);
}
void main() {
  vec3 d = normalize(vRay), eye = cameraPosition;
  float scene = texture2D(tDepth, gl_FragCoord.xy / uScreen).r;
  float a = (TOP - eye.y) / d.y, b = (FLOOR - eye.y) / d.y, t0 = max(min(a, b), 0.0), t1 = min(max(a, b), min(scene, 3600.0));
  if (eye.y < TOP) t0 = 0.0;
  if (t1 <= t0) discard;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float span = t1 - t0, trans = 1.0, t = t0, dt = min(span, 900.0) / uSteps, lid; vec3 sum = vec3(0.0); float mean = 0.0, weight = 0.0;
  t += dt * jitter;
  for (int i = 0; i < 32; i++) {
    if (float(i) >= uSteps || trans < 0.02) break;
    vec3 p = eye + d * t;
    float n = thick(p, lid);
    if (n > 0.001) {
      float k = 1.0 - exp(-n * dt * 0.055), depth = clamp((lid - p.y) / 46.0, 0.0, 1.0);
      vec2 g = p.xz / 74.0 + texture2D(tDetail, p.xz * 0.0011).r * 1.6; vec2 e = abs(fract(g) - 0.5);
      float street = smoothstep(0.32, 0.50, max(e.x, e.y));
      vec3 up = cityTint(p.xz) * (0.030 + (0.30 + 1.55 * street) * pow(depth, 1.7));
      vec3 c = up + mix(uMid, uHorizon, 0.4) * 0.42 * (1.0 - depth);
      sum += trans * k * c; mean += trans * k * t; weight += trans * k; trans *= 1.0 - k;
    }
    t += dt;
  }
  float alpha = 1.0 - trans;
  if (alpha < 0.002) discard;
  vec3 c = applyAir(sum / max(weight, 1e-3), eye, d * (mean / max(weight, 1e-3)));
  gl_FragColor = vec4(c * alpha, alpha);
}`;

export class Smog {
  constructor() {
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, tVolume: { value: cloudVolume() }, tDepth: { value: null }, uScreen: { value: new THREE.Vector2() }, uSteps: { value: 20 }, uInvViewProj: { value: new THREE.Matrix4() } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, fragmentShader: MARCH,
      vertexShader: 'uniform mat4 uInvViewProj; varying vec3 vRay; void main() { vec4 p = uInvViewProj * vec4(position.xy, 1.0, 1.0); vRay = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -20;
    // Low has no depth to march through, so there the smog is a rolling sheet.
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(2200, 2200, 56, 56).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, tDetail: this.uniforms.tDetail },
      vertexShader: 'varying vec3 vP; uniform sampler2D tDetail; void main() { vec3 p = position + vec3(cameraPosition.x, -62.0, cameraPosition.z); p.y += (texture2D(tDetail, p.xz * 0.0015).r - 0.5) * 34.0; vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
      fragmentShader: /* glsl */ `varying vec3 vP; uniform sampler2D tDetail; uniform vec3 uHorizon, uMid, uClock; ${STREET}
        void main() {
          vec4 n = texture2D(tDetail, vP.xz * 0.0042 + uClock.x * 0.0006), m = texture2D(tDetail, vP.xz * 0.0015);
          float open = smoothstep(0.62, 0.30, n.r * 0.6 + m.r * 0.45);
          vec3 c = mix(uMid, uHorizon, 0.4) * 0.5 + cityTint(vP.xz) * (0.06 + open * 0.55);
          gl_FragColor = vec4(mix(c, uHorizon, smoothstep(120.0, 520.0, distance(cameraPosition, vP))), 1.0);
        }`,
    }));
    this.floor.frustumCulled = false;
  }

  setQuality(q) {
    this.mesh.visible = !q.light;
    this.floor.visible = q.light;
    this.uniforms.uSteps.value = q.detail ? 32 : q.ao ? 22 : 14;
  }

  update(camera, pipeline) {
    this.uniforms.tDepth.value = pipeline.linear?.texture ?? null;
    this.uniforms.uScreen.value.set(pipeline.w, pipeline.h);
    this.uniforms.uInvViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
  }

  dispose() { this.floor.geometry.dispose(); this.floor.material.dispose(); }
}
