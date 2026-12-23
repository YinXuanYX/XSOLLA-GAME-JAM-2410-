import { Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three';
import { Kit, ngon } from '../skyline/kit.js';

// What a face is made of. The number travels with every corner and picks the branch in surfaces.js. 1 is a grid of
// windows for Kit as well.
export const M = { PLATE: 0, WINDOW: 1, DECK: 3, METAL: 4, GLOW: 5, PANEL: 6, HAZARD: 7, SCREEN: 8, VENT: 10, HOT: 11 };
// Colours of light by slot. Plain red and blue belong to the lanterns, so nothing big out here wears them.
export const HUES = [[1, 1, 1], [0.05, 0.72, 0.92], [1.0, 0.50, 0.10], [0.86, 0.14, 0.62], [1.0, 0.80, 0.56], [0.30, 0.92, 0.36], [1.0, 0.13, 0.08], [0.40, 0.26, 1.0]];
export const CYAN = 1, AMBER = 2, MAGENTA = 3, WARM = 4, LIME = 5, RED = 6, VIOLET = 7;
// Paint.
export const BONE = [0.46, 0.48, 0.52], STEEL = [0.27, 0.29, 0.33], SLATE = [0.15, 0.165, 0.20], COAL = [0.055, 0.06, 0.075], RUSTY = [0.33, 0.19, 0.12], OCHRE = [0.62, 0.37, 0.08], TEAL = [0.08, 0.22, 0.25];

export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const TAU = Math.PI * 2;
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), turn = (axis, a) => new Quaternion().setFromAxisAngle(axis, a);
export const pose = (x, y, z, yaw = 0, pitch = 0, roll = 0, scale = 1) => new Matrix4().compose(V(x, y, z), turn(Y, yaw).multiply(turn(X, pitch)).multiply(turn(Z, roll)), V(scale, scale, scale));

// Normals of a grid of points, one row for each closed outline, so that turned parts look round.
function roundNormals(rings) {
  const n = rings[0].length, a = V(), b = V();
  return rings.map((ring, r) => ring.map((_, i) => {
    a.fromArray(ring[(i + 1) % n]).sub(b.fromArray(ring[(i - 1 + n) % n]));
    const along = V(...(rings[r + 1] ?? ring)[i]).sub(b.fromArray((rings[r - 1] ?? ring)[i]));
    return along.cross(a).normalize().toArray();
  }));
}

// Skyline's quad collector, for ships: any frame, flat sheets with holes, turned parts and armour. With `full` off only
// what you can touch is kept, which is all the race server builds. With `detail` off the small parts are left out.
export class Yard extends Kit {
  // Indoors no sunlight falls, and the shader knows by the sign of the last number.
  use(kind, options) {
    super.use(kind, options);
    if (this.indoor) this.m.h = -Math.abs(this.m.h);
    return this;
  }

  inside(build) { const was = this.indoor; this.indoor = true; build(this); this.indoor = was; return this; }

  within(matrix, build) {
    const keep = this.matrix;
    this.matrix = keep.clone().multiply(matrix);
    build(this);
    this.matrix = keep;
    return this;
  }

  // Touched but not seen: glass, and the plain shape of something too fine to collide with.
  ghost(build) { const was = this.full; this.full = false; build(this); this.full = was; return this; }

  // Four corners, counter-clockwise from the front. The pattern runs in metres along the first edge and up the last.
  face(a, b, c, d, { solid = false, u = 0, v = 0 } = {}) {
    if (!solid && !this.full) return this;
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    return this.quad([a, b, c, d], [[u, v], [u + w, v], [u + w, v + h], [u, v + h]], { solid });
  }

  // Both sides of a thin thing.
  leaf(a, b, c, d, options) { return this.face(a, b, c, d, options).face(b, a, d, c); }

