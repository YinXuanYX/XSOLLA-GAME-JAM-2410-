import { rng } from '../../../core/noise.js';
import { bow, bunting, drape, drips, drop, frill, lamppost, line, round, sweet, swirl, walk } from './grove.js';
import { BERRY, COCOA, CRUST, DARK, LEMON, LILAC, LIME, M, MILK, MINT, MIX, PINK, ROSE, SPONGE, TANGERINE, TAU, TEAL, TOFFEE, V, VANILLA, WAFERY, WARM, circle, heart, star } from './kit.js';
import { beside, track } from './route.js';

// Crumbton, the gingerbread village: one street on a cake of its own right under the line, with a square in the middle.
// The ground is flat, so whoever lives here can stand anywhere on it.
const GROUND = -6, FROM = 712, TO = 1000, WIDE = 58, STREET = 7.6, SQUARE = { s: 850, r: 21 };
const BREAD = [0.60, 0.29, 0.095], deg = TAU / 360, mix = (a, b, t) => a + (b - a) * t;

// ---- icing ----

const oblong = (w, d) => [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];

// Icing over a gabled roof. Its ridge runs along z, `rise` above the eaves, which are at zero and stand `half` out.
function snow(k, half, rise, deep, tint, seed = 1, thick = 0.7) {
  if (!k.full) return;
  const random = rng(seed), many = Math.round(deep / 2.2), sides = [drips(random, many), drips(random, many)], ends = [drips(random, Math.round(half)), drips(random, Math.round(half))], fine = k.q > 0.6;
  const cut = fine ? (h) => [[half - 0.5, -0.25 - 1.5 * h], [half + 0.05, -0.45 - 1.6 * h], [half + 0.34, -0.1 - 0.9 * h], [half + 0.24, thick * 0.5], [half - 0.45, (0.45 / half) * rise + thick * 0.95], [half * 0.55, rise * 0.45 + thick], [half * 0.16, rise * 0.84 + thick]] : (h) => [[half - 0.1, -0.3 - 1.3 * h], [half + 0.25, thick * 0.6]];
  const n = cut(0).length, m = fine ? Math.round(deep * 1.25) : 4, z = deep / 2;
  // Both ends curl over the gable, so the icing looks as thick as it is.
  const rows = [[z - 0.3, 1], [z + 0.12, 0.2], ...Array.from({ length: m - 1 }, (_, i) => [z - ((i + 1) / m) * deep, 0]), [-z - 0.12, 0.2], [0.3 - z, 1]];
  k.paint(M.CREAM, tint).sheet(n * 2, rows.length - 1, (i, j) => {
    const [at, sink] = rows[j], left = i < n, [x, y] = i === n ? [0, rise + thick * 1.1] : cut(sides[left ? 0 : 1](Math.max(0, Math.min(1, 0.5 - at / deep))))[left ? i : n * 2 - i];
    return [left ? -x : x, y - (sink ? sink * (0.55 + 0.9 * ends[at > 0 ? 0 : 1](i / (n * 2))) : 0), at];
  });
}

const ridge = (k, y, deep, count, r) => { const n = k.q > 0.4 ? count : Math.ceil(count / 2); for (let i = 0; i < n; i++) k.paint(M.SUGAR, MIX[(i * 3 + 1) % 8]).at(0, y, (0.5 - i / (n - 1)) * deep, (k) => drop(k, r, r * 1.2)); };

// ---- joinery ----

// A window that looks to +z: a warm pane in a frame of icing, with shutters if there is a colour for them.
function pane(k, x, y, z, w, h, shutter = null, light = 2) {
  const a = w / 2, b = h / 2;
  k.at(x, y, z, (k) => {
    k.paint(M.GLOW, WARM, light).mesh([-a, -b, 0, a, -b, 0, a, b, 0, -a, b, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], null, [0, 1, 2, 0, 2, 3]);
    if (k.q < 0.4) return;
    if (shutter) for (const s of [-1, 1]) k.paint(M.GLAZE, shutter).at(s * (a + w * 0.27), 0, 0.12, (k) => k.brick(w * 0.40, h * 1.08, 0.26));
    line(k.paint(M.CREAM, MILK), [V(-a, -b, 0.05), V(a, -b, 0.05), V(a, b, 0.05), V(-a, b, 0.05), V(-a, -b, 0.05)], 0.17);
    if (!k.detail) return;
    line(k, [V(0, -b, 0.03), V(0, b, 0.03)], 0.10); line(k, [V(-a, 0, 0.03), V(a, 0, 0.03)], 0.10);
    k.at(0, -b - 0.2, 0.32, (k) => k.brick(w * 1.22, 0.34, 0.7));
  });
}

// A wafer door with a round top, on a biscuit step.
function door(k, x, z, w, h, tint = WAFERY) {
  const top = Array.from({ length: k.cuts(9, 4) }, (_, i, n = k.cuts(9, 4)) => { const a = (i / (n - 1)) * Math.PI; return [(Math.cos(a) * w) / 2, h - w / 2 + (Math.sin(a) * w) / 2]; });
  k.at(x, 0, z, (k) => {
    k.paint(M.WAFER, tint).cutout([[-w / 2, 0], [w / 2, 0], ...top], 0.5, { back: false });
    if (k.q < 0.4) return;
    line(k.paint(M.CREAM, MILK), [[w / 2, 0], ...top, [-w / 2, 0]].map(([a, b]) => V(a, b, 0.24)), 0.2);
    k.paint(M.COOKIE, CRUST).at(0, 0.22, 1.1, (k) => k.brick(w * 1.5, 0.44, 2, { round: 0.18 }));
    if (k.detail) { k.paint(M.JELLY, PINK).at(w * 0.3, h * 0.42, 0.25, { pitch: Math.PI / 2 }, (k) => drop(k, 0.2, 0.24)); k.paint(M.GLOW, WARM, 2).at(0, h * 0.72, 0.27, { scale: w * 0.16 }, (k) => k.cutout(heart(1, 18), 0.1, { back: false })); }
  });
}

