import * as THREE from 'three';
import { clamp, lerp, noise3, ridged3, smoothstep, worley3 } from '../../../core/noise.js';
import { polygonize, smax, smin, ellipsoid, limb } from '../../setpieces/sculpt.js';
import { CHUTE, HEART, LAKE, MAW, MOUTH, chuteAt, ground, track } from './route.js';

const TAU = Math.PI * 2;
const indexed = (position, index, uv) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

// ---- the skin ----

const WEST = -540, EAST = 800, MID = 8, SOUTH = -1090, NORTH = -2650;

// The outside of the mountain between two rows, fine along the way people fly and coarse at the edges.
// It is open where you fly in and where you come out. uv.x is how close hot lava runs.
export function skin({ from = SOUTH, to = NORTH, across = 92, step = 5.6, rough = 1 } = {}) {
  const half = across / 2, rows = Math.max(2, Math.round((from - to) / step)), position = [], uv = [], index = [];
  const warp = (i) => { const u = i / half - 1, side = u < 0 ? MID - WEST : EAST - MID; return MID + Math.sign(u) * side * (0.20 * Math.abs(u) + 0.80 * Math.abs(u) ** 3); };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= across; i++) {
    const x = warp(i), z = lerp(from, to, j / rows), y = ground(x, z, rough);
    position.push(x, y, z);
    const river = Math.exp(-(((x - chuteAt(z)) / 19) ** 2)) * smoothstep(CHUTE.from + 90, CHUTE.from + 20, z) * smoothstep(CHUTE.to - 70, CHUTE.to, z), lip = smoothstep(66, 34, Math.hypot(x - MOUTH.x, z - MOUTH.z));
    uv.push(Math.max(river, lip * 0.8), 0);
  }
  const at = (k) => position.slice(k * 3, k * 3 + 3);
  const open = (a, b, c) => {
    const p = [at(a), at(b), at(c)], x = (p[0][0] + p[1][0] + p[2][0]) / 3, y = Math.min(p[0][1], p[1][1], p[2][1]), z = (p[0][2] + p[1][2] + p[2][2]) / 3;
    if (Math.max(p[0][1], p[1][1], p[2][1]) < LAKE - 5) return true;                                              // drowned
    if (Math.hypot(x - MOUTH.x, z - MOUTH.z) < MOUTH.lip - 1) return true;                                        // where you come out
    return Math.abs(x - MAW.x) < 40 && z < MAW.z + 14 && z > MAW.z - 30 && y < LAKE + 6;                          // where you go in
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < across; i++) {
    const a = j * (across + 1) + i, b = a + across + 1;
    for (const t of [[a, a + 1, b], [b, a + 1, b + 1]]) if (!open(...t)) index.push(...t);
  }
  return indexed(position, index, uv);
}

// ---- inside ----

// How wide the chamber and the shaft over it are at a height, and where their middle is.
const PROFILE = [[-46, 80], [-34, 82], [-8, 86], [18, 84], [44, 73], [68, 55], [92, 40], [120, 32.5], [160, 30], [280, 30.5], [306, 32], [318, 35], [326, 41]];
const wideAt = (y) => { let k = 1; while (k < PROFILE.length - 1 && PROFILE[k][0] < y) k++; const [y0, r0] = PROFILE[k - 1], [y1, r1] = PROFILE[k]; return lerp(r0, r1, smoothstep(y0, y1, y)); };
const middle = (y) => lerp(HEART.z, MOUTH.z, clamp((y - 60) / (MOUTH.y - 60), 0, 1));
export const DOOR = track.project(new THREE.Vector3(0, 9, -1718), 1880, 200, 200);   // where the throat opens into the chamber

