import * as THREE from 'three';
import { block } from '../shapes.js';
import { rod, walk } from '../signs.js';
import { simplify } from '../batches.js';
import { chainAlong, pillar, plainly } from '../maps/caldera/shapes.js';
import { ARROW, V, box, chevrons, face, hull, inset, move, piece, plain, plate } from './kit.js';

// Cinder Maw: a casting the size of a house. Molten metal runs through the chevrons cut into a black iron arrow, and
// it hangs in chains from a pier that stands in the lake.
const TOP = 13, BELOW = 175, BACK = -13;

function cast(outer, holes, depth, z, bevel) {
  const path = (points) => points.map((p) => new THREE.Vector2(...p)), shape = new THREE.Shape(path(outer));
  for (const h of holes) shape.holes.push(new THREE.Path(path(h)));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, z);
}

export function arrow() {
  const field = inset(ARROW, 2.0), holes = chevrons(1.85, inset(ARROW, 2.4)), iron = [];
  iron.push(plate(ARROW, inset(ARROW, 1.35), 2.9, -1.5, 0.34), cast(field, holes, 1.0, -0.5, 0.2), plate(inset(ARROW, 0.5), null, 0.7, -2.2, 0.2));
  const rim = inset(ARROW, 0.68);
  for (const [x, y] of walk([...rim, rim[0]], 2.5)) iron.push(new THREE.SphereGeometry(0.44, 9, 6).scale(1, 1, 0.7).translate(x, y, 1.42));
  // Straps over the joint between rim and field, and a lug at each corner for the chains.
  for (const [x, y, a] of [[-7.4, 3.5, 1.57], [-7.4, -3.5, 1.57], [-1.6, 3.5, 1.57], [-1.6, -3.5, 1.57], [6.6, 4.9, 0.87], [6.6, -4.9, -0.87]]) iron.push(move(block(2.7, 1.1, 0.55, 0.12), x, y, 1.05, 0, 0, a));
  return {
    meshes: [{ kind: 'forgeIron', geometry: piece(iron, 0.5) }, { kind: 'wayLava', geometry: piece([face(inset(ARROW, 1.2), -0.12)]) }],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ iron: [plate(ARROW, inset(ARROW, 1.4), 2.6, -1.5), face(field, 0.4)], lava: [face(inset(ARROW, 1.3), 0.1), ...holes.map((h) => face(h, 0.55))] }) },
  };
}

export function stand() {
  const { stone, iron } = pillar({ seed: 11, w: 9.5, below: BELOW, height: TOP, broken: 2 }), arms = [iron];
  const horn = (s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 3, 9, BACK), V(s * 6.5, 14, BACK + 3), V(s * 9.5, 17.4, -5), V(s * 10, 17.2, -2.2)]), 16, 0.75, 9);
  for (const s of [-1, 1]) {
    arms.push(horn(s), new THREE.TorusGeometry(1.0, 0.32, 7, 18).translate(s * 10, 16.2, -2.0));
    arms.push(chainAlong([[s * 10, 15.4, -2.0], [s * 8.6, 9, -2.0], [s * 5.4, 2.6, -2.2]], { length: 2.3, width: 1.5, wire: 0.24 }));
  }
  for (const y of [-3.4, 3.4]) arms.push(move(block(13, 1.5, 1.2, 0.2), 0, y, -2.9), rod(V(-3.2, y, -2.9), V(-2.4, y, BACK + 4), 0.5, 8), rod(V(3.2, y, -2.9), V(2.4, y, BACK + 4), 0.5, 8));
  arms.push(move(block(3.4, 9.5, 1.6, 0.3), 0, 0, -3.0));
  const pole = plainly(() => pillar({ seed: 11, w: 9.5, below: BELOW, height: TOP, broken: 0 })).stone.translate(0, 0, BACK), shaft = box(9.5, TOP + BELOW, 9.5, 0, (TOP - BELOW) / 2, BACK);
  stone.translate(0, 0, BACK);
  iron.translate(0, 0, BACK);
  const metal = piece(arms, 0.6);
  return {
    // From far off the pier is plain shafts with the same stonework drawn on them.
    meshes: [{ kind: 'forgeStone', geometry: stone }, { kind: 'forgeIron', geometry: metal }], far: [pole, simplify(metal, 0.9)],
    geometry: shaft.toNonIndexed(),
    light: { kind: 'wayPlain', geometry: plain({ earth: [shaft], iron: [box(12, 1.4, 11, 0, 3.4, -7), box(12, 1.4, 11, 0, -3.4, -7), ...[-1, 1].map((s) => box(1.2, 12, 1.2, s * 9.4, 10.5, -3))] }) },
  };
}

// Over the ash of its mountain nothing reaches the ground, so up there the arrow hangs in the air on its own.
export default { biome: 'ember', arrow, stand, slim: 7.5, back: BACK, floats: 240 };