// Stripes of cloth over a shop front. The top edge is at zero, along x.
function awning(k, wide, out, stripes, tint) {
  const w = wide / stripes, lean = 0.55;
  for (let i = 0; i < stripes; i++) k.paint(M.CREAM, i % 2 ? MILK : tint).at((i + 0.5) * w - wide / 2, 0, 0, (k) => {
    k.at(0, 0, 0, { pitch: lean }, (k) => k.at(0, 0, out / 2, (k) => k.brick(w, 0.18, out)));
    if (k.detail) k.at(0, -Math.sin(lean) * out, Math.cos(lean) * out, (k) => k.cutout(circle(w / 2, 12), 0.18));
  });
}

// A crooked chimney that smokes candyfloss.
function chimney(k, x, y, z, h, tint = BREAD, smoke = LILAC) {
  k.at(x, y, z, { roll: 0.10 }, (k) => {
    k.paint(M.COOKIE, tint).at(0, h * 0.35, 0, (k) => k.brick(1.9, h * 0.7, 1.9)).at(-0.16, h * 0.84, 0, { roll: -0.26 }, (k) => k.brick(1.75, h * 0.42, 1.75));
    k.paint(M.CREAM, MILK).at(0.02, h * 1.03, 0, { roll: -0.26 }, (k) => k.lathe([[1.3, -0.1], [1.52, 0.12], [1.45, 0.45], [1.1, 0.62], [0, 0.66]], { sides: 10 }));
    if (k.q > 0.4) for (let i = 0; i < 3; i++) k.paint(M.CREAM, i % 2 ? ROSE : smoke).at(0.5 + i * 0.95, h * 1.03 + 1.5 + i * 1.9, -i * 0.5, (k) => k.ball(0.85 + i * 0.42, { sides: 9, rows: 6 }));
  });
}

