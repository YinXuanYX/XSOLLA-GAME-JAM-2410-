import * as THREE from 'three';
import { noise3 } from '../../setpieces/util.js';
import { surface } from '../../../render/surfaces.js';
import { floorAt, sampleChart } from './chart.js';
import { locate } from './route.js';
import { clamp } from './sdf.js';

// The sea floor along the course, in pieces that can be skipped.
const CELL = 6, SPAN = 48;

export function seafloor(chart) {
  const root = new THREE.Group(), min = [-396, -3240], cols = 132, rows = 576;
  const material = surface('seabed');
  for (let k0 = 0; k0 < rows; k0 += SPAN) for (let i0 = 0; i0 < cols; i0 += SPAN / 2) {
    const w = Math.min(SPAN / 2, cols - i0), h = Math.min(SPAN, rows - k0), cx = min[0] + (i0 + w / 2) * CELL, cz = min[1] + (k0 + h / 2) * CELL;
    const { r } = locate(cx, cz);
    if (Math.abs(r) > 250) continue;
    const pos = [], uv = [], idx = [];
    // Fine where the line passes, coarse out to the sides.
    const fine = Math.abs(r) < 130 ? 2 : 1, nx = w * fine, nz = h * fine, step = CELL / fine;
    for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
      const x = min[0] + i0 * CELL + i * step, z = min[1] + k0 * CELL + k * step, rock = sampleChart(chart, chart.shore, x, z);
      let y = floorAt(x, z, rock);
      const reef = clamp((-1.4 - y) / 3) * clamp((13 + y) / 7);
      y += reef * Math.max(0, noise3(x * 0.13, 4, z * 0.13)) * 1.7;
      pos.push(x, y, z);
      uv.push(clamp(rock / 9 + 0.25), clamp(rock / 6 - 0.3));
    }
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const a = k * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }
  return root;
}
