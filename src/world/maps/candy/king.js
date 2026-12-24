import * as THREE from 'three';
import { clamp, lerp, rng, smoothstep } from '../../../core/noise.js';
import { ATMOS } from '../../../render/atmosphere.js';
import { GRIP, STAFF, egg, handAt, soft, trace } from './court.js';
import { BERRY, DARK, GILT, GINGER, Kit, LEMON, LILAC, M, MINT, PINK, ROSE, TANGERINE, TAU, V } from './kit.js';
import { KING } from './route.js';
import { ARM, EVERY, HAND, SHOULDER, SWING, WIND, armAt, makePose } from './slap.js';
import { candy, recipe, surfaces } from './surfaces.js';
import { made } from '../../../core/made.js';

// King Crumble, all icing and no patience. One skinned mesh. His left arm is posed by armAt() from slap.js, which is also
// what hits people, and the rest of him follows it: he leans back for a slap, throws his whole body into it, laughs when
// it lands and looks at his hand when it does not.

// ---- his bones ----

// He is built looking along z with both arms straight out, his middle at x 0 and z 0 and heights as in the world.
const LEFT = [SHOULDER.x - KING.x, SHOULDER.y, SHOULDER.z - KING.z], RIGHT = [-42, 78, 8], REACH = { upper: 42, fore: 38 }, EYE = [10.6, 120, 14];
const JOINTS = {
  hips: [0, 0, 0], chest: [...LEFT, 'hips'], head: [0, 88, -4, 'chest'], crown: [0, 136, -3, 'head'], jaw: [0, 102, 4, 'head'], mouth: [0, 100.4, 18, 'head'], smile: [0, 120, 14, 'head'],
  eyeL: [...EYE, 'head'], eyeR: [-EYE[0], EYE[1], EYE[2], 'head'], lidL: [...EYE, 'head'], lidR: [-EYE[0], EYE[1], EYE[2], 'head'], browL: [12, 132, 18, 'head'], browR: [-12, 132, 18, 'head'],
  // The arms are aimed in the world, joint by joint. Elbow and wrist have a bone that turns half way, so that they bend round.
  upperL: LEFT, elbowL: [LEFT[0] + ARM.upper, LEFT[1], LEFT[2]], foreL: [LEFT[0] + ARM.upper, LEFT[1], LEFT[2]], wristL: [LEFT[0] + ARM.upper + ARM.fore, LEFT[1], LEFT[2]], handL: [LEFT[0] + ARM.upper + ARM.fore + ARM.wrist, LEFT[1], LEFT[2]],
  upperR: RIGHT, elbowR: [RIGHT[0] - REACH.upper, RIGHT[1], RIGHT[2]], foreR: [RIGHT[0] - REACH.upper, RIGHT[1], RIGHT[2]], staff: [STAFF[0], 0, STAFF[1]],
};
const NUMBER = Object.fromEntries(Object.keys(JOINTS).map((name, i) => [name, i]));

// A kit whose corners hang on bones.
class Dough extends Kit {
  constructor(options) { super(options); this.ties = []; }

  // Everything `build` adds follows one bone, or two: a function of x, y and z gives [one, other, share of the other].
  on(tie, build) {
    const from = this.count;
    build(this);
    for (let i = from; i < this.count; i++) {
      const [a, b, w] = typeof tie === 'string' ? [tie, tie, 0] : tie(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]), s = Math.round(clamp(w, 0, 1) * 255);
      this.ties.push(NUMBER[a], NUMBER[b], 255 - s, s);
    }
    return this;
  }

  geometry() {
    const g = super.geometry(), n = this.count, bone = new Uint8Array(n * 4), share = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { bone[i * 4] = this.ties[i * 4]; bone[i * 4 + 1] = this.ties[i * 4 + 1]; share[i * 4] = this.ties[i * 4 + 2]; share[i * 4 + 1] = this.ties[i * 4 + 3]; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(share, 4, true));
    return g;
  }
}

// ---- how he is baked ----

// A smooth line through [x, ...values], sorted by x.
const along = (list, x) => {
  let i = 0; while (i < list.length - 2 && list[i + 1][0] < x) i++;
  const a = list[i], b = list[i + 1], p = list[i - 1] ?? a, n = list[i + 2] ?? b, h = b[0] - a[0], t = clamp((x - a[0]) / h, 0, 1), u = t * t, w = u * t;
  return a.slice(1).map((v, c) => v * (2 * w - 3 * u + 1) + ((b[c + 1] - p[c + 1]) / (b[0] - p[0])) * h * (w - 2 * u + t) + b[c + 1] * (3 * u - 2 * w) + ((n[c + 1] - v) / (n[0] - a[0])) * h * (w - u));
};
const list = (n, make) => Array.from({ length: n }, (_, i) => make(i, i / (n - 1)));
// The turn that points what stands on y = 0 along a direction.
const toward = ([x, y, z]) => ({ yaw: Math.atan2(x, z), pitch: Math.acos(clamp(y / Math.hypot(x, y, z), -1, 1)) });
const slope = (f, x, y, z, e = 0.1) => [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
// Where a shape ends at x and y, going from `inside` to `far`.
const edge = (f, x, y, inside, far) => { for (let i = 0; i < 22; i++) { const m = (inside + far) / 2; if (f(x, y, m) < 0) inside = m; else far = m; } return inside; };

// The skin of anything that has a distance function. Each cell its surface runs through gets one corner, set on the
// surface itself, and the slope there is its normal. Soft shapes grow into each other this way without a seam.
const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
function hide(k, f, lo, hi, cell) {
  const [nx, ny, nz] = lo.map((a, i) => Math.ceil((hi[i] - a) / cell) + 1), at = (a, b, c) => (c * ny + b) * nx + a, v = new Float32Array(nx * ny * nz), spot = new Int32Array(v.length), pts = [], nor = [], index = [];
  for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) v[at(a, b, c)] = f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
  for (let c = 0; c < nz - 1; c++) for (let b = 0; b < ny - 1; b++) for (let a = 0; a < nx - 1; a++) {
    let n = 0, x = 0, y = 0, z = 0;
    for (const [p, q] of EDGES) {
      const P = CORNERS[p], Q = CORNERS[q], u = v[at(a + P[0], b + P[1], c + P[2])], w = v[at(a + Q[0], b + Q[1], c + Q[2])];
      if (u < 0 === w < 0) continue;
      const t = u / (u - w); n++; x += a + P[0] + (Q[0] - P[0]) * t; y += b + P[1] + (Q[1] - P[1]) * t; z += c + P[2] + (Q[2] - P[2]) * t;
    }
    if (!n) continue;
    x = lo[0] + (x / n) * cell; y = lo[1] + (y / n) * cell; z = lo[2] + (z / n) * cell;
    for (let i = 0; i < 2; i++) { const [gx, gy, gz] = slope(f, x, y, z).map((g) => g / 0.2), d = f(x, y, z) / (gx * gx + gy * gy + gz * gz || 1); x -= gx * d; y -= gy * d; z -= gz * d; }
    spot[at(a, b, c)] = pts.length / 3; pts.push(x, y, z); nor.push(...slope(f, x, y, z));
  }
  const quad = (a, b, c, d, out) => (out ? index.push(a, b, c, a, c, d) : index.push(a, c, b, a, d, c));
  for (let c = 1; c < nz - 1; c++) for (let b = 1; b < ny - 1; b++) for (let a = 1; a < nx - 1; a++) {
    const here = v[at(a, b, c)] < 0;
    if (here !== v[at(a + 1, b, c)] < 0) quad(spot[at(a, b - 1, c - 1)], spot[at(a, b, c - 1)], spot[at(a, b, c)], spot[at(a, b - 1, c)], here);
    if (here !== v[at(a, b + 1, c)] < 0) quad(spot[at(a - 1, b, c - 1)], spot[at(a - 1, b, c)], spot[at(a, b, c)], spot[at(a, b, c - 1)], here);
    if (here !== v[at(a, b, c + 1)] < 0) quad(spot[at(a - 1, b - 1, c)], spot[at(a, b - 1, c)], spot[at(a, b, c)], spot[at(a - 1, b, c)], here);
  }
  return k.mesh(pts, nor, null, index);
}

