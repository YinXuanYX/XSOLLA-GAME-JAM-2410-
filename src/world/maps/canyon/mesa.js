import { BufferAttribute, BufferGeometry } from 'three';
import { smoothstep } from '../../../core/noise.js';
import { MOUTH_BOX, RIVER, WASH_FROM, mesaAt } from './land.js';
import { DIVE_AT, FINISH_AT, MOUTH_AT, beside, gorge, wash } from './route.js';
import { made } from '../../../core/made.js';

// The high ground nobody flies over: large cells between the canyons and out to the horizon, with holes where the
// sheets of `land.js` lie. It stands a little lower than their edges, which overlap it.
const FAR = 3400, INNER = [-960, -2020, 1040, 940];
export const mesaTop = () => made('mesa', () => {
  const pos = [], index = [];
  // Whether a sheet covers this place with some of its edge to spare.
  const known = new Map(), under = (x, z) => {
    const key = x * 8192 + z;
    if (!known.has(key)) {
      const g = beside(gorge, x, z), inGorge = Math.abs(g.r) < RIVER.wall(g.a) + 42, w = beside(wash, x, z);
      const [x0, z0, x1, z1] = MOUTH_BOX;
      known.set(key, inGorge || (x > x0 && x < x1 && z > z0 && z < z1) || (w.a > WASH_FROM + 6 && w.a < MOUTH_AT + 20 && Math.abs(w.r) < (w.a < DIVE_AT - 90 ? 140 : 62)));
    }
    return known.get(key);
  };
  const grid = (x0, z0, x1, z1, cell, skip) => {
    const nx = Math.round((x1 - x0) / cell), nz = Math.round((z1 - z0) / cell), base = pos.length / 3;
    for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) { const x = x0 + i * cell, z = z0 + k * cell; pos.push(x, heightOf(x, z), z); }
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const x = x0 + i * cell, z = z0 + k * cell;
      if (skip(x, z, cell)) continue;
      const a = base + k * (nx + 1) + i, b = a + nx + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  };
  // A cell goes when all of it lies under a sheet.
  grid(INNER[0], INNER[1], INNER[2], INNER[3], 40, (x, z, c) => { for (let u = 0; u <= c; u += 10) for (let v = 0; v <= c; v += 10) if (!under(x + u, z + v)) return false; return true; });
  grid(-FAR - 40, -FAR - 40 - 500, FAR + 40, FAR + 40 - 500, 160, (x, z, c) => x >= INNER[0] - 1 && x + c <= INNER[2] + 1 && z >= INNER[1] - 1 && z + c <= INNER[3] + 1);
  const top = new BufferGeometry();
  top.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3));
  const colour = new Uint8Array((pos.length / 3) * 4);
  for (let i = 0; i < colour.length; i += 4) { colour[i] = 255; colour[i + 1] = 255; colour[i + 2] = 20; }
  top.setAttribute('color', new BufferAttribute(colour, 4, true));
  top.setIndex(index);
  top.computeVertexNormals();
  return top;
});

// Beyond the finish the high ground falls away to the lake.
const end = gorge.at(FINISH_AT + 190);
function heightOf(x, z) {
  const t = gorge.tangent(FINISH_AT + 190), past = (x - end.x) * t.x + (z - end.z) * t.z;
  return mesaAt(x, z) - 3 - 150 * smoothstep(120, 420, past);
}
