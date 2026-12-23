import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOS } from '../../../render/atmosphere.js';
import { rng } from '../../../core/noise.js';
import { BAYS, DESKS, HATCH, SHAFT, TUBE, VIEWPORT, WIDE, hall, standing, tubes } from './hall.js';
import { HUES, OCHRE, RED as ALARM, STEEL, TAU, V, Yard, glow, hazard, metal, pose, vent } from './kit.js';
import { beside, track } from './route.js';
import { lampUniforms, LAMPS_GLSL } from './surfaces.js';

// Everybody aboard: tall ones who follow you with their eyes from the galleries, little ones in bright suits who should
// be working, and what lives in the tanks. None of them can be touched.

const RED = [0.86, 0.045, 0.040], AQUA = [0.03, 0.66, 0.74], LIME = [0.24, 0.80, 0.07], SUN = [0.92, 0.66, 0.035], PLUM = [0.34, 0.085, 0.72], ORANGE = [0.92, 0.27, 0.025], PINK = [0.88, 0.22, 0.56], SNOW = [0.72, 0.78, 0.86];
// What someone is doing: standing about, typing, looking out of the hatch, floating off, jumping up to see, waving.
const ACT = { idle: 0, type: 1, peek: 2, adrift: 3, hop: 4, spin: 5 };
export const PEEK = { every: 4.6, up: 3.1 };

// ---- where they are ----

const faceLine = (s, [x, , z], back = 34) => { const p = track.at(Math.max(0, s - back)); return Math.atan2(-(p.x - x), -(p.z - z)); };
const on = (bay, along, out, extra = {}) => { const { s, at } = standing(BAYS[bay], along, out); return { s, at, yaw: faceLine(s, at), ...extra }; };
function people() {
  const r = rng(99), aliens = [], beans = [];
  // Two rows behind the glass, the front one at the panes.
  for (const [bay, n] of [['watch', 9], ['court', 10]]) for (let i = 0; i < n; i++) aliens.push(on(bay, (i + 0.5) / n + r.range(-0.025, 0.025), i % 3 === 1 ? 0.38 : 0.82, { size: r.range(6.1, 7.9), hue: r(), phase: r() * 9 }));
  for (const [along, out] of [[0.12, 0.8], [0.88, 0.7]]) aliens.push(on('lounge', along, out, { size: r.range(6.6, 7.6), hue: r(), phase: r() * 9 }));
  for (const along of [0.17, 0.39, 0.61, 0.83]) aliens.push(on('cryoRight', along, 0.86, { size: r.range(6.0, 6.8), hue: r(), phase: r() * 9 }));
  // At the desks, one of them only pretending.
  DESKS.forEach(({ s, at }, i) => { const yaw = track.yaw(s) + Math.PI / 2; beans.push({ s, at: [at[0] - Math.sin(yaw + Math.PI) * -2.4, at[1], at[2] - Math.cos(yaw + Math.PI) * -2.4], yaw: i === 1 ? faceLine(s, at) : yaw + Math.PI, size: 4.3, tint: [SUN, LIME, PLUM][i], act: i === 1 ? ACT.hop : ACT.type, phase: i * 1.7 }); });
  beans.push(on('desk', 0.02, 0.8, { size: 4.0, tint: AQUA, act: ACT.hop, phase: 2.2 }), on('desk', 0.99, 0.75, { size: 4.2, tint: ORANGE, act: ACT.idle, phase: 0.4 }));
  // The one in red, who was never here.
  beans.push({ s: HATCH.s, at: HATCH.at, yaw: faceLine(HATCH.s, HATCH.at, 46), size: 4.9, tint: RED, act: ACT.peek, phase: 0 });
  beans.push(on('vent', 0.05, 0.5, { size: 4.0, tint: SNOW, act: ACT.idle, phase: 3.3 }));
  // A small crowd at the lounge, one spinning on the spot.
  [[0.34, 0.75, PINK, ACT.spin], [0.5, 0.45, AQUA, ACT.hop], [0.66, 0.8, LIME, ACT.idle]].forEach(([a, o, tint, act], i) => beans.push(on('lounge', a, o, { size: r.range(3.8, 4.4), tint, act, phase: i * 2.1 })));
  // And one outside the great window, on a long way home.
  const s = VIEWPORT.from + (VIEWPORT.to - VIEWPORT.from) * 0.62, at = beside(s, -(WIDE + 15), hall(s).f + 24);
  beans.push({ s, at, yaw: 0, size: 4.6, tint: PLUM, act: ACT.adrift, phase: 0 });
  return { aliens, beans };
}
export const CREW = people();
// Past the last of them there is nobody left to see.
const LAST = Math.min(...Object.values(CREW).flat().map(({ at }) => at[2])) - 12;

