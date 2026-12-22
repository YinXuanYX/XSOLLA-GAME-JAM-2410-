import { rng } from '../../../core/noise.js';
import { AMBER, CYAN, K, Kit, MAGENTA, WARM, chamfer, ngon, rect, scale, shift } from './kit.js';

const PALE = [0.27, 0.27, 0.28], CONC = [0.17, 0.175, 0.19], DARK = [0.065, 0.07, 0.085], RUST = [0.22, 0.135, 0.095], TEAL = [0.095, 0.14, 0.15], SAND = [0.25, 0.21, 0.17];
const FLOOR = 3.2;

const homes = (k, tint = CONC, seed = 0, w = 2.3) => k.use(K.WINDOW, { w, h: FLOOR, tint, seed });
const offices = (k, tint = DARK, seed = 0, w = 1.5) => k.use(K.GLASS, { w, h: FLOOR * 1.25, tint, seed });
const plain = (k, tint = CONC) => k.use(K.CONCRETE, { tint });
const metal = (k, tint = DARK) => k.use(K.METAL, { tint });
const neon = (k, slot, gain = 1.5) => k.use(K.NEON, { slot, w: gain });
const lit = (k, o) => k.use(K.LIT, { h: 4, ...o });
const roof = (k, tint = [0.15, 0.155, 0.17]) => k.use(K.ROOF, { tint });

function ledge(k, pts, y, h, out, tint = CONC) {
  const big = pts.map(([x, z]) => { const l = Math.hypot(x, z); return [x * (1 + out / l), z * (1 + out / l)]; });
  plain(k, tint).prism(big, y, y + h, { solid: false }).cap(big, y + h, { solid: false }).cap(big, y, { up: false, solid: false });
}

function tubeRing(k, pts, y, slot, gain = 1.4, r = 0.22, out = 0.35) {
  neon(k, slot, gain);
  const big = pts.map(([x, z]) => { const l = Math.hypot(x, z); return [x * (1 + out / l), z * (1 + out / l)]; });
  big.forEach(([x, z], i) => { const [a, b] = big[(i + 1) % big.length]; k.bar([x, y, z], [a, y, b], r); });
}

function mast(k, x, y, z, h, r = 0.5) {
  metal(k).bar([x, y, z], [x, y + h * 0.6, z], r).bar([x, y + h * 0.6, z], [x, y + h, z], r * 0.45);
  if (k.detail) for (let i = 1; i < 4; i++) k.bar([x - 1.6 / i, y + h * (0.2 + i * 0.17), z], [x + 1.6 / i, y + h * (0.2 + i * 0.17), z], 0.09);
  neon(k, 0, 2.2).use(K.NEON, { tint: [1, 0.34, 0.10], w: 2.6 }).box(x, y + h, z, 0.5, 0.6, 0.5);
  k.lamp(x, y + h + 0.3, z, 7, AMBER, 1.3, 2.2 + (h % 1.7));
}

