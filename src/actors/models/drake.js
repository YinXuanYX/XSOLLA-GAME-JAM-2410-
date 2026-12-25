import * as THREE from 'three';
import { Loft, block, flip, grid, lathe, place, strap, tube } from '../shapes.js';
import { bead, dome, ellipse, face, horn, mirrored, moulding, onto, panel, prism, round, rounded, sheet, shifted, stand, strip, studs, trim } from '../kit.js';
import { CLOTH, PART, SIDE } from '../paint.js';
import { HIP, SHOULDER } from '../skeleton.js';
import { FOOT, HELMET, SLEEVE, armSkin, bootSkin, hand, launcher, legSkin, scarfWrap, torsoSkin } from './parts.js';

const PI = Math.PI;
const smooth = THREE.MathUtils.smoothstep, { lerp, clamp } = THREE.MathUtils;
const [SX, , SZ] = SHOULDER, HX = HIP[0];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _v = V(), _c = new THREE.Color();

// A knight in the hide of a dragon, or the other way round. The hide is the shell, so in a race it takes the racer's colour.
const base = { shell: 0x1a7843, suit: 0x33271f, trim: 0x7a5226, boots: 0xc9b27e, metal: 0xc07f3c, visor: 0xffa21f, core: 0xff7a1c };
const HIDE = { of: 'scales', twist: 0.45 };
const tint = (hex, k) => new THREE.Color(hex).multiplyScalar(k), shaded = (hex, k) => _c.set(hex).multiplyScalar(k);   // the second is for paint that is asked point by point
const P = {
  hide: [PART.shell, base.shell, 0.36, 0.25, 0, HIDE],
  deep: [PART.shell, tint(base.shell, 0.6), 0.36, 0.25, 0, HIDE],
  pale: [PART.shell, tint(base.shell, 1.35), 0.34, 0.25, 0, HIDE],
  plate: [PART.shell, tint(base.shell, 0.8), 0.32, 0.2, 0, { of: 'lacquer', twist: 0.25 }],
  leather: [PART.suit, base.suit, 0.6, 0, 0, 'leather'],
  strap: [PART.suit, 0x4a3323, 0.55, 0, 0, 'leather'],
  dark: [PART.suit, 0x120f0d, 0.5, 0, 0, { of: 'lacquer', twist: 0.6 }],
  belly: [PART.boots, 0xb0935c, 0.42, 0, 0, { of: 'lacquer', twist: 0.35 }],
  pad: [PART.metal, 0x86704a, 0.8, 0, 0, 'leather'],
  bronze: [PART.metal, base.metal, 0.3, 0.95, 0, 'metal'],
  armour: [PART.metal, tint(base.metal, 0.78), 0.34, 0.95, 0, { of: 'metal', twist: 0.3 }],
  eye: [PART.visor, base.visor, 0.4, 0, 4.2],
};
const BONE = { of: 'lacquer', twist: 0.45 };
const dyed = (side, k = 0.95) => [SIDE[side], tint(CLOTH[side], k), 0.36, 0.2, 0, HIDE];

/** A horn, claw, tooth or spine, darker toward its root or its tip. shade: how dark at both ends. Teeth are dyed with the metal, so they stay pale where horn is black. */
function spike(b, points, r, skin, { shade = [0.5, 1.1], tooth = false, fab = BONE, ...options } = {}) {
  const [from, to] = [points[0], points.at(-1)].map((p) => (p.isVector3 ? p : V(...p))), long = from.distanceTo(to), part = horn(points, r, { sides: 6, steps: 6, ...options });
  // The rings of a horn are drawn for small ones. On a big one they would look like the stripes of a zebra.
  if (fab === 'horn') part.span = part.span.map((s) => s / 2.2);
  b.add(part, [tooth ? PART.metal : PART.boots, (v) => shaded(base.boots, lerp(shade[0], shade[1], Math.min(1, v.distanceTo(from) / long) ** 0.8)), 0.42, 0, 0, fab], skin);
}
/** One that is tall and thin like the blade of a knife, for the ridge down the back. It leans over by `bend`. */
const blade = (b, at, way, bend, long, r, skin) => { const w = V(...way).normalize(), o = at.isVector3 ? at : V(...at); spike(b, [o.clone().addScaledVector(w, -r * 0.5), o.clone().addScaledVector(w, long * 0.45), o.clone().addScaledVector(w, long).addScaledVector(V(...bend), long)], r, skin, { steps: 4, flatten: 0.5, tip: 0.0015, power: 0.9, up: V(0, 1, 0.02), shade: [0.32, 1] }); };

// ---- scales ----

