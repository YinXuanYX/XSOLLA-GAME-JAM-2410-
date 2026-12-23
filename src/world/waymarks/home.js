import * as THREE from 'three';
import { registerLight } from '../../render/light.js';
import { registerSurface } from '../../render/surfaces.js';
import { block } from '../shapes.js';
import { rod } from '../signs.js';
import { ARROW, V, chevrons, face, hull, inset, move, piece, plain, plate } from './kit.js';

// Small Wonder: an arrow cut out of yellow card with scissors, its chevrons drawn in thick black marker. A brass tack
// holds it on a wooden coaster that hangs from the ceiling on two strings, so it can point any way.
const BACK = -2.6, UP = 210;

registerSurface('wayCard', { flat: 0, uniforms: () => ({}), body: /* glsl */ `
  // The cut edge shows what the card is made of, and light from behind comes through it a little.
  float edge = 1.0 - smoothstep(0.35, 0.8, abs(n.z * 0.0 + dot(n, normalize(cross(dFdx(vW), dFdy(vW)))))); vec4 a = tri(vW, n, 0.05), b = tri(vW, n, 0.6);
  col = vec3(0.92, 0.53, 0.035) * (0.86 + 0.20 * a.r + 0.14 * b.r); rough = 0.82; bump = b.r * 0.02 + a.r * 0.10; glow = col * 0.34;` });
registerSurface('wayInk', { flat: 0, uniforms: () => ({}), body: /* glsl */ `
  // The pen ran dry here and there, and the strokes overlap.
  vec4 a = tri(vW, n, 0.4); float stroke = 0.5 + 0.5 * sin(vS.y * 5.2 + a.r * 2.0); col = mix(vec3(0.012, 0.012, 0.016), vec3(0.055, 0.045, 0.030), smoothstep(0.55, 0.9, a.a * 0.6 + stroke * 0.4)); rough = 0.42;` });
registerSurface('wayCoaster', { flat: 0, uniforms: () => ({}), body: /* glsl */ `
  float r = length(vS); vec4 a = tri(vW, n, 0.12), b = tri(vW * vec3(1.0, 0.2, 1.0), n, 0.4); col = mix(vec3(0.40, 0.22, 0.10), vec3(0.62, 0.40, 0.20), 0.5 + 0.5 * sin(r * 5.0 + a.r * 5.0)) * (0.8 + 0.4 * b.r); rough = 0.5; bump = b.r * 0.02;` });
registerSurface('wayString', { flat: 0, uniforms: () => ({}), body: 'float twist = 0.5 + 0.5 * sin(vS.y * 9.0 + atan(n.x, n.z) * 2.0); col = mix(vec3(0.42, 0.32, 0.20), vec3(0.78, 0.68, 0.50), twist); rough = 0.95; bump = twist * 0.04;' });
for (const [kind, colour] of [['wayCard', 'vec3(1.0, 0.58, 0.04)'], ['wayInk', 'vec3(0.03)'], ['wayCoaster', 'vec3(0.5, 0.3, 0.14)'], ['wayString', 'vec3(0.6, 0.5, 0.34)']]) registerLight(kind, colour);

export function arrow() {
  // Hands do not cut straight, so no two edges run quite true.
  const card = ARROW.map(([x, y], i) => [x + 0.32 * Math.sin(i * 2.7), y + 0.30 * Math.cos(i * 1.9)]), room = inset(ARROW, 1.5), wobble = (p, k) => p.map(([x, y], i) => [x + 0.16 * Math.sin(i * 3.1 + k), y + 0.14 * Math.cos(i * 2.3 + k * 2)]);
  const tack = new THREE.LatheGeometry([[0.01, 1.5], [0.7, 1.42], [1.15, 1.1], [1.25, 0.72], [0.2, 0.62]].map((p) => new THREE.Vector2(...p)).reverse(), 24).rotateX(Math.PI / 2);
  return {
    meshes: [
      { kind: 'wayCard', geometry: piece([plate(card, null, 0.55, 0, 0.06)], 0.5) },
      { kind: 'wayInk', geometry: piece(chevrons(2.5, room).map((c, i) => plate(wobble(c, i), null, 0.05, 0.56, 0.01)), 0.5) },
      { kind: 'gold', geometry: piece([tack], 1.0) },
    ],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ gold: [plate(card, null, 0.55, 0)], iron: chevrons(2.5, room).map((c) => face(c, 0.62)) }) },
  };
}

export function stand() {
  const coaster = new THREE.LatheGeometry([[0.01, -0.8], [6.2, -0.8], [6.9, -0.3], [6.9, 0.4], [6.3, 0.9], [0.01, 0.9]].map((p) => new THREE.Vector2(...p)), 36).rotateX(Math.PI / 2).translate(0, 0, BACK + 1.2);
  const strings = [-1, 1].flatMap((s) => [rod(V(s * 5.4, 3.4, BACK + 0.6), V(s * 8.5, UP, BACK - 1), 0.17, 6), move(new THREE.TorusGeometry(0.55, 0.19, 6, 12), s * 5.4, 3.7, BACK + 0.6, 0.3, 0.6)]);
  return {
    meshes: [{ kind: 'wayCoaster', geometry: piece([coaster], 0.5) }, { kind: 'wayString', geometry: piece(strings, 1.2) }],
    geometry: block(9, 9, 1.6, 0.2).translate(0, 0, BACK + 1.2).toNonIndexed(),
    light: { kind: 'wayPlain', geometry: plain({ wood: [new THREE.CylinderGeometry(6.8, 6.8, 1.6, 14).rotateX(Math.PI / 2).translate(0, 0, BACK + 1.2)], rope: [-1, 1].map((s) => rod(V(s * 5.4, 3.4, BACK + 0.6), V(s * 8.5, UP, BACK - 1), 0.3, 3)) }) },
  };
}

export default { biome: 'home', arrow, stand, slim: 0, back: BACK, air: 9, scales: [1.1, 0.9] };