// Everything that makes a flat roof look used.
function rooftop(k, r, w, d, y, { x = 0, z = 0, tall = 1, masts = 1, tank = 0.5 } = {}) {
  roof(k).cap(shift(rect(w, d), x, z), y);
  plain(k, DARK);
  for (const [cx, cz, sx, sz] of [[0, d / 2 - 0.3, w, 0.6], [0, -d / 2 + 0.3, w, 0.6], [w / 2 - 0.3, 0, 0.6, d - 1.2], [-w / 2 + 0.3, 0, 0.6, d - 1.2]]) k.box(x + cx, y, z + cz, sx, 1.3, sz);
  const bx = x + r.range(-0.2, 0.2) * w, bz = z + r.range(-0.15, 0.15) * d, bw = w * r.range(0.26, 0.42), bd = d * r.range(0.3, 0.45), bh = r.range(5, 9) * tall;
  plain(k).prism(shift(rect(bw, bd), bx, bz), y, y + bh); roof(k).cap(shift(rect(bw, bd), bx, bz), y + bh);
  if (masts) mast(k, bx + bw * 0.3, y + bh, bz, r.range(12, 30) * tall);
  if (!k.detail) return;
  if (masts > 1) mast(k, bx - bw * 0.35, y + bh, bz + bd * 0.2, r.range(7, 16) * tall, 0.3);
  for (let i = 0; i < 7; i++) {
    const px = x + r.range(-0.42, 0.42) * w, pz = z + r.range(-0.42, 0.42) * d;
    if (Math.abs(px - bx) < bw / 2 + 2 && Math.abs(pz - bz) < bd / 2 + 2) continue;
    metal(k, r() < 0.5 ? CONC : DARK).box(px, y + 0.4, pz, r.range(2.2, 4.6), r.range(1.4, 2.6), r.range(1.8, 3.4));
  }
  if (r() < tank) {
    const tx = x - Math.sign(bx - x || 1) * w * 0.3, tz = z + r.sign() * d * 0.28;
    metal(k, RUST).prism(shift(ngon(2.6, 10), tx, tz), y + 3, y + 8.4, { smooth: true, solid: false }).prism(shift(ngon(2.7, 10), tx, tz), y + 8.4, y + 10, { to: shift(ngon(0.2, 10), tx, tz), solid: false });
    metal(k); for (const [a, b] of rect(3.6, 3.6)) k.bar([tx + a, y, tz + b], [tx + a, y + 3.2, tz + b], 0.16);
  }
  metal(k, RUST).tube([[bx + bw / 2, y + 1.2, bz], [x + w * 0.42, y + 1.2, bz], [x + w * 0.42, y + 1.2, z + d * 0.4]], 0.45);
  lit(k, { slot: WARM, w: 1.1 }).box(bx, y + 2.6, bz + bd / 2 + 0.06, 1.6, 0.35, 0.12);
  k.lamp(bx, y + 2.6, bz + bd / 2 + 0.6, 5, WARM, 0.5);
}

// Upright sign standing out from a wall. The wall is at the origin and faces +z.
function blade(k, x, y, z, yaw, h, w, slot, seed, out = 1.4) {
  k.at(x, 0, z, yaw + Math.PI / 2, () => {
    const cx = -(out + w / 2), rows = Math.max(2, Math.round(h / w));
    metal(k).box(cx, y, 0, w + 0.7, h, 0.7, { bottom: true });
    for (const t of [0.12, 0.5, 0.88]) k.bar([0, y + h * t, 0], [-out, y + h * t, 0], 0.16);
    k.use(K.SIGN, { slot, w: 1.25, seed }).panel(cx, y + 0.3, 0.42, w, h - 0.6, 1, rows, false);
    k.at(0, 0, 0, Math.PI, () => k.panel(-cx, y + 0.3, 0.42, w, h - 0.6, 1, rows, false));
    neon(k, slot, 1.35);
    for (const s of [-1, 1]) k.bar([cx + s * (w / 2 + 0.35), y, 0], [cx + s * (w / 2 + 0.35), y + h, 0], 0.13);
    for (let i = 0; i < Math.ceil(h / 12); i++) k.lamp(cx, y + (i + 0.5) * (h / Math.ceil(h / 12)), 0, 9 + w * 1.4, slot, 0.42);
  });
}

function wideSign(k, x, y, z, yaw, w, h, slot, seed) {
  k.at(x, 0, z, yaw, () => {
    metal(k).box(0, y - 0.3, 0.5, w + 0.8, h + 0.6, 0.8, { bottom: true });
    k.use(K.SIGN, { slot, w: 1.2, seed }).panel(0, y, 0.95, w, h, Math.round(w / h), 1, false);
    k.lamp(0, y + h / 2, 2, w * 0.75, slot, 0.42);
  });
}

function screen(k, x, y, z, yaw, w, h, seed, slot = MAGENTA) {
  k.at(x, 0, z, yaw, () => {
    metal(k).box(0, y - 0.8, 0.35, w + 1.6, h + 1.6, 1.1, { bottom: true });
    k.use(K.SCREEN, { w, h, seed }).panel(0, y, 0.95, w, h, w, h, false);
    neon(k, slot, 1.1);
    for (const s of [-1, 1]) k.bar([s * (w / 2 + 0.8), y - 0.8, 1], [s * (w / 2 + 0.8), y + h + 0.8, 1], 0.14);
    k.lamp(0, y + h / 2, 3, Math.max(w, h) * 0.62, slot, 0.30);
  });
}

