import * as THREE from 'three';
import { Loft, flip, lathe, map, onLoft, plate, strap, tube } from '../shapes.js';
import { bead, blob, box, brick, cog, dome, ellipse, face, hoop, join, mirrored, moulding, onFlat, onto, panel, prism, round, rounded, shifted, stand, strip, studs, trim } from '../kit.js';
import { CLOTH, PART, SIDE, accent } from '../paint.js';
import { HIP, SHOULDER } from '../skeleton.js';
import { armSkin, bootSkin, hand, launcher, legSkin, scarfWrap, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;
const [SX, , SZ] = SHOULDER, HX = HIP[0];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// A working space suit: soft and quilted between hard rings, and everything a body needs to live in a box on its back.
const base = { shell: 0xf0641a, suit: 0xc9cac6, trim: 0x9a9fa6, boots: 0x24282f, metal: 0xb9c0c8, visor: 0xf0ae3c, core: 0x8fe8ff };
const P = {
  suit: [PART.suit, base.suit, 0.84, 0, 0, 'suit'],
  calm: [PART.suit, 0xc4c5c1, 0.82, 0, 0, 'cloth'],
  hard: [PART.suit, 0xd2d3cf, 0.38, 0, 0, { of: 'lacquer', twist: 0.3 }],
  cased: [PART.suit, 0xcccdc9, 0.42, 0, 0, 'panels'],
  signal: [PART.shell, base.shell, 0.42, 0, 0, { of: 'lacquer', twist: 0.4 }],
  quilt: [PART.shell, 0xd9571a, 0.82, 0, 0, 'suit'],
  webbing: [PART.shell, 0xd9571a, 0.8, 0, 0, { of: 'cloth', twist: 0.6 }],
  grey: [PART.trim, base.trim, 0.5, 0.1, 0, { of: 'lacquer', twist: 0.6 }],
  deep: [PART.trim, 0x565b63, 0.5, 0.1, 0, { of: 'lacquer', twist: 0.6 }],
  rubber: [PART.boots, base.boots, 0.85, 0],
  glove: [PART.boots, 0x3a4049, 0.75, 0, 0, 'cloth'],
  void: [PART.boots, 0x07080b, 0.9, 0],
  metal: [PART.metal, base.metal, 0.3, 0.95, 0, 'metal'],
  gold: [PART.visor, base.visor, 0.13, 1, 0, 'glass'],
  lamp: [PART.core, base.core, 0.35, 0, 1.5],
  dim: [PART.core, 0x4fb4d4, 0.35, 0, 0.8],
  flame: [PART.core, base.core, 0.4, 0, 0, 'flame'],
};
const hooked = (side, scale = 1, twist = 0.35) => [SIDE[side], new THREE.Color(CLOTH[side]).multiplyScalar(scale), 0.4, 0, 0, { of: 'lacquer', twist }];

// Air pushes the cloth out between the seams that hold it.
const puff = (from, step, much) => (a, k) => much * Math.abs(Math.sin(((k - from) / step) * PI)) ** 0.7 + 0.0025 * Math.sin(a * 5 + k * 40);

// The same shape without its folds, for hard things to lie on.
const smoothed = (loft) => new Loft(loft.rings);

const BODY = new Loft([
  [0.9, 0.15, 0.114, 0.126, 0, 0.004, 2.4],
  [0.97, 0.176, 0.13, 0.142, 0, 0.004, 2.4],
  [1.05, 0.17, 0.13, 0.136, 0, 0.002, 2.4],
  [1.14, 0.174, 0.138, 0.138, 0, 0, 2.4],
  [1.25, 0.19, 0.15, 0.146, 0, 0, 2.5],
  [1.34, 0.198, 0.148, 0.148, 0, 0, 2.5],
  [1.41, 0.182, 0.124, 0.134, 0, 0.004, 2.4],
  [1.46, 0.152, 0.108, 0.116, 0, 0.01, 2.2],
  [1.5, 0.122, 0.102, 0.106, 0, 0.012, 2],
], { relief: (a, k) => puff(0.9, 0.072, 0.009)(a, k) * (1 - smooth(k, 1.17, 1.21)) });
const ARM = new Loft([
  [0.905, 0.045, 0.045, 0.045, SX, SZ],
  [0.95, 0.055, 0.056, 0.056, SX, SZ],
  [1.03, 0.064, 0.064, 0.066, SX, SZ],
  [1.1, 0.066, 0.065, 0.069, SX, SZ],
  [1.155, 0.062, 0.061, 0.066, SX, SZ],
  [1.22, 0.068, 0.068, 0.07, SX, SZ],
  [1.32, 0.075, 0.076, 0.077, SX, SZ],
  [1.4, 0.079, 0.081, 0.082, SX, SZ],
  [1.46, 0.068, 0.07, 0.072, SX, SZ],
  [1.505, 0.032, 0.034, 0.035, SX, SZ],
  [1.518, 0.004, 0.004, 0.004, SX, SZ],
], { relief: puff(0.905, 0.056, 0.0072) });
const LEG = new Loft([
  [0.3, 0.066, 0.064, 0.074, HX, 0.006],
  [0.37, 0.073, 0.071, 0.081, HX, 0.006],
  [0.44, 0.073, 0.071, 0.079, HX, 0.003],
  [0.525, 0.07, 0.074, 0.072, HX, 0],
  [0.6, 0.077, 0.083, 0.08, HX, 0],
  [0.72, 0.086, 0.091, 0.092, HX, 0.002],
  [0.84, 0.089, 0.095, 0.102, HX, 0.004],
  [0.93, 0.085, 0.091, 0.102, HX, 0.004],
  [1.0, 0.05, 0.056, 0.062, HX, 0.002],
  [1.02, 0.006, 0.006, 0.006, HX, 0],
], { relief: puff(0.3, 0.07, 0.009) });
const SLEEVE = smoothed(ARM), LIMB = smoothed(LEG), TRUNK = smoothed(BODY);
const BOOT = new Loft([
  [0.05, 0.056, 0.066, 0.07, HX, 0.006, 2.2],
  [0.12, 0.057, 0.061, 0.068, HX, 0.006, 2.1],
  [0.22, 0.067, 0.065, 0.077, HX, 0.008],
  [0.32, 0.076, 0.074, 0.086, HX, 0.008],
  [0.37, 0.078, 0.076, 0.088, HX, 0.008],
]);
const TOE = new Loft([
  [-0.206, 0.008, 0.008, 0.008, HX, 0.046, 2.3],
  [-0.194, 0.036, 0.03, 0.024, HX, 0.046, 2.4],
  [-0.15, 0.055, 0.049, 0.03, HX, 0.046, 2.5],
  [-0.09, 0.06, 0.066, 0.032, HX, 0.046, 2.5],
  [-0.03, 0.056, 0.076, 0.034, HX, 0.046, 2.4],
  [0.03, 0.053, 0.072, 0.034, HX, 0.046, 2.3],
  [0.075, 0.05, 0.062, 0.034, HX, 0.046, 2.2],
  [0.102, 0.034, 0.05, 0.028, HX, 0.046, 2.1],
  [0.11, 0.005, 0.008, 0.008, HX, 0.046, 2],
], { axis: 'z' });
const BUBBLE = new Loft([
  [1.532, 0.118, 0.12, 0.126, 0, 0],
  [1.56, 0.144, 0.15, 0.156, 0, 0],
  [1.61, 0.163, 0.172, 0.178, 0, 0, 2.05],
  [1.68, 0.17, 0.18, 0.188, 0, 0, 2.08],
  [1.75, 0.162, 0.171, 0.18, 0, 0, 2.05],
  [1.81, 0.132, 0.139, 0.147, 0, 0],
  [1.85, 0.086, 0.09, 0.096, 0, 0],
  [1.872, 0.036, 0.038, 0.04, 0, 0],
  [1.876, 0.003, 0.003, 0.003, 0, 0],
]);

/** A hard ring round a limb: metal, with a groove that a seal in `paint` lies in. */
function joint(b, loft, k, high, out, skin, paint = P.deep, nu = 20) {
  const at = round(loft), all = [-PI, PI], h = high / 2;
  b.add(moulding(at, all, [[k - h, 0], [k - h + 0.001, out], [k - h * 0.3, out]], nu, true), P.metal, skin);
  b.add(moulding(at, all, [[k - h * 0.3, out - 0.003], [k + h * 0.3, out - 0.003]], nu, true), paint, skin);
  b.add(moulding(at, all, [[k + h * 0.3, out], [k + h - 0.001, out], [k + h, 0]], nu, true), P.metal, skin);
}
const band = (b, loft, k, high, out, paint, skin, nu = 20) => b.add(moulding(round(loft), [-PI, PI], [[k - high / 2, 0], [k - high / 2 + 0.002, out], [k + high / 2 - 0.002, out], [k + high / 2, 0]], nu, true), paint, skin);

/** A round badge: a planet, the path of somebody who went once round it, and a star. */
function badge(b, place, r, skin) {
  b.add(panel(place, ellipse(r, r, 20), { height: 0.004, bevel: 0.0015, inner: 1, step: 1 }), P.deep, skin);
  b.add(trim(place, ellipse(r, r, 20), { width: r * 0.14, height: 0.0062, step: 1 }), P.signal, skin);
  b.add(panel(shifted(place, 0, -r * 0.12), ellipse(r * 0.4, r * 0.4, 14), { height: 0.0062, bevel: 0.0015, inner: 1, step: 1 }), P.gold, skin);
  b.add(bead(shifted(place, 0, -r * 0.1, 0.45), ellipse(r * 0.7, r * 0.25, 14), r * 0.05, { closed: true, lift: 0.0068, sides: 4, steps: 20 }), P.hard, skin);
  b.add(panel(shifted(place, r * 0.36, r * 0.48), [[0, 1], [0.25, 0.25], [1, 0], [0.25, -0.25], [0, -1], [-0.25, -0.25], [-1, 0], [-0.25, 0.25]].map(([x, y]) => [x * r * 0.2, y * r * 0.2]), { height: 0.0062, bevel: 0.001, inner: 1, step: 1 }), P.hard, skin);
}

const dial = (b, at, way, r, skin, paint = P.lamp) => {
  b.add(stand(lathe([[r, -0.004], [r, 0.005], [r * 0.82, 0.007], [r * 0.74, 0.003]], 14), at, way), P.metal, skin);
  b.add(stand(lathe([[r * 0.76, 0.002], [0.0002, 0.0028]], 12), at, way), paint, skin);
};

function torso(b) {
  b.add(BODY.mesh(28, 30), P.suit, torsoSkin);
  const seat = new Loft([[0.828, 0.05, 0.05, 0.06], [0.85, 0.12, 0.094, 0.106, 0, 0.002, 2.3], [0.9, 0.156, 0.118, 0.13, 0, 0.004, 2.4], [0.94, 0.166, 0.122, 0.134, 0, 0.004, 2.4]]);
  b.add(seat.mesh(20, 4, { capStart: true }), P.calm, 'hips');
  // The hard shell round the chest, open at the arms, with a bright yoke.
  for (const [mid, wide] of [[0, 1.02], [PI, 1.05]]) {
    const place = onto(TRUNK, mid, 1.325), w = wide * 0.155, shape = rounded([[w, -0.1], [w * 1.02, 0.02], [w * 0.7, 0.108], [-w * 0.7, 0.108], [-w * 1.02, 0.02], [-w, -0.1]], 0.028, 3);
    b.add(panel(place, shape, { height: 0.017, bevel: 0.006, inner: 4, step: 0.024 }), P.hard, 'chest');
    b.add(trim(place, shape, { width: 0.008, height: 0.022, step: 0.024 }), P.deep, 'chest');
    if (mid) continue;
    b.both(() => b.add(panel(place, rounded([[-0.022, 0.082], [-0.092, 0.082], [-0.134, 0.022], [-0.134, -0.012], [-0.1, 0.022]], 0.006), { height: 0.0205, bevel: 0.0025, inner: 2, step: 0.02 }), P.signal, 'chest'));
    badge(b, shifted(place, -0.098, -0.046), 0.029, 'chest');
  }
  // The console on the chest: a screen, two dials, a row of switches, and a hose from either corner.
  const FRONT = [0, 0.12, -1], desk = onFlat([0.002, 1.262, -0.206], FRONT);
  b.add(face(prism(box(0.166, 0.108, 0.014), 0.056, { bevel: 0.007 }), [0.002, 1.265, -0.178], FRONT), P.grey, 'chest');
  b.add(trim(desk, box(0.15, 0.092, 0.01), { width: 0.004, height: 0.003, sink: 0.002, step: 0.05 }), P.signal, 'chest');
  b.add(panel(desk, shiftAll(box(0.062, 0.036, 0.004), 0.032, 0.02), { height: 0.004, bevel: 0.0015, inner: 1, step: 0.05 }), P.void, 'chest');
  b.add(panel(desk, shiftAll(box(0.052, 0.027, 0.003), 0.032, 0.02), { height: 0.0052, bevel: 0.001, inner: 1, step: 0.05 }), P.dim, 'chest');
  for (const [x, w] of [[0.046, 0.012], [0.036, 0.02], [0.026, 0.008], [0.016, 0.016]]) b.add(panel(desk, shiftAll(box(0.005, w, 0.0015), x, 0.0085 + w / 2 + 0.002), { height: 0.0062, bevel: 0.0005, inner: 1, step: 1 }), P.lamp, 'chest');
  const at = (x, y, lift = 0.002) => desk(x, y, lift, V());
  dial(b, at(-0.026, 0.02), FRONT, 0.0145, 'chest', P.hard);
  dial(b, at(-0.058, 0.02), FRONT, 0.0105, 'chest');
  for (let i = 0; i < 5; i++) b.add(stand(lathe([[0.005, 0], [0.005, 0.005], [0.0026, 0.006], [0.0032, 0.014], [0, 0.0155]], 7), at(0.056 - i * 0.028, -0.024), [0, 0.5 - (i % 2), -1.6]), i % 3 ? P.metal : P.signal, 'chest');
  b.both((side) => {
    b.add(tube([[-0.066, 1.222, -0.176], [-0.096, 1.168, -0.186], [-0.168, 1.15, -0.128], [-0.205, 1.166, -0.02], [-0.186, 1.2, 0.1], [-0.13, 1.22, 0.165]], 0.0135, { sides: 7, steps: 26 }), [PART.trim, 0x6b7078, 0.7, 0, 0, 'horn'], torsoSkin);
    b.add(stand(lathe([[0.017, -0.008], [0.019, -0.005], [0.019, 0.006], [0.015, 0.009], [0.015, 0.02]], 10), [-0.068, 1.214, -0.176], [-0.35, -1, -0.12]), hooked(side), 'chest');
  });
  // Harness: webbing round the hips with a reel, a buckle and a hook for the tether.
  const HIPS = round(BODY);
  b.add(moulding(HIPS, [-PI, PI], [[1.006, 0.006], [1.007, 0.016], [1.043, 0.016], [1.044, 0.006]], 30, true), P.webbing, 'hips');
  const buckle = onto(TRUNK, 0, 1.025);
  b.add(panel(buckle, box(0.07, 0.05, 0.01), { height: 0.026, bevel: 0.004, inner: 1 }), P.metal, 'hips');
  b.add(panel(buckle, ellipse(0.015, 0.015, 14), { height: 0.031, bevel: 0.002, inner: 1, step: 1 }), P.signal, 'hips');
  b.both((side) => {
    b.add(strap(BODY, [[-2.75, 1.03], [-2.5, 0.985], [-2.1, 0.935], [-1.72, 0.905]], 0.03, 0.013, 8), P.webbing, 'hips');
    b.add(face(prism(box(0.062, 0.066, 0.012), 0.034, { bevel: 0.006 }), HIPS(-1.35, 1.018, 0.026, V()), [-0.97, 0, -0.22]), P.grey, 'hips');
    b.add(stand(hoop(0.022, 0.013, 0.012, 16), HIPS(-1.35, 1.018, 0.046, V()), [-0.97, 0, -0.22]), hooked(side), 'hips');
    b.add(stand(lathe([[0.011, 0], [0.011, 0.008], [0, 0.011]], 10), HIPS(-1.35, 1.018, 0.044, V()), [-0.97, 0, -0.22]), P.metal, 'hips');
  });
  // The ring that the helmet locks into.
  const lock = (rows, paint) => b.add(map(lathe(rows, 32), (v) => v.set(v.x, v.y, v.z + 0.006)), paint, 'chest');
  lock([[0.112, 1.474], [0.142, 1.476], [0.147, 1.482], [0.147, 1.492], [0.14, 1.496]], P.metal);
}
const shiftAll = (points, x, y) => points.map(([p, q]) => [p + x, q + y]);

// The box on the back: air in two bottles, a window on the gyroscope that keeps it upright, and two thrusters.
const Z = 0.212, BACK = [0, 0, 1], WINDOW = [0, 1.268, Z + 0.062], NOZZLE = [-0.098, 1.03, 0.226], THRUST = [0, -1, 0.2];
function pack(b) {
  const wall = onFlat([0, 1.24, Z + 0.062], BACK);
  b.add(face(prism(box(0.312, 0.372, 0.05), 0.124, { bevel: 0.014 }), [0, 1.24, Z], BACK), P.cased, 'chest');
  // Cap and foot in the signal colour.
  b.add(face(prism(rounded([[0.162, 0.0, 0.004], [0.162, 0.078, 0.05], [-0.162, 0.078, 0.05], [-0.162, 0.0, 0.004]], 0.01, 4), 0.138, { bevel: 0.012 }), [0, 1.356, Z], BACK), P.signal, 'chest');
  b.add(face(prism(rounded([[0.16, -0.06, 0.045], [0.16, 0, 0.004], [-0.16, 0, 0.004], [-0.16, -0.06, 0.045]], 0.01, 4), 0.136, { bevel: 0.012 }), [0, 1.106, Z], BACK), P.signal, 'chest');
  // A warning stripe along the foot.
  for (let i = 0; i < 7; i++) b.add(panel(wall, shiftAll([[0.011, -0.011], [0.022, 0.011], [0.004, 0.011], [-0.007, -0.011]], 0.108 - i * 0.0375, -0.104), { height: 0.003, bevel: 0.001, inner: 1, step: 1 }), P.rubber, 'chest');
  // The window.
  b.add(stand(lathe([[0.083, -0.004], [0.083, 0.008], [0.077, 0.014], [0.064, 0.014], [0.06, 0.006], [0.06, -0.034]], 28), WINDOW, BACK), P.metal, 'chest');
  b.add(stand(lathe([[0.0605, -0.033], [0.0002, -0.033]], 20), WINDOW, BACK), P.void, 'chest');
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * PI * 2; b.add(stand(dome(0.0048, 0.0035, 6, 2), [Math.cos(a) * 0.0705, WINDOW[1] + Math.sin(a) * 0.0705, WINDOW[2] + 0.0135], BACK), P.deep, 'chest'); }
  b.apart(4, () => {
    const gyro = [0, WINDOW[1], WINDOW[2] - 0.004], ring = (r, wide, way, bone, paint) => b.add(stand(hoop(r, r - 0.0055, wide, 24), gyro, way), paint, bone);
    ring(0.051, 0.009, [0, 0.3, 1], 'rotor0', P.metal);
    ring(0.041, 0.008, [1, 0.2, 0.4], 'rotor1', P.gold);
    for (const x of [-1, 1]) b.add(stand(lathe([[0.0035, 0], [0.0035, 0.012], [0, 0.0125]], 6), [x * 0.049, gyro[1], gyro[2]], [x, 0, 0]), P.metal, 'chest');
    b.add(map(dome(0.02, 0.02, 14, 4), (v) => v.applyAxisAngle(V(1, 0, 0), PI / 2).add(V(...gyro))), P.lamp, 'rotor1');
    b.add(map(dome(0.02, 0.02, 14, 4), (v) => v.applyAxisAngle(V(1, 0, 0), -PI / 2).add(V(...gyro))), P.lamp, 'rotor1');
  });
  // Lamps, a plug and a grip along the top.
  for (let i = 0; i < 3; i++) dial(b, wall(0.112 - i * 0.03, 0.142, 0.007, V()), BACK, 0.0085, 'chest', i === 1 ? P.lamp : P.dim);
  b.add(panel(wall, shiftAll(box(0.07, 0.022, 0.005), -0.088, 0.142), { height: 0.011, bevel: 0.002, inner: 1, step: 0.05 }), P.deep, 'chest');
  for (let i = 0; i < 4; i++) b.add(panel(wall, shiftAll(box(0.006, 0.013, 0.002), -0.065 - i * 0.0155, 0.142), { height: 0.013, bevel: 0.001, inner: 1, step: 1 }), P.void, 'chest');
  b.both((side) => {
    // Air, one bottle in each colour.
    const bottle = (rows, paint, seg = 14) => b.add(map(lathe(rows, seg), (v) => v.set(v.x - 0.194, v.y + 1.235, v.z + Z - 0.004)), paint, 'chest');
    bottle([[0.0002, -0.176], [0.03, -0.17], [0.043, -0.152], [0.0455, -0.13], [0.0455, 0.118], [0.041, 0.143], [0.026, 0.16], [0.017, 0.165]], hooked(side), 16);
    for (const y of [-0.112, 0.0, 0.094]) bottle([[0.044, y - 0.011], [0.0492, y - 0.01], [0.0492, y + 0.01], [0.044, y + 0.011]], y ? P.metal : P.hard);
    bottle([[0.017, 0.16], [0.02, 0.163], [0.02, 0.18], [0.012, 0.184], [0.012, 0.196], [0.018, 0.198], [0.018, 0.204], [0, 0.206]], P.metal, 10);
    b.add(tube([[-0.194, 1.42, Z], [-0.186, 1.444, Z + 0.006], [-0.16, 1.44, Z + 0.02], [-0.14, 1.415, Z + 0.03]], 0.0065, { sides: 6, steps: 9 }), P.rubber, 'chest');
    // Grip.
    b.add(tube([[-0.142, 1.18, Z + 0.058], [-0.146, 1.18, Z + 0.09], [-0.146, 1.21, Z + 0.096], [-0.146, 1.33, Z + 0.096], [-0.146, 1.36, Z + 0.09], [-0.142, 1.36, Z + 0.058]], 0.0062, { sides: 6, steps: 16 }), P.metal, 'chest');
    // Thruster: a bell in a gimbal, and its flame.
    const [x, y, z] = NOZZLE, bell = (rows, paint, seg = 18) => b.add(stand(lathe(rows, seg), [x, y + 0.036, z - 0.007], THRUST), paint, 'chest');
    bell([[0.03, -0.028], [0.036, -0.022], [0.036, 0.002], [0.024, 0.006], [0.021, 0.014], [0.03, 0.034], [0.043, 0.062], [0.046, 0.064], [0.046, 0.069], [0.042, 0.07]], P.metal);
    bell([[0.042, 0.07], [0.028, 0.036], [0.018, 0.02]], P.void, 14);
    bell([[0.019, 0.022], [0.0002, 0.02]], P.lamp, 10);
    const w = V(...THRUST).normalize(), o = V(x, y - 0.012, z + 0.004), flame = (r, long) => tube([0, 0.3, 0.65, 1].map((t) => o.clone().addScaledVector(w, long * t).toArray()), (t) => { const q = r * (0.62 + 1.1 * t) * Math.sqrt(Math.max(0.001, 1 - t ** 1.6)); return [q, q]; }, { sides: 9, steps: 9, caps: false });
    b.add(flame(0.036, 0.34), P.flame, 'jetL');
    // Straps over the shoulders, buckled to the shell.
    b.add(face(prism(box(0.046, 0.03, 0.007), 0.012, { bevel: 0.004 }), TRUNK.point(-0.625, 1.25, 0.024, V()), TRUNK.normal(-0.625, 1.25, V())), P.metal, 'chest');
    b.add(strap(TRUNK, [[-0.62, 1.24], [-0.68, 1.34], [-0.86, 1.405], [-1.4, 1.452], [-2.1, 1.435], [-2.5, 1.38]], 0.034, 0.022, 18), P.webbing, 'chest');
  });
}

