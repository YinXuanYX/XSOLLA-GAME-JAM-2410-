import * as THREE from 'three';
import { Loft, lathe, map, strap, tube } from '../shapes.js';
import { bead, blob, box, ellipse, face, lock, moulding, onFlat, onto, panel, prism, round, rounded, shifted, stand, strip } from '../kit.js';
import { CLOTH, PART, SIDE } from '../paint.js';
import { HIP, SHOULDER, WRIST_Y } from '../skeleton.js';
import { armSkin, launcher, legSkin, scarfWrap, tailSkin, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;
const [SX, , SZ] = SHOULDER, HX = HIP[0];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A bear somebody loved to pieces and mended again. It packed its honey and went to see the sky.
const base = { shell: 0x2c7a69, suit: 0xb9803f, trim: 0xa06a30, boots: 0x5a3620, metal: 0xdcc49a, visor: 0x17110d, core: 0xf2a01c };
const P = {
  fur: [PART.suit, base.suit, 0.95, 0, 0, 'plush'],
  limb: [PART.trim, base.trim, 0.95, 0, 0, 'plush'],
  cream: [PART.metal, base.metal, 0.95, 0, 0, 'plush'],
  felt: [PART.metal, 0xd8bf94, 0.92, 0, 0, 'cloth'],
  thread: [PART.metal, 0xe6d3ab, 0.8, 0],
  canvas: [PART.metal, 0xa98d60, 0.88, 0, 0, 'cloth'],
  cord: [PART.shell, base.shell, 0.86, 0, 0, { of: 'cloth', twist: 0.6 }],
  dark: [PART.shell, 0x215e51, 0.86, 0, 0, { of: 'cloth', twist: 0.6 }],
  wool: [PART.shell, 0x35907c, 0.9, 0, 0, 'knit'],
  pad: [PART.shell, 0x3a9a85, 0.92, 0, 0, 'cloth'],
  // Leather, brass and patches are the same whoever wears them.
  leather: [PART.boots, base.boots, 0.55, 0, 0, 'leather'],
  wood: [PART.boots, 0x9a6a3c, 0.55, 0, 0, { of: 'horn', twist: 0 }],
  brass: [PART.boots, 0xc99a45, 0.3, 0.95, 0, 'metal'],
  denim: [PART.boots, 0x53617d, 0.88, 0, 0, { of: 'cloth', twist: 0.6 }],
  mustard: [PART.boots, 0xb98a35, 0.9, 0, 0, 'cloth'],
  nose: [PART.boots, 0x1d1410, 0.32, 0, 0, { of: 'lacquer', twist: 0.2 }],
  ink: [PART.boots, 0x2a1b13, 0.8, 0],
  eye: [PART.visor, base.visor, 0.16, 0, 0, { of: 'lacquer', twist: 0 }],
  honey: [PART.core, base.core, 0.1, 0, 0.42, { of: 'lacquer', twist: 0 }],
};
const hooked = (side, fab = 'cloth', scale = 1) => [SIDE[side], new THREE.Color(CLOTH[side]).multiplyScalar(scale), 0.8, 0, 0, fab];

/** A stuffed ball, longer one way than the other. */
const stuffed = ([x, y, z], [rx, ry, rz], nu = 18, nv = 10) => map(lathe(Array.from({ length: nv + 1 }, (_, i) => { const a = -PI / 2 + (i / nv) * PI; return [Math.max(0.0003, Math.cos(a)), Math.sin(a)]; }), nu), (v) => v.set(x + v.x * rx, y + v.y * ry, z + v.z * rz));

/** Stitches across a line of a drawing, one every `gap` metres, each `long` and a little crooked. */
function stitches(b, place, points, gap, skin, { long = 0.013, closed = true, paint = P.thread, r = 0.0021, lift = 0.0035 } = {}) {
  const ends = closed ? [...points, points[0]] : points;
  let left = gap * 0.4, n = 0;
  for (let i = 1; i < ends.length; i++) {
    const [[x, y], [p, q]] = [ends[i - 1], ends[i]], l = Math.hypot(p - x, q - y) || 1e-6, tx = (p - x) / l, ty = (q - y) / l;
    for (; left < l; left += gap) { const s = 0.22 * (n++ % 2 ? 1 : -1), cx = x + tx * left, cy = y + ty * left, ox = (-ty + tx * s) * long / 2, oy = (tx + ty * s) * long / 2; b.add(tube([place(cx - ox, cy - oy, lift * 0.3, V()), place(cx, cy, lift, V()), place(cx + ox, cy + oy, lift * 0.3, V())].map((v) => v.toArray()), r, { sides: 4, steps: 2, caps: false }), paint, skin); }
    left -= l;
  }
}
/** A piece of cloth sewn on where something was torn. */
function patch(b, place, shape, paint, skin, gap = 0.021) {
  b.add(panel(place, shape, { height: 0.0045, bevel: 0.002, sink: 0.006, inner: 2, step: 0.02 }), paint, skin);
  stitches(b, (x, y, lift, out) => place(x, y, lift + 0.003, out), shape, gap, skin);
}
const quilt = (w, h, turn = 0) => rounded([[w / 2, -h / 2], [w / 2 * 0.94, h / 2], [-w / 2, h / 2 * 0.95], [-w / 2 * 0.96, -h / 2]], 0.012).map(([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]);

const BODY = new Loft([
  [0.692, 0.03, 0.05, 0.056, 0, 0.004, 2],
  [0.706, 0.086, 0.082, 0.09, 0, 0.004, 2.1],
  [0.75, 0.142, 0.112, 0.122, 0, 0.003, 2.2],
  [0.84, 0.18, 0.136, 0.144, 0, 0.002, 2.25],
  [0.96, 0.196, 0.158, 0.156, 0, 0, 2.2],
  [1.06, 0.199, 0.18, 0.156, 0, 0, 2.15],
  [1.15, 0.194, 0.178, 0.152, 0, 0, 2.15],
  [1.26, 0.184, 0.154, 0.144, 0, 0, 2.2],
  [1.36, 0.174, 0.126, 0.136, 0, 0.002, 2.3],
  [1.43, 0.15, 0.106, 0.12, 0, 0.008, 2.2],
  [1.49, 0.112, 0.092, 0.1, 0, 0.012, 2],
  [1.53, 0.09, 0.082, 0.088, 0, 0.01, 2],
]);
const ARM = new Loft([
  [0.9, 0.05, 0.05, 0.05, SX, SZ],
  [0.95, 0.063, 0.064, 0.064, SX, SZ],
  [1.05, 0.069, 0.068, 0.071, SX, SZ],
  [1.15, 0.066, 0.065, 0.069, SX, SZ],
  [1.26, 0.07, 0.071, 0.072, SX, SZ],
  [1.37, 0.074, 0.076, 0.077, SX, SZ],
  [1.45, 0.068, 0.07, 0.071, SX, SZ],
  [1.505, 0.036, 0.038, 0.038, SX, SZ],
  [1.52, 0.004, 0.004, 0.004, SX, SZ],
]);
const PAW = new Loft([
  [0.758, 0.004, 0.004, 0.004, SX, SZ],
  [0.764, 0.022, 0.028, 0.028, SX, SZ],
  [0.785, 0.038, 0.047, 0.045, SX, SZ],
  [0.825, 0.045, 0.054, 0.052, SX, SZ],
  [0.87, 0.045, 0.051, 0.05, SX, SZ],
  [0.915, 0.046, 0.047, 0.047, SX, SZ],
]);
const LEG = new Loft([
  [0.06, 0.068, 0.07, 0.076, HX, 0.0],
  [0.14, 0.072, 0.074, 0.08, HX, 0.002],
  [0.24, 0.076, 0.077, 0.086, HX, 0.004],
  [0.3, 0.076, 0.077, 0.086, HX, 0.004],
]);
const TROUSERS = new Loft([
  [0.232, 0.088, 0.09, 0.098, HX, 0.003],
  [0.27, 0.101, 0.103, 0.112, HX, 0.003],
  [0.34, 0.1, 0.102, 0.113, HX, 0.004],
  [0.43, 0.095, 0.098, 0.106, HX, 0.003],
  [0.525, 0.094, 0.102, 0.099, HX, 0],
  [0.65, 0.103, 0.113, 0.112, HX, 0],
  [0.8, 0.107, 0.124, 0.123, HX, 0.002],
  [0.91, 0.102, 0.13, 0.127, HX, 0.003],
  [0.985, 0.084, 0.112, 0.108, HX, 0.002],
], {
  // Too long, so they lie in folds above the turn-ups, and they gather at the knee.
  relief: (a, k) => {
    const low = smooth(k, 0.235, 0.27) * (1 - smooth(k, 0.36, 0.45)), knee = Math.exp(-(((k - 0.515) / 0.05) ** 2)), up = smooth(k, 0.62, 0.7) * (1 - smooth(k, 0.86, 0.95));
    return low * 0.0072 * Math.sin(k * 118 + Math.sin(a + 0.7) * 2.1) + knee * 0.0058 * Math.sin(k * 104 - Math.cos(a) * 1.9) + up * 0.003 * Math.sin(a * 4 + k * 26);
  },
});
const FOOT = new Loft([
  [-0.244, 0.012, 0.012, 0.012, HX, 0.056, 2],
  [-0.226, 0.05, 0.042, 0.036, HX, 0.056, 2.1],
  [-0.17, 0.079, 0.07, 0.05, HX, 0.056, 2.2],
  [-0.095, 0.085, 0.087, 0.053, HX, 0.056, 2.2],
  [-0.02, 0.081, 0.098, 0.052, HX, 0.056, 2.1],
  [0.05, 0.074, 0.088, 0.051, HX, 0.056, 2.1],
  [0.094, 0.055, 0.066, 0.046, HX, 0.056, 2],
  [0.118, 0.026, 0.032, 0.028, HX, 0.056, 2],
  [0.124, 0.004, 0.004, 0.004, HX, 0.056, 2],
], { axis: 'z' });
const SKULL = new Loft([
  [1.518, 0.086, 0.084, 0.092, 0, 0.006],
  [1.545, 0.14, 0.13, 0.14, 0, 0.002],
  [1.595, 0.184, 0.168, 0.177, 0, 0, 2.05],
  [1.65, 0.199, 0.182, 0.19, 0, 0, 2.08],
  [1.72, 0.192, 0.18, 0.187, 0, 0, 2.05],
  [1.785, 0.166, 0.16, 0.166, 0, 0],
  [1.84, 0.12, 0.117, 0.121, 0, 0],
  [1.872, 0.066, 0.064, 0.067, 0, 0],
  [1.885, 0.004, 0.004, 0.004, 0, 0],
]);

// The seat hangs low, between two short legs, and goes with both of them.
const seatSkin = (v) => {
  if (v.y > 1.02) return torsoSkin(v);
  const low = 1 - smooth(v.y, 0.72, 0.94), left = smooth(-v.x, -0.07, 0.07);
  return ['hips', 1 - low, 'thighL', low * left, 'thighR', low * (1 - left)];
};
function body(b) {
  b.add(BODY.mesh(28, 13, { k0: 1.13 }), P.fur, torsoSkin);
  // Overalls: wide round the belly, with a bib in front.
  const at = round(BODY), all = [-PI, PI];
  b.add(BODY.mesh(34, 16, { k1: 1.168, offset: 0.0122, capStart: true }), P.cord, seatSkin);
  b.add(moulding(at, all, [[1.150, 0.0125], [1.151, 0.0185], [1.171, 0.0185], [1.173, 0.004]], 34, true), P.dark, torsoSkin);
  // The seam down the middle and the one on each side, all sewn twice.
  for (const x of [-0.0045, 0.0045]) b.add(bead(at, [[x / 0.18, 1.146], [x / 0.18, 1.05], [x / 0.16, 0.95], [x / 0.14, 0.86], [x / 0.12, 0.77], [x / 0.09, 0.715]], 0.0013, { lift: 0.0132, sides: 4, steps: 16 }), P.thread, seatSkin);
  b.add(bead(at, [[PI, 1.146], [PI, 1.05], [PI, 0.95], [PI, 0.86], [PI, 0.77], [PI, 0.715]], 0.0016, { lift: 0.0128, sides: 4, steps: 16 }), P.thread, seatSkin);
  const bib = onto(BODY, 0, 1.244), shape = rounded([[0.13, -0.092], [0.116, 0.066], [0.1, 0.092], [-0.1, 0.092], [-0.116, 0.066], [-0.13, -0.092]], 0.014);
  b.add(panel(bib, shape, { height: 0.0135, bevel: 0.004, inner: 3, step: 0.026 }), P.cord, torsoSkin);
  stitches(b, (x, y, lift, out) => bib(x, y, lift + 0.0125, out), shape.map(([x, y]) => [x * 0.9, y * 0.88]), 0.0165, torsoSkin, { long: 0.0085, r: 0.0017 });
  // Its pocket, with a flower somebody drew.
  const pocket = shifted(bib, 0.004, -0.008), flap = rounded([[0.05, -0.046], [0.052, 0.036], [-0.052, 0.036], [-0.05, -0.046], [0, -0.056]], 0.012);
  b.add(panel(pocket, flap, { height: 0.0185, bevel: 0.003, sink: -0.008, inner: 2, step: 0.03 }), P.dark, torsoSkin);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.2; b.add(panel(shifted(pocket, Math.cos(a) * 0.0155, -0.006 + Math.sin(a) * 0.0155, a), ellipse(0.0115, 0.0078, 10), { height: 0.0208, bevel: 0.001, sink: -0.017, inner: 1, step: 1 }), P.felt, torsoSkin); }
  b.add(panel(shifted(pocket, 0, -0.006), ellipse(0.0085, 0.0085, 10), { height: 0.0226, bevel: 0.0015, sink: -0.017, inner: 1, step: 1 }), P.mustard, torsoSkin);
  // A spoon looks out of it, just in case.
  b.add(tube([[-0.034, 1.24, -0.178], [-0.038, 1.29, -0.163], [-0.044, 1.33, -0.152]], 0.0052, { sides: 6, steps: 6 }), P.wood, 'chest');
  b.add(map(stuffed([0, 0, 0], [0.0165, 0.024, 0.006], 10, 6), (v) => v.applyAxisAngle(V(1, 0, 0), 0.2).add(V(-0.0475, 1.351, -0.147))), P.wood, 'chest');
  b.both(() => {
    b.add(strap(BODY, [[-0.52, 1.318], [-0.6, 1.38], [-0.86, 1.435], [-1.5, 1.468], [-2.2, 1.43], [-2.75, 1.33], [-PI - 0.05, 1.23], [-PI - 0.32, 1.158]], 0.036, 0.012, 24), P.dark, torsoSkin);
    const clip = onto(BODY, -0.5, 1.318);
    b.add(panel(clip, box(0.042, 0.03, 0.007), { height: 0.0175, bevel: 0.003, inner: 1, step: 0.03 }), P.brass, 'chest');
    b.add(panel(clip, ellipse(0.009, 0.009, 10), { height: 0.0215, bevel: 0.002, inner: 1, step: 1 }), P.leather, 'chest');
    // A pocket to put a paw in, its mouth lined with wool.
    b.add(bead(at, [[-0.5, 1.146], [-0.62, 1.098], [-0.86, 1.062], [-1.16, 1.05], [-1.42, 1.052]], 0.0056, { lift: 0.0122, sides: 6, steps: 16 }), P.wool, torsoSkin);
    stitches(b, (x, y, lift, out) => at(x, y, lift + 0.0118, out), [[-0.43, 1.142], [-0.56, 1.084], [-0.83, 1.045], [-1.16, 1.032], [-1.4, 1.034]].flatMap((p, i, all) => (i ? [0.25, 0.5, 0.75, 1].map((t) => [all[i - 1][0] + (p[0] - all[i - 1][0]) * t, all[i - 1][1] + (p[1] - all[i - 1][1]) * t]) : [p])), 0.105, torsoSkin, { long: 0.0065, r: 0.0015, closed: false });
    // Buttons on the hips, and pockets behind.
    for (const k of [1.125, 1.075]) b.add(stand(lathe([[0.0125, -0.002], [0.0125, 0.003], [0.0105, 0.005], [0.006, 0.0035], [0, 0.0035]], 12), at(-1.45, k, 0.0135, V()), BODY.normal(-1.45, k, V())), P.brass, torsoSkin);
    const seat = onto(BODY, -2.62, 0.99), square = rounded([[0.046, -0.034], [0.05, 0.046], [-0.05, 0.046], [-0.046, -0.034], [0, -0.054]], 0.01);
    b.add(panel(seat, square, { height: 0.0185, bevel: 0.003, sink: -0.006, inner: 2, step: 0.03 }), P.dark, tailSkin);
    stitches(b, (x, y, lift, out) => seat(x, y, lift + 0.017, out), square.map(([x, y]) => [x * 0.86, y * 0.84]), 0.015, tailSkin, { long: 0.008, r: 0.0016 });
  });
  patch(b, (x, y, lift, out) => onto(BODY, 0.95, 1.055)(x, y, lift + 0.0125, out), quilt(0.075, 0.07, 0.25), P.mustard, torsoSkin);
}

const HEART = blob([[0, -0.034], [0.026, -0.008], [0.036, 0.014], [0.021, 0.031], [0.002, 0.019], [-0.002, 0.019], [-0.021, 0.031], [-0.036, 0.014], [-0.026, -0.008]], 3);
const STAR = rounded(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * PI * 2 + PI / 2, r = i % 2 ? 0.0185 : 0.038; return [Math.cos(a) * r, Math.sin(a) * r]; }), 0.004, 1);
function leg(b, side) {
  b.add(LEG.mesh(18, 6), P.limb, 'shinL');
  const at = round(TROUSERS), all = [-PI, PI];
  b.add(TROUSERS.mesh(24, 34), P.cord, legSkin);
  // The turn-ups, sewn down so that nobody trips.
  b.add(moulding(at, all, [[0.262, -0.012], [0.226, -0.004], [0.2255, 0.012], [0.234, 0.0175], [0.276, 0.0165], [0.284, 0.0125], [0.285, 0.002]], 24, true), P.wool, 'shinL');
  b.add(moulding(at, all, [[0.232, -0.02], [0.2262, -0.0035], [0.2262, 0.003]], 24, true), P.dark, 'shinL');
  for (const s of [-0.02, 0.02]) b.add(bead(at, Array.from({ length: 12 }, (_, i) => [-PI / 2 + s, 0.3 + i * 0.058]), 0.0014, { lift: 0.0012, sides: 4, steps: 24 }), P.thread, legSkin);
  // A pocket on the thigh, with the crayon that drew the flower.
  const thigh = onto(TROUSERS, -PI / 2 - 0.12, 0.735), bag = rounded([[0.052, -0.05], [0.056, 0.05], [-0.056, 0.05], [-0.052, -0.05]], 0.016);
  b.add(panel(thigh, bag, { height: 0.0165, bevel: 0.006, inner: 2, step: 0.024 }), P.dark, 'thighL');
  stitches(b, (x, y, lift, out) => thigh(x, y, lift + 0.015, out), bag.map(([x, y]) => [x * 0.87, y * 0.86]), 0.0165, 'thighL', { long: 0.0085, r: 0.0016 });
  const from = thigh(0.018, 0.03, 0.0105, V()), way = thigh(0.012, 0.12, 0.018, V()).sub(from).normalize();
  b.add(stand(lathe([[0.0102, 0], [0.0102, 0.034], [0.0106, 0.0345], [0.0106, 0.037], [0.0098, 0.0375], [0.0098, 0.046], [0.0046, 0.058], [0.0036, 0.0605], [0.0003, 0.061]], 10), from, way), hooked(side, { of: 'lacquer', twist: 0.6 }), 'thighL');
  b.add(stand(lathe([[0.0106, 0.0375], [0.0109, 0.038], [0.0109, 0.0405], [0.0106, 0.041]], 10), from, way), P.ink, 'thighL');
  // Mended wherever it wore through: a heart on one knee, a star on the other.
  const knee = onto(TROUSERS, 0.06, 0.535), sewn = side === 'L' ? HEART : STAR;
  b.add(panel(knee, sewn, { height: 0.0062, bevel: 0.002, sink: 0.008, inner: 2, step: 0.012 }), hooked(side), legSkin);
  stitches(b, (x, y, lift, out) => knee(x, y, lift + 0.0045, out), sewn, 0.0165, legSkin, { long: 0.0105, r: 0.0018 });
  if (side === 'R') patch(b, onto(TROUSERS, PI, 0.75), quilt(0.092, 0.084, -0.18), P.denim, legSkin);
  else patch(b, onto(TROUSERS, PI - 0.2, 0.4), quilt(0.08, 0.086, 0.16), P.mustard, legSkin);
  b.add(FOOT.mesh(20, 16, { capStart: true, capEnd: true }), P.limb, 'footL');
  for (const s of [-1, 0, 1]) b.add(bead(round(FOOT), [[s * 0.62, -0.196 - 0.012 * (1 - s * s)], [s * 0.66, -0.217 - 0.008 * (1 - s * s)], [s * 0.74, -0.231 - 0.006 * (1 - s * s)]], 0.003, { lift: 0.0008, sides: 5, steps: 7 }), P.ink, 'footL');
  // Felt under its paws, bent round them.
  const under = shifted(onto(FOOT, PI, 0), 0, 0, PI), sole = ellipse(0.056, 0.066, 24).map(([x, y]) => [x * (1 - y * 1.7), y - 0.016]);
  b.add(panel(under, sole, { height: 0.0052, bevel: 0.0022, sink: 0.004, inner: 2, step: 0.022 }), P.pad, 'footL');
  stitches(b, (x, y, lift, out) => under(x, y, lift + 0.0035, out), sole, 0.0225, 'footL', { long: 0.013, r: 0.0021, lift: 0.0034 });
  for (const [x, y, r] of [[0.047, 0.118, 0.02], [0.0, 0.142, 0.0225], [-0.047, 0.118, 0.02]]) b.add(panel(shifted(under, x, y), ellipse(r, r * 1.12, 14), { height: 0.0052, bevel: 0.0022, sink: 0.004, inner: 1, step: 1 }), P.pad, 'footL');
}

