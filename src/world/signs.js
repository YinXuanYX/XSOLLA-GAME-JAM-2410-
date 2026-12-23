import * as THREE from 'three';
import { basalt, block, crease, join } from './shapes.js';
import { registerPrefab } from './prefabs.js';

// Marquee arrows: a riveted steel can, an enamel face set back inside it, and rows of glass bulbs
// that chase toward the tip. Local space faces +Z and points +X, in metres.
const { Vector3 } = THREE;
const V = (x, y, z) => new Vector3(x, y, z);
const arc = (cx, cy, r, from, to, n) => Array.from({ length: n + 1 }, (_, i) => {
  const a = from + ((to - from) * i) / n;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
});

// `spine` runs from the middle of the tail to the base of the head.
export const SHAPES = {
  straight: { spine: [[-13.5, 0], [2.2, 0]], tip: [13.5, 0], half: 4.7, wing: 9.6 },
  bend: { spine: [[7.6, -14], [7.6, -3.4], ...arc(0.2, -3.4, 7.4, 0, Math.PI / 2, 10).slice(1), [-3.4, 4]], tip: [-14.6, 4], half: 4.7, wing: 9.8 },
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const unit = ([x, y]) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const span = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Closed outline, counter-clockwise, from the tail middle round to the tip and back.
export function outline({ spine, tip, half, wing }) {
  const side = (sign) => {
    const out = spine.map((p, i) => {
      const t = unit(sub(spine[Math.min(spine.length - 1, i + 1)], spine[Math.max(0, i - 1)]));
      return [p[0] + t[1] * half * sign, p[1] - t[0] * half * sign];
    });
    const end = spine.at(-1), t = unit(sub(tip, end));
    return [...out, [end[0] + t[1] * wing * sign, end[1] - t[0] * wing * sign]];
  };
  const right = side(1), left = side(-1);
  return { points: [spine[0], ...right, tip, ...left.reverse()], tipAt: right.length + 1 };
}

export function inset(points, d) {
  const n = points.length;
  return points.map((p, i) => {
    const a = unit(sub(p, points[(i - 1 + n) % n])), b = unit(sub(points[(i + 1) % n], p));
    const k = d / (1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] - (a[1] + b[1]) * k, p[1] + (a[0] + b[0]) * k];
  });
}

export function inside(points, [x, y]) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

// Even steps between the real corners of a walk, so every corner gets a bulb.
export function walk(points, gap) {
  const runs = [[points[0]]];
  for (let i = 1; i < points.length; i++) {
    runs.at(-1).push(points[i]);
    if (i === points.length - 1) break;
    const a = unit(sub(points[i], points[i - 1])), b = unit(sub(points[i + 1], points[i]));
    if (a[0] * b[0] + a[1] * b[1] < 0.9) runs.push([points[i]]);
  }
  const out = [];
  for (const run of runs) {
    const lengths = run.slice(1).map((p, i) => span(p, run[i])), total = lengths.reduce((s, l) => s + l, 0);
    const n = Math.max(1, Math.round(total / gap));
    for (let k = 0, i = 0, done = 0; k < n; k++) {
      const at = (k / n) * total;
      while (i < lengths.length - 1 && done + lengths[i] < at) done += lengths[i++];
      const t = (at - done) / lengths[i];
      out.push([run[i][0] + (run[i + 1][0] - run[i][0]) * t, run[i][1] + (run[i + 1][1] - run[i][1]) * t]);
    }
  }
  return [...out, points.at(-1)];
}

// Bulbs as [x, y, group]. The four groups light in turn, which runs the light toward the tip.
function wire(shape, { points, tipAt }) {
  const bulbs = [], ring = inset(points, 1.45), field = inset(points, 3.05);
  const lanes = [ring.slice(0, tipAt + 1), [ring[0], ...ring.slice(tipAt).reverse()]];
  lanes.forEach((lane, k) => walk(lane, 1.62).forEach((p, i, all) => {
    if (k && (i === 0 || i === all.length - 1)) return;
    bulbs.push([...p, i % 4]);
  }));
  const path = walk([...shape.spine, shape.tip], 2.7).slice(1);
  path.forEach((p, i) => {
    const t = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
    for (let arm = -6; arm <= 6; arm++) {
      const back = Math.abs(arm) * 1.0, q = [p[0] - t[0] * back - t[1] * arm * 1.3, p[1] - t[1] * back + t[0] * arm * 1.3];
      if (inside(field, q)) bulbs.push([...q, i % 4]);
    }
  });
  return bulbs;
}

