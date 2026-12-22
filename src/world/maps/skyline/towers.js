import { rng } from '../../../core/noise.js';
import { AMBER, CYAN, K, Kit, MAGENTA, WARM, chamfer, ngon, rect, scale, shift } from './kit.js';
import { CONC, DARK, FLOOR, PALE, RUST, SAND, TEAL, blade, crane, dish, dress, dressWall, fan, fins, hash, homes, ledge, lit, mast, metal, neon, offices, plain, railing, roof, rooftop, screen, slabs, solidOnly, tank, tubeRing, wideSign } from './parts.js';

const pick = (v, ...list) => list[v % list.length];
const ringPart = (p, i) => { const [x, z] = p[i], [a, b] = p[(i + 1) % p.length]; return [(x + a) / 2, (z + b) / 2]; };

// Each design is drawn from a variant number, so two towers of one kind still differ in size, crown,
// colour and everything hung on them. They stand on y = 0, deep under the smog, and are lowered until
// their roof is where the plan wants it.
const DESIGNS = {
  // Home block: balconies, coolers, pipes, stairs and a wall of signs.
  slab: { size: (v) => [pick(v, 46, 36, 54), pick(v, 24, 20, 22), 300], draw(k, r, H, v, W, D) {
    const low = H * 0.42;
    homes(k, pick(v, CONC, SAND, TEAL), v, pick(v, 2.3, 2.0, 2.6)).prism(rect(W, D), 0, H, { skip: (i) => i % 2 });
    plain(k, pick(v, SAND, CONC, PALE)).prism(rect(W, D), 0, H, { skip: (i) => !(i % 2) });
    for (const s of [-1, 1]) {
      const x = s * (W / 2);
      plain(k, DARK).box(x, 0, 0, 5, H + 6, 9, { solid: true });
      if (!k.detail) continue;
      metal(k, RUST).tube([[x + s * 3, 0, 5.5], [x + s * 3, H - 8, 5.5]], 0.5); metal(k, PALE).tube([[x + s * 2, 0, -6], [x + s * 2, H - 20, -6]], 0.35);
      for (let y = low; y < H; y += FLOOR * 2) { lit(k, { slot: WARM, w: 0.8 }).box(x + s * 2.55, y + 1.2, 0, 0.1, 1.1, 1.4, { bottom: true, top: false }); metal(k, DARK).box(x + s * 2.7, y, 0, 0.5, 0.12, 6.5, { bottom: true }); }
      k.at(x + s * 0.02, 0, 0, (s * Math.PI) / 2, () => { metal(k, PALE); for (const e of [-1, 1]) for (let y = low; y < H - 6; y += FLOOR * 3) k.box(e * (D / 2 - 2.2), y, 0.2, 1.6, 1.2, 0.5, { bottom: true }); });
    }
    slabs(k, rect(W, D), low, H, FLOOR * pick(v, 1, 2, 3), 0.42, 0.3, pick(v, PALE, SAND, CONC));
    dress(k, r, W, D, low, H - 4, { only: [0, 2], cell: pick(v, 2.3, 2.0, 2.6), balconies: pick(v, 5, 4, 7), coolers: 90, pipes: 4, signs: 3, stairs: pick(v, 0, 1, 1) });
    rooftop(k, r, W, D, H, { masts: 2, water: 1 });
    blade(k, W / 2 + 1, H - 64, D / 2, 0, 40, 5, MAGENTA, 0.31); if (v !== 1) blade(k, -W / 2 - 1, H - 48, D / 2, 0, 26, 4, AMBER, 0.72); blade(k, W / 2 + 1, H - 90, -D / 2, Math.PI, 34, 4.4, CYAN, 0.55);
    if (v === 1) wideSign(k, 0, H + 1.6, D / 2 - 1.5, 0, 22, 5, WARM, 0.6);
  } },
  // Office tower in steps, ribbed glass, plant floors and a crown.
  glass: { size: (v) => [pick(v, 42, 36, 48), pick(v, 42, 36, 40), 340], draw(k, r, H, v, W, D) {
    const c = pick(v, 5, 8, 3), a = chamfer(W, D, c), b = chamfer(W * 0.81, D * 0.81, c), e = chamfer(W * 0.6, D * 0.6, c * 0.8), tint = pick(v, DARK, TEAL, [0.075, 0.07, 0.068]);
    const steps = pick(v, [[a, 0, 0.62], [b, 0.62, 0.86], [e, 0.86, 0.97]], [[a, 0, 0.80], [e, 0.80, 0.94]], [[a, 0, 0.50], [b, 0.50, 0.95]]).map(([p, y0, y1]) => [p, Math.round((y0 * H) / 4) * 4, Math.round((y1 * H) / 4) * 4]);
    for (const [pts, y0, y1] of steps) {
      offices(k, tint, v, pick(v, 1.5, 1.8, 1.35)).prism(pts, y0, y1); roof(k).cap(pts, y1);
      const from = Math.max(y0, H * 0.38);
      fins(k, pts, from, y1, pick(v, 3, 5.4, 2.7), pick(v, 0.55, 0.9, 0.35), pick(v, PALE, DARK, SAND)); slabs(k, pts, from, y1, FLOOR * pick(v, 3.75, 1.25, 7.5), 0.3, 0.35, DARK);
      for (let y = y1 - 42; y > from; y -= 50) { ledge(k, pts, y, 5, 0.7, DARK); if (k.detail) { metal(k, PALE); for (let j = 0; j < 7; j++) k.prism(scale(pts, 1.045), y + 0.4 + j * 0.65, y + 0.62 + j * 0.65, { solid: false }); } }
      ledge(k, pts, y1 - 1, 2.4, 0.6, PALE); railing(k, pts, y1 + 1.4, 1, 3); tubeRing(k, pts, y1 - 1.1, WARM, 0.9, 0.08, 0.9);
    }
    const top = steps.at(-1)[2], base = steps.at(-1)[0];
    if (k.detail) for (const [p, , y] of steps.slice(0, -1)) for (let j = 0; j < p.length; j += 2) { const [x, z] = ringPart(p, j); fan(k, x * 0.91, y, z * 0.91, 1.2); }
    if (v === 0) {
      const crown = chamfer(17, 17, 3); lit(k, { tint: [0.72, 0.86, 1.0], w: 0.55, h: 3 }).prism(crown, top, H); roof(k).cap(crown, H); metal(k); for (const [x, z] of scale(crown, 1.12)) k.bar([x, top, z], [x * 0.86, H + 9, z * 0.86], 0.35);
      k.lamp(0, H * 0.985, 0, 30, CYAN, 0.25); mast(k, 0, H, 0, 46, 0.9);
    } else if (v === 1) {
      for (const s of [-1, 1]) { const p = shift(chamfer(W * 0.5, 2.6, 0.8), 0, s * 7), q = shift(chamfer(W * 0.22, 2, 0.6), 4, s * 6.4); offices(k, TEAL, 9, 1.8).prism(p, top, H + 26, { to: q }); lit(k, { slot: WARM, w: 0.7, h: 3 }).box(0, top + 0.4, s * 5.4, W * 0.4, 2.8, 0.1); }
      metal(k, PALE); for (let y = top + 6; y < H + 20; y += 5) k.bar([1, y, -7], [1, y, 7], 0.2); mast(k, 3, H - 10, 0, 62, 0.6);
    } else { rooftop(k, r, base[1][0] * 1.7, base[2][1] * 1.7, top + 1, { masts: 2, water: 0, tall: 1.4 }); screen(k, 0, top - 40, base[0][1] + 0.6, 0, 20, 30, 0.12); }
  } },
  // Many-sided, with deep ribs and a dome or a ring on top.
  octo: { size: (v) => [pick(v, 42, 38, 46), pick(v, 42, 38, 46), 320], draw(k, r, H, v, W) {
    const n = pick(v, 8, 6, 12), R = W / 2, p = ngon(R, n), q = ngon(R * 0.82, n), t = ngon(R * 0.6, n), y1 = Math.round(H * 0.195) * 4, y2 = Math.round(H * 0.23) * 4, tint = pick(v, TEAL, DARK, [0.10, 0.085, 0.075]);
    offices(k, tint, 2, 1.7).prism(p, 0, y1); roof(k).cap(p, y1); offices(k, tint, 3, 1.7).prism(q, y1, y2); roof(k).cap(q, y2);
    fins(k, p, H * 0.38, y1, pick(v, 2.7, 4, 3), 0.7, PALE); fins(k, q, y1, y2, 2.4, 0.5, PALE); slabs(k, p, H * 0.40, y1, 8, 0.45, 0.35, DARK); slabs(k, q, y1, y2, 4, 0.5, 0.3, DARK);
    plain(k, PALE); if (k.detail) p.forEach(([x, z]) => k.bar([x * 1.02, H * 0.25, z * 1.02], [x * 1.02, y1 + 5, z * 1.02], 0.7));
    ledge(k, p, y1 - 3, 4, 1.4, PALE); ledge(k, p, Math.round(H * 0.1375) * 4, 6, 0.6, DARK); railing(k, scale(p, 1.05), y1 + 1, 1.1, 2.6); tubeRing(k, p, y1 - 3.2, WARM, 1.0, 0.1, 1.2);
    if (k.detail) p.forEach(([x, z], i) => { if (i % 2 === 0) fan(k, x * 0.9, y1, z * 0.9, 1.1); });
    lit(k, { slot: WARM, w: 0.65, h: 3 }).prism(t, y2, y2 + 9.6); fins(k, t, y2, y2 + 9.6, 2.2, 0.5, DARK);
    if (v < 2) { metal(k, TEAL).prism(scale(t, 1.15), y2 + 9.6, H + 4, { to: scale(t, 0.35), smooth: true }).cap(scale(t, 0.35), H + 4); mast(k, 0, H + 4, 0, 34, 0.7); } else { roof(k).cap(t, y2 + 9.6); tubeRing(k, ngon(R * 0.8, 24), H + 6, MAGENTA, 1.6, 0.3, 0); metal(k, PALE); ngon(R * 0.8, 6).forEach(([x, z]) => k.bar([x * 0.7, y2 + 9, z * 0.7], [x, H + 6, z], 0.3)); mast(k, 0, y2 + 9, 0, 40, 0.6); }
    k.lamp(0, y2 + 5, 0, 26, WARM, 0.35);
    if (k.detail && v !== 1) k.use(K.SIGN, { slot: AMBER, w: 1.0, seed: 0.41 }).prism(ngon(R + 0.7, n), y1 - 48, y1 - 44, { solid: false });
  } },
  // A heap of blocks at different heights with roof gardens and tanks.
  terrace: { size: () => [58, 44, 280], draw(k, r, H, v) {
    const parts = pick(v, [[-14, 6, 30, 32, 1], [14, 10, 30, 24, 0.86], [10, -10, 38, 24, 0.94], [-20, -14, 18, 16, 0.78], [24, -4, 12, 20, 0.72]], [[12, 2, 32, 40, 0.9], [-14, 9, 30, 26, 1], [-12, -12, 34, 20, 0.82], [25, -10, 8, 22, 0.98]], [[-19, 0, 20, 44, 0.94], [2, 8, 26, 28, 1], [20, -2, 18, 36, 0.84], [0, -14, 40, 16, 0.76]]);
    parts.forEach(([x, z, w, d, t], i) => {
      const y = Math.round((H * t) / FLOOR) * FLOOR, cell = pick(i + v, 2.5, 2.1, 2.3);
      homes(k, pick(i + v, CONC, SAND, TEAL), i + v, cell).prism(shift(rect(w, d), x, z), 0, y);
      rooftop(k, r, w, d, y, { x, z, masts: i === 0 ? 2 : 0, water: 0.8, tall: 0.7 });
      if (k.detail) { slabs(k, shift(rect(w, d), 0, 0), y - FLOOR * 16, y - 1, FLOOR * 4, 0.35, 0.4, pick(i, PALE, SAND)); dress(k, r, w, d, y - 74, y - 4, { x, z, only: Math.abs(z) > 4 ? (z > 0 ? [0, 1, 3] : [1, 2, 3]) : null, cell, balconies: 2, coolers: 24, pipes: 1, signs: i < 3 ? 1 : 0, stairs: i === 1 ? 1 : 0 }); }
    });
    blade(k, 29, H * 0.55, 6, Math.PI / 2, 30, 4.4, CYAN, 0.83); wideSign(k, parts[0][0], H * parts[0][4] - 14, parts[0][1] + parts[0][3] / 2, 0, 24, 6, MAGENTA, 0.12);
  } },
  // Dark glass held by outside bracing, with a machine hall on top.
  brace: { size: (v) => [pick(v, 40, 34, 44), pick(v, 40, 34, 36), 330], draw(k, r, H, v, W, D) {
    const w = W - 2, d = D - 2, p = rect(w, d), top = Math.round((H - 26) / 4) * 4, step = pick(v, 58, 44, 76), steel = pick(v, PALE, RUST, TEAL);
    offices(k, DARK, 5 + v, 1.8).prism(p, 0, top); roof(k).cap(p, top); slabs(k, p, H * 0.4, top, 4, 0.22, 0.45, DARK);
    for (let s = 0; s < 4; s++) k.at(0, 0, 0, (s * Math.PI) / 2, () => {
      const a = (s % 2 ? d : w) / 2 + 0.6, z = (s % 2 ? w : d) / 2 + 0.75;
      metal(k, steel); for (let y = top; y > H * 0.2; y -= step) k.bar([-a, y, z], [a, y - step, z], 0.5).bar([a, y, z], [-a, y - step, z], 0.5).bar([-a, y, z], [a, y, z], 0.55);
      if (!k.detail) return;
      for (let y = top; y > H * 0.35; y -= step) { metal(k, steel).box(0, y - step / 2 - 1.2, z + 0.2, 2.6, 2.4, 0.9, { bottom: true }); lit(k, { slot: WARM, w: 1.6 }).box(0, y - step / 2 - 0.2, z + 0.75, 0.6, 0.25, 0.15, { bottom: true }); k.lamp(0, y - step / 2, z + 2, 9, WARM, 0.4); }
      metal(k, CONC); for (let i = -3; i <= 3; i++) { k.box(i * a * 0.24, top + 2, z - 2.1, a * 0.18, 9, 0.8, { bottom: true }); for (let j = 0; j < 6; j++) metal(k, DARK).box(i * a * 0.24, top + 2.8 + j * 1.3, z - 1.6, a * 0.16, 0.5, 0.1, { bottom: true }); metal(k, CONC); }
      lit(k, { tint: [1, 0.50, 0.16], w: 0.8 }).box(0, top + 12.4, z - 2.1, a * 1.6, 0.25, 0.3, { bottom: true });
    });
    metal(k, steel); for (const [x, z] of rect(w + 1.6, d + 1.6)) k.bar([x, 0, z], [x, top + 14, z], 0.9);
    metal(k, DARK).prism(rect(w - 4, d - 4), top, top + 14); rooftop(k, r, w - 4, d - 4, top + 14, { house: v === 1, masts: 1, water: 0 });
    if (v !== 1) for (const s of [-1, 1]) { const c = shift(ngon(3.4, 12), s * 8, 0), e = shift(ngon(2.7, 12), s * 8, 0); metal(k, RUST).prism(c, top + 14, H + 10, { smooth: true, to: e }); k.lamp(s * 8, H + 11, 0, 16, AMBER, 0.45); for (const h of [0, 6, 12]) tubeRing(k, shift(ngon(3.2, 12), 0, 0).map(([x, z]) => [x + s * 8, z]), top + 17 + h, h === 12 ? AMBER : 0, h === 12 ? 1.2 : 0.02, 0.18, 0); }
    mast(k, 0, top + 14, -12, 40, 0.6); if (v !== 2) screen(k, 0, H - 84, d / 2 + 1.6, 0, 27, 40, 0.02); else { blade(k, W / 2, H - 100, d / 2, 0, 52, 6, AMBER, 0.2); }
  } },
  // Bolted-on living pods with round windows.
  capsule: { size: () => [30, 30, 250], draw(k, r, H, v) {
    const core = rect(16, 16), shell = pick(v, PALE, SAND, CONC);
    plain(k, DARK).prism(core, 0, H + 4); roof(k).cap(core, H + 4);
    if (!k.detail) { k.use(K.PORT, { w: 4.4, h: 4.2, tint: shell }).prism(rect(25, 25), 0, H - 4); roof(k).cap(rect(25, 25), H - 4); } else {
      for (let s = 0; s < 4; s++) k.at(0, 0, 0, (s * Math.PI) / 2, () => {
        for (let y = H * 0.40; y < H - 4; y += 4.2) for (let i = 0; i < 3; i++) {
          if (r() < 0.10) { metal(k, RUST).box(-6.6 + i * 4.8, y + 0.4, 9, 2.4, 1.6, 1.6, { bottom: true }); continue; }
          const out = r.range(3.2, 6.6), x = -6.6 + i * 4.8 + (s % 2 ? 0.8 : 0), z = 8 + out, box = [[x - 2.2, z], [x + 2.2, z], [x + 2.2, 8], [x - 2.2, 8]];
          k.use(K.PORT, { w: 4.4, h: 3.8, tint: r() < 0.16 ? RUST : shell, seed: r() }).quad([[x - 2.2, y, z], [x + 2.2, y, z], [x + 2.2, y + 3.8, z], [x - 2.2, y + 3.8, z]], [[0, 0], [4.4, 0], [4.4, 3.8], [0, 3.8]]);
          plain(k, shell).wall(x + 2.2, z, x + 2.2, 8, y, y + 3.8).wall(x - 2.2, 8, x - 2.2, z, y, y + 3.8);
          k.cap(box, y + 3.8, { solid: false }).cap(box, y, { up: false, solid: false });
          const e = r(); if (e < 0.35) { metal(k, PALE).box(x - 1.2, y + 0.3, z + 0.3, 0.9, 0.7, 0.5, { bottom: true }); } else if (e < 0.5) dish(k, x + 1.2, y + 3.8, z - 0.8, 0.6, r() * 6); else if (e < 0.62) { lit(k, { slot: WARM, w: 2 }).box(x + 1.7, y + 3.2, z + 0.12, 0.4, 0.15, 0.2, { bottom: true }); k.lamp(x + 1.7, y + 2.8, z + 0.9, 5, WARM, 0.5); }
        }
        metal(k, RUST).tube([[-9.6, H * 0.35, 9.4], [-9.6, H + 6, 9.4]], 0.4).tube([[9.8, H * 0.35, 9], [9.8, H - 12, 9]], 0.25);
      });
      k.use(K.PORT, { w: 4.4, h: 4.2, tint: shell }).prism(rect(25, 25), 0, H * 0.40); roof(k).cap(rect(25, 25), H * 0.40, { solid: false });
    }
    solidOnly(k, () => k.prism(rect(26, 26), 0, H - 3).cap(rect(26, 26), H - 3));
    metal(k, RUST); for (const [x, z] of rect(15, 15)) k.tube([[x, H * 0.3, z], [x, H + 14, z]], 0.7);
    mast(k, 0, H + 4, 0, 26, 0.5); if (k.detail) { tank(k, 4, H + 4, -4, 1.8); railing(k, core, H + 4); } blade(k, 8, H - 40, 14, 0, 32, 4.2, AMBER, 0.24); if (v) blade(k, -8, H - 70, -14, Math.PI, 28, 4, MAGENTA, 0.5);
  } },
  // Round tower with deep sunshades and a landing pad hanging off one side.
  drum: { size: (v) => [pick(v, 40, 34, 46), pick(v, 40, 34, 46), 310], draw(k, r, H, v, W) {
    const n = k.detail ? 28 : 14, R = W / 2 - 1, p = ngon(R, n), q = ngon(R * 0.79, n), y1 = Math.round(H * 0.22) * 4;
    offices(k, pick(v, DARK, TEAL, SAND), 8, 1.7).prism(p, 0, y1, { smooth: true }); roof(k).cap(p, y1);
    homes(k, PALE, 8, 2.2).prism(q, y1, H, { smooth: true }); rooftop(k, r, R * 1.05, R * 1.05, H + 0.02, { masts: 2, water: 0.4 }); roof(k).cap(q, H);
    if (v !== 1) fins(k, p, H * 0.4, y1, 9, 0.9, DARK); slabs(k, p, H * 0.4, y1 - 2, pick(v, 8, 4, 12), pick(v, 0.8, 1.2, 0.5), 0.25, PALE);
    for (let y = y1 - 1, i = 0; y > H * 0.35; y -= 28, i++) { ledge(k, p, y - 2, 2.6, 1.2, PALE); if (i % 2 === 0) tubeRing(k, p, y - 2.2, WARM, 0.85, 0.12, 1.1); }
    railing(k, scale(p, 1.05), y1 + 0.6, 1.1, 5); ledge(k, q, H - 1.5, 2.6, 0.7, DARK); slabs(k, q, y1, H - 2, FLOOR * 2, 0.4, 0.3, SAND);
    const py = Math.round(H * pick(v, 0.8, 0.66, 0.72)), pad = shift(ngon(10, 16), R + 5, 0);
    k.use(K.DECK, { tint: [0.12, 0.125, 0.14], w: 10 }).cap(pad, py); plain(k, DARK).cap(pad, py - 1.4, { up: false }).prism(pad, py - 1.4, py);
    metal(k, PALE).bar([R + 13, py - 1.4, 0], [R - 1, py - 14, 0], 0.6).bar([R + 5, py - 1.4, 7], [R - 3, py - 12, 4], 0.4).bar([R + 5, py - 1.4, -7], [R - 3, py - 12, -4], 0.4);
    ngon(9.7, 8).forEach(([x, z]) => k.use(K.NEON, { tint: [0.4, 1, 0.75], w: 1.2 }).box(R + 5 + x, py, z, 0.3, 0.25, 0.3)); k.lamp(R + 5, py + 1, 0, 14, CYAN, 0.2); railing(k, shift(ngon(10.2, 16), R + 5, 0), py - 0.6, 0.6, 3);
    if (v === 2) k.use(K.SIGN, { slot: CYAN, w: 1.0, seed: 0.2 }).prism(ngon(R + 1.4, 28), y1 - 20, y1 - 15, { solid: false });
  } },
  // One wall is a screen sixty metres high, the rest is what holds it up.
  screen: { size: (v) => [pick(v, 48, 40, 52), pick(v, 22, 26, 20), 290], draw(k, r, H, v, W, D) {
    offices(k, pick(v, DARK, TEAL, DARK), 11 + v, 1.6).prism(rect(W, D), 0, H); rooftop(k, r, W, D, H, { masts: 2, water: 0.3 });
    slabs(k, rect(W, D), H * 0.4, H - 1, 4, 0.35, 0.4, DARK); fins(k, rect(W, D), H * 0.4, H, pick(v, 3.2, 4.8, 2.4), 0.6, pick(v, DARK, PALE, RUST));
    const h = pick(v, 62, 46, 54); screen(k, 0, H - h - 10, D / 2 + 0.8, 0, W * 0.78, h, 0.02); screen(k, 0, H - 60, -D / 2 - 0.8, Math.PI, W * 0.74, 42, 0.09, CYAN);
    if (v !== 1) { wideSign(k, 0, H + 2.4, D / 2 - 3, 0, W * 0.62, 6, AMBER, 0.77); metal(k); for (const x of [-12, 0, 12]) k.bar([x, H, D / 2 - 6], [x, H + 8, D / 2 - 3], 0.25); }
    ledge(k, rect(W, D), H - 104, 5, 0.8, PALE); if (k.detail) { k.use(K.SIGN, { slot: CYAN, w: 1.0, seed: 0.2 }).prism(rect(W + 1.4, D + 1.4), H - 97, H - 94, { solid: false }); dress(k, r, W, D, H - 150, H - 108, { only: [0, 2], cell: 3.2, balconies: 0, coolers: 0, pipes: 2, signs: 3 }); }
  } },
  // Still being built: bare floors on top, netting, a hoist and a crane.
  frame: { size: () => [40, 34, 270], draw(k, r, H, v) {
    const p = rect(38, 32), top = Math.round((H - 62) / 4) * 4, step = FLOOR * 1.6;
    offices(k, TEAL, 13, 1.9).prism(p, 0, top); roof(k).cap(p, top); slabs(k, p, H * 0.4, top, 4, 0.25, 0.4, CONC); fins(k, p, H * 0.4, top, 3.8, 0.3, DARK);
    for (let y = top, i = 0; y < H; y += step, i++) {
      plain(k, PALE).box(0, y + step - 0.6, 0, 38, 0.6, 32, { bottom: true, solid: true });
      for (const x of [-18, -6, 6, 18]) for (const z of [-15, 15]) k.bar([x, y, z], [x, y + step - 0.6, z], 0.5);
      if (!k.detail) continue;
      railing(k, rect(37.6, 31.6), y, 1.1, 4); if (i) metal(k, r() < 0.5 ? RUST : SAND).box(r.range(-15, 15), y, r.range(-11, 11), 3, 1.4, 2);
      if (r() < 0.8) { const x = r.range(-14, 14); lit(k, { tint: [1, 0.72, 0.40], w: 1.5 }).box(x, y + step - 1.1, r.range(-10, 10), 5, 0.2, 0.3, { bottom: true }); if (i % 2) k.lamp(x, y + step - 1.5, 12, 9, WARM, 0.5); }
    }
    plain(k, DARK).prism(rect(9, 9), top, H + 8); roof(k).cap(rect(9, 9), H + 8); crane(k, -19, H - 20, 10, pick(v, 62, 54, 70), pick(v, 0.7, 2.4, -1.2));
    if (!k.detail) return;
    metal(k, [0.45, 0.24, 0.06]); for (let y = H * 0.5; y < H - 6; y += 4) k.bar([19.8, y, -5], [19.8, y + 4, -2], 0.09).bar([19.8, y, -2], [19.8, y + 4, -5], 0.09); for (const z of [-5, -2]) k.bar([19.9, H * 0.4, z], [19.9, H + 4, z], 0.14); metal(k, PALE).box(20.9, H - 40, -3.5, 1.8, 2.6, 2.6, { bottom: true });
    metal(k, [0.10, 0.17, 0.12]); for (let y = top + 6; y < H - 8; y += step * 2) k.quad([[-19.2, y, 16.3], [-2, y, 16.3], [-2, y + step * 1.7, 16.3], [-19.2, y + step * 1.7, 16.3]], [[0, 0], [17, 0], [17, 8], [0, 8]]);
  } },
  // Broad hill of a building for the middle distance.
  arco: { size: () => [120, 80, 300], draw(k, r, H) {
    [[120, 80, 0.55], [98, 64, 0.70], [74, 50, 0.84], [48, 34, 0.94], [22, 20, 1]].forEach(([w, d, t], i) => {
      const y0 = i ? H * [0.55, 0.70, 0.84, 0.94][i - 1] : 0, p = chamfer(w, d, 8), q = scale(p, 0.95);
      (i % 2 ? offices(k, DARK, i, 2.2) : homes(k, CONC, i, 2.6)).prism(p, y0, H * t, { to: q }); roof(k).cap(q, H * t);
      ledge(k, q, H * t - 1.2, 2.4, 0.8, PALE); tubeRing(k, q, H * t - 1.4, WARM, 1.0, 0.18, 1.1); railing(k, q, H * t + 1.2, 1, 5);
      if (k.detail && i < 4) for (const s of [-1, 1]) for (let x = -w * 0.4; x <= w * 0.4; x += 13) { metal(k, CONC).box(x, H * t, s * (d / 2 - 7), 6, r.range(3, 7), 5); fan(k, x + 5, H * t, s * (d / 2 - 7), 1.3); }
    });
    plain(k, DARK); for (const s of [-1, 1]) k.box(0, 0, s * 38, 26, H * 0.62, 12, { solid: true });
    mast(k, 0, H, 0, 50, 1); mast(k, 7, H, 4, 26, 0.5); screen(k, 0, H * 0.62 - 44, 44.4, 0, 22, 38, 0.14, AMBER);
  } },
  // Flared eaves every nine floors, lit from below in amber.
  pagoda: { size: (v) => [pick(v, 40, 36, 44), pick(v, 40, 36, 44), 300], draw(k, r, H, v, W) {
    const floors = pick(v, 9, 7, 11), tier = FLOOR * floors, n = pick(v, 6, 8, 5), base = Math.round((H - n * tier - 8) / FLOOR) * FLOOR, S = W - 8, slate = [0.075, 0.062, 0.060];
    homes(k, SAND, 4, 2.0).prism(chamfer(S, S, 3), 0, base); slabs(k, chamfer(S, S, 3), H * 0.35, base, FLOOR * 3, 0.4, 0.35, RUST);
    for (let i = 0; i < n; i++) {
      const y = base + i * tier, s = S - i * 2.1, p = chamfer(s, s, 3), wide = chamfer(s + 9, s + 9, 2.4);
      homes(k, i % 2 ? RUST : SAND, 4 + i, 2.0).prism(p, y, y + tier); slabs(k, p, y + 4, y + tier - 2, FLOOR, 0.32, 0.22, i % 2 ? SAND : RUST);
      metal(k, slate).prism(p, y - 2.2, y + 0.6, { to: wide, solid: false }).prism(wide, y + 0.6, y + 3.2, { to: scale(p, 1.02), solid: false });
      if (k.detail) { for (const [q, z0, z1] of [[1, y + 0.8, y + 3.3]]) wide.forEach((a, j) => { const b = wide[(j + 1) % 8], c = p[j], d = p[(j + 1) % 8], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.8)); for (let t = 0; t <= m * q; t++) { const u = t / m; k.bar([a[0] + (b[0] - a[0]) * u, z0, a[1] + (b[1] - a[1]) * u], [c[0] + (d[0] - c[0]) * u, z1, c[1] + (d[1] - c[1]) * u], 0.13); } }); wide.forEach(([x, z], j) => { const [a, b] = ringPart(wide, j); neon(k, WARM, 1.5).box(x * 0.985, y - 1.6, z * 0.985, 0.55, 0.95, 0.55, { bottom: true }).box(a * 0.985, y - 1.4, b * 0.985, 0.45, 0.8, 0.45, { bottom: true }); }); }
      solidOnly(k, () => k.prism(wide, y - 0.5, y + 1.5).cap(wide, y + 1.5).cap(wide, y - 0.5, { up: false }));
      lit(k, { slot: WARM, w: 0.6 }).prism(scale(p, 1.01), y - 2.6, y - 2.1, { solid: false });
      for (let j = 0; j < 4; j++) { const a = (j * Math.PI) / 2; k.lamp(Math.sin(a) * (s / 2 + 4), y - 1.4, Math.cos(a) * (s / 2 + 4), 10, WARM, 0.10); }
      if (k.detail) dress(k, r, s - 6, s, y + 4, y + tier - 3, { cell: 2.0, balconies: 0, coolers: 7, pipes: 0, signs: 0, lights: 1 });
    }
    const t = chamfer(S - n * 2.1 + 1, S - n * 2.1 + 1, 3);
    metal(k, slate).prism(scale(t, 1.6), H - 8, H + 5, { to: scale(t, 0.2) }).cap(scale(t, 0.2), H + 5); mast(k, 0, H + 5, 0, 24, 0.6); blade(k, S / 2 - 3, base - 46, S / 2, 0, 36, 4.6, MAGENTA, 0.4);
  } },
};

