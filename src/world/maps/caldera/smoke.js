import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../../core/noise.js';
import { LAKE } from './lava.js';

// Glowing air that lies on the lake, and the way it bends whatever is seen through it.
export class Haze {
  constructor() {
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, tDepth: { value: null }, tScene: { value: null }, uInvViewProj: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uSkim: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `uniform mat4 uInvViewProj; uniform vec3 uEye; varying vec2 vUv; varying vec3 vDir;
        void main() { vUv = position.xy * 0.5 + 0.5; vec4 p = uInvViewProj * vec4(position.xy, 1.0, 1.0); vDir = p.xyz / p.w - uEye; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vDir; uniform sampler2D tDetail, tDepth, tScene; uniform vec3 uEye; uniform float uSkim;
        ${SKY_GLSL}
        float layer(float h, float dy, float dist, float deep, float thick) {
          float k = dy / deep, x = k * dist;
          return thick * exp(-max(h, 0.0) / deep) * (abs(x) > 0.001 ? (1.0 - exp(-x)) / k : dist);
        }
        void main() {
          vec3 d = normalize(vDir);
          float raw = texture2D(tDepth, vUv).r, dist = min(raw, 2600.0), h = uEye.y - ${LAKE.toFixed(1)}, t = uClock.x;
          vec3 mid = uEye + d * min(dist, 260.0) * 0.6;
          float drift = texture2D(tDetail, mid.xz * 0.0021 + vec2(0.0, mid.y * 0.004) - t * 0.004).r;
          float low = layer(h, d.y, dist, 17.0, 0.00135 * (0.35 + 1.3 * drift)), high = layer(h, d.y, dist, 95.0, 0.00006);
          float a = 1.0 - exp(-low), b = 1.0 - exp(-high);
          float side = 0.75 + 0.25 * texture2D(tDetail, d.xz * 0.35 + 0.2).r;
          vec3 glow = vec3(1.05, 0.355, 0.075) * a * side, veil = vec3(0.50, 0.135, 0.045) * b * (1.0 - a);
          float alpha = 1.0 - (1.0 - a) * (1.0 - b);
          vec3 col = (glow + veil) * 0.92;
          // Hot air only bends what is far off and seen low across the lake.
          float shake = smoothstep(150.0, 420.0, raw) * step(raw, 4900.0) * clamp(layer(h, d.y, dist, 24.0, 0.0016), 0.0, 1.0);
          if (shake > 0.03) {
            vec2 g = vec2(vDir.x / abs(vDir.z + 0.0001), 0.0);
            float w1 = texture2D(tDetail, vUv * vec2(2.6, 9.0) + vec2(0.0, -t * 0.55)).r, w2 = texture2D(tDetail, vUv * vec2(6.0, 17.0) + vec2(0.3, -t * 0.95)).r;
            vec2 off = vec2(w1 - 0.5, w2 - 0.5) * vec2(0.0062, 0.0034) * shake;
            float there = texture2D(tDepth, vUv + off).r;
            if (there > 150.0) {
              vec3 bent = texture2D(tScene, vUv + off).rgb;
              col += bent * (1.0 - alpha) * shake; alpha = 1.0 - (1.0 - alpha) * (1.0 - shake);
            }
          }
          vec2 rim = vUv - vec2(0.5, 0.62);
          col += vec3(1.0, 0.33, 0.06) * uSkim * smoothstep(0.32, 0.9, length(rim)) * (0.05 + 0.15 * texture2D(tDetail, rim * 1.3 + vec2(0.0, -t * 1.4)).r) * smoothstep(0.9, 0.2, vUv.y);
          gl_FragColor = vec4(col, alpha);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -20;
  }

  update(camera, pipeline) {
    const { uInvViewProj, uEye, tDepth, tScene } = this.uniforms;
    uInvViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    uEye.value.setFromMatrixPosition(camera.matrixWorld);
    tDepth.value = pipeline.linear?.texture ?? null;
    tScene.value = pipeline.a?.texture ?? null;
  }
}

const LOOSE = 58;

// Smoke in soft billows, lit from underneath. Some drifts past the player, `banks` stay where they are put.
export class Smoke {
  constructor(banks) {
    const n = LOOSE + banks.length, r = rng(91), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => r()), 4));
    g.setAttribute('aHome', new THREE.InstancedBufferAttribute(Float32Array.from(Array.from({ length: n }, (_, i) => (i < LOOSE ? [0, 0, 0, 0] : banks[i - LOOSE])).flat()), 4));
    this.count = g.instanceCount = n;
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, tDepth: { value: null }, uScreen: { value: new THREE.Vector2(1, 1) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed, aHome; varying vec2 vQ; varying vec3 vW; varying vec4 vS; varying float vFade; uniform vec3 uClock;
        const vec3 BOX = vec3(620.0, 70.0, 700.0);
        void main() {
          vS = aSeed; vQ = position.xy; float t = uClock.x;
          vec3 c; float size, d;
          if (aHome.w > 0.0) {
            c = aHome.xyz + vec3(sin(t * 0.13 + aSeed.x * 9.0), sin(t * 0.17 + aSeed.y * 9.0) * 0.6, cos(t * 0.11 + aSeed.z * 9.0)) * 5.0; size = aHome.w;
            d = distance(c, cameraPosition); vFade = smoothstep(7.0, 40.0, d) * 1.35 * (1.0 - smoothstep(700.0, 1200.0, d));
          } else {
            c = aSeed.xyz * BOX + vec3(t * 3.4, 0.0, t * 5.0);
            c.xz = mod(c.xz - cameraPosition.xz + BOX.xz * 0.5, BOX.xz) - BOX.xz * 0.5 + cameraPosition.xz;
            c.y = ${LAKE.toFixed(1)} + 3.0 + aSeed.y * aSeed.y * BOX.y; size = mix(18.0, 50.0, aSeed.w);
            d = distance(c, cameraPosition); vFade = smoothstep(14.0, 70.0, d) * smoothstep(345.0, 230.0, d);
          }
          vec4 mv = viewMatrix * vec4(c, 1.0);
          mv.xy += position.xy * size * vec2(1.0, 0.62);
          vW = (inverse(viewMatrix) * mv).xyz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vW; varying vec4 vS; varying float vFade;
        uniform sampler2D tDetail, tDepth; uniform vec2 uScreen;
        ${SKY_GLSL}
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          float t = uClock.x;
          float n = texture2D(tDetail, vQ * 0.11 + vS.xy + vec2(0.0, -t * 0.006)).r * 0.62 + texture2D(tDetail, vQ * 0.31 + vS.zw - vec2(t * 0.004, t * 0.013)).r * 0.42;
          float lee = texture2D(tDetail, (vQ + vec2(0.0, -0.42)) * 0.11 + vS.xy + vec2(0.0, -t * 0.006)).r;
          float a = smoothstep(0.40, 0.98, n + (1.0 - r) * 0.55 - 0.26) * smoothstep(1.0, 0.35, r);
          vec3 ray = vW - cameraPosition;
          float scene = texture2D(tDepth, gl_FragCoord.xy / uScreen).r;
          a *= smoothstep(0.0, 16.0, scene - length(ray)) * vFade * 0.46;
          if (a < 0.004) discard;
          float h = max(vW.y - ${LAKE.toFixed(1)}, 0.0), under = clamp(0.5 - vQ.y * 0.55 + (n - lee) * 1.6, 0.0, 1.3);
          vec3 col = mix(vec3(0.050, 0.050, 0.060), (uMid + uHorizon) * 0.55, clamp(0.45 + vQ.y * 0.5, 0.0, 1.0));
          col += vec3(1.0, 0.30, 0.06) * under * (exp(-h / 34.0) * 0.85 + exp(-h / 170.0) * 0.17) + uClock.y * 0.35;
          gl_FragColor = vec4(applyAir(col, cameraPosition, ray), a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  update(pipeline) {
    this.uniforms.tDepth.value = pipeline.linear?.texture ?? null;
    this.uniforms.uScreen.value.set(pipeline.w, pipeline.h);
  }
}

// Daylight falling through the holes in the tube's roof.
export class Shafts {
  constructor(tops, sun) {
    const parts = tops.map(({ at, size }) => {
      const g = new THREE.CylinderGeometry(size * 0.62, size * 1.05, 62, 20, 1, true).translate(0, -31, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sun));
      return g.translate(at.x, at.y, at.z);
    });
    this.mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, tDetail: { value: detailTexture() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vW, vN; varying vec2 vT; void main() { vT = uv; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec3 vW, vN; varying vec2 vT; uniform sampler2D tDetail; uniform vec3 uClock;
        void main() {
          vec3 v = cameraPosition - vW; float d = length(v), face = abs(dot(normalize(vN), v / d));
          float dust = texture2D(tDetail, vec2(vT.x * 1.0, vT.y * 0.22 + uClock.x * 0.004)).a * 0.6 + texture2D(tDetail, vW.xz * 0.02 + uClock.x * 0.006).r * 0.6;
          gl_FragColor = vec4(vec3(0.34, 0.45, 0.66) * pow(face, 1.6) * smoothstep(0.0, 0.75, vT.y) * smoothstep(1.0, 0.94, vT.y) * dust * smoothstep(3.0, 26.0, d) * 0.40, 1.0);
        }`,
    }));
    this.mesh.renderOrder = 2;
  }
}