  // Box round its middle. `skip` names sides nobody sees: f b l r t u.
  brick(x, y, z, w, h, d, { solid = false, skip = '' } = {}) {
    if (!solid && !this.full) return this;
    const a = x - w / 2, b = x + w / 2, c = y - h / 2, e = y + h / 2, f = z - d / 2, g = z + d / 2, o = { solid };
    if (!skip.includes('f')) this.face([a, c, g], [b, c, g], [b, e, g], [a, e, g], o);
    if (!skip.includes('b')) this.face([b, c, f], [a, c, f], [a, e, f], [b, e, f], o);
    if (!skip.includes('r')) this.face([b, c, g], [b, c, f], [b, e, f], [b, e, g], o);
    if (!skip.includes('l')) this.face([a, c, f], [a, c, g], [a, e, g], [a, e, f], o);
    if (!skip.includes('t')) this.face([a, e, g], [b, e, g], [b, e, f], [a, e, f], o);
    if (!skip.includes('u')) this.face([a, c, f], [b, c, f], [b, c, g], [a, c, g], o);
    return this;
  }

  // Armour lying on a face: `o` its middle, `x` along it and `n` away from the hull. The edges of its top are cut back.
  slab(o, x, n, w, d, h, { cut = 0.5, solid = false } = {}) {
    if (!solid && !this.full) return this;
    const z = V().crossVectors(x, n), at = (i, j, up, c) => V().copy(o).addScaledVector(x, i * (w / 2 - c)).addScaledVector(z, j * (d / 2 - c)).addScaledVector(n, up).toArray();
    const round = [[-1, 1], [1, 1], [1, -1], [-1, -1]], low = round.map(([i, j]) => at(i, j, -0.05, 0)), top = round.map(([i, j]) => at(i, j, h, cut));
    this.face(...top, { solid });
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face(low[i], low[j], top[j], top[i], { solid }); }
    return this;
  }

  // Skin over a row of closed outlines, each a list of [x, y, z]. It shows its outside when, looking along the row, the
  // outlines run counter-clockwise, and its inside with `inward`. `pick(edge, row)` sets the material for each piece and
  // may return false to leave a hole.
  skin(rings, { inward = false, solid = true, smooth = false, pick = null } = {}) {
    if (!solid && !this.full) return this;
    const n = rings[0].length, round = smooth ? roundNormals(rings) : null, side = inward ? (p) => p.map((v) => -v) : (p) => p;
    let run = 0;
    for (let r = 0; r < rings.length - 1; r++) {
      const a = rings[r], b = rings[r + 1], step = Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1], a[0][2] - b[0][2]);
      let around = 0;
      for (let e = 0; e < n; e++) {
        const f = (e + 1) % n, wide = Math.hypot(a[f][0] - a[e][0], a[f][1] - a[e][1], a[f][2] - a[e][2]);
        if (pick?.(e, r) !== false) {
          const corners = [[a, r, e, run, around], [a, r, f, run, around + wide], [b, r + 1, f, run + step, around + wide], [b, r + 1, e, run + step, around]], list = inward ? corners : [corners[1], corners[0], corners[3], corners[2]];
          this.quad(list.map(([ring, , i]) => ring[i]), list.map(([, , , u, v]) => [u, v]), { solid, normals: round && list.map(([, row, i]) => side(round[row][i])) });
        }
        around += wide;
      }
      run += step;
    }
    return this;
  }

  // A flat sheet with holes. Outlines are lists of [x, y], and `put` says where such a point is. It faces the side from
  // which x runs right and y up, or the other one with `flip`.
  sheet(outline, holes, put, { solid = true, flip = false } = {}) {
    if (!solid && !this.full) return this;
    const shape = outline.map((p) => new Vector2(...p)), cut = holes.map((h) => h.map((p) => new Vector2(...p)));
    if (ShapeUtils.isClockWise(shape)) shape.reverse();
    for (const h of cut) if (!ShapeUtils.isClockWise(h)) h.reverse();
    const all = [...shape, ...cut.flat()];
    for (const [a, b, c] of ShapeUtils.triangulateShape(shape, cut)) {
      const [i, j, k] = (flip ? [c, b, a] : [a, b, c]).map((q) => all[q]), p = [i, j, k, k];
      this.quad(p.map((q) => put(q.x, q.y)), p.map((q) => [q.x, q.y]), { solid });
    }
    return this;
  }

  // Turned on a lathe about the y axis. The profile is a list of [radius, y] from the bottom up.
  turned(profile, sides = 16, { solid = false, smooth = true } = {}) {
    return this.skin(profile.map(([r, y]) => ngon(Math.max(r, 0.001), sides).map(([x, z]) => [x, y, z]).reverse()), { solid, smooth });
  }

  // Part of a hoop about the z axis: a square section `w` deep and `d` long, from angle `from` to `to`.
  hoop(R, w, d, { from = 0, to = TAU, n = 32, solid = false, pick = null } = {}) {
    if (!solid && !this.full) return this;
    const rings = Array.from({ length: n + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / n, c = Math.cos(a), s = Math.sin(a);
      return [[R - w / 2, -d / 2], [R + w / 2, -d / 2], [R + w / 2, d / 2], [R - w / 2, d / 2]].map(([r, z]) => [c * r, s * r, z]);
    });
    this.skin(rings, { solid, pick });
    if (to - from < TAU - 0.01) this.face(...rings[0], { solid }).face(...[...rings[n]].reverse(), { solid });
    return this;
  }

  // Lattice girder from a to b, `w` thick. Solid ones are a plain beam to the touch.
  truss(a, b, w, { solid = false, bay = w * 1.3 } = {}) {
    if (solid) this.ghost((k) => k.bar(a, b, w / 2, { solid: true }));
    if (!this.full) return this;
    const p = V(...a), t = V(...b).sub(p), len = t.length(), rail = Math.max(0.12, w * 0.07);
    t.normalize();
    const x = Math.abs(t.y) > 0.95 ? X.clone() : V().crossVectors(Y, t).normalize(), y = V().crossVectors(t, x), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const at = (s, [i, j]) => p.clone().addScaledVector(t, s).addScaledVector(x, (i * w) / 2).addScaledVector(y, (j * w) / 2).toArray();
    for (const c of corners) this.bar(at(0, c), at(len, c), rail);
    if (!this.detail) return this;
    const n = Math.max(1, Math.round(len / bay));
    for (let i = 0; i < n; i++) for (let e = 0; e < 4; e++) { const c = corners[(e + ((i + e) % 2)) % 4], d = corners[(e + 1 - ((i + e) % 2)) % 4]; this.bar(at((len * i) / n, c), at((len * (i + 1)) / n, d), rail * 0.55); }
    return this;
  }
}

