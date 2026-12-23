import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { lightTexture } from '../../../render/light.js';
import { BERRY, COCOA, CRUST, DARK, GILT, GINGER, Kit, LEMON, LILAC, M, MILK, MINT, MIX, PINK, ROSE, SKY, TANGERINE, TAU, V, VANILLA, WAFERY, WARM, circle, fluted, gingerman, heart, star } from './kit.js';
import { candy } from './surfaces.js';

// What you can hook on to and be thrown by: the sleigh, the dragon, the express, and the pads. All of it follows the race
// clock, so what you see is where the rules say it is. Every solid body is in one mesh whose bones move it, in the order
// of the course, and only the stretch near you is drawn. Lights are a second draw and soda is a third.
const POP = 46, STEP = 2;
// How a ride comes to its stretch and how it leaves: metres outward and up for each metre, how long that takes, and after
// how many metres it begins. The sleigh pops out of the bitten doughnut, and the dragon soars once it is through the
// crystal gate. All of it keeps 10 m from everything that stands there.
const TRIPS = { sleigh: [[-0.49, -1.19, 24, 0], [-0.4, 0.35, 230, 0]], dragon: [[0, 0.35, 190, 0], [0.15, 0.8, 106, 48]], express: [[0, 0.08, 190, 0], [0.3, 0.45, 230, 0]] };
const RAIL = 2.4, BED = 8, BEDS = 16, PUFFS = 7;
const UP = V(0, 1, 0), GOLD = [1.0, 0.62, 0.14], FRESH = [0.62, 1.35, 1.02];
const _a = V(), _b = V(), _c = V(), _p = V(), _v = V(), _s = V(), _f = new THREE.Matrix4(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const { clamp, smoothstep } = THREE.MathUtils, mod = (x, n) => ((x % n) + n) % n, fract = (x) => x - Math.floor(x);
// Springs past its size and settles.
const pop = (x) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;

// ---- how bodies are put together ----

// One kit whose corners each belong to a bone or two. It is modelled where its bones rest: the origin is where the rope
// lands and the nose points to -z. `hold` says for each corner which two bones move it and how much the second does.
class Body {
  constructor(light) { this.k = new Kit({ q: light ? 0.32 : 1 }); this.rest = []; this.hold = []; if (!light) this.k.q = 0.72; }

  // Everything `build` adds hangs on a new bone at x, y, z.
  bone(x, y, z, build) {
    const i = this.rest.push([x, y, z]) - 1, from = this.k.count;
    build?.(this.k);
    for (let v = from; v < this.k.count; v++) this.hold[v] = (i << 16) | (i << 8);
    return i;
  }

  // Shared by the two bones of `chain` nearest along z, so that it bends like gum.
  bend(chain, build) {
    const { k, rest, hold } = this, from = k.count;
    build(k);
    for (let v = from; v < k.count; v++) {
      const z = k.pos[v * 3 + 2]; let i = 0;
      while (i < chain.length - 2 && z > rest[chain[i + 1]][2]) i++;
      const a = rest[chain[i]][2], x = clamp((z - a) / (rest[chain[i + 1]][2] - a), 0, 1);
      hold[v] = (chain[i] << 16) | (chain[i + 1] << 8) | Math.round(x * x * (3 - 2 * x) * 255);
    }
  }
}

// A soft closed outline through a few points.
const soft = (points, n) => new THREE.CatmullRomCurve3(points.map(([x, y]) => V(x, y, 0)), true, 'centripetal').getPoints(n).slice(0, -1).map((p) => [p.x, p.y]);
// A biscuit with a rope of icing round its rim.
const iced = (k, outline, deep, rope = 0.16, rim = MILK) => { k.cutout(outline, deep, { round: Math.min(0.14, deep * 0.3) }).paint(M.CREAM, rim).tube(outline.map(([x, y]) => [x, y, 0]), rope, { closed: true, sides: 6, steps: outline.length }); };
// Seen from the side: x is forward, y up.
const aside = (k, x, y, z, build) => k.at(x, y, z, { yaw: Math.PI / 2 }, build);
// What the rope takes hold of: a gold ring with a light in it.
const hook = (k) => k.paint(M.GOLD, GILT).hoop(1.7, 0.30, { around: 32, sides: 9 }).paint(M.GLOW, WARM, 4).cutout(star(1.0, 0.5), 0.5, { round: 0.12 });

// ---- the sleigh ----

const PANEL = [[-5.0, 0.6], [-5.4, 2.2], [-5.7, 3.9], [-4.9, 4.2], [-3.6, 3.2], [-1.6, 2.2], [0.8, 2.0], [2.6, 2.6], [3.9, 3.8], [4.9, 4.1], [5.3, 3.2], [4.9, 1.9], [4.0, 0.7], [2.6, 0.0], [-3.8, -0.05]];
const BOARD = [[-2.5, 0.9], [-2.8, 2.6], [-2.7, 3.9], [-1.5, 4.0], [0, 5.0], [1.5, 4.0], [2.7, 3.9], [2.8, 2.6], [2.5, 0.9], [1.3, 0.1], [-1.3, 0.1]];
const DEER = [[-2.1, 0.75], [-0.6, 0.62], [0.9, 0.85], [1.55, 1.8], [1.95, 2.75], [2.4, 3.2], [3.0, 3.0], [3.7, 2.5], [3.85, 2.1], [3.45, 1.85], [2.8, 1.9], [2.4, 1.05], [2.0, -0.1], [1.2, -0.72], [-0.5, -0.62], [-1.5, -0.8], [-2.3, -0.35], [-2.5, 0.3], [-3.0, 1.0], [-2.5, 0.95]];
const LEG = [[-0.5, 0.35], [0, 0.62], [0.5, 0.3], [0.40, -0.7], [0.24, -1.5], [0.40, -2.45], [0.34, -2.75], [-0.22, -2.75], [-0.22, -2.3], [-0.16, -1.5], [-0.42, -0.7]];
const SOCK = [[-0.30, -1.85], [0.05, -1.95], [0.38, -1.80], [0.50, -2.45], [0.44, -2.88], [-0.32, -2.88], [-0.32, -2.3]];
// x, y, z, width, height, depth, turn, paper, ribbon
const GIFTS = [[-1.2, 6.2, 3.1, 2.0, 1.8, 1.9, 0.3, PINK, LEMON], [1.1, 6.1, 2.8, 1.8, 1.6, 2.1, -0.2, LILAC, MILK], [0, 7.7, 3.2, 1.9, 1.5, 1.7, 0.7, LEMON, PINK], [-1.0, 6.1, 0.7, 1.7, 1.5, 1.7, -0.35, TANGERINE, MILK], [1.0, 6.2, 0.4, 1.9, 1.7, 1.6, 0.25, SKY, PINK], [0.1, 7.7, 1.2, 1.5, 1.4, 1.6, -0.5, PINK, MILK], [1.5, 7.5, 2.2, 1.1, 1.1, 1.1, 0.4, LEMON, LILAC]];

function sleigh(b) {
  const mint = [0.09, 0.62, 0.47];
  b.bone(0, 0, 0, (k) => {
    hook(k);
    for (const e of [-1, 1]) {
      const x = e * 2.3;
      k.cane([[x, 2.7, 7.6], [x, 2.35, 4.5], [x, 2.35, -2], [x, 2.8, -5.2], [x, 4.4, -7.3], [x, 6.3, -7.5], [x, 7.1, -6.2], [x, 6.4, -5.2], [x, 5.8, -5.8]], 0.36, { steps: 48, sides: 10, pitch: 1.7 });
      k.paint(M.WAFER, WAFERY);
      for (const z of [4.6, 0, -3.4]) k.tube([[x, 2.4, z], [x * 0.9, 4.6, z]], 0.24, { sides: 7 });
      k.paint(M.GLAZE, mint); aside(k, e * 2.45, 4.4, 0.2, (k) => iced(k, soft(PANEL, k.cuts(46, 18)), 0.36, 0.2));
      // Reins of pink lace to the reindeer.
      k.paint(M.GLAZE, PINK).tube([[e * 0.7, 7.6, -2.6], [e * 1.6, 6.6, -7], [e * 2.7, 7.0, -11.6]], 0.10, { sides: 5, steps: 12, ends: '' }).tube([[e * 1.7, 5.4, -4.6], [e * 2.2, 5.4, -8], [e * 2.6, 6.0, -11.6]], 0.13, { sides: 5, steps: 10, ends: '' });
    }
    k.paint(M.GOLD, GILT).tube([[-2.3, 2.35, 0], [2.3, 2.35, 0]], 0.2, { sides: 7 });
    k.paint(M.GLAZE, mint).at(0, 4.5, 0.2, (k) => k.brick(4.7, 0.5, 8.4, { round: 0.2 }));
    // The back everybody chases: a frilled board with a heart on it.
    k.at(0, 4.3, 5.3, (k) => { k.paint(M.GLAZE, mint); iced(k, soft(BOARD, k.cuts(40, 16)), 0.44, 0.22); k.paint(M.GLAZE, PINK).at(0, 2.3, 0.3, (k) => k.cutout(heart(1.25, k.cuts(28, 14)), 0.34, { round: 0.14 })); if (k.detail) { k.paint(M.CREAM, MILK); for (const [x, y] of [[-2.0, 1.4], [2.0, 1.4], [-2.05, 3.1], [2.05, 3.1], [-0.9, 0.7], [0.9, 0.7]]) k.at(x, y, 0.24, (k) => k.ball(0.17, { sides: 7, rows: 5 })); } });
    k.at(0, 4.6, -4.4, { pitch: -0.25, scale: [0.88, 0.62, 1] }, (k) => { k.paint(M.GLAZE, mint); iced(k, soft(BOARD, k.cuts(30, 12)), 0.4, 0.2); });
    // Whipped cream with a heap of presents in it.
    k.paint(M.CREAM, MILK).at(0, 5.1, 1.2, { scale: [2.35, 1.5, 4.0] }, (k) => k.ball(1, { sides: 16, rows: 8 }));
    for (const [x, y, z, r, h] of [[-1.3, 5.7, -1.4, 1.1, 1.5], [1.2, 5.6, -1.7, 1.0, 1.3], [0, 5.7, -2.7, 1.0, 1.4]]) k.at(x, y, z, (k) => k.rosette(r, h, { lobes: 6 }));
    for (const [x, y, z, w, h, d, yaw, paper, ribbon] of GIFTS) k.at(x, y, z, { yaw, roll: yaw * 0.25 }, (k) => {
      k.paint(M.GLAZE, paper).brick(w, h, d, { round: 0.13 }).paint(M.CREAM, ribbon).brick(w + 0.08, h + 0.08, 0.34).brick(0.34, h + 0.08, d + 0.08);
      if (k.detail) for (const e of [-1, 1]) k.at(e * 0.34, h / 2 + 0.26, 0, { roll: e * 0.5 }, (k) => k.hoop(0.28, 0.10, { around: 12, sides: 6 }));
    });
    k.cane([[-1.9, 6.4, 1.6], [-2.1, 9.2, 1.6], [-2.5, 10.0, 1.6], [-3.1, 9.9, 1.6], [-3.3, 9.3, 1.6]], 0.2, { tint: PINK, steps: 16, sides: 7, pitch: 1 });
  });
  // The little baker waves from the top of the heap.
  b.bone(0, 8.1, 2.6, (k) => k.at(0, 10.0, 2.6, { scale: 1.7 }, (k) => {
    k.paint(M.COOKIE, GINGER).cutout(gingerman(k.cuts(7, 3)), 0.3, { round: 0.09 }).paint(M.CREAM, MILK);
    if (!k.detail) return;
    for (const [x, y, r] of [[-0.12, 0.72, 0.055], [0.12, 0.72, 0.055], [0, 0.18, 0.06], [0, -0.05, 0.06], [0, -0.28, 0.06]]) k.at(x, y, 0.16, (k) => k.ball(r, { sides: 8, rows: 5 }));
    k.tube([[-0.16, 0.56, 0.16], [0, 0.49, 0.17], [0.16, 0.56, 0.16]], 0.028, { sides: 5, steps: 8 }).tube([[-0.74, 0.02, 0.15], [-0.68, 0.32, 0.15]], 0.035, { sides: 5 }).tube([[0.74, 0.02, 0.15], [0.68, 0.32, 0.15]], 0.035, { sides: 5 });
    k.paint(M.STRIPE, MINT).at(0, 0.36, 0, { pitch: Math.PI / 2 }, (k) => k.hoop(0.27, 0.09, { around: 18, sides: 6, pitch: 0.3 }));
  }));
  for (const e of [-1, 1]) {
    const x = e * 3.3, y = 6.4, z = -12.6, dough = [0.50, 0.23, 0.075];
    b.bone(x, y, z, (k) => {
      aside(k, x, y, z, (k) => {
        k.paint(M.COOKIE, dough); k.detail ? iced(k, soft(DEER, k.cuts(60, 20)), 0.95, 0.13) : k.cutout(soft(DEER, 20), 0.95);
        k.paint(M.GLAZE, PINK).cutout(soft([[-1.2, 0.72], [0.5, 0.78], [0.75, -0.3], [0.1, -0.62], [-1.0, -0.55]], k.cuts(20, 9)), 1.2, { round: 0.12 });
        k.paint(M.GLOW, [1.0, 0.24, 0.42], 3).at(3.95, 2.3, 0, (k) => k.ball(0.32, { sides: 10, rows: 6 }));
        k.paint(M.STRIPE, MINT).at(1.75, 1.5, 0, { roll: 0.55, pitch: Math.PI / 2 }, (k) => k.hoop(0.78, 0.22, { around: 20, sides: 7, pitch: 0.7 }));
        if (k.detail) { k.paint(M.CHOC, DARK); for (const s of [-1, 1]) k.at(3.0, 2.68, s * 0.48, (k) => k.ball(0.16, { sides: 8, rows: 5 })); }
      });
      // Pretzel antlers.
      k.paint(M.COOKIE, [0.40, 0.17, 0.05]);
      for (const s of [-1, 1]) { const at = (dx, dy, dz) => [x + s * dx, y + 3.1 + dy, z - 2.35 + dz]; k.tube([at(0.15, 0, 0), at(0.6, 0.9, 0.3), at(1.25, 1.5, 0.5), at(1.45, 2.4, 0.1)], 0.16, { sides: 6, steps: 10 }).tube([at(0.55, 0.8, 0.25), at(0.6, 1.6, -0.4)], 0.13, { sides: 5 }).tube([at(1.15, 1.42, 0.45), at(0.95, 2.3, 0.2)], 0.13, { sides: 5 }); }
    });
    for (const [fore, side] of [[1.35, -1], [1.35, 1], [-1.5, -1], [-1.5, 1]]) b.bone(x + side * 0.74, y - 0.3, z - fore, (k) => aside(k, x + side * 0.74, y - 0.3, z - fore, (k) => k.paint(M.COOKIE, dough).cutout(soft(LEG, k.cuts(26, 11)), 0.5, { round: 0.1 }).paint(M.CREAM, MILK).cutout(soft(SOCK, k.cuts(14, 7)), 0.64, { round: 0.1 })));
  }
}

// ---- the dragon ----

const SPINE = Array.from({ length: 14 }, (_, i) => -13.5 + i * 3), HEIGHT = 6.4;
const GIRTH = [[-15, 1.25], [-11, 1.25], [-7, 1.75], [-3, 2.6], [1, 2.75], [5, 2.45], [9, 1.8], [14, 1.15], [19, 0.75], [25.5, 0.25]];
const girth = (z) => { let i = 0; while (i < GIRTH.length - 2 && z > GIRTH[i + 1][0]) i++; const [a, r] = GIRTH[i], [c, s] = GIRTH[i + 1]; return THREE.MathUtils.lerp(r, s, smoothstep(z, a, c)); };
const WING = [[[0, 1.1], [2.6, 2.1], [5.2, 2.5], [5.2, -3.8], [3.9, -2.8], [2.6, -4.0], [1.3, -2.7], [0, -3.0]], [[0, 2.5], [2.6, 2.2], [5.2, 0.6], [6.9, -2.0], [5.0, -1.8], [3.9, -4.0], [2.1, -2.7], [0, -3.8]]];

function dragon(b) {
  const skin = [0.20, 0.72, 0.16], web = [0.86, 0.26, 0.60], rib = [0.55, 0.10, 0.42];
  b.bone(0, 0, 0, (k) => {
    hook(k);
    // It holds the ring in its paws.
    for (const e of [-1, 1]) k.paint(M.JELLY, skin).tube([[e * 1.7, 5.2, -2.4], [e * 2.0, 3.7, -1.5], [e * 0.75, 2.25, -0.1]], (t) => 0.85 - 0.3 * t, { sides: 9, steps: 12 }).paint(M.CREAM, VANILLA).at(e * 0.55, 1.95, 0.1, (k) => k.ball(0.55, { sides: 10, rows: 6 }));
  });
  const chain = SPINE.map((z) => b.bone(0, HEIGHT, z));
  b.bend(chain, (k) => {
    const line = Array.from({ length: 17 }, (_, i) => -14.5 + i * 2.5), along = (t) => -14.5 + 40 * t;
    k.paint(M.JELLY, skin).tube(line.map((z) => [0, HEIGHT, z]), (t) => girth(along(t)), { sides: 24, steps: 60 });
    k.paint(M.CREAM, [0.98, 0.80, 0.34]).tube(line.slice(0, 15).map((z) => [0, HEIGHT - girth(z) * 0.24, z]), (t) => girth(-14.5 + 35 * t) * 0.87, { sides: 14, steps: 44 });
    for (let i = 0; i < 17; i++) { const z = -12.5 + i * 2.1, r = girth(z), w = 0.22 + r * 0.20, h = 0.5 + r * 0.52; k.paint(M.SUGAR, i % 2 ? PINK : TANGERINE).at(0, HEIGHT + r * 0.93, z, { pitch: 0.35 }, (k) => k.lathe([[w, -0.2], [w * 0.92, h * 0.3], [w * 0.55, h * 0.75], [0, h]], { sides: 10 })); }
    if (k.detail) for (let i = 0; i < 12; i++) { const z = -8 + i * 2.2, r = girth(z), a = (i % 2 ? 1 : -1) * (0.75 + 0.25 * (i % 3)); k.paint(M.JELLY, LEMON).at(Math.sin(a) * r * 0.97, HEIGHT + Math.cos(a) * r * 0.97, z, { roll: -a, scale: [1, 0.3, 1] }, (k) => k.ball(0.30 + r * 0.10, { sides: 9, rows: 5 })); }
    // Stubby hind legs with cream toes.
    for (const e of [-1, 1]) { k.paint(M.JELLY, skin).tube([[e * 1.5, HEIGHT - 0.9, 5.0], [e * 2.4, HEIGHT - 2.5, 5.8], [e * 2.2, HEIGHT - 3.6, 7.0]], (t) => 1.05 - 0.45 * t, { sides: 9, steps: 10 }); k.paint(M.CREAM, VANILLA); for (const s of [-0.45, 0, 0.45]) k.at(e * 2.2 + s, HEIGHT - 3.9, 7.3, (k) => k.ball(0.3, { sides: 7, rows: 5 })); }
    k.paint(M.JELLY, PINK).at(0, HEIGHT, 26.6, (k) => k.cutout(heart(1.8, k.cuts(26, 14)), 0.7, { round: 0.25 }));
  });
  b.bone(0, HEIGHT, -14, (k) => {
    k.paint(M.JELLY, skin).at(0, 7.3, -15.7, { scale: [1.08, 0.98, 1.05] }, (k) => k.ball(2.05, { sides: 28, rows: 17 })).at(0, 6.75, -17.7, { scale: [1.15, 0.80, 1.15] }, (k) => k.ball(1.5, { sides: 26, rows: 14 }));
    k.paint(M.CREAM, [0.98, 0.80, 0.34]).at(0, 6.25, -17.3, { scale: [1.0, 0.62, 1.05] }, (k) => k.ball(1.5, { sides: 16, rows: 8 }));
    k.paint(M.CHOC, BERRY).tube([[-1.75, 6.95, -17.0], [-1.45, 6.35, -18.4], [0, 6.05, -19.35], [1.45, 6.35, -18.4], [1.75, 6.95, -17.0]], 0.10, { sides: 5, steps: 18 });
    for (const e of [-1, 1]) {
      k.paint(M.GLAZE, MILK).at(e * 1.05, 8.55, -16.75, (k) => k.ball(0.86, { sides: 16, rows: 10 })).paint(M.GLAZE, DARK).at(e * 1.22, 8.62, -17.25, (k) => k.ball(0.50, { sides: 12, rows: 8 })).paint(M.GLOW, MILK, 1).at(e * 1.12, 8.92, -17.64, (k) => k.ball(0.15, { sides: 6, rows: 4 }));
      k.paint(M.CREAM, PINK).at(e * 1.62, 6.85, -17.5, { scale: [0.35, 1, 1] }, (k) => k.ball(0.46, { sides: 9, rows: 6 }));
      k.paint(M.CHOC, [0.05, 0.20, 0.04]).at(e * 0.45, 7.55, -19.05, (k) => k.ball(0.17, { sides: 6, rows: 4 }));
      k.cane([[e * 0.95, 8.9, -15.0], [e * 1.5, 10.2, -14.6], [e * 1.7, 11.2, -13.4], [e * 1.4, 11.6, -12.4]], (t) => 0.34 - 0.2 * t, { tint: LEMON, steps: 12, sides: 8, pitch: 0.9 });
      k.paint(M.JELLY, web).at(e * 1.95, 7.9, -14.9, { yaw: e * 0.9, roll: e * -0.5 }, (k) => k.cutout(soft([[0, -0.6], [e * 1.6, -0.1], [e * 2.1, 1.2], [e * 0.9, 0.9], [0, 0.7]], k.cuts(16, 8)), 0.22, { round: 0.08 }));
    }
    k.paint(M.CREAM, ROSE).at(0, 9.1, -15.3, { pitch: 0.3 }, (k) => k.rosette(0.8, 1.7, { lobes: 6 }));
  });
  for (const e of [-1, 1]) WING.forEach((outline, i) => {
    const x = 1.8 + i * 5.2 * 1.18, y = HEIGHT + 1.2, z = -3;
    b.bone(e * x, y, z, (k) => k.at(e * x, y, z, { pitch: -Math.PI / 2, scale: [e * 1.18, 1.18, 1.18] }, (k) => {
      k.paint(M.JELLY, web).cutout(outline, 0.26, { round: 0.1 }).paint(M.JELLY, rib);
      for (const [p, r] of i ? [[[[0, 2.45], [2.6, 2.15], [5.2, 0.55], [6.9, -2.0]], 0.24], [[[0, 2.3], [2.4, -0.4], [3.9, -3.9]], 0.15]] : [[[[-0.4, 1.0], [2.6, 2.05], [5.2, 2.45]], 0.34], [[[0.2, 0.6], [1.6, -1.6], [2.6, -3.9]], 0.17], [[[5.2, 2.4], [5.2, -0.6], [5.2, -3.7]], 0.17]]) k.tube(p.map(([a, c]) => [a, c, 0.05]), r, { sides: 7, steps: 12 });
    }));
  });
}

// ---- the express ----

// Two biscuit wheels on a bone of their own.
const axle = (b, r, z) => b.bone(0, RAIL + r, z, (k) => {
  for (const e of [-1, 1]) aside(k, e * 1.5, RAIL + r, z, (k) => {
    k.paint(M.COOKIE, CRUST).cutout(k.detail ? fluted(r, 9, 0.09, 2) : circle(r, 9), 0.42, { round: k.detail ? 0.1 : 0 });
    if (k.detail) { k.paint(M.SUGAR, PINK).ball(r * 0.34, { sides: 8, rows: 5 }).paint(M.CREAM, MILK).hoop(r * 0.64, 0.10, { around: 16, sides: 5, deep: 2.6 }); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; k.at(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, 0, { roll: a }, (k) => k.brick(r * 0.34, 0.12, 0.5)); } }
  });
});

