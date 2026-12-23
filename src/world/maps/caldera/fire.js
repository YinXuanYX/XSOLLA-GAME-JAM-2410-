import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../../core/noise.js';
import { EMBER_GLSL, LAKE, LAVA } from './lava.js';

const quads = (count, attributes, seed) => {
  const g = new THREE.InstancedBufferGeometry(), r = rng(seed);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => r()), 4));
  for (const [name, size, fn] of attributes) g.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * size }, (_, i) => fn(Math.floor(i / size), i % size)), size));
  g.instanceCount = count;
  return g;
};

export const SITES = 18;
const PER = 230;

// Every fountain, geyser and splash. A site is a place and how high it throws; the arcs are worked
// out on the graphics card from the clock alone.
export class Fountains {
  constructor() {
    this.sites = Array.from({ length: SITES }, () => new THREE.Vector4(0, -999, 0, 0));
    this.bursts = Array.from({ length: SITES }, () => new THREE.Vector4(0, 0, 0.2, 1)); // start, length (0 = always), spread, size
    const g = quads(SITES * PER, [['aSite', 1, (i) => i % SITES]], 31);
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, uSite: { value: this.sites }, uBurst: { value: this.bursts } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute float aSite; uniform vec4 uSite[${SITES}], uBurst[${SITES}]; uniform vec3 uClock;
        varying vec2 vQ; varying vec4 vS; varying vec3 vW; varying vec2 vHot;
        void main() {
          int i = int(aSite + 0.5); vec4 site = uSite[i], burst = uBurst[i];
          vQ = position.xy; vS = aSeed; vHot = vec2(0.0); gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          if (site.w <= 0.0) return;
          bool soft = aSeed.w > 0.86;
          float t = uClock.x, up = sqrt(19.6 * site.w) * (soft ? mix(0.35, 0.8, aSeed.x) : mix(0.42, 1.0, sqrt(aSeed.x))), life = up * (soft ? 0.12 : 0.215);
          float cycle = t / life + aSeed.y * 7.0, n = floor(cycle), age = (cycle - n) * life;
          float r1 = fract(aSeed.z + n * 0.618034), r2 = fract(aSeed.y * 13.7 + n * 0.754877);
          if (burst.y > 0.0) {
            float born = t - age - burst.x;
            float open = smoothstep(0.0, 0.5, born) * smoothstep(burst.y, burst.y * 0.55, born);
            if (born < 0.0 || open < fract(aSeed.w * 9.7) * 0.92) return;
            up *= mix(0.55, 1.0, open);
          } else up *= 0.78 + 0.22 * sin((t - age) * 1.7 + aSite * 2.0) * sin((t - age) * 0.61 + aSite);
          float a = r1 * 6.2831853, lean = burst.z * sqrt(r2);
          vec3 v = vec3(cos(a) * lean, 1.0, sin(a) * lean) * up;
          vec3 p = site.xyz + v * age; p.y -= 4.9 * age * age; v.y -= 9.8 * age;
          vec3 eye = cameraPosition - p; float d = length(eye); eye /= d;
          vec3 axis = normalize(v + 0.001), side = normalize(cross(axis, eye));
          float size = burst.w * (soft ? mix(2.6, 5.0, r1) : mix(0.16, 0.72, pow(r1 * r2, 0.7) + 0.1)) * (1.0 - 0.35 * age / life);
          size = max(size, d * 0.0010);
          float tall = soft ? size * 1.35 : size * (1.5 + length(v) * 0.050);
          vHot = vec2(soft ? 0.42 * (1.0 - age / life) : 1.02 - 0.62 * pow(age / life, 0.8) - r2 * 0.12, soft ? 1.0 : 0.0);
          vW = p + side * position.x * size + axis * position.y * tall;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vS; varying vec3 vW; varying vec2 vHot; uniform sampler2D tDetail;
        ${SKY_GLSL}${EMBER_GLSL}
        void main() {
          float r = length(vQ);
          #ifdef LIGHT
            float n = 0.5; r = min(r, 1.0);
          #else
            float n = texture2D(tDetail, vQ * 0.09 + vS.xy).r;
            if (r > 1.0) discard;
          #endif
          if (vHot.y > 0.5) {
            float a = smoothstep(1.0, 0.0, r + (n - 0.5) * 0.9);
            gl_FragColor = vec4(ember(vHot.x + (n - 0.5) * 0.3) * a * a * 0.55, 0.0);
          } else {
            float a = smoothstep(1.0, 0.62, r + (n - 0.5) * 0.9);
            vec3 c = ember(vHot.x - r * 0.16);
            #ifdef LIGHT
              float air = 1.0;
            #else
              float air = 1.0 - airAmount(cameraPosition, vW - cameraPosition) * 0.75;
            #endif
            gl_FragColor = vec4(c * a * air, a);
          }
          #ifdef LIGHT
            gl_FragColor.rgb *= 0.6;
          #endif
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  setQuality(q) {
    const { material, geometry } = this.mesh;
    geometry.instanceCount = Math.round(SITES * PER * (q.light ? 0.22 : 1));
    if (!!material.defines.LIGHT === !!q.light) return;
    if (q.light) material.defines.LIGHT = 1;
    else delete material.defines.LIGHT;
    material.needsUpdate = true;
  }

  set(i, x, y, z, height, { start = 0, length = 0, spread = 0.2, size = 1 } = {}) {
    this.sites[i].set(x, y, z, height);
    this.bursts[i].set(start, length, spread, size);
  }
}

const BOMBS = 20, CALM = 9, TRAIL = 42;

// Bombs thrown from the cone, each dragging a trail of smoke across the sky.
export class Bombs {
  constructor(vent) {
    const g = quads(BOMBS * TRAIL, [['aBomb', 2, (i, k) => (k ? i % TRAIL : Math.floor(i / TRAIL))]], 77);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, tDetail: { value: detailTexture() }, uVent: { value: vent }, uRage: LAVA.uRage }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute vec2 aBomb; uniform vec3 uClock, uVent; uniform float uRage; varying vec2 vQ; varying vec4 vK; varying vec3 vW;
        float h(float n) { return fract(sin(n * 91.345) * 47453.5453); }
        void main() {
          float j = aBomb.x, k = aBomb.y / ${TRAIL.toFixed(1)}, T = 9.0 + 4.0 * h(j + 0.3), wait = 7.0 + 8.0 * h(j + 0.7);
          float cycle = uClock.x / (T + wait) + h(j), n = floor(cycle), now = (cycle - n) * (T + wait), key = j * 7.13 + n * 3.77;
          vec3 to = vec3((h(key) - 0.5) * 980.0, ${LAKE.toFixed(1)}, uVent.z + 520.0 + 2900.0 * h(key + 1.0));
          to.x += sign(to.x) * 95.0;
          vec3 v = (to - uVent) / T; v.y += 4.9 * T;
          float back = k * 4.4, at = min(now, T) - back * (0.35 + 0.65 * smoothstep(0.0, 4.0, now)), old = now - at;
          vQ = position.xy; vK = vec4(k, aSeed.xy, 0.0); gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          if (at < 0.0 || old > 5.5 || (j > ${CALM - 0.5} && now > 14.0 * uRage)) return;
          vec3 p = uVent + v * at; p.y -= 4.9 * at * at;
          bool head = aBomb.y < 0.5;
          if (head && now > T) return;
          p += vec3(2.0, 1.4, 1.0) * old + (vec3(aSeed.x, aSeed.y, aSeed.z) - 0.5) * old * 2.6;
          float size = head ? 5.2 : 5.6 + old * 5.0;
          vK.w = head ? 2.0 : (1.0 - smoothstep(0.0, 5.0, old)) * smoothstep(0.0, 0.6, at);
          vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * size; vW = p;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vK; varying vec3 vW; uniform sampler2D tDetail;
        ${SKY_GLSL}${EMBER_GLSL}
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          float n = texture2D(tDetail, vQ * 0.13 + vK.yz).r;
          if (vK.w > 1.5) { gl_FragColor = vec4(ember(1.1 - r * 0.5) * smoothstep(0.55, 0.30, r + (n - 0.5) * 0.4) + vec3(1.0, 0.32, 0.06) * pow(1.0 - r, 3.0) * 1.6, 0.0); }
          else {
            float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 1.1) * vK.w * 0.62, hot = exp(-vK.x * 9.0);
            vec3 c = mix(vec3(0.045, 0.045, 0.055), vec3(0.16, 0.16, 0.19), n + vQ.y * 0.35) + vec3(1.0, 0.24, 0.045) * hot * 2.4;
            gl_FragColor = vec4(applyAir(c, cameraPosition, vW - cameraPosition) * a, a * (1.0 - hot * 0.7));
          }
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }
}

// Sparks that climb on the heat all round the player.
export class Sparks {
  constructor() {
    this.count = 620;
    this.uniforms = { ...ATMOS, uVel: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Mesh(quads(this.count, [], 13), new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform vec3 uClock, uVel; varying vec2 vQ; varying float vA, vT;
        const vec3 BOX = vec3(120.0, 74.0, 130.0);
        void main() {
          float t = uClock.x; vQ = position.xy;
          vec3 c = aSeed.xyz * BOX; c.y += t * mix(3.0, 9.5, aSeed.w);
          c += vec3(sin(t * 0.9 + aSeed.w * 40.0), 0.0, cos(t * 1.1 + aSeed.x * 50.0)) * 2.6 + vec3(sin(t * 3.1 + aSeed.y * 60.0), 0.0, cos(t * 2.7 + aSeed.z * 30.0)) * 0.5;
          c = mod(c - cameraPosition + BOX * 0.5, BOX) - BOX * 0.5 + cameraPosition;
          float h = c.y - ${LAKE.toFixed(1)}, d = distance(c, cameraPosition);
          vec3 rel = vec3(0.6, 6.0, 0.4) - uVel; float sp = length(rel);
          vec3 axis = rel / max(sp, 0.01), side = normalize(cross(axis, normalize(cameraPosition - c)));
          float size = mix(0.028, 0.085, aSeed.w * aSeed.w), burn = 0.55 + 0.45 * sin(t * (4.0 + aSeed.x * 9.0) + aSeed.y * 50.0);
          vT = mix(0.58, 0.95, burn);
          vA = smoothstep(BOX.x * 0.5, BOX.x * 0.28, d) * smoothstep(2.5, 9.0, d) * step(0.0, h) * mix(1.0, 0.16, smoothstep(20.0, 140.0, h)) / (1.0 + sp * 0.012);
          vec3 w = c + side * position.x * size + axis * position.y * (size + sp * 0.0052);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: `varying vec2 vQ; varying float vA, vT; ${EMBER_GLSL}
        void main() { gl_FragColor = vec4(ember(vT) * smoothstep(1.0, 0.3, length(vQ)) * vA, 1.0); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }
}

// Hot air made visible: streaks of ember and ash running up the inside of a current.
export class Draft {
  constructor(level, currents) {
    const each = 240, points = currents.flatMap(({ from, to }) => Array.from({ length: 24 }, (_, i) => level.flown(from + ((to - from) * i) / 23).clone()));
    this.uniforms = { ...ATMOS, uLine: { value: points } };
    this.count = each * currents.length;
    this.mesh = new THREE.Mesh(quads(this.count, [['aLane', 1, (i) => i % currents.length]], 55), new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute float aLane; uniform vec3 uClock, uLine[${24 * currents.length}]; varying vec2 vQ; varying float vA, vT;
        vec3 along(float f) { f = clamp(f, 0.0, 0.9999) * 23.0; int i = int(f) + int(aLane + 0.5) * 24; return mix(uLine[i], uLine[i + 1], fract(f)); }
        void main() {
          vQ = position.xy; float t = uClock.x, f = fract(aSeed.x + t * mix(0.16, 0.30, aSeed.y));
          vec3 a = along(f), b = along(f + 0.01), way = normalize(b - a + 0.0001), side = normalize(cross(way, vec3(0.0, 1.0, 0.001))), up = cross(side, way);
          float turn = aSeed.z * 6.283 + f * 9.0 + t * 0.5, r = mix(9.0, 38.0, sqrt(aSeed.w));
          vec3 c = a + (side * cos(turn) + up * sin(turn)) * r;
          vec3 axis = normalize(way + (-side * sin(turn) + up * cos(turn)) * 0.25), eye = normalize(cameraPosition - c), wide = normalize(cross(axis, eye));
          float d = distance(c, cameraPosition);
          vT = mix(0.45, 0.88, aSeed.y); vA = smoothstep(4.0, 18.0, d) * smoothstep(360.0, 200.0, d) * smoothstep(0.0, 0.1, f) * smoothstep(1.0, 0.85, f);
          vec3 w = c + wide * position.x * mix(0.035, 0.11, aSeed.w) + axis * position.y * mix(1.6, 5.5, aSeed.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: `varying vec2 vQ; varying float vA, vT; ${EMBER_GLSL}
        void main() { float a = (1.0 - vQ.x * vQ.x) * smoothstep(-1.0, 0.7, vQ.y) * smoothstep(1.0, 0.8, vQ.y); gl_FragColor = vec4(ember(vT) * a * vA * 0.8, 1.0); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }
}
