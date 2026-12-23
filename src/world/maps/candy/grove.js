import { rng } from '../../../core/noise.js';
import { BERRY, COCOA, CRUST, DARK, GINGER, GRAPE, LEMON, LILAC, LIME, M, MILK, MINT, MIX, PINK, ROSE, SKY, SPONGE, TANGERINE, TAU, TEAL, V, VANILLA, WAFERY, WARM, circle, heart, star } from './kit.js';

// The biscuit dock everyone starts from, and the lollipop grove behind it.

const deg = TAU / 360, mix = (a, b, t) => a + (b - a) * t, dim = (c, f) => c.map((x) => x * f);

// ---- small things, the village uses them as well ----

// A little dome: gumdrops on a ridge, buttons on a wall. Far cheaper than k.gumdrop, and with two `rows` nearly free.
export const drop = (k, r, h = r, sides = 10, rows = 4) => { const n = k.cuts(rows, Math.min(rows, 3)); return k.lathe(Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * (Math.PI / 2); return [i < n ? r * Math.cos(a) ** 0.7 : 0, h * Math.sin(a)]; }), { sides }); };

// A line of icing drawn with a steady hand. Straight from point to point, so it costs next to nothing.
export const line = (k, points, r = 0.3) => k.tube(points, r, { sides: 6, straight: true, ends: '' });

// One of the hundreds and thousands, grown up.
const stick = (k, a, b, r) => (k.detail ? k.tube([a, V().lerpVectors(a, b, 0.14), V().lerpVectors(a, b, 0.86), b], (t) => (t % 1 ? r : r * 0.5), { sides: 6, straight: true, ends: 'flat' }) : k.tube([a, b], r, { sides: 4, straight: true, ends: '' }));

// A triangle seen from both sides.
const pennant = (k, a, b, c) => { const n = V().subVectors(b, a).cross(V().subVectors(c, a)).normalize(), p = [a, b, c].flatMap((v) => v.toArray()); return k.mesh([...p, ...p], [n, n, n].flatMap((v) => v.toArray()).concat([n, n, n].flatMap((v) => [-v.x, -v.y, -v.z])), null, [0, 1, 2, 3, 5, 4]); };

// A string of flags from a to b that hangs `sag` metres in the middle.
export function bunting(k, a, b, sag, flags, size = 1.2) {
  const at = (t) => V().lerpVectors(a, b, t).add(V(0, -4 * sag * t * (1 - t), 0)), n = k.cuts(12, 4);
  line(k.paint(M.CREAM, MILK), Array.from({ length: n + 1 }, (_, i) => at(i / n)), 0.07);
  for (let i = 0; i < flags; i++) { const p = at((i + 0.2) / flags), q = at((i + 0.8) / flags); pennant(k.paint(M.CREAM, MIX[i % MIX.length]), p, V().lerpVectors(p, q, 0.5).add(V(0, -size * 1.5, (i % 3 - 1) * size * 0.22)), q); }
}

// A satin bow `w` wide to each side, tied at zero and facing +z.
export function bow(k, w, tint) {
  k.paint(M.GLAZE, tint);
  for (const x of [-1, 1]) k.at(0, 0, 0, { scale: [x * w, w, w] }, (k) => {
    if (!k.detail) return k.at(0.5, 0.12, 0, { scale: [0.5, 0.32, 0.16] }, (k) => k.ball(1, { sides: 7, rows: 5 }));
    k.at(0, 0, 0, { scale: [1, 1, 3.2] }, (k) => k.tube([[0, 0, 0], [0.42, 0.40, 0.02], [0.86, 0.46, 0.03], [1, 0.14, 0.03], [0.72, -0.10, 0.02], [0.32, -0.08, 0]], 0.075, { sides: 6, steps: 20, closed: true }));
    k.at(0, 0, 0, { scale: [1, 1, 2.6] }, (k) => k.tube([[0, 0, 0], [0.22, -0.42, 0.03], [0.30, -0.80, 0.02], [0.52, -1.12, 0.05]], (t) => 0.06 + 0.05 * t, { sides: 6, steps: 8, ends: 'flat' }));
  });
  k.ball(w * 0.2, { sides: 8, rows: 5 });
}

// Turned like k.lathe, but frilled: a biscuit from a fluted cutter, or the paper case of a cake. The profile runs from the
// bottom up as [radius, y, how much of the frill]. Far away the frills are gone.
export function frill(k, profile, waves, deep, { per = 4, solid = false } = {}) {
  const n = k.detail ? waves * per : k.cuts(60, 14), wide = Math.max(...profile.map(([r]) => r)) * TAU;
  return k.sheet(n, profile.length - 1, (i, j) => { const [r, y, f = 1] = profile[j], a = (i / n) * TAU, l = r * (1 + (k.detail ? deep * f * (Math.abs(Math.cos((a * waves) / 2)) - 0.55) : 0)); return [Math.sin(a) * l, y, Math.cos(a) * l]; }, { wrap: true, solid, uv: (i, j) => [(i / n) * wide, profile[j][1]] });
}

// A wrapped sweet along x: a striped ball and two twists of paper, pleated and seen from both sides.
export function sweet(k, r, tint, extra = 0, paper = tint) {
  k.paint(M.STRIPE, tint, extra).at(0, 0, 0, { scale: [1.35, 1, 1] }, (k) => k.at(0, 0, 0, { roll: -Math.PI / 2 }, (k) => k.lathe(Array.from({ length: k.cuts(12, 6) + 1 }, (_, i, n = k.cuts(12, 6)) => { const a = (i / n - 0.5) * Math.PI; return [i % n ? Math.cos(a) * r : 0, Math.sin(a) * r]; }), { sides: 24, solid: true, uv: (u, along, _, y) => [(y / r) * 0.9, u * 3] })));
  const folds = 9, n = k.detail ? folds * 4 : k.cuts(30, 10), rows = [[1.22, 0.42], [1.42, 0.17], [1.7, 0.42], [2.35, 0.98]];
  for (const side of [-1, 1]) for (const inside of [false, true]) k.paint(M.GLAZE, inside ? dim(paper, 0.82) : paper).sheet(n, rows.length - 1, (i, j) => {
    const a = (inside ? -1 : 1) * side * (i / n) * TAU, [x, w] = rows[j], fold = k.detail ? Math.cos(a * folds) : 0, l = r * w * (1 + 0.16 * fold * (j / 3)), out = r * (x + 0.12 * fold * (j > 2 ? 1 : 0));
    return [side * out, Math.sin(a) * l, Math.cos(a) * l * -1];
  }, { wrap: true });
}

// A candy cane with a light in its hook, `h` tall. The hook reaches toward +x.
export function lamppost(k, h, tint, light) {
  k.cane([[0, 0, 0], [0, h * 0.45, 0], [0, h * 0.80, 0], [h * 0.035, h * 0.93, 0], [h * 0.13, h, 0], [h * 0.225, h * 0.93, 0], [h * 0.25, h * 0.82, 0]], h * 0.032, { tint, sides: 7, steps: 17, ends: k.detail ? 'round' : '', pitch: h * 0.16 });
  if (k.q > 0.4) { k.paint(M.CREAM, MILK); drop(k, h * 0.10, h * 0.07); }
  k.at(h * 0.25, h * 0.70, 0, (k) => { k.paint(M.GLOW, light, 3).ball(h * 0.062, { sides: 10, rows: 7 }); if (k.detail) k.paint(M.CHOC, COCOA).at(0, h * 0.045, 0, (k) => drop(k, h * 0.05, h * 0.05)); k.lamp(0, 0, 0, h * 0.42, light, 0.9); });
}

