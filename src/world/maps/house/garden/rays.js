import * as THREE from 'three';
import { Pass, target } from '../../../../render/pass.js';
import { LAWN, YARD } from './plan.js';
import { lit } from './shade.js';

// Light you can see in the air between the trees: the haze of the evening, cut into shafts by whatever stands in the sun.
// The shadows of single leaves would only be noise in it, so it reads a soft copy of the sun's picture. That holds how far
// the light got on average and how much that varies, from which one look says how much of the sun reaches a place.
const SIDE = 1024;
const SOFTEN = 'varying vec2 vUv; uniform sampler2D tSun; uniform float uTexel; void main() { vec2 s = vec2(0.0); for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { float d = texture2D(tSun, vUv + (vec2(i, j) - 1.5) * uTexel).r; s += vec2(d, d * d); } gl_FragColor = vec4(s / 16.0, 0.0, 1.0); }';
const BLUR = 'varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep; void main() { vec2 s = texture2D(tMap, vUv).rg * 0.2270; for (int i = 1; i < 5; i++) { float w = i == 1 ? 0.1945946 : i == 2 ? 0.1216216 : i == 3 ? 0.054054 : 0.016216; s += (texture2D(tMap, vUv + uStep * float(i)).rg + texture2D(tMap, vUv - uStep * float(i)).rg) * w; } gl_FragColor = vec4(s, 0.0, 1.0); }';

const MARCH = {
  vertex: 'varying vec3 vFar; void main() { vec4 p = inverse(projectionMatrix * viewMatrix) * vec4(position.xy, 1.0, 1.0); vFar = p.xyz / p.w; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragment: /* glsl */ `
    varying vec3 vFar; uniform sampler2D tDepth, tSoft; uniform vec2 uScreen; uniform float uSteps, uPower;
    float lit_(vec3 q) { vec2 m = texture2D(tSoft, q.xy).rg; float off = q.z - m.x; if (off <= 0.0) return 1.0; float vary = max(m.y - m.x * m.x, 0.0000008), p = vary / (vary + off * off); return smoothstep(0.18, 1.0, p); }
    void main() {
      vec3 d = normalize(vFar - cameraPosition), low = vec3(${YARD.min[0].toFixed(1)}, ${(LAWN - 30).toFixed(1)}, ${YARD.min[1].toFixed(1)}), top = vec3(${YARD.max[0].toFixed(1)}, 900.0, ${(YARD.max[1] + 40).toFixed(1)}), a = (low - cameraPosition) / d, b = (top - cameraPosition) / d, near3 = min(a, b), far3 = max(a, b);
      float near = max(max(near3.x, near3.y), max(near3.z, 4.0)), far = min(min(far3.x, min(far3.y, far3.z)), min(1150.0, texture2D(tDepth, gl_FragCoord.xy / uScreen).r)); if (far <= near) discard;
      float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0, was = near;
      // Short steps close by, long ones far away.
      for (int i = 0; i < 20; i++) {
        if (float(i) >= uSteps) break;
        float k = (float(i) + 1.0) / uSteps, end = near + (far - near) * k * k, at = mix(was, end, jit); vec3 p = cameraPosition + d * at, q = (uSunMat * vec4(p, 1.0)).xyz;
        // Pollen and midges drift through it in clouds.
        float dust = texture2D(tDetail, p.xz * 0.0021 + vec2(uTime * 0.006, p.y * 0.0016)).r; sum += lit_(q) * exp(-max(0.0, p.y - ${LAWN.toFixed(1)}) * 0.0022) * (0.45 + 1.1 * dust) * (end - was); was = end;
      }
      float mu = dot(d, SUN_DIR), phase = 0.045 + 0.55 * pow(max(mu, 0.0), 3.0) + 1.5 * pow(max(mu, 0.0), 14.0) + 2.2 * pow(max(mu, 0.0), 90.0); vec3 glow = SUN_E * vec3(1.0, 0.86, 0.62) * sum * phase * 0.000120 * uPower * uEye;
      gl_FragColor = vec4(glow / (1.0 + 0.55 * dot(glow, vec3(0.33))), 1.0);
    }`,
};

export class Rays {
  constructor() {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.uniforms = { tDepth: { value: null }, tSoft: { value: null }, uScreen: { value: new THREE.Vector2(1, 1) }, uSteps: { value: 10 }, uPower: { value: 1 } };
    this.mesh = new THREE.Mesh(g, lit({ ...MARCH, uniforms: this.uniforms, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending })); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1;
  }

  setQuality(q) { this.on = !q.light; this.uniforms.uSteps.value = q.detail ? 18 : q.lod < Infinity ? 7 : 12; }

  // Made once from the sun's picture, whenever that is drawn. In steps.
  *soften(renderer, { sun, side }) {
    this.soft?.dispose(); if (!this.on) { this.soft = null; return; }
    const type = { type: THREE.FloatType, format: THREE.RGFormat }, one = this.soft = target(SIDE, SIDE, type), two = target(SIDE, SIDE, type), shrink = new Pass(SOFTEN, { tSun: sun.depthTexture, uTexel: 1 / side }), blur = new Pass(BLUR, { tMap: null, uStep: new THREE.Vector2() });
    const into = (pass, to) => { const was = renderer.getRenderTarget(); pass.render(renderer, to); renderer.setRenderTarget(was); };
    yield [shrink.material, blur.material];
    into(shrink, one); yield; for (const [from, to, x, y] of [[one, two, 1, 0], [two, one, 0, 1]]) { blur.uniforms.tMap.value = from.texture; blur.uniforms.uStep.value.set(x / SIDE, y / SIDE); into(blur, to); yield; }
    two.dispose(); shrink.material.dispose(); blur.material.dispose(); this.uniforms.tSoft.value = one.texture;
  }

  update(pipeline, shown) { this.mesh.visible = this.on && shown && Boolean(this.soft); this.uniforms.tDepth.value = pipeline.linear?.texture; this.uniforms.uScreen.value.set(pipeline.w, pipeline.h); }
  dispose() { this.soft?.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
