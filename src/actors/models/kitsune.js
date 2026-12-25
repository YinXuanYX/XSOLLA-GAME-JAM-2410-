import * as THREE from 'three';
import { Loft, flip, grid, lathe, map, strap, tube } from '../shapes.js';
import { bead, blob, dice, dome, ellipse, face, hoop, horn, mirrored, moulding, onto, panel, prism, round, rounded, shifted, stand, strip, trim } from '../kit.js';
import { CLOTH, PART, SIDE, accent } from '../paint.js';
import { HIP, SHOULDER } from '../skeleton.js';
import { FOOT, HELMET, SHAFT, SLEEVE, armSkin, bootSkin, hand, launcher, legSkin, scarfWrap, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep, { clamp, lerp } = THREE.MathUtils;
const [SX, , SZ] = SHOULDER;
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// A fox spirit in the silk of a shrine. The silk takes the racer's colour and shows between nine pale tails.
const base = { shell: 0xb02c18, suit: 0x9a3a17, trim: 0xf0ddba, boots: 0xe6e2d8, metal: 0xe0a83e, visor: 0x4fdcff, core: 0x46cfff };
const P = {
  silk: [PART.shell, base.shell, 0.6, 0, 0, { of: 'cloth', twist: 0.6 }],
  deep: [PART.shell, 0x861b0f, 0.7, 0, 0, { of: 'cloth', twist: 0.6 }],
  ink: [PART.suit, 0x2a1813, 0.85, 0, 0, 'cloth'],
  hide: [PART.suit, 0x3a2119, 0.55, 0, 0, 'leather'],
  sole: [PART.suit, 0x20130f, 0.85, 0],
  paint: [PART.suit, 0xb52a14, 0.32, 0, 0, 'lacquer'],
  brocade: [PART.suit, 0x4a2410, 0.45, 0.3, 0, { of: 'filigree', twist: 0.5 }],
  linen: [PART.boots, 0xcfc9bb, 0.8, 0, 0, 'cloth'],
  paper: [PART.boots, 0xd6d2c8, 0.75, 0],
  glaze: [PART.boots, 0xd4d0c8, 0.3, 0, 0, 'lacquer'],
  rope: [PART.boots, 0xcdbf9e, 0.8, 0, 0, 'cord'],
  gold: [PART.metal, base.metal, 0.26, 1, 0, 'metal'],
  void: [PART.suit, 0x160d0a, 0.9, 0],
  eye: [PART.visor, base.visor, 0.4, 0, 3.4],
};
const dyed = (side, fab = 'cord') => [SIDE[side], CLOTH[side], 0.7, 0, 0, fab];

// Fur is russet at the skin, warm white above it and pale at the ends. t runs from the skin to the ends, shade darkens it.
const RUSSET = new THREE.Color(base.suit), CREAM = new THREE.Color(base.trim), PALE = new THREE.Color(base.boots), _c = new THREE.Color(), _v = vec();
const furry = (t, shade = 1) => (t < 0.58 ? _c.copy(RUSSET).lerp(CREAM, smooth(t, 0.16, 0.56)) : _c.copy(CREAM).lerp(PALE, smooth(t, 0.66, 0.9))).multiplyScalar(shade);
const furred = (t) => (t < 0.33 ? PART.suit : t < 0.78 ? PART.trim : PART.boots);
const fur = (at, shade = () => 1) => [(v) => furred(at(v)), (v) => furry(at(v), shade(v)), 0.8, 0, 0, 'fur'];

/** A lock of fur through four points, flat toward `out` and thickest before its middle. */
const lockOf = (pts, out, wide, { sides = 6, steps = 6, thick = 0.36 } = {}) => tube(pts.map((p) => p.toArray()), (t) => { const q = wide * Math.min(1, 0.6 + 1.7 * t) * Math.max(0.03, 1 - t ** 1.7) ** 0.85; return [q * thick, q]; }, { sides, steps, up: out, caps: false });
/** The same from `at` along `way`, its tip bent toward `out`. */
const tuft = (at, way, out, long, wide, bend = 0.15, options) => { const w = way.clone().normalize(), n = out.clone().addScaledVector(w, -out.dot(w)).normalize(); return lockOf([0, 0.35, 0.7, 1].map((t) => at.clone().addScaledVector(w, long * t).addScaledVector(n, long * bend * t * t)), n, wide, options); };

// ---- tails ----

// Nine of them: where each leaves the seat, seen from behind and counted from straight up, how far out it reaches, how far
// back, how fat it is, and the bones it hangs on.
const ROOT = 0.96;
const TAILS = [
  [0, 0.34, 0.33, 0.076, [['0', 'L', 0.5], ['0', 'R', 0.5]]],
  [0.58, 0.53, 0.34, 0.084, [['0', 'L', 1]]],
  [1.13, 0.68, 0.35, 0.09, [['0', 'L', 0.5], ['1', 'L', 0.5]]],
  [1.68, 0.76, 0.35, 0.09, [['1', 'L', 1]]],
  [2.24, 0.68, 0.33, 0.08, [['1', 'L', 1]]],
].map(([a, reach, back, fat, chains]) => ({ fat, chains, curve: new THREE.CatmullRomCurve3([[0.04, 0.24, 0], [0.24, 0.62, 0.04], [0.5, 0.94, 0.1], [0.77, 1.06, 0.07], [1, 1, -0.13]].map(([r, z, turn]) => { const t = a && a + turn; return vec(-Math.sin(t) * reach * r, ROOT + Math.cos(t) * reach * r, back * z); }), false, 'centripetal') }));
const along = (k, t) => TAILS[k].curve.getPointAt(t).toArray();

// A stalk first, then a full brush that runs out to a point.
const brush = (t) => (0.36 + 0.64 * smooth(t, 0.1, 0.62)) * (t < 0.6 ? 1 : Math.max(0, 1 - ((t - 0.6) / 0.4) ** 1.6) ** 0.85);

function tail(b, { curve, fat, chains }, seed) {
  const N = 40, long = curve.getLength(), roll = dice(seed), spots = Array.from({ length: N + 1 }, (_, i) => curve.getPointAt(i / N)), { normals, binormals, tangents } = curve.computeFrenetFrames(N, false);
  // How far along the tail a point lies.
  const at = (v) => { let best = 0, near = 9; spots.forEach((p, i) => { const d = p.distanceToSquared(v); if (d < near) { near = d; best = i; } }); return clamp((best + tangents[best].dot(_v.copy(v).sub(spots[best])) / (long / N)) / N, 0, 1); };
  const skin = (v) => {
    const t = at(v), free = smooth(t, 0, 0.16), low = smooth(t, 0.18, 0.5), tip = smooth(t, 0.52, 0.86), rows = tip > 0 ? [[1, 1 - tip], [2, tip]] : [[0, 1 - low], [1, low]];
    return [...(free < 1 ? ['hips', 1 - free] : []), ...chains.flatMap(([c, side, w]) => rows.filter(([, x]) => x > 0).flatMap(([r, x]) => [`tail${c}${r}${side}`, w * x * free]))];
  };
  // A point off its middle line, by the angle round it. Past its end the line runs straight on.
  const off = (t, a, r) => { const f = Math.min(t, 1) * N, i = Math.min(N - 1, Math.floor(f)), way = vec().copy(normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(binormals[i], Math.sin(a)); return way.multiplyScalar(r).add(_v.copy(spots[i]).lerp(spots[i + 1], f - i)).addScaledVector(tangents[N], Math.max(0, t - 1) * long); };
  // Strands wind round it, deepest where it is full.
  const strands = (a, t) => 1 + (0.09 * Math.sin(a * 3 + t * 5 + seed) + 0.06 * Math.sin(a * 5 - t * 8 + seed * 2)) * smooth(t, 0.1, 0.5) * (1 - smooth(t, 0.8, 1));
  b.add(grid(14, 18, (u, v, out) => out.copy(off(v, -u * PI * 2, brush(v) * fat * strands(-u * PI * 2, v))), true), fur(at, () => 0.8), skin);
  // Big locks that follow it and leave it at their tips. The last ones run together into its point.
  for (const [from, n, span, wide] of [[0.12, 4, 0.3, 0.03], [0.26, 5, 0.34, 0.036], [0.4, 5, 0.36, 0.04], [0.53, 5, 0.37, 0.04], [0.64, 5, 0.4, 0.036], [0.76, 4, 0.31, 0.028]]) {
    const turn = roll() * PI * 2;
    for (let k = 0; k < n; k++) {
      const a = turn + ((k + (roll() - 0.5) * 0.4) / n) * PI * 2, reach = span * (0.86 + 0.28 * roll()), lift = 0.009 + 0.012 * roll();
      const pts = [0, 0.33, 0.68, 1].map((s) => { const t = from + reach * s; return off(t, a + 0.5 * s, Math.max(0.004, brush(t) * fat * lerp(0.86, 1.02, s)) + lift * s * s); });
      b.add(lockOf(pts, pts[1].clone().sub(off(from + reach * 0.33, 0, 0)), wide * (0.9 + 0.25 * roll())), fur(at, (v) => lerp(0.72, 1.06, smooth((at(v) - from) / reach, 0, 0.75))), skin);
    }
  }
}

// ---- silk ----

const JACKET = new Loft([
  [1.02, 0.156, 0.116, 0.124, 0, 0.002, 2.3],
  [1.1, 0.15, 0.114, 0.114, 0, 0.001, 2.3],
  [1.16, 0.164, 0.128, 0.126, 0, 0, 2.35],
  [1.25, 0.18, 0.14, 0.134, 0, 0, 2.45],
  [1.33, 0.186, 0.138, 0.138, 0, 0, 2.5],
  [1.4, 0.178, 0.122, 0.132, 0, 0.004, 2.4],
  [1.45, 0.148, 0.094, 0.108, 0, 0.01, 2.2],
  [1.485, 0.1, 0.07, 0.08, 0, 0.014, 2],
], { relief: (a, k) => 0.005 * Math.sin(a * 9 + Math.sin(k * 20) * 1.2) * smooth(k, 1.1, 1.16) * (1 - smooth(k, 1.18, 1.32)) });
const SKIRT = new Loft([
  [0.85, 0.232, 0.184, 0.19, 0, 0.003, 2.3],
  [0.94, 0.2, 0.156, 0.162, 0, 0.002, 2.3],
  [1.05, 0.158, 0.118, 0.126, 0, 0.002, 2.35],
], { relief: (a, k) => 0.006 * Math.sin(a * 11) * smooth(1.05 - k, 0.02, 0.16) });

/** Clouds of thin golden wire: [x, y, size, hand] each, a spiral with a tail that runs out along the hem. */
function scrolls(b, place, list, skin, lift = 0.001) {
  for (const [x, y, r, hand] of list) b.add(bead(place, Array.from({ length: 11 }, (_, i) => { const t = i / 10, a = -PI / 2 + (1 - t) * 8.2, q = r * (0.12 + 0.88 * t); return i < 10 ? [x + hand * Math.cos(a) * q, y + Math.sin(a) * q] : [x + hand * r * 1.7, y - r * 0.92]; }), 0.0022, { lift, sides: 3, steps: 22 }), P.gold, skin);
}

function body(b) {
  b.add(JACKET.mesh(28, 12, { k0: 1.04 }), P.silk, torsoSkin);
  const seat = new Loft([[0.83, 0.05, 0.05, 0.06], [0.86, 0.118, 0.09, 0.104, 0, 0.002, 2.3], [0.91, 0.164, 0.104, 0.122, 0, 0.004, 2.5], [0.97, 0.16, 0.11, 0.122, 0, 0.002, 2.4], [1.05, 0.15, 0.11, 0.112, 0, 0.002, 2.3]]);
  b.add(seat.mesh(20, 5, { capStart: true }), P.deep, 'hips');

  // Three collars, crossed left over right.
  for (const s of [1, -1]) {
    const path = (da, dk) => [[-1.2, 1.462], [-0.8, 1.425], [-0.44, 1.345], [-0.1, 1.24], [0.26, 1.14]].map(([a, k], i) => [s * (a + da * (1 - i * 0.12)), k + dk]), top = s > 0 ? 0.004 : 0;
    b.add(strap(JACKET, path(0.19, 0.012), 0.03, 0.005, 16, top), P.linen, torsoSkin);
    b.add(strap(JACKET, path(0.1, 0.006), 0.03, 0.009, 16, top), P.deep, torsoSkin);
    b.add(strap(JACKET, path(0, 0), 0.04, 0.013, 16, top), P.brocade, torsoSkin);
    for (const e of [-1, 1]) b.add(bead(round(JACKET), path(e * 0.105, e * 0.007), 0.0028, { lift: 0.0125 + top, steps: 18, sides: 4 }), P.gold, torsoSkin);
  }

  // The sash, and a thick rope of straw twisted round it.
  b.add(moulding(round(JACKET), [-PI, PI], [[1.036, 0], [1.037, 0.011], [1.132, 0.013], [1.133, 0]], 32, true), P.brocade, 'hips');
  for (const k of [1.038, 1.131]) b.add(bead(round(JACKET), [-3, -2, -1, 0, 1, 2, 3].map((i) => [(i / 3) * PI, k]), 0.005, { lift: 0.012, steps: 32, sides: 5 }), P.gold, 'hips');
  for (const phase of [0, PI]) b.add(tube(Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * PI * 2, w = a * 10 + phase; return JACKET.point(a, 1.084 + Math.sin(w) * 0.0125, 0.025 + Math.cos(w) * 0.0125, vec()).toArray(); }), 0.0165, { sides: 5, steps: 80, closed: true }), P.rope, 'hips');

  // On the back a fan of nine drops of gold.
  const nape = onto(JACKET, PI, 1.285), drop = [[0, 0.022], [0.0085, 0.034], [0.0095, 0.047], [0, 0.068], [-0.0095, 0.047], [-0.0085, 0.034]];
  for (let i = -4; i <= 4; i++) b.add(panel(shifted(nape, 0, 0, i * 0.5, 1 - 0.02 * i * i), drop, { height: 0.006, bevel: 0.002, sink: 0.002, inner: 1, step: 0.02 }), P.gold, 'chest');
  b.add(panel(nape, ellipse(0.0135, 0.0135, 12), { height: 0.009, bevel: 0.004, sink: 0.002, inner: 1, step: 0.02 }), P.gold, 'chest');
}

