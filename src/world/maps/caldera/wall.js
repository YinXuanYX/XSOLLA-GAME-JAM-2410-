import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface } from '../../../render/surfaces.js';
import { noise3, ridged3, clamp, lerp, smoothstep } from '../../../core/noise.js';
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

// Colours each corner once, so a phone only has to draw it: rock, daylight, the lake below, and distance.
function painted(g) {
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.max(0, y - LAKE), up = n.getY(i), grain = 0.72 + 0.6 * noise3(x * 0.021, y * 0.05, z * 0.021) + 0.35 * noise3(x * 0.09, y * 0.12, z * 0.09);
    const rock = (0.030 + 0.055 * smoothstep(0.45, 0.9, up)) * grain, low = Math.exp(-h / 42), glow = 0.5 - 0.5 * up;
    const day = 0.55 + 0.75 * up + 0.5 * Math.max(0, n.getX(i) * 0.42 + up * 0.57 - n.getZ(i) * 0.70);
    c[i * 3] = rock * day * 0.92 + low * (0.20 + 0.42 * glow) + 0.030;
    c[i * 3 + 1] = rock * day * 1.0 + low * (0.055 + 0.13 * glow) + 0.034;
    c[i * 3 + 2] = rock * day * 1.28 + low * (0.018 + 0.02 * glow) + 0.050;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

export class Crater {
  constructor() { this.root = new THREE.Group(); }

  // Only the version this quality needs is ever built. `rocks(low)` gives the far spires to go with it.
  setQuality(low, rocks) {
    if (this.low === low) return;
    this.dispose();
    this.low = low;
    if (low) {
      const parts = [grid(150, 11, (u, v, p) => wallAt(u * TAU, v, p)), grid(40, 12, (u, v, p) => coneAt(-u * TAU, v, p)), rocks];
      this.plain ??= new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
      this.root.add(new THREE.Mesh(painted(mergeGeometries(parts.map((g) => { const out = g.index ? g.toNonIndexed() : g; out.computeVertexNormals(); return out; }))), this.plain));
    } else {
      const wall = surface('craterWall'), chunks = 8;
      for (let k = 0; k < chunks; k++) {
        const from = (k / chunks) * TAU - Math.PI / 2, span = TAU / chunks;
        this.root.add(new THREE.Mesh(grid(130, 44, (u, v, p) => wallAt(from + u * span, v, p)), wall));
      }
      this.root.add(new THREE.Mesh(grid(150, 34, (u, v, p) => coneAt(-u * TAU, v, p)), wall), new THREE.Mesh(rocks, surface('cinderRock')));
    }
    for (const mesh of this.root.children) { mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false; mesh.frustumCulled = !low; }
  }

  dispose() {
    for (const mesh of this.root.children) mesh.geometry.dispose();
    this.root.clear();
    this.plain?.dispose();
    this.plain = null;
  }
}

const _w = new THREE.Vector3();
