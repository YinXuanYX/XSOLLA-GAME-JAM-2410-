import * as THREE from 'three';
import { Loft, grid, tube, lathe, plate, onLoft, strap, block, place, map, flip } from '../shapes.js';
import { SHOULDER, HIP } from '../skeleton.js';
import { PAINT as M, PART, SIDE, accent, colour } from '../paint.js';
import { FOOT, HELMET, LEG, SHAFT, SLEEVE, TORSO, armSkin, bootSkin, hand, launcher, legSkin, onShell, rim, scarfWrap, tailSkin, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;

function buildTorso(b) {
  const c = new THREE.Color();
  const cream = colour('cream');
  const ivory = colour('ivory');
  const sand = colour('sand');
  b.add(TORSO.mesh(28, 22), [PART.shell, (v) => {
    const a = Math.atan2(v.x, -v.z);
    const sidePanel = smooth(Math.abs(Math.abs(a) - 1.62), 0.3, 0.36);
    c.copy(sand).lerp(cream, Math.max(sidePanel, smooth(v.y, 1.34, 1.36)));
    return c.lerp(ivory, smooth(v.y, 1.372, 1.38));
  }, 0.78, 0, 0, 'cloth'], torsoSkin);

  // Yoke seam and front placket.
  b.add(strap(TORSO, [[-PI, 1.376], [-PI / 2, 1.372], [0, 1.366], [PI / 2, 1.372], [PI, 1.376]], 0.007, 0.003, 32), M.sand, 'chest');
  b.add(strap(TORSO, [[0.2, 1.05], [0.21, 1.2], [0.24, 1.33], [0.32, 1.45]], 0.012, 0.004, 14), M.leather, torsoSkin);
  for (const k of [1.12, 1.2, 1.28, 1.36]) {
    const at = TORSO.point(-0.1, k, 0.004, new THREE.Vector3());
    b.add(place(lathe([[0.0085, 0], [0.0085, 0.003], [0, 0.006]], 8), [at.x, at.y, at.z], [-PI / 2, 0, 0]), M.bronze, torsoSkin);
  }

  // Trousers seat.
  const seat = new Loft([
    [0.835, 0.05, 0.05, 0.06, 0, 0.0],
    [0.86, 0.11, 0.082, 0.094, 0, 0.002, 2.3],
    [0.91, 0.158, 0.096, 0.112, 0, 0.004, 2.5],
    [0.97, 0.158, 0.106, 0.116, 0, 0.002, 2.4],
    [1.02, 0.14, 0.1, 0.106, 0, 0, 2.2],
  ]);
  b.add(seat.mesh(20, 6, { capStart: true }), M.slate, 'hips');

  // Belt with buckle and pouches.
  b.add(strap(TORSO, [[-PI, 1.022], [-PI / 2, 1.022], [0, 1.014], [PI / 2, 1.022], [PI, 1.022]], 0.044, 0.013, 32), M.leather, 'hips');
  b.add(plate(onLoft(TORSO, 0, 1.014, 0.24, 0.027), { height: 0.016 }), M.bronze, 'hips');
  b.add(plate(onLoft(TORSO, 0, 1.014, 0.13, 0.013), { height: 0.019, corner: 4, seg: 12 }), M.leatherDark, 'hips');
  b.both(() => {
    b.add(plate(onLoft(TORSO, -0.8, 1.008, 0.23, 0.036), { height: 0.032, dome: 0.004 }), M.leather, 'hips');
    b.add(plate(onLoft(TORSO, -0.8, 1.027, 0.245, 0.02), { height: 0.037, sink: -0.01 }), M.leatherLight, 'hips');
    b.add(plate(onLoft(TORSO, -0.8, 1.01, 0.04, 0.008), { height: 0.042, corner: 3, seg: 8, sink: -0.03 }), M.bronze, 'hips');
  });

  // Harness: over the shoulders, under the arms, across the chest.
  b.both(() => {
    b.add(strap(TORSO, [[-0.52, 1.05], [-0.56, 1.18], [-0.62, 1.31], [-0.78, 1.4], [-1.35, 1.452], [-2.05, 1.44], [-2.42, 1.38], [-2.6, 1.3]], 0.032, 0.008, 26), M.leather, torsoSkin);
    b.add(strap(TORSO, [[-0.6, 1.29], [-1.1, 1.27], [-1.75, 1.235], [-2.35, 1.215], [-2.7, 1.21]], 0.024, 0.007, 16), M.leather, torsoSkin);
    b.add(plate(onLoft(TORSO, -0.6, 1.295, 0.13, 0.021), { height: 0.014, corner: 4, seg: 12 }), M.bronze, 'chest');
  });
  b.add(strap(TORSO, [[-0.55, 1.315], [0, 1.308], [0.55, 1.315]], 0.022, 0.008, 10), M.leather, 'chest');
  b.add(plate(onLoft(TORSO, 0, 1.308, 0.14, 0.017), { height: 0.014, corner: 4, seg: 12 }), M.bronze, 'chest');
}

function buildNeck(b) {
  // Stand-up collar, open at the throat and tallest behind.
  const collar = (inset) => grid(20, 2, (u, v, out) => {
    const a = 0.42 + u * (PI * 2 - 0.84);
    const back = 0.5 - 0.5 * Math.cos(a);
    const r = 0.079 + v * 0.015 - inset;
    out.set(Math.sin(a) * r, 1.486 + v * (0.036 + 0.028 * back), 0.012 - Math.cos(a) * r * 0.96);
  });
  const neckSkin = (v) => {
    const w = smooth(v.y, 1.5, 1.56) * 0.6;
    return ['chest', 1 - w, 'neck', w];
  };
  b.add(collar(0), M.ivory, neckSkin);
  b.add(flip(collar(0.006)), M.leather, neckSkin);
  const edge = [];
  for (let i = 0; i <= 20; i++) {
    const a = 0.42 + (i / 20) * (PI * 2 - 0.84);
    const back = 0.5 - 0.5 * Math.cos(a);
    edge.push([Math.sin(a) * 0.091, 1.522 + 0.028 * back, 0.012 - Math.cos(a) * 0.091 * 0.96]);
  }
  b.add(tube(edge, 0.005, { sides: 4, steps: 22 }), M.leather, neckSkin);
  const neck = new Loft([[1.46, 0.058, 0.057, 0.06, 0, 0.01], [1.58, 0.054, 0.054, 0.06, 0, 0.0]]);
  b.add(neck.mesh(12, 2), M.boot, 'neck');

  scarfWrap(b);
}

function buildCoat(b) {
  const nu = 14;
  const nv = 9;
  const surface = (u, v, inset, out) => {
    // u runs from the back vent to the front opening.
    const vent = 0.012 + 0.015 * v * v;
    const a = vent + u * (2.2 - vent - 0.22 * v);
    const hem = 0.6 + 0.16 * smooth(u, 0.12, 0.95) + 0.035 * (1 - smooth(u, 0, 0.16));
    const y = 1.036 + (hem - 1.036) * v;
    const flare = v * 0.1 + v * v * 0.025;
    const ripple = 0.015 * v * v * Math.sin(a * 6.2 + 0.6);
    const rx = 0.146 + 0.012 * smooth(v, 0.08, 0.35) + flare * 0.95 + ripple - inset;
    const rz = 0.113 + flare * 1.1 + ripple - inset;
    // Squarer than an ellipse, to clear the front of the thighs.
    const s = Math.sin(a);
    const c = Math.cos(a);
    const round = 1 + v * 0.16 * (2 * s * c) ** 2;
    return out.set(-s * rx * round, y, 0.002 + c * rz * round);
  };
  b.both((side) => {
    const c = new THREE.Color();
    const cream = colour('cream');
    const ivory = colour('ivory');
    b.add(flip(grid(nu, nv, (u, v, out) => surface(u, v, 0, out))), [PART.shell, (v) => c.copy(cream).lerp(ivory, smooth(v.y, 0.98, 0.7)), 0.8, 0, 0, 'cloth'], tailSkin);
    b.add(grid(nu, nv, (u, v, out) => surface(u, v, 0.006, out)), accent(side, 0.42, 0.85, 0, 0, 'cloth'), tailSkin);
    const p = new THREE.Vector3();
    const border = [];
    for (let i = 0; i <= 8; i++) border.push(surface(0, i / 8, 0.003, p).toArray());
    for (let i = 1; i <= 14; i++) border.push(surface(i / 14, 1, 0.003, p).toArray());
    for (let i = 7; i >= 0; i--) border.push(surface(1, i / 8, 0.003, p).toArray());
    b.add(tube(border, 0.0065, { sides: 4, steps: 32 }), M.leather, tailSkin);
    b.add(flip(grid(nu, 1, (u, v, out) => surface(u, 0.86 + v * 0.045, -0.002, out))), M.bronze, tailSkin);
  });
}

function buildLeg(b) {
  b.add(LEG.mesh(14, 18), M.slate, legSkin);
  b.add(strap(LEG, [[-PI / 2, 0.42], [-PI / 2, 0.6], [-PI / 2, 0.8], [-PI / 2, 0.93]], 0.022, 0.003, 14), M.slateLight, legSkin);
  const knee = onLoft(LEG, 0, 0.535, 0.82, 0.056);
  b.add(plate(knee, { height: 0.012, dome: 0.008, corner: 3, seg: 18, inner: 2 }), M.slateLight, legSkin);
  b.add(rim(knee, 3, 0.0035, 0.006, 20), M.bronze, legSkin);
  b.add(strap(LEG, [[-PI, 0.69], [-PI / 2, 0.7], [0, 0.695], [PI / 2, 0.69], [PI, 0.69]], 0.024, 0.006, 18), M.leather, 'thighL');
  b.add(plate(onLoft(LEG, -1.3, 0.7, 0.3, 0.022), { height: 0.013, corner: 4, seg: 12 }), M.bronze, 'thighL');
}

function buildBoot(b) {
  b.add(SHAFT.mesh(14, 7), M.boot, bootSkin);
  b.add(FOOT.mesh(12, 10), M.boot, 'footL');
  // Folded cuff.
  const cuff = new Loft([
    [0.318, 0.065, 0.062, 0.076, HIP[0], 0.008],
    [0.322, 0.072, 0.069, 0.083, HIP[0], 0.008],
    [0.352, 0.0745, 0.0715, 0.0855, HIP[0], 0.008],
    [0.388, 0.076, 0.073, 0.087, HIP[0], 0.008],
    [0.392, 0.071, 0.068, 0.082, HIP[0], 0.008],
    [0.3925, 0.056, 0.053, 0.066, HIP[0], 0.008],
  ]);
  b.add(cuff.mesh(16, 6), M.wool, 'shinL');
  const band = (points, h) => strap(SHAFT, points, 0.02, h, 18);
  b.add(band([[-PI, 0.3], [-PI / 2, 0.3], [0, 0.3], [PI / 2, 0.3], [PI, 0.3]], 0.007), M.leather, 'shinL');
  b.add(plate(onLoft(SHAFT, -1.45, 0.3, 0.22, 0.016), { height: 0.013, corner: 4, seg: 12 }), M.bronze, 'shinL');
  b.add(band([[-PI, 0.135], [-PI / 2, 0.125], [0, 0.112], [PI / 2, 0.125], [PI, 0.135]], 0.006), M.leather, bootSkin);
  // Shin guard and heel counter.
  const guard = onLoft(SHAFT, 0, 0.222, 0.72, 0.062);
  b.add(plate(guard, { height: 0.009, dome: 0.006, corner: 3.2, seg: 18, inner: 2 }), M.enamel, 'shinL');
  b.add(rim(guard, 3.2, 0.003, 0.004, 20), M.bronze, 'shinL');
  b.add(plate(onLoft(SHAFT, PI, 0.078, 0.75, 0.03), { height: 0.008, dome: 0.004, corner: 3, seg: 14 }), M.bronze, 'footL');
  // Sole with a raised heel. It faces the camera in every dive, so it gets tread and a heel plate.
  const sole = (u, v, out) => {
    const t = 0.5 - 0.5 * Math.cos(v * PI);
    const toe = Math.sqrt(1 - Math.max(0, 1 - t / 0.3) ** 2.3);
    const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.86) / 0.14) ** 2));
    const w = (0.048 - 0.013 * smooth(t, 0.35, 0.62) + 0.002 * smooth(t, 0.7, 0.85)) * toe * end;
    const heel = smooth(t, 0.64, 0.7);
    const bottom = -0.002 - 0.004 * heel + 0.012 * smooth(t, 0.42, 0.5) * (1 - heel);
    const s = Math.cos(u * PI * 2);
    const c = Math.sin(u * PI * 2);
    const sx = Math.sign(s) * Math.abs(s) ** 0.3;
    const sy = Math.sign(c) * Math.abs(c) ** 0.3;
    out.set(HIP[0] - 0.002 + sx * w, (0.024 + bottom) / 2 - (sy * (0.024 - bottom)) / 2, -0.187 + t * 0.285);
  };
  b.add(grid(8, 14, sole, true), M.leatherDark, 'footL');
  const under = (z, y, da, dz) => (s, t, lift, out) => out.set(HIP[0] - 0.002 + s * da, y - lift, z - t * dz);
  b.add(plate(under(-0.12, 0.0, 0.036, 0.05), { height: 0.005, corner: 2.8, seg: 14 }), M.boot, 'footL');
  b.add(plate(under(0.05, -0.005, 0.028, 0.034), { height: 0.005, corner: 3.6, seg: 14 }), M.bronze, 'footL');
}

