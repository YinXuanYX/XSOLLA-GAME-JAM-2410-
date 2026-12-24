import { CatmullRomCurve3, Vector3 } from 'three';
import { noise3, rng, smoothstep } from '../../../../core/noise.js';
import { track } from '../route.js';
import { STRINGS, lineOf } from '../strings.js';
import { BIRCHES, HUT, LAWN, LOG, OAK, WATER, WILLOW, landAt } from './plan.js';

// How the trees grow. Each is a list of limbs, thick ones first, and of places where leaves sit. What people bump into and
// what they see are both made from it, so they always agree. Nothing grows into the way through.
const V = (x, y, z) => new Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;

// The way through the garden and the way of the bird, as a string of points, for asking how far something is from them.
let string = null;
const way = () => { if (!string) { string = []; for (let s = 2900; s < track.length; s += 11) { const p = track.at(s); string.push(p.x, p.y, p.z); } const bird = STRINGS.find((q) => q.bird), line = lineOf(bird), p = V(0, 0, 0); for (let d = 0; d < line.length; d += 11) { line.at(d, p); string.push(p.x, p.y - bird.drop - 8, p.z); } } return string; };
// How deep a point is in the tree house, below 0 outside of it.
const inHut = (p) => { const c = Math.cos(HUT.yaw), s = Math.sin(HUT.yaw), x = p.x - HUT.x, z = p.z - HUT.z, u = x * c - z * s, v = x * s + z * c; return Math.min(HUT.d / 2 + 34 - Math.abs(u), HUT.w / 2 + 22 - Math.abs(v), HUT.h + 36 - (p.y - HUT.y), p.y - HUT.y + 6); };
export function clearance(p, most = 200) {
  const w = way(); let best = most * most;
  for (let i = 0; i < w.length; i += 3) { const x = w[i] - p.x, z = w[i + 2] - p.z; if (x * x + z * z >= best) continue; const y = w[i + 1] - p.y, d = x * x + y * y + z * z; if (d < best) best = d; }
  return Math.sqrt(best);
}
const _to = V(0, 0, 0);
// Moves a point out of the way, straight away from the nearest part of it.
function shy(p, keep) {
  const w = way(); let best = keep * keep, at = -1;
  for (let i = 0; i < w.length; i += 3) { const d = (w[i] - p.x) ** 2 + (w[i + 1] - p.y) ** 2 + (w[i + 2] - p.z) ** 2; if (d < best) { best = d; at = i; } }
  if (at < 0) return p;
  _to.set(p.x - w[at], p.y - w[at + 1], p.z - w[at + 2]);
  return p.addScaledVector(_to.normalize(), keep - Math.sqrt(best));
}

const heading = (deg, lift = 0) => { const a = (deg * Math.PI) / 180, l = (lift * Math.PI) / 180; return V(Math.cos(a) * Math.cos(l), Math.sin(l), -Math.sin(a) * Math.cos(l)); };

// One limb from `from` along `dir`. It wanders by `stray`, bends up by `lift` (down below 0) and thins from r0 to r1.
function limb(r, { from, dir, long, r0, r1, level, step, stray = 0.2, lift = 0.1, keep = 0 }) {
  const n = Math.max(3, Math.round(long / step)), points = [from.clone()], radii = [r0], d = dir.clone().normalize(), p = from.clone(), seed = r() * 200;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    d.x += noise3(seed, i * 0.61, 1.7) * stray; d.y += noise3(seed, i * 0.61, 7.3) * stray * 0.8 + lift * (0.4 + t) * (step / 40); d.z += noise3(seed, i * 0.61, 13.1) * stray;
    d.normalize(); p.addScaledVector(d, long / n);
    if (keep) shy(p, keep);
    points.push(p.clone()); radii.push(r0 + (r1 - r0) * t ** 0.8);
  }
  return { points, radii, level };
}
const along = (l, t, out) => { const f = Math.min(l.points.length - 1.001, t * (l.points.length - 1)), i = Math.floor(f); out.lerpVectors(l.points[i], l.points[i + 1], f - i); return l.radii[i] + (l.radii[i + 1] - l.radii[i]) * (f - i); };

