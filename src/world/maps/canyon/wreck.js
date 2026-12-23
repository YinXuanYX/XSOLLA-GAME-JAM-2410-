import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface } from '../../../render/surfaces.js';
import { noise3, rng } from '../../../core/noise.js';
import { P, limb, paint, rod } from './craft.js';

// What the flood tears loose and carries on its crest: a cottonwood with its roots, a slab of the dam, and a boat from
// the lake. Each lies along Z with its front toward -Z, and is one of the course's rides.
const BARK = [0.17, 0.115, 0.075], PALE = [0.40, 0.29, 0.19], CONCRETE = [0.47, 0.42, 0.35], RUST = [0.27, 0.10, 0.04], RED = [0.55, 0.035, 0.025], CREAM = [0.80, 0.70, 0.52], TEAL = [0.02, 0.24, 0.25], GLASS = [0.03, 0.05, 0.06], GOLD = [0.62, 0.38, 0.04];

function trunk() {
  const r = rng(19), parts = [limb(P(0, 0, 11), P(0, 0.03, -1), 23, 1.75, 0.8, 3, (x, y, z) => { const worn = noise3(x * 0.9, y * 0.9, z * 0.13) > 0.12; return worn ? PALE : BARK; }, 14, 16)];
  // The plate of roots it was torn out with stands up like a fan.
  for (let k = 0; k < 22; k++) { const a = (k / 11) * Math.PI * 2 + r() * 0.5, thin = k > 10, d = P(Math.cos(a), Math.sin(a), thin ? 0.7 * r() : 0.1 + 0.3 * r()); parts.push(limb(P(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 10.4 + 0.6 * r()), d, thin ? 2.2 + 1.6 * r() : 3.0 + 2.6 * r(), thin ? 0.26 : 0.66, thin ? 0.05 : 0.16, k * 7.1, BARK, 6, 8, 1.1)); }
  const clod = new THREE.IcosahedronGeometry(2.6, 2), p = clod.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.5 * noise3(p.getX(i) * 0.8, p.getY(i) * 0.8, p.getZ(i) * 0.8 + 3); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k * 0.42 + 11.6); }
  clod.computeVertexNormals(); parts.push(paint(clod, (x, y) => (noise3(x, y, 2) > 0 ? [0.30, 0.13, 0.065] : [0.22, 0.09, 0.045]), 0));
  for (const [z, a, l] of [[1, 1.1, 7], [-3, 2.4, 6], [-6, 0.6, 5.5], [-8, 1.9, 4.5], [4, 2.9, 5]]) {
    const way = P(Math.cos(a), Math.sin(a), -0.55), from = P(Math.cos(a) * 0.8, Math.sin(a) * 0.8 + 0.3, z); parts.push(limb(from, way, l, 0.55, 0.14, z * 3 + 9, PALE, 6, 6));
    // A few leaves still hold on.
    const tip = from.clone().addScaledVector(way.normalize(), l * 0.86); for (let q = 0; q < 3; q++) { const leaf = new THREE.IcosahedronGeometry(0.9 + 0.6 * r(), 1), lp = leaf.attributes.position; for (let i = 0; i < lp.count; i++) { const k = 0.7 + 0.7 * noise3(lp.getX(i) * 2 + q, lp.getY(i) * 2, lp.getZ(i) * 2 + z); lp.setXYZ(i, lp.getX(i) * k, lp.getY(i) * k * 0.7, lp.getZ(i) * k); } leaf.computeVertexNormals(); parts.push(paint(leaf.translate(tip.x + (r() - 0.5) * 2.4, tip.y + (r() - 0.5) * 1.6, tip.z + (r() - 0.5) * 2.4), GOLD, 0)); }
  }
  return mergeGeometries(parts);
}

