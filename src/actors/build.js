import * as THREE from 'three';
import { FABS } from './fabrics.js';
import { flip, map } from './shapes.js';
import { BONE_INDEX } from './skeleton.js';

const smooth = THREE.MathUtils.smoothstep;

// Puts parts together into one skinned geometry. aSurf: roughness, metalness, glow, baked occlusion. aPart: what to dye it as.
// aFab: where on its material a point is, counted in cells of that material, then which material (the fraction is its
// `twist`), and how sharp an edge it lies on.
export class Builder {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.col = [];
    this.surf = [];
    this.part = [];
    this.fab = [];
    this.skinI = [];
    this.skinW = [];
    this.idx = [];
    this.groups = [];
    this.coats = [];   // the first point of everything that was added
    this.mirror = false;
    this.group = 0;
  }

  /**
   * paint: [part, colour, roughness, metalness, glow, material]. Part and colour may each be fn(v).
   * skin is a bone name or fn(v) returning [name, weight, name, weight...]. Left names are swapped when mirrored.
   */
  add(part, [of, color, rough, metal, glow = 0, fab = 'plain'], skin) {
    if (this.mirror) flip(map(part, (v) => v.setX(-v.x)));
    if (part.flat) facet(part);
    if (part.strap && fab === 'leather') fab = 'strap';
    const { pos, idx, uv, span = [1, 1] } = part, { id, cell, twist = 0 } = typeof fab === 'string' ? FABS[fab] : { ...FABS[fab.of], ...fab };
    // A whole number of cells goes round a part, so a pattern meets itself without a seam.
    const tiles = cell ? span.map((s, i) => Math.max(1, Math.round(s / cell[i]))) : span;
    const base = this.pos.length / 3;
    this.coats.push(base);
    const v = new THREE.Vector3();
    const flat = color instanceof THREE.Color ? color : typeof color === 'number' ? new THREE.Color(color) : null;
    for (let i = 0; i < pos.length; i += 3) {
      v.set(pos[i], pos[i + 1], pos[i + 2]);
      if (this.mirror) v.x = -v.x;
      const c = flat || color(v);
      this.col.push(c.r, c.g, c.b);
      this.surf.push(rough, metal, typeof glow === 'function' ? glow(v) : glow, 1);
      this.part.push(typeof of === 'function' ? of(v) : of);
      this.fab.push(uv ? uv[i / 3 * 2] * tiles[0] : 0, uv ? uv[i / 3 * 2 + 1] * tiles[1] : 0, id + twist, 0);
      this.pushSkin(typeof skin === 'string' ? [skin, 1] : skin(v));
      this.groups.push(this.group);
    }
    for (const p of pos) this.pos.push(p);
    for (const n of normals(part)) this.nrm.push(n);
    // Doubled rows leave zero-area triangles behind.
    for (let i = 0; i < idx.length; i += 3) {
      if (!degenerate(pos, idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3)) this.idx.push(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
    }
  }

  pushSkin(list) {
    const pairs = [];
    let sum = 0;
    for (let i = 0; i < list.length; i += 2) {
      if (list[i + 1] <= 1e-4) continue;
      const name = this.mirror ? list[i].replace(/L$/, 'R') : list[i];
      pairs.push([BONE_INDEX[name], list[i + 1]]);
      sum += list[i + 1];
    }
    for (let i = 0; i < 4; i++) {
      this.skinI.push(pairs[i] ? pairs[i][0] : 0);
      this.skinW.push(pairs[i] ? pairs[i][1] / sum : 0);
    }
  }

  both(fn) {
    for (const side of ['L', 'R']) {
      this.mirror = side === 'R';
      fn(side);
    }
    this.mirror = false;
  }

  /** What hangs off the body or moves away from it is shaded on its own. 0 is the body, 1 and 2 the arms, 3 to 7 are free. */
  apart(group, fn) {
    const was = this.group;
    this.group = group;
    fn();
    this.group = was;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.surf, 4));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 1));
    g.setAttribute('aFab', new THREE.Float32BufferAttribute(this.fab, 4));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinI, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinW, 4));
    g.setIndex(this.idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6);
    g.userData.coats = Uint32Array.from(this.coats);
    findEdges(g);
    return g;
  }
}

// Gives every triangle points of its own, so it stays flat, as on a cut stone.
function facet(part) {
  const { pos, idx, uv } = part, p = [], t = [];
  for (const i of idx) { p.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); if (uv) t.push(uv[i * 2], uv[i * 2 + 1]); }
  Object.assign(part, { pos: p, idx: idx.map((_, i) => i), uv: uv && t, twin: null });
}

// Smooth across shared points. `twin` names points that lie on both ends of a seam and are one on the surface.
function normals({ pos, idx, twin }) {
  const out = new Float64Array(pos.length), root = twin && Int32Array.from({ length: pos.length / 3 }, (_, i) => i);
  if (twin) for (let i = 0; i < twin.length; i += 2) root[twin[i + 1]] = twin[i];
  const at = (i) => (root ? root[i] : i) * 3;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[c] - pos[b], uy = pos[c + 1] - pos[b + 1], uz = pos[c + 2] - pos[b + 2], vx = pos[a] - pos[b], vy = pos[a + 1] - pos[b + 1], vz = pos[a + 2] - pos[b + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [at(idx[i]), at(idx[i + 1]), at(idx[i + 2])]) { out[o] += nx; out[o + 1] += ny; out[o + 2] += nz; }
  }
  for (let i = 0; i < out.length; i += 3) {
    const o = at(i / 3), l = Math.hypot(out[o], out[o + 1], out[o + 2]) || 1;
    if (o !== i) { out[i] = out[o]; out[i + 1] = out[o + 1]; out[i + 2] = out[o + 2]; }
    else { out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  }
  return out;
}