// ---- how they are built ----

// Each corner carries its paint and what it is (0 skin, 1 suit in its own colour, 2 light, 3 visor), then how much of the
// sway, of the head and of the arms reaches it.
function part(g, paint, kind, bones) {
  const p = g.attributes.position, n = p.count, a = new Float32Array(n * 4), b = new Float32Array(n * 3), at = typeof bones === 'function' ? bones : () => bones;
  for (let i = 0; i < n; i++) { a.set([...paint, kind], i * 4); b.set(at(p.getX(i), p.getY(i), p.getZ(i)), i * 3); }
  const out = g.index ? g.toNonIndexed() : g, m = out.attributes.position.count, paints = new Float32Array(m * 4), bone = new Float32Array(m * 3);
  if (g.index) for (let i = 0; i < m; i++) { const k = g.index.getX(i); paints.set(a.subarray(k * 4, k * 4 + 4), i * 4); bone.set(b.subarray(k * 3, k * 3 + 3), i * 3); } else { paints.set(a); bone.set(b); }
  for (const name of Object.keys(out.attributes)) if (name !== 'position' && name !== 'normal') out.deleteAttribute(name);
  out.setAttribute('aPaint', new THREE.BufferAttribute(paints, 4));
  out.setAttribute('aBone', new THREE.BufferAttribute(bone, 3));
  return out;
}
const lathe = (profile, n) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), n);
const ball = (x, y, z, sx, sy, sz, a, b) => new THREE.SphereGeometry(1, a, b).scale(sx, sy, sz).translate(x, y, z);
const limb = (points, r, n, sides) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p))), n, r, sides);

