import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { noise3, rng } from '../../setpieces/util.js';
import { BARE, SINK, SKYLIGHTS } from './karst.js';
import { leafSheet } from './leaves.js';
import { PLANT_NAMES, plantGeometry } from './plants.js';
import { clamp, smooth } from './sdf.js';

const WIND = /* glsl */ `
attribute vec4 aLeaf; varying vec4 vLeaf; varying float vSeed; varying float vFar;
uniform sampler2D tDetail;
vec3 sway(vec3 root, vec3 p, float give, float t) {
  vec4 g = textureLod(tDetail, root.xz * 0.0085 + vec2(t * 0.035, t * 0.017), 0.0);
  float gust = 0.35 + 1.5 * max(0.0, g.r - 0.32), beat = sin(t * (1.7 + g.b) + root.x * 0.7 + root.z * 0.4);
  vec3 push = vec3(0.62, -0.10, 0.36) * gust * (0.65 + 0.35 * beat);
  return push * give + sin(t * vec3(3.1, 3.7, 2.8) + p.zxy * 1.9) * vec3(0.05, 0.035, 0.05) * give * (0.4 + gust);
}`;

// Deep green in the shade of the canopy, yellow-green where new leaves reach the sun.
const TONE = /* glsl */ `
vec3 leafTone(float seed, float hue, float bright) {
  vec3 c = mix(vec3(0.036, 0.092, 0.014), vec3(0.115, 0.215, 0.030), smoothstep(0.1, 0.9, seed * 0.62 + hue * 0.38));
  c = mix(c, vec3(0.255, 0.300, 0.050), smoothstep(0.80, 1.0, seed) * 0.75);
  c = mix(c, vec3(0.045, 0.110, 0.050), smoothstep(0.16, 0.0, seed) * 0.8);
  c = mix(c, vec3(0.30, 0.20, 0.085), step(1.1, hue));
  return c * (0.35 + 1.05 * bright);
}`;

function material(sheet, tone) {
  const m = new THREE.MeshLambertMaterial({ map: sheet, alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, ATMOS, { tDetail: { value: detailTexture() } });
    s.vertexShader = `${WIND} uniform vec3 uClock;
      ${s.vertexShader.replace('#include <project_vertex>', /* glsl */ `
        vec4 root = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0), world = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        vLeaf = aLeaf; vSeed = fract(sin(dot(root.xyz, vec3(12.9898, 39.425, 78.233))) * 43758.5453);
        world.xyz += sway(root.xyz, world.xyz, aLeaf.z, uClock.x);
        vec4 mvPosition = viewMatrix * world; vFar = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = world;')}`;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vLeaf; varying float vSeed, vFar;\n${tone}`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 leafTexel = texture2D(map, vMapUv);
        // Shrunken leaves average away to nothing, so far mips get their cover back.
        vec2 span = fwidth(vMapUv) * 1024.0; float mip = max(0.0, log2(max(span.x, span.y)));
        diffuseColor.a = leafTexel.a * (1.0 + mip * (vMapUv.y < 0.126 ? 0.10 : 0.22));
        vec3 bark = mix(vec3(0.17, 0.145, 0.115), vec3(0.36, 0.325, 0.27), vSeed) * (0.3 + leafTexel.r);
        diffuseColor.rgb = mix(leafTone(vSeed, vLeaf.y, leafTexel.r), bark, vLeaf.w) * mix(0.30, 1.0, vLeaf.x);`)
      .replace('#include <alphatest_fragment>', 'if (vLeaf.w > 0.5 && vMapUv.x > 0.855) diffuseColor.a = 1.0;\n#include <alphatest_fragment>')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        {
          vec3 eye = normalize(-vAirView * mat3(viewMatrix)), wn = normalize(normal * mat3(viewMatrix));
          float shade = clamp(dot(reflectedLight.directDiffuse, vec3(1.0)) / max(dot(diffuseColor.rgb * directLight.color, vec3(1.0)) * 0.3183, 1e-4), 0.0, 1.0);
          float through = pow(max(dot(-eye, uSunDir), 0.0), 2.0), thin = leafTexel.g * (1.0 - vLeaf.w);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.25, 1.15, 0.45) * uSunCol * thin * (0.055 + 0.30 * through) * mix(0.35, 1.0, shade) * vLeaf.x;
          // A waxy glint, gone before it could shimmer.
          float shine = pow(max(dot(normalize(eye + uSunDir), wn), 0.0), 24.0) * leafTexel.r * (1.0 - vLeaf.w) * smoothstep(120.0, 20.0, vFar);
          reflectedLight.directDiffuse += uSunCol * shine * shade * 0.030;
        }`);
  };
  m.customProgramCacheKey = () => `jungle-${tone.length}`;
  return m;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// Where plants take hold on a rock, by how the stone leans. Chances are per square metre.
