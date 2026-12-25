import * as THREE from 'three';
import { Loft, flip, lathe, map, onLoft, plate, strap, tube } from '../shapes.js';
import { bead, blob, box, brick, cog, curl, dome, ellipse, face, gem, hoop, join, mirrored, moulding, onFlat, onto, panel, prism, round, rounded, shifted, stand, strip, studs, trim } from '../kit.js';
import { CLOTH, PART, SIDE } from '../paint.js';
import { ELBOW_Y, HIP, KNEE_Y, SHOULDER, TAIL_YS } from '../skeleton.js';
import { HELMET, SHAFT, launcher, scarfWrap, tailSkin, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;
const [SX, , SZ] = SHOULDER, HX = HIP[0];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Glazed shells over a works of brass that shows wherever something has to bend, in the coat of a toy officer.
const base = { shell: 0x1d3f9e, suit: 0xd4d5d1, trim: 0x8a5a2e, boots: 0x1b2036, metal: 0xc9953f, visor: 0x2f6fd8, core: 0xff3a4c };
const P = {
  coat: [PART.shell, base.shell, 0.62, 0, 0, { of: 'cloth', twist: 0.6 }],
  enamel: [PART.shell, 0x1b3c98, 0.3, 0.05, 0, { of: 'lacquer', twist: 0.05 }],
  painted: [PART.suit, base.suit, 0.2, 0, 0, { of: 'porcelain', twist: 0.55 }],
  glaze: [PART.suit, 0xd6d7d3, 0.18, 0, 0, 'porcelain'],
  brass: [PART.metal, base.metal, 0.24, 1, 0, 'metal'],
  gilt: [PART.metal, 0xe0b04e, 0.2, 1, 0, 'metal'],
  copper: [PART.trim, 0xa8623a, 0.3, 0.95, 0, 'metal'],
  braid: [PART.metal, 0xd8a94a, 0.55, 0.2, 0, 'cord'],
  lining: [PART.trim, 0x5e2430, 0.8, 0, 0, 'cloth'],
  black: [PART.boots, base.boots, 0.28, 0, 0, { of: 'lacquer', twist: 0.05 }],
  void: [PART.boots, 0x090a10, 0.9, 0],
  ink: [PART.boots, 0x181b2c, 0.4, 0],
  iris: [PART.visor, base.visor, 0.2, 0, 1.4, 'glass'],
  lips: [PART.core, 0xb8303e, 0.3, 0, 0, { of: 'lacquer', twist: 0.1 }],
  ruby: [PART.core, base.core, 0.12, 0, 1.25, { of: 'lacquer', twist: 0 }],
};
const hooked = (side, scale = 1, twist = 0.1) => [SIDE[side], new THREE.Color(CLOTH[side]).multiplyScalar(scale), 0.3, 0, 0, { of: 'lacquer', twist }];

// ---- the works ----

/** A gear that lies on a board: teeth, a rim, spokes and a hub. */
function gear(b, at, way, r, teeth, paint, skin, { thick = 0.006, spokes = 5, turn = 0, deep = r * 0.17 } = {}) {
  const inner = r - deep - Math.max(0.0035, r * 0.14), hub = Math.max(0.004, r * 0.24), spin = (part) => face(map(part, (v) => v.applyAxisAngle(V(0, 0, 1), turn)), at, way);
  if (spokes) {
    // Openings between the spokes.
    const gap = (PI * 2) / spokes, hole = (i) => { const a0 = i * gap + 0.16, a1 = (i + 1) * gap - 0.16, out = []; for (let k = 0; k <= 4; k++) { const a = a0 + ((a1 - a0) * k) / 4; out.push([Math.cos(a) * inner, Math.sin(a) * inner]); } for (let k = 2; k >= 0; k--) { const a = a0 + 0.14 + ((a1 - a0 - 0.28) * k) / 2; out.push([Math.cos(a) * hub * 1.35, Math.sin(a) * hub * 1.35]); } return out; };
    b.add(spin(prism(cog(r, teeth, deep), thick, { bevel: Math.min(0.0012, thick * 0.2), holes: Array.from({ length: spokes }, (_, i) => hole(i)) })), paint, skin);
  } else b.add(spin(prism(cog(r, teeth, deep), thick, { bevel: Math.min(0.0012, thick * 0.2) })), paint, skin);
  b.add(face(map(lathe([[hub, -thick * 0.5], [hub, thick * 0.9], [hub * 0.7, thick * 1.15], [0, thick * 1.2]], 10), (v) => v.set(v.x, -v.z, v.y)), at, way), P.gilt, skin);
}

/** A ball in a socket: what a doll has for joints. */
function ball(b, at, r, skin, paint = P.brass) {
  b.add(map(lathe(Array.from({ length: 9 }, (_, i) => { const a = -PI / 2 + (i / 8) * PI; return [Math.max(0.0003, Math.cos(a) * r), Math.sin(a) * r]; }), 16), (v) => v.add(V(...at))), paint, skin);
}
/** A ribbed pin that a joint sits on. */
const pin = (b, x, z, [top, low], r, skin) => b.add(tube([[x, top, z], [x, (top + low) / 2, z], [x, low, z]], (t) => { const q = r * (0.94 + 0.06 * Math.cos(t * PI * 8)); return [q, q]; }, { sides: 10, steps: 8, caps: false }), P.copper, skin);
/** A cuff of brass round the end of a shell. */
const cuff = (b, loft, k, high, out, skin, paint = P.brass, nu = 16) => b.add(moulding(round(loft), [-PI, PI], [[k - high / 2, -0.004], [k - high / 2, out * 0.7], [k - high * 0.2, out], [k + high * 0.2, out], [k + high / 2, out * 0.7], [k + high / 2, -0.004]], nu, true), paint, skin);

const CHEST = new Loft([
  [1.13, 0.112, 0.092, 0.094, 0, 0.002, 2.2],
  [1.17, 0.132, 0.108, 0.108, 0, 0.001, 2.3],
  [1.25, 0.16, 0.13, 0.124, 0, 0, 2.4],
  [1.33, 0.176, 0.134, 0.13, 0, 0, 2.5],
  [1.39, 0.176, 0.12, 0.126, 0, 0.003, 2.4],
  [1.43, 0.16, 0.1, 0.112, 0, 0.007, 2.3],
  [1.465, 0.128, 0.08, 0.092, 0, 0.012, 2.1],
  [1.49, 0.092, 0.068, 0.076, 0, 0.016, 2],
]);
const PELVIS = new Loft([
  [0.842, 0.05, 0.05, 0.056, 0, 0.0],
  [0.862, 0.112, 0.084, 0.094, 0, 0.002, 2.3],
  [0.91, 0.15, 0.098, 0.112, 0, 0.004, 2.4],
  [0.97, 0.15, 0.104, 0.114, 0, 0.002, 2.4],
  [1.02, 0.134, 0.1, 0.106, 0, 0, 2.2],
  [1.045, 0.112, 0.088, 0.092, 0, 0, 2.1],
]);

// A window in the breast, with the works turning behind it.
const PANE = [0, 1.268, -0.129];
function chest(b) {
  // The coat is open round the window and round the key. A frame covers where it was cut.
  const coat = CHEST.mesh(48, 17), hole = (y, r, way) => { const { pos, idx } = coat, kept = []; for (let i = 0; i < idx.length; i += 3) { const [x, h, z] = [0, 1, 2].map((c) => (pos[idx[i] * 3 + c] + pos[idx[i + 1] * 3 + c] + pos[idx[i + 2] * 3 + c]) / 3); if (z * way < 0 || Math.hypot(x, h - y) > r) kept.push(idx[i], idx[i + 1], idx[i + 2]); } coat.idx = kept; };
  hole(PANE[1], 0.069, -1);
  hole(KEY[1], 0.077, 1);
  b.add(coat, P.coat, 'chest');
  // Front of the coat: facings with gold frogging, open round the window.
  b.both((side) => {
    const facing = onto(CHEST, -0.62, 1.33), shape = rounded([[-0.052, 0.094], [0.046, 0.082], [0.056, 0.02], [0.034, -0.052], [0.044, -0.13], [-0.018, -0.15], [-0.05, -0.06]], 0.014);
    b.add(panel(facing, shape, { height: 0.0075, bevel: 0.003, inner: 3, step: 0.022 }), P.enamel, 'chest');
    b.add(trim(facing, shape, { width: 0.005, height: 0.011, step: 0.022 }), P.gilt, 'chest');
    for (const [y, w] of [[0.058, 0.036], [0.026, 0.038], [-0.006, 0.034]]) {
      b.add(bead(facing, [[-w, y - 0.006], [-w * 0.3, y + 0.003], [w * 0.5, y + 0.002], [w, y - 0.004]], 0.0042, { lift: 0.0105, sides: 5, steps: 10 }), P.braid, 'chest');
      b.add(stand(dome(0.0085, 0.007, 10, 3), facing(-w - 0.004, y - 0.006, 0.0085, V()), CHEST.normal(-0.62, 1.33 + y, V())), P.gilt, 'chest');
    }
  });
  const pane = onFlat(PANE, [0, 0.02, -1]);
  b.add(stand(lathe([[0.082, -0.016], [0.082, 0.004], [0.076, 0.012], [0.063, 0.012], [0.058, 0.004], [0.058, -0.04]], 28), PANE, [0, 0.02, -1]), P.gilt, 'chest');
  b.add(stand(lathe([[0.059, -0.036], [0.0003, -0.036]], 20), PANE, [0, 0.02, -1]), P.void, 'chest');
  for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; b.add(stand(dome(i % 3 ? 0.0024 : 0.0042, 0.003, 6, 2), pane(Math.cos(a) * 0.0695, Math.sin(a) * 0.0695, 0.0112, V()), [0, 0, -1]), i % 3 ? P.void : P.ruby, 'chest'); }
  // The heart sits deep, between the wheels.
  b.add(gem([0, 1.268, -0.113], [0, 0, -1], 0.021, { sides: 8, high: 0.017 }), P.ruby, 'chest');
  b.add(stand(hoop(0.0275, 0.0205, 0.007, 18), [0, 1.268, -0.114], [0, 0, 1]), P.gilt, 'chest');
  gear(b, WHEEL1, [0, 0, -1], 0.032, 14, P.copper, 'rotor1', { thick: 0.0055, spokes: 4 });
  gear(b, WHEEL2, [0, 0, -1], 0.024, 11, P.brass, 'rotor2', { thick: 0.0055, spokes: 3 });
  // High collar.
  const collar = new Loft([[1.462, 0.108, 0.086, 0.094, 0, 0.012, 2], [1.5, 0.094, 0.084, 0.088, 0, 0.012, 2], [1.532, 0.096, 0.088, 0.094, 0, 0.01, 2]]);
  b.add(strip(round(collar), [0.3, PI * 2 - 0.3], [1.462, 1.53], [0], 26, 3), P.coat, 'chest');
  b.add(flip(strip(round(collar), [0.3, PI * 2 - 0.3], [1.462, 1.53], [-0.005], 26, 2)), P.lining, 'chest');
  b.add(bead(round(collar), [[0.3, 1.47], [0.31, 1.5], [0.33, 1.528], [0.9, 1.533], [PI, 1.533], [PI * 2 - 0.9, 1.533], [PI * 2 - 0.33, 1.528], [PI * 2 - 0.31, 1.5], [PI * 2 - 0.3, 1.47]], 0.0045, { sides: 5, steps: 44 }), P.gilt, 'chest');
  b.add(new Loft([[1.46, 0.05, 0.05, 0.052, 0, 0.012], [1.57, 0.046, 0.046, 0.05, 0, 0.004]], { relief: (a, k) => 0.004 * Math.sin(k * 380) }).mesh(12, 14), P.brass, (v) => { const w = smooth(v.y, 1.49, 1.55); return ['chest', 1 - w, 'neck', w]; });
}
const WHEEL1 = [-0.027, 1.243, -0.121], WHEEL2 = [0.029, 1.292, -0.12];

