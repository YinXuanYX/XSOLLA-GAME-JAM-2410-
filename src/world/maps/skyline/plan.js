import { rng } from '../../../core/noise.js';
import { TOWERS } from './towers.js';

const FIRST = ['slab', 'glass', 'pagoda', 'terrace', 'screen', 'octo', 'capsule', 'brace', 'drum', 'slab', 'frame', 'terrace', 'screen', 'capsule'];
const REST = ['slab', 'glass', 'octo', 'terrace', 'brace', 'drum', 'glass', 'pagoda', 'slab', 'arco'];

const corners = (b) => {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), x = b.w / 2, z = b.d / 2;
  return [[-x, z], [x, z], [x, -z], [-x, -z]].map(([p, q]) => [b.x + p * c + q * s, b.z - p * s + q * c]);
};
const apart = (a, b, room) => {
  if (Math.hypot(a.x - b.x, a.z - b.z) > a.reach + b.reach + room) return true;
  for (const box of [a, b]) for (const turn of [0, Math.PI / 2]) {
    const x = Math.cos(box.yaw + turn), z = -Math.sin(box.yaw + turn), range = (pts) => pts.map(([p, q]) => p * x + q * z);
    const p = range(a.pts), q = range(b.pts);
    if (Math.min(...p) > Math.max(...q) + room || Math.min(...q) > Math.max(...p) + room) return true;
  }
  return false;
};
export const footprint = (x, z, yaw, w, d) => {
  const b = { x, z, yaw, w, d, reach: Math.hypot(w, d) / 2 };
  b.pts = corners(b);
  return b;
};

// Lays out the city: walls of towers along the line, then blocks all the way to the horizon.
// `air(s)` is the open half width at a distance, `taken` holds footprints the set pieces need.
export function layout(track, air, taken) {
  const r = rng(2077), placed = taken.map((b) => footprint(...b)), near = [], far = [], samples = [];
  for (let s = 0; s <= track.length; s += 12) samples.push({ x: track.at(s).x, z: track.at(s).z, air: Math.min(air(s, -1), air(s, 1)), s });
  const ahead = track.tangent(track.length).clone().setY(0).normalize(), last = track.at(track.length).clone();
  const clear = (b, spare = 0) => samples.every((p) => {
    const dx = p.x - b.x, dz = p.z - b.z;
    if (Math.hypot(dx, dz) > b.reach + p.air + spare) return true;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), x = Math.abs(dx * c - dz * s) - b.w / 2, z = Math.abs(dx * s + dz * c) - b.d / 2;
    return Math.hypot(Math.max(x, 0), Math.max(z, 0)) >= p.air + spare && Math.max(x, z) > 0;
  });
  const add = (name, x, z, yaw, k, top, list, s, off = 0) => {
    const t = TOWERS[name], b = footprint(x, z, yaw, t.w * k, t.d * k);
    if (!clear(b, list === near ? -0.5 : 26) || !placed.every((p) => apart(b, p, 5))) return false;
    placed.push(b);
    list.push({ name, x, y: Math.min(top - t.h * k, -96), z, yaw, scale: k, s, off });
    return true;
  };

  for (const side of [-1, 1]) {
    let s = -30 + side * 9, pick = side > 0 ? 3 : 0;
    while (s < track.length + 60) {
      const name = FIRST[pick % FIRST.length] + ['', '2', '3'][(pick++ * 5 + (side > 0 ? 1 : 0) + Math.floor(pick / 14)) % 3], t = TOWERS[name], turned = r() < 0.22 && t.d > 30, k = r.range(0.88, 1.12);
      const along = (turned ? t.d : t.w) * k, deep = (turned ? t.w : t.d) * k, mid = s + along / 2, at = Math.max(0, Math.min(track.length, mid));
      const p = track.at(at).clone(), right = track.right(at).clone(), yaw = track.yaw(at) - side * Math.PI / 2 + (turned ? Math.PI / 2 : 0);
      p.addScaledVector(ahead, Math.max(0, mid - track.length));
      const low = r() < 0.2, y = p.y > 45 ? 10 : p.y, top = y + (low ? r.range(-16, 8) : r.range(45, 150) + 40 * r() ** 3);
      let done = false;
      for (let out = r.range(0, 9), i = 0; i < 9 && !done; i++, out += 5) {
        const q = side * (air(at, side) + deep / 2 + out);
        done = add(name, p.x + right.x * q, p.z + right.z * q, yaw, k, top, near, at);
      }
      s += done ? along + r.range(5, 17) : 9;
    }
  }

  // Blocks behind, on a loose grid. Taller away from the line, so the street reads as a canyon.
  for (let z = 460; z > last.z - 2300; z -= 74) for (let x = -1500; x < 1500; x += 74) {
    const px = x + r.range(-13, 13), pz = z + r.range(-13, 13);
    let d = Infinity, s = 0;
    for (const p of samples) { const e = Math.hypot(p.x - px, p.z - pz); if (e < d) { d = e; s = p.s; } }
    if (d > 1150 || (d > 420 && r() < 0.35) || (d > 760 && r() < 0.4)) continue;
    const kind = d < 170 ? r.pick(REST.slice(0, 9)) : r.pick(REST), name = kind === 'arco' ? kind : kind + r.pick(['', '2', '3']), k = d > 420 ? r.range(1.1, 1.6) : r.range(0.9, 1.25);
    const crowd = Math.sin(px * 0.006 + 1.3) * Math.sin(pz * 0.0047) * 60;
    add(name, px, pz, r.pick([0, 1, 2, 3]) * Math.PI / 2 + Math.sin(pz * 0.002) * 0.3, k, 30 + crowd + r.range(0, 150) + 130 * r() ** 4 + (d > 420 ? 40 + 230 * (Math.abs(Math.sin(px * 12.9 + pz * 7.3)) ** 3) : 0), d < 150 ? near : far, s, d);
  }
  return { near, far };
}