function express(b) {
  b.bone(0, 0, 0, hook);
  // The last wagon: a gingerbread hut with a lit heart at its back, and the ring hangs behind it on a candy cane.
  const hut = b.bone(0, RAIL, -4, (k) => {
    k.paint(M.CHOC, COCOA).at(0, 4.55, -4, (k) => k.brick(3.5, 0.5, 6.8, { round: 0.12 }));
    k.paint(M.COOKIE, GINGER).at(0, 6.5, -4.1, (k) => k.brick(3.3, 3.5, 5.9, { round: 0.15 }));
    k.paint(M.CREAM, MILK).at(0, 7.85, -4.1, (k) => k.cutout(soft([[-2.35, -0.2], [-1.8, 1.0], [0, 1.9], [1.8, 1.0], [2.35, -0.2], [1.9, -0.45], [0, 0.6], [-1.9, -0.45]], k.cuts(34, 14)), 6.9, { round: 0.2 }));
    k.paint(M.CREAM, PINK).piping([[-2.2, 7.75, -0.55], [-1.7, 8.75, -0.55], [0, 9.6, -0.55], [1.7, 8.75, -0.55], [2.2, 7.75, -0.55]], 0.2);
    for (const e of [-1, 1]) { k.cane([[e * 1.75, 4.8, -1.0], [e * 1.75, 8.0, -1.0]], 0.2, { tint: PINK, sides: 8, pitch: 0.9 }); for (const z of [-5.6, -2.9]) { k.paint(M.CREAM, MILK).at(e * 1.66, 6.6, z, (k) => k.brick(0.14, 1.7, 1.6, { round: 0.06 })); k.paint(M.GLOW, WARM, 3).at(e * 1.72, 6.6, z, (k) => k.brick(0.12, 1.2, 1.1)); } }
    k.paint(M.CREAM, MILK).at(0, 6.7, -1.1, (k) => k.cutout(heart(1.15, k.cuts(26, 12)), 0.22, { round: 0.08 })).paint(M.GLOW, [1.0, 0.42, 0.52], 3).at(0, 6.7, -1.0, (k) => k.cutout(heart(0.86, k.cuts(26, 12)), 0.24));
    k.cane([[0, 4.7, -1.2], [0, 4.6, -0.3], [0, 4.1, 0.15], [0, 3.1, 0.12], [0, 1.95, 0]], 0.2, { sides: 8, steps: 16, pitch: 0.9 });
  });
  const scoops = b.bone(0, RAIL, -11.6, (k) => {
    k.paint(M.CHOC, COCOA).at(0, 4.55, -11.6, (k) => k.brick(3.5, 0.5, 6.8, { round: 0.12 })).paint(M.WAFER, WAFERY).at(0, 5.7, -11.6, (k) => k.brick(3.4, 1.9, 6.4, { round: 0.12 }));
    [[-13.7, M.CREAM, PINK], [-11.6, M.SPRINKLE, VANILLA], [-9.5, M.CREAM, [0.42, 0.84, 0.62]]].forEach(([z, kind, tint], i) => k.at(0, 7.4, z, (k) => {
      k.paint(kind, tint).ball(1.62, { sides: 26, rows: 14 }).paint(kind, tint).at(0, -0.7, 0, { pitch: Math.PI / 2 }, (k) => k.hoop(1.32, 0.36, { around: 20, sides: 7 }));
      if (i === 1) { k.paint(M.CHOC, COCOA).skirt(1.12, 1.18, { long: 1.0, lap: 1.1, thick: 0.24, drops: 6 }).paint(M.GLAZE, BERRY).at(0, 1.95, 0, (k) => k.ball(0.46, { sides: 12, rows: 8 })); if (k.detail) k.paint(M.CHOC, DARK).tube([[0, 2.3, 0], [0.12, 2.8, 0], [0.45, 3.1, 0]], 0.05, { sides: 4, steps: 6 }); } else k.paint(M.WAFER, WAFERY).tube([[0.4, 1.0, 0], [1.1, 3.3, i ? 0.5 : -0.5]], 0.26, { sides: 8, ends: 'flat' });
    }));
  });
  const gums = b.bone(0, RAIL, -19.2, (k) => {
    k.paint(M.CHOC, COCOA).at(0, 4.55, -19.2, (k) => k.brick(3.5, 0.5, 6.8, { round: 0.12 })).paint(M.GLAZE, [0.10, 0.62, 0.47]).at(0, 5.7, -19.2, (k) => k.brick(3.5, 1.9, 6.4, { round: 0.3 }));
    k.paint(M.CREAM, MILK).tube([[-1.75, 6.65, -22.3], [1.75, 6.65, -22.3], [1.75, 6.65, -16.1], [-1.75, 6.65, -16.1]], 0.24, { closed: true, sides: 7, steps: 28 });
    let i = 0;
    for (const [y, xs, zs] of [[6.9, [-1.05, 0, 1.05], [-2.2, -0.75, 0.75, 2.2]], [7.9, [-0.55, 0.55], [-1.5, 0, 1.5]], [8.75, [0], [-0.7, 0.7]]]) for (const x of xs) for (const z of zs) k.paint(M.GLAZE, MIX[i++ * 3 % 8]).at(x, y, -19.2 + z, (k) => k.ball(0.84, { sides: 12, rows: 7 }));
  });
  const engine = b.bone(0, RAIL, -28.2, (k) => {
    const icing = PINK;
    k.paint(M.CHOC, DARK).at(0, 4.7, -28.4, (k) => k.brick(3.2, 0.6, 10.2, { round: 0.15 }));
    k.paint(M.CHOC, COCOA).at(0, 6.7, -33.0, { pitch: Math.PI / 2 }, (k) => k.lathe([[0, 0], [1.6, 0], [1.8, 0.25], [1.8, 6.4], [0, 6.4]], { sides: 32 }));
    k.paint(M.CREAM, icing); for (const z of [-32.4, -30.2, -28.0]) k.at(0, 6.7, z, (k) => k.hoop(1.82, 0.17, { around: 26, sides: 6 }));
    // A biscuit face with an icing smile.
    k.paint(M.COOKIE, GINGER).at(0, 6.7, -33.15, (k) => k.cutout(fluted(1.62, 14, 0.06, 3), 0.4, { round: k.detail ? 0.1 : 0 }));
    if (k.detail) { k.paint(M.CREAM, MILK).tube([[-0.8, 6.4, -33.4], [0, 5.8, -33.42], [0.8, 6.4, -33.4]], 0.1, { sides: 5, steps: 10 }); for (const e of [-1, 1]) k.paint(M.CHOC, DARK).at(e * 0.55, 7.2, -33.36, (k) => k.ball(0.22, { sides: 8, rows: 5 })); }
    k.paint(M.WAFER, WAFERY).at(0, 8.2, -31.6, (k) => k.lathe([[0.5, 0], [0.62, 0.5], [1.2, 2.3], [1.2, 2.5], [0, 2.4]], { sides: 14, uv: (u, a) => [u * 10, a * 2.4] })).paint(M.CREAM, icing).at(0, 10.6, -31.6, { pitch: Math.PI / 2 }, (k) => k.hoop(1.12, 0.24, { around: 18, sides: 6 }));
    k.paint(M.SUGAR, LEMON).at(0, 8.2, -29.2, (k) => k.gumdrop(0.8, 1.3, { sides: 14 })).paint(M.SUGAR, MINT).at(0, 8.2, -27.4, (k) => k.gumdrop(0.65, 1.0, { sides: 14 }));
    k.paint(M.COOKIE, GINGER).at(0, 6.9, -25.0, (k) => k.brick(3.5, 4.0, 3.0, { round: 0.15 }));
    k.paint(M.CREAM, MILK).at(0, 9.1, -25.0, (k) => k.brick(4.4, 0.7, 4.0, { round: 0.32 }));
    for (const e of [-1, 1]) { k.paint(M.GLOW, WARM, 3).at(e * 1.74, 7.5, -25, (k) => k.brick(0.14, 1.4, 1.6)); k.paint(M.CREAM, icing).at(e * 1.72, 6.6, -25, (k) => k.brick(0.24, 0.24, 2.2)); }
    k.paint(M.GLOW, WARM, 3).at(0, 7.6, -23.48, (k) => k.brick(1.7, 1.1, 0.12));
    k.paint(M.GLOW, WARM, 4).at(0, 8.95, -32.6, (k) => k.ball(0.45, { sides: 10, rows: 6 }));
    for (let i = -2; i <= 2; i++) k.cane([[i * 0.55, 4.6, -33.6], [i * 0.75, 2.9, -35.0]], 0.17, { tint: PINK, sides: 6, pitch: 0.8 });
  });
  const wheels = [[hut, [-1.9, -6.2], 0.95], [scoops, [-9.4, -13.8], 0.95], [gums, [-17.0, -21.4], 0.95], [engine, [-25.4, -28.4, -31.4], 1.15]].flatMap(([on, zs, r]) => zs.map((z) => [axle(b, r, z), on]));
  const rod = b.bone(0, RAIL + 1.15, -28.4, (k) => { for (const e of [-1, 1]) k.cane([[e * 1.84, RAIL + 1.15, -25.2], [e * 1.84, RAIL + 1.15, -31.6]], 0.16, { sides: 6, pitch: 0.8 }); });
  const puffs = Array.from({ length: PUFFS }, (_, i) => b.bone(0, 0, 0, (k) => k.paint(M.CREAM, i % 3 ? MILK : ROSE).ball(1, { sides: 14, rows: 8 }).at(0.6, 0.35, 0.3, (k) => k.ball(0.65, { sides: 10, rows: 6 }))));
  // Rails of icing on wafer sleepers, in lengths that fly in ahead of the train and fall away behind it.
  const beds = Array.from({ length: BEDS }, () => b.bone(0, 0, 0, (k) => {
    k.paint(M.CREAM, ROSE); for (const e of [-1, 1]) k.at(e * 1.5, -0.12, 0, (k) => k.brick(0.38, 0.3, BED + 0.1));
    k.paint(M.WAFER, WAFERY); for (let i = 0, n = k.detail ? 4 : 2; i < n; i++) k.at(0, -0.42, ((i + 0.5) / n - 0.5) * BED, (k) => k.brick(4.6, 0.3, 0.9));
  }));
  return { cars: [hut, scoops, gums, engine], wheels, rod, puffs, beds };
}