// Icing from a star nozzle: a rope whose ridges wind round it. `r` is how thick, or a function of 0..1 along it.
function pipe(k, points, r, { steps = 24, sides = 7, lobes = 0, twist = 3, deep = 0.17, closed = false } = {}) {
  const line = new THREE.CatmullRomCurve3(points.map((p) => V(...p)), closed, 'centripetal'), n = k.cuts(steps, closed ? 8 : 4), m = k.cuts(sides, 4), { normals, binormals } = line.computeFrenetFrames(n, closed), at = list(n + 1, (_, t) => line.getPointAt(t)), ridge = k.q > 0.4 ? deep : 0, size = typeof r === 'function' ? r : () => r;
  // Open ends are drawn together.
  const shut = (t) => (closed ? 1 : Math.sqrt(Math.min(1, t * n * 0.5, (1 - t) * n * 0.5)));
  return k.sheet(m, n, (i, j) => { const t = j / n, a = (i / m) * TAU, w = size(t) * shut(t) * (1 + ridge * Math.cos(a * lobes + t * twist * TAU)), c = Math.cos(a) * w, s = Math.sin(a) * w, p = at[j], N = normals[j], B = binormals[j]; return [p.x + N.x * c + B.x * s, p.y + N.y * c + B.y * s, p.z + N.z * c + B.z * s]; }, { wrap: true });
}
// Thick in the first third and thin at the tip, for whiskers.
const taper = (thick, tip = 0.22) => (t) => thick * (t < 0.3 ? 0.72 + 0.28 * Math.sin((t / 0.3) * Math.PI * 0.5) : lerp(1, tip, ((t - 0.3) / 0.7) ** 1.25));

// Half his width, half his depth and the middle of that, at each height.
const GIRTH = [[-16, 30, 13, -3], [-2, 39, 16, -3], [14, 45, 18, -3], [30, 46.5, 18, -3.2], [46, 45, 17, -3.6], [60, 42, 15.8, -4], [72, 37, 14, -4.2], [80, 29, 11.6, -4.2], [86, 18, 8, -4], [89, 0, 0, -4]], ROUND = 2.7;
const belly = (x, y) => { const [w, d, z] = along(GIRTH, y); return z + d * Math.max(0, 1 - Math.abs(x / w) ** ROUND) ** (1 / ROUND); };
// From the hips up he follows his chest more and more.
const waist = (x, y) => ['hips', 'chest', smoothstep(0, 56, y)];

const headAt = (x, y, z) => {
  const u = Math.abs(x);
  let d = egg(x, y - 115, z + 1, 28.5, 28.5, 21);
  d = soft(d, egg(u - 14.5, y - 104, z - 3, 15.5, 13.5, 15.5), 8);   // jowls
  d = soft(d, egg(x, y - 96, z - 5, 13, 9, 12.5), 8);                 // chin
  return soft(d, egg(u - 9.5, y - 129, z - 8, 10.5, 4.6, 9), 6);      // the ledge his brows sit on
};
const face = (x, y, out = 0) => [x, y, edge(headAt, x, y, 2, 50) + out];

const fistAt = (x, y, z) => {
  const r = Math.hypot(x, z);
  let d = egg(x - 2, y, z + 8.5, 9, 11.5, 7);
  for (const h of [-6.7, 0, 6.7]) d = soft(d, Math.hypot(r - 7.4, y - h) - 3.35, 1.3);
  return d;
};

// Round part of a ball that looks along z.
const cap = (k, r, half) => { const n = k.cuts(22, 9), m = k.cuts(3, 1); return k.sheet(n, m, (i, j) => { const a = (i / n) * TAU, b = half * (1 - j / m); return [Math.cos(a) * Math.sin(b) * r, Math.sin(a) * Math.sin(b) * r, Math.cos(b) * r]; }, { wrap: true }); };
// A ruff round something that runs along x.
const ruff = (k, x, y, z, r, thick, waves, deep, phase) => pipe(k, list(waves * 4 + 1, (_, t) => [x + deep * Math.cos(t * waves * TAU + phase), y + r * Math.cos(t * TAU), z + r * Math.sin(t * TAU)]).slice(0, -1), thick, { steps: waves * 5, sides: 5, closed: true });

// The sun is strong here, so his icing is a shade darker than milk: pure white would lose its ridges.
const ICING = [0.78, 0.72, 0.675], VELVET = [0.19, 0.008, 0.052], LINING = [0.66, 0.12, 0.29], EYES = [0.05, 0.46, 0.38], MAW = [0.085, 0.010, 0.026], TONGUE = [0.86, 0.24, 0.34];
const LIMB = [[-10, 8], [0, 9], [16, 9.1], [36, 8.8], [52, 8.7], [62, 8.1], [74, 7.6], [88, 7], [96, 6.3], [99, 4.5]];

function limb(k, [x, y, z], e, upper, fore, [up, mid, low, end]) {
  const all = upper + fore, r = (a) => along(LIMB, a < upper ? (a / upper) * 52 : 52 + ((a - upper) / fore) * 44)[0], n = k.cuts(18, 7), m = k.cuts(28, 11), rich = k.q > 0.4;
  const tie = (px) => { const a = (px - x) * e; return a < upper ? [up, mid, smoothstep(upper - 13, upper, a)] : a < upper + 13 ? [mid, low, smoothstep(upper, upper + 13, a)] : [low, end, smoothstep(all - 9, all, a)]; };
  k.at(x, y, z, { scale: [e, 1, 1] }, () => {
    k.on(tie, () => {
      k.paint(M.COOKIE, GINGER).sheet(n, m, (i, j) => { const a = lerp(-9, all + 2.6, j / m), t = (i / n) * TAU, w = r(a); return [a, Math.cos(t) * w, Math.sin(t) * w]; }, { wrap: true });
      // Icing along both edges, the way gingerbread men have it, and two bands of zigzag.
      for (const s of [-1, 1]) pipe(k.paint(M.CREAM, ICING), list(40, (i, t) => { const a = lerp(14, all - 9, t); return [a, s * (r(a) + 0.15), 1.7 * Math.sin(i * 1.5)]; }), 0.85, { steps: rich ? 58 : 44, sides: 4 });
      if (rich) for (const a of [upper * 0.62, upper + fore * 0.52]) ruff(k, a, 0, 0, r(a) + 0.1, 0.8, 7, 2.1, 0);
      if (rich) ruff(k, all - 5, 0, 0, 7.2, 1.55, 9, 1.0, 0);
      ruff(k, all - 2.6, 0, 0, 7.2, 1.55, 9, 1.0, Math.PI);
      ruff(k, 12.6, 0, 0, 9.6, 1.9, 9, 1.4, 0);
    });
  });
  // The puffed sleeve is a pleated ball round the joint, so it fits however the arm turns.
  k.on('chest', () => k.at(x, y, z, {}, () => {
    const pn = k.cuts(60, 14), pm = k.cuts(12, 5);
    k.paint(M.STRIPE, [0.44, 0.012, 0.12], 2).sheet(pn, pm, (i, j) => { const a = Math.PI * (1 - j / pm), b = (i / pn) * TAU, w = 13.2 * (rich ? 1 + 0.055 * Math.sin(a) * Math.cos(b * 10) : 1); return [Math.cos(a) * 12.6, Math.sin(a) * Math.cos(b) * w, Math.sin(a) * Math.sin(b) * w]; }, { wrap: true, uv: (i) => [(i / pn) * 10 - 0.27, 0] });
  }));
}

