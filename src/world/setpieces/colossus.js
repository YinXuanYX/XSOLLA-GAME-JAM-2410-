import * as THREE from 'three';
import { TAU, bump, clamp, curve, fbm3, lerp, noise3, rng, smoothstep } from './util.js';
import { ellipse, ellipsoid, limb, polygonize, rock, smax, smin, table } from './sculpt.js';

const HEM = 8.2;
const SKIRT_TOP = 64;
const BODY_CELL = 0.75;
const COURSE = BODY_CELL * 8;

// Robe silhouette by height.
const rx = table(curve([[6, 13.4], [9, 12.9], [16, 10.9], [26, 9.2], [36, 8.3], [42, 8.0], [47, 6.7], [51, 7.0], [56, 8.2], [60, 7.8], [62.5, 5.0], [64, 3.0]]), 0, 66);
const rz = table(curve([[6, 10.2], [9, 9.8], [16, 8.4], [26, 7.2], [36, 6.2], [42, 5.8], [47, 4.9], [51, 5.1], [56, 5.3], [60, 4.3], [62.5, 3.3], [64, 2.6]]), 0, 66);
const cx = table(curve([[6, 0.6], [26, 1.2], [42, 1.5], [48, 0.8], [56, 0], [64, 0]]), 0, 66);
const cz = table(curve([[6, 0], [26, 0.4], [42, 0.8], [48, 0.2], [56, -0.4], [64, 0.2]]), 0, 66);
const foldDepth = table(curve([[8, 2.0], [20, 1.6], [34, 0.95], [44, 0.42], [48, 0.3], [58, 0.45], [64, 0.2]]), 0, 66);

// Cloth ridge: a round crown with a sharp valley beside it. 0 in the valley, 1 on the crown.
const pleat = (phase) => {
  const s = 1 - Math.abs(Math.sin(phase));
  return 1 - s * s;
};

const ELBOW = [-17.2, 54.6, 7.2], WRIST = [-22.4, 65.4, 11.8], SHOULDER = [-7.6, 58.6, 0.2];
const ARM_DIR = (() => {
  const x = WRIST[0] - SHOULDER[0], z = WRIST[2] - SHOULDER[2], l = Math.hypot(x, z);
  return [x / l, z / l];
})();

// Fractures. Everything carved by these reads as raw broken stone.
const cuts = [
  rock(15.2, 45.6, 1.4, 5.6, 11, 9),
  rock(13.6, 16.5, 5.4, 6.6, 23, 11),
  rock(11.2, 25.0, 1.0, 4.2, 5, 9),
  rock(-12.6, 12.5, -7.0, 5.6, 71, 10),
  rock(-4.0, 37.5, -9.2, 3.9, 37, 9),
  rock(5.6, 62.0, -6.6, 3.4, 19, 9),
];
const headCuts = [rock(4.7, 75.8, 3.2, 4.0, 47, 10), rock(-5.4, 63.2, -5.6, 2.6, 8, 9)];

function fractures(list, x, y, z) {
  let d = 1e9;
  for (const cut of list) {
    const c = cut(x, y, z);
    if (c < d) d = c;
  }
  return d;
}

// The deep crack that runs from the right shoulder down across the chest. Its outer side has sunk back.
const zigzag = (t) => Math.abs(((t % 1) + 1) % 1 - 0.5) * 4 - 1;
const crackPath = (x, y, z) => x + 5.0 - (59 - y) * 0.6 + 1.5 * zigzag(y * 0.085 + 0.2) + 0.7 * zigzag(y * 0.23) + 0.5 * noise3(y * 0.5, z * 0.3, 4.4);
function crack(x, y, z) {
  const open = (0.3 + 0.75 * Math.max(noise3(y * 0.35, 1.7, 3.3) + 0.25, 0)) * smoothstep(33, 40, y) * smoothstep(63, 57, y);
  return Math.max((Math.abs(crackPath(x, y, z)) - open) * 0.8, 1.4 - z * 0.4);
}