// A gumdrop with shoulders, the way they come out of the mould.
const gum = (k, r, h, solid = false, sides = 11) => { const n = k.cuts(5, 3), s = Math.min(r * 0.52, h * 0.45), top = r * 0.72; return k.lathe([[0, 0], [r * 0.95, 0], [r, h * 0.06], [top, h - s], ...Array.from({ length: n }, (_, i) => { const a = ((i + 1) / (n + 1)) * (Math.PI / 2); return [top - s + s * Math.cos(a), h - s + s * Math.sin(a)]; }), [top - s, h], [0, h + 0.03 * r]], { solid, sides }); };

// ---- icing for any outline ----

// How far icing hangs at t, 0 to 1 along an edge: next to nothing between the drops, all the way in one.
export function drips(random, count) {
  const n = Math.max(2, count), list = Array.from({ length: n }, (_, i) => [(i + 0.2 + 0.6 * random()) / n, (0.19 + 0.12 * random()) / n, 0.4 + 0.6 * random()]);
  return (t) => { let h = 0; for (const [at, w, l] of list) { const d = Math.abs(t - at), e = Math.min(d, 1 - d) / w; if (e < 2.6) h = Math.max(h, l * Math.exp(-(e ** 3) * 0.4)); } return h; };
}

// Evenly spaced points along a closed outline of [x, z], and the way out at each. Outlines start in front and turn right.
export function walk(outline, n) {
  const m = outline.length, up = [0];
  for (let i = 0; i < m; i++) up.push(up[i] + Math.hypot(outline[(i + 1) % m][0] - outline[i][0], outline[(i + 1) % m][1] - outline[i][1]));
  const at = (t) => { const d = (t - Math.floor(t)) * up[m]; let i = 0; while (i < m - 1 && up[i + 1] < d) i++; const f = (d - up[i]) / (up[i + 1] - up[i] || 1), a = outline[i], b = outline[(i + 1) % m]; return [mix(a[0], b[0], f), mix(a[1], b[1], f)]; };
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, [x, z] = at(t), [px, pz] = at(t - 0.5 / n), [qx, qz] = at(t + 0.5 / n), l = Math.hypot(qx - px, qz - pz) || 1; return { x, z, ox: -(qz - pz) / l, oz: (qx - px) / l, run: t * up[m] }; });
}
export const round = (r, n = 72) => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * TAU) * r, Math.cos((i / n) * TAU) * r]);

// Icing that has run over the edge of such an outline, whose lid is at `y`.
export function drape(k, outline, y, { long = 2, lap = 1, thick = 0.5, drops = 12, seed = 1 } = {}) {
  if (!k.full) return;
  const n = k.cuts(drops * 6, Math.min(12, drops * 2)), edge = walk(outline, n), hang = drips(rng(seed), drops), fine = k.q > 0.6;
  const rows = (l) => (fine ? [[0, -l - thick * 0.3], [thick * 0.5, -l - thick * 0.75], [thick * 1.1, -l * 0.94], [thick, -l * 0.5], [thick * 0.95, -thick * 0.1], [thick * 0.6, thick * 0.6], [-lap * 0.2, thick * 0.95], [-lap * 0.75, thick * 0.9], [-lap, -0.05]] : [[thick * 0.6, -l], [thick, 0], [0, thick * 0.9], [-lap, -0.05]]);
  k.sheet(n, rows(0).length - 1, (i, j) => { const { x, z, ox, oz } = edge[i], [out, h] = rows(long * (0.18 + 0.82 * hang(i / n)))[j]; return [x + ox * out, y + h, z + oz * out]; }, { wrap: true });
}

// Cream from a wide nozzle with something on top.
export function swirl(k, r, h, tint, cherry = BERRY, lobes = 7) {
  k.paint(M.CREAM, tint).rosette(r, h, { lobes });
  k.paint(M.GLAZE, cherry).at(0, h * 0.97, 0, (k) => k.ball(r * 0.24, { sides: 12, rows: 8 }));
  if (k.detail) k.paint(M.CHOC, COCOA).tube([[0, h * 0.97 + r * 0.2, 0], [r * 0.06, h * 0.97 + r * 0.42, 0], [r * 0.24, h * 0.97 + r * 0.58, 0]], r * 0.028, { sides: 4, steps: 4 });
}

// ---- lollipops ----

// A swirl on a stick. The middle of the sweet is at zero and the stick goes down into the clouds.
function lolly(k, R, tint, extra, { deep = 0.23, down = 120, rod = 0.072 } = {}) {
  const d = R * deep, half = k.detail ? [[0.45, 0.96], [0.75, 0.78], [0.93, 0.44]] : [[0.8, 0.72]], at = (s) => half.map(([r, h]) => [R * r, s * d * h]);
  k.paint(M.SWIRL, tint, extra).at(0, 0, 0, { pitch: Math.PI / 2 }, (k) => k.lathe([[0, -d], ...at(-1), [R, 0], ...at(1).reverse(), [0, d]], { sides: k.detail ? 44 : 58, solid: true, uv: (u, along, r) => [(r / R) * Math.sin(u * TAU), (r / R) * Math.cos(u * TAU)] }));
  k.paint(M.CREAM, MILK).tube([[0, -R * 0.96, 0], [0, -down, 0]], R * rod, { sides: 10, ends: '', solid: true });
}

// A heart on a stick with a piped rim.
function sweetheart(k, R, tint, rim, down = 110) {
  k.paint(M.GLAZE, tint).cutout(heart(R, k.cuts(36, 16)), R * 0.42, { round: R * 0.16, solid: true });
  if (k.q > 0.4) for (const z of [-1, 1]) k.paint(M.CREAM, rim).tube([...heart(R * 0.74, k.cuts(30, 14)), heart(R * 0.74)[0]].map(([x, y]) => V(x, y + R * 0.02, z * R * 0.21)), R * 0.055, { sides: 6, straight: true, ends: '' });
  k.paint(M.CREAM, MILK).tube([[0, -R * 0.8, 0], [0, -down, 0]], R * 0.08, { sides: 9, ends: '', solid: true });
}

// A ball on a stick, striped from pole to pole.
function ball(k, r, tint, extra, down = 110) {
  k.paint(M.STRIPE, tint, extra).at(0, 0, 0, { roll: 0.35, pitch: 0.3 }, (k) => k.lathe(Array.from({ length: k.cuts(16, 6) + 1 }, (_, i, n = k.cuts(16, 6)) => { const a = (i / n - 0.5) * Math.PI; return [i % n ? Math.cos(a) * r : 0, Math.sin(a) * r]; }), { sides: 26, solid: true, uv: (u, along, _, y) => [(y / r) * 1.15, u] }));
  k.paint(M.CREAM, MILK).tube([[0, -r * 0.95, 0], [0, -down, 0]], r * 0.11, { sides: 9, ends: '', solid: true });
}

