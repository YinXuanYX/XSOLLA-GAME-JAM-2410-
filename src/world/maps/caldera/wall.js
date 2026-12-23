import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface } from '../../../render/surfaces.js';
import { noise3, ridged3, lerp, smoothstep } from '../../../core/noise.js';
import { LAKE } from './lava.js';

const TAU = Math.PI * 2, CENTER = [28, -1500], HALF = [590, 2080];
export const CONE = { x: 30, z: -4330, height: 372, radius: 820, mouth: 78 };
export const VENT = new THREE.Vector3(CONE.x, LAKE + CONE.height - 30, CONE.z);

const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;

// The crater wall at angle `a`, `v` from the lake to the rim. It opens toward the erupting cone.
function wallAt(a, v, out = new THREE.Vector3()) {
  const c = Math.cos(a), s = Math.sin(a), x = CENTER[0] + HALF[0] * pow(c, 0.72), z = CENTER[1] + HALF[1] * pow(s, 0.72);
  const l = Math.hypot(c / HALF[0], s / HALF[1]), nx = c / HALF[0] / l, nz = s / HALF[1] / l;
  const open = smoothstep(0.80, 0.97, -s);
  const rim = (205 + 150 * ridged3(x * 0.0021, 3.7, z * 0.0021, 3) + 46 * noise3(x * 0.012, 8.1, z * 0.012)) * (1 - open * 0.94);
  const y = LAKE - 14 + rim * v;
  const fin = ridged3(x * 0.0050, 4, z * 0.0050, 3) - 0.48, crag = ridged3(x * 0.018 + 5, y * 0.004, z * 0.018, 3) - 0.45, chip = noise3(x * 0.06, y * 0.03, z * 0.06);
  // Lava came up in layers: a cliff, a sloping shelf, another cliff.
  const bed = v * 5.2 + fin * 0.9 + crag * 0.35, part = bed - Math.floor(bed), shelf = (Math.floor(bed) + smoothstep(0.62, 1, part)) / 5.2;
  const back = (v * 0.12 + shelf * 0.88) * rim * 0.62 - fin * 175 * (0.6 + v * 0.4) - crag * 46 * (1 - smoothstep(0.62, 1, part) * 0.6) - chip * 7;
  return out.set(x + nx * back, y + (v > 0.94 ? crag * 26 : 0), z + nz * back);
}

function grid(w, h, at) {
  const position = new Float32Array((w + 1) * (h + 1) * 3), index = [], p = new THREE.Vector3();
  for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) at(i / w, j / h, p).toArray(position, (j * (w + 1) + i) * 3);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = j * (w + 1) + i, b = a + w + 1;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function coneAt(a, v, out = new THREE.Vector3()) {
  const c = Math.cos(a), s = Math.sin(a), { height, radius, mouth } = CONE;
  if (v > 0.9) { // inside the mouth
    const k = (v - 0.9) / 0.1;
    return out.set(CONE.x + c * mouth * (1 - k * 0.8), LAKE + height * (1 - k * 0.16) + 14 * noise3(c * 3, 1, s * 3) * (1 - k), CONE.z + s * mouth * (1 - k * 0.8));
  }
  const k = v / 0.9, h = Math.pow(k, 1.55), gully = ridged3(c * 5.2, k * 0.7, s * 5.2, 3) - 0.46, crag = ridged3(c * 14, k * 5, s * 14, 3) - 0.45;
  const r = lerp(radius, mouth, Math.pow(k, 0.86)) * (1 + (gully * 0.34 + crag * 0.08) * smoothstep(1, 0.7, k));
  return out.set(CONE.x + c * r, LAKE - 8 + (height + 8) * h + 30 * noise3(c * 3, 1, s * 3) * h, CONE.z + s * r);
}

// Streams that run down the wall and the cone, a little proud of the rock.
export function runs() {
  const out = [], push = (at, from, to, width, lift, speed) => {
    const points = [], n = 12;
    for (let k = 0; k <= n; k++) points.push(at(lerp(from, to, k / n), k / n).clone().add(lift));
    out.push({ points, width, speed, thick: width * 0.16 });
  };
  for (const [a, v, width] of [[2.72, 0.80, 15], [0.30, 0.72, 19], [3.36, 0.84, 17], [-0.34, 0.82, 22], [-2.66, 0.76, 24], [-0.80, 0.86, 20], [-2.2, 0.8, 16], [2.2, 0.8, 18]]) {
    const inward = new THREE.Vector3(-Math.cos(a) * 5, 3, 0);
    push((t) => wallAt(a, t, _w), v, 0, width, inward, 24);
  }
  for (const [a, bend, width] of [[1.40, 0.10, 26], [1.72, -0.14, 34], [1.12, 0.16, 20], [2.02, 0.1, 22], [1.55, 0.04, 14]]) {
    push((t, k) => coneAt(a + bend * Math.sin(k * 3.4), t, _w), 0.90, 0.02, width, new THREE.Vector3(0, 5, 5), 20);
  }
  return out;
}

// The same crater with fewer corners, for lite.js.
export const plainCrater = () => [grid(150, 20, (u, v, p) => wallAt(u * TAU, v, p)), grid(44, 12, (u, v, p) => coneAt(-u * TAU, v, p))];

// `rocks` are the far spires that go with it.
export class Crater {
  constructor(rocks) {
    const wall = surface('craterWall'), chunks = 8;
    this.root = new THREE.Group();
    for (let k = 0; k < chunks; k++) {
      const from = (k / chunks) * TAU - Math.PI / 2, span = TAU / chunks;
      this.root.add(new THREE.Mesh(grid(130, 44, (u, v, p) => wallAt(from + u * span, v, p)), wall));
    }
    this.root.add(new THREE.Mesh(grid(150, 34, (u, v, p) => coneAt(-u * TAU, v, p)), wall));
    this.root.add(new THREE.Mesh(mergeGeometries(rocks.map(({ prefab, matrix }) => { const g = prefab.meshes[0].geometry.clone(); return (g.index ? g.toNonIndexed() : g).applyMatrix4(matrix); })), surface('cinderRock')));
    for (const mesh of this.root.children) mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
  }

  dispose() { for (const mesh of this.root.children) mesh.geometry.dispose(); }
}

const _w = new THREE.Vector3();