const ARC = (cx, cy, rx, ry, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const a = mix(from, to, i / n) * deg; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const LETTERS = {
  C: [ARC(0.34, 0.5, 0.34, 0.5, 48, 312, 9)], R: [[[0, 0], [0, 1], ...ARC(0.30, 0.74, 0.28, 0.26, 90, -90, 5), [0, 0.48]], [[0.26, 0.48], [0.60, 0]]], U: [[[0, 1], ...ARC(0.3, 0.32, 0.3, 0.32, 180, 360, 6), [0.6, 1]]],
  M: [[[0, 0], [0.06, 1]], [[0.06, 1], [0.38, 0.30], [0.70, 1]], [[0.70, 1], [0.76, 0]]], B: [[[0, 0], [0, 1], ...ARC(0.26, 0.76, 0.27, 0.24, 90, -90, 5), [0, 0.52]], [[0.24, 0.52], ...ARC(0.28, 0.26, 0.32, 0.26, 90, -90, 5), [0, 0]]],
  T: [[[0, 1], [0.66, 1]], [[0.33, 1], [0.33, 0]]], O: [ARC(0.36, 0.5, 0.36, 0.5, 90, 450, 12)], N: [[[0, 0], [0, 1]], [[0, 1], [0.60, 0]], [[0.60, 0], [0.60, 1]]],
  S: [[...ARC(0.3, 0.75, 0.27, 0.25, 30, 270, 7), ...ARC(0.3, 0.25, 0.29, 0.25, 90, -150, 7)]], W: [[[0, 1], [0.18, 0]], [[0.18, 0], [0.40, 0.66], [0.62, 0]], [[0.62, 0], [0.80, 1]]], E: [[[0.5, 1], [0, 1], [0, 0], [0.5, 0]], [[0, 0.52], [0.42, 0.52]]],
};
// Words out of the piping bag, `size` metres tall, standing on zero.
function write(k, text, size, fat) {
  const wide = [...text].map((c) => Math.max(...LETTERS[c].flat().map(([x]) => x)));
  let x = -wide.reduce((a, b) => a + b + 0.26, -0.26) / 2;
  [...text].forEach((c, i) => { for (const stroke of LETTERS[c]) k.tube(stroke.map(([a, b]) => V((x + a) * size, b * size, 0)), fat, { sides: 6, straight: true, ends: k.detail ? 'round' : '' }); x += wide[i] + 0.26; });
}

// ---- the cake it stands on ----

// Its edge. It is drawn where it stands, because it follows the line.
const SHORE = Array.from({ length: 360 }, (_, i) => {
  const a = (i / 360) * TAU, c = Math.cos(a), n = Math.sin(a), w = 1 + 0.045 * Math.sin(a * 5 + 1.3) + 0.03 * Math.sin(a * 11), p = track.place((FROM + TO) / 2 - Math.sign(c) * Math.abs(c) ** 0.7 * ((TO - FROM) / 2) * w, Math.sign(n) * Math.abs(n) ** 0.55 * WIDE * w, 0, V());
  return [p.x, p.z];
});

function island(k) {
  const n = k.cuts(120, 34), edge = walk(SHORE, n), lawn = edge.slice(0, -1).map(({ x, z }) => [x, z]);
  const layer = (kind, tint, rows, extra = 0) => k.paint(kind, tint, extra).sheet(n, rows.length - 1, (i, j) => { const { x, z, ox, oz } = edge[i], [y, out] = rows[j]; return [x + ox * out, y, z + oz * out]; }, { wrap: true, uv: (i, j) => [edge[i].run, rows[j][0]] });
  k.paint(M.CREAM, MINT).floor(lawn, GROUND, { solid: true });
  layer(M.CAKE, SPONGE, [[-15, -0.6], [-14.6, 0], [-6.8, 0], [-6.2, -0.4]]);
  layer(M.CREAM, MILK, [[-18.2, -1], [-17.6, 0.8], [-15.9, 1.2], [-14.8, 0.7], [-14.4, -1]]);
  layer(M.CAKE, [0.92, 0.46, 0.50], [[-27, -1], [-26.6, -0.3], [-18.4, -0.3], [-17.9, -0.9]]);
  layer(M.GLAZE, BERRY, [[-29.4, -1.4], [-28.4, 0.6], [-27.2, 0.6], [-26.5, -1]]);
  layer(M.CAKE, SPONGE, [[-42, -4], [-40, -1.4], [-29, -0.6]]);
  layer(M.CHOC, COCOA, [[-68, -36], [-54, -14], [-42, -4]]);
  k.ghost((k) => k.sheet(n, 2, (i, j) => { const { x, z, ox, oz } = edge[i], [y, out] = [[-60, -24], [-40, 0], [GROUND, 0]][j]; return [x + ox * out, y, z + oz * out]; }, { solid: true }));
  k.paint(M.CREAM, MINT); drape(k, SHORE, GROUND - 0.9, { long: 8.5, lap: 4, thick: 1.5, drops: 48, seed: 3 });
  // The street, with a kerb of icing, and the square like one great peppermint.
  const steps = k.cuts(44, 14), at = (s, r, up) => track.place(s, r, 0, V()).setY(GROUND + up);
  k.paint(M.TILE, ROSE).sheet(2, steps, (i, j) => at(mix(FROM - 4, TO + 2, j / steps), (i - 1) * STREET, 0.06).toArray(), { uv: (i, j) => [((i - 1) * STREET) / 2.53, (mix(FROM - 4, TO + 2, j / steps) - FROM) / 2.53] });
  const { x, z } = at(SQUARE.s, 0, 0);
  k.paint(M.SWIRL, LILAC).at(x, GROUND + 0.14, z, (k) => k.floor(circle(SQUARE.r, k.cuts(64, 22)), 0, { uv: (u, v) => [u / SQUARE.r, v / SQUARE.r] }));
  if (k.q < 0.4) return;
  k.paint(M.CREAM, MILK);
  for (const r of [-STREET - 0.3, STREET + 0.3]) for (const [a, b] of [[FROM - 2, SQUARE.s - 19.4], [SQUARE.s + 19.4, TO]]) k.tube(Array.from({ length: 13 }, (_, i) => at(mix(a, b, i / 12), r, 0.1)), 0.48, { sides: 6, steps: 26 });
  k.at(x, GROUND + 0.1, z, { scale: [1, 0.9, 1] }, (k) => { for (const s of [0, Math.PI]) k.tube(Array.from({ length: 13 }, (_, i) => { const a = s + track.yaw(SQUARE.s) + mix(0.40, Math.PI - 0.40, i / 12); return V(Math.sin(a) * SQUARE.r, 0, Math.cos(a) * SQUARE.r); }), 0.55, { sides: 6, steps: 24 }); });
}

// ---- houses. All of them look to +z ----

function cottage(k) {
  const half = 7.2, wall = 8.4, top = 16.4, deep = 12;
  k.paint(M.COOKIE, BREAD).cutout([[-half, 0], [half, 0], [half, wall], [0, top], [-half, wall]], deep, { round: 0.3, solid: true });
  for (const s of [-1, 1]) k.paint(M.WAFER, WAFERY).at(s * 4.22, 12.08, 0, { roll: -s * 0.838 }, (k) => k.brick(12.06, 0.5, deep + 1.5));
  k.at(0, 7.8, 0, (k) => snow(k, 8.35, 9.1, deep + 1.7, MILK, 3));
  ridge(k, 17.5, deep - 1, 6, 0.95);
  door(k, -3.1, 6.05, 3, 5); pane(k, 3.2, 3.9, 6.08, 2.9, 2.9, TEAL); pane(k, 0, 11, 6.08, 2.4, 2.6, PINK);
  for (const s of [-1, 1]) k.at(0, 0, 0, { yaw: s * Math.PI / 2 }, (k) => { for (const x of [-3, 3]) pane(k, x, 4.2, half + 0.08, 2.2, 2.6, k.detail ? TEAL : null); });
  chimney(k, 4.3, 11.6, -2.6, 6.4);
  if (k.q < 0.4) return;
  k.paint(M.CREAM, MILK);
  for (const s of [-1, 1]) for (const z of [-6, 6]) line(k, [V(s * half, 0, z), V(s * half, wall - 0.4, z)], 0.34);
  line(k, [V(-half, 0.3, 6), V(half, 0.3, 6)], 0.3);
  if (!k.detail) return;
  // A porch on two canes, a zigzag across the front, and sweets wherever there was room.
  for (const x of [-5.2, -1]) k.cane([[x, 0, 8.4], [x, 5.4, 8.4]], 0.2, { tint: PINK, sides: 7, ends: '', pitch: 1 });
  k.at(-3.1, 5.3, 7.3, { scale: 0.62 }, (k) => snow(k, 4.1, 2.7, 4.6, ROSE, 7));
  line(k.paint(M.CREAM, MILK), Array.from({ length: 23 }, (_, i) => V(mix(-6.6, 6.6, i / 22), 7.6 + (i % 2) * 0.7, 6.1)), 0.14);
  for (let i = 0; i < 9; i++) { const s = i / 4 - 1, x = s * 5.6; k.paint(M.JELLY, MIX[(i * 5) % 8]).at(x, 14.1 - Math.abs(x) * 1.1, 6, { pitch: Math.PI / 2 }, (k) => drop(k, 0.42, 0.34, 8, 2)); }
  const random = rng(11);
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, t = 0.12 + 0.76 * random(), z = (random() - 0.5) * 12.4; k.paint(M.JELLY, MIX[Math.floor(random() * 8)]).at(s * 8.35 * (1 - t), 7.8 + 9.1 * t + 0.62, z, { roll: -s * 0.82 }, (k) => drop(k, 0.36, 0.30, 6, 2)); }
}