// Between chest and hips there is nothing but the works: a column of rings, rods, and a spring.
function waist(b) {
  for (const [y, r, paint] of [[1.128, 0.094, P.gilt], [1.108, 0.07, P.brass], [1.088, 0.064, P.copper], [1.068, 0.07, P.brass], [1.05, 0.094, P.gilt]]) b.add(map(lathe([[r - 0.02, y - 0.008], [r, y - 0.0065], [r + 0.003, y], [r, y + 0.0065], [r - 0.02, y + 0.008]], 18), (v) => v.set(v.x * 1.16, v.y, v.z * 0.94)), paint, torsoSkin);
  b.add(new Loft([[1.03, 0.046, 0.04, 0.042], [1.15, 0.046, 0.04, 0.042]]).mesh(10, 2), P.void, torsoSkin);
  b.both(() => { for (const a of [-0.55, -1.35, -2.2, -2.85]) { const x = Math.sin(a) * 0.088, z = -Math.cos(a) * 0.07; b.add(tube([[x, 1.036, z], [x * 1.02, 1.09, z * 1.02], [x * 1.08, 1.145, z * 1.08]], 0.0058, { sides: 7, steps: 6, caps: false }), P.gilt, torsoSkin); } });
}

function hips(b) {
  b.add(PELVIS.mesh(26, 8, { capStart: true }), P.painted, 'hips');
  cuff(b, PELVIS, 1.03, 0.02, 0.007, 'hips', P.gilt, 24);
  const belt = round(PELVIS);
  b.add(moulding(belt, [-PI, PI], [[0.985, 0.001], [0.986, 0.0085], [1.012, 0.0085], [1.013, 0.001]], 30, true), P.enamel, 'hips');
  const buckle = onto(PELVIS, 0, 0.999);
  gear(b, buckle(0, 0, 0.013, V()).toArray(), [0, 0, -1], 0.029, 12, P.gilt, 'hips', { spokes: 0, thick: 0.007 });
  b.add(gem(buckle(0, 0, 0.018, V()).toArray(), [0, 0, -1], 0.011, { sides: 6 }), P.ruby, 'hips');
  // A short waistcoat in two points, and a watch on its chain.
  b.both(() => {
    const place = onto(PELVIS, -0.52, 0.944), shape = rounded([[0.072, 0.044], [0.067, 0.004], [0.036, -0.058, 0.004], [-0.02, -0.024], [-0.07, 0.002], [-0.074, 0.044]], 0.012);
    b.add(panel(place, shape, { height: 0.007, bevel: 0.003, inner: 2, step: 0.024 }), P.enamel, 'hips');
    b.add(trim(place, shape, { width: 0.0045, height: 0.0105, step: 0.024 }), P.gilt, 'hips');
  });
  const chain = (t) => round(PELVIS)(0.12 + t * 1.12, 0.992 - 0.052 * Math.sin(t * PI) - 0.018 * t, 0.0165, V()).toArray();
  b.add(tube(Array.from({ length: 13 }, (_, i) => chain(i / 12)), (t) => { const q = 0.0026 + 0.0014 * Math.abs(Math.sin(t * PI * 11)); return [q, q]; }, { sides: 4, steps: 33 }), P.gilt, 'hips');
  const watch = PELVIS.point(1.26, 0.952, 0.012, V()).toArray(), out = PELVIS.normal(1.26, 0.952, V()).toArray();
  b.add(stand(lathe([[0.024, -0.002], [0.026, 0.004], [0.024, 0.009], [0.02, 0.009]], 18), watch, out), P.gilt, 'hips');
  b.add(stand(lathe([[0.0205, 0.0078], [0.0003, 0.0085]], 16), watch, out), P.glaze, 'hips');
}

