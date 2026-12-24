import * as THREE from 'three';
import { grid, tube, lathe, block, place, map } from './shapes.js';
import { ACCENT, PAINT as M, PART, SIDE, accent, colour } from './paint.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep;
const UP = new THREE.Vector3(0, 1, 0), BACK = new THREE.Vector3(0, 0, 1), OUT = new THREE.Vector3(1, 0, 0);

/** Ivory that turns into the side's colour where at(v) passes 0.5, so every crest says left and right from behind. */
function tipped(side, at, { rough = 0.45, metal = 0.05, scale = 0.85 } = {}) {
  const ivory = colour('ivory'), tip = new THREE.Color(ACCENT[side]).multiplyScalar(scale), c = new THREE.Color();
  return [(v) => (at(v) < 0.5 ? PART.shell : SIDE[side]), (v) => c.copy(ivory).lerp(tip, at(v)), rough, metal];
}

/** A ring of metal round a tube, standing at `at` and facing along `to`. */
function collar(at, to, radius, half) {
  const ring = lathe([[radius * 0.86, -half], [radius, -half], [radius * 1.06, 0], [radius, half], [radius * 0.86, half]], 12);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...to).normalize());
  return map(ring, (v) => v.applyQuaternion(q).add(_at.set(...at)));
}
const _at = new THREE.Vector3();

// Swept wings, the courier's mark.
function wings(b) {
  b.both((side) => {
    [[0.185, 0.46, 0.056], [0.13, 0.12, 0.038]].forEach(([len, rise, width], i) => {
      const y = 1.668 - i * 0.014;
      const z = 0.012 + i * 0.008;
      const sy = Math.sin(rise);
      const sz = Math.cos(rise);
      const pts = [0, 0.35, 0.7, 1].map((t) => [-0.116 - i * 0.003 - 0.026 * t * t, y + sy * len * t + 0.014 * t * t, z + sz * len * t]);
      const wing = tube(pts, (t) => {
        const w = width * (0.8 + 0.5 * t - 0.7 * t * t) * Math.sqrt(Math.max(0.002, 1 - t ** 3));
        return [w * 0.5, 0.0055 * (1 - 0.7 * t)];
      }, { sides: 6, steps: 8, up: UP, caps: false });
      b.add(wing, tipped(side, (v) => smooth(v.z, z + sz * len * 0.6, z + sz * len * 0.62)), 'head');
    });
  });
}

// Bull's horns: out from the temples, then up and in.
function horns(b) {
  b.both((side) => {
    const pts = [[-0.078, 1.728, 0.008], [-0.128, 1.752, 0.012], [-0.176, 1.8, 0.024], [-0.192, 1.868, 0.046], [-0.172, 1.936, 0.07], [-0.138, 1.982, 0.084]];
    const horn = tube(pts, (t) => {
      // Growth rings, deepest near the root.
      const r = (0.036 * (1 - t) ** 0.7 + 0.002) * (1 + 0.07 * (1 - t) * Math.sin(t * 62));
      return [r, r * 0.88];
    }, { sides: 9, steps: 22, up: BACK, caps: false });
    b.add(horn, tipped(side, (v) => smooth(v.y, 1.856, 1.858), { rough: 0.4 }), 'head');
    b.add(collar([-0.1, 1.738, 0.0095], [-0.05, 0.026, 0.004], 0.0385, 0.009), M.bronze, 'head');
    b.add(collar([-0.191, 1.857, 0.042], [-0.012, 0.068, 0.02], 0.0265, 0.005), M.bronze, 'head');
  });
}

// A brush of feathers down the midline, as on an old helmet of war. Its left half is the left colour, its right half the right one.
function plume(b, helmet) {
  const p = new THREE.Vector3(), rail = [], teeth = 9;
  for (const [a, k] of [[0, 1.752], [0, 1.782], [0, 1.804], [PI, 1.806], [PI, 1.785], [PI, 1.755], [PI, 1.715]]) rail.push(helmet.point(a, k, 0.006, p).toArray());
  b.add(tube(rail, (t) => [0.013, 0.021 * Math.sin(PI * (0.12 + 0.76 * t)) ** 0.5], { sides: 6, steps: 16, up: OUT }), M.bronze, 'head');
  const path = new THREE.CatmullRomCurve3(rail.map((r) => new THREE.Vector3(...r)), false, 'centripetal');
  const out = new THREE.Vector3(), along = new THREE.Vector3(), hub = new THREE.Vector3(0, 1.69, 0);
  const wide = [0.013, 0.023, 0.034, 0.043, 0.047, 0.036, 0];
  b.both((side) => {
    const half = grid(wide.length - 1, teeth * 4, (u, v, to) => {
      const at = path.getPointAt(0.03 + 0.94 * v), tooth = (v * teeth) % 1, end = Math.min(1, v / 0.05, (1 - v) / 0.05);
      out.copy(at).sub(hub).normalize();
      path.getTangentAt(0.03 + 0.94 * v, along);
      // Every feather ends in a point of its own, and all of them lean back with the wind.
      const tall = (0.088 + 0.078 * Math.sin(PI * Math.min(1, 0.12 + v * 0.8))) * (0.8 + 0.2 * Math.sin(PI * tooth) ** 0.8) * Math.sqrt(end);
      to.copy(at).addScaledVector(out, tall * u).addScaledVector(along, tall * 0.55 * u * u);
      to.x = -wide[Math.round(u * (wide.length - 1))] * (0.86 + 0.14 * Math.sin(PI * tooth)) * end;
    });
    const c = new THREE.Color(), tip = new THREE.Color(ACCENT[side]);
    b.add(half, [SIDE[side], (v) => c.copy(tip).multiplyScalar(0.42 + 0.55 * smooth(v.distanceTo(hub), 0.13, 0.24)), 0.66, 0], 'head');
  });
}