function buildArm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  const c = new THREE.Color();
  const cream = colour('cream');
  const ivory = colour('ivory');
  b.add(SLEEVE.mesh(14, 18), [PART.shell, (v) => c.copy(cream).lerp(ivory, smooth(v.y, 1.3, 1.42)), 0.78, 0, 0, 'cloth'], armSkin);
  b.add(strap(SLEEVE, [[-PI, 1.262], [-PI / 2, 1.262], [0, 1.262], [PI / 2, 1.262], [PI, 1.262]], 0.026, 0.004, 18), accent(side, 0.72, 0.75, 0, 0, 'cloth'), 'upperL');
  b.add(plate(onLoft(SLEEVE, PI, 1.155, 0.85, 0.045), { height: 0.007, dome: 0.005, corner: 3 }), M.leather, armSkin);

  // Shoulder guard: two overlapping shells with a bronze lip.
  b.add(plate(onLoft(SLEEVE, -PI / 2, 1.402, 1.5, 0.05), { height: 0.008, dome: 0.002, corner: 3.4, seg: 16, inner: 3 }), M.slateLight, 'upperL');
  const upper = onShell(SHOULDER, [0.067, 0.066, 0.069], 0, 0.72, 1.45, 0.62);
  b.add(plate(upper, { height: 0.009, dome: 0.004, corner: 3, seg: 20, inner: 2 }), M.enamel, 'padL');
  b.add(rim(upper, 3, 0.004, 0.006, 26), M.bronze, 'padL');
  const badge = onShell(SHOULDER, [0.077, 0.076, 0.079], 0, 0.66, 0.3, 0.26);
  b.add(plate(badge, { height: 0.006, corner: 2, seg: 14 }), accent(side, 0.9, 0.35, 0.2, 0.2), 'padL');

  // Gauntlet: slate cuff, painted shell, launcher barrel on the back of the wrist.
  const [sx, , sz] = SHOULDER;
  const shell = new Loft([
    [0.905, 0.036, 0.036, 0.036, sx, sz],
    [0.94, 0.043, 0.044, 0.044, sx, sz],
    [1.03, 0.052, 0.052, 0.053, sx, sz],
    [1.09, 0.057, 0.056, 0.058, sx, sz],
    [1.1, 0.055, 0.054, 0.056, sx, sz],
    [1.104, 0.04, 0.039, 0.041, sx, sz],
  ]);
  b.add(shell.mesh(16, 6), M.slateLight, 'foreL');
  const band = (k, w) => strap(shell, [[-PI, k], [-PI / 2, k], [0, k], [PI / 2, k], [PI, k]], w, 0.006, 18);
  b.add(band(1.082, 0.013), M.bronze, 'foreL');
  b.add(band(0.926, 0.014), M.bronze, 'foreL');
  b.add(plate(onLoft(shell, -PI / 2, 1.005, 1.5, 0.063), { height: 0.009, dome: 0.003, corner: 4.5, seg: 24, inner: 2 }), accent(side, 0.85, 0.38, 0.15, 0, 'lacquer'), 'foreL');
  b.add(plate(onLoft(shell, PI / 2, 1.005, 1.1, 0.053), { height: 0.007, dome: 0.002, corner: 4, seg: 18 }), accent(side, 0.6, 0.38, 0.15, 0, 'lacquer'), 'foreL');
  launcher(b, side);

  hand(b);
  b.group = 0;
}