// ---- the pads ----

// Modelled for a pad with a radius of 6.5 m.
const donut = (b) => { b.bone(0, 0, 0, (k) => { k.donut(7.4, 2.05, { icing: PINK, dough: CRUST, kind: M.SPRINKLE, seed: 4, around: 72 }); k.paint(M.GLOW, [0.55, 1.0, 0.80], 4).hoop(5.42, 0.20, { around: 56, sides: 7 }); }); };

function mallow(b) {
  b.bone(0, -3.6, 0, (k) => {
    k.paint(M.CREAM, MILK).at(0, -3.7, 0, (k) => k.drum(6.6, 5.5, { rim: 2.1, sides: 54 }));
    k.paint(M.CREAM, PINK).lathe([[6.55, -2.4], [6.86, -2.0], [6.86, -0.9], [6.55, -0.5]], { sides: 54 });
    k.paint(M.SWIRL, PINK).lathe([[4.7, 1.74], [4.4, 1.98], [0, 2.02]], { sides: 34, uv: (u, a, r) => [Math.sin(u * TAU) * r / 4.7, Math.cos(u * TAU) * r / 4.7] });
    // It smiles at whoever comes.
    k.paint(M.CHOC, DARK); for (const e of [-1, 1]) k.at(e * 1.75, 0.2, 6.28, { scale: [0.8, 1.15, 0.4] }, (k) => k.ball(0.5, { sides: 12, rows: 8 }));
    k.tube([[-0.85, -0.05, 6.62], [0, -0.62, 6.75], [0.85, -0.05, 6.62]], 0.13, { sides: 6, steps: 12 });
    k.paint(M.CREAM, ROSE); for (const e of [-1, 1]) k.at(e * 2.9, -0.15, 5.85, { yaw: e * 0.46, scale: [1, 0.7, 0.3] }, (k) => k.ball(0.62, { sides: 10, rows: 6 }));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2, r = 2.7 + 0.7 * Math.sin(i * 2.3); k.paint(M.CREAM, i % 3 ? MILK : ROSE).at(Math.sin(a) * 5.0, -4.9, Math.cos(a) * 5.0, { scale: [1.15, 0.85, 1.15] }, (k) => k.ball(r, { sides: 20, rows: 11 })); }
  });
}