// Branches off a limb, turning round it, each a share as long as what is left of it. Gives back those that found room.
function sprout(r, parent, { count, from = 0.25, spread = 52, share = 0.55, thin = 0.5, level, step, stray, lift, keep, least = 1 }) {
  const out = [], p = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), side = V(0, 0, 0);
  let whole = 0; for (let i = 1; i < parent.points.length; i++) whole += parent.points[i].distanceTo(parent.points[i - 1]);
  for (let i = 0; i < count; i++) {
    const t = from + (1 - from) * ((i + 0.3 + 0.5 * r()) / count), thick = along(parent, t, p); along(parent, Math.max(0, t - 0.08), a); along(parent, Math.min(1, t + 0.08), b);
    const go = b.clone().sub(a).normalize(), turn = i * 2.4 + r() * 0.9; side.crossVectors(go, Math.abs(go.y) > 0.9 ? V(1, 0, 0) : UP).normalize(); const up = side.clone().cross(go);
    const tilt = ((spread + r.range(-12, 12)) * Math.PI) / 180, dir = go.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(side, Math.cos(turn) * Math.sin(tilt)).addScaledVector(up, Math.sin(turn) * Math.sin(tilt) * 0.8 + 0.12);
    const l = limb(r, { from: p, dir, long: whole * share * (1.05 - 0.55 * t) * r.range(0.8, 1.15), r0: Math.max(least, thick * thin), r1: least * 0.5, level, step, stray, lift });
    if (l.points.some((q) => clearance(q, keep) < keep || inHut(q) > 0)) { r(); continue; }
    out.push(l);
  }
  return out;
}

// Where sprays of leaves sit along a twig: place, which way they face, size, and how far inside the crown they are.
function dress(r, twigs, leaves, { each, size, heart, wide, high, keep }) {
  const p = V(0, 0, 0);
  for (const twig of twigs) for (let i = 0; i < each; i++) {
    const t = 0.15 + 0.85 * r(); along(twig, t, p);
    const s = r.range(...size); p.x += r.range(-0.42, 0.42) * s; p.y += r.range(-0.30, 0.36) * s; p.z += r.range(-0.42, 0.42) * s;
    if (clearance(p, keep + s * 0.62) < keep + s * 0.60 || inHut(p) > -s * 0.45) continue;
    const out = V((p.x - heart.x) / wide, (p.y - heart.y) / high, (p.z - heart.z) / wide), deep = out.length();
    leaves.push({ x: p.x, y: p.y, z: p.z, out: out.normalize().add(V(r.range(-0.7, 0.7), r.range(-0.2, 0.9), r.range(-0.7, 0.7))).normalize(), size: s, turn: r() * TAU, tone: r(), open: smoothstep(0.35, 1.0, deep) });
  }
}

function oak() {
  const r = rng(411), base = landAt(OAK.x, OAK.z) - 12, limbs = [], twigs = [], leaves = [], at = (x, y, z) => V(OAK.x + x, y, OAK.z + z);
  // The bole swells at the foot and leans a little, then goes on as the leader.
  const spine = [[0, base], [2, base + 46], [5, base + 110], [6, base + 190], [2, base + 270], [-6, base + 350], [-10, 440], [-6, 540], [4, 650], [10, 760], [6, 860], [0, 950]];
  const girth = [OAK.girth * 1.9, OAK.girth * 1.22, OAK.girth, OAK.girth * 0.92, OAK.girth * 0.90, OAK.girth * 0.96, OAK.girth * 0.78, OAK.girth * 0.56, OAK.girth * 0.42, OAK.girth * 0.30, OAK.girth * 0.18, 5];
  const trunk = { points: spine.map(([x, y], i) => at(x, y, Math.sin(i * 0.8) * 5)), radii: girth, level: 0 };
  // The great limb carries the tree house, so it goes where that is.
  const great = { points: [[-34, 318, -20], [-120, 334, -78], [-216, 336, -134], [HUT.x - OAK.x, HUT.y - 40, HUT.z - OAK.z], [-398, 344, -170], [-470, 352, -150], [-545, 372, -120]].map((p) => at(...p)), radii: [36, 33, 28, 23, 17, 11, 5], level: 1, walked: true };
  limbs.push(trunk, great);
  for (const [deg, y, long, thick, tilt] of [[203, 304, 470, 33, 12], [252, 338, 450, 30, 16], [304, 372, 470, 32, 16], [350, 424, 440, 28, 20], [38, 462, 430, 27, 22], [92, 500, 380, 25, 30], [140, 520, 400, 24, 26], [222, 560, 380, 21, 28], [280, 600, 360, 19, 32], [345, 640, 330, 17, 34], [60, 690, 310, 15, 36], [170, 720, 300, 14, 38], [260, 780, 260, 11, 44], [20, 820, 230, 9, 50]]) {
    const from = V(0, 0, 0); along(trunk, spine.findIndex(([, h]) => h > y) / (spine.length - 1) - 0.03, from); from.y = y;
    limbs.push(limb(r, { from, dir: heading(deg, tilt), long, r0: thick, r1: 3.4, level: 1, step: 34, stray: 0.26, lift: 0.07, keep: 62 }));
  }
  for (const l of limbs.slice(1)) {
    const kids = sprout(r, l, { count: 8, from: 0.28, share: 0.50, thin: 0.52, level: 2, step: 24, stray: 0.34, lift: 0.10, keep: 34, least: 2.2 });
    limbs.push(...kids);
    for (const k of [...kids, l]) twigs.push(...sprout(r, k, { count: k === l ? 6 : 6, from: k === l ? 0.55 : 0.22, share: k === l ? 0.24 : 0.52, thin: 0.45, level: 3, step: 16, stray: 0.4, lift: 0.08, keep: 26, least: 0.9 }));
  }
  twigs.push(...sprout(r, trunk, { count: 22, from: 0.62, share: 0.15, thin: 0.16, level: 3, step: 18, stray: 0.4, lift: 0.1, keep: 26, least: 1 }));
  dress(r, twigs, leaves, { each: 12, size: [34, 58], heart: V(OAK.x, 560, OAK.z), wide: 520, high: 460, keep: 17 });
  // Roots, as thick as a sofa where they leave the trunk, half sunk in the ground.
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 360 + r.range(-10, 10), long = r.range(150, 290), points = [], radii = [], bend = r.range(-34, 34);
    for (let j = 0; j <= 9; j++) { const t = j / 9, d = heading(a + bend * t * t), far = OAK.girth * 0.72 + long * t, x = OAK.x + d.x * far, z = OAK.z + d.z * far, thick = (30 - 25 * t ** 0.7) * (1 + 0.12 * Math.sin(j * 2.1 + i)); points.push(V(x, landAt(x, z) + thick * (0.55 - 0.5 * t) + 34 * (1 - t) ** 4, z)); radii.push(thick); }
    // It runs out to a point under the ground. An open end is a hole that people slide into and never come out of.
    const last = points.at(-1), way = last.clone().sub(points.at(-2)).setY(0).normalize(), x = last.x + way.x * 16, z = last.z + way.z * 16; points.push(V(x, landAt(x, z) - 5, z)); radii.push(0.6);
    limbs.push({ points, radii, level: 1, root: true });
  }
  // One limb came down long ago. It lies by the way, hollow, with its bark still on.
  const [ax, az] = LOG.from, [bx, bz] = LOG.to; limbs.push({ points: Array.from({ length: 9 }, (_, i) => { const t = -0.014 + (i / 8) * 1.028; return V(ax + (bx - ax) * t, LOG.y, az + (bz - az) * t); }), radii: [44, 46, 45, 46, 47, 45, 46, 46, 44], level: 1, root: true, hollow: true });
  return { kind: 'oak', limbs: [...limbs, ...twigs], leaves };
}

