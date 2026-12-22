import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three';

// What a face is made of. The number travels with every vertex and picks the branch in facade.js.
export const K = { CONCRETE: 0, WINDOW: 1, GLASS: 2, ROOF: 3, METAL: 4, NEON: 5, SIGN: 6, SCREEN: 7, LIT: 8, PORT: 9, DECK: 10, RAMP: 11 };
// Neon colours by slot. Slot 0 keeps the colour given.
export const MAGENTA = 1, CYAN = 2, AMBER = 3, WARM = 4;

const V = (x, y, z) => new Vector3(x, y, z);
const _a = new Vector3(), _b = new Vector3(), _n = new Vector3();

// Collects quads for one building. Without `full` only the masses you can touch are kept, which is
// all the race server needs. Outlines run counter-clockwise seen from above, starting front left.
export class Kit {
  constructor(full = true, detail = true) {
    Object.assign(this, { full, detail: full && detail, pos: [], nor: [], uv: [], mat: [], col: [], idx: [], solid: [], lamps: [], matrix: new Matrix4() });
    this.use(K.CONCRETE);
  }

  // w and h are the window cell for facades, the size for screens, and w the brightness for neon and signs.
  use(kind, { seed = 0, w = 3, h = 3.4, tint = [0.5, 0.5, 0.52], slot = 0 } = {}) {
    this.m = { kind, seed, w, h, tint, slot };
    return this;
  }

  at(x, y, z, yaw, build) {
    const keep = this.matrix;
    this.matrix = keep.clone().multiply(new Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    build(this);
    this.matrix = keep;
    return this;
  }

  // Corners bottom left, bottom right, top right, top left, as seen from outside.
  quad(p, uv, { solid = false, normals = null, w = this.m.w, h = this.m.h } = {}) {
    if (!solid && !this.full) return this;
    const at = p.map((q) => _a.set(q[0], q[1], q[2]).applyMatrix4(this.matrix).toArray());
    if (solid) for (const i of [0, 1, 2, 0, 2, 3]) this.solid.push(...at[i]);
    if (!this.full) return this;
    const { kind, seed, tint, slot } = this.m, base = this.pos.length / 3;
    let n;
    if (!normals) {
      _n.subVectors(_a.fromArray(at[2]), _b.fromArray(at[0]));
      n = _n.cross(_a.fromArray(at[3]).sub(_b.fromArray(at[1]))).normalize().toArray();
    }
    for (let i = 0; i < 4; i++) {
      this.pos.push(...at[i]);
      this.nor.push(...(normals ? _n.fromArray(normals[i]).transformDirection(this.matrix).toArray() : n));
      this.uv.push(...uv[i]);
      this.mat.push(kind, seed, w, h);
      this.col.push(...tint, slot / 8);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    return this;
  }

  wall(ax, az, bx, bz, y0, y1, o = {}) {
    const len = Math.hypot(bx - ax, bz - az), cells = Math.max(1, Math.round(len / this.m.w));
    const { cx = ax, cz = az, dx = bx, dz = bz } = o;
    return this.quad([[ax, y0, az], [bx, y0, bz], [dx, y1, dz], [cx, y1, cz]], [[0, y0], [len, y0], [len, y1], [0, y1]],
      { solid: o.solid, normals: o.normals, w: this.m.kind === K.WINDOW || this.m.kind === K.GLASS || this.m.kind === K.PORT ? len / cells : this.m.w });
  }

  // An outline pulled up from y0 to y1. `to` is the outline at the top when it tapers.
  prism(pts, y0, y1, { to = pts, solid = true, smooth = false, skip = null } = {}) {
    const n = pts.length;
    const normal = (i) => {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l, 0, (b[0] - a[0]) / l];
    };
    for (let i = 0; i < n; i++) {
      if (skip?.(i)) continue;
      const j = (i + 1) % n, a = pts[i], b = pts[j], c = to[i], d = to[j];
      const normals = smooth ? [normal(i), normal(j), normal(j), normal(i)] : null;
      this.wall(a[0], a[1], b[0], b[1], y0, y1, { cx: c[0], cz: c[1], dx: d[0], dz: d[1], solid, normals });
    }
    return this;
  }

  // Flat lid over an outline, looking up or down.
  cap(pts, y, { up = true, solid = true } = {}) {
    for (let i = 1; i < pts.length - 1; i += 2) {
      const q = [pts[0], pts[i], pts[i + 1], pts[Math.min(i + 2, pts.length - 1)]].map(([x, z]) => [x, y, z]);
      this.quad(up ? q : [...q].reverse(), (up ? q : [...q].reverse()).map((p) => [p[0], p[2]]), { solid, normals: q.map(() => [0, up ? 1 : -1, 0]) });
    }
    return this;
  }

  // Box standing on y.
  box(x, y, z, w, h, d, { solid = false, top = true, bottom = false } = {}) {
    const pts = rect(w, d).map(([a, b]) => [a + x, b + z]);
    this.prism(pts, y, y + h, { solid });
    if (top) this.cap(pts, y + h, { solid });
    if (bottom) this.cap(pts, y, { up: false, solid });
    return this;
  }

  // Square bar between two points.
  bar(p, q, r = 0.3, { solid = false } = {}) {
    if (!solid && !this.full) return this;
    const a = V(...p), b = V(...q), t = b.clone().sub(a), len = t.length();
    t.normalize();
    const s = V(0, 1, 0).cross(t);
    if (s.lengthSq() < 1e-4) s.set(1, 0, 0);
    s.normalize().multiplyScalar(r);
    const u = t.clone().cross(s);
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => s.clone().multiplyScalar(i).addScaledVector(u, j));
    for (let i = 0; i < 4; i++) {
      const d = c[i], e = c[(i + 1) % 4];
      const quad = [a.clone().add(d), a.clone().add(e), b.clone().add(e), b.clone().add(d)].map((v) => v.toArray());
      this.quad(quad, [[0, 0], [r * 2, 0], [r * 2, len], [0, len]], { solid });
    }
    return this;
  }