// The jacket below the sash, in panels. Those in front go with the thighs.
function skirt(b) {
  const go = (most) => (v) => { const w = smooth(1.05 - v.y, 0, 0.16) * most; return ['hips', 1 - w, 'thighL', w]; };
  b.both(() => {
    for (const [a, wide, y0, skin] of [[-0.5, 0.42, 0.862, go(0.85)], [-1.44, 0.46, 0.85, go(0.5)], [-2.32, 0.38, 0.862, go(0.35)]]) {
      const place = round(SKIRT), xs = [a - wide, a + wide];
      b.add(strip(place, xs, [y0 + 0.024, 1.05], [0.006, 0.002], 9, 5), P.silk, skin);
      b.add(flip(strip(place, xs, [y0, 1.05], [-0.002], 7, 4)), P.linen, skin);
      b.add(moulding(place, xs, [[y0, -0.002], [y0 - 0.003, 0.004], [y0 + 0.002, 0.009], [y0 + 0.024, 0.009], [y0 + 0.026, 0.004]], 9), P.linen, skin);
      b.add(bead(place, [0, 0.25, 0.5, 0.75, 1].map((t) => [lerp(xs[0], xs[1], t), y0 + 0.026]), 0.003, { lift: 0.008, sides: 4, steps: 9 }), P.gold, skin);
      for (const x of xs) b.add(bead(place, [0, 0.33, 0.67, 1].map((t) => [x, lerp(y0, 1.05, t)]), 0.0042, { lift: 0.002, sides: 4, steps: 4 }), P.deep, skin);
    }
  });
}