function willow() {
  const r = rng(96), { x, z } = WILLOW, base = landAt(x, z) - 10, limbs = [], leaves = [], strands = [];
  const trunk = limb(r, { from: V(x, base, z), dir: V(0.16, 1, 0.10), long: 330, r0: WILLOW.girth * 1.35, r1: WILLOW.girth * 0.72, level: 0, step: 40, stray: 0.10, lift: 0.1 }); trunk.radii[0] *= 1.3;
  limbs.push(trunk);
  const top = trunk.points.at(-1), low = trunk.points.at(-3);
  // Low limbs reach far out, high ones stand up in the middle, so that the crown is a dome.
  for (let i = 0; i < 16; i++) {
    const deg = i * 137.5 + r.range(-12, 12), high = i % 3 === 0, l = limb(r, { from: (i % 2 ? top : low).clone(), dir: heading(deg, high ? 80 : 44), long: high ? r.range(330, 430) : r.range(280, 380), r0: high ? 21 : 25, r1: 2.6, level: 1, step: 32, stray: 0.20, lift: high ? -0.075 : -0.16, keep: 40 });
    limbs.push(l);
    const kids = sprout(r, l, { count: 7, from: 0.3, share: 0.42, thin: 0.5, level: 2, step: 22, stray: 0.28, lift: -0.16, keep: 26, least: 1.4 }); limbs.push(...kids);
    // Strands hang from everything, to just over the water or the grass. A few hang right in the way: you part them.
    const p = V(0, 0, 0);
    for (const k of [l, ...kids]) for (let j = 0; j < 17; j++) {
      // Two in five are long and make the curtain. The others are short and lie over the crown like hair, so that it is closed on top.
      const short = j % 5 > 1; along(k, short ? 0.04 + 0.96 * r() : 0.2 + 0.8 * r(), p); const floor = Math.max(WATER, landAt(p.x, p.z)) + r.range(6, 80), long = Math.min(p.y - floor, short ? r.range(80, 190) : r.range(170, 430));
      if (long < 60) continue;
      // Each leaves its twig outwards, a little to one side, and only then hangs down.
      const turn = Math.atan2(p.z - z, p.x - x) + r.range(-0.9, 0.9) * (short ? 1.6 : 1), out_ = r.range(12, 34) * (short ? 1.35 : 1), mid = V(p.x + Math.cos(turn) * out_, Math.max(p.y - long, Math.min(p.y, -10)), p.z + Math.sin(turn) * out_); if (clearance(mid, 17) < 15 && r() < 0.85) continue;
      strands.push({ x: p.x + r.range(-7, 7), y: p.y + 3, z: p.z + r.range(-7, 7), long, wide: short ? r.range(24, 38) : r.range(17, 30), turn, tone: r(), out: out_ });
    }
  }
  return { kind: 'willow', limbs, leaves, strands };
}