const shapeOf = (points, hole = null) => {
  const s = new THREE.Shape(points.map((p) => new THREE.Vector2(...p)));
  if (hole) s.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(...p))));
  return s;
};
export const plate = (points, hole, depth, z, bevel = 0) => new THREE.ExtrudeGeometry(shapeOf(points, hole), {
  depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 1,
}).translate(0, 0, z);

function arrow(name) {
  const shape = SHAPES[name], line = outline(shape), { points } = line, bulbs = wire(shape, line);
  const rim = [plate(points, inset(points, 0.62), 1.55, -0.85, 0.12)];
  const face = new THREE.ShapeGeometry(shapeOf(inset(points, 0.6)));
  const box = new THREE.Box2().setFromPoints(points.map((p) => new THREE.Vector2(...p)));
  const size = box.getSize(new THREE.Vector2()), at = face.attributes.position, uv = [];
  for (let i = 0; i < at.count; i++) uv.push((at.getX(i) - box.min.x) / size.x, (at.getY(i) - box.min.y) / size.y);
  face.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  for (const p of walk([...inset(points, 0.31), inset(points, 0.31)[0]], 1.18)) rim.push(new THREE.SphereGeometry(0.105, 6, 4).translate(p[0], p[1], 0.8));
  const field = inset(points, 2.61), trim = [plate(inset(points, 2.5), inset(points, 2.72), 0.2, 0)];
  for (const [x, y] of bulbs) trim.push(new THREE.CylinderGeometry(0.27, 0.36, 0.34, 10).rotateX(Math.PI / 2).translate(x, y, 0.17));
  const can = plate(inset(points, 0.2), null, 0.3, -0.98);
  return {
    name, points, field, bulbs, box, size,
    meshes: [
      { kind: 'bronze', geometry: crease(join(rim), 0.6) },
      { kind: 'steel', geometry: crease(join([can]), 0.5) },
      { kind: 'brass', geometry: crease(join(trim), 0.7) },
      { kind: `sign_${name}`, geometry: face },
    ],
    geometry: join([plate(points, null, 1.6, -0.95)]),
  };
}

const made = new Map();
export function signArrow(name) {
  if (!made.has(name)) made.set(name, arrow(name));
  return made.get(name);
}
export const signShapes = Object.keys(SHAPES);
for (const name of signShapes) registerPrefab(`arrow_${name}`, () => signArrow(name));

export function rod(a, b, r = 0.2, sides = 8, r2 = r) {
  const d = new Vector3().subVectors(b, a), g = new THREE.CylinderGeometry(r2, r, d.length(), sides, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
const box = (w, h, d, x, y, z) => block(w, h, d, 0.06).translate(x, y, z);

// I-beam lying along X or standing along Y.
export function beam(length, x, y, z, upright = false, w = 0.9, h = 1.0) {
  const g = join([block(length, 0.14, w, 0.03).translate(0, h / 2, 0), block(length, 0.14, w, 0.03).translate(0, -h / 2, 0), block(length, h, 0.12, 0.02)]);
  if (upright) g.rotateZ(Math.PI / 2);
  return g.translate(x, y, z);
}

export function cable(a, b, sag, r = 0.07) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y -= sag;
  return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 14, r, 5);
}

const steel = (parts) => {
  const geometry = crease(join(parts), 0.6);
  return { meshes: [{ kind: 'steel', geometry }], geometry };
};

