import * as THREE from 'three';
import { Loft, tube, lathe, plate, onLoft, block, place, map } from '../shapes.js';
import { SHOULDER, ELBOW_Y, WRIST_Y, HIP, KNEE_Y, ANKLE_Y, TAIL_ANGLES, TAIL_YS } from '../skeleton.js';
import { CLOTH, PAINT as M, SIDE, accent } from '../paint.js';

// What every outfit is built on: the shapes of a body, which bones move it, and the things that make a courier, which are
// the scarf round the neck and a launcher on each wrist.

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;

export const TORSO = new Loft([
  [0.985, 0.148, 0.108, 0.118, 0, 0.002, 2.2],
  [1.03, 0.142, 0.104, 0.108, 0, 0.0, 2.2],
  [1.09, 0.132, 0.099, 0.098, 0, 0.0, 2.2],
  [1.16, 0.139, 0.106, 0.102, 0, 0.0, 2.25],
  [1.24, 0.156, 0.119, 0.115, 0, 0.0, 2.3],
  [1.32, 0.171, 0.124, 0.124, 0, 0.0, 2.4],
  [1.38, 0.175, 0.115, 0.124, 0, 0.003, 2.4],
  [1.425, 0.163, 0.096, 0.112, 0, 0.007, 2.3],
  [1.46, 0.132, 0.077, 0.092, 0, 0.012, 2.1],
  [1.49, 0.095, 0.064, 0.075, 0, 0.016, 2],
  [1.52, 0.072, 0.058, 0.064, 0, 0.016, 2],
], {
  // Cloth gathers above the belt and pulls across the ribs.
  relief: (a, k) => {
    const waist = smooth(k, 1.03, 1.06) * (1 - smooth(k, 1.1, 1.2));
    return waist * (0.004 * Math.sin(k * 120 + Math.sin(a * 3) * 1.7) + 0.0025 * Math.sin(a * 6 + k * 30))
      + 0.002 * Math.sin(a * 5 + k * 60) * smooth(k, 1.15, 1.25) * (1 - smooth(k, 1.33, 1.42));
  },
});

export const SLEEVE = new Loft([
  [0.9, 0.03, 0.03, 0.03, SHOULDER[0], SHOULDER[2]],
  [0.95, 0.036, 0.037, 0.037, SHOULDER[0], SHOULDER[2]],
  [1.03, 0.044, 0.044, 0.045, SHOULDER[0], SHOULDER[2]],
  [1.1, 0.0475, 0.047, 0.049, SHOULDER[0], SHOULDER[2]],
  [1.15, 0.046, 0.045, 0.05, SHOULDER[0], SHOULDER[2]],
  [1.2, 0.049, 0.049, 0.05, SHOULDER[0], SHOULDER[2]],
  [1.3, 0.055, 0.057, 0.058, SHOULDER[0], SHOULDER[2]],
  [1.39, 0.061, 0.064, 0.065, SHOULDER[0], SHOULDER[2]],
  [1.445, 0.06, 0.063, 0.064, SHOULDER[0], SHOULDER[2]],
  [1.485, 0.04, 0.042, 0.043, SHOULDER[0], SHOULDER[2]],
  [1.5, 0.006, 0.006, 0.006, SHOULDER[0], SHOULDER[2]],
], {
  relief: (a, k) => {
    const elbow = Math.exp(-(((k - 1.155) / 0.06) ** 2));
    return elbow * 0.0035 * Math.sin(k * 120 + Math.cos(a) * 1.6)
      + 0.0024 * Math.sin(k * 80 + a * 2) * smooth(k, 1.2, 1.26) * (1 - smooth(k, 1.36, 1.42));
  },
});

export const LEG = new Loft([
  [0.27, 0.05, 0.05, 0.058, HIP[0], 0.008],
  [0.36, 0.056, 0.053, 0.068, HIP[0], 0.008],
  [0.43, 0.056, 0.053, 0.063, HIP[0], 0.004],
  [0.5, 0.053, 0.055, 0.053, HIP[0], 0],
  [0.55, 0.056, 0.061, 0.054, HIP[0], 0],
  [0.64, 0.066, 0.071, 0.067, HIP[0], 0],
  [0.76, 0.077, 0.081, 0.081, HIP[0], 0.002],
  [0.86, 0.084, 0.087, 0.094, HIP[0], 0.004],
  [0.93, 0.081, 0.085, 0.097, HIP[0], 0.004],
  [0.99, 0.058, 0.064, 0.07, HIP[0], 0.002],
  [1.015, 0.006, 0.006, 0.006, HIP[0], 0],
], {
  relief: (a, k) => {
    const knee = Math.exp(-(((k - 0.51) / 0.07) ** 2));
    const cuff = Math.exp(-(((k - 0.4) / 0.035) ** 2));
    return knee * 0.0035 * Math.sin(k * 115 - Math.cos(a) * 1.8) + cuff * (0.007 + 0.003 * Math.sin(a * 5 + k * 60));
  },
});