  tube(points, r, n = 6) {
    if (!this.full) return this;
    for (let i = 0; i < points.length - 1; i++) {
      const a = V(...points[i]), b = V(...points[i + 1]), t = b.clone().sub(a).normalize();
      const s = Math.abs(t.y) > 0.95 ? V(1, 0, 0) : V(0, 1, 0).cross(t).normalize(), u = t.clone().cross(s);
      const len = a.distanceTo(b), ring = Array.from({ length: n }, (_, k) => s.clone().multiplyScalar(Math.cos((k / n) * Math.PI * 2)).addScaledVector(u, Math.sin((k / n) * Math.PI * 2)));
      for (let k = 0; k < n; k++) {
        const d = ring[k], e = ring[(k + 1) % n];
        const p = [[a, d], [a, e], [b, e], [b, d]].map(([o, v]) => o.clone().addScaledVector(v, r).toArray());
        this.quad(p, [[0, 0], [1, 0], [1, len], [0, len]], { normals: [d, e, e, d].map((v) => v.toArray()) });
      }
    }
    return this;
  }

  // A flat panel facing +z of the current frame, for signs and screens. uv runs over cols and rows.
  panel(x, y, z, w, h, cols = w, rows = h, back = true) {
    const p = [[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]];
    this.quad(p, [[0, 0], [cols, 0], [cols, rows], [0, rows]]);
    if (back) this.quad([p[1], p[0], p[3], p[2]], [[0, 0], [cols, 0], [cols, rows], [0, rows]]);
    return this;
  }

  // Soft glow around a light. blink is seconds per flash, 0 for steady.
  lamp(x, y, z, size, slot = WARM, power = 1, blink = 0) {
    if (this.full) this.lamps.push([..._a.set(x, y, z).applyMatrix4(this.matrix).toArray(), size, slot, power, blink]);
    return this;
  }

  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new BufferAttribute(Int8Array.from(this.nor, (v) => Math.round(v * 127)), 3, true));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aMat', new Float32BufferAttribute(this.mat, 4));
    g.setAttribute('aCol', new BufferAttribute(Uint8Array.from(this.col, (v) => Math.round(Math.min(1, v) * 255)), 4, true));
    g.setIndex(this.pos.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(this.idx), 1) : new BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return g;
  }

  collision() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.solid, 3));
    g.setIndex(Array.from({ length: this.solid.length / 3 }, (_, i) => i));
    g.computeBoundingSphere();
    return g;
  }
}

export const rect = (w, d) => [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
export const chamfer = (w, d, c) => {
  const x = w / 2, z = d / 2;
  return [[-x + c, z], [x - c, z], [x, z - c], [x, -z + c], [x - c, -z], [-x + c, -z], [-x, -z + c], [-x, z - c]];
};
export const ngon = (r, n, turn = 0.5) => Array.from({ length: n }, (_, i) => {
  const a = (-(i + turn) / n) * Math.PI * 2;
  return [Math.cos(a) * r, Math.sin(a) * r];
});
export const shift = (pts, x, z) => pts.map(([a, b]) => [a + x, b + z]);
export const scale = (pts, k, l = k) => pts.map(([a, b]) => [a * k, b * l]);