function slab() {
  const parts = [], r = rng(8), g = new THREE.BoxGeometry(11, 4.6, 15, 12, 6, 16), p = g.attributes.position;
  // Poured faces above and below stay flat. The edges are where it broke.
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), edge = Math.max(Math.abs(x) / 5.5, Math.abs(z) / 7.5), bite = Math.max(0, edge - 0.82) / 0.18, k = 1 - bite * (0.10 + 0.24 * (noise3(x * 0.45, y * 0.5, z * 0.45) + 0.5));
    p.setXYZ(i, x * k, y * (1 - bite * 0.12) + 0.16 * noise3(x, y, z) * bite, z * k);
  }
  g.computeVertexNormals();
  parts.push(paint(g, (x, y, z) => { const face = Math.abs(y) > 1.95, stain = noise3(x * 0.5, 1, z * 0.12) > 0.16; return face ? (stain ? [0.20, 0.17, 0.14] : CONCRETE) : noise3(x * 0.8, y * 0.8, z * 0.8) > 0 ? [0.36, 0.31, 0.25] : [0.55, 0.50, 0.42]; }, 0.05));
  // A piece of the parapet and its railing are still on it, and bent steel sticks out all round.
  parts.push(paint(new THREE.BoxGeometry(0.8, 1.7, 11).translate(-4.2, 3.0, -0.6), CONCRETE, 0.05));
  for (let k = 0; k < 5; k++) parts.push(paint(rod(P(3.6, 2.2, -5 + k * 2.4), P(3.6 + 0.5 * Math.sin(k), 4.4, -5 + k * 2.4), 0.09), TEAL, 0.5));
  for (const y of [3.4, 4.3]) parts.push(paint(rod(P(3.7, y, -5.2), P(3.8, y - 0.2, 4.8), 0.08), TEAL, 0.5));
  for (let k = 0; k < 17; k++) { const end = k % 2 ? 1 : -1, x = (r() - 0.5) * 9, y = (r() - 0.5) * 3, side = k % 3 === 0; parts.push(limb(side ? P(4.6 * end, y, x) : P(x, y, 6.6 * end), side ? P(end, 0.5 * r(), r() - 0.5) : P(r() - 0.5, 0.5 * r(), end), 1.6 + 2.4 * r(), 0.10, 0.08, k * 3.3, RUST, 4, 4)); }
  return mergeGeometries(parts).rotateX(-0.13).rotateZ(0.16);
}

