import * as THREE from 'three';
import { block } from '../shapes.js';
import { lattice, rod, walk } from '../signs.js';
import { ARROW, CHEVRONS, SLOPE, TAU, V, box, chevrons, chevron, face, hull, inset, move, piece, plain, plate, tube } from './kit.js';

// Neon Meridian: a road sign for flyers. Amber glass tubes over a wall of LEDs in a wet steel cabinet, held in the
// air by a carrier with four ducted fans.
const FANS = [[-12.4, 12.2, -8.2], [12.4, 12.2, -8.2], [-12.4, -9.6, -8.2], [12.4, -9.6, -8.2]], DUCT = 4.1;

export function arrow() {
  const wall = inset(ARROW, 0.95), room = inset(ARROW, 2.05), shell = [], glass = [], edge = [];
  shell.push(plate(ARROW, wall, 2.3, -1.4, 0.14), plate(inset(ARROW, 0.3), null, 0.5, -1.7));
  // Panel gaps, screws and drain pipes on the rim.
  for (const [x, y] of walk([...inset(ARROW, 0.48), inset(ARROW, 0.48)[0]], 1.6)) shell.push(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 6).rotateX(Math.PI / 2).translate(x, y, 1.05));
  for (const c of CHEVRONS) for (const off of [-0.62, 0.62]) {
    const [f, u, , , , d] = chevron(c + off, 0.01, room);
    glass.push(tube([u, f, d], 0.72, 0.30, { sides: 9, round: 0.8 }));
    // Glass stand-offs and the black ends where the tube is sealed.
    for (const [x, y] of [u, d]) shell.push(new THREE.CylinderGeometry(0.36, 0.36, 0.75, 8).rotateX(Math.PI / 2).translate(x, y, 0.42));
    for (const k of [-0.5, 0.5]) shell.push(new THREE.CylinderGeometry(0.10, 0.14, 0.6, 6).rotateX(Math.PI / 2).translate(f[0] - SLOPE * Math.abs(u[1] * k), u[1] * k, 0.3));
  }
  edge.push(tube(inset(ARROW, 1.38), 0.80, 0.21, { closed: true, sides: 8, round: 1.1 }));
  return {
    meshes: [{ kind: 'wayCabinet', geometry: piece(shell, 0.5) }, { kind: 'wayTube', geometry: piece(glass, 1.2) }, { kind: 'wayEdge', geometry: piece(edge, 1.2) }, { kind: 'wayLed', geometry: piece([face(inset(ARROW, 0.9), 0.05)]) }],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ cabinet: [plate(ARROW, null, 1.4, -1.4)], cyan: [plate(inset(ARROW, 0.7), inset(ARROW, 1.35), 0.5, 0.1)], tube: chevrons(2.1, inset(ARROW, 1.8)).map((c) => face(c, 0.35)) }) },
  };
}

function fan(x, y, z) {
  const profile = [[DUCT, 1.5], [DUCT + 0.45, 1.75], [DUCT + 0.95, 1.3], [DUCT + 0.85, -0.6], [DUCT + 0.4, -1.6], [DUCT + 0.05, -1.5], [DUCT, 1.5]].map((p) => new THREE.Vector2(...p));
  const parts = [new THREE.LatheGeometry(profile, 44), new THREE.CylinderGeometry(0.85, 1.05, 2.2, 18), new THREE.SphereGeometry(0.85, 16, 8, 0, TAU, 0, Math.PI / 2).translate(0, 1.1, 0)];
  for (let i = 0; i < 4; i++) parts.push(box(DUCT, 0.5, 0.22, DUCT / 2, -1.0, 0).rotateY((i / 4) * TAU + 0.4));
  for (let i = 0; i < 7; i++) parts.push(move(box(DUCT - 1.0, 0.08, 0.95), (DUCT + 0.9) / 2, 0, 0, 0.5, 0, 0).rotateY((i / 7) * TAU));
  return parts.map((g) => g.translate(x, y, z));
}

export function stand() {
  const shell = [], light = [], back = -6.6;
  for (const at of FANS) {
    shell.push(...fan(...at), rod(V(at[0], at[1] - 1.2, at[2]), V(Math.sign(at[0]) * 4.2, at[1] > 0 ? 7 : -5, back), 0.42, 10), rod(V(at[0], at[1] + 0.8, at[2]), V(Math.sign(at[0]) * 2.4, at[1] > 0 ? 9.6 : -2.4, back), 0.24, 8));
    light.push(new THREE.TorusGeometry(DUCT + 0.62, 0.10, 6, 52).rotateX(Math.PI / 2).translate(at[0], at[1] + 1.72, at[2]));
  }
  shell.push(...lattice(18, 3, 3, 3).map((g) => g.rotateZ(Math.PI / 2).translate(0, -7, back)));
  // Power packs, a cooler and the arms the arrow turns on.
  shell.push(block(5.4, 7.4, 3.0, 0.3).translate(0, 1.2, back - 2.4), block(4.0, 2.2, 2.4, 0.2).translate(0, 6.6, back - 2.2), new THREE.CylinderGeometry(1.7, 1.9, 4.6, 24).rotateX(Math.PI / 2).translate(0, 0, -3.8), new THREE.TorusGeometry(2.1, 0.3, 8, 32).translate(0, 0, -2.3));
  for (let i = 0; i < 9; i++) shell.push(box(4.2, 0.16, 0.5, 0, -1.6 + i * 0.7, back - 4.0));
  light.push(box(2.8, 0.26, 0.2, 0, 7.4, back - 0.9), new THREE.SphereGeometry(0.3, 10, 6).translate(0, 11.6, back));
  return {
    meshes: [{ kind: 'wayCabinet', geometry: piece(shell, 0.6) }, { kind: 'wayEdge', geometry: piece(light, 1.2) }],
    geometry: new THREE.SphereGeometry(5, 8, 6).translate(0, 1, -8).toNonIndexed(),
    light: { kind: 'wayPlain', geometry: plain({ cabinet: [...FANS.map(([x, y, z]) => new THREE.TorusGeometry(DUCT + 0.45, 0.6, 4, 14).rotateX(Math.PI / 2).translate(x, y, z)), box(1.2, 24, 1.2, 0, 1, back), box(26, 0.9, 0.9, 0, 9, back - 0.8), box(26, 0.9, 0.9, 0, -7, back - 0.8), box(5.4, 7.4, 3, 0, 1.2, back - 2.4)] }) },
  };
}

// `air` is the room its carrier needs all round.
export default { biome: 'neon', arrow, stand, slim: 0, back: -8, air: 17 };