function hand(k, cell) {
  const [x, y, z] = JOINTS.handL, from = k.count, on = (px, py, s, out = 0) => [px, py, edge(handAt, px, py, 0, s * 12) + s * out];
  k.on('handL', () => k.at(x, y, z, {}, () => {
    hide(k.paint(M.COOKIE, GINGER), handAt, [-HAND.long - 1, -HAND.wide - 4, -HAND.deep - 4], [HAND.long + 4, HAND.wide + 4, HAND.deep + 4], cell(1.5));
    // Icing round the rim on both sides, a swirl in the palm, nails and knuckles on the back.
    const rim = trace((a, b) => handAt(a, b, 0), -2.6, -16, -12, 2.2, 110);
    for (const s of [-1, 1]) pipe(k.paint(M.CREAM, ICING), rim.map(([a, b]) => on(a, b, s, -0.3)), 0.85, { steps: rim.length * 1.15, sides: 4, closed: true });
    pipe(k, list(34, (_, t) => { const a = t * 2.4 * TAU, r = 0.6 + 6.8 * t; return on(-6.6 + Math.cos(a) * r, -3.2 + Math.sin(a) * r, 1, -0.4); }), 0.95, { steps: 56, sides: 6 });
    for (const [a, b, turn] of [[21.2, 12, 0.32], [22.3, -0.7, 0.08], [19.4, -12.4, -0.09], [-7, 13.4, 1]]) k.paint(M.GLAZE, ROSE).at(...on(a, b, -1, -0.35), { roll: turn, scale: [3.4, 2.9, 1] }, () => k.ball(1, { sides: 12, rows: 6 }));
    if (k.q > 0.35) for (const b of [5.8, -2.5, -11.1]) k.paint(M.CREAM, ICING).at(...on(2.4, b, -1, 0), { scale: [2.5, 2.5, 1.2] }, () => k.ball(1, { sides: 10, rows: 6 }));
    // A ring fit for a king.
    k.paint(M.GOLD, GILT).at(11, -1.7, 0.3, { yaw: Math.PI / 2 }, () => k.hoop(5.1, 1, { around: 22, sides: 7 }));
    k.paint(M.SUGAR, MINT).at(11, -1.7, -4.9, { scale: [2.7, 2.7, 2.1] }, () => k.ball(1, { sides: 12, rows: 8 }));
  }));
  // Icing and dough do not read their uv. On the hand it says where on the palm a corner is, for the heat.
  for (let i = from; i < k.count; i++) { k.uv[i * 2] = 1000 + k.pos[i * 3] - x; k.uv[i * 2 + 1] = k.pos[i * 3 + 1] - y; }
}

function head(k, cell) {
  const dough = () => k.paint(M.COOKIE, GINGER), ice = () => k.paint(M.CREAM, ICING), both = (build) => { build(1); build(-1); };
  k.on('head', () => {
    hide(dough(), headAt, [-33, 82, -25], [33, 147, 29], cell(2.35));
    k.paint(M.SUGAR, PINK).at(0, 112, 23, { scale: [1.18, 0.96, 1.05] }, () => k.ball(6.1, { sides: 22, rows: 13 }));
    both((e) => {
      const cheek = face(e * 19.5, 109.5);
      k.paint(M.CREAM, ROSE).at(...cheek, { ...toward(slope(headAt, ...cheek)), scale: [6.4, 1.5, 5.4] }, () => k.ball(1, { sides: 18, rows: 7 }));
      // Bags under his eyes.
      pipe(dough(), [face(e * 3.6, 113.6, 0.2), face(e * 8, 110.9, 0.8), face(e * 14, 111.2, 0.6), face(e * 18.6, 115, 0)], 1.9, { steps: 14, sides: 8 });
      // The moustache, curled at the tips.
      pipe(ice(), [[e * 0.6, 105.6, 25.4], [e * 6, 106.6, 26.4], [e * 12.5, 104, 25.6], [e * 19.5, 101.6, 22.4], [e * 26.4, 103.6, 17], [e * 30.4, 109, 14], [e * 28.4, 113.8, 14.8], [e * 24.2, 113, 18], [e * 23.8, 109.6, 19.6]], (t) => along([[0, 2.2], [0.2, 4.3], [0.45, 3.7], [0.7, 2.5], [1, 0.9]], t)[0], { steps: 32, sides: 20, lobes: 5, twist: 4, deep: 0.22 });
      // Rolls of icing down the side of his head, like a judge's wig.
      for (const [y, z, r, x] of [[129.5, -1, 5.4, 22.6], [118.4, -4, 6.3, 28], [106.4, -5, 6, 29.6]]) pipe(ice(), list(22, (_, t) => { const a = t * 2.15 * TAU, w = r * (1 - t * 0.86); return [e * (x + t * 3), y + Math.cos(a) * w, z + Math.sin(a) * w]; }), (t) => lerp(2.5, 1.5, t), { steps: 32, sides: 6 });
    });
    // And down the back.
    const n = k.cuts(36, 10), m = k.cuts(10, 5);
    ice().sheet(n, m, (i, j) => { const t = 1 - (2 * i) / n, y = lerp(94, 141, j / m), a = t * 1.7, w = 1 + 0.05 * Math.cos(t * 21), r = Math.sqrt(Math.max(0, 1 - ((y - 115) / 29) ** 2)); return [Math.sin(a) * Math.max(r * 28.5, y < 112 ? 25 : 0) * w * 1.05, y, -1 - Math.cos(a) * (r * 21 + 2.4) * w]; });
  });
  both((e) => {
    const s = e > 0 ? 'L' : 'R', [, y, z] = EYE, x = e * EYE[0];
    k.on(`eye${s}`, () => k.at(x, y, z, {}, () => {
      k.paint(M.GLAZE, [0.97, 0.95, 0.91]).ball(8.8, { sides: 22, rows: 14 });
      cap(k.paint(M.GLAZE, EYES), 8.95, 0.60); cap(k.paint(M.CHOC, [0.02, 0.008, 0.006]), 9.1, 0.38);
      k.at(0, 0, 0, { yaw: 0.24, pitch: -0.26 }, () => cap(k.paint(M.GLOW, [1, 1, 1], 2), 9.25, 0.13)); k.at(0, 0, 0, { yaw: -0.22, pitch: 0.2 }, () => cap(k, 9.2, 0.06));
    }));
    k.on(`lid${s}`, () => k.at(x, y, z, {}, () => {
      dough().lathe(list(k.cuts(9, 4) + 1, (_, t) => { const a = lerp(-0.12, Math.PI / 2, t); return [t < 1 ? Math.cos(a) * 9.8 : 0, Math.sin(a) * 9.8]; }), { sides: 26 });
      pipe(k.paint(M.CHOC, DARK), list(9, (_, t) => { const a = lerp(-0.1, Math.PI + 0.1, t); return [Math.cos(a) * 9.75, -1.2, Math.sin(a) * 9.75]; }), 0.62, { steps: 20, sides: 6 });
    }));
    // Shut in a laugh. These wait inside his head.
    k.on('smile', () => pipe(k.paint(M.CHOC, DARK), list(9, (_, t) => { const a = lerp(2.95, 0.19, t), dx = Math.cos(a) * 6.8, dy = Math.sin(a) * 5.4 - 2.4; return [x + dx, y + dy, z + Math.sqrt(10.6 ** 2 - dx * dx - dy * dy)]; }), 1.35, { steps: 18, sides: 8 }));
    k.on(`brow${s}`, () => pipe(ice(), [face(e * 2.6, 130.6, 2.4), face(e * 8, 133.4, 2.9), face(e * 14.4, 134, 3.3), face(e * 20.4, 131.4, 3.6), [e * 25.4, 127, 13]], (t) => along([[0, 2.4], [0.35, 3.7], [0.7, 3], [1, 1.1]], t)[0], { steps: 16, sides: 15, lobes: 5, twist: 2.4, deep: 0.2 }));
  });
  // The mouth is built wide open and squeezed shut by its bone.
  k.on('mouth', () => {
    const n = k.cuts(20, 8), m = k.cuts(8, 4), wide = (v) => 10.8 * Math.max(0, 1 - Math.abs(2 * v - 1.06) ** 2.4) ** 0.45;
    k.paint(M.CHOC, MAW).sheet(n, m, (i, j) => { const v = j / m, y = lerp(88.6, 100.6, v); return face(((2 * i) / n - 1) * wide(v), y, 0.35); });
    k.paint(M.GLAZE, TONGUE).at(...face(0, 91.6, 0.2), { scale: [5.8, 2.5, 1.7] }, () => k.ball(1, { sides: 18, rows: 8 }));
    // One of them is gold and one is gone.
    for (const [i, x] of [-7.6, -4.6, -1.5, 1.6, 4.7, 7.6].entries()) if (i !== 4) k.paint(i === 1 ? M.GOLD : M.GLAZE, i === 1 ? GILT : [0.96, 0.93, 0.86]).at(...face(x, 98.3, 0.7), { yaw: x * 0.03 }, () => k.brick(2.8, i === 0 || i === 5 ? 3 : 3.9, 1.5, { round: k.q > 0.35 ? 0.7 : 0 }));
    k.paint(M.GLAZE, [0.96, 0.93, 0.86]).at(...face(3.4, 90.4, 1.2), {}, () => k.brick(2.5, 2.6, 1.3, { round: k.q > 0.35 ? 0.6 : 0 }));
    pipe(dough(), list(9, (_, t) => { const a = lerp(3.3, 6.12, t); return face(Math.cos(a) * 11.1, 94.6 + Math.sin(a) * 6.4, 0.6); }), 1.35, { steps: 18, sides: 8 });
  });
  k.on('jaw', () => {
    pipe(ice(), [[0, 90.5, 18.6], [0, 84, 21.6], [0, 76.4, 21], [1.4, 71, 20], [4.6, 72, 21], [3.6, 75, 22.6]], taper(6.4, 0.2), { steps: 24, sides: 18, lobes: 6, twist: 3, deep: 0.22 });
    both((e) => {
      for (const [r, ...p] of [
        [5.4, [5.4, 91.6, 18.4], [8.4, 85, 19.8], [10, 79, 19.4], [14, 75.8, 18.8], [16.6, 79, 19.4], [14.2, 81.4, 21]],
        [5.2, [13, 94.6, 16.6], [17.4, 88.6, 17], [19.4, 83, 16.6], [23.8, 80.2, 16], [26.2, 83.6, 16.6], [23.6, 86, 18.2]],
        [4.8, [20.4, 99.4, 13.4], [24.8, 94, 13], [27, 88.8, 12.4], [31.4, 86.6, 11.6], [33.4, 90, 12], [30.8, 92, 13.6]],
        [4.3, [26, 107, 8.4], [29, 101.6, 6.4], [31, 96.6, 5.4], [35, 95, 4.6], [36.4, 98.4, 5.2], [33.8, 100, 6.8]],
      ]) pipe(ice(), p.map(([x, y, z]) => [e * x, y, z]), taper(r, 0.2), { steps: 18, sides: 15, lobes: 5, twist: 3, deep: 0.22 });
    });
  });
}