function arm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  b.add(ARM.mesh(18, 18), P.limb, armSkin);
  const grip = (v) => { const w = smooth(v.y, WRIST_Y - 0.105, WRIST_Y - 0.062); return ['handL', w, 'gripL', 1 - w]; };
  b.add(PAW.mesh(18, 11), P.limb, grip);
  b.add(map(stuffed([0, 0, 0], [0.0185, 0.034, 0.0185], 12, 8), (v) => v.applyAxisAngle(V(1, 0, 0), 0.5).add(V(SX + 0.012, 0.845, SZ - 0.056))), P.limb, 'handL');
  const palm = onto(PAW, PI / 2, 0.838);
  b.add(panel(palm, ellipse(0.028, 0.03, 16), { height: 0.005, bevel: 0.002, inner: 1, step: 1 }), P.pad, 'handL');
  for (const s of [-1, 0, 1]) b.add(bead(round(PAW), [[-PI / 2 + s * 0.62, 0.8], [-PI / 2 + s * 0.6, 0.784], [-PI / 2 + s * 0.52, 0.7715]], 0.0026, { lift: 0.0008, sides: 5, steps: 7 }), P.ink, 'gripL');
  // A leather cuff holds the launcher, with a painted block of wood on it.
  b.add(moulding(round(ARM), [-PI, PI], [[0.952, 0.001], [0.953, 0.0095], [1.075, 0.0095], [1.076, 0.001]], 20, true), P.leather, 'foreL');
  for (const k of [0.972, 1.056]) { b.add(moulding(round(ARM), [-PI, PI], [[k - 0.008, 0.009], [k - 0.007, 0.0135], [k + 0.007, 0.0135], [k + 0.008, 0.009]], 18, true), P.wood, 'foreL'); b.add(panel(onto(ARM, 0.5, k), box(0.022, 0.024, 0.004), { height: 0.0175, bevel: 0.002, inner: 1, step: 1 }), P.brass, 'foreL'); }
  const guard = onto(ARM, -PI / 2, 1.014), block = rounded([[0.05, -0.05], [0.05, 0.05], [-0.05, 0.05], [-0.05, -0.05]], 0.014);
  b.add(panel(guard, block, { height: 0.021, bevel: 0.006, inner: 2, step: 0.03 }), hooked(side, { of: 'lacquer', twist: 0.35 }), 'foreL');
  launcher(b, side);
  // A ribbon round the arm, and an elbow that wore through.
  b.add(moulding(round(ARM), [-PI, PI], [[1.268, 0.001], [1.269, 0.006], [1.302, 0.006], [1.303, 0.001]], 18, true), hooked(side), 'upperL');
  for (const s of [-1, 1]) b.add(map(stuffed([0, 0, 0], [0.026, 0.0165, 0.0095], 10, 6), (v) => v.applyAxisAngle(V(0, 0, 1), s * 0.35).set(v.z - 0.082, v.y, v.x + s * 0.026).add(V(SX, 1.286, SZ))), hooked(side), 'upperL');
  b.add(map(stuffed([0, 0, 0], [0.0095, 0.012, 0.0095], 8, 5), (v) => v.add(V(SX - 0.084, 1.286, SZ))), hooked(side, 'cloth', 0.8), 'upperL');
  patch(b, onto(ARM, PI, 1.15), quilt(0.066, 0.07, side === 'L' ? 0.2 : -0.12), side === 'L' ? P.mustard : P.denim, armSkin);
  // An old bear's arms turn on buttons, and the seam of its sleeve was opened and closed more than once.
  const joint = ARM.point(-PI / 2, 1.425, 0.002, V()), way = V(-1, 0.16, 0);
  b.add(stand(lathe([[0.0255, -0.008], [0.0275, 0.002], [0.0275, 0.0065], [0.0245, 0.0095], [0.0205, 0.0095], [0.0185, 0.007], [0.0003, 0.007]], 22), joint, way), hooked(side, { of: 'lacquer', twist: 0.25 }), 'upperL');
  const cap = onFlat(joint, way);
  for (const [x, y] of [[-0.0065, 0.0065], [0.0065, 0.0065], [0.0065, -0.0065], [-0.0065, -0.0065]]) b.add(panel(shifted(cap, x, y), ellipse(0.003, 0.003, 8), { height: 0.0074, bevel: 0.0003, sink: -0.006, inner: 1, step: 1 }), P.ink, 'upperL');
  for (const s of [-1, 1]) b.add(tube([cap(-0.0065, 0.0065 * s, 0.0072, V()), cap(0, 0, 0.0098 + s * 0.0005, V()), cap(0.0065, -0.0065 * s, 0.0072, V())].map((v) => v.toArray()), 0.0019, { sides: 5, steps: 5 }), P.thread, 'upperL');
  const back = round(ARM), line = Array.from({ length: 8 }, (_, i) => [PI + 0.02 * Math.sin(i * 2.4), 1.33 + i * 0.0175]);
  b.add(bead(back, line, 0.0021, { lift: 0.0006, sides: 4, steps: 14 }), P.ink, 'upperL');
  for (let i = 1; i < 7; i++) { const [a, k] = line[i]; b.add(tube([back(a - 0.13, k - 0.003, 0.001, V()), back(a, k, 0.0042, V()), back(a + 0.13, k + 0.003, 0.001, V())].map((v) => v.toArray()), 0.0019, { sides: 4, steps: 3, caps: false }), P.thread, 'upperL'); }
  b.group = 0;
}

