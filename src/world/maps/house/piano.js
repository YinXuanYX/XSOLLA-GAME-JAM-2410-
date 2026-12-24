import { M, pose } from './kit.js';
import { PIANO } from './plan.js';
import { brass } from './things.js';

// The grand piano. You fly in over its keys, between the strings and the lid, and out over its tail. Local x runs from
// bass to treble, z from the player towards the tail (so it is negative), and y = 0 is the floor.
const BLACK = [0.0085, 0.0085, 0.0095], GOLD = [0.62, 0.40, 0.13], SPRUCE = [0.72, 0.49, 0.24];
const HALF = PIANO.w / 2, { rim: RIM, strings: STRINGS } = PIANO;

// The outline of the case seen from above, from the right front corner round the tail to the left one.
const KNOTS = [[HALF, 0], [HALF, -26], [HALF, -50], [HALF - 4, -68], [51, -94], [35, -130], [23, -166], [11, -198], [-7, -219], [-28, -PIANO.long], [-50, -221], [-HALF + 3, -207], [-HALF, -188], [-HALF, -100], [-HALF, 0]];
const smooth = (knots, n) => { const out = []; for (let i = 0; i < knots.length - 1; i++) { const p = [knots[Math.max(0, i - 1)], knots[i], knots[i + 1], knots[Math.min(knots.length - 1, i + 2)]]; for (let j = 0; j < n; j++) { const t = j / n, a = [-0.5 * t ** 3 + t * t - 0.5 * t, 1.5 * t ** 3 - 2.5 * t * t + 1, -1.5 * t ** 3 + 2 * t * t + 0.5 * t, 0.5 * t ** 3 - 0.5 * t * t]; out.push([0, 1].map((k) => p.reduce((s, q, m) => s + q[k] * a[m], 0))); } } out.push(knots.at(-1)); return out; };
export const EDGE = smooth(KNOTS, 4);
const inward = (line, d) => line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] + ((b[1] - a[1]) / l) * d, p[1] - ((b[0] - a[0]) / l) * d]; });
// How far back the case reaches at a place across it.
export const reach = (x, d = 0) => { const line = inward(EDGE, d); let z = 0; for (let i = 0; i < line.length - 1; i++) { const [a, b] = [line[i], line[i + 1]]; if ((a[0] - x) * (b[0] - x) <= 0 && Math.abs(a[0] - b[0]) > 1e-6) z = Math.min(z, a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1])); } return z; };

// The lid is hinged along the bass side and stands open towards the treble.
export const LID = { angle: 0.64, from: -44, thick: 2.2 };
export const lidAt = (x) => RIM + 1.4 + (x + HALF) * Math.tan(LID.angle);

const black = (k, density = 2) => k.use(M.LACQUER, { tint: BLACK, density });

export function piano(k) {
  k.at(PIANO.x, 0, PIANO.front, 0, () => {
    const inner = inward(EDGE, 4.6), low = 50;
    k.firm(() => {
      // The rim: outside, top edge and the veneer inside.
      black(k);
      k.patch([low, RIM].map((y) => EDGE.map(([x, z]) => [x, y, z])));
      k.patch([EDGE, inner].map((line) => line.map(([x, z]) => [x, RIM, z])));
      k.use(M.WOOD, { tint: [0.46, 0.22, 0.09], gloss: 0.85, density: 2 }); k.patch([RIM, STRINGS - 10].map((y) => inner.map(([x, z]) => [x, y, z])));
      k.use(M.WOOD, { tint: [0.30, 0.18, 0.09], gloss: 0.2, density: 3 }); k.sheet(EDGE.map(([x, z]) => [x, -z]), [], (x, z) => [x, low, -z], { flip: true });
      // The soundboard, under everything else.
      k.use(M.WOOD, { tint: SPRUCE, gloss: 0.7, density: 2 }); k.sheet(inner.map(([x, z]) => [x, -z]), [], (x, z) => [x, STRINGS - 9, -z]);
      // The block in front that holds the pins, and the board behind the keys.
      black(k); k.box(0, STRINGS - 9, -20, HALF * 2 - 9, RIM - STRINGS + 9, 7, { bevel: 0.5 }); k.box(0, PIANO.keys - 7.5, -5, HALF * 2, 6, 14, { bevel: 0.8 });
      for (const s of [-1, 1]) k.box(s * (HALF - 4.6), PIANO.keys - 2, -7.6, 9.2, RIM - PIANO.keys + 1.2, 17.6, { bevel: 1.2 });
      k.within(pose(0, PIANO.keys + 1.6, -14.6, 0, -0.2), () => k.box(0, 0, 0, HALF * 2 - 18.8, 13, 1.6, { bevel: 0.5 }));
    });
    keys(k); frame(k, inner); lid(k); under(k);
  });
}