// One metre tall, looking along -z.
function alien(fine) {
  const n = fine ? 18 : 9, skin = [0.055, 0.17, 0.20], robe = [0.050, 0.040, 0.105], light = [0.20, 0.95, 0.85], sway = (k) => (x, y) => [y * y * k, 0, 0], head = (x, y) => [y * y, 1, 0], parts = [];
  const gown = lathe([[0.001, 0], [0.150, 0.0], [0.135, 0.06], [0.095, 0.22], [0.062, 0.42], [0.060, 0.47], [0.076, 0.56], [0.090, 0.63], [0.070, 0.672], [0.030, 0.690]], fine ? 24 : 10), p = gown.attributes.position;
  // Folds that open toward the hem.
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.13 * Math.max(0, 1 - p.getY(i) / 0.42) * Math.cos(a * 7); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k * 0.86); }
  gown.computeVertexNormals();
  parts.push(part(gown, robe, 0, sway(1)), part(lathe([[0.036, 0.665], [0.074, 0.735], [0.080, 0.738], [0.044, 0.660]], n), [0.10, 0.075, 0.19], 0, sway(1)), part(new THREE.TorusGeometry(0.077, 0.0035, 4, n).rotateX(Math.PI / 2).translate(0, 0.737, 0), light, 2, sway(1)));
  parts.push(part(lathe([[0.020, 0.67], [0.017, 0.73], [0.021, 0.79]], n), skin, 0, (x, y) => [y * y, Math.max(0, (y - 0.70) / 0.09), 0]));
  // A long skull with great slanted eyes.
  const skull = ball(0, 0.872, 0.012, 0.060, 0.092, 0.080, fine ? 20 : 10, fine ? 14 : 7), q = skull.attributes.position;
  for (let i = 0; i < q.count; i++) { const y = (q.getY(i) - 0.872) / 0.092, jaw = y < 0 ? 1 + y * 0.46 : 1 + y * 0.10; q.setX(i, q.getX(i) * jaw); q.setZ(i, (q.getZ(i) - 0.012) * jaw + 0.012 + Math.max(0, y) * 0.040); }
  skull.computeVertexNormals();
  parts.push(part(skull, skin, 0, head));
  for (const e of [-1, 1]) {
    parts.push(part(new THREE.SphereGeometry(1, fine ? 12 : 7, fine ? 9 : 5).scale(0.0235, 0.0345, 0.013).rotateZ(e * 0.52).rotateY(-e * 0.44).translate(e * 0.0315, 0.862, -0.0555), light, 2, head));
    // Feelers with a light at the end.
    parts.push(part(limb([[e * 0.022, 0.950, 0.02], [e * 0.050, 1.005, 0.045], [e * 0.062, 1.045, 0.10]], 0.0042, fine ? 8 : 3, fine ? 5 : 3), skin, 0, (x, y) => [y * y * 1.25, 1, 0]), part(ball(e * 0.062, 1.047, 0.102, 0.011, 0.011, 0.011, 7, 5), light, 2, () => [1.36, 1, 0]));
    // Arms folded in front, or raised to point.
    const arm = [[e * 0.082, 0.640, 0], [e * 0.128, 0.535, 0.004], [e * 0.098, 0.455, -0.062], [e * 0.040, 0.432, -0.098]], raise = (x, y) => [y * y, 0, e > 0 ? THREE.MathUtils.clamp((0.64 - y) / 0.2, 0, 1) : 0];
    parts.push(part(limb(arm, 0.0145, fine ? 14 : 5, fine ? 7 : 4), skin, 0, raise));
    if (fine) for (const f of [-1, 0, 1]) parts.push(part(limb([[e * 0.040, 0.432, -0.098], [e * 0.020 + f * 0.012, 0.428, -0.122], [e * 0.012 + f * 0.017, 0.420, -0.146]], 0.0045, 5, 4), skin, 0, raise));
  }
  // Lights down the front of the robe and up over the brow.
  for (let i = 0; i < (fine ? 8 : 4); i++) { const t = i / (fine ? 7 : 3), y = 0.14 + t * 0.47, r = 0.128 - 0.060 * Math.min(1, t * 1.6) + 0.022 * Math.max(0, t - 0.65); parts.push(part(ball(0, y, -r * 0.90, 0.0095, 0.0140, 0.006, 6, 4), light, 2, sway(1))); }
  if (fine) for (let i = 0; i < 5; i++) parts.push(part(ball(0, 0.915 + 0.050 * Math.sin(i * 0.5), -0.052 + i * 0.026, 0.0056, 0.0056, 0.0056, 5, 4), light, 2, head));
  return mergeGeometries(parts);
}

// A bean in a suit: one capsule, two stubs, a pack on its back and a visor. One metre tall, looking along -z.
function bean(fine) {
  const n = fine ? 22 : 10, own = [1, 1, 1], still = () => [0, 0, 0], legs = (x, y) => [0, 0, y < 0.2 ? Math.sign(x) * (0.2 - y) * 5 : 0], parts = [];
  const body = lathe([[0.001, 0.17], [0.20, 0.175], [0.285, 0.22], [0.305, 0.32], [0.300, 0.52], [0.285, 0.72], [0.245, 0.865], [0.165, 0.960], [0.080, 0.994], [0.001, 1.0]], n);
  parts.push(part(body, own, 1, still));
  for (const e of [-1, 1]) parts.push(part(lathe([[0.001, 0], [0.105, 0.004], [0.128, 0.035], [0.132, 0.12], [0.128, 0.26]], fine ? 14 : 7).translate(e * 0.158, 0, 0), own, 1, legs));
  const pack = ball(0, 0.53, 0.300, 0.205, 0.245, 0.135, fine ? 18 : 8, fine ? 14 : 6), p = pack.attributes.position;
  // Squared off, the way packs are.
  for (let i = 0; i < p.count; i++) for (const [k, c, s] of [[0, 0, 0.205], [1, 0.53, 0.245], [2, 0.30, 0.135]]) { const v = (p.getComponent(i, k) - c) / s; p.setComponent(i, k, c + Math.sign(v) * Math.abs(v) ** 0.55 * s); }
  pack.computeVertexNormals();
  parts.push(part(pack, own, 1, still));
  parts.push(part(ball(0, 0.700, -0.222, 0.215, 0.128, 0.118, fine ? 22 : 10, fine ? 14 : 7), [0.045, 0.050, 0.065], 0, still), part(ball(0, 0.703, -0.246, 0.190, 0.106, 0.112, fine ? 22 : 10, fine ? 14 : 7), [0.36, 0.86, 0.98], 3, still));
  return mergeGeometries(parts);
}