// Three narrow houses that lean on each other, each with a gable of its own.
const GABLES = [
  (w, h) => [[w, h], [w * 0.74, h], [w * 0.74, h + 2.1], [w * 0.48, h + 2.1], [w * 0.48, h + 4.2], [w * 0.22, h + 4.2], [w * 0.22, h + 6.2]],
  (w, h) => [[w, h], [w * 0.97, h + 0.9], [w * 0.74, h + 1.6], [w * 0.55, h + 3], [w * 0.47, h + 4.7], [w * 0.38, h + 5.9], [w * 0.2, h + 6.7]],
  (w, h) => [[w, h], [w * 1.07, h + 0.8], [w * 0.7, h + 3.1], [w * 0.75, h + 3.8], [w * 0.36, h + 6], [w * 0.4, h + 6.7], [0.5, h + 8.4]],
];
function terrace(k, houses) {
  const w = 5.15, d = 11, front = d / 2 - 0.1;
  houses.forEach(([x, h, tint, trim, icing, n]) => k.at(x, 0, 0, (k) => {
    const side = GABLES[n](w, h), shape = [[-w, 0], [w, 0], ...side, ...side.map(([a, b]) => [-a, b]).reverse()], z = front + 0.52, floors = Math.floor((h - 6) / 4.2);
    k.paint(M.COOKIE, BREAD).at(0, h / 2, -0.6, (k) => k.brick(w * 2, h, d, { solid: true }));
    k.paint(M.CREAM, tint).at(0, 0, front, (k) => k.cutout(shape, 1, { round: k.q > 0.4 ? 0.3 : 0, solid: true }));
    k.at(0, h - 0.2, -1.1, (k) => snow(k, w + 0.15, 5.4, d - 0.4, icing, 5 + n));
    k.ghost((k) => k.at(0, h, -1, (k) => k.cutout([[-w, 0], [w, 0], [0, 6]], d - 1, { solid: true })));
    if (k.q > 0.4) line(k.paint(M.CREAM, MILK), [[-w, 0], ...shape.slice(2).reverse().map(([a, b]) => [a, b]), [w, 0]].map(([a, b]) => V(a, b, front + 0.42)), 0.27);
    for (let f = 0; f < floors; f++) for (const s of [-1, 1]) pane(k, s * 2.4, 6.2 + ((f + 0.5) * (h - 6)) / floors, z, 1.75, 2.5, trim);
    pane(k, 0, h + 1.8, z, 1.7, 2, null, 1);
    door(k, n === 1 ? 0 : -2.3, z, 2.7, 4.6, n === 1 ? CRUST : WAFERY); if (n !== 1) pane(k, 2, 2.9, z, 2.6, 2.5, null, 2);
    if (n === 0) k.at(0, 5.7, z, (k) => awning(k, 9.6, 2.6, 8, PINK));
    if (n === 1) k.at(0, 5.6, z - 0.2, (k) => { // half a macaron to stand on
      for (const [y, tone] of [[0, LILAC], [0.72, LILAC]]) k.paint(M.CREAM, tone).at(0, y, 0, (k) => k.lathe([[0, 0], [2.7, 0], [3, 0.3], [2.7, 0.6], [0, 0.6]], { sides: 24 }));
      k.paint(M.CREAM, MILK).at(0, 0.5, 0, (k) => k.lathe([[2.6, 0], [2.75, 0.16], [2.6, 0.32]], { sides: 24 }));
      if (k.detail) { const rail = Array.from({ length: 9 }, (_, i) => { const a = mix(-1.45, 1.45, i / 8); return V(Math.sin(a) * 2.7, 2.6, Math.cos(a) * 2.7); }); line(k, rail, 0.13); for (const p of rail) line(k, [V(p.x, 1.3, p.z), p], 0.09); }
    });
    if (n === 2) { chimney(k, 2.2, h + 1.6, -3.4, 5.6, BREAD, ROSE); if (k.q > 0.4) k.paint(M.GLAZE, LEMON).at(0, h + 9.4, front, (k) => k.cutout(star(1.2, 0.5), 0.5, { round: 0.18 })); }
    if (!k.detail) return;
    for (let i = 0; i < 7; i++) k.paint(M.SUGAR, MIX[(i * 3 + n) % 8]).at((i / 6 - 0.5) * 8.4, h + 0.1 - 0.6, z, { pitch: Math.PI / 2 }, (k) => drop(k, 0.38, 0.32, 7, 2));
    for (const s of [-1, 1]) k.at(s * 2.4, 4.9 + 1.3, z + 0.5, (k) => { if (n === 1) return; k.paint(M.CHOC, COCOA).brick(2.3, 0.5, 0.8); for (let i = 0; i < 4; i++) k.paint(M.CREAM, MIX[(i * 3 + n) % 8]).at((i - 1.5) * 0.52, 0.2, 0.05, (k) => drop(k, 0.3, 0.44, 6, 2)); });
  }));
}

// A cupcake with a front door.
function cupcake(k) {
  frill(k.paint(M.CREAM, PINK), [[6.6, 0], [7.0, 2], [7.9, 6], [8.7, 9], [8.3, 9.35, 0]], 26, 0.06);
  k.ghost((k) => k.lathe([[6.6, 0], [8.7, 9], [10, 9.8], [4.6, 16.5], [0, 22.5]], { solid: true, sides: 26 }));
  k.at(0, 8.7, 0, (k) => swirl(k, 10.3, 13.5, MINT, BERRY, 8));
  k.at(0, 0, 0, { pitch: 0.10 }, (k) => door(k, 0, 6.95, 3, 5.2));
  for (const a of [-68, 68, 180, -122, 122]) k.at(0, 0, 0, { yaw: a * deg }, (k) => k.at(0, 4.4, 7.72, { pitch: 0.2 }, (k) => pane(k, 0, 0, 0, 2.4, 2.4, null)));
  k.at(4.2, 13.4, -3, { roll: -0.22 }, (k) => k.cane([[0, 0, 0], [0, 8, 0]], 0.95, { tint: TOFFEE, sides: 12, ends: 'flat', pitch: 2.2 }));
  const random = rng(6), all = k.detail ? 54 : k.q > 0.4 ? 22 : 8;
  for (let i = 0; i < all; i++) { const t = 0.05 + 0.72 * random(), a = random() * TAU, w = 10.3 * (1 - t) ** 0.72 * 1.10, p = V(Math.sin(a) * w, 8.7 + 13.5 * t ** 0.86, Math.cos(a) * w), e = V(random() - 0.5, random() - 0.5, random() - 0.5).normalize().multiplyScalar(k.detail ? 0.62 : 0.85); k.paint(M.GLAZE, MIX[i % 8]).tube([p.clone().sub(e), p.clone().add(e)], k.detail ? 0.18 : 0.3, { sides: 5, straight: true, ends: k.detail ? 'flat' : '' }); }
  if (k.q > 0.4) for (const x of [5.6, 6.6]) k.paint(M.CREAM, x < 6 ? LILAC : ROSE).at(x, 22.4 + (x - 5.6) * 2.2, -3.4, (k) => k.ball(x - 4.5, { sides: 11, rows: 7 }));
}