function robe(px, y, pz, fine) {
  // Two courses have slipped sideways on their joints.
  let x = px, z = pz;
  if (y > 31.5 + 0.22 * px + 0.1 * pz) {
    x += 0.75;
    z -= 0.35;
  }
  const h = y < 6 ? 6 : y > SKIRT_TOP ? SKIRT_TOP : y;
  const X = x - cx(h), Z = z - cz(h), a = rx(h), c = rz(h);
  const th = Math.atan2(X / a, Z / c);
  let d = ellipse(X, Z, a, c) * 0.95;

  // Free leg pushing through the cloth, and the weight leg beside it.
  const thigh = Math.min(limb(x, y, z, -2.6, 42, 1.8, -3.9, 26.5, 7.2, 4.6, 3.5), limb(x, y, z, -3.9, 26.5, 7.2, -5.2, 7, 3.4, 3.5, 2.8));
  d = smin(d, thigh, 3.4);
  const onLeg = Math.exp(-(Math.max(thigh, 0) ** 2) / 1.6) * smoothstep(0, 3, z);
  // Chest and belly under the tunic.
  d = smin(d, Math.min(ellipsoid(x - 3.5, y - 55.2, z - 3.0, 3.7, 3.2, 2.7), ellipsoid(x + 3.7, y - 55.4, z - 3.0, 3.7, 3.2, 2.7)), 2.2);
  d = smin(d, ellipsoid(x - 0.9, y - 44.2, z - 3.6, 4.6, 4.4, 2.9), 3.2);
  d = smin(d, Math.min(ellipsoid(x - 7.9, y - 58.8, z, 3.9, 3.5, 3.6), ellipsoid(x + 7.9, y - 58.9, z, 3.9, 3.5, 3.6)), 2.6);

  let out = 0;
  if (fine) {
    const skirt = smoothstep(47.5, 44, y);
    const drift = 1.1 * Math.sin(3 * th + 0.8) + 0.5 * Math.sin(7 * th + y * 0.05) + 0.55 * noise3(th * 2.2, y * 0.06, 3.1);
    const deep = pleat(7.5 * th + drift + 0.012 * (y - 30) * Math.sin(th));
    const thin = pleat(17 * th + drift * 1.8 + 0.6 * Math.sin(y * 0.11 + th * 3));
    // The tunic gathers out of the collar.
    const neck = Math.atan2(X, 64 - y), rc = Math.sqrt(X * X + (y - 62.8) * (y - 62.8));
    const bodice = Z > 0 ? pleat(8.5 * neck + 0.5 * noise3(X * 0.4, y * 0.2, 1)) : pleat(12 * th);
    const robeFold = foldDepth(y) * ((deep - 0.62) * lerp(1, 1.15, skirt) * skirt + (thin - 0.6) * 0.36 * skirt + (bodice - 0.6) * 1.35 * (1 - skirt)) * (1 - 0.9 * onLeg);

    // Belt: a bunched roll of cloth at the waist.
    const belt = bump(y, 46.6 + 0.25 * Math.sin(th * 2), 0.95) * (0.65 + 0.16 * pleat(16 * th));

    // Mantle wrapped from the left shoulder to the right hip, with a rolled upper edge.
    const upper = 51.3 + 1.02 * X + 0.6 * Math.sin(X * 0.5) - (Z < 0 ? 2.4 : 0);
    const lower = 21.5 + 0.42 * X + 1.6 * Math.sin(th * 2.3 + 0.4) + 0.7 * deep;
    const inside = smoothstep(upper + 0.35, upper - 0.35, y) * smoothstep(lower - 0.3, lower + 0.3, y);
    const swag = y - 0.62 * X - 0.034 * (X + 3) ** 2;
    const sweep = pleat(swag * 0.62 + 0.9 * noise3(X * 0.16, y * 0.12, 6.5) + 0.3 * Math.sin(X * 0.45));
    const hang = pleat(9 * th + drift * 0.8);
    const low = smoothstep(33, 25, y);
    const mantle = 0.72 + lerp((sweep - 0.55) * 0.95, (hang - 0.6) * 1.15, low) * (1 - 0.72 * onLeg) + 0.35 * smoothstep(lower + 1.3, lower + 0.2, y);
    const roll = bump(y, upper - 0.7, 1.05) * smoothstep(20, 26, y) * smoothstep(8.6, 5.4, X) * (1.0 + 0.3 * pleat(swag * 0.4 + X * 0.9));
    out = lerp(robeFold + belt, mantle, inside) + roll;
    // Broad collar: a rim, a band of beads, a plain inner band.
    if (Z > -1 && rc < 7.4) {
      const beads = bump(rc, 5.0, 0.62) * (0.62 * Math.abs(Math.sin(neck * 7)) - 0.12);
      out = lerp(out, 0.42 + 0.62 * bump(rc, 6.2, 0.45) + beads + 0.42 * bump(rc, 3.7, 0.42), smoothstep(6.95, 6.6, rc));
    }
    // Cape down the back.
    const back = smoothstep(-0.15, -0.55, Math.cos(th)) * smoothstep(34.5 + 3 * Math.cos(th * 2) + 0.8 * deep, 36.5 + 3 * Math.cos(th * 2), y);
    out = lerp(out, 1.1 + (pleat(8 * th + 0.5 * drift) - 0.55) * 1.25, back);
  } else out = 0.35;
  d -= out;

  // Hem and neck line.
  d = smax(d, HEM + (fine ? 0.35 * Math.sin(th * 15 + 1) : 0) - y, 0.5);
  d = Math.max(d, y - SKIRT_TOP);

  if (px < -1.5) d = rightArm(x, y, z, d, fine);
  if (px > 1.5) d = leftArm(x, y, z, d, fine);
  return smin(d, limb(x, y, z, 0, 59, 0, 0, 66, 0.7, 3.3, 2.8), 1.4);
}

function rightArm(x, y, z, d, fine) {
  // Raised right arm. The sleeve hangs from the forearm as a curtain.
  let arm = smin(limb(x, y, z, ...SHOULDER, ...ELBOW, 3.5, 3.1), limb(x, y, z, ...ELBOW, -21.0, 62.5, 10.6, 3.1, 2.3), 1.4);
  const s = (x - SHOULDER[0]) * ARM_DIR[0] + (z - SHOULDER[2]) * ARM_DIR[1], w = (z - SHOULDER[2]) * ARM_DIR[0] - (x - SHOULDER[0]) * ARM_DIR[1];
  const topLine = s < 11.8 ? 58.6 - 0.34 * s : 54.6 + (s - 11.8) * 1.42;
  const low = 43.5 + 0.02 * (s - 6) ** 2 + 0.0042 * Math.max(s - 5, 0) ** 3 + (fine ? 0.35 * Math.sin(s * 2.1) : 0);
  const fall = clamp((topLine - y) / 11);
  const wave = 1.0 * fall * Math.sin(s * 1.15 + 0.6 * Math.sin(y * 0.12)) + 1.6 * fall * fall * (s > 8 ? 0.5 : 0);
  const flap = Math.abs(w + 0.5 - wave) - lerp(1.7, 0.75, fall) - (fine ? 0.42 * (pleat(s * 0.92 + 0.06 * y + 0.4 * Math.sin(y * 0.2)) - 0.5) * smoothstep(0, 0.3, fall) : 0);
  const curtain = smax(smax(smax(flap, y - topLine, 1.2), low - y, 0.5), Math.max(s - 16.4 - 0.12 * (y - 58), 1.5 - s), 0.7) * 0.86;
  arm = smin(arm, curtain, 2.0);
  if (fine) arm -= 0.62 * (pleat(s * 0.5 - y * 0.34 + 0.8 * noise3(x * 0.22, y * 0.22, z * 0.22)) - 0.5) * (1 - 0.8 * fall) * smoothstep(1.5, 4, s);
  // Hollow mouth of the sleeve around the wrist.
  arm = smax(arm, -limb(x, y, z, -20.6, 61.8, 10.3, -23.4, 67.6, 12.6, 1.75, 2.3), 0.3);
  return smin(d, arm, 1.8);
}

