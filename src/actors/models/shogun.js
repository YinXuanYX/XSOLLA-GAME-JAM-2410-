import * as THREE from 'three';
import { Loft, flip, lathe, map, plate, onLoft, strap, tube } from '../shapes.js';
import { along, bead, blob, brick, crescent, curl, dome, ellipse, face, gem, hoop, horn, join, lock, mirrored, moulding, onFlat, onto, panel, prism, round, rounded, shifted, stand, strip, studs, trim } from '../kit.js';
import { ACCENT, CLOTH, PART, SIDE, accent } from '../paint.js';
import { HIP, SHOULDER, WRIST_Y } from '../skeleton.js';
import { FOOT, HELMET, SHAFT, TORSO, armSkin, bootSkin, hand, launcher, legSkin, scarfWrap, tailSkin, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;
const [SX, , SZ] = SHOULDER;

// Lacquered plates laced with silk. In a race the silk takes the racer's colour, as it did for a clan.
const base = { shell: 0xa01624, suit: 0x17181f, trim: 0x5a0f16, boots: 0x1c2436, metal: 0xe0a83e, visor: 0xffa726, core: 0xffb347 };
const P = {
  silk: [PART.shell, base.shell, 0.62, 0, 0, 'cord'],
  black: [PART.suit, base.suit, 0.32, 0.1, 0, 'lacquer'],
  soft: [PART.suit, 0x20222b, 0.5, 0.1, 0, { of: 'lacquer', twist: 0.5 }],
  red: [PART.trim, base.trim, 0.36, 0, 0, 'lacquer'],
  lining: [PART.trim, 0x3a0c11, 0.85, 0, 0, 'cloth'],
  hakama: [PART.shell, 0x7a121d, 0.8, 0, 0, { of: 'cloth', twist: 0.6 }],
  indigo: [PART.boots, base.boots, 0.85, 0, 0, { of: 'cloth', twist: 0.6 }],
  night: [PART.boots, 0x10141f, 0.9, 0, 0, 'cloth'],
  straw: [PART.metal, 0xb89a62, 0.85, -0.0, 0, 'cord'],
  gold: [PART.metal, base.metal, 0.26, 1, 0, 'metal'],
  iron: [PART.suit, 0x3a3f4a, 0.36, 0.85, 0, 'metal'],
  void: [PART.boots, 0x050608, 0.9, 0],
  eye: [PART.visor, base.visor, 0.4, 0, 4.2],
  orb: [PART.core, base.core, 0.3, 0, 1.15],
  white: [PART.metal, 0xf2ece0, 0.7, -0.0, 0, 'fur'],
};
const laced = (side) => [SIDE[side], CLOTH[side], 0.62, 0, 0, 'cord'];

/** Rows of small plates laced to each other. Every row hangs over the one below it, and its lip catches the light. */
function lames(b, place, [x0, x1], [y0, y1], n, skin, { nu = 8, silk = () => P.silk, wrap = false, off = 0.008, lip = () => P.black } = {}) {
  const high = (y1 - y0) / n, edge = Math.min(0.017, high * 0.36);
  for (let i = 0; i < n; i++) {
    const low = y0 + i * high, seam = low + high - edge;
    b.add(strip(place, [x0, x1], [low + 0.004, seam], [off, off * 0.6], nu, 2, wrap), silk(i), skin);
    b.add(moulding(place, [x0, x1], [[seam - 0.001, off * 0.5], [seam + 0.001, off * 0.95], [low + high + 0.003, off * 0.4]], nu, wrap), P.black, skin);
    b.add(moulding(place, [x0, x1], [[low, off * 0.2], [low - 0.001, off + 0.003], [low + 0.006, off + 0.004], [low + 0.008, off * 0.9]], nu, wrap), lip(i), skin);
  }
}

/** A plate that hangs free, with rows on its front, a lining behind and a rim down both sides. */
function apron(b, place, xs, ys, n, skin, options = {}) {
  lames(b, place, xs, ys, n, skin, options);
  b.add(flip(strip(place, xs, [ys[0], ys[1]], [-0.002], options.nu ?? 8, 4)), P.lining, skin);
  for (const x of xs) b.add(tube([0, 0.33, 0.67, 1].map((t) => place(x, ys[0] - 0.002 + (ys[1] - ys[0]) * t, 0.005, new THREE.Vector3()).toArray()), () => [0.0062, 0.0075], { sides: 4, steps: 5 }), P.black, skin);
}

// Three swirls of wind chasing each other, the house mark. Each is a drop with a tail that runs out along the rim.
const swirl = (r) => [0, 1, 2].map((k) => {
  const turn = (k * PI * 2) / 3, h = r * 0.37, far = r - h, pts = [], at = (a, q) => pts.push([Math.cos(a) * q, Math.sin(a) * q]);
  for (let i = 0; i <= 6; i++) { const a = turn - (i / 6) * PI; pts.push([Math.cos(turn) * far + Math.cos(a) * h, Math.sin(turn) * far + Math.sin(a) * h]); }
  for (let i = 1; i <= 7; i++) { const t = i / 7; at(turn + t * 1.95, r - 2 * h * (1 - t) ** 1.35); }
  for (let i = 5; i >= 1; i--) at(turn + (i / 6) * 1.95, r);
  return pts;
});
const mark = (place, r) => join(swirl(r * 0.94).map((s) => panel(place, s, { height: 0.0055, bevel: 0.002, sink: 0.002, inner: 1, step: 1 })));

const DO = new Loft([
  [1.045, 0.158, 0.118, 0.122, 0, 0.002, 2.4],
  [1.1, 0.158, 0.122, 0.122, 0, 0.002, 2.4],
  [1.18, 0.168, 0.134, 0.13, 0, 0.001, 2.45],
  [1.27, 0.182, 0.146, 0.138, 0, 0, 2.5],
  [1.345, 0.188, 0.144, 0.14, 0, 0.001, 2.5],
  [1.4, 0.176, 0.124, 0.13, 0, 0.004, 2.4],
  [1.45, 0.146, 0.095, 0.108, 0, 0.01, 2.2],
]);
const SKIRT = new Loft([
  [0.775, 0.252, 0.21, 0.222, 0, 0.004, 2.3],
  [0.86, 0.224, 0.182, 0.192, 0, 0.003, 2.3],
  [0.97, 0.186, 0.146, 0.15, 0, 0.002, 2.35],
  [1.06, 0.16, 0.121, 0.122, 0, 0.002, 2.4],
]);

function body(b) {
  b.add(TORSO.mesh(20, 10, { k0: 1.36 }), P.indigo, torsoSkin);
  lames(b, round(DO), [-PI, PI], [1.062, 1.352], 5, torsoSkin, { nu: 44, wrap: true });
  // The collar plates before and behind.
  const chest = onto(DO, 0, 1.392), high = mirrored([[0, 0.03], [0.045, 0.034], [0.094, 0.052, 0.012], [0.112, 0.012], [0.106, -0.036, 0.01], [0, -0.042]]);
  b.add(panel(chest, rounded(high), { height: 0.014, bevel: 0.005, dome: 0.004 }), P.black, 'chest');
  b.add(trim(chest, rounded(high), { width: 0.0075, height: 0.019 }), P.gold, 'chest');
  b.add(studs(chest, [[-0.082, 0.018], [0.082, 0.018], [-0.08, -0.018], [0.08, -0.018]], 0.0062), P.gold, 'chest');
  b.both(() => { b.add(curl(chest, 0.036, -0.006, 0.02, { hand: 1, turns: 1.5, from: 2.4, lift: 0.017 }), P.gold, 'chest'); });
  const nape = onto(DO, PI, 1.385), low = mirrored([[0, 0.036], [0.1, 0.04, 0.012], [0.118, -0.03, 0.012], [0, -0.05]]);
  b.add(panel(nape, rounded(low), { height: 0.014, bevel: 0.005 }), P.black, 'chest');
  b.add(trim(nape, rounded(low), { width: 0.007, height: 0.019 }), P.gold, 'chest');

  // The house mark on the breast, in a ring.
  const heart = onto(DO, 0, 1.262);
  b.add(panel(heart, ellipse(0.046, 0.046, 28), { height: 0.019, bevel: 0.004, dome: 0.004, inner: 2, step: 0.02 }), P.red, 'chest');
  b.add(trim(heart, ellipse(0.0475, 0.0475, 28), { width: 0.008, height: 0.026, step: 0.02 }), P.gold, 'chest');
  b.add(mark((x, y, lift, out) => heart(x, y, lift + 0.022, out), 0.036), P.gold, 'chest');

  // A sash, tied in front.
  b.add(strap(DO, [[-PI, 1.064], [-PI / 2, 1.064], [0, 1.058], [PI / 2, 1.064], [PI, 1.064]], 0.034, 0.014, 34), [PART.shell, 0x7d101b, 0.75, 0, 0, { of: 'cloth', twist: 0.6 }], 'hips');
  b.add(bead(round(DO), [[-PI, 1.066], [-PI / 2, 1.066], [0, 1.061], [PI / 2, 1.066], [PI, 1.066]], 0.0055, { lift: 0.017, steps: 40, sides: 6 }), P.gold, 'hips');
  const knot = onto(DO, 0, 1.058);
  b.add(panel(knot, rounded([[0.024, -0.017], [0.024, 0.017], [-0.024, 0.017], [-0.024, -0.017]], 0.008), { height: 0.03, bevel: 0.008, dome: 0.004 }), [PART.shell, 0x7d101b, 0.75, 0, 0, 'cloth'], 'hips');
  // Trousers seat under the skirt.
  const seat = new Loft([[0.835, 0.05, 0.05, 0.06], [0.86, 0.112, 0.086, 0.098, 0, 0.002, 2.3], [0.91, 0.16, 0.1, 0.116, 0, 0.004, 2.5], [0.97, 0.158, 0.108, 0.118, 0, 0.002, 2.4], [1.05, 0.15, 0.11, 0.112, 0, 0.002, 2.3]]);
  b.add(seat.mesh(20, 5, { capStart: true }), P.hakama, 'hips');
}

// Eight aprons round the hips. Those in front go with the thighs, the others hang like the tails of a coat.
function skirt(b) {
  const front = (v) => { const w = smooth(v.y, 1.05, 0.9) * 0.82; return ['hips', 1 - w, 'thighL', w]; };
  const side = (v) => { const w = smooth(v.y, 1.05, 0.88) * 0.4, tails = tailSkin(v); return ['thighL', w, ...tails.map((x, i) => (i % 2 ? x * (1 - w) : x))].slice(0, 8); };
  b.apart(3, () => b.both(() => {
    for (const [a, wide, skin] of [[-0.4, 0.345, front], [-1.17, 0.36, side], [-1.96, 0.36, tailSkin], [-2.74, 0.355, tailSkin]]) apron(b, round(SKIRT), [a - wide, a + wide], [0.79, 1.052], 4, skin, { nu: 7, lip: (i) => (i ? P.black : P.gold) });
  }));
}

const TROUSER = new Loft([
  [0.36, 0.055, 0.052, 0.066, HIP[0], 0.008],
  [0.4, 0.062, 0.06, 0.072, HIP[0], 0.007],
  [0.45, 0.08, 0.078, 0.084, HIP[0], 0.004],
  [0.53, 0.088, 0.092, 0.086, HIP[0], 0.001],
  [0.64, 0.09, 0.094, 0.09, HIP[0], 0],
  [0.76, 0.092, 0.094, 0.095, HIP[0], 0.002],
  [0.86, 0.09, 0.092, 0.098, HIP[0], 0.004],
  [0.95, 0.078, 0.084, 0.094, HIP[0], 0.004],
  [1.0, 0.02, 0.02, 0.02, HIP[0], 0],
], {
  relief: (a, k) => {
    const bag = smooth(k, 0.38, 0.46) * (1 - smooth(k, 0.86, 0.95));
    return bag * (0.007 * Math.sin(a * 7 + Math.sin(k * 14) * 1.2) + 0.004 * Math.sin(k * 46 + Math.cos(a * 2) * 2)) + 0.004 * (1 - smooth(k, 0.4, 0.46)) * Math.sin(a * 11);
  },
});

function leg(b) {
  b.add(TROUSER.mesh(24, 18), P.hakama, legSkin);
  b.add(SHAFT.mesh(14, 6), P.night, bootSkin);
  // Greaves of upright splints, tied on with cords.
  for (const [a, wide, k0, k1] of [[0, 0.021, 0.118, 0.372], [-0.86, 0.0185, 0.128, 0.352], [0.86, 0.0185, 0.128, 0.352], [-1.68, 0.017, 0.14, 0.335], [1.68, 0.017, 0.14, 0.335]]) {
    const mid = (k0 + k1) / 2, half = (k1 - k0) / 2, place = onto(SHAFT, a, mid), shape = rounded([[wide, -half], [wide, half * 0.86], [0, half], [-wide, half * 0.86], [-wide, -half]], 0.006);
    b.add(panel(place, shape, { height: 0.013, bevel: 0.004, inner: 2, step: 0.022 }), P.black, 'shinL');
    b.add(trim(place, shape, { width: 0.005, height: 0.0165, step: 0.022 }), P.gold, 'shinL');
  }
  for (const k of [0.168, 0.3]) b.add(bead(round(SHAFT), [[-PI, k], [-PI / 2, k], [0, k - 0.004], [PI / 2, k], [PI, k]], 0.0075, { lift: 0.017, steps: 26, sides: 6 }), P.silk, 'shinL');
  // The knee.
  const knee = onto(TROUSER, 0, 0.523), hex = rounded(mirrored([[0, 0.078], [0.046, 0.052], [0.056, -0.02], [0.034, -0.066], [0, -0.076]]), 0.008);
  b.add(panel(knee, hex, { height: 0.016, bevel: 0.006, dome: 0.012, inner: 3 }), P.black, legSkin);
  b.add(trim(knee, hex, { width: 0.007, height: 0.021 }), P.gold, legSkin);
  b.add(mark((x, y, lift, out) => knee(x, y + 0.004, lift + 0.025, out), 0.024), P.gold, legSkin);
}

function foot(b) {
  b.add(FOOT.mesh(14, 12, { capStart: true, capEnd: true }), P.night, 'footL');
  // Three plates over the toes, each under the next.
  for (const [z, long, wide] of [[-0.128, 0.03, 0.98], [-0.092, 0.03, 1.02], [-0.052, 0.034, 1.08]]) {
    const place = (x, y, lift, out) => FOOT.point(x, z - y, lift, out);
    b.add(moulding(place, [-1.45 * wide, 1.45 * wide], [[-long, 0.003], [-long + 0.003, 0.012], [long - 0.004, 0.0165], [long, 0.012], [long + 0.001, 0]], 12), P.black, 'footL');
    b.add(bead((x, y, lift, out) => place(x, y, lift, out), [[-1.4 * wide, long - 0.002], [-0.7, long - 0.002], [0, long - 0.002], [0.7, long - 0.002], [1.4 * wide, long - 0.002]], 0.0032, { lift: 0.0165, sides: 4, steps: 12 }), P.gold, 'footL');
  }
  // Rope sandals.
  const sole = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * PI * 2, z = -0.043 - Math.cos(a) * 0.139, t = (z + 0.182) / 0.278, w = 0.05 - 0.012 * smooth(t, 0.35, 0.62) + 0.002 * smooth(t, 0.7, 0.9); return [HIP[0] - 0.002 + Math.sin(a) * w * Math.min(1, 1.25 * Math.abs(Math.sin(a)) ** 0.2 + 0.05), z]; });
  const tread = sole.map(([x, z]) => [x, -z]);
  b.add(flip(panel((x, y, lift, out) => out.set(x, 0.012 + lift, -y), tread, { height: 0.014, bevel: 0.006, sink: 0.014, inner: 2, step: 0.03 })), P.straw, 'footL');
  b.add(panel((x, y, lift, out) => out.set(x, 0.002 - lift, -y), tread, { height: 0.005, bevel: 0.003, sink: 0.008, inner: 2, step: 0.03 }), P.straw, 'footL');
  for (const [z, high] of [[-0.012, 0.05], [0.052, 0.075]]) b.add(tube([-1, -0.6, 0, 0.6, 1].map((t) => [HIP[0] + t * 0.049, 0.022 + high * Math.sqrt(1 - t * t * 0.98), z + 0.02 * Math.abs(t)]), 0.0062, { sides: 6, steps: 14 }), P.silk, 'footL');
}

