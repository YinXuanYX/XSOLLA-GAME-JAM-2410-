import * as THREE from 'three';
import { Loft, grid, tube, lathe, plate, onLoft, strap, block, place, map, flip } from './shapes.js';
import { BONE_INDEX, SHOULDER, ELBOW_Y, WRIST_Y, HIP, KNEE_Y, ANKLE_Y, TAIL_ANGLES, TAIL_YS } from './skeleton.js';
import { CLOTH, PAINT as M, PART, SIDE, accent, colour } from './paint.js';
import { CROWNS } from './crests.js';
import { simplify } from '../world/batches.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;

class Builder {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.col = [];
    this.surf = [];
    this.part = [];
    this.skinI = [];
    this.skinW = [];
    this.idx = [];
    this.groups = [];
    this.mirror = false;
    this.group = 0;
  }

  /** skin is a bone name or fn(v) returning [name, weight, name, weight...]. Left names are swapped when mirrored. */
  add(part, [of, color, rough, metal, glow = 0], skin) {
    if (this.mirror) flip(map(part, (v) => v.setX(-v.x)));
    const { pos, idx } = part;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const base = this.pos.length / 3;
    const v = new THREE.Vector3();
    const flat = color instanceof THREE.Color ? color : typeof color === 'number' ? new THREE.Color(color) : null;
    for (let i = 0; i < pos.length; i += 3) {
      v.set(pos[i], pos[i + 1], pos[i + 2]);
      if (this.mirror) v.x = -v.x;
      const c = flat || color(v);
      this.col.push(c.r, c.g, c.b);
      this.surf.push(rough, metal, glow, 1);
      this.part.push(typeof of === 'function' ? of(v) : of);
      this.pushSkin(typeof skin === 'string' ? [skin, 1] : skin(v));
      this.groups.push(this.group);
    }
    for (const p of pos) this.pos.push(p);
    for (const n of g.attributes.normal.array) this.nrm.push(n);
    // Doubled rows leave zero-area triangles behind.
    for (let i = 0; i < idx.length; i += 3) {
      if (!degenerate(pos, idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3)) this.idx.push(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
    }
  }

  pushSkin(list) {
    const pairs = [];
    let sum = 0;
    for (let i = 0; i < list.length; i += 2) {
      if (list[i + 1] <= 1e-4) continue;
      const name = this.mirror ? list[i].replace(/L$/, 'R') : list[i];
      pairs.push([BONE_INDEX[name], list[i + 1]]);
      sum += list[i + 1];
    }
    for (let i = 0; i < 4; i++) {
      this.skinI.push(pairs[i] ? pairs[i][0] : 0);
      this.skinW.push(pairs[i] ? pairs[i][1] / sum : 0);
    }
  }

  both(fn) {
    for (const side of ['L', 'R']) {
      this.mirror = side === 'R';
      fn(side);
    }
    this.mirror = false;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.surf, 4));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinI, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinW, 4));
    g.setIndex(this.idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.6);
    return g;
  }
}

function degenerate(p, a, b, c) {
  const same = (i, j) => Math.abs(p[i] - p[j]) + Math.abs(p[i + 1] - p[j + 1]) + Math.abs(p[i + 2] - p[j + 2]) < 1e-6;
  return same(a, b) || same(b, c) || same(c, a);
}

// A voxel copy of the rest pose. It is high enough for the tallest crest.
const CELL = 0.01, SIZE = [88, 212, 84], LOW = [-0.44, -0.04, -0.4];
const REACH = 0.19;   // how far from a vertex its shading can notice something
const slot = (x, y, z) => {
  const i = ((x - LOW[0]) / CELL) | 0;
  const j = ((y - LOW[1]) / CELL) | 0;
  const k = ((z - LOW[2]) / CELL) | 0;
  return i < 0 || j < 0 || k < 0 || i >= SIZE[0] || j >= SIZE[1] || k >= SIZE[2] ? 0 : 1 + i + SIZE[0] * (j + SIZE[1] * k);
};

function fill(solid, geometry, groups) {
  const pos = geometry.attributes.position.array;
  const index = geometry.index.array;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const bit = 1 << groups[index[t]];
    const span = Math.max(Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]), Math.hypot(pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]));
    const n = Math.max(1, Math.ceil(span / (CELL * 0.8)));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const [u, v] = [i / n, j / n];
        const w = 1 - u - v;
        solid[slot(pos[a] * w + pos[b] * u + pos[c] * v, pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v)] |= bit;
      }
    }
  }
  solid[0] = 0;
  return solid;
}

