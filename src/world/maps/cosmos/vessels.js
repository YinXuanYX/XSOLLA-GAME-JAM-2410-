import { rng } from '../../../core/noise.js';
import { AMBER, BONE, COAL, CYAN, LIME, MAGENTA, OCHRE, RED, SLATE, STEEL, TEAL, VIOLET, WARM, glow, hazard, hot, metal, plate, pose, screen, vent, windows } from './kit.js';

// Ships of every size, each in its own space with its nose toward -z and its middle at the origin.

// A hull from cross sections: [z, half width, half height, how far the corners are cut, lift].
// They are listed from the nose and skinned from the tail, which is the way round that shows the outside.
const body = (k, cuts, pick, solid = false) => k.skin([...cuts].reverse().map(([z, w, h, c, y = 0]) => [[-(w - c), y - h], [w - c, y - h], [w, y - h + c], [w, y + h - c], [w - c, y + h], [-(w - c), y + h], [-w, y + h - c], [-w, y - h + c]].map(([a, b]) => [a, b, z])), { solid, pick: (e, r) => pick(e, cuts.length - 2 - r) });

// A thin wing between a root and a tip, both given as [front, back] points, `t` thick.
function wing(k, [a, b], [c, d], t) {
  const up = (p, h) => [p[0], p[1] + h, p[2]], flip = (c[0] - a[0]) * (b[2] - a[2]) > 0, quad = (...p) => (flip ? k.face(...p) : k.face(...p.reverse()));
  quad(up(b, t / 2), up(d, t / 6), up(c, t / 6), up(a, t / 2)); quad(up(a, -t / 2), up(c, -t / 6), up(d, -t / 6), up(b, -t / 2));
  quad(up(a, t / 2), up(c, t / 6), up(c, -t / 6), up(a, -t / 2)); quad(up(b, -t / 2), up(d, -t / 6), up(d, t / 6), up(b, t / 2)); quad(up(c, t / 6), up(d, t / 6), up(d, -t / 6), up(c, -t / 6));
}
const jet = (k, x, y, z, r, slot, gain = 2.4) => k.within(pose(x, y, z, 0, Math.PI / 2), () => { metal(k, STEEL, 0.4).turned([[r * 0.8, -2.2], [r, 0], [r * 1.06, 0.7], [r * 0.92, 0.7], [r * 0.72, -0.5]], 12); hot(k, slot, gain).turned([[r * 0.74, -0.5], [0, -0.2]], 12); });

// Alien starfighter, 18 m over the wings: a beak between two crescents.
export function fighter(k, { slot = CYAN, tint = SLATE, skids = false } = {}) {
  body(k, [[-10.5, 0.25, 0.18, 0.05, -0.2], [-7, 0.9, 0.55, 0.2], [-3, 1.5, 1.0, 0.4, 0.1], [2, 1.7, 1.15, 0.45, 0.15], [5.2, 1.2, 0.8, 0.3, 0.1]], (e) => { plate(k, e > 2 ? tint : COAL, 0.2); return true; });
  metal(k, COAL).brick(0, 0.1, 5.3, 2.2, 1.4, 0.2, { skip: 'f' });
  glow(k, slot, 0.9); body(k, [[-5.4, 0.2, 0.12, 0.04, 0.85], [-3.6, 0.66, 0.42, 0.16, 1.05], [-1.0, 0.72, 0.46, 0.18, 1.25], [0.8, 0.2, 0.14, 0.05, 1.2]], () => true);
  for (const e of [-1, 1]) {
    plate(k, tint, 0.5); wing(k, [[e * 1.4, 0.1, -3.2], [e * 1.4, 0.1, 3.6]], [[e * 5.6, -0.7, -0.6], [e * 5.4, -0.7, 4.6]], 0.8); wing(k, [[e * 5.6, -0.7, -0.6], [e * 5.4, -0.7, 4.6]], [[e * 8.6, 0.5, -7.4], [e * 9.0, 0.6, -5.0]], 0.5);
    glow(k, slot, 2.2); k.bar([e * 5.7, -0.62, -0.7], [e * 8.6, 0.56, -7.3], 0.09); metal(k, COAL); k.tube([[e * 3.4, -0.7, 1], [e * 3.4, -0.7, -7.5]], 0.17, 6);
    jet(k, e * 2.5, 0.1, 5.0, 0.95, slot); plate(k, tint, 0.8); wing(k, [[e * 1.0, 0.9, 1.6], [e * 1.0, 0.9, 5.0]], [[e * 2.6, 3.4, 4.6], [e * 2.7, 3.4, 6.2]], 0.34);
    if (skids) { metal(k, STEEL); for (const z of [-3.6, 3.2]) k.bar([e * 1.4, -0.6, z], [e * 2.6, -3.0, z], 0.14); k.bar([e * 2.6, -3.0, -5.2], [e * 2.6, -3.0, 4.8], 0.17); }
  }
  if (skids) k.ghost(() => k.brick(0, -0.6, -1.5, 4, 4.8, 13, { solid: true }).brick(0, 0, 1.5, 15, 1.6, 5.4, { solid: true }));
}

