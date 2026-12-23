import * as THREE from 'three';
import { block } from '../shapes.js';
import { rod, walk } from '../signs.js';
import { ARROW, V, box, chevrons, face, hull, inset, move, piece, plain, plate, tube } from './kit.js';

// Nebula Reach: a beacon for open space. Bars of held light stand in front of a dark alloy frame, cool at the tail and
// hot at the tip, so it reads against black sky and a lit hangar alike. A gyro with four thrusters keeps it in place.
const HUB = -7, PODS = [[-7.6, 6.6], [7.6, 6.6], [-7.6, -6.6], [7.6, -6.6]];

export function arrow() {
  const wall = inset(ARROW, 1.15), room = inset(ARROW, 1.95), shell = [], bars = [], edge = [];
  shell.push(plate(ARROW, wall, 2.2, -1.2, 0.26), plate(inset(ARROW, 0.35), null, 0.55, -1.75, 0.12));
  // Plates of armour at the corners, and the lenses along the rim that throw the bars.
  for (const [x, y, a] of [[-12.6, 4.0, 0], [-12.6, -4.0, 0], [2.3, 8.3, 0.87], [2.3, -8.3, -0.87], [11.9, 0, 0]]) shell.push(move(block(3.0, 2.0, 2.9, 0.35), x, y, -0.1, 0, 0, a));
  const rim = inset(ARROW, 0.58);
  for (const [x, y] of walk([...rim, rim[0]], 2.9)) shell.push(new THREE.CylinderGeometry(0.30, 0.40, 0.42, 10).rotateX(Math.PI / 2).translate(x, y, 1.18));
  // Every bar is a slab of light with a thinner ghost of itself floating before it, which shifts as you pass.
  for (const c of chevrons(2.35, room)) bars.push(plate(c, null, 0.34, 0.62, 0.10));
  for (const c of chevrons(0.62, inset(ARROW, 2.5))) bars.push(face(c, 1.75));
  edge.push(tube(inset(ARROW, 0.10), 0.98, 0.15, { closed: true, sides: 7, round: 0.9 }), tube(inset(ARROW, 1.42), 0.42, 0.10, { closed: true, sides: 6, round: 0.9 }));
  return {
    meshes: [{ kind: 'wayAlloy', geometry: piece(shell, 0.5) }, { kind: 'wayHolo', geometry: piece(bars, 0.6) }, { kind: 'wayEdge', geometry: piece(edge, 1.2) }, { kind: 'wayField', geometry: piece([face(inset(ARROW, 1.0), 0.04)]) }],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ alloy: [plate(ARROW, null, 1.6, -1.6)], cyan: [plate(inset(ARROW, 0.35), inset(ARROW, 0.95), 0.4, 0.1)], ...Object.fromEntries([['ion', [0, 1]], ['tube', [2, 3, 4]]].map(([made, which]) => [made, chevrons(2.35, room).filter((_, i) => which.includes(i)).map((c) => face(c, 0.4))])) }) },
  };
}

export function stand() {
  const shell = [], light = [];
  // The gyro: a hub in two rings that stand across each other, and the neck that holds the arrow.
  shell.push(new THREE.SphereGeometry(2.5, 26, 16).translate(0, 0, HUB), new THREE.CylinderGeometry(1.35, 1.8, 4.2, 20).rotateX(Math.PI / 2).translate(0, 0, HUB + 3.6), new THREE.TorusGeometry(2.0, 0.34, 8, 30).translate(0, 0, -2.3));
  for (const [r, rx, ry] of [[4.6, 0.35, 0.5], [5.7, 1.25, -0.4]]) { shell.push(move(new THREE.TorusGeometry(r, 0.34, 8, 56), 0, 0, HUB, rx, ry)); light.push(move(new THREE.TorusGeometry(r + 0.02, 0.10, 6, 56), 0, 0, HUB, rx, ry, 0, [1, 1, 3.9])); }
  // Thrusters at the corners, each with a ring of light round its mouth.
  for (const [x, y] of PODS) {
    const up = Math.sign(y), z = HUB - 0.6;
    shell.push(rod(V(Math.sign(x) * 1.6, up * 1.5, HUB), V(x * 0.9, y * 0.86, z), 0.36, 10), rod(V(Math.sign(x) * 1.0, up * 2.2, HUB), V(x * 0.82, y * 0.94, z), 0.16, 7));
    const profile = [[0.01, -2.0], [1.3, -1.9], [2.15, -0.9], [2.3, 0.6], [1.9, 1.9], [1.55, 1.9], [1.45, 0.8], [0.01, 0.6]].map((p) => new THREE.Vector2(...p));
    shell.push(move(new THREE.LatheGeometry(profile, 26), x, y, z, up > 0 ? 0 : Math.PI, 0, 0));
    light.push(move(new THREE.TorusGeometry(1.74, 0.17, 7, 34).rotateX(Math.PI / 2), x, y + up * 1.95, z), move(new THREE.TorusGeometry(2.36, 0.08, 6, 34).rotateX(Math.PI / 2), x, y - up * 0.3, z), move(new THREE.CylinderGeometry(1.36, 1.36, 0.1, 22), x, y + up * 0.9, z));
  }
  // Battery packs with cooling fins, and a mast with a light on it.
  shell.push(block(4.2, 3.2, 2.6, 0.35).translate(0, 0, HUB - 3.0));
  for (let i = 0; i < 7; i++) shell.push(box(4.7, 0.14, 2.0, 0, -1.2 + i * 0.4, HUB - 3.2));
  shell.push(rod(V(0, 2.2, HUB), V(0, 7.6, HUB), 0.14, 7));
  light.push(new THREE.SphereGeometry(0.34, 10, 7).translate(0, 7.8, HUB));
  const ring = (r, rx, ry) => move(new THREE.TorusGeometry(r, 0.36, 4, 20), 0, 0, HUB, rx, ry);
  return {
    meshes: [{ kind: 'wayAlloy', geometry: piece(shell, 0.6) }, { kind: 'wayEdge', geometry: piece(light, 1.2) }],
    geometry: new THREE.SphereGeometry(5, 8, 6).translate(0, 0, HUB).toNonIndexed(),
    light: { kind: 'wayPlain', geometry: plain({ alloy: [new THREE.IcosahedronGeometry(2.6, 1).translate(0, 0, HUB), box(1.8, 1.8, 5, 0, 0, HUB + 3), ring(4.6, 0.35, 0.5), ring(5.7, 1.25, -0.4), ...PODS.flatMap(([x, y]) => [new THREE.CylinderGeometry(2.2, 1.6, 3.4, 8).translate(x, y, HUB - 0.6), rod(V(0, 0, HUB), V(x, y, HUB - 0.6), 0.3, 4)])], cyan: PODS.map(([x, y]) => new THREE.TorusGeometry(1.9, 0.3, 4, 12).rotateX(Math.PI / 2).translate(x, y + Math.sign(y) * 1.9, HUB - 0.6)) }) },
  };
}
export default { biome: 'cosmos', arrow, stand, slim: 0, back: HUB, air: 9 };