// Snapped off above the elbow.
function leftArm(x, y, z, d, fine) {
  let stump = limb(x, y, z, 8.4, 58.6, 0.2, 13.4, 46.0, 2.6, 3.5, 3.4);
  if (fine) stump -= 0.34 * (pleat(y * 0.62 + x * 0.35 + 0.8 * noise3(x * 0.3, y * 0.25, z * 0.3)) - 0.4);
  return smin(d, stump, 1.6);
}

function body(x, y, z, fine = true) {
  let d = robe(x, y, z, fine);
  if (d > 6) return d;
  d = Math.max(d, -fractures(cuts, x, y, z));
  if (fine) {
    d = smax(d, -crack(x, y, z), 0.2);
    const sunk = crackPath(x, y, z);
    d += 0.75 * smoothstep(0, -0.2, sunk) * smoothstep(-6.5, -1.5, sunk) * smoothstep(33, 41, y) * smoothstep(62, 57, y) * smoothstep(1, 3.5, z);
    // Courses of masonry. The joints sit on lattice rows so they stay straight.
    const joint = Math.abs(((y - 6) / COURSE + 0.5) % 1 - 0.5) * COURSE;
    d += 0.28 * Math.max(1 - joint / 0.42, 0);
    d += 0.10 * noise3(x * 0.55, y * 0.55, z * 0.55) + 0.55 * Math.max(noise3(x * 0.23 + 5, y * 0.23, z * 0.23) - 0.5, 0);
  }
  return d;
}

// Head frame: turned toward the raised hand and bowed a little.
const headMatrix = new THREE.Matrix4().compose(
  new THREE.Vector3(0, 69.3, 1.1),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, -0.2, 0.035, 'YXZ')),
  new THREE.Vector3(1, 1, 1),
);
const H = headMatrix.clone().invert().elements;
const headX = (x, y, z) => H[0] * x + H[4] * y + H[8] * z + H[12];
const headY = (x, y, z) => H[1] * x + H[5] * y + H[9] * z + H[13];
const headZ = (x, y, z) => H[2] * x + H[6] * y + H[10] * z + H[14];

function face(wx, wy, wz) {
  const x = headX(wx, wy, wz), y = headY(wx, wy, wz), z = headZ(wx, wy, wz);
  const m = Math.abs(x);
  let d = ellipsoid(x, y - 0.7, z + 0.2, 3.75, 4.9, 4.2);
  d = smin(d, ellipsoid(x, y + 2.6, z - 0.75, 2.6, 3.1, 2.95), 2.0);
  d = smin(d, ellipsoid(m - 1.95, y + 1.25, z - 2.45, 1.1, 1.2, 1.0), 1.3);
  // Eye sockets, one arc of brow, then the closed lids.
  d = smax(d, -ellipsoid(m - 1.72, y - 0.35, z - 4.75, 1.4, 0.8, 1.2), 0.6);
  const browY = 1.3 + 0.42 * Math.sin(clamp(m / 3.2) * Math.PI) - 0.5 * smoothstep(2.0, 3.4, m);
  d = smin(d, Math.sqrt((y - browY) ** 2 + (z - (4.24 - 0.17 * m * m)) ** 2) - lerp(0.3, 0.17, clamp(m / 3)) + Math.max(m - 3.0, 0), 0.4);
  d = smin(d, ellipsoid(m - 1.7, y - 0.1, z - 3.05, 1.18, 0.72, 1.02), 0.2);
  // Nose: straight ridge from the brow, soft wings.
  d = smin(d, limb(x, y, z, 0, 1.5, 3.95, 0, -1.3, 5.1, 0.34, 0.46), 0.5);
  d = smin(d, ellipsoid(m - 0.5, y + 1.45, z - 4.45, 0.42, 0.36, 0.5), 0.3);
  // Lips, a quiet almost smile.
  const curl = 0.05 * m * m;
  d = smin(d, ellipsoid(x, y + 2.74 - curl * 0.8, z - 3.8 + 0.13 * m * m, 1.12, 0.32, 0.52), 0.35);
  d = smin(d, ellipsoid(x, y + 3.24 - curl * 1.1, z - 3.76 + 0.16 * m * m, 0.88, 0.36, 0.54), 0.35);
  d = smin(d, ellipsoid(x, y + 4.5, z - 3.15, 1.1, 0.8, 0.85), 0.8);
  // Engraving: lid line, lip line, ritual lines from the lids to the jaw, a disc on the brow.
  if (z > 1.5) {
    let e = 0.17 * bump(y, -0.27 + 0.16 * (m - 1.7) ** 2, 0.13) * smoothstep(1.25, 1.0, Math.abs(m - 1.72));
    e += 0.10 * bump(y, -2.98 + curl, 0.14) * smoothstep(1.2, 0.9, m);
    e += 0.24 * smoothstep(0.36, 0.1, Math.abs(m - 1.8)) * smoothstep(-0.7, -1.0, y) * smoothstep(-3.6, -3.2, y);
    const disc = Math.sqrt(x * x + (y - 2.9) * (y - 2.9));
    e += 0.24 * smoothstep(0.32, 0.1, Math.abs(disc - 0.86)) - 0.14 * smoothstep(0.55, 0.3, disc);
    d += e;
  }
  // The mask is a shell set into the hood.
  d = Math.max(d, 0.6 - z);
  return Math.max(d, -fractures(headCuts, wx, wy, wz));
}