function sweetshop(k) {
  const w = 21, d = 13, h = 14.4, z = d / 2;
  k.paint(M.COOKIE, BREAD).at(0, h / 2, 0, (k) => k.brick(w, h, d, { solid: true, round: 0.3 }));
  k.paint(M.CREAM, ROSE).at(0, 3.1, 0.1, (k) => k.brick(w + 0.5, 6.2, d + 0.3, { round: 0.3 }));
  k.paint(M.CREAM, MILK).floor(oblong(w, d), h + 0.45); drape(k, oblong(w, d), h, { long: 2.6, lap: 1.6, thick: 0.8, drops: 17, seed: 9 });
  door(k, 0, z + 0.3, 3.2, 5.2, WAFERY);
  for (const s of [-1, 1]) {
    pane(k, s * 6, 3.4, z + 0.32, 6.6, 3.6, null, 2);
    // Jars in the window.
    if (k.q > 0.4) for (let i = 0; i < 4; i++) k.at(s * 6 + (i - 1.5) * 1.5, 1.72, z + 0.75, (k) => { k.paint(M.JELLY, MIX[(i * 3 + (s > 0 ? 1 : 4)) % 8]).drum(0.55, 1.35, { rim: 0.14, sides: 10 }); k.paint(M.CREAM, MILK).at(0, 1.35, 0, (k) => k.drum(0.42, 0.24, { sides: 10 })); });
    pane(k, s * 6.6, 11.6, z + 0.08, 2.4, 2.8, TEAL);
  }
  pane(k, 0, 11.6, z + 0.08, 2.4, 2.8, TEAL);
  k.at(0, 6.9, z + 0.2, (k) => awning(k, w + 0.6, 4, 14, PINK));
  k.paint(M.CREAM, MILK).at(0, 8.5, z + 0.25, (k) => k.brick(14, 2.5, 0.5, { round: 0.2 }));
  if (k.q > 0.4) k.paint(M.GLAZE, PINK).at(0, 7.65, z + 0.58, (k) => write(k, 'SWEETS', 1.75, 0.2));
  // The sign everybody steers by: one giant sweet on two canes.
  for (const s of [-1, 1]) k.cane([[s * 3.4, h, 1], [s * 3.4, h + 4.4, 1]], 0.5, { tint: TEAL, sides: 9, pitch: 2.4 });
  k.at(0, h + 7.4, 1, { roll: 0.13, yaw: -0.12 }, (k) => sweet(k, 3.9, PINK, 2, LEMON));
  if (k.q < 0.4) return;
  k.paint(M.CREAM, MILK); for (const s of [-1, 1]) for (const e of [-1, 1]) line(k, [V((s * w) / 2, 6.3, e * z), V((s * w) / 2, h - 0.6, e * z)], 0.36);
  for (let i = 0; i < 8; i++) k.paint(M.SUGAR, MIX[(i * 3) % 8]).at((i / 7 - 0.5) * (w - 2.4), h + 0.7, z - 0.7, (k) => drop(k, 0.85, 1.05));
  for (const s of [-1, 1]) k.at(s * 2.7, 0, z + 2.1, (k) => { k.paint(M.CHOC, COCOA).lathe([[0.7, 0], [1, 1.3], [0, 1.3]], { sides: 10 }); line(k.paint(M.CREAM, MILK), [V(0, 1.2, 0), V(0, 3.2, 0)], 0.12); k.paint(M.SWIRL, s < 0 ? TANGERINE : TEAL).at(0, 4.1, 0, { scale: 1.1 }, (k) => k.cutout(circle(1, k.cuts(24, 10)), 0.34, { round: 0.12 })); });
}

// Gingerbread up to the clock, and an ice cream upside down for a steeple.
function clocktower(k) {
  const block = (y, w, h, kind, tint, o) => k.paint(kind, tint).at(0, y + h / 2, 0, (k) => k.brick(w, h, w, o));
  block(0, 11.6, 3.4, M.COOKIE, CRUST, { round: 0.4, solid: true }); block(3.4, 9, 27, M.COOKIE, BREAD, { solid: true }); block(31.4, 9.8, 9.2, M.COOKIE, BREAD, { solid: true });
  block(12.6, 9.9, 1, M.CREAM, MILK, { round: 0.45 }); block(21.6, 9.9, 1, M.CREAM, MILK, { round: 0.45 });
  for (const [y, w, seed] of [[3.4, 11.6, 2], [31.4, 11.4, 5], [41.6, 11.4, 8]]) { if (y > 4) block(y - 1.3, w, 1.3, M.COOKIE, CRUST, { round: 0.3 }); k.paint(M.CREAM, y > 40 ? ROSE : MILK).floor(oblong(w, w), y + 0.3); drape(k, oblong(w, w), y, { long: 2.3, lap: 1.4, thick: 0.6, drops: 14, seed }); }
  k.paint(M.CREAM, MILK); if (k.q > 0.4) for (const x of [-4.5, 4.5]) for (const z of [-4.5, 4.5]) line(k, [V(x, 3.6, z), V(x, 30, z)], 0.38);
  for (let i = 0; i < 4; i++) k.at(0, 0, 0, { yaw: (i * Math.PI) / 2 }, (k) => {
    pane(k, 0, 8.4, 4.58, 2.2, 3.6, PINK); pane(k, 0, 17.4, 4.58, 2.2, 3.6, PINK); pane(k, 0, 26, 4.58, 2.2, 3.6, PINK); if (!i) door(k, 0, 5.8, 3, 5, WAFERY);
    k.at(0, 36, 4.9, (k) => {
      k.paint(M.CREAM, MILK).at(0, 0, 0, { pitch: Math.PI / 2 }, (k) => k.lathe([[3.9, 0], [3.9, 0.35], [3.5, 0.5], [0, 0.5]], { sides: 32 }));
      if (k.q > 0.4) k.paint(M.GLAZE, PINK).hoop(3.9, 0.36, { sides: 7, around: 34 });
      k.paint(M.CHOC, DARK);
      if (k.q > 0.4) for (let h = 0; h < 12; h++) { const a = (h / 12) * TAU, l = h % 3 ? 2.75 : 2.4; line(k, [V(Math.sin(a) * l, Math.cos(a) * l, 0.52), V(Math.sin(a) * 3.15, Math.cos(a) * 3.15, 0.52)], h % 3 ? 0.10 : 0.17); }
      // Ten to two, as in every shop window.
      for (const [a, l, r] of [[-60, 1.9, 0.2], [60, 2.7, 0.15]]) line(k, [V(0, 0, 0.62), V(Math.sin(a * deg) * l, Math.cos(a * deg) * l, 0.62)], r);
      if (k.detail) k.paint(M.JELLY, PINK).at(0, 0, 0.55, { pitch: Math.PI / 2 }, (k) => drop(k, 0.42, 0.3));
    });
  });
  k.paint(M.CREAM, PINK).lathe([[5.6, 41.7], [6.7, 42.6], [6.9, 43.8], [6.2, 45], [5, 45.6]], { sides: 26 }).skirt(6.3, 43.6, { long: 2.4, lap: 1.4, thick: 0.75, drops: 8, seed: 4 });
  k.paint(M.WAFER, WAFERY).lathe([[5.7, 44.6], [0.35, 60]], { sides: 26, uv: (u, along) => [u * 22 + along * 0.55, along * 1.0 - u * 22] });
  k.ghost((k) => k.lathe([[6.8, 42], [6, 45], [0, 60.5]], { sides: 22, solid: true }));
  k.paint(M.GLAZE, LEMON).at(0, 61.4, 0, (k) => k.cutout(star(2.3, 0.5), 1, { round: 0.35 })); k.lamp(0, 61.4, 0, 9, LEMON, 0.5);
}

