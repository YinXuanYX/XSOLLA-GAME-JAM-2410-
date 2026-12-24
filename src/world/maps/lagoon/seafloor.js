import * as THREE from 'three';
import { noise3 } from '../../setpieces/util.js';
import { surface } from '../../../render/surfaces.js';
import { floorAt, sampleChart } from './chart.js';
import { locate } from './route.js';
import { clamp } from './sdf.js';
import { made } from '../../../core/made.js';

// The sea floor along the course. Pieces near a beach are fine, deep ones coarse.
// Along a border every piece uses the coarsest grid, so neighbours always meet.
const WIDE = 72, LONG = 144, EDGE = 12, X0 = -396, Z0 = -3240;

export function seafloor(chart) {
  const root = new THREE.Group(), material = surface('seabed');
  for (const g of made('bay floor', () => sheetsOf(chart))) {
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }
  return root;
}

function sheetsOf(chart) {
  const height = (x, z, rock) => {
    const y = floorAt(x, z, rock);
    // Heads of coral stand up from the shallows.
    return y + clamp((-1.4 - y) / 3) * clamp((13 + y) / 7) * Math.max(0, noise3(x * 0.13, 4, z * 0.13)) * 1.7;
  };
  // Eight pieces share a draw.
  const sheets = new Map();
  for (let z0 = Z0; z0 < Z0 + 3456; z0 += LONG) for (let x0 = X0; x0 < X0 + 792; x0 += WIDE) {
    const { r } = locate(x0 + WIDE / 2, z0 + LONG / 2);
    if (Math.abs(r) > 262) continue;
    const key = `${Math.floor((x0 - X0) / WIDE / 3)}/${Math.floor((z0 - Z0) / LONG / 2)}`;
    if (!sheets.has(key)) sheets.set(key, { pos: [], uv: [], idx: [] });
    const { pos, uv, idx } = sheets.get(key), first = pos.length / 3;
    let top = -99;
    for (let z = z0; z <= z0 + LONG; z += 9) for (let x = x0; x <= x0 + WIDE; x += 9) top = Math.max(top, sampleChart(chart, chart.depth, x, z));
    const step = top > -1.2 && Math.abs(r) < 120 ? 3 : top > -9 ? 6 : 12, nx = WIDE / step, nz = LONG / step;
    for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * step, z = z0 + k * step, side = i === 0 || i === nx, end = k === 0 || k === nz, rock = sampleChart(chart, chart.shore, x, z), at = (a, b) => height(a, b, sampleChart(chart, chart.shore, a, b));
      let y;
      if ((side && (k * step) % EDGE) || (end && (i * step) % EDGE)) {
        const back = ((side ? k : i) * step) % EDGE, t = back / EDGE;
        y = side ? at(x, z - back) * (1 - t) + at(x, z - back + EDGE) * t : at(x - back, z) * (1 - t) + at(x - back + EDGE, z) * t;
      } else y = height(x, z, rock);
      pos.push(x, y, z);
      uv.push(clamp(rock / 9 + 0.25), clamp(rock / 6 - 0.3));
    }
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const a = first + k * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  return [...sheets.values()].map(({ pos, uv, idx }) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}