function hood(wx, wy, wz, fine = true) {
  const x = headX(wx, wy, wz), y = headY(wx, wy, wz), z = headZ(wx, wy, wz);
  const th = Math.atan2(x, y + 1);
  const ripple = fine ? 0.38 * (pleat(4.5 * th + z * 0.34 + 0.6 * noise3(x * 0.3, y * 0.3, z * 0.3)) - 0.5) * smoothstep(3.4, 1.5, z) : 0;
  let d = ellipsoid(x, y - 0.75, z + 1.3, 5.75, 6.5, 6.1) - ripple;
  // Veil: falls from the hood and lies over whatever the robe does at the shoulders.
  const va = Math.atan2(wx / 7, (wz + 0.7) / 5.5);
  const fold = fine ? (pleat(7.5 * va + 0.7 * Math.sin(va * 3) + 0.06 * wy) - 0.5) * (0.4 + 0.75 * smoothstep(66, 58, wy)) : 0;
  let veil = 1e9;
  if (wy < 70) {
    const drop = smoothstep(68, 59.5, wy);
    veil = ellipse(wx, wz + 0.6, 5.5 + 2.4 * drop, 5.7 + 0.2 * drop) * 0.9;
    if (wy < 64) veil = smin(veil, robe(wx, wy, wz, false) - 0.75, 1.6);
    veil = smax(veil - fold, 57 + 1.1 * Math.cos(va * 2) + 0.5 * fold - wy, 0.5);
    veil = smax(smax(veil, wy - 68.5, 0.5), Math.abs(wx) - 9.3, 0.6);
    // Open front, so the throat and the collar show.
    veil = smax(veil, -Math.max(Math.abs(wx + 0.3) - 3.5 - 0.34 * (66 - wy), 0.4 - wz), 0.8);
  }
  d = smin(d, veil, 1.4);
  // Face opening with a thick rolled rim.
  const front = 2.7 - 0.05 * y * y;
  const oval = ellipse(x, y + 0.75, 3.95, 5.3);
  d = smax(d, -Math.max(oval, -z - 0.4), 0.4);
  d = smax(d, z - front, 0.4);
  d = smin(d, Math.sqrt(oval * oval + (z - front + 0.2) ** 2) - 0.55 + Math.max(-4.6 - y, 0) * 0.8, 0.25);
  d = Math.max(d, -fractures(headCuts, wx, wy, wz));
  if (fine) d += 0.08 * noise3(wx * 0.7, wy * 0.7, wz * 0.7);
  return d;
}

// Sun disc behind the head: a ring with tapering rays. The arc over the broken shoulder is gone.
const HALO_Y = 67.0, HALO_Z = -5.0, RAYS = 24;
const rayLength = Array.from({ length: RAYS }, (_, i) => {
  const R = rng(300 + i)();
  return i !== 0 && R < 0.24 ? 10.3 + R * 6 : i % 2 ? 11.5 : 13.05;
});
function halo(x, y, z, grow = 0) {
  const Y = y - HALO_Y, r = Math.sqrt(x * x + Y * Y), a = Math.atan2(x, Y), Z = Math.abs(z - HALO_Z);
  let d = Math.max(Math.abs(r - 9.3) - 0.85, Z - 0.5);
  d = Math.min(d, Math.max(Math.abs(Math.abs(r - 9.3) - 0.66) - 0.22, Z - 0.78)) - grow;
  // Four struts tie the ring to the hood.
  const q = Math.round((a / TAU) * 6) * (TAU / 6);
  d = Math.min(d, Math.max(Math.abs(r * Math.sin(a - q)) - 0.36, Math.abs(r - 7) - 2.1, Z - 0.36) - grow);
  const i = Math.round((a / TAU) * RAYS), da = a - (i * TAU) / RAYS, L = rayLength[(i + RAYS) % RAYS];
  const along = r * Math.cos(da), across = Math.abs(r * Math.sin(da));
  const w = lerp(1.0, 0.24, clamp((along - 9.8) / ((i & 1 ? 11.5 : 13.05) - 9.8)));
  const ray = Math.max((across / w + Z / 0.62 - 1) * Math.min(w, 0.62) * 0.75, along - L, 9.6 - along) - grow;
  d = Math.min(d, ray);
  const gone = Math.max(a - 1.95 + 0.1 * noise3(y * 1.2, z, 2), 0.5 + 0.12 * noise3(x * 1.1, y * 1.1, 7) - a);
  return Math.max(d, -gone * r) + 0.04 * noise3(x * 0.9, y * 0.9, z * 0.9);
}

