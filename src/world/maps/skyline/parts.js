import { AMBER, CYAN, K, MAGENTA, WARM, ngon, rect, shift } from './kit.js';

export const PALE = [0.27, 0.27, 0.28], CONC = [0.17, 0.175, 0.19], DARK = [0.065, 0.07, 0.085], RUST = [0.22, 0.135, 0.095], TEAL = [0.095, 0.14, 0.15], SAND = [0.25, 0.21, 0.17];
export const FLOOR = 3.2;
export const hash = (v) => { const s = Math.sin(v * 91.7) * 43758.5; return s - Math.floor(s); };

export const homes = (k, tint = CONC, seed = 0, w = 2.3) => k.use(K.WINDOW, { w, h: FLOOR, tint, seed });
export const offices = (k, tint = DARK, seed = 0, w = 1.5) => k.use(K.GLASS, { w, h: FLOOR * 1.25, tint, seed });
export const plain = (k, tint = CONC) => k.use(K.CONCRETE, { tint });
export const metal = (k, tint = DARK) => k.use(K.METAL, { tint });
export const neon = (k, slot, gain = 1.5) => k.use(K.NEON, { slot, w: gain });
export const lit = (k, o) => k.use(K.LIT, { h: 4, ...o });
export const roof = (k, tint = [0.10, 0.104, 0.115]) => k.use(K.ROOF, { tint });

const swell = (pts, out) => pts.map(([x, z]) => { const l = Math.hypot(x, z) || 1; return [x * (1 + out / l), z * (1 + out / l)]; });

export function ledge(k, pts, y, h, out, tint = CONC) {
  const big = swell(pts, out);
  plain(k, tint).prism(big, y, y + h, { solid: false }).cap(big, y + h, { solid: false }).cap(big, y, { up: false, solid: false });
}

export function tubeRing(k, pts, y, slot, gain = 1.4, r = 0.22, out = 0.35) {
  neon(k, slot, gain);
  const big = swell(pts, out);
  big.forEach(([x, z], i) => { const [a, b] = big[(i + 1) % big.length]; k.bar([x, y, z], [a, y, b], r); });
}

// Upright blades on every face, the ribs that give glass its depth.
export function fins(k, pts, y0, y1, step, out, tint = PALE, t = 0.09) {
  if (!k.detail) return;
  metal(k, tint);
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len / step)), x = (b[0] - a[0]) / len, z = (b[1] - a[1]) / len;
    for (let j = 0; j < n; j++) {
      const s = ((j + 0.5) * len) / n, px = a[0] + x * s, pz = a[1] + z * s, ox = -z * out, oz = x * out, l = [px - x * t, pz - z * t], r = [px + x * t, pz + z * t];
      k.wall(l[0] + ox, l[1] + oz, r[0] + ox, r[1] + oz, y0, y1).wall(l[0], l[1], l[0] + ox, l[1] + oz, y0, y1).wall(r[0] + ox, r[1] + oz, r[0], r[1], y0, y1);
    }
  });
}

// Floor edges that stick out, one per step.
export function slabs(k, pts, y0, y1, step, out, h = 0.4, tint = PALE) {
  if (!k.detail) return;
  const big = swell(pts, out);
  plain(k, tint);
  for (let y = y1; y > y0; y -= step) k.prism(big, y - h, y, { solid: false }).cap(big, y, { solid: false }).cap(big, y - h, { up: false, solid: false });
}

export function railing(k, pts, y, h = 1.1, step = 3) {
  if (!k.detail) return;
  metal(k, PALE);
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    k.bar([a[0], y + h, a[1]], [b[0], y + h, b[1]], 0.05).bar([a[0], y + h * 0.5, a[1]], [b[0], y + h * 0.5, b[1]], 0.035);
    for (let j = 0; j < n; j++) { const x = a[0] + ((b[0] - a[0]) * j) / n, z = a[1] + ((b[1] - a[1]) * j) / n; k.bar([x, y, z], [x, y + h, z], 0.05); }
  });
}