export const TOWERS = {
  // Thin mast with a lookout, for flying round.
  needle: { w: 16, d: 16, h: 330, draw(k, r, H) {
    const y = H - 62;
    plain(k, PALE).prism(ngon(6.4, 14), 0, y, { to: ngon(3.9, 14), smooth: true }).prism(ngon(3.2, 14), y + 12, H, { to: ngon(1.1, 14), smooth: true });
    metal(k, DARK).prism(ngon(4.2, 24), y - 7, y, { to: ngon(12.5, 24), smooth: true }); metal(k, PALE); ngon(1, 12).forEach(([x, z]) => k.bar([x * 4.4, y - 7.6, z * 4.4], [x * 12.7, y - 0.2, z * 12.7], 0.22));
    offices(k, DARK, 3, 1.9).prism(ngon(12.5, 24), y, y + 4, { smooth: true }); fins(k, ngon(12.5, 24), y, y + 4, 3.3, 0.4, PALE); metal(k, PALE).prism(ngon(12.9, 24), y + 4, y + 12, { to: ngon(3.2, 24), smooth: true }); railing(k, ngon(13.4, 24), y - 0.2, 1.1, 3.4);
    tubeRing(k, ngon(12.5, 24), y - 0.4, MAGENTA, 1.7, 0.2, 0.7); tubeRing(k, ngon(12.9, 24), y + 4.1, WARM, 1.1, 0.12, 0.2);
    for (let i = 1; i < 8; i++) { ledge(k, ngon(4 + i * 0.22, 14), y - 7 - i * 12, 0.7, 0.8, DARK); tubeRing(k, ngon(4 + i * 0.22, 14), y - 7.2 - i * 12, i % 2 ? CYAN : WARM, 1.1, 0.09, 0.7); k.lamp(0, y - 7 - i * 12, 6, 9, i % 2 ? CYAN : WARM, 0.3); }
    if (k.detail) { metal(k, RUST).tube([[5.6, 40, 3], [4.2, y - 6, 2]], 0.3).tube([[-5.6, 40, 3], [-4.2, y - 6, 2]], 0.2); for (let a = 0; a < 6; a++) dish(k, Math.cos(a) * 3, y + 12.5, Math.sin(a) * 3, 1, a); }
    mast(k, 0, H, 0, 24, 0.5); k.lamp(0, y + 3, 0, 34, MAGENTA, 0.4);
  } },
};
for (const [name, { size, draw }] of Object.entries(DESIGNS)) for (let v = 0; v < (name === 'arco' ? 1 : 3); v++) {
  const [w, d, h] = size(v);
  TOWERS[v ? name + (v + 1) : name] = { w, d, h, draw: (k, r, H) => draw(k, r, H, v, w, d) };
}

export function buildTower(name, full, detail) {
  const t = TOWERS[name], k = new Kit(full, detail);
  t.draw(k, rng(name.length * 97 + name.charCodeAt(0) * 13 + name.charCodeAt(name.length - 1)), t.h);
  return k;
}
