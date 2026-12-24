import { Matrix4, Vector3 } from 'three';
import { ngon } from '../skyline/kit.js';
import { LIME, PALE, SOOT, TAU, brass, gilt, iron, lancet, stone } from './mason.js';
import { BODY } from './body.js';
import { circles } from './route.js';

// The orrery at the foot of the tower: a mast of brass on a drum of stone, the sun in its cage on top, and two arms
// that carry planets. Everything here stands still. What turns is in decor.js.
const [SX, SY, SZ] = circles.sun.center;
const ARM = { planet1: 26, planet2: 30 };

// A ring that a globe turns in, its graduations cut into the rim, and the two pins it hangs on. Stands on edge.
export function meridian(k, r, detail = 2) {
  const n = detail > 1 ? 72 : 32;
  brass(k, [0.88, 0.60, 0.27], r);
  k.hoop(r * 1.15, r * 0.045, r * 0.11, { n, solid: true });
  if (detail) k.hoop(r * 1.185, r * 0.022, r * 0.15, { n });
  for (const s of [-1, 1]) k.at(0, s * r * 1.08, 0, 0, (q) => q.turned(s > 0 ? [[r * 0.05, -r * 0.09], [r * 0.07, 0], [r * 0.03, r * 0.08], [r * 0.055, r * 0.16], [0.02, r * 0.24]] : [[0.02, -r * 0.24], [r * 0.055, -r * 0.16], [r * 0.03, -r * 0.08], [r * 0.07, 0], [r * 0.05, r * 0.09]], 14));
  if (detail > 1) { iron(k); for (let i = 0; i < 72; i++) k.within(new Matrix4().makeRotationZ((i / 72) * TAU), (q) => q.brick(0, r * 1.176, r * 0.056, r * 0.008, r * (i % 6 ? 0.018 : 0.034), 0.05)); }
  return k;
}

export function orrery(k, detail = 2) {
  const n = detail > 1 ? 40 : 16, cage = SY - BODY.sun - 9;
  k.within(new Matrix4().makeTranslation(SX, 0, SZ), (q) => {
    // A round tower of the same stone as the big one rises out of the clouds.
    stone(q, LIME, { w: 2.8, h: 1.2 }); q.turned([[19, -95], [17, -30], [15.5, 4], [15.5, 14]], n, { solid: true });
    stone(q, PALE, { w: 1.8, h: 0.9 }); q.turned([[15.5, 13], [17.6, 14.4], [17.6, 16.6], [16.4, 17.2], [9, 17.2]], n, { solid: true });
    if (detail) for (let i = 0; i < 12; i++) q.at(0, 0, 0, (i / 12) * TAU, (p) => { const o = lancet(3.2, -8, 4, { n: 5 }); stone(p, SOOT); p.sheet(o, [], (x, y) => [x, y, 15.72 - y * 0.044], { solid: false }); stone(p, PALE); p.bead(o, 15.9, 0.36, { n: 6, closed: true }); if (detail > 1) p.brick(0, 18.8, 16.9, 0.7, 3.2, 0.7); });
    if (detail > 1) { stone(q, PALE); q.turned([[16.4, 20.3], [17.4, 20.3], [17.4, 20.9], [16.4, 20.9]], n); }
    // The mast, turned like the leg of a table.
    brass(q, [0.84, 0.57, 0.25]);
    q.turned([[9, 17.2], [9, 18.6], [6.4, 20], [4.6, 23], [3.9, 27], [3.9, 40], [5.2, 41], [5.6, 43], [5.2, 45], [3.6, 46.5], [3.3, 60], [4.6, 61.5], [5.0, 63.5], [4.6, 65.5], [3.0, 67], [2.8, cage - 9], [4.4, cage - 7], [4.9, cage - 5], [4.0, cage - 3.2], [6.0, cage - 1.0], [7.6, cage]], n, { solid: true });
    if (detail > 1) { gilt(q); for (const y of [40.6, 45.4, 61.2, 65.8, cage - 7.3, cage - 3.4]) q.turned([[4.1, y - 0.25], [5.3, y], [4.1, y + 0.25]], n); }
    // Four ribs cradle the cage of the sun.
    brass(q, [0.88, 0.60, 0.27]);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4, R = BODY.sun + 8.5, arc = Array.from({ length: 9 }, (_, j) => { const b = -Math.PI / 2 + (j / 8) * 1.45; return [Math.cos(b) * R, SY + Math.sin(b) * R]; }); q.tube(arc.map(([r, y]) => [Math.sin(a) * r, y, Math.cos(a) * r]), 0.95, detail > 1 ? 9 : 5); }
  });
  for (const name of ['planet1', 'planet2']) {
    const [x, y, z] = circles[name].center, r = BODY[name], low = y - ARM[name], dx = x - SX, dz = z - SZ, long = Math.hypot(dx, dz), ux = dx / long, uz = dz / long;
    const from = [SX + ux * 5, low, SZ + uz * 5], to = [x - ux * 2.4, low, z - uz * 2.4];
    // The arm: a girder of brass that thins toward its end, stayed from above.
    brass(k, [0.80, 0.54, 0.24], 2);
    k.truss(from, to, 4.2, { solid: true, bay: 6.5 });
    iron(k); if (detail) for (const s of [-1, 1]) k.tube([[SX + ux * 4 - uz * s * 2, low + 18, SZ + uz * 4 + ux * s * 2], [SX + ux * long * 0.62 - uz * s * 1.8, low + 2.2, SZ + uz * long * 0.62 + ux * s * 1.8]], 0.22, 6);
    k.at(x, low, z, 0, (q) => {
      brass(q, [0.84, 0.57, 0.25]);
      q.turned([[0.1, -9], [1.4, -7.4], [2.0, -5], [3.4, -3.2], [3.7, 0], [3.4, 3.2], [2.0, 4.6], [1.3, 6.4], [1.15, ARM[name] - r * 1.2 - 3.6], [2.0, ARM[name] - r * 1.2 - 2.4], [1.5, ARM[name] - r * 1.2]], detail > 1 ? 24 : 12, { solid: true });
    });
  }
  return k;
}

// The rail you whirl along, a hand below your feet and toward the planet. `from` and `to` in metres of the course.
export const railPoints = (track, c, from, to, every = 4) => {
  const out = [], mid = new Vector3(c.center[0], 0, c.center[2]);
  for (let s = from; s <= to + 0.01; s += Math.min(every, Math.max(0.5, to - s) || every)) { const p = track.at(s).clone(), w = new Vector3(p.x - mid.x, 0, p.z - mid.z), r = w.length(); w.multiplyScalar((r - 5.5) / r); out.push([mid.x + w.x, p.y - 2.6, mid.z + w.z]); if (s >= to) break; }
  return out;
};
export { ngon };