// Chocolate from a bowl to the one below, in a rope that starts at radius r and lands at `wide`.
function pour(k, a, r, y, wide, low, fat) {
  const n = k.cuts(6, 4), rows = k.cuts(7, 3), c = Math.cos(a), s = Math.sin(a);
  k.sheet(n, rows, (i, j) => { const t = 1 - j / rows, b = (i / n) * TAU, out = mix(r, wide, Math.sqrt(t)) + Math.cos(b) * fat * 0.5, side = Math.sin(b) * fat * (1 + 0.5 * t * t); return [s * out + c * side, mix(y, low, t ** 1.8) + (t ? 0 : 0.12), c * out - s * side]; }, { wrap: true, uv: (i, j) => [(i / n) * 2, (1 - j / rows) * (y - low)] });
}

function fountain(k) {
  const flow = [0.34, 0.135, 0.055];
  k.paint(M.COOKIE, CRUST).lathe([[9.8, 0], [10, 0.4], [10, 1.7], [9.6, 2.1], [8.6, 2.1], [8.4, 1.7], [8.4, 1.2]], { sides: 44, solid: true });
  drape(k.paint(M.CREAM, ROSE), round(9.8), 1.85, { long: 1.2, lap: 1.1, thick: 0.45, drops: 18, seed: 2 });
  k.paint(M.FLOW, flow, 1).lathe([[8.6, 1.45], [0, 1.6]], { sides: 36, uv: (u, along) => [u * 40, -along] });
  k.paint(M.CREAM, VANILLA).lathe([[2.4, 1.4], [1.4, 2.8], [1.05, 6], [0.9, 14]], { sides: 14 });
  for (const [y, r, low, wide, ropes] of [[6.4, 5, 1.5, 6.4, 13], [10.6, 3.3, 6.6, 4.1, 9], [14, 1.9, 10.8, 2.5, 6]]) {
    k.paint(M.CREAM, PINK).lathe([[0.8, y - 1.9], [r * 0.62, y - 1.3], [r * 0.96, y - 0.35], [r * 1.03, y], [r * 0.95, y + 0.22]], { sides: 30 });
    k.paint(M.FLOW, flow, 1).lathe([[r * 0.96, y + 0.2], [0, y + 0.42]], { sides: 24, uv: (u, along) => [u * r * TAU, -along] });
    k.paint(M.FLOW, flow, 3);
    const all = k.q > 0.4 ? ropes : Math.ceil(ropes / 2);
    for (let i = 0; i < all; i++) pour(k, ((i + (y % 1)) / all) * TAU, r * 0.98, y + 0.18, wide, low, (k.q > 0.4 ? 0.44 : 0.7) * (0.8 + 0.4 * ((i * 0.618) % 1)));
  }
  k.paint(M.JELLY, PINK).at(0, 16.7, 0, (k) => k.cutout(heart(2.1, k.cuts(28, 14)), 1.3, { round: 0.5 }));
  k.ghost((k) => k.lathe([[5.6, 1.5], [5.2, 6.2], [2, 13.6], [0, 18]], { sides: 22, solid: true }));
  if (k.q > 0.4) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2; k.paint(M.CREAM, i % 2 ? MILK : ROSE).at(Math.sin(a) * 12.8, 0, Math.cos(a) * 12.8, (k) => k.drum(0.95, 1.15, { rim: 0.3, sides: 12 })); }
}