// Tails of a dress coat, cut away in front and folded back to show the lining.
function tails(b) {
  const nu = 12, nv = 10, at = (u, v, inset, out) => {
    const a = 0.03 + u * (1.72 - 0.42 * v), y = 1.022 + (0.60 + 0.2 * smooth(u, 0.3, 1) - 1.022) * v, wide = v * 0.085 + v * v * 0.03, wave = 0.012 * v * v * Math.sin(a * 7.5 + 0.4), rx = 0.146 + wide + wave - inset, rz = 0.118 + wide * 1.15 + wave - inset, s = Math.sin(a), c = Math.cos(a), q = 1 + v * 0.14 * (2 * s * c) ** 2;
    return out.set(-s * rx * q, y, 0.002 + c * rz * q);
  };
  b.apart(3, () => b.both((side) => {
    const sheet = (inset, more = 1) => strip((x, y, lift, out) => at(x, y, inset, out), [0, 1], [0, more], [0], nu, nv), inner = strip((x, y, lift, out) => at(x, y, 0.007, out), [0, 1], [0, 1], [0], 8, 6);
    b.add(flip(sheet(0)), P.coat, tailSkin);
    b.add(inner, [SIDE[side], new THREE.Color(CLOTH[side]).multiplyScalar(0.62), 0.8, 0, 0, 'cloth'], tailSkin);
    const p = V(), edge = [];
    for (let i = 0; i <= 8; i++) edge.push(at(0, i / 8, 0.0035, p).toArray());
    for (let i = 1; i <= 12; i++) edge.push(at(i / 12, 1, 0.0035, p).toArray());
    for (let i = 7; i >= 0; i--) edge.push(at(1, i / 8, 0.0035, p).toArray());
    b.add(tube(edge, 0.0058, { sides: 4, steps: 28 }), P.gilt, tailSkin);
    // Gold lace along the hem, and buttons at the small of the back.
    for (const [v, high] of [[0.86, 0.016], [0.8, 0.006]]) b.add(flip(strip((x, y, lift, out) => at(x, y, -0.0025, out), [0.02, 0.98], [v, v + high / 0.4], [0], nu, 1)), P.gilt, tailSkin);
    b.add(stand(dome(0.0125, 0.009, 12, 3), at(0.13, 0.03, -0.004, V()), [-0.25, 0.1, 1]), P.gilt, 'hips');
    b.add(stand(dome(0.0095, 0.007, 10, 3), at(0.13, 0.2, -0.003, V()), [-0.25, 0.1, 1]), P.gilt, tailSkin);
  }));
}