// Crew shuttle, 24 m, blunt and busy.
export function shuttle(k, { slot = AMBER, tint = BONE, skids = false } = {}) {
  body(k, [[-12, 1.2, 0.9, 0.5, -0.4], [-9.6, 2.7, 1.9, 0.9], [-4, 3.2, 2.5, 0.9, 0.2], [7, 3.2, 2.5, 0.9, 0.2], [10, 2.6, 2.0, 0.8, 0.2]], (e, r) => { plate(k, e === 0 || e === 1 || e === 7 ? COAL : r === 2 && (e === 3 || e === 5) ? OCHRE : tint, 0.3); return true; });
  metal(k, COAL).brick(0, 0.2, 10.1, 5, 3.8, 0.3, { skip: 'f' }); glow(k, WARM, 1.9).brick(0, 1.15, -10.2, 3.6, 0.8, 1.2, { skip: 'b' }); windows(k, COAL, 0.4, 1.5, 1.6); for (const e of [-1, 1]) k.brick(e * 3.22, 0.7, 1.4, 0.1, 1.1, 9, { skip: 'fbtu' });
  for (const e of [-1, 1]) { plate(k, SLATE, 0.6); wing(k, [[e * 3, -0.8, 0], [e * 3, -0.8, 8]], [[e * 7.2, -1.8, 4.4], [e * 7.2, -1.8, 9.4]], 0.7); jet(k, e * 4.6, 0.4, 9.6, 1.5, CYAN); metal(k, STEEL).tube([[e * 4.6, 0.4, 2.4], [e * 4.6, 0.4, 7.6]], 1.45, 10); glow(k, e > 0 ? LIME : RED, 3).brick(e * 7.2, -1.7, 6.6, 0.3, 0.35, 1.6); if (skids) { metal(k, STEEL); for (const z of [-5, 6]) k.brick(e * 2.2, -3.1, z, 0.6, 1.8, 2.4); } }
  if (k.detail) { metal(k, STEEL, 0.4).brick(0, 2.9, 3, 2.4, 0.9, 7); vent(k).brick(0, 3.4, 5, 1.8, 0.4, 2.2); metal(k, STEEL).bar([1.2, 2.6, -3], [1.2, 5.2, -2], 0.09); }
  glow(k, slot, 2).brick(0, 2.75, -2.6, 3.4, 0.14, 0.4);
  if (skids) k.ghost(() => k.brick(0, -0.6, 0, 7, 7, 22, { solid: true }));
}