// Open right hand, palm to the sky. Built in its own frame: +y fingers, +z out of the palm, +x thumb side.
const handScale = 1.22;
const handMatrix = (() => {
  const f = new THREE.Vector3(-0.58, 0.62, 0.56).normalize();
  const palm = new THREE.Vector3(0.42, 0.72, -0.18);
  palm.addScaledVector(f, -palm.dot(f)).normalize();
  const side = new THREE.Vector3().crossVectors(f, palm);
  return new THREE.Matrix4().makeBasis(side.multiplyScalar(handScale), f.multiplyScalar(handScale), palm.multiplyScalar(handScale)).setPosition(WRIST[0], WRIST[1], WRIST[2]);
})();
const FINGERS = [
  // x at the knuckle, knuckle y, splay, lengths, radius, curl per joint
  [1.28, 3.75, 0.12, [1.75, 1.15, 0.85], 0.47, 0.2],
  [0.42, 4.0, 0.03, [1.95, 1.3, 0.95], 0.5, 0.28],
  [-0.46, 3.9, -0.05, [1.8, 1.2, 0.9], 0.47, 0.38],
  [-1.28, 3.5, -0.16, [1.35, 0, 0], 0.42, 0.42],
];
const handParts = FINGERS.map(([x, y, splay, lengths, r, curl]) => {
  const out = [];
  let px = x, py = y, pz = -0.05, a = 0.08;
  lengths.forEach((l, i) => {
    if (!l) return;
    a += curl * (i ? 1.35 : 0.6);
    const nx = px + Math.sin(splay) * l * Math.cos(a), ny = py + Math.cos(splay) * Math.cos(a) * l, nz = pz + Math.sin(a) * l;
    out.push([px, py, pz, nx, ny, nz, r * (1 - i * 0.12), r * (0.9 - i * 0.12)]);
    px = nx;
    py = ny;
    pz = nz;
  });
  return out;
});
function handLocal(x, y, z) {
  // Palm: a cupped slab.
  const cup = z - 0.10 * x * x + 0.35 * bump(y, 1.9, 1.3) - 0.05 * y;
  const taper = lerp(1.15, 1.72, smoothstep(0, 3.2, y));
  let d = smax(smax(Math.abs(x) - taper, Math.abs(cup) - 0.6, 0.7), Math.max(y - 3.75, -0.5 - y), 0.7) * 0.9;
  d = smin(d, ellipsoid(x - 1.25, y - 1.4, z - 0.25, 0.85, 1.35, 0.72), 0.5);
  d = smin(d, limb(x, y, z, 0, -3.8, -0.25, 0, 0.5, -0.1, 1.42, 1.12), 0.7);
  for (const finger of handParts) {
    let f = 1e9;
    for (const p of finger) f = smin(f, limb(x, y, z, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]), 0.12);
    d = smin(d, f, 0.28);
  }
  let thumb = limb(x, y, z, 1.35, 1.5, 0.1, 2.55, 2.75, 0.75, 0.62, 0.5);
  thumb = smin(thumb, limb(x, y, z, 2.55, 2.75, 0.75, 3.0, 4.05, 1.05, 0.5, 0.4), 0.12);
  return smin(d, thumb, 0.4);
}
const HI = handMatrix.clone().invert().elements;
function hand(x, y, z) {
  return handLocal(HI[0] * x + HI[4] * y + HI[8] * z + HI[12], HI[1] * x + HI[5] * y + HI[9] * z + HI[13], HI[2] * x + HI[6] * y + HI[10] * z + HI[14]) * handScale + 0.05 * noise3(x * 1.1, y * 1.1, z * 1.1);
}

// The lost forearm, lying where it fell.
const fallenMatrix = new THREE.Matrix4().compose(new THREE.Vector3(9.6, 9.3, 14.6), new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.35, 0.35, 1.08, 'YXZ')), new THREE.Vector3(1.25, 1.25, -1.25));
const FI = fallenMatrix.clone().invert().elements;
function fallen(x, y, z) {
  const X = FI[0] * x + FI[4] * y + FI[8] * z + FI[12], Y = FI[1] * x + FI[5] * y + FI[9] * z + FI[13], Z = FI[2] * x + FI[6] * y + FI[10] * z + FI[14];
  let d = handLocal(X, Y, Z);
  d = smin(d, limb(X, Y, Z, 0, -7.2, -0.3, 0, -1.5, -0.2, 1.75, 1.25), 0.5);
  d = Math.max(d, -7.4 - Y + 0.5 * X + 0.3 * Z);
  return d * 1.25;
}

// Feet that show under the hem.
function feet(x, y, z) {
  const foot = (fx, fz, turn) => {
    const c = Math.cos(turn), s = Math.sin(turn), X = (x - fx) * c - (z - fz) * s, Z = (x - fx) * s + (z - fz) * c;
    let f = smin(ellipsoid(X, y - 8.5, Z, 1.75, 1.4, 3.5), ellipsoid(X, y - 9.5, Z + 2.4, 1.45, 1.9, 2.1), 1);
    for (let i = 0; i < 5; i++) f = smin(f, ellipsoid(X + 1.3 - i * 0.65, y - 8.2, Z - 3.0 + Math.abs(i - 1) * 0.26, 0.38, 0.46, 0.8), 0.18);
    return f;
  };
  return Math.min(foot(3.2, 12.0, 0.12), foot(-6.2, 11.0, -0.26));
}