const THIGH = new Loft([
  [0.578, 0.05, 0.053, 0.053, HX, 0],
  [0.62, 0.062, 0.067, 0.064, HX, 0],
  [0.72, 0.073, 0.078, 0.078, HX, 0.002],
  [0.82, 0.08, 0.085, 0.09, HX, 0.003],
  [0.9, 0.077, 0.082, 0.09, HX, 0.003],
  [0.935, 0.066, 0.07, 0.078, HX, 0.002],
]);
const CALF = new Loft([
  [0.11, 0.04, 0.042, 0.047, HX, 0.006],
  [0.16, 0.045, 0.046, 0.054, HX, 0.006],
  [0.25, 0.056, 0.054, 0.069, HX, 0.009],
  [0.34, 0.063, 0.06, 0.077, HX, 0.009],
  [0.42, 0.061, 0.06, 0.071, HX, 0.006],
  [0.468, 0.052, 0.054, 0.056, HX, 0.002],
]);
function leg(b) {
  ball(b, [HX, 0.945, 0.002], 0.07, 'thighL');
  b.add(THIGH.mesh(18, 9), P.painted, 'thighL');
  cuff(b, THIGH, 0.588, 0.022, 0.008, 'thighL');
  cuff(b, THIGH, 0.922, 0.02, 0.007, 'thighL');
  // The back of the thigh in cobalt, for that is what one sees in flight.
  const back = onto(THIGH, PI, 0.755), shape = rounded([[0.044, -0.1], [0.06, 0.02], [0.05, 0.106], [0, 0.124], [-0.05, 0.106], [-0.06, 0.02], [-0.044, -0.1], [0, -0.118]], 0.018);
  b.add(panel(back, shape, { height: 0.0065, bevel: 0.0025, inner: 2, step: 0.04 }), P.enamel, 'thighL');
  b.add(trim(back, shape, { width: 0.0048, height: 0.01, step: 0.04 }), P.gilt, 'thighL');
  for (const [x, y, r, hand, from] of [[-0.012, 0.03, 0.026, 1, 0.4], [0.012, -0.036, 0.024, -1, 2.6]]) b.add(curl(back, x, y, r, { hand, from, lift: 0.0072, radius: 0.0032, turns: 1.4, steps: 10 }), P.gilt, 'thighL');
  // Knee: a ball between two plates, with a screw.
  ball(b, [HX, KNEE_Y, 0], 0.051, 'shinL');
  pin(b, HX, 0, [KNEE_Y + 0.09, KNEE_Y], 0.03, 'thighL');
  pin(b, HX, 0.001, [KNEE_Y, KNEE_Y - 0.08], 0.03, 'shinL');
  for (const s of [-1, 1]) {
    b.add(stand(lathe([[0.036, -0.004], [0.036, 0.003], [0.031, 0.0065], [0.017, 0.0065], [0.015, 0.003]], 18), [HX + s * 0.052, KNEE_Y, 0], [s, 0, 0]), P.gilt, 'shinL');
    b.add(stand(lathe([[0.0135, 0], [0.0135, 0.008], [0, 0.0095]], 8), [HX + s * 0.053, KNEE_Y, 0], [s, 0, 0]), P.copper, 'shinL');
  }
  b.add(CALF.mesh(18, 6, { k0: 0.29 }), P.painted, 'shinL');
  cuff(b, CALF, 0.458, 0.022, 0.008, 'shinL');
  // Painted boots with a folded top.
  const top = new Loft([[0.1, 0.044, 0.047, 0.053, HX, 0.006], [0.17, 0.051, 0.052, 0.061, HX, 0.006], [0.26, 0.062, 0.06, 0.076, HX, 0.009], [0.33, 0.069, 0.066, 0.084, HX, 0.009]]), ankle = (v) => { const w = smooth(v.y, 0.09, 0.15); return ['shinL', w, 'footL', 1 - w]; };
  b.add(top.mesh(20, 8), P.black, ankle);
  const dip = (a) => 0.026 * Math.max(0, Math.cos(a)) ** 2;
  b.add(strip((a, y, lift, out) => top.point(a, 0.322 - dip(a) * 0 + y, lift, out), [-PI, PI], [-0.045, 0.006], [0.009, 0.004], 22, 2, true), P.enamel, 'shinL');
  for (const y of [0.277, 0.328]) b.add(bead(round(top), [[-PI, y], [-PI / 2, y], [0, y], [PI / 2, y], [PI, y]], 0.0045, { lift: y < 0.3 ? 0.009 : 0.004, sides: 5, steps: 24 }), P.gilt, 'shinL');
  // A gear at the heel for a spur.
  b.add(face(brick([0.016, 0.012, 0.03], { bevel: 0.003 }), [HX, 0.115, 0.072], [0, 0, 1]), P.brass, 'footL');
  gear(b, [HX, 0.115, 0.098], [1, 0, 0], 0.025, 10, P.gilt, 'footL', { spokes: 0, thick: 0.006, deep: 0.006 });
}

const FOOT = new Loft([
  [-0.184, 0.006, 0.006, 0.006, HX, 0.034, 2.2],
  [-0.174, 0.027, 0.023, 0.018, HX, 0.034, 2.3],
  [-0.14, 0.041, 0.036, 0.022, HX, 0.034, 2.4],
  [-0.09, 0.045, 0.047, 0.024, HX, 0.034, 2.4],
  [-0.03, 0.043, 0.07, 0.026, HX, 0.036, 2.3],
  [0.03, 0.041, 0.078, 0.028, HX, 0.038, 2.2],
  [0.066, 0.038, 0.066, 0.028, HX, 0.038, 2.2],
  [0.09, 0.024, 0.042, 0.022, HX, 0.038, 2.1],
  [0.096, 0.004, 0.006, 0.006, HX, 0.038, 2],
], { axis: 'z' });
function foot(b) {
  b.add(FOOT.mesh(16, 13, { capStart: true, capEnd: true }), P.black, 'footL');
  const cap = (x, y, lift, out) => FOOT.point(x, -0.135 - y, lift, out);
  b.add(strip(cap, [-1.5, 1.5], [-0.028, 0.03], [0.003], 12, 3), P.gilt, 'footL');
  // The sole says who made it.
  const sole = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * PI * 2, z = -0.043 - Math.cos(a) * 0.142, t = (z + 0.185) / 0.284, w = 0.047 - 0.013 * smooth(t, 0.35, 0.62) + 0.002 * smooth(t, 0.7, 0.9); return [HX + Math.sin(a) * w * Math.min(1, 1.25 * Math.abs(Math.sin(a)) ** 0.2 + 0.05), -z]; }), under = (x, y, lift, out) => out.set(x, 0.006 - lift, -y);
  b.add(flip(panel((x, y, lift, out) => out.set(x, 0.007 + lift, -y), sole, { height: 0.012, bevel: 0.004, sink: 0.006, inner: 2, step: 0.03 })), P.enamel, 'footL');
  b.add(panel(under, sole, { height: 0.004, bevel: 0.002, sink: 0.004, inner: 2, step: 0.03 }), P.enamel, 'footL');
  b.add(trim(under, sole, { width: 0.005, height: 0.006, step: 0.03 }), P.gilt, 'footL');
  gear(b, [HX, 0.0005, -0.105], [0, -1, 0], 0.031, 12, P.gilt, 'footL', { spokes: 4, thick: 0.004 });
  b.add(panel(shifted(under, HX, -0.052), ellipse(0.024, 0.026, 18), { height: 0.0065, bevel: 0.002, inner: 1, step: 1 }), P.gilt, 'footL');
}

