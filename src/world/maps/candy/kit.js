import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Euler, Float32BufferAttribute, Matrix3, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';
import { rng } from '../../../core/noise.js';

// What a surface is made of. The number travels with every corner and picks the branch in surfaces.js, so a whole piece
// is one mesh with one material. What uv means depends on it, see each line.
export const M = {
  CAKE: 0,      // sponge full of crumbs and pores. uv in metres
  CREAM: 1,     // whipped cream, icing, marshmallow: soft and satin, light goes a little way in
  GLAZE: 2,     // hard, glossy sugar in one colour
  STRIPE: 3,    // peppermint: the tint on a second colour. u counts stripes along the stick, v goes once round it
  SWIRL: 4,     // the face of a lollipop. uv is the place on it, -1 to 1
  JELLY: 5,     // gummy and jelly: glossy, and light comes through it
  SUGAR: 6,     // the same rolled in sugar grains that glitter
  WAFER: 7,     // baked grid. uv in cells
  COOKIE: 8,    // gingerbread and biscuit: matt, browner where it faces down. uv in metres
  CHOC: 9,      // chocolate: dark satin
  FLOW: 10,     // cream, chocolate, caramel or soda that runs. u across and v down the stream, both in metres
  CRYSTAL: 11,  // rock sugar: facets with light in them
  GLOW: 12,     // a light. `extra` is how strong
  TILE: 13,     // chequered icing. uv in tiles
  SPRINKLE: 14, // icing strewn with hundreds and thousands. uv in metres
  GOLD: 15,     // gold leaf
};
// The other colour of a pattern, picked by `extra` on STRIPE, SWIRL and TILE. On FLOW `extra` is how fast it runs, in
// steps of 2 m/s, and on GLOW how bright it is, in steps of 0.4.
export const SECOND = [[0.95, 0.90, 0.84], [0.95, 0.42, 0.62], [0.98, 0.78, 0.26], [0.42, 0.86, 0.70], [0.60, 0.42, 0.86], [0.30, 0.13, 0.06], [0.98, 0.56, 0.20], [0.40, 0.74, 0.95]];

// Colours in linear light. Plain red and plain blue belong to the lanterns, so nothing big wears them: reds lean to
// raspberry, blues to turquoise or violet.
export const PINK = [0.90, 0.30, 0.48], ROSE = [0.95, 0.52, 0.62], BERRY = [0.62, 0.035, 0.16], LEMON = [0.96, 0.74, 0.16], MINT = [0.30, 0.80, 0.58], LIME = [0.42, 0.78, 0.10], GRAPE = [0.38, 0.16, 0.70], LILAC = [0.66, 0.50, 0.90],
  TANGERINE = [0.98, 0.36, 0.05], TEAL = [0.04, 0.55, 0.58], SKY = [0.36, 0.76, 0.90], VANILLA = [0.95, 0.85, 0.66], MILK = [0.94, 0.90, 0.86], TOFFEE = [0.66, 0.30, 0.07], CARAMEL = [0.80, 0.38, 0.06], GINGER = [0.46, 0.20, 0.062], CRUST = [0.62, 0.36, 0.14],
  COCOA = [0.16, 0.062, 0.028], DARK = [0.075, 0.030, 0.016], WAFERY = [0.82, 0.54, 0.24], GILT = [1.0, 0.66, 0.22], SPONGE = [0.92, 0.68, 0.34], VELVET = [0.55, 0.035, 0.055], WARM = [1.0, 0.72, 0.36];
// Hundreds and thousands, gumballs, bunting: anything that comes in every colour.
export const MIX = [PINK, LEMON, MINT, LILAC, TANGERINE, SKY, LIME, MILK];