// Stepped base of loose ashlar. Each block is { m: Matrix4, s: half size, cap: rows on the top face }.
const FLOOR = 7.8;
function masonry() {
  const R = rng(5150), blocks = [];
  const push = (x, y, z, sx, sy, sz, turn = 0, tiltX = 0, tiltZ = 0) => blocks.push({
    m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, turn, tiltZ)), new THREE.Vector3(1, 1, 1)),
    s: [sx, sy, sz],
  });
  const lost = (x, z, tier) => {
    // Corners that have collapsed, worst at the front under the broken arm.
    const hit = (cx, cz, r) => Math.hypot(x - cx, z - cz) < r + tier * 1.6;
    return hit(21, 19, 5.5) || hit(-22, -21, 4.2) || hit(22, -20, 2.4) || hit(-22, 21, 1.4);
  };
  [[21.6, 0, 2.7], [19.0, 2.7, 5.3], [16.6, 5.3, FLOOR]].forEach(([half, y0, y1], tier) => {
    const depth = 5.4;
    push(0, (y0 + y1) / 2 - 0.12, 0, half - depth + 0.4, (y1 - y0) / 2, half - depth + 0.4);
    // Core fill behind the joints, kept clear of the corners.
    push(0, (y0 + y1) / 2 - 0.5, 0, half - 0.7, (y1 - y0) / 2, half - 8.5);
    push(0, (y0 + y1) / 2 - 0.55, 0, half - 8.5, (y1 - y0) / 2, half - 0.7);
    for (let side = 0; side < 4; side++) {
      const turn = (side * Math.PI) / 2, c = Math.cos(turn), s = Math.sin(turn);
      let a = -half;
      const end = half - depth;
      while (a < end - 0.1) {
        let w = 4.2 + 3.4 * R();
        if (end - a - w < 2.6) w = end - a;
        const u = a + w / 2, v = half - depth / 2 + (R() - 0.5) * 0.35;
        const x = u * c + v * s, z = -u * s + v * c;
        if (!lost(x, z, tier)) push(x, (y0 + y1) / 2 + (R() - 0.5) * 0.14, z, w / 2 + 0.01, (y1 - y0) / 2 + 0.02, depth / 2, turn + (R() - 0.5) * 0.008, (R() - 0.5) * 0.012, (R() - 0.5) * 0.012);
        a += w;
      }
    }
  });
  // Tumbled blocks below the collapsed corners.
  for (const [x, y, z, k] of [[19.5, 3.6, 17.5, 1.2], [23.2, 1.2, 20.5, 1], [16.2, 6.6, 20.6, 0.8], [24.6, 1.0, 13.6, 0.85], [15.4, 1.3, 24.4, 0.9], [20.2, 1.4, 23.6, 0.7], [13.4, 8.8, 12.6, 0.75],
    [-21.5, 3.4, -18.6, 1.1], [-24.2, 1.1, -14.2, 0.8], [-17.2, 1.2, -24.2, 0.9], [-15.2, 8.7, -13.2, 0.7], [22.4, 3.6, -18.6, 0.8], [-13.2, 8.6, 13.8, 0.55]]) {
    push(x, y, z, (1.7 + R()) * k, (1.1 + 0.5 * R()) * k, (1.5 + 0.9 * R()) * k, R() * TAU, (R() - 0.5) * 1.1, (R() - 0.5) * 1.1);
  }
  return blocks;
}

function insideMasonry(blocks, x, y, z) {
  if (y > 12) return 1e9;
  let best = 1e9;
  for (const b of blocks) {
    const e = b.m.elements, dx = x - e[12], dy = y - e[13], dz = z - e[14];
    const d = Math.max(Math.abs(dx * e[0] + dy * e[1] + dz * e[2]) - b.s[0], Math.abs(dx * e[4] + dy * e[5] + dz * e[6]) - b.s[1], Math.abs(dx * e[8] + dy * e[9] + dz * e[10]) - b.s[2]);
    if (d < best) best = d;
  }
  return best;
}

const MARBLE = [0.60, 0.555, 0.47];
const STONE = [0.335, 0.305, 0.255];

const PARTS = [
  { name: 'body', sdf: body, solid: (x, y, z) => body(x, y, z, false), box: [-27, 6, -13, 19, 66, 17], cell: BODY_CELL, tone: STONE, cuts },
  { name: 'hood', sdf: hood, solid: (x, y, z) => hood(x, y, z, false), box: [-13, 54, -11, 13, 78.5, 9], cell: 0.62, tone: STONE, cuts: headCuts },
  { name: 'face', sdf: face, solid: face, box: [-5.5, 62.5, 0, 5.5, 76, 8], cell: 0.28, tone: MARBLE, cuts: headCuts },
  { name: 'halo', sdf: halo, solid: halo, box: [-14.5, 55, -7, 14.5, 81.8, -3], cell: 0.44, tone: [0.40, 0.345, 0.25], cuts: [] },
  { name: 'hand', sdf: hand, solid: hand, box: [-34, 60, 6, -16, 80, 24], cell: 0.38, tone: STONE, cuts: [] },
  { name: 'fallen', sdf: fallen, solid: fallen, box: [-3, 5, 6, 20, 15, 22], cell: 0.56, tone: STONE, cuts: [] },
  { name: 'feet', sdf: feet, solid: feet, box: [-10, 5.5, 4, 9, 13, 18], cell: 0.48, tone: STONE, cuts: [] },
];