const UPPER = new Loft([
  [1.192, 0.042, 0.042, 0.043, SX, SZ],
  [1.22, 0.05, 0.05, 0.051, SX, SZ],
  [1.3, 0.056, 0.057, 0.058, SX, SZ],
  [1.37, 0.057, 0.058, 0.059, SX, SZ],
  [1.41, 0.05, 0.051, 0.052, SX, SZ],
]);
const LOWER = new Loft([
  [0.906, 0.034, 0.034, 0.034, SX, SZ],
  [0.94, 0.041, 0.042, 0.042, SX, SZ],
  [1.02, 0.051, 0.05, 0.052, SX, SZ],
  [1.08, 0.052, 0.051, 0.053, SX, SZ],
  [1.112, 0.044, 0.044, 0.045, SX, SZ],
]);
function arm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  ball(b, [SX, 1.436, SZ], 0.054, 'upperL');
  b.add(UPPER.mesh(18, 9), P.coat, 'upperL');
  cuff(b, UPPER, 1.2, 0.02, 0.0075, 'upperL');
  b.add(moulding(round(UPPER), [-PI, PI], [[1.262, 0], [1.263, 0.004], [1.288, 0.004], [1.289, 0]], 18, true), hooked(side), 'upperL');
  for (const k of [1.256, 1.295]) b.add(moulding(round(UPPER), [-PI, PI], [[k - 0.003, 0], [k, 0.0055], [k + 0.003, 0]], 18, true), P.gilt, 'upperL');
  ball(b, [SX, ELBOW_Y, SZ], 0.041, 'foreL');
  pin(b, SX, SZ, [ELBOW_Y + 0.07, ELBOW_Y], 0.024, 'upperL');
  pin(b, SX, SZ, [ELBOW_Y, ELBOW_Y - 0.065], 0.024, 'foreL');
  for (const s of [-1, 1]) b.add(stand(lathe([[0.026, -0.004], [0.026, 0.003], [0.021, 0.006], [0.01, 0.006], [0, 0.0085]], 14), [SX + s * 0.041, ELBOW_Y, SZ], [s, 0, 0]), P.gilt, 'foreL');
  b.add(LOWER.mesh(18, 10), P.painted, 'foreL');
  cuff(b, LOWER, 1.1, 0.02, 0.0075, 'foreL');
  cuff(b, LOWER, 0.918, 0.018, 0.0065, 'foreL');
  const guard = onto(LOWER, -PI / 2, 1.008), shape = rounded([[0.042, -0.06], [0.05, 0.044], [0, 0.078], [-0.05, 0.044], [-0.042, -0.06], [0, -0.07]], 0.012);
  b.add(panel(guard, shape, { height: 0.0085, bevel: 0.003, dome: 0.003 }), hooked(side), 'foreL');
  b.add(trim(guard, shape, { width: 0.005, height: 0.0125 }), P.gilt, 'foreL');
  launcher(b, side);
  dollHand(b, side);

  // An epaulette: a brass board with a fringe, that swings with the arm.
  const board = onLoft(new Loft([[1.34, 0.07, 0.072, 0.074, SX, SZ], [1.42, 0.074, 0.076, 0.078, SX, SZ], [1.476, 0.052, 0.054, 0.056, SX, SZ], [1.5, 0.02, 0.02, 0.02, SX, SZ], [1.504, 0.002, 0.002, 0.002, SX, SZ]]), -PI / 2, 1.448, 1.62, 0.05);
  b.add(plate(board, { height: 0.011, dome: 0.006, corner: 2.6, seg: 26, inner: 4 }), P.enamel, 'padL');
  const lip = [], q = 2 / 2.6;
  for (let i = 0; i < 28; i++) { const a = (i / 28) * PI * 2, c = Math.cos(a), s = Math.sin(a); lip.push(board(Math.sign(c) * Math.abs(c) ** q * 1.0, Math.sign(s) * Math.abs(s) ** q * 1.0, 0.009, V()).toArray()); }
  b.add(tube(lip, 0.0062, { sides: 6, steps: 34, closed: true }), P.gilt, 'padL');
  gear(b, board(0, 0.12, 0.0205, V()).toArray(), [-0.86, 0.5, 0], 0.022, 10, P.gilt, 'padL', { spokes: 0, thick: 0.006 });
  b.add(gem(board(0, 0.12, 0.026, V()).toArray(), [-0.86, 0.5, 0], 0.0095, { sides: 6 }), hooked(side, 1.2, 0), 'padL');
  for (let i = 0; i < 15; i++) { const a = -PI / 2 + (i / 14 - 0.5) * 2.9, x = SX + Math.sin(a) * 0.079, z = SZ - Math.cos(a) * 0.081; b.add(tube([[x, 1.408, z], [x + Math.sin(a) * 0.006, 1.384, z - Math.cos(a) * 0.006], [x + Math.sin(a) * 0.007, 1.352, z - Math.cos(a) * 0.007]], (t) => [0.0066 + 0.0012 * t, 0.0066 + 0.0012 * t], { sides: 5, steps: 3 }), P.braid, 'padL'); }
  b.group = 0;
}