const TROUSER = new Loft([
  [0.392, 0.062, 0.06, 0.076, HIP[0], 0.008],
  [0.41, 0.078, 0.076, 0.09, HIP[0] - 0.004, 0.008],
  [0.45, 0.102, 0.102, 0.108, HIP[0] - 0.013, 0.004],
  [0.54, 0.11, 0.116, 0.114, HIP[0] - 0.018, 0.001],
  [0.66, 0.106, 0.112, 0.11, HIP[0] - 0.013, 0],
  [0.78, 0.098, 0.102, 0.106, HIP[0] - 0.006, 0.002],
  [0.87, 0.094, 0.096, 0.102, HIP[0], 0.004],
  [0.95, 0.08, 0.086, 0.096, HIP[0], 0.004],
  [1.0, 0.02, 0.02, 0.02, HIP[0], 0],
], { relief: (a, k) => 0.008 * Math.abs(Math.sin(a * 5)) * smooth(k, 0.42, 0.5) * (1 - smooth(k, 0.86, 0.95)) + 0.004 * Math.sin(k * 40 + Math.cos(a * 2) * 2) * smooth(k, 0.4, 0.48) * (1 - smooth(k, 0.84, 0.94)) + 0.005 * Math.sin(a * 12) * smooth(k, 0.39, 0.41) * (1 - smooth(k, 0.42, 0.52)) });
// Bandages, each turn over the one below it.
const WRAPS = new Loft(SHAFT.rings, { relief: (a, k) => { const t = (k * 26 + a / (PI * 2)) % 1; return 0.001 + 0.0042 * t * (1 - smooth(t, 0.86, 1)); } });
const TOES = new Loft([
  [-0.177, 0.005, 0.004, 0.004, -0.112, 0.026, 2.2],
  [-0.168, 0.02, 0.018, 0.016, -0.112, 0.028, 2.3],
  [-0.14, 0.031, 0.029, 0.021, -0.108, 0.03, 2.4],
  [-0.1, 0.042, 0.042, 0.024, -0.099, 0.033, 2.4],
  ...FOOT.rings.slice(4),
], { axis: 'z' });
const TOE = new Loft([
  [-0.188, 0.004, 0.004, 0.004, -0.0635, 0.026],
  [-0.179, 0.0155, 0.017, 0.015, -0.063, 0.027, 2.3],
  [-0.15, 0.0205, 0.024, 0.019, -0.062, 0.028, 2.4],
  [-0.105, 0.022, 0.034, 0.022, -0.0645, 0.031, 2.3],
  [-0.05, 0.014, 0.03, 0.018, -0.07, 0.034],
], { axis: 'z' });