/**
 * Short-range ambient occlusion per vertex, marched through the voxels. `near` limits it to the vertices in a box.
 * Each arm is baked on its own, since the arms leave the body as soon as it moves.
 */
function bakeOcclusion(geometry, groups, solid, near = null) {
  const surf = geometry.attributes.aSurf;
  const pos = geometry.attributes.position.array;
  const nrm = geometry.attributes.normal;
  const rays = [];
  const count = 16;
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt((i + 0.5) / count) * 0.9;
    rays.push([Math.cos(i * 2.399963) * r, Math.sin(i * 2.399963) * r, Math.sqrt(1 - r * r)]);
  }
  const n = new THREE.Vector3();
  const t = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i < surf.count; i++) {
    if (near && !near.containsPoint(n.fromArray(pos, i * 3))) continue;
    const bit = 1 << groups[i];
    n.fromBufferAttribute(nrm, i);
    t.set(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize();
    b.crossVectors(n, t);
    let open = 0;
    for (const [x, y, z] of rays) {
      d.copy(n).multiplyScalar(z).addScaledVector(t, x).addScaledVector(b, y);
      let reach = 1;
      for (let s = 0.006; s < 0.15; s += 0.011) {
        const o = i * 3;
        if (!(solid[slot(pos[o] + n.x * 0.016 + d.x * s, pos[o + 1] + n.y * 0.016 + d.y * s, pos[o + 2] + n.z * 0.016 + d.z * s)] & bit)) continue;
        reach = smooth(s, -0.02, 0.15);
        break;
      }
      open += reach;
    }
    surf.setW(i, 0.1 + 0.9 * Math.min(1, open / count / 0.92));
  }
}