// The frame bolted to the back of every arrow. The arrow can sit on it at any angle.
function backing(top) {
  const parts = [];
  for (const x of [-4.2, 4.2]) {
    parts.push(beam(top + 5.2, x, (top - 5.2) / 2, -2.3, true));
    for (const y of [-3.4, 0, 3.4]) parts.push(box(1.3, 0.7, 1.2, x, y, -1.45));
  }
  for (const y of [-3.4, 3.4]) parts.push(beam(10.4, 0, y, -3.0, false, 0.6, 0.7));
  parts.push(rod(V(-4.2, -3.2, -2.9), V(4.2, 3.2, -2.9), 0.13), rod(V(-4.2, 3.2, -2.9), V(4.2, -3.2, -2.9), 0.13));
  parts.push(box(1.7, 2.3, 0.8, 1.3, 0.2, -3.7), box(0.5, 0.5, 0.5, 1.3, 1.6, -3.6));
  return parts;
}

// Four chords, zigzag bracing on every side. Runs from x = 0 to `length`.
export function lattice(length, w = 3, h = 3, bay = 3.4) {
  const parts = [], n = Math.max(2, Math.round(length / bay)), step = length / n;
  const corners = [[h / 2, w / 2], [h / 2, -w / 2], [-h / 2, -w / 2], [-h / 2, w / 2]];
  for (const [y, z] of corners) parts.push(rod(V(0, y, z), V(length, y, z), 0.24, 8));
  for (let i = 0; i <= n; i++) for (let k = 0; k < 4; k++) {
    const a = corners[k], b = corners[(k + 1) % 4], x = i * step;
    parts.push(rod(V(x, a[0], a[1]), V(x, b[0], b[1]), 0.12, 6));
    if (i === n) continue;
    const [p, q] = (i + k) % 2 ? [a, b] : [b, a];
    parts.push(rod(V(x, p[0], p[1]), V(x + step, q[0], q[1]), 0.12, 6));
  }
  return parts;
}

const HANG = 13;
registerPrefab('signHanger', () => steel([
  ...backing(HANG - 1.8), beam(13, 0, HANG - 1.6, -2.3, false, 1.0, 1.1), beam(13, 0, HANG - 1.6, -0.6, false, 0.5, 0.7),
  cable(V(1.3, 1.9, -3.7), V(0.4, HANG - 1.4, -3.2), -0.6),
]));
registerPrefab('signRock', () => {
  const geometry = basalt({ seed: 14, radius: 13, height: 0.01, below: 90, dome: 0 });
  return { meshes: [{ kind: 'basalt', geometry }], geometry };
});

// Arm from a wall to a hanging sign. Local +X runs from the sign to the wall.
function gantry(length) {
  const parts = lattice(length + 4).map((g) => g.translate(-4, 0, 0));
  parts.push(block(0.7, 8.4, 8.4, 0.12).translate(length - 0.2, 0, 0));
  for (const y of [-3.4, 3.4]) for (const z of [-3.4, 0, 3.4]) parts.push(rod(V(length - 1.1, y, z), V(length, y, z), 0.3, 6));
  const reach = length * 0.42;
  for (const z of [-1.5, 1.5]) {
    parts.push(rod(V(length - reach, 1.5, z), V(length + 1, reach * 0.62, z), 0.17));
    parts.push(rod(V(length - reach * 0.62, -1.5, z), V(length + 1, -reach * 0.62, z), 0.3));
  }
  for (let x = 0; x < length - 7; x += 7) parts.push(cable(V(x, -1.6, 1.5), V(x + 7, -1.6, 1.5), 1.1, 0.08));
  return steel(parts);
}

