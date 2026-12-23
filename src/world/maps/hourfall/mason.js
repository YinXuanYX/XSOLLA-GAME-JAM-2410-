import { Matrix4 } from 'three';
import { TAU, V, Yard } from '../cosmos/kit.js';

// What a face is made of. The number travels with every corner and picks the branch in masonry.js. 1 is a grid of
// windows for Kit as well.
export const M = { ASHLAR: 0, WINDOW: 1, PLASTER: 2, SLATE: 3, BRASS: 4, IRON: 5, ENAMEL: 6, COBBLE: 7, GLOW: 8, WOOD: 9, COPPER: 10, GILT: 11, LEAD: 12, RUBBLE: 13, MARBLE: 14, SAND: 15, WATER: 16 };

export const LIME = [0.66, 0.575, 0.46], PALE = [0.74, 0.67, 0.56], SAND = [0.62, 0.47, 0.32], SOOT = [0.36, 0.32, 0.28];

export const stone = (k, tint = LIME, { w = 2.6, h = 1.15, seed = 0 } = {}) => k.use(M.ASHLAR, { tint, w, h, seed });
export const brass = (k, tint = [0.90, 0.62, 0.28], seed = 0) => k.use(M.BRASS, { tint, seed });
export const iron = (k, tint = [0.055, 0.060, 0.070], seed = 0) => k.use(M.IRON, { tint, seed });
export const gilt = (k) => k.use(M.GILT, { tint: [1.0, 0.70, 0.28] });
export const slate = (k, tint = [0.17, 0.18, 0.21], seed = 0, w = 0.62, h = 0.46) => k.use(M.SLATE, { tint, seed, w, h });
export const wood = (k, tint = [0.24, 0.13, 0.07], seed = 0) => k.use(M.WOOD, { tint, seed });
export const lead = (k, seed = 0) => k.use(M.LEAD, { seed });
export const lamp = (k, gain = 2.2, tint = [1.0, 0.62, 0.26]) => k.use(M.GLOW, { tint, w: gain });

// Outline of a pointed window, counter-clockwise from its lower left corner. `sharp` 1 makes the usual equal arch.
export function lancet(w, y0, ys, { sharp = 1, n = 6, x = 0 } = {}) {
  const R = w * sharp, end = Math.acos((R - w / 2) / R), right = Array.from({ length: n + 1 }, (_, i) => { const a = (end * i) / n; return [w / 2 - R + Math.cos(a) * R, ys + Math.sin(a) * R]; });
  const left = right.slice(0, -1).reverse().map(([a, b]) => [-a, b]);
  return [[-w / 2, y0], [w / 2, y0], ...right, ...left].map(([a, b]) => [a + x, b]);
}
export const apexOf = (w, ys, sharp = 1) => ys + Math.sqrt((w * sharp) ** 2 - (w * sharp - w / 2) ** 2);
export const circle = (r, x, y, n = 20) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r]);

// Cosmos' shipyard, for masons: openings with deep sides, mouldings that follow a line, rows of things.
export class Mason extends Yard {
  // The sides of an opening between two outlines with as many points each: `back` at depth zb, `front` at zf.
  reveal(back, front, zb, zf, { solid = false } = {}) {
    if (!solid && !this.full) return this;
    let run = 0;
    for (let i = 0; i < back.length; i++) {
      const j = (i + 1) % back.length, a = back[i], b = back[j], c = front[i], d = front[j], w = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (w < 1e-3) continue;
      this.quad([[c[0], c[1], zf], [d[0], d[1], zf], [b[0], b[1], zb], [a[0], a[1], zb]], [[0, run], [0, run + w], [zf - zb, run + w], [zf - zb, run]], { solid });
      run += w;
    }
    return this;
  }

  // A round moulding along a flat line at depth z.
  bead(points, z, r, { n = 6, closed = false } = {}) {
    if (!this.full) return this;
    const line = closed ? [...points, points[0]] : points;
    return this.tube(line.map(([x, y]) => [x, y, z]), r, n);
  }

