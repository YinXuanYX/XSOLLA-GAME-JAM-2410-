import { rng } from '../../../core/noise.js';
import { AMBER, cut, dollop, foam, icing, ring, road } from './cake.js';
import { COCOA, DARK, LEMON, LILAC, LIME, M, MILK, MINT, PINK, ROSE, SKY, TANGERINE, TAU, V, VANILLA, WAFERY, circle, fluted, heart, star } from './kit.js';
import { beside, track } from './route.js';

// Behind the King's back: gummy bears on their puddings, pop bottles that blow, and a river of caramel round their feet.
const CLOUD = -52, GLASS = { lime: [0.20, 0.72, 0.20], orange: [0.98, 0.36, 0.05], pink: [0.92, 0.22, 0.44], grape: [0.46, 0.24, 0.80] };
const smooth = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

// ---- bottles ----

function cap(k, tint, mark) {
  k.ghost((k) => k.lathe([[0, 0], [10.6, 0], [8.8, 3.8], [0, 4.2]], { sides: 24, solid: true }));
  if (!k.full) return;
  const n = k.q > 0.6 ? 84 : 42, rows = [[10.9, 0, 0.055], [10.2, 1.5, 0.045], [9.6, 2.8, 0.015], [8.7, 3.6, 0]];
  k.paint(M.GLAZE, tint).sheet(n, 3, (i, j) => { const a = (i / n) * TAU, [r, y, wave] = rows[j], w = r * (1 + wave * Math.cos(a * 21)); return [Math.sin(a) * w, y, Math.cos(a) * w]; }, { wrap: true }).lathe([[8.7, 3.6], [6, 4.1], [0, 4.3]], { sides: 32 });
  k.paint(M.CREAM, MILK).lathe([[0, 0.7], [10, 0.7]], { sides: 24 });
  k.at(0, 4.3, 0, { pitch: -Math.PI / 2 }, (k) => k.cutout(mark, 0.8, { round: 0.25, back: false }));
}

// A bottle whose mouth is at zero, right where the soda blows. `shape` runs up from below the clouds to the neck.
function pop(k, { tint, shape, label, mark, face, lid, seed }) {
  k.ghost((k) => k.lathe([...shape, [9.5, -3], [9.4, 0], [0, -1.4]], { sides: 26, solid: true }));
  if (!k.full) return;
  k.paint(M.JELLY, tint).lathe(shape, { sides: 44 }).lathe([[7.8, -4.4], [9.3, -4], [9.7, -2.6], [9.4, -0.7], [8.6, 0], [7.7, -0.4], [7.3, -2]], { sides: 36 });
  k.paint(M.FLOW, MILK, 1).lathe([[7.5, -1.5], [0, -1]], { sides: 24 });
  // Foam that ran over and down the shoulders.
  k.paint(M.CREAM, MILK).at(0, -6.4, 0, (k) => icing(k, 8.3, 0, { long: 11, lap: 0.8, thick: 2.0, every: 5.2, seed }));
  const r = rng(seed);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + r() * 0.4, s = 1.9 + 1.5 * r(); if (k.q > 0.6 || i % 2) k.at(Math.sin(a) * 9.6, -6.2 - r() * 1.6, Math.cos(a) * 9.6, (k) => k.ball(s, { sides: 14, rows: 9 })); }
  if (label) {
    const [R, y0, y1, second] = label;
    k.paint(M.CREAM, VANILLA).lathe([[R + 0.35, y0], [R + 0.35, y1]], { sides: 44 });
    k.paint(M.GLAZE, second); for (const y of [y0, y1 - 1.6]) k.lathe([[R + 0.3, y - 0.2], [R + 0.7, y + 0.1], [R + 0.7, y + 1.5], [R + 0.3, y + 1.8]], { sides: 44 });
  }
  const [R, y, pitch] = mark.at;
  for (const a of k.q > 0.35 ? [face - 0.75, face + 0.75] : [face]) k.at(Math.sin(a) * R, y, Math.cos(a) * R, { yaw: a, pitch }, (k) => { k.paint(M.GLAZE, MILK).cutout(mark.line.map(([u, v]) => [u * 1.22, v * 1.22]), 1.2, { round: 0.3, back: false }); k.paint(M.GLAZE, mark.tint).cutout(mark.line, 2.1, { round: 0.5, back: false }); });
  k.at(...lid.at, { yaw: lid.yaw, pitch: lid.pitch, roll: lid.roll }, (k) => { k.paint(M.GLAZE, tint); cap(k, lid.tint, star(4.6, 0.55)); });
}