export function mast(k, x, y, z, h, r = 0.5) {
  metal(k).bar([x, y, z], [x, y + h * 0.6, z], r).bar([x, y + h * 0.6, z], [x, y + h, z], r * 0.45);
  if (k.detail) {
    for (let i = 1; i < 4; i++) k.bar([x - 1.6 / i, y + h * (0.2 + i * 0.17), z], [x + 1.6 / i, y + h * (0.2 + i * 0.17), z], 0.09);
    metal(k, PALE); for (const a of [0.5, 2.6, 4.7]) k.bar([x, y + h * 0.55, z], [x + Math.cos(a) * h * 0.2, y, z + Math.sin(a) * h * 0.2], 0.035);
    k.box(x + r + 0.3, y + h * 0.42, z, 0.35, 1.7, 0.5, { bottom: true }).box(x - r - 0.3, y + h * 0.48, z, 0.35, 1.7, 0.5, { bottom: true });
  }
  k.use(K.NEON, { tint: [1, 0.34, 0.10], w: 2.6 }).box(x, y + h, z, 0.5, 0.6, 0.5);
  k.lamp(x, y + h + 0.3, z, 7, AMBER, 1.0, 2.2 + (h % 1.7));
}

export function ladder(k, x, y0, y1, z) {
  if (!k.detail) return;
  metal(k, PALE).bar([x - 0.28, y0, z], [x - 0.28, y1 + 0.9, z], 0.035).bar([x + 0.28, y0, z], [x + 0.28, y1 + 0.9, z], 0.035);
  for (let y = y0 + 0.4; y < y1; y += 0.45) k.quad([[x - 0.28, y, z + 0.02], [x + 0.28, y, z + 0.02], [x + 0.28, y + 0.06, z + 0.02], [x - 0.28, y + 0.06, z + 0.02]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
}

// A door somebody left the light on over: the size that makes the rest look big.
export function door(k, x, y, z, w = 1.1) {
  metal(k, TEAL).box(x, y, z + 0.03, w, 2.1, 0.08);
  metal(k, PALE).box(x, y + 2.1, z + 0.25, w + 0.7, 0.1, 0.6, { bottom: true });
  lit(k, { slot: WARM, w: 2 }).box(x, y + 2.3, z + 0.12, 0.5, 0.16, 0.2, { bottom: true });
  k.lamp(x, y + 2.2, z + 0.9, 6, WARM, 0.55);
}

export function dish(k, x, y, z, r, yaw, lean = 0.6) {
  if (!k.detail) return;
  metal(k, PALE).bar([x, y, z], [x, y + r * 1.1, z], 0.07);
  const c = [x, y + r * 1.1, z], f = [Math.sin(yaw) * Math.cos(lean), Math.sin(lean), Math.cos(yaw) * Math.cos(lean)], s = [Math.cos(yaw), 0, -Math.sin(yaw)], u = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]];
  const p = (a, q, d) => c.map((v, i) => v + (s[i] * Math.cos(a) + u[i] * Math.sin(a)) * q + f[i] * d);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2, q = [p(a, r * 0.1, 0), p(b, r * 0.1, 0), p(b, r, r * 0.35), p(a, r, r * 0.35)], uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    k.quad(q, uv).quad([...q].reverse(), uv);
  }
  k.bar(c, p(0, 0, r * 0.8), 0.04);
}

// Extractor on a box, seen on every roof.
export function fan(k, x, y, z, s = 1.6, tint = PALE) {
  metal(k, tint).box(x, y + 0.3, z, s * 1.9, s * 0.7, s * 1.9);
  if (!k.detail) return;
  metal(k, DARK).box(x - s * 0.7, y, z, 0.2, 0.3, s * 1.7).box(x + s * 0.7, y, z, 0.2, 0.3, s * 1.7);
  const p = shift(ngon(s * 0.78, 10), x, z); metal(k, tint).prism(p, y + s * 0.7 + 0.3, y + s * 0.7 + 0.75, { solid: false, smooth: true });
  metal(k, [0.015, 0.016, 0.018]).cap(p, y + s * 0.7 + 0.45, { solid: false }); metal(k, DARK).box(x, y + s * 0.7 + 0.48, z, s * 1.4, 0.06, 0.16).box(x, y + s * 0.7 + 0.48, z, 0.16, 0.06, s * 1.4);
}

