import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { surface } from '../../../render/surfaces.js';
import { detailTexture } from '../../../render/textures.js';
import { noise3 } from '../../../core/noise.js';
import { EMBER_GLSL, LAKE, LAVA } from './lava.js';
import { spatterCone } from './shapes.js';

const PUFFS = 12, SPENT = 2.3;

// Whoever flies here: you, or whoever you watch, and everyone you race.
export const racers = (run) => [run.flight, ...(run.rivals ?? []).filter((r) => !r.out)];

// The vents. Each burns like a torch and swells as somebody comes down on it. Then it bursts under them and throws a
// column of fire. All of it is drawn from two numbers per vent: seconds since the last blast, and how far it has swollen.
export class Vents {
  constructor(level) {
    this.pads = level.pads.map((pad, index) => ({ ...pad, index })).filter((pad) => pad.kind === 'vent');
    const n = this.pads.length;
    this.state = Array.from({ length: n }, () => new THREE.Vector4(0, 9, 0, 0)); // x, since, swell, z
    this.size = this.pads.map(({ radius }) => new THREE.Vector2(radius, 72));
    this.last = new Float32Array(n).fill(-99);
    this.pads.forEach((p, i) => { this.state[i].x = p.position.x; this.state[i].w = p.position.z; });
    const ids = new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1), own = { uVent: { value: this.state }, uSize: { value: this.size } };
    const copies = (g) => {
      const out = new THREE.InstancedBufferGeometry();
      out.setIndex(g.index);
      for (const [name, attr] of Object.entries(g.attributes)) out.setAttribute(name, attr);
      out.setAttribute('aId', ids);
      out.instanceCount = this.pads.length;
      return out;
    };
    const STATE = `attribute float aId; uniform vec4 uVent[${n}]; uniform vec2 uSize[${n}];`;

    this.cones = new THREE.InstancedMesh(spatterCone(), surface('cinderRock', true), n);
    const m = new THREE.Matrix4();
    this.pads.forEach((p, i) => this.cones.setMatrixAt(i, m.makeRotationY(i * 2.1).scale(_s.setScalar(p.radius / 9)).setPosition(p.position.x, LAKE, p.position.z)));
    this.cones.count = this.pads.length;
    this.cones.frustumCulled = false;