export const plate = (k, tint = STEEL, seed = 0) => k.use(M.PLATE, { tint, seed });
export const metal = (k, tint = SLATE, seed = 0) => k.use(M.METAL, { tint, seed });
export const panel = (k, tint = BONE, seed = 0) => k.use(M.PANEL, { tint, seed });
// `mid` is where the lane of guide lights runs, in metres from the edge the pattern starts at.
export const deck = (k, tint = SLATE, mid = -99) => k.use(M.DECK, { tint, w: mid });
export const vent = (k, tint = COAL) => k.use(M.VENT, { tint });
export const hazard = (k) => k.use(M.HAZARD, { tint: OCHRE });
// `run` sends pulses along the strip, that many metres apart.
export const glow = (k, slot, gain = 1.5, run = 0) => k.use(M.GLOW, { slot, w: gain, seed: run });
export const screen = (k, slot, seed = 0) => k.use(M.SCREEN, { slot, seed });
export const windows = (k, tint = STEEL, seed = 0, w = 3.2, h = 4.6) => k.use(M.WINDOW, { tint, seed, w, h });
export const hot = (k, slot, gain = 2) => k.use(M.HOT, { slot, w: gain });

// A big weak lamp is a floodlight: it lights walls, and nobody sees the lamp itself.
export const flood = ([, , , size, , power, blink]) => !blink && size >= 22 && power <= 0.65;
// Every lamp in world space: x, y, z, size, r, g, b, blink. Skyline's glow and light volume read the same list.
export function lampsOf(list) {
  const out = new Float32Array(list.length * 8), v = V();
  list.forEach(([matrix, [x, y, z, size, slot, power, blink]], i) => {
    v.set(x, y, z).applyMatrix4(matrix);
    out.set([v.x, v.y, v.z, size * matrix.getMaxScaleOnAxis(), ...HUES[slot].map((c) => c * power), blink], i * 8);
  });
  return out;
}