const KOTE = new Loft([
  [0.9, 0.034, 0.034, 0.034, SX, SZ],
  [0.95, 0.042, 0.043, 0.043, SX, SZ],
  [1.05, 0.051, 0.05, 0.053, SX, SZ],
  [1.11, 0.055, 0.053, 0.058, SX, SZ],
  [1.16, 0.057, 0.055, 0.061, SX, SZ],
  [1.24, 0.062, 0.062, 0.063, SX, SZ],
  [1.34, 0.066, 0.068, 0.069, SX, SZ],
  [1.41, 0.066, 0.068, 0.07, SX, SZ],
  [1.47, 0.05, 0.052, 0.054, SX, SZ],
  [1.5, 0.006, 0.006, 0.006, SX, SZ],
], { relief: (a, k) => 0.0045 * Math.sin(k * 92 + Math.cos(a) * 1.8) * smooth(k, 1.1, 1.16) * (1 - smooth(k, 1.36, 1.43)) + 0.003 * Math.sin(a * 5 + k * 20) * smooth(k, 1.14, 1.2) });

function arm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  b.add(KOTE.mesh(16, 18), P.indigo, armSkin);
  // Splints along the forearm, a chased plate in the racer's colour on its outside.
  const guard = onto(KOTE, -PI / 2, 1.01), shape = rounded([[0.05, -0.066], [0.056, 0.05], [0.03, 0.078], [0, 0.086], [-0.03, 0.078], [-0.056, 0.05], [-0.05, -0.066]], 0.01);
  b.add(panel(guard, shape, { height: 0.014, bevel: 0.005, dome: 0.004 }), accent(side, 0.78, 0.36, 0.1, 0, 'lacquer'), 'foreL');
  b.add(trim(guard, shape, { width: 0.0065, height: 0.019 }), P.gold, 'foreL');
  for (const a of [0.55, 1.35, 2.15]) {
    const place = onto(KOTE, a, 1.005), splint = rounded([[0.013, -0.06], [0.013, 0.05], [0, 0.066], [-0.013, 0.05], [-0.013, -0.06]], 0.005);
    b.add(panel(place, splint, { height: 0.011, bevel: 0.0035, inner: 1, step: 0.02 }), P.black, 'foreL');
    b.add(studs(place, [[0, -0.046], [0, 0.04]], 0.0045), P.gold, 'foreL');
  }
  for (const k of [0.928, 1.098]) b.add(strap(KOTE, [[-PI, k], [-PI / 2, k], [0, k], [PI / 2, k], [PI, k]], 0.013, 0.008, 20), P.gold, 'foreL');
  launcher(b, side);
  hand(b, { glove: P.night, back: P.black });

  // The great shoulder guard, a board of rows that hangs from the shoulder and swings with the arm.
  const board = onFlat([SX - 0.092, 1.352, SZ + 0.004], [-0.955, 0.296, 0], [0.296, 0.955, 0], 5.6), pad = 'padL';
  apron(b, board, [-0.104, 0.104], [-0.142, 0.09], 5, pad, { nu: 9, silk: (i) => (i === 1 || i === 3 ? laced(side) : P.silk), lip: (i) => (i ? P.black : P.gold), off: 0.009 });
  const top = rounded([[0.11, 0.088], [0.11, 0.122], [0.082, 0.142], [-0.082, 0.142], [-0.11, 0.122], [-0.11, 0.088]], 0.008, 2);
  b.add(panel(board, top, { height: 0.014, bevel: 0.005, inner: 2 }), P.black, pad);
  b.add(flip(panel((x, y, lift, out) => board(x, y, -lift - 0.004, out), top, { height: 0.002, bevel: 0.001, sink: 0.004, inner: 1 })), P.lining, pad);
  b.add(trim(board, top, { width: 0.0065, height: 0.019 }), P.gold, pad);
  b.add(studs(board, [[-0.078, 0.114], [0.078, 0.114]], 0.0068), P.gold, pad);
  b.add(mark((x, y, lift, out) => board(x, y + 0.115, lift + 0.013, out), 0.021), P.gold, pad);
  // The cord it hangs from.
  b.add(tube([[SX - 0.03, 1.476, SZ - 0.05], [SX - 0.012, 1.5, SZ - 0.02], [SX - 0.012, 1.5, SZ + 0.03], [SX - 0.03, 1.476, SZ + 0.056]], 0.0068, { sides: 6, steps: 10 }), laced(side), pad);
  b.group = 0;
}