export const TAU = Math.PI * 2;
export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const FULL = new Matrix4(), _m = new Matrix4(), _q = new Quaternion(), _e = new Euler(), _s = V(), _t = V(), _n3 = new Matrix3(), _v = V(), _w = V();
export const pose = (x = 0, y = 0, z = 0, { yaw = 0, pitch = 0, roll = 0, scale = 1 } = {}) => new Matrix4().compose(_t.set(x, y, z), _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ')), Array.isArray(scale) ? _s.set(...scale) : _s.setScalar(scale));

const STORE = [['pos', Float32Array, 3], ['nor', Int8Array, 4], ['uv', Float32Array, 2], ['col', Uint8Array, 4]];
const CREASE = Math.cos(0.75);

// Collects the parts of one piece. `full` keeps what you see and leaves out what you touch; without it only the plain
// shapes marked `solid` are kept, which is all the race server builds. `q` scales how finely round things are cut:
// 1 up close, about 0.5 far off and 0.3 on phones. Small parts belong inside `if (k.detail)`.
export class Kit {
  constructor({ full = true, q = 1 } = {}) {
    Object.assign(this, { full, q: full ? q : 0.34, detail: full && q >= 0.9, count: 0, room: 0, index: [], solid: [], lamps: [], matrix: FULL.clone(), ghosting: false });
    this.paint(M.CREAM, MILK);
  }

  paint(kind, tint = MILK, extra = 0) {
    this.code = kind * 16 + Math.max(0, Math.min(15, Math.round(extra)));
    this.tint = tint.map((c) => Math.round(Math.sqrt(Math.max(0, Math.min(1, c))) * 255));
    return this;
  }

  // Everything `build` adds sits in a frame of its own. `scale` may be one number or three.
  at(x, y, z, turn, build) {
    if (typeof turn === 'function') [turn, build] = [{}, turn];
    const keep = this.matrix;
    this.matrix = keep.clone().multiply(pose(x, y, z, turn));
    build(this);
    this.matrix = keep;
    return this;
  }

  // Touched but not seen: the plain shape of something too fine to collide with.
  ghost(build) { const was = this.ghosting; this.ghosting = true; if (!this.full) build(this); this.ghosting = was; return this; }

  // Cuts for a round thing that has `n` of them up close.
  cuts(n, least = 5) { return Math.max(least, Math.round(n * this.q)); }

  wants(solid) { return this.full ? !this.ghosting : solid || this.ghosting; }

  #room(n) {
    if (this.count + n <= this.room) return;
    this.room = Math.max(1024, this.room * 2, this.count + n);
    for (const [key, Type, size] of STORE) { const next = new Type(this.room * size); if (this[key]) next.set(this[key]); this[key] = next; }
  }

  // Points, normals, uvs and triangles in the frame of the moment. All other shapes end up here.
  mesh(points, normals, uvs, index, { solid = false } = {}) {
    if (!this.wants(solid)) return this;
    const e = this.matrix.elements, n = points.length / 3, flip = this.matrix.determinant() < 0;
    const put = (i, out, o) => { const x = points[i * 3], y = points[i * 3 + 1], z = points[i * 3 + 2]; out[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; };
    if (!this.full) {
      const all = new Float64Array(n * 3);
      for (let i = 0; i < n; i++) put(i, all, i * 3);
      for (const i of index) this.solid.push(all[i * 3], all[i * 3 + 1], all[i * 3 + 2]);
      return this;
    }
    this.#room(n);
    const { pos, nor, uv, col, count, tint, code } = this, m = _n3.getNormalMatrix(this.matrix).elements;
    for (let i = 0; i < n; i++) {
      const v = count + i, x = normals[i * 3], y = normals[i * 3 + 1], z = normals[i * 3 + 2];
      put(i, pos, v * 3);
      const a = m[0] * x + m[3] * y + m[6] * z, b = m[1] * x + m[4] * y + m[7] * z, c = m[2] * x + m[5] * y + m[8] * z, l = 127 / (Math.hypot(a, b, c) || 1);
      nor[v * 4] = Math.round(a * l); nor[v * 4 + 1] = Math.round(b * l); nor[v * 4 + 2] = Math.round(c * l);
      uv[v * 2] = uvs ? uvs[i * 2] : 0; uv[v * 2 + 1] = uvs ? uvs[i * 2 + 1] : 0;
      col[v * 4] = tint[0]; col[v * 4 + 1] = tint[1]; col[v * 4 + 2] = tint[2]; col[v * 4 + 3] = code;
    }
    for (let i = 0; i < index.length; i += 3) this.index.push(count + index[i], count + index[i + (flip ? 2 : 1)], count + index[i + (flip ? 1 : 2)]);
    this.count += n;
    return this;
  }

  // Any three geometry. `uv(x, y, z, nx, ny, nz)` may say where a corner lies on the pattern, else metres are used.
  put(g, { solid = false, uv = flat } = {}) {
    if (!this.wants(solid)) return this;
    const p = g.attributes.position.array, n = g.attributes.normal.array, count = p.length / 3, uvs = new Float32Array(count * 2);
    if (this.full) for (let i = 0; i < count; i++) { const [a, b] = uv(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], n[i * 3], n[i * 3 + 1], n[i * 3 + 2]); uvs[i * 2] = a; uvs[i * 2 + 1] = b; }
    return this.mesh(p, n, uvs, g.index ? g.index.array : Uint32Array.from({ length: count }, (_, i) => i), { solid });
  }

  // A sheet of points, `at(i, j)` for i across 0..w and j along 0..h, with smooth normals. It shows the side from which
  // i runs right and j up. `wrap` joins its sides. `uv(i, j)` in whatever the paint wants.
  sheet(w, h, at, { uv = (i, j) => [i, j], wrap = false, solid = false } = {}) {
    if (!this.wants(solid)) return this;
    const cols = w + 1, points = new Float32Array(cols * (h + 1) * 3), uvs = new Float32Array(cols * (h + 1) * 2), index = [];
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const o = j * cols + i; points.set(at(i, j), o * 3); uvs.set(uv(i, j), o * 2); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1; index.push(a, b, d, a, d, c); }
    return this.mesh(points, smooth(points, index, wrap ? [cols, h] : null), uvs, index, { solid });
  }

  // ---- turned things ----

  // Turned on a lathe about y. The profile is a list of [radius, y] from the bottom up, seen from outside. Corners
  // sharper than 43 degrees stay sharp. uv in metres, u round the widest part.
  lathe(profile, { sides = 28, solid = false, from = 0, arc = TAU, uv = null } = {}) {
    if (!this.wants(solid)) return this;
    const n = this.cuts(sides, solid && !this.full ? 8 : 6), wide = Math.max(...profile.map(([r]) => r)) * arc, runs = [[profile[0]]], up = [0];
    for (let i = 1; i < profile.length; i++) up.push(up[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
    for (let i = 1; i < profile.length; i++) {
      runs.at(-1).push(profile[i]);
      if (i === profile.length - 1) break;
      const [a, b, c] = [profile[i - 1], profile[i], profile[i + 1]], x = b[0] - a[0], y = b[1] - a[1], u = c[0] - b[0], v = c[1] - b[1];
      if ((x * u + y * v) / ((Math.hypot(x, y) * Math.hypot(u, v)) || 1) < CREASE) runs.push([b]);
    }
    let row = 0;
    for (const run of runs) {
      const first = row, points = [], normals = [], uvs = [], index = [];
      run.forEach(([r, y], j) => {
        const a = run[Math.max(0, j - 1)], b = run[Math.min(run.length - 1, j + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        for (let i = 0; i <= n; i++) {
          const t = from + (i / n) * arc, s = Math.sin(t), c = Math.cos(t), along = up[first + j];
          points.push(s * r, y, c * r); normals.push((s * dy) / l, -dx / l, (c * dy) / l); uvs.push(...(uv ? uv(i / n, along, r, y) : [(i / n) * wide, along]));
        }
      });
      for (let j = 0; j < run.length - 1; j++) for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
        if (run[j][0] > 1e-6) index.push(a, b, d);
        if (run[j + 1][0] > 1e-6) index.push(a, d, c);
      }
      this.mesh(points, normals, uvs, index, { solid });
      row += run.length - 1;
    }
    return this;
  }

  ball(r, { solid = false, sides = 24, rows = 14 } = {}) {
    const n = this.cuts(rows, 4);
    return this.lathe(Array.from({ length: n + 1 }, (_, i) => { const a = (i / n - 0.5) * Math.PI; return [i % n ? Math.cos(a) * r : 0, Math.sin(a) * r]; }), { sides, solid });
  }

  // Standing on y = 0. `rim` rounds its edges.
  drum(r, h, { solid = false, sides = 28, rim = 0, top = r, uv = null } = {}) {
    const round = (x, y, from) => (rim ? Array.from({ length: this.cuts(5, 2) + 1 }, (_, i, all = this.cuts(5, 2)) => { const a = from + (i / all) * (Math.PI / 2); return [x + Math.cos(a) * rim, y + Math.sin(a) * rim]; }) : [[x, y]]);
    return this.lathe([[0, 0], ...round(r - rim, rim, -Math.PI / 2), ...round(top - rim, h - rim, 0), [0, h]], { sides, solid, uv });
  }

  // A drop of gum with a flat foot.
  gumdrop(r, h, { solid = false, sides = 22 } = {}) {
    const n = this.cuts(10, 4);
    return this.lathe([[0, 0], [r * 0.94, 0], ...Array.from({ length: n }, (_, i) => { const a = (i / n) * (Math.PI / 2); return [r * Math.cos(a) ** 0.72, h * 0.10 + h * 0.90 * Math.sin(a)]; }), [0, h]], { sides, solid });
  }

  // ---- bent things ----

  // Round bar through points. `r` is a number or a function of 0..1 along it. u runs along it in metres and v once round.
  // `pitch` counts u in stripes that long instead, for STRIPE. `ends` closes them: 'flat', 'round' or nothing.
  tube(points, r, { sides = 12, steps = 0, closed = false, ends = 'round', solid = false, pitch = 1, straight = false } = {}) {
    if (!this.wants(solid)) return this;
    const list = points.map((p) => (Array.isArray(p) ? V(...p) : p)), curve = list.length > 2 && !straight ? new CatmullRomCurve3(list, closed, 'centripetal') : null;
    const n = curve ? this.cuts(steps || Math.max(8, list.length * 5), 4) : list.length - 1, line = curve ? curve.getPoints(n) : list, m = this.cuts(sides, solid && !this.full ? 5 : 4), size = typeof r === 'function' ? r : () => r;
    const t = V(), up = V(), side = V(), last = V(), rows = [], ups = [];
    let run = 0;
    line.forEach((p, i) => {
      t.subVectors(line[Math.min(n, i + 1)], line[Math.max(0, i - 1)]);
      if (closed && (i === 0 || i === n)) t.subVectors(line[1], line[n - 1]);
      t.normalize();
      // The frame is carried along, so it never flips.
      if (!i) { up.set(0, 1, 0); if (Math.abs(t.y) > 0.9) up.set(1, 0, 0); }
      side.crossVectors(t, up).normalize(); up.crossVectors(side, t).normalize();
      if (i) run += last.distanceTo(p);
      last.copy(p);
      ups.push(run);
      const w = size(i / n);
      rows.push({ p: p.clone(), side: side.clone(), up: up.clone(), w });
    });
    const all = [];
    // Seen along the bar the rows run clockwise, so that they show their outside.
    const ring = ({ p, side: a, up: b, w }, i) => { const q = (-i / m) * TAU, c = Math.cos(q) * w, s = Math.sin(q) * w; return [p.x + a.x * c + b.x * s, p.y + a.y * c + b.y * s, p.z + a.z * c + b.z * s]; };
    const ball = (row, k) => { // half a ball on an end
      const { p, side: a, up: b, w } = rows[row], out = V().crossVectors(b, a).multiplyScalar(k), c = this.cuts(4, 2);
      return Array.from({ length: c }, (_, i) => { const q = ((i + 1) / c) * (Math.PI / 2); return { p: p.clone().addScaledVector(out, Math.sin(q) * w), side: a, up: b, w: Math.cos(q) * w, run: ups[row] + k * Math.sin(q) * w }; });
    };
    if (!closed && ends === 'round') all.push(...ball(0, -1).reverse());
    all.push(...rows.map((row, i) => ({ ...row, run: ups[i] })));
    if (!closed && ends === 'round') all.push(...ball(n, 1));
    this.sheet(m, all.length - 1, (i, j) => ring(all[j], i), { wrap: true, solid, uv: (i, j) => [all[j].run / pitch, i / m] });
    if (!closed && ends === 'flat') for (const [row, k] of [[0, -1], [n, 1]]) {
      const { p, side: a, up: b } = rows[row], out = V().crossVectors(b, a).multiplyScalar(k), pts = [p.x, p.y, p.z], nor = [out.x, out.y, out.z], uvs = [ups[row] / pitch, 0], index = [];
      for (let i = 0; i <= m; i++) { pts.push(...ring(rows[row], i)); nor.push(out.x, out.y, out.z); uvs.push(ups[row] / pitch, i / m); if (i) index.push(0, k > 0 ? i : i + 1, k > 0 ? i + 1 : i); }
      this.mesh(pts, nor, uvs, index, { solid });
    }
    return this;
  }

  // A candy cane: `tint` winds round a white stick.
  cane(points, r, { tint = BERRY, pitch = r * 5, extra = 0, ...o } = {}) { return this.paint(M.STRIPE, tint, extra).tube(points, r, { pitch, sides: 14, ...o }); }

  // Part of a ring about z: `R` to the middle of its bar, `r` thick. A closed one is a doughnut without its icing.
  hoop(R, r, { from = 0, arc = TAU, sides = 14, around = 48, deep = 1, solid = false, pitch = 0 } = {}) {
    const n = this.cuts(around, solid && !this.full ? 14 : 10), m = this.cuts(sides, 5);
    return this.sheet(m, n, (i, j) => { const a = from + (j / n) * arc, b = (-i / m) * TAU, x = R + Math.cos(b) * r; return [Math.cos(a) * x, Math.sin(a) * x, Math.sin(b) * r * deep]; }, { wrap: true, solid, uv: (i, j) => [((j / n) * arc * R) / (pitch || 1), i / m] });
  }

  // A doughnut about z with icing on the side that faces +z, dripping toward the back.
  donut(R, r, { dough = CRUST, icing = PINK, kind = M.GLAZE, extra = 0, seed = 1, solid = false, around = 56 } = {}) {
    this.paint(M.COOKIE, dough).hoop(R, r, { solid, around });
    if (!this.wants(false)) return this;
    const n = this.cuts(around, 16), m = this.cuts(12, 5), random = rng(seed), edge = drips(random, Math.round(R * 1.1), 0.5, 1);
    this.paint(kind, icing, extra);
    // From the inner edge over the crown to the outer one. Both edges wander.
    return this.sheet(m, n, (i, j) => {
      const a = (j / n) * TAU, inner = 2.15 + 0.55 * edge(a), outer = -0.15 - 0.75 * edge(TAU - a), t = 1 - i / m, b = outer + (Math.PI - 0.55 + inner - 1.6 - outer) * t, lip = 1.075 - 0.06 * Math.abs(2 * t - 1) ** 8, x = R + Math.cos(b) * r * lip;
      return [Math.cos(a) * x, Math.sin(a) * x, Math.sin(b) * r * lip];
    }, { wrap: true, uv: (i, j) => [(j / n) * TAU * R, (i / m) * r * 3] });
  }

  // ---- icing ----

  // Icing that has run over the edge of a round tier with radius `R` whose top is at `y`. It covers a band `lap` wide on
  // top and hangs down about `long`, further where it dripped.
  skirt(R, y, { long = 6, lap = 3, thick = 0.9, seed = 1, drops = Math.round(R * 0.45), arc = TAU, from = 0 } = {}) {
    if (!this.wants(false)) return this;
    const n = this.cuts(Math.max(24, drops * 9), 14), random = rng(seed), hang = drips(random, drops, 0.22, 1), rows = [];
    const lip = this.q > 0.6 ? [[-lap, -0.02], [-lap * 0.92, 0.75], [-lap * 0.4, 1], [0.1, 0.95], [0.75, 0.55], [1, -0.1]] : [[-lap, 0.2], [0, 1], [1, -0.1]];
    for (const [out, up] of lip) rows.push(() => [out < 0 ? R + out : R + out * thick, y + up * thick]);
    const down = this.q > 0.6 ? 5 : 2;
    for (let j = 1; j <= down; j++) rows.push((h) => { const t = j / down, l = long * h; return [R + thick * (0.85 + 0.35 * t * t * Math.min(1, h)), y - thick * 0.1 - l * t]; });
    rows.push((h) => [R + thick * 0.45, y - long * h - thick * 0.75], (h) => [R - 0.05, y - long * h - thick * 0.35]);
    return this.sheet(n, rows.length - 1, (i, j) => { const a = from + (i / n) * arc, [r, h] = rows[rows.length - 1 - j](hang(a)); return [Math.sin(a) * r, h, Math.cos(a) * r]; }, { wrap: arc === TAU, uv: (i, j) => [(i / n) * arc * R, j] });
  }

  // A rosette of whipped cream, wound up to a tip.
  rosette(r, h, { lobes = 7, turns = 0.9, solid = false } = {}) {
    const n = this.cuts(lobes * 5, lobes * 2), m = this.cuts(12, 5);
    if (!this.full) return this.lathe([[0, 0], [r, 0], [r * 0.92, h * 0.3], [r * 0.5, h * 0.65], [0, h]], { solid, sides: 20 });
    return this.sheet(n, m, (i, j) => { const t = j / m, b = (i / n) * TAU, tier = 1 + 0.10 * Math.sin(t * 19), w = r * (1 - t) ** 0.72 * tier * (1 + 0.15 * Math.cos(b * lobes)), a = b + t * turns * TAU; return [Math.sin(a) * w, h * t ** 0.86, Math.cos(a) * w]; }, { wrap: true });
  }

  // A rope of piped blobs along points, `r` thick.
  piping(points, r, { gap = r * 1.5, closed = false } = {}) {
    if (!this.full) return this;
    if (this.q < 0.45) return this.tube(points, r * 0.8, { sides: 5, closed, ends: '' });
    const list = points.map((p) => (Array.isArray(p) ? V(...p) : p)), line = new CatmullRomCurve3(list, closed, 'centripetal'), n = Math.max(2, Math.round(line.getLength() / gap));
    return this.tube(line.getSpacedPoints(n * 4), (t) => r * (0.62 + 0.42 * Math.abs(Math.sin(t * n * Math.PI))), { sides: 8, steps: n * 6, closed });
  }

  // ---- flat things ----

  // Box round its middle. `round` cuts its edges back. uv in metres.
  brick(w, h, d, { round = 0, solid = false } = {}) {
    if (!this.wants(solid)) return this;
    const r = this.full ? Math.min(round, w / 2, h / 2, d / 2) : 0, x = w / 2, y = h / 2, z = d / 2;
    const side = (o, a, b, u, v) => { // a face with its middle at `o`, reaching a and b, whose rim folds back by r
      const n = V().crossVectors(a, b).normalize(), at = (s, t, k) => V().copy(o).addScaledVector(a, s * (1 - k / u)).addScaledVector(b, t * (1 - k / v)), ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]], pts = ring.map(([s, t]) => at(s, t, r));
      this.mesh(pts.flatMap((p) => p.toArray()), pts.flatMap(() => n.toArray()), ring.flatMap(([s, t]) => [s * u, t * v]), [0, 1, 2, 0, 2, 3], { solid });
    };
    side(V(0, 0, z), V(x, 0, 0), V(0, y, 0), x, y); side(V(0, 0, -z), V(-x, 0, 0), V(0, y, 0), x, y); side(V(x, 0, 0), V(0, 0, -z), V(0, y, 0), z, y); side(V(-x, 0, 0), V(0, 0, z), V(0, y, 0), z, y); side(V(0, y, 0), V(x, 0, 0), V(0, 0, -z), x, z); side(V(0, -y, 0), V(x, 0, 0), V(0, 0, z), x, z);
    if (!r) return this;
    // Rounded edges and corners in one go: an eighth of a ball at each corner, pulled apart.
    const c = this.cuts(3, 1), pts = [], nor = [], uvs = [], index = [];
    const strip = (p, q, a, b) => { const base = pts.length / 3; for (let i = 0; i <= c; i++) { const t = (i / c) * (Math.PI / 2), n = V().copy(a).multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); for (const o of [p, q]) { pts.push(o.x + n.x * r, o.y + n.y * r, o.z + n.z * r); nor.push(n.x, n.y, n.z); uvs.push(...flat(o.x, o.y, o.z, n.x, n.y, n.z)); } } for (let i = 0; i < c; i++) { const k = base + i * 2; index.push(k, k + 1, k + 3, k, k + 3, k + 2); } };
    const X = x - r, Y = y - r, Z = z - r, axes = [[V(1, 0, 0), V(0, 1, 0), V(0, 0, 1), X, Y, Z], [V(0, 1, 0), V(0, 0, 1), V(1, 0, 0), Y, Z, X], [V(0, 0, 1), V(1, 0, 0), V(0, 1, 0), Z, X, Y]];
    for (const [a, b, along, A, B, L] of axes) for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const o = V().addScaledVector(a, i * A).addScaledVector(b, j * B), p = o.clone().addScaledVector(along, -L), q = o.clone().addScaledVector(along, L), s = a.clone().multiplyScalar(i), t = b.clone().multiplyScalar(j);
      i * j > 0 ? strip(q, p, s, t) : strip(p, q, s, t);
    }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
      const base = pts.length / 3, a = V(i, 0, 0), b = V(0, j, 0), d2 = V(0, 0, k), tri = [a, b, d2], o = V(i * X, j * Y, k * Z), mid = a.clone().add(b).add(d2).normalize();
      for (const n of [...tri, mid]) { pts.push(o.x + n.x * r, o.y + n.y * r, o.z + n.z * r); nor.push(n.x, n.y, n.z); uvs.push(...flat(o.x, o.y, o.z, n.x, n.y, n.z)); }
      for (const [p, q] of [[0, 1], [1, 2], [2, 0]]) i * j * k > 0 ? index.push(base + p, base + q, base + 3) : index.push(base + q, base + p, base + 3);
    }
    return this.mesh(pts, nor, uvs, index, { solid });
  }

  // An outline of [x, y] cut out of dough `deep` thick, lying in the plane of x and y with its middle at z = 0. `round`
  // softens both rims. `holes` are outlines too. uv in metres.
  cutout(outline, deep, { round = 0, holes = [], solid = false, back = true } = {}) {
    if (!this.wants(solid)) return this;
    const ccw = (pts) => (ShapeUtils.isClockWise(pts.map(([x, y]) => new Vector2(x, y))) ? [...pts].reverse() : pts), shape = ccw(outline), cut = holes.map((h) => [...ccw(h)].reverse()), r = this.full ? Math.min(round, deep / 2) : 0, z = deep / 2, c = r ? this.cuts(3, 1) : 0;
    // The rim: from the front lid round to the back.
    const steps = r ? [...Array.from({ length: c + 1 }, (_, i) => { const t = (i / c) * (Math.PI / 2); return [r * (Math.sin(t) - 1), z - r + r * Math.cos(t)]; }), ...Array.from({ length: c + 1 }, (_, i) => { const t = (i / c) * (Math.PI / 2); return [r * (Math.cos(t) - 1), -z + r - r * Math.sin(t)]; })] : [[0, z], [0, -z]];
    const lids = [];
    for (const ring of [shape, ...cut]) {
      const n = ring.length, ways = ring.map(([x, y], i) => { // out of the dough, and how far a corner has to go for its sides to move by one
        const [ax, ay] = ring[(i + n - 1) % n], [bx, by] = ring[(i + 1) % n], a = Math.hypot(x - ax, y - ay) || 1, b = Math.hypot(bx - x, by - y) || 1, nx = (y - ay) / a + (by - y) / b, ny = -(x - ax) / a - (bx - x) / b, l = Math.hypot(nx, ny) || 1, k = Math.min(1.8, 2 / l);
        return [(nx / l) * k, (ny / l) * k];
      });
      const at = (i, [out, h]) => [ring[i % n][0] + ways[i % n][0] * out, ring[i % n][1] + ways[i % n][1] * out, h];
      lids.push(ring.map((_, i) => at(i, steps[0])));
      let run = 0; const along = [0]; for (let i = 0; i < n; i++) { run += Math.hypot(ring[(i + 1) % n][0] - ring[i][0], ring[(i + 1) % n][1] - ring[i][1]); along.push(run); }
      this.sheet(n, steps.length - 1, (i, j) => at(i, steps[steps.length - 1 - j]), { wrap: true, solid, uv: (i, j) => [along[i], steps[steps.length - 1 - j][1]] });
    }
    const flatPts = lids.flat(), tris = ShapeUtils.triangulateShape(lids[0].map(([x, y]) => new Vector2(x, y)), lids.slice(1).map((h) => h.map(([x, y]) => new Vector2(x, y)))), uvs = flatPts.flatMap(([x, y]) => [x, y]);
    this.mesh(flatPts.flat(), flatPts.flatMap(() => [0, 0, 1]), uvs, tris.flat(), { solid });
    if (back) this.mesh(flatPts.flatMap(([x, y]) => [x, y, -z]), flatPts.flatMap(() => [0, 0, -1]), uvs, tris.flatMap(([a, b, d]) => [a, d, b]), { solid });
    return this;
  }

  // Flat floor or lid in the plane of x and z, looking up. Outline as [x, z].
  floor(outline, y = 0, { solid = false, uv = (x, z) => [x, z] } = {}) {
    if (!this.wants(solid)) return this;
    const pts = outline.map(([x, z]) => new Vector2(x, -z)), ring = ShapeUtils.isClockWise(pts) ? pts.reverse() : pts;
    return this.mesh(ring.flatMap((p) => [p.x, y, -p.y]), ring.flatMap(() => [0, 1, 0]), ring.flatMap((p) => uv(p.x, -p.y)), ShapeUtils.triangulateShape(ring, []).flat(), { solid });
  }

  // A soft halo round a light: size in metres, its colour, how strong, and seconds per flash (0 for steady).
  lamp(x, y, z, size, tint = WARM, power = 1, blink = 0) {
    if (this.full) { _v.set(x, y, z).applyMatrix4(this.matrix); this.lamps.push([_v.x, _v.y, _v.z, size * this.matrix.getMaxScaleOnAxis(), tint[0] * power, tint[1] * power, tint[2] * power, blink]); }
    return this;
  }

  get triangles() { return this.full ? this.index.length / 3 : this.solid.length / 9; }

  geometry() {
    const g = new BufferGeometry(), n = this.count, take = (key, size, normalized = false) => new BufferAttribute(this[key] ? this[key].slice(0, n * size) : new Float32Array(0), size, normalized);
    g.setAttribute('position', take('pos', 3)); g.setAttribute('normal', take('nor', 4, true)); g.setAttribute('uv', take('uv', 2)); g.setAttribute('color', take('col', 4, true));
    g.setIndex(new BufferAttribute(n > 65535 ? Uint32Array.from(this.index) : Uint16Array.from(this.index), 1));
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

// Metres on the side a face looks to.
const flat = (x, y, z, nx, ny, nz) => (Math.abs(ny) > Math.abs(nx) && Math.abs(ny) > Math.abs(nz) ? [x, z] : Math.abs(nx) > Math.abs(nz) ? [z, y] : [x, y]);

// Normals averaged over the faces that share a corner. With `seam` = [columns, rows] the first and last column are one.
function smooth(p, index, seam) {
  const n = new Float32Array(p.length);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, x1 = p[b] - p[a], y1 = p[b + 1] - p[a + 1], z1 = p[b + 2] - p[a + 2], x2 = p[c] - p[a], y2 = p[c + 1] - p[a + 1], z2 = p[c + 2] - p[a + 2];
    const x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2;
    for (const o of [a, b, c]) { n[o] += x; n[o + 1] += y; n[o + 2] += z; }
  }
  if (seam) for (let j = 0; j <= seam[1]; j++) { const a = j * seam[0] * 3, b = a + (seam[0] - 1) * 3; for (let k = 0; k < 3; k++) n[a + k] = n[b + k] = n[a + k] + n[b + k]; }
  return n;
}

