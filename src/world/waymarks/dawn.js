import * as THREE from 'three';
import { block, column } from '../shapes.js';
import { rod, walk } from '../signs.js';
import { ARROW, TAU, V, box, chevrons, face, facets, hull, inset, move, piece, plain, plate } from './kit.js';

// First Light: a carved marble frame, a field of lapis and a gold arrow cut like a gem. It hangs from a bronze
// sundial ring on an old column, and the column stands on an island of its own.
const FOOT = -30, HEAD = 10;

export function arrow() {
  const field = inset(ARROW, 1.5), inner = inset(ARROW, 2.7);
  const marble = [plate(ARROW, field, 2.2, -1.5, 0.3), plate(inset(ARROW, 1.25), inset(ARROW, 1.8), 0.62, 0.3, 0.17), plate(inset(ARROW, 0.6), null, 0.9, -1.9, 0.15)];
  const gold = [facets(inner, 0.42, 1.05, 2.0)];
  const rim = inset(ARROW, 0.72);
  for (const [x, y] of walk([...rim, rim[0]], 2.7)) gold.push(new THREE.SphereGeometry(0.30, 10, 6).scale(1, 1, 0.55).translate(x, y, 1.0), new THREE.TorusGeometry(0.40, 0.075, 5, 14).translate(x, y, 0.98));
  return {
    meshes: [{ kind: 'marble', geometry: piece(marble, 0.5) }, { kind: 'wayGold', geometry: piece(gold, 0.35) }, { kind: 'wayLapis', geometry: piece([face(inset(ARROW, 1.4), 0.36)]) }],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ stone: [plate(ARROW, field, 2.4, -1.5)], blue: [face(field, 0.3), ...chevrons(1.7, inset(ARROW, 2.2)).map((c) => face(c, 0.8))], gold: [face(inner, 0.55)] }) },
  };
}

export function stand() {
  const parts = [move(column({ radius: 1.75, height: HEAD - FOOT }), 0, FOOT, -5.2)], bronze = [], ring = 7.6;
  parts.push(block(7.4, 1.1, 7.4, 0.2, 0.08, 3).translate(0, FOOT - 0.2, -5.2), block(9.4, 1.0, 9.4, 0.2, 0.1, 5).translate(0, FOOT - 1.1, -5.2));
  bronze.push(new THREE.TorusGeometry(ring, 0.36, 10, 72).translate(0, 0, -2.5), new THREE.TorusGeometry(ring - 1.05, 0.12, 6, 64).translate(0, 0, -2.5));
  for (let i = 0; i < 24; i++) bronze.push(move(box(i % 6 ? 0.16 : 0.34, i % 6 ? 0.8 : 1.5, 0.3), ...[0, 0, -2.5], 0, 0, 0).applyMatrix4(new THREE.Matrix4().makeTranslation(0, ring - 0.55, 0)).applyMatrix4(new THREE.Matrix4().makeRotationZ((i / 24) * TAU)));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; bronze.push(rod(V(Math.cos(a) * 1.4, Math.sin(a) * 1.4, -2.4), V(Math.cos(a) * ring, Math.sin(a) * ring, -2.5), 0.22)); }
  bronze.push(new THREE.CylinderGeometry(1.5, 1.7, 2.2, 24).rotateX(Math.PI / 2).translate(0, 0, -2.7), new THREE.TorusGeometry(2.05, 0.3, 8, 32).rotateX(Math.PI / 2).translate(0, -1.6, -5.2), new THREE.TorusGeometry(2.05, 0.3, 8, 32).rotateX(Math.PI / 2).translate(0, 1.6, -5.2), block(1.6, 3.6, 2.2, 0.2).translate(0, 0, -3.6));
  // A small armillary sphere crowns the column, like the ones on the lanterns.
  const top = HEAD + 2.5;
  bronze.push(new THREE.SphereGeometry(0.62, 18, 12).translate(0, top, -5.2), new THREE.CylinderGeometry(0.16, 0.5, 1.2, 12).translate(0, HEAD + 0.6, -5.2));
  for (const [rx, ry] of [[0, 0], [0, Math.PI / 2], [Math.PI / 2, 0.4]]) bronze.push(move(new THREE.TorusGeometry(1.7, 0.09, 6, 36), 0, top, -5.2, rx, ry));
  const shaft = new THREE.CylinderGeometry(1.5, 1.8, HEAD - FOOT, 8).translate(0, (HEAD + FOOT) / 2, -5.2);
  return {
    meshes: [{ kind: 'marble', geometry: piece(parts, 0.75) }, { kind: 'bronze', geometry: piece(bronze, 0.6) }],
    geometry: shaft.toNonIndexed(),
    light: { kind: 'wayPlain', geometry: plain({ stone: [shaft, box(5, 1.2, 5, 0, HEAD - 0.4, -5.2), box(7.4, 1.6, 7.4, 0, FOOT, -5.2)], gold: [new THREE.TorusGeometry(ring, 0.36, 4, 28).translate(0, 0, -2.5)] }) },
  };
}

export default { biome: 'dawn', arrow, stand, ground: { name: 'island6', y: FOOT - 0.9, z: -5.2, scale: 0.85 }, slim: 3, back: -5.2 };