export const SHAFT = new Loft([
  [0.05, 0.036, 0.045, 0.052, HIP[0], 0.006, 2.2],
  [0.1, 0.039, 0.046, 0.05, HIP[0], 0.004, 2.1],
  [0.16, 0.044, 0.045, 0.053, HIP[0], 0.005],
  [0.25, 0.056, 0.054, 0.066, HIP[0], 0.008],
  [0.33, 0.063, 0.06, 0.074, HIP[0], 0.008],
  [0.385, 0.066, 0.063, 0.076, HIP[0], 0.008],
]);

export const FOOT = new Loft([
  [-0.182, 0.006, 0.005, 0.005, HIP[0], 0.03, 2.2],
  [-0.172, 0.027, 0.02, 0.018, HIP[0], 0.03, 2.3],
  [-0.14, 0.043, 0.032, 0.022, HIP[0] - 0.002, 0.031, 2.4],
  [-0.09, 0.047, 0.044, 0.024, HIP[0] - 0.003, 0.033, 2.4],
  [-0.03, 0.042, 0.066, 0.026, HIP[0], 0.036, 2.3],
  [0.03, 0.038, 0.074, 0.028, HIP[0], 0.038, 2.2],
  [0.065, 0.036, 0.062, 0.028, HIP[0], 0.038, 2.2],
  [0.088, 0.024, 0.04, 0.022, HIP[0], 0.038, 2.1],
  [0.094, 0.004, 0.006, 0.006, HIP[0], 0.038, 2],
], { axis: 'z' });

export const HELMET = new Loft([
  [1.54, 0.064, 0.064, 0.086, 0, 0.002],
  [1.546, 0.076, 0.082, 0.101, 0, 0.001],
  [1.57, 0.087, 0.103, 0.111, 0, -0.001, 2.05],
  [1.61, 0.099, 0.117, 0.122, 0, -0.003, 2.12],
  [1.66, 0.107, 0.121, 0.135, 0, -0.003, 2.12],
  [1.705, 0.107, 0.118, 0.138, 0, -0.002, 2.06],
  [1.75, 0.096, 0.105, 0.126, 0, 0.0],
  [1.785, 0.071, 0.079, 0.095, 0, 0.002],
  [1.806, 0.037, 0.042, 0.05, 0, 0.004],
  [1.812, 0.003, 0.003, 0.003, 0, 0.005],
]);

export const armSkin = (v) => {
  const w = smooth(v.y, ELBOW_Y - 0.045, ELBOW_Y + 0.045);
  return ['upperL', w, 'foreL', 1 - w];
};
export const legSkin = (v) => {
  const w = smooth(v.y, KNEE_Y - 0.06, KNEE_Y + 0.06);
  return ['thighL', w, 'shinL', 1 - w];
};
export const bootSkin = (v) => {
  const w = smooth(v.y, ANKLE_Y - 0.035, ANKLE_Y + 0.05);
  return ['shinL', w, 'footL', 1 - w];
};
export const torsoSkin = (v) => {
  const low = smooth(v.y, 1.02, 1.15);
  const high = smooth(v.y, 1.14, 1.3);
  return ['hips', 1 - low, 'spine', low * (1 - high), 'chest', high];
};

// The tails of a coat hang on two chains of three bones on each side, see TAIL_ANGLES and TAIL_YS.
export const tailSkin = (v) => {
  const drop = TAIL_YS[0] - v.y;
  if (drop < 0.004) return ['hips', 1];
  const across = smooth(Math.atan2(-v.x, v.z), TAIL_ANGLES[0], TAIL_ANGLES[1]);
  const low = smooth(drop, 0.06, 0.18);
  const tip = smooth(drop, 0.19, 0.31);
  const rows = [1 - low, low - tip, tip];
  const list = [];
  // Four influences: the two rows in reach on each chain.
  for (const r of rows[0] > rows[2] ? [0, 1] : [1, 2]) {
    list.push(`tail0${r}L`, rows[r] * (1 - across), `tail1${r}L`, rows[r] * across);
  }
  return list;
};
/** Points on an ellipsoid shell, addressed around a centre direction. */
export const onShell = (centre, radii, yaw, pitch, da, dp) => (s, t, lift, out) => {
  const a = yaw + s * da;
  const p = pitch + t * dp;
  out.set(-Math.cos(p) * Math.cos(a), Math.sin(p), -Math.cos(p) * Math.sin(a));
  out.set(out.x * (radii[0] + lift), out.y * (radii[1] + lift), out.z * (radii[2] + lift));
  return out.add(new THREE.Vector3(...centre));
};

/** A bead that follows the border of a plate. */
export function rim(placeFn, corner, radius, lift = 0.002, steps = 24) {
  const p = new THREE.Vector3();
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * PI * 2;
    const s = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / corner);
    const t = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / corner);
    placeFn(s, t, lift, p);
    pts.push([p.x, p.y, p.z]);
  }
  return tube(pts, radius, { sides: 4, steps, closed: true });
}