// A unicorn's horn on a stick: ropes of sugar in several colours wound round each other up to a point.
function horn(k, r, h, tints, turns) {
  const n = tints.length, w = k.cuts(5, 2), rows = k.cuts(48, 14), size = (t) => r * Math.min(1, (t / 0.10) ** 0.5) * (1 - t) ** 0.8;
  tints.forEach((tint, c) => k.paint(M.GLAZE, tint).sheet(w, rows, (i, j) => { const t = j / rows, x = i / w - 0.5, a = ((c + x) / n + t * turns) * TAU, l = size(t) * (0.72 + 0.32 * Math.cos(x * Math.PI)); return [Math.sin(a) * l, h * t, Math.cos(a) * l]; }));
  k.ghost((k) => k.lathe([[0, 0], [r * 0.95, h * 0.1], [0, h]], { solid: true, sides: 20 }));
}

// ---- doughnuts ----

const RING = 25.2, DOUGH = 7;
// A place on the icing of a doughnut: `a` round the ring and `b` across the bar, 0 outside, a quarter turn in front.
const onRing = (a, b, r = DOUGH * 1.075, R = RING) => { const x = R + Math.cos(b) * r; return V(Math.cos(a) * x, Math.sin(a) * x, Math.sin(b) * r); };

function sprinkled(k, count, long, fat, seed) {
  const random = rng(seed), all = k.detail ? count : k.q > 0.4 ? count * 0.6 : count * 0.3, thick = k.detail ? 1 : k.q > 0.4 ? 1.25 : 1.6;
  for (let i = 0; i < all; i++) {
    const a = ((i * 0.618034) % 1) * TAU, b = mix(0.25, 2.75, ((i * 0.7548 + 0.2) % 1)), turn = random() * Math.PI, tint = MIX[Math.floor(random() * MIX.length)];
    const da = (Math.cos(turn) * long * thick) / 2 / (RING + Math.cos(b) * DOUGH), db = (Math.sin(turn) * long * thick) / 2 / DOUGH;
    stick(k.paint(M.GLAZE, tint), onRing(a - da, b - db, DOUGH * 1.10), onRing(a + da, b + db, DOUGH * 1.10), fat * thick);
  }
}

// ---- cake islets ----

// A round cake that floats: icing over the edge, two layers of cream, and a ragged underside. The top is at zero.
function islet(k, R, deep, { icing, sponge = SPONGE, cream = MILK, seed = 1, kind = M.CREAM, drops = 9 }) {
  const layer = (a, b, out) => [[R * 0.97 * out, -deep * b], [R * out, -deep * (b - 0.02)], [R * out, -deep * (a + 0.02)], [R * 0.97 * out, -deep * a]];
  k.paint(M.CAKE, sponge).lathe(layer(0.02, 0.34, 1), { sides: 30 }).lathe(layer(0.42, 0.72, 0.985), { sides: 30 });
  k.paint(M.CREAM, cream).lathe([[R * 0.9, -deep * 0.43], [R * 1.012, -deep * 0.41], [R * 1.02, -deep * 0.38], [R * 1.012, -deep * 0.35], [R * 0.9, -deep * 0.33]], { sides: 30 });
  // Crumbs and chocolate below, coming to a crooked point.
  const random = rng(seed), n = k.cuts(26, 9), bumps = Array.from({ length: 4 }, () => random() * TAU);
  k.paint(M.CHOC, COCOA).sheet(n, k.cuts(6, 3), (i, j) => { const t = j / k.cuts(6, 3), a = (i / n) * TAU, w = R * 1.0 * t ** 0.62 * (1 + (1 - t) * t * 0.9 * Math.sin(a * 3 + bumps[0]) * Math.cos(a * 2 + bumps[1])); return [Math.sin(a) * w + R * 0.12 * (1 - t), -deep * mix(1.75, 0.71, t), Math.cos(a) * w]; }, { wrap: true });
  drape(k.paint(kind, icing).lathe([[R - 1.2, 0.02], [0, 0.45]], { sides: 30 }), round(R), -0.75, { long: deep * 0.44, lap: 2, thick: 0.85, seed, drops });
  k.ghost((k) => k.lathe([[0, -deep * 1.75], [R * 0.8, -deep], [R, -deep * 0.7], [R, 0], [0, 0.4]], { solid: true, sides: 26 }));
}

// Candyfloss in a paper cone: one big soft cloud of it, wound round and round, and a few wisps that got away.
function floss(k, h, r, tint, pale, seed = 1) {
  const random = rng(seed), o = random() * TAU, n = k.cuts(26, 8), rows = k.cuts(17, 5), lean = (random() - 0.5) * r * 0.3;
  k.paint(M.STRIPE, tint).lathe([[r * 0.13, 0], [r * 0.46, h * 0.47], [r * 0.5, h * 0.48]], { sides: 16, uv: (u) => [u * 5, 0] });
  k.paint(M.CREAM, tint).sheet(n, rows, (i, j) => { const t = j / rows, a = (i / n) * TAU, l = r * Math.max(0.001, Math.sin(Math.PI * t ** 0.86)) ** 0.62 * (1 + (k.detail ? 0.06 * Math.sin(t * 34 + a * 2) : 0) + 0.07 * Math.sin(a * 3 + o + t * 3) + 0.05 * Math.sin(a * 5 - o)); return [Math.sin(a) * l + lean * t, mix(h * 0.38, h, t), Math.cos(a) * l]; }, { wrap: true });
  k.paint(M.CREAM, pale);
  for (let i = 0; i < (k.q > 0.4 ? 5 : 2); i++) { const a = o + i * 2.4, t = 0.40 + 0.10 * i, s = r * (0.60 - 0.05 * i); k.at(Math.sin(a) * r * 0.52 + lean * t, mix(h * 0.38, h, t), Math.cos(a) * r * 0.52, { yaw: a, scale: [1, 0.80, 1] }, (k) => k.ball(s, { sides: 11, rows: 7 })); }
  k.ghost((k) => k.at(0, h * 0.69, 0, { scale: [1, 1.2, 1] }, (k) => k.ball(r * 0.96, { solid: true, sides: 14, rows: 9 })));
}

// ---- the dock ----

const DOCK = 27;

// A cupcake that sells cupcakes. Its hatch looks to +z.
function kiosk(k, paper, cream, awning) {
  frill(k.paint(M.CREAM, paper), [[2.7, 0], [3.0, 0.9], [3.35, 2.6], [3.7, 4.1], [3.55, 4.25, 0]], 18, 0.075, { per: 3 });
  k.ghost((k) => k.lathe([[2.8, 0], [3.7, 4.2], [4.2, 4.6], [1.6, 7.4], [0, 8.8]], { solid: true, sides: 20 }));
  k.at(0, 4.0, 0, (k) => swirl(k, 4.35, 4.6, cream));
  k.paint(M.GLOW, WARM, 2).at(0, 2.55, 3.1, (k) => k.brick(2.9, 1.5, 0.9));
  k.paint(M.WAFER, WAFERY).at(0, 1.72, 3.6, (k) => k.brick(3.6, 0.24, 1.3));
  // A striped awning with a scalloped edge.
  for (let i = 0; i < 6; i++) k.paint(M.CREAM, i % 2 ? MILK : awning).at((i - 2.5) * 0.66, 3.45, 3.95, { pitch: 0.62 }, (k) => { k.brick(0.66, 0.12, 1.7); if (k.detail) k.at(0, 0, 0.85, { pitch: Math.PI / 2 - 0.62 }, (k) => k.at(0, 0, 0, { scale: [1, 1, 0.6] }, (k) => k.drum(0.33, 0.12, { sides: 10 }))); });
  if (!k.detail) return;
  for (let i = 0; i < 3; i++) k.at((i - 1) * 1.05, 1.86, 3.9, (k) => { k.paint(M.CREAM, [LEMON, LILAC, PINK][i]).lathe([[0.2, 0], [0.3, 0.32], [0, 0.32]], { sides: 9 }); k.paint(M.CREAM, [ROSE, MILK, MINT][i]).at(0, 0.28, 0, (k) => drop(k, 0.36, 0.42)); });
  const random = rng(5);
  for (let i = 0; i < 16; i++) { const t = 0.08 + 0.7 * random(), a = random() * TAU, w = 4.35 * (1 - t) ** 0.72 * 1.12, p = V(Math.sin(a) * w, 4.0 + 4.6 * t ** 0.86, Math.cos(a) * w), d = V(random() - 0.5, random() - 0.5, random() - 0.5).normalize().multiplyScalar(0.3); stick(k.paint(M.GLAZE, MIX[i % 8]), p.clone().sub(d), p.clone().add(d), 0.09); }
}