// The chamber with the shaft on top of it, one bottle of rock seen from inside. uv.x is how hot a seam is, uv.y how much
// of the heat behind the wall shows.
export function bottle({ segs = 72, rows = 96, rough = 1 } = {}) {
  const position = [], uv = [], index = [], top = PROFILE.at(-1)[0], low = PROFILE[0][0], door = track.at(DOOR, new THREE.Vector3());
  for (let j = 0; j <= rows; j++) {
    const y = lerp(low, top, (j / rows) ** 1.12), wide = wideAt(y), z0 = middle(y);
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * TAU, c = Math.cos(a), s = Math.sin(a), x = c * wide, z = s * wide;
      const crag = ridged3(x * 0.045 + 7, y * 0.030, z * 0.045, 4) - 0.36, [d1, d2] = worley3(x * 0.055, y * 0.040, z * 0.055);
      // Every blast has left a ledge, and the seams between them still glow.
      const beat = y / 23 + 0.35 * noise3(c * 1.5, y * 0.02, s * 1.5), part = beat - Math.floor(beat), ledge = smoothstep(0.74, 0.97, part) * (1 - smoothstep(0.97, 1, part));
      const deep = rough * (crag * 9 + clamp((d2 - d1) * 1.4, 0, 1) * 2.6 - ledge * 4.6) * smoothstep(top + 2, top - 34, y);
      position.push(c * (wide + deep), y + rough * 2.4 * noise3(c * 3, y * 0.05, s * 3), z0 + s * (wide + deep));
      uv.push(rough ? 0.55 * Math.exp(-(((part - 0.70) / 0.09) ** 2)) * smoothstep(0.0, 0.35, noise3(c * 1.9 + 3, Math.floor(beat) * 1.7, s * 1.9)) : 0, smoothstep(20, 90, y) * smoothstep(-0.35, 0.25, noise3(c * 1.4, y * 0.013 + 4, s * 1.4)));
    }
  }
  const at = (k) => [position[k * 3], position[k * 3 + 1], position[k * 3 + 2]];
  for (let j = 0; j < rows; j++) for (let i = 0; i < segs; i++) {
    const a = j * segs + i, b = j * segs + ((i + 1) % segs), c = a + segs, d = b + segs, p = at(a), q = at(d);
    if (Math.hypot((p[0] + q[0]) / 2 - door.x, (p[1] + q[1]) / 2 - door.y - 4) < 33 && p[2] > HEART.z + 20) continue;
    index.push(a, b, c, b, d, c);
  }
  return indexed(position, index, uv);
}

// The points the throat's tube follows, a little above the line and on into the chamber.
export const throat = () => { const from = track.project(new THREE.Vector3(MAW.x, MAW.y, MAW.z), 1400, 300, 300) - 14, to = DOOR + 15; return Array.from({ length: 18 }, (_, i) => track.place(lerp(from, to, i / 17), 0, 5).clone()); };

// ---- the face ----