function leg(b, side) {
  b.add(LEG.mesh(20, 42), P.suit, legSkin);
  joint(b, LEG, 0.752, 0.032, 0.0135, 'thighL', P.signal);
  // Quilted panels: what one sees of the legs in flight.
  const hinder = onto(LIMB, PI, 0.648), seat = onto(LIMB, PI + 0.1, 0.862), wide = rounded([[0.058, -0.07], [0.066, 0.07], [-0.066, 0.07], [-0.058, -0.07]], 0.016), high = rounded([[0.06, -0.066], [0.07, 0.03], [0.04, 0.062], [-0.05, 0.062], [-0.07, 0.02], [-0.06, -0.066]], 0.016);
  for (const [place, shape] of [[hinder, wide], [seat, high]]) {
    b.add(panel(place, shape, { height: 0.019, bevel: 0.006, sink: 0.004, inner: 3, dome: 0.004, step: 0.024 }), P.quilt, legSkin);
    b.add(trim(place, shape, { width: 0.005, height: 0.0225, step: 0.024 }), P.deep, legSkin);
  }
  // Knee.
  const knee = onto(LIMB, 0, 0.532), cap = rounded(mirrored([[0, 0.066], [0.046, 0.052], [0.054, 0], [0.042, -0.056], [0, -0.064]]), 0.014);
  b.add(panel(knee, cap, { height: 0.021, bevel: 0.007, dome: 0.01, inner: 3 }), P.hard, legSkin);
  b.add(trim(knee, cap, { width: 0.007, height: 0.025 }), P.deep, legSkin);
  b.add(panel(knee, box(0.05, 0.014, 0.004), { height: 0.033, bevel: 0.002, inner: 1 }), P.signal, legSkin);
  // A pocket on the thigh, with a pen in it.
  const pocket = onto(LIMB, -1.2, 0.66), flap = box(0.084, 0.026, 0.006);
  b.add(panel(pocket, box(0.078, 0.092, 0.012), { height: 0.02, bevel: 0.006, dome: 0.004, inner: 2 }), P.calm, 'thighL');
  b.add(panel(shifted(pocket, 0, 0.04), flap, { height: 0.026, bevel: 0.004, inner: 1 }), side === 'L' ? P.webbing : P.grey, 'thighL');
}