// Everything on the neck is drawn at one size and made bigger afterwards, because a bear is mostly head.
const K = 1.11, NECK = V(0, 1.522, 0), grown = ([x, y, z]) => [x * K, NECK.y + (y - NECK.y) * K, z * K];
const bigger = (b) => ({ add: (part, paint, skin) => b.add(map(part, (v) => v.sub(NECK).multiplyScalar(K).add(NECK)), paint, skin), both: (fn) => b.both(fn), apart: (group, fn) => b.apart(group, fn) });
const EAR = [-0.136, 1.812, 0.006];
function head(to) {
  const b = bigger(to);
  const skin = 'head', at = round(SKULL);
  b.add(SKULL.mesh(28, 20), P.fur, skin);
  to.add(new Loft([[1.47, 0.1, 0.088, 0.094, 0, 0.01], [1.56, 0.1, 0.092, 0.1, 0, 0.004]]).mesh(16, 3), P.fur, (v) => { const w = smooth(v.y, 1.48, 1.55); return ['chest', 1 - w, 'neck', w]; });
  // Snout, nose and a crooked smile.
  b.add(stuffed([0, 1.632, -0.158], [0.082, 0.062, 0.07], 20, 12), P.cream, skin);
  b.add(map(stuffed([0, 0, 0], [0.031, 0.021, 0.019], 14, 8), (v) => v.set(v.x * (1 + v.y * 9), v.y + 1.667, v.z - 0.215)), P.nose, skin);
  const snout = (x, y) => { const dy = (y - 1.632) / 0.062, dx = x / 0.082; return [x, y, -0.158 - 0.0705 * Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)) - 0.001]; };
  b.add(tube([snout(0, 1.655), snout(0.001, 1.64), snout(0, 1.623)], 0.0031, { sides: 5, steps: 6 }), P.ink, skin);
  b.add(tube([snout(-0.044, 1.627), snout(-0.031, 1.6125), snout(-0.013, 1.6105), snout(0, 1.623), snout(0.014, 1.6095), snout(0.034, 1.614), snout(0.05, 1.634)], 0.0031, { sides: 5, steps: 20 }), P.ink, skin);
  // Two eyes, but not a pair: each is a button from another coat.
  for (const [s, r, paint, holes, thread] of [[-1, 0.0275, P.eye, 2, P.thread], [1, 0.0315, P.wood, 4, P.ink]]) {
    const spot = onto(SKULL, s * 0.43, 1.703), way = SKULL.normal(s * 0.43, 1.703, V()), place = onFlat(spot(0, 0, 0.004, V()), way);
    b.add(panel(shifted(spot, 0, -0.004), ellipse(r * 1.65, r * 1.95, 18), { height: 0.004, bevel: 0.002, inner: 2, step: 1 }), P.limb, skin);
    b.add(stand(lathe([[r * 0.94, -0.002], [r, 0.003], [r, 0.008], [r * 0.9, 0.0108], [r * 0.76, 0.0108], [r * 0.68, 0.008], [0.0003, 0.008]], 22), place(0, 0, 0, V()), way), paint, skin);
    const pins = holes === 2 ? [[-0.0075, 0.001], [0.0075, -0.001]] : [[-0.0068, 0.0068], [0.0068, 0.0068], [0.0068, -0.0068], [-0.0068, -0.0068]];
    for (const [x, y] of pins) b.add(panel(shifted(place, x, y), ellipse(0.0033, 0.0033, 8), { height: 0.0084, bevel: 0.0003, sink: -0.007, inner: 1, step: 1 }), P.ink, skin);
    for (const [i, j] of holes === 2 ? [[0, 1]] : [[0, 2], [1, 3]]) b.add(tube([place(...pins[i], 0.0082, V()), place(0, 0, 0.0112 + i * 0.001, V()), place(...pins[j], 0.0082, V())].map((v) => v.toArray()), 0.0021, { sides: 5, steps: 5 }), thread, skin);
    // One brow up, one down.
    b.add(bead(spot, s < 0 ? [[0.026, 0.055], [0, 0.065], [-0.027, 0.059]] : [[0.027, 0.071], [0.002, 0.075], [-0.024, 0.062]], 0.0044, { lift: 0.003, sides: 5, steps: 8 }), P.ink, skin);
  }
  // The seam that every bear has, and the patch where the stuffing came out.
  const ridge = (from, to, n, way) => Array.from({ length: n }, (_, i) => { const k = from + ((to - from) * i) / (n - 1); return [way, k]; });
  for (const line of [ridge(1.876, 1.56, 10, PI)]) b.add(bead(at, line, 0.0024, { lift: 0.0006, sides: 4, steps: line.length * 2 }), P.ink, skin);
  for (const [a, k] of [[PI, 1.845], [PI, 1.805], [PI, 1.765], [PI, 1.722], [PI, 1.68], [PI, 1.638], [PI, 1.596]]) { const p = SKULL.point(a, k, 0.004, V()); b.add(tube([[-0.011, p.y - 0.003, p.z * 0.996], [0, p.y, p.z], [0.011, p.y + 0.003, p.z * 0.996]], 0.0021, { sides: 4, steps: 3, caps: false }), P.thread, skin); }
  patch(b, onto(SKULL, 2.35, 1.725), quilt(0.095, 0.09, 0.3), P.denim, skin);
  // A tuft that no brush has ever beaten.
  for (const [x, y, side, q, r] of [[-0.03, 1.79, -0.62, 0.058, 0.0175], [-0.006, 1.794, -0.2, 0.074, 0.02], [0.02, 1.792, 0.32, 0.062, 0.0185], [0.04, 1.786, 0.8, 0.046, 0.0155]]) b.add(lock([x, y, -0.139 - 0.02 * (1 - side * side)], [side * 0.6, -0.62, -0.72], q, r, [side * 0.3, -0.18, 0.12], { sides: 8, steps: 7, flatten: 0.5 }), P.fur, skin);
  b.apart(3, () => b.both((side) => {
    const turn = new THREE.Euler(0.12, 0.42, 0.52), ear = (part) => map(part, (v) => v.applyEuler(turn).add(V(...EAR)));
    b.add(ear(stuffed([0, 0.052, 0], [0.071, 0.069, 0.032], 20, 12)), P.limb, 'wing0L');
    const front = onFlat([0, 0.054, -0.0312], [0, 0, -1], [0, 1, 0], 4.5), behind = onFlat([0, 0.056, 0.0312], [0, 0, 1], [0, 1, 0], 4.5);
    b.add(ear(panel(front, ellipse(0.046, 0.044, 20), { height: 0.004, bevel: 0.002, sink: 0.014, inner: 2, step: 1 })), hooked(side), 'wing0L');
    b.add(ear(panel(behind, quilt(0.066, 0.062, 0.15), { height: 0.005, bevel: 0.002, sink: 0.014, inner: 2, step: 0.02 })), hooked(side), 'wing0L');
    stitches({ add: (part, paint, bone) => b.add(ear(part), paint, bone) }, (x, y, lift, out) => behind(x, y, lift + 0.003, out), quilt(0.066, 0.062, 0.15), 0.019, 'wing0L');
  }));
}

