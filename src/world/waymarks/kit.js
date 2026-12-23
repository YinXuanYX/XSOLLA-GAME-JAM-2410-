import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { crease, join, loft } from '../shapes.js';
import { SHAPES, inset, inside, outline, plate } from '../signs.js';

// Every map shows the same bold arrow in its own materials. Local space faces +Z and points +X, in metres.
export const ARROW = outline(SHAPES.straight).points;
export const RADIUS = 13.6;
// Chevrons lie where x + SLOPE * |y| is one of these. They run parallel to the edges of the head.
export const SLOPE = 11.3 / 9.6, CHEVRONS = [-8.9, -4.5, -0.1, 4.3, 8.7];
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;

export const move = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => g.applyMatrix4(new THREE.Matrix4().compose(
  V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? V(...s) : V(s, s, s)));

// Joins parts, sharpens edges steeper than `angle` and writes the place on the arrow into uv.
export function piece(parts, angle = 0.6) {
  const g = crease(join(parts), angle), p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i); uv[i * 2 + 1] = p.getY(i); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// The plain copy for Low and for the pointer over the player: one mesh, with what each corner is made of packed
// into uv.x together with its place on the arrow.
export const MADE = { stone: 0, blue: 1, gold: 2, rock: 3, crystal: 4, cabinet: 5, tube: 6, iron: 7, lava: 8, paint: 9, wood: 10, rope: 11, steel: 12, earth: 13, cyan: 14, cream: 15, ion: 16, alloy: 17, teal: 18, choco: 19, sugar: 20, icing: 21, berry: 22, lemon: 23, mint: 24, wafer: 25 };
export function plain(layers) {
  return mergeGeometries(Object.entries(layers).flatMap(([made, parts]) => parts.map((part) => {
    const g = part.index ? part.toNonIndexed() : part.clone(), p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
    g.computeVertexNormals();
    for (let i = 0; i < p.count; i++) { uv[i * 2] = MADE[made] * 64 + THREE.MathUtils.clamp(p.getX(i), -31, 31) + 32; uv[i * 2 + 1] = p.getY(i); }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  })));
}

export const face = (points, z) => new THREE.ShapeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(...p)))).translate(0, 0, z);
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// An arrow cut like a gem: a ridge down the middle, one side of it in the light and one in shade.
export function facets(points, z, shaft, head) {
  const [, bl, jb, wb, tip, wt, jt, tl] = points.map(([x, y]) => [x, y, z]);
  const a = [tl[0] + shaft * 1.5, 0, z + shaft], r = [jt[0], 0, z + shaft], b = [jt[0] + (tip[0] - jt[0]) * 0.30, 0, z + head];
  const pos = [];
  const tri = (...p) => pos.push(...p.flat());
  tri(tl, bl, a);
  tri(bl, jb, r); tri(bl, r, a); tri(tl, a, r); tri(tl, r, jt);
  tri(jb, wb, b); tri(jb, b, r); tri(jt, b, wt); tri(jt, r, b);
  tri(wb, tip, b); tri(wt, b, tip);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// The band of one chevron, as long as `room` lets it be.
export function chevron(c, wide, room) {
  let h = 0;
  while (h < 9 && [-0.5, 0.5].every((k) => inside(room, [c + k * wide - SLOPE * (h + 0.1), h + 0.1]))) h += 0.1;
  const f = c + wide / 2, b = c - wide / 2;
  return [[f, 0], [f - SLOPE * h, h], [b - SLOPE * h, h], [b, 0], [b - SLOPE * h, -h], [f - SLOPE * h, -h]];
}
export const chevrons = (wide, room) => CHEVRONS.map((c) => chevron(c, wide, room));

// Round tube through flat points, with soft corners. A closed one comes back to its start.
export function tube(points, z, radius, { closed = false, sides = 8, round = 0.7 } = {}) {
  const n = points.length, path = new THREE.CurvePath(), at = ([x, y]) => V(x, y, z), step = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = Math.min(round, l * 0.45) / l; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
  let last = closed ? at(step(points[0], points[1])) : at(points[0]);
  for (let i = 1; i < (closed ? n + 1 : n); i++) {
    const p = points[i % n];
    if (!closed && i === n - 1) { path.add(new THREE.LineCurve3(last, at(p))); break; }
    const a = at(step(p, points[i - 1])), b = at(step(p, points[(i + 1) % n]));
    path.add(new THREE.LineCurve3(last, a));
    path.add(new THREE.QuadraticBezierCurve3(a, at(p), b));
    last = b;
  }
  const line = path.curves.flatMap((c, i) => c.getPoints(c.isLineCurve3 ? 1 : 4).slice(i ? 1 : 0)), rows = [];
  line.forEach((p, i) => {
    const prev = line[i ? i - 1 : closed ? line.length - 2 : 0], next = line[i < line.length - 1 ? i + 1 : closed ? 1 : i], t = V().subVectors(next, prev).normalize();
    rows.push(Array.from({ length: sides }, (_, k) => { const a = (k / sides) * TAU, c = Math.cos(a) * radius; return [p.x - t.y * c, p.y + t.x * c, p.z + Math.sin(a) * radius]; }));
  });
  return loft(rows.reverse(), closed ? {} : { capStart: line.at(-1).toArray(), capEnd: line[0].toArray() });
}

export const hull = (extra = []) => join([plate(ARROW, null, 2.4, -1.5), ...extra.map((g) => (g.index ? g.toNonIndexed() : g.clone()))]);
export { inset, plate };
