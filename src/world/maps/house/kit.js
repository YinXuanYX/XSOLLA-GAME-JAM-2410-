import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';

// What a face is made of. The number travels with every corner and picks the branch in material.js.
export const M = { PAINT: 0, BOARDS: 1, WOOD: 2, CLOTH: 3, RUG: 4, PAPER: 5, GLOSS: 6, METAL: 7, TILE: 8, STONE: 9, GLOW: 10, LEAF: 11, ART: 12, PANEL: 13, BRICK: 14, LACQUER: 15 };
export const TAU = Math.PI * 2;
export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), turn = (axis, a) => new Quaternion().setFromAxisAngle(axis, a);
export const pose = (x, y, z, yaw = 0, pitch = 0, roll = 0, scale = 1) => new Matrix4().compose(V(x, y, z), turn(Y, yaw).multiply(turn(X, pitch)).multiply(turn(Z, roll)), Array.isArray(scale) ? V(...scale) : V(scale, scale, scale));

// Corners sharper than this stay sharp, in radians.
const CREASE = 0.62;
const STORE = [['pos', Float32Array, 3], ['nor', Int16Array, 4], ['uv', Float32Array, 2], ['mat', Uint8Array, 4], ['col', Uint8Array, 4], ['spot', Float32Array, 2], ['chart', Uint32Array, 1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Builds a room out of patches. Every patch owns a rectangle of the light picture, `density` metres to a texel, which
// tools/house-light.mjs fills in. With `full` off only what can be touched is kept, which is all the race server needs.
export class Joiner {
  constructor(full = true) {
    Object.assign(this, { full, count: 0, room: 0, main: [], small: [], solid: [], blind: [], charts: [], lamps: [], matrix: new Matrix4(), hard: false, fine: false });
    this.use(M.PAINT);
  }

  // `size` is the pattern's own number: how wide a plank or a tile is, which rug, how much a lamp glows.
  use(kind, { tint = [0.7, 0.7, 0.7], seed = 0, gloss = 0, size = 0, density = 3 } = {}) {
    this.m = { kind, tint, seed, gloss, size, density };
    return this;
  }

  within(matrix, build) { const keep = this.matrix; this.matrix = keep.clone().multiply(matrix); build(this); this.matrix = keep; return this; }
  at(x, y, z, yaw, build) { return this.within(pose(x, y, z, yaw), build); }
  #with(key, value, build) { const was = this[key]; this[key] = value; build(this); this[key] = was; return this; }
  // Everything in here can be touched and hooked.
  firm(build) { return this.#with('hard', true, build); }
  loose(build) { return this.#with('hard', false, build); }
  // Left out on Low.
  trim(build) { return this.full ? this.#with('fine', true, build) : this; }
  // Touched but not seen: glass, and the plain shape of something too fine to collide with.
  ghost(build) { return this.#with('hard', true, (k) => k.#with('full', false, build)); }

  #grow(n) {
    if (this.count + n <= this.room) return;
    this.room = Math.max(4096, this.room * 2, this.count + n);
    for (const [key, Type, size] of STORE) { const next = new Type(this.room * size); if (this[key]) next.set(this[key]); this[key] = next; }
  }

  #chart(wide, high) {
    const { density } = this.m, cells = (l) => Math.max(2, Math.min(700, Math.ceil(l / density) + 1));
    this.charts.push([cells(wide), cells(high)]);
    return this.charts.length - 1;
  }

  // One corner. `u` and `v` run over its chart from 0 to 1.
  #corner(p, n, s, t, chart, u, v) {
    const e = this.matrix.elements, i = this.count++, { pos, nor, uv, mat, col, spot } = this, { kind, seed, gloss, size, tint } = this.m, [x, y, z] = p;
    pos[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    const nx = e[0] * n[0] + e[4] * n[1] + e[8] * n[2], ny = e[1] * n[0] + e[5] * n[1] + e[9] * n[2], nz = e[2] * n[0] + e[6] * n[1] + e[10] * n[2], l = 32767 / (Math.hypot(nx, ny, nz) || 1);
    nor[i * 4] = nx * l; nor[i * 4 + 1] = ny * l; nor[i * 4 + 2] = nz * l;
    uv[i * 2] = s; uv[i * 2 + 1] = t; spot[i * 2] = u; spot[i * 2 + 1] = v; this.chart[i] = chart;
    mat[i * 4] = kind; mat[i * 4 + 1] = (seed % 1) * 255; mat[i * 4 + 2] = gloss * 255; mat[i * 4 + 3] = size;
    for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.sqrt(Math.min(1, Math.max(0, tint[k]))) * 255;
    col[i * 4 + 3] = 255;
    return i;
  }

  #touch(...points) { const v = _p, { solid } = this; for (const p of points) { v.set(p[0], p[1], p[2]).applyMatrix4(this.matrix); solid.push(v.x, v.y, v.z); } }
  #tri(a, b, c) { (this.fine ? this.small : this.main).push(a, b, c); }

  // A grid of points, `rows` lists from the bottom up, each running right as seen from outside.
  patch(rows, { round = null, uv = null, wrap = false, twoSided = false } = {}) {
    const h = rows.length - 1, w = rows[0].length - 1;
    if (this.hard) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i + 1], d = rows[j + 1][i]; this.#touch(a, b, c, a, c, d); }
    if (!this.full) return this;
    const along = [0], up = [0], mid = rows[h >> 1];
    for (let i = 1; i <= w; i++) along.push(along[i - 1] + Math.max(far(mid[i], mid[i - 1]), far(rows[0][i], rows[0][i - 1]), far(rows[h][i], rows[h][i - 1])));
    for (let j = 1; j <= h; j++) up.push(up[j - 1] + Math.max(far(rows[j][0], rows[j - 1][0]), far(rows[j][w], rows[j - 1][w])));
    const wide = along[w] || 1, high = up[h] || 1, chart = this.#chart(wide, high);
    this.#grow((w + 1) * (h + 1) * (twoSided ? 2 : 1));
    for (const side of twoSided ? [1, -1] : [1]) {
      const base = this.count;
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
        let n = round?.(i, j);
        if (!n) {
          const l = i ? i - 1 : wrap ? w - 1 : 0, r = i < w ? i + 1 : wrap ? 1 : w;
          n = cross(sub(rows[j][r], rows[j][l]), sub(rows[Math.min(h, j + 1)][i], rows[Math.max(0, j - 1)][i]));
          // Where a row shrinks to a point its neighbours know which way is out.
          if (Math.hypot(...n) < 1e-9) { const k = j ? j - 1 : 1; n = cross(sub(rows[k][r], rows[k][l]), sub(rows[Math.min(h, k + 1)][i], rows[Math.max(0, k - 1)][i])); }
          n = unit(n);
        }
        const [s, t] = uv ? uv(i, j) : [along[i], up[j]];
        this.#corner(rows[j][i], side < 0 ? n.map((c) => -c) : n, s, t, chart, along[i] / wide, up[j] / high);
      }
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const a = base + j * (w + 1) + i, b = a + 1, c = b + w + 1, d = a + w + 1;
        if (side > 0) { this.#tri(a, b, c); this.#tri(a, c, d); } else { this.#tri(a, c, b); this.#tri(a, d, c); }
      }
    }
    return this;
  }

  // Four corners, counter-clockwise from the front, starting bottom left. `u` and `v` shift the pattern.
  face(a, b, c, d, { u = 0, v = 0, twoSided = false } = {}) {
    const w = far(a, b), h = far(a, d), n = unit(cross(sub(b, a), sub(d, a)));
    return this.patch([[a, b], [d, c]], { round: () => n, uv: (i, j) => [u + i * w, v + j * h], twoSided });
  }

  // Box standing on y, `x` and `z` its middle. `bevel` rounds its edges, `skip` names sides nobody sees: f b l r t u.
  box(x, y, z, w, h, d, { bevel = 0, skip = '', grain = 'auto' } = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2, b = Math.min(bevel, w / 2.2, h / 2.2, d / 2.2);
    if (!b || !this.full || this.fine === null) {
      const long = grain === 'auto' ? (w >= d && w >= h ? 'x' : d >= h ? 'z' : 'y') : grain;
      const side = (name, ...q) => { if (!skip.includes(name)) this.#grained(long, ...q); };
      side('f', [x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]); side('b', [x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0]);
      side('r', [x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]); side('l', [x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]);
      side('t', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); side('u', [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
      return this;
    }
    return this.#rounded([x0, y, z0], [x1, y1, z1], b, skip, grain);
  }

  // Wood grain and weave run along `long`, whichever way the face lies: uv.y is the direction of the fibres.
  #grained(long, a, b, c, d) {
    const axis = { x: 0, y: 1, z: 2 }[long], runs = Math.abs(b[axis] - a[axis]) > Math.abs(d[axis] - a[axis]), n = unit(cross(sub(b, a), sub(d, a))), w = far(a, b), h = far(a, d), o = a[0] * 0.37 + a[1] * 0.61 + a[2] * 0.29;
    return this.patch([[a, b], [d, c]], { round: () => n, uv: runs ? (i, j) => [o + j * h, o + i * w] : (i, j) => [o + i * w, o + j * h] });
  }

  // Edges and corners are one strip each, with the light of one of the faces they join and normals that turn over the strip.
  #rounded(lo, hi, b, skip, grain) {
    if (this.hard) { const { full } = this; this.full = false; this.box((lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], { skip }); this.full = full; }
    const size = [0, 1, 2].map((k) => hi[k] - lo[k]), long = grain === 'auto' ? size.indexOf(Math.max(...size)) : 'xyz'.indexOf(grain), names = [['l', 'r'], ['u', 't'], ['b', 'f']], seats = new Map();
    this.#grow(64);
    for (let k = 0; k < 3; k++) for (const s of [0, 1]) {
      const p = (k + 1) % 3, q = (k + 2) % 3, n = [0, 0, 0]; n[k] = s ? 1 : -1;
      const chart = this.#chart(size[p], size[q]), base = this.count, o = lo[0] * 0.37 + lo[1] * 0.61 + lo[2] * 0.29 + k * 7;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const c = [0, 0, 0]; c[k] = s ? hi[k] : lo[k]; c[p] = i ? hi[p] - b : lo[p] + b; c[q] = j ? hi[q] - b : lo[q] + b;
        const along = p === long ? c[p] : c[q], over = p === long ? c[q] : c[p], paint = [o + over, o + along, chart, i, j];
        seats.set(`${k}${s}${i}${j}`, { c, n, paint, id: this.#corner(c, n, ...paint) });
      }
      if (skip.includes(names[k][s])) continue;
      if (s) { this.#tri(base, base + 1, base + 2); this.#tri(base, base + 2, base + 3); } else { this.#tri(base, base + 2, base + 1); this.#tri(base, base + 3, base + 2); }
    }
    const dull = (k, s) => skip.includes(names[k][s]) || (k === 1 && !s);
    // Which corner of face k sits at the box corner [x, y, z], each 0 or 1. `lent` puts it there again on another face's light.
    const seat = (k, c) => seats.get(`${k}${c[k]}${c[(k + 1) % 3]}${c[(k + 2) % 3]}`), lent = (to, from) => this.#corner(to.c, to.n, ...from.paint);
    for (let k = 0; k < 3; k++) for (const p of [0, 1]) for (const q of [0, 1]) {
      const c = [0, 0, 0], d = [0, 0, 0], a = (k + 1) % 3, e = (k + 2) % 3; c[a] = d[a] = p; c[e] = d[e] = q; d[k] = 1;
      // Only a side that is drawn has light worth borrowing.
      const [m, o] = dull(a, p) ? [e, a] : [a, e], quad = [seat(m, c).id, lent(seat(o, c), seat(m, c)), lent(seat(o, d), seat(m, d)), seat(m, d).id];
      if ((p !== q) !== (m !== a)) quad.reverse();
      this.#tri(quad[0], quad[1], quad[2]); this.#tri(quad[0], quad[2], quad[3]);
    }
    for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) {
      const c = [x, y, z], order = [0, 1, 2].sort((i, j) => dull(i, c[i]) - dull(j, c[j])), m = seat(order[0], c), t = [0, 1, 2].map((k) => (k === order[0] ? m.id : lent(seat(k, c), m)));
      if ((x + y + z) % 2 === 0) t.reverse();
      this.#tri(...t);
    }
    return this;
  }

  // A flat sheet with holes. Outlines are lists of [x, y], and `put` says where such a point is. It faces the side from
  // which x runs right and y up, or the other one with `flip`.
  sheet(outline, holes, put, { flip = false, u = 0, v = 0, sideways = false } = {}) {
    if (!this.hard && !this.full) return this;
    const shape = outline.map((p) => new Vector2(...p)), cut = holes.map((h) => h.map((p) => new Vector2(...p)));
    if (ShapeUtils.isClockWise(shape)) shape.reverse();
    for (const h of cut) if (!ShapeUtils.isClockWise(h)) h.reverse();
    const all = [...shape, ...cut.flat()], spots = all.map((p) => put(p.x, p.y)), tris = ShapeUtils.triangulateShape(shape, cut).map(([a, b, c]) => (flip ? [c, b, a] : [a, b, c]));
    if (this.hard) for (const [a, b, c] of tris) this.#touch(spots[a], spots[b], spots[c]);
    if (!this.full) return this;
    const xs = all.map((p) => p.x), ys = all.map((p) => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const n = unit(cross(sub(put(x0 + 1, y0), put(x0, y0)), sub(put(x0, y0 + 1), put(x0, y0)))).map((c) => (flip ? -c : c)), chart = this.#chart(w, h), base = this.count;
    this.#grow(all.length);
    all.forEach((p, i) => this.#corner(spots[i], n, ...(sideways ? [p.y + v, p.x + u] : [p.x + u, p.y + v]), chart, (p.x - x0) / w, (p.y - y0) / h));
    for (const [a, b, c] of tris) this.#tri(base + a, base + b, base + c);
    return this;
  }

  // A sheet nobody sees, a hand's width outside a wall, that keeps the sun out of the joints between the wall and its trim.
  shutter(outline, holes, put) {
    if (!this.full) return this;
    const shape = outline.map((p) => new Vector2(...p)), cut = holes.map((h) => h.map((p) => new Vector2(...p)));
    if (ShapeUtils.isClockWise(shape)) shape.reverse();
    for (const h of cut) if (!ShapeUtils.isClockWise(h)) h.reverse();
    const all = [...shape, ...cut.flat()];
    for (const t of ShapeUtils.triangulateShape(shape, cut)) for (const i of t) { _p.set(...put(all[i].x, all[i].y)).applyMatrix4(this.matrix); this.blind.push(_p.x, _p.y, _p.z); }
    return this;
  }

  // Skin over a row of outlines. Runs between sharp corners share their normals, so that turned parts look round.
  skin(rings, { closed = true, inward = false, crease = CREASE, uv = null } = {}) {
    const rows = rings.map((r) => (closed ? [...r, r[0]] : r)), cuts = [0];
    // Sharp along the row of outlines.
    for (let j = 1; j < rows.length - 1; j++) {
      const bend = Math.max(...[0, Math.floor(rows[j].length / 3), Math.floor((rows[j].length * 2) / 3)].map((i) => { const a = unit(sub(rows[j][i], rows[j - 1][i])), b = unit(sub(rows[j + 1][i], rows[j][i])); return Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))); }));
      if (bend > crease) cuts.push(j);
    }
    cuts.push(rows.length - 1);
    for (let c = 0; c < cuts.length - 1; c++) { const part = rows.slice(cuts[c], cuts[c + 1] + 1); this.patch(inward ? part.map((r) => [...r].reverse()) : part, { wrap: closed, uv: uv && ((i, j) => uv(i, cuts[c] + j)) }); }
    return this;
  }

  // Turned on a lathe about the y axis. The profile is a list of [radius, y] from the bottom up.
  turned(profile, sides = 16, { crease = CREASE, from = 0, to = TAU, inward = false } = {}) {
    const n = this.full ? sides : Math.max(5, Math.ceil(sides / 2)), whole = to - from > TAU - 0.001;
    return this.skin(profile.map(([r, y]) => Array.from({ length: whole ? n : n + 1 }, (_, i) => { const a = from - ((to - from) * i) / n; return [Math.cos(a) * Math.max(r, 0.0001), y, Math.sin(a) * Math.max(r, 0.0001)]; })), { closed: whole, crease, inward });
  }

  ball(x, y, z, r, sides = 16, { squash = 1 } = {}) {
    const n = Math.max(4, Math.round(sides / 2));
    return this.at(x, y, z, 0, () => this.turned(Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + (Math.PI * i) / n; return [Math.cos(a) * r, Math.sin(a) * r * squash]; }), sides, { crease: 9 }));
  }

  // Round bar along points.
  tube(points, r, sides = 8, { closed = false } = {}) {
    const n = points.length, size = (i) => (typeof r === 'function' ? r(i / (n - 1)) : r), rings = [];
    let side = null;
    for (let i = 0; i < n; i++) {
      const a = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = unit(sub(b, a));
      side ??= Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const x = unit(cross(side, t)), y = cross(t, x);
      side = y;
      rings.push(Array.from({ length: sides }, (_, k) => { const q = (k / sides) * TAU, c = Math.cos(q) * size(i), s = Math.sin(q) * size(i); return [0, 1, 2].map((j) => points[i][j] + x[j] * c + y[j] * s); }));
    }
    if (closed) rings.push(rings[0]);
    return this.skin(rings, { crease: closed ? 9 : CREASE * 1.6 });
  }

  // A moulding: the outline [out, up] drawn along from a to b, with `out` pointing away from the wall.
  mould(outline, a, b, out) {
    const o = unit(out), t = unit(sub(b, a)), u = unit(cross(t, o)).map((c) => (cross(t, o)[1] < 0 ? -c : c)), put = (p, [x, y]) => [0, 1, 2].map((k) => p[k] + o[k] * x + u[k] * y);
    // The face has to look away from the wall whichever way a to b runs.
    const flip = cross(t, u).reduce((s, c, k) => s + c * o[k], 0) < 0;
    let run = [outline[0]];
    const end = () => { if (run.length > 1) this.patch(run.map((p) => (flip ? [put(b, p), put(a, p)] : [put(a, p), put(b, p)])), { uv: (i, j) => [j * 3 + run[j][1], (flip ? 1 - i : i) * far(a, b)] }); };
    for (let i = 1; i < outline.length; i++) {
      run.push(outline[i]);
      const next = outline[i + 1];
      if (next) { const p = Math.atan2(outline[i][1] - outline[i - 1][1], outline[i][0] - outline[i - 1][0]), q = Math.atan2(next[1] - outline[i][1], next[0] - outline[i][0]); if (Math.abs(Math.atan2(Math.sin(q - p), Math.cos(q - p))) > CREASE) { end(); run = [outline[i]]; } }
    }
    end();
    return this;
  }

  // Something stuffed: a box blown up until its sides belly out. `puff` 0 is nearly a box, 1 a pillow.
  cushion(x, y, z, w, h, d, puff = 0.5, n = 8) {
    const power = 2 + 9 * (1 - puff), half = [w / 2, h / 2, d / 2], c = [x, y + h / 2, z];
    const at = (p) => { const k = (Math.abs(p[0]) ** power + Math.abs(p[1]) ** power + Math.abs(p[2]) ** power) ** (-1 / power); return p.map((q, i) => c[i] + q * k * half[i]); };
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
      const rows = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => { const p = [0, 0, 0], u = Math.tan(((i / n) * 2 - 1) * 0.7854), v = Math.tan(((j / n) * 2 - 1) * 0.7854); p[k] = s; p[(k + 1) % 3] = u * s; p[(k + 2) % 3] = v; return at(p); }));
      this.patch(rows, { round: (i, j) => { const q = rows[j][i]; return unit(q.map((v, a) => { const e = (v - c[a]) / half[a]; return (Math.sign(e) * Math.abs(e) ** (power - 1)) / half[a]; })); } });
    }
    return this;
  }

  // A lamp that lights its surroundings in the light picture: where, how far across, colour and strength.
  lamp(x, y, z, r, tint, power) { if (this.full) this.lamps.push([..._p.set(x, y, z).applyMatrix4(this.matrix).toArray(), r, ...tint, power]); return this; }

  // `seats` says where each chart lies in the light picture of `wide` by `high` texels.
  geometry(seats, wide, high) {
    const n = this.count, g = new BufferGeometry(), light = new Uint16Array(n * 2), index = [...this.main, ...this.small];
    for (let i = 0; i < n; i++) {
      const c = this.chart[i], [w, h] = this.charts[c], [x, y] = seats[c];
      light[i * 2] = ((x + 0.5 + this.spot[i * 2] * (w - 1)) / wide) * 65535; light[i * 2 + 1] = ((y + 0.5 + this.spot[i * 2 + 1] * (h - 1)) / high) * 65535;
    }
    const take = (key, size, normalized = false) => new BufferAttribute(this[key].slice(0, n * size), size, normalized);
    g.setAttribute('position', take('pos', 3)); g.setAttribute('normal', take('nor', 4, true)); g.setAttribute('uv', take('uv', 2));
    g.setAttribute('aMat', take('mat', 4)); g.setAttribute('aCol', take('col', 4, true)); g.setAttribute('aLight', new BufferAttribute(light, 2, true));
    g.setIndex(new BufferAttribute(n > 65535 ? Uint32Array.from(index) : Uint16Array.from(index), 1));
    g.userData.main = this.main.length;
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
const _p = new Vector3();

// Finds every chart a place in a picture `wide` texels across: tallest first, in rows, a texel apart.
export function pack(charts, wide) {
  const order = charts.map((_, i) => i).sort((a, b) => charts[b][1] - charts[a][1] || charts[b][0] - charts[a][0] || a - b), seats = new Array(charts.length);
  let x = 1, y = 1, row = 0;
  for (const i of order) {
    const [w, h] = charts[i];
    if (x + w + 1 > wide) { x = 1; y += row + 1; row = 0; }
    seats[i] = [x, y];
    x += w + 1; row = Math.max(row, h);
  }
  return { seats, high: Math.ceil((y + row + 1) / 64) * 64 };
}

export const rect = (w, h, x = 0, y = 0) => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];
export const ngon = (r, n, turn = 0) => Array.from({ length: n }, (_, i) => { const a = ((i + turn) / n) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
// An opening with a round head: `w` wide, `h` high in all, standing on y.
export const arched = (w, h, x = 0, y = 0, n = 14) => { const r = w / 2; return [[x - r, y], [x + r, y], ...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [x + Math.cos(a) * r, y + h - r + Math.sin(a) * r]; })]; };