// Coarse distance to the whole figure, for shade and for finding buried faces.
function nearest(x, y, z, skip, blocks) {
  let d = blocks ? insideMasonry(blocks, x, y, z) : 1e9;
  for (const part of PARTS) {
    const b = part.box;
    if (part === skip || x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue;
    d = Math.min(d, part.solid(x, y, z));
  }
  return d;
}

function occlusion(part, blocks, x, y, z, nx, ny, nz) {
  let ao = 0;
  if (part.sdf) {
    ao = 0.62 * clamp(1 - part.sdf(x + nx * 0.7, y + ny * 0.7, z + nz * 0.7) / 0.7);
    ao += 0.3 * clamp(1 - Math.min(part.sdf(x + nx * 2, y + ny * 2, z + nz * 2), nearest(x + nx * 2, y + ny * 2, z + nz * 2, part, blocks)) / 2);
  }
  ao += (part.sdf ? 0.16 : 0.5) * clamp(1 - nearest(x + nx * 4.5, y + ny * 4.5, z + nz * 4.5, null, null) / 4.5);
  return clamp(1 - 0.95 * ao) * lerp(0.8, 1, clamp(ny * 0.5 + 0.7));
}

function paint(part, blocks, x, y, z, nx, ny, nz, out) {
  const ao = occlusion(part, blocks, x, y, z, nx, ny, nz);
  let [r, g, b] = part.tone;
  const broad = fbm3(x * 0.07 + 3, y * 0.07, z * 0.07, 3), mid = fbm3(x * 0.32, y * 0.32, z * 0.32 + 9, 3);
  const course = noise3(11.3, Math.floor((y - 6) / COURSE) * 3.7 + 0.5, 2.2);
  let v = 1 + 0.34 * broad + 0.3 * mid + 0.12 * course;
  // Warm iron stain against cool weathered grey.
  const warm = clamp(0.5 + broad * 1.3 + mid * 0.5);
  r *= lerp(0.92, 1.10, warm);
  b *= lerp(1.12, 0.86, warm);
  // Rain streaks run down the faces.
  const streak = smoothstep(0.08, 0.5, noise3(x * 0.62, y * 0.035, z * 0.62) + 0.35 * noise3(x * 1.7, y * 0.06, z * 1.7)) * smoothstep(0.5, 0.0, Math.abs(ny));
  v *= 1 - 0.36 * streak;
  let raw = 0;
  if (part.cuts.length) raw = smoothstep(0.35, 0.08, Math.abs(fractures(part.cuts, x, y, z)));
  r = lerp(r * v, 0.47 * (0.85 + 0.5 * mid), raw * 0.75);
  g = lerp(g * v, 0.405 * (0.85 + 0.5 * mid), raw * 0.75);
  b = lerp(b * v, 0.31 * (0.85 + 0.5 * mid), raw * 0.75);
  // Lichen, then moss on anything that holds rain.
  const lichen = smoothstep(0.16, 0.34, fbm3(x * 0.42 + 40, y * 0.42, z * 0.42, 3)) * 0.4 * (1 - raw);
  r = lerp(r, 0.44, lichen);
  g = lerp(g, 0.41, lichen);
  b = lerp(b, 0.27, lichen);
  const wet = 0.18 * smoothstep(26, 6, y) + 0.1 * smoothstep(0.75, 0.4, ao);
  const patch = fbm3(x * 0.17, y * 0.24, z * 0.17 + 60, 3);
  const moss = smoothstep(0.42, 0.86, ny * 0.66 + wet + 0.95 * patch + 0.25 * mid) * (part.name === 'face' ? 0.3 : 0.94) * smoothstep(-0.25, 0.25, ny);
  const lush = 0.85 + 0.8 * mid, dry = clamp(0.5 - patch * 1.6);
  r = lerp(r, lerp(0.085, 0.19, dry) * lush, moss);
  g = lerp(g, lerp(0.120, 0.165, dry) * lush, moss);
  b = lerp(b, lerp(0.030, 0.060, dry) * lush, moss);
  const shade = lerp(0.16, 1, ao);
  out[0] = r * shade;
  out[1] = g * lerp(shade, 1, 0.02);
  out[2] = b * lerp(shade, 1, 0.05);
}

function orient({ position: p, index }) {
  let volume = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
    volume += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  if (volume < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
}

const FACES = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]];