function dock(k) {
  const lie = (y, build) => k.at(0, y, 0, { pitch: -Math.PI / 2 }, build), out = (a, r) => [Math.sin(a * deg) * r, Math.cos(a * deg) * r]; // angles start straight behind the racers
  // The floor is one flat lid, whatever is painted on it.
  k.ghost((k) => k.lathe([[0, -9], [22, -8.4], [DOCK, -7], [DOCK, 0], [0, 0]], { solid: true, sides: 72 }));
  k.paint(M.SPRINKLE, ROSE).floor(circle(25.3, k.cuts(72, 24)), 0);
  drape(k.paint(M.GLAZE, PINK), round(DOCK - 0.3), -0.95, { long: 4.2, lap: 1.9, thick: 1, drops: 24, seed: 4 });
  // Two biscuits with cream between them.
  const biscuit = (y) => frill(k.paint(M.COOKIE, CRUST), [[21, y - 2.9, 0], [25.6, y - 2.8], [26.7, y - 2.3], [26.9, y - 1.5], [26.6, y - 0.6], [25.6, y, 0]], 42, 0.034, { per: 3 });
  biscuit(-0.6); biscuit(-5.2);
  k.paint(M.CREAM, VANILLA).lathe([[24.2, -5.5], [25.8, -5.1], [26.2, -4.4], [25.8, -3.7], [24.4, -3.2]], { sides: 56 });
  // The peak of whipped cream they were set down on.
  const n = k.cuts(45, 14), rows = k.cuts(11, 5);
  k.paint(M.CREAM, MILK).sheet(n, rows, (i, j) => { const t = 1 - j / rows, b = (i / n) * TAU, w = mix(17, 40, t ** 1.4) * (1 + 0.05 * Math.sin(t * 26)) * (1 + 0.13 * Math.cos(b * 9)), a = b + t * 1.6; return [Math.sin(a) * w, mix(-7.6, -66, t), Math.cos(a) * w]; }, { wrap: true });
  // A peppermint in the middle, with a ring of cream round it.
  lie(0.03, (k) => k.at(0, 0, 0, { scale: 10.6 }, (k) => k.paint(M.SWIRL, PINK).cutout(circle(1, k.cuts(56, 20)), 0.002, { back: false })));
  if (k.q > 0.4) k.paint(M.CREAM, MILK).lathe([[11.0, 0.01], [10.95, 0.11], [10.75, 0.19], [10.5, 0.11], [10.4, 0.01]], { sides: 72 });
  // The start line: a chequered band between two piped ones, and a mark on the floor for every racer.
  k.paint(M.TILE, COCOA).at(0, 0.055, -3.6, (k) => k.floor([[-12, -1], [12, -1], [12, 1], [-12, 1]], 0, { uv: (x, z) => [x, z] }));
  for (const z of [-4.75, -2.45]) k.paint(M.CREAM, MILK).at(0, 0.05, z, { scale: [1, 0.5, 1] }, (k) => k.tube([V(-12.2), V(12.2)], 0.3, { sides: 12, ends: k.detail ? 'round' : '' }));
  [-7.8, -2.6, 2.6, 7.8].forEach((x, i) => [0, 6].forEach((z, j) => { const tint = [LEMON, MINT, LILAC, TANGERINE, SKY, LIME, ROSE, GRAPE][i + j * 4]; k.paint(M.GLAZE, tint).at(x, 0.06, z, (k) => k.floor(circle(1.45, k.cuts(40, 10)))); if (k.detail) { k.paint(M.CREAM, MILK).at(x, 0.045, z, (k) => k.floor(circle(1.68, 40))); k.at(x, 0.09, z, (k) => k.paint(M.CREAM, MILK).floor((j ? heart(0.78, 20) : star(0.86, 0.5)).map(([a, b]) => [a, -b]))); } }));
  // Arrows, for whoever is still asleep.
  for (let i = 0; i < 3; i++) k.paint(M.GLAZE, i % 2 ? MILK : LEMON).at(0, 0.05, -9.5 - i * 4.2, (k) => k.floor([[-4.2, 2.6], [0, 0], [4.2, 2.6], [4.2, 0.7], [0, -1.9], [-4.2, 0.7]]));
  // Lamps, bunting and gumdrops all round the back.
  const posts = [-84, -50, -17, 17, 50, 84], tall = 10.5;
  posts.forEach((a, i) => { const [x, z] = out(a, 24); if (k.q < 0.4 && i % 5) return; k.at(x, 0, z, { yaw: (a + 90) * deg }, (k) => lamppost(k, tall, i % 2 ? PINK : TEAL, [ROSE, LEMON, MINT][i % 3])); });
  if (k.q > 0.4) for (let i = 0; i < 5; i++) { const [x, z] = out(posts[i], 24), [u, v] = out(posts[i + 1], 24); bunting(k, V(x, tall * 0.9, z), V(u, tall * 0.9, v), 1.7, k.detail ? 11 : 7, 1.15); }
  for (let i = 0; i < 17; i++) { const a = -80 + i * 10; if (posts.some((p) => Math.abs(p - a) < 5) || (i % 2 && k.q < 0.4)) continue; const [x, z] = out(a, 24.3); k.paint(M.SUGAR, MIX[(i * 3) % 8]).at(x, 0, z, (k) => gum(k, 1.1, 1.4)); }
  // Flat buttons where the way is open.
  if (k.detail) for (let i = 0; i < 15; i++) { const [x, z] = out(103 + i * 11, 24.2); k.paint(M.JELLY, MIX[(i * 5) % 8]).at(x, 0, z, (k) => drop(k, 0.62, 0.17, 8)); }
  for (const s of [-1, 1]) { const [x, z] = out(s * 66, 19.5); k.at(x, 0, z, { yaw: s * 66 * deg + Math.PI }, (k) => kiosk(k, ...(s < 0 ? [LILAC, MINT, PINK] : [LEMON, ROSE, TEAL]))); }
  // A gingerbread heart for the photograph.
  { const [x, z] = out(0, 21.5); k.at(x, 3.4, z, { yaw: Math.PI }, (k) => { k.paint(M.COOKIE, GINGER).cutout(heart(3.4, k.cuts(32, 14)), 0.8, { round: 0.3, solid: true }); k.paint(M.CREAM, MILK); line(k, [...heart(2.9, 26), heart(2.9, 26)[0]].map(([a, b]) => V(a, b, 0.42)), 0.16); k.paint(M.SUGAR, PINK).at(0, 0.2, 0.36, { pitch: Math.PI / 2 }, (k) => drop(k, 1.0, 0.7)); }); }
}

