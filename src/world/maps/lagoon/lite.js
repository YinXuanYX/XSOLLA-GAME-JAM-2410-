import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { surface } from '../../../render/surfaces.js';
import { prefab } from '../../prefabs.js';
import { noise3, rng } from '../../setpieces/util.js';
import { SHOALS } from './bay.js';
import { AREA, sampleChart } from './chart.js';
import { spots } from './distance.js';
import { grow } from './jungle.js';
import { BARE, FAR } from './karst.js';
import { leafMaterial, rockMaterial } from './paint.js';
import { clamp, coarsen, smooth } from './sdf.js';
import { smallTile } from './tiles.js';
import { made } from '../../../core/made.js';

// Low and Ultra Low. The sea is a handful of big triangles that read depth, shore and light from one small picture of the
// bay. Plants are solid clumps, merged by stretch. Rock further off than FAR is drawn from one merged, crude copy.
const BAND = 150;
const bandOf = (z) => Math.floor(-z / BAND);

const SEA_VERT = /* glsl */ `
varying vec3 vP;
void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
// uBay: R depth (root), G metres to the shore / 16, B light (under 0.3 in the cave), A reef and weed.
// tTile: slopes in RG, foam lace in B, caustic light in A.
const SEA_FRAG = /* glsl */ `
varying vec3 vP; uniform vec4 uArea;
uniform sampler2D tTile, tBay; uniform vec3 uClock, uSunDir, uSunCol, uHorizon, uMid, uFogParams;
void main() {
  float t = uClock.x; vec2 p = vP.xz; vec3 dir = vP - cameraPosition; float dist = length(dir); dir /= dist;
  vec4 bay = texture2D(tBay, (p - uArea.xy) * uArea.zw);
  float depth = bay.r * bay.r * 40.0, shore = bay.g * 16.0, sky = min(1.0, bay.b * 3.33), sun = mix(0.42, 1.0, max(0.0, bay.b - 0.3) * 1.43);
  vec4 a = texture2D(tTile, (p + sin(p.yx * 0.021 + t * 0.10) * 5.0) * 0.031 + vec2(t * 0.013, t * 0.009));
  vec2 m = (a.xy - 0.5) * mix(0.34, 0.60, bay.r);
  vec3 N = normalize(vec3(-m.x, 1.0, -m.y)), R = reflect(dir, N);
  float graze = 1.0 - max(dot(N, -dir), 0.0), f = 0.02 + 0.66 * graze * graze * graze * graze;
  // Sand, reef or weed seen through more and more water.
  vec3 ground = mix(vec3(0.84, 0.75, 0.56), vec3(0.105, 0.135, 0.075), bay.a) * (0.72 + a.a * 1.5 * exp(-depth * 0.22));
  vec3 c = ground * sun * exp(-vec3(0.34, 0.052, 0.040) * depth * 1.7) + mix(vec3(0.010, 0.44, 0.46), vec3(0.004, 0.115, 0.250), 1.0 - exp(-depth * 0.105)) * (0.45 + 0.55 * sun) * (1.0 - exp(-depth * 0.30));
  c = mix(vec3(0.0, 0.17, 0.19) * (0.4 + exp(-depth * 0.2)), c, mix(0.12, 1.0, sky));
  c = mix(c, mix(uHorizon * 0.92, uMid * 0.80, min(1.0, abs(R.y) * 2.4)) * mix(0.10, 1.0, sky), f);
  float glint = max(dot(R, uSunDir), 0.0); glint *= glint; glint *= glint; glint *= glint; glint *= glint; glint *= glint; glint *= glint;
  c += uSunCol * glint * 0.55 * sun * sky;
  float edge = shore + sin(t * 0.6 + p.x * 0.05 + p.y * 0.04) * 0.55;
  float foam = smoothstep(1.9, 0.1, edge) * (0.30 + a.b) + smoothstep(1.1, 0.0, abs(edge - 3.6)) * a.b * 0.8;
  c = mix(c, vec3(0.93, 0.97, 0.98) * sun * mix(0.3, 1.0, sky), min(0.9, foam));
  gl_FragColor = vec4(mix(uHorizon, c, exp(-uFogParams.x * dist * 1.12)), 1.0);
}`;

function bayTexture(chart, lit) {
  const { nx, nz, depth, shore } = chart, out = new Uint8Array(nx * nz * 4);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = k * nx + i, x = AREA[0] + (i + 0.5) / nx / AREA[2], z = AREA[1] + (k + 0.5) / nz / AREA[3], rim = Math.min(i, k, nx - 1 - i, nz - 1 - k), out1 = smooth(14, 1, rim), deep = Math.max(0, -depth[c]);
    const patch = smooth(0.02, 0.30, noise3(x * 0.021, 3, z * 0.021) + 0.6 * noise3(x * 0.066, 9, z * 0.066)) * smooth(1.2, 3.0, deep) * smooth(24, 9, deep);
    const sun = lit.sky[c] > 0.98 ? 0.3 + 0.7 * lit.sun[c] : 0.3 * lit.sky[c];
    out.set([Math.sqrt(clamp((deep + (30 - deep) * out1) / 40)) * 255, clamp(Math.min(shore[c], deep * 3.2) / 16 + out1) * 255, (sun + (1 - sun) * out1) * 255, patch * (1 - out1) * 255], c * 4);
  }
  const t = new THREE.DataTexture(out, nx, nz, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// A crude copy of a rock and how overgrown each corner of it is.
const crudes = new Map();
function crude(name, box) {
  const key = `${name}/${box}`;
  if (crudes.has(key)) return crudes.get(key);
  const p = prefab(name), g = coarsen(p.geometry, box), area = new Float32Array(g.uv.length / 2);
  for (const [kind, { elements: e }] of grow(p, BARE[name])) { const at = g.where(e[12], e[13], e[14]); if (at !== undefined) area[at] += (kind.startsWith('tree') ? 14 : kind === 'root' ? 0 : 3) * e[0] ** 2 + 2; }
  g.green = area.map((v, i) => (g.position[i * 3 + 1] < 5 ? 0 : clamp(Math.max((v / (box * box)) * 0.95, smooth(0.22, 0.6, g.normal[i * 3 + 1]) * 0.85))));
  crudes.set(key, g);
  return g;
}

const LUMPS = [];
function lumps() {
  if (LUMPS.length) return LUMPS;
  const r = rng(91), g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position, dirs = [], idx = [];
  for (let i = 0; i < p.count; i++) {
    const d = [p.getX(i), p.getY(i), p.getZ(i)];
    let at = dirs.findIndex((q) => Math.hypot(q[0] - d[0], q[1] - d[1], q[2] - d[2]) < 0.01);
    if (at < 0) { at = dirs.length; dirs.push(d); }
    idx.push(at);
  }
  for (let k = 0; k < 7; k++) LUMPS.push({ pts: dirs.map((d) => { const s = 0.78 + 0.44 * r(); return [d[0] * s, (d[1] < -0.5 ? -0.42 : d[1]) * s, d[2] * s]; }), idx });
  return LUMPS;
}

// Joins plants that grow together into one clump each. `box` is how much ground a clump may cover.
function clumps(plants, box) {
  const cells = new Map(), out = [];
  for (const [kind, e] of plants) {
    if (/^(palm|root)/.test(kind)) continue;
    const tree = kind.startsWith('tree'), size = Math.hypot(e[0], e[1], e[2]), k = tree ? box * 1.15 : box, key = `${tree}${Math.floor(e[12] / k)},${Math.floor(e[13] / k)},${Math.floor(e[14] / k)}`;
    let c = cells.get(key);
    if (!c) cells.set(key, (c = { x: 0, y: 0, z: 0, n: 0, area: 0, tree, size: 0 }));
    const r = tree ? 3.7 * size : kind === 'vine' ? 0.7 : /bush/.test(kind) ? 1.65 * size : 1.2 * size;
    c.x += e[12]; c.y += e[13]; c.z += e[14]; c.n++; c.area += r * r; c.size += size;
  }
  for (const c of cells.values()) {
    const r = Math.min(box * 0.78, Math.sqrt(c.area) * (c.tree ? 0.95 : 0.80));
    if (r < box * 0.27) continue;
    out.push({ x: c.x / c.n, y: c.y / c.n, z: c.z / c.n, r, tree: c.tree, size: c.size / c.n });
  }
  // Big ones first, so a stretch far away can stop halfway.
  return out.sort((a, b) => b.r + (b.tree ? 3 : 0) - a.r - (a.tree ? 3 : 0));
}

// Fills typed buffers for a mesh of clumps and palms.
class Leaves {
  constructor() { this.at = []; this.off = []; this.nor = []; this.paint = []; this.idx = []; }
  corner(o, x, y, z, nx, ny, nz, paint) { this.at.push(o[0], o[1], o[2]); this.off.push(clamp(x / 16, -1, 1) * 32767, clamp(y / 16, -1, 1) * 32767, clamp(z / 16, -1, 1) * 32767, 0); this.nor.push(nx * 127, ny * 127, nz * 127, 0); this.paint.push(...paint.map((v) => clamp(v) * 255)); return this.at.length / 3 - 1; }
  lump(o, cx, cy, cz, r, flat, seed, hue) {
    const { pts, idx } = lumps()[Math.floor(seed * 6.99)], turn = seed * 40, c = Math.cos(turn), s = Math.sin(turn), first = this.at.length / 3;
    for (const [a, b, d] of pts) {
      const x = a * c - d * s, z = a * s + d * c, l = Math.hypot(x, b + 0.45, z);
      this.corner(o, cx + x * r, cy + b * r * flat, cz + z * r, x / l, (b + 0.45) / l, z / l, [0.42 + 0.58 * smooth(-0.6, 0.8, b), hue, seed, 0]);
    }
    for (const i of idx) this.idx.push(first + i);
  }
  stem(o, top, wide, seed) {
    const first = this.at.length / 3;
    for (const [q, w] of [[[0, -0.6, 0], wide * 1.5], [top, wide]]) for (let k = 0; k < 3; k++) { const a = k * 2.094, x = Math.cos(a), z = Math.sin(a); this.corner(o, q[0] + x * w, q[1], q[2] + z * w, x, 0, z, [0.8, 0.5, seed, 1]); }
    for (let k = 0; k < 3; k++) { const a = first + k, b = first + (k + 1) % 3; this.idx.push(a, a + 3, b, b, a + 3, b + 3); }
  }
  // Feathered fronds, cut from triangles.
  palm(o, tall, size, seed) {
    const lean = 1.8 * size, a0 = seed * 6.28, top = [Math.cos(a0) * lean, tall, Math.sin(a0) * lean];
    this.stem(o, top, 0.16 * size, seed);
    for (let i = 0; i < 8; i++) {
      const a = a0 + i * 0.785 + (i % 2) * 0.2, long = (3.6 + 0.9 * ((i * 0.37) % 1)) * size, rise = i % 2 ? 0.75 : 0.25, dx = Math.cos(a), dz = Math.sin(a), at = (s, side, w) => [top[0] + dx * long * s * 0.92 - dz * side * w, top[1] + long * (rise * s - 1.05 * s * s) - Math.abs(side) * w * 0.35, top[2] + dz * long * s * 0.92 + dx * side * w];
      const put = (s, side, w) => this.corner(o, ...at(s, side, w), dx * 0.35 * s, 0.94, dz * 0.35 * s, [0.72 + 0.28 * s, 0.7, 0.55 + 0.35 * seed, 0]), spine = [0.02, 0.25, 0.5, 0.75, 1].map((s) => put(s, 0, 0));
      for (let k = 0; k < 4; k++) for (const side of [-1, 1]) this.idx.push(spine[k], spine[k + 1], put((k + 1.35) / 4.4, side, size * [0.75, 0.95, 0.80, 0.45][k]));
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('aOff', new THREE.BufferAttribute(Int16Array.from(this.off), 4, true));
    g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.nor), 4, true)); g.setAttribute('aPaint', new THREE.BufferAttribute(Uint8Array.from(this.paint), 4, true));
    g.setIndex(this.idx);
    return g;
  }
}
const chance = (e, k = 1) => Math.abs(Math.sin(e[12] * 12.99 * k + e[13] * 39.4 + e[14] * 78.2) * 43758.5) % 1;

function leafBands(plants) {
  const bands = new Map(), at = (z) => { const k = bandOf(z); if (!bands.has(k)) bands.set(k, new Leaves()); return bands.get(k); };
  for (const c of clumps(plants, 7.8)) {
    const seed = chance([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, c.x, c.y, c.z]), hue = (seed * 7.3) % 1, o = [c.x, c.y, c.z], g = at(c.z);
    if (!c.tree) { g.lump(o, 0, c.r * 0.18, 0, c.r, 0.82, seed, hue); continue; }
    const tall = 6.6 * c.size, lean = (seed - 0.5) * 2;
    g.stem(o, [lean, tall, lean * 0.6], 0.24 * c.size, seed);
    g.lump(o, lean, tall + c.r * 0.12, lean * 0.6, c.r, 0.48, seed, hue);
    if (seed < 0.4) g.lump(o, lean + c.r * 0.6 * Math.cos(seed * 50), tall - c.r * 0.22, lean * 0.6 + c.r * 0.6 * Math.sin(seed * 50), c.r * 0.7, 0.52, hue, seed);
  }
  for (const [kind, e] of plants) if (kind.startsWith('palm')) { const s = Math.hypot(e[0], e[1], e[2]); at(e[14]).palm([e[12], e[13], e[14]], 9.6 * s, s * 1.1, chance(e)); }
  return [...bands].map(([key, g]) => [key, g.build()]);
}

// Every rock of the bay, near ones included, plus the ones nobody ever reaches.
function rockChunks(level) {
  const chunks = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Matrix3();
  const put = (name, matrix, sphere, box) => {
    const z = matrix.elements[14], key = Math.floor((z + 5000) / 850);
    if (!chunks.has(key)) chunks.set(key, { pos: [], nor: [], uv: [], hold: [], green: [], idx: [] });
    const g = chunks.get(key), rock = crude(name, box), first = g.pos.length / 3, hold = sphere ? [sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius] : [0, 0, 0, 0];
    q.getNormalMatrix(matrix);
    rock.green.forEach((green, i) => { v.fromArray(rock.position, i * 3).applyMatrix4(matrix); n.fromArray(rock.normal, i * 3).applyMatrix3(q).normalize(); g.pos.push(v.x, v.y, v.z); g.nor.push(n.x * 127, n.y * 127, n.z * 127, 0); g.uv.push(Math.min(1, rock.uv[i * 2] * 1.15), rock.uv[i * 2 + 1]); g.hold.push(...hold); g.green.push(green); });
    for (const i of rock.index) g.idx.push(first + i);
    // Woods on the skyline.
    const crowns = clumps(grow(prefab(name), BARE[name]).map(([k, m]) => [k, m.elements]), box * 1.45);
    for (const c of crowns) {
      if (c.r < box * 0.68) continue;
      const { pts, idx: li } = lumps()[Math.floor(chance([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, c.x, c.y, c.z]) * 6.99)], base = g.pos.length / 3, r = c.r * (c.tree ? 0.72 : 0.62);
      for (const [a, b, d] of pts) { v.set(c.x + a * r, c.y + (c.tree ? 5 : 0.6) + b * r * 0.75, c.z + d * r).applyMatrix4(matrix); n.set(a, b + 0.5, d).applyMatrix3(q).normalize(); g.pos.push(v.x, v.y, v.z); g.nor.push(n.x * 127, n.y * 127, n.z * 127, 0); g.uv.push(2, 0); g.hold.push(...hold); g.green.push(1); }
      for (const i of li) g.idx.push(base + i);
    }
  };
  for (const { prefab: p, matrix, item } of level.placements) if (p.meshes[0]?.kind === 'karst') put(p.name, matrix, item.sphere, /^mountain/.test(p.name) ? 13.5 : 10.8);
  for (const { name, matrix } of spots()) put(name, matrix, null, 15);
  return [...chunks.values()].map((g) => {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(g.nor), 4, true)); b.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
    b.setAttribute('aHold', new THREE.Float32BufferAttribute(g.hold, 4)); b.setAttribute('aGreen', new THREE.Float32BufferAttribute(g.green, 1)); b.setIndex(g.idx);
    return b;
  });
}

export class Lite {
  constructor(level, chart, lit, plants) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.owned = [];
    this.bands = [];
    this.water = new THREE.ShaderMaterial({ uniforms: { ...ATMOS, tTile: { value: smallTile() }, tBay: { value: made('bay picture', () => bayTexture(chart, lit)) }, uArea: { value: new THREE.Vector4(...AREA) } }, vertexShader: SEA_VERT, fragmentShader: SEA_FRAG });
    const sea = new THREE.PlaneGeometry(13000, 13000, 20, 20).rotateX(-Math.PI / 2).translate(0, 0, -1500);
    this.#add(this.fx, sea, this.water, null, -20);
    // Dry sand, straight from the collision mesh, with the shade of the rocks on it.
    SHOALS.forEach(([, z0, , z1], i) => {
      const g = made(`bay sand ${i}`, () => {
        const sand = prefab(`shoal${i}`).geometry.clone(), p = sand.attributes.position, uv = new Float32Array(p.count * 2);
        for (let k = 0; k < p.count; k++) uv[k * 2] = sampleChart(chart, lit.sun, p.getX(k), p.getZ(k));
        return sand.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      });
      const from = bandOf(z1), to = bandOf(z0);
      this.#add(this.root, g, surface('seabed'), Array.from({ length: to - from + 1 }, (_, k) => from + k));
    });
    this.leaves = leafMaterial(FAR + 20);
    this.rock = rockMaterial(true);
    for (const [key, g] of made('bay leaves', () => leafBands(plants()))) this.#add(this.root, g, this.leaves, [key]);
    for (const g of made('bay rocks', () => rockChunks(level))) this.#add(this.root, g, this.rock);
  }

  #add(parent, geometry, material, bands = null, order = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = parent === this.root;
    mesh.renderOrder = order;
    if (bands) this.bands.push({ mesh, bands });
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    parent.add(mesh);
    this.owned.push(geometry);
    return mesh;
  }

  setQuality() { this.reach = Math.ceil((FAR + 20) / BAND); this.here = null; }

  update(eye) {
    const here = bandOf(eye.z);
    if (here === this.here) return;
    this.here = here;
    for (const { mesh, bands } of this.bands) {
      const off = Math.min(...bands.map((b) => Math.abs(b - here))), leaves = mesh.material === this.leaves;
      mesh.visible = off <= this.reach + (leaves ? 0 : 1);
      if (leaves) mesh.geometry.setDrawRange(0, off > 1 ? Math.ceil(mesh.geometry.index.count / 7.5) * 3 : off ? Math.ceil(mesh.geometry.index.count / 4) * 3 : Infinity);
    }
  }

  dispose() {
    for (const g of this.owned) g.dispose();
    this.water.uniforms.tBay.value.dispose();
    for (const m of [this.water, this.leaves, this.rock]) m.dispose();
  }
}