// Fingers of porcelain on brass knuckles.
function dollHand(b, side) {
  ball(b, [SX, 0.9, SZ], 0.03, 'handL');
  const x = SX, z = SZ, grip = 'gripL', palm = new Loft([[0.808, 0.014, 0.037, 0.035, x, z, 2.6], [0.83, 0.0165, 0.04, 0.037, x, z, 2.5], [0.862, 0.0175, 0.036, 0.034, x, z, 2.3], [0.888, 0.018, 0.026, 0.026, x, z, 2.1]]);
  b.add(palm.mesh(14, 6, { capStart: true, capEnd: true }), P.glaze, 'handL');
  b.add(panel(onto(palm, -PI / 2, 0.846), ellipse(0.0165, 0.0165, 14), { height: 0.004, bevel: 0.0015, inner: 1, step: 1 }), hooked(side), 'handL');
  b.add(tube([[x, 0.809, z - 0.036], [x, 0.807, z], [x, 0.809, z + 0.036]], 0.0085, { sides: 7, steps: 8 }), P.brass, grip);
  [0.07, 0.078, 0.073, 0.058].forEach((long, i) => {
    const fz = z - 0.0295 + i * 0.0195, at = (t) => [x + 0.002 + 0.024 * t * t, 0.806 - long * 0.95 * t, fz];
    for (const [from, to, r] of [[0.06, 0.46, 0.0092], [0.54, 0.98, 0.008]]) b.add(tube([at(from), at((from + to) / 2), at(to)], (t) => { const q = r * Math.sqrt(Math.max(0.05, 1 - (2 * t - 1) ** 6)); return [q, q]; }, { sides: 6, steps: 4 }), P.glaze, grip);
    b.add(map(dome(0.0072, 0.0072, 7, 2), (v) => v.set(...[v.x, v.y, v.z].map((c, k) => c + at(0.5)[k]))), P.brass, grip);
  });
  b.add(tube([[x + 0.003, 0.874, z - 0.024], [x + 0.008, 0.85, z - 0.046], [x + 0.014, 0.824, z - 0.058], [x + 0.021, 0.8, z - 0.06]], (t) => { const q = 0.0108 * Math.sqrt(Math.max(0.05, 1 - Math.max(0, (t - 0.5) / 0.52) ** 3)); return [q, q]; }, { sides: 7, steps: 7 }), P.glaze, 'handL');
}

