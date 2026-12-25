import * as THREE from 'three';

// A part is { pos: number[], idx: number[], uv: number[], span: [m, m], twin: number[] }. Normals are smooth across shared
// vertices, so hard edges are made by duplicating rows. uv runs from 0 to 1 over a part that is `span` metres across and
// along, and `twin` lists pairs of points on both ends of a seam that are one on the surface.

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

const signedPow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);

/**
 * A lofted surface through superellipse rings, addressed by (angle, k).
 * Angle 0 faces -Z, +PI/2 faces +X. k is the coordinate along the loft axis.
 * Ring: [k, rx, front, back, cx = 0, cz = 0, n = 2].
 * axis 'y' stacks rings upward. axis 'z' runs along z with angle 0 facing up.
 */
export class Loft {
  constructor(rings, { axis = 'y', relief = null } = {}) {
    this.rings = rings.map((r) => [r[0], r[1], r[2], r[3], r[4] ?? 0, r[5] ?? 0, r[6] ?? 2]);
    this.axis = axis;
    this.relief = relief;
    this.k0 = this.rings[0][0];
    this.k1 = this.rings[this.rings.length - 1][0];
    this.slopes = this.rings.map((r, i, all) => {
      const p = all[Math.max(0, i - 1)];
      const n = all[Math.min(all.length - 1, i + 1)];
      return r.map((v, c) => {
        const left = i ? (v - p[c]) / (r[0] - p[0]) : (n[c] - v) / (n[0] - r[0]);
        const right = i < all.length - 1 ? (n[c] - v) / (n[0] - r[0]) : left;
        // Monotone limiting keeps the profile from bulging between close rings.
        return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
      });
    });
    this.sample = new Float64Array(7);
  }

  ring(k) {
    const { rings, slopes, sample } = this;
    let i = 0;
    while (i < rings.length - 2 && k > rings[i + 1][0]) i++;
    const h = rings[i + 1][0] - rings[i][0];
    const t = Math.min(1, Math.max(0, (k - rings[i][0]) / h));
    const t2 = t * t;
    const t3 = t2 * t;
    for (let c = 1; c < 7; c++) {
      sample[c] = (2 * t3 - 3 * t2 + 1) * rings[i][c] + (t3 - 2 * t2 + t) * h * slopes[i][c]
        + (3 * t2 - 2 * t3) * rings[i + 1][c] + (t3 - t2) * h * slopes[i + 1][c];
    }
    return sample;
  }

  base(a, k, out) {
    const r = this.ring(k);
    const p = 2 / r[6];
    const s = signedPow(Math.sin(a), p);
    const c = signedPow(Math.cos(a), p);
    const x = r[4] + s * r[1];
    const w = -c * (c > 0 ? r[2] : r[3]);
    if (this.axis === 'y') out.set(x, k, r[5] + w);
    else out.set(x, r[5] - w, k);
    return out;
  }

  normal(a, k, out) {
    const e = 1e-3;
    this.base(a + e * 4, k, _a).sub(this.base(a - e * 4, k, _b));
    this.base(a, Math.min(this.k1, k + e), _b).sub(this.base(a, Math.max(this.k0, k - e), _c));
    return out.crossVectors(_b, _a).normalize();
  }

  point(a, k, offset, out) {
    const lift = offset + (this.relief ? this.relief(a, k) : 0);
    if (lift) this.normal(a, k, _n);
    this.base(a, k, out);
    return lift ? out.addScaledVector(_n, lift) : out;
  }

  /** Rows are spaced by surface length so domes stay round. */
  mesh(nu, nv, { k0 = this.k0, k1 = this.k1, a0 = -Math.PI, a1 = Math.PI, offset = 0, capStart = false, capEnd = false } = {}) {
    const ks = this.spacing(k0, k1, nv);
    const wrap = a1 - a0 > Math.PI * 2 - 1e-4;
    const part = grid(nu, nv, (u, v, out) => this.point(a0 + (a1 - a0) * u, ks[Math.round(v * nv)], offset, out), wrap);
    if (capStart) cap(part, 0, nu, true);
    if (capEnd) cap(part, nv, nu, false);
    return part;
  }

  spacing(k0, k1, nv) {
    const n = 160;
    const length = new Float64Array(n + 1);
    for (let i = 1; i <= n; i++) {
      const k = k0 + ((k1 - k0) * i) / n;
      this.base(Math.PI, k, _a);
      this.base(Math.PI, k0 + ((k1 - k0) * (i - 1)) / n, _b);
      const back = _a.distanceTo(_b);
      this.base(1.2, k, _a);
      this.base(1.2, k0 + ((k1 - k0) * (i - 1)) / n, _b);
      length[i] = length[i - 1] + (back + _a.distanceTo(_b)) * 0.5;
    }
    const out = new Float64Array(nv + 1);
    for (let j = 0, i = 0; j <= nv; j++) {
      const want = (length[n] * j) / nv;
      while (i < n - 1 && length[i + 1] < want) i++;
      const f = Math.min(1, Math.max(0, (want - length[i]) / (length[i + 1] - length[i] || 1)));
      out[j] = k0 + ((k1 - k0) * (i + f)) / n;
    }
    return out;
  }
}