// Long-nosed interceptor with a tow bar, 30 m. It carries the last ride of the course.
export function interceptor(k) {
  body(k, [[-17, 0.3, 0.2, 0.08], [-10, 1.2, 0.8, 0.3], [-2, 2.1, 1.5, 0.6, 0.2], [8, 2.4, 1.6, 0.6, 0.2], [12, 1.6, 1.2, 0.4, 0.2]], (e, r) => { plate(k, e > 2 && e < 6 ? (r === 1 ? AMBERED : BONE) : COAL, 0.4); return true; });
  glow(k, CYAN, 1.2); body(k, [[-8, 0.2, 0.1, 0.04, 1.0], [-5, 0.8, 0.5, 0.2, 1.4], [-1, 0.9, 0.55, 0.2, 1.8], [2, 0.2, 0.15, 0.05, 1.7]], () => true);
  for (const e of [-1, 1]) for (const v of [-1, 1]) { plate(k, STEEL, 0.3); wing(k, [[e * 1.8, v * 0.6, 1], [e * 1.8, v * 0.6, 10]], [[e * 8.5, v * 5.2, 8], [e * 8.5, v * 5.2, 13]], 0.6); jet(k, e * 3.2, v * 1.4, 11.6, 1.25, MAGENTA, 2.8); glow(k, AMBER, 2.4); k.bar([e * 2.4, v * 1.0, 2], [e * 8.5, v * 5.2, 8], 0.1); }
}
const AMBERED = [0.62, 0.34, 0.07];

// A frigate of the escort, 190 m: a spine with a wheel round it.
export function frigate(k) {
  const r = rng(6);
  body(k, [[-95, 3, 2, 1], [-70, 9, 7, 3], [-20, 12, 9, 4], [10, 8, 7, 3], [60, 13, 11, 5], [86, 10, 8, 3]], (e, i) => { if (e === 2 || e === 6) windows(k, STEEL, i * 0.3, 2.4, 2.4); else plate(k, i % 2 ? SLATE : STEEL, e * 0.1 + i * 0.2); return true; });
  k.within(pose(0, 0, -4), () => { plate(k, STEEL, 0.6).hoop(34, 5, 11, { n: 28 }); glow(k, WARM, 1.5).hoop(36.6, 0.3, 1.2, { n: 28 }); metal(k, SLATE); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.truss([Math.cos(a) * 10, Math.sin(a) * 10, 0], [Math.cos(a) * 32, Math.sin(a) * 32, 0], 2.6); } });
  for (const [x, y] of [[-7, -4], [7, -4], [0, 6]]) jet(k, x, y, 87, 4.2, CYAN, 2.6);
  plate(k, BONE, 0.2).brick(0, 15, 30, 12, 9, 34); windows(k, COAL, 0.2, 2, 2).brick(0, 17, 12.8, 10, 3, 0.3, { skip: 'b' }); metal(k, STEEL).bar([0, 19, 30], [0, 44, 34], 0.5);
  if (k.detail) for (let i = 0; i < 34; i++) { metal(k, r() < 0.3 ? OCHRE : COAL, r()).brick(r.range(-7, 7), r.sign() * r.range(8, 10), r.range(-60, 78), r.range(2, 6), r.range(2, 4), r.range(3, 10)); }
  k.lamp(0, 45, 34, 9, RED, 1.6, 1.7); k.lamp(0, 0, 96, 34, CYAN, 1); k.lamp(0, 0, -96, 9, WARM, 1.2);
}

// A cruiser of the line, 430 m: a split blade with a lit canyon down its middle.
export function cruiser(k) {
  const r = rng(12), tones = [STEEL, SLATE, [0.30, 0.25, 0.27]];
  for (const e of [-1, 1]) k.within(pose(e * 21, 0, 0), () => body(k, [[-215, 4, 3, 1.5, 6], [-150, 12, 10, 4, 4], [-30, 17, 18, 6], [90, 19, 22, 7], [180, 15, 18, 6], [204, 11, 13, 4]], (s, i) => { if ((s === 2 || s === 6) && i) windows(k, SLATE, i * 0.2, 3, 3.4); else plate(k, tones[(s + i) % 3], s * 0.13); return true; }));
  for (let z = -120; z < 170; z += 34) { metal(k, COAL, 0.2).brick(0, r.range(-6, 6), z, 12, r.range(7, 16), 12); glow(k, z % 4 ? AMBER : WARM, 1.8).brick(0, 9.5, z, 6, 0.6, 14); k.lamp(0, 12, z, 22, AMBER, 0.6); }
  windows(k, STEEL, 0.5, 3, 4).brick(0, 36, 120, 26, 32, 60); plate(k, BONE, 0.4).brick(0, 56, 112, 54, 9, 18); glow(k, WARM, 1.4).brick(0, 56, 102.8, 48, 1.2, 0.3); metal(k, STEEL); k.truss([0, 60, 120], [0, 92, 120], 3);
  for (const e of [-1, 1]) { for (const y of [-7, 8]) jet(k, e * 21, y, 205, 7, CYAN, 2.8); for (let z = -110; z < 80; z += 56) { plate(k, SLATE, 0.1).turned([[6, 0], [6, 3], [0, 3]], 10); k.within(pose(e * 21, 19, z), () => { plate(k, STEEL, 0.4).brick(0, 3, 0, 8, 6, 9); metal(k, COAL); for (const s of [-2, 2]) k.tube([[s, 4, -3], [s, 5, -17]], 0.7, 6); }); } }
  if (k.detail) for (let i = 0; i < 70; i++) { plate(k, tones[r.int(0, 2)].map((v) => v * r.range(0.8, 1.25)), r()).brick(r.sign() * r.range(12, 34), r.sign() * r.range(15, 21), r.range(-120, 180), r.range(5, 11), 3, r.range(9, 30)); }
  for (const [x, y, z, s, c, b] of [[0, 94, 120, 12, RED, 1.5], [-34, 0, 60, 12, AMBER, 2.3], [34, 0, 60, 12, AMBER, 2.3], [0, 0, 222, 70, CYAN, 0], [0, 6, -216, 12, WARM, 0]]) k.lamp(x, y, z, s, c, 1.2, b);
}

