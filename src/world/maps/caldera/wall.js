import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface } from '../../../render/surfaces.js';
import { noise3, ridged3, lerp, smoothstep } from '../../../core/noise.js';
import { LAKE } from './lava.js';

const TAU = Math.PI * 2, CENTER = [28, -1500], HALF = [500, 2060];
export const CONE = { x: 30, z: -4330, height: 372, radius: 820, mouth: 78 };
export const VENT = new THREE.Vector3(CONE.x, LAKE + CONE.height - 30, CONE.z);

const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const foot = (a) => [CENTER[0] + HALF[0] * pow(Math.cos(a), 0.72), CENTER[1] + HALF[1] * pow(Math.sin(a), 0.72)];

// Lava breaks through the rim here and has cut itself a gully down the wall: angle, width.
const SPILLS = [[2.78, 17], [0.34, 22], [3.34, 20], [-0.26, 26], [-2.72, 28], [-0.62, 24], [-2.36, 20], [2.24, 20]].map(([a, width]) => {
  const [x, z] = foot(a), [x1, z1] = foot(a + 0.001), l = Math.hypot(x1 - x, z1 - z);
  return { a, width, x, z, tx: (x1 - x) / l, tz: (z1 - z) / l, metre: 0.001 / l };
});
const wander = (spill, v) => spill.width * (Math.sin(v * 7 + spill.a * 9) * 0.55 + Math.sin(v * 17 + spill.a * 5) * 0.22);

// The crater wall at angle `a`, `v` from the lake to the rim. It opens toward the erupting cone. `out.heat` is how
// close a spill runs.
function wallAt(a, v, out = new THREE.Vector3()) {
  const c = Math.cos(a), s = Math.sin(a), [x, z] = foot(a);
  const l = Math.hypot(c / HALF[0], s / HALF[1]), nx = c / HALF[0] / l, nz = s / HALF[1] / l;
  let cut = 0;
  out.heat = 0;
  for (const spill of SPILLS) {
    const dx = x - spill.x, dz = z - spill.z;
    if (Math.abs(dx) + Math.abs(dz) > spill.width * 9) continue;
    const u = Math.abs(dx * spill.tx + dz * spill.tz - wander(spill, v)) / spill.width;
    cut = Math.max(cut, Math.exp(-((u / 0.95) ** 4)));
    out.heat = Math.max(out.heat, Math.exp(-u / 0.9));
  }
  const open = smoothstep(0.86, 0.985, -s);
  const rim = (330 + 330 * ridged3(x * 0.0021, 3.7, z * 0.0021, 3) + 70 * noise3(x * 0.012, 8.1, z * 0.012)) * (1 - open * 0.95) * (1 - cut * 0.10);
  const y = LAKE - 14 + rim * v;
  const fin = ridged3(x * 0.0050, 4, z * 0.0050, 3) - 0.48, crag = (ridged3(x * 0.018 + 5, y * 0.004, z * 0.018, 3) - 0.45) * (1 - cut * 0.8), chip = noise3(x * 0.06, y * 0.03, z * 0.06) * (1 - cut * 0.7);
  // Lava came up in layers: a cliff, a sloping shelf, another cliff.
  const bed = v * 6.4 + fin * 0.9 + crag * 0.35, part = bed - Math.floor(bed), shelf = (Math.floor(bed) + smoothstep(0.62, 1, part)) / 6.4;
  const back = (v * 0.12 + shelf * 0.88) * rim * 0.40 - fin * 175 * (0.6 + v * 0.4) - crag * 50 * (1 - smoothstep(0.62, 1, part) * 0.6) - chip * 7 + cut * 15;
  return out.set(x + nx * back, y + (v > 0.94 ? crag * 34 : 0), z + nz * back);
}

function grid(w, h, at) {
  const position = new Float32Array((w + 1) * (h + 1) * 3), uv = new Float32Array((w + 1) * (h + 1) * 2), index = [], p = new THREE.Vector3();
  for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const k = j * (w + 1) + i; at(i / w, j / h, p).toArray(position, k * 3); uv[k * 2] = p.heat ?? 0; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = j * (w + 1) + i, b = a + w + 1;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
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

// Streams on the cone, a little proud of the rock.
export const coneRuns = () => [[1.40, 0.10, 26], [1.72, -0.14, 34], [1.12, 0.16, 20], [2.02, 0.1, 22], [1.55, 0.04, 14]].map(([a, bend, width]) => ({
  points: Array.from({ length: 13 }, (_, k) => coneAt(a + bend * Math.sin((k / 12) * 3.4), lerp(0.9, 0.02, k / 12), _w).clone().add(new THREE.Vector3(0, 5, 5))), width, speed: 20, thick: width * 0.16,
}));

// A spill down the wall as a sheet that lies in its gully: narrow over the lip, wide where it meets the lake. `simple`
// follows the coarser wall of lite.js.
export const spills = () => SPILLS.map((spill) => {
  const { a, width, metre } = spill, len = 380, build = (across, rows, lift) => {
    const g = grid(across, rows, (i, j, p) => {
      const v = lerp(1.0, 0.012, j), w = width * (0.34 + 0.34 * j + 0.75 * smoothstep(0.86, 1, j) + 0.09 * Math.sin(j * 31 + a * 7)), u = (i - 0.5) * 2;
      wallAt(a + (u * w * 0.62 + wander(spill, v)) * metre, v, p);
      const out = lift * (1 - u ** 4 * 1.3);
      return p.add(_n.set(CENTER[0] - p.x, 0, 0).setLength(out)).setY(p.y + out * 0.6);
    });
    const flow = new Float32Array((across + 1) * (rows + 1) * 4);
    for (let j = 0, k = 0; j <= rows; j++) for (let i = 0; i <= across; i++, k += 4) flow.set([(i / across - 0.5) * width * 1.2, (j / rows) * (len / 24), j / rows, 4], k);
    return g.deleteAttribute('uv').setAttribute('aFlow', new THREE.BufferAttribute(flow, 4));
  };
  const at = wallAt(a + wander(spill, 0.4) * metre, 0.4, new THREE.Vector3()), end = wallAt(a + wander(spill, 0) * metre, 0.02, new THREE.Vector3());
  return { full: build(8, 70, 4.5), simple: build(3, 26, 13), foot: end, middle: at, width };
});

// The same crater with fewer corners, for lite.js.
export const plainCrater = () => [grid(180, 18, (u, v, p) => wallAt(u * TAU, v, p)), grid(44, 12, (u, v, p) => coneAt(-u * TAU, v, p))];

// `rocks` are the far spires that go with it.
export class Crater {
  constructor(rocks) {
    const wall = surface('craterWall'), chunks = 8;
    this.root = new THREE.Group();
    for (let k = 0; k < chunks; k++) {
      const from = (k / chunks) * TAU - Math.PI / 2, span = TAU / chunks;
      this.root.add(new THREE.Mesh(grid(130, 58, (u, v, p) => wallAt(from + u * span, v, p)), wall));
    }
    this.root.add(new THREE.Mesh(grid(150, 34, (u, v, p) => coneAt(-u * TAU, v, p)), wall));
    this.root.add(new THREE.Mesh(mergeGeometries(rocks.map(({ prefab, matrix }) => { const g = prefab.meshes[0].geometry.clone(); return (g.index ? g.toNonIndexed() : g).applyMatrix4(matrix); })), surface('cinderRock')));
    for (const mesh of this.root.children) mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
  }

  dispose() { for (const mesh of this.root.children) mesh.geometry.dispose(); }
}

const _w = new THREE.Vector3(), _n = new THREE.Vector3();