export const PIECES = {
  townCake: { draw: island },
  // Its name, hung across the street below the line.
  townSign: { draw(k) {
    for (const s of [-1, 1]) { k.cane([[s * 13.4, 0, 0], [s * 13.4, 10, 0], [s * 13.4, 17.4, 0], [s * 13.9, 19.6, 0], [s * 15.7, 20.6, 0], [s * 17.5, 19.6, 0], [s * 18, 17.6, 0]], 0.95, { tint: PINK, steps: 30, pitch: 4 }); k.paint(M.SUGAR, s < 0 ? LEMON : MINT).at(s * 13.4, 0, 0, (k) => drop(k, 2.6, 2.2, 14)); k.at(s * 13.4, 11, 1, (k) => bow(k, 3, TEAL)); }
    k.at(0, 14.2, 0, (k) => {
      k.paint(M.COOKIE, BREAD).cutout([[-13.6, -2.6], [0, -3.3], [13.6, -2.6], [13.6, 2.8], [7, 3.9], [0, 4.3], [-7, 3.9], [-13.6, 2.8]], 1.4, { round: 0.4, solid: true });
      if (k.q > 0.4) line(k.paint(M.CREAM, MILK), [[-13, -2.1], [0, -2.75], [13, -2.1], [13, 2.4], [6.8, 3.4], [0, 3.8], [-6.8, 3.4], [-13, 2.4], [-13, -2.1]].map(([x, y]) => V(x, y, 0.72)), 0.2);
      k.paint(M.CREAM, MILK).at(0, -1.45, 0.85, (k) => write(k, 'CRUMBTON', 3.5, 0.36));
      for (let i = 0; i < 9; i++) { const x = (i / 8 - 0.5) * 24; k.paint(M.SUGAR, MIX[(i * 3) % 8]).at(x, 4.15 - Math.abs(x) * 0.095, 0, (k) => drop(k, 0.9, 1.1)); }
    });
  } },
  townCottage: { draw: cottage },
  townTerrace: { draw(k) { terrace(k, [[-10.5, 18, [0.24, 0.70, 0.52], PINK, MILK, 0], [0, 15, [0.92, 0.36, 0.50], TEAL, MILK, 1], [10.5, 20.5, [0.96, 0.66, 0.28], LILAC, ROSE, 2]]); } },
  townRow: { draw(k) { terrace(k, [[-10.5, 20.5, [0.56, 0.40, 0.84], LEMON, MILK, 2], [0, 16.4, [0.97, 0.52, 0.26], MINT, VANILLA, 0], [10.5, 14.4, [0.28, 0.66, 0.80], PINK, MILK, 1]]); } },
  townCupcake: { draw: cupcake },
  townSweets: { draw: sweetshop },
  townClock: { draw: clocktower },
  townFountain: { draw: fountain },
  townLamp: { draw(k) { lamppost(k, 8.6, PINK, LEMON); } },
  // Lights and flags from one side of the street to the other.
  townStrings: { draw(k) {
    const w = 19, h = 15;
    for (const s of [-1, 1]) { k.cane([[s * w, 0, 0], [s * w, h + 0.6, 0]], 0.42, { tint: s < 0 ? PINK : TEAL, sides: 8, pitch: 2.4 }); k.paint(M.GLAZE, LEMON).at(s * w, h + 1, 0, (k) => drop(k, 0.9, 1)); if (k.q > 0.4) k.paint(M.CREAM, MILK).at(s * w, 0, 0, (k) => drop(k, 1.3, 1)); }
    const at = (t) => V(mix(-w, w, t), h - 9 * t * (1 - t), 0), many = k.q > 0.4 ? 13 : 5, n = k.cuts(14, 4);
    line(k.paint(M.CREAM, MILK), Array.from({ length: n + 1 }, (_, i) => at(i / n)), 0.08);
    for (let i = 0; i < many; i++) { const p = at((i + 0.5) / many), tint = [LEMON, PINK, MINT, LILAC, TANGERINE][i % 5]; k.paint(M.GLOW, tint, 3).at(p.x, p.y - 0.55, p.z, (k) => { k.ball(0.54, { sides: 6, rows: 4 }); k.lamp(0, 0, 0, 3.2, tint, 0.55); }); }
    bunting(k, V(-w, h - 2.4, 0.3), V(w, h - 2.4, 0.3), 3.3, k.q > 0.4 ? 19 : 11, 1.3);
  } },
  townCart: { draw(k) {
    k.paint(M.WAFER, WAFERY).at(0, 1.9, 0, (k) => k.brick(4.4, 1.7, 2.4, { round: 0.12 })); k.paint(M.CREAM, MILK).at(0, 2.8, 0, (k) => k.brick(4.8, 0.24, 2.8, { round: 0.1 }));
    for (const x of [-1.4, 1.4]) for (const z of [-1.3, 1.3]) k.paint(M.COOKIE, CRUST).at(x, 1, z, (k) => k.cutout(circle(1, k.cuts(16, 7)), 0.34, { round: 0.1 }));
    line(k.paint(M.CREAM, MILK), [V(0, 2.8, 0), V(0, 6.4, 0)], 0.13);
    k.paint(M.STRIPE, PINK).at(0, 5.6, 0, (k) => k.lathe([[3.3, 0], [2.9, 0.55], [1.6, 1.3], [0, 1.7]], { sides: 24, uv: (u) => [u * 8, 0] })); k.paint(M.CREAM, ROSE).at(0, 5.6, 0, (k) => k.lathe([[0, 1.3], [3.2, -0.02]], { sides: 16 }));
    const goods = k.detail ? 10 : k.q > 0.4 ? 5 : 3;
    for (let i = 0; i < goods; i++) k.paint(i % 2 ? M.JELLY : M.SUGAR, MIX[(i * 3) % 8]).at(mix(-1.9, 1.9, i / (goods - 1)), 2.9, i % 2 ? 0.7 : -0.5, (k) => drop(k, 0.5, 0.62, 9));
    if (k.detail) k.cane([[2.3, 2.3, 0], [3.4, 2.6, 0], [4.2, 3, 0]], 0.12, { tint: TEAL, sides: 6, steps: 6, pitch: 0.7 });
  } },
  // A little fir of piped cream.
  townTree: { draw(k) {
    const { q } = k;
    k.paint(M.CHOC, COCOA).drum(0.7, 1.9, { sides: 9 });
    if (k.q < 0.4) k.paint(M.CREAM, MINT).lathe([[3.3, 1.5], [1.7, 4.4], [2.4, 4.5], [0, 9.8]], { sides: 18 });
    else { k.q = q * 0.8; for (const [y, r, h] of [[1.4, 3.4, 4.4], [4, 2.65, 3.8], [6.4, 1.8, 3.7]]) k.paint(M.CREAM, MINT).at(0, y, 0, { yaw: y }, (k) => k.rosette(r, h, { lobes: 6, turns: 0.55 })); k.q = q; }
    if (k.q > 0.4) k.paint(M.GLAZE, LEMON).at(0, 10.5, 0, (k) => k.cutout(star(0.95, 0.5), 0.36, { round: 0.12 }));
    if (k.detail) for (let i = 0; i < 11; i++) { const t = i / 11, a = i * 2.4, w = mix(3.3, 1.1, t), y = mix(2.2, 8, t); k.paint(M.GLAZE, MIX[(i * 3) % 8]).at(Math.sin(a) * w, y, Math.cos(a) * w, (k) => k.ball(0.34, { sides: 6, rows: 4 })); }
  } },
  // A fence of wafers with lollipops growing behind it.
  townGarden: { draw(k) {
    const n = k.q > 0.4 ? 9 : 5;
    for (let i = 0; i < n; i++) k.paint(M.CREAM, i % 2 ? ROSE : MILK).at((i / (n - 1) - 0.5) * 12, 0, 0, (k) => { k.at(0, 1.05, 0, (k) => k.brick(0.75, 2.1, 0.3)); if (k.detail) k.paint(M.SUGAR, MIX[(i * 3) % 8]).at(0, 2.1, 0, (k) => drop(k, 0.44, 0.5, 6, 2)); });
    for (const y of k.q > 0.4 ? [0.7, 1.6] : [1.2]) k.paint(M.WAFER, WAFERY).at(0, y, -0.2, (k) => k.brick(12.6, 0.3, 0.22));
    [[-4.2, 3.6, PINK, 0, 1.15], [-1.2, 4.6, LEMON, 6, 1.35], [2, 3.4, TEAL, 0, 1.05], [4.7, 4.2, LILAC, 1, 1.2]].slice(0, k.q > 0.4 ? 4 : 2).forEach(([x, y, tint, extra, r], i) => { line(k.paint(M.CREAM, MILK), [V(x, 0, -2 - (i % 2)), V(x, y, -2 - (i % 2))], 0.12); k.paint(M.SWIRL, tint, extra).at(x, y + r * 0.8, -2 - (i % 2), { scale: r, yaw: (i - 1.5) * 0.2 }, (k) => k.cutout(circle(1, k.cuts(16, 9)), 0.36, { round: 0.13 })); });
    if (k.q > 0.4) for (const [x, z, r] of [[-5.4, -1.8, 1.3], [0.6, -1.7, 1], [3.4, -2, 1.4]]) k.paint(M.SUGAR, LIME).at(x, 0, z, (k) => drop(k, r, r * 1.1, 10));
  } },
};