export function tank(k, x, y, z, r = 2.4, tint = RUST) {
  const p = shift(ngon(r, 14), x, z);
  metal(k, tint).prism(p, y + 2.6, y + 2.6 + r * 2, { smooth: true, solid: false }).prism(shift(ngon(r * 1.05, 14), x, z), y + 2.6 + r * 2, y + 3.4 + r * 2.5, { to: shift(ngon(r * 0.08, 14), x, z), solid: false }).cap(p, y + 2.6, { up: false, solid: false });
  metal(k); for (const [a, b] of rect(r * 1.3, r * 1.3)) k.bar([x + a, y, z + b], [x + a, y + 2.7, z + b], 0.13);
  if (!k.detail) return;
  for (const h of [0.4, 1, 1.6]) { const q = shift(ngon(r * 1.012, 14), x, z); q.forEach(([a, b], i) => { const [c, d] = q[(i + 1) % 14]; k.bar([a, y + 2.6 + r * h, b], [c, y + 2.6 + r * h, d], 0.05); }); }
  k.bar([x - r * 0.65, y + 0.2, z - r * 0.65], [x + r * 0.65, y + 2.4, z - r * 0.65], 0.06).bar([x - r * 0.65, y + 0.2, z + r * 0.65], [x + r * 0.65, y + 2.4, z + r * 0.65], 0.06);
}

export function duct(k, pts, s = 0.7, tint = PALE) {
  if (!k.detail) return;
  metal(k, tint);
  for (let i = 0; i < pts.length - 1; i++) k.bar(pts[i], pts[i + 1], s);
}

// Everything that makes a flat roof look used. The plan is random, the parts are not.
export function rooftop(k, r, w, d, y, { x = 0, z = 0, tall = 1, masts = 1, water = 0.5, house = true } = {}) {
  roof(k).cap(shift(rect(w, d), x, z), y);
  plain(k, CONC);
  for (const [cx, cz, sx, sz] of [[0, d / 2 - 0.25, w, 0.5], [0, -d / 2 + 0.25, w, 0.5], [w / 2 - 0.25, 0, 0.5, d - 1], [-w / 2 + 0.25, 0, 0.5, d - 1]]) k.box(x + cx, y, z + cz, sx, 0.8, sz);
  railing(k, shift(rect(w - 0.5, d - 0.5), x, z), y + 0.8, 0.6, 3.4);
  const bx = x + r.range(-0.2, 0.2) * w, bz = z + r.range(-0.15, 0.15) * d, bw = Math.min(16, w * r.range(0.26, 0.42)), bd = Math.min(12, d * r.range(0.3, 0.45)), bh = r.range(4.5, 8) * tall;
  if (house) {
    plain(k).prism(shift(rect(bw, bd), bx, bz), y, y + bh); roof(k).cap(shift(rect(bw, bd), bx, bz), y + bh);
    if (masts) mast(k, bx + bw * 0.3, y + bh, bz, r.range(12, 26) * tall);
    if (k.detail) {
      door(k, bx - bw * 0.25, y, bz + bd / 2); ladder(k, bx + bw * 0.3, y, y + bh, bz + bd / 2 + 0.2); railing(k, shift(rect(bw, bd), bx, bz), y + bh, 1, 2.4);
      metal(k, DARK); for (let i = 0; i < 4; i++) k.box(bx + bw / 2 + 0.1, y + 1 + i * 0.75, bz, 0.2, 0.5, bd * 0.6, { bottom: true });
      if (masts > 1) mast(k, bx - bw * 0.35, y + bh, bz + bd * 0.2, r.range(6, 13) * tall, 0.22);
      dish(k, bx - bw * 0.1, y + bh, bz - bd * 0.2, 1.3, r() * 6);
    }
  }
  if (!k.detail) return;
  const busy = [[bx, bz, house ? bw / 2 + 2.2 : 0, house ? bd / 2 + 2.6 : 0]];
  const seat = (a, b) => { for (let t = 0; t < 12; t++) { const px = x + r.range(-0.5, 0.5) * (w - a - 2.4), pz = z + r.range(-0.5, 0.5) * (d - b - 2.4); if (busy.every(([u, v, p, q]) => Math.abs(px - u) > p + a / 2 || Math.abs(pz - v) > q + b / 2)) { busy.push([px, pz, a / 2 + 0.5, b / 2 + 0.5]); return [px, pz]; } } return null; };
  if (r() < water) { const q = seat(5, 5); if (q) tank(k, q[0], y, q[1], r.range(1.8, 2.5), r() < 0.5 ? RUST : SAND); }
  const area = Math.min(1.6, (w * d) / 900), n = Math.round(6 * area);
  for (let i = 0; i < n; i++) { const s = r.range(1.0, 1.9), q = seat(s * 4.2, s * 2); if (q) { fan(k, q[0] - s * 1.05, y, q[1], s); fan(k, q[0] + s * 1.05, y, q[1], s); } }
  for (let i = 0; i < Math.round(3 * area); i++) { const q = seat(4.4, 2.2); if (q) { metal(k, r() < 0.5 ? TEAL : PALE).box(q[0], y + 0.35, q[1], 4.2, 1.9, 1.9); metal(k, DARK).box(q[0], y + 0.9, q[1] + 0.96, 3.4, 0.9, 0.08); duct(k, [[q[0], y + 1.2, q[1]], [q[0], y + 1.2, bz], [bx, y + 1.2, bz]], 0.36); } }
  for (let i = 0; i < 3; i++) { const q = seat(1.4, 1.4); if (q) dish(k, q[0], y, q[1], r.range(0.7, 1.2), r() * 6); }
  for (let i = 0; i < Math.round(5 * area); i++) { const q = seat(0.9, 0.9); if (q) metal(k, PALE).prism(shift(ngon(0.28, 8), q[0], q[1]), y, y + 1.3, { smooth: true, solid: false }).prism(shift(ngon(0.5, 8), q[0], q[1]), y + 1.3, y + 1.7, { to: shift(ngon(0.1, 8), q[0], q[1]), solid: false }); }
  const q = seat(5, 3); if (q) { plain(k, PALE).box(q[0], y, q[1], 5, 0.5, 3); lit(k, { tint: [1, 0.84, 0.62], w: 0.8, h: 3 }).cap(shift(rect(4.4, 2.4), q[0], q[1]), y + 0.56, { solid: false }); k.lamp(q[0], y + 1.6, q[1], 7, WARM, 0.35); }
  metal(k, RUST).tube([[bx + bw / 2, y + 0.5, bz], [x + w * 0.44, y + 0.5, bz], [x + w * 0.44, y + 0.5, z + d * 0.42]], 0.16).tube([[bx + bw / 2, y + 0.5, bz + 0.5], [x + w * 0.42, y + 0.5, bz + 0.5], [x + w * 0.42, y + 0.5, z - d * 0.42]], 0.11);
}