const _n = new THREE.Vector3();

/**
 * Grid surface from fn(u, v, out). With wrap it closes on itself.
 * A row that closes to a point becomes one shared vertex, which keeps its shading round.
 */
export function grid(nu, nv, fn, wrap = false) {
  const pos = [];
  const idx = [];
  const uv = [];
  const twin = [];
  const cols = nu + 1;
  const p = new THREE.Vector3();
  const rows = [];
  const span = [0, 0];
  let wide = 0;
  for (let j = 0; j <= nv; j++) {
    const start = pos.length / 3;
    let spread = 0, length = 0;
    for (let i = 0; i < cols; i++) {
      // The last column of a closed grid lies on the first, and only says that the pattern has come round once.
      if (wrap && i === nu) p.fromArray(pos, start * 3); else fn(i / nu, j / nv, p);
      pos.push(p.x, p.y, p.z);
      uv.push(i / nu, j / nv);
      const at = (start + i) * 3;
      spread += Math.abs(p.x - pos[start * 3]) + Math.abs(p.y - pos[start * 3 + 1]) + Math.abs(p.z - pos[start * 3 + 2]);
      if (i) length += Math.hypot(pos[at] - pos[at - 3], pos[at + 1] - pos[at - 2], pos[at + 2] - pos[at - 1]);
    }
    const point = wrap && spread < 1e-5;
    if (point) { pos.length = (start + 1) * 3; uv.length = (start + 1) * 2; uv[start * 2] = 0.5; }
    else {
      if (wrap) twin.push(start, start + nu);
      span[0] += length;
      wide++;
    }
    rows.push([start, point ? 0 : 1]);
  }
  span[0] /= wide || 1;
  for (let j = 0; j < nv; j++) {
    const [r0, s0] = rows[j];
    const [r1, s1] = rows[j + 1];
    for (let i = 0; i < nu; i++) {
      const a = r0 + i * s0;
      const b = r0 + (i + 1) * s0;
      const c = r1 + i * s1;
      const d = r1 + (i + 1) * s1;
      if (s0) idx.push(a, c, b);
      if (s1) idx.push(b, c, d);
      span[1] += Math.hypot(pos[a * 3] - pos[c * 3], pos[a * 3 + 1] - pos[c * 3 + 1], pos[a * 3 + 2] - pos[c * 3 + 2]) / nu;
    }
  }
  return { pos, idx, uv, span, twin, rows };
}

// Closes row `row` of a part, which has `count` points.
function cap(part, row, count, flip) {
  const { pos, idx, uv } = part, start = part.rows[row][0];
  const centre = [0, 0, 0];
  const first = pos.length / 3;
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 3; c++) {
      centre[c] += pos[(start + i) * 3 + c] / count;
      pos.push(pos[(start + i) * 3 + c]);
    }
    uv.push(uv[(start + i) * 2], uv[(start + i) * 2 + 1]);
  }
  pos.push(...centre);
  uv.push(0.5, uv[start * 2 + 1]);
  for (let i = 0; i < count; i++) {
    const a = first + i;
    const b = first + ((i + 1) % count);
    if (flip) idx.push(first + count, a, b);
    else idx.push(first + count, b, a);
  }
}

/** Sweeps an ellipse along a smooth curve. radius(t) returns [normal, binormal] radii. */
export function tube(points, radius, { sides = 6, steps = 16, closed = false, up = null, caps = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');
  const frames = curve.computeFrenetFrames(steps, closed);
  const pts = curve.getSpacedPoints(steps);
  const nrm = new THREE.Vector3();
  const bin = new THREE.Vector3();
  const part = grid(sides, steps, (u, v, out) => {
    const i = Math.round(v * steps);
    if (up) {
      bin.crossVectors(frames.tangents[i], up).normalize();
      nrm.crossVectors(bin, frames.tangents[i]);
    } else {
      nrm.copy(frames.normals[i]);
      bin.copy(frames.binormals[i]);
    }
    const r = typeof radius === 'number' ? [radius, radius] : radius(v);
    const a = -u * Math.PI * 2;
    out.copy(pts[i]).addScaledVector(nrm, Math.cos(a) * r[0]).addScaledVector(bin, Math.sin(a) * r[1]);
  }, true);
  if (caps && !closed) {
    cap(part, 0, sides, true);
    cap(part, steps, sides, false);
  }
  return part;
}

/** Revolves [radius, y] points around Y. Corners sharper than about 35 degrees stay crisp. */
export function lathe(profile, seg = 24) {
  const rows = [];
  profile.forEach((p, i) => {
    rows.push(p);
    const a = profile[i - 1];
    const b = profile[i + 1];
    if (!a || !b) return;
    const ux = p[0] - a[0];
    const uy = p[1] - a[1];
    const vx = b[0] - p[0];
    const vy = b[1] - p[1];
    const dot = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1);
    if (dot < 0.82) rows.push(p);
  });
  const part = grid(seg, rows.length - 1, (u, v, out) => {
    const r = rows[Math.round(v * (rows.length - 1))];
    const a = u * Math.PI * 2;
    out.set(Math.sin(a) * r[0], r[1], -Math.cos(a) * r[0]);
  }, true);
  return part;
}

