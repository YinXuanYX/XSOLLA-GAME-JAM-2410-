import * as THREE from 'three';
import { Loft, flip, grid, lathe, map, strap, tube } from '../shapes.js';
import { bead, dome, ellipse, face, horn, join, mirrored, moulding, onto, panel, prism, round, rounded, sheet, shifted, stand, strip, studs, trim } from '../kit.js';
import { ACCENT, CLOTH, PART, SIDE } from '../paint.js';
import { HIP, SHOULDER } from '../skeleton.js';
import { FOOT, HELMET, SLEEVE, armSkin, bootSkin, hand, launcher, legSkin, scarfWrap, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep, { lerp, clamp } = THREE.MathUtils;
const [SX, , SZ] = SHOULDER, HX = HIP[0];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// A knight in the hide of a dragon, or the other way round. The hide is the shell, so in a race it takes the racer's colour.
const base = { shell: 0x15703f, suit: 0x2a211b, trim: 0x7a5226, boots: 0xc9b27e, metal: 0xc07f3c, visor: 0xffa21f, core: 0xff7a1c };
const HIDE = { of: 'scales', twist: 0.45 };
const tint = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const P = {
  hide: [PART.shell, base.shell, 0.36, 0.25, 0, HIDE],
  deep: [PART.shell, tint(base.shell, 0.6), 0.36, 0.25, 0, HIDE],
  pale: [PART.shell, tint(base.shell, 1.35), 0.34, 0.25, 0, HIDE],
  plate: [PART.shell, tint(base.shell, 0.85), 0.32, 0.2, 0, { of: 'lacquer', twist: 0.2 }],
  leather: [PART.suit, base.suit, 0.6, 0, 0, 'leather'],
  strap: [PART.suit, 0x4a3323, 0.55, 0, 0, 'leather'],
  dark: [PART.suit, 0x120f0d, 0.5, 0, 0, { of: 'lacquer', twist: 0.6 }],
  web: [PART.trim, base.trim, 0.6, 0, 0, 'membrane'],
  horn: [PART.boots, base.boots, 0.42, 0, 0, 'horn'],
  belly: [PART.boots, 0xb0935c, 0.42, 0, 0, { of: 'lacquer', twist: 0.35 }],
  pad: [PART.boots, 0x8d7448, 0.7, 0, 0, 'leather'],
  bronze: [PART.metal, base.metal, 0.3, 0.95, 0, 'metal'],
  eye: [PART.visor, base.visor, 0.4, 0, 4.2],
};
const dyed = (side, k = 0.8) => [SIDE[side], tint(ACCENT[side], k), 0.36, 0.2, 0, HIDE];
const skinned = (side, k = 1) => [SIDE[side], tint(CLOTH[side], k), 0.6, 0, 0, 'membrane'];

// ---- scales ----

// The pattern called `scales` draws one tile of a roof after the other. A real scale is cut to the outline of such a tile and
// shows exactly one of them, so it gets its ridge, its worn rim and a tone of its own from the shader.
const FORM = 2.4 - 1.35 * HIDE.twist, DOWN = [0.4, 1, 1.3, 1.55, 1.72, 1.72], ACROSS = [-1, -1, 0, 1, 1];
const half = (d) => (d <= 1 ? 1 : Math.max(0, 1 - (d - 1) / 0.72) ** (1 / FORM));
let count = 0;
/** A scale that points down a drawing: `w` wide, `h` from one row to the next. tip: how far its point stands off. */
function scale(place, w, h, { tip = 0.011, thick = 0.005, foot = 0.0015 } = {}) {
  const id = count++ % 89, part = flip(grid(4, 5, (u, v, out) => {
    const i = Math.round(u * 4), j = Math.round(v * 5), d = DOWN[j], under = i % 4 === 0 || j === 5;
    return place(ACROSS[i] * half(d) * w * 0.5, (0.86 - d) * h, foot + tip * (d / 1.72) ** 1.3 + (i === 2 ? w * 0.07 : 0) - (under ? thick : 0), out);
  }));
  for (let k = 0; k < part.uv.length; k += 2) { const d = DOWN[Math.round(part.uv[k + 1] * 5)]; part.uv[k] = id + 0.5 + ACROSS[Math.round(part.uv[k] * 4)] * half(d) * 0.495; part.uv[k + 1] = -Math.max(1.002, d); }
  part.span = [0.03, 0.022];
  return part;
}
/** Rows of scales over a drawing from the height y1 down to y0. reach(y) says from where to where a row goes. */
function coat(b, place, [y0, y1], reach, w, h, paint, skin, options) {
  for (let r = 0, y = y1; y > y0 - 1e-6; y -= h, r++) {
    const [x0, x1] = reach(y), step = (r % 2) / 2;
    for (let k = Math.ceil(x0 / w - step - 1e-6); (k + step) * w <= x1 + 1e-6; k++) b.add(scale(shifted(place, (k + step) * w, y), w * 0.97, h, options), typeof paint === 'function' ? paint(r, k + step) : paint, skin);
  }
}
/** Turns the pattern of a part round, for scales that point to its end and not to its beginning. */
const turned = (part) => { for (let i = 1; i < part.uv.length; i += 2) part.uv[i] = 1 - part.uv[i]; return part; };
/** A spine that is tall and thin, like the blade of a knife. */
const spine = (at, way, bend, long, r, sides = 6) => { const w = V(...way).normalize(), o = V(...at); return horn([o.clone().addScaledVector(w, -r * 0.6), o.clone().addScaledVector(w, long * 0.45), o.clone().addScaledVector(w, long).addScaledVector(V(...bend), long)], r, { sides, steps: 6, flatten: 0.42, tip: 0.0015, up: V(0, 1, 0.02) }); };

/** Skin between two curves: a(t, out) and c(t, out) start together, and its free edge is cut in by `bite`. */
function web(a, c, { nu = 7, nv = 7, bite = 0.2, sag = V(), thick = 0.004 } = {}) {
  const p = V(), q = V(), at = (u, v, out) => { const t = v * (1 - bite * Math.sin(PI * u) ** 0.8), s = Math.sin(PI * u) * t; a(t, p); c(t, q); return out.lerpVectors(p, q, u).addScaledVector(sag, s); };
  return { ...sheet(nu, nv, at, thick), hem: tube(Array.from({ length: 9 }, (_, i) => at(i / 8, 1, V()).toArray()), thick * 0.95, { sides: 5, steps: 14 }) };
}
/** Weights by where a point lies in its own grid, not in the world. What comes after the grid are the two caps of a tube. */
function each(nu, nv, fn) { let i = 0; const cols = nu + 1, all = cols * (nv + 1); return () => { const k = i++; return k < all ? fn((k % cols) / nu, Math.floor(k / cols) / nv) : fn(0, k < all + cols ? 0 : 1); }; }

// ---- wings ----

// They are drawn spread, in metres outward and upward from the shoulder blade of the left side.
const ROOT = [-0.092, 1.33, 0.15], ELBOW = [0.185, 0.05], WRIST = [0.36, 0.245];
const spread = (o, h, lift, out) => out.set(ROOT[0] - o, ROOT[1] + h, ROOT[2] + lift + 0.05 * o + 0.10 * o * o);
const joint = ([o, h], lift = 0) => spread(o, h, lift, V()).toArray();
const BONES = { wing0L: ['chest', ...joint([0, 0])], wing1L: ['wing0L', ...joint(ELBOW)], wing2L: ['wing1L', ...joint(WRIST)] };
// Each finger: where it points, how long it is, and how much it goes with the hand and not with the arm. The inner ones go
// less, and so the fan closes when the wing folds.
const FINGERS = [[-0.02, 0.74, 1], [-0.48, 0.68, 0.84], [-0.98, 0.57, 0.63], [-1.5, 0.47, 0.44]];
const finger = ([a, long]) => (t, out) => { const bent = a + 0.14 - 0.24 * t; return spread(WRIST[0] + Math.cos(bent) * long * t, WRIST[1] + Math.sin(bent) * long * t, 0.02 * Math.sin(PI * t), out); };

function wing(b, side) {
  const E = V(...joint(ELBOW)), W = V(...joint(WRIST)), O = V(...joint([0, 0]));
  const fore = (v) => V().copy(v).sub(E).dot(V().copy(W).sub(E)) / W.distanceToSquared(E), armOf = (v) => { const w = smooth(fore(v), -0.16, 0.16); return ['wing0L', 1 - w, 'wing1L', w]; };
  // The arm: muscle over bone.
  b.add(turned(tube([[-0.005, -0.02], [0.05, 0.002], [0.11, 0.026], ELBOW].map((p) => joint(p)), (t) => { const q = 0.05 - 0.02 * t + 0.01 * Math.sin(PI * t); return [q, q * 0.9]; }, { sides: 10, steps: 10 })), P.hide, armOf);
  b.add(turned(tube([ELBOW, [0.243, 0.112], [0.31, 0.186], WRIST].map((p) => joint(p)), (t) => { const q = 0.032 - 0.009 * t + 0.01 * Math.sin(PI * Math.min(1, t * 1.6)); return [q, q * 0.9]; }, { sides: 10, steps: 10 })), P.hide, armOf);
  FINGERS.forEach((f, i) => {
    const at = finger(f), skin = () => ['wing2L', f[2], 'wing1L', 1 - f[2]], fat = i ? 0.0165 : 0.0195;
    b.add(turned(tube([0, 0.2, 0.42, 0.65, 0.85, 1].map((t) => at(t, V()).toArray()), (t) => { const q = fat * (1 - 0.68 * t) + 0.006 * Math.exp(-(((t - 0.45) / 0.06) ** 2)); return [q, q]; }, { sides: 7, steps: 18 })), P.deep, skin);
    const end = at(1, V()), way = end.clone().sub(at(0.9, V())).normalize();
    b.add(horn([end.clone().addScaledVector(way, -0.016), end.clone().addScaledVector(way, 0.034), end.clone().addScaledVector(way, 0.068).add(V(0, -0.016, 0))], 0.0105, { sides: 6, steps: 6 }), P.horn, skin);
  });
  // The skin between them. The outermost has the colour of the hook.
  FINGERS.slice(1).forEach((f, i) => {
    const near = FINGERS[i], nu = 7, nv = 8, { front, back, hem } = web(finger(near), finger(f), { nu, nv, bite: 0.2, sag: V(0, 0, -0.03) });
    const paint = i ? P.web : skinned(side), at = (u) => { const w = lerp(near[2], f[2], u); return ['wing2L', w, 'wing1L', 1 - w]; };
    for (const part of [front, back]) b.add(part, paint, each(nu, nv, at));
    b.add(hem, paint, each(5, 14, (_, v) => at(v)));
  });
  // From the last finger to the back, along the arm.
  const last = FINGERS[3], tip = finger(last)(1, V()), low = spread(-0.03, -0.34, -0.01, V()), arm = (u, out) => (u < 0.5 ? out.lerpVectors(W, E, u * 2) : out.lerpVectors(E, O, u * 2 - 1)), p = V(), q = V();
  const inner = (u, v, out) => { arm(u, p); q.lerpVectors(tip, low, u); out.lerpVectors(p, q, v * (1 - 0.22 * Math.sin(PI * u))); out.z -= 0.02 * Math.sin(PI * u) * Math.sin(PI * v * 0.8); return out; };
  const weigh = (u, v) => { const c = Math.max(0, 1 - (1 - u) / (0.8 * v + 1e-3)), h = last[2] * Math.max(0, 1 - u / (0.6 * v + 1e-3)), rest = Math.max(0, 1 - c - h), w = smooth(u, 0.4 - 0.25 * v, 0.6 + 0.25 * v); return ['wing0L', rest * w, 'wing1L', rest * (1 - w), 'wing2L', h, 'chest', c]; };
  const cloth = sheet(10, 8, inner, 0.004);
  for (const part of [cloth.front, cloth.back]) b.add(part, P.web, each(10, 8, weigh));
  b.add(tube(Array.from({ length: 11 }, (_, i) => inner(i / 10, 1, V()).toArray()), 0.004, { sides: 5, steps: 14 }), P.web, each(5, 14, (_, v) => weigh(v, 1)));
  // And before the elbow, from the shoulder to the wrist.
  const ahead = (u, v, out) => { arm(1 - u, p); q.lerpVectors(O, W, u); q.y += 0.02 * Math.sin(PI * u); return out.lerpVectors(p, q, v); }, front = sheet(8, 3, ahead, 0.004), bend = (u) => { const w = smooth(u, 0.3, 0.7); return ['wing0L', 1 - w, 'wing1L', w]; };
  for (const part of [front.front, front.back]) b.add(part, P.web, each(8, 3, bend));
  b.add(tube(Array.from({ length: 9 }, (_, i) => ahead(i / 8, 1, V()).toArray()), 0.005, { sides: 5, steps: 12 }), P.web, each(5, 12, (_, v) => bend(v)));
  // The thumb, and a hook on the elbow.
  const wrist = () => ['wing1L', 0.5, 'wing2L', 0.5];
  b.add(horn([W.toArray(), [W.x - 0.016, W.y + 0.055, W.z], [W.x + 0.006, W.y + 0.112, W.z + 0.014]], 0.019, { sides: 8, steps: 9, ridges: 5 }), P.horn, wrist);
  b.add(horn([[E.x - 0.01, E.y, E.z], [E.x - 0.032, E.y - 0.02, E.z + 0.03], [E.x - 0.04, E.y - 0.055, E.z + 0.05]], 0.017, { sides: 7, steps: 7 }), P.horn, () => ['wing0L', 0.5, 'wing1L', 0.5]);
  // Rows of scales along the arm, and bronze where it is bolted to the harness.
  const cuff = (at, way, r, high) => stand(lathe([[r * 0.8, -high], [r, -high], [r * 1.08, -high * 0.6], [r * 1.08, high * 0.6], [r, high], [r * 0.8, high]], 16), at, way);
  b.add(cuff(joint([0.02, -0.01]), [-0.9, 0.32, 0.1], 0.056, 0.012), P.bronze, 'wing0L');
  b.add(cuff(joint([0.215, 0.082]), W.clone().sub(E).toArray(), 0.038, 0.009), P.bronze, 'wing1L');
  b.add(cuff(joint([0.345, 0.229]), W.clone().sub(E).toArray(), 0.0265, 0.008), P.bronze, 'wing1L');
}

// ---- tail ----

// Six joints in a row. The coat tails come in two chains on each side, so the second goes on where the first one ends, and
// all of it hangs on the left and the right by half.
const TAIL = new THREE.CatmullRomCurve3([[0, 1.0, 0.085], [0, 0.9, 0.165], [0, 0.74, 0.215], [0, 0.55, 0.238], [0, 0.36, 0.25], [0, 0.2, 0.275], [0, 0.095, 0.335], [0, 0.058, 0.43]].map((p) => V(...p)), false, 'centripetal');
const LINK = 0.16, NAMES = ['tail00', 'tail01', 'tail02', 'tail10', 'tail11', 'tail12'], LINE = TAIL.getSpacedPoints(80);
const tailRig = Object.fromEntries(NAMES.map((name, i) => { const { y, z } = TAIL.getPointAt(LINK * i); return [`${name}L`, [i ? `${NAMES[i - 1]}L` : 'hips', -0.01, y, z]]; }));
function tailSkin(v) {
  let near = 0;
  LINE.forEach((p, i) => { if (p.distanceToSquared(v) < LINE[near].distanceToSquared(v)) near = i; });
  const t = near / 80, i = clamp(Math.floor(t / LINK - 0.5), 0, 4), w = smooth(t, LINK * (i + 1) - 0.07, LINK * (i + 1) + 0.07);
  return t < 0.02 ? ['hips', 1] : [`${NAMES[i]}L`, (1 - w) / 2, `${NAMES[i]}R`, (1 - w) / 2, `${NAMES[i + 1]}L`, w / 2, `${NAMES[i + 1]}R`, w / 2];
}
const fat = (t) => 0.072 * (1 - t) ** 0.8 + 0.011;

function tail(b) {
  b.add(turned(tube(LINE.filter((_, i) => i % 8 === 0).map((p) => p.toArray()), (t) => [fat(t), fat(t) * 1.04], { sides: 14, steps: 36 })), P.hide, tailSkin);
  const last = () => ['tail12L', 0.5, 'tail12R', 0.5], p = V(), way = V();
  for (let i = 0; i < 12; i++) {
    const t = 0.1 + i * 0.072;
    TAIL.getPointAt(t, p); TAIL.getTangentAt(t, way);
    const n = [0, way.z, -way.y];
    b.add(spine([0, p.y + n[1] * fat(t) * 0.9, p.z + n[2] * fat(t) * 0.9], [0, n[1] + way.y * 0.9, n[2] + way.z * 0.9], [0, way.y * 0.2, way.z * 0.2], 0.062 - 0.03 * t, 0.024 - 0.010 * t), P.horn, tailSkin);
  }
  // The barb, flat like the head of an arrow.
  const end = LINE[80], on = end.clone().sub(LINE[74]).normalize(), up = V(0, 1, 0).addScaledVector(on, -on.y).normalize();
  b.add(face(prism([[0, 0.17], [-0.03, 0.085], [-0.078, -0.03], [-0.024, 0.002], [0, -0.04], [0.024, 0.002], [0.078, -0.03], [0.03, 0.085]], 0.018, { bevel: 0.007 }), end.toArray(), up.toArray(), on.toArray()), P.horn, last);
}

// ---- body ----

const BODY = new Loft([
  [0.92, 0.07, 0.07, 0.08, 0, 0.004, 2.2],
  [0.94, 0.12, 0.092, 0.112, 0, 0.004, 2.2],
  [0.98, 0.16, 0.114, 0.13, 0, 0.003, 2.3],
  [1.05, 0.147, 0.111, 0.113, 0, 0, 2.25],
  [1.12, 0.145, 0.113, 0.11, 0, 0, 2.25],
  [1.21, 0.166, 0.128, 0.124, 0, 0, 2.3],
  [1.3, 0.186, 0.14, 0.137, 0, 0, 2.4],
  [1.375, 0.19, 0.132, 0.138, 0, 0.003, 2.4],
  [1.43, 0.17, 0.106, 0.12, 0, 0.007, 2.3],
  [1.47, 0.132, 0.082, 0.096, 0, 0.012, 2.1],
  [1.51, 0.08, 0.06, 0.07, 0, 0.016, 2],
]);

function body(b) {
  b.add(BODY.mesh(28, 18, { capStart: true }), P.hide, torsoSkin);
  // Plates down the belly, each over the next. Between the upper ones the fire inside shines through.
  const on = round(BODY), wide = (y) => 0.4 + 0.24 * smooth(y, 1.12, 1.32) - 0.12 * smooth(y, 1.36, 1.43) + 0.1 * smooth(y, 1.08, 1.0) - 0.2 * smooth(y, 0.99, 0.94);
  const heat = (v) => Math.exp(-(((v.y - 1.33) / 0.075) ** 2)) * Math.exp(-((v.x / 0.06) ** 2));
  b.add(strip(on, [-0.5, 0.5], [1.16, 1.44], [0.006], 14, 14), [PART.core, (v) => new THREE.Color(base.core).multiplyScalar(0.05 + 0.95 * heat(v)), 0.6, 0, (v) => 3.4 * heat(v)], torsoSkin);
  for (let i = 0; i < 12; i++) {
    const y = 1.428 - i * 0.041, w = wide(y), hot = i < 6 ? 0.007 : 0, place = (x, k, lift, out) => on(x * w, k - 0.014 * (1 - x * x), lift * (1 - Math.abs(x) ** 5) + 0.002, out);
    b.add(moulding(place, [-1, 1], [[y - 0.041 + hot, 0], [y - 0.041 + hot, 0.0135], [y - 0.036 + hot, 0.0175], [y - 0.018, 0.0145], [y, 0.006]], 14), P.belly, torsoSkin);
  }
  // Big scales on the back, with the spine down the middle.
  const back = onto(BODY, PI, 1.2);
  coat(b, back, [1.0 - 1.2, 1.42 - 1.2], (y) => { const w = y > 0.16 ? 0.13 : 0.18 - 0.05 * smooth(y, 0, -0.1); return [-w, w]; }, 0.06, 0.044, (r, k) => (Math.abs(k) < 0.6 ? P.deep : Math.abs(k) < 1.6 ? P.hide : P.pale), torsoSkin, { tip: 0.013 });
  for (let i = 0; i < 8; i++) { const y = 1.4 - i * 0.05, p = back(0, y - 1.2, 0.012, V()); b.add(spine(p.toArray(), [0, -0.8, 0.75], [0, -0.25, 0.1], 0.062 - 0.012 * Math.abs(i - 3) / 4, 0.022), P.horn, torsoSkin); }

  // The harness that holds the wings. Its straps come over the shoulders and round the ribs to a buckle on each side.
  b.both(() => {
    b.add(strap(BODY, [[-0.86, 1.2], [-0.72, 1.3], [-0.8, 1.39], [-1.3, 1.45], [-2.1, 1.43], [-2.55, 1.35]], 0.034, 0.006, 26, 0.013), P.strap, 'chest');
    b.add(strap(BODY, [[-0.86, 1.215], [-1.2, 1.2], [-1.7, 1.22], [-2.2, 1.27], [-2.55, 1.31]], 0.03, 0.006, 20, 0.013), P.strap, 'chest');
    const at = onto(BODY, -0.84, 1.215), ring = rounded([[0.026, -0.026], [0.026, 0.026], [-0.026, 0.026], [-0.026, -0.026]], 0.011);
    b.add(panel(at, ring, { height: 0.023, bevel: 0.004, inner: 1 }), P.strap, 'chest');
    b.add(trim(at, ring, { width: 0.008, height: 0.028 }), P.bronze, 'chest');
    b.add(studs(at, [[0, 0]], 0.009), P.bronze, 'chest');
    // The socket of the wing.
    b.add(stand(lathe([[0.075, -0.05], [0.075, 0.0], [0.066, 0.012], [0.05, 0.014], [0.046, 0.006], [0, 0.006]], 24), [ROOT[0] + 0.004, ROOT[1], ROOT[2] + 0.012], [-0.35, 0.05, 1]), P.bronze, 'chest');
  });
  // The belt.
  b.add(strap(BODY, [[-PI, 1.035], [-PI / 2, 1.03], [0, 1.018], [PI / 2, 1.03], [PI, 1.035]], 0.044, 0.008, 40, 0.012), P.strap, 'hips');
  const buckle = onto(BODY, 0, 1.018), plate = rounded(mirrored([[0, 0.034], [0.034, 0.03], [0.044, 0], [0.026, -0.034], [0, -0.05]]), 0.008);
  b.add(panel(buckle, plate, { height: 0.026, bevel: 0.006, dome: 0.006 }), P.bronze, 'hips');
}

// ---- legs ----

const THIGH = new Loft([
  [0.36, 0.056, 0.053, 0.07, HX, 0.008],
  [0.43, 0.058, 0.056, 0.066, HX, 0.004],
  [0.5, 0.058, 0.062, 0.058, HX, 0],
  [0.56, 0.064, 0.07, 0.062, HX, 0],
  [0.66, 0.077, 0.083, 0.077, HX, 0],
  [0.77, 0.087, 0.092, 0.09, HX, 0.002],
  [0.87, 0.09, 0.095, 0.101, HX, 0.004],
  [0.94, 0.082, 0.088, 0.1, HX, 0.004],
  [1.0, 0.05, 0.056, 0.06, HX, 0.002],
], { relief: (a, k) => Math.exp(-(((k - 0.51) / 0.07) ** 2)) * 0.0035 * Math.sin(k * 115 - Math.cos(a) * 1.8) });
const GREAVE = new Loft([
  [0.07, 0.044, 0.05, 0.056, HX, 0.006, 2.1],
  [0.12, 0.047, 0.05, 0.056, HX, 0.004, 2.1],
  [0.2, 0.057, 0.055, 0.068, HX, 0.007],
  [0.3, 0.07, 0.066, 0.084, HX, 0.009],
  [0.38, 0.072, 0.068, 0.084, HX, 0.008],
  [0.43, 0.066, 0.064, 0.074, HX, 0.006],
]);

function leg(b) {
  b.add(THIGH.mesh(20, 14), P.leather, legSkin);
  b.add(GREAVE.mesh(18, 8), P.leather, bootSkin);
  // Scales hang from the belt down the outside of the thigh.
  const thigh = onto(THIGH, -PI / 2 - 0.2, 0.78), hung = (v) => { const w = smooth(v.y, 1.02, 0.86); return w > 0.98 ? legSkin(v) : ['hips', 1 - w, 'thighL', w]; };
  coat(b, thigh, [0.6 - 0.78, 0.955 - 0.78], (y) => { const w = 0.175 - 0.075 * smooth(y, 0, -0.2); return [-w, w]; }, 0.06, 0.05, (r, k) => (Math.abs(k) > 2 ? P.deep : r % 5 === 4 ? P.pale : P.hide), hung, { tip: 0.016 });
  // The knee.
  const knee = onto(THIGH, 0, 0.525), shape = rounded(mirrored([[0, 0.085], [0.04, 0.05], [0.058, 0.0], [0.034, -0.06], [0, -0.082]]), 0.01);
  b.add(panel(knee, shape, { height: 0.016, bevel: 0.006, dome: 0.014, inner: 3 }), P.plate, legSkin);
  b.add(trim(knee, shape, { width: 0.007, height: 0.021 }), P.bronze, legSkin);
  b.add(horn([[HX, 0.532, -0.075], [HX, 0.54, -0.112], [HX, 0.562, -0.138]], 0.017, { sides: 7, steps: 7 }), P.horn, legSkin);
  // Bands round the calf, and a long plate on the shin.
  for (let i = 0; i < 6; i++) {
    const y = 0.405 - i * 0.05, place = (x, k, lift, out) => GREAVE.point(PI + x * 2.25, k - 0.022 * (1 - x * x), lift * (1 - Math.abs(x) ** 6) + 0.001, out);
    b.add(moulding(place, [-1, 1], [[y - 0.052, 0], [y - 0.052, 0.013], [y - 0.045, 0.0165], [y - 0.02, 0.011], [y, 0.004]], 16), i % 2 ? P.plate : P.plate, bootSkin);
  }
  const shin = onto(GREAVE, 0, 0.27), long = rounded(mirrored([[0, 0.15], [0.034, 0.118], [0.04, 0.04], [0.026, -0.1], [0, -0.135]]), 0.01);
  b.add(panel(shin, long, { height: 0.018, bevel: 0.006, dome: 0.008, inner: 2, step: 0.02 }), P.plate, 'shinL');
  b.add(trim(shin, long, { width: 0.007, height: 0.023, step: 0.02 }), P.bronze, 'shinL');
  for (const [y, long] of [[0.36, 0.05], [0.285, 0.056], [0.21, 0.046]]) { const p = GREAVE.point(PI, y, 0.008, V()); b.add(spine(p.toArray(), [0, 0.35, 1], [0, 0.35, 0], long, 0.02), P.horn, 'shinL'); }
}

function foot(b) {
  b.add(FOOT.mesh(14, 10, { capStart: true, capEnd: true }), P.leather, 'footL');
  for (const [x, turn, long] of [[-0.036, 0.24, 0.94], [0, 0, 1.06], [0.033, -0.2, 0.92]]) {
    const w = (l, y, s = 0) => [HX + x * (1 + l * 2) - Math.sin(turn) * l * long + s, y, -0.115 - Math.cos(turn) * l * long];
    b.add(turned(tube([w(-0.03, 0.05), w(0.02, 0.052), w(0.055, 0.044), w(0.082, 0.03)], (t) => { const q = 0.0235 - 0.004 * t; return [q, q]; }, { sides: 9, steps: 6 })), P.hide, 'footL');
    b.add(horn([w(0.064, 0.036), w(0.108, 0.042), w(0.142, 0.026), w(0.16, 0.004)], 0.0185, { sides: 8, steps: 9, ridges: 0 }), P.horn, 'footL');
  }
  // Pads under the paw, which is what somebody flying behind sees of it.
  const under = (x, y, lift, out) => out.set(HX + x, 0.004 - lift, -y);
  for (const pts of [ellipse(0.04, 0.034, 16).map(([x, y]) => [x * (1 + y * 6), y + 0.075]), ellipse(0.028, 0.034, 14).map(([x, y]) => [x, y - 0.05]), ...[[-0.042, 0.135], [0, 0.15], [0.037, 0.135]].map(([cx, cy]) => ellipse(0.0165, 0.021, 12).map(([x, y]) => [x + cx, y + cy]))]) b.add(panel(under, pts, { height: 0.008, bevel: 0.004, sink: 0.022, dome: 0.004, inner: 2 }), P.pad, 'footL');
  b.add(horn([[HX, 0.075, 0.075], [HX, 0.082, 0.118], [HX, 0.108, 0.152]], 0.018, { sides: 7, steps: 8 }), P.horn, 'footL');
}

// ---- arms ----

const PAULDRON = new Loft([
  [1.29, 0.092, 0.094, 0.098, SX - 0.02, SZ],
  [1.36, 0.094, 0.098, 0.102, SX - 0.014, SZ],
  [1.42, 0.086, 0.092, 0.097, SX - 0.004, SZ],
  [1.47, 0.065, 0.072, 0.076, SX + 0.01, SZ],
  [1.505, 0.032, 0.038, 0.04, SX + 0.022, SZ],
  [1.515, 0.004, 0.004, 0.004, SX + 0.026, SZ],
]);
const BRACER = new Loft([
  [0.905, 0.034, 0.034, 0.035, SX, SZ],
  [0.95, 0.042, 0.043, 0.044, SX, SZ],
  [1.04, 0.051, 0.052, 0.054, SX, SZ],
  [1.1, 0.058, 0.058, 0.062, SX, SZ],
  [1.135, 0.066, 0.066, 0.072, SX, SZ],
]);

function arm(b, side) {
  b.group = side === 'L' ? 1 : 2;
  b.add(SLEEVE.mesh(16, 14), P.leather, armSkin);
  b.add(SLEEVE.mesh(10, 8, { k0: 1.18, k1: 1.44, a0: -PI, a1: 0, offset: 0.004 }), P.hide, armSkin);
  // The shoulder: rows of scales that hang over the arm, with three spikes on top.
  const pad = onto(PAULDRON, -PI / 2, 1.4);
  b.add(PAULDRON.mesh(18, 6, { offset: -0.004 }), P.leather, 'padL');
  coat(b, pad, [1.325 - 1.4, 1.49 - 1.4], (y) => [-0.19, 0.19], 0.066, 0.046, (r) => (r === 3 ? dyed(side) : r % 2 ? P.deep : P.hide), 'padL', { tip: 0.022 });
  for (const [a, y, long, r] of [[-1.0, 1.462, 0.075, 0.02], [-1.75, 1.468, 0.105, 0.025], [-2.45, 1.455, 0.08, 0.02]]) { const p = PAULDRON.point(a, y, 0.004, V()), n = PAULDRON.normal(a, y, V()); b.add(horn([p.clone().addScaledVector(n, -0.01), p.clone().addScaledVector(n, long * 0.5), p.clone().addScaledVector(n, long).add(V(0, long * 0.25, long * 0.35))], r, { sides: 8, steps: 9, ridges: 5 }), P.horn, 'padL'); }
  // The gauntlet.
  b.add(BRACER.mesh(16, 6), P.leather, 'foreL');
  const guard = onto(BRACER, -PI / 2, 1.02);
  coat(b, guard, [0.945 - 1.02, 1.115 - 1.02], () => [-0.082, 0.082], 0.046, 0.034, dyed(side, 0.78), 'foreL', { tip: 0.012 });
  for (const k of [0.918, 1.128]) b.add(strap(BRACER, [[-PI, k], [-PI / 2, k], [0, k], [PI / 2, k], [PI, k]], 0.014, 0.008, 20), P.bronze, 'foreL');
  b.add(horn([[SX - 0.02, 1.13, SZ + 0.06], [SX - 0.034, 1.16, SZ + 0.105], [SX - 0.038, 1.215, SZ + 0.125]], 0.02, { sides: 8, steps: 9, ridges: 5 }), P.horn, 'foreL');
  launcher(b, side);
  hand(b, { glove: P.leather, back: P.hide });
  // Claws on the fingers.
  [0.074, 0.082, 0.077, 0.062].forEach((len, i) => { const z = SZ - 0.0295 + i * 0.0195; b.add(horn([[SX + 0.017, 0.8 - len * 0.78, z], [SX + 0.028, 0.79 - len, z], [SX + 0.044, 0.768 - len, z]], 0.0105, { sides: 6, steps: 6 }), P.horn, 'gripL'); });
  b.add(horn([[SX + 0.017, 0.808, SZ - 0.06], [SX + 0.029, 0.782, SZ - 0.064], [SX + 0.045, 0.764, SZ - 0.062]], 0.011, { sides: 6, steps: 6 }), P.horn, 'handL');
  b.group = 0;
}

// ---- head ----

// The skull runs from the tip of the snout to the back of the head, angle 0 on top.
const SKULL = new Loft([
  [-0.262, 0.012, 0.012, 0.012, 0, 1.69],
  [-0.254, 0.032, 0.03, 0.02, 0, 1.692],
  [-0.225, 0.047, 0.044, 0.016, 0, 1.694, 2.3],
  [-0.18, 0.05, 0.038, 0.012, 0, 1.696, 2.4],
  [-0.135, 0.068, 0.05, 0.012, 0, 1.696, 2.4],
  [-0.09, 0.1, 0.08, 0.014, 0, 1.694, 2.25],
  [-0.04, 0.119, 0.11, 0.04, 0, 1.69, 2.1],
  [0.02, 0.127, 0.13, 0.075, 0, 1.688, 2.1],
  [0.075, 0.123, 0.128, 0.09, 0, 1.688],
  [0.12, 0.102, 0.11, 0.09, 0, 1.688],
  [0.15, 0.064, 0.074, 0.07, 0, 1.688],
  [0.164, 0.004, 0.004, 0.004, 0, 1.688],
], { axis: 'z', relief: (a, z) => 0.007 * Math.exp(-((a / 0.3) ** 2)) * (1 - smooth(z, -0.09, -0.03)) - 0.012 * Math.exp(-(((Math.abs(a) - 1.02) / 0.3) ** 2) - (((z + 0.1) / 0.03) ** 2)) });
const NAPE = new Loft([
  [1.545, 0.15, 0.13, 0.176, 0, 0.004, 2.1],
  [1.6, 0.134, 0.13, 0.16, 0, 0.003, 2.1],
  [1.67, 0.122, 0.12, 0.146, 0, 0.002, 2.05],
]);

function helmet(b) {
  b.add(HELMET.mesh(24, 8, { k1: 1.72 }), P.dark, 'head');
  b.add(turned(SKULL.mesh(32, 24)), P.hide, 'head');
  const over = (x, y, lift, out) => SKULL.point(-x / 0.1, -y, lift, out);
  // Scutes from the snout to the crown, and spines from there down the neck.
  for (let i = 0; i < 5; i++) b.add(scale(shifted(over, 0, 0.2 - i * 0.036), 0.05 + i * 0.008, 0.036, { tip: 0.012 }), P.deep, 'head');
  for (const [z, long] of [[0.0, 0.05], [0.05, 0.065], [0.097, 0.068], [0.136, 0.055]]) { const p = SKULL.point(0, z, -0.002, V()), n = SKULL.normal(0, z, V()); b.add(spine(p.toArray(), [0, n.y, n.z + 0.9], [0, 0.1, 0.2], long, 0.024), P.horn, 'head'); }
  // Scales over the neck give way to the back when the head tips over in a dive.
  const nape = (v) => { const w = smooth(v.y, 1.665, 1.56) * smooth(v.z, 0, 0.12) * 0.5; return ['head', 1 - w, 'neck', w * 0.6, 'chest', w * 0.4]; };
  b.add(strip(round(NAPE), [1.5, PI * 2 - 1.5], [1.55, 1.67], [-0.004], 18, 3), P.leather, nape);
  b.add(flip(strip(round(NAPE), [1.5, PI * 2 - 1.5], [1.55, 1.67], [-0.008], 18, 2)), P.leather, nape);
  coat(b, onto(NAPE, PI, 1.6), [1.578 - 1.6, 1.66 - 1.6], () => [-0.2, 0.2], 0.056, 0.041, (r, k) => (Math.abs(k) < 0.6 ? P.deep : P.hide), nape, { tip: 0.014 });

  b.both((side) => {
    // Burning eyes in the dark of its mouth.
    const eye = onto(HELMET, -0.36, 1.63), slit = [[0.032, -0.011], [0.006, 0.005], [-0.024, 0.0125], [-0.032, 0.007], [-0.012, -0.006], [0.012, -0.0125]];
    b.add(panel(eye, slit, { height: 0.005, bevel: 0.002, inner: 1, step: 0.006 }), P.eye, 'head');
    // The lip, and teeth of the upper jaw.
    const lip = [-0.258, -0.24, -0.2, -0.16, -0.115, -0.07, -0.03].map((z) => SKULL.point(-PI / 2 - 0.12, z, 0.0, V()).toArray());
    b.add(tube(lip, (t) => [0.007, 0.0085], { sides: 6, steps: 18 }), P.bronze, 'head');
    for (let i = 0; i < 8; i++) { const z = -0.243 + i * 0.024, p = SKULL.point(-PI / 2 - 0.12, z, -0.004, V()), long = [0.042, 0.022, 0.02, 0.024, 0.036, 0.022, 0.02, 0.018][i]; b.add(horn([[p.x, p.y + 0.004, p.z], [p.x * 0.99, p.y - long * 0.6, p.z + 0.002], [p.x * 0.97, p.y - long, p.z + 0.008]], long * 0.26 + 0.001, { sides: 5, steps: 4 }), P.horn, 'head'); }
    // Brows that run out into spikes.
    b.add(tube([[-0.022, 1.744, -0.178], [-0.056, 1.75, -0.142], [-0.09, 1.762, -0.09], [-0.122, 1.778, -0.03], [-0.146, 1.802, 0.035], [-0.16, 1.832, 0.085]], (t) => { const q = 0.006 + 0.0125 * Math.sin(PI * Math.min(1, t * 1.05 + 0.08)) ** 0.8; return [q * 0.8, q * 1.15]; }, { sides: 8, steps: 18, caps: false }), P.plate, 'head');
    // Nostrils.
    b.add(horn([[-0.012, 1.734, -0.228], [-0.028, 1.738, -0.232], [-0.036, 1.728, -0.222]], 0.0095, { sides: 6, steps: 6 }), P.plate, 'head');
    // The lower jaw, from its hinge to the chin.
    b.add(turned(tube([[-0.124, 1.65, 0.008], [-0.118, 1.61, -0.035], [-0.092, 1.587, -0.098], [-0.048, 1.576, -0.146], [0.004, 1.572, -0.163]], (t) => [0.011 + 0.004 * t, 0.021 - 0.005 * t], { sides: 8, steps: 16, up: V(0, 1, 0) })), P.plate, 'head');
    for (const [x, y, z, long] of [[-0.028, 1.588, -0.156, 0.03], [-0.058, 1.59, -0.136, 0.018], [-0.08, 1.596, -0.112, 0.016]]) b.add(horn([[x, y - 0.006, z], [x * 1.02, y + long * 0.5, z - 0.002], [x, y + long, z + 0.004]], long * 0.24 + 0.001, { sides: 5, steps: 4 }), P.horn, 'head');
    // Fins behind the cheeks, in the colour of the hook.
    const hinge = V(-0.112, 1.66, 0.035), rays = [[0.95, 0.15], [0.42, 0.165], [-0.1, 0.145], [-0.62, 0.105]].map(([a, long]) => (t, out) => out.set(-Math.cos(a) * 0.72, Math.sin(a) * 0.9, 0.62).normalize().multiplyScalar(long * t).add(hinge).add(_v.set(0, 0, 0.03 * t * t)));
    rays.forEach((ray, i) => { b.add(horn([0, 0.4, 0.75, 1.12].map((t) => ray(t, V())), 0.0085, { sides: 6, steps: 7 }), P.horn, 'head'); if (!i) return; const { front, back, hem } = web(rays[i - 1], ray, { nu: 4, nv: 5, bite: 0.24, thick: 0.004 }); for (const part of [front, back, hem]) b.add(part, skinned(side), 'head'); });
    b.add(stand(dome(0.026, 0.014, 14, 3), [-0.12, 1.655, 0.012], [-1, 0, 0]), P.bronze, 'head');
  });
}
const _v = V();

export default {
  base,
  skins: { drake: { wash: 0.8 }, 'drake-ruby': { shell: [0x8e1220] }, 'drake-ivory': { shell: [0xcfc9b8] } },
  fit: { size: 1.16, shift: [0, 0.01, 0.01] },
  rig: { ...BONES, ...tailRig },
  moves: {
    wings: { fold: [[-0.1, 0.2, 1.55], [0, 0, -2.2], [0, 0, 1.95]], sweep: [[-0.25, 0.1, 0.95], [0, 0, -1.5], [0, 0, 1.55]], open: [[-0.2, 0.05, -0.05], [0, 0, 0], [0, 0, 0]], beat: [0.1, 0.5, 0.1] },
    tails: { gain: 0.1 },
  },

  build(b) {
    body(b);
    scarfWrap(b, { wide: 0.004 });
    b.both((side) => { leg(b); foot(b); arm(b, side); });
    b.apart(3, () => b.both((side) => wing(b, side)));
    b.apart(4, () => tail(b));
    helmet(b);
  },

  // Two long horns that sweep back, and smaller ones beside them.
  crest(b) {
    b.both(() => {
      b.add(horn([[-0.062, 1.785, 0.0], [-0.1, 1.84, 0.045], [-0.15, 1.895, 0.13], [-0.185, 1.945, 0.225], [-0.19, 2.02, 0.31]], 0.036, { ridges: 11, sides: 10, steps: 26 }), P.horn, 'head');
      b.add(horn([[-0.098, 1.745, 0.03], [-0.14, 1.775, 0.09], [-0.17, 1.8, 0.17], [-0.18, 1.85, 0.225]], 0.021, { ridges: 7, sides: 8, steps: 14 }), P.horn, 'head');
    });
  },
};