const BUILD = { sleigh, dragon, express, donut, mallow };

// All bodies in one buffer in the order of the course. Each remembers its corners' bones and where it starts.
function pack(lots, made) {
  let n = 0, m = 0;
  for (const lot of lots) { n += made[lot.kind].body.k.count; m += made[lot.kind].body.k.index.length; }
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), col = new Uint8Array(n * 4), who = new Uint8Array(n * 4), share = new Uint8Array(n * 4), index = new Uint32Array(m), g = new THREE.BufferGeometry();
  n = m = 0;
  for (const lot of lots) {
    const { k, hold } = made[lot.kind].body;
    pos.set(k.pos.subarray(0, k.count * 3), n * 3); nor.set(k.nor.subarray(0, k.count * 4), n * 4); uv.set(k.uv.subarray(0, k.count * 2), n * 2); col.set(k.col.subarray(0, k.count * 4), n * 4);
    for (let i = 0; i < k.count; i++) { const h = hold[i], w = h & 255, o = (n + i) * 4; who[o] = lot.bone + (h >> 16); who[o + 1] = lot.bone + ((h >> 8) & 255); share[o] = 255 - w; share[o + 1] = w; }
    for (let i = 0; i < k.index.length; i++) index[m + i] = n + k.index[i];
    Object.assign(lot, { start: m, count: k.index.length });
    n += k.count; m += k.index.length;
  }
  for (const [key, data, size, unit] of [['position', pos, 3], ['normal', nor, 4, true], ['uv', uv, 2], ['color', col, 4, true], ['skinIndex', who, 4], ['skinWeight', share, 4, true]]) g.setAttribute(key, new THREE.BufferAttribute(data, size, Boolean(unit)));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