// Upright sign standing out from a wall. The wall is at the origin and faces +z.
export function blade(k, x, y, z, yaw, h, w, slot, seed, out = 1.4) {
  k.at(x, 0, z, yaw + Math.PI / 2, () => {
    const cx = -(out + w / 2), rows = Math.max(2, Math.round(h / w));
    metal(k).box(cx, y, 0, w + 0.7, h, 0.7, { bottom: true });
    if (k.detail) { metal(k, PALE); for (const t of [0.12, 0.38, 0.62, 0.88]) k.bar([0, y + h * t, 0], [-out, y + h * t, 0], 0.14).bar([0, y + h * t + 1.6, 0], [-out, y + h * t, 0], 0.06); k.bar([0.1, y, 0.5], [0.1, y + h, 0.5], 0.07); }
    k.use(K.SIGN, { slot, w: 1.2, seed }).panel(cx, y + 0.3, 0.42, w, h - 0.6, 1, rows, false);
    k.at(0, 0, 0, Math.PI, () => k.panel(-cx, y + 0.3, 0.42, w, h - 0.6, 1, rows, false));
    const n = Math.ceil(h / 12); for (let i = 0; i < n; i++) k.lamp(cx, y + (i + 0.5) * (h / n), 0, 9 + w * 1.4, slot, 0.42);
  });
}

export function wideSign(k, x, y, z, yaw, w, h, slot, seed) {
  k.at(x, 0, z, yaw, () => {
    metal(k).box(0, y - 0.3, 0.5, w + 0.8, h + 0.6, 0.8, { bottom: true });
    k.use(K.SIGN, { slot, w: 1.15, seed }).panel(0, y, 0.95, w, h, Math.round(w / h), 1, false);
    if (k.detail) { metal(k, PALE); for (const s of [-0.4, 0, 0.4]) { k.bar([s * w, y + h + 0.3, 0.5], [s * w, y + h + 1.2, 2.2], 0.06); lit(k, { slot: WARM, w: 1.6 }).box(s * w, y + h + 1.1, 2.2, 0.9, 0.12, 0.25, { bottom: true }); metal(k, PALE); } }
    k.lamp(0, y + h / 2, 2, w * 0.75, slot, 0.42);
  });
}