function leg(b, side) {
  b.add(TROUSER.mesh(26, 17), P.deep, legSkin);
  b.add(WRAPS.mesh(14, 34), P.ink, bootSkin);
  // The band that gathers the trousers, tied outside with a cord in the colour of its side.
  b.add(moulding(round(TROUSER), [-PI, PI], [[0.388, -0.004], [0.387, 0.006], [0.41, 0.006], [0.416, 0]], 20, true), P.brocade, 'shinL');
  b.add(bead(round(TROUSER), [-3, -2, -1, 0, 1, 2, 3].map((i) => [(i / 3) * PI, 0.4]), 0.006, { lift: 0.01, sides: 5, steps: 20 }), dyed(side), 'shinL');
  // Cords crossed over the bandages.
  for (const s of [1, -1]) b.add(bead(round(SHAFT), Array.from({ length: 13 }, (_, i) => [s * (i / 12) * PI * 2 * 1.5 + PI, 0.135 + (i / 12) * 0.225]), 0.0052, { lift: 0.0075, sides: 5, steps: 34 }), P.rope, 'shinL');
}

const TREAD = [[-0.092, 0.092], [-0.066, 0.084], [-0.055, 0.05], [-0.057, 0], [-0.049, -0.05], [-0.041, -0.1], [-0.041, -0.155], [-0.05, -0.183], [-0.067, -0.188], [-0.081, -0.168], [-0.0855, -0.118], [-0.0905, -0.118], [-0.093, -0.156], [-0.103, -0.175], [-0.12, -0.174], [-0.138, -0.145], [-0.142, -0.1], [-0.137, -0.05], [-0.129, 0], [-0.13, 0.05], [-0.118, 0.084]].map(([x, z]) => [x, -z]);

