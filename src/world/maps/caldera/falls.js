import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { made } from '../../../core/made.js';
import { EMBER_GLSL, LAKE, LAVA } from './lava.js';

const G = 9.8;

// A rope of lava with real girth. `path(t)` gives a point, `side` its width direction, and time is
// carried on the mesh so clots drop exactly as fast as they should.
function rope({ path, side, width, thick, until, rows, spread = 0.35, reach = 1, around = 20, phase = 0 }) {
  const position = [], normal = [], flow = [], index = [], p = new THREE.Vector3(), q = new THREE.Vector3(), out = new THREE.Vector3(), v = new THREE.Vector3();
  for (let k = 0; k <= rows; k++) {
    const f = k / rows, t = until * Math.pow(f, 0.72);
    path(t, p); path(t + 0.02, q);
    v.subVectors(q, p).normalize();
    out.crossVectors(side, v).normalize();
    if (out.y < 0) out.negate();
    const w = (width / 2) * (1 + spread * f), h = thick * (1 - 0.2 * f);
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      position.push(p.x + side.x * c * w + out.x * s * h, p.y + side.y * c * w + out.y * s * h, p.z + side.z * c * w + out.z * s * h);
      _n.copy(side).multiplyScalar(c * h).addScaledVector(out, s * w).normalize();
      normal.push(_n.x, _n.y, _n.z);
      flow.push(phase + c * (reach > 2 ? 12.5 : w), t, f, reach);
    }
  }
  for (let k = 0; k < rows; k++) for (let i = 0; i < around; i++) {
    const a = k * (around + 1) + i, b = a + around + 1;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4));
  g.setIndex(index);
  return g;
}

// Streams on a slope are drawn as if a little nearer, because the coarse rock they lie on pokes through.
const PROUD = 'if (aFlow.w > 2.0) { vec4 near = projectionMatrix * viewMatrix * vec4(p + (cameraPosition - p) * 0.03, 1.0); gl_Position.z = near.z / near.w * gl_Position.w; }';