// Seen from below in every dive, so it has a design of its own.
const SOLE = Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * PI * 2, z = -0.048 - Math.cos(a) * 0.164, t = (z + 0.212) / 0.328, w = 0.069 - 0.013 * smooth(t, 0.38, 0.62) + 0.003 * smooth(t, 0.7, 0.9); return [HX + Math.sin(a) * w * Math.min(1, 1.25 * Math.abs(Math.sin(a)) ** 0.2 + 0.05), -z]; });
function boot(b) {
  b.add(BOOT.mesh(18, 9), P.hard, bootSkin);
  b.add(TOE.mesh(18, 14, { capStart: true, capEnd: true }), P.hard, 'footL');
  joint(b, BOOT, 0.357, 0.03, 0.014, 'shinL', P.signal);
  for (const k of [0.17, 0.262]) { b.add(moulding(round(BOOT), [-PI, PI], [[k - 0.013, 0.001], [k - 0.012, 0.0095], [k + 0.012, 0.0095], [k + 0.013, 0.001]], 18, true), P.rubber, 'shinL'); b.add(panel(onto(BOOT, -1.35, k), box(0.032, 0.034, 0.006), { height: 0.017, bevel: 0.003, inner: 1, step: 0.03 }), P.metal, 'shinL'); }
  // Bellows at the ankle and a stripe down the calf.
  b.add(moulding(round(BOOT), [-PI, PI], Array.from({ length: 11 }, (_, i) => [0.078 + i * 0.0092, i % 2 ? 0.0145 : 0.0065]), 18, true), P.rubber, bootSkin);
  b.add(panel(onto(BOOT, PI, 0.246), rounded([[0.026, -0.082], [0.036, 0.082], [-0.036, 0.082], [-0.026, -0.082]], 0.01), { height: 0.0135, bevel: 0.004, inner: 2 }), P.signal, 'shinL');
  b.add(map(hoop(1, 0.84, 0.018, 24, 0.004), (v) => v.set(HX + v.x * 0.063, 0.112 + v.y - v.z * 0.012, 0.008 + v.z * 0.075)), P.grey, 'footL');
  b.add(flip(panel((x, y, lift, out) => out.set(x, 0.008 + lift, -y), SOLE, { height: 0.03, bevel: 0.007, sink: 0.008, inner: 2, step: 0.03 })), P.signal, 'footL');
  const under = (x, y, lift, out) => out.set(x, 0.006 - lift, -y);
  b.add(panel(under, SOLE, { height: 0.004, bevel: 0.002, sink: 0.004, inner: 2, step: 0.03 }), P.rubber, 'footL');
  const foot = (x, y) => shifted(under, HX + x, y), bar = (y, w, bend, d) => b.add(panel(foot(0, y), rounded([[w, -d], [w, d - bend], [0, d], [-w, d - bend], [-w, -d], [0, -d + bend]], 0.004, 1), { height: 0.0085, bevel: 0.002, inner: 1, step: 0.03 }), P.signal, 'footL');
  for (const [y, w] of [[0.178, 0.034], [0.146, 0.047], [0.114, 0.052], [0.082, 0.05]]) bar(y, w, 0.012, 0.0095);
  b.add(panel(foot(0, -0.052), rounded([[0.044, -0.034], [0.046, 0.036], [-0.046, 0.036], [-0.044, -0.034]], 0.018), { height: 0.0085, bevel: 0.002, inner: 1, step: 0.03 }), P.signal, 'footL');
  b.add(panel(foot(0, -0.05), ellipse(0.019, 0.019, 16), { height: 0.011, bevel: 0.002, inner: 1, step: 1 }), P.rubber, 'footL');
}