const seeds = new Map();
export function grow(prefab, bare) {
  if (seeds.has(prefab.name)) return seeds.get(prefab.name);
  const g = prefab.geometry, p = g.attributes.position, uv = g.attributes.uv, idx = g.index, r = rng(prefab.name.length * 131 + g.index.count), out = [];
  const pick = (list) => list[Math.floor(r() * list.length)];
  for (let f = 0; f < idx.count; f += 3) {
    const i = idx.getX(f), j = idx.getX(f + 1), k = idx.getX(f + 2), open = uv.getX(i), cave = uv.getY(i);
    _a.fromBufferAttribute(p, i); _b.fromBufferAttribute(p, j); _c.fromBufferAttribute(p, k);
    _n.subVectors(_b, _a).cross(_p.subVectors(_c, _a));
    const area = _n.length() / 2, y = _a.y;
    if (area < 0.02 || y < 4.4) continue;
    _n.divideScalar(area * 2);
    const up = _n.y, patch = noise3(_a.x * 0.06, y * 0.06 + 3, _a.z * 0.06) + 0.5 * noise3(_a.x * 0.17, y * 0.17, _a.z * 0.17);
    const add = (chance, names, size, sink = 0, hang = false, drop = 1) => {
      let n = area * chance;
      n = Math.floor(n) + (r() < n % 1 ? 1 : 0);
      for (let q = 0; q < n; q++) {
        let u = r(), v = r();
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        _p.copy(_a).addScaledVector(_s.subVectors(_b, _a), u).addScaledVector(_s.subVectors(_c, _a), v).addScaledVector(_n, -sink);
        if (bare?.(_p)) continue;
        const yaw = hang ? Math.atan2(_n.x, _n.z) + (r() - 0.5) * 0.5 : r() * 6.283;
        // Bushes on a wall lean out of it, trees grow up.
        _q.setFromAxisAngle(UP, yaw);
        if (!hang && !names[0].startsWith('tree') && !names[0].startsWith('palm')) _q.premultiply(_t.setFromUnitVectors(UP, _s.copy(_n).lerp(UP, 0.45).normalize()));
        const k2 = size[0] + (size[1] - size[0]) * r() ** 1.5;
        out.push([pick(names), new THREE.Matrix4().compose(_p, _q, _s.set(k2, k2 * (0.88 + 0.24 * r()) * (1 + (drop - 1) * r() ** 2), k2))]);
      }
    };
    if (cave > 0.35) { if (up < -0.5 && y > 16) add(0.005, ['root'], [0.6, 1.3], 0.3, true); continue; }
    // Growth crowds together where soil gathers: on ledges, in cracks and hollows. Between those the stone is bare.
    const hollow = clamp((0.62 - open) * 2.2), crowd = smooth(-0.12, 0.42, patch + hollow * 0.55), rich = 0.10 + 1.75 * crowd;
    if (up > 0.6 && open > 0.2) {
      add(0.030 * rich, ['treeA', 'treeB', 'treeC'], [0.62, 1.25], 0.4);
      add(0.150 * rich, ['bushA', 'bushB'], [0.75, 1.7], 0.3);
      add(0.008 + 0.040 * crowd, ['banana', 'fern'], [0.7, 1.35], 0.1);
      add(y < 40 ? 0.0065 : 0.0028, ['palmA', 'palmB', 'palmC'], [0.75, 1.15], 0.3);
    } else if (up > 0.26) {
      add(0.115 * rich, ['bushA', 'bushB'], [0.55, 1.25], 0.35);
      add(0.012 * rich, ['treeA', 'treeC'], [0.42, 0.75], 0.5);
      add(0.045 * crowd, ['fern', 'banana'], [0.6, 1.1], 0.15);
      add(0.105 * crowd, ['vine'], [0.6, 1.4], 0, true, 3.6);
    } else if (up > -0.3) {
      if (hollow > 0.25 && crowd > 0.45) { add(0.075 * hollow * crowd, ['bushA', 'bushB', 'fern'], [0.35, 0.85], 0.3); add(0.026 * crowd, ['vine'], [0.5, 1.1], 0.1, true, 3.2); }
    } else if (y > 8) add(0.006 + 0.045 * crowd, ['root', 'vine', 'vine'], [0.6, 1.4], 0.3, true, 2.6);
  }
  seeds.set(prefab.name, out);
  return out;
}

