import { BufferAttribute, BufferGeometry, CylinderGeometry, Matrix4, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise3, rng } from '../../../core/noise.js';
import { DAM } from './route.js';

// An arch dam: a shell of concrete that leans into the lake, thin at the crest and thick at its foot. Built in world
// metres round the middle of its circle. The middle of it is a plug of loose blocks that goes when the flood comes.
const CREST = 104;
export const HUB = { x: DAM.x, z: DAM.z + 150 };
const WIDE = 1.06;                                            // half its angle, radians
const face = (y) => 150 - 17 * ((CREST - y) / CREST) ** 1.35, back = (y) => 157.5 + 3 * ((CREST - y) / CREST);
const onDam = (a, y, r = face(y), out = new Vector3()) => out.set(HUB.x + Math.sin(a) * r, y, HUB.z - Math.cos(a) * r);
// The ragged edge of the break.
const breach = (a, y) => Math.abs(a - 0.02) * 150 < 27 + 7 * noise3(y * 0.09, 3, 1) + 4 * noise3(y * 0.31, 5, 2) + (y - 60) * 0.13 && y > 34 + 6 * noise3(a * 14, 1, 7) + 4 * noise3(a * 41, 2, 8);

// Triangles with a `color` that carries: open sky, sun, thrown light, and what the piece is made of.
class Builder {
  constructor() { this.pos = []; this.col = []; }
  quad(a, b, c, d, shade = 1, stuff = 0) { for (const p of [a, b, c, a, c, d]) { this.pos.push(p.x, p.y, p.z); this.col.push(shade * 255, 255, 40, stuff); } }
  // A box between two points, `w` wide and `h` high.
  beam(a, b, w, h = w, shade = 1, stuff = 0) {
    const f = _f.subVectors(b, a).normalize(), s = _s.crossVectors(f, Math.abs(f.y) > 0.9 ? X : UP).normalize().multiplyScalar(w / 2), u = _u.crossVectors(s, f).normalize().multiplyScalar(h / 2);
    const at = (p, i, j) => p.clone().addScaledVector(s, i).addScaledVector(u, j), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], A = c.map(([i, j]) => at(a, i, j)), B = c.map(([i, j]) => at(b, i, j));
    for (let k = 0; k < 4; k++) this.quad(A[k], B[k], B[(k + 1) % 4], A[(k + 1) % 4], shade, stuff);
    this.quad(A[0], A[1], A[2], A[3], shade, stuff); this.quad(B[3], B[2], B[1], B[0], shade, stuff);
  }
  add(g, matrix, shade = 1, stuff = 0) { const q = (g.index ? g.toNonIndexed() : g).applyMatrix4(matrix ?? _m.identity()).attributes.position; for (let i = 0; i < q.count; i++) { this.pos.push(q.getX(i), q.getY(i), q.getZ(i)); this.col.push(shade * 255, 255, 40, stuff); } }
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(Float32Array.from(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(Uint8Array.from(this.col), 4, true));
    g.computeVertexNormals();
    return g;
  }
}
const X = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0), _f = new Vector3(), _s = new Vector3(), _u = new Vector3(), _m = new Matrix4();
const V = (x, y, z) => new Vector3(x, y, z);
// 0 weathered concrete, 60 painted steel, 120 dark opening, 180 lamp glass.
const STEEL = 60, DARK = 120, LAMP = 180;