// Chamfered blocks. Face normals stay flat and the chamfers blend between them.
function addMasonry(blocks, out) {
  const R = rng(77), part = { name: 'base', tone: STONE, cuts: [] };
  const p = new THREE.Vector3(), n = new THREE.Vector3(), rgb = [0, 0, 0];
  for (const block of blocks) {
    const c = 0.16 + 0.12 * R(), { s, m } = block;
    const chip = Array.from({ length: 8 }, () => (R() < 0.3 ? 0.35 + 0.6 * R() : 0));
    const corner = new Int32Array(24);
    FACES.forEach(([a, b, d, sign], f) => {
      const rows = a === 1 && sign > 0 ? 3 : 1, cols = rows;
      const base = out.position.length / 3;
      for (let i = 0; i <= rows; i++) {
        for (let j = 0; j <= cols; j++) {
          const u = (i / rows) * 2 - 1, v = (j / cols) * 2 - 1;
          const q = [0, 0, 0];
          q[a] = sign * s[a];
          q[b] = u * (s[b] - c);
          q[d] = v * (s[d] - c);
          const edge = (i === 0 || i === rows) && (j === 0 || j === cols);
          if (edge) {
            const id = (q[0] > 0 ? 1 : 0) | (q[1] > 0 ? 2 : 0) | (q[2] > 0 ? 4 : 0);
            for (let k = 0; k < 3; k++) q[k] -= Math.sign(q[k]) * chip[id] * 0.6;
            corner[id * 3 + a] = base + i * (cols + 1) + j;
          }
          p.set(q[0], q[1], q[2]).applyMatrix4(m);
          n.set(0, 0, 0).setComponent(a, sign).transformDirection(m);
          p.y = Math.max(p.y, 0);
          out.position.push(p.x, p.y, p.z);
          out.normal.push(n.x, n.y, n.z);
          paint(part, null, p.x, p.y, p.z, n.x, n.y, n.z, rgb);
          const foot = lerp(0.55, 1, smoothstep(-s[1], s[1] * 0.2, q[1]));
          out.color.push(rgb[0] * foot, rgb[1] * foot, rgb[2] * foot);
        }
      }
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          const A = base + i * (cols + 1) + j, B = A + 1, C = A + cols + 1, D = C + 1;
          if (sign > 0) out.index.push(A, C, B, B, C, D);
          else out.index.push(A, B, C, B, D, C);
        }
      }
    });
    const tri = (A, B, C, axis) => {
      const P = out.position;
      const ux = P[B * 3] - P[A * 3], uy = P[B * 3 + 1] - P[A * 3 + 1], uz = P[B * 3 + 2] - P[A * 3 + 2];
      const vx = P[C * 3] - P[A * 3], vy = P[C * 3 + 1] - P[A * 3 + 1], vz = P[C * 3 + 2] - P[A * 3 + 2];
      n.set(...axis).transformDirection(m);
      const facing = (uy * vz - uz * vy) * n.x + (uz * vx - ux * vz) * n.y + (ux * vy - uy * vx) * n.z;
      if (facing >= 0) out.index.push(A, B, C);
      else out.index.push(A, C, B);
    };
    for (let id = 0; id < 8; id++) {
      const dir = [id & 1 ? 1 : -1, id & 2 ? 1 : -1, id & 4 ? 1 : -1];
      tri(corner[id * 3], corner[id * 3 + 1], corner[id * 3 + 2], dir);
      for (let axis = 0; axis < 3; axis++) {
        if (id & (1 << axis)) continue;
        const to = id | (1 << axis), e = (axis + 1) % 3, g = (axis + 2) % 3, along = dir.slice();
        along[axis] = 0;
        tri(corner[id * 3 + e], corner[to * 3 + e], corner[id * 3 + g], along);
        tri(corner[to * 3 + e], corner[to * 3 + g], corner[id * 3 + g], along);
      }
    }
  }
}

function buildStatue(blocks) {
  const out = { position: [], normal: [], color: [], index: [] };
  const rgb = [0, 0, 0];
  for (const part of PARTS) {
    const mesh = polygonize(part.sdf, part.box, part.cell);
    orient(mesh);
    const { position: p, normal: n } = mesh;
    const count = p.length / 3;
    const buried = new Uint8Array(count);
    for (let i = 0; i < count; i++) buried[i] = nearest(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], part, blocks) < -0.45 ? 1 : 0;
    const remap = new Int32Array(count).fill(-1);
    for (let i = 0; i < mesh.index.length; i += 3) {
      const a = mesh.index[i], b = mesh.index[i + 1], c = mesh.index[i + 2];
      if (buried[a] && buried[b] && buried[c]) continue;
      for (const v of [a, b, c]) {
        if (remap[v] < 0) {
          remap[v] = out.position.length / 3;
          const k = v * 3;
          out.position.push(p[k], p[k + 1], p[k + 2]);
          out.normal.push(n[k], n[k + 1], n[k + 2]);
          paint(part, blocks, p[k], p[k + 1], p[k + 2], n[k], n[k + 1], n[k + 2], rgb);
          out.color.push(rgb[0], rgb[1], rgb[2]);
        }
        out.index.push(remap[v]);
      }
    }
  }
  addMasonry(blocks, out);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(out.color, 3));
  geometry.setIndex(new THREE.Uint32BufferAttribute(out.index, 1));
  return geometry;
}

function buildCollider(blocks) {
  const solid = (x, y, z) => {
    let d = 1e9;
    if (y < 72) d = body(x, y, z, false);
    if (y > 52) d = Math.min(d, hood(x, y, z, false), face(x, y, z));
    if (y < 20) d = Math.min(d, fallen(x, y, z), feet(x, y, z));
    return d;
  };
  const position = [], index = [];
  // Thin parts get their own finer lattice and a little extra thickness, or it would miss them.
  for (const [sdf, box, cell] of [
    [solid, [-26, 3, -15, 21, 82, 25], 2.1],
    [(x, y, z) => halo(x, y, z, 0.25), [-16, 53, -9, 16, 84, -1], 1.25],
    [(x, y, z) => hand(x, y, z) - 0.2, [-34, 58, 4, -16, 84, 26], 1.2],
  ]) {
    const mesh = polygonize(sdf, box, cell, 1.6);
    orient(mesh);
    const base = position.length / 3;
    for (const v of mesh.position) position.push(v);
    for (const i of mesh.index) index.push(base + i);
  }
  const p = new THREE.Vector3();
  for (const { m, s } of blocks) {
    const base = position.length / 3;
    for (let id = 0; id < 8; id++) {
      p.set(id & 1 ? s[0] : -s[0], id & 2 ? s[1] : -s[1], id & 4 ? s[2] : -s[2]).applyMatrix4(m);
      position.push(p.x, Math.max(p.y, 0), p.z);
    }
    for (const f of [0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6]) index.push(base + f);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(new THREE.Uint32BufferAttribute(index, 1));
  return geometry;
}

export function createColossus() {
  const blocks = masonry();
  const geometry = buildStatue(blocks), collider = buildCollider(blocks);
  for (const g of [geometry, collider]) {
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  return { geometry, material: null, collider };
}