function keys(k) {
  const n = 52, wide = (HALF * 2 - 19) / n, x0 = -(HALF - 9.5), y = PIANO.keys;
  // To the touch they are one bar.
  k.ghost(() => k.box(0, y - 2, -6, HALF * 2 - 19, 3.6, 12.6));
  if (!k.full) return;
  k.use(M.GLOSS, { tint: [0.80, 0.77, 0.67], gloss: 0.85, density: 3 });
  for (let i = 0; i < n; i++) k.box(x0 + (i + 0.5) * wide, y - 1.4, -6.2, wide - 0.16, 3.0, 12.6, { bevel: 0.22, skip: 'ub' });
  black(k, 3);
  for (let i = 0; i < n - 1; i++) if (![1, 4].includes((i + 5) % 7)) k.box(x0 + (i + 1) * wide, y + 1.4, -8.6, wide * 0.55, 1.5, 8, { bevel: 0.3, skip: 'ub' });
  k.use(M.CLOTH, { tint: [0.42, 0.03, 0.03], density: 3 }); k.box(0, y + 1.5, -13.2, HALF * 2 - 20, 0.7, 1.0);
}

// The iron frame, bronze all over, with the strings across it.
function frame(k, inner) {
  const y = STRINGS - 3.4, plate = inward(inner, 1.2).map(([x, z]) => [x, -z]).filter(([, z]) => z > 26), hole = (pts) => pts.map(([x, z]) => [x, -z]);
  const at = (x, d) => reach(x, 4.6 + d);
  // Windows in the plate, between the bars.
  const bars = [-60, -41, -19, 4, 27, 47, 60], cut = [];
  for (let i = 0; i < bars.length - 1; i++) { const a = bars[i] + 3.2, b = bars[i + 1] - 3.2, m = 6, front = -64; const line = Array.from({ length: m + 1 }, (_, j) => { const x = a + ((b - a) * j) / m; return [x, at(x, 13)]; }); if (Math.min(...line.map((p) => -p[1])) < 78) continue; cut.push(hole([[a, front], ...line, [b, front]])); }
  k.use(M.METAL, { tint: GOLD, gloss: 0.42, density: 2 });
  k.firm(() => k.sheet([[HALF - 6, 24], [-HALF + 6, 24], ...plate.slice().reverse()].filter((p, i, all) => i < 2 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.5), cut, (x, z) => [x, y, -z]));
  k.trim(() => {
    for (const c of cut) for (let i = 0; i < c.length; i++) { const p = c[i], q = c[(i + 1) % c.length]; k.face([p[0], y - 2, -p[1]], [q[0], y - 2, -q[1]], [q[0], y, -q[1]], [p[0], y, -p[1]], { twoSided: true }); }
    for (const x of bars.slice(1, -1)) { const z1 = at(x, 9); if (z1 > -86) continue; k.within(pose(x, y, (z1 - 44) / 2), () => k.box(0, 0, 0, 2.6, 6.4, -z1 - 44, { bevel: 0.9, skip: 'u' })); }
  });
  // Pins in rows, then the strings: steel for the treble and the middle, copper wound for the bass, which crosses over.
  k.trim(() => {
    k.use(M.METAL, { tint: [0.40, 0.42, 0.46], gloss: 0.8, density: 4 });
    for (let i = 0; i < 88; i++) { const x = -HALF + 9 + (i / 87) * (HALF * 2 - 18), z = -28 - (i % 4) * 2.4; k.at(x, y, z, 0, () => k.turned([[0.42, 0], [0.42, 4.6], [0.3, 4.9], [0.01, 4.9]], 6)); }
    const string = (a, b, r) => k.tube([a, b], r, 4);
    for (let i = 0; i < 62; i++) { const x = -34 + (i / 61) * 92, z1 = at(Math.min(56, x), 7), lean = -4 + 6 * (1 - i / 61); string([x, STRINGS, -29 - (i % 4) * 2.4], [x + lean, STRINGS - 0.5, z1], 0.17 + 0.10 * (1 - i / 61)); }
    k.use(M.METAL, { tint: [0.80, 0.40, 0.19], gloss: 0.7, density: 4 });
    for (let i = 0; i < 26; i++) { const x = -58 + (i / 25) * 25, end = -46 + (i / 25) * 44; string([x, STRINGS + 1.8, -29 - (i % 4) * 2.4], [end, STRINGS + 1.6, at(end, 10)], 0.44 - 0.16 * (i / 25)); }
    // The dampers, felt under black wood.
    for (let i = 0; i < 66; i++) { const x = -57 + (i / 65) * 96, h = i < 22 ? 2.0 : 0.3; black(k, 4); k.box(x, STRINGS + h + 1.0, -57 - i * 0.05, 1.05, 2.6, 6.4, { bevel: 0.2, skip: 'u' }); k.use(M.CLOTH, { tint: [0.62, 0.60, 0.54], density: 4 }); k.box(x, STRINGS + h, -57 - i * 0.05, 0.9, 1.0, 6.0, { skip: 'tu' }); }
    // Wooden bridges under the strings.
    k.use(M.WOOD, { tint: [0.60, 0.38, 0.18], gloss: 0.5, density: 3 }); k.tube(Array.from({ length: 13 }, (_, i) => { const x = 52 - i * 6.6; return [x, STRINGS - 2.4, at(x, 24)]; }), 1.5, 6);
  });
}