// A mask of porcelain: calm, painted, and with nothing behind it but wheels.
const FACE = new Loft([
  [1.548, 0.03, 0.05, 0.05, 0, -0.03, 2],
  [1.556, 0.05, 0.078, 0.07, 0, -0.016, 2],
  [1.58, 0.075, 0.098, 0.088, 0, -0.008, 2.05],
  [1.62, 0.093, 0.109, 0.104, 0, -0.004, 2.05],
  [1.67, 0.102, 0.112, 0.116, 0, -0.002, 2.05],
  [1.72, 0.102, 0.108, 0.12, 0, 0, 2.05],
  [1.76, 0.09, 0.094, 0.107, 0, 0.001],
  [1.79, 0.066, 0.069, 0.079, 0, 0.003],
  [1.808, 0.034, 0.036, 0.041, 0, 0.004],
  [1.813, 0.003, 0.003, 0.003, 0, 0.005],
]);
function head(b) {
  const skin = 'head', arc = [1.62, PI * 2 - 1.62];
  b.add(FACE.mesh(28, 18), P.glaze, skin);
  // Behind the ears the head is a dome of cobalt, with a gilded seam where the mask is set on.
  b.add(strip(round(FACE), arc, [1.6, 1.8125], [0.0055], 22, 11), P.enamel, skin);
  b.add(strip(round(FACE), arc, [1.565, 1.6], [0.0055], 26, 2), P.brass, skin);
  const seam = [[1.62, 1.562], [1.62, 1.62], [1.62, 1.69], [1.62, 1.75], [1.62, 1.79], [1.62, 1.809]].map(([a, k]) => FACE.point(a, k, 0.006, V()).toArray()), other = seam.map(([x, y, z]) => [-x, y, z]).reverse();
  b.add(tube([...seam, ...other], 0.0062, { sides: 6, steps: 44 }), P.gilt, skin);
  // Painted hair in waves, parted in the middle, with a gilded strand along some of them.
  const hair = (a) => 1.775 - 0.078 * (Math.abs(a) / 1.62) ** 1.35, wave = (a, t) => t * 15 + Math.abs(a) * 3.4;
  const comb = (a, t, lift, out) => FACE.point(a, hair(a) + (1.8118 - hair(a)) * t, 0.0052 + 0.0032 * Math.sin(wave(a, t)) * Math.min(1, Math.abs(a) * 5) + lift, out);
  b.add(strip(comb, [-1.62, 1.62], [0, 1], [0], 34, 12), P.enamel, skin);
  b.both(() => {
    b.add(bead(comb, Array.from({ length: 9 }, (_, i) => [-0.02 - (i / 8) * 1.58, 0]), (t) => [0.0042 + 0.002 * t, 0.0042 + 0.002 * t], { sides: 5, steps: 18 }), P.enamel, skin);
    // Along the crest of a wave, from the parting to the ear.
    for (const crest of [8.2, 14.3]) { const line = []; for (let a = 0.08; a < 1.6; a += 0.12) { const t = (crest - 3.4 * a) / 15; if (t > 0.03 && t < 0.97) line.push([-a, t]); } b.add(bead(comb, line, 0.0019, { lift: 0.0012, sides: 4, steps: 12 }), P.gilt, skin); }
    b.add(curl(onto(FACE, -1.33, 1.683), 0, 0, 0.018, { hand: -1, from: 1.6, turns: 1.5, radius: 0.007, lift: 0.0045, steps: 13 }), P.enamel, skin);
  });
  const nose = [[0, 1.69, -0.108], [0, 1.67, -0.1165], [0, 1.65, -0.1275], [0, 1.64, -0.1275], [0, 1.634, -0.113]];
  b.add(tube(nose, (t) => { const q = 0.0055 + 0.0062 * Math.sin(PI * Math.min(1, t * 0.86)) ** 2; return [q, q * 0.9]; }, { sides: 9, steps: 12, up: V(1, 0, 0) }), P.glaze, skin);
  const place = onto(FACE, 0, 1.606);
  // Lips, in two strokes of the brush, and rouge.
  b.add(panel(place, blob([[0.021, 0.001], [0.0095, 0.0065], [0, 0.0045], [-0.0095, 0.0065], [-0.021, 0.001], [-0.009, -0.0005], [0.009, -0.0005]], 3), { height: 0.0045, bevel: 0.0018, inner: 1, step: 1 }), P.lips, skin);
  b.add(panel(place, blob([[0.0165, -0.0015], [0, -0.0025], [-0.0165, -0.0015], [-0.0085, -0.0085], [0, -0.0105], [0.0085, -0.0085]], 3), { height: 0.005, bevel: 0.002, inner: 1, step: 1 }), P.lips, skin);
  b.both((side) => {
    const eye = onto(FACE, -0.40, 1.674), lid = blob([[0.026, -0.004], [0.012, 0.0085], [-0.008, 0.0095], [-0.026, 0.001], [-0.014, -0.0085], [0.008, -0.0105]], 4);
    b.add(panel(eye, lid, { height: 0.0016, bevel: 0.0006, inner: 1, step: 1 }), P.void, skin);
    b.add(panel(shifted(eye, 0.001, -0.0004), ellipse(0.0088, 0.0088, 16), { height: 0.0032, bevel: 0.0012, inner: 1, step: 1, dome: 0.001 }), P.iris, skin);
    b.add(panel(shifted(eye, 0.001, -0.0004), ellipse(0.0036, 0.0036, 10), { height: 0.0046, bevel: 0.0006, inner: 1, step: 1 }), P.void, skin);
    b.add(bead(eye, lid, 0.0021, { closed: true, lift: 0.002, sides: 4, steps: 22 }), P.ink, skin);
    // Lashes that somebody took his time over, and one thin brow.
    for (const [x, y, dx, dy] of [[-0.027, 0.002, -0.012, 0.004], [-0.022, 0.0065, -0.011, 0.009], [-0.014, 0.0095, -0.0075, 0.012]]) b.add(bead(eye, [[x, y], [x + dx * 0.55, y + dy * 0.35], [x + dx, y + dy]], (t) => [0.0016 * (1 - 0.7 * t), 0.0016 * (1 - 0.7 * t)], { lift: 0.0025, sides: 4, steps: 5 }), P.ink, skin);
    b.add(bead(eye, [[0.022, 0.0235], [0.004, 0.0305], [-0.016, 0.0285], [-0.031, 0.0205]], (t) => { const q = 0.0032 * Math.sin(PI * (0.12 + 0.76 * t)); return [q, q]; }, { lift: 0.0008, sides: 5, steps: 12 }), P.ink, skin);
    const cheek = onto(FACE, -0.66, 1.627);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + 0.3; b.add(panel(shifted(cheek, Math.cos(a) * 0.0088, Math.sin(a) * 0.0088, a), ellipse(0.0062, 0.0044, 9), { height: 0.0013, bevel: 0.0005, inner: 1, step: 1 }), P.enamel, skin); }
    b.add(panel(cheek, ellipse(0.0034, 0.0034, 8), { height: 0.0022, bevel: 0.0006, inner: 1, step: 1 }), P.gilt, skin);
    // Ears of brass: a wheel and a screw.
    gear(b, [-0.108, 1.672, 0.006], [-1, 0, 0], 0.03, 13, P.brass, skin, { spokes: 0, thick: 0.01, deep: 0.005 });
    b.add(stand(lathe([[0.0195, 0], [0.0195, 0.008], [0.015, 0.0105], [0, 0.0115]], 14), [-0.111, 1.672, 0.006], [-1, 0, 0]), hooked(side), skin);
  });
  // A crack that was mended with gold.
  b.add(bead(place, [[0.058, 0.156], [0.05, 0.132], [0.057, 0.114], [0.045, 0.094], [0.05, 0.079]], (t) => [0.0021 * (1 - 0.6 * t), 0.0021 * (1 - 0.6 * t)], { lift: 0.0004, sides: 4, steps: 14 }), P.gilt, skin);
  b.add(bead(place, [[0.057, 0.114], [0.068, 0.103], [0.071, 0.089]], (t) => [0.0017 * (1 - 0.7 * t), 0.0017 * (1 - 0.7 * t)], { lift: 0.0004, sides: 4, steps: 7 }), P.gilt, skin);
}