// ---- the gumball machine ----

function gumballs(k) {
  const R = 27, top = 87, random = rng(12), body = TEAL, trim = MILK;
  // Foot, waist and works.
  k.paint(M.GLAZE, body).lathe([[24, -14], [24, 3], [23, 5.5], [19, 7.5], [13, 9.5], [10.2, 14], [9.2, 21], [10.2, 28], [13, 32.5], [17, 35]], { sides: 36 });
  k.paint(M.GLAZE, body).lathe([[17.6, 38], [18.6, 41], [18.2, 52], [16.6, 58.5]], { sides: 36 });
  k.paint(M.CREAM, trim).lathe([[17, 34.6], [18.9, 35.4], [19.2, 36.6], [18.9, 37.8], [17.2, 38.4]], { sides: 36 }).lathe([[16.4, 58], [18.6, 58.8], [19.2, 60.6], [18.8, 62.6], [17, 63.6]], { sides: 36 });
  k.paint(M.STRIPE, PINK).lathe([[24.2, -3], [24.9, -2], [24.9, 1.6], [24.2, 2.6]], { sides: 36, uv: (u, along) => [along * 0.05, u * 18] });
  k.ghost((k) => { k.lathe([[24, -14], [24, 4], [12, 10], [9.4, 21], [13, 33], [19, 36], [18.4, 52], [18.6, 61]], { solid: true, sides: 26 }); k.at(0, top, 0, (k) => k.ball(R, { solid: true, sides: 34, rows: 24 })); k.lathe([[14, top + 23], [15, top + 27], [9, top + 33], [0, top + 38]], { solid: true, sides: 24 }); });
  // The glass is the far wall of the globe, seen from inside, so what lies in it stands free.
  const n = k.cuts(40, 16), rows = k.cuts(20, 8);
  k.paint(M.GLAZE, [0.66, 0.86, 0.93]).sheet(n, rows, (i, j) => { const e = (j / rows - 0.5) * Math.PI, a = (-i / n) * TAU; return [Math.sin(a) * Math.cos(e) * R, top + Math.sin(e) * R, Math.cos(a) * Math.cos(e) * R]; }, { wrap: true });
  // Gumballs up to a little over the middle: one shell of them against the glass and a heap on top.
  const fill = 7, deepest = R - 4.6, heap = (x, y, z, r, d) => { const flatten = Math.acos(Math.max(-1, Math.min(1, d.y))), spin = Math.atan2(d.x, d.z), m = k.cuts(4, 2); k.paint(M.GLAZE, MIX[Math.floor(random() * MIX.length)]).at(x, y, z, { yaw: spin, pitch: flatten }, (k) => k.lathe(Array.from({ length: m + 1 }, (_, i) => { const a = (i / m) * (Math.PI / 2); return [i < m ? Math.cos(a) * r : 0, Math.sin(a) * r]; }), { sides: k.q > 0.4 ? 12 : 28 })); };
  const dots = k.q > 0.4 ? 118 : 74, size = k.q > 0.4 ? 4.35 : 5.5;
  for (let i = 0; i < dots; i++) { const y = 1 - (2 * (i + 0.5)) / dots, a = i * 2.399963, w = Math.sqrt(1 - y * y), d = V(Math.sin(a) * w, y, Math.cos(a) * w); if (y * R > fill - 2 + 3 * Math.sin(a * 2) || y < -0.80) continue; const p = d.clone().multiplyScalar(deepest + 0.5); heap(p.x, top + p.y, p.z, size, d); }
  for (let i = 0; i < (k.q > 0.4 ? 17 : 8); i++) { const a = i * 2.4, w = Math.sqrt(i + 0.4) * 5.2, h = fill + 4.5 - w * 0.14 + random() * 1.6; heap(Math.sin(a) * w, top + h, Math.cos(a) * w, size, V(0, 1, 0)); }
  k.paint(M.GLAZE, dim(PINK, 0.5)).lathe([[12, top - R * 0.86], [R * 0.72, top - R * 0.52], [R * 0.86, top - 4], [R * 0.86, top + fill], [0, top + fill + 5]], { sides: 26 });
  // Where the light catches the glass.
  for (const turn of [-38, 82, 202]) for (const [from, wide, low, high] of [[0, 15, 6, 52], [19, 5, 14, 46]]) k.paint(M.GLOW, MILK, 1).sheet(k.cuts(5, 2), k.cuts(8, 3), (i, j) => { const u = i / k.cuts(5, 2), v = j / k.cuts(8, 3), e = mix(low, high, v) * deg, a = (turn + from + wide * mix(0.14, 0.86, u) + (u - 0.5) * wide * 0.28 * Math.sin(v * Math.PI)) * deg; return [Math.sin(a) * Math.cos(e) * R * 1.004, top + Math.sin(e) * R * 1.004, Math.cos(a) * Math.cos(e) * R * 1.004]; });
  k.paint(M.GLAZE, MILK);
  if (k.q > 0.4) for (let i = 0; i < 6; i++) k.at(0, top, 0, { yaw: (i * 60 + 22) * deg }, (k) => k.at(0, 0, 0, { yaw: -Math.PI / 2 }, (k) => k.hoop(R * 1.004, 0.34, { from: -1.05, arc: 2.25, sides: 5, around: 34 })));
  // The lid, with a cherry of a knob.
  k.paint(M.GLAZE, body).lathe([[16.4, top + 24.6], [15.6, top + 27.6], [11, top + 31.4], [4.4, top + 33.6], [3.4, top + 35]], { sides: 34 });
  k.paint(M.CREAM, trim).lathe([[16.2, top + 21.2], [17.7, top + 22.4], [17.9, top + 24], [16.4, top + 25]], { sides: 34 });
  k.paint(M.GLAZE, PINK).at(0, top + 38.4, 0, (k) => k.ball(4.4, { sides: 20, rows: 12 }));
  // The plate with the crank, the slot and the chute.
  k.at(0, 47, 17.6, (k) => {
    k.paint(M.CREAM, trim).cutout([[-7.6, -8], [7.6, -8], [8.6, 0], [7.4, 8.6], [-7.4, 8.6], [-8.6, 0]], 3, { round: 0.8 });
    k.paint(M.GLAZE, PINK).at(0, 1.6, 1.5, { pitch: Math.PI / 2 }, (k) => k.lathe([[5.2, 0], [5.2, 0.8], [4.4, 1.4], [0, 1.5]], { sides: 26 }));
    k.paint(M.GLAZE, LEMON).at(0, 1.6, 4.0, { roll: 0.5 }, (k) => { k.brick(8.6, 2.1, 1.9, { round: 0.8 }); k.at(0, 0, 0.6, { pitch: Math.PI / 2 }, (k) => drop(k, 1.7, 1.4, 14)); });
    k.paint(M.CHOC, DARK).at(4.9, 6.6, 1.55, (k) => k.brick(0.7, 2.6, 0.3));
  });
  k.at(0, 36.5, 18.4, (k) => {
    k.paint(M.CHOC, DARK).at(0, -5.5, -2.6, { scale: [1, 1, 0.5] }, (k) => k.at(0, 0, 0, { pitch: Math.PI / 2 }, (k) => k.drum(5.4, 7, { sides: 22 })));
    k.paint(M.CREAM, trim).at(0, -5.5, 1.1, (k) => k.hoop(5.6, 1.05, { around: 26, sides: 8 }));
    // A tongue of a slide with a gumball about to go.
    k.paint(M.GLAZE, PINK).sheet(k.cuts(8, 3), k.cuts(8, 3), (i, j) => { const u = i / k.cuts(8, 3) - 0.5, v = 1 - j / k.cuts(8, 3); return [u * 9.4 * (1 - 0.12 * v), -9.2 - 8.5 * v ** 1.5 + 3.4 * (2 * u) ** 2, -1 + v * 15]; });
    k.paint(M.GLAZE, dim(PINK, 0.7)).sheet(k.cuts(8, 3), k.cuts(8, 3), (i, j) => { const u = 0.5 - i / k.cuts(8, 3), v = 1 - j / k.cuts(8, 3); return [u * 9.4 * (1 - 0.12 * v), -9.6 - 8.5 * v ** 1.5 + 3.4 * (2 * u) ** 2, -1 + v * 15]; });
    k.paint(M.GLAZE, LEMON).at(0, -8.2, 8.4, (k) => k.ball(3.6, { solid: true, sides: 18, rows: 11 }));
    // And those that went before it.
    [[TANGERINE, 1.5, -13, 22], [LILAC, -2.5, -10, 32], [MINT, 3, -20, 42], [ROSE, -1, -37, 49]].forEach(([tint, x, y, z]) => k.paint(M.GLAZE, tint).at(x, y, z, (k) => k.ball(3.6, { solid: true, sides: 18, rows: 11 })));
  });
}