// The lid of the hatch: a grating on a hinge at the back.
function lid(full) {
  const k = new Yard(true, full);
  k.within(pose(0, 0.2, SHAFT), () => { metal(k, STEEL, 0.2).turned([[0, 0], [SHAFT, 0], [SHAFT + 0.1, 0.14], [SHAFT, 0.3], [0, 0.3]], 20); vent(k).brick(0, 0.33, 0, 3.0, 0.1, 3.0, { skip: 'u' }); hazard(k).turned([[SHAFT - 0.05, 0.32], [SHAFT - 0.55, 0.32]], 20); metal(k, OCHRE).brick(0, 0.5, SHAFT - 0.5, 1.3, 0.3, 0.3); glow(k, ALARM, 2.6).brick(0, 0.02, 0, 3.4, 0.1, 0.2).brick(0, 0.02, 0, 0.2, 0.1, 3.4); });
  metal(k, STEEL).brick(-1.2, 0.2, 0, 0.5, 0.5, 0.7).brick(1.2, 0.2, 0, 0.5, 0.5, 0.7);
  return k;
}
const step = THREE.MathUtils.smoothstep;
// How far it stands open. It rattles a little before anybody dares to look.
const ajar = (t) => { const c = ((t % PEEK.every) + PEEK.every) % PEEK.every, open = step(c, 0.05, 0.45) * (1 - step(c, PEEK.up + 0.42, PEEK.up + 0.85)); return 1.95 * open + (c > PEEK.every - 0.7 ? 0.07 * Math.abs(Math.sin(c * 46)) : 0); };

const BODY_VERTEX = /* glsl */ `
attribute vec4 aPaint, aAt, aWho; attribute vec3 aBone, aTint; uniform vec3 uClock, uGuest; varying vec3 vN, vW, vC, vT; varying float vKind, vAway;
vec3 turnY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
vec3 turnX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 turnZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
void main() {
  // aAt: place and heading. aWho: size, phase, what they do, colour.
  vec3 p = position, n = normal; float t = uClock.x + aWho.y, yaw = aAt.w, act = aWho.z; vKind = aPaint.w; vT = aTint; vec3 at = aAt.xyz;
  // Where the racer is as this one sees it, from its own front.
  vec3 to = uGuest - at; float turn = atan(-to.x, -to.z) - yaw; turn = atan(sin(turn), cos(turn));
  #ifdef ALIEN
    // The eyes stay on you. The body sways like weed in a slow current.
    float near = smoothstep(170.0, 90.0, length(to)), look = clamp(turn, -1.15, 1.15) * near + 0.25 * sin(t * 0.7) * (1.0 - near), nod = clamp((uGuest.y - at.y - aWho.x * 0.86) / max(12.0, length(to.xz)), -0.5, 0.5) * near + 0.05 * sin(t * 1.7);
    vec3 neck = vec3(0.0, 0.76, 0.0); p = mix(p, turnY(turnX(p - neck, nod), look) + neck, aBone.y); n = mix(n, turnY(turnX(n, nod), look), aBone.y);
    float lift = max(0.0, sin(t * 0.9 + 1.0)) * near; vec3 sh = vec3(0.082, 0.64, 0.0); p = mix(p, turnX(p - sh, -1.5 * lift) + sh, aBone.z); n = mix(n, turnX(n, -1.5 * lift), aBone.z);
    p.x += (0.030 * sin(t * 1.1) + 0.012 * sin(t * 2.3 + 1.0)) * aBone.x; p.z += 0.022 * cos(t * 0.8) * aBone.x;
  #else
    if (act < 0.5) { p.y *= 1.0 + 0.022 * sin(t * 2.6); yaw += clamp(turn, -1.4, 1.4) * smoothstep(120.0, 60.0, length(to)); }
    else if (act < 1.5) { float b = abs(sin(t * 7.0)); p.y += 0.035 * b; p = turnX(p, -0.10 - 0.03 * b); n = turnX(n, -0.12); yaw += 0.10 * sin(t * 1.3); }
    else if (act < 2.5) {
      float c = mod(uClock.x, ${PEEK.every.toFixed(2)}), up = smoothstep(0.25, 0.70, c) * smoothstep(${(PEEK.up + 0.55).toFixed(2)}, ${(PEEK.up + 0.2).toFixed(2)}, c); p.y -= 0.99 - 0.66 * up; yaw += 0.55 * sin(c * 2.9) * up; p.xz *= 1.0 + 0.05 * sin(c * 9.0) * (1.0 - up);
    } else if (act < 3.5) { vec3 mid = vec3(0.0, 0.5, 0.0); p -= mid; p = turnZ(turnX(p, t * 0.47), t * 0.31); n = turnZ(turnX(n, t * 0.47), t * 0.31); at += vec3(-1.5 * sin(t * 0.11), 2.2 * sin(t * 0.17), 3.0 * cos(t * 0.09)); }
    else if (act < 4.5) { float b = max(0.0, sin(t * 4.2)); p.y = p.y * (1.0 - 0.10 * (1.0 - b)) + 0.32 * b; yaw += clamp(turn, -1.5, 1.5); }
    else { yaw += t * 2.4; p.y += 0.05 * abs(sin(t * 5.0)); }
    p.z += aBone.z * 0.10 * sin(t * 6.0) * step(3.5, act) * step(act, 4.5);
  #endif
  vN = turnY(n, yaw); vW = at + turnY(p * aWho.x, yaw); vC = aPaint.rgb; vAway = distance(vW, cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const BODY_FRAGMENT = /* glsl */ `
