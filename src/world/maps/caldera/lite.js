import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { noise3, smoothstep } from '../../../core/noise.js';
import { LAKE, LAVA } from './lava.js';

// Low and Ultra Low. Every stretch of the course is one mesh in world space whose corners already know the
// daylight, the lake below them and the lava falls near them. A pixel reads one picture of broken stone.
const BAND = 170, REACH = 900;
const SUN = [0.42, 0.57, -0.70];

// tile: metres per picture. tone: how pale. pick: 0 rock, 1 masonry, 2 iron. hot: how readily it cracks open.
const STUFF = {
  cinderRock: { tile: 27, tone: 0.30, pick: 0, hot: 1 }, cinderColumns: { tile: 17, tone: 0.27, pick: 0, hot: 0.35 }, lavaTube: { tile: 34, tone: 0.30, pick: 0, hot: 1.5 },
  craterWall: { tile: 380, tall: 170, tone: 0.42, pick: 0, hot: 0 }, mountain: { tile: 46, tone: 0.34, pick: 0, hot: 0 }, forgeStone: { tile: 18.4, tone: 0.46, pick: 1, hot: 0 }, forgeIron: { tile: 9, tone: 0.24, pick: 2, hot: 0 },
  oldBone: { tile: 21, tone: 0.95, pick: 2, hot: 0.2 }, lavaRun: { tile: 30, tone: 0.2, pick: 0, melt: 0.95 }, hotIron: { tile: 12, tone: 0.24, pick: 2, hot: 0 },
};

const VERTEX = /* glsl */ `
attribute vec4 aFace, aLight; attribute vec2 aUv;
uniform vec3 uClock, uHorizon; uniform vec4 uBlast[3]; uniform float uRage;
varying vec4 vA, vB, vC; varying vec3 vT, vAir;
void main() {
  vec3 p = position, n = aFace.xyz; float code = aFace.w * 127.0, h = max(p.y - ${LAKE.toFixed(1)}, 0.0), up = n.y * 0.5 + 0.5, ao = aLight.x;
  float bone = step(0.75, aLight.z), stone = step(0.5, code) * step(code, 1.5), iron = step(1.5, code);
  float sun = max(dot(n, vec3(${SUN.join()})) * 0.85 + 0.12, 0.0), ash = smoothstep(0.30, 0.95, n.y) * (1.0 - iron * 0.6) * (0.55 + 0.45 * ao);
  vec3 day = vec3(0.34, 0.40, 0.56) * (0.22 + 0.95 * up * up) + vec3(0.62, 0.76, 1.0) * sun * 1.35;
  day = mix(day, vec3(0.62, 0.30, 0.22) * (0.25 + 0.9 * up), uRage * 0.55) * ao + uClock.y * (0.4 + 0.6 * up);
  float warm = aLight.y * aLight.y * 4.0 * (1.0 + 0.5 * uRage);
  for (int i = 0; i < 3; i++) {
    vec4 b = uBlast[i]; vec3 l = vec3(b.x, clamp(p.y, ${LAKE.toFixed(1)}, b.y), b.z) - p; float d2 = dot(l, l) + 1.0;
    warm += b.w * max(dot(n, l) * inversesqrt(d2) * 0.8 + 0.2, 0.0) / (d2 + 260.0);
  }
  float tone = aLight.z * 0.30;
  vT = mix(vec3(0.98, 0.96, 1.05), vec3(1.30, 0.80, 0.58), iron * 0.55 * (1.0 - bone)) * tone;
  vA = vec4(aUv * 64.0, h, 0.0); vB = vec4(day, ash); vC = vec4(warm, aLight.w * 1.2 * (1.0 + 0.35 * uRage * step(0.02, aLight.w)), stone, iron);
  float d = distance(cameraPosition, p); vA.w = (1.0 - exp(-d * 0.00105)) * FADE;
  vAir = mix(vec3(0.225, 0.100, 0.072), vec3(0.082, 0.082, 0.104), smoothstep(-10.0, 130.0, h)) * (1.0 + 0.35 * uRage);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const FRAGMENT = /* glsl */ `