// Twin columns with a catwalk, the way a roadside billboard stands.
function posts(height) {
  const parts = [], foot = -height, walk = -10.6;
  for (const x of [-6.4, 6.4]) {
    parts.push(rod(V(x, foot, -3.6), V(x, 6.4, -3.6), 1.05, 16, 0.72));
    parts.push(block(4.6, 1.5, 4.6, 0.2).translate(x, foot + 0.4, -3.6), rod(V(x, foot + 1, -3.6), V(x, foot + 1.6, -3.6), 1.7, 16));
    for (let k = 0; k < 8; k++) parts.push(rod(V(x + Math.cos(k * 0.785) * 1.4, foot + 1.1, -3.6 + Math.sin(k * 0.785) * 1.4), V(x + Math.cos(k * 0.785) * 1.4, foot + 1.95, -3.6 + Math.sin(k * 0.785) * 1.4), 0.13, 6));
  }
  for (const y of [-6, 0, 5]) parts.push(beam(19, 0, y, -2.1, false, 0.8, 0.9));
  for (const x of [-4.4, 0, 4.4]) for (const y of [-3.2, 0, 3.2]) parts.push(box(1.0, 0.6, 1.1, x, y, -1.4));
  const bays = Math.max(1, Math.round((height - 13) / 11)), rise = (height - 13) / bays;
  for (let i = 0; i < bays; i++) {
    const y = foot + 2 + i * rise;
    parts.push(rod(V(-6.4, y, -3.6), V(6.4, y + rise, -3.6), 0.2), rod(V(6.4, y, -3.6), V(-6.4, y + rise, -3.6), 0.2), rod(V(-6.4, y + rise, -3.6), V(6.4, y + rise, -3.6), 0.28));
  }
  parts.push(block(20, 0.22, 2.4, 0.04).translate(0, walk, -0.6), beam(20, 0, walk - 0.5, -1.6, false, 0.4, 0.6), beam(20, 0, walk - 0.5, 0.4, false, 0.4, 0.6));
  for (const x of [-6.4, 6.4]) parts.push(rod(V(x, walk - 0.5, 0.5), V(x, walk - 3.4, -3.4), 0.18));
  for (let x = -10; x <= 10.01; x += 2.5) parts.push(rod(V(x, walk, 0.55), V(x, walk + 2.1, 0.55), 0.07, 6));
  for (const y of [1.1, 2.1]) parts.push(rod(V(-10, walk + y, 0.55), V(10, walk + y, 0.55), 0.07, 6));
  for (const x of [8.4, 9.4]) parts.push(rod(V(x, foot + 6, -3.2), V(x, walk + 1.6, -2.2), 0.08, 6));
  for (let y = foot + 6.6; y < walk + 1; y += 0.9) {
    const z = -3.2 + (y - foot - 6) / (walk + 1.6 - foot - 6);
    parts.push(rod(V(8.4, y, z), V(9.4, y, z), 0.05, 5));
  }
  parts.push(box(2.0, 2.8, 0.9, 3.4, -8.2, -2.6), cable(V(3.4, -6.8, -2.7), V(1, -2, -1.9), -0.4));
  return steel(parts);
}

// Raked struts that pin a sign to the rock behind it.
function brackets(depth) {
  const parts = backing(4.6);
  for (const x of [-4.2, 4.2]) for (const y of [-3.4, 3.4]) {
    parts.push(rod(V(x, y, -2.6), V(x * 1.2, y * 0.8, -depth), 0.32, 10));
    parts.push(rod(V(x, y, -2.6), V(x * 0.4, y * -0.4, -depth), 0.16));
  }
  return steel(parts);
}

// Hung from an airship on steel cable.
function sling(height) {
  const parts = [...backing(HANG - 1.8), beam(15, 0, HANG - 1.6, -2.3, false, 1.0, 1.1)];
  for (const x of [-7, 7]) for (const z of [-3, 3]) {
    parts.push(rod(V(x, HANG - 1.2, -2.3), V(x * 0.72, height, -2.3 + z), 0.11, 6));
    parts.push(box(0.6, 0.9, 0.6, x, HANG - 0.8, -2.3));
  }
  return steel(parts);
}