function buildHead(b) {
  const c = new THREE.Color();
  const ivory = colour('ivory');
  const slate = colour('slateLight');
  // Dark jaw and nape under a light shell.
  const above = (v) => {
    const a = Math.abs(Math.atan2(v.x, -v.z));
    const line = 1.598 + 0.02 * smooth(a, 1.1, 1.7) - 0.014 * smooth(a, 2.2, PI);
    return smooth(v.y, line - 0.002, line + 0.002);
  };
  b.add(HELMET.mesh(28, 20), [(v) => (above(v) < 0.5 ? PART.suit : PART.shell), (v) => c.copy(slate).lerp(ivory, above(v)), 0.36, 0, 0, { of: 'lacquer', twist: 0.2 }], 'head');
  // A trim covers the colour break.
  b.both(() => {
    b.add(strap(HELMET, [[0, 1.598], [-1.1, 1.598], [-1.7, 1.618], [-2.2, 1.618], [-PI, 1.604]], 0.008, 0.004, 14), M.bronze, 'head');
  });
  const visor = onLoft(HELMET, 0, 1.662, 1.3, 0.06);
  b.add(plate(visor, { height: 0.007, dome: 0.011, corner: 3.2, seg: 30, inner: 4 }), M.visor, 'head');
  b.add(rim(visor, 3.2, 0.007, 0.0065, 30), M.bronze, 'head');
  // Goggle strap and buckle.
  b.both(() => {
    b.add(strap(HELMET, [[-1.3, 1.66], [-1.9, 1.658], [-2.5, 1.65], [-PI, 1.647]], 0.03, 0.006, 12), M.leather, 'head');
  });
  b.add(plate(onLoft(HELMET, PI, 1.647, 0.18, 0.022), { height: 0.013, corner: 4 }), M.bronze, 'head');
  // Ridge along the midline.
  const ridge = [];
  const p = new THREE.Vector3();
  for (const k of [1.742, 1.757, 1.776, 1.795, 1.808]) ridge.push(HELMET.point(0, k, 0.002, p).toArray());
  for (const k of [1.804, 1.786, 1.76, 1.73, 1.7, 1.676]) ridge.push(HELMET.point(PI, k, 0.002, p).toArray());
  b.add(tube(ridge, (t) => [0.011 * Math.sin(PI * Math.min(1, t * 1.05 + 0.02)) ** 0.5 + 0.002, 0.009], { sides: 6, steps: 20, up: new THREE.Vector3(1, 0, 0) }), M.bronze, 'head');
  b.add(plate(onLoft(HELMET, 0, 1.576, 0.42, 0.013), { height: 0.008, corner: 4 }), M.boot, 'head');

  b.both((side) => {
    const at = [-0.105, 1.658, 0.018];
    const cup = lathe([[0.044, -0.012], [0.044, 0.006], [0.039, 0.011], [0.034, 0.011], [0.033, 0.007], [0.022, 0.007], [0.021, 0.013], [0, 0.0165]], 12);
    b.add(place(cup, at, [0, 0, PI / 2]), M.bronze, 'head');
    b.add(place(lathe([[0.034, 0.006], [0.0335, 0.0095], [0.0215, 0.0095], [0.021, 0.006]], 14), at, [0, 0, PI / 2]), accent(side, 1, 0.4, 0.1, 0.5), 'head');
  });
}