function arm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  b.add(ARM.mesh(18, 40), P.suit, armSkin);
  joint(b, ARM, 1.292, 0.028, 0.012, 'upperL');
  band(b, ARM, 1.238, 0.04, 0.0095, hooked(side, 1, 0.8), 'upperL');
  joint(b, ARM, 0.934, 0.03, 0.011, 'foreL', P.signal, 18);
  // Elbow patch.
  b.add(panel(onto(SLEEVE, PI, 1.155), rounded([[0.04, -0.04], [0.044, 0.04], [-0.044, 0.04], [-0.04, -0.04]], 0.016), { height: 0.018, bevel: 0.005, dome: 0.005, inner: 2 }), P.quilt, armSkin);
  const guard = onto(SLEEVE, -PI / 2, 1.026), shape = rounded([[0.05, -0.062], [0.058, 0.044], [0.036, 0.066], [-0.036, 0.066], [-0.058, 0.044], [-0.05, -0.062]], 0.012);
  b.add(panel(guard, shape, { height: 0.018, bevel: 0.005, dome: 0.004 }), hooked(side), 'foreL');
  b.add(trim(guard, shape, { width: 0.006, height: 0.0215 }), P.grey, 'foreL');
  // On the inside of the left wrist a mirror, on the right one a list of things to do.
  const inner = onto(SLEEVE, 0.95, 1.02);
  b.add(panel(inner, box(0.058, 0.074, 0.008), { height: 0.016, bevel: 0.003, inner: 1 }), P.deep, 'foreL');
  b.add(panel(inner, box(0.045, 0.06, 0.005), { height: 0.0185, bevel: 0.001, inner: 1 }), side === 'L' ? P.metal : P.calm, 'foreL');
  launcher(b, side);
  hand(b, { glove: P.glove, back: P.signal });
  // The shoulder: a hard cap with a bright edge.
  const cap = onLoft(SLEEVE, -PI / 2, 1.428, 1.4, 0.056);
  b.add(plate(cap, { height: 0.021, dome: 0.004, corner: 3, seg: 26, inner: 4 }), P.hard, 'padL');
  b.add(panel(onto(SLEEVE, -PI / 2, 1.402), box(0.14, 0.017, 0.004), { height: 0.0275, bevel: 0.002, inner: 1, step: 0.018 }), P.signal, 'padL');
  if (side === 'L') { const place = onto(SLEEVE, -PI / 2, 1.342); badge(b, (x, y, lift, out) => place(x, y, lift + 0.011, out), 0.026, 'upperL'); }
  b.group = 0;
}