// The pattern called `scales` draws one tile of a roof after the other. A real scale is cut to the outline of such a tile and
// shows exactly one of them, so it gets its ridge, its worn rim and a tone of its own from the shader.
const FORM = 2.4 - 1.35 * HIDE.twist, FINE = [0.05, 1, 1.3, 1.55, 1.72, 1.72], ROUGH = [0.05, 1, 1.42, 1.72, 1.72], ACROSS = [-1, -1, 0, 1, 1];
// Its point stays a hair wide. Without any width it would have no normal, and be black in the rough copies for Low.
const half = (d) => (d <= 1 ? 1 : Math.max(0.0005, 1 - (d - 1) / 0.72) ** (1 / FORM));
let count = 0;
/** A scale that points down a drawing: `w` wide, `h` from one row to the next. tip: how far its point stands off. */
function scale(place, w, h, { tip = 0.011, thick = 0.005, fine = true } = {}) {
  const downs = fine ? FINE : ROUGH, n = downs.length - 1, id = count++ % 89, part = flip(grid(4, n, (u, v, out) => {
    const i = Math.round(u * 4), j = Math.round(v * n), d = downs[j], under = i % 4 === 0 || j === n;
    return place(ACROSS[i] * half(d) * w * 0.5, (0.86 - d) * h, 0.0015 + tip * (d / 1.72) ** 1.3 + (i === 2 ? w * 0.07 : 0) - (under ? thick * (j === n ? 1.2 : 1) : 0), out);
  }));
  for (let k = 0; k < part.uv.length; k += 2) { const d = downs[Math.round(part.uv[k + 1] * n)]; part.uv[k] = id + 0.5 + ACROSS[Math.round(part.uv[k] * 4)] * half(d) * 0.495; part.uv[k + 1] = -Math.max(1.002, d); }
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

/** Skin between two curves: a(t, out) and c(t, out) start together, and its free edge is cut in by `bite`. */
function web(a, c, { nu = 7, nv = 7, bite = 0.2, sag = V() } = {}) {
  const p = V(), q = V(), at = (u, v, out) => { const t = v * (1 - bite * Math.sin(PI * u) ** 0.8), s = Math.sin(PI * u) * t; a(t, p); c(t, q); return out.lerpVectors(p, q, u).addScaledVector(sag, s); };
  return { ...sheet(nu, nv, at, 0.004), hem: tube(Array.from({ length: 9 }, (_, i) => at(i / 8, 1, V()).toArray()), 0.0038, { sides: 5, steps: 10 }) };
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

// Dark along the arm, and lighter to its edge, where the light comes through.
const membrane = (side) => { const from = V(...joint(WRIST)), [part, hex, low, high] = side ? [SIDE[side], CLOTH[side], 0.42, 1.1] : [PART.trim, base.trim, 0.5, 1.25]; return [part, (v) => shaded(hex, lerp(low, high, smooth(v.distanceTo(from), 0.07, 0.48))), 0.6, 0, 0, 'membrane']; };

function wing(b, side) {
  const E = V(...joint(ELBOW)), W = V(...joint(WRIST)), O = V(...joint([0, 0]));
  const fore = (v) => V().copy(v).sub(E).dot(V().copy(W).sub(E)) / W.distanceToSquared(E), armOf = (v) => { const w = smooth(fore(v), -0.16, 0.16); return ['wing0L', 1 - w, 'wing1L', w]; };
  // The arm: muscle over bone.
  b.add(turned(tube([[-0.005, -0.02], [0.05, 0.002], [0.11, 0.026], ELBOW].map((p) => joint(p)), (t) => { const q = 0.05 - 0.02 * t + 0.01 * Math.sin(PI * t); return [q, q * 0.9]; }, { sides: 10, steps: 10 })), P.hide, armOf);
  b.add(turned(tube([ELBOW, [0.243, 0.112], [0.31, 0.186], WRIST].map((p) => joint(p)), (t) => { const q = 0.032 - 0.009 * t + 0.01 * Math.sin(PI * Math.min(1, t * 1.6)); return [q, q * 0.9]; }, { sides: 10, steps: 10 })), P.hide, armOf);
  FINGERS.forEach((f, i) => {
    const at = finger(f), skin = () => ['wing2L', f[2], 'wing1L', 1 - f[2]], fat = i ? 0.0165 : 0.0195;
    b.add(turned(tube([0, 0.2, 0.42, 0.65, 0.85, 1].map((t) => at(t, V()).toArray()), (t) => { const q = fat * (1 - 0.68 * t) + 0.006 * Math.exp(-(((t - 0.45) / 0.06) ** 2)); return [q, q]; }, { sides: 6, steps: 12 })), P.deep, skin);
    const end = at(1, V()), way = end.clone().sub(at(0.9, V())).normalize();
    spike(b, [end.clone().addScaledVector(way, -0.016), end.clone().addScaledVector(way, 0.034), end.clone().addScaledVector(way, 0.072).add(V(0, -0.018, 0))], 0.0115, skin, { steps: 5 });
  });
  // The skin between them. The outermost has the colour of the hook.
  FINGERS.slice(1).forEach((f, i) => {
    const near = FINGERS[i], nu = 7, nv = 6, { front, back, hem } = web(finger(near), finger(f), { nu, nv, bite: 0.2, sag: V(0, 0, -0.03) });
    const paint = i ? membrane() : membrane(side), at = (u) => { const w = lerp(near[2], f[2], u); return ['wing2L', w, 'wing1L', 1 - w]; };
    for (const part of [front, back]) b.add(part, paint, each(nu, nv, at));
    b.add(hem, paint, each(5, 10, (_, v) => at(v)));
  });
  // From the last finger to the back, along the arm.
  const last = FINGERS[3], tip = finger(last)(1, V()), low = spread(-0.03, -0.34, -0.01, V()), arm = (u, out) => (u < 0.5 ? out.lerpVectors(W, E, u * 2) : out.lerpVectors(E, O, u * 2 - 1)), p = V(), q = V();
  const own = finger(last), lean = V();
  // Its first edge is the finger itself, which is bent.
  const inner = (u, v, out) => { const t = v * (1 - 0.22 * Math.sin(PI * u)); arm(u, p); q.lerpVectors(tip, low, u); own(t, lean).addScaledVector(W, t - 1).addScaledVector(tip, -t); out.lerpVectors(p, q, t).addScaledVector(lean, (1 - u) ** 2); out.z -= 0.02 * Math.sin(PI * u) * Math.sin(PI * v * 0.8); return out; };
  const weigh = (u, v) => { const c = Math.max(0, 1 - (1 - u) / (0.8 * v + 1e-3)), h = last[2] * Math.max(0, 1 - u / (0.6 * v + 1e-3)), rest = Math.max(0, 1 - c - h), w = smooth(u, 0.4 - 0.25 * v, 0.6 + 0.25 * v); return ['wing0L', rest * w, 'wing1L', rest * (1 - w), 'wing2L', h, 'chest', c]; };
  const cloth = sheet(9, 7, inner, 0.004);
  for (const part of [cloth.front, cloth.back]) b.add(part, membrane(), each(9, 7, weigh));
  b.add(tube(Array.from({ length: 11 }, (_, i) => inner(i / 10, 1, V()).toArray()), 0.004, { sides: 5, steps: 14 }), membrane(), each(5, 14, (_, v) => weigh(v, 1)));
  // Two sinews span it from the elbow and the shoulder.
  for (const [from, to] of [[0.5, 0.46], [0.8, 0.74]]) { const at = (t) => lerp(from, to, t); b.add(tube([0, 0.3, 0.6, 1].map((t) => inner(at(t), t, V()).toArray()), (t) => [0.0095 - 0.005 * t, 0.0095 - 0.005 * t], { sides: 5, steps: 8 }), membrane(), each(5, 8, (_, t) => weigh(at(t), t))); }
  // And before the elbow, from the shoulder to the wrist.
  const ahead = (u, v, out) => { arm(1 - u, p); q.lerpVectors(O, W, u); q.y += 0.02 * Math.sin(PI * u); return out.lerpVectors(p, q, v); }, front = sheet(8, 3, ahead, 0.004), bend = (u) => { const w = smooth(u, 0.3, 0.7); return ['wing0L', 1 - w, 'wing1L', w]; };
  for (const part of [front.front, front.back]) b.add(part, membrane(), each(8, 3, bend));
  b.add(tube(Array.from({ length: 9 }, (_, i) => ahead(i / 8, 1, V()).toArray()), 0.005, { sides: 5, steps: 12 }), membrane(), each(5, 12, (_, v) => bend(v)));
  // The thumb, and a hook on the elbow.
  const wrist = () => ['wing1L', 0.5, 'wing2L', 0.5];
  spike(b, [W.toArray(), [W.x - 0.016, W.y + 0.055, W.z], [W.x + 0.006, W.y + 0.115, W.z + 0.014]], 0.021, wrist, { sides: 7, steps: 7 });
  spike(b, [[E.x - 0.01, E.y, E.z], [E.x - 0.032, E.y - 0.02, E.z + 0.03], [E.x - 0.04, E.y - 0.055, E.z + 0.05]], 0.018, () => ['wing0L', 0.5, 'wing1L', 0.5]);
  // Bronze rings hold it together, as on a hunting bird.
  const cuff = (at, way, r, high) => stand(lathe([[r * 0.8, -high], [r, -high], [r * 1.08, -high * 0.6], [r * 1.08, high * 0.6], [r, high], [r * 0.8, high]], 16), at, way);
  b.add(turned(place(block(0.05, 0.05, 0.05, 1, 14, 8), ROOT)), P.hide, 'wing0L');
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
  b.add(turned(tube(LINE.filter((_, i) => i % 8 === 0).map((p) => p.toArray()), (t) => [fat(t), fat(t) * 1.04], { sides: 12, steps: 34 })), [PART.shell, (v) => shaded(base.shell, 0.62 + 0.62 * smooth(1.0 - v.y, 0.05, 0.9)), 0.36, 0.25, 0, HIDE], tailSkin);
  const last = () => ['tail12L', 0.5, 'tail12R', 0.5], p = V(), way = V();
  for (let i = 0; i < 9; i++) {
    const t = 0.11 + i * 0.096;
    TAIL.getPointAt(t, p); TAIL.getTangentAt(t, way);
    const n = [0, way.z, -way.y];
    blade(b, [0, p.y + n[1] * fat(t) * 0.88, p.z + n[2] * fat(t) * 0.88], [0, n[1] + way.y * 0.6, n[2] + way.z * 0.6], [0, way.y * 0.35, way.z * 0.35], 0.086 - 0.042 * t, 0.038 - 0.017 * t, tailSkin);
  }
  // The barb, flat like the head of an arrow.
  const end = LINE[80], on = end.clone().sub(LINE[74]).normalize(), up = V(0, 1, 0).addScaledVector(on, -on.y).normalize();
  const barb = mirrored([[0, 0.19], [0.02, 0.105], [0.046, 0.035], [0.086, -0.052], [0.04, -0.016], [0.014, 0], [0, -0.03]]), pale = [PART.boots, (v) => shaded(base.boots, lerp(0.32, 0.75, smooth(v.distanceTo(end), 0.0, 0.15))), 0.42, 0, 0, BONE];
  for (const [size, deep] of [[1, 0.012], [0.5, 0.034]]) b.add(face(prism(barb.map(([x, y]) => [x * size, y * size]), deep, { bevel: 0.0065 }), end.toArray(), up.toArray(), on.toArray()), pale, last);
  b.add(stand(lathe([[0.012, -0.012], [0.02, -0.012], [0.023, 0], [0.02, 0.012], [0.012, 0.012]], 12), LINE[77].toArray(), on.toArray()), P.bronze, last);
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
  // Plates down the belly, each over the next. Between the upper ones the fire inside shines through.
  const on = round(BODY), wide = (y) => 0.4 + 0.24 * smooth(y, 1.12, 1.32) - 0.12 * smooth(y, 1.36, 1.43) + 0.1 * smooth(y, 1.08, 1.0) - 0.2 * smooth(y, 0.99, 0.94);
  const heat = (v) => Math.exp(-(((v.y - 1.33) / 0.075) ** 2)) * Math.exp(-((v.x / 0.06) ** 2));
  for (let i = 0; i < 11; i++) {
    const y = 1.428 - i * 0.041, w = wide(y), hot = i < 6 ? 0.007 : 0, place = (x, k, lift, out) => on(x * w, k - 0.014 * (1 - x * x), lift * (1 - 0.9 * Math.abs(x) ** 6) + 0.0012, out);
    b.add(flip(moulding(place, [-1, 1], [[y, 0.006], [y - 0.018, 0.0145], [y - 0.036 + hot, 0.0175], [y - 0.041 + hot, 0.0135], [y - 0.041 + hot, 0]], 12)), P.belly, torsoSkin);
  }
  b.add(strip(on, [-0.27, 0.27], [1.235, 1.415], [0.006], 8, 10), [PART.core, (v) => shaded(base.core, 0.05 + 0.95 * heat(v)), 0.6, 0, (v) => 3.4 * heat(v)], torsoSkin);
  b.add(BODY.mesh(26, 14, { capStart: true }), P.hide, torsoSkin);
  // Big scales on the back, with the spine down the middle.
  const back = onto(BODY, PI, 1.2);
  coat(b, back, [1.0 - 1.2, 1.42 - 1.2], (y) => { const w = y > 0.16 ? 0.13 : 0.18 - 0.05 * smooth(y, 0, -0.1); return [-w, w]; }, 0.068, 0.052, (r, k) => (Math.abs(k) < 0.6 ? P.deep : Math.abs(k) < 1.6 ? P.hide : P.pale), torsoSkin, { tip: 0.013, fine: false });
  for (let i = 0; i < 5; i++) blade(b, back(0, 1.395 - i * 0.079 - 1.2, 0.004, V()), [0, -0.4, 1], [0, -0.45, 0], [0.066, 0.082, 0.088, 0.08, 0.064][i], 0.038, torsoSkin);

  // The harness that holds the wings. Its straps come over the shoulders and round the ribs to a buckle on each side.
  b.both(() => {
    b.add(strap(BODY, [[-0.86, 1.2], [-0.72, 1.3], [-0.8, 1.39], [-1.3, 1.45], [-2.1, 1.43], [-2.55, 1.35]], 0.034, 0.006, 26, 0.013), P.strap, 'chest');
    b.add(strap(BODY, [[-0.86, 1.215], [-1.2, 1.2], [-1.7, 1.22], [-2.2, 1.27], [-2.55, 1.31]], 0.03, 0.006, 20, 0.013), P.strap, 'chest');
    const at = onto(BODY, -0.84, 1.215), ring = rounded([[0.026, -0.026], [0.026, 0.026], [-0.026, 0.026], [-0.026, -0.026]], 0.011);
    b.add(panel(at, ring, { height: 0.023, bevel: 0.004, inner: 1 }), P.strap, 'chest');
    b.add(trim(at, ring, { width: 0.008, height: 0.028 }), P.bronze, 'chest');
    b.add(studs(at, [[0, 0]], 0.009), P.bronze, 'chest');
    // The socket of the wing: a plate on the shoulder blade, and a ring that the fire inside shines out of.
    const blades = onto(BODY, -2.55, 1.325), guard = rounded([[0.05, -0.062], [0.066, 0.02], [0.03, 0.078], [-0.034, 0.074], [-0.062, 0.03], [-0.034, -0.08], [0.01, -0.098]], 0.014), way = V(-0.4, 0.02, 1).normalize(), seat = V(...ROOT).addScaledVector(way, -0.006);
    b.add(panel(blades, guard, { height: 0.02, bevel: 0.005, inner: 2, step: 0.02 }), P.leather, 'chest');
    b.add(trim(blades, guard, { width: 0.008, height: 0.025, step: 0.016 }), P.bronze, 'chest');
    b.add(stand(lathe([[0.074, -0.03], [0.074, 0.002], [0.071, 0.008], [0.065, 0.008], [0.062, 0.002], [0.062, -0.008]], 22), seat, way), P.bronze, 'chest');
    b.add(stand(lathe([[0.063, -0.006], [0.046, -0.002]], 22), seat, way), [PART.core, base.core, 0.5, 0, 2.2], 'chest');
  });
  // The belt.
  b.add(strap(BODY, [[-PI, 1.035], [-PI / 2, 1.03], [0, 1.018], [PI / 2, 1.03], [PI, 1.035]], 0.044, 0.008, 40, 0.012), P.strap, 'hips');
  const buckle = onto(BODY, 0, 1.018), plate = rounded(mirrored([[0, 0.034], [0.034, 0.03], [0.044, 0], [0.026, -0.034], [0, -0.05]]), 0.008);
  b.add(panel(buckle, plate, { height: 0.026, bevel: 0.006, dome: 0.006 }), P.bronze, 'hips');
  b.add(trim(buckle, plate, { width: 0.007, height: 0.032 }), P.bronze, 'hips');
  for (const x of [-0.014, 0, 0.014]) b.add(bead(buckle, [[x - 0.004, 0.018 - Math.abs(x) * 0.3], [x, 0], [x + 0.005, -0.024 + Math.abs(x) * 0.5]], (t) => [0.0035 * Math.sin(PI * (0.1 + 0.8 * t)), 0.0035 * Math.sin(PI * (0.1 + 0.8 * t))], { lift: 0.031, sides: 5, steps: 6 }), P.dark, 'hips');
  // A tabard of old wing skin in front. It gives way to both thighs.
  const hang = (v) => { const w = smooth(v.y, 1.0, 0.8) * 0.4; return ['hips', 1 - 2 * w, 'thighL', w, 'thighR', w]; };
  const lie = (u, v, out) => { const x = (2 * u - 1) * (0.06 + 0.026 * v), y = 1.0 - v * (0.27 + 0.03 * Math.cos(x * 40) + 0.022 * Math.cos(u * 37) * Math.min(1, 4 * u * (1 - u) + 0.3)); return out.set(-x, y, -0.13 + 1.2 * x * x - 0.02 * Math.sin((1 - y) * 9) - 0.007 * v * Math.sin(x * 78)); };
  const cloth = sheet(10, 7, lie, 0.004), skin = [PART.trim, (v) => shaded(base.trim, 1.2 - 1.3 * (v.y - 0.7)), 0.65, 0, 0, 'membrane'], hem = (points) => tube(points.map(([u, v]) => lie(u, v, V()).toArray()), 0.0045, { sides: 5, steps: 14 });
  for (const part of [cloth.front, cloth.back]) b.add(part, skin, hang);
  for (const u of [0, 1]) b.add(hem([[u, 0], [u, 0.35], [u, 0.7], [u, 1]]), P.strap, hang);
  b.add(hem(Array.from({ length: 11 }, (_, i) => [i / 10, 1])), P.strap, hang);
  // A pouch for letters, on one side only.
  const bag = onto(BODY, -2.05, 0.995), flap = rounded([[0.036, -0.012], [0.036, 0.034], [-0.036, 0.034], [-0.036, -0.012], [0, -0.03]], 0.008);
  b.add(panel(bag, rounded([[0.034, -0.045], [0.036, 0.034], [-0.036, 0.034], [-0.034, -0.045]], 0.012), { height: 0.05, bevel: 0.01, dome: 0.004 }), P.strap, 'hips');
  b.add(panel(bag, flap, { height: 0.057, bevel: 0.003, sink: -0.036, inner: 2 }), P.leather, 'hips');
  b.add(studs(bag, [[0, -0.016]], 0.008, 0.064), P.bronze, 'hips');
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
  b.add(THIGH.mesh(16, 6, { k1: 0.56 }), P.leather, legSkin);
  b.add(THIGH.mesh(11, 8, { a0: -0.7, a1: PI - 0.4, k0: 0.55 }), P.leather, legSkin);
  b.add(GREAVE.mesh(18, 8), P.deep, bootSkin);
  // Hide over the back of it, laced to the leather, and big scales down its outside.
  b.add(THIGH.mesh(14, 12, { a0: -PI - 0.5, a1: -0.62, k0: 0.53, k1: 0.98, offset: 0.005 }), P.hide, legSkin);
  for (const a of [-0.62, -PI - 0.5]) b.add(bead(round(THIGH), [0.985, 0.9, 0.8, 0.7, 0.6, 0.53].map((k) => [a, k]), 0.0065, { lift: 0.004, sides: 5, steps: 12 }), P.strap, legSkin);
  const thigh = onto(THIGH, -PI / 2 - 0.1, 0.78);
  coat(b, thigh, [0.62 - 0.78, 0.92 - 0.78], (y) => { const w = 0.17 - 0.08 * smooth(y, -0.02, -0.17); return [-w, w]; }, 0.066, 0.056, (r, k) => (Math.abs(k) < 1.1 ? P.pale : P.hide), legSkin, { tip: 0.016, fine: false });
  const hung = (v) => { const w = smooth(v.y, 1.0, 0.93) * 0.6; return ['hips', 1 - w, 'thighL', w]; };
  coat(b, onto(BODY, -PI / 2, 1.0), [0.985 - 1.0, 0.985 - 1.0], () => [-0.2, 0.17], 0.072, 0.062, (r, k) => (k % 2 ? P.hide : P.pale), hung, { tip: 0.036, thick: 0.007 });
  // A strap round the thigh.
  b.add(strap(THIGH, [[-PI, 0.665], [-PI / 2, 0.68], [0, 0.69], [PI / 2, 0.68], [PI, 0.665]], 0.024, 0.006, 26, 0.013), P.strap, 'thighL');
  const clasp = onto(THIGH, -0.32, 0.688), square = rounded([[0.02, -0.02], [0.02, 0.02], [-0.02, 0.02], [-0.02, -0.02]], 0.007);
  b.add(trim(clasp, square, { width: 0.007, height: 0.026, sink: -0.012 }), P.bronze, 'thighL');
  // The knee.
  const knee = onto(THIGH, 0, 0.525), shape = rounded(mirrored([[0, 0.085], [0.04, 0.05], [0.058, 0.0], [0.034, -0.06], [0, -0.082]]), 0.01);
  b.add(panel(knee, shape, { height: 0.016, bevel: 0.006, dome: 0.014, inner: 3 }), P.armour, legSkin);
  b.add(trim(knee, shape, { width: 0.007, height: 0.021 }), P.bronze, legSkin);
  spike(b, [[HX, 0.532, -0.075], [HX, 0.54, -0.112], [HX, 0.562, -0.14]], 0.018, legSkin);
  // Great scutes down the calf, and a long plate on the shin.
  const calf = onto(GREAVE, PI, 0.27);
  for (let i = 0; i < 5; i++) for (const x of i % 2 ? [-0.143, -0.048, 0.048, 0.143] : [-0.098, 0, 0.098]) b.add(scale(shifted(calf, x, 0.112 - i * 0.056), 0.106 - 0.003 * i, 0.058, { tip: 0.017, thick: 0.007 }), [PART.shell, tint(base.shell, (x ? 0.8 : 0.6) + 0.07 * i), 0.34, 0.25, 0, HIDE], bootSkin);
  b.add(strap(GREAVE, [[-PI, 0.424], [-PI / 2, 0.424], [0, 0.424], [PI / 2, 0.424], [PI, 0.424]], 0.018, 0.008, 22), P.bronze, bootSkin);
  b.add(strap(GREAVE, [[-PI, 0.112], [-PI / 2, 0.112], [0, 0.112], [PI / 2, 0.112], [PI, 0.112]], 0.022, 0.007, 20, 0.004), P.strap, bootSkin);
  const shin = onto(GREAVE, 0, 0.27), long = rounded(mirrored([[0, 0.15], [0.034, 0.118], [0.04, 0.04], [0.026, -0.1], [0, -0.135]]), 0.01);
  b.add(panel(shin, long, { height: 0.018, bevel: 0.006, dome: 0.008, inner: 2, step: 0.024 }), P.armour, 'shinL');
  // Three claw marks, inlaid in green.
  for (const x of [-0.013, 0, 0.013]) b.add(bead(shin, [[x * 1.2, 0.1 - Math.abs(x) * 1.6], [x, 0.045], [x * 0.7, -0.03 + Math.abs(x)]], (t) => [0.005 * Math.sin(PI * (0.08 + 0.86 * t)), 0.005 * Math.sin(PI * (0.08 + 0.86 * t))], { lift: 0.0245, sides: 5, steps: 7 }), P.plate, 'shinL');
  b.add(trim(shin, long, { width: 0.007, height: 0.023, step: 0.02 }), P.bronze, 'shinL');
  for (const [y, long] of [[0.33, 0.052], [0.215, 0.06]]) blade(b, GREAVE.point(PI, y, 0.016, V()), [0, 0.3, 1], [0, 0.4, 0], long, 0.022, 'shinL');
}

function foot(b) {
  b.add(FOOT.mesh(14, 9, { capStart: true, capEnd: true }), P.leather, 'footL');
  // A ball in the ankle, or it opens when the toes point.
  b.add(place(block(0.046, 0.05, 0.05, 1, 12, 7), [HX, 0.102, 0.004]), P.leather, 'footL');
  for (const [x, turn, long] of [[-0.036, 0.24, 0.94], [0, 0, 1.06], [0.033, -0.2, 0.92]]) {
    const w = (l, y) => [HX + x * (1 + l * 2) - Math.sin(turn) * l * long, y, -0.115 - Math.cos(turn) * l * long];
    b.add(turned(tube([w(-0.03, 0.05), w(0.02, 0.052), w(0.055, 0.044), w(0.082, 0.03)], (t) => { const q = 0.0235 - 0.004 * t; return [q, q]; }, { sides: 9, steps: 6 })), P.hide, 'footL');
    spike(b, [w(0.064, 0.036), w(0.108, 0.043), w(0.142, 0.027), w(0.162, 0.004)], 0.0195, 'footL', { sides: 7, steps: 6, shade: [1.1, 0.35] });
  }
  // Pads under the paw, which is what somebody flying behind sees of it.
  const under = (x, y, lift, out) => out.set(HX + x, 0.004 - lift, -y);
  for (const pts of [ellipse(0.04, 0.034, 16).map(([x, y]) => [x * (1 + y * 6), y + 0.075]), ellipse(0.028, 0.034, 14).map(([x, y]) => [x, y - 0.05]), ...[[-0.042, 0.135], [0, 0.15], [0.037, 0.135]].map(([cx, cy]) => ellipse(0.0165, 0.021, 12).map(([x, y]) => [x + cx, y + cy]))]) b.add(panel(under, pts, { height: 0.008, bevel: 0.004, sink: 0.022, dome: 0.004, inner: 2 }), P.pad, 'footL');
  spike(b, [[HX, 0.075, 0.075], [HX, 0.082, 0.118], [HX, 0.108, 0.155]], 0.02, 'footL', { sides: 7, steps: 7, shade: [1.1, 0.4] });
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
  b.add(SLEEVE.mesh(14, 10, { k0: 1.06, k1: 1.44 }), P.leather, armSkin);
  b.add(SLEEVE.mesh(13, 7, { k0: 1.19, k1: 1.42, a0: -PI - 1.1, a1: 0.3, offset: 0.004 }), P.hide, armSkin);
  b.add(strap(SLEEVE, [[-PI, 1.2], [-PI / 2, 1.19], [0, 1.2], [PI / 2, 1.205], [PI, 1.2]], 0.024, 0.005, 20, 0.006), P.strap, armSkin);
  // The shoulder: rows of scales that hang over the arm, with three spikes on top.
  const pad = onto(PAULDRON, -PI / 2, 1.4);
  b.add(PAULDRON.mesh(16, 5, { k0: 1.335, offset: -0.004 }), P.deep, 'padL');
  b.add(flip(PAULDRON.mesh(16, 3, { k0: 1.335, k1: 1.44, offset: -0.007 })), P.leather, 'padL');
  coat(b, pad, [1.325 - 1.4, 1.49 - 1.4], () => [-0.18, 0.18], 0.066, 0.046, (r) => (r === 3 ? dyed(side) : r % 2 ? P.deep : P.hide), 'padL', { tip: 0.022 });
  const cap = onto(PAULDRON, -1.72, 1.462), top = rounded([[0.075, -0.02], [0.082, 0.022], [0.03, 0.04], [-0.03, 0.04], [-0.082, 0.022], [-0.075, -0.02], [-0.034, -0.036], [0, -0.052], [0.034, -0.036]], 0.01);
  b.add(panel(cap, top, { height: 0.022, bevel: 0.005, dome: 0.004, inner: 2, step: 0.02 }), P.armour, 'padL');
  b.add(trim(cap, top, { width: 0.007, height: 0.027, step: 0.016 }), P.bronze, 'padL');
  for (const [a, y, long, r] of [[-1.0, 1.462, 0.075, 0.02], [-1.75, 1.468, 0.105, 0.025], [-2.45, 1.455, 0.08, 0.02]]) { const p = PAULDRON.point(a, y, 0.018, V()), n = PAULDRON.normal(a, y, V()); spike(b, [p.clone().addScaledVector(n, -0.01), p.clone().addScaledVector(n, long * 0.5), p.clone().addScaledVector(n, long).add(V(0, long * 0.25, long * 0.35))], r, 'padL', { sides: 7, steps: 6 }); }
  // The gauntlet.
  b.add(BRACER.mesh(16, 6), dyed(side, 0.6), 'foreL');
  const guard = onto(BRACER, -PI / 2, 1.02);
  coat(b, guard, [0.945 - 1.02, 1.115 - 1.02], () => [-0.088, 0.088], 0.05, 0.036, dyed(side), 'foreL', { tip: 0.013, fine: false });
  for (const k of [0.918, 1.128]) b.add(strap(BRACER, [[-PI, k], [-PI / 2, k], [0, k], [PI / 2, k], [PI, k]], 0.014, 0.008, 20), P.bronze, 'foreL');
  spike(b, [[SX - 0.02, 1.13, SZ + 0.06], [SX - 0.034, 1.16, SZ + 0.105], [SX - 0.038, 1.215, SZ + 0.125]], 0.021, 'foreL', { sides: 7, steps: 8 });
  launcher(b, side);
  hand(b, { glove: P.leather, back: P.hide });
  // Claws on the fingers.
  [0.074, 0.082, 0.077, 0.062].forEach((len, i) => { const z = SZ - 0.0295 + i * 0.0195; spike(b, [[SX + 0.017, 0.8 - len * 0.78, z], [SX + 0.028, 0.79 - len, z], [SX + 0.045, 0.766 - len, z]], 0.0108, 'gripL', { steps: 5, shade: [1.1, 0.4] }); });
  spike(b, [[SX + 0.017, 0.808, SZ - 0.06], [SX + 0.029, 0.782, SZ - 0.064], [SX + 0.046, 0.763, SZ - 0.062]], 0.0115, 'handL', { steps: 5, shade: [1.1, 0.4] });
  b.group = 0;
}

// ---- head ----

// The skull runs from the tip of the snout to the back of the head, angle 0 on top.
const SKULL = new Loft([
  [-0.284, 0.002, 0.002, 0.002, 0, 1.678],
  [-0.276, 0.018, 0.02, 0.012, 0, 1.682, 1.9],
  [-0.25, 0.035, 0.042, 0.013, 0, 1.689, 1.85],
  [-0.215, 0.044, 0.05, 0.013, 0, 1.693, 1.8],
  [-0.175, 0.049, 0.046, 0.012, 0, 1.695, 1.8],
  [-0.13, 0.07, 0.058, 0.012, 0, 1.695, 1.95],
  [-0.09, 0.1, 0.084, 0.014, 0, 1.694, 2.1],
  [-0.04, 0.119, 0.11, 0.04, 0, 1.69, 2.1],
  [0.02, 0.127, 0.13, 0.075, 0, 1.688, 2.1],
  [0.075, 0.123, 0.128, 0.09, 0, 1.688],
  [0.12, 0.102, 0.11, 0.09, 0, 1.688],
  [0.15, 0.064, 0.074, 0.07, 0, 1.688],
  [0.164, 0.004, 0.004, 0.004, 0, 1.688],
], { axis: 'z', relief: (a, z) => 0.007 * Math.exp(-((a / 0.3) ** 2)) * (1 - smooth(z, -0.09, -0.03)) - 0.012 * Math.exp(-(((Math.abs(a) - 1.02) / 0.3) ** 2) - (((z + 0.1) / 0.03) ** 2)) });
const CROWN = new Loft([
  [1.545, 0.152, 0.13, 0.18, 0, 0.004, 2.1],
  [1.6, 0.138, 0.13, 0.168, 0, 0.002, 2.1],
  [1.67, 0.131, 0.13, 0.166, 0, 0, 2.08],
  [1.725, 0.128, 0.13, 0.162, 0, 0, 2.05],
  [1.77, 0.112, 0.12, 0.147, 0, 0],
  [1.805, 0.08, 0.1, 0.116, 0, 0],
  [1.826, 0.03, 0.04, 0.06, 0, 0],
]);
const JAW = new Loft([
  [1.55, 0.09, 0.13, 0.11, 0, 0.002, 1.75],
  [1.585, 0.107, 0.156, 0.12, 0, 0, 1.75],
  [1.62, 0.118, 0.156, 0.13, 0, 0, 1.9],
  [1.67, 0.126, 0.146, 0.14, 0, 0, 2.05],
]);

function helmet(b) {
  // Burning eyes in the dark of its mouth.
  b.both(() => b.add(panel(onto(HELMET, -0.36, 1.632), [[0.035, -0.013], [0.007, 0.006], [-0.026, 0.015], [-0.036, 0.009], [-0.014, -0.007], [0.013, -0.0155]], { height: 0.005, bevel: 0.002, inner: 1, step: 0.006 }), P.eye, 'head'));
  b.add(HELMET.mesh(24, 7, { k1: 1.7 }), P.dark, 'head');
  b.add(turned(SKULL.mesh(28, 18, { k1: 0.13 })), P.hide, 'head');
  const over = (x, y, lift, out) => SKULL.point(-x / 0.1, -y, lift, out);
  // A smooth beak with a horn on it, then scutes up to the crown.
  b.add(SKULL.mesh(22, 6, { k1: -0.226, offset: 0.005 }), P.plate, 'head');
  for (let i = 0; i < 5; i++) b.add(scale(shifted(over, 0, 0.172 - i * 0.034), 0.056 + i * 0.008, 0.036, { tip: 0.013 }), P.deep, 'head');
  spike(b, [[0, 1.735, -0.232], [0, 1.774, -0.23], [0, 1.812, -0.2]], 0.021, 'head', { sides: 7, steps: 7 });
  // Scales over the back of the head. Those on the neck give way to the back when the head tips over in a dive.
  const nape = (v) => { const w = smooth(v.y, 1.665, 1.56) * smooth(v.z, 0, 0.12) * 0.5; return ['head', 1 - w, 'neck', w * 0.6, 'chest', w * 0.4]; };
  for (const [lift, turn] of [[-0.004, (p) => p], [-0.008, flip]]) b.add(turn(strip(round(CROWN), [1.5, PI * 2 - 1.5], [1.55, 1.7], [lift], 18, 3)), P.deep, nape);
  coat(b, onto(CROWN, PI, 1.69), [1.58 - 1.69, 1.795 - 1.69], (y) => { const w = 0.2 - 0.12 * smooth(y, 0.03, 0.1); return [-w, w]; }, 0.058, 0.043, (r, k) => (Math.abs(k) < 0.6 ? P.deep : Math.abs(k) > 2.4 ? P.pale : P.hide), nape, { tip: 0.014 });
  for (const [a, z, y, long] of [[0, 0.02, 0, 0.05], [0, 0.07, 0, 0.066], [PI, 0, 1.772, 0.074], [PI, 0, 1.718, 0.07], [PI, 0, 1.66, 0.056]]) { const [loft, k] = y ? [CROWN, y] : [SKULL, z], p = loft.point(a, k, 0.006, V()), n = loft.normal(a, k, V()); blade(b, p, [0, n.y, n.z + (y ? 0 : 0.7)], [0, y ? -0.3 : 0.1, y ? 0.1 : 0.3], long, 0.027, nape); }

  b.both((side) => {
    // The lip, and the teeth of the upper jaw.
    const lip = (z, lift = 0) => SKULL.point(-PI / 2 - 0.12, z, lift, V());
    b.add(tube([-0.274, -0.245, -0.2, -0.16, -0.115, -0.07, -0.03, 0.01].map((z) => lip(z).toArray()), (t) => [0.0065, 0.0085], { sides: 6, steps: 18 }), P.bronze, 'head');
    [0.046, 0.024, 0.021, 0.026, 0.042, 0.024, 0.021, 0.018].forEach((long, i) => { const p = lip(-0.258 + i * 0.026, -0.004); spike(b, [[p.x, p.y + 0.004, p.z], [p.x * 0.99, p.y - long * 0.6, p.z + 0.002], [p.x * 0.97, p.y - long, p.z + 0.008]], long * 0.27 + 0.001, 'head', { sides: 5, steps: 4, tooth: true, shade: [0.5, 1] }); });
    // Brows with a sharp edge that shades the socket below, and spikes where they end.
    const path = new THREE.CatmullRomCurve3([[-0.34, -0.19], [-0.5, -0.155], [-0.74, -0.112], [-0.93, -0.06], [-1.0, 0.0], [-0.98, 0.05]].map(([a, z]) => V(a, z, 0))), brow = (t, y, lift, out) => { const { x, y: z } = path.getPointAt(t), k = Math.sin(PI * Math.min(1, 0.12 + t * 0.9)) ** 0.7; return SKULL.point(x + y * k, z, lift * k, out); };
    b.add(moulding(brow, [0, 1], [[0.3, 0], [0.12, 0.012], [-0.02, 0.026], [-0.02, 0.026], [-0.1, 0.022], [-0.1, 0.022], [-0.08, -0.002]], 18), P.plate, 'head');
    b.add(bead(brow, [[0.02, -0.06], [0.25, -0.06], [0.5, -0.06], [0.75, -0.06], [0.96, -0.06]], 0.0042, { lift: 0.026, sides: 5, steps: 16 }), P.bronze, 'head');
    for (const [t, long, r] of [[0.6, 0.036, 0.011], [0.78, 0.05, 0.0135], [0.95, 0.07, 0.016]]) { const p = brow(t, -0.02, 0.012, V()); spike(b, [p, p.clone().add(V(-0.45 * long, 0.42 * long, 0.35 * long)), p.clone().add(V(-0.62 * long, 0.85 * long, 0.95 * long))], r, 'head'); }
    b.add(panel((x, y, lift, out) => SKULL.point(-1.13 + y / 0.1, -0.098 + x, lift, out), ellipse(0.032, 0.014, 16), { height: 0.002, bevel: 0.001, sink: 0.004, inner: 1 }), P.dark, 'head');
    // Nostrils: a slit under a flared rim.
    const nose = (x, y, lift, out) => SKULL.point(-0.95 + (y + x * 0.35) / 0.04, -0.25 + x, lift + 0.005, out);
    b.add(panel(nose, ellipse(0.0125, 0.0058, 12), { height: 0.0012, bevel: 0.0005, sink: 0.002, inner: 1 }), P.dark, 'head');
    b.add(bead(nose, [[-0.013, 0.001], [-0.007, 0.0072], [0.003, 0.0088], [0.013, 0.006], [0.02, -0.001]], (t) => { const q = 0.0012 + 0.0046 * Math.sin(PI * Math.min(1, 0.08 + t)) ** 0.8; return [q, q]; }, { lift: 0.0005, sides: 6, steps: 10 }), P.plate, 'head');
    // Fins behind the cheeks, in the colour of the hook.
    const hinge = V(-0.115, 1.66, 0.03), rays = [[0.95, 0.15], [0.42, 0.165], [-0.1, 0.145], [-0.62, 0.105]].map(([a, long]) => (t, out) => out.set(-Math.cos(a) * 0.72, Math.sin(a) * 0.9, 0.62).normalize().multiplyScalar(long * t).add(hinge).add(_v.set(0, 0, 0.03 * t * t))), skin = [SIDE[side], (v) => shaded(CLOTH[side], 0.45 + 0.65 * smooth(v.distanceTo(hinge), 0.03, 0.12)), 0.6, 0, 0, 'membrane'];
    rays.forEach((ray, i) => { spike(b, [0, 0.4, 0.75, 1.12].map((t) => ray(t, V())), 0.0088, 'head', { sides: 5 }); if (!i) return; const { front, back, hem } = web(rays[i - 1], ray, { nu: 4, nv: 4, bite: 0.24 }); for (const part of [front, back, hem]) b.add(part, skin, 'head'); });
    b.add(stand(dome(0.027, 0.015, 14, 3), [-0.122, 1.657, 0.012], [-1, 0, 0]), P.bronze, 'head');
  });
  spike(b, [[0, 1.576, -0.146], [0, 1.566, -0.184], [0, 1.578, -0.214]], 0.0165, 'head', { sides: 7 });
  // The lower jaw goes round from hinge to hinge, with a rim of bronze, teeth and a spike on the chin.
  const jaw = (a, y, lift, out) => JAW.point(a, 1.582 + 0.012 * Math.abs(a) + 0.05 * smooth(Math.abs(a), 1.15, 1.75) + y, lift, out), rim = Array.from({ length: 13 }, (_, i) => [(i / 6 - 1) * 1.72, 0.014]);
  b.add(moulding(jaw, [-1.75, 1.75], [[-0.026, -0.002], [-0.024, 0.01], [-0.008, 0.016], [0.01, 0.013], [0.015, 0.006], [0.015, -0.003]], 28), P.plate, 'head');
  b.add(bead(jaw, rim, 0.005, { lift: 0.009, sides: 5, steps: 30 }), P.bronze, 'head');
  b.both(() => {
    for (const [a, long] of [[-0.27, 0.034], [-0.5, 0.02], [-0.72, 0.018], [-0.94, 0.016]]) { const p = jaw(a, 0.012, 0.004, V()); spike(b, [p, V(p.x * 1.01, p.y + long * 0.55, p.z), V(p.x * 0.99, p.y + long, p.z + 0.004)], long * 0.25 + 0.001, 'head', { sides: 5, steps: 4, tooth: true, shade: [0.5, 1] }); }
  });
}

// The order matters on Low: of all points within four centimetres only the first one is left. So what has to be seen there
// comes first, like the eyes and the belly, and smooth hide comes before the rows of scales on it.
export default {
  base,
  skins: {
    drake: { wash: 0.8 },
    'drake-ruby': { shell: [0xa30d1d], suit: [0x1d1a1b], trim: [0x3a1a1e], boots: [0x4a4040, 0.8], metal: [0xd6a548, 0.9], visor: [0xff4312], core: [0xff4a16], wash: 0.8 },
    'drake-ivory': { shell: [0xbdb0b0, 1.5, -0.25], suit: [0x2c3644], trim: [0x4b535f], boots: [0x55687c, 0.9], metal: [0xb8c4d0, 0.9], visor: [0x5fe8ff], core: [0x35c4ff], wash: 0.75 },
  },
  fit: { size: 1.16, shift: [0, 0.01, 0.01] },
  rig: { ...BONES, ...tailRig },
  moves: {
    wings: { fold: [[-0.1, 0.2, 1.55], [0, 0, -2.2], [0, 0, 1.95]], sweep: [[-0.25, 0.1, 0.95], [0, 0, -1.5], [0, 0, 1.55]], open: [[-0.2, 0.05, -0.05], [0, 0, 0], [0, 0, 0]], beat: [0.1, 0.5, 0.1] },
    tails: { gain: 0.1 },
  },

  build(b) {
    count = 0;   // or a body made again would have other tones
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
      const long = [[-0.06, 1.78, -0.005], [-0.1, 1.845, 0.04], [-0.152, 1.9, 0.125], [-0.19, 1.95, 0.222], [-0.192, 2.03, 0.312]], short = [[-0.1, 1.745, 0.028], [-0.146, 1.775, 0.088], [-0.178, 1.8, 0.168], [-0.188, 1.852, 0.226]];
      spike(b, long, 0.039, 'head', { ridges: 9, sides: 8, steps: 24, fab: 'horn', shade: [0.35, 1.2] });
      spike(b, short, 0.023, 'head', { ridges: 6, sides: 8, steps: 14, fab: 'horn', shade: [0.35, 1.2] });
      for (const [[from, to], r] of [[long, 0.04], [short, 0.0245]]) b.add(stand(lathe([[r * 0.8, -0.006], [r * 1.02, -0.006], [r * 1.1, 0], [r * 1.02, 0.007], [r * 0.8, 0.007]], 16), V(...from).lerp(V(...to), 0.28), V(...to).sub(V(...from))), P.bronze, 'head');
    });
  },
};