// ---- bears ----

function bear(k, tint, light, bow) {
  const egg = (x, y, z, a, b, c, o = {}, turn = {}) => k.at(x, y, z, { ...turn, scale: [a / 10, b / 10, c / 10] }, (k) => k.ball(10, { sides: 22, rows: 13, ...o }));
  k.paint(M.JELLY, tint);
  k.at(0, 0, 0, { scale: [1, 1, 0.93] }, (k) => k.lathe([[0, 0], [13, 0.2], [17, 2.6], [19.2, 8.6], [18.8, 16], [16.2, 24], [12.6, 31], [9.6, 35], [0, 37]], { sides: 32, solid: true }));
  egg(0, 14, 7.6, 13.6, 12.6, 12.4);
  egg(0, 45, 1.5, 15.2, 13.4, 13.2, { sides: 32, rows: 20, solid: true });
  for (const s of [-1, 1]) {
    k.paint(M.JELLY, tint); egg(s * 11.6, 56, -0.6, 6.2, 6.2, 4.4, { solid: true });
    k.tube([[s * 11, 31, 3], [s * 18.4, 25, 8.6], [s * 18, 17.5, 15.4], [s * 12, 15.4, 20]], (t) => 5.1 - 0.5 * t, { sides: 16, steps: 14, solid: true });
    k.tube([[s * 8, 6.4, 5], [s * 13.2, 6.6, 17], [s * 17, 7.8, 27.5]], (t) => 6.7 + 0.8 * t, { sides: 18, steps: 12, solid: true });
    if (!k.full) continue;
    k.paint(M.JELLY, light); egg(s * 11.9, 56.2, 2.7, 3.7, 3.7, 1.9, { sides: 16, rows: 9 }); egg(s * 19.1, 8.6, 34.2, 4.7, 5, 1.5, { sides: 18, rows: 9 }, { yaw: s * 0.32 });
    if (k.q > 0.35) for (const [x, y] of [[-3.5, 14.3], [0, 15.6], [3.5, 14.3]]) egg(s * 19.1 + x, y, 32.8, 1.5, 1.5, 1.3, { sides: 10, rows: 7 });
    k.paint(M.CREAM, ROSE); egg(s * 9.8, 42.6, 11.9, 2.7, 2.0, 1.1, { sides: 14, rows: 8 }, { yaw: s * 0.65 });
    k.paint(M.GLAZE, DARK); egg(s * 6, 48.4, 13.2, 2.1, 2.6, 1.5, { sides: 16, rows: 10 }, { yaw: s * 0.35 });
    k.paint(M.GLOW, MILK, 2); egg(s * 6 - 0.5, 49.5, 14.6, 0.75, 0.85, 0.5, { sides: 8, rows: 6 });
    k.paint(M.GLAZE, bow).at(0, 32.6, 12.6, { scale: [s, 1, 1], pitch: -0.12 }, (k) => k.cutout([[0.4, 0.9], [4, 3.6], [8.4, 4.9], [9.6, 3.4], [9.6, -3.4], [8.4, -4.9], [4, -3.6], [0.4, -0.9]], 2.8, { round: 1.1 }));
  }
  if (!k.full) return;
  k.paint(M.GLAZE, bow); egg(0, 32.6, 13.4, 2.5, 2.7, 2.2, { sides: 14, rows: 9 });
  k.paint(M.JELLY, light); egg(0, 41, 13.2, 7.4, 5.6, 5.6);
  k.paint(M.GLAZE, DARK); egg(0, 44.4, 18, 2.7, 1.9, 1.6, { sides: 16, rows: 9 });
  if (k.q > 0.35) k.paint(M.CHOC, COCOA).tube([[-4.4, 41.4, 17.1], [-3.4, 39.5, 17.9], [-1.8, 38.6, 18.5], [-0.4, 39.4, 18.8], [0, 40.6, 18.9], [0.4, 39.4, 18.8], [1.8, 38.6, 18.5], [3.4, 39.5, 17.9], [4.4, 41.4, 17.1]], 0.42, { sides: 6, steps: 24 });
}