function foot(b, side) {
  b.add(TOES.mesh(14, 11, { capStart: true, capEnd: true }), P.hide, 'footL');
  b.add(TOE.mesh(10, 6, { capStart: true }), P.hide, 'footL');
  // The sole of a paw: its pads are what one sees of a courier all the time.
  const under = (x, y, lift, out) => out.set(x, 0.007 - lift, -y);
  b.add(flip(panel((x, y, lift, out) => out.set(x, 0.007 + lift, -y), TREAD, { height: 0.013, bevel: 0.005, sink: 0.004, inner: 1, step: 0.03, spine: [[-0.092, -0.05], [-0.09, 0.09]] })), P.sole, 'footL');
  b.add(panel(under, TREAD, { height: 0.004, bevel: 0.002, sink: 0.008, inner: 1, step: 0.03, spine: [[-0.092, -0.05], [-0.09, 0.09]] }), P.sole, 'footL');
  const pad = accent(side, 0.82, 0.5, 0, 0.3), one = (shape, x, y, high = 0.011) => b.add(panel(shifted(under, x, y), shape, { height: high, bevel: 0.004, dome: 0.003, inner: 2, step: 0.014 }), pad, 'footL');
  one(blob([[0, 0.026], [0.02, 0.02], [0.034, -0.004], [0.027, -0.022], [0.009, -0.017], [-0.009, -0.017], [-0.027, -0.022], [-0.034, -0.004], [-0.02, 0.02]], 2), -0.094, 0.076);
  one(blob([[0, 0.03], [0.024, 0.012], [0.024, -0.018], [0, -0.032], [-0.024, -0.018], [-0.024, 0.012]], 3), -0.092, -0.042);
  one(ellipse(0.0135, 0.02, 14), -0.0625, 0.146);
  for (const [x, y] of [[-0.1025, 0.146], [-0.1225, 0.136]]) one(ellipse(0.0088, 0.0155, 12), x, y);
  // Straps of hide and a claw on each toe.
  for (const [z, high] of [[-0.02, 0.066], [0.045, 0.078]]) b.add(tube([-1, -0.6, 0, 0.6, 1].map((t) => [HIP[0] + t * 0.05, 0.02 + high * Math.sqrt(1 - t * t * 0.98), z + 0.02 * Math.abs(t)]), 0.0056, { sides: 5, steps: 10 }), P.rope, 'footL');
  for (const [x, z, r] of [[-0.063, -0.178, 0.0085], [-0.101, -0.166, 0.0068], [-0.121, -0.163, 0.0068]]) b.add(horn([[x, 0.036, z + 0.004], [x, 0.036, z - 0.012], [x, 0.026, z - 0.024], [x, 0.012, z - 0.029]], r, { sides: 6, steps: 5 }), P.gold, 'footL');
}

const WIDE = new Loft([
  [1.07, 0.106, 0.108, 0.12, SX - 0.014, SZ + 0.012],
  [1.12, 0.098, 0.098, 0.108, SX - 0.01, SZ + 0.008],
  [1.2, 0.086, 0.086, 0.091, SX - 0.004, SZ + 0.002],
  [1.3, 0.077, 0.08, 0.082, SX, SZ],
  [1.4, 0.074, 0.077, 0.079, SX, SZ],
  [1.46, 0.06, 0.064, 0.066, SX + 0.004, SZ],
  [1.495, 0.034, 0.036, 0.038, SX + 0.006, SZ],
  [1.505, 0.006, 0.006, 0.006, SX + 0.006, SZ],
], { relief: (a, k) => 0.006 * Math.sin(a * 6 + k * 14) * (1 - smooth(k, 1.12, 1.36)) + 0.004 * Math.sin(k * 60 + Math.cos(a) * 2) * smooth(k, 1.13, 1.19) * (1 - smooth(k, 1.24, 1.34)) });

