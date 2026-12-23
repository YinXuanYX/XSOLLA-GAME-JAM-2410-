import * as THREE from 'three';
import { rod, walk } from '../signs.js';
import { ARROW, V, box, chevrons, face, hull, inset, piece, plain, plate } from './kit.js';

// Vermilion Rush: a roadside sign from the days when the dam was new. Teal enamel, because nothing else out here is
// that colour, a cream rim with bulbs all the way round, on two legs of rusty angle iron.
const TOP = 11, BELOW = 132, TEAL = [0.012, 0.175, 0.185], CREAM = [0.80, 0.68, 0.46], RUST = [0.24, 0.085, 0.036];

// The `enamel` surface reads its paint from the corners, stored as square roots, and its gloss from the last channel.
const enamel = (g, [r, gr, b], gloss) => {
  const n = g.attributes.position.count, c = new Uint8Array(n * 4), of = [Math.sqrt(r) * 255, Math.sqrt(gr) * 255, Math.sqrt(b) * 255, gloss * 255];
  for (let i = 0; i < n; i++) c.set(of, i * 4);
  return g.setAttribute('color', new THREE.BufferAttribute(c, 4, true));
};
const merge = (list) => {
  const out = new THREE.BufferGeometry(), flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 4]]) {
    const arrays = flat.map((g) => g.attributes[name].array), all = new arrays[0].constructor(arrays.reduce((s, a) => s + a.length, 0));
    let at = 0; for (const a of arrays) { all.set(a, at); at += a.length; }
    out.setAttribute(name, new THREE.BufferAttribute(all, size, name === 'color'));
  }
  return out;
};

export function arrow() {
  const rim = inset(ARROW, 0.42), bulbs = walk([...rim, rim[0]], 1.9).map(([x, y]) => new THREE.SphereGeometry(0.27, 8, 6).translate(x, y, 0.95));
  const ribs = [-9.5, -4.5, 0.5].map((x) => box(0.5, 8.4, 0.5, x, 0, -1.25)), field = enamel(piece([plate(inset(ARROW, 0.6), null, 0.9, -0.7, 0.12)], 0.5), TEAL, 0.9);
  return {
    meshes: [
      { kind: 'enamel', geometry: merge([field, enamel(piece([plate(ARROW, inset(ARROW, 0.95), 1.6, -0.8, 0.14)], 0.5), CREAM, 0.75), enamel(piece(ribs, 0.5), RUST, 0.1)]) },
      { kind: 'wayTrim', geometry: piece(chevrons(2.0, inset(ARROW, 1.7)).map((c) => plate(c, null, 0.34, 0.10, 0.07)), 0.5) },
      { kind: 'wayBulb', geometry: piece(bulbs, 1.2) },
    ],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ teal: [plate(ARROW, null, 0.9, -0.5)], cream: [...chevrons(2.0, inset(ARROW, 1.7)).map((p) => face(p, 0.62)), plate(ARROW, inset(ARROW, 0.95), 1.3, -0.6)] }) },
  };
}

export function stand() {
  const iron = [], legs = [-5.4, 5.4], z = -2.3;
  for (const x of legs) {
    for (const [a, b] of [[-0.55, -0.55], [0.55, -0.55], [0.55, 0.55], [-0.55, 0.55]]) iron.push(box(0.24, TOP + BELOW, 0.24, x + a, (TOP - BELOW) / 2, z + b));
    // Lacing between the four corners, only as far down as anybody looks.
    for (let k = 0; k < 34; k++) { const y = TOP - 0.6 - k * 1.5, s = k % 2 ? 1 : -1; iron.push(rod(V(x - 0.55 * s, y, z + 0.55), V(x + 0.55 * s, y - 1.5, z + 0.55), 0.07, 4), rod(V(x + 0.55, y, z - 0.55 * s), V(x + 0.55, y - 1.5, z + 0.55 * s), 0.07, 4), rod(V(x - 0.55, y, z - 0.55 * s), V(x - 0.55, y - 1.5, z + 0.55 * s), 0.07, 4)); }
  }
  for (const y of [-3.2, 3.2, -14, -27]) iron.push(box(13.4, 0.55, 0.45, 0, y, y > -5 ? -1.55 : z));
  for (const [y0, y1] of [[-3.6, -13.6], [-14.4, -26.6]]) iron.push(rod(V(-5, y0, z), V(5, y1, z), 0.11, 5), rod(V(5, y0, z), V(-5, y1, z), 0.11, 5));
  const g = enamel(piece(iron, 0.5), RUST, 0.12);
  return {
    meshes: [{ kind: 'enamel', geometry: g }], far: [enamel(piece(legs.map((x) => box(0.95, TOP + BELOW, 0.95, x, (TOP - BELOW) / 2, z)), 0.5), RUST, 0.12)],
    geometry: legs.map((x) => box(1.4, TOP + BELOW, 1.4, x, (TOP - BELOW) / 2, z)).reduce((a, b) => merge2(a, b)),
    light: { kind: 'wayPlain', geometry: plain({ iron: [...legs.map((x) => box(1.0, TOP + BELOW, 1.0, x, (TOP - BELOW) / 2, z)), box(13.4, 0.8, 0.5, 0, 3.2, -1.6), box(13.4, 0.8, 0.5, 0, -3.2, -1.6)] }) },
  };
}
function merge2(a, b) {
  const [p, q] = [a, b].map((g) => (g.index ? g.toNonIndexed() : g).attributes.position.array), all = new Float32Array(p.length + q.length);
  all.set(p); all.set(q, p.length);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(all, 3)); g.computeVertexNormals();
  return g;
}

// The canyon is narrow, so its signs stay small and their legs well off the line.
export default { biome: 'gorge', arrow, stand, slim: 13, back: -2.3, scales: [1.25, 1.0], finish: false };