function lid(k) {
  const t = LID.thick, line = EDGE.map(([x, z]) => [x + HALF, -z]).filter(([, z]) => z >= -LID.from), shape = [[HALF * 2, -LID.from], ...line, [0, -LID.from]].filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.4);
  k.within(pose(-HALF, RIM + 1.4, 0, 0, 0, LID.angle), () => {
    k.firm(() => {
      black(k); k.sheet(shape, [], (x, z) => [x, 0, -z], { flip: true }); k.sheet(shape, [], (x, z) => [x, t, -z]);
      const ring = shape.map(([x, z]) => [x, -z]); k.patch([[...ring, ring[0]].map(([x, z]) => [x, 0, z]), [...ring, ring[0]].map(([x, z]) => [x, t, z])]);
    });
    // The front leaf, folded back on top.
    k.firm(() => { black(k); k.box(HALF, t + 0.3, LID.from - 21, HALF * 2 - 2, t, 42, { bevel: 0.5 }); });
    k.trim(() => { brass(k); for (const z of [-70, -120, -168]) k.at(0, t / 2, z, 0, () => k.within(pose(0, 0, 0, 0, Math.PI / 2, 0), () => k.turned([[1.4, -6], [1.4, 6]], 8))); });
  });
  // The stick that holds it up.
  const x = 44; black(k); k.firm(() => k.tube([[x + 14, RIM - 2, -66], [x, lidAt(x) - 1.2, -72]], 1.3, 8));
}

function under(k) {
  // Three legs on brass wheels, the pedals and their lyre.
  for (const [x, z] of [[-HALF + 15, -20], [HALF - 15, -20], [-28, -194]]) k.at(x, 0, z, 0, () => { black(k); k.firm(() => k.turned([[4.2, 7], [5.2, 9], [4.4, 12], [5.0, 16], [8.0, 40], [8.6, 46], [7, 48], [9, 50]], 8, { crease: 0.9 })); brass(k); k.turned([[2.2, 5], [2.6, 7.4]], 10); k.within(pose(0, 2.6, 0, 0, 0, Math.PI / 2), () => k.turned([[0.01, -1.6], [2.6, -1.6], [2.6, 1.6], [0.01, 1.6]], 16)); });
  k.at(0, 0, -30, 0, () => { black(k); k.firm(() => { k.box(0, 6, 0, 26, 4, 9, { bevel: 0.8 }); for (const s of [-1, 1]) k.tube([[s * 7, 9, 0], [s * 10, 22, 0], [s * 6, 34, 0], [s * 9, 50, 0]], 1.4, 8); }); brass(k, 0.9); for (const s of [-1, 0, 1]) { k.box(s * 6.4, 6.8, 7.4, 3.4, 1.2, 9, { bevel: 0.5 }); k.tube([[s * 6.4, 10, 0], [s * 6.4, 50, -1]], 0.4, 6); } });
}

export function stool(k) {
  k.at(PIANO.x + 6, 0, PIANO.front + 46, 0.1, () => {
    black(k); k.firm(() => { k.box(0, 28, 0, 62, 6, 30, { bevel: 0.7 }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.at(a * 27, 0, b * 11.4, 0, () => k.turned([[1.6, 0], [2.0, 3], [3.0, 26], [3.0, 28]], 10)); });
    k.use(M.CLOTH, { tint: [0.22, 0.035, 0.05], density: 2 }); k.firm(() => k.cushion(0, 33.6, 0, 61, 6, 29.6, 0.35, 8)); k.trim(() => { for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) k.ball(-25 + i * 10, 39.2, -8.4 + j * 8.4, 0.9, 8, { squash: 0.6 }); });
  });
}