// ---- a gummy bear with a lollipop of his own ----

function bear(k) {
  islet(k, 19, 13, { icing: MINT, seed: 8, drops: 11 });
  const blob = (x, y, z, sx, sy, sz, turn = {}, solid = true) => k.at(x, y, z, { ...turn, scale: [sx, sy, sz] }, (k) => k.ball(1, { solid, sides: 18, rows: 11 }));
  k.at(0, 0.6, -2, { yaw: 0.1 }, (k) => {
    k.paint(M.JELLY, [0.38, 0.72, 0.13]);
    blob(0, 9.2, 0, 8.2, 9.4, 7.0); blob(0, 8.4, 3.2, 5.9, 6.6, 5.0, {}, false); blob(0, 21.6, 0.6, 6.6, 6.0, 5.9);
    for (const s of [-1, 1]) {
      blob(s * 5.0, 26.6, 0.2, 2.5, 2.6, 1.7); blob(s * 6.4, 3.0, 7.4, 3.4, 3.2, 6.2, { yaw: s * 0.28 }); blob(s * 7.4, 3.3, 13.0, 3.3, 3.5, 1.9, { yaw: s * 0.28 }, false);
      if (s < 0) blob(-8.6, 14.4, 2.6, 2.9, 5.0, 2.9, { roll: -1.05, pitch: -0.5 }); else blob(9.4, 17.4, 1.8, 2.8, 5.6, 2.8, { roll: -0.9, pitch: -0.25 });
    }
    k.paint(M.JELLY, [0.62, 0.90, 0.24]); blob(0, 20.4, 5.2, 3.1, 2.4, 2.4, {}, false);
    if (k.q > 0.4) {
      for (const s of [-1, 1]) { blob(s * 5.0, 26.7, 1.3, 1.5, 1.6, 1.0, {}, false); blob(s * 7.7, 3.4, 14.5, 1.9, 2.0, 0.8, { yaw: s * 0.28 }, false); }
      k.paint(M.CHOC, DARK); blob(0, 21.3, 7.3, 1.15, 0.8, 0.8, {}, false); for (const s of [-1, 1]) blob(s * 2.5, 23.1, 5.7, 0.8, 1.0, 0.6, {}, false);
      k.paint(M.GLOW, MILK, 1); for (const s of [-1, 1]) blob(s * 2.5 + 0.25, 23.45, 6.2, 0.26, 0.28, 0.2, {}, false);
      k.paint(M.CHOC, DARK).tube([[-1.75, 20.15, 7.15], [-1.35, 19.5, 7.3], [-0.7, 19.05, 7.36], [0, 18.92, 7.36], [0.7, 19.05, 7.36], [1.35, 19.5, 7.3], [1.75, 20.15, 7.15]], 0.18, { sides: 6, steps: 18 });
    }
    // Held up like a balloon.
    k.at(13.4, 34, 3.4, { roll: -0.10, yaw: -0.2 }, (k) => { lolly(k, 8.2, TANGERINE, 2, { down: 33, rod: 0.066 }); if (k.detail) k.at(0, -9.2, 0.8, (k) => bow(k, 3.2, PINK)); });
    k.at(0, 16.2, 5.6, { pitch: -0.25 }, (k) => bow(k, 4.6, PINK));
  });
  const random = rng(3);
  for (let i = 0; i < (k.q > 0.4 ? 11 : 5); i++) { const a = random() * 5.2 + 0.55, w = 13.5 + random() * 3.4, r = 1.0 + random() * 1.3; k.paint(M.SUGAR, MIX[i % 8]).at(Math.sin(a) * w, 0, Math.cos(a) * w, (k) => gum(k, r, r * 1.3)); }
}