const TORSO = new Loft([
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

const SLEEVE = new Loft([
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

const LEG = new Loft([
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

const SHAFT = new Loft([
  [0.05, 0.036, 0.045, 0.052, HIP[0], 0.006, 2.2],
  [0.1, 0.039, 0.046, 0.05, HIP[0], 0.004, 2.1],
  [0.16, 0.044, 0.045, 0.053, HIP[0], 0.005],
  [0.25, 0.056, 0.054, 0.066, HIP[0], 0.008],
  [0.33, 0.063, 0.06, 0.074, HIP[0], 0.008],
  [0.385, 0.066, 0.063, 0.076, HIP[0], 0.008],
]);

const FOOT = new Loft([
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

const HELMET = new Loft([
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

const armSkin = (v) => {
  const w = smooth(v.y, ELBOW_Y - 0.045, ELBOW_Y + 0.045);
  return ['upperL', w, 'foreL', 1 - w];
};
const legSkin = (v) => {
  const w = smooth(v.y, KNEE_Y - 0.06, KNEE_Y + 0.06);
  return ['thighL', w, 'shinL', 1 - w];
};
const bootSkin = (v) => {
  const w = smooth(v.y, ANKLE_Y - 0.035, ANKLE_Y + 0.05);
  return ['shinL', w, 'footL', 1 - w];
};
const torsoSkin = (v) => {
  const low = smooth(v.y, 1.02, 1.15);
  const high = smooth(v.y, 1.14, 1.3);
  return ['hips', 1 - low, 'spine', low * (1 - high), 'chest', high];
};

/** Points on an ellipsoid shell, addressed around a centre direction. */
const onShell = (centre, radii, yaw, pitch, da, dp) => (s, t, lift, out) => {
  const a = yaw + s * da;
  const p = pitch + t * dp;
  out.set(-Math.cos(p) * Math.cos(a), Math.sin(p), -Math.cos(p) * Math.sin(a));
  out.set(out.x * (radii[0] + lift), out.y * (radii[1] + lift), out.z * (radii[2] + lift));
  return out.add(new THREE.Vector3(...centre));
};

/** A bead that follows the border of a plate. */
function rim(placeFn, corner, radius, lift = 0.002, steps = 24) {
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
  }, 0.78, 0], torsoSkin);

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

  // The scarf wrap: a red and a blue strand twisted round each other.
  b.both((side) => {
    const phase = side === 'L' ? 0 : PI;
    const pts = [];
    const n = 36;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2;
      // The right strand is mirrored afterwards, so its angle runs the other way.
      const twist = (side === 'L' ? a : -a) * 3 + phase;
      const r = 0.108 + 0.019 * Math.cos(twist);
      const y = 1.5 + 0.02 * Math.sin(twist) - 0.014 * Math.cos(a);
      pts.push([Math.sin(a) * r * 1.05, y, 0.016 - Math.cos(a) * r]);
    }
    b.add(tube(pts, (t) => {
      const fold = 1 + 0.12 * Math.sin(t * PI * 2 * 9);
      return [0.026 * fold, 0.03 * fold];
    }, { sides: 7, steps: 52, closed: true }), [SIDE[side], CLOTH[side], 0.82, 0], 'chest');
  });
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
  const skin = (v) => {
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
  b.both((side) => {
    const c = new THREE.Color();
    const cream = colour('cream');
    const ivory = colour('ivory');
    b.add(flip(grid(nu, nv, (u, v, out) => surface(u, v, 0, out))), [PART.shell, (v) => c.copy(cream).lerp(ivory, smooth(v.y, 0.98, 0.7)), 0.8, 0], skin);
    b.add(grid(nu, nv, (u, v, out) => surface(u, v, 0.006, out)), accent(side, 0.42, 0.85, 0), skin);
    const p = new THREE.Vector3();
    const border = [];
    for (let i = 0; i <= 8; i++) border.push(surface(0, i / 8, 0.003, p).toArray());
    for (let i = 1; i <= 14; i++) border.push(surface(i / 14, 1, 0.003, p).toArray());
    for (let i = 7; i >= 0; i--) border.push(surface(1, i / 8, 0.003, p).toArray());
    b.add(tube(border, 0.0065, { sides: 4, steps: 32 }), M.leather, skin);
    b.add(flip(grid(nu, 1, (u, v, out) => surface(u, 0.86 + v * 0.045, -0.002, out))), M.bronze, skin);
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
  b.add(cuff.mesh(16, 6), M.cream, 'shinL');
  const band = (points, h) => strap(SHAFT, points, 0.02, h, 18);
  b.add(band([[-PI, 0.3], [-PI / 2, 0.3], [0, 0.3], [PI / 2, 0.3], [PI, 0.3]], 0.007), M.leather, 'shinL');
  b.add(plate(onLoft(SHAFT, -1.45, 0.3, 0.22, 0.016), { height: 0.013, corner: 4, seg: 12 }), M.bronze, 'shinL');
  b.add(band([[-PI, 0.135], [-PI / 2, 0.125], [0, 0.112], [PI / 2, 0.125], [PI, 0.135]], 0.006), M.leather, bootSkin);
  // Shin guard and heel counter.
  const guard = onLoft(SHAFT, 0, 0.222, 0.72, 0.062);
  b.add(plate(guard, { height: 0.009, dome: 0.006, corner: 3.2, seg: 18, inner: 2 }), M.cream, 'shinL');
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
  b.add(SLEEVE.mesh(14, 18), [PART.shell, (v) => c.copy(cream).lerp(ivory, smooth(v.y, 1.3, 1.42)), 0.78, 0], armSkin);
  b.add(strap(SLEEVE, [[-PI, 1.262], [-PI / 2, 1.262], [0, 1.262], [PI / 2, 1.262], [PI, 1.262]], 0.026, 0.004, 18), accent(side, 0.72, 0.75, 0), 'upperL');
  b.add(plate(onLoft(SLEEVE, PI, 1.155, 0.85, 0.045), { height: 0.007, dome: 0.005, corner: 3 }), M.leather, armSkin);

  // Shoulder guard: two overlapping shells with a bronze lip.
  b.add(plate(onLoft(SLEEVE, -PI / 2, 1.402, 1.5, 0.05), { height: 0.008, dome: 0.002, corner: 3.4, seg: 16, inner: 3 }), M.slateLight, 'upperL');
  const upper = onShell(SHOULDER, [0.067, 0.066, 0.069], 0, 0.72, 1.45, 0.62);
  b.add(plate(upper, { height: 0.009, dome: 0.004, corner: 3, seg: 20, inner: 2 }), M.ivory, 'padL');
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
  b.add(plate(onLoft(shell, -PI / 2, 1.005, 1.5, 0.063), { height: 0.009, dome: 0.003, corner: 4.5, seg: 24, inner: 2 }), accent(side, 0.85), 'foreL');
  b.add(plate(onLoft(shell, PI / 2, 1.005, 1.1, 0.053), { height: 0.007, dome: 0.002, corner: 4, seg: 18 }), accent(side, 0.6), 'foreL');
  const bx = sx - 0.07;
  const shift = (part) => map(part, (v) => v.set(v.x + bx, v.y, v.z + sz));
  b.add(shift(lathe([[0.009, 0.912], [0.009, 0.898], [0.017, 0.898], [0.02, 0.903], [0.02, 0.916], [0.0155, 0.92], [0.0155, 0.952], [0.019, 0.957], [0.017, 1.03], [0, 1.054]], 10)), M.steel, 'foreL');
  b.add(shift(lathe([[0.0158, 0.922], [0.018, 0.926], [0.018, 0.947], [0.0158, 0.951]], 12)), accent(side, 0.9, 0.4, 0, 1.3), 'foreL');
  b.add(place(block(0.02, 0.034, 0.018, 0.45, 12, 6), [bx + 0.012, 1.015, sz]), M.boot, 'foreL');
  // Reel near the elbow.
  const reel = lathe([[0.025, -0.012], [0.025, -0.007], [0.019, -0.006], [0.019, 0.004], [0.025, 0.005], [0.025, 0.01], [0.009, 0.012], [0, 0.0155]], 9);
  b.add(place(reel, [sx - 0.069, 1.055, sz], [0, 0, PI / 2]), M.bronze, 'foreL');

  buildHand(b);
  b.group = 0;
}

function buildHand(b) {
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
  b.add(palm.mesh(14, 7, { capStart: true }), M.leatherDark, gripSkin);
  [0.074, 0.082, 0.077, 0.062].forEach((len, i) => {
    const fz = z - 0.0295 + i * 0.0195;
    b.add(tube([
      [x + 0.002, 0.812, fz], [x + 0.003, 0.8 - len * 0.3, fz], [x + 0.011, 0.8 - len * 0.68, fz], [x + 0.026, 0.8 - len * 0.95, fz],
    ], i === 3 ? taper(0.0088, 0.007) : taper(0.01, 0.008), { sides: 6, steps: 5, caps: false }), M.leatherDark, gripSkin);
  });
  b.add(tube([
    [x + 0.004, 0.878, z - 0.022], [x + 0.008, 0.85, z - 0.045], [x + 0.014, 0.822, z - 0.058], [x + 0.022, 0.797, z - 0.06],
  ], taper(0.0128, 0.0095), { sides: 6, steps: 5, caps: false }), M.leatherDark, 'handL');
  b.add(plate(onLoft(palm, -PI / 2, 0.838, 0.62, 0.022), { height: 0.006, corner: 4, seg: 12 }), M.slateLight, 'handL');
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
  b.add(HELMET.mesh(28, 20), [(v) => (above(v) < 0.5 ? PART.suit : PART.shell), (v) => c.copy(slate).lerp(ivory, above(v)), 0.36, 0], 'head');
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
  b.add(at(block(0.068, 0.02, 0.047, 0.45, 16, 6), 0, 1.386, 0.154), M.ivory, 'chest');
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

let bare = null;
const crowned = new Map();

// The body without a crest. Its shading is the slow part, so it is done once.
function body() {
  const b = new Builder();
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
  const geometry = b.build(), solid = fill(new Uint8Array(1 + SIZE[0] * SIZE[1] * SIZE[2]), geometry, b.groups);
  bakeOcclusion(geometry, b.groups, solid);
  return { geometry, solid, groups: b.groups };
}

function crown(crest) {
  bare ??= body();
  if (!CROWNS[crest]) return bare.geometry;
  const b = new Builder();
  CROWNS[crest](b, HELMET);
  const top = b.build(), from = bare.geometry, count = from.attributes.position.count, g = new THREE.BufferGeometry();
  for (const [name, { array, itemSize }] of Object.entries(from.attributes)) {
    const joined = new array.constructor(array.length + top.attributes[name].array.length);
    joined.set(array);
    joined.set(top.attributes[name].array, array.length);
    g.setAttribute(name, new THREE.BufferAttribute(joined, itemSize));
  }
  g.setIndex([...from.index.array, ...top.index.array.map((i) => i + count)]);
  g.boundingSphere = from.boundingSphere.clone();
  top.computeBoundingBox();
  bakeOcclusion(g, [...bare.groups, ...b.groups], fill(bare.solid.slice(), top, b.groups), top.boundingBox.expandByScalar(REACH));
  return g;
}

/** The whole courier as one skinned geometry, shared by every avatar with that crest. `cell` drops what is smaller, in metres. */
export function courierGeometry(crest = 'wings', cell = 0) {
  if (!crowned.has(crest)) crowned.set(crest, crown(crest));
  return cell ? simplify(crowned.get(crest), cell) : crowned.get(crest);
}