function head(b) {
  b.add(BUBBLE.mesh(34, 20), P.hard, 'head');
  band(b, BUBBLE, 1.545, 0.02, 0.012, P.metal, 'head', 30);
  // The visor: gold, in a thick frame, under a shade that can be pulled down.
  const eye = (da, dk) => onLoft(BUBBLE, 0, 1.672, da, dk);
  b.add(plate(eye(1.2, 0.092), { height: 0.014, corner: 2.9, seg: 40, inner: 1 }), P.deep, 'head');
  b.add(plate(eye(1.08, 0.079), { height: 0.0165, dome: 0.011, corner: 2.9, seg: 40, inner: 5 }), P.gold, 'head');
  const edge = (r, lift) => Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * PI * 2, c = Math.cos(a), s = Math.sin(a), q = 2 / 2.9; return eye(1.08, 0.079)(Math.sign(c) * Math.abs(c) ** q * r, Math.sign(s) * Math.abs(s) ** q * r, lift, V()).toArray(); });
  b.add(tube(edge(1.03, 0.0165), 0.0046, { sides: 5, steps: 44, closed: true }), P.metal, 'head');
  const shade = (a, t, lift, out) => { BUBBLE.point(a, 1.758 + 0.014 * (1 - t), 0.012 + 0.034 * t * Math.cos(a * 0.92) + lift, out); out.y -= 0.012 * t; return out; }, arc = [-1.32, 1.32];
  b.add(strip(shade, arc, [1, 0], [0.004], 22, 3), P.signal, 'head');
  b.add(flip(strip(shade, arc, [1, 0], [-0.004], 22, 3)), P.rubber, 'head');
  b.add(bead(shade, [-1.32, -1, -0.5, 0, 0.5, 1, 1.32].map((a) => [a, 1]), 0.005, { sides: 5, steps: 26 }), P.signal, 'head');
  // A stripe over the crown, down to the nape.
  const over = [[0, 1.79], [0, 1.835], [0, 1.866], [PI, 1.866], [PI, 1.82], [PI, 1.75], [PI, 1.66], [PI, 1.585]], line = (x) => over.map(([a, k]) => BUBBLE.point(a, k, 0.0025, V()).add(V(x, 0, 0)).toArray()), X = V(1, 0, 0);
  b.add(tube(line(0), () => [0.027, 0.0042], { sides: 8, steps: 26, up: X, caps: false }), P.signal, 'head');
  for (const x of [-0.034, 0.034]) b.add(tube(line(x), () => [0.0028, 0.0042], { sides: 4, steps: 26, up: X, caps: false }), P.deep, 'head');
  // Vents at the back.
  const nape = onto(BUBBLE, PI, 1.6);
  b.both((side) => {
    for (let i = 0; i < 3; i++) b.add(panel(nape, shiftAll(rounded([[0.02, -0.0045], [0.026, 0.0045], [-0.02, 0.0045], [-0.026, -0.0045]], 0.003, 1), -0.074, 0.014 + i * 0.017), { height: 0.003, bevel: 0.001, inner: 1, step: 1 }), P.rubber, 'head');
    // Ear pieces, each with a ring in its colour.
    const ear = (rows, paint, seg = 18) => b.add(stand(lathe(rows, seg), [-0.158, 1.672, 0.03], [-1, 0, 0.1]), paint, 'head');
    ear([[0.056, -0.006], [0.056, 0.012], [0.05, 0.018], [0.042, 0.018]], P.grey);
    ear([[0.042, 0.014], [0.042, 0.021], [0.031, 0.021], [0.031, 0.014]], hooked(side));
    ear([[0.031, 0.016], [0.026, 0.023], [0, 0.024]], P.metal, 12);
  });
}