// ---- lights ----

// Everything that glows, as flat pictures: 0 the halo of a hook, 1 an arrowhead that lies along the way, 2 one that stands
// across it, 3 one that turns to you, 4 a glint, 5 a soft glow. The sky is bright, so they cover as well as shine.
const HALO = 0, FLAT = 1, ACROSS = 2, RISE = 3, GLINT = 4, GLOW = 5, MOST = 190;
const over = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.NormalBlending };
class Lights {
  constructor() {
    const g = new THREE.InstancedBufferGeometry(), data = this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST * 12), 12).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    ['aAt', 'aWay', 'aTint'].forEach((key, i) => g.setAttribute(key, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...over, side: THREE.DoubleSide, uniforms: { ...ATMOS },
      vertexShader: /* glsl */ `attribute vec4 aAt, aWay, aTint; varying vec2 vQ; varying vec4 vC; varying float vKind;
        void main() {
          vQ = position.xy; vKind = aWay.w; vC = aTint; vec3 dir = aWay.xyz; vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); float d = -mv.z, size = aAt.w;
          if (vKind < 0.5 || vKind > 3.5) { size = max(size, d * (vKind < 0.5 ? 0.032 : vKind < 4.5 ? 0.0035 : 0.0)); mv.xyz += vec3(position.xy, 0.0) * size + normalize(-mv.xyz) * (vKind < 0.5 ? 2.4 : 0.0); }
          else {
            vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.001))), p = aAt.xyz;
            if (vKind < 1.5) p += (side * position.x + dir * position.y) * size;
            else if (vKind < 2.5) p += (side * position.x + cross(side, dir) * position.y) * size;
            else p += (normalize(cross(dir, cameraPosition - aAt.xyz)) * position.x + dir * position.y) * size;
            mv = viewMatrix * vec4(p, 1.0); vC.a *= smoothstep(4.0, 20.0, d);
          }
          gl_Position = vC.a > 0.004 ? projectionMatrix * mv : vec4(0.0, 0.0, 9.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vC; varying float vKind;
        void main() {
          float r = length(vQ), a = 0.0; vec3 c = vec3(0.0);
          if (vKind < 0.5) {
            if (r > 1.0) discard;
            float off = abs(r - 0.52), line = smoothstep(0.050, 0.026, off); a = smoothstep(0.092, 0.060, off) * 0.9;
            c = mix(vC.rgb * vec3(0.34, 0.20, 0.10), vC.rgb * 1.9, line) * a + vC.rgb * (pow(1.0 - r, 2.2) * 0.60 + exp(-r * r * 60.0) * 0.8);
          } else if (vKind < 3.5) {
            float off = abs(vQ.y - 0.36 + abs(vQ.x) * 0.86), end = smoothstep(0.98, 0.90, abs(vQ.x)); a = smoothstep(0.36, 0.29, off) * end;
            c = mix(vec3(0.02, 0.30, 0.27) + vC.rgb * 0.10, vC.rgb * 1.7, smoothstep(0.24, 0.16, off) * smoothstep(0.90, 0.82, abs(vQ.x))) * a;
          } else if (vKind < 4.5) { vec2 q = sqrt(abs(vQ)); c = vC.rgb * (smoothstep(1.0, 0.35, q.x + q.y) * 2.2 + exp(-r * r * 22.0)); }
          else { if (r > 1.0) discard; c = vC.rgb * pow(1.0 - r, 1.8); }
          gl_FragColor = vec4(c, a) * vC.a;
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  begin() { this.n = 0; }

  put(kind, p, size, tint, power, way = UP) {
    if (this.n >= MOST || power <= 0) return;
    const o = this.n++ * 12, d = this.data.array;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = size; d[o + 4] = way.x; d[o + 5] = way.y; d[o + 6] = way.z; d[o + 7] = kind; d[o + 8] = tint[0]; d[o + 9] = tint[1]; d[o + 10] = tint[2]; d[o + 11] = power;
  }

  end() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; this.data.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ---- soda ----

// Columns of soda that shoot out of their bottles: a shaft, a billowing head on it and drops all round. The shape is made
// on the graphics card from four numbers each: how high, how wide the head, how much is there, and how far it has fizzed.
const HEAD = 6.8, DOME = 3.9;
class Fizz {
  constructor(pads) {
    this.uniforms = { ...ATMOS, tDetail: { get value() { return lightTexture(); } }, uBlow: { value: pads.map(() => new THREE.Vector4()) } };
    this.base = new THREE.InstancedBufferAttribute(Float32Array.from(pads.flatMap(({ position: p }, i) => [p.x, p.y, p.z, i])), 4);
    this.mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), new THREE.ShaderMaterial({
      ...over, uniforms: this.uniforms, defines: {},
      vertexShader: /* glsl */ `attribute vec4 aBase; uniform vec4 uBlow[${pads.length}]; uniform vec3 uClock; varying vec3 vN, vW; varying vec2 vS; varying float vA, vHead, vDrop;
        void main() {
          int i = int(aBase.w + 0.5); vec4 b = uBlow[i]; float t = uClock.x, neck = max(0.0, b.x - 1.41 * b.y), own = aBase.w * 1.7; vec3 p; vec4 mv; vA = b.z; vDrop = 0.0; vHead = 0.0; vS = vec2(0.0); vN = vec3(0.0, 1.0, 0.0);
          if (position.z < 1.5) {
            float a = position.x * 6.2831853, s = sin(a), c = cos(a), r, y;
            if (position.z < 0.5) { y = position.y * neck; r = mix(min(2.9, b.y * 0.72), b.y * 0.643, pow(position.y, 1.4)); vN = vec3(s, 0.0, c); r *= 1.0 + smoothstep(0.0, 6.0, y) * (0.10 * sin(a * 3.0 + y * 0.42 - t * 21.0 + own) + 0.07 * sin(a * 5.0 - y * 0.63 - t * 27.0)); }
            else { float f = mix(-0.873, 1.5708, position.y); vHead = 1.0; r = b.y * cos(f); y = neck + b.y * 0.8 * (sin(f) + 0.766); vN = vec3(s * cos(f), sin(f), c * cos(f)); float puff = 1.0 + 0.11 * sin(a * 4.0 + f * 3.0 - t * 8.0 + own) + 0.08 * sin(a * 7.0 - f * 5.0 - t * 11.0); puff = mix(1.0 + 0.10 * sin(a * 3.0 + neck * 0.42 - t * 21.0 + own), puff, smoothstep(0.0, 0.25, position.y)); r *= puff; y += (puff - 1.0) * b.y * 0.6 * smoothstep(0.2, 1.0, position.y); }
            p = aBase.xyz + vec3(s * r, y, c * r); vS = vec2(position.x, y); mv = viewMatrix * vec4(p, 1.0);
          } else {
            // Drops are flung off the head and fall in arcs.
            float seed = fract(position.z * 0.61803 + own), a = position.z * 2.39996, age = fract(t * (0.55 + 0.35 * seed) + seed * 7.0), out_ = b.y * (0.7 + age * (0.8 + 0.9 * seed)), up = b.y * (1.6 * age * (0.6 + seed) - 3.4 * age * age);
            p = aBase.xyz + vec3(sin(a) * out_, b.x - b.y * 0.6 + up, cos(a) * out_); mv = viewMatrix * vec4(p, 1.0); vDrop = 1.0; vS = position.xy; vA *= smoothstep(1.0, 0.75, age);
            mv.xy += position.xy * max((0.16 + 0.34 * seed) * min(1.0, b.y / 5.0), -mv.z * 0.0014);
          }
          vW = p; gl_Position = b.z > 0.004 ? projectionMatrix * mv : vec4(0.0, 0.0, 9.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `uniform sampler2D tDetail; uniform vec3 uClock, uSunDir, uSunCol, uFillSky, uFillGround; varying vec3 vN, vW; varying vec2 vS; varying float vA, vHead, vDrop;
        void main() {
          vec3 soda = vec3(1.0, 0.42, 0.055), white = vec3(1.0, 0.95, 0.88);
          if (vDrop > 0.5) { float r = dot(vS, vS); if (r > 1.0) discard; gl_FragColor = vec4(mix(white, soda, 0.35) * (uFillSky + uSunCol * 0.24) * (1.15 - 0.4 * r), 0.95) * vA; return; }
          vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float look = clamp(dot(v, n), 0.0, 1.0), run = vS.y - uClock.x * 46.0;
          float foam = texture2D(tDetail, vec2(vS.x * 3.0, run * 0.013)).r;
          #ifndef LIGHT
            foam = foam * 0.55 + texture2D(tDetail, vec2(vS.x * 7.0, run * 0.007)).a * 0.5;
            // Bubbles race up the side.
            vec2 q = vec2(vS.x * 16.0, (vS.y - uClock.x * 30.0) * 0.62), c = floor(q); float k = fract(sin(dot(vec2(mod(c.x, 16.0), c.y), vec2(12.98, 78.23))) * 43758.5); vec2 o = fract(q) - 0.5 - vec2(k - 0.5, fract(k * 7.0) - 0.5) * 0.4; float far = length(o), size = 0.12 + 0.16 * fract(k * 13.0), bubble = (smoothstep(size, size - 0.05, far) * 0.35 + smoothstep(0.05, 0.0, abs(far - size)) * 0.5) * step(k, 0.55);
          #else
            float bubble = 0.0;
          #endif
          float froth = clamp(smoothstep(0.40, 0.60, foam) * 0.75 + bubble + vHead * 0.55, 0.0, 1.0), sun = 0.5 + 0.5 * dot(n, uSunDir);
          vec3 col = mix(soda, white, froth) * (mix(uFillGround, uFillSky, n.y * 0.5 + 0.5) + uSunCol * 0.27 * sun) + soda * uSunCol * 0.11 * pow(1.0 - look, 2.0);
          float a = mix(0.42, 0.96, smoothstep(0.02, 0.5, look + froth * 0.25)) * vA;
          gl_FragColor = vec4(col * a, a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  setQuality(light) {
    const sides = light ? 14 : 44, drops = light ? 12 : 60, pos = [], index = [], g = new THREE.InstancedBufferGeometry();
    for (const [part, rows] of [[0, light ? 9 : 40], [1, light ? 6 : 18]]) {
      const base = pos.length / 3;
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) pos.push(i / sides, j / rows, part);
      for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const a = base + j * (sides + 1) + i, c = a + sides + 1; index.push(a, a + 1, c + 1, a, c + 1, c); }
    }
    for (let d = 0; d < drops; d++) { const base = pos.length / 3; pos.push(-1, -1, 2 + d, 1, -1, 2 + d, 1, 1, 2 + d, -1, 1, 2 + d); index.push(base, base + 1, base + 2, base, base + 2, base + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aBase', this.base); g.setIndex(index); g.instanceCount = this.base.count;
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    if (light) this.mesh.material.defines.LIGHT = 1; else delete this.mesh.material.defines.LIGHT;
    this.mesh.material.needsUpdate = true;
  }

  // It is up exactly while the pad throws. A second before that foam wells up out of the neck of the bottle.
  set(i, { beat: { every, on, phase = 0 }, column }, clock) {
    const b = this.uniforms.uBlow.value[i], at = mod(clock + phase, every), foam = smoothstep(at, every - 1.15, every - 0.15), dome = DOME * 1.41;
    if (at < on) { const k = 1 - (1 - Math.min(1, at / 0.26)) ** 3; b.set(dome + (column - dome) * k + Math.sin(clock * 9) * 0.8 * k, DOME + (HEAD - DOME) * k, 1, 0); }
    else if (at < on + 0.6) { const q = (at - on) / 0.6; b.set(Math.max(0.5, column * (1 - q * q)), HEAD * (1 - 0.6 * q), 1 - q * q, 0); }
    else b.set(dome * foam + Math.sin(clock * 23) * 0.35 * foam, DOME * foam, Math.min(1, foam * 4), 0);
    return b.z > 0;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ---- where things are ----

// Where a ride is `s` metres along the course: on its stretch exactly where the rules say. Before it, it comes down from
// behind, and afterwards it climbs away to its side.
class Way {
  constructor(track, { from, to, r, u, kind }) {
    const [come, go] = TRIPS[kind], start = this.start = from - come[2] - 60, n = Math.ceil((to + go[2] + 60 - start) / STEP), end = track.length, side = Math.sign(r) || 1, t = track.tangent(end, V());
    this.points = Array.from({ length: n + 1 }, (_, i) => {
      const s = start + i * STEP, [veer, climb, , wait] = s < from ? come : go, off = Math.max(0, (s < from ? from - s : s - to) - wait), k = (off * off) / (off + 14);
      return track.place(Math.min(s, end), r + side * veer * k, u + climb * k, V()).addScaledVector(t, Math.max(0, s - end));
    });
    this.lead = come[2]; this.tail = go[2];
  }

  at(s, out) { const x = clamp((s - this.start) / STEP, 0, this.points.length - 1.001), i = Math.floor(x); return out.lerpVectors(this.points[i], this.points[i + 1], x - i); }

  // How it stands there: nose to -z and level from side to side.
  frame(s, m) {
    const go = this.at(s + 3, _a).sub(this.at(s - 3, _b)).normalize(), side = _b.crossVectors(go, UP).normalize(), up = _c.crossVectors(side, go);
    return m.makeBasis(side, up, go.negate()).setPosition(this.at(s, _p));
  }
}

export class Rides {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    const { rides, pads, track } = level;
    this.ways = rides.map((plan) => new Way(track, plan));
    this.lots = [...rides.flatMap((plan, i) => [0, 1].map((j) => ({ kind: plan.kind, plan, i, j, along: (plan.from + plan.to) / 2 + j }))), ...pads.flatMap((pad, i) => (pad.kind === 'fizz' ? [] : [{ kind: pad.kind, pad, i, along: pad.s, stand: this.#stand(pad) }]))].sort((a, b) => a.along - b.along);
    this.springs = pads.map((pad, i) => ({ pad, i })).filter(({ pad }) => pad.kind === 'fizz');
    this.lights = new Lights();
    this.fx.add(this.lights.mesh);
    if (this.springs.length) { this.fizz = new Fizz(this.springs.map(({ pad }) => pad)); this.fx.add(this.fizz.mesh); }
    this.clock = 0;
  }

  // How a pad stands: a ring faces the way it throws you, a cushion lies level and looks back at you.
  #stand(pad) {
    const go = this.level.track.tangent(pad.s + 20, V()).multiplyScalar(pad.kick); go.y += pad.lift; go.normalize();
    pad.kind === 'donut' ? _a.copy(go) : _a.copy(go).setY(0).normalize();
    const side = V().crossVectors(_a, UP).normalize(), frame = new THREE.Matrix4().makeBasis(side, V().crossVectors(side, _a), _a.clone().negate()).setPosition(pad.position);
    return { frame, go };
  }

  setQuality(q) {
    const light = Boolean(q.light);
    if (this.mesh) this.mesh.castShadow = q.shadow > 1024;
    if (this.light === light) return;
    this.light = light;
    const made = this.made = {};
    let bones = 0;
    for (const lot of this.lots) {
      const { body } = made[lot.kind] ??= (() => { const body = new Body(light); return { body, parts: BUILD[lot.kind](body) }; })();
      lot.bone = bones; bones += body.rest.length; lot.shown = true;
    }
    const geometry = pack(this.lots, made);
    if (!this.mesh) {
      this.bones = Array.from({ length: bones }, () => new THREE.Bone());
      const inverses = this.lots.flatMap((lot) => made[lot.kind].body.rest.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z)));
      this.mesh = new THREE.SkinnedMesh(geometry, candy());
      this.mesh.bind(new THREE.Skeleton(this.bones, inverses), new THREE.Matrix4());
      this.mesh.boundingSphere = new THREE.Sphere();
      this.mesh.frustumCulled = false;
      this.mesh.receiveShadow = true;
      this.mesh.castShadow = q.shadow > 1024;
      this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      this.root.add(this.mesh);
    } else { this.mesh.geometry.dispose(); this.mesh.geometry = geometry; }
    this.fizz?.setQuality(light);
    for (const lot of this.lots) this.#hide(lot);
  }

  #hide(lot) {
    if (!lot.shown) return;
    lot.shown = false;
    for (let i = this.made[lot.kind].body.rest.length - 1; i >= 0; i--) this.bones[lot.bone + i].matrixWorld.makeScale(0, 0, 0);
  }

  // Bone `i` stands on the way at `s`, x and y off it.
  #place(i, way, s, x, y, size, pitch = 0, yaw = 0, roll = 0) {
    this.bones[i].matrixWorld.multiplyMatrices(way.frame(s, _f), _m.compose(_v.set(x, y, 0), _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ')), _s.setScalar(size)));
  }

  // Bone `i` of a body hangs on its bone `on`, turned, and `up` or `ahead` of where it rests.
  #hang(lot, i, on, pitch = 0, yaw = 0, roll = 0, up = 0, ahead = 0) {
    const { rest } = this.made[lot.kind].body, a = rest[i], b = rest[on];
    this.bones[lot.bone + i].matrixWorld.multiplyMatrices(this.bones[lot.bone + on].matrixWorld, _m.compose(_v.set(a[0] - b[0], a[1] - b[1] + up, a[2] - b[2] - ahead), _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ')), _s.setScalar(1)));
  }

  #sleigh(lot, way, s, t, size) {
    // It leans into the bend like something on rails of air.
    way.at(s - 16, _a); way.at(s + 16, _b); way.at(s, _c); _a.add(_b).multiplyScalar(0.5).sub(_c); _b.sub(_c).cross(UP).normalize();
    this.#place(lot.bone, way, s, 0, 0, size, 0.05 + 0.03 * Math.sin(t * 2.1), 0, clamp(-_a.dot(_b) * 0.35, -0.35, 0.35) + 0.05 * Math.sin(t * 1.6));
    this.#hang(lot, 1, 0, 0, 0.2 * Math.sin(t * 2.3), 0.26 * Math.sin(t * 6.5), 0.12 * Math.abs(Math.sin(t * 6.5)));
    for (let e = 0; e < 2; e++) {
      const first = 2 + e * 5, beat = t * 11 + e * 1.9;
      this.#hang(lot, first, 0, 0.10 * Math.sin(beat + 0.6), 0, 0, 0.8 + 0.35 * Math.sin(beat));
      for (let l = 0; l < 4; l++) this.#hang(lot, first + 1 + l, first, (l < 2 ? 0.25 : -0.25) + 0.72 * Math.sin(beat + (l < 2 ? 0 : 2.4) + (l % 2) * 0.5));
    }
  }

  #dragon(lot, way, s, t, size, side) {
    const swim = t * 4.2, sway = (z) => 1.7 * smoothstep(Math.abs(z), 2, 20) * Math.sin(swim - z * 0.21), rise = (z) => 1.5 * smoothstep(Math.abs(z), 2, 20) * Math.sin(swim - z * 0.21 + 1.3) + (z < -4 ? (z + 4) ** 2 * 0.034 : 0);
    this.#place(lot.bone, way, s, 0, 0, size);
    // Now and then it looks round at whoever is with it.
    const look = smoothstep(Math.sin(t * 0.9), -0.2, 0.7) * side;
    SPINE.forEach((z, i) => { const near = Math.max(0, 1 - i / 4); this.#place(lot.bone + 1 + i, way, s - z * size, sway(z) * size, (HEIGHT + rise(z)) * size, size, -Math.atan(rise(z + 0.5) - rise(z - 0.5)), Math.atan(sway(z + 0.5) - sway(z - 0.5)) + look * near * 0.35); });
    const flap = Math.sin(t * 5.4), lag = Math.sin(t * 5.4 - 1.0);
    // The head keeps level whatever the neck does, and bows a little to look at you.
    this.#place(lot.bone + 15, way, s + 14 * size, sway(-14) * size, (HEIGHT + rise(-14)) * size, size, 0.06 + 0.05 * Math.sin(t * 2.7) - 0.55 * Math.abs(look), look * 1.95, look * 0.12);
    for (const [e, first] of [[-1, 16], [1, 18]]) { this.#hang(lot, first, 5, 0, 0, e * (0.22 + 0.46 * flap)); this.#hang(lot, first + 1, first, 0, 0, e * (0.02 + 0.52 * lag)); }
  }

  #express(lot, way, s, t, size) {
    const { parts: { cars, wheels, rod, puffs, beds }, body: { rest } } = this.made.express, spin = t * 15;
    this.#place(lot.bone, way, s, 0, 0, size);
    cars.forEach((c, i) => this.#place(lot.bone + c, way, s - rest[c][2] * size, 0, (RAIL + 0.07 * Math.abs(Math.sin(t * 9 + i * 1.3))) * size, size, 0, 0, 0.018 * Math.sin(t * 7 + i * 2)));
    for (const [i, on] of wheels) this.#hang(lot, i, on, -spin);
    this.#hang(lot, rod, cars[3], 0, 0, 0, 0.55 * Math.sin(spin), 0.55 * Math.cos(spin));
    // Cream puffs out of the chimney and drifts back over the wagons.
    puffs.forEach((p, i) => { const age = fract(t * 1.3 + i / PUFFS); this.#place(lot.bone + p, way, s + (31.6 - age * 23) * size, Math.sin(i * 2.4) * 1.5 * age * size, (10.9 + 7.5 * Math.sqrt(age)) * size, size * (0.55 + 1.7 * age) * (1 - smoothstep(age, 0.72, 1)), 0, i); });
    const first = Math.floor((s - 22) / BED);
    beds.forEach((p, i) => { const at = (first + i + 0.5) * BED, ahead = at - s, come = 1 - smoothstep(ahead, 66, 102), go = smoothstep(ahead, -11, -1), k = size * come * go; this.#place(lot.bone + p, way, at, 0, RAIL * size - (1 - go) * 7 + (1 - come) * 8, Math.max(k, 0.0001), 0, 0, (1 - come) * (i % 2 ? 1.4 : -1.4)); });
  }

  update(dt, time, run, camera) {
    const { level: { rides, pads }, lights, mesh, light } = this, eye = camera.position, reach = light ? 620 : 1300;
    if (!mesh) return;
    // The menu flies a plain run without rides, and after the finish the traffic goes on.
    const t = this.clock = !run.rides ? time : run.state === 'finished' ? this.clock + dt : run.time;
    let first = Infinity, last = 0, best = Infinity;
    lights.begin();
    for (const lot of this.lots) {
      let on = false;
      if (lot.plan) {
        const { from, to, speed, every, phase = 0, r } = rides[lot.i], way = this.ways[lot.i], span = every * speed, now = mod(t + phase, every) * speed;
        // The second one is the last to leave, and once it is gone the next to come.
        const s = from + (lot.j ? (now + span < to - from + way.tail ? now + span : now - span) : now), size = pop(clamp((s - from + way.lead) / Math.min(POP, way.lead), 0, 1)) * clamp((to + way.tail - s) / POP, 0, 1);
        way.at(s, _p);
        const far = _p.distanceTo(eye);
        on = size > 0.01 && far < reach;
        if (on) {
          if (far < best) { best = far; mesh.boundingSphere.center.copy(_p); }
          lot.kind === 'sleigh' ? this.#sleigh(lot, way, s, t, size) : lot.kind === 'dragon' ? this.#dragon(lot, way, s, t, size, Math.sign(r)) : this.#express(lot, way, s, t, size);
          this.#shine(lot, way, s, t, size, s > from - 60 && s < to + 30 ? 1 : 0.6, far < 420);
        }
      } else {
        const { pad, stand: { frame, go } } = lot, far = pad.position.distanceTo(eye), since = run.padAt ? run.time - run.padAt[lot.i] : 9, hit = since >= 0 && since < 1.4 ? Math.exp(-3.4 * since) * Math.cos(since * 13) : 0, m = this.bones[lot.bone].matrixWorld;
        on = far < reach * 0.75;
        if (on) {
          if (pad.kind === 'donut') { const k = (pad.radius / 6.5) * (1 + 0.012 * Math.sin(t * 3 + lot.i) + 0.16 * hit); m.copy(frame).multiply(_m.makeRotationZ(t * 0.35 + lot.i)).scale(_s.setScalar(k)); }
          else { const k = hit * 0.5 + 0.022 * Math.sin(t * 2.4 + lot.i); m.copy(frame).multiply(_m.makeTranslation(0, -3.6, 0)).scale(_s.set(1 + k * 0.55, 1 - k, 1 + k * 0.55)); }
          if (far < (light ? 380 : 560)) this.#call(pad, go, t + lot.i * 0.37, Math.max(0, hit), 1 - smoothstep(far, light ? 280 : 440, light ? 380 : 560), far);
        }
      }
      if (on) { lot.shown = true; first = Math.min(first, lot.start); last = Math.max(last, lot.start + lot.count); } else this.#hide(lot);
    }
    lights.end();
    mesh.visible = last > 0;
    if (last > 0) mesh.geometry.setDrawRange(first, last - first);
    if (!this.fizz) return;
    let blowing = false;
    this.springs.forEach(({ pad }, i) => { const near = pad.position.distanceTo(eye) < reach * 0.8; if (this.fizz.set(i, pads[this.springs[i].i], t) && near) blowing = true; else if (!near) this.fizz.uniforms.uBlow.value[i].z = 0; });
    this.fizz.mesh.visible = blowing;
  }

  // A ride is hookable, and you are to see it coming: a halo round its ring, arrowheads along the way it goes, sugar
  // glittering behind it.
  #shine({ kind, i, j }, way, s, t, size, power, near) {
    const { lights } = this, train = kind === 'express', key = i * 7 + j * 3;
    lights.put(HALO, way.at(s, _p), 6.4 * size, GOLD, power);
    for (let a = 0; a < 6; a++) { const ahead = s + (train ? 42 : 24) + a * 9; way.at(ahead + 3, _v).sub(way.at(ahead, _p)).normalize(); if (train) _p.y += RAIL + 0.7; lights.put(FLAT, _p, train ? 1.9 : 2.4, GOLD, power * size * (1 - a / 6.5) * (0.35 + 0.65 * smoothstep(Math.sin(t * 9 - a * 0.95), 0.1, 0.9)), _v); }
    for (let a = !near ? 0 : this.light ? 6 : 14; a > 0; a--) { const age = fract(t * 1.1 + a * 0.618 + key * 0.13), n = key + a * 1.7; way.at(s - 7 - age * 52, _p); _p.x += Math.sin(n * 3.1) * (1.5 + 3.5 * age); _p.y += 3.5 + Math.sin(n * 5.3) * 3 - age * 5; _p.z += Math.cos(n * 4.7) * 2; lights.put(GLINT, _p, 0.5 + 0.8 * fract(n * 0.37), a % 2 ? GOLD : [1.0, 0.9, 0.86], size * (1 - age) * (0.45 + 0.55 * Math.sin(t * 13 + n * 4))); }
  }

  // Arrowheads run through a ring, or rise from a cushion, the way it throws you.
  #call(pad, go, t, hit, power, far) {
    const { lights } = this, ring = pad.kind === 'donut', n = ring ? 4 : 3;
    lights.put(GLOW, pad.position, pad.radius * (ring ? 2.1 : 1.7), ring ? [0.42, 0.62, 0.52] : [0.62, 0.42, 0.46], power * (0.55 + hit));
    for (let a = 0; a < n; a++) {
      const k = fract(t * 0.95 + a / n);
      _p.copy(pad.position);
      if (ring) lights.put(ACROSS, _p.addScaledVector(go, -7 + 17 * k), pad.radius * (0.66 - 0.14 * k), FRESH, power * Math.sin(Math.PI * k) ** 0.7 * (1 + hit), go);
      else { _p.y += 4.2; lights.put(RISE, _p.addScaledVector(go, 10.5 * k), Math.max(3.7, far * 0.027) - 0.7 * k, FRESH, power * Math.sin(Math.PI * k) ** 0.7 * (1 + hit), go); }
    }
  }

  dispose() {
    this.mesh?.geometry.dispose(); this.mesh?.skeleton.dispose(); this.mesh?.customDepthMaterial.dispose();
    this.lights.dispose(); this.fizz?.dispose();
  }
}