// The hook on whatever carries it: a caged golden light. The origin is where the rope lands.
export function cage(k) {
  metal(k, [0.62, 0.42, 0.12], 0.2);
  const ring = [[1.8, 0, 0], [0, 0, 1.8], [-1.8, 0, 0], [0, 0, -1.8]];
  for (let i = 0; i < 4; i++) k.bar(ring[i], ring[(i + 1) % 4], 0.14).bar(ring[i], [0, 2.0, 0], 0.12).bar(ring[i], [0, -2.0, 0], 0.12);
  glow(k, AMBER, 3.4).turned([[0, -1.0], [0.8, -0.4], [0.8, 0.4], [0, 1.0]], 8);
}

// What tows people: each hangs its hook below itself on an arm.
export const RIDES = {
  convoy(k) {
    k.within(pose(0, 11, 1), () => shuttle(k, {}));
    for (const e of [-1, 1]) k.within(pose(e * 17, 15, 15), () => fighter(k, { slot: AMBER, tint: STEEL }));
    metal(k, STEEL); k.truss([0, 8.4, 0], [0, 2.2, 0], 1.1); hazard(k).brick(0, 8.3, 0, 2.4, 0.7, 2.4);
  },
  interceptor(k) {
    k.within(pose(0, 9, 0), () => interceptor(k));
    metal(k, STEEL); k.truss([0, 7.6, 2], [0, 2.1, 0], 0.9); hazard(k).brick(0, 7.4, 2, 2, 0.7, 2.6);
  },
  freighter(k) {
    // A tug with four pods in tow, and the hook under the first of them.
    k.within(pose(0, 14, 2, 0, 0, 0, 1.25), () => shuttle(k, { tint: OCHRE, slot: LIME }));
    for (let i = 0; i < 4; i++) { const z = 27 + i * 17; metal(k, [TEAL, [0.42, 0.18, 0.12], SLATE, OCHRE][i], 0.2 + i * 0.2).brick(0, 14, z, 9, 8, 14); hazard(k).brick(0, 18.1, z, 9.1, 0.3, 14.1); metal(k, STEEL); k.bar([0, 14, z - 10.4], [0, 14, z - 7], 0.6); glow(k, AMBER, 2); for (const e of [-1, 1]) k.brick(e * 4.6, 10.4, z, 0.2, 0.4, 12); if (k.detail) { screen(k, CYAN, i * 0.2); k.face([4.56, 12, z + 4], [4.56, 12, z - 4], [4.56, 16, z - 4], [4.56, 16, z + 4]); } }
    metal(k, STEEL); k.truss([0, 11, 0], [0, 2.2, 0], 1.2); glow(k, VIOLET, 1.6); k.bar([0.8, 10, 0], [0.8, 2.4, 0], 0.08);
  },
};