// Two lattice towers with a beam across. The finish line passes underneath.
function portal(height, wide = 24) {
  const parts = [...backing(HANG - 1.8), beam(13, 0, HANG - 1.6, -2.3, false, 1.0, 1.1)], foot = -height;
  parts.push(...lattice(wide * 2 + 3, 3.4, 3.4, 3.6).map((g) => g.translate(-wide - 1.5, HANG + 0.7, -2.3)));
  for (const side of [-1, 1]) {
    parts.push(...lattice(height + HANG - 1, 3.4, 3.4, 3.8).map((g) => g.rotateZ(Math.PI / 2).translate(side * wide, foot, -2.3)));
    parts.push(block(6.4, 1.8, 6.4, 0.25).translate(side * wide, foot + 0.3, -2.3));
    for (const y of [0.35, 0.7]) parts.push(rod(V(side * wide, HANG - 1, -2.3), V(side * wide * (1 - y * 0.62), HANG - 1, -2.3), 0.2));
    parts.push(rod(V(side * (wide - 1.7), HANG - 11, -2.3), V(side * (wide - 11), HANG - 1, -2.3), 0.3));
    parts.push(cable(V(side * 4.2, HANG - 1.2, -2.6), V(side * (wide - 1.5), HANG - 1.4, -2.6), 1.6, 0.09));
  }
  return steel(parts);
}

const MOUNTS = { posts, brackets, sling, portal };
const _dir = new Vector3(), _axis = new Vector3(), _seen = new Vector3();
const _hit = { point: new Vector3(), normal: new Vector3(), distance: 0, item: null };

// Hangs the signs of one course. Each faces the player who is `view` metres short of it.
export function raiseSigns(level) {
  const { track } = level;
  return (level.course.signs ?? []).map((sign, index) => {
    const { s, r = 0, u = 30, view = 100, shape = 'straight', scale = 1, mount, ahead = 0, height = 30, lean = 0 } = sign;
    const at = s > track.length ? track.length : s;
    const position = track.place(at, r, u).clone();
    if (ahead) position.addScaledVector(track.tangent(at, _dir).setY(0).normalize(), ahead);
    if (mount === 'brackets') position.add(level.flown(at, _dir)).sub(track.at(at, _axis));
    level.flown(Math.max(0, at - view), _seen).sub(position);
    const yaw = Math.atan2(_seen.x, _seen.z);
    // `turn` is the way the arrow points on screen in degrees. Left out, it follows the course.
    let roll = (sign.turn ?? 0) * Math.PI / 180;
    if (sign.turn === undefined && shape === 'straight') {
      track.at(at + 60, _dir).sub(track.at(at, _axis));
      roll = Math.atan2(_dir.y, _dir.x * Math.cos(yaw) - _dir.z * Math.sin(yaw));
    }
    // `lean` tips the face up in degrees, for players who come down at it.
    const tipped = { pitch: (-lean * Math.PI) / 180 };
    const placement = level.place(`arrow_${shape}`, position, yaw, roll, scale, tipped);
    if (mount === 'gantry') {
      const spire = level.placements.find((p) => p.name === 'spire').position;
      const from = position.clone();
      from.y += HANG * scale;
      _axis.copy(spire).sub(from).setY(0).normalize();
      const wall = level.solids.raycast(from.clone().addScaledVector(_axis, 6), _axis, 160, _hit);
      const length = (wall ? wall.distance + 6 : 40) / scale, arm = `gantry${level.course.id}_${index}`;
      registerPrefab(arm, () => gantry(length));
      level.place('signHanger', position, yaw, 0, scale);
      const back = from.addScaledVector(_dir.set(Math.sin(yaw), 0, Math.cos(yaw)), -1.4 * scale);
      level.place(arm, back, Math.atan2(-_axis.z, _axis.x), 0, scale);
    } else if (mount) {
      const frame = `${mount}${level.course.id}_${index}`;
      registerPrefab(frame, () => MOUNTS[mount](height));
      level.place(frame, position, yaw, 0, scale, tipped);
      if (mount === 'sling') level.place('airship', position.clone().setY(position.y + (height + 11) * scale), yaw + Math.PI / 2, 0, scale * 1.1);
      if (sign.rock) {
        const foot = position.clone().addScaledVector(_dir.set(Math.sin(yaw), 0, Math.cos(yaw)), -3.6 * scale);
        foot.y -= height * scale;
        level.place('signRock', foot, yaw, 0, scale);
      }
    }
    return { ...sign, s: at, shape, scale, position, yaw, roll, lean, placement };
  });
}