export default {
  base,
  skins: {
    orbit: { wash: 0.9, fx: [0xff7a2a, 0xffe6b0] },
    'orbit-eclipse': { shell: [0xd99a2b, 0.75, 0.5], suit: [0x23262e], trim: [0x4a4f5a], boots: [0x121419], metal: [0xe0b768, 0.9], visor: [0x2348c8, 1, -0.15], core: [0xffc45c], wash: 0.85, fx: [0xffa32e, 0xfff0c0] },
    'orbit-mars': { shell: [0x9c3417], suit: [0xc79a6c], trim: [0x6e5a4b], boots: [0x33251f], metal: [0xb9a48e, 1.1], visor: [0x1fa39a, 1, -0.1], core: [0x7dffe6], wash: 0.9, fx: [0x2fd8c0, 0xd8fff2] },
  },
  fit: { size: 1.34, about: [0, 1.67, 0], shift: [0, 0.012, 0.004] },
  rig: { rotor0: ['chest', 0, WINDOW[1], WINDOW[2] - 0.004], rotor1: ['chest', 0, WINDOW[1], WINDOW[2] - 0.004], jetL: ['chest', NOZZLE[0], NOZZLE[1] - 0.012, NOZZLE[2] + 0.004] },
  // The pack, for the scarf to lie on.
  bumps: [['chest', 0, 0.075, 0.148, 0.172], ['chest', -0.1, 0.07, 0.142, 0.168], ['chest', 0.1, 0.07, 0.142, 0.168]],
  moves: { rotors: [{ axis: 'y', idle: 0.9, fast: 7 }, { axis: 'x', idle: -1.3, fast: -9 }], jets: { idle: 0.16, fast: 1 } },

  build(b) {
    torso(b);
    scarfWrap(b, { wide: 0.03, y: 0.012 });
    b.both((side) => { leg(b, side); boot(b); arm(b, side); });
    head(b);
    pack(b);
  },

  // Two lamps on arms that show from behind as well, and a whip of an aerial with a light on its tip.
  crest(b) {
    b.both((side) => {
      b.add(tube([[-0.174, 1.69, 0.03], [-0.193, 1.742, 0.022], [-0.182, 1.8, 0.012], [-0.15, 1.832, 0.004]], 0.0085, { sides: 7, steps: 12 }), P.deep, 'head');
      const pod = (rows, paint, seg = 16) => b.add(stand(lathe(rows, seg), [-0.142, 1.854, 0], [0, -0.06, -1]), paint, 'head');
      pod([[0.0002, -0.0448], [0.016, -0.0432], [0.0272, -0.032], [0.0328, -0.0112], [0.0344, 0.016], [0.0384, 0.0208], [0.0384, 0.032], [0.0328, 0.0344]], P.hard);
      pod([[0.0396, 0.0112], [0.0396, 0.0176], [0.0344, 0.0192]], hooked(side));
      pod([[0.026, -0.0332], [0.0208, -0.042], [0.018, -0.0424], [0.0172, -0.042]], hooked(side));
      pod([[0.0328, 0.0344], [0.0288, 0.0272], [0.0002, 0.0248]], P.lamp, 14);
    });
    b.add(tube([[0.07, 1.82, 0.12], [0.078, 1.9, 0.142], [0.08, 1.985, 0.182]], (t) => [0.0034 - 0.0014 * t, 0.0034 - 0.0014 * t], { sides: 5, steps: 8 }), P.metal, 'head');
    b.add(stand(lathe([[0.013, -0.006], [0.013, 0.012], [0.006, 0.02]], 10), [0.07, 1.815, 0.118], [0.05, 1, 0.25]), P.grey, 'head');
    b.add(map(dome(0.0095, 0.0095, 10, 3), (v) => v.add(V(0.08, 1.985, 0.182))), P.lamp, 'head');
    b.add(map(flip(dome(0.0095, 0.0095, 10, 3)), (v) => v.set(v.x + 0.08, 1.985 - v.y, v.z + 0.182)), P.lamp, 'head');
  },
};
