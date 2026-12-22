import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { surface } from '../../../render/surfaces.js';
import { prefab } from '../../prefabs.js';
import { noise3 } from '../../setpieces/util.js';
import { SHOALS } from './bay.js';
import { AREA, sampleChart } from './chart.js';
import { leafSheet } from './leaves.js';
import { PLANT_NAMES, plantGeometry } from './plants.js';
import { clamp, smooth } from './sdf.js';
import { smallTile } from './tiles.js';

// Low and Ultra Low. Nothing here is uploaded twice, sorted or measured while you fly: the sea carries its depth,
// foam, shade and sky in its corners, and plants are baked into one mesh per stretch of the bay.
const BAND = 260;
const bandOf = (z) => Math.floor(-z / BAND);

const SEA_VERT = /* glsl */ `
attribute vec4 aSea; attribute float aReef; varying vec3 vBelow, vW; varying vec4 vInfo; varying float vHaze;
uniform vec3 uSunCol, uHorizon, uMid, uFogParams, uRange;
void main() {
  float depth = aSea.x * 40.0, sun = mix(0.45, 1.0, aSea.z), sky = aSea.w;
  vec3 ground = mix(vec3(0.86, 0.76, 0.55), vec3(0.17, 0.19, 0.11), aReef), deep = mix(vec3(0.022, 0.285, 0.330), vec3(0.004, 0.085, 0.165), 1.0 - exp(-depth * 0.085));
  vBelow = ground * sun * exp(-vec3(0.235, 0.040, 0.030) * depth * 1.9) + deep * (uHorizon * 0.42 + uSunCol * 0.115 * sun) * (1.0 - exp(-depth * 0.17));
  vBelow = mix(vec3(0.0, 0.17, 0.19) * (0.5 + exp(-depth * 0.2)), vBelow, mix(0.18, 1.0, sky));
  vInfo = vec4(aSea.y * 16.0, sun, sky, exp(-depth * 0.28)); vW = vec3(position.x, 0.0, position.y);
  float d = distance(cameraPosition, vW); vHaze = mix(min(0.80, d * uFogParams.x * 0.78), 1.0, smoothstep(uRange.x, uRange.y, d));
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
// Two reads of one tile: slopes in RG, foam lace in B, caustic light in A.
const SEA_FRAG = /* glsl */ `
varying vec3 vBelow, vW; varying vec4 vInfo; varying float vHaze;
uniform sampler2D tTile; uniform vec3 uClock, uSunDir, uSunCol, uHorizon, uMid;
void main() {
  float t = uClock.x; vec2 p = vW.xz;
  vec4 a = texture2D(tTile, p * 0.0187 + vec2(t * 0.011, t * 0.006)), b = texture2D(tTile, mat2(0.602, -0.799, 0.799, 0.602) * p * 0.079 - vec2(t * 0.020, t * 0.017));
  vec2 m = (a.xy + b.xy - 1.0) * 0.46;
  vec3 N = normalize(vec3(-m.x, 1.0, -m.y)), dir = normalize(vW - cameraPosition), R = reflect(dir, N);
  float graze = 1.0 - max(dot(N, -dir), 0.0), f = 0.03 + 0.62 * graze * graze * graze * graze;
  vec3 c = mix(vBelow * (0.82 + (a.a + b.a) * 0.75 * vInfo.w), mix(uHorizon, uMid, min(1.0, abs(R.y) * 2.2)) * mix(0.10, 1.0, vInfo.z), f);
  float glint = max(dot(R, uSunDir), 0.0); glint *= glint; glint *= glint; glint *= glint; glint *= glint; glint *= glint; glint *= glint;
  c += uSunCol * glint * 0.42 * vInfo.y * vInfo.z;
  float lace = a.b * 0.8 + b.b * 0.7, edge = vInfo.x + sin(t * 0.6 + p.x * 0.03 + p.y * 0.02) * 0.5;
  float foam = smoothstep(2.4, 0.2, edge) * (0.35 + lace) + smoothstep(1.3, 0.0, abs(edge - 4.0)) * lace * 0.75;
  c = mix(c, vec3(0.92, 0.96, 0.97) * vInfo.y * mix(0.3, 1.0, vInfo.z), min(0.9, foam));
  gl_FragColor = vec4(mix(c, uHorizon, vHaze), 1.0);
}`;

function sea(chart, lit) {
  const X0 = AREA[0], Z0 = AREA[1], bands = new Map(), at = (list, x, z) => sampleChart(chart, list, x, z);
  const corner = (band, x, z) => {
    const key = x * 8192 + z;
    let id = band.ids.get(key);
    if (id !== undefined) return id;
    id = band.pos.length / 3;
    band.ids.set(key, id);
    const depth = Math.max(0, -at(chart.depth, x, z)), rock = at(chart.shore, x, z), sun = at(lit.sun, x, z), sky = at(lit.sky, x, z);
    // The beach counts as a shore too: foam follows the line where the sand comes up.
    const beach = depth * 5;
    band.pos.push(x, z, 0);
    band.sea.push(clamp(depth / 40) * 255, clamp(Math.min(rock, beach) / 16) * 255, sun * 255, sky * 255);
    band.reef.push(smooth(0.02, 0.24, noise3(x * 0.021, 3, z * 0.021) + 0.5 * noise3(x * 0.06, 9, z * 0.06)) * smooth(1.6, 3.4, depth) * smooth(19, 8, depth) * 220);
    return id;
  };
  const cell = (x, z, size) => {
    const cx = x + size / 2, cz = z + size / 2, rock = at(chart.shore, cx, cz) - size * 0.72, depth = at(chart.depth, cx, cz);
    const d = [[x, z], [x + size, z], [x, z + size], [x + size, z + size]].map(([a, b]) => at(chart.depth, a, b)), swing = Math.max(depth, ...d) - Math.min(depth, ...d), beach = Math.max(depth, ...d) > -1.5;
    if (size > 7 && (rock < 5 || beach || (size > 14 && swing > 4.5) || (size > 28 && (swing > 1.5 || rock < 60))) || (size > 3.6 && rock < 1.5 && rock > -size * 1.5)) {
      const h = size / 2;
      for (const [a, b] of [[0, 0], [h, 0], [0, h], [h, h]]) cell(x + a, z + b, h);
      return;
    }
    if (Math.min(depth, ...d) > 1.3) return;
    const key = Math.floor(bandOf(cz) / 2);
    if (!bands.has(key)) bands.set(key, { pos: [], sea: [], reef: [], idx: [], ids: new Map() });
    const band = bands.get(key), a = corner(band, x, z), b = corner(band, x + size, z), c = corner(band, x, z + size), e = corner(band, x + size, z + size);
    band.idx.push(a, c, b, b, c, e);
  };
  for (let z = 0; z < 3584; z += 112) for (let x = 0; x < 784; x += 112) cell(X0 + 24 + x, Z0 + z, 112);
  // Open sea out to the horizon.
  const far = { pos: [], sea: [], reef: [], idx: [], ids: new Map() }, L = X0 + 24, R = L + 784, T = Z0, B = Z0 + 3584, E = 7000;
  for (const [x0, z0, x1, z1] of [[-E, -E - 2000, E, T], [-E, B, E, E], [-E, T, L, B], [R, T, E, B]]) { const n = far.pos.length / 3; far.pos.push(x0, z0, 0, x1, z0, 0, x0, z1, 0, x1, z1, 0); for (let i = 0; i < 4; i++) { far.sea.push(160, 255, 255, 255); far.reef.push(0); } far.idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); }
  bands.set('far', far);
  return bands;
}

export class Lite {
  constructor(level, chart, lit, plants) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.owned = [];
    const water = this.water = new THREE.ShaderMaterial({ uniforms: { ...ATMOS, tTile: { value: smallTile() } }, vertexShader: SEA_VERT, fragmentShader: SEA_FRAG });
    this.bands = [];
    for (const [key, b] of sea(chart, lit)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('aSea', new THREE.BufferAttribute(Uint8Array.from(b.sea), 4, true));
      g.setAttribute('aReef', new THREE.BufferAttribute(Uint8Array.from(b.reef), 1, true));
      g.setIndex(b.idx);
      this.#add(this.fx, g, water, key === 'far' ? null : [key * 2, key * 2 + 1], -20);
    }
    // Dry sand, straight from the collision mesh.
    SHOALS.forEach(([, z0, , z1], i) => {
      const g = prefab(`shoal${i}`).geometry.clone(), from = bandOf(z1), to = bandOf(z0);
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(1), 2));
      this.#add(this.root, g, surface('seabed'), Array.from({ length: to - from + 1 }, (_, k) => from + k));
    });
    this.leaves = leafMaterial(leafSheet(512));
    this.#plant(plants);
  }

  #add(parent, geometry, material, bands = null, order = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = Boolean(bands);
    mesh.renderOrder = order;
    if (bands) { geometry.computeBoundingSphere(); if (geometry.attributes.aSea) { const s = geometry.boundingSphere, { x, y } = s.center; s.center.set(x, 0, y); } this.bands.push({ mesh, bands }); }
    parent.add(mesh);
    this.owned.push(geometry);
    return mesh;
  }

  // One in four plants, a size up, merged by stretch.
  #plant(plants) {
    const kinds = PLANT_NAMES.map((name) => plantGeometry(name, true)), bands = new Map(), n = new THREE.Matrix3(), m = new THREE.Matrix4(), v = new THREE.Vector3();
    const chosen = plants.filter(([name], i) => (i * 7) % 20 < (/^tree|^palm/.test(name) ? 6 : name === 'root' || name === 'fern' ? 0 : 3));
    for (const [name, e] of chosen) { const k = bandOf(e[14]); if (!bands.has(k)) bands.set(k, { list: [], verts: 0, index: 0 }); const b = bands.get(k), g = kinds[PLANT_NAMES.indexOf(name)]; b.list.push([g, e]); b.verts += g.attributes.position.count; b.index += g.index.count; }
    for (const [key, { list, verts, index }] of bands) {
      const pos = new Float32Array(verts * 3), nor = new Int8Array(verts * 4), uv = new Uint16Array(verts * 2), leaf = new Uint8Array(verts * 4), idx = new Uint32Array(index);
      let at = 0, i0 = 0;
      for (const [g, e] of list) {
        const { position: p, normal: q, uv: w, aLeaf: l } = g.attributes, seed = Math.abs(Math.sin(e[12] * 12.99 + e[13] * 39.4 + e[14] * 78.2) * 43758.5) % 1;
        n.getNormalMatrix(m.fromArray(e));
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).multiplyScalar(1.3).applyMatrix4(m).toArray(pos, (at + i) * 3);
          v.fromBufferAttribute(q, i).applyMatrix3(n).normalize();
          nor.set([v.x * 127, v.y * 127, v.z * 127, 0], (at + i) * 4);
          uv.set([w.getX(i) * 65535, w.getY(i) * 65535], (at + i) * 2);
          leaf.set([l.getX(i) * 255, Math.min(1, l.getY(i)) * 255, seed * 255, l.getW(i) * 255], (at + i) * 4);
        }
        for (let i = 0; i < g.index.count; i++) idx[i0 + i] = g.index.getX(i) + at;
        at += p.count; i0 += g.index.count;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('aTone', new THREE.BufferAttribute(leaf, 4, true));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      this.#add(this.root, g, this.leaves, [key]);
    }
    for (const g of kinds) g.dispose();
  }

  setQuality(q) { this.reach = Math.ceil((q.flat ? 385 : 500) / BAND); }

  update(eye) {
    const here = bandOf(eye.z);
    if (here === this.here) return;
    this.here = here;
    for (const { mesh, bands } of this.bands) mesh.visible = bands.some((b) => Math.abs(b - here) <= this.reach);
  }

  dispose() { for (const g of this.owned) g.dispose(); this.water.dispose(); this.leaves.dispose(); }
}

const leafMaterial = (sheet) => new THREE.ShaderMaterial({
  uniforms: { ...ATMOS, map: { value: sheet } }, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `attribute vec4 aTone; varying vec2 vTex; varying vec3 vTint; varying float vHaze, vWood; uniform vec3 uSunDir, uSunCol, uFogParams, uRange;
    void main() {
      vec3 c = mix(vec3(0.050, 0.120, 0.018), vec3(0.165, 0.290, 0.042), smoothstep(0.1, 0.9, aTone.z * 0.62 + aTone.y * 0.38)); c = mix(c, vec3(0.30, 0.34, 0.06), smoothstep(0.80, 1.0, aTone.z) * 0.75);
      vec3 light = mix(vec3(0.30, 0.34, 0.30), vec3(0.62, 0.72, 0.85), normal.y * 0.5 + 0.5) + (0.14 + 0.86 * max(0.0, dot(normal.xyz, uSunDir))) * uSunCol * 0.31;
      vWood = aTone.w; vTex = uv; vTint = mix(c, vec3(0.26, 0.23, 0.19), aTone.w) * mix(0.35, 1.05, aTone.x) * light * 1.2;
      float d = distance(cameraPosition, position); vHaze = mix(min(0.75, d * uFogParams.x * 0.78), 1.0, smoothstep(uRange.x, uRange.y, d));
      gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `uniform sampler2D map; uniform vec3 uHorizon; varying vec2 vTex; varying vec3 vTint; varying float vHaze, vWood;
    void main() { vec4 t = texture2D(map, vTex); if (t.a < 0.34 && !(vWood > 0.5 && vTex.x > 0.855)) discard; gl_FragColor = vec4(mix(vTint * (0.5 + 0.85 * t.r), uHorizon, vHaze), 1.0); }`,
});
