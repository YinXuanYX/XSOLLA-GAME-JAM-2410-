import * as THREE from 'three';
import { ATMOS, LIGHT_AIR_GLSL } from '../../../render/atmosphere.js';
import { lightTexture } from '../../../render/light.js';
import { M } from './mason.js';
import { SHAFT, TOWER } from './route.js';

// Low and Ultra Low. The light is worked out at the corners, one read of the detail texture gives the grain, and courses,
// slates and windows are drawn with a little arithmetic. `own` are the uniforms the full material has too.
const f = (v) => v.toFixed(2);
const made = new Map();
export function plainMasonry(own, flat) {
  if (made.has(flat)) return made.get(flat);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, ...own, tDetail: { get value() { return lightTexture(); } } },
    vertexShader: /* glsl */ `
      attribute vec4 aMat, aCol; uniform vec3 uSunCol, uRange, uFogParams, uFillSky, uFillGround; uniform vec4 uSol; uniform float uNight; ${LIGHT_AIR_GLSL}
      varying vec3 vBase, vLit, vHot; varying vec4 vAir; varying vec2 vS; varying vec4 vHow; varying vec2 vTex;
      float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 washOf(float k) { return k < 0.18 ? vec3(0.66, 0.50, 0.27) : k < 0.34 ? vec3(0.70, 0.62, 0.47) : k < 0.48 ? vec3(0.60, 0.36, 0.25) : k < 0.60 ? vec3(0.45, 0.50, 0.40) : k < 0.72 ? vec3(0.72, 0.67, 0.58) : k < 0.84 ? vec3(0.62, 0.42, 0.34) : vec3(0.44, 0.47, 0.50); }
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal, home = vec3(0.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n; home = instanceMatrix[3].xyz;
        #endif
        p = modelMatrix * p; n = normalize(mat3(modelMatrix) * n); float kind = floor(aMat.x + 0.5), whose = h2(floor(home.xz * 0.37) + 3.0);
        vec3 c = aCol.a > 0.02 ? washOf(fract(whose * 13.7 + aMat.y)) : aCol.rgb; vHot = vec3(0.0);
        vec3 ray = p.xyz - cameraPosition; float d = length(ray), sun = max(0.0, dot(n, uSunDir)); vec3 light = mix(uFillGround, uFillSky, n.y * 0.5 + 0.5) + sun * uSunCol * 0.31 + uClock.y;
        // Inside the tower it is darker.
        float r = length(p.xz - vec2(${f(TOWER.x)}, ${f(TOWER.z)})); light *= 1.0 - 0.45 * step(r, ${f(SHAFT.radius + 1)}) * step(${f(TOWER.floor + 60)}, p.y) * step(p.y, ${f(TOWER.roof - 20)});
        vec3 sol = uSol.xyz - p.xyz; float far2 = dot(sol, sol); if (far2 < 62000.0) light += vec3(1.0, 0.52, 0.20) * max(0.0, dot(n, sol) * inversesqrt(far2) * 0.85 + 0.15) * 5200.0 / (far2 + 900.0) * (1.0 - far2 / 62000.0) * uSol.w;
        if (kind == ${M.BRASS}.0 || kind == ${M.GILT}.0) { vec3 v = ray / d, m = reflect(v, n); light = light * 0.55 + mix(uHorizon, uMid, smoothstep(-0.1, 0.6, m.y)) * 0.85 + uSunCol * 0.35 * pow(max(0.0, dot(m, uSunDir)), 12.0); }
        if (kind == ${M.GLOW}.0) { vHot = c * aMat.z * (0.35 + 0.65 * uNight); c *= 0.2; }
        if (kind == ${M.LEAD}.0) { c = vec3(0.30, 0.24, 0.16); vHot = lightAir(ray / d) * vec3(0.50, 0.40, 0.24); }
        if (kind == ${M.ENAMEL}.0) vHot = c * vec3(1.0, 0.8, 0.5) * (0.04 + 0.5 * uNight);
        if (kind == ${M.WATER}.0) { c = vec3(0.03, 0.05, 0.05); vec3 m = reflect(ray / d, n); vHot = mix(uHorizon, uMid, 0.35) * 0.55 * (0.10 + 0.9 * pow(1.0 - max(0.0, dot(-ray / d, n)), 3.0)); }
        if (kind == ${M.WINDOW}.0 || kind == ${M.PLASTER}.0) vHot = c * vec3(1.0, 0.50, 0.19) * exp(-max(uv.y, 0.0) / 9.0) * 0.4 * uNight;
        float haze = mix(min(0.75, d * uFogParams.x * 0.78), 1.0, smoothstep(uRange.x, uRange.y, d)); vAir = vec4(lightAir(ray / d) * haze, 1.0 - haze);
        vBase = c; vLit = light; vS = uv; vHow = vec4(kind, aMat.zw, whose); vTex = vec2(p.x + p.z * 0.64, p.y * 0.55 + p.z * 0.38 - p.x * 0.23) * 0.030; gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vBase, vLit, vHot; varying vec4 vAir; varying vec2 vS; varying vec4 vHow; varying vec2 vTex; uniform sampler2D tDetail; uniform float uNight;
      float hh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        float kind = floor(vHow.x + 0.5); vec3 c = vBase, hot = vHot;
        ${flat ? '' : 'vec4 g = texture2D(tDetail, vTex); c *= 0.62 + 0.50 * g.r + 0.22 * g.b;'}
        if (kind == ${M.WINDOW}.0) {
          vec2 s = vS / vHow.yz, id = floor(s), q = abs(s - id - vec2(0.5, 0.505)); float w = fwidth(s.x) * 0.7, pane = smoothstep(0.25 + w, 0.25 - w, q.x) * smoothstep(0.295 + w, 0.295 - w, q.y); pane = mix(pane, 0.29, clamp(fwidth(s.x) * 1.6 - 0.4, 0.0, 1.0));
          float lit = step(hh(id + floor(vHow.w * 97.0)), 0.62) * uNight; c = mix(c, vec3(0.055, 0.060, 0.070), pane); hot = mix(hot, vec3(1.0, 0.62, 0.28) * lit * 0.95, pane);
        }
        ${flat ? '' : `else if (kind == ${M.ASHLAR}.0) { float row = fract(vS.y / vHow.z), w = fwidth(vS.y / vHow.z); c *= 1.0 - 0.26 * smoothstep(0.10 + w, 0.0, min(row, 1.0 - row)) * smoothstep(0.7, 0.2, w); }
        else if (kind == ${M.SLATE}.0) { float w = fwidth(vS.y / vHow.z); c *= mix(0.72 + 0.42 * fract(vS.y / vHow.z), 0.93, smoothstep(0.15, 0.6, w)); }`}
        gl_FragColor = vec4((c * vLit + hot) * vAir.a + vAir.rgb, 1.0);
      }`,
  });
  made.set(flat, m);
  return m;
}