function degenerate(p, a, b, c) {
  const same = (i, j) => Math.abs(p[i] - p[j]) + Math.abs(p[i + 1] - p[j + 1]) + Math.abs(p[i + 2] - p[j + 2]) < 1e-6;
  return same(a, b) || same(b, c) || same(c, a);
}

// Where paint wears off first: the tighter a surface bends outward at a point, the closer aFab.w gets to 1.
const GRID = 5000;
function findEdges(g) {
  const pos = g.attributes.position.array, index = g.index.array, fab = g.attributes.aFab.array, n = pos.length / 3;
  // Points in the same place are one here, or hard edges would look like the end of the surface.
  const ids = new Map(), one = new Int32Array(n), nrm = new Float64Array(n * 3), bend = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const key = (Math.round(pos[i * 3] * GRID) + 32768) * 4294967296 + (Math.round(pos[i * 3 + 1] * GRID) + 32768) * 65536 + Math.round(pos[i * 3 + 2] * GRID) + 32768, first = ids.get(key);
    if (first === undefined) ids.set(key, i);
    one[i] = first ?? i;
  }
  for (let t = 0; t < index.length; t += 3) {
    const a = one[index[t]] * 3, b = one[index[t + 1]] * 3, c = one[index[t + 2]] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    for (const o of [a, b, c]) { nrm[o] += nx; nrm[o + 1] += ny; nrm[o + 2] += nz; }
  }
  for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1; nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l; }
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) {
    const i = one[index[t + k]], j = one[index[t + (k + 1) % 3]], a = i * 3, b = j * 3;
    const dx = pos[a] - pos[b], dy = pos[a + 1] - pos[b + 1], dz = pos[a + 2] - pos[b + 2], d = dx * dx + dy * dy + dz * dz;
    if (d < 1e-9) continue;
    bend[i] = Math.max(bend[i], 2 * (nrm[a] * dx + nrm[a + 1] * dy + nrm[a + 2] * dz) / d);
    bend[j] = Math.max(bend[j], -2 * (nrm[b] * dx + nrm[b + 1] * dy + nrm[b + 2] * dz) / d);
  }
  // From a radius of two centimetres down to one of four millimetres.
  for (let i = 0; i < n; i++) fab[i * 4 + 3] = smooth(bend[one[i]], 50, 240);
}

// A voxel copy of the rest pose. It is high enough for the tallest crest and wide enough for most of what stands off the body.
const CELL = 0.01, SIZE = [124, 236, 124], LOW = [-0.62, -0.04, -0.52];
const REACH = 0.19;   // how far from a vertex its shading can notice something
const slot = (x, y, z) => {
  const i = ((x - LOW[0]) / CELL) | 0;
  const j = ((y - LOW[1]) / CELL) | 0;
  const k = ((z - LOW[2]) / CELL) | 0;
  return x < LOW[0] || y < LOW[1] || z < LOW[2] || i >= SIZE[0] || j >= SIZE[1] || k >= SIZE[2] ? 0 : 1 + i + SIZE[0] * (j + SIZE[1] * k);
};
export const emptySolid = () => new Uint8Array(1 + SIZE[0] * SIZE[1] * SIZE[2]);

export function fill(solid, geometry, groups) {
  const pos = geometry.attributes.position.array;
  const index = geometry.index.array;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const bit = 1 << groups[index[t]];
    const span = Math.max(Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]), Math.hypot(pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]));
    const n = Math.max(1, Math.ceil(span / (CELL * 0.8)));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const [u, v] = [i / n, j / n];
        const w = 1 - u - v;
        solid[slot(pos[a] * w + pos[b] * u + pos[c] * v, pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v)] |= bit;
      }
    }
  }
  solid[0] = 0;
  return solid;
}

/**
 * Short-range ambient occlusion per vertex, marched through the voxels. `near` limits it to the vertices around a box.
 * Each arm is baked on its own, since the arms leave the body as soon as it moves.
 */
export function bakeOcclusion(geometry, groups, solid, near = null) {
  near?.expandByScalar(REACH);
  const surf = geometry.attributes.aSurf;
  const pos = geometry.attributes.position.array;
  const nrm = geometry.attributes.normal;
  const rays = [];
  const count = 16;
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt((i + 0.5) / count) * 0.9;
    rays.push([Math.cos(i * 2.399963) * r, Math.sin(i * 2.399963) * r, Math.sqrt(1 - r * r)]);
  }
  const n = new THREE.Vector3();
  const t = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i < surf.count; i++) {
    if (near && !near.containsPoint(n.fromArray(pos, i * 3))) continue;
    const bit = 1 << groups[i];
    n.fromBufferAttribute(nrm, i);
    t.set(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize();
    b.crossVectors(n, t);
    let open = 0;
    for (const [x, y, z] of rays) {
      d.copy(n).multiplyScalar(z).addScaledVector(t, x).addScaledVector(b, y);
      let reach = 1;
      for (let s = 0.006; s < 0.15; s += 0.011) {
        const o = i * 3;
        if (!(solid[slot(pos[o] + n.x * 0.016 + d.x * s, pos[o + 1] + n.y * 0.016 + d.y * s, pos[o + 2] + n.z * 0.016 + d.z * s)] & bit)) continue;
        reach = smooth(s, -0.02, 0.15);
        break;
      }
      open += reach;
    }
    surf.setW(i, 0.1 + 0.9 * Math.min(1, open / count / 0.92));
  }
}