function buildPack(b) {
  const at = (part, x, y, z, r) => place(part, [x, y, z], r);
  b.add(at(block(0.08, 0.1, 0.044, 0.42, 20, 10), 0, 1.29, 0.156), M.slateLight, 'chest');
  b.add(at(block(0.068, 0.02, 0.047, 0.45, 16, 6), 0, 1.386, 0.154), M.wool, 'chest');
  b.add(at(block(0.068, 0.02, 0.048, 0.45, 16, 6), 0, 1.197, 0.154), M.leather, 'chest');
  // Glowing core in a bronze housing, facing back.
  const back = [PI / 2, 0, 0];
  b.add(at(lathe([[0.056, -0.012], [0.056, 0.007], [0.052, 0.012], [0.041, 0.012], [0.038, 0.004]], 22), 0, 1.296, 0.197, back), M.bronze, 'chest');
  b.add(at(lathe([[0.0385, 0.0035], [0.028, 0.0095], [0, 0.0125]], 18), 0, 1.296, 0.197, back), M.core, 'chest');
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + PI / 6;
    b.add(at(block(0.012, 0.0035, 0.005, 0.5, 8, 4), Math.cos(a) * 0.031, 1.296 + Math.sin(a) * 0.031, 0.2065, [0, 0, a]), M.boot, 'chest');
  }
  b.both((side) => {
    // Cable drum.
    const drum = (part) => at(part, -0.11, 1.28, 0.148);
    b.add(drum(lathe([[0.02, -0.078], [0.036, -0.078], [0.038, -0.074], [0.038, -0.064], [0.028, -0.062]], 14)), M.bronze, 'chest');
    b.add(drum(lathe([[0.036, 0.062], [0.038, 0.066], [0.038, 0.074], [0.034, 0.079], [0.014, 0.081], [0.012, 0.09], [0, 0.091]], 14)), M.bronze, 'chest');
    for (let i = 0; i < 4; i++) {
      const y = -0.0465 + i * 0.031;
      b.add(drum(lathe([[0.029, y - 0.0155], [0.0338, y - 0.006], [0.0338, y + 0.006], [0.029, y + 0.0155]], 10)), accent(side, 0.8, 0.5, 0.05, 0.12), 'chest');
    }
    // Feed line, tucked under the shoulder guard.
    b.add(tube([[-0.11, 1.36, 0.148], [-0.118, 1.412, 0.142], [-0.132, 1.448, 0.11], [-0.148, 1.462, 0.06]], 0.0085, { sides: 6, steps: 9 }), M.rubber, 'chest');
  });
}