const BOWL = new Loft([
  [1.648, 0.126, 0.142, 0.152, 0, 0.001, 2.05],
  [1.676, 0.129, 0.145, 0.157, 0, 0.001, 2.05],
  [1.72, 0.125, 0.139, 0.152, 0, 0.001],
  [1.765, 0.108, 0.119, 0.131, 0, 0.002],
  [1.8, 0.077, 0.085, 0.094, 0, 0.003],
  [1.822, 0.038, 0.043, 0.047, 0, 0.004],
  [1.828, 0.004, 0.004, 0.004, 0, 0.005],
]);
// The neck guard flares out from the rim of the bowl.
const NECK = new Loft([
  [1.552, 0.196, 0.2, 0.216, 0, 0.004, 2.1],
  [1.6, 0.172, 0.18, 0.194, 0, 0.003, 2.1],
  [1.664, 0.134, 0.15, 0.162, 0, 0.001, 2.05],
]);

function helmet(b) {
  b.add(HELMET.mesh(20, 8, { k1: 1.7 }), P.void, 'head');
  b.add(BOWL.mesh(32, 9), P.black, 'head');
  // Ribs from the rim to the crown, with a row of rivets between.
  for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * PI * 2; b.add(bead(round(BOWL), [[a, 1.654], [a, 1.7], [a, 1.75], [a, 1.792], [a, 1.816]], 0.0036, { lift: 0.001, sides: 4, steps: 9 }), P.black, 'head'); }
  for (const a of [-0.3, 0, 0.3]) { const place = onto(BOWL, a, 1.742); b.add(panel(place, rounded([[0.008, -0.052], [0.0095, 0.02], [0, 0.052 - Math.abs(a) * 0.05], [-0.0095, 0.02], [-0.008, -0.052]], 0.003), { height: 0.0085, bevel: 0.003, inner: 1, step: 0.02 }), P.gold, 'head'); }
  b.add(stand(hoop(0.026, 0.015, 0.009, 20), [0, 1.8265, 0.005], [0, 1, 0]), P.gold, 'head');
  b.add(stand(dome(0.0155, 0.014, 14, 4), [0, 1.828, 0.005], [0, 1, 0]), P.silk, 'head');
  b.add(strap(BOWL, [[-PI, 1.657], [-PI / 2, 1.657], [0, 1.657], [PI / 2, 1.657], [PI, 1.657]], 0.017, 0.007, 36), P.black, 'head');
  b.add(bead(round(BOWL), [[-PI, 1.667], [-PI / 2, 1.667], [0, 1.667], [PI / 2, 1.667], [PI, 1.667]], 0.0035, { lift: 0.007, sides: 4, steps: 36 }), P.gold, 'head');
  // The peak.
  const peak = (x, y, lift, out) => { const out1 = BOWL.point(x, 1.656, 0, out), t = y; out1.x *= 1 + t * 0.26; out1.z -= t * 0.052 * Math.cos(x * 0.86); out1.y += lift - 0.026 * t * t + 0.004; return out1; }, arc = [-1.08, 1.08];
  b.add(strip(peak, arc, [1, 0], [0.004], 18, 4), P.black, 'head');
  b.add(flip(strip(peak, arc, [1, 0], [-0.003], 18, 4)), P.red, 'head');
  b.add(bead(peak, [-1.08, -0.8, -0.4, 0, 0.4, 0.8, 1.08].map((x) => [x, 1]), 0.0052, { sides: 6, steps: 24 }), P.gold, 'head');

  // The neck guard gives way to the back when the head tips over in a dive.
  const nape = (v) => { const w = smooth(v.y, 1.665, 1.56) * smooth(v.z, 0, 0.12) * 0.5; return ['head', 1 - w, 'neck', w * 0.6, 'chest', w * 0.4]; };
  lames(b, round(NECK), [1.2, PI * 2 - 1.2], [1.556, 1.662], 4, nape, { nu: 30, off: 0.007, lip: (i) => (i ? P.black : P.gold) });
  b.add(flip(strip(round(NECK), [1.2, PI * 2 - 1.2], [1.555, 1.662], [-0.002], 30, 3)), P.lining, nape);
  b.both((side) => {
    // Its front ends are turned back like wings.
    const wing = onFlat([-0.166, 1.654, -0.054], [-0.62, 0.05, -0.78], [0, 1, 0.05], 5), shape = rounded([[0.03, -0.044], [0.04, 0.012], [0.03, 0.044], [-0.026, 0.04], [-0.044, 0.004], [-0.03, -0.05]], 0.012);
    b.add(panel(wing, shape, { height: 0.007, bevel: 0.003, dome: 0.004, inner: 2 }), accent(side, 0.8, 0.34, 0.1, 0, 'lacquer'), 'head');
    b.add(flip(panel((x, y, lift, out) => wing(x, y, -lift, out), shape, { height: 0.004, bevel: 0.002, inner: 1 })), P.black, 'head');
    b.add(trim(wing, shape, { width: 0.006, height: 0.012 }), P.gold, 'head');
    b.add(mark((x, y, lift, out) => wing(x, y, lift + 0.009, out), 0.021), P.gold, 'head');
    // Chin cord.
    b.add(tube([[-0.118, 1.655, -0.03], [-0.108, 1.59, -0.062], [-0.052, 1.532, -0.108], [0, 1.52, -0.122]], 0.0058, { sides: 6, steps: 12 }), laced(side), 'head');
  });
}