/**
 * A raised pad on a surface. place(s, t, lift, out) maps the unit square to the surface.
 * corner is the superellipse exponent: 2 is an ellipse, 6 a rounded rectangle.
 */
export function plate(place, { height = 0.008, dome = 0, corner = 5, seg = 16, sink = 0.004, inner = 1 } = {}) {
  const rows = [[1, -sink], [0.985, height * 0.75], [0.985, height * 0.75], [0.93, height]];
  if (!dome) rows.push([0.93, height]);
  for (let i = 1; i <= inner; i++) {
    const r = 0.93 * (1 - i / inner);
    rows.push([r, height + dome * (1 - r * r)]);
  }
  const flat = [];
  const part = grid(seg, rows.length - 1, (u, v, out) => {
    const [r, lift] = rows[Math.round(v * (rows.length - 1))];
    const a = u * Math.PI * 2, s = signedPow(Math.cos(a), 2 / corner) * r, t = signedPow(Math.sin(a), 2 / corner) * r;
    if (Math.round(u * seg) === 0) flat.push([]);
    flat[flat.length - 1].push(s / 2 + 0.5, t / 2 + 0.5);
    place(s, t, lift, out);
  }, true);
  // Seen from above, a pattern lies straight across the pad and does not run round it.
  part.rows.forEach(([start, wide], j) => { for (let i = 0; i <= (wide ? seg : 0); i++) for (let c = 0; c < 2; c++) part.uv[(start + i) * 2 + c] = flat[j][(i % seg) * 2 + c]; });
  part.span = [reach((x, out) => place(x, 0, 0, out)), reach((x, out) => place(0, x, 0, out))];
  return part;
}

// How far it is over a surface from -1 to 1.
function reach(at) {
  let length = 0;
  at(-1, _a);
  for (let i = 1; i <= 8; i++) { at(i / 4 - 1, _b); length += _a.distanceTo(_b); _a.copy(_b); }
  return length;
}

/** Plate mapping for a loft: centre angle and k, half sizes, optional skew. */
export const onLoft = (loft, a, k, da, dk, skew = 0) => (s, t, lift, out) =>
  loft.point(a + s * da + t * skew, k + t * dk, lift, out);

/** A strap that follows a surface along [angle, k] points. */
export function strap(loft, path, width, height = 0.006, steps = 20, lift = 0) {
  const curve = new THREE.CatmullRomCurve3(path.map(([a, k]) => new THREE.Vector3(a, k, 0)), false, 'centripetal');
  const uv = curve.getPoints(steps);
  const profile = [[-0.5, -0.004], [-0.44, height], [0.44, height], [0.5, -0.004]];
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const side = new THREE.Vector3();
  const part = grid(profile.length - 1, steps, (u, v, out) => {
    const i = Math.round(v * steps);
    const [w, h] = profile[Math.round(u * (profile.length - 1))];
    loft.point(uv[Math.max(0, i - 1)].x, uv[Math.max(0, i - 1)].y, 0, q);
    loft.point(uv[Math.min(steps, i + 1)].x, uv[Math.min(steps, i + 1)].y, 0, tangent).sub(q).normalize();
    loft.normal(uv[i].x, uv[i].y, normal);
    side.crossVectors(normal, tangent).normalize();
    loft.point(uv[i].x, uv[i].y, lift, p);
    out.copy(p).addScaledVector(side, w * (typeof width === 'number' ? width : width(v))).addScaledVector(normal, h);
  });
  for (let i = 0; i < part.uv.length; i += 2) part.uv[i] = profile[Math.round(part.uv[i] * (profile.length - 1))][0] + 0.5;
  part.strap = true;
  return part;
}

/** Superellipsoid block centred on the origin. e near 0.3 is a rounded box, 1 an ellipsoid. */
export function block(rx, ry, rz, e = 0.35, nu = 20, nv = 12) {
  return grid(nu, nv, (u, v, out) => {
    const a = u * Math.PI * 2;
    const b = -Math.PI / 2 + v * Math.PI;
    const c = signedPow(Math.cos(b), e);
    out.set(c * signedPow(Math.sin(a), e) * rx, signedPow(Math.sin(b), e) * ry, -c * signedPow(Math.cos(a), e) * rz);
  }, true);
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _one = new THREE.Vector3(1, 1, 1);

export function place(part, [x, y, z], [rx, ry, rz] = [0, 0, 0]) {
  _m.compose(_a.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one);
  return map(part, (v) => v.applyMatrix4(_m));
}

export function map(part, fn) {
  const { pos } = part;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.length; i += 3) {
    fn(v.set(pos[i], pos[i + 1], pos[i + 2]));
    pos[i] = v.x;
    pos[i + 1] = v.y;
    pos[i + 2] = v.z;
  }
  return part;
}

export function flip(part) {
  for (let i = 0; i < part.idx.length; i += 3) {
    const t = part.idx[i + 1];
    part.idx[i + 1] = part.idx[i + 2];
    part.idx[i + 2] = t;
  }
  return part;
}
