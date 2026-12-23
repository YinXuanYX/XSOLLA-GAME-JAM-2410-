import * as THREE from 'three';
import { walk } from '../signs.js';
import { ARROW, TAU, box, chevrons, face, hull, inset, move, piece, plain, plate } from './kit.js';

// Hourfall: a piece of the great dial. White stone round a field of night blue with gilt stars, and on it a gilt hand of
// the clock that points the way. It rides on a cog that hangs in the air, so it reads the same with the world turned over.
const RING = 9.4, Z = -2.6;

// The hand: a long blade with an open heart near its tip.
const HAND = [[-11, -0.9], [-9.6, -1.5], [-8.2, -0.75], [-1.0, -0.95], [2.0, -3.5], [4.4, -3.1], [6.0, -1.15], [11.4, 0], [6.0, 1.15], [4.4, 3.1], [2.0, 3.5], [-1.0, 0.95], [-8.2, 0.75], [-9.6, 1.5], [-11, 0.9]];
const HEART = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU; return [3.1 + Math.cos(a) * 1.35, Math.sin(a) * 1.55]; });

export function arrow() {
  const field = inset(ARROW, 1.5), rim = inset(ARROW, 0.72), gold = [plate(HAND, HEART, 0.62, 0.42, 0.16)];
  const marble = [plate(ARROW, field, 2.2, -1.5, 0.3), plate(inset(ARROW, 0.6), null, 0.9, -1.9, 0.15)];
  gold.push(new THREE.CylinderGeometry(1.5, 1.7, 1.3, 28).rotateX(Math.PI / 2).translate(-5.6, 0, 0.9), new THREE.TorusGeometry(2.1, 0.14, 6, 32).translate(-5.6, 0, 0.6));
  walk([...rim, rim[0]], 2.6).forEach(([x, y], i) => gold.push(move(box(i % 3 ? 0.22 : 0.42, 0.95, 0.3), x, y, 0.78, 0, 0, Math.atan2(y, x) + Math.PI / 2)));
  for (const [x, y, s] of [[7.2, 3.0, 0.5], [7.4, -3.0, 0.42], [-1.5, 3.0, 0.46], [-3.8, -2.9, 0.4], [-9.3, 3.0, 0.42], [-9.0, -3.2, 0.5], [2.8, 6.0, 0.45], [2.6, -6.1, 0.5]]) for (const a of [0, Math.PI / 4]) gold.push(move(new THREE.OctahedronGeometry(s, 0), x, y, 0.42, 0, 0, a, [1, 0.28, 0.3]), move(new THREE.OctahedronGeometry(s, 0), x, y, 0.42, 0, 0, a, [0.28, 1, 0.3]));
  return {
    meshes: [{ kind: 'marble', geometry: piece(marble, 0.5) }, { kind: 'wayGold', geometry: piece(gold, 0.4) }, { kind: 'wayLapis', geometry: piece([face(inset(ARROW, 1.4), 0.36)]) }],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ stone: [plate(ARROW, field, 2.4, -1.5)], blue: [face(field, 0.3)], gold: [face(HAND, 0.6), ...chevrons(0.9, inset(ARROW, 1.9)).slice(3).map((c) => face(c, 0.5))] }) },
  };
}

export function stand() {
  const brass = [new THREE.TorusGeometry(RING, 0.62, 8, 72).translate(0, 0, Z), new THREE.TorusGeometry(RING - 1.5, 0.22, 6, 64).translate(0, 0, Z), new THREE.CylinderGeometry(2.2, 2.4, 2.4, 28).rotateX(Math.PI / 2).translate(0, 0, Z), new THREE.CylinderGeometry(1.0, 1.4, 1.6, 20).rotateX(-Math.PI / 2).translate(0, 0, Z - 1.9)];
  for (let i = 0; i < 28; i++) brass.push(box(1.15, 1.5, 1.1).applyMatrix4(new THREE.Matrix4().makeTranslation(0, RING + 1.0, Z)).applyMatrix4(new THREE.Matrix4().makeRotationZ((i / 28) * TAU)));
  for (let i = 0; i < 6; i++) brass.push(box(1.1, RING - 1.6, 0.6).applyMatrix4(new THREE.Matrix4().makeTranslation(0, RING / 2 + 0.6, Z)).applyMatrix4(new THREE.Matrix4().makeRotationZ(((i + 0.5) / 6) * TAU)));
  // A smaller wheel meshes with it.
  const a = 2.2, x = Math.cos(a) * (RING + 5.6), y = Math.sin(a) * (RING + 5.6);
  brass.push(new THREE.TorusGeometry(3.7, 0.45, 8, 40).translate(x, y, Z), new THREE.CylinderGeometry(0.8, 0.8, 1.6, 16).rotateX(Math.PI / 2).translate(x, y, Z));
  for (let i = 0; i < 12; i++) brass.push(box(0.95, 1.2, 0.9).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 4.4, 0)).applyMatrix4(new THREE.Matrix4().makeRotationZ((i / 12) * TAU + 0.13)).translate(x, y, Z));
  for (let i = 0; i < 4; i++) brass.push(box(0.6, 3.3, 0.45).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 1.9, 0)).applyMatrix4(new THREE.Matrix4().makeRotationZ((i / 4) * TAU)).translate(x, y, Z));
  return {
    meshes: [{ kind: 'brass', geometry: piece(brass, 0.5) }],
    geometry: new THREE.TorusGeometry(RING, 1.1, 4, 16).translate(0, 0, Z).toNonIndexed(),
    light: { kind: 'wayPlain', geometry: plain({ gold: [new THREE.TorusGeometry(RING, 0.9, 4, 28).translate(0, 0, Z), new THREE.TorusGeometry(3.7, 0.6, 4, 16).translate(x, y, Z)] }) },
  };
}

export default { biome: 'clock', arrow, stand, slim: 0, back: Z, finish: false };