/** The scarf wrap: a red and a blue strand twisted round each other. wide: how much further out it lies than on a bare neck. */
export function scarfWrap(b, { wide = 0, y = 0, fat = 1 } = {}) {
  b.both((side) => {
    const phase = side === 'L' ? 0 : PI;
    const pts = [];
    const n = 36;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2;
      // The right strand is mirrored afterwards, so its angle runs the other way.
      const twist = (side === 'L' ? a : -a) * 3 + phase;
      const r = 0.108 + wide + 0.019 * fat * Math.cos(twist);
      pts.push([Math.sin(a) * r * 1.05, 1.5 + y + 0.02 * fat * Math.sin(twist) - 0.014 * Math.cos(a), 0.016 - Math.cos(a) * r]);
    }
    b.add(tube(pts, (t) => {
      const fold = 1 + 0.12 * Math.sin(t * PI * 2 * 9);
      return [0.026 * fat * fold, 0.03 * fat * fold];
    }, { sides: 7, steps: 52, closed: true }), [SIDE[side], CLOTH[side], 0.82, 0, 0, { of: 'cloth', twist: 0.6 }], 'chest');
  });
}

/** The launcher on the back of the wrist, where the rope comes out, and its reel near the elbow. */
export function launcher(b, side) {
  const [sx, , sz] = SHOULDER;
  const bx = sx - 0.07;
  const shift = (part) => map(part, (v) => v.set(v.x + bx, v.y, v.z + sz));
  b.add(shift(lathe([[0.009, 0.912], [0.009, 0.898], [0.017, 0.898], [0.02, 0.903], [0.02, 0.916], [0.0155, 0.92], [0.0155, 0.952], [0.019, 0.957], [0.017, 1.03], [0, 1.054]], 10)), M.steel, 'foreL');
  b.add(shift(lathe([[0.0158, 0.922], [0.018, 0.926], [0.018, 0.947], [0.0158, 0.951]], 12)), accent(side, 0.9, 0.4, 0, 1.3), 'foreL');
  b.add(place(block(0.02, 0.034, 0.018, 0.45, 12, 6), [bx + 0.012, 1.015, sz]), M.boot, 'foreL');
  // Reel near the elbow.
  const reel = lathe([[0.025, -0.012], [0.025, -0.007], [0.019, -0.006], [0.019, 0.004], [0.025, 0.005], [0.025, 0.01], [0.009, 0.012], [0, 0.0155]], 9);
  b.add(place(reel, [sx - 0.069, 1.055, sz], [0, 0, PI / 2]), M.bronze, 'foreL');
}

/** A gloved hand that can close. */
export function hand(b, { glove = M.leatherDark, back = M.slateLight } = {}) {
  const [x, , z] = SHOULDER;
  const palm = new Loft([
    [0.797, 0.011, 0.034, 0.032, x + 0.002, z, 2.6],
    [0.803, 0.0145, 0.039, 0.037, x + 0.002, z, 2.6],
    [0.83, 0.0165, 0.041, 0.038, x + 0.001, z, 2.5],
    [0.865, 0.018, 0.036, 0.034, x, z, 2.3],
    [0.895, 0.021, 0.028, 0.028, x, z, 2.1],
    [0.915, 0.03, 0.032, 0.032, x, z, 2],
    [0.922, 0.031, 0.033, 0.033, x, z, 2],
  ]);
  const gripSkin = (v) => {
    const w = smooth(v.y, WRIST_Y - 0.105, WRIST_Y - 0.075);
    return ['handL', w, 'gripL', 1 - w];
  };
  const taper = (r0, r1) => (t) => {
    const r = (r0 + (r1 - r0) * t) * Math.sqrt(1 - Math.max(0, (t - 0.55) / 0.46) ** 2);
    return [r, r];
  };
  b.add(palm.mesh(14, 7, { capStart: true }), glove, gripSkin);
  [0.074, 0.082, 0.077, 0.062].forEach((len, i) => {
    const fz = z - 0.0295 + i * 0.0195;
    b.add(tube([
      [x + 0.002, 0.812, fz], [x + 0.003, 0.8 - len * 0.3, fz], [x + 0.011, 0.8 - len * 0.68, fz], [x + 0.026, 0.8 - len * 0.95, fz],
    ], i === 3 ? taper(0.0088, 0.007) : taper(0.01, 0.008), { sides: 6, steps: 5, caps: false }), glove, gripSkin);
  });
  b.add(tube([
    [x + 0.004, 0.878, z - 0.022], [x + 0.008, 0.85, z - 0.045], [x + 0.014, 0.822, z - 0.058], [x + 0.022, 0.797, z - 0.06],
  ], taper(0.0128, 0.0095), { sides: 6, steps: 5, caps: false }), glove, 'handL');
  b.add(plate(onLoft(palm, -PI / 2, 0.838, 0.62, 0.022), { height: 0.006, corner: 4, seg: 12 }), back, 'handL');
}