const AN = 108, YN = 40, at = (i) => -WIDE + (i / AN) * WIDE * 2, up = (j) => -6 + (j / YN) * (CREST + 6);
const loose = (i, j) => breach(at(i + 0.5), up(j + 0.5));
function shell(whole) {
  const b = new Builder(), gone = (i, j) => !whole && loose(i, j);
  for (let i = 0; i < AN; i++) for (let j = 0; j < YN; j++) {
    if (gone(i, j)) continue;
    const a0 = at(i), a1 = at(i + 1), y0 = up(j), y1 = up(j + 1), low = 0.72 + 0.28 * Math.min(1, y0 / 40);
    b.quad(onDam(a0, y0), onDam(a1, y0), onDam(a1, y1), onDam(a0, y1), low);
    if (y1 > 88) b.quad(onDam(a1, y0, back(y0)), onDam(a0, y0, back(y0)), onDam(a0, y1, back(y1)), onDam(a1, y1, back(y1)));
    if (j === YN - 1) b.quad(onDam(a0, y1), onDam(a1, y1), onDam(a1, y1, back(y1)), onDam(a0, y1, back(y1)));
    // Broken ends, rough and pale.
    if (gone(i, j + 1) && j + 1 < YN) b.quad(onDam(a0, y1), onDam(a1, y1), onDam(a1, y1 + 1.5 * Math.sin(i * 7), back(y1)), onDam(a0, y1 + 1.5 * Math.sin(i * 7 - 7), back(y1)), 0.6, 30);
    if (i + 1 < AN && gone(i + 1, j)) b.quad(onDam(a1, y0), onDam(a1 + 0.006 * Math.sin(j * 5), y0, back(y0)), onDam(a1 + 0.006 * Math.sin(j * 5 + 5), y1, back(y1)), onDam(a1, y1), 0.55, 30);
    if (i && gone(i - 1, j)) b.quad(onDam(a0, y1), onDam(a0 - 0.006 * Math.sin(j * 4 + 4), y1, back(y1)), onDam(a0 - 0.006 * Math.sin(j * 4), y0, back(y0)), onDam(a0, y0), 0.55, 30);
  }
  return b;
}
const lost = (a) => breach(a, CREST - 1);

// Everything that stands on the crest and the face, left out where the break will be when `whole` is false.
function dress(b, whole) {
  const parapet = (r, h) => { for (let i = 0; i < AN; i++) if (whole || !loose(i, YN - 1)) b.beam(onDam(at(i), CREST + h / 2, r), onDam(at(i + 1), CREST + h / 2, r), 0.6, h); };
  parapet(149.6, 1.5); parapet(158, 1.7);
  // Ribs up the face, and a walkway with railings along it at three heights.
  for (const y of [72, 44]) for (let i = 7; i < AN - 7; i++) {
    if (!whole && loose(i, Math.floor(((y + 6) / (CREST + 6)) * YN))) continue;
    const r = face(y) - 0.9, a = at(i), next = at(i + 1);
    b.beam(onDam(a, y, r), onDam(next, y, r), 2.0, 0.35, 0.9, STEEL);
    b.beam(onDam(a, y + 1.3, r - 0.9), onDam(next, y + 1.3, r - 0.9), 0.12, 0.12, 1, STEEL);
    b.beam(onDam(a, y, r - 0.9), onDam(a, y + 1.3, r - 0.9), 0.12, 0.12, 1, STEEL);
  }
  // Lamps along the road.
  for (let a = -0.95; a <= 0.95; a += 0.095) {
    if (!whole && lost(a)) continue;
    const p = onDam(a, CREST, 157.4), q = onDam(a, CREST + 8.5, 157.4), arm = onDam(a, CREST + 9, 154.6);
    b.beam(p, q, 0.28, 0.28, 1, STEEL); b.beam(q, arm, 0.22, 0.22, 1, STEEL); b.beam(arm, arm.clone().setY(arm.y - 0.4), 0.9, 0.5, 1, LAMP);
  }
  // Gatehouses at both ends of the break, and intake towers in the lake behind.
  for (const [a, w] of [[-0.34, 11], [0.38, 11], [-0.72, 8], [0.74, 8]]) {
    const mid = onDam(a, CREST, 153.5), out = V(Math.sin(a), 0, -Math.cos(a)), along = V(Math.cos(a), 0, Math.sin(a)), box = (r, s, y0, y1, d, l, shade, stuff) => { const c = mid.clone().addScaledVector(out, r).addScaledVector(along, s); b.beam(c.clone().setY(y0).addScaledVector(out, -d / 2).setY((y0 + y1) / 2), c.clone().addScaledVector(out, d / 2).setY((y0 + y1) / 2), l, y1 - y0, shade, stuff); };
    box(1, 0, CREST, CREST + 13, 9, w, 1, 0); box(1, 0, CREST + 13, CREST + 14.2, 11, w + 2, 1, 0); box(-3.7, 0, CREST + 7, CREST + 10.5, 0.5, w - 3, 1, DARK); box(-3.7, 0, CREST, CREST + 3.4, 0.5, 3.2, 0.9, DARK);
    for (let k = -1; k <= 1; k += 2) box(-3.8, k * (w / 2 - 0.6), CREST, CREST + 13, 0.8, 1.1, 1, 0);
  }
  // The crane that lifts the gates.
  {
    const a = 0.56, along = V(Math.cos(a), 0, Math.sin(a)), foot = [onDam(a, CREST, 151), onDam(a, CREST, 157)];
    for (const f of foot) for (const k of [-5, 5]) b.beam(f.clone().addScaledVector(along, k), f.clone().addScaledVector(along, k * 0.6).setY(CREST + 17), 0.8, 0.8, 1, STEEL);
    for (const k of [-3, 3]) b.beam(foot[0].clone().addScaledVector(along, k).setY(CREST + 17), onDam(a, CREST + 17, 166).addScaledVector(along, k), 1, 1.3, 1, STEEL);
    b.beam(onDam(a, CREST + 18.5, 152), onDam(a, CREST + 18.5, 158), 6, 3.2, 1, STEEL);
  }
}