// `falls`: { at, dir, width, speed } in world space. `runs`: streams that hug a slope, as lists of points.
export class Falls {
  constructor(falls, runs = [], sheets = []) {
    this.list = falls.map((f) => {
      const until = (Math.sqrt(f.lift ** 2 + 2 * G * (f.at.y - LAKE + 1.5)) + f.lift) / G;
      const path = (t, out) => out.copy(f.at).addScaledVector(f.dir, f.speed * t).setY(f.at.y + f.lift * t - 0.5 * G * t * t);
      return { ...f, until, foot: path(until, new THREE.Vector3()), path };
    });
    const ropes = () => [
      ...this.list.map(({ path, dir, width, thick, until }, i) => ({ path, phase: i * 7.3, side: new THREE.Vector3(-dir.z, 0, dir.x), width, thick: thick ?? 0.85 + width * 0.07, until, rows: 46 })),
      ...runs.map(({ points, width, thick = 1.6, speed = 16 }) => {
        const curve = new THREE.CatmullRomCurve3(points), length = curve.getLength(), t0 = curve.getTangentAt(0.5);
        return { path: (t, out) => curve.getPointAt(Math.min(1, (t * speed) / length), out), side: new THREE.Vector3(-t0.z, 0, t0.x).normalize(), width, thick, until: length / speed, rows: 40, spread: 0.7, reach: 4 };
      }),
    ];
    Object.assign(this, made('caldera falls', () => ({
      full: mergeGeometries([...ropes().map(rope), ...sheets.map((s) => s.full)]),
      simple: mergeGeometries([...ropes().map((o) => rope({ ...o, rows: o.rows >> 1, around: 8 })), ...sheets.map((s) => s.simple)]),
    })));
    this.mesh = new THREE.Mesh(this.full, new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, tDetail: { value: detailTexture() }, tLava: LAVA.tLava },
      vertexShader: /* glsl */ `
        attribute vec4 aFlow; varying vec4 vF; varying vec3 vW, vN; varying float vClot;
        uniform sampler2D tDetail; uniform vec3 uClock;
        void main() {
          vF = aFlow; vec3 p = position;
          #ifdef LIGHT
            float w = aFlow.y * 3.1 - uClock.x * 3.1 / aFlow.w; vClot = 0.12 * sin(w * 2.3 + aFlow.x * 0.5) + 0.07 * sin(w * 5.1 + aFlow.x); vW = p; vN = normal;
            p += normal * vClot * 4.0 * smoothstep(0.02, 0.5, aFlow.z) * min(aFlow.w, 2.0);
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); ${PROUD}
            return;
          #endif
          float age = (aFlow.y - uClock.x) / aFlow.w, free = smoothstep(0.02, 0.5, aFlow.z);
          float clot = texture2D(tDetail, vec2(aFlow.x * 0.021 / aFlow.w + position.x * 0.0013, age * 0.31)).r - 0.42;
          float clot2 = texture2D(tDetail, vec2(aFlow.x * 0.055 / aFlow.w + 0.3, age * 0.83 + position.z * 0.002)).r - 0.45;
          vClot = clot + clot2 * 0.5;
          p += normal * (clot * 2.6 + clot2 * 2.0) * free * mix(1.0, 1.6, aFlow.z) * min(aFlow.w, 2.5);
          vW = p; vN = normal;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); ${PROUD}
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vF; varying vec3 vW, vN; varying float vClot; uniform sampler2D tDetail, tLava;
        ${SKY_GLSL}${EMBER_GLSL}
        void main() {
          float age = (vF.y - uClock.x) / vF.w, x = vF.x / vF.w;
          #ifdef LIGHT
            vec4 s = texture2D(tDetail, vec2(age * 0.10, x * 0.17));
            float K = clamp(1.0 - 0.30 * vF.z + vClot * 0.5 - smoothstep(0.40, 0.62, s.a * 0.7 + s.r * 0.35) * 0.50 - step(2.0, vF.w) * smoothstep(5.0, 12.0, abs(vF.x)) * 0.36, 0.16, 0.95);
            gl_FragColor = vec4(1.5 * K * sqrt(K), 0.98 * K * K * K, 0.22 * K * K * K * K * K, 1.0); return;
          #endif
          float a = texture2D(tDetail, vec2(x * 0.115, age * 0.16)).r, b = texture2D(tDetail, vec2(age * 0.045, x * 0.31 + a * 0.05)).a;
          float c = texture2D(tLava, vec2(x * 0.11 + b * 0.05, age * 0.36)).b, e = texture2D(tDetail, vec2(age * 0.11 + a * 0.2, x * 0.74)).a;
          float strand = b * 0.5 + e * 0.28 + c * 0.22;
          // What falls free tears into clots a few metres long, with gaps between them that open on the way down.
          float lump = texture2D(tDetail, vec2(x * 0.075 + b * 0.10, age * 0.80 + a * 0.12)).r, bead = texture2D(tDetail, vec2(x * 0.21 + a * 0.2, age * 1.9)).r;
          float whole = lump * 0.62 + bead * 0.38;
          if (vF.w < 2.0 && strand * 0.55 + whole * 0.62 + vClot * 0.3 < mix(0.30, 0.60, smoothstep(0.05, 0.9, vF.z))) discard;
          vec3 v = normalize(cameraPosition - vW);
          float rim = 1.0 - abs(dot(normalize(vN), v));
          float skin = smoothstep(0.44, 0.62, strand + (a - 0.5) * 0.5);
          float T = mix(0.88, 0.64, vF.z) - skin * mix(0.34, 0.40, vF.z) - rim * rim * 0.16 + vClot * 0.22 + smoothstep(0.42, 0.30, strand) * 0.14;
          if (vF.w > 2.0) T = mix(0.86, 0.56, vF.z) - smoothstep(0.42, 0.60, a * 0.6 + b * 0.4) * 0.42 - smoothstep(5.0, 12.5, abs(vF.x)) * 0.42;
          float vein = texture2D(tDetail, vec2(age * 0.23 + c * 0.1, x * 1.65 + a * 0.3)).a, clot = texture2D(tDetail, vec2(x * 0.42, age * 0.95)).b;
          if (vF.w < 2.0) T = mix(0.90, 0.72, vF.z) - smoothstep(0.40, 0.60, whole + (vein - 0.5) * 0.30) * 0.50 + (strand - 0.45) * 0.30 + (clot - 0.5) * 0.16 - rim * rim * 0.20;
          vec3 col = ember(max(T, 0.22));
          gl_FragColor = vec4(applyAir(col, cameraPosition, vW - cameraPosition), 1.0);
        }`,
      side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
  }

  setQuality(q) {
    const { material } = this.mesh;
    this.mesh.geometry = q.light ? this.simple : this.full;
    if (!!material.defines.LIGHT === !!q.light) return;
    if (q.light) material.defines.LIGHT = 1;
    else delete material.defines.LIGHT;
    material.needsUpdate = true;
  }

  dispose() {
    this.full.dispose();
    this.simple.dispose();
    this.mesh.material.dispose();
  }
}

const _n = new THREE.Vector3();