function boxes(k, r, w, y0, y1, z, count) {
  if (!k.detail) return;
  for (let i = 0; i < count; i++) {
    const x = (Math.floor(r() * (w / 3.1)) + 0.5) * 3.1 - w / 2, y = Math.floor(r.range(y0, y1) / FLOOR) * FLOOR + 0.1;
    metal(k, r() < 0.6 ? PALE : RUST).box(x, y, z + 0.35, 1.2, 0.8, 0.7, { bottom: true });
  }
}

// Towers stand on y = 0, deep under the smog, and are lowered until their roof is where the plan wants it.
export const TOWERS = {
  // Home block with balconies, air conditioners and a wall of signs.
  slab: { w: 46, d: 24, h: 300, draw(k, r, H) {
    homes(k, CONC).prism(rect(46, 24), 0, H, { skip: (i) => i % 2 });
    plain(k, SAND).prism(rect(46, 24), 0, H, { skip: (i) => !(i % 2) });
    for (const s of [-1, 1]) {
      plain(k, DARK).box(s * 23, 0, 0, 5, H + 6, 9, { solid: true });
      if (k.detail) { metal(k, RUST).tube([[s * 26, 0, 5.5], [s * 26, H - 8, 5.5]], 0.5); k.tube([[s * 25, 0, -6], [s * 25, H - 20, -6]], 0.35); }
    }
    if (k.detail) {
      plain(k, PALE);
      for (let y = FLOOR * 34; y < H; y += FLOOR) for (const s of [-1, 1]) for (const c of [-11.6, 11.6]) if (hash(y * s + c) > 0.12) k.box(c, y - 0.2, s * 12.8, 15.4, 0.32, 1.6, { bottom: true });
      boxes(k, r, 44, H * 0.45, H - 4, 12, 90); k.at(0, 0, 0, Math.PI, () => boxes(k, r, 44, H * 0.45, H - 4, 12, 90));
    }
    rooftop(k, r, 46, 24, H, { masts: 2, tank: 1 });
    blade(k, 24, H - 64, 12, 0, 40, 5, MAGENTA, 0.31); blade(k, -24, H - 48, 12, 0, 26, 4, AMBER, 0.72); blade(k, 24, H - 90, -12, Math.PI, 34, 4.4, CYAN, 0.55);
  } },
  // Office tower in three steps with lit corners and a glowing crown.
  glass: { w: 42, d: 42, h: 340, draw(k, r, H) {
    const a = chamfer(42, 42, 5), b = chamfer(34, 34, 5), c = chamfer(25, 25, 4);
    const steps = [[a, 0, H * 0.62], [b, H * 0.62, H * 0.86], [c, H * 0.86, H * 0.97]];
    for (const [pts, y0, y1] of steps) {
      offices(k).prism(pts, y0, y1);
      roof(k).cap(pts, y1);
      for (let y = y1 - 42; y > Math.max(y0, H * 0.35); y -= 50) ledge(k, pts, y, 5, 0.35, DARK);
      ledge(k, pts, y1 - 1, 2.2, 0.5, PALE);
      tubeRing(k, pts, y1 + 1.4, CYAN, 1.5, 0.2, 0.65);
    }
    neon(k, CYAN, 1.25);
    for (const [pts, y0, y1] of steps) for (const i of [0, 2, 4, 6]) { const [x, z] = pts[i], [p, q] = pts[(i + 7) % 8], m = [(x + p) / 2 * 1.012, (z + q) / 2 * 1.012]; k.bar([m[0], Math.max(y0, H * 0.4), m[1]], [m[0], y1, m[1]], 0.22); }
    const crown = chamfer(17, 17, 3);
    lit(k, { tint: [0.72, 0.86, 1.0], w: 0.62, h: 3 }).prism(crown, H * 0.97, H); roof(k).cap(crown, H);
    metal(k); for (const [x, z] of scale(crown, 1.12)) k.bar([x, H * 0.97, z], [x * 0.86, H + 9, z * 0.86], 0.35);
    mast(k, 0, H, 0, 46, 0.9);
    k.lamp(0, H * 0.985, 0, 30, CYAN, 0.30);
  } },
  // Eight sided, with fins and a dome.
  octo: { w: 42, d: 42, h: 320, draw(k, r, H) {
    const p = ngon(21, 8), q = ngon(17, 8), t = ngon(12.5, 8);
    offices(k, TEAL, 2, 1.7).prism(p, 0, H * 0.78); roof(k).cap(p, H * 0.78);
    offices(k, TEAL, 3, 1.7).prism(q, H * 0.78, H * 0.92); roof(k).cap(q, H * 0.92);
    plain(k, PALE); if (k.detail) p.forEach(([x, z]) => k.bar([x * 1.02, H * 0.25, z * 1.02], [x * 1.02, H * 0.80, z * 1.02], 0.8));
    ledge(k, p, H * 0.78 - 3, 4, 1.4, PALE); ledge(k, p, H * 0.55, 6, 0.5, DARK);
    tubeRing(k, p, H * 0.78 + 1.4, AMBER, 1.5, 0.24, 1.5); tubeRing(k, q, H * 0.92, AMBER, 1.5, 0.24, 0.6);
    lit(k, { slot: WARM, w: 0.75, h: 3 }).prism(t, H * 0.92, H * 0.95); metal(k, TEAL).prism(scale(t, 1.15), H * 0.95, H, { to: scale(t, 0.35), smooth: true }).cap(scale(t, 0.35), H);
    mast(k, 0, H, 0, 34, 0.7); k.lamp(0, H * 0.94, 0, 26, WARM, 0.35);
    if (k.detail) k.use(K.SIGN, { slot: AMBER, w: 1.1, seed: 0.41 }).prism(ngon(21.6, 8), H * 0.64, H * 0.64 + 6.4, { solid: false });
  } },
  // A heap of blocks at different heights with roof gardens and tanks.
  terrace: { w: 58, d: 44, h: 280, draw(k, r, H) {
    const parts = [[-14, 6, 30, 32, 1], [14, 10, 30, 24, 0.86], [10, -10, 38, 24, 0.94], [-20, -14, 18, 16, 0.78], [24, -4, 12, 20, 0.72]];
    parts.forEach(([x, z, w, d, t], i) => {
      const y = Math.round((H * t) / FLOOR) * FLOOR;
      (i % 2 ? homes(k, SAND, i, 2.1) : homes(k, CONC, i, 2.5)).prism(shift(rect(w, d), x, z), 0, y);
      rooftop(k, r, w, d, y, { x, z, masts: i === 0 ? 2 : 0, tank: 0.8, tall: 0.7 });
      if (k.detail) { plain(k, PALE); for (let f = y - FLOOR * 14; f < y; f += FLOOR * 2) k.box(x, f, z, w + 0.7, 0.5, d + 0.7, { bottom: true }); }
    });
    blade(k, 29, H * 0.55, 6, Math.PI / 2, 30, 4.4, CYAN, 0.83); wideSign(k, -14, H - 14, 22, 0, 24, 6, MAGENTA, 0.12);
    if (k.detail) boxes(k, r, 28, H * 0.5, H * 0.84, 22, 60);
    neon(k, WARM, 0.9); k.bar([-29, H * 0.78 + 1.6, -5], [-29, H * 0.78 + 1.6, -22], 0.14); k.bar([-1, H + 1.5, 22], [-29, H + 1.5, 22], 0.14);
  } },
  // Dark glass held by outside bracing, with a machine hall on top.
  brace: { w: 40, d: 40, h: 330, draw(k, r, H) {
    const p = rect(38, 38), top = H - 26, step = 58;
    offices(k, DARK, 5, 1.8).prism(p, 0, top); roof(k).cap(p, top);
    metal(k, PALE);
    for (let y = top; y > H * 0.2; y -= step) for (let s = 0; s < 4; s++) k.at(0, 0, 0, (s * Math.PI) / 2, () => {
      k.bar([-19.6, y, 19.7], [19.6, y - step, 19.7], 0.55).bar([19.6, y, 19.7], [-19.6, y - step, 19.7], 0.55).bar([-20, y, 19.7], [20, y, 19.7], 0.6);
    });
    for (const [x, z] of rect(39.6, 39.6)) k.bar([x, 0, z], [x, top + 14, z], 0.95);
    metal(k, DARK).prism(rect(34, 34), top, top + 14); roof(k).cap(rect(34, 34), top + 14);
    if (k.detail) for (let s = 0; s < 4; s++) k.at(0, 0, 0, (s * Math.PI) / 2, () => {
      metal(k, CONC); for (let i = -3; i <= 3; i++) k.box(i * 4.6, top + 2, 17.3, 3.4, 9, 0.8, { bottom: true });
      lit(k, { tint: [1, 0.42, 0.10], w: 0.9 }); k.box(0, top + 12.4, 17.3, 30, 0.4, 0.3, { bottom: true });
    });
    for (const s of [-1, 1]) { metal(k, RUST).prism(shift(ngon(3.4, 12), s * 8, 0), top + 14, H + 10, { smooth: true, to: shift(ngon(2.7, 12), s * 8, 0) }); neon(k, AMBER, 1.4); k.lamp(s * 8, H + 11, 0, 16, AMBER, 0.45); tubeRingAt(k, s * 8, 0, 2.9, H + 9, AMBER); }
    mast(k, 0, top + 14, -12, 40, 0.6);
    screen(k, 0, H - 84, 20.4, 0, 27, 40, 0.02);
  } },
  // Bolted-on living pods with round windows.
  capsule: { w: 30, d: 30, h: 250, draw(k, r, H) {
    const core = rect(16, 16);
    plain(k, DARK).prism(core, 0, H + 4); roof(k).cap(core, H + 4);
    if (!k.detail) { k.use(K.PORT, { w: 4.4, h: 4.2, tint: PALE }).prism(rect(25, 25), 0, H - 4); roof(k).cap(rect(25, 25), H - 4); } else {
      for (let s = 0; s < 4; s++) k.at(0, 0, 0, (s * Math.PI) / 2, () => {
        for (let y = H * 0.32; y < H - 4; y += 4.2) for (let i = 0; i < 3; i++) {
          if (r() < 0.10) continue;
          const out = r.range(3.2, 6.6), x = -6.6 + i * 4.8 + (s % 2 ? 0.8 : 0);
          k.use(K.PORT, { w: 4.4, h: 3.8, tint: r() < 0.16 ? RUST : PALE, seed: r() });
          k.quad([[x - 2.2, y, 8 + out], [x + 2.2, y, 8 + out], [x + 2.2, y + 3.8, 8 + out], [x - 2.2, y + 3.8, 8 + out]], [[0, 0], [4.4, 0], [4.4, 3.8], [0, 3.8]]);
          plain(k, PALE);
          for (const e of [-1, 1]) k.quad(e > 0 ? [[x + 2.2, y, 8 + out], [x + 2.2, y, 8], [x + 2.2, y + 3.8, 8], [x + 2.2, y + 3.8, 8 + out]] : [[x - 2.2, y, 8], [x - 2.2, y, 8 + out], [x - 2.2, y + 3.8, 8 + out], [x - 2.2, y + 3.8, 8]], [[0, 0], [out, 0], [out, 3.8], [0, 3.8]]);
          k.cap([[x - 2.2, 8 + out], [x + 2.2, 8 + out], [x + 2.2, 8], [x - 2.2, 8]], y + 3.8, { solid: false }).cap([[x - 2.2, 8 + out], [x + 2.2, 8 + out], [x + 2.2, 8], [x - 2.2, 8]], y, { up: false, solid: false });
        }
      });
      k.use(K.PORT, { w: 4.4, h: 4.2, tint: PALE }).prism(rect(25, 25), 0, H * 0.32);
    }
    solidOnly(k, () => k.prism(rect(26, 26), 0, H - 3).cap(rect(26, 26), H - 3));
    metal(k, RUST); for (const [x, z] of rect(15, 15)) k.tube([[x, H * 0.3, z], [x, H + 14, z]], 0.7);
    mast(k, 0, H + 4, 0, 26, 0.5); blade(k, 8, H - 40, 14, 0, 32, 4.2, AMBER, 0.24); neon(k, CYAN, 1.2); k.bar([-13, H - 60, 14.8], [-13, H - 6, 14.8], 0.16);
  } },
  // Round tower ringed with light, a landing pad hanging off one side.
  drum: { w: 40, d: 40, h: 310, draw(k, r, H) {
    const n = k.detail ? 28 : 14, p = ngon(19, n), q = ngon(15, n);
    offices(k, DARK, 8, 1.7).prism(p, 0, H * 0.88, { smooth: true }); roof(k).cap(p, H * 0.88);
    homes(k, PALE, 8, 2.2).prism(q, H * 0.88, H, { smooth: true }); roof(k).cap(q, H);
    for (let y = H * 0.88 - 1, i = 0; y > H * 0.3; y -= 28, i++) { ledge(k, p, y - 2, 2.6, 1.1, PALE); tubeRing(k, p, y - 0.7, i % 3 ? WARM : MAGENTA, i % 3 ? 0.8 : 1.6, 0.26, 1.25); }
    ledge(k, q, H - 1.5, 2.6, 0.7, DARK); mast(k, 5, H, -4, 30, 0.5); mast(k, -6, H, 3, 17, 0.35);
    const pad = shift(ngon(10, 16), 24, 0);
    k.use(K.DECK, { tint: [0.2, 0.21, 0.23], w: 10 }).cap(pad, H * 0.80); plain(k, DARK).cap(pad, H * 0.80 - 1.4, { up: false }).prism(pad, H * 0.80 - 1.4, H * 0.80);
    metal(k); k.bar([32, H * 0.80 - 1.4, 0], [18, H * 0.80 - 14, 0], 0.6); k.bar([24, H * 0.80 - 1.4, 7], [16, H * 0.80 - 12, 4], 0.4); k.bar([24, H * 0.80 - 1.4, -7], [16, H * 0.80 - 12, -4], 0.4);
    for (let i = 0; i < 8; i++) { const [x, z] = ngon(9.7, 8)[i]; k.use(K.NEON, { tint: [0.3, 1, 0.75], w: 1.4 }).box(24 + x, H * 0.80, z, 0.4, 0.35, 0.4); }
    k.lamp(24, H * 0.8 + 1, 0, 14, CYAN, 0.25);
  } },
  // One wall is a screen sixty metres high.
  screen: { w: 48, d: 22, h: 290, draw(k, r, H) {
    offices(k, DARK, 11, 1.6).prism(rect(48, 22), 0, H); rooftop(k, r, 48, 22, H, { masts: 2, tank: 0.3 });
    screen(k, 0, H - 72, 11.3, 0, 38, 62, 0.02); screen(k, 0, H - 60, -11.3, Math.PI, 36, 42, 0.09, CYAN);
    wideSign(k, 0, H + 2, 8, 0, 30, 6, AMBER, 0.77); metal(k); for (const x of [-12, 0, 12]) k.bar([x, H, 5], [x, H + 8, 8], 0.25);
    ledge(k, rect(48, 22), H - 104, 5, 0.6, PALE);
    k.use(K.SIGN, { slot: CYAN, w: 1.1, seed: 0.2 }); if (k.detail) k.prism(rect(49, 23), H - 98, H - 94, { solid: false });
  } },
  // Still being built: bare floors on top and a crane.
  frame: { w: 40, d: 34, h: 270, draw(k, r, H) {
    const p = rect(38, 32), top = Math.round((H - 62) / FLOOR) * FLOOR;
    offices(k, TEAL, 13, 1.9).prism(p, 0, top); roof(k).cap(p, top);
    const step = FLOOR * 1.6;
    for (let y = top, i = 0; y < H; y += step, i++) {
      plain(k, PALE).box(0, y + step - 0.6, 0, 38, 0.6, 32, { bottom: true, solid: true });
      for (const x of [-18, -6, 6, 18]) for (const z of [-15, 15]) k.bar([x, y, z], [x, y + step - 0.6, z], 0.5);
      if (k.detail && r() < 0.8) { const x = r.range(-14, 14); lit(k, { tint: [1, 0.72, 0.40], w: 1.5 }).box(x, y + step - 1.1, r.range(-10, 10), 5, 0.2, 0.3, { bottom: true }); if (i % 2) k.lamp(x, y + step - 1.5, 12, 9, WARM, 0.5); }
    }
    plain(k, DARK).prism(rect(9, 9), top, H + 8); roof(k).cap(rect(9, 9), H + 8);
    crane(k, -19, H - 20, 10, 62, 0.7);
    if (k.detail) { metal(k, [0.45, 0.24, 0.06]); for (let y = top; y < H - 6; y += 6) k.bar([19.6, y, -15], [19.6, y + 6, 15], 0.12).bar([19.6, y, 15], [19.6, y + 6, -15], 0.12); }
  } },
  // Thin mast with a lookout, for flying round.
  needle: { w: 16, d: 16, h: 330, draw(k, r, H) {
    const y = H - 62;
    plain(k, PALE).prism(ngon(6.4, 10), 0, y, { to: ngon(3.9, 10), smooth: true }).prism(ngon(3.2, 10), y + 12, H, { to: ngon(1.1, 10), smooth: true });
    metal(k, DARK).prism(ngon(4.2, 20), y - 7, y, { to: ngon(12.5, 20), smooth: true });
    offices(k, DARK, 3, 1.9).prism(ngon(12.5, 20), y, y + 5, { smooth: true }); metal(k, PALE).prism(ngon(12.9, 20), y + 5, y + 12, { to: ngon(3.2, 20), smooth: true });
    tubeRing(k, ngon(12.5, 20), y, MAGENTA, 2.0, 0.25, 0.4); tubeRing(k, ngon(12.9, 20), y + 5.1, MAGENTA, 1.5, 0.18, 0.2);
    for (let i = 1; i < 9; i++) tubeRing(k, ngon(4 + i * 0.22, 10), y - 7 - i * 11, i % 2 ? CYAN : MAGENTA, 1.2, 0.13, 0.35);
    mast(k, 0, H, 0, 24, 0.5); k.lamp(0, y + 3, 0, 34, MAGENTA, 0.4);
  } },
  // Broad hill of a building for the middle distance.
  arco: { w: 120, d: 80, h: 300, draw(k, r, H) {
    [[120, 80, 0.55], [98, 64, 0.70], [74, 50, 0.84], [48, 34, 0.94], [22, 20, 1]].forEach(([w, d, t], i) => {
      const y0 = i ? H * [0.55, 0.70, 0.84, 0.94][i - 1] : 0, p = chamfer(w, d, 8), q = scale(p, 0.95);
      (i % 2 ? offices(k, DARK, i, 2.2) : homes(k, CONC, i, 2.6)).prism(p, y0, H * t, { to: q }); roof(k).cap(q, H * t);
      ledge(k, q, H * t - 1.2, 2.4, 0.8, PALE); tubeRing(k, q, H * t + 1.4, i % 2 ? WARM : AMBER, 1.2, 0.3, 0.9);
      if (k.detail && i < 4) for (const s of [-1, 1]) { metal(k, CONC); for (let x = -w * 0.4; x <= w * 0.4; x += 13) k.box(x, H * t, s * (d / 2 - 7), 6, r.range(3, 7), 5); }
    });
    plain(k, DARK); for (const s of [-1, 1]) k.box(0, 0, s * 38, 26, H * 0.62, 12, { solid: true });
    mast(k, 0, H, 0, 50, 1); mast(k, 7, H, 4, 26, 0.5); screen(k, 0, H * 0.62 - 44, 44.4, 0, 22, 38, 0.14, AMBER);
  } },
  // Flared eaves every dozen floors, lit from below in amber.
  pagoda: { w: 40, d: 40, h: 300, draw(k, r, H) {
    const tier = FLOOR * 9, n = 7, base = H - n * tier - 8;
    homes(k, SAND, 4, 2.0).prism(chamfer(32, 32, 3), 0, base);
    for (let i = 0; i < n; i++) {
      const y = base + i * tier, s = 32 - i * 2.1, p = chamfer(s, s, 3), wide = chamfer(s + 9, s + 9, 2.4);
      homes(k, i % 2 ? RUST : SAND, 4 + i, 2.0).prism(p, y, y + tier);
      metal(k, [0.12, 0.085, 0.075]).prism(p, y - 2.2, y + 0.6, { to: wide, solid: false }).prism(wide, y + 0.6, y + 3.2, { to: scale(p, 1.02), solid: false });
      solidOnly(k, () => k.prism(wide, y - 0.5, y + 1.5).cap(wide, y + 1.5).cap(wide, y - 0.5, { up: false }));
      tubeRing(k, wide, y + 0.6, AMBER, 1.7, 0.16, 0.1);
      if (k.detail) wide.forEach(([x, z], j) => { if (j % 2) return; k.use(K.NEON, { slot: AMBER, w: 1.5 }).box(x, y - 2.4, z, 0.9, 1.5, 0.9, { bottom: true }); });
      k.lamp(0, y - 1, s / 2 + 5, 15, AMBER, 0.28); k.lamp(0, y - 1, -s / 2 - 5, 15, AMBER, 0.28); k.lamp(s / 2 + 5, y - 1, 0, 15, AMBER, 0.28); k.lamp(-s / 2 - 5, y - 1, 0, 15, AMBER, 0.28);
    }
    const t = chamfer(17, 17, 3);
    metal(k, [0.12, 0.085, 0.075]).prism(chamfer(27, 27, 2.4), H - 8, H + 3, { to: scale(t, 0.3), smooth: false }).cap(scale(t, 0.3), H + 3); mast(k, 0, H + 3, 0, 24, 0.6);
  } },
};