function birch(plan, i) {
  const r = rng(700 + i * 13), base = landAt(plan.x, plan.z) - 8, limbs = [], twigs = [], leaves = [];
  const trunk = limb(r, { from: V(plan.x, base, plan.z), dir: heading(r() * 360, 86), long: plan.top, r0: plan.girth * 1.15, r1: 2.2, level: 0, step: 46, stray: 0.07, lift: 0.14 }); trunk.radii[0] *= 1.35; limbs.push(trunk);
  const kids = sprout(r, trunk, { count: 20, from: 0.32, spread: 50, share: 0.30, thin: 0.36, level: 2, step: 24, stray: 0.22, lift: -0.03, keep: 34, least: 1.2 }); limbs.push(...kids);
  for (const k of kids) twigs.push(...sprout(r, k, { count: 5, from: 0.3, share: 0.48, thin: 0.4, level: 3, step: 16, stray: 0.3, lift: -0.18, keep: 24, least: 0.6 }));
  dress(r, [...twigs, ...kids], leaves, { each: 6, size: [26, 42], heart: V(plan.x, base + plan.top * 0.68, plan.z), wide: plan.top * 0.24, high: plan.top * 0.40, keep: 18 });
  return { kind: 'birch', limbs: [...limbs, ...twigs], leaves };
}

let grown = null;
export const trees = () => (grown ??= [oak(), willow(), ...BIRCHES.map(birch)]);

// The surface of limb `own` of a tree as rings of corners from its foot to its tip, for the eye and for the hand alike: what
// people stand on is what they see. Old wood is never round. It swells and folds, most of all where the roots begin. `coarse`
// leaves out every second ring and corner of old wood that nobody gets to, and two rings in three high up a trunk.
export function barked(tree, own, coarse = false) {
  const l = tree.limbs[own], top = Math.max(...l.radii), far = tree.kind === 'far', old = top > 24 && tree.kind !== 'birch' && !far, curve = new CatmullRomCurve3(l.points, false, 'centripetal'); curve.arcLengthDivisions = l.points.length * 12;
  const long = curve.getLength(), rows = Math.max(2, Math.ceil(long / (far ? 90 : old ? (top > 60 ? 9 : 13) : top > 8 ? 16 : 26))), trunk = l.level === 0, near = l.root || l.walked, every = !coarse || !old || near ? 1 : trunk ? 3 : 2;
  const sides = far ? Math.round(5 + top * 0.08) : old ? 2 * Math.round(Math.min(32, 6 + top * 0.3)) : top > 8 ? 18 : top > 3 ? 9 : 5, rings = []; let side = null;
  for (let j = 0; j <= rows; j++) {
    const f = j / rows, g = Math.min(l.radii.length - 1.001, curve.getUtoTmapping(f) * (l.radii.length - 1)), i = Math.floor(g), at = curve.getPointAt(f), t = curve.getTangentAt(f);
    side ??= Math.abs(t.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0); const x = side.clone().addScaledVector(t, -side.dot(t)).normalize(); side = x;
    const low = Math.max(0, 1 - (at.y - LAWN) / 150);
    // The hollow log is round at its ends, so that the wood in it closes up with the bark.
    if (j % every === 0 || j === rows || (trunk && low > 0)) rings.push({ f, at, x, y: t.clone().cross(x), r: l.radii[i] + (l.radii[i + 1] - l.radii[i]) * (g - i), low, folds: !old ? 0 : l.hollow ? Math.min(1, (Math.min(f, 1 - f) * long) / 16) : 1 });
  }
  return { long, old, top, sides: coarse && old && !trunk && !near ? sides / 2 : sides, rings,
    // The corner at angle `a` of a ring.
    corner({ f, at, x, y, r, low, folds }, a, out) {
      const c = Math.cos(a), e = Math.sin(a), away = !folds ? r : r * (1 + folds * (0.055 * noise3(c * 1.7 + own * 9, e * 1.7, f * long * 0.012) + (trunk ? low ** 1.6 * 0.24 * Math.cos(a * 7 + 1.3 * Math.sin(a * 2)) : 0))) + folds * 0.4 * noise3(c * 6 + own, e * 6, f * long * 0.03);
      return out.set(at.x + (x.x * c + y.x * e) * away, at.y + (x.y * c + y.y * e) * away, at.z + (x.z * c + y.z * e) * away);
    } };
}