// The knapsack: a blanket rolled up in two colours, and in the middle the honey.
const JAR = [0, 1.196, 0.302];
function pack(b) {
  const BACK = [0, 0, 1], wall = onFlat([0, 1.2, 0.265], BACK);
  b.add(face(prism(rounded([[0.128, -0.125], [0.136, 0.05], [0.118, 0.115], [-0.118, 0.115], [-0.136, 0.05], [-0.128, -0.125]], 0.035, 3), 0.125, { bevel: 0.016 }), [0, 1.2, 0.202], BACK), P.canvas, 'chest');
  b.add(panel(wall, rounded([[0.12, 0.112], [-0.12, 0.112], [-0.126, 0.03], [-0.07, 0.004], [0, -0.004], [0.07, 0.004], [0.126, 0.03]], 0.02), { height: 0.008, bevel: 0.004, sink: 0.01, inner: 2, step: 0.03 }), P.cord, 'chest');
  // The jar stands in a pocket of its own.
  const jar = (rows, paint, seg = 20) => b.add(map(lathe(rows, seg), (v) => v.add(V(...JAR))), paint, 'chest');
  jar([[0.0003, -0.062], [0.045, -0.062], [0.052, -0.055], [0.053, 0.03], [0.047, 0.045], [0.04, 0.049]], P.honey);
  jar([[0.0395, 0.045], [0.044, 0.047], [0.044, 0.058], [0.0395, 0.06]], P.brass);
  for (const [a, low, r] of [[0.75, -0.006, 0.0075], [1.02, 0.018, 0.006], [-0.62, 0.006, 0.007], [-1.1, -0.018, 0.0065], [0.2, 0.026, 0.0055]]) b.add(tube([0.05, 0.03, low + 0.012, low].map((y, i) => { const q = 0.0525 + (i === 0 ? -0.004 : 0.0012); return [JAR[0] - Math.sin(a) * q, JAR[1] + y, JAR[2] + Math.cos(a) * q]; }), (t) => { const q = r * (0.62 + 0.5 * t * t) * Math.sqrt(1 - Math.max(0, (t - 0.82) / 0.185) ** 2); return [q, q * 0.75]; }, { sides: 7, steps: 9 }), P.honey, 'chest');
  jar([[0.058, 0.043], [0.061, 0.047], [0.05, 0.056], [0.047, 0.066], [0.036, 0.0715], [0.0003, 0.073]], P.wool, 16);
  const label = (x, y, lift, out) => { const a = x / 0.053; return out.set(JAR[0] - Math.sin(a) * (0.0532 + lift), JAR[1] - 0.012 + y, JAR[2] + Math.cos(a) * (0.0532 + lift)); };
  b.add(panel(label, rounded([[0.03, -0.021], [0.03, 0.021], [-0.03, 0.021], [-0.03, -0.021]], 0.008), { height: 0.002, bevel: 0.0008, sink: 0.002, inner: 1, step: 0.012 }), P.felt, 'chest');
  // A bee, so that everybody knows.
  b.add(panel(shifted(label, 0, -0.002), ellipse(0.0125, 0.0082, 12), { height: 0.0036, bevel: 0.001, inner: 1, step: 1 }), P.mustard, 'chest');
  for (const x of [-0.0045, 0.0035]) b.add(panel(shifted(label, x, -0.002), box(0.0035, 0.0145, 0.001), { height: 0.0044, bevel: 0.0005, inner: 1, step: 1 }), P.ink, 'chest');
  for (const x of [-0.004, 0.005]) b.add(panel(shifted(label, x, 0.0098, x * 60), ellipse(0.0042, 0.0072, 9), { height: 0.0032, bevel: 0.0008, inner: 1, step: 1 }), P.thread, 'chest');
  b.add(face(prism(rounded([[0.07, -0.05], [0.072, 0.024], [-0.072, 0.024], [-0.07, -0.05]], 0.014), 0.05, { bevel: 0.008 }), [0, JAR[1] - 0.036, 0.278], BACK), P.leather, 'chest');
  b.both((side) => {
    // Straps over the flap, side pockets, and the blanket.
    b.add(tube([[-0.092, 1.318, 0.222], [-0.094, 1.306, 0.276], [-0.096, 1.24, 0.2815], [-0.096, 1.165, 0.279]], () => [0.0052, 0.0115], { sides: 8, steps: 14 }), P.leather, 'chest');
    b.add(panel(shifted(wall, 0.096, -0.012), box(0.034, 0.028, 0.005), { height: 0.026, bevel: 0.003, inner: 1, step: 0.03 }), P.brass, 'chest');
    b.add(face(prism(rounded([[0.04, -0.06], [0.043, 0.04], [-0.043, 0.04], [-0.04, -0.06]], 0.015), 0.045, { bevel: 0.01 }), [-0.142, 1.155, 0.198], [-1, 0, 0.12]), P.canvas, 'chest');
    b.add(face(prism(box(0.09, 0.026, 0.006), 0.05, { bevel: 0.005 }), [-0.144, 1.196, 0.198], [-1, 0, 0.12]), P.leather, 'chest');
    if (side === 'R') {
      // A dipper for the honey.
      const at = [-0.152, 1.18, 0.236], way = [-0.32, 1, 0.24], turned = [[0.0055, 0], [0.0055, 0.092], [0.009, 0.098], [0.009, 0.104]];
      for (let i = 0; i < 5; i++) { const y = 0.108 + i * 0.0105, r = [0.0165, 0.021, 0.0225, 0.021, 0.0165][i]; turned.push([0.0105, y - 0.001], [r, y + 0.0005], [r, y + 0.006], [0.0105, y + 0.0075]); }
      b.add(stand(lathe([...turned, [0.007, 0.166], [0.0003, 0.168]], 14), at, way), P.wood, 'chest');
    } else {
      // And a map of the sky, rolled up. It has been nowhere yet that is on it.
      const at = [-0.152, 1.17, 0.232], way = [-0.26, 1, 0.2];
      b.add(stand(lathe([[0.0003, 0.156], [0.006, 0.156], [0.0065, 0.1595], [0.0095, 0.1595], [0.01, 0.156], [0.0135, 0.156], [0.014, 0.1595], [0.0172, 0.1595], [0.0178, 0.157], [0.0178, 0]], 16), at, way), P.felt, 'chest');
      b.add(stand(lathe([[0.0174, 0.104], [0.0202, 0.1055], [0.0202, 0.1165], [0.0174, 0.118]], 16), at, way), hooked(side), 'chest');
    }
    const roll = [[0.0003, -0.176], [0.017, -0.1765], [0.02, -0.172], [0.034, -0.177], [0.037, -0.172], [0.05, -0.175], [0.054, -0.168], [0.0555, -0.12], [0.053, -0.106], [0.0555, -0.092], [0.0555, 0]];
    b.add(map(lathe(roll, 18), (v) => v.set(v.y, 1.364 + v.x, 0.206 + v.z)), hooked(side, 'knit'), 'chest');
    b.add(map(lathe([[0.0565, -0.018], [0.0605, -0.0165], [0.0605, 0.0165], [0.0565, 0.018]], 18), (v) => v.set(v.y - 0.094, 1.364 + v.x, 0.206 + v.z)), P.leather, 'chest');
  });
}