// A mask of a scowling old man, as warriors wore to frighten each other.
function mask(b) {
  const place = onto(HELMET, 0, 1.592), shape = rounded(mirrored([[0, 0.028], [0.022, 0.022], [0.06, 0.012], [0.1, 0.034], [0.124, 0.022], [0.118, -0.014], [0.082, -0.044], [0.04, -0.058], [0, -0.06]]), 0.008);
  b.add(panel(place, shape, { height: 0.012, bevel: 0.005, dome: 0.006, inner: 5, step: 0.009, spine: [[-0.06, -0.012], [0.06, -0.012]] }), P.red, 'head');
  b.add(trim(place, shape, { width: 0.005, height: 0.0165, step: 0.009 }), P.gold, 'head');
  // Nose, cheeks and the folds between them.
  b.add(tube([[0, 1.636, -0.128], [0, 1.618, -0.145], [0, 1.6, -0.16], [0, 1.588, -0.156], [0, 1.584, -0.138]], (t) => { const q = 0.0085 + 0.0095 * Math.sin(PI * Math.min(1, t * 0.95)) ** 2; return [q * 0.8, q]; }, { sides: 9, steps: 12, up: new THREE.Vector3(1, 0, 0) }), P.red, 'head');
  b.both(() => {
    b.add(panel(shifted(place, -0.062, -0.002, 0.35), ellipse(0.026, 0.0165, 18), { height: 0.017, bevel: 0.008, dome: 0.007, inner: 2 }), P.red, 'head');
    for (const [pts, r] of [[[[-0.014, 0.008], [-0.03, -0.004], [-0.04, -0.022], [-0.038, -0.042]], 0.0042], [[[-0.026, 0.014], [-0.05, 0.022], [-0.082, 0.024]], 0.0036], [[[-0.09, 0.012], [-0.094, -0.008], [-0.082, -0.028]], 0.0036]]) b.add(bead(place, pts, r, { lift: 0.014, sides: 6, steps: 10 }), P.red, 'head');
    // White whiskers.
    for (let i = 0; i < 4; i++) { const from = place(-0.012 - i * 0.007, -0.009 - i * 0.0015, 0.013, new THREE.Vector3()); b.add(lock(from, [-0.75 - i * 0.05, -0.36 - i * 0.16, -0.42 + i * 0.1], 0.052 - i * 0.005, 0.0056, [-0.1, 0.32, 0.15]), P.white, 'head'); }
    // Eyes under the peak.
    const eye = onto(HELMET, -0.36, 1.642), slit = blob([[0.03, -0.01], [0.006, 0.004], [-0.022, 0.0105], [-0.03, 0.006], [-0.012, -0.005], [0.012, -0.0115]], 3);
    b.add(panel(eye, slit, { height: 0.005, bevel: 0.002, inner: 1, step: 0.006 }), P.eye, 'head');
  });
  const mouth = blob([[-0.034, -0.022], [0, -0.017], [0.034, -0.022], [0.036, -0.036], [0.018, -0.043], [0, -0.041], [-0.018, -0.043], [-0.036, -0.036]], 3);
  b.add(panel(place, mouth, { height: 0.0165, bevel: 0.002, inner: 1 }), P.void, 'head');
  b.add(bead(place, mouth, 0.0036, { closed: true, lift: 0.0175, steps: 32 }), P.red, 'head');
  for (let i = 0; i < 6; i++) for (const y of [-0.0245, -0.0365]) { const x = -0.0255 + i * 0.0102, at = place(x, y + Math.abs(x) * (y > -0.03 ? -0.1 : 0.06), 0.0178, new THREE.Vector3()); b.add(face(prism(rounded([[0.0042, -0.0052], [0.0042, 0.0052], [-0.0042, 0.0052], [-0.0042, -0.0052]], 0.0018, 2), 0.006, { bevel: 0.0012 }), at.toArray(), [x * 6, 0, -1]), P.gold, 'head'); }
  // A beard on the chin.
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.0075; b.add(lock(place(x, -0.052, 0.01, new THREE.Vector3()), [x * 14, -1, -0.25], 0.044 - Math.abs(i - 2) * 0.007, 0.0065, [0, 0, 0.3]), P.white, 'head'); }
}

