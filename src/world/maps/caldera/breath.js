import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { surface } from '../../../render/surfaces.js';
import { detailTexture } from '../../../render/textures.js';
import { noise3 } from '../../../core/noise.js';
import { billboards } from '../../markers.js';
import { EMBER_GLSL, LAKE, LAVA } from './lava.js';
import { spatterCone, oreBucket } from './shapes.js';

const WARN = 0.62, PUFFS = 12;

// The vents. Each swells and shakes just before it blows, then throws a column of fire. Both are drawn
// from two numbers per vent: seconds since the last blast, and how far the next one has swollen.
export class Vents {
  constructor(level) {
    const n = Math.max(1, level.pads.length);
    this.pads = level.pads;
    this.state = Array.from({ length: n }, () => new THREE.Vector4(0, 9, 0, 0)); // x, since, swell, z
    this.size = Array.from({ length: n }, (_, i) => new THREE.Vector2(this.pads[i]?.radius ?? 9, 34 + (this.pads[i]?.lift ?? 0) * 1.15));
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
          if (x > 2.3) return;
          float up = position.y, top = size.y * (1.0 - exp(-x * 6.5)) * (1.0 + 0.22 * x), base = size.y * 1.1 * smoothstep(0.85, 2.3, x);
          float h = mix(base, top, up), a = atan(position.z, position.x);
          float n = texture2D(tDetail, vec2(a * 0.31831 * 0.5 + aId * 0.37, h * 0.011 - uClock.x * 0.95)).r, n2 = texture2D(tDetail, vec2(a * 0.31831, h * 0.037 - uClock.x * 2.3)).r;
          float wide = size.x * aShell.x * (0.36 + 0.62 * pow(up, 1.4) + 0.5 * smoothstep(0.08, 0.0, up)) * (1.0 - 0.55 * smoothstep(0.82, 1.0, up));
          wide *= 1.0 + (n - 0.45) * 2.1 + (n2 - 0.45) * 1.2;
          vec3 p = vec3(position.x * wide, h, position.z * wide);
          vN = normalize(vec3(position.x, 0.15, position.z));
          vJ = vec4(up, n * 0.6 + n2 * 0.5, aShell.y, smoothstep(0.0, 0.08, x) * (1.0 - smoothstep(1.1, 2.3, x)));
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

  // Seconds since this vent last blew and the clock time it did.
  update(time, race) {
    this.pads.forEach((pad, i) => {
      const { from, then } = { from: pad.beat.then?.from ?? Infinity, ...pad.beat }, { every, on, phase = 0 } = race >= from ? then : pad.beat, x = (((race + phase) % every) + every) % every, state = this.state[i];
      // A vent that has not opened yet is only a glow, until just before the mountain goes.
      if (!on) { state.y = 9; state.z = Math.max(0, 1 - (from - race) / 1.4); return; }
      state.y = race >= from && race - from < x ? 9 : x;
      state.z = Math.max(0, 1 - (every - x) / WARN);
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

const BEACON = 'void main() { float r = length(vQ); if (r > 1.0) discard; gl_FragColor = vec4(vTint.rgb * (pow(1.0 - r, 2.6) * 0.6 + exp(-r * r * 30.0) * 0.7) * vTint.a, 1.0); }';

// The ore line: a cable the length of the hall and the buckets that run on it.
export class OreLine {
  constructor(level) {
    this.root = new THREE.Group();
    this.plans = level.rides;
    // Buckets on the same line share one cable.
    const lines = [...new Map(this.plans.map((p) => [`${p.from} ${p.r} ${p.u}`, p])).values()];
    const parts = lines.map(({ from, to, r, u }) => {
      const points = Array.from({ length: 40 }, (_, i) => { const s = from - 24 + ((to - from + 48) * i) / 39; return level.track.place(s, r, u + 9.4 + 0.8 * Math.sin(i * 0.9)).clone(); });
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 160, 0.34, 6);
    });
    this.cable = new THREE.Mesh(parts.length ? mergeGeometries(parts) : new THREE.BufferGeometry(), surface('forgeIron'));
    const { iron, ore } = oreBucket();
    this.geometries = [this.cable.geometry, iron, ore];
    this.buckets = this.plans.map(() => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(iron, surface('forgeIron')), new THREE.Mesh(ore, surface('lavaRun')));
      g.traverse((o) => { o.castShadow = o.isMesh; });
      return g;
    });
    this.root.add(this.cable, ...this.buckets);
    this.glow = billboards(Math.max(1, this.plans.length), BEACON);
    this.plans.forEach((_, i) => this.glow.geometry.attributes.aTint.setXYZW(i, 1.0, 0.66, 0.24, 0));
  }

  update(time, run) {
    const { aPos, aTint, aSize } = this.glow.geometry.attributes;
    this.buckets.forEach((bucket, i) => {
      const ride = run.rides?.[i], shown = Boolean(ride) && !ride.out && ride.s > this.plans[i].from;
      if (shown !== bucket.visible) { aTint.setW(i, shown ? 1 : 0); aTint.needsUpdate = true; }
      bucket.visible = shown;
      if (!shown) return;
      bucket.position.copy(ride.position);
      bucket.rotation.set(Math.sin(time * 1.7) * 0.07, Math.atan2(ride.velocity.x, ride.velocity.z), Math.sin(time * 2.3) * 0.09, 'YXZ');
      aPos.setXYZ(i, ride.position.x, ride.position.y, ride.position.z);
      aSize.setXY(i, 9, 0.016);
      aPos.needsUpdate = aSize.needsUpdate = true;
    });
  }

  dispose() { for (const g of this.geometries) g.dispose(); }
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