// How far icing hangs at each angle: 0.2 or so between drops and up to 1 in one.
function drips(random, count, least, most) {
  const n = Math.max(3, count), list = Array.from({ length: n }, (_, i) => ({ a: ((i + (random() - 0.5) * 0.7) / n) * TAU, w: (TAU / n) * (0.20 + 0.13 * random()), l: 0.35 + (most - 0.35) * random() }));
  return (angle) => {
    let h = 0;
    for (const { a, w, l } of list) { const d = Math.abs(Math.atan2(Math.sin(angle - a), Math.cos(angle - a))) / w; if (d < 2.4) h = Math.max(h, l * Math.exp(-(d ** 3) * 0.55)); }
    return least + (1 - least) * h;
  };
}

// ---- outlines ----

export const circle = (r, n = 24, x = 0, y = 0) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r]);
export const star = (r, inner = 0.5, points = 5) => Array.from({ length: points * 2 }, (_, i) => { const a = Math.PI / 2 + (i / (points * 2)) * TAU, l = i % 2 ? r * inner : r; return [Math.cos(a) * l, Math.sin(a) * l]; });
export const heart = (r, n = 28) => Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU; return [(r * 16 * Math.sin(t) ** 3) / 17, (r * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))) / 17]; });
// A frilly edge, like a biscuit from a fluted cutter.
export const fluted = (r, waves = 16, deep = 0.06, per = 4) => Array.from({ length: waves * per }, (_, i) => { const a = (i / (waves * per)) * TAU, l = r * (1 + deep * (Math.abs(Math.cos((a * waves) / 2)) - 0.5)); return [Math.cos(a) * l, Math.sin(a) * l]; });
// The gingerbread man, 2 tall with his middle at zero. Scale it.
export const gingerman = (n = 8) => {
  const arcs = [[0, 0.66, 0.34, -50, 230], [-0.70, 0.17, 0.155, 80, 280], [-0.36, -0.80, 0.175, 150, 345], [0.36, -0.80, 0.175, 195, 390], [0.70, 0.17, 0.155, -100, 100]];
  const out = [];
  // Between the arcs: armpit and waist, the fork of the legs, and up the other side.
  const joins = { 1: [[-0.37, -0.03], [-0.345, -0.24], [-0.40, -0.48]], 2: [[0, -0.46]], 3: [[0.40, -0.48], [0.345, -0.24], [0.37, -0.03]] };
  arcs.forEach(([x, y, r, a, b], i) => { for (let k = 0; k <= n; k++) { const t = ((a + ((b - a) * k) / n) * Math.PI) / 180; out.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); } out.push(...(joins[i] ?? [])); });
  return out;
};

export { _w as scratch };