  // The same thing `count` times from one place to another.
  row(count, from, to, build) {
    for (let i = 0; i < count; i++) { const t = count > 1 ? i / (count - 1) : 0.5; build(this, from + (to - from) * t, i); }
    return this;
  }

  // A cog lying flat, its teeth round the rim: `spokes` arms to a hub.
  cog(R, teeth, thick, { spokes = 6, rim = 0.16, hub = 0.18, solid = false } = {}) {
    if (solid) this.ghost((k) => k.turned([[R, -thick / 2], [R, thick / 2]], 14, { solid: true }).cap(Array.from({ length: 14 }, (_, i) => [Math.cos((-i / 14) * TAU) * R, Math.sin((-i / 14) * TAU) * R]), thick / 2).cap(Array.from({ length: 14 }, (_, i) => [Math.cos((-i / 14) * TAU) * R, Math.sin((-i / 14) * TAU) * R]), -thick / 2, { up: false }));
    if (!this.full) return this;
    const y0 = -thick / 2, y1 = thick / 2, step = TAU / teeth, inner = R * (1 - rim), root = R * 0.955, polar = (r, a) => [Math.cos(a) * r, -Math.sin(a) * r], v = (r, a, y) => { const [x, z] = polar(r, a); return [x, y, z]; };
    for (let i = 0; i < teeth; i++) {
      const a = i * step, cut = [[root, a], [root, a + step * 0.28], [R, a + step * 0.40], [R, a + step * 0.78], [root, a + step * 0.90], [root, a + step]];
      for (let k = 0; k < 5; k++) {
        const [r0, a0] = cut[k], [r1, a1] = cut[k + 1];
        if (a1 - a0 < 1e-5) continue;
        this.face(v(r0, a0, y0), v(r1, a1, y0), v(r1, a1, y1), v(r0, a0, y1));
        for (const [y, up] of [[y1, true], [y0, false]]) { const q = [v(inner, a0, y), v(r0, a0, y), v(r1, a1, y), v(inner, a1, y)]; this.face(...(up ? q : [...q].reverse())); }
      }
      this.face(v(inner, a + step, y0), v(inner, a, y0), v(inner, a, y1), v(inner, a + step, y1));
    }
    const t = thick * 0.34;
    for (const s of [-1, 1]) this.turned([[inner + 0.02, s * y1 * 0.4], [inner * 0.985, s * y1 * 1.12], [inner * 0.94, s * y1 * 1.12], [inner * 0.93, 0]].map(([r, y]) => [r, y]).sort((p, q) => p[1] - q[1]), Math.min(64, teeth * 2));
    for (let i = 0; i < spokes; i++) this.at(0, 0, 0, (i / spokes) * TAU, (k) => {
      const w0 = R * 0.075, w1 = R * 0.045, a = R * hub * 0.8, b = inner * 0.97;
      for (const s of [-1, 1]) { const q = [[a, s * t, w0], [b, s * t, w1], [b, s * t, -w1], [a, s * t, -w0]]; k.face(...(s > 0 ? q : [...q].reverse())); }
      k.face([a, -t, w0], [b, -t, w1], [b, t, w1], [a, t, w0]).face([b, -t, -w1], [a, -t, -w0], [a, t, -w0], [b, t, -w1]);
    });
    this.turned([[R * hub * 0.4, y0 * 1.9], [R * hub, y0 * 1.6], [R * hub, y1 * 1.6], [R * hub * 0.62, y1 * 1.9], [R * hub * 0.55, y1 * 2.6], [0, y1 * 2.6]], 24);
    this.turned([[0, y0 * 2.6], [R * hub * 0.55, y0 * 2.6], [R * hub * 0.62, y0 * 1.9]], 24);
    return this;
  }
}

export const turnedBy = (yaw) => new Matrix4().makeRotationY(yaw);
export { TAU, V };