function arm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  b.add(SLEEVE.mesh(14, 9, { k1: 1.24 }), P.ink, armSkin);
  // The sleeve is lined in the colour of its side. In flight one looks right into it.
  const place = round(WIDE), all = [-PI, PI];
  b.add(WIDE.mesh(22, 12, { k0: 1.105 }), P.silk, armSkin);
  b.add(flip(strip(place, all, [1.072, 1.22], [-0.007], 22, 3, true)), dyed(side, 'cloth'), armSkin);
  b.add(moulding(place, all, [[1.074, -0.007], [1.068, 0], [1.071, 0.005], [1.109, 0.005], [1.112, -0.002]], 22, true), P.linen, armSkin);
  b.add(bead(place, [-3, -2, -1, 0, 1, 2, 3].map((i) => [(i / 3) * PI, 1.111]), 0.0034, { lift: 0.004, sides: 4, steps: 24 }), P.gold, armSkin);
  const outside = onto(WIDE, -PI / 2, 1.155);
  scrolls(b, outside, [[-0.03, 0.003, 0.02, 1], [0.034, 0.006, 0.014, -1], [-0.004, 0.036, 0.012, -1]], armSkin, 0.002);

  // A guard along the forearm, tied on with cords.
  const guard = onto(SLEEVE, -PI / 2, 0.995), shape = rounded([[0.036, -0.066], [0.046, 0.0], [0.03, 0.052], [0, 0.078], [-0.03, 0.052], [-0.046, 0.0], [-0.036, -0.066], [0, -0.08]], 0.01);
  b.add(panel(guard, shape, { height: 0.013, bevel: 0.005, dome: 0.004 }), accent(side, 0.78, 0.36, 0.1, 0, 'lacquer'), 'foreL');
  b.add(trim(guard, shape, { width: 0.006, height: 0.018 }), P.gold, 'foreL');
  for (const k of [0.93, 1.03]) b.add(bead(round(SLEEVE), [-3, -2, -1, 0, 1, 2, 3].map((i) => [(i / 3) * PI, k]), 0.006, { lift: 0.005, sides: 5, steps: 18 }), P.rope, 'foreL');
  launcher(b, side);
  hand(b, { glove: P.hide, back: accent(side, 0.7, 0.4, 0.1, 0, 'lacquer') });
  [0.074, 0.082, 0.077, 0.062].forEach((len, i) => {
    const z = SZ - 0.0295 + i * 0.0195, y = 0.8 - len * 0.95;
    b.add(horn([[SX + 0.018, y + 0.012, z], [SX + 0.028, y - 0.004, z], [SX + 0.04, y - 0.014, z], [SX + 0.052, y - 0.017, z]], i === 3 ? 0.0072 : 0.0082, { sides: 6, steps: 5 }), P.gold, 'gripL');
  });
  b.group = 0;
}

// Fur round the shoulders, in three rows.
function ruff(b) {
  const roll = dice(5), n = vec(), p = vec();
  for (const [k, count, long, wide, up] of [[1.395, 11, 0.115, 0.036, 0.012], [1.43, 10, 0.12, 0.038, 0.016], [1.465, 8, 0.11, 0.036, 0.02]]) for (let i = 0; i < count; i++) {
    const a = -((i + 0.5 + (roll() - 0.5) * 0.3) / count) * PI, side = Math.sin(a) ** 2;
    JACKET.point(a, k, up, p); JACKET.normal(a, k, n); n.y = 0; n.normalize();
    // Over the shoulders it lies flat, before and behind them it hangs.
    const from = p.clone().addScaledVector(n, -0.01), way = n.clone().multiplyScalar(lerp(0.5, 1, side)).add(_v.set(0, lerp(-0.9, -0.3, side), 0)), long1 = long * (0.88 + 0.3 * roll()), w = 0.55 * side;
    b.add(tuft(from, way, _v.set(n.x, lerp(0.5, 1.4, side), n.z), long1, wide, -0.2), fur((v) => 0.2 + 0.8 * v.distanceTo(from) / long1), () => ['chest', 1 - w, 'clavL', w]);
  }
}

// ---- head ----

// The mask lies on the head and grows a snout. x goes round the face in metres, y up from the middle of it.
const bare = (x, y, out) => {
  HELMET.point(x / 0.116, clamp(1.65 + y, HELMET.k0, HELMET.k1), 0.013, out);
  const t = clamp((0.052 - y) / 0.09, 0, 1), long = t * t * (1.7 - 0.7 * t) * (1 - smooth(-y, 0.044, 0.094)), thin = Math.exp(-((Math.abs(x) / 0.034) ** 2.2));
  out.z -= 0.092 * long * thin;
  out.y -= 0.014 * long * thin;
  return out;
};
const mask = (x, y, lift, out) => {
  const e = 0.003, n = bare(x, y + e, vec()).sub(bare(x, y - e, vec())).cross(bare(x + e, y, vec()).sub(bare(x - e, y, vec()))).normalize();
  return bare(x, y, out).addScaledVector(n, -lift * Math.sign(n.z || 1));
};

