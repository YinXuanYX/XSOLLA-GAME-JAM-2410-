import { BufferAttribute, BufferGeometry } from 'three';

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

const BLOCK = 4;

// Turns a distance field into a mesh with surface nets. `rough` is a cheap field that is never more than `reach`
// away from `fine`, so only the shell around the surface pays for detail.
// `shade(x, y, z, nx, ny, nz)` returns the two numbers every vertex carries in its uv.
export function carve({ min, max, cell, rough, fine, reach, shade }) {
  const nx = Math.ceil((max[0] - min[0]) / cell / BLOCK) * BLOCK, ny = Math.ceil((max[1] - min[1]) / cell / BLOCK) * BLOCK, nz = Math.ceil((max[2] - min[2]) / cell / BLOCK) * BLOCK;
  const sx = 1, sy = nx + 1, sz = (nx + 1) * (ny + 1), field = new Float32Array(sz * (nz + 1)).fill(NaN), blocks = [];
  const half = BLOCK * cell / 2, skip = half * Math.sqrt(3) * 1.1 + reach;
  for (let k = 0; k < nz; k += BLOCK) for (let j = 0; j < ny; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
    if (Math.abs(rough(min[0] + i * cell + half, min[1] + j * cell + half, min[2] + k * cell + half)) > skip) continue;
    blocks.push(i, j, k);
    for (let c = k; c <= k + BLOCK; c++) for (let b = j; b <= j + BLOCK; b++) for (let a = i; a <= i + BLOCK; a++) {
      const at = a * sx + b * sy + c * sz;
      if (field[at] === field[at]) continue;
      const x = min[0] + a * cell, y = min[1] + b * cell, z = min[2] + c * cell, d = rough(x, y, z);
      field[at] = Math.abs(d) > reach + cell * 1.8 ? d : fine(x, y, z, d);
    }
  }
  const owner = new Int32Array(field.length).fill(-1), pos = [], idx = [];
  const corner = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  for (let n = 0; n < blocks.length; n += 3) {
    for (let c = blocks[n + 2]; c < blocks[n + 2] + BLOCK; c++) for (let b = blocks[n + 1]; b < blocks[n + 1] + BLOCK; b++) for (let a = blocks[n]; a < blocks[n] + BLOCK; a++) {
      const at = a + b * sy + c * sz;
      let inside = 0;
      for (let q = 0; q < 8; q++) if (field[at + corner[q]] < 0) inside |= 1 << q;
      if (inside === 0 || inside === 255) continue;
      let px = 0, py = 0, pz = 0, hits = 0;
      for (let e = 0; e < 12; e++) {
        const p = EDGES[e * 2], q = EDGES[e * 2 + 1];
        if (((inside >> p) & 1) === ((inside >> q) & 1)) continue;
        const u = field[at + corner[p]], t = u / (u - field[at + corner[q]]);
        px += (p & 1) + ((q & 1) - (p & 1)) * t;
        py += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t;
        pz += ((p >> 2) & 1) + (((q >> 2) & 1) - ((p >> 2) & 1)) * t;
        hits++;
      }
      owner[at] = pos.length / 3;
      pos.push(min[0] + (a + px / hits) * cell, min[1] + (b + py / hits) * cell, min[2] + (c + pz / hits) * cell);
    }
  }
  const quad = (p, q, r, s, flip) => {
    const a = owner[p], b = owner[q], c = owner[r], d = owner[s];
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, b, c, d);
    else idx.push(a, b, c, b, d, c);
  };
  for (let n = 0; n < blocks.length; n += 3) {
    for (let c = blocks[n + 2]; c < blocks[n + 2] + BLOCK; c++) for (let b = blocks[n + 1]; b < blocks[n + 1] + BLOCK; b++) for (let a = blocks[n]; a < blocks[n] + BLOCK; a++) {
      const at = a + b * sy + c * sz, solid = field[at] < 0;
      if (b && c && solid !== field[at + sx] < 0) quad(at - sy - sz, at - sz, at - sy, at, !solid);
      if (a && c && solid !== field[at + sy] < 0) quad(at - sx - sz, at - sz, at - sx, at, solid);
      if (a && b && solid !== field[at + sz] < 0) quad(at - sx - sy, at - sy, at - sx, at, !solid);
    }
  }
  return finish(pos, largest(idx, pos.length / 3), shade);
}
const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];

// Drops crumbs that noise left floating beside the rock.
function largest(idx, count) {
  const root = new Int32Array(count).map((_, i) => i), size = new Int32Array(count);
  const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (let i = 0; i < idx.length; i += 3) { const a = find(idx[i]); root[find(idx[i + 1])] = a; root[find(idx[i + 2])] = a; }
  for (let i = 0; i < idx.length; i += 3) size[find(idx[i])]++;
  return idx.filter((v) => size[find(v)] > 700);
}

export function finish(pos, idx, shade) {
  const g = new BufferGeometry(), count = pos.length / 3;
  g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3));
  g.setIndex(new BufferAttribute(count > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1));
  g.computeVertexNormals();
  const n = g.attributes.normal.array, uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const [a, b] = shade(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], n[i * 3], n[i * 3 + 1], n[i * 3 + 2]);
    uv[i * 2] = a;
    uv[i * 2 + 1] = b;
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return g;
}

// How open a point is, judged from the rough field alone: 0 in a crack or under a roof, 1 in the open.
export const openness = (rough, sizes = [3, 8, 20]) => (x, y, z, nx, ny, nz) => {
  let open = 1;
  for (const h of sizes) open *= 0.35 + 0.65 * clamp(rough(x + nx * h, y + ny * h, z + nz * h) / (h * 0.85));
  let sky = 1;
  for (const h of sizes) sky = Math.min(sky, clamp(0.25 + rough(x + nx * 2, y + ny * 2 + h, z + nz * 2) / (h * 0.5)));
  return open * (0.45 + 0.55 * sky);
};