// Three blades like the tail of a jet. They are thick at the root, or they would vanish from behind.
function fin(b) {
  const blade = (root, tip, chord, thick) => tube([0, 0.35, 0.7, 1].map((t) => [
    root[0] + (tip[0] - root[0]) * t, root[1] + (tip[1] - root[1]) * t, root[2] + (tip[2] - root[2]) * t ** 1.5,
  ]), (t) => [chord * (1 - 0.72 * t) * Math.sqrt(Math.max(0.004, 1 - t ** 6)), thick * (1 - 0.86 * t)], { sides: 8, steps: 9, up: BACK, caps: false });
  b.add(blade([0, 1.778, 0.012], [0, 2.005, 0.165], 0.08, 0.03), M.ivory, 'head');
  b.add(blade([0, 1.778, -0.006], [0, 1.986, 0.126], 0.078, 0.017), M.bronze, 'head');
  b.both((side) => {
    const at = (v) => smooth(v.y, 1.812, 1.814);
    b.add(blade([-0.064, 1.746, 0.03], [-0.178, 1.905, 0.158], 0.062, 0.028), tipped(side, at), 'head');
    b.add(blade([-0.06, 1.744, 0.012], [-0.164, 1.886, 0.118], 0.06, 0.0155), M.bronze, 'head');
  });
}

// A hoop of light behind the head, open below so it clears the shoulders when the head tips back in a dive.
function halo(b) {
  const at = (a, r) => [-Math.sin(a) * r, 1.735 + Math.cos(a) * r, 0.142 + 0.05 * Math.cos(a)];
  const arc = (from, to, r, n = 9) => Array.from({ length: n }, (_, i) => at(from + ((to - from) * i) / (n - 1), r));
  const along = (a) => [-Math.cos(a), -Math.sin(a), -0.27 * Math.sin(a)];
  b.both((side) => {
    b.add(tube(arc(0.09, 2.2, 0.178, 12), 0.0105, { sides: 7, steps: 20 }), accent(side, 1, 0.4, 0, 1.5), 'head');
    b.add(tube(arc(0, 2.24, 0.161, 12), 0.0052, { sides: 5, steps: 20 }), M.bronze, 'head');
    for (const a of [1.05, 2.22]) b.add(collar(at(a, 0.176), along(a), 0.0165, 0.011), M.bronze, 'head');
    // Arms that hold it, from the cups over the ears.
    b.add(tube([[-0.112, 1.672, 0.03], [-0.142, 1.69, 0.075], [-0.166, 1.708, 0.132]], 0.0062, { sides: 5, steps: 6 }), M.steel, 'head');
  });
  b.add(place(block(0.022, 0.017, 0.015, 0.4, 12, 6), at(0, 0.176)), M.bronze, 'head');
  b.add(tube([[0, 1.796, 0.05], [0, 1.85, 0.115], at(0, 0.165)], 0.0062, { sides: 5, steps: 6 }), M.steel, 'head');
}

// A fox's ears, pricked and turned a little outward.
function ears(b) {
  b.both((side) => {
    const turn = new THREE.Euler(0.16, 0.34, 0.3), at = new THREE.Vector3(-0.052, 1.762, 0.008);
    const stand = (part) => map(part, (v) => v.applyEuler(turn).add(at));
    const ear = (wide, deep, tall, z) => tube([[0, 0, z], [0, tall * 0.35, z - 0.004], [-0.004, tall * 0.72, z], [-0.01, tall, z + 0.012]],
      (t) => [deep * (1 - 0.75 * t), wide * (1.02 - t ** 1.35) + 0.0012], { sides: 10, steps: 9, up: BACK, caps: false });
    const high = new THREE.Vector3(0, 0.13, 0).applyEuler(turn).add(at).y;
    b.add(stand(ear(0.06, 0.024, 0.208, 0)), tipped(side, (v) => smooth(v.y, high - 0.001, high + 0.001), { rough: 0.5 }), 'head');
    b.add(stand(ear(0.042, 0.014, 0.162, -0.015)), accent(side, 0.55, 0.8, 0), 'head');
    b.add(stand(collar([0, 0.02, 0], [0, 1, 0], 0.036, 0.004)), M.bronze, 'head');
  });
}

export const CROWNS = { wings, horns, plume, fin, halo, ears };
