import * as THREE from 'three';
import { basalt } from '../shapes.js';
import { beam, rod, signArrow } from '../signs.js';
import { ARROW, V, box, chevrons, face, hull, inset, piece, plain, plate } from './kit.js';

// Stormchase: the riveted marquee arrow of Stormcrown, bolted to a cluster of basalt.
const TOP = 6, BACK = -10;

export function arrow() {
  const { meshes, bulbs } = signArrow('straight');
  return {
    meshes: [
      ...meshes.filter(({ kind }) => !kind.startsWith('sign_')),
      { kind: 'wayCabinet', geometry: piece([face(inset(ARROW, 0.6), 0)]) },
      { kind: 'wayEnamel', geometry: piece([face(inset(ARROW, 2.6), 0.04)]) },
      { kind: 'wayBulb', geometry: piece(bulbs.map(([x, y]) => new THREE.SphereGeometry(0.37, 9, 6).translate(x, y, 0.60)), 2) },
    ],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ steel: [plate(ARROW, inset(ARROW, 1.2), 1.7, -0.9)], cabinet: [face(inset(ARROW, 1), 0)], tube: chevrons(2.4, inset(ARROW, 2.2)).map((c) => face(c, 0.4)) }) },
  };
}

export function stand() {
  const rock = basalt({ seed: 21, radius: 8.5, height: TOP + 2, below: 120, cell: 2.7, dome: 0.35 }).translate(0, 0, BACK), steel = [];
  for (const y of [-3.4, 3.4]) steel.push(beam(12.5, 0, y, -2.5, false, 0.8, 0.9), ...[-1, 1].flatMap((s) => [rod(V(s * 4.4, y, -2.7), V(s * 3.2, y * 0.8, BACK + 2), 0.34, 10), rod(V(s * 4.4, y, -2.7), V(s * 1.4, y - 4, BACK + 2), 0.18)]));
  for (const x of [-4.4, 4.4]) steel.push(beam(10, x, 0, -1.8, true, 0.7, 0.8), box(1.3, 1.3, 1.1, x, 3.4, -1.5), box(1.3, 1.3, 1.1, x, -3.4, -1.5));
  const pole = new THREE.CylinderGeometry(7, 7.5, 120, 7).translate(0, TOP - 60, BACK);
  return {
    meshes: [{ kind: 'basalt', geometry: rock }, { kind: 'steel', geometry: piece(steel) }],
    geometry: pole.toNonIndexed(),
    light: { kind: 'wayPlain', geometry: plain({ earth: [pole] }) },
  };
}

export default { biome: 'storm', arrow, stand, slim: 9.5, back: BACK };