// ---- where everything stands ----

// On the ground, `r` metres beside the street, turned with it. A house on the right looks left and back at who arrives.
const on = (name, s, r, yaw = 0, scale = 1, o = {}) => [`cd_town${name}`, s, 0, 0, { world: beside(s, r, GROUND), yaw: track.yaw(s) + yaw, scale, fixed: true, ...o }];
const house = (name, s, r, turn = 1.12, scale = 1) => on(name, s, r, -Math.sign(r) * turn, scale);

export const PROPS = [
  ['cd_townCake', 850, 0, 0, { world: [0, 0, 0], fixed: true }],
  on('Sign', 716, 0, 0, 1.12),
  // Left of the street. Past the square it opens into a meadow: beginners swing wide there, so only low things stand near.
  house('Cottage', 731, -31, 1.0, 1.05), house('Terrace', 763, -33), house('Cupcake', 797, -32, 1.1, 1.05), house('Clock', 823, -31, 0.7, 0.92), house('Row', 852, -42, 1.45, 0.95), house('Cottage', 884, -31, 1.25, 1.1), house('Cupcake', 911, -34, 1.1, 0.92),
  house('Cupcake', 742, -51, 0.8, 0.8), house('Cottage', 790, -51, 0.9, 0.9), house('Cottage', 934, -50, 1.1, 0.95), house('Cupcake', 957, -52, 1.1, 0.8), house('Cottage', 980, -49, 1.0, 0.9),
  // Right of it.
  house('Cupcake', 730, 31, 1.0, 1.0), house('Cottage', 756, 39, 1.1, 1.05), house('Row', 787, 40), house('Sweets', 822, 34, 0.95), house('Terrace', 856, 43, 1.5, 0.95), house('Cottage', 886, 31, 1.2, 1.12), house('Terrace', 917, 33), house('Cupcake', 950, 31, 1.0, 1.05), house('Cottage', 976, 30, 0.9, 0.95),
  house('Cottage', 738, 52, 0.7, 0.82), house('Cupcake', 818, 55, 1.0, 0.8), house('Cottage', 892, 53, 1.3, 0.85), house('Cottage', 940, 51, 0.9, 0.85),
  // The square and the street.
  on('Fountain', SQUARE.s, 0),
  ...[726, 754, 782, 810, 890, 918, 946, 974].flatMap((s) => [on('Lamp', s, -9.8), on('Lamp', s, 9.8, Math.PI)]),
  ...[740, 762, 804, 900, 932, 964].map((s, i) => on('Strings', s, 0, i % 2 ? 0.10 : -0.10)),
  on('Cart', 836, 13, -0.7, 1.15), on('Cart', 866, -13.5, 1.9, 1.15), on('Cart', 772, 11.5, -1.4), on('Cart', 957, -21, 1.9),
  ...[[722, -17], [724, 18], [748, -19, 0.8], [779, -20], [772, 25], [809, 17.5, 0.85], [836, -20.5, 0.9], [868, 20], [870, -21, 1.1], [899, -18.5, 0.8], [902, 19.5], [927, -21], [936, -33, 1.1], [944, -38, 0.8], [966, -36, 1.2], [972, -30, 0.75], [934, 18, 0.85], [961, 19], [991, -24, 1.1], [992, 19]].map(([s, r, scale = 1]) => on('Tree', s, r, s, scale)),
  ...[[745, -20.5], [780, 24], [811, -21], [870, 34], [898, 21.5], [938, -22], [952, -30], [977, -22], [964, 21]].map(([s, r]) => on('Garden', s, r, -Math.sign(r) * 1.45)),
];