// ---- rock sugar ----

// Six flat sides and a crooked tip, standing on zero.
function crystal(k, r, h, seed) {
  if (!k.full) return;
  const random = rng(seed), low = [], high = [], pts = [], nor = [], index = [], tip = V((random() - 0.5) * r * 0.9, h, (random() - 0.5) * r * 0.9), a = V(), b = V(), n = V();
  for (let i = 0; i < 6; i++) { const q = ((i + 0.3 * random()) / 6) * TAU; low.push(V(Math.sin(q) * r * 0.82, 0, Math.cos(q) * r * 0.82)); high.push(V(Math.sin(q) * r, h * (0.62 + 0.20 * random()), Math.cos(q) * r)); }
  const face = (...p) => { n.crossVectors(a.subVectors(p[1], p[0]), b.subVectors(p[2], p[0])).normalize(); const base = pts.length / 3; for (const q of p) { pts.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); } index.push(base, base + 1, base + 2); if (p.length > 3) index.push(base, base + 2, base + 3); };
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; face(low[i], low[j], high[j], high[i]); face(high[i], high[j], tip); }
  k.mesh(pts, nor, null, index);
}
const CASE = [0.90, 0.60, 0.28], ICE = [[0.86, 0.40, 0.66], [0.62, 0.46, 0.92], [0.36, 0.72, 0.88]];

// ---- the river ----

// It winds past the bottles on the side they do not stand on. Metres along the course and to the right of it.
const RIVER = road([[2384, -5], [2415, -16], [2455, -28], [2494, -4], [2532, 27], [2570, 4], [2611, -28], [2656, -5], [2703, 29], [2752, 4], [2798, -20], [2846, 0]].map(([s, r]) => track.place(s, r, 0, V()).setY(0)));
const DROPS = [[52, 12], [104, 10], [196, 9], [292, 7], [392, 6]];
const level = (d) => DROPS.reduce((y, [at, drop]) => y - drop * smooth((d - at) / 5), 14);
const half = (d) => 9.5 + 1.8 * Math.sin(d * 0.055) + 1.3 * Math.sin(d * 0.021 + 1);