varying vec4 vA, vB, vC; varying vec3 vT, vAir; uniform sampler2D tStone;
void main() {
  vec4 s = texture2D(tStone, vA.xy);
  float r = s.r + (s.b - s.r) * vC.z + (s.a - s.r) * vC.w;
  float ash = smoothstep(0.38, 0.62, vB.a + (r - 0.5) * 0.9);
  vec3 body = mix(vT * (0.10 + r * r * 2.3), vec3(0.150, 0.146, 0.152) * (0.40 + 0.85 * r), ash);
  vec3 c = body * vB.rgb + (vT * (0.25 + 3.4 * (1.0 - r) * (1.0 - r)) + ash * 0.03) * vec3(1.0, 0.36, 0.07) * vC.x;
  float foot = max(0.0, 1.0 - vA.z * 0.115); foot *= foot; c += vec3(1.25, 0.34, 0.03) * foot * foot * (0.35 + 1.1 * r);
  float hot = clamp((vC.y - s.g) * 5.0, 0.0, 1.0); hot *= hot;
  c += vec3(1.55, 0.30 + 0.62 * hot, 0.02 + 0.16 * hot) * hot * (0.55 + 0.6 * r);
  gl_FragColor = vec4(mix(c, vAir, vA.w), 1.0);
}`;

// What a piece looks like before anyone places it: faces, soft normals, and how deep each corner sits.
const cooked = new WeakMap();
function cook(geometry, facet) {
  if (cooked.has(geometry)) return cooked.get(geometry);
  const p = geometry.attributes.position, q = geometry.attributes.normal, n = p.count, idx = geometry.index?.array ?? Uint32Array.from({ length: n }, (_, i) => i), sum = new Float32Array(n * 4);
  if (geometry.index) for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = idx[i + k], b = idx[i + (k + 1) % 3];
    const x = p.getX(b) - p.getX(a), y = p.getY(b) - p.getY(a), z = p.getZ(b) - p.getZ(a), l = 1 / (Math.hypot(x, y, z) || 1);
    sum[a * 4] += x * l; sum[a * 4 + 1] += y * l; sum[a * 4 + 2] += z * l; sum[a * 4 + 3]++;
    sum[b * 4] -= x * l; sum[b * 4 + 1] -= y * l; sum[b * 4 + 2] -= z * l; sum[b * 4 + 3]++;
  }
  const deep = new Float32Array(n);
  for (let i = 0; i < n; i++) if (sum[i * 4 + 3]) deep[i] = (sum[i * 4] * q.getX(i) + sum[i * 4 + 1] * q.getY(i) + sum[i * 4 + 2] * q.getZ(i)) / sum[i * 4 + 3];
  const out = { idx, p: p.array, q: q.array, uv: geometry.attributes.uv?.array, deep, facet };
  cooked.set(geometry, out);
  return out;
}

class Band {
  constructor(corners) { this.n = 0; this.pos = new Float32Array(corners * 3); this.face = new Int8Array(corners * 4); this.light = new Uint8Array(corners * 4); this.uv = new Int16Array(corners * 2); }

  add(kind, geometry, matrix, fires, seed) {
    const { tile, tall = tile, tone, pick, hot = 0, melt = 0 } = STUFF[kind], { idx, p, q, uv, deep, facet } = cook(geometry, kind === 'craterWall' || kind === 'mountain' ? 0.45 : 0.6), e = matrix.elements;
    const W = this._w ??= new Float32Array(9), Q = this._q ??= new Float32Array(9), size = Math.hypot(e[0], e[1], e[2]);
    for (let i = 0; i < idx.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const j = idx[i + k] * 3, x = p[j], y = p[j + 1], z = p[j + 2], nx = q[j], ny = q[j + 1], nz = q[j + 2];
        W[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        Q[k * 3] = (e[0] * nx + e[4] * ny + e[8] * nz) / size; Q[k * 3 + 1] = (e[1] * nx + e[5] * ny + e[9] * nz) / size; Q[k * 3 + 2] = (e[2] * nx + e[6] * ny + e[10] * nz) / size;
      }
      // Nothing under the lava is ever seen.
      if (W[1] < LAKE - 1.5 && W[4] < LAKE - 1.5 && W[7] < LAKE - 1.5) continue;
      const ax = W[3] - W[0], ay = W[4] - W[1], az = W[5] - W[2], bx = W[6] - W[0], by = W[7] - W[1], bz = W[8] - W[2];
      let fx = ay * bz - az * by, fy = az * bx - ax * bz, fz = ax * by - ay * bx;
      const l = Math.hypot(fx, fy, fz);
      if (l < 1e-6) continue;
      fx /= l; fy /= l; fz /= l;
      const X = Math.abs(fx), Y = Math.abs(fy), Z = Math.abs(fz), flat = Y > X && Y > Z;
      let u0 = 0, v0 = 0;
      for (let k = 0; k < 3; k++) {
        const at = this.n++, x = W[k * 3], y = W[k * 3 + 1], z = W[k * 3 + 2], c = idx[i + k];
        let nx = Q[k * 3] + (fx - Q[k * 3]) * facet, ny = Q[k * 3 + 1] + (fy - Q[k * 3 + 1]) * facet, nz = Q[k * 3 + 2] + (fz - Q[k * 3 + 2]) * facet;
        const m = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= m; ny *= m; nz *= m;
        this.pos[at * 3] = x; this.pos[at * 3 + 1] = y; this.pos[at * 3 + 2] = z;
        this.face[at * 4] = nx * 127; this.face[at * 4 + 1] = ny * 127; this.face[at * 4 + 2] = nz * 127; this.face[at * 4 + 3] = pick;
        let u = (flat ? x : X > Z ? z : x) / tile + seed, v = (flat ? z : y) / tall;
        if (!k) { u0 = Math.floor(u); v0 = Math.floor(v); }
        u -= u0; v -= v0;
        this.uv[at * 2] = Math.max(-32767, Math.min(32767, u * 512)); this.uv[at * 2 + 1] = Math.max(-32767, Math.min(32767, v * 512));
        const h = Math.max(0, y - LAKE), under = 0.5 - 0.5 * ny, blot = noise3(x * 0.045 + seed * 9, y * 0.06, z * 0.045), slow = noise3(x * 0.013, y * 0.02 + 7, z * 0.013 + seed);
        let warm = (Math.exp(-h / 26) * 2.6 + 0.10) * (0.08 + under ** 1.6) ;
        for (const f of fires) {
          const dx = f.x - x, dy = Math.max(f.y0, Math.min(f.y1, y)) - y, dz = f.z - z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < 9000) warm += (f.power / 90) * 14 * Math.max(0, ((nx * dx + ny * dy + nz * dz) / Math.sqrt(d2 + 1)) * 0.85 + 0.15) / (d2 + 110) * (1 - d2 / 9000);
        }
        const open = Math.max(0.35, Math.min(1.15, 1 - deep[c] * 1.5));
        const near = uv && (kind === 'craterWall' || kind === 'mountain' || kind === 'lavaTube') ? uv[c * 2] : 0;
        if (kind === 'lavaTube') warm *= 0.55;
        warm += near * (kind === 'lavaTube' ? 0.9 : near * 5.0);
        let glow = hot * smoothstep(0.02, 0.34, slow + 0.42 * Math.exp(-h / 22) - 0.10) * Math.exp(-h / 42) * 0.34 + melt + (kind === 'lavaTube' ? near * 0.55 : 0);
        if (uv && uv[c * 2] > 9000) glow = 0.86;
        if (kind === 'hotIron') glow = 0.9 * Math.exp(-((uv[c * 2] / 34) ** 2));
        this.light[at * 4] = Math.min(1, open * 0.87) * 255; this.light[at * 4 + 1] = Math.min(1, Math.sqrt(warm / 4)) * 255;
        this.light[at * 4 + 2] = Math.min(1, tone * (1 + blot * 0.55 + slow * 0.4) * (0.75 + 0.35 * open)) * 255; this.light[at * 4 + 3] = Math.min(1, glow / 1.2) * 255;
      }
    }
  }

  build() {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('aFace', new THREE.BufferAttribute(this.face.slice(0, n * 4), 4, true));
    g.setAttribute('aLight', new THREE.BufferAttribute(this.light.slice(0, n * 4), 4, true));
    g.setAttribute('aUv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2, true));
    g.computeBoundingSphere();
    return g;
  }
}

// `pieces`: { kind, geometry, matrix, s } with s the distance along the course, or null for what is always there.
export function litBands(pieces, fires) {
  const bands = new Map();
  for (const piece of pieces) { const key = piece.s === null ? 'far' : Math.floor(piece.s / BAND); if (!bands.has(key)) bands.set(key, []); bands.get(key).push(piece); }
  return [...bands].map(([key, list]) => {
    const band = new Band(list.reduce((n, { geometry: g }) => n + (g.index?.count ?? g.attributes.position.count), 0));
    for (const { kind, geometry, matrix } of list) band.add(kind, geometry, matrix, fires, Math.abs(Math.sin(matrix.elements[12] * 1.7 + matrix.elements[14] * 0.31)));
    return [key, band.build()];
  });
}

export class Lite {
  constructor(bands) {
    this.root = new THREE.Group();
    this.uniforms = { ...ATMOS, tStone: LAVA.tStone, uRage: LAVA.uRage, uBlast: { value: [0, 1, 2].map(() => new THREE.Vector4()) } };
    const material = (fade) => new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, defines: { FADE: fade } });
    this.near = material('0.95'); this.far = material('0.62');
    this.bands = bands.map(([key, geometry]) => {
      const mesh = new THREE.Mesh(geometry, key === 'far' ? this.far : this.near);
      mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
      if (key === 'far') mesh.frustumCulled = false;
      this.root.add(mesh);
      return mesh;
    });
  }

  update(eye) { for (const mesh of this.bands) mesh.visible = mesh.material === this.far || mesh.geometry.boundingSphere.distanceToPoint(eye) < REACH; }

  dispose() { for (const mesh of this.bands) mesh.geometry.dispose(); this.near.dispose(); this.far.dispose(); }
}
