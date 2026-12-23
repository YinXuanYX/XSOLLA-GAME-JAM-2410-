import { ARROW, V, chevrons, face, hull, inset, piece, plain, plate } from './kit.js';
import { rod } from '../signs.js';

// Frosting Falls: a sugar arrow on a candy cane.
export function arrow() {
  const bars = chevrons(2.2, inset(ARROW, 1.7));
  return {
    meshes: [{ kind: 'wayTrim', geometry: piece([plate(ARROW, null, 1.6, -0.8, 0.14)], 0.5) }, { kind: 'wayPlank', geometry: piece(bars.map((c) => plate(c, null, 0.4, 0.8, 0.07)), 0.5) }],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ cream: [plate(ARROW, null, 1.6, -0.8)], paint: bars.map((p) => face(p, 0.95)) }) },
  };
}
export function stand() {
  const pole = () => rod(V(0, 6, -2), V(0, -60, -2), 0.8, 8);
  return { meshes: [{ kind: 'wayTrim', geometry: piece([pole()], 0.6) }], geometry: pole().toNonIndexed(), light: { kind: 'wayPlain', geometry: plain({ cream: [pole()] }) } };
}
export default { biome: 'candy', arrow, stand, slim: 1, back: -2 };