export const PIECES = {
  popLime: { draw: (k) => pop(k, { tint: GLASS.lime, seed: 3, face: -0.35, label: [17.5, -45, -31, GLASS.lime], shape: [[17, -62], [17.5, -58], [17.5, -29], [16.6, -25], [13.8, -19.5], [10.6, -14], [8.6, -9.5], [7.8, -4]], mark: { line: star(6, 0.52), tint: LEMON, at: [17.6, -38, 0] }, lid: { at: [30, -46, 14], yaw: 0.5, pitch: 0.55, roll: -0.5, tint: LEMON } }) },
  popOrange: { draw: (k) => { pop(k, { tint: GLASS.orange, seed: 5, face: 0.35, shape: [[12, -56], [18.4, -48], [21, -40], [21.4, -32], [19.6, -24.5], [15.4, -18], [11, -13], [8.6, -9], [7.8, -4]], mark: { line: fluted(6.4, 12, 0.10), tint: TANGERINE, at: [19.8, -25.5, -0.52] }, lid: { at: [-31, -34, 10], yaw: -0.4, pitch: 0.5, roll: 0.6, tint: MILK } }); if (k.q > 0.6) { k.paint(M.JELLY, GLASS.orange); for (const y of [-36, -31]) ring(k, 21.2, y, 24, 0, TAU, (k) => k.at(0, 0, 0, { pitch: Math.PI / 2 }, (k) => k.lathe([[1.3, -0.2], [0.9, 0.7], [0, 1]], { sides: 6 }))); } } },
  popPink: { draw: (k) => pop(k, { tint: GLASS.pink, seed: 9, face: -0.35, shape: [[16, -52], [16, -22], [15.2, -18.5], [12.4, -14.5], [9.8, -11.4], [8.4, -8], [7.8, -4]], mark: { line: heart(5.4), tint: PINK, at: [15, -18.4, -0.75] }, lid: { at: [28, -27, 12], yaw: 0.9, pitch: 0.6, roll: -0.4, tint: MINT } }) },
  popGrape: { draw: (k) => pop(k, { tint: GLASS.grape, seed: 13, face: 0.35, shape: [[17.5, -48], [17.5, -21], [16.4, -17.4], [13.2, -13.6], [10, -10.6], [8.4, -7.8], [7.8, -4]], mark: { line: circle(4.6, 26), tint: LILAC, at: [15.6, -17, -0.8] }, lid: { at: [-29, -24, 12], yaw: -0.9, pitch: 0.55, roll: 0.4, tint: PINK } }) },
  bearLime: { draw: (k) => bear(k, LIME, [0.66, 0.90, 0.34], PINK) },
  bearOrange: { draw: (k) => bear(k, TANGERINE, [1.0, 0.62, 0.22], MINT) },
  // Three puddings on top of each other, straight from the mould. The bears sit on them.
  mould: { draw(k) {
    k.ghost((k) => k.lathe([[35, 0], [31.5, 42], [27, 44], [24.5, 66], [23, 67], [22, 84], [0, 84]], { sides: 32, solid: true }));
    if (!k.full) return;
    for (const [y0, y1, r0, r1, tint, waves] of [[0, 42, 36, 32, PINK, 18], [42, 66, 28, 25.4, LILAC, 16], [66, 84, 23.6, 22.4, PINK, 14]]) {
      const n = waves * (k.q > 0.6 ? 6 : 2), rows = [[r0, y0], [r1 + 0.6, y1 - 6], [r1, y1 - 2.6], [r1 * 0.95, y1 - 0.6], [r1 * 0.86, y1]];
      k.paint(M.JELLY, tint).sheet(n, 4, (i, j) => { const a = (i / n) * TAU, [r, y] = rows[j], w = r * (1 - (j < 4 ? 0.075 : 0.02) * (1 - Math.abs(Math.sin((a * waves) / 2)))); return [Math.sin(a) * w, y, Math.cos(a) * w]; }, { wrap: true }).lathe([[r1 * 0.87, y1], [0, y1 + 0.02]], { sides: 32 });
    }
    k.paint(M.CREAM, MILK); cut(k, 0.75, (k) => { ring(k, 29, 41.6, k.q > 0.6 ? 16 : 9, 0, TAU, (k) => dollop(k, 3.8, 4.8)); ring(k, 24.4, 65.6, k.q > 0.6 ? 14 : 8, 0, TAU, (k) => dollop(k, 3, 3.8)); });
  } },
  spires: { draw(k) {
    const r = rng(4), n = 11;
    k.ghost((k) => { k.lathe([[7, 0], [5, 46], [0, 62]], { sides: 18, solid: true }); k.lathe([[22, 0], [15, 16], [6, 24]], { sides: 18, solid: true }); });
    for (let i = 0; i < n; i++) { const a = i * 2.4, lean = i ? 0.16 + 0.42 * (i / n) : 0.03, h = i ? 52 - 32 * (i / n) + 6 * r() : 64, R = i ? 5.4 - 2.4 * (i / n) : 6; k.paint(M.CRYSTAL, ICE[i % 3]).at(Math.sin(a) * i * 0.9, 0, Math.cos(a) * i * 0.9, { yaw: a, pitch: lean }, (k) => crystal(k, R, h, i + 2)); }
    if (k.q > 0.35) for (let i = 0; i < 12; i++) { const a = r() * TAU, d = 9 + 9 * r(); k.paint(M.CRYSTAL, ICE[i % 3]).at(Math.sin(a) * d, 0, Math.cos(a) * d, { yaw: a, pitch: 0.4 + 0.4 * r() }, (k) => crystal(k, 1.6 + r(), 12 + 9 * r(), i + 40)); }
  } },
  // Rock sugar grown on a stick.
  swizzle: { draw(k) {
    const n = k.q > 0.6 ? 62 : k.q > 0.35 ? 34 : 22, r = rng(7);
    k.paint(M.COOKIE, WAFERY).tube([[0, 0, 0], [0, 101, 0]], 1.6, { sides: 10, solid: true });
    k.at(0, 103, 0, (k) => k.ball(3.6, { sides: 16, rows: 10 }));
    k.ghost((k) => k.lathe([[2, 40], [9.5, 47], [11, 70], [8, 88], [1.6, 94]], { sides: 18, solid: true }));
    for (let i = 0; i < n; i++) { const t = i / n, a = i * 2.39996, big = Math.sin(Math.PI * (0.12 + 0.80 * t)) ** 0.6 * (n > 40 ? 1 : 1.35); k.paint(M.CRYSTAL, ICE[(i * 5 + (i >> 2)) % 3 === 0 ? 1 : 0]).at(0, 44 + 46 * t, 0, { yaw: a, pitch: 1.35 - 0.75 * t + 0.3 * r() }, (k) => crystal(k, (2.3 + 0.9 * r()) * big, (9.5 + 4 * r()) * big, i + 9)); }
  } },
  // A half ring of rock sugar over the line. The flown line goes through zero.
  crystalGate: { draw(k) {
    const R = 37.5, from = -0.42, arc = Math.PI + 0.84, r = rng(11), leg = (s) => [[s * (R + 6), -92, 0], [s * (R + 1.5), -58, 0], [s * (R - 1.5), -34, 0]];
    k.paint(M.SUGAR, [0.96, 0.74, 0.84]).tube([...leg(1), ...Array.from({ length: 11 }, (_, i) => { const a = from + (i / 10) * arc; return [Math.cos(a) * R, Math.sin(a) * R, 0]; }), ...leg(-1).reverse()], (t) => 3.6 + 5.4 * Math.abs(2 * t - 1) ** 7, { sides: 12, steps: 64, solid: true, ends: '' });
    const n = k.q > 0.6 ? 54 : k.q > 0.35 ? 34 : 24;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = from + t * arc, side = [0, -0.7, 0.7][i % 3], top = Math.sin(Math.PI * t), big = (0.62 + 0.75 * top) * (n > 40 ? 1 : 1.2); k.paint(M.CRYSTAL, ICE[Math.floor(t * 6 + r() * 0.8) % 3]).at(Math.cos(a) * R, Math.sin(a) * R, 0, { roll: a - Math.PI / 2 }, (k) => k.at(0, 0, 0, { pitch: side + 0.2 * (r() - 0.5) }, (k) => k.at(0, 1.6, 0, { roll: (r() - 0.5) * 0.5 }, (k) => crystal(k, (2.6 + 1.4 * r()) * big, (12 + 9 * r()) * big, i + 21)))); }
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const a = r() * TAU; k.paint(M.CRYSTAL, ICE[i % 3]).at(s * (R + 4), -88, 0, { yaw: a, pitch: 0.28 + 0.3 * r() }, (k) => crystal(k, 4 + 2 * r(), 34 + 16 * r(), i + 80)); }
  } },
  river: { draw(k) {
    const step = 6.5 / Math.min(1, k.q * 1.15), ds = [0];
    while (ds.at(-1) < RIVER.long) ds.push(ds.at(-1) + step);
    for (const [at] of DROPS) ds.push(...(k.q > 0.6 ? [at - 1, at + 1, at + 2.2, at + 3.4, at + 5, at + 6.5] : [at, at + 5]));
    ds.sort((a, b) => a - b);
    const rows = ds.filter((d, i) => d <= RIVER.long && (!i || d - ds[i - 1] > 0.4)), n = rows.length - 1, run = [0], end = RIVER.long;
    const lay = (d, r, y) => { const p = RIVER.at(d); return [p.x + p.nx * r, y, p.z + p.nz * r]; }, low = (d) => level(d) - 14 * smooth((d - end + 16) / 14) ** 2, wide = (d) => half(d) * (0.86 + 0.14 * smooth(d / 20));
    for (let i = 1; i <= n; i++) run.push(run[i - 1] + Math.hypot(rows[i] - rows[i - 1], low(rows[i]) - low(rows[i - 1])));
    k.ghost((k) => { k.sheet(2, 26, (i, j) => { const d = (j / 26) * end; return lay(d, (i - 1) * (wide(d) + 4), level(d) + 1); }, { solid: true }); for (const s of [-1, 1]) k.sheet(20, 1, (i, j) => { const d = (i / 20) * end; return lay(d, s * (wide(d) + 5), j ? level(d) + 1 : CLOUD); }, { solid: true }); });
    if (!k.full) return;
    const m = k.cuts(9, 4), steep = (d) => DROPS.reduce((s, [at]) => Math.max(s, smooth((d - at + 2) / 4) * (1 - smooth((d - at - 5) / 6))), 0);
    k.paint(M.FLOW, AMBER, 7).sheet(m, n, (i, j) => { const d = rows[j], x = (i / m) * 2 - 1; return lay(d + steep(d) * (1.2 * Math.sin(i * 2.3) - 0.6), x * wide(d), low(d) + 0.35 * Math.sin(i * 1.9 + d * 0.21) + 0.9 * steep(d) * Math.abs(Math.sin(i * 1.7))); }, { uv: (i, j) => [(i / m) * 19, run[j]] });
    const rim = [[-0.8, -0.8], [0.6, 1.5], [2.6, 2.3], [4.6, 1.5], [5.4, -1.8]], cliff = [[5.0, -1], [6.2, -8], [5.2, -15], [7.5, -26]];
    for (const s of [-1, 1]) {
      const of = (i, count) => (s > 0 ? i : count - i);
      k.paint(M.CREAM, MILK).sheet(4, n, (i, j) => { const d = rows[j], [o, h] = rim[of(i, 4)]; return lay(d, s * (wide(d) + o + 0.7 * Math.sin(d * 0.31 + s)), low(d) + h); });
      k.paint(M.CHOC, COCOA).sheet(n, 3, (i, j) => { const d = rows[of(i, n)], [o, h] = cliff[3 - j]; return lay(d, s * (wide(d) + o + (0.7 + 0.22 * (3 - j)) * Math.sin(d * 0.31 + s) + 0.4 * (3 - j) * Math.sin(d * 0.13 + j)), j ? low(d) + h : CLOUD); });
    }
    // The spring it comes from, and foam below each drop.
    const p = RIVER.at(1), y = level(0);
    k.at(p.x, 0, p.z, (k) => { k.paint(M.CHOC, COCOA).lathe([[17, CLOUD], [14.4, y - 14], [15.6, y - 7], [14.6, y - 1]], { sides: 30 }); k.paint(M.CREAM, MILK).lathe([[15, y - 1.8], [14.4, y + 1.5], [12.4, y + 2.3], [10.4, y + 1.5], [9.4, y - 0.8]], { sides: 30 }); k.paint(M.FLOW, AMBER, 4).lathe([[10, y + 0.3], [0, y + 0.5]], { sides: 20, uv: (u, along) => [u * 40, along] }); });
    for (const [at] of DROPS) for (let i = 0; i < 5; i++) { const x = (i / 4) * 2 - 1, q = lay(at + 6.4 + (i % 2) * 1.5, x * wide(at) * 0.82, level(at + 6) + 0.2); if (k.q > 0.6 || i % 2 === 0) k.paint(M.CREAM, i % 2 ? VANILLA : MILK).at(...q, { scale: [1, 0.7, 1] }, (k) => k.ball(2.4 + (i % 3) * 0.5, { sides: 12, rows: 7 })); }
    foam(k, Array.from({ length: 7 }, (_, i) => { const [x, , z] = lay(end + 4, (i - 3) * 4, 0); return [x, z, 3]; }), VANILLA, 5, { y: -44, size: 7 });
  } },
  // Jelly tarts by the dozen, one above the other, and some run over.
  terrace: { draw(k) {
    const tints = [PINK, TANGERINE, LEMON, LIME, SKY, LILAC], pools = [[0, 0, 15, 46], [20, 10, 12.5, 37], [-17, 13, 14, 31], [4, 27, 15, 24], [31, 29, 13, 17], [-25, 38, 13, 13], [14, 50, 15, 8], [-27, -12, 13, 22]];
    pools.forEach(([x, z, R, y], i) => k.at(x, 0, z, (k) => {
      k.ghost((k) => k.lathe([[R + 1.5, 0], [R, y], [0, y]], { sides: 22, solid: true }));
      if (!k.full) return;
      const waves = Math.round(R * 1.35), n = waves * (k.q > 0.6 ? 4 : 1), rows = k.q > 0.6 ? [[0.80, -y], [0.83, -8], [0.98, -1.4], [1.05, 0], [1.03, 0.9], [0.93, 0.8], [0.90, -0.8]] : [[0.82, -y], [0.86, -7], [1.04, 0], [0.92, 0.7], [0.90, -0.8]];
      k.paint(M.COOKIE, CASE).sheet(n, rows.length - 1, (a, j) => { const q = (a / n) * TAU, [o, h] = rows[j], w = R * o * (n > waves && j < rows.length - 2 ? 1 + 0.032 * Math.cos(q * waves) : 1); return [Math.sin(q) * w, y + h, Math.cos(q) * w]; }, { wrap: true });
      k.paint(M.JELLY, tints[i % 6]).lathe([[R * 0.92, y - 0.7], [R * 0.7, y + 0.5], [0, y + 1.1]], { sides: 26 });
      if (k.q > 0.35 && i % 2 === 0) icing(k, R * 1.045, y + 0.5, { long: 11, lap: R * 0.18, thick: 0.9, every: 6, from: ((i * 1.3) % 2) - 0.8, arc: 1.7, seed: i + 60 });
      if (i % 2) { k.paint(M.CREAM, MILK).at(0, y + 0.6, 0, (k) => dollop(k, 4.6, 5.4)); k.paint(M.GLAZE, tints[(i + 3) % 6]).at(0, y + 7, 0, (k) => k.ball(2.1, { sides: 14, rows: 9 })); }
    }));
  } },
  gums: { draw(k) { for (const [x, z, r, h, tint] of [[0, 0, 30, 52, LILAC], [38, 14, 22, 36, PINK], [-30, 22, 20, 30, MINT]]) k.at(x, 0, z, (k) => k.paint(M.SUGAR, tint).gumdrop(r, h, { solid: true, sides: 30 })); } },
};