// The first of them all: a rider's coat over a flight suit, with a cable drum for each hook on the back.
export default {
  base: { shell: 0xf4ecdc, suit: 0x4b5b6e, trim: 0x6d4026, boots: 0x27303a, metal: 0xc68a4a, visor: 0x9a4a08, core: 0xffb45a },
  skins: {
    courier: { wash: 0.62 },
    midnight: {
      shell: [0x31489a, 0.8, 0.1], suit: [0x222c56], trim: [0x8d9ab4, 0.9, 0.2], boots: [0x10152b], metal: [0xdfe8f5, 0.75],
      visor: [0x12b9dc, 1, 0, 1.6], core: [0x7feaff, 1, 0, 1], wash: 0.3,
    },
    cinder: {
      shell: [0x554f4c, 0.9], suit: [0x74371f], trim: [0xb0562a, 0.75, 0.3], boots: [0x221c1a], metal: [0xf07c3e, 0.85],
      visor: [0xff4206, 1, 0, 2.4], core: [0xff5a18, 1, 0, 1.2], wash: 0.3,
    },
    frost: {
      shell: [0xf7fcff, 0.8], suit: [0x86b4d2], trim: [0x4f86ad, 0.8], boots: [0x5c86a6], metal: [0xe4f3fc, 0.7],
      visor: [0x6fd0f5, 1, 0, 0.8], core: [0xc4f1ff, 1, 0, 1], wash: 0.55,
    },
    ranger: {
      shell: [0x878c50], suit: [0x64502f], trim: [0x8a5326], boots: [0x33261a], metal: [0xe3b04a, 0.9],
      visor: [0xc99a12, 1, 0, 0.9], core: [0xd6ec6a, 1, 0, 0.9], wash: 0.4,
    },
    blossom: {
      shell: [0xffb0cb, 0.9], suit: [0x9a3f6e], trim: [0xd0708f], boots: [0x5e2745], metal: [0xf0ab93, 0.85],
      visor: [0xd63a86, 1, 0, 1.4], core: [0xffa6cf, 1, 0, 0.9], wash: 0.5,
    },
    gilded: {
      shell: [0xffa81f, 0.5, 0.8, 1, 0.1], suit: [0x26211b], trim: [0x26201a, 0.8], boots: [0x12100e, 0.7], metal: [0xffd98c, 0.55],
      visor: [0x2a1a05, 1, 0, 0.5], core: [0xffe2a0, 1, 0, 1], accents: [null, 0.8, 0.1], wash: 0.12,
    },
    phantom: {
      shell: [0x1b2027, 0.75, 0.1], suit: [0x0c0f14], trim: [0x12161c, 0.8], boots: [0x080a0d], metal: [0xa9e4ff, 1.2, -0.7, 1, 1.1],
      visor: [0x58c8f0, 1, 0, 2], core: [0xc9f5ff, 1, 0, 1.3], accents: [null, 1, 0, 1.6, 0.3], wash: 0.15,
    },
    sugar: {
      shell: [0xfff3f8, 0.62], suit: [0xff9ccb, 0.9], trim: [0x6fdcc4, 0.8], boots: [0x3fae9c, 0.8], metal: [0xfff0c9, 0.6, -0.5],
      visor: [0x36d6c0, 1, 0, 1.5], core: [0xfff0a8, 1, 0, 1], wash: 0.5, magic: 'sprinkles',
    },
    cyberneon: {
      shell: [0x1a1826, 0.4, 0.35], suit: [0x0d0c16, 0.7], trim: [0xff2fc8, 0.7, -0.1, 1, 0.9], boots: [0x0a0a12, 0.5], metal: [0xd8ff3d, 1, -0.75, 1, 1],
      visor: [0xff3fd0, 1, 0, 2.6], core: [0xe6ff8a, 1, 0, 1.2], accents: [null, 0.8, 0, 1.6, 0.4], wash: 0.16, magic: 'pulse',
    },
    abyssal: {
      shell: [0x0f4450, 0.55, 0.25], suit: [0x08232f, 0.8], trim: [0x15706a, 0.7, 0.1], boots: [0x04161d, 0.7], metal: [0x5dffd2, 1.1, -0.7, 1, 0.75],
      visor: [0x22ffc4, 1, 0, 2], core: [0xb6ffe6, 1, 0, 1.2], accents: [null, 1, 0, 1.4, 0.2], wash: 0.2, magic: 'lanterns',
    },
    obsidian: {
      shell: [0x15121b, 0.2, 0.35], suit: [0x1b1118, 0.7], trim: [0x7a1022, 0.6, 0.1], boots: [0x09070b, 0.5], metal: [0xffbf3f, 0.6],
      visor: [0xff1c36, 1, 0, 2.6], core: [0xff6a52, 1, 0, 1.2], accents: [null, 0.7, 0.1, 1.2, 0.1], wash: 0.12, magic: 'cracks',
    },
    solaris: {
      shell: [0xfff0cf, 0.5, 0.25, 1, 0.12], suit: [0xb23a0c, 0.8], trim: [0xffa21f, 0.5, 0.5, 1, 0.15], boots: [0x5b1c08, 0.7], metal: [0xffd75a, 0.7, -0.2, 1, 0.5],
      visor: [0xff7a08, 1, 0, 3], core: [0xfff1b8, 1, 0, 1.6], accents: [null, 0.8, 0, 1.3, 0.15], wash: 0.22, magic: 'corona',
    },
    prismatic: {
      shell: [0xe9e2ff, 0.4, 0.45], suit: [0x3a3752, 0.7, 0.15], trim: [0x9fe9e0, 0.5, 0.4], boots: [0x232136, 0.6], metal: [0xffc4ea, 0.6],
      visor: [0xf2ecff, 1, 0, 1.1], core: [0xffffff, 1, 0, 1.2], accents: [null, 0.8, 0.1, 1.3, 0.1], wash: 0.25, magic: 'film',
    },
  },

  build(b) {
    buildTorso(b);
    buildNeck(b);
    buildCoat(b);
    b.both((side) => {
      buildLeg(b);
      buildBoot(b);
      buildArm(b, side);
    });
    buildHead(b);
    buildPack(b);
  },
};