    this.bubble = new THREE.Mesh(copies(new THREE.SphereGeometry(1, 26, 9, 0, Math.PI * 2, 0, Math.PI / 2)), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, ...own, tLava: LAVA.tLava },
      vertexShader: /* glsl */ `${STATE} uniform vec3 uClock; varying vec3 vP; varying float vSwell; varying vec3 vN;
        void main() {
          vec4 v = uVent[int(aId + 0.5)]; float r = uSize[int(aId + 0.5)].x, k = v.z, calm = 0.16 + 0.05 * sin(uClock.x * 2.3 + aId * 3.0);
          vec3 p = position * r * vec3(0.80, mix(calm, 1.0, k * k) * step(0.35, v.y), 0.80);
          p.y += k * sin(uClock.x * 61.0 + aId * 2.0) * 0.5; p.xz *= 1.0 + 0.05 * k * sin(uClock.x * 47.0);
          vP = position * r + aId * 13.0; vN = normalize(position); vSwell = k; p += vec3(v.x, ${(LAKE + 2.6).toFixed(1)}, v.w);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec3 vP, vN; varying float vSwell; uniform sampler2D tLava; ${EMBER_GLSL}
        void main() {
          vec4 c = texture2D(tLava, vP.xz * 0.021 + vN.xz * 0.05);
          float split = smoothstep(mix(0.16, 0.55, vSwell), 0.0, c.r - (c.b - 0.5) * 0.3);
          vec3 col = ember(max(split * mix(0.75, 1.1, vSwell), mix(0.34, 0.74, vSwell) + (c.b - 0.5) * 0.25)) * (1.0 + vSwell * 0.8);
          #ifdef LIGHT
            col *= 0.6;
          #endif
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));

    const shells = [1, 0.56].map((r, k) => {
      const g = new THREE.CylinderGeometry(1, 1, 1, 22, 22, true).translate(0, 0.5, 0);
      g.deleteAttribute('uv');
      return g.setAttribute('aShell', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, i) => (i % 2 ? k : r)), 2));
    });
    this.jet = new THREE.Mesh(copies(mergeGeometries(shells)), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, ...own, tDetail: { value: detailTexture() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `${STATE} attribute vec2 aShell; uniform sampler2D tDetail; uniform vec3 uClock; varying vec3 vW, vN; varying vec4 vJ;
        void main() {
          vec4 v = uVent[int(aId + 0.5)]; vec2 size = uSize[int(aId + 0.5)]; float x = v.y;
          vJ = vec4(0.0); vN = vec3(0.0, 1.0, 0.0); vW = vec3(0.0); gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          float up = position.y, torch = smoothstep(1.5, 2.3, x), top = size.y * (1.0 - exp(-x * 6.5)) * (1.0 + 0.22 * x), base = size.y * 1.1 * smoothstep(0.85, 2.3, x);
          if (x > 2.3) { base = 0.0; top = size.y * (0.30 + 0.16 * v.z) * (0.92 + 0.08 * sin(uClock.x * 5.3 + aId * 2.0)); }
          float h = mix(base, top, up), a = atan(position.z, position.x);
          float n = texture2D(tDetail, vec2(a * 0.31831 * 0.5 + aId * 0.37, h * 0.011 - uClock.x * 0.95)).r, n2 = texture2D(tDetail, vec2(a * 0.31831, h * 0.037 - uClock.x * 2.3)).r;
          float wide = size.x * aShell.x * (0.36 + 0.62 * pow(up, 1.4) + 0.5 * smoothstep(0.08, 0.0, up)) * (1.0 - 0.55 * smoothstep(0.82, 1.0, up));
          wide *= 1.0 + (n - 0.45) * 2.1 + (n2 - 0.45) * 1.2;
          vec3 p = vec3(position.x * wide, h, position.z * wide);
          vN = normalize(vec3(position.x, 0.15, position.z));
          vJ = vec4(up, n * 0.6 + n2 * 0.5, aShell.y, x > 2.3 ? smoothstep(2.3, 3.1, x) * 0.9 : smoothstep(0.0, 0.08, x) * (1.0 - smoothstep(1.1, 2.3, x)));
          vW = p + vec3(v.x, ${(LAKE + 1).toFixed(1)}, v.w);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec3 vW, vN; varying vec4 vJ; uniform sampler2D tDetail;
        ${SKY_GLSL}${EMBER_GLSL}
        void main() {
          float face = abs(dot(normalize(vN), normalize(cameraPosition - vW)));
          float n = texture2D(tDetail, vec2(atan(vN.z, vN.x) * 0.6366, vW.y * 0.021 - uClock.x * 1.5)).r;
          #ifdef LIGHT
            float n2 = n;
          #else
            float n2 = texture2D(tDetail, vec2(atan(vN.z, vN.x) * 1.9 + vJ.y * 0.3, vW.y * 0.063 - uClock.x * 2.7)).r;
          #endif
          // Torn into tongues with dark gaps, more of them the higher it gets. Only the heart of the core is white.
          float tongue = n * 0.60 + n2 * 0.40 + vJ.y * 0.30, body = smoothstep(0.02, 0.60, face) * smoothstep(mix(0.44, 0.92, vJ.x), mix(0.62, 1.04, vJ.x), tongue) * vJ.w;
          float T = mix(0.58, 0.97, vJ.z * face * face) - vJ.x * mix(0.20, 0.30, vJ.z) + (n - 0.5) * 0.62 + (n2 - 0.5) * 0.62;
          vec3 col = ember(max(T, 0.16)); body *= smoothstep(8.0, 46.0, distance(cameraPosition, vW));
          #ifdef LIGHT
            col *= vec3(0.62, 0.44, 0.28);
          #endif
          gl_FragColor = vec4(col * body * mix(0.72, 0.95, vJ.z), body * mix(0.78, 0.45, vJ.z));
        }`,
    }));
    // Ash the blast leaves behind: it rolls off the top, lit from below while there is still fire under it.
    const puffs = new THREE.InstancedBufferGeometry(), N = n * PUFFS;
    puffs.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    puffs.setIndex([0, 1, 2, 0, 2, 3]);
    puffs.setAttribute('aId', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N }, (_, i) => i % n), 1));
    puffs.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: N * 4 }, (_, i) => noise3(i * 5.17, i * 2.3, 1.5) * 0.7 + 0.5), 4));
    puffs.instanceCount = N;
    this.ash = new THREE.Mesh(puffs, new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, ...own, tDetail: { value: detailTexture() } }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `attribute vec4 aSeed; ${STATE} varying vec2 vQ; varying vec4 vK; varying vec3 vW;
        void main() {
          vec4 v = uVent[int(aId + 0.5)]; vec2 size = uSize[int(aId + 0.5)]; float born = 0.22 + aSeed.x * 0.75, age = v.y - born, life = 1.5 + aSeed.w;
          vQ = position.xy; vK = vec4(aSeed.yz, 0.0, 0.0); vW = vec3(0.0); gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          if (age < 0.0 || age > life) return;
          float k = age / life, turn = aSeed.y * 25.0, out1 = size.x * (0.35 + 1.1 * sqrt(k)) * (0.4 + aSeed.z);
          vec3 p = vec3(v.x + cos(turn) * out1, ${LAKE.toFixed(1)} + size.y * mix(0.45, 1.05, aSeed.x) + 16.0 * sqrt(k) * (0.6 + aSeed.w), v.w + sin(turn) * out1);
          vK.z = smoothstep(0.0, 0.10, k) * (1.0 - smoothstep(0.45, 1.0, k)) * smoothstep(8.0, 45.0, distance(cameraPosition, p)); vK.w = 1.0 - smoothstep(0.0, 1.5, v.y);
          vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * size.x * (0.55 + 1.15 * sqrt(k)); vW = p;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vK; varying vec3 vW; uniform sampler2D tDetail;
        ${SKY_GLSL}
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          float n = texture2D(tDetail, vQ * 0.16 + vK.xy).r;
          float a = smoothstep(0.42, 0.80, n + (1.0 - r) * 0.62 - 0.12) * smoothstep(1.0, 0.55, r) * vK.z * 0.80;
          vec3 c = mix(vec3(0.030, 0.028, 0.031), vec3(0.115, 0.112, 0.125), clamp(n * 0.7 + vQ.y * 0.4, 0.0, 1.0)) + vec3(1.0, 0.28, 0.05) * clamp(0.45 - vQ.y * 0.7 + (n - 0.5), 0.0, 1.2) * (0.06 + 0.75 * vK.w);
          gl_FragColor = vec4(c, a);
        }`,
    }));
    this.ash.renderOrder = 2; this.ash.frustumCulled = false;
    this.shell = shells[0].index.count;
    this.jet.renderOrder = 3;
    for (const mesh of [this.bubble, this.jet]) mesh.frustumCulled = false;
  }

  update(time, run) {
    const all = racers(run);
    this.pads.forEach((pad, i) => {
      let near = Infinity;
      all.forEach(({ position: p }, k) => {
        const d = Math.hypot(p.x - pad.position.x, p.z - pad.position.z);
        near = Math.min(near, d);
        // Rivals tell us where they are, not what threw them.
        if (k && d < pad.radius && time - this.last[i] > 1.2) this.last[i] = time;
      });
      const mine = run.padAt?.[pad.index] ?? -9;
      if (mine >= 0 && run.time - mine < SPENT) this.last[i] = Math.max(this.last[i], time - (run.time - mine));
      const state = this.state[i], since = time - this.last[i];
      state.y = since < 0 || since > 90 ? 90 : since;
      state.z += (THREE.MathUtils.smoothstep(170 - near, 0, 140) * Number(state.y > SPENT) - state.z) * 0.2;
    });
  }

  setQuality(q) {
    this.ash.geometry.instanceCount = this.pads.length * (q.light ? 4 : PUFFS);
    this.jet.geometry.setDrawRange(q.light ? this.shell : 0, q.light ? this.shell : Infinity);
    for (const { material } of [this.bubble, this.jet]) {
      if (!!material.defines.LIGHT === !!q.light) continue;
      if (q.light) material.defines.LIGHT = 1;
      else delete material.defines.LIGHT;
      material.needsUpdate = true;
    }
  }

  dispose() {
    this.cones.geometry.dispose();
    this.cones.dispose();
    for (const mesh of [this.bubble, this.jet, this.ash]) { mesh.geometry.dispose(); mesh.material.dispose(); }
  }
}

const POINTS = 20, EACH = 12;

// What a low pass tears off the lake: a line of sparks and splashes that stays where it was made.
export class Wake {
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), n = POINTS * EACH;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => noise3(i * 7.31, i * 1.7, 0.5) * 0.7 + 0.5), 4));
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i % POINTS), 1));
    g.instanceCount = n;
    this.trail = Array.from({ length: POINTS }, () => new THREE.Vector4(0, 0, 0, -99));
    this.next = 0;
    this.wait = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, uTrail: { value: this.trail } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec4 aSeed; attribute float aAt; uniform vec4 uTrail[${POINTS}]; uniform vec3 uClock; varying vec2 vQ; varying float vT;
        void main() {
          vec4 at = uTrail[int(aAt + 0.5)]; float age = uClock.x - at.w - aSeed.w * 0.06, life = 0.9 + aSeed.x * 0.5;
          vQ = position.xy; vT = 0.0; gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          if (age < 0.0 || age > life) return;
          float turn = aSeed.y * 25.0; vec3 v = vec3(cos(turn) * 7.0, 7.0 + aSeed.z * 10.0, sin(turn) * 7.0);
          vec3 p = vec3(at.x, ${LAKE.toFixed(1)}, at.z) + v * age; p.y -= 11.0 * age * age; v.y -= 22.0 * age;
          vec3 axis = normalize(v), side = normalize(cross(axis, normalize(cameraPosition - p)));
          vT = 1.0 - 0.6 * age / life;
          p += side * position.x * (0.10 + 0.20 * aSeed.x) + axis * position.y * (0.3 + 0.045 * length(v));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `varying vec2 vQ; varying float vT; ${EMBER_GLSL} void main() { gl_FragColor = vec4(ember(vT) * smoothstep(1.0, 0.35, length(vQ)), 1.0); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  update(dt, time, run) {
    this.mesh.visible = run.skim > 0 || time - this.last < 1.6;
    if (!(run.skim > 0.2) || (this.wait -= dt) > 0) return;
    this.wait = 0.045;
    this.last = time;
    const p = run.flight.position;
    this.trail[this.next = (this.next + 1) % POINTS].set(p.x, p.y, p.z, time);
  }
}

const _s = new THREE.Vector3();
