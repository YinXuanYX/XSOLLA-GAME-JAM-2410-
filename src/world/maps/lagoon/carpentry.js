import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export { V };

// What a piece is made of. The number travels in uv.y as code * 64 + board, plus how far across the board a point is.
// uv.x is metres along the grain.
export const STUFF = { wood: 0, tar: 1, thatch: 2, cloth: 3, rope: 4, paint: 5, iron: 6, gilt: 7, bamboo: 8, glass: 9, glow: 10 };

// Builds things out of boards, poles, ropes and cloth. Pieces marked solid also go into the collision mesh.
export class Carpenter {
  constructor(random) {
    this.r = random;
    this.pos = []; this.nor = []; this.uv = []; this.idx = []; this.hull = [];
    this.frame = new THREE.Matrix4();
    this.board = 0;
  }

  // Runs `build` with everything it makes moved by a matrix.
  within(matrix, build) {
    const was = this.frame.clone();
    this.frame.multiply(matrix);
    build();
    this.frame.copy(was);
  }

  at(x, y, z, yaw = 0, pitch = 0, roll = 0, scale = 1) {
    return new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), V(scale, scale, scale));
  }

  tag(stuff, board = this.board = (this.board + 1 + Math.floor(this.r() * 5)) % 60) { return STUFF[stuff] * 64 + board; }

  quad(a, b, c, d, tag, solid, long = null) {
    const base = this.pos.length / 3, pts = [a, b, c, d].map((p) => _p[0].copy(p).applyMatrix4(this.frame).clone()), n = V().crossVectors(V().subVectors(pts[1], pts[0]), V().subVectors(pts[2], pts[0])).normalize();
    const l = long ?? a.distanceTo(b), off = this.r() * 7;
    pts.forEach((p, i) => { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(off + (i === 1 || i === 2 ? l : 0), tag + (i > 1 ? 0.97 : 0.03)); });
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    if (solid) for (const i of [0, 1, 2, 0, 2, 3]) this.hull.push(pts[i].x, pts[i].y, pts[i].z);
  }

  // A sawn board from a to b, `w` across and `h` thick. `up` is the thick way.
  beam(a, b, w, h, stuff = 'wood', { up = _up, solid = false, taper = 1, board, ends = true } = {}) {
    const t = V().subVectors(b, a), long = t.length();
    if (long < 0.01) return;
    t.divideScalar(long);
    const n = V().copy(up).addScaledVector(t, -up.dot(t));
    if (n.lengthSq() < 1e-4) n.set(1, 0, 0).addScaledVector(t, -t.x);
    n.normalize();
    const s = V().crossVectors(t, n), tag = this.tag(stuff, board), ring = (p, k) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => V().copy(p).addScaledVector(s, x * w * k / 2).addScaledVector(n, y * h * k / 2));
    const A = ring(a, 1), B = ring(b, taper);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[j], B[j], B[i], A[i], tag, solid, long); }
    if (ends) { this.quad(A[0], A[1], A[2], A[3], tag, solid, w); this.quad(B[3], B[2], B[1], B[0], tag, solid, w); }
  }

  // Round pole or rope through any number of points.
  pole(points, radius, stuff = 'wood', { sides = 6, solid = false, board } = {}) {
    const tag = this.tag(stuff, board), n = points.length, N = V(), B = V(), T = V(), base = this.pos.length / 3;
    let long = 0;
    const world = [];
    points.forEach((p, i) => {
      T.subVectors(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
      if (i === 0) N.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0); else long += p.distanceTo(points[i - 1]);
      N.addScaledVector(T, -N.dot(T)).normalize();
      B.crossVectors(T, N);
      const r = typeof radius === 'function' ? radius(i / (n - 1)) : radius;
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2, d = V().addScaledVector(N, Math.cos(a)).addScaledVector(B, Math.sin(a)), q = V().copy(p).addScaledVector(d, r).applyMatrix4(this.frame);
        d.transformDirection(this.frame);
        world.push(q);
        this.pos.push(q.x, q.y, q.z); this.nor.push(d.x, d.y, d.z); this.uv.push(long, tag + 0.03 + 0.94 * (k / sides));
      }
    });
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
      const a = i * (sides + 1) + k, b = a + 1, c = a + sides + 1, d = c + 1;
      this.idx.push(base + a, base + b, base + c, base + b, base + d, base + c);
      if (solid) for (const v of [a, b, c, b, d, c]) this.hull.push(world[v].x, world[v].y, world[v].z);
    }
  }

  // Rope that sags between two points.
  rope(a, b, sag = 0.1, radius = 0.05, segs = 8) {
    const l = a.distanceTo(b);
    this.pole(Array.from({ length: segs + 1 }, (_, i) => { const t = i / segs; return V().lerpVectors(a, b, t).addScaledVector(_up, -4 * sag * l * t * (1 - t)); }), radius, 'rope', { sides: 4 });
  }

  // Cloth over a grid of points, seen from both sides. `keep(u, v)` false tears a hole.
  sheet(rows, cols, point, { stuff = 'cloth', board, keep = null, solid = false } = {}) {
    const tag = this.tag(stuff, board), P = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) P.push(point(j / cols, i / rows).applyMatrix4(this.frame));
    const at = (i, j) => P[Math.max(0, Math.min(rows, i)) * (cols + 1) + Math.max(0, Math.min(cols, j))];
    for (const face of [1, -1]) {
      const base = this.pos.length / 3;
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
        const p = at(i, j), n = V().crossVectors(V().subVectors(at(i + 1, j), at(i - 1, j)), V().subVectors(at(i, j + 1), at(i, j - 1))).normalize().multiplyScalar(face);
        this.pos.push(p.x + n.x * 0.03, p.y + n.y * 0.03, p.z + n.z * 0.03); this.nor.push(n.x, n.y, n.z);
        this.uv.push((i / rows) * 10, tag + 0.02 + 0.96 * (j / cols));
      }
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        if (keep && !keep((j + 0.5) / cols, (i + 0.5) / rows)) continue;
        const a = base + i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
        this.idx.push(...(face > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
        if (solid && face > 0) for (const [k, l] of [[i, j], [i + 1, j], [i, j + 1], [i, j + 1], [i + 1, j], [i + 1, j + 1]]) { const p = at(k, l); this.hull.push(p.x, p.y, p.z); }
      }
    }
  }

  // Closed ring of points lofted along rows. For hulls, jars and barrels.
  lathe(profile, sides, stuff, { solid = false, board } = {}) {
    const tag = this.tag(stuff, board), base = this.pos.length / 3, rows = profile.length;
    const pts = [];
    profile.forEach(([r, y], i) => {
      const [r0, y0] = profile[Math.max(0, i - 1)], [r1, y1] = profile[Math.min(rows - 1, i + 1)], l = Math.hypot(r1 - r0, y1 - y0) || 1;
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2, p = V(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(this.frame), n = V(Math.cos(a) * (y1 - y0) / l, -(r1 - r0) / l, Math.sin(a) * (y1 - y0) / l).transformDirection(this.frame);
        pts.push(p);
        this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(y, tag + 0.03 + 0.94 * (k / sides));
      }
    });
    for (let i = 0; i < rows - 1; i++) for (let k = 0; k < sides; k++) {
      const a = i * (sides + 1) + k, b = a + 1, c = a + sides + 1, d = c + 1;
      this.idx.push(base + a, base + c, base + b, base + b, base + c, base + d);
      if (solid) for (const v of [a, c, b, b, c, d]) this.hull.push(pts[v].x, pts[v].y, pts[v].z);
    }
  }

  solidBox(x0, y0, z0, x1, y1, z1) {
    const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].map((p) => V(...p).applyMatrix4(this.frame));
    for (const [a, b, d, e] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]) for (const i of [a, b, d, a, d, e]) this.hull.push(c[i].x, c[i].y, c[i].z);
  }

  build() {
    const g = new THREE.BufferGeometry(), f = (list, n) => new THREE.Float32BufferAttribute(list, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2));
    g.setIndex(this.idx);
    const solid = new THREE.BufferGeometry();
    solid.setAttribute('position', f(this.hull, 3));
    solid.computeVertexNormals();
    return { meshes: [{ kind: 'timber', geometry: g }], geometry: solid, clearance: 9, coarse: 0.62, lod: 120 };
  }
}
const _up = V(0, 1, 0), _p = [V()];