export default {
  base,
  skins: {
    patches: { wash: 0.92, fx: [0xf2a01c, 0xffe08a] },
    'patches-panda': { shell: [0x55853f], suit: [0xd2cdc2], trim: [0x24232a], metal: [0xd9d2c0], core: [0xa6e03a], wash: 0.92, fx: [0x9ce03a, 0xeaffb0] },
    'patches-bubblegum': { shell: [0x5d4fb0], suit: [0xe38bb4], trim: [0xd0699c], metal: [0xf0d3dc], visor: [0x3a1430], core: [0xff62b8], wash: 0.92, fx: [0xff62b8, 0xffd0ec] },
  },
  fit: { size: 1.6, about: [0, 1.67, 0], shift: [0, 0.012, 0] },
  rig: {
    wing0L: ['head', ...grown(EAR)], rotor2: ['head', ...grown([0, 1.934, 0])], tail00L: ['hips', -0.004, 0.965, 0.15], tail01L: ['tail00L', -0.004, 0.945, 0.185], tail02L: ['tail01L', -0.004, 0.93, 0.21],
  },
  // The knapsack and the blanket on it.
  bumps: [['chest', 0, -0.03, 0.185, 0.165], ['chest', -0.09, 0.112, 0.2, 0.085], ['chest', 0.09, 0.112, 0.2, 0.085], ['chest', 0, 0.112, 0.2, 0.085]],
  moves: {
    // The ears lie back in the wind and stand up when it slows down.
    wings: { fold: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], sweep: [[-0.75, 0, -0.18], [0, 0, 0], [0, 0, 0]], open: [[0.2, 0, 0.14], [0, 0, 0], [0, 0, 0]], beat: [0.5, 0, 0.35] },
    rotors: [{ axis: 'y', idle: 0, fast: 0 }, { axis: 'y', idle: 0, fast: 0 }, { axis: 'y', idle: 1.4, fast: 24 }],
    tails: { lift: 0.0, gain: 0.35, fan: 0, wag: 0.28 },
  },

  build(b) {
    body(b);
    scarfWrap(b, { wide: 0.012, y: 0.006, fat: 1.06 });
    b.both((side) => { leg(b, side); arm(b, side); });
    head(b);
    pack(b);
    // A tail like a pompom, hung on both sides at once so that it stays in the middle.
    b.add(stuffed([0, 0.962, 0.188], [0.05, 0.048, 0.046], 16, 10), P.limb, (v) => { const w = smooth(v.z, 0.16, 0.2); return ['tail00L', (1 - w) / 2, 'tail00R', (1 - w) / 2, 'tail01L', w / 2, 'tail01R', w / 2]; });
  },

  // A cap in eight pieces, with a propeller that means it.
  crest(to) {
    // Pushed back a little, or it could not see where it flies.
    const b = bigger(to), rim = 1.79, flat = round(SKULL), at = (a, k, lift, out) => flat(a, k + 0.02 * Math.cos(a) * (1 - (k - rim) / 0.095), lift, out);
    for (let i = 0; i < 8; i++) b.add(strip(at, [(i / 8) * PI * 2, ((i + 1) / 8) * PI * 2], [rim, 1.8845], [0.0125, 0.009], 5, 7), i % 2 ? P.felt : P.cord, 'head');
    b.add(bead(at, Array.from({ length: 17 }, (_, i) => [(i / 16) * PI * 2 - PI, rim]), 0.0105, { lift: 0.008, sides: 7, steps: 40 }), P.wool, 'head');
    const post = (rows, paint, bone = 'head', seg = 12) => b.add(map(lathe(rows, seg), (v) => v.setY(v.y + 1.893)), paint, bone);
    post([[0.022, -0.006], [0.022, 0.004], [0.012, 0.009], [0.0062, 0.012], [0.0062, 0.032]], P.brass);
    post([[0.0002, 0.026], [0.014, 0.028], [0.016, 0.036], [0.013, 0.045], [0.0002, 0.05]], P.brass, 'rotor2');
    // Two blades of wood, turned against each other as they should be.
    const pitch = 0.42, swung = (part, s) => map(part, (v) => { const [x, y, z] = v.toArray(); v.set(x, y * Math.sin(pitch) + z * Math.cos(pitch), y * Math.cos(pitch) - z * Math.sin(pitch)).applyAxisAngle(V(0, 1, 0), s).add(V(0, 1.934, 0)); });
    for (const s of [0, PI]) {
      b.add(swung(prism(rounded([[0.006, -0.012], [0.05, -0.022], [0.118, -0.0295], [0.168, -0.021], [0.18, 0], [0.168, 0.021], [0.118, 0.0275], [0.05, 0.018], [0.006, 0.011]], 0.01), 0.009, { bevel: 0.003 }), s), P.wood, 'rotor2');
      b.add(swung(prism(rounded([[0.128, -0.0302], [0.168, -0.0218], [0.1812, 0], [0.168, 0.0218], [0.128, 0.0282]], 0.008), 0.0104, { bevel: 0.003 }), s), P.wool, 'rotor2');
    }
  },
};