// Where the arch leans on the canyon: a block at each end, wider toward its foot, let deep into the rock.
function shoulders(b) {
  for (const side of [-1, 1]) {
    const a = side * WIDE, along = V(Math.cos(a) * side, 0, Math.sin(a) * side), end = onDam(a, 0, 153);
    for (const [y0, y1, thick, far] of [[-6, 30, 36, 44], [30, 58, 30, 40], [58, 84, 24, 36], [84, CREST + 1.6, 18, 34]]) b.beam(end.clone().addScaledVector(along, -5).setY((y0 + y1) / 2), end.clone().addScaledVector(along, far).setY((y0 + y1) / 2), thick, y1 - y0, 0.72 + 0.28 * Math.min(1, y1 / 60), 0);
  }
}

// The power house at the foot, on the east bank, with its line of transformers and pylons up the wall.
function works(b) {
  const box = (x, y, z, w, h, d, shade = 1, stuff = 0) => b.beam(V(x, y + h / 2, z - d / 2), V(x, y + h / 2, z + d / 2), w, h, shade, stuff);
  for (const side of [-1, 1]) {
    const x = DAM.x + side * 92, z = DAM.z + 92;
    box(x, -4, z, 21, 26, 62); box(x, 22, z, 23, 1.6, 64); box(x - side * 10.6, 2, z, 0.5, 1.2, 60, 0.8, DARK);
    for (let k = -4; k <= 4; k++) { box(x - side * 10.7, 6, z + k * 6.6, 0.6, 12, 3.4, 0.9, DARK); box(x - side * 11, 0, z + k * 6.6 + 3.3, 1.3, 22, 1.0); }
    for (let k = -2; k <= 2; k++) { box(x, 23.6, z + k * 11, 7, 3.4, 5, 1, STEEL); for (const q of [-2, 0, 2]) b.add(new CylinderGeometry(0.28, 0.4, 3, 7), _m.makeTranslation(x + q, 28.4, z + k * 11), 1, STEEL); }
  }
  // Outlet pipes: a round mouth in a block at the foot of the face.
  for (const a of OUTLETS) { const p = onDam(a, 5, face(5) - 2.5), out = V(-Math.sin(a), 0, Math.cos(a)); b.beam(p.clone().addScaledVector(out, -7), p.clone().addScaledVector(out, 3), 11, 11, 0.85, 0); b.beam(p.clone().addScaledVector(out, 2.9), p.clone().addScaledVector(out, 3.3), 6, 6, 0.6, DARK); }
}
const OUTLETS = [-0.41, 0.0, 0.41];

export function damPrefab() {
  const full = shell(true), broken = shell(false);
  dress(full, true); works(full); shoulders(full);
  dress(broken, false); works(broken); shoulders(broken);
  const light = shell(false); works(light); shoulders(light);
  return { meshes: [{ kind: 'concrete', geometry: broken.build() }], geometry: full.build(), lod: 420, far: [light.build()], clearance: 0 };
}

