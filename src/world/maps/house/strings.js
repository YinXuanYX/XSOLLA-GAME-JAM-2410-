import { CatmullRomCurve3, Vector3 } from 'three';
import { M, TAU, V, pose } from './kit.js';
import { GROUND, PERCH, STAR, UP } from './plan.js';
import { track } from './route.js';

// The strings you can ride: tied `from` one end `to` the other, `sag` deep in the middle. A lantern hangs on each, `along`
// metres from the start on a cord `drop` long.
export const STRINGS = [
  // From the bridge of the castle to the star that hangs over the stairs.
  { from: [10, UP + 137, -276], to: [STAR.x, STAR.y - 2, STAR.z], sag: 9, along: 72, drop: 5, kind: 'lights' },
  // Across the kitchen, with the washing on it.
  { from: [-596, 176, -1046], to: [-598, 158, -1452], sag: 12, along: 26, drop: 46, kind: 'towels' },
  // From the lid of the piano out to the roof of the bird table.
  { from: [-857, 163, -1796], to: [PERCH.x - 24, GROUND + 172, PERCH.z], sag: 8, along: 158, drop: 10, kind: 'lights' },
  // No string at all: a bird carries this lantern, from the tree house out over the trees and down to the pond.
  { bird: { from: 6420, to: 7440, wide: 74, over: 44 }, along: 24, drop: 9, kind: 'bird' },
];

// Measured once, then a place on it is a lookup.
function measured(points) {
  const n = points.length - 1, far = [0];
  for (let i = 1; i <= n; i++) far.push(far[i - 1] + points[i].distanceTo(points[i - 1]));
  return {
    points, length: far[n],
    at(d, out) { let i = 0; while (i < n - 1 && far[i + 1] < d) i++; return out.lerpVectors(points[i], points[i + 1], Math.min(1, Math.max(0, (d - far[i]) / (far[i + 1] - far[i])))); },
  };
}

// A string hangs from a to b with some slack.
const hang = ({ from: a, to: b, sag }, n = 48) => measured(Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return new Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t); }));
// A bird leaves the way of the course to the right, climbs over what is there and comes back to it at the end.
const wing = ({ bird: { from, to, wide, over } }) => measured(new CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => { const t = i / 14, w = Math.sin(Math.PI * t); return track.place(from + (to - from) * t, 9 + wide * w ** 1.3, 24 + over * w, new Vector3()).clone(); }), false, 'centripetal').getSpacedPoints(120));

const lines = new WeakMap();
export const lineOf = (string) => { if (!lines.has(string)) lines.set(string, string.bird ? wing(string) : hang(string)); return lines.get(string); };

// ---- what they look like ----

const BULBS = [[1.0, 0.66, 0.26], [1.0, 0.30, 0.14], [1.0, 0.74, 0.34], [0.30, 0.78, 0.50], [1.0, 0.62, 0.22], [0.32, 0.58, 1.0]], CORD = [0.035, 0.075, 0.05];

function lights(k, string) {
  const line = lineOf(string), p = V(), q = V();
  k.use(M.GLOSS, { tint: CORD, gloss: 0.3, density: 6 }); k.tube(line.points.filter((_, i) => i % 2 === 0).map((v) => v.toArray()), 0.42, 5);
  // Two strands wound round each other, and a bulb hanging every few metres.
  k.trim(() => k.tube(Array.from({ length: Math.round(line.length / 3) + 1 }, (_, i) => { line.at(Math.min(line.length, i * 3), p); return [p.x + Math.cos(i * 1.4) * 0.5, p.y + Math.sin(i * 1.4) * 0.5, p.z]; }), 0.26, 4));
  const n = Math.floor(line.length / 8.5);
  for (let i = 0; i < n; i++) {
    line.at(((i + 0.5) / n) * line.length, q);
    k.at(q.x + Math.sin(i * 2.3) * 0.7, q.y, q.z, 0, () => { k.use(M.GLOSS, { tint: CORD, gloss: 0.3, density: 6 }); k.turned([[0.5, -2.2], [0.62, -2.0], [0.62, -0.3], [0.01, 0]], 7); k.use(M.GLOW, { tint: BULBS[i % 6], size: 8, seed: (i * 0.377) % 1, density: 6 }); k.turned([[0.01, -5.9], [0.75, -5.3], [1.12, -4.1], [0.9, -3.0], [0.5, -2.2]], 8, { crease: 9 }); });
  }
}

// Tea towels, each folded over the line and pegged at its corners. They hang above everybody's head.
const CLOTHS = [[0.88, 0.86, 0.80], [0.80, 0.22, 0.14], [0.26, 0.46, 0.64], [0.92, 0.70, 0.28], [0.50, 0.66, 0.42]];
function towels(k, string) {
  const line = lineOf(string), p = V();
  k.use(M.CLOTH, { tint: [0.66, 0.60, 0.46], density: 6 }); k.tube(line.points.filter((_, i) => i % 2 === 0).map((v) => v.toArray()), 0.5, 6);
  for (const [i, d] of [62, 104, 150, 196, 243, 290, 334, 374].entries()) {
    const wide = 25 + (i % 3) * 5, high = 19 + (i % 4) * 3, tint = CLOTHS[(i * 2) % 5];
    // Two halves, one on each side of the line, with folds that fall from the pegs.
    for (const s of [-1, 1]) {
      k.use(M.CLOTH, { tint: i % 4 === 1 ? [1, 1, 1] : tint, size: i % 4 === 1 ? 1 : 0, density: 3 });
      const rows = Array.from({ length: 6 }, (_, j) => Array.from({ length: 11 }, (_, a) => { const u = a / 10 - 0.5, t = 1 - j / 5; line.at(d + u * wide, p); return [p.x + s * (0.5 + t * (1.5 + 0.9 * Math.sin(u * 17 + i * 2.1 + s))), p.y + 0.5 - t * high * (s > 0 ? 1 : 0.86) - 1.1 * t * Math.cos(u * 6), p.z]; }));
      k.patch(rows, { twoSided: true });
    }
    for (const u of [-0.42, 0.42]) { line.at(d + u * wide, p); k.use(M.WOOD, { tint: [0.70, 0.50, 0.28], density: 6 }); k.box(p.x, p.y - 3.4, p.z, 1.9, 5.6, 1.1, { bevel: 0.2 }); }
  }
}

const drawn = (i) => { const s = STRINGS[i]; return (k) => (s.kind === 'lights' ? lights : towels)(k, s); };
export const [loftString, kitchenString, gardenString] = [0, 1, 2].map(drawn);

// The little wheel a lantern hangs on, with its cord: it runs along the string with you.
export function trolley(k, drop) {
  k.use(M.METAL, { tint: [0.86, 0.60, 0.27], gloss: 0.8 });
  k.within(pose(0, 1.5, 0, 0, 0, Math.PI / 2), () => k.turned([[0.01, -0.7], [1.9, -0.7], [1.5, 0], [1.9, 0.7], [0.01, 0.7]], 14));
  for (const s of [-1, 1]) k.box(s * 1.1, -1.8, 0, 0.35, 4.4, 1.3, { bevel: 0.12 });
  k.tube([[0, -1.6, 0], [0, -drop + 2.6, 0]], 0.24, 5);
  k.tube(Array.from({ length: 8 }, (_, i) => { const a = (i / 7) * TAU * 0.8; return [Math.sin(a) * 0.9, -drop + 2.2 + Math.cos(a) * 0.9, 0]; }), 0.24, 5);
}
