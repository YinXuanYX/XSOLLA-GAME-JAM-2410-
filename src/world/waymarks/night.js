import * as THREE from 'three';
import { fbm3, noise3, ridged3, rng, worley3, clamp } from '../../core/noise.js';
import { loft, stack } from '../shapes.js';
import { inside, walk } from '../signs.js';
import { ARROW, CHEVRONS, SLOPE, TAU, V, chevrons, face, hull, inset, move, piece, plain, plate } from './kit.js';

// Moonwake: a boulder split into the shape of an arrow. It is a geode, full of crystals that lean the way to go,
// held by gold prongs like a stone in a ring and set into the face of a rock pinnacle.
const TOP = 7, BACK = -7.2;

// A rough stone kerb round the outline, thicker in some places than in others.
function kerb(points, fat, step, sides, seed) {
  const line = walk([...points, points[0]], step).slice(0, -1), n = line.length, rows = [];
  for (let i = 0; i <= n; i++) {
    const [x, y] = line[i % n], [ax, ay] = line[(i - 1 + n) % n], [bx, by] = line[(i + 1) % n], l = Math.hypot(bx - ax, by - ay) || 1;
    const out = [(by - ay) / l, -(bx - ax) / l];
    rows.push(Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * TAU, c = Math.cos(a), s = Math.sin(a), px = x + out[0] * c * fat, py = y + out[1] * c * fat, pz = s * fat;
      const [d1, d2] = worley3(px * 0.42 + seed, py * 0.42, pz * 0.42);
      const r = fat * (0.82 + ridged3(px * 0.21 + seed, py * 0.21, pz * 0.21, 3) * 0.42 + clamp((d2 - d1) * 1.1, 0, 0.5) * 0.5 - 0.16) * (1 + 0.24 * noise3(x * 0.16, y * 0.16, seed));
      return [x + out[0] * c * r, y + out[1] * c * r, s * r * 1.25 - 0.5];
    }));
  }
  return loft(rows.reverse());
}

function crystal(r, x, y, h, w, lean) {
  const n = 6, spin = r() * TAU, ring = (z, s) => Array.from({ length: n }, (_, k) => { const a = (k / n) * TAU + spin; return [Math.cos(a) * w * s * (1 + (k % 2) * 0.16), Math.sin(a) * w * s, z]; });
  const g = loft([ring(-0.6, 0.8), ring(h * 0.70, 1.0)], { capStart: [0, 0, -0.7], capEnd: [w * r.range(-0.3, 0.3), w * r.range(-0.3, 0.3), h] });
  return move(g, x, y, 0.1, r.range(-0.22, 0.22), lean, 0);
}

export function arrow() {
  const field = inset(ARROW, 1.7), r = rng(41), shards = [], few = [];
  for (let x = -13; x < 13; x += 1.02) for (let y = -9; y < 9; y += 1.02) {
    const px = x + r.range(-0.42, 0.42), py = y + r.range(-0.42, 0.42);
    if (!inside(field, [px, py])) continue;
    // Tall along the chevrons, low between them, so the pattern of the way is there even without its light.
    const c = px + SLOPE * Math.abs(py), near = Math.min(...CHEVRONS.map((k) => Math.abs(c - k))), tall = clamp(1.25 - near * 0.62, 0.22, 1);
    const h = r.range(1.5, 2.5) * (0.42 + 1.15 * tall), w = r.range(0.24, 0.40) * (0.75 + 0.55 * tall);
    shards.push(crystal(r, px - h * 0.35, py, h, w, r.range(0.78, 1.12)));
    if (tall > 0.8 && few.length < 30) few.push(crystal(r, px - h * 0.35, py, h, w * 1.6, 0.95));
  }
  // Points that broke through the outside of the rock.
  for (const [x, y, a, size] of [[-13.6, 3.2, 2.7, 1.1], [-13.4, -4.2, -2.3, 1.3], [2.0, 9.9, 1.7, 1.4], [2.3, -9.8, -1.6, 1.2], [8.6, 4.9, 0.9, 0.9], [-6.2, -5.0, -1.7, 0.8], [-3.0, 5.2, 1.5, 0.9]]) for (let i = 0; i < 5; i++) {
    const turn = a + r.range(-0.7, 0.7), out = V(Math.cos(turn), Math.sin(turn), r.range(-0.1, 0.7)).normalize();
    shards.push(crystal(r, 0, 0, size * r.range(1.5, 3.4), size * r.range(0.26, 0.46), 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), out)).translate(x + r.range(-0.8, 0.8), y + r.range(-0.6, 0.6), 0.2));
  }
  const rock = [kerb(ARROW, 1.75, 0.55, 16, 3.1), plate(inset(ARROW, -0.4), null, 2.2, -3.0, 0.5)];
  return {
    meshes: [{ kind: 'rock', geometry: piece(rock, 0.75) }, { kind: 'wayCrystal', geometry: piece(shards, 0.2) }, { kind: 'wayVein', geometry: piece([face(inset(ARROW, 0.9), 0.02)]) }],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ rock: [kerb(ARROW, 1.75, 3.0, 5, 3.1)], blue: [face(inset(ARROW, 1.0), 0.05)], crystal: [...chevrons(1.9, inset(ARROW, 1.7)).map((c) => face(c, 0.4)), ...few] }) },
  };
}

export function stand() {
  const g = stack({ seed: 5.3, radius: 4.1, height: 130, segs: 34, lean: 0, waist: 0.16 }).translate(0, TOP, BACK), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + fbm3(p.getY(i) * 0.05, 3, 1, 2) * 1.2);
  const boss = move(new THREE.IcosahedronGeometry(4.4, 2), 0, 0, -4.4, 0, 0, 0, [1.1, 1, 0.8]), q = boss.attributes.position;
  for (let i = 0; i < q.count; i++) { const k = 1 + 0.22 * noise3(q.getX(i) * 0.5, q.getY(i) * 0.5, q.getZ(i) * 0.5); q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, q.getZ(i)); }
  const r = rng(8), shards = [];
  for (let i = 0; i < 15; i++) { const a = 0.4 + (i % 3) * 1.1 + r.range(-0.3, 0.3), d = 3.7; const out = V(Math.cos(a), r.range(0.3, 1.1), Math.sin(a)).normalize(); shards.push(crystal(r, 0, 0, r.range(2.4, 5.6), r.range(0.35, 0.75), 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), out)).translate(Math.cos(a) * d, -9 - (i % 3) * 7 + r.range(-1.5, 1.5), BACK + Math.sin(a) * d)); }
  const pole = new THREE.CylinderGeometry(3.6, 5.4, 130, 7).translate(0, TOP - 65, BACK);
  return {
    meshes: [{ kind: 'rock', geometry: piece([g, boss], 0.5) }, { kind: 'wayCrystal', geometry: piece(shards, 0.2) }],
    geometry: pole.toNonIndexed(),
    light: { kind: 'wayPlain', geometry: plain({ rock: [pole] }) },
  };
}

export default { biome: 'night', arrow, stand, slim: 6, back: BACK };