// Two swords crossed on the back, one bound in each colour, and a little sun where they meet.
function swords(b) {
  b.apart(4, () => b.both((side) => {
    const z = side === 'L' ? 0.198 : 0.232, lean = 0.80, way = new THREE.Vector3(Math.sin(lean), Math.cos(lean), 0), across = new THREE.Vector3(Math.cos(lean), -Math.sin(lean), 0), mid = new THREE.Vector3(0, 1.225, z);
    // t runs along the sword from its tip to the end of the grip. It is a little bent, as they all are.
    const at = (t) => mid.clone().addScaledVector(way, t).addScaledVector(across, -0.55 * (t - 0.05) ** 2 * 0.55).toArray(), path = (from, to, n = 5) => Array.from({ length: n }, (_, i) => at(from + ((to - from) * i) / (n - 1)));
    const BACK = new THREE.Vector3(0, 0, 1);
    b.add(tube(path(-0.42, 0.178, 7), (t) => [0.0145 * (0.86 + 0.14 * t), 0.0215 * (0.86 + 0.14 * t)], { sides: 10, steps: 16, up: BACK }), P.black, 'chest');
    for (const [from, to, fat] of [[-0.43, -0.385, 1.16], [-0.1, -0.085, 1.22], [0.05, 0.062, 1.2], [0.158, 0.184, 1.22]]) b.add(tube(path(from, to, 3), () => [0.0145 * fat, 0.0215 * fat], { sides: 10, steps: 3, up: BACK }), P.gold, 'chest');
    b.add(face(prism(ellipse(0.038, 0.034, 20), 0.008, { bevel: 0.0025 }), at(0.19), way.toArray(), [0, 0, 1]), P.gold, 'chest');
    b.add(tube(path(0.194, 0.405, 6), (t) => [0.0125 + 0.0022 * Math.abs(Math.sin(t * PI * 7)), 0.0185 + 0.0022 * Math.abs(Math.sin(t * PI * 7))], { sides: 10, steps: 28, up: BACK }), laced(side), 'chest');
    b.add(tube(path(0.402, 0.424, 3), () => [0.0165, 0.0225], { sides: 10, steps: 3, up: BACK }), P.gold, 'chest');
    // Cords from the sheath.
    b.add(tube([at(0.13), [at(0.1)[0] + 0.035, at(0.1)[1] - 0.05, z + 0.03], [at(0.02)[0] + 0.045, at(0.02)[1] - 0.07, z + 0.028], at(-0.03)], 0.0055, { sides: 6, steps: 14 }), laced(side), 'chest');
    // Straps that hold them, over the shoulder and round the ribs.
    b.add(strap(DO, [[-0.35, 1.3], [-0.62, 1.37], [-1.2, 1.435], [-2.1, 1.41], [-2.7, 1.32], [-PI, 1.23]], 0.026, 0.02, 24), [PART.trim, 0x3b1410, 0.55, 0, 0, 'leather'], 'chest');
  }));
  b.add(face(map(lathe([[0, -0.012], [0.05, -0.012], [0.054, -0.006], [0.054, 0.006], [0.046, 0.014], [0.036, 0.014], [0.033, 0.008]], 28), (v) => v.set(v.x, v.z, v.y)), [0, 1.225, 0.246], [0, 0, 1]), P.gold, 'chest');
  b.add(stand(dome(0.0335, 0.021, 20, 5), [0, 1.225, 0.252], [0, 0, 1]), P.orb, 'chest');
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; b.add(stand(dome(0.0045, 0.004, 8, 2), [Math.cos(a) * 0.0415, 1.225 + Math.sin(a) * 0.0415, 0.2595], [0, 0, 1]), P.black, 'chest'); }
}