varying vec3 vN, vW, vC, vT; varying float vKind, vAway; uniform vec3 uClock; ${LAMPS_GLSL}
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float look = clamp(dot(n, v), 0.0, 1.0), rim = pow(1.0 - look, 3.0);
  #ifdef LIGHT
    vec3 light = vec3(0.42, 0.46, 0.55) * (0.75 + 0.35 * n.y);
  #else
    vec3 light = lightAt(vW + n * 4.0) * 1.7 + vec3(0.16, 0.18, 0.24) * (0.8 + 0.3 * n.y) + lightAt(vW + reflect(-v, n) * 9.0) * rim * 1.2;
  #endif
  vec3 c;
  if (vKind > 2.5) {
    // The visor: a cold gradient, one hard glint and a soft one below.
    float up = n.y * 0.5 + 0.5; c = mix(vec3(0.020, 0.115, 0.165), vec3(0.22, 0.74, 0.92), smoothstep(0.25, 0.95, up)) * 1.05; c += vec3(1.5) * smoothstep(0.86, 0.94, dot(n, normalize(v + vec3(-0.35, 0.75, 0.0)))) + rim * vec3(0.25, 0.60, 0.75);
  } else if (vKind > 1.5) { c = mix(vC, vT, 0.55) * (1.5 + 0.35 * sin(uClock.x * 2.2 + vW.y * 1.4)) * (0.7 + 0.5 * look); }
  else if (vKind > 0.5) {
    // The suit: shaded in two steps like a toy, with a shine along the edge.
    float key = smoothstep(-0.15, 0.30, n.y * 0.7 + n.x * 0.35); c = vT * (0.40 + 0.75 * key) * (light * 0.75 + 0.42) + rim * (vT * 0.5 + 0.10) * 0.9 + vec3(0.55) * pow(max(0.0, dot(n, normalize(v + vec3(0.2, 0.9, 0.1)))), 40.0);
  } else {
    // Skin that glows a little from inside, with speckles.
    float spots = smoothstep(0.80, 0.95, sin(vW.x * 9.0 + sin(vW.y * 7.0)) * sin(vW.y * 8.0 + vW.z * 6.0)); c = vC * (light * 1.5 + 0.35) + mix(vC * 2.0, vT, 0.6) * (rim * 0.75 + spots * 0.20);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const GLASS = {
  vertexShader: /* glsl */ `attribute vec4 aAt; varying vec3 vN, vW; varying vec2 vQ; varying float vSeed; uniform vec3 uClock; void main() { vQ = vec2(atan(position.x, position.z) * 3.0, position.y); vSeed = aAt.w; vN = normal; vW = position + aAt.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
  fragmentShader: /* glsl */ `varying vec3 vN, vW; varying vec2 vQ; varying float vSeed; uniform vec3 uClock;
    void main() {
      vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float rim = pow(1.0 - abs(dot(n, v)), 2.2), t = uClock.x; vec3 tint = mix(vec3(0.42, 0.18, 1.0), vec3(0.08, 0.72, 0.92), fract(vSeed * 3.7));
      vec2 q = vec2(vQ.x * 0.9 + vSeed * 9.0, vQ.y * 0.55 - t * 0.75), id = floor(q), f = fract(q) - 0.5; float r = fract(sin(dot(id, vec2(12.98, 78.2))) * 43758.5), bubble = smoothstep(0.05, 0.0, abs(length(f - vec2(r - 0.5, 0.0) * 0.5) - 0.10 - 0.10 * r)) * step(0.62, r);
      float glint = smoothstep(0.10, 0.0, abs(vQ.x - 5.2 + v.x * 3.0)) * 0.5;
      gl_FragColor = vec4(tint * (0.085 + rim * 0.62 + 0.10 * smoothstep(11.0, 2.0, vQ.y)) + tint * bubble * 0.30 + vec3(0.7, 0.8, 1.0) * glint * 0.35, 1.0);
    }`,
};
// Bell and tentacles in one piece. y runs down from the crown, and uv.y says how far along a tentacle a corner is.
function jelly(fine) {
  const pos = [], uv = [], idx = [], n = fine ? 24 : 12, m = fine ? 9 : 5;
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const a = (i / m) * Math.PI * 0.56, b = (j / n) * TAU, r = Math.sin(a) * (1 + 0.05 * Math.cos(b * 8) * (i / m) ** 3); pos.push(Math.cos(b) * r, Math.cos(a) * 0.92, Math.sin(b) * r); uv.push(j / n, i / m); }
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  const arms = fine ? 9 : 6, steps = fine ? 14 : 7;
  for (let k = 0; k < arms; k++) {
    const b = (k / arms) * TAU, inner = k % 3 === 0, r = inner ? 0.28 : 0.86, wide = inner ? 0.15 : 0.055, long = inner ? 2.3 : 3.2, base = pos.length / 3;
    for (let i = 0; i <= steps; i++) for (const e of [-1, 1]) { const t = i / steps, w = wide * (1 - 0.8 * t) * e; pos.push(Math.cos(b) * r - Math.sin(b) * w, -t * long, Math.sin(b) * r + Math.cos(b) * w); uv.push(b / TAU + 2, 1 + t); }
    for (let i = 0; i < steps; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const JELLY = {
  vertexShader: /* glsl */ `attribute vec4 aAt; uniform vec3 uClock; varying vec2 vUv; varying vec3 vP; varying float vSeed;
    void main() {
      float t = uClock.x * 1.5 + aAt.w * 30.0, beat = sin(t), down = max(0.0, uv.y - 1.0); vec3 p = position; vUv = uv; vSeed = aAt.w; vP = p;
      float pinch = 1.0 + 0.15 * sin(t - uv.y * 1.6) * smoothstep(0.2, 1.0, uv.y); p.xz *= pinch; p.y *= 1.0 - 0.08 * beat;
      p.x += sin(t * 0.8 + p.y * 1.7 + uv.x * 6.0) * 0.30 * down; p.z += cos(t * 0.7 + p.y * 1.4 + uv.x * 9.0) * 0.30 * down;
      vec3 w = aAt.xyz + p * (1.15 + 0.35 * fract(aAt.w * 7.0)) + vec3(0.25 * sin(t * 0.3), 1.9 * sin(t * 0.21) + 0.22 * sin(t - 0.8), 0.25 * cos(t * 0.27)); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
    }`,
  fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vP; varying float vSeed; uniform vec3 uClock;
    void main() {
      vec3 a = mix(vec3(0.16, 0.90, 0.95), vec3(1.0, 0.24, 0.72), step(0.5, fract(vSeed * 5.3))), b = vec3(0.46, 0.22, 1.0), c; float t = uClock.x * 1.5 + vSeed * 30.0;
      if (vUv.y > 1.0) { float d = vUv.y - 1.0; c = mix(a, b, d) * (0.62 * (1.0 - d) + 0.45 * smoothstep(0.86, 1.0, sin(d * 22.0 - t * 2.2))); }
      else { float ribs = 0.5 + 0.5 * cos(vUv.x * 100.53), edge = smoothstep(0.80, 1.0, vUv.y), heart = smoothstep(0.42, 0.10, abs(vUv.y - 0.30)); c = mix(b, a, vUv.y) * (0.16 + 0.26 * ribs * vUv.y + 0.85 * edge) + a * heart * (0.34 + 0.22 * sin(t)); }
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const additive = (o) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o });
const spread = (source, data) => {
  const g = new THREE.InstancedBufferGeometry();
  for (const [name, a] of Object.entries(source.attributes)) g.setAttribute(name, a);
  if (source.index) g.setIndex(source.index);
  for (const [name, size, list] of data) g.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from(list), size));
  g.instanceCount = data[0][2].length / data[0][1];
  return g;
};

const _m = new THREE.Matrix4(), _r = new THREE.Matrix4();
export class Crew {
  constructor() {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.uniforms = { ...ATMOS, ...lampUniforms, uGuest: { value: new THREE.Vector3() } };
    const { aliens, beans } = CREW, crowd = (build, list, tints, defines) => {
      const data = [['aAt', 4, list.flatMap((a) => [...a.at, a.yaw])], ['aWho', 4, list.flatMap((a) => [a.size, a.phase, a.act ?? 0, 0])], ['aTint', 3, tints]];
      const mesh = new THREE.Mesh(undefined, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: BODY_VERTEX, fragmentShader: BODY_FRAGMENT, defines }));
      mesh.frustumCulled = false;
      mesh.make = (fine) => spread(build(fine), data);
      this.root.add(mesh);
      return mesh;
    };
    const glow = [HUES[1], [0.35, 1.0, 0.62], [0.95, 0.35, 0.95], [0.62, 0.55, 1.0]];
    this.people = [crowd(alien, aliens, aliens.flatMap(({ hue }) => glow[Math.floor(hue * 3.99)]), { ALIEN: 1 }), crowd(bean, beans, beans.flatMap(({ tint }) => tint), {})];
    this.lid = new THREE.InstancedMesh(undefined, undefined, 1);
    this.lid.frustumCulled = false;
    this.lid.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.lid);
    this.hinge = pose(...HATCH.at, faceLine(HATCH.s, HATCH.at, 46) + Math.PI).multiply(pose(0, 0.3, -SHAFT - 0.3));
    // The tanks and what floats in them.
    const r = rng(17), seeds = tubes.map(() => r()), layer = (make, material, order, lift) => { const m = new THREE.Mesh(undefined, new THREE.ShaderMaterial(additive({ uniforms: { ...ATMOS }, ...material }))); m.make = (fine) => spread(make(fine), [['aAt', 4, tubes.flatMap(({ at: [x, y, z] }, i) => [x, y + lift, z, seeds[i]])]]); m.frustumCulled = false; m.renderOrder = order; this.fx.add(m); return m; };
    this.tanks = [layer(jelly, JELLY, 6, TUBE.height * 0.60), layer((fine) => new THREE.CylinderGeometry(TUBE.radius, TUBE.radius, TUBE.height - 3.5, fine ? 30 : 12, 1, true).translate(0, TUBE.height / 2 + 0.15, 0), GLASS, 7, 0)];
  }

  setQuality(q, dress) {
    const light = Boolean(q.light);
    if (this.light === light) return;
    this.light = light;
    this.lid.geometry.dispose();
    Object.assign(this.lid, dress(lid(!light)));
    for (const m of [...this.people, ...this.tanks]) { m.geometry.dispose(); m.geometry = m.make(!light); }
    for (const { material } of this.people) { if (light) material.defines.LIGHT = 1; else delete material.defines.LIGHT; material.needsUpdate = true; }
  }

  // They only live while somebody aboard can see them.
  update(guest, inside, eye) {
    const on = this.root.visible = this.fx.visible = inside && eye.z > LAST;
    this.uniforms.uGuest.value.copy(guest);
    if (on) { this.lid.setMatrixAt(0, _m.copy(this.hinge).multiply(_r.makeRotationX(-ajar(ATMOS.uClock.value[0])))); this.lid.instanceMatrix.needsUpdate = true; }
  }

  dispose() { for (const m of [...this.people, ...this.tanks]) { m.geometry.dispose(); m.material.dispose(); } this.lid.geometry.dispose(); this.lid.dispose(); }
}