const at = (name, s, r, y, o = {}) => [`cd_${name}`, s, r, 0, { world: beside(s, r, y), fixed: true, ...o }];
const bottle = (name, x, y, z) => [`cd_${name}`, 2500, 0, 0, { world: [x, y, z], fixed: true }];
const GATE = 2380, HOW = { yaw: track.yaw(GATE) };
export const PROPS = [
  at('mould', GATE, -39, CLOUD), at('mould', GATE, 39, CLOUD, { yaw: 0.2 }),
  at('bearLime', GATE, -39, CLOUD + 84, { yaw: HOW.yaw + 0.28, scale: 1.04 }), at('bearOrange', GATE, 39, CLOUD + 84, { yaw: HOW.yaw - 0.28, scale: 1.04 }),
  bottle('popLime', 15.1, 7.6, -2324.9), bottle('popOrange', -40.8, -7.6, -2386.3), bottle('popPink', -32.8, -14.6, -2471.9), bottle('popGrape', -86.5, -18.5, -2556),
  at('river', 2610, 0, 0, { world: [0, 0, 0] }),
  ['cd_crystalGate', 2652, 0, 0, { frame: true }], ['cd_crystalGate', 2838, 0, 0, { frame: true }],
  at('spires', 2318, 66, CLOUD, { scale: 1.7 }), at('spires', 2500, 46, CLOUD, { scale: 1.25, yaw: 2 }), at('spires', 2588, -62, CLOUD, { scale: 1.3, yaw: 4 }), at('spires', 2762, -46, CLOUD, { scale: 1.2, yaw: 1 }), at('spires', 2742, 74, CLOUD, { scale: 1.6, yaw: 3 }),
  at('swizzle', 2436, -52, CLOUD, { tilt: 0.06 }), at('swizzle', 2566, 44, CLOUD, { tilt: -0.08, yaw: 2 }), at('swizzle', 2664, -48, CLOUD, { tilt: 0.05, yaw: 4 }), at('swizzle', 2786, 40, CLOUD, { yaw: 1, tilt: -0.06 }),
  at('terrace', 2470, 78, CLOUD, { yaw: -1.2 }), at('terrace', 2560, -84, CLOUD, { yaw: 1.3 }), at('terrace', 2660, 62, CLOUD, { yaw: -1.3 }), at('terrace', 2806, -66, CLOUD, { yaw: 1.4 }),
  at('gums', 2410, 128, CLOUD), at('gums', 2490, -124, CLOUD, { yaw: 2 }), at('gums', 2620, 126, CLOUD, { yaw: 4, scale: 1.2 }), at('gums', 2720, -122, CLOUD, { yaw: 1 }), at('gums', 2850, 92, CLOUD, { yaw: 3 }),
];