export default {
  base,
  skins: {
    shogun: { wash: 0.85, fx: [0xffa726, 0xffd98a] },
    'shogun-jade': { shell: [0x0f8f6a], suit: [0x10201f], trim: [0x0c4a40], boots: [0x1c2a2c], metal: [0xd8b56a, 0.9], visor: [0x7dffcf], core: [0x8dffd4], wash: 0.8, fx: [0x35d6a0, 0xbfffe6] },
    'shogun-snow': { shell: [0x86b9dc, 0.9], suit: [0xe9eef4, 1, -0.05], trim: [0x3c5f86], boots: [0x44566e], metal: [0xcfd9e6, 0.85], visor: [0x66d9ff], core: [0xa9ecff], wash: 0.8, fx: [0x58c9ff, 0xe6f8ff] },
  },
  fit: { size: 1.13, shift: [0, 0.012, 0.004] },

  build(b) {
    body(b);
    scarfWrap(b, { wide: 0.004 });
    skirt(b);
    b.both((side) => { leg(b); foot(b); arm(b, side); });
    helmet(b);
    mask(b);
    swords(b);
  },

  // A golden moon over the brow.
  crest(b) {
    const moon = crescent(0.128, 0.5, 0.66, 22), at = [0, 1.834, -0.128], way = [0, 0.16, -1];
    b.add(face(prism(moon, 0.011, { bevel: 0.0042 }), at, way), P.gold, 'head');
    b.add(face(prism(ellipse(0.027, 0.027, 24), 0.014, { bevel: 0.004 }), [0, 1.722, -0.1535], way), P.gold, 'head');
    b.add(stand(dome(0.0185, 0.01, 18, 4), [0, 1.7225, -0.16], way), P.red, 'head');
    b.add(face(brick([0.018, 0.05, 0.012], { bevel: 0.003 }), [0, 1.692, -0.147], way), P.gold, 'head');
  },
};
