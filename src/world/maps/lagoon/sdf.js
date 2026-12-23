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
  // The rough field is smooth, so it is asked at every other corner and blended in between.
  const hx = nx / 2 + 1, hy = hx * (ny / 2 + 1), half = new Float32Array(hy * (nz / 2 + 1)).fill(NaN);
  const known = (i, j, k) => {
    const at = i + j * hx + k * hy, d = half[at];
    return d === d ? d : (half[at] = rough(min[0] + i * 2 * cell, min[1] + j * 2 * cell, min[2] + k * 2 * cell));
  };
  const skip = (BLOCK * cell / 2) * Math.sqrt(3) * 1.1 + reach, near = reach + cell * 1.8, c8 = new Float32Array(27);
  for (let k = 0; k < nz; k += BLOCK) for (let j = 0; j < ny; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
    if (Math.abs(known(i / 2 + 1, j / 2 + 1, k / 2 + 1)) > skip) continue;
    blocks.push(i, j, k);
    for (let c = 0; c < 3; c++) for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) c8[a + b * 3 + c * 9] = known(i / 2 + a, j / 2 + b, k / 2 + c);
    for (let c = 0; c <= BLOCK; c++) for (let b = 0; b <= BLOCK; b++) for (let a = 0; a <= BLOCK; a++) {
      const at = i + a + (j + b) * sy + (k + c) * sz;
      if (field[at] === field[at]) continue;
      const a0 = a >> 1, a1 = (a + 1) >> 1, b0 = (b >> 1) * 3, b1 = ((b + 1) >> 1) * 3, e0 = (c >> 1) * 9, e1 = ((c + 1) >> 1) * 9;
      const d = (c8[a0 + b0 + e0] + c8[a1 + b0 + e0] + c8[a0 + b1 + e0] + c8[a1 + b1 + e0] + c8[a0 + b0 + e1] + c8[a1 + b0 + e1] + c8[a0 + b1 + e1] + c8[a1 + b1 + e1]) * 0.125;
      field[at] = d > near || d < -near ? d : fine(min[0] + (i + a) * cell, min[1] + (j + b) * cell, min[2] + (k + c) * cell, d);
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
    if (!n[i * 3] && !n[i * 3 + 1] && !n[i * 3 + 2]) n[i * 3 + 1] = 1;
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

// Averages a mesh over boxes. Unlike picking one corner per box this keeps walls straight and light even.
// `where` tells which corner of the result stands for a place.
export function coarsen(g, box) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, uv = g.attributes.uv.array, idx = g.index.array, ids = new Map(), to = new Uint32Array(p.length / 3), sum = [], index = [], seen = new Set();
  const cell = (x, y, z) => (Math.round(x / box) + 512) * 1048576 + (Math.round(y / box) + 512) * 1024 + Math.round(z / box) + 512;
  for (let i = 0; i < to.length; i++) {
    const k = i * 3, key = cell(p[k], p[k + 1], p[k + 2]);
    let id = ids.get(key);
    if (id === undefined) { ids.set(key, (id = sum.length)); sum.push([0, 0, 0, 0, 0, 0, 0, 0, 0]); }
    to[i] = id;
    const s = sum[id];
    for (let a = 0; a < 3; a++) { s[a] += p[k + a]; s[3 + a] += n[k + a]; }
    s[6] += Math.min(1, uv[i * 2]); s[7] += uv[i * 2 + 1]; s[8]++;
  }
  for (let i = 0; i < idx.length; i += 3) {
    const a = to[idx[i]], b = to[idx[i + 1]], c = to[idx[i + 2]];
    if (a === b || b === c || a === c) continue;
    // Thin places fold both walls onto the same corners. One is enough.
    const key = [a, b, c].sort((x, y) => x - y).join();
    if (!seen.has(key)) { seen.add(key); index.push(a, b, c); }
  }
  const position = [], normal = [], shade = [];
  for (const s of sum) { const l = Math.hypot(s[3], s[4], s[5]) || 1; position.push(s[0] / s[8], s[1] / s[8], s[2] / s[8]); normal.push(s[3] / l, s[4] / l, s[5] / l); shade.push(s[6] / s[8], s[7] / s[8]); }
  return { position, normal, uv: shade, index, where: (x, y, z) => ids.get(cell(x, y, z)) };
}

export function crude(g, box) {
  const c = coarsen(g, box);
  let at = 0;
  return finish(c.position, c.index, () => [c.uv[at++], c.uv[at++]]);
}