function head(b) {
  b.add(HELMET.mesh(20, 10, { offset: 0.004 }), fur(() => 0.24), 'head');
  const rim = rounded(mirrored([[0, 0.104], [0.05, 0.108], [0.1, 0.086], [0.128, 0.034], [0.122, -0.014], [0.088, -0.058], [0.044, -0.094], [0, -0.103]]), 0.03, 3);
  b.add(panel(mask, rim, { height: 0.006, bevel: 0.003, sink: 0.012, inner: 12, step: 0.012, spine: [[0, -0.05], [0, 0.05]] }), P.glaze, 'head');
  b.add(trim(mask, rim, { width: 0.006, height: 0.0105, sink: 0.012 }), P.gold, 'head');
  const mark = (shape, paint, lift = 0.006, more) => b.add(panel(mask, shape, { height: lift, bevel: 0.001, sink: -0.004, inner: 2, step: 0.008, ...more }), paint, 'head');
  b.both(() => {
    // Narrow eyes in a dark almond, with a flame of red over each.
    mark(blob([[-0.018, -0.008], [-0.03, 0.004], [-0.052, 0.022], [-0.082, 0.034], [-0.07, 0.014], [-0.044, -0.002]], 3), P.void, 0.0072);
    mark(blob([[-0.025, -0.0035], [-0.034, 0.004], [-0.052, 0.0175], [-0.072, 0.0265], [-0.064, 0.0135], [-0.044, 0.0022]], 3), P.eye, 0.0086);
    mark(blob([[-0.012, 0.004], [-0.024, 0.02], [-0.048, 0.038], [-0.078, 0.05], [-0.1, 0.066], [-0.088, 0.044], [-0.06, 0.03], [-0.034, 0.013]], 3), P.paint, 0.0072);
    // Whiskers.
    for (const [x, y, l, turn] of [[-0.07, -0.018, 0.034, 0.12], [-0.064, -0.033, 0.03, 0.36], [-0.054, -0.046, 0.024, 0.6]]) mark([[0, 0.0012], [0.4, 0.0042], [1, 0], [0.4, -0.0034]].map(([s, h]) => [x - Math.cos(turn) * l * s, y - Math.sin(turn) * l * s + h]), P.paint, 0.0072);
    b.add(bead(mask, [[0, -0.052], [-0.012, -0.058], [-0.026, -0.056], [-0.04, -0.047]], 0.0022, { lift: 0.0055, sides: 4, steps: 8 }), P.void, 'head');
  });
  mark(blob([[0, 0.095], [0.0085, 0.076], [0.006, 0.062], [0, 0.056], [-0.006, 0.062], [-0.0085, 0.076]], 3), P.paint, 0.0072);
  const nose = mask(0, -0.034, 0.002, vec());
  b.add(stand(dome(0.0125, 0.011, 12, 4), nose.toArray(), [0, 0.25, -1]), P.void, 'head');

  // A mane, from the brow over the crown and down to the scarf.
  const roll = dice(11), n = vec(), p = vec(), q = vec();
  b.both((side) => {
    for (const [k, count, long, wide, first] of [[1.796, 5, 0.1, 0.034, 0.3], [1.765, 6, 0.115, 0.036, 0.9], [1.725, 6, 0.12, 0.038, 1.1], [1.68, 6, 0.12, 0.038, 1.12], [1.635, 6, 0.115, 0.038, 1.12], [1.59, 6, 0.1, 0.036, 1.12]]) for (let i = 0; i < count; i++) {
      const a = -lerp(first, PI, (i + 0.5 + (roll() - 0.5) * 0.3) / count), front = smooth(Math.cos(a), -0.1, 0.8), low = 1 - smooth(k, 1.58, 1.76);
      HELMET.point(a, k, 0, p); HELMET.normal(a, k, n); HELMET.point(a, k - 0.012, 0, q);
      const from = p.clone(), way = q.sub(p).normalize().multiplyScalar(1 - 0.8 * front).addScaledVector(n, 0.3 + 0.18 * low).add(_v.set(-0.1 * front, 0, 0.9 * front)), long1 = long * (0.9 + 0.25 * roll());
      b.add(tuft(from, way, n, long1, wide, -0.06 + 0.12 * low), fur((v) => 0.18 + (0.5 + 0.32 * low) * v.distanceTo(from) / long1), 'head');
    }
    // Its cheeks stand out past the mask.
    for (const [y, long, rise] of [[0.012, 0.085, 0.1], [-0.018, 0.105, -0.25], [-0.048, 0.09, -0.62]]) { const from = mask(-0.112 + Math.max(0, -0.02 - y) * 0.7, y, -0.01, vec()); b.add(tuft(from, _v.set(-1, rise, 0.55).clone(), vec(-0.5, 0.3, -1), long, 0.03, 0.05), fur((v) => 0.45 + 0.55 * v.distanceTo(from) / long), 'head'); }

    // The cords that hold the mask, tied behind.
    const s = side === 'L' ? 1 : -1, tie = [[-1.08, 1.7, 0.016], [-1.6, 1.71, 0.034], [-2.3, 1.712, 0.04], [-2.9, 1.708, 0.044]].map(([a, k, lift]) => HELMET.point(a, k, lift, vec()).toArray());
    b.add(tube([...tie, [-0.004, 1.706, 0.187]], 0.0068, { sides: 6, steps: 16 }), dyed(side), 'head');
    b.add(tube([[-0.006, 1.706, 0.19], [-0.045, 1.738, 0.196], [-0.088, 1.738, 0.182], [-0.086, 1.704, 0.184], [-0.044, 1.696, 0.198], [-0.006, 1.704, 0.194]], 0.0072, { sides: 6, steps: 18 }), dyed(side), 'head');
    const end = [-0.05 - 0.008 * s, 1.61, 0.206];
    b.add(tube([[-0.008, 1.702, 0.194], [-0.032, 1.672, 0.206], end], 0.0062, { sides: 6, steps: 8 }), dyed(side), 'head');
    b.add(tassel(end, [-0.12, -1, 0.1]), dyed(side), 'head');
    b.add(stand(lathe([[0.004, 0.006], [0.0105, 0.004], [0.0125, -0.004], [0.0115, -0.011]], 10), end, [0.12, 1, -0.1]), P.gold, 'head');
  });
  b.add(stand(dome(0.0135, 0.012, 14, 4), [0, 1.705, 0.186], [0, 0.1, 1]), P.gold, 'head');
}