const hash = (v) => { const s = Math.sin(v * 91.7) * 43758.5; return s - Math.floor(s); };

function tubeRingAt(k, x, z, r, y, slot) { const p = shift(ngon(r, 12), x, z); neon(k, slot, 1.5); p.forEach(([a, b], i) => { const [c, d] = p[(i + 1) % 12]; k.bar([a, y, b], [c, y, d], 0.2); }); }

// Touchable but never drawn, for shapes too busy to collide with.
function solidOnly(k, build) {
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
    k.box(0, h, 0, 3.4, 3, 3.4); k.bar([0, h + 3, 0], [0, h + 11, 0], 0.4);
    for (const [a, b] of [[-0.9, 0], [0.9, 0], [0, 1.8]]) k.bar([a, h + 3 + b, -16], [a, h + 3 + b * 0.6, 46], 0.15);
    if (k.detail) for (let i = -14; i < 44; i += 3) k.bar([-0.9, h + 3, i], [0, h + 4.6, i + 1.5], 0.07).bar([0.9, h + 3, i], [0, h + 4.6, i + 1.5], 0.07).bar([-0.9, h + 3, i], [0.9, h + 3, i + 3], 0.07);
    k.bar([0, h + 11, 0], [0, h + 4.6, 34], 0.07).bar([0, h + 11, 0], [0, h + 4.6, -14], 0.07); plain(k, CONC).box(0, h + 0.4, -14, 3, 3.4, 4, { bottom: true });
    metal(k).bar([0, h + 3, 30], [0, h - 16, 30], 0.05); k.use(K.NEON, { tint: [1, 0.34, 0.1], w: 2.4 }).box(0, h + 4.6, 45.6, 0.5, 0.5, 0.5, { bottom: true });
    k.lamp(0, h + 4.8, 45.6, 7, AMBER, 1.2, 1.7); k.lamp(0, h + 11, 0, 7, AMBER, 1.2, 1.9);
  });
}

export function buildTower(name, full, detail) {
  const t = TOWERS[name], k = new Kit(full, detail);
  t.draw(k, rng(name.length * 97 + name.charCodeAt(0) * 13), t.h);
  return k;
}
export { blade, boxes, homes, hash, ledge, mast, lit, metal, neon, offices, plain, roof, rooftop, screen, solidOnly, tubeRing, wideSign, PALE, CONC, DARK, RUST, TEAL, SAND, FLOOR };