function boat() {
  const parts = [], pos = [], idx = [], rows = 17, ring = 11, L = 15;
  // The hull in cross-sections, from the stem to a flat stern: half its width, depth and the rise of the deck.
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1), wide = 2.5 * Math.min(1, Math.sin(Math.min(1, t * 1.7 + 0.03) * Math.PI / 2) ** 0.8) * (1 - 0.14 * Math.max(0, t - 0.6) / 0.4), deep = 1.9 * (0.45 + 0.55 * Math.min(1, t * 2.6)), sheer = 1.35 * (1 - t) ** 2.2 + 0.25 * t * t;
    for (let k = 0; k < ring; k++) { const a = -Math.PI / 2 + (k / (ring - 1)) * Math.PI, s = Math.sin(a), c = Math.cos(a); pos.push(Math.sign(s) * Math.abs(s) ** 0.6 * wide, sheer - c ** 0.75 * deep + (1 - c) * 0.35, -L / 2 + t * L - (1 - c) * (1 - t) * 0.7); }
  }
  for (let i = 0; i < rows - 1; i++) for (let k = 0; k < ring - 1; k++) { const a = i * ring + k, b = a + ring; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const last = (rows - 1) * ring; for (let k = 1; k < ring - 1; k++) idx.push(last, last + k, last + k + 1);
  const hull = new THREE.BufferGeometry(); hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hull.setIndex(idx); hull.computeVertexNormals();
  parts.push(paint(hull, (x, y) => (y < -0.75 ? RED : y > 0.05 && y < 0.3 ? TEAL : CREAM), 0.7));
  const deck = new THREE.PlaneGeometry(1, 1, 1, rows - 1).rotateX(-Math.PI / 2), dp = deck.attributes.position; for (let i = 0; i < dp.count; i++) { const row = Math.round((dp.getZ(i) + 0.5) * (rows - 1)), k = (dp.getX(i) > 0 ? row * ring + ring - 1 : row * ring) * 3; dp.setXYZ(i, pos[k] * 0.97, pos[k + 1] - 0.28, pos[k + 2]); }
  deck.computeVertexNormals(); parts.push(paint(deck, (x) => (Math.abs(x) % 0.5 < 0.25 ? [0.34, 0.21, 0.11] : [0.28, 0.17, 0.085]), 0.1));
  // Wheelhouse with windows all round, a red roof, a funnel, a mast with its light, and tyres along the sides.
  const box = (w, h, d, x, y, z, c, gloss = 0.6) => parts.push(paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, gloss));
  box(3.2, 2.5, 4.4, 0, 1.5, 1.2, CREAM); box(3.3, 0.85, 3.7, 0, 2.05, 1.2, GLASS, 1); box(2.6, 0.85, 4.5, 0, 2.05, 1.2, GLASS, 1); box(3.8, 0.22, 5.1, 0, 2.86, 1.2, RED); box(2.2, 0.9, 2.2, 0, 0.7, 4.9, [0.34, 0.21, 0.11], 0.1);
  for (const [x, z] of [[-1.63, -0.6], [1.63, -0.6], [-1.63, 1.2], [1.63, 1.2], [-1.63, 3], [1.63, 3]]) box(0.14, 0.95, 0.2, x, 2.05, z, CREAM);
  parts.push(paint(new THREE.CylinderGeometry(0.38, 0.42, 1.9, 12).translate(0, 3.8, 2.4), (x, y) => (y > 4.2 ? [0.03, 0.03, 0.03] : RED), 0.6), paint(rod(P(0, 2.9, 0), P(0, 7.6, 0.3), 0.09), PALE, 0.3), paint(rod(P(0, 6.4, 0.2), P(0, 0.9, -6.6), 0.03, 3), [0.05, 0.05, 0.05], 0.2), paint(rod(P(0, 6.4, 0.2), P(0, 0.6, 7), 0.03, 3), [0.05, 0.05, 0.05], 0.2), paint(new THREE.SphereGeometry(0.24, 8, 6).translate(0, 7.7, 0.3), GOLD, 1));
  for (const s of [-1, 1]) for (const z of [-2.8, 0, 2.8, 5.4]) parts.push(paint(new THREE.TorusGeometry(0.46, 0.18, 6, 12).rotateY(Math.PI / 2).translate(s * 2.62, -0.25, z), [0.02, 0.02, 0.022], 0.15));
  return mergeGeometries(parts);
}

const SHAPES = { trunk, slab, boat }, _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(1.25, 1.25, 1.25);

export class Wrecks {
  constructor(level) {
    this.root = new THREE.Group();
    this.shapes = {};
    this.list = level.rides.map((plan, i) => ({ plan, i })).filter(({ plan }) => plan.kind === 'wreck').map(({ plan, i }) => {
      const mesh = new THREE.Mesh(this.shapes[plan.what] ??= SHAPES[plan.what](), surface('enamel'));
      mesh.castShadow = true; mesh.matrixAutoUpdate = false; mesh.visible = false;
      this.root.add(mesh);
      return { plan, i, mesh };
    });
  }

  setQuality() { for (const { mesh } of this.list) mesh.material = surface('enamel'); }

  update(run, eye) {
    for (const { plan, i, mesh } of this.list) {
      const ride = run.rides?.[i];
      mesh.visible = Boolean(ride && !ride.out) && ride.position.distanceToSquared(eye) < 800 * 800;
      if (!mesh.visible) continue;
      // It turns and rolls with the water, never far enough to go under.
      const t = run.time + i * 2.7, { velocity: v, position: p } = ride, ends = Math.min(1, (plan.to - ride.s) / 60, (ride.s - plan.from) / 30 + 0.3);
      _e.set(0.13 * Math.sin(t * 1.35) - 0.05, Math.atan2(-v.x, -v.z) + 0.34 * Math.sin(t * 0.55), 0.16 * Math.sin(t * 1.05 + 1));
      mesh.matrix.compose(mesh.position.copy(p).setY(p.y + 0.9 * Math.sin(t * 1.7) - 9 * (1 - ends)), _q.setFromEuler(_e), _s);
      mesh.matrixWorldNeedsUpdate = true;
    }
  }

  dispose() { for (const g of Object.values(this.shapes)) g.dispose(); }
}
