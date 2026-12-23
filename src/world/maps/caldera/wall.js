import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface } from '../../../render/surfaces.js';
import { noise3, ridged3, lerp, smoothstep } from '../../../core/noise.js';
import { EYE, face, skin, teeth } from './mountain.js';
import { CHUTE, LAKE, MAW, MOUTH, SUMMIT, chuteAt, ground } from './route.js';

const TAU = Math.PI * 2, CENTER = [70, -1650], HALF = [630, 1705];
// Where the ash comes from.
export const VENT = new THREE.Vector3(SUMMIT.x, SUMMIT.y - 40, SUMMIT.z);

const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const foot = (a) => [CENTER[0] + HALF[0] * pow(Math.cos(a), 0.72), CENTER[1] + HALF[1] * pow(Math.sin(a), 0.72)];

// Lava breaks through the rim here and has cut itself a gully down the wall: angle, width.
const SPILLS = [[2.72, 24], [0.52, 22], [2.28, 20], [0.98, 20], [3.36, 24], [-2.30, 26], [-1.02, 26], [-1.78, 22]].map(([a, width]) => {
  const [x, z] = foot(a), [x1, z1] = foot(a + 0.001), l = Math.hypot(x1 - x, z1 - z);
  return { a, width, x, z, tx: (x1 - x) / l, tz: (z1 - z) / l, metre: 0.001 / l };
});
const wander = (spill, v) => spill.width * (Math.sin(v * 7 + spill.a * 9) * 0.55 + Math.sin(v * 17 + spill.a * 5) * 0.22);

// The crater wall at angle `a`, `v` from the lake to the rim. `out.heat` is how close a spill runs.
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
  const rim = (330 + 330 * ridged3(x * 0.0021, 3.7, z * 0.0021, 3) + 70 * noise3(x * 0.012, 8.1, z * 0.012)) * (1 - cut * 0.10);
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

// Lava on the mountain. It starts at a spot and always takes the steepest way down.
function stream(x, z, { width, speed = 20, until = LAKE + 4, wander = 0 }) {
  const points = [], e = 9;
  for (let i = 0; i < 90; i++) {
    const y = ground(x, z, 0);
    points.push(new THREE.Vector3(x, y + 2.2, z));
    if (y < until) break;
    const gx = ground(x + e, z, 0) - ground(x - e, z, 0), gz = ground(x, z + e, 0) - ground(x, z - e, 0), l = Math.hypot(gx, gz) || 1, turn = wander * Math.sin(i * 0.7);
    x -= ((gx - gz * turn) / l) * 13; z -= ((gz + gx * turn) / l) * 13;
  }
  return { points, width, speed, thick: Math.max(2.2, width * 0.10) };
}
const river = { points: Array.from({ length: 34 }, (_, i) => { const z = lerp(CHUTE.from + 74, CHUTE.to - 40, i / 33), x = chuteAt(z); return new THREE.Vector3(x, Math.max(ground(x, z, 0), LAKE - 1) + 0.7, z); }), width: 25, speed: 34, thick: 1.9 };
export const runs = () => [
  river, stream(SUMMIT.x - 96, SUMMIT.z + 62, { width: 26, wander: 0.35 }), stream(SUMMIT.x + 20, SUMMIT.z + 118, { width: 30, wander: 0.3 }), stream(SUMMIT.x + 112, SUMMIT.z + 40, { width: 22, wander: 0.3 }),
  stream(MOUTH.x - 58, MOUTH.z + 34, { width: 18, wander: 0.4 }), stream(MOUTH.x - 60, MOUTH.z - 40, { width: 20, wander: 0.4 }), stream(SUMMIT.x - 60, SUMMIT.z - 100, { width: 28, wander: 0.35 }),
];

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
    for (let j = 0, k = 0; j <= rows; j++) for (let i = 0; i <= across; i++, k += 4) flow.set([(i / across - 0.5) * 25, (j / rows) * (len / 24), j / rows, 4], k);
    return g.deleteAttribute('uv').setAttribute('aFlow', new THREE.BufferAttribute(flow, 4));
  };
  const at = wallAt(a + wander(spill, 0.4) * metre, 0.4, new THREE.Vector3()), end = wallAt(a + wander(spill, 0) * metre, 0.02, new THREE.Vector3());
  return { full: build(8, 70, 4.5), simple: build(4, 30, 5), foot: end, middle: at, width };
});

// The same crater and mountain with fewer corners, for lite.js.
export const plainCrater = () => [
  { kind: 'craterWall', geometry: grid(180, 18, (u, v, p) => wallAt(u * TAU, v, p)) }, { kind: 'mountain', geometry: skin({ across: 56, step: 15, rough: 0.8 }) },
  { kind: 'cinderRock', geometry: face(6.5).translate(MAW.x, LAKE, MAW.z) }, { kind: 'oldBone', geometry: teeth(6, 4).translate(MAW.x, LAKE, MAW.z) }, { kind: 'lavaRun', geometry: eyes().translate(MAW.x, LAKE, MAW.z) },
];

// What burns behind the eyes.
function eyes() {
  const g = mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(1, 20, 12).scale(17, 9, 7).rotateZ(s * 0.27).translate(s * EYE.x, EYE.y, EYE.z - 3))), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
  return g;
}

// One sheet cut into stretches, so that only those in view are drawn. They share their corners, or their seams would show.
function stretches(whole, count) {
  const p = whole.attributes.position, { array } = whole.index, lists = Array.from({ length: count }, () => []);
  whole.computeBoundingBox();
  const { min, max } = whole.boundingBox;
  for (let i = 0; i < array.length; i += 3) lists[Math.min(count - 1, Math.floor(((p.getZ(array[i]) - min.z) / (max.z - min.z)) * count))].push(array[i], array[i + 1], array[i + 2]);
  return lists.map((index) => {
    const g = new THREE.BufferGeometry(), box = new THREE.Box3();
    for (const [name, attr] of Object.entries(whole.attributes)) g.setAttribute(name, attr);
    g.setIndex(index);
    for (const i of index) box.expandByPoint(_w.fromBufferAttribute(p, i));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  });
}

// Everything that has to be seen from one end of the crater to the other. `rocks` are the far spires.
export class Crater {
  constructor(rocks) {
    const wall = surface('craterWall'), chunks = 8;
    this.root = new THREE.Group();
    for (let k = 0; k < chunks; k++) {
      const from = (k / chunks) * TAU - Math.PI / 2, span = TAU / chunks;
      this.root.add(new THREE.Mesh(grid(130, 58, (u, v, p) => wallAt(from + u * span, v, p)), wall));
    }
    for (const g of stretches(skin(), 6)) this.root.add(shaded(new THREE.Mesh(g, surface('mountain'))));
    this.root.add(new THREE.Mesh(mergeGeometries(rocks.map(({ prefab, matrix }) => { const g = prefab.meshes[0].geometry.clone(); return (g.index ? g.toNonIndexed() : g).applyMatrix4(matrix); })), surface('cinderRock')));
    const head = [[face(2.5), 'cinderRock'], [teeth(), 'oldBone'], [eyes(), 'lavaRun']].map(([g, kind]) => shaded(new THREE.Mesh(g.translate(MAW.x, LAKE, MAW.z), surface(kind))));
    this.root.add(...head);
    for (const mesh of this.root.children) mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
  }

  dispose() { for (const mesh of this.root.children) mesh.geometry.dispose(); }
}
const shaded = (mesh) => Object.assign(mesh, { receiveShadow: true });

const _w = new THREE.Vector3(), _n = new THREE.Vector3();