export const PIECES = {
  dock: { draw: dock },
  // Two canes that bend toward each other until they make a heart.
  groveHeart: { clear: 12, draw(k) {
    for (const s of [-1, 1]) k.at(0, 0, 0, { yaw: s < 0 ? Math.PI : 0 }, (k) => k.cane([[25.5, -76, 0], [25.5, -30, 0], [25.6, 2, 0], [28, 18, 0], [28.4, 32, 0], [23.6, 44, 0], [14.6, 49, 0], [6, 46, 0], [1.6, 38.5, 0]], 2.1, { tint: PINK, solid: true, steps: 52, pitch: 8.5 }));
    k.at(0, 36.5, 1.8, (k) => { bow(k, 8, TEAL); k.paint(M.JELLY, PINK).at(0, -9.2, 0, (k) => k.cutout(heart(3.6, k.cuts(28, 14)), 2.4, { round: 0.9 })); line(k.paint(M.CREAM, MILK), [V(0, -1.4, 0), V(0, -7.5, 0)], 0.16); });
    // Fairy lights wound up both sides.
    if (k.q > 0.4) for (const s of [-1, 1]) for (let i = 0; i < 13; i++) { const t = i / 12, a = i * 1.9, y = mix(-14, 30, t), x = 25.5 + 2.6 * Math.max(0, t - 0.35); k.paint(M.GLOW, [LEMON, ROSE, MINT, LILAC][i % 4], 3).at(s * (x + Math.sin(a) * 2.35), y, Math.cos(a) * 2.35, (k) => { k.ball(0.55, { sides: 7, rows: 4 }); k.lamp(0, 0, 0, 3.4, [LEMON, ROSE, MINT, LILAC][i % 4], 0.6); }); }
  } },
  // One great swirl, pink on cream.
  groveLolly: { clear: 10, draw(k) { lolly(k, 15, PINK, 0); k.at(0, -16.6, 1.5, (k) => bow(k, 5.4, MINT)); } },
  // Three of a kind that are not of a kind at all.
  groveLollies: { clear: 10, draw(k) {
    lolly(k, 11, LEMON, 6, { down: 110 });
    k.at(-15, -14, 4, { roll: -0.13, yaw: 0.25 }, (k) => lolly(k, 7.6, GRAPE, 4, { down: 96 }));
    k.at(14, -9, -5, { roll: 0.13, yaw: -0.2 }, (k) => sweetheart(k, 8.2, PINK, MILK, 100));
    if (k.detail) { k.at(0, -12.2, 1, (k) => bow(k, 3.8, PINK)); k.at(-14, -22.6, 4.8, { roll: -0.13 }, (k) => bow(k, 2.8, LEMON)); }
  } },
  grovePops: { clear: 10, draw(k) {
    ball(k, 9.4, TEAL, 0);
    k.at(-13, -15, 6, { roll: -0.12 }, (k) => ball(k, 6.6, TANGERINE, 2, 94));
    k.at(12, -21, 2, { roll: 0.12 }, (k) => ball(k, 7.4, LILAC, 1, 88));
    k.at(4, -33, 11, { pitch: -0.12 }, (k) => ball(k, 4.8, LIME, 0, 76));
  } },
  groveHorn: { clear: 10, draw(k) {
    k.at(0, -20, 0, (k) => horn(k, 8.6, 48, [PINK, MILK, LILAC, MINT, LEMON], 2.6));
    k.paint(M.CREAM, MILK).tube([[0, -19, 0], [0, -110, 0]], 1.15, { sides: 10, ends: '', solid: true });
    k.at(0, -21, 1.2, (k) => bow(k, 5, TEAL));
  } },
  // Big enough to lift a house. The hook reaches toward +x.
  groveCane: { clear: 11, draw(k) {
    k.cane([[0, -92, 0], [0, -40, 0], [0, 6, 0], [1.6, 17, 0], [8, 25.5, 0], [17, 28, 0], [26, 25, 0], [31.6, 16.5, 0], [32.6, 8, 0]], 2.7, { tint: TEAL, solid: true, steps: 52, pitch: 10.5 });
    k.at(0, 0, 2.7, (k) => bow(k, 8.4, PINK));
  } },
  groveDonut: { clear: 12, draw(k) {
    k.donut(RING, DOUGH, { solid: true, seed: 3, around: k.detail ? 72 : 56 });
    sprinkled(k, 120, 2.3, 0.36, 7);
  } },
  // Chocolate, with a zigzag of white and somebody's bite taken out of it.
  groveBitten: { clear: 12, draw(k) {
    const R = RING, r = DOUGH, m = k.cuts(14, 6), n = k.cuts(64, 18), from = 78 * deg, till = from + TAU - 47 * deg, nib = (b, o) => 0.13 * Math.abs(Math.sin(b * 1.5 + o)), ends = (b) => [from + nib(b, 0.4), till - nib(b, 1.1)];
    const place = (a, b, fat) => { const x = R + Math.cos(b) * r * fat; return [Math.cos(a) * x, Math.sin(a) * x, Math.sin(b) * r * fat]; };
    k.paint(M.COOKIE, CRUST).sheet(m, n, (i, j) => { const b = (-i / m) * TAU, [p, q] = ends(b); return place(mix(p, q, j / n), b, 1); }, { wrap: true, solid: true, uv: (i, j) => [(j / n) * TAU * R, (i / m) * r * TAU] });
    const random = rng(21), waves = Array.from({ length: 6 }, (_, i) => [i * 2 + 5, random() * TAU, 0.5 + random() * 0.5]), edge = (a, o) => waves.reduce((sum, [f, at, h]) => sum + h * Math.sin(a * f + at + o), 0) / 4.5, w = k.cuts(12, 5);
    k.paint(M.CHOC, COCOA).sheet(w, n, (i, j) => { const t = 1 - i / w, high = 2.95 + 0.26 * edge(j / n * TAU, 0), low = -0.42 + 0.34 * edge(j / n * TAU, 2), b = mix(low, high, t), [p, q] = ends(b); return place(mix(p, q, j / n), b, 1.075 - 0.06 * Math.abs(2 * t - 1) ** 8); });
    // The bite: sponge, and jam in the middle of it.
    for (const s of [0, 1]) for (const [kind, tint, size, deep] of [[M.CAKE, SPONGE, 1.0, 0], [M.GLAZE, BERRY, 0.40, -0.012]]) k.paint(kind, tint).sheet(k.cuts(28, 10), 4, (i, j) => { const b = (s ? -1 : 1) * (i / k.cuts(28, 10)) * TAU, [p, q] = ends(b), f = (1 - j / 4) * size, hollow = 0.14 * (1 - f * f) + deep, a = s ? mix(till - 0.10, q, f) - hollow : mix(from + 0.10, p, f) + hollow; return place(a, b, f); }, { wrap: true });
    const legs = k.q > 0.4 ? 44 : 0, cut = k.detail ? 5 : 3;
    if (legs) k.paint(M.CREAM, MILK).tube(Array.from({ length: legs * cut + 1 }, (_, i) => { const u = i / cut, leg = Math.floor(u), b = mix(0.45, 2.5, leg % 2 ? 1 - u + leg : u - leg), [p, q] = ends(b); return V(...place(mix(p + 0.05, q - 0.05, u / legs), b, 1.10)); }), 0.36, { sides: 5, straight: true });
  } },
  groveGumballs: { clear: 20, draw: gumballs },
  // Candyfloss trees on a cake that got away.
  groveFloss: { clear: 11, draw(k) {
    islet(k, 15, 12, { icing: MILK, sponge: ROSE, cream: BERRY, seed: 2, drops: 9 });
    k.at(-3.4, 0, -2, (k) => floss(k, 22, 7, PINK, [0.93, 0.40, 0.56], 1));
    k.at(7, 0, 2.8, { roll: -0.10 }, (k) => floss(k, 15, 4.6, LILAC, [0.73, 0.59, 0.93], 5));
    k.at(-9.4, 0, 6.6, { roll: 0.12 }, (k) => floss(k, 11, 3.5, SKY, [0.50, 0.82, 0.93], 9));
    const random = rng(4);
    for (let i = 0; i < (k.detail ? 10 : 4); i++) { const a = random() * TAU, w = 8 + random() * 5.5, r = 0.7 + random() * 0.9; k.paint(i % 3 ? M.SUGAR : M.CREAM, i % 3 ? MIX[i % 8] : MILK).at(Math.sin(a) * w, 0, Math.cos(a) * w, (k) => drop(k, r, r * 1.2)); }
  } },
  // Gumdrops as big as hills, rolled in sugar.
  groveGumdrops: { clear: 11, draw(k) {
    islet(k, 17, 12, { icing: PINK, sponge: SPONGE, cream: MILK, seed: 6, kind: M.GLAZE, drops: 10 });
    for (const [x, z, r, h, tint] of [[-4.6, -4, 7.6, 13, LEMON], [6.6, -2.8, 6.2, 9.4, LILAC], [0.4, 6.4, 4.6, 6.2, MINT], [-9.6, 5.8, 3.4, 4.6, TANGERINE], [9.4, 6.8, 3, 3.8, LIME]]) k.paint(M.SUGAR, tint).at(x, 0.2, z, (k) => gum(k, r, h, true, 24));
    k.at(-12.2, 0, -4.4, { yaw: 2.6 }, (k) => k.cane([[0, 0, 0], [0, 9, 0], [0, 13, 0], [0.9, 15.4, 0], [3, 16.2, 0], [5, 15, 0], [5.4, 12.8, 0]], 0.62, { tint: PINK, sides: 9, steps: 24 }));
  } },
  // A gobstopper split open: every layer has a colour of its own.
  groveGobstopper: { clear: 11, draw(k) {
    const R = 16, open = 118 * deg, layers = [[R, MILK], [13.6, PINK], [11.4, LEMON], [9.2, TEAL], [7.0, TANGERINE], [4.8, LILAC]], n = k.cuts(20, 7);
    const shell = Array.from({ length: k.cuts(20, 8) + 1 }, (_, i, m = k.cuts(20, 8)) => { const a = (i / m - 0.5) * Math.PI; return [i % m ? Math.cos(a) * R : 0, Math.sin(a) * R]; });
    k.paint(M.SPRINKLE, MILK).lathe(shell, { sides: 38, solid: true, from: open / 2, arc: TAU - open, uv: (u, along, r, y) => [u * 34, along * 0.62] });
    // Both faces of the cut, each a half disc of rings.
    for (const s of [-1, 1]) layers.forEach(([r, tint], c) => { const inner = layers[c + 1]?.[0] ?? 0, a = (s * open) / 2; k.paint(M.GLAZE, tint).sheet(n, 1, (i, j) => { const e = s * (i / n - 0.5) * Math.PI, w = j ? r : inner; return [Math.sin(a) * Math.cos(e) * w, -Math.sin(e) * w, Math.cos(a) * Math.cos(e) * w]; }, { solid: true }); });
    k.paint(M.GLOW, LEMON, 1).ball(3.1, { sides: 16, rows: 10 });
    k.lamp(0, 0, 0, 15, LEMON, 0.5);
    // Crumbs of it, still in the air.
    if (k.q > 0.4) for (const [x, y, z, r, tint] of [[2, 9, 16, 1.7, PINK], [-6, -4, 19, 1.2, TEAL], [7, -8, 15, 1.4, LEMON], [-3, 3, 22, 0.8, MILK], [9, 3, 20, 0.7, LILAC]]) k.paint(M.CRYSTAL, tint).at(x, y, z, { yaw: x, pitch: y }, (k) => k.ball(r, { sides: 7, rows: 5 }));
  } },
  groveWrapped: { clear: 10, draw(k) { sweet(k, 7.5, PINK, 0, ROSE); } },
  groveBear: { clear: 12, draw: bear },
};