// A giant's head cut out of the mountain's foot, seen from +Z, y = 0 is the lake and z = 0 the plane of its teeth.
// You fly in between them. Both halves are the same, but time has been harder on one.
export const EYE = { x: 33, y: 103, z: 3 }, LIPS = { x: 47, y: 40, up: 37 };
export function face(cell) {
  const field = (x0, y, z) => {
    const s = x0 < 0 ? -1 : 1, x = Math.abs(x0);
    let d = ellipsoid(x, y - 84, z + 34, 76, 70, 52);                                                              // skull
    d = smin(d, ellipsoid(x - 40, y - 74, z + 4, 30, 21, 27), 20);                                                 // cheekbone
    d = smin(d, limb(x, y, z, 10, 119, 17, 58, 131, 0, 14, 9), 12);                                                // brow, drawn down to the nose
    d = smin(d, limb(x, y, z, 60, 72, -8, 50, 6, 8, 19, 17), 18);                                                  // jaw, down into the lake
    d = smin(d, limb(x, y, z, 50, 6, 8, 0, -15, 20, 17, 15), 14);                                                  // chin, just under the lava
    d = smin(d, limb(x, y, z, 0, 124, 14, 0, 82, 28, 10, 13), 10);                                                 // nose
    d = smin(d, limb(x, y, z, 0, 75, 22, 44, 70, 9, 9, 12), 8);                                                    // upper lip
    d = smin(d, limb(x, y, z, 0, 150, 6, 0, 178, -40, 13, 17), 16);                                                // crest
    d = smax(d, -ellipsoid(x - EYE.x, y - EYE.y - (x - EYE.x) * 0.28, z - 14, 17, 9.5, 23), 7);                     // eyes
    d = smax(d, -ellipsoid(x - 7, y - 84, z - 40, 5.5, 8, 15), 4);                                                 // nostrils
    d = smax(d, -limb(x, y, z, 62, 98, 20, 71, 44, 24, 6, 4), 8);                                                  // hollow of the cheek
    // The mouth goes right through.
    const m = Math.hypot(x / LIPS.x, (y - LIPS.y) / LIPS.up), hole = (m - 1) * LIPS.up;
    d = smax(d, -Math.max(hole, z - 70), 9);
    // Beds and breaks, then whatever has fallen off.
    const bed = Math.abs(((y * 0.064 + noise3(x0 * 0.02, y * 0.01, z * 0.02) * 0.9) % 1 + 1) % 1 - 0.5) * 2;
    d += smoothstep(0.80, 1, bed) * 1.9 + (ridged3(x0 * 0.035 + 4, y * 0.035, z * 0.035, 3) - 0.42) * -7.5 - noise3(x0 * 0.13, y * 0.13, z * 0.13) * 1.5;
    if (s > 0) d = smax(d, (x * 0.62 + (y - 150) * 0.70 - z * 0.25 - 14), 4);                                      // one horn's root has sheared away
    return d;
  };
  const { position, normal, index } = polygonize(field, [-104, -30, -92, 104, 190, 60], cell, 1.7);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}
// It weeps.
export const TEARS = [-1, 1].flatMap((s) => [{ at: [s * 38, 97, 13], dir: [s * 0.25, 0, 1], width: 7, thick: 1.9, speed: 2.2 }, { at: [s * 27, 94, 17], dir: [0, 0, 1], width: 3.6, thick: 1.2, speed: 1.6 }]);

// What stands round the mouth: { x, y, z } of the root, which way it points, how long and how thick.
export const TEETH = [1, -1].flatMap((up) => Array.from({ length: 11 }, (_, i) => {
  const k = i - 5, x = k * 8.2, edge = LIPS.up * Math.sqrt(1 - (x / LIPS.x) ** 2), fang = Math.abs(k) === 3 ? 1.75 : Math.abs(k) === 4 ? 1.15 : 1;
  return { x: x + (up > 0 ? 0 : 4.1 * Math.sign(k)), y: LIPS.y + up * (edge + 4), z: 11 - 0.0042 * x * x, up, long: (up > 0 ? 15 : 13) * fang * (0.9 + 0.2 * Math.abs(Math.sin(i * 4.7 + up))), fat: 3.6 * Math.sqrt(fang) };
})).filter(({ x, up }) => up > 0 || Math.abs(x) > 9);
export function teeth(sides = 12, steps = 7) {
  const position = [], index = [];
  for (const [n, { x, y, z, up, long, fat }] of TEETH.entries()) {
    const first = position.length / 3;
    for (let k = 0; k <= steps; k++) {
      const f = k / steps, r = fat * (1 - f) ** 0.72 * (1 + 0.10 * noise3(n, f * 4, 1)), bend = 5.5 * f * f;
      for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU, w = 1 + 0.12 * noise3(Math.cos(a) * 2 + n, f * 3, Math.sin(a) * 2); position.push(x * (1 - 0.05 * f) + Math.cos(a) * r * w, y - up * long * f, z - bend + Math.sin(a) * r * 1.25 * w); }
    }
    for (let k = 0; k < steps; k++) for (let i = 0; i < sides; i++) { const a = first + k * sides + i, b = first + k * sides + ((i + 1) % sides), c = a + sides, d = b + sides; up > 0 ? index.push(a, b, c, b, d, c) : index.push(a, c, b, b, c, d); }
  }
  return indexed(position, index);
}