// Every plant on the map as [kind, matrix elements], in a fixed random order.
export function sow(placements, extra = []) {
  const list = [], m = new THREE.Matrix4(), r = rng(9);
  for (const { prefab, matrix } of placements) {
    if (prefab.meshes[0]?.kind !== 'karst') continue;
    for (const [name, local] of grow(prefab, BARE[prefab.name])) list.push([name, m.multiplyMatrices(matrix, local).elements.slice()]);
  }
  for (const [name, matrix] of extra) list.push([name, matrix.elements.slice()]);
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

// Inside the mountain most of the bay is behind rock.
const roomAt = ({ x, y, z }) => (z < -862 && z > -1078 && y < 40 ? 'cave' : y < 66 && Math.hypot(x - SINK.x, z - SINK.z) < 88 ? 'pool' : null);
export function hidden(room, { center: { x, z }, radius }) {
  const far = Math.hypot(x - SINK.x, z - SINK.z) - radius;
  if (room === 'pool') return far > 142;
  return far > 104 && z < -800 && !SKYLIGHTS.some((s) => Math.hypot(x - s.x, z - s.z) < 42 + radius);
}

const THIN = new Set(['vine', 'root', 'fern']);
const CHUNK = 56;
const _view = new THREE.Matrix4(), _frustum = new THREE.Frustum();

// All plants of the map, kept in square chunks. Whatever is in view is packed into one draw per kind and detail.
// `tone` is GLSL for `vec3 leafTone(float seed, float hue, float bright)`, `dress(name, geometry)` may change a plant, and
// `rooms` says whether the rock of Azure Teeth hides some of them. A `slow` one is still to be planted: run through `planting`,
// one small step at a time, while the game goes on.
export class Jungle {
  constructor(plants, { tone = TONE, dress = (name, g) => g, rooms = true, slow = false } = {}) {
    this.rooms = rooms;
    this.root = new THREE.Group();
    this.planting = this.#plant(plants, tone, dress);
    if (!slow) for (const step of this.planting) void step;
  }

  *#plant(plants, tone, dress) {
    const sheet = leafSheet(), chunks = new Map(), totals = Object.fromEntries(PLANT_NAMES.map((n) => [n, 0]));
    for (const [i, [name, e]] of plants.entries()) {
      const key = Math.floor(e[12] / CHUNK) * 4096 + Math.floor(e[14] / CHUNK);
      let c = chunks.get(key);
      if (!c) chunks.set(key, (c = { bounds: new THREE.Box3(), kinds: new Map() }));
      c.bounds.expandByPoint(_p.set(e[12], e[13], e[14]));
      if (!c.kinds.has(name)) c.kinds.set(name, []);
      c.kinds.get(name).push(e);
      totals[name]++;
      if (i % 4000 === 3999) yield;
    }
    yield;
    this.chunks = [];
    for (const c of chunks.values()) {
      const sphere = c.bounds.getBoundingSphere(new THREE.Sphere());
      sphere.radius += 9;
      this.chunks.push({ sphere, mode: -1, kinds: [...c.kinds].map(([name, list]) => { const data = new Float32Array(list.length * 16); list.forEach((e, i) => data.set(e, i * 16)); return { at: PLANT_NAMES.indexOf(name), count: list.length, data }; }) });
      if (this.chunks.length % 24 === 0) yield;
    }
    yield;
    this.full = material(sheet, tone);
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: sheet, alphaTest: 0.4, side: THREE.DoubleSide });
    this.meshes = PLANT_NAMES.map((name) => [false, true].map((far) => {
      const mesh = new THREE.InstancedMesh(dress(name, plantGeometry(name, far)), this.full, Math.max(1, totals[name]));
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = !far;
      mesh.visible = false;
      this.root.add(mesh);
      return mesh;
    }));
    // Shadows come from the simple plants, in meshes of their own that stay empty when the picture is drawn.
    this.casters = PLANT_NAMES.map((name, i) => {
      if (THIN.has(name)) return null;
      const mesh = new THREE.InstancedMesh(this.meshes[i][1].geometry, this.full, Math.max(1, totals[name]));
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = mesh.matrixAutoUpdate = false;
      mesh.castShadow = true;
      mesh.customDepthMaterial = this.depth;
      mesh.count = 0;
      mesh.onBeforeShadow = () => { mesh.count = mesh.userData.total; };
      mesh.onAfterShadow = () => { mesh.count = 0; };
      mesh.visible = false;
      this.root.add(mesh);
      return mesh;
    });
  }

  setQuality(q) {
    this.share = q.detail ? 1 : q.grass < 1 ? 0.6 : 0.88;
    this.near = q.detail ? 140 : q.grass < 1 ? 58 : 76;
    this.reach = Math.max(170, q.trees * 1.35);
    for (const c of this.chunks) c.mode = -1;
  }

  update(camera, shadow) {
    _frustum.setFromProjectionMatrix(_view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let changed = false;
    const eye = camera.position, room = this.rooms ? roomAt(eye) : null;
    for (const c of this.chunks) {
      const d = c.sphere.distanceToPoint(eye), seen = d < this.reach && !(room && hidden(room, c.sphere)) && _frustum.intersectsSphere(c.sphere), cast = Boolean(shadow) && room !== 'cave' && d < 90 && shadow.intersectsSphere(c.sphere);
      // Far chunks thin out in steps, and every plant left stands for its lost neighbours.
      const mode = (cast ? 1 : 0) + (!seen ? 0 : d < this.near ? 2 : 4 + 2 * Math.min(6, Math.floor((d - this.near) / 130)));
      if (mode !== c.mode) { c.mode = mode; changed = true; }
    }
    if (!changed) return _frustum;
    const all = [...this.meshes.flat(), ...this.casters.filter(Boolean)], put = (mesh, k, share) => {
      const n = Math.ceil(k.count * share);
      mesh.instanceMatrix.array.set(n === k.count ? k.data : k.data.subarray(0, n * 16), mesh.userData.total * 16);
      mesh.userData.total += n;
    };
    for (const mesh of all) mesh.userData.total = 0;
    for (const c of this.chunks) {
      const step = (c.mode >> 1) - 1, far = step > 0 ? 1 : 0;
      for (const k of c.kinds) {
        if (step >= 0) put(this.meshes[k.at][far], k, this.share * (far ? Math.max(0.34, 1 - step * 0.11) : 1));
        if (c.mode & 1 && this.casters[k.at]) put(this.casters[k.at], k, this.share * 0.8);
      }
    }
    for (const mesh of all) {
      const { total } = mesh.userData;
      if (!mesh.castShadow) mesh.count = total;
      mesh.visible = total > 0;
      if (!total) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, total * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
    return _frustum;
  }

  dispose() {
    for (const mesh of this.root.children) { mesh.geometry.dispose(); mesh.dispose(); }
    this.full.dispose(); this.depth.dispose();
  }
}