export const PROPS = [
  ['cd_dock', 0, 0, -1.4, { fixed: true }],
  ['cd_groveHeart', 36, 0, 0, { fixed: true }],
  // Things to fly through. Whoever is new here swings wide, so the holes are too, and they sit where people really come by:
  // left of the best line at the first, right of it at the second. The sleigh fits through the third as well. All of them,
  // and the canes, were tried with bots of every skill (0 to 1), so fly those again after moving one.
  ['cd_groveDonut', 164, -3.2, 9.6, { fixed: true, scale: 1.45, yaw: 0.10, pitch: 0.08, tilt: -1.6 }],
  ['cd_groveBitten', 217, -2.4, 7.4, { fixed: true, scale: 1.25, yaw: -0.10, tilt: 0.1 }],
  ['cd_groveDonut', 410, 5, 6, { fixed: true, scale: 2.15, tilt: -1.9, yaw: 0.05 }],
  // Canes that bend over the way. The second one is the gate to the village.
  ['cd_groveCane', 576, -25, 12.6, { scale: 1.04, fixed: true }], ['cd_groveCane', 700, 34, 36, { yaw: Math.PI, scale: 1.5, fixed: true }],
  // Close by: what you swing past.
  ['cd_groveLolly', 80, -40, 16, { yaw: 0.42, scale: 1.1 }], ['cd_grovePops', 72, 44, 8, { yaw: 2.8, scale: 0.95 }], ['cd_groveLollies', 122, 46, 18, { yaw: -0.35 }], ['cd_groveGumdrops', 112, -42, -13, { yaw: 0.4 }],
  ['cd_groveHorn', 192, -37, 14], ['cd_groveLolly', 236, 46, 20, { yaw: -0.4, scale: 1.3 }], ['cd_groveFloss', 196, 44, -10, { yaw: 0.5 }], ['cd_groveGobstopper', 262, -48, 12, { yaw: 0.62, tilt: 0.2 }],
  ['cd_groveLollies', 300, -40, 12, { yaw: 0.4, scale: 0.95 }], ['cd_groveBear', 322, 45, -15, { yaw: -0.5 }], ['cd_grovePops', 352, -38, 6, { yaw: 1.2 }], ['cd_groveFloss', 450, -47, -11, { yaw: 2.2, scale: 1.1 }],
  ['cd_groveHorn', 366, 46, 12], ['cd_groveLolly', 456, 54, 14, { yaw: -0.5 }], ['cd_groveLollies', 490, -48, 12, { yaw: 0.5 }], ['cd_groveGumdrops', 522, 48, -12, { yaw: 1.4 }],
  ['cd_groveWrapped', 548, -46, 20, { yaw: 0.7, tilt: 0.45 }], ['cd_groveBear', 588, -48, -17, { yaw: 0.75, scale: 0.9 }], ['cd_groveLolly', 626, -46, 20, { yaw: 0.45, scale: 1.15 }],
  ['cd_groveFloss', 594, 41, -16, { yaw: 1.2 }], ['cd_groveLollies', 644, 50, 14, { yaw: -0.45 }], ['cd_groveHorn', 662, -36, 10],
  // The landmark, on the outside of the long bend: it stands dead ahead for most of the way.
  ['cd_groveGumballs', 600, 0, 0, { world: [116, -63, -640], yaw: -0.3, scale: 1.35, fixed: true }],
  // Further out, so that there is always more to come.
  ['cd_groveLolly', 176, 96, 30, { yaw: -0.5, scale: 1.7 }], ['cd_groveWrapped', 130, -86, 26, { yaw: 0.5, tilt: -0.4, scale: 1.4 }], ['cd_groveLolly', 288, -104, 34, { yaw: 0.6, scale: 1.8 }], ['cd_groveFloss', 236, 88, -12, { yaw: 3, scale: 1.3 }],
  ['cd_groveHorn', 262, 74, 24, { scale: 1.4 }], ['cd_grovePops', 384, -92, 20, { yaw: 0.8, scale: 1.6 }], ['cd_groveGobstopper', 452, 96, 26, { yaw: -0.8, scale: 1.5, tilt: -0.3 }], ['cd_groveLolly', 540, -98, 36, { yaw: 0.6, scale: 1.7 }],
  ['cd_groveHorn', 470, -84, 22, { scale: 1.5 }], ['cd_groveGumdrops', 372, 98, -20, { yaw: 2, scale: 1.4 }], ['cd_groveLollies', 640, -92, 20, { yaw: 0.6, scale: 1.4 }],
];