// The part that breaks: blocks of the shell, each knowing its own middle and how it will fly.
export function plug() {
  const r = rng(77), parts = [], blocks = new Map(), chance = (i, j, k) => { const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return n - Math.floor(n); };
  // It comes apart in lumps of 17, 9 and 3 metres.
  const blockOf = (i, j) => {
    const row = Math.floor(j / 6), big = Math.floor((i + (row % 2) * 3) / 6);
    if (chance(big, row, 1) < 0.30) return `a${big},${row}`;
    const low = Math.floor(j / 3), mid = Math.floor((i + (low % 2)) / 3);
    return chance(mid, low, 2) < 0.68 ? `b${mid},${low}` : `c${i},${j}`;
  };
  for (let i = 0; i < AN; i++) for (let j = 0; j < YN; j++) if (loose(i, j)) { const key = blockOf(i, j); if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push([i, j]); }
  for (const [key, cells] of blocks) {
    const b = new Builder(), has = (i, j) => cells.some(([p, q]) => p === i && q === j), [i, j] = key.slice(1).split(',').map(Number), size = key[0] === 'a' ? 0.8 : key[0] === 'b' ? 1 : 1.35;
    const mid = cells.reduce((t, [p]) => t + at(p + 0.5), 0) / cells.length, middle = cells.reduce((t, [, q]) => t + up(q + 0.5), 0) / cells.length;
    for (const [p, q] of cells) {
      const corner = [[p, q], [p + 1, q], [p + 1, q + 1], [p, q + 1]], F = corner.map(([m, y]) => onDam(at(m), up(y))), B = corner.map(([m, y]) => onDam(at(m), up(y), back(up(y)))), low = 0.72 + 0.28 * Math.min(1, up(q) / 40);
      b.quad(...F, low); b.quad(B[1], B[0], B[3], B[2], 0.7, 30);
      for (const [k, di, dj] of [[0, 0, -1], [1, 1, 0], [2, 0, 1], [3, -1, 0]]) if (!has(p + di, q + dj)) b.quad(F[(k + 1) % 4], F[k], B[k], B[(k + 1) % 4], 0.6, 30);
      if (q === YN - 1) for (const [rr, h] of [[149.6, 1.5], [158, 1.7]]) b.beam(onDam(at(p), CREST + h / 2, rr), onDam(at(p + 1), CREST + h / 2, rr), 0.6, h);
      for (const y of [72, 44]) if (up(q) <= y && up(q + 1) > y) { const near = face(y) - 0.9; b.beam(onDam(at(p), y, near), onDam(at(p + 1), y, near), 2, 0.35, 0.9, STEEL); b.beam(onDam(at(p), y + 1.3, near - 0.9), onDam(at(p + 1), y + 1.3, near - 0.9), 0.12, 0.12, 1, STEEL); }
    }
    const g = b.build(), n = g.attributes.position.count, c = onDam(mid, middle, 153), heart = new Float32Array(n * 4), fly = new Float32Array(n * 4);
    // The middle goes first and hardest, thrown downstream by the water behind it.
    const late = Math.min(1.5, (Math.abs(mid - 0.02) * 4 + (middle > 78 ? 0.15 : (78 - middle) * 0.012)) * (0.8 + 0.5 * r())), speed = (34 - late * 12 + 12 * r()) * size;
    const go = V(-Math.sin(mid) * speed * 0.4 + (r() - 0.5) * 14, 4 + 13 * r(), Math.cos(mid) * speed);
    for (let k = 0; k < n; k++) { heart.set([c.x, c.y, c.z, late], k * 4); fly.set([go.x, go.y, go.z, (((i * 7 + j * 13) % 10) / 10 - 0.45) * 2.8 * size * size], k * 4); }
    g.setAttribute('aHeart', new BufferAttribute(heart, 4)); g.setAttribute('aFly', new BufferAttribute(fly, 4));
    parts.push(g);
  }
  return mergeGeometries(parts);
}