export function screen(k, x, y, z, yaw, w, h, seed, slot = MAGENTA) {
  k.at(x, 0, z, yaw, () => {
    metal(k).box(0, y - 0.8, 0.35, w + 1.6, h + 1.6, 1.1, { bottom: true });
    k.use(K.SCREEN, { w, h, seed }).panel(0, y, 0.95, w, h, w, h, false);
    if (k.detail) { metal(k, PALE).box(0, y - 2, 1, w + 2, 0.15, 1.8, { bottom: true }); railing(k, [[-w / 2 - 1, 1.9], [w / 2 + 1, 1.9], [w / 2 + 1, 0.1], [-w / 2 - 1, 0.1]], y - 1.85, 0.9, 3); }
    k.lamp(0, y + h / 2, 3, Math.max(w, h) * 0.62, slot, 0.30);
  });
}

// Things people have hung on a wall that faces +z: coolers, pipes, vents, balconies, small signs, lamps.
export function dressWall(k, r, w, y0, y1, z, { cell = 2.3, balconies = 2, coolers = 60, pipes = 3, signs = 2, stairs = 0, lights = 6 } = {}) {
  if (!k.detail) return;
  const cells = Math.max(1, Math.round(w / cell)), step = w / cells, col = () => (r.int(1, cells - 2) + 0.5) * step - w / 2, level = (a, b) => Math.floor(r.range(a, b) / FLOOR) * FLOOR;
  for (let i = 0; i < balconies; i++) {
    const x = col() + step / 2, n = r.int(9, 26), bw = step * 2 - 0.3, from = level(y0, Math.max(y0 + 1, y1 - n * FLOOR)), tint = r() < 0.5 ? PALE : SAND;
    for (let j = 0; j < n; j++) {
      const y = from + j * FLOOR;
      plain(k, tint).box(x, y - 0.18, z + 0.75, bw, 0.18, 1.5, { bottom: true });
      if (j % 5 === 3) metal(k, RUST).box(x - bw * 0.3, y, z + 0.5, 0.9, 1.5, 0.6);
      metal(k, j % 3 ? DARK : TEAL).box(x, y, z + 1.45, bw, 1.0, 0.06); k.box(x - bw / 2, y, z + 0.75, 0.06, 1.0, 1.4).box(x + bw / 2, y, z + 0.75, 0.06, 1.0, 1.4);
    }
  }
  for (let i = 0; i < coolers; i++) {
    const x = col() + step / 2, y = level(y0, y1) + 0.35;
    metal(k, r() < 0.65 ? PALE : SAND).box(x, y, z + 0.33, 0.95, 0.72, 0.5, { bottom: true });
    metal(k, [0.02, 0.02, 0.022]).quad([[x - 0.3, y + 0.1, z + 0.59], [x + 0.2, y + 0.1, z + 0.59], [x + 0.2, y + 0.6, z + 0.59], [x - 0.3, y + 0.6, z + 0.59]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  for (let i = 0; i < pipes; i++) {
    const x = col() + step / 2, q = r.range(0.12, 0.3), bend = level(y0 + 20, y1 - 4), off = r.sign() * step * r.int(1, 3);
    metal(k, r() < 0.5 ? RUST : PALE).tube([[x, y0 - 60, z + q + 0.15], [x, bend, z + q + 0.15], [x + off, bend + 1.2, z + q + 0.15], [x + off, y1 + 1.5, z + q + 0.15]], q);
    metal(k); for (let y = y0; y < y1; y += FLOOR * 3) k.box(y < bend ? x : x + off, y, z + q + 0.1, q * 2.6, 0.14, q * 2 + 0.2, { bottom: true });
  }
  for (let i = 0; i < 4; i++) { const x = col(), y = level(y0, y1 - 8); metal(k, CONC).box(x, y, z + 0.5, step * 1.6, 2.4, 1.0, { bottom: true }); metal(k, DARK); for (let j = 0; j < 5; j++) k.box(x, y + 0.25 + j * 0.42, z + 1.02, step * 1.4, 0.2, 0.08, { bottom: true }); }
  for (let i = 0; i < signs; i++) blade(k, col() + step / 2, level(y0, y1 - 14), z, 0, r.range(7, 13), r.range(1.6, 2.6), [AMBER, MAGENTA, CYAN, WARM][r.int(0, 3)], r(), 0.7);
  for (let i = 0; i < lights; i++) { const x = col() + step / 2, y = level(y0, y1) + 2.6; metal(k).box(x, y, z + 0.25, 0.4, 0.2, 0.5); lit(k, { slot: WARM, w: 2.2 }).box(x, y - 0.12, z + 0.4, 0.34, 0.1, 0.24, { bottom: true }); k.lamp(x, y - 0.8, z + 0.9, 6, WARM, 0.5); }
  for (let i = 0; i < stairs; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (w / 2 - 3.4), top = y1 - 1;
    metal(k, RUST);
    for (let y = level(y0, y0 + 20), j = 0; y < top; y += FLOOR, j++) {
      k.box(x, y, z + 0.8, 5.2, 0.1, 1.3, { bottom: true }).bar([x - 2.6, y + 1, z + 1.4], [x + 2.6, y + 1, z + 1.4], 0.04);
      const s = j % 2 ? 1 : -1; if (y + FLOOR < top) k.quad([[x - s * 2, y, z + 1.05], [x - s * 2, y, z + 0.45], [x + s * 2, y + FLOOR, z + 0.45], [x + s * 2, y + FLOOR, z + 1.05]], [[0, 0], [1, 0], [1, 5], [0, 5]]).quad([[x - s * 2, y, z + 0.45], [x - s * 2, y, z + 1.05], [x + s * 2, y + FLOOR, z + 1.05], [x + s * 2, y + FLOOR, z + 0.45]], [[0, 0], [1, 0], [1, 5], [0, 5]]);
      for (const e of [-2.6, 2.6]) k.bar([x + e, y, z + 1.4], [x + e, y + FLOOR, z + 1.4], 0.05);
    }
  }
}
// The same walls all round a block.
export function dress(k, r, w, d, y0, y1, o = {}) {
  if (!k.detail) return;
  for (let i = 0; i < 4; i++) { const wide = i % 2 ? d : w, deep = i % 2 ? w : d; if (o.only && !o.only.includes(i)) continue; k.at(o.x ?? 0, 0, o.z ?? 0, (i * Math.PI) / 2, () => dressWall(k, r, wide, y0, y1, deep / 2, { ...o, coolers: Math.round(((o.coolers ?? 60) * wide) / w) })); }
}

// Touchable but never drawn, for shapes too busy to collide with.
export function solidOnly(k, build) {
  const { full } = k;
  k.full = false;
  build();
  k.full = full;
}

export function crane(k, x, y, z, h, yaw) {
  const steel = [0.42, 0.24, 0.05];
  k.at(x, y, z, yaw, () => {
    metal(k, steel);
    for (const [a, b] of rect(2.4, 2.4)) k.bar([a, 0, b], [a, h, b], 0.16);
    if (k.detail) for (let i = 0; i < h - 3; i += 3) { k.bar([-1.2, i, 1.2], [1.2, i + 3, 1.2], 0.09).bar([1.2, i, -1.2], [-1.2, i + 3, -1.2], 0.09).bar([1.2, i, 1.2], [1.2, i + 3, -1.2], 0.09).bar([-1.2, i, -1.2], [-1.2, i + 3, 1.2], 0.09); }
    k.box(0, h, 0, 3.4, 3, 3.4); k.bar([0, h + 3, 0], [0, h + 11, 0], 0.4); lit(k, { tint: [0.7, 0.85, 1], w: 0.7 }).box(0, h + 0.8, 1.75, 2.6, 1.4, 0.1);
    metal(k, steel); for (const [a, b] of [[-0.9, 0], [0.9, 0], [0, 1.8]]) k.bar([a, h + 3 + b, -16], [a, h + 3 + b * 0.6, 46], 0.15);
    if (k.detail) for (let i = -14; i < 44; i += 3) k.bar([-0.9, h + 3, i], [0, h + 4.6, i + 1.5], 0.07).bar([0.9, h + 3, i], [0, h + 4.6, i + 1.5], 0.07).bar([-0.9, h + 3, i], [0.9, h + 3, i + 3], 0.07);
    k.bar([0, h + 11, 0], [0, h + 4.6, 34], 0.07).bar([0, h + 11, 0], [0, h + 4.6, -14], 0.07); plain(k, CONC).box(0, h + 0.4, -14, 3, 3.4, 4, { bottom: true });
    metal(k).bar([0, h + 3, 30], [0, h - 16, 30], 0.05).box(0, h - 17.4, 30, 1.4, 1.4, 1.4, { bottom: true }); k.use(K.NEON, { tint: [1, 0.34, 0.1], w: 2.4 }).box(0, h + 4.6, 45.6, 0.5, 0.5, 0.5, { bottom: true });
    k.lamp(0, h + 4.8, 45.6, 7, AMBER, 1.2, 1.7); k.lamp(0, h + 11, 0, 7, AMBER, 1.2, 1.9);
  });
}