// The back: an opening that shows the train of wheels, and the key.
const KEY = [0, 1.262, 0.158], REAR = [0, 0, 1];
function back(b) {
  b.add(stand(lathe([[0.088, -0.03], [0.088, 0.004], [0.081, 0.013], [0.069, 0.013], [0.064, 0.004], [0.064, -0.024]], 32), [0, KEY[1], 0.134], REAR), P.gilt, 'chest');
  b.add(stand(lathe([[0.065, -0.02], [0.0003, -0.02]], 20), [0, KEY[1], 0.134], REAR), P.void, 'chest');
  gear(b, [0.031, KEY[1] + 0.024, 0.124], REAR, 0.03, 14, P.copper, 'chest', { spokes: 4, thick: 0.005 });
  gear(b, [-0.034, KEY[1] + 0.018, 0.121], REAR, 0.027, 12, P.brass, 'chest', { spokes: 3, thick: 0.005 });
  gear(b, [0.004, KEY[1] - 0.037, 0.122], REAR, 0.026, 12, P.brass, 'chest', { spokes: 4, thick: 0.005, turn: 0.3 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; b.add(face(brick([i % 3 ? 0.0028 : 0.0045, 0.008, 0.004], { bevel: 0.0008 }), [Math.cos(a) * 0.075, KEY[1] + Math.sin(a) * 0.075, 0.1475], REAR, [Math.cos(a), Math.sin(a), 0]), i % 3 ? P.void : P.ruby, 'chest'); }
  // The key: a shaft with a collar, and two leaves as big as hands.
  b.apart(4, () => {
    const shaft = (rows, paint, seg = 16) => b.add(stand(lathe(rows, seg), [0, KEY[1], 0.118], REAR), paint, 'rotor0');
    shaft([[0.0135, 0], [0.0135, 0.036], [0.021, 0.04], [0.021, 0.05], [0.0135, 0.054], [0.0135, 0.11], [0.02, 0.114], [0.022, 0.12], [0.022, 0.132], [0.018, 0.138], [0, 0.14]], P.gilt);
    const z = 0.243, wing = blob([[0.012, 0.02], [0.05, 0.06], [0.112, 0.08], [0.166, 0.055], [0.184, 0], [0.166, -0.055], [0.112, -0.08], [0.05, -0.06], [0.012, -0.02]], 3), hole = blob([[0.066, 0], [0.084, 0.038], [0.121, 0.042], [0.146, 0], [0.121, -0.042], [0.084, -0.038]], 3);
    for (const s of [0, PI]) {
      const place = (part) => face(map(part, (v) => v.applyAxisAngle(V(0, 0, 1), s)), [0, KEY[1], z], REAR);
      b.add(place(prism(wing, 0.021, { bevel: 0.0068, holes: [hole] })), P.brass, 'rotor0');
      for (const w of [-1, 1]) b.add(place(map(tube(hole.map(([x, y]) => [x, y, w * 0.0095]), 0.005, { sides: 5, steps: 22, closed: true }), () => {})), P.gilt, 'rotor0');
      b.add(face(map(dome(0.0125, 0.009, 12, 3), (v) => v.set(v.x + 0.036, -v.z, v.y + 0.0095).applyAxisAngle(V(0, 0, 1), s)), [0, KEY[1], z], REAR), P.ruby, 'rotor0');
    }
  });
  // Seams of the coat, with lace.
  b.both(() => b.add(bead(round(CHEST), [[-2.62, 1.45], [-2.45, 1.39], [-2.3, 1.3], [-2.42, 1.21], [-2.62, 1.145]], 0.0042, { lift: 0.0015, sides: 5, steps: 20 }), P.gilt, 'chest'));
}

export default {
  base,
  skins: {
    clockwork: { wash: 0.92, fx: [0x2148b0, 0xe8b54a] },
    'clockwork-ruby': { shell: [0x8e1426], suit: [0xdccfb4], trim: [0x7a4a26], boots: [0x2a1216], metal: [0xe0b050, 0.9], visor: [0x2f9a68], core: [0xffb03a], wash: 0.92, fx: [0x9c1c2c, 0xf0c05a] },
    'clockwork-onyx': { shell: [0xb0637a], suit: [0x1c1d24, 0.8], trim: [0x6e4038], boots: [0x34202c], metal: [0xe0a088, 0.9], visor: [0xffd0a0], core: [0xff7a9c], wash: 0.92, fx: [0xc98a5a, 0xf0b878] },
  },
  fit: { size: 0.98, shift: [0, 0.004, 0] },
  rig: { rotor0: ['chest', 0, KEY[1], 0.2], rotor1: ['chest', ...WHEEL1], rotor2: ['chest', ...WHEEL2] },
  // The scarf slides off the key.
  bumps: [['chest', 0, 0.012, 0.15, 0.19]],
  moves: { rotors: [{ axis: 'z', idle: 0.7, fast: 5.5 }, { axis: 'z', idle: 0.9, fast: 6 }, { axis: 'z', idle: -1.2, fast: -8 }] },

  build(b) {
    chest(b);
    waist(b);
    hips(b);
    scarfWrap(b, { wide: 0.006, y: 0.004 });
    tails(b);
    b.both((side) => { leg(b); foot(b); arm(b, side); });
    head(b);
    back(b);
  },

  // A dial behind the head like a halo, at five to twelve.
  crest(b) {
    const at = [0, 1.735, 0.142], way = [0, 0.22, 1], set = (part) => face(part, at, way), flat = (part) => set(map(part, (v) => v.set(v.x, -v.z, v.y)));
    b.add(flat(lathe([[0.128, -0.006], [0.172, -0.006], [0.178, -0.002], [0.178, 0.004], [0.171, 0.0085], [0.163, 0.0085], [0.159, 0.004], [0.139, 0.004], [0.135, 0.0085], [0.129, 0.0085], [0.125, 0.004], [0.125, -0.003], [0.128, -0.006]], 28)), P.gilt, 'head');
    for (const s of [1, -1]) b.add(flat(lathe(s > 0 ? [[0.159, 0.0046], [0.139, 0.0046]] : [[0.139, -0.0066], [0.159, -0.0066]], 28)), P.glaze, 'head');
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2, big = i % 3 === 0; for (const z of [0.0055, -0.0075]) b.add(set(map(brick([big ? 0.0062 : 0.0036, big ? 0.017 : 0.012, 0.0025], { bevel: 0.0006 }), (v) => v.set(v.x, v.y + 0.149, v.z + z).applyAxisAngle(V(0, 0, 1), a))), P.ink, 'head'); }
    b.both((side) => { for (const a of [0.55, 1.1, PI - 1.05]) b.add(set(map(cone(0.0105, 0.04), (v) => v.set(v.x, v.y + 0.177, v.z).applyAxisAngle(V(0, 0, 1), a))), a > 1 && a < 1.2 ? P.gilt : hooked(side), 'head'); });
    b.add(set(map(cone(0.013, 0.058), (v) => v.set(v.x, v.y + 0.177, v.z))), P.gilt, 'head');
    // Hands, on both faces of it.
    const hand = (long, wide, turn, z) => b.add(set(map(prism([[wide * 0.4, 0], [wide, long * 0.62], [0, long], [-wide, long * 0.62], [-wide * 0.4, 0]], 0.003, { bevel: 0.0008 }), (v) => v.set(v.x, v.y, v.z + z).applyAxisAngle(V(0, 0, 1), turn))), P.gilt, 'head');
    hand(0.128, 0.008, 0.5, 0.004);
    hand(0.09, 0.011, 0.04, 0.008);
    b.add(flat(lathe([[0.017, -0.004], [0.017, 0.012], [0.011, 0.0155], [0, 0.0165]], 14)), P.brass, 'head');
    b.add(gem(V(0, 0, 0.016).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.2165)).add(V(...at)).toArray(), way, 0.0085, { sides: 6 }), P.ruby, 'head');
    // The arm that holds it.
    b.add(tube([[0, 1.72, 0.108], [0, 1.732, 0.126], [0, 1.735, 0.142]], 0.0095, { sides: 7, steps: 5 }), P.brass, 'head');
  },
};
const cone = (r, high) => lathe([[r * 0.7, -0.003], [r, 0.001], [r * 0.78, high * 0.25], [0.0004, high]], 8);