const tassel = (at, way) => stand(lathe([[0.0002, 0.055], [0.0145, 0.052], [0.013, 0.03], [0.0095, 0.008], [0.004, 0]], 10), at, way);

export default {
  base,
  skins: {
    kitsune: { wash: 0.85, fx: [0x19a8ff, 0xb6f2ff] },
    'kitsune-night': { shell: [0x4a2a9a], suit: [0x241c4a], trim: [0x2a3352], boots: [0xc3cbd8], metal: [0xc3ccda], visor: [0xb06bff], core: [0xa45cff], wash: 0.8, fx: [0x7a2bff, 0xe0c4ff] },
    'kitsune-sakura': { shell: [0xd8d2d0], suit: [0xc0546e], trim: [0xd8b0ac], boots: [0xd8d0c4], metal: [0xe0a68e], visor: [0xff7fb4], core: [0xff86b8], wash: 0.8, fx: [0xff4f9a, 0xffe0ee] },
  },
  // The two chains of the coat tails lie in the second and the fourth tail.
  rig: Object.fromEntries([[1, 0], [3, 1]].flatMap(([k, c]) => [0.03, 0.34, 0.66].map((t, r) => [`tail${c}${r}L`, [r ? `tail${c}${r - 1}L` : 'hips', ...along(k, t)]]))),
  moves: { tails: { lift: 0.05, gain: 0.2, fan: 0, wag: 0.09 } },
  fit: { size: 1.13, shift: [0, 0.012, 0.004] },

  build(b) {
    body(b);
    scarfWrap(b, { wide: 0.004 });
    skirt(b);
    b.both((side) => { leg(b, side); foot(b, side); arm(b, side); });
    b.both(() => ruff(b));
    head(b);
    b.apart(3, () => { tail(b, TAILS[0], 1); b.both(() => TAILS.slice(1).forEach((t, i) => tail(b, t, i + 2))); });
  },

  // The ears of a fox, taller than the head.
  crest(b) {
    const roll = dice(3);
    b.both((side) => {
      const at = vec(-0.066, 1.772, 0.004), up = vec(-0.3, 1, 0.08).normalize(), across = vec(-0.86, -0.28, -0.42).addScaledVector(up, 0).normalize(), back = vec().crossVectors(across, up).normalize(), tall = 0.262;
      if (back.z < 0) back.negate();
      const wide = (v) => 0.066 * (0.78 + 0.42 * Math.sin(Math.min(1, v * 2.4) * PI / 2) * (1 - v)) * Math.max(0.004, 1 - v ** 1.75) ** 0.92;
      const ear = (deep, lift) => (u, v, out) => { const x = u * 2 - 1, w = wide(v); return out.copy(at).addScaledVector(up, tall * v).addScaledVector(across, x * w - 0.03 * v * v).addScaledVector(back, (1 - x * x) * w * deep + lift + 0.03 * v * v); };
      const high = (v) => clamp(v.clone().sub(at).dot(up) / tall, 0, 1), dark = [PART.suit, 0x2a1510, 0.8, 0, 0, 'fur'];
      const coat = [PART.suit, (v) => _c.copy(RUSSET).lerp(new THREE.Color(dark[1]), smooth(high(v), 0.62, 0.7)), 0.8, 0, 0, 'fur'];
      b.add(grid(10, 12, ear(0.85, 0)), coat, 'head');
      b.add(flip(grid(10, 12, ear(0.3, 0))), [PART.suit, 0x5c1a14, 0.85, 0, 0, 'fur'], 'head');
      for (let i = 0; i < 7; i++) { const x = (i / 6) * 2 - 1, from = at.clone().addScaledVector(across, x * 0.05).addScaledVector(back, -0.004).addScaledVector(up, 0.01); b.add(tuft(from, up.clone().addScaledVector(across, -x * 0.22), back.clone().negate(), 0.13 - 0.05 * x * x + 0.03 * roll(), 0.02, 0.06), fur((v) => 0.4 + 0.6 * high(v) * 2), 'head'); }
      if (side === 'L') b.add(face(hoop(0.017, 0.0125, 0.005, 18), ear(0.85, 0)(0.98, 0.5, vec()).toArray(), [0, 1, 0.3], [0, 0, 1]), P.gold, 'head');
    });
  },
};
