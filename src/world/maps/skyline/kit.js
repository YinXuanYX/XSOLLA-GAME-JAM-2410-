import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three';

// What a face is made of. The number travels with every vertex and picks the branch in facade.js.
export const K = { CONCRETE: 0, WINDOW: 1, GLASS: 2, ROOF: 3, METAL: 4, NEON: 5, SIGN: 6, SCREEN: 7, LIT: 8, PORT: 9, DECK: 10, RAMP: 11 };
// Neon colours by slot. Slot 0 keeps the colour given. Pink and white belong to rings and gates, so no sign wears them.
export const TUBES = [[1, 1, 1], [0.03, 0.60, 0.20], [0.02, 0.56, 0.78], [1.0, 0.44, 0.07], [1.0, 0.66, 0.34]];
export const JADE = 1, CYAN = 2, AMBER = 3, WARM = 4;

const V = (x, y, z) => new Vector3(x, y, z);
const _a = new Vector3(), _quad = new Float64Array(12), ORDER = [0, 3, 6, 0, 6, 9];
const STORE = [['pos', Float32Array, 3], ['nor', Int8Array, 3], ['uv', Float32Array, 2], ['mat', Float32Array, 4], ['col', Uint8Array, 4]];

// Collects quads for one building. Without `full` only the masses you can touch are kept, which is
// all the race server needs. Outlines run counter-clockwise seen from above, starting front left.
export class Kit {
  constructor(full = true, detail = true) {
    Object.assign(this, { full, detail: full && detail, count: 0, room: 0, solid: [], lamps: [], nets: [], matrix: new Matrix4() });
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
    const e = this.matrix.elements, q = _quad;
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = p[i];
      q[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; q[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; q[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    if (solid) for (const i of ORDER) this.solid.push(q[i], q[i + 1], q[i + 2]);
    if (!this.full) return this;
    const { kind, seed, tint, slot } = this.m, at = this.count;
    if (at + 4 > this.room) this.#grow();
    let nx, ny, nz;
    if (!normals) {
      const ax = q[6] - q[0], ay = q[7] - q[1], az = q[8] - q[2], bx = q[9] - q[3], by = q[10] - q[4], bz = q[11] - q[5];
      nx = ay * bz - az * by; ny = az * bx - ax * bz; nz = ax * by - ay * bx;
    }
    const { pos, nor, uv: tex, mat, col } = this;
    for (let i = 0; i < 4; i++) {
      const v = at + i;
      if (normals) { const n = normals[i]; nx = e[0] * n[0] + e[4] * n[1] + e[8] * n[2]; ny = e[1] * n[0] + e[5] * n[1] + e[9] * n[2]; nz = e[2] * n[0] + e[6] * n[1] + e[10] * n[2]; }
      const l = 127 / (Math.hypot(nx, ny, nz) || 1);
      pos[v * 3] = q[i * 3]; pos[v * 3 + 1] = q[i * 3 + 1]; pos[v * 3 + 2] = q[i * 3 + 2];
      nor[v * 3] = Math.round(nx * l); nor[v * 3 + 1] = Math.round(ny * l); nor[v * 3 + 2] = Math.round(nz * l);
      tex[v * 2] = uv[i][0]; tex[v * 2 + 1] = uv[i][1];
      mat[v * 4] = kind; mat[v * 4 + 1] = seed; mat[v * 4 + 2] = w; mat[v * 4 + 3] = h;
      col[v * 4] = Math.min(1, tint[0]) * 255; col[v * 4 + 1] = Math.min(1, tint[1]) * 255; col[v * 4 + 2] = Math.min(1, tint[2]) * 255; col[v * 4 + 3] = Math.round((slot / 8) * 255);
    }
    this.count += 4;
    return this;
  }

  #grow() {
    this.room = Math.max(512, this.room * 2);
    for (const [key, Type, n] of STORE) { const next = new Type(this.room * n); if (this[key]) next.set(this[key]); this[key] = next; }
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

  // A sheet of building netting tied along its top edge: x from a to b on the plane z, hanging from y1 to y0.
  net(a, b, y0, y1, z, seed = 0) {
    if (!this.full) return this;
    const COLS = 7, ROWS = 6, at = (i, j) => {
      const u = i / COLS, v = j / ROWS, slack = Math.sin(u * Math.PI * 2 + seed * 9) * 0.5 + 0.5, hem = v === 0 ? 1.6 * (Math.sin(u * 7 + seed * 40) + Math.sin(u * 17 + seed * 11)) : 0;
      return [a + (b - a) * u, y0 + (y1 - y0) * v + hem - Math.sin(u * Math.PI * 3) ** 2 * 0.8 * (1 - v) - (v === 1 ? 0.35 * Math.sin(u * Math.PI * 4) ** 2 : 0), z + (0.5 + slack) * Math.sin(v * Math.PI) * 1.3 + (1 - v) * slack * 0.9];
    };
    for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) for (const [p, q] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) this.nets.push(..._a.set(...at(i + p, j + q)).applyMatrix4(this.matrix).toArray(), ((i + p) / COLS) * (b - a), ((j + q) / ROWS) * (y1 - y0), seed, (j + q) / ROWS);
    return this;
  }

  geometry() {
    const g = new BufferGeometry(), n = this.count, index = new (n > 65535 ? Uint32Array : Uint16Array)((n / 4) * 6);
    for (let v = 0, i = 0; v < n; v += 4) { index[i++] = v; index[i++] = v + 1; index[i++] = v + 2; index[i++] = v; index[i++] = v + 2; index[i++] = v + 3; }
    const take = (key, size, normalized = false) => new BufferAttribute(this[key].slice(0, n * size), size, normalized);
    g.setAttribute('position', take('pos', 3));
    g.setAttribute('normal', take('nor', 3, true));
    g.setAttribute('uv', take('uv', 2));
    g.setAttribute('aMat', take('mat', 4));
    g.setAttribute('aCol', take('col', 4, true));
    g.setIndex(new BufferAttribute(index, 1));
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