function crown(k) {
  k.on('crown', () => k.at(0, 136, -3, { scale: [1, 1, 0.86] }, () => {
    const n = k.cuts(70, 28), m = k.cuts(4, 2), peaks = 7, tall = (a) => 7.6 + 12.6 * Math.abs(Math.cos((a * peaks) / 2)) ** 1.7, wide = (y) => 18.6 + 4.6 * (y / 20) ** 1.5;
    pipe(k.paint(M.CREAM, ICING), list(17, (_, t) => [Math.sin(t * TAU) * 19, 0.4, Math.cos(t * TAU) * 19]).slice(0, -1), 3.4, { steps: 44, sides: 14, lobes: 5, twist: 9, closed: true });
    // Up the outside, over the points and down the inside.
    k.paint(M.GOLD, GILT).sheet(n, m * 2 + 1, (i, j) => { const a = (i / n) * TAU, inner = j > m, y = 1.5 + (tall(a) * (inner ? m * 2 + 1 - j : j)) / m, r = wide(y) - (inner ? 1.1 : 0); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, { wrap: true });
    k.paint(M.CREAM, VELVET).at(0, 5, 0, { scale: [17.6, 11.5, 17.6] }, () => k.ball(1, { sides: 20, rows: 8 }));
    // Whipped cream and a cherry on top.
    k.paint(M.CREAM, ICING).at(0, 14.6, 0, {}, () => k.rosette(7.4, 8.4, { lobes: 5 }));
    k.paint(M.GLAZE, PINK).at(0, 23.4, 0, {}, () => k.ball(2.7, { sides: 14, rows: 8 }));
    [LEMON, MINT, LILAC, TANGERINE, PINK, MINT, LILAC].forEach((tint, i) => {
      const a = (i / peaks) * TAU, y = 1.5 + tall(a), r = wide(y);
      k.paint(M.SUGAR, tint).at(Math.sin(a) * r, y + 0.6, Math.cos(a) * r, {}, () => k.ball(2.7, { sides: 12, rows: 8 }));
      if (k.q > 0.35 || i === 0) k.at(Math.sin(a) * wide(7.6), 7.6, Math.cos(a) * wide(7.6), { yaw: a, scale: [3.1, 3.1, 2.8] }, () => k.ball(1, { sides: 12, rows: 8 }));
    });
  }));
}

function figure(q) {
  const k = new Dough({ q }), cell = (fine) => fine / q ** 0.74, ice = () => k.paint(M.CREAM, ICING);
  k.on(waist, () => {
    const n = k.cuts(44, 16), m = k.cuts(20, 8), bow = (v) => Math.sign(v) * Math.abs(v) ** (2 / ROUND);
    k.paint(M.COOKIE, GINGER).sheet(n, m, (i, j) => { const a = (i / n) * TAU, y = -16 + 105 * (1 - (1 - j / m) ** 1.5), [w, d, z] = along(GIRTH, y); return [bow(Math.sin(a)) * w, y, z + bow(Math.cos(a)) * d]; }, { wrap: true });
    // Icing down both edges, a wave across the belly and three gumdrops as big as cars.
    for (const e of [-1, 1]) pipe(ice(), list(30, (i, t) => { const y = lerp(2, 74, t), x = along(GIRTH, y)[0] * 0.86 + Math.sin(i * 1.45) * 1.1; return [e * x, y, belly(x, y) + 0.1]; }), 1.25, { steps: 62, sides: 5 });
    pipe(ice(), list(40, (i, t) => { const x = lerp(-37, 37, t), y = 11 + Math.sin(i * 1.45) * 2; return [x, y, belly(x, y) + 0.1]; }), 1.2, { steps: 76, sides: 5 });
    [[60, MINT], [43, LEMON], [26, LILAC]].forEach(([y, tint]) => { ice(); if (k.q > 0.35) pipe(k, list(13, (_, t) => { const a = t * TAU, x = Math.cos(a) * 5.2, h = y + Math.sin(a) * 5.2; return [x, h, belly(x, h)]; }).slice(0, -1), 1, { steps: 24, sides: 5, closed: true }); k.paint(M.SUGAR, tint).at(0, y, belly(0, y) - 0.6, { pitch: Math.PI / 2 }, () => k.gumdrop(5, 4.9, { sides: 18 })); });
    // Braids of icing from every button, as on a royal coat.
    if (k.q > 0.35) for (const y of [60, 43, 26]) for (const e of [-1, 1]) pipe(ice(), [[6.6, 0], [13, 1.3], [20, 0.2], [25.6, 2.4], [25.4, 6.2], [21.6, 6.4], [21.2, 4]].map(([x, h]) => [e * x, y + h, belly(x, y + h) + 0.2]), (t) => lerp(1.15, 0.8, t), { steps: 26, sides: 5 });
    // The cape hangs from his shoulders and opens toward the hem. It has a lining, because you see that from the front.
    const cape = (t, v, out = 0) => { const a = t * 1.6, f = 1 + 0.075 * (1 - v) ** 0.8 * Math.cos(t * 20), w = lerp(63, 36, v ** 0.75) * f + out, d = lerp(33, 17, v ** 0.7) * f + out; return [Math.sin(a) * w, lerp(-12, 87, v), -4 - Math.cos(a) * d]; }, cn = k.cuts(50, 16), cm = k.cuts(10, 3);
    k.paint(M.CREAM, VELVET).sheet(cn, cm, (i, j) => cape(1 - (2 * i) / cn, j / cm));
    k.paint(M.CREAM, LINING).sheet(cn, cm, (i, j) => cape((2 * i) / cn - 1, j / cm, -0.7));
    for (const e of [-1, 1]) pipe(ice(), list(9, (_, t) => cape(e, t)), 2.7, { steps: 30, sides: 9, lobes: 3, twist: 9 });
    pipe(ice(), list(31, (_, t) => cape(2 * t - 1, 0)), 2.7, { steps: 50, sides: 6 });
  });
  limb(k, LEFT, 1, ARM.upper, ARM.fore, ['upperL', 'elbowL', 'foreL', 'wristL']);
  limb(k, RIGHT, -1, REACH.upper, REACH.fore, ['upperR', 'elbowR', 'foreR', 'foreR']);
  // Ermine is whipped cream with drops of chocolate in it.
  k.on('chest', () => {
    const ring = [[0, 73, 12.6], [-17, 78, 12], [-32, 86, 5], [-34.5, 89, -7], [-20, 92, -18], [0, 93, -21], [20, 92, -18], [34.5, 89, -7], [32, 86, 5], [17, 78, 12]], line = new THREE.CatmullRomCurve3(ring.map((p) => V(...p)), true, 'centripetal');
    pipe(ice(), ring, 6.9, { steps: 66, sides: 16, lobes: 5, twist: 12, deep: 0.10, closed: true });
    if (k.q > 0.4) for (let i = 0; i < 16; i++) { const p = line.getPointAt((i + 0.5) / 16), out = [p.x * 0.9, i % 2 ? 9 : 26, p.z + 4], l = Math.hypot(...out); k.paint(M.CHOC, DARK).at(p.x + (out[0] / l) * 6.6, p.y + (out[1] / l) * 6.6, p.z + (out[2] / l) * 6.6, toward(out), () => k.lathe([[1.1, -0.4], [1.4, 0.9], [0.8, 2.3], [0, 3.2]], { sides: 8 })); }
  });
  hand(k, cell);
  head(k, cell);
  crown(k);
  // A candy cane for a sceptre, and the fist round it.
  k.on('staff', () => k.at(STAFF[0], 0, STAFF[1], {}, () => {
    const top = 104, r = 12.5;
    k.cane([[0, KING.floor + 5, 0], [0, 20, 0], [0, 48, 0], [0, 76, 0], [0, top - 8, 0], ...list(9, (_, t) => { const a = t * 3.5; return [-r + Math.cos(a) * r, top + Math.sin(a) * r, 0]; })], 4.7, { tint: BERRY, pitch: 17, steps: 46, sides: 12 });
    k.paint(M.GOLD, GILT).at(0, KING.floor, 0, {}, () => k.lathe([[0, 0], [6.4, 0], [6.8, 2.6], [6, 5], [4.6, 5.6]], { sides: 18 }));
    if (k.q > 0.35) for (const h of [GRIP + 13.6, GRIP - 13.8]) k.at(0, h, 0, { pitch: Math.PI / 2 }, () => k.hoop(4.9, 1.25, { around: 18, sides: 7 }));
    k.at(0, GRIP, 0, {}, () => {
      hide(k.paint(M.COOKIE, GINGER), fistAt, [-13, -14, -18], [14, 14, 13], cell(2.0));
      if (k.q > 0.35) for (const h of [-6.7, 0, 6.7]) k.paint(M.GLAZE, ROSE).at(-6.6, h, 7.6, { yaw: -0.72, scale: [2.4, 2.2, 0.9] }, () => k.ball(1, { sides: 10, rows: 6 }));
    });
  }));
  return k.geometry();
}

// ---- how he looks ----

// The palm heats from its middle out. x is how hot, y the pulse and z a flash.
const heat = { uHeat: { value: new THREE.Vector3() } };
surfaces.candyKing = recipe({
  uniforms: heat, pars: 'uniform vec3 uHeat;',
  more: /* glsl */ `
  if (vS.x > 500.0) {
    float away = length(vec2(vS.x - 995.0, vS.y + 2.0) * vec2(0.034, 0.050)), hot = uHeat.x * smoothstep(uHeat.x * 2.0, uHeat.x * 2.0 - 0.9, away); vec3 warm = mix(vec3(1.0, 0.16, 0.34), vec3(1.0, 0.56, 0.12), clamp(1.25 * hot - 0.62 * away, 0.0, 1.0));
    col = mix(col, warm * (0.55 + dot(col, vec3(0.5))), hot * 0.7); glow += warm * hot * (0.44 + 0.36 * uHeat.y) * (0.35 + 0.65 * smoothstep(0.1, 1.5, dot(col, vec3(1.0)))) + vec3(1.0, 0.72, 0.60) * uHeat.z * 0.6;
  }`,
});

// Sugar on the air is both light and white, so colours come multiplied and alpha says how much they cover.
const airy = (o) => ({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...o });
const HALF = EVERY / 2, STRIP = 76, NEAR = 130;

// The way the hand goes, worked out from the arm itself: its angle at both ends, the strip it sweeps, and when and where it
// passes the middle.
function course(back) {
  const pose = makePose(), start = (back ? HALF : 0) + WIND, seen = list(241, (_, t) => { const p = armAt(start + t * (SWING - 1e-4), pose); return { angle: p.angle, at: p.palm.clone(), up: p.thumb.clone(), since: WIND + t * SWING }; }), from = seen[0].angle, to = seen.at(-1).angle, half = (a) => seen.findIndex((s) => (s.angle - a) * (to - from) >= 0);
  const strip = list(STRIP + 1, (_, t) => { const i = Math.max(0, half(lerp(from, to, t))), s = seen[i]; return [-1, 1].map((v) => s.at.clone().addScaledVector(s.up, v * (HAND.wide - 0.5))); });
  const mid = seen[half(0.14)];
  return { from, to, strip, pass: mid.since, at: mid.at, way: V(Math.cos(mid.angle), 0, -Math.sin(mid.angle)).multiplyScalar(Math.sign(to - from)) };
}

const AIR_VERTEX = /* glsl */ `attribute vec3 aBack, aQ; uniform float uSide; uniform vec4 uPop; uniform vec3 uWay; varying vec3 vQ, vP;
void main() {
  vQ = aQ; vP = uSide > 0.5 ? aBack : position;
  if (aQ.z > 0.5) { float a = aQ.x * 6.28319, k = 1.0 - pow(1.0 - clamp(uPop.w / 0.55, 0.0, 1.0), 2.6); vP = uPop.xyz + (uWay * cos(a) + vec3(0.0, sin(a), 0.0)) * mix(0.74, 1.0, aQ.y) * (9.0 + 50.0 * k); }
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
// uTell: how far it has filled, how strong, where the hand is on it and how strong its streak.
const AIR_FRAGMENT = (lamps) => /* glsl */ `uniform vec4 uTell, uPop, uPalm; uniform vec3 uHeat; uniform float uRun; uniform vec3 uLamps[${lamps}]; varying vec3 vQ, vP;
void main() {
  vec3 c; float cover;
  if (vQ.z > 0.5) { float k = pow(sin(vQ.y * 3.14159), 1.6) * pow(1.0 - clamp(uPop.w / 0.55, 0.0, 1.0), 1.3); c = vec3(1.0, 0.86, 0.90) * k * 0.9; cover = k * 0.35; }
  else {
    // Arrowheads the way the hand will go, between two white lines. They turn from pale to raspberry as the moment comes.
    float t = vQ.x, v = abs(vQ.y), full = smoothstep(uTell.x + 0.008, uTell.x - 0.008, t), f = fract(t * 10.0 + v * 0.44 - uRun), ends = uTell.y * smoothstep(0.0, 0.04, t) * smoothstep(1.0, 0.96, t);
    float bar = smoothstep(0.0, 0.03, f) * smoothstep(0.58, 0.55, f) * smoothstep(0.86, 0.83, v) * mix(0.32, 0.66, full) * ends, line = max(smoothstep(0.895, 0.92, v) * mix(0.45, 0.9, full), exp(-abs(t - uTell.x) * 52.0)) * ends;
    float d = uTell.z - t, tail = step(0.0, d) * exp(-d * 5.0) * (0.60 + 0.40 * sin(vQ.y * 19.0 + 1.5 * sin(t * 23.0))) * (1.0 - v * v * v) * uTell.w;
    // Nothing of it in front of the hand itself, wherever you look from.
    float free = smoothstep(21.0, 33.0, length(cross(normalize(vP - cameraPosition), uPalm.xyz - cameraPosition))); bar *= free; line *= free;
    c = mix(vec3(1.0, 0.50, 0.64), vec3(0.98, 0.035, 0.27) * (0.85 + 0.75 * uHeat.y), full) * bar * (1.0 - line) + vec3(1.15, 1.0, 0.94) * line + vec3(1.1, 0.92, 0.92) * tail; cover = bar * (1.0 - line) + line + tail * 0.6;
  }
  // Lanterns, and whoever flies right through it, keep a clear view.
  float k = smoothstep(9.0, 34.0, distance(vP, cameraPosition));
  for (int i = 0; i < ${lamps}; i++) k *= 0.15 + 0.85 * smoothstep(5.0, 15.0, distance(vP, uLamps[i]));
  gl_FragColor = vec4(c, min(cover, 1.0)) * k;
}`;
const DUST_VERTEX = /* glsl */ `attribute vec4 aSeed; uniform vec4 uPalm, uPop, uHead; uniform vec3 uWay, uHeat, uClock; uniform float uRun; varying vec2 vQ; varying vec4 vC; varying float vStar;
void main() {
  vec3 p, dir = normalize(aSeed.xyz - 0.5); float size, a = uPop.w; vQ = position.xy; vStar = 1.0;
  if (aSeed.w < 0.0) {
    // The burst of light behind the hand.
    p = uPalm.xyz; size = (30.0 + 20.0 * uPalm.w + 9.0 * uHeat.y) * (1.0 + 0.8 * smoothstep(110.0, 380.0, distance(p, cameraPosition))); vStar = 3.0; vC = vec4(1.30, 0.44, 0.06, 0.92) * uPalm.w * (0.72 + 0.28 * uHeat.y);
  } else if (aSeed.w < 0.40) {
    // Sparks of sugar fly into the palm as it heats.
    float f = fract(aSeed.x * 7.0 + aSeed.w * 13.0 + uRun * 0.55), out1 = (1.0 - f) * (1.0 - f);
    p = uPalm.xyz + dir * vec3(1.5, 1.0, 1.0) * (6.0 + out1 * 36.0); size = (1.3 + 1.9 * aSeed.y) * sin(f * 3.14159); vC = vec4(1.6, 1.1, 0.75, 0.35) * uPalm.w;
  } else if (aSeed.w < 0.50) {
    // Steam out of his ears.
    float e = aSeed.x < 0.5 ? -1.0 : 1.0, f = fract(aSeed.y * 5.0 + uClock.x * 1.5); vStar = 0.0; p = uHead.xyz + vec3(e * (27.0 + 30.0 * f), 7.0 + 18.0 * f * f, -3.0) + dir * 6.0 * f; size = 3.0 + 8.0 * f; vC = vec4(1.0, 0.96, 0.95, 0.95) * 0.62 * uHead.w * sin(f * 3.14159);
  } else if (aSeed.w < 0.82) {
    // A puff of icing sugar where the hand went by.
    float go = 1.0 - exp(-a * (2.0 + 2.5 * aSeed.x)); vStar = 0.0; p = uPop.xyz + uWay * (go * (10.0 + 40.0 * aSeed.y) - 8.0) + dir * vec3(8.0, 9.0, 16.0) * (0.4 + go) + vec3(0.0, 3.0 * go, 0.0); size = 2.5 + (5.0 + 7.0 * aSeed.z) * go;
    vC = vec4(1.0, 0.92, 0.94, 0.85) * 0.34 * smoothstep(0.0, 0.05, a) * pow(1.0 - clamp(a / 1.1, 0.0, 1.0), 1.5);
  } else {
    // Crumbs.
    float go = 1.0 - exp(-a * 1.6); vStar = 2.0; p = uPop.xyz + uWay * go * (20.0 + 64.0 * aSeed.y) + dir * vec3(6.0, 10.0, 14.0) * (0.5 + go) + vec3(0.0, 12.0 * a - 26.0 * a * a, 0.0); size = 0.30 + 0.60 * aSeed.z; vC = vec4(0.66, 0.31, 0.11, 1.0) * step(0.0, a) * step(a, 1.3);
  }
  vec4 mv = viewMatrix * vec4(p, 1.0); vC *= smoothstep(5.0, 26.0, -mv.z); size = max(size, -mv.z * 0.0022 * step(0.5, vStar) * step(0.05, size)); if (vStar > 2.5) mv.xyz += normalize(mv.xyz) * 20.0; mv.xy += position.xy * size;
  gl_Position = vC.a > 0.002 ? projectionMatrix * mv : vec4(0.0, 0.0, 9.0, 1.0);
}`;
const DUST_FRAGMENT = /* glsl */ `uniform vec3 uClock; varying vec2 vQ; varying vec4 vC; varying float vStar;
void main() {
  float r = dot(vQ, vQ), k; if (r > 1.0) discard;
  if (vStar > 2.5) k = (1.0 - r) * (0.22 + 0.55 * (1.0 - r) + 0.55 * smoothstep(-0.25, 0.35, cos(atan(vQ.y, vQ.x) * 12.0 + uClock.x * 1.6))); else if (vStar > 1.5) k = 1.0; else if (vStar > 0.5) { vec2 q = abs(vQ); k = smoothstep(0.42, 0.0, q.x + q.y * 7.0) + smoothstep(0.42, 0.0, q.y + q.x * 7.0) + exp(-r * 16.0); k = min(k, 1.0) + smoothstep(1.0, 0.0, q.x * 9.0 + q.y) * 0.7 + smoothstep(1.0, 0.0, q.y * 9.0 + q.x) * 0.7; } else k = (1.0 - r) * (1.0 - r);
  // Crumbs are lit from above.
  if (vStar > 1.5 && vStar < 2.5) gl_FragColor = vec4(vC.rgb * (0.82 + 0.34 * vQ.y), vC.a); else { gl_FragColor = vC * min(k, 1.4); gl_FragColor.a = min(gl_FragColor.a, 1.0); }
}`;

const HEAD = V(KING.x, 114, KING.z + 10), MIDDLE = new THREE.Sphere(V(KING.x + 14, 68, KING.z + 32), 152);
const _x = V(), _y = V(), _z = V(), _a = V(), _b = V(), _c = V(), _d = V(), _view = new THREE.Matrix4(), _frustum = new THREE.Frustum();

// Turns a bone so that what was built along x, or against it for e = -1, runs along `way` with its z toward `side`.
function aim(bone, at, way, side, e = 1) {
  _x.copy(way).multiplyScalar(e).normalize();
  _z.copy(side).addScaledVector(_x, -side.dot(_x)).normalize();
  bone.matrixWorld.makeBasis(_x, _y.crossVectors(_z, _x), _z).setPosition(at);
}

export class King {
  constructor(level) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.cuts = {};
    this.arm = makePose();
    this.clock = this.yaw = this.pitch = 0;
    // The bones are nobody's children in the scene: they are worked out here and only read by the picture.
    this.rig = new THREE.Object3D();
    this.rig.position.set(KING.x, 0, KING.z);
    this.bones = {};
    for (const [name, [x, y, z, parent]] of Object.entries(JOINTS)) {
      const bone = this.bones[name] = new THREE.Bone(), [a, b, c] = JOINTS[parent] ?? [0, 0, 0];
      bone.rotation.order = 'YXZ';
      bone.position.set(x - a, y - b, z - c);
      bone.home = bone.position.clone();
      if (parent || name === 'hips') (this.bones[parent] ?? this.rig).add(bone);
    }
    this.skeleton = new THREE.Skeleton(Object.values(this.bones), Object.values(JOINTS).map(([x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z)));
    this.body = new THREE.SkinnedMesh(undefined, candy('candyKing'));
    this.body.bind(this.skeleton, new THREE.Matrix4());
    this.body.boundingSphere = MIDDLE;
    this.body.matrixAutoUpdate = false;
    this.body.receiveShadow = true;
    this.body.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.root.add(this.body);
    this.courses = [course(false), course(true)];
    // He never hides a lantern behind his warning.
    const lamps = level.lanterns.map((l) => l.home).filter((p) => p.distanceTo(SHOULDER) < NEAR);
    this.uniforms = { ...ATMOS, ...heat, uTell: { value: new THREE.Vector4() }, uPop: { value: new THREE.Vector4(0, 0, 0, 9) }, uPalm: { value: new THREE.Vector4() }, uHead: { value: new THREE.Vector4(HEAD.x, HEAD.y + 4, HEAD.z - 10, 0) }, uWay: { value: V(1, 0, 0) }, uSide: { value: 0 }, uRun: { value: 0 }, uLamps: { value: lamps.length ? lamps : [V(0, -999, 0)] } };
    this.air = new THREE.Mesh(this.#strip(), new THREE.ShaderMaterial(airy({ uniforms: this.uniforms, vertexShader: AIR_VERTEX, fragmentShader: AIR_FRAGMENT(this.uniforms.uLamps.value.length) })));
    this.dust = new THREE.Mesh(this.#grains(), new THREE.ShaderMaterial(airy({ uniforms: this.uniforms, vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT })));
    for (const [i, m] of [this.air, this.dust].entries()) { m.frustumCulled = false; m.renderOrder = 4 + i; this.fx.add(m); }
  }

  // What the hand will sweep, once for each slap, and the ring that bursts when it goes by.
  #strip() {
    const g = new THREE.BufferGeometry(), fore = [], back = [], q = [], index = [], ring = 48;
    for (let i = 0; i <= STRIP; i++) for (const v of [0, 1]) { fore.push(...this.courses[0].strip[i][v].toArray()); back.push(...this.courses[1].strip[i][v].toArray()); q.push(i / STRIP, v * 2 - 1, 0); }
    for (let i = 0; i <= ring; i++) for (const v of [0, 1]) { fore.push(0, 0, 0); back.push(0, 0, 0); q.push(i / ring, v, 1); }
    for (let i = 0; i <= STRIP + ring; i++) if (i !== STRIP) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(fore, 3)); g.setAttribute('aBack', new THREE.Float32BufferAttribute(back, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(index);
    return g;
  }

  #grains() {
    const g = new THREE.InstancedBufferGeometry(), random = rng(31);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: 210 * 4 }, (_, i) => (i === 3 ? -1 : random())), 4));
    return g;
  }

  setQuality(q) {
    this.light = Boolean(q.light);
    for (const [name, cut] of this.light ? [['low', 0.3]] : [['near', 0.92], ['far', 0.42]]) this.cuts[name] ??= made(`king ${name}`, () => figure(cut));
    this.body.geometry = this.cuts[this.light ? 'low' : 'near'];
    this.body.castShadow = q.shadow > 0;
    this.dust.geometry.instanceCount = q.flat ? 50 : q.light ? 90 : 210;
  }

  update(dt, time, run, camera) {
    const slap = run.slaps?.[0], far = camera.position.distanceTo(MIDDLE.center);
    // The menu flies a plain run that knows no slaps, and after the finish he goes on without it.
    this.clock = !slap ? time : run.state === 'finished' ? this.clock + dt : run.time;
    this.body.visible = far < 1500;
    const seen = this.body.visible && _frustum.setFromProjectionMatrix(_view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(MIDDLE);
    this.fx.visible = seen;
    // His shadow may still fall where you look.
    if (!seen && !(this.body.visible && this.body.castShadow && far < 420)) return;
    if (!this.light) this.body.geometry = this.cuts[far < 430 ? 'near' : 'far'];
    this.#move(this.clock, dt, run.flight.position, slap);
    this.#warn(this.clock, far);
  }

  #move(t, dt, player, slap) {
    const { bones: b } = this, p = armAt(t, this.arm), { stage, k, index, angle } = p, wind = stage === 'wind', swing = stage === 'swing';
    const tense = wind ? smoothstep(0, 0.55, k) : swing ? 1 - smoothstep(0.02, 0.3, k) : 0, shout = swing ? smoothstep(0.02, 0.2, k) * (1 - smoothstep(0.72, 1, k)) : 0;
    const since = slap ? t - slap.hitAt : -1, laugh = since >= 0 ? smoothstep(0.1, 0.35, since) * (1 - smoothstep(2.1, 2.7, since)) : 0, shake = laugh * Math.sin(t * 24), shiver = wind ? 0.016 * smoothstep(0.5, 1, k) * Math.sin(t * 74) : 0;
    // Missed, and by a whisker too. He looks at his hand as if it were to blame.
    const missed = slap && !swing && slap.hit !== index - (wind ? 1 : 0) && player.distanceTo(SHOULDER) < 240, lost = missed ? (wind ? 1 - smoothstep(0.05, 0.4, k) : smoothstep(0, 0.35, k)) * (1 - laugh) : 0;
    // The sceptre comes up and lands with a thump while he rests.
    const lift = !wind && !swing ? 7.5 * smoothstep(0.02, 0.42, k) * (1 - smoothstep(0.50, 0.66, k) ** 2) : 0, jolt = !wind && !swing && k > 0.66 ? Math.sin(((k - 0.66) / 0.34) * Math.PI) : 0;

    // Head and eyes go after you. Once you are behind him he gives up.
    _a.copy(player).lerp(p.palm, lost).sub(HEAD);
    const turn = Math.atan2(_a.x, _a.z), sight = 1 - smoothstep(1.9, 2.5, Math.abs(turn)), ease = this.awake ? 1 - Math.exp(-dt * 8) : 1;
    this.awake = true;
    this.yaw += (turn * sight - this.yaw) * ease;
    this.pitch += (Math.atan2(_a.y, Math.hypot(_a.x, _a.z)) * sight - this.pitch) * ease;
    const yaw = clamp(this.yaw, -0.43, 0.43), pitch = clamp(this.pitch, -0.30, 0.22), twist = clamp((angle - 0.12) * 0.115, -0.165, 0.165), breath = Math.sin(t * 1.7);
    // Everything above the hips turns about his left shoulder, which has to stay where the arm begins.
    b.chest.rotation.set(-0.075 * tense + 0.07 * shout - 0.05 * laugh + 0.008 * breath, twist, 0.012 * Math.sin(t * 0.9) + 0.02 * shake);
    b.chest.scale.setScalar(1 + 0.007 * breath);
    b.head.rotation.set(-pitch - 0.12 * tense + 0.14 * shout - 0.32 * laugh + 0.05 * shake + 0.05 * jolt, yaw - twist + shiver, 0.17 * lost + 0.03 * Math.sin(t * 0.8) * (1 - tense) + shiver);
    const blink = Math.max(0, Math.sin(clamp((t % 3.3) / 0.17, 0, 1) * Math.PI)) * (1 - shout), open = 0.07 + 0.22 * tense + 1.22 * shout + laugh * (0.66 + 0.3 * Math.sin(t * 24)) + 0.14 * lost;
    for (const [e, side] of SIDES) {
      b[`eye${side}`].rotation.set(-clamp(this.pitch - pitch, -0.36, 0.34), clamp(this.yaw - yaw, -0.62, 0.62), 0);
      b[`lid${side}`].rotation.set(-0.52 + 0.20 * tense - 0.50 * shout + 1.5 * laugh + 1.42 * blink + lost * (e > 0 ? -0.35 : 0.28), 0, e * (0.20 + 0.20 * tense - 0.20 * laugh - 0.2 * lost));
      const brow = b[`brow${side}`];
      brow.rotation.z = e * (0.13 + 0.30 * tense + 0.18 * shout - 0.40 * laugh - 0.26 * lost);
      brow.position.copy(brow.home).y += -0.4 - 2.3 * tense + 1.8 * shout + 2.6 * laugh + lost * (e > 0 ? 4 : -1.4) + 0.3 * breath;
    }
    b.smile.scale.setScalar(laugh > 0.4 ? 1 : 0.001);
    b.smile.position.copy(b.smile.home).z -= laugh > 0.4 ? 0 : 14;
    b.mouth.scale.set(1 + 0.14 * tense - 0.10 * shout + 0.10 * laugh - 0.42 * lost, open, 1);
    b.jaw.position.copy(b.jaw.home).y -= 6.6 * (open - 0.07);
    b.jaw.rotation.x = 0.10 * (open - 0.07) + 0.02 * Math.sin(t * 1.7 + 1);
    // The crown sits a little askew and is always late.
    b.crown.rotation.set(0.05 * tense - 0.06 * shout, 0, -0.085 + clamp(p.speed * 0.016, -0.11, 0.11) + 0.04 * shake);
    b.crown.position.copy(b.crown.home).y += 2.2 * jolt + laugh * 1.4 * Math.abs(Math.sin(t * 12));
    this.rig.updateMatrixWorld(true);

    // The arm that slaps, exactly where the rules have it.
    _a.subVectors(p.elbow, SHOULDER).normalize(); _b.subVectors(p.wrist, p.elbow).normalize();
    aim(b.upperL, SHOULDER, _a, p.face); aim(b.foreL, p.elbow, _b, p.face); aim(b.elbowL, p.elbow, _c.addVectors(_a, _b), p.face); aim(b.wristL, p.wrist, _c.addVectors(_b, p.fingers), p.face);
    b.handL.matrixWorld.makeBasis(p.fingers, p.thumb, p.face).setPosition(p.palm);
    // The other one holds on to the sceptre: two bones from the shoulder to the grip, the elbow out and down.
    b.staff.matrixWorld.makeRotationZ(0.012 * Math.sin(t * 1.1)).setPosition(KING.x + STAFF[0], lift, KING.z + STAFF[1]);
    _d.set(5, GRIP - 2, -10).applyMatrix4(b.staff.matrixWorld);
    _c.set(RIGHT[0] - LEFT[0], RIGHT[1] - LEFT[1], RIGHT[2] - LEFT[2]).applyMatrix4(b.chest.matrixWorld);
    _a.subVectors(_d, _c);
    const reach = Math.min(_a.length(), REACH.upper + REACH.fore - 0.1), run = (REACH.upper ** 2 - REACH.fore ** 2 + reach * reach) / (2 * reach), out = Math.sqrt(Math.max(0, REACH.upper ** 2 - run * run));
    _a.normalize();
    _b.set(-0.62, -0.75, -0.25).addScaledVector(_a, -(-0.62 * _a.x - 0.75 * _a.y - 0.25 * _a.z)).normalize();
    _b.multiplyScalar(out).addScaledVector(_a, run).add(_c); // the elbow
    _a.subVectors(_b, _c).normalize(); _d.sub(_b).normalize();
    aim(b.upperR, _c, _a, Z, -1); aim(b.foreR, _b, _d, Z, -1); aim(b.elbowR, _b, _c.addVectors(_a, _d), Z, -1);
  }

  // The glow, the strip on the air and what flies about.
  #warn(t, far) {
    const { stage, k, back, index, glow, angle, palm } = this.arm, u = this.uniforms, wind = stage === 'wind', plan = this.courses[back ? 1 : 0], age = t - index * HALF - plan.pass, near = 1 - smoothstep(620, 1000, far);
    // It beats faster and faster.
    const beat = 1.3 * k + 4.7 * k * k;
    const thrown = stage === 'swing' ? 1 - smoothstep(0, 0.3, k) : 0;
    heat.uHeat.value.set(stage === 'swing' ? 0.42 + 0.58 * thrown : glow, wind ? 0.5 - 0.5 * Math.cos(beat * TAU) : thrown, Math.max(0, 0.35 * (1 - Math.abs(age - 0.03) / 0.2)));
    u.uSide.value = back ? 1 : 0;
    u.uRun.value = wind ? 1.5 * k + 4 * k * k : 5.5 + k * 3;
    u.uTell.value.set(wind ? smoothstep(0, 1, k * 0.96 + 0.04) : 1.1, (wind ? smoothstep(0.02, 0.2, k) : stage === 'swing' ? 1 - smoothstep(0.08, 0.42, k) : 0) * near, (angle - plan.from) / (plan.to - plan.from), (stage === 'swing' ? smoothstep(0.12, 0.34, k) : stage === 'rest' ? Math.max(0, 1 - k * 3) : 0) * near);
    u.uPop.value.set(plan.at.x, plan.at.y, plan.at.z, age < 0 ? 9 : age);
    u.uWay.value.copy(plan.way);
    u.uPalm.value.set(palm.x, palm.y, palm.z, (wind ? smoothstep(0.05, 0.35, k) : thrown * thrown) * near);
    u.uHead.value.w = (wind ? smoothstep(0.25, 0.6, k) : thrown) * near;
  }

  dispose() {
    for (const g of Object.values(this.cuts)) g.dispose();
    this.skeleton.dispose();
    this.body.customDepthMaterial.dispose();
    for (const m of this.fx.children) { m.geometry.dispose(); m.material.dispose(); }
  }
}
const Z = V(0, 0, 1), SIDES = [[1, 'L'], [-1, 'R']];
