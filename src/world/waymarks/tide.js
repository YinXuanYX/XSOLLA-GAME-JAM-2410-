import * as THREE from 'three';
import { rng } from '../../core/noise.js';
import { block } from '../shapes.js';
import { inside } from '../signs.js';
import { Carpenter } from '../maps/lagoon/carpentry.js';
import { ARROW, V, chevrons, face, hull, inset, move, piece, plain, plate } from './kit.js';

// Azure Teeth: boat builders' work. Old planks painted orange like the fishing boats, cream chevrons nailed on top,
// lashed to two masts that stand in the water.
const TOP = 11.5, BELOW = 128, ROW = 1.32;

export function arrow() {
  const r = rng(77), planks = [];
  for (let y = -9.6 + ROW / 2; y < 9.6; y += ROW) {
    let from = null, to = null;
    for (let x = -13.6; x <= 13.6; x += 0.1) if (inside(ARROW, [x, y])) { from ??= x; to = x; }
    if (from === null || to - from < 0.8) continue;
    // Long rows are two boards that meet over a batten.
    const cuts = to - from > 13 ? [from, from + (to - from) * r.range(0.35, 0.65), to] : [from, to];
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i] + (i ? 0.05 : r.range(-0.35, 0.15)), b = cuts[i + 1] + (i === cuts.length - 2 ? r.range(-0.15, 0.35) : -0.05);
      planks.push(move(block(b - a, ROW - 0.07, 0.42, 0.07, 0.035, r() * 99), (a + b) / 2, y, r.range(-0.09, 0.09), r.range(-0.02, 0.02), 0, r.range(-0.004, 0.004)));
    }
  }
  const trim = chevrons(2.0, inset(ARROW, 1.5)).map((c) => plate(c, null, 0.26, 0.24, 0.06)), c = new Carpenter(rng(31));
  // Battens and rope behind and round the edge.
  for (const x of [-10.8, -4.2, 1.2]) c.beam(V(x, -4.5, -0.55), V(x, 4.5, -0.55), 0.8, 0.5, 'wood', { up: V(0, 0, 1) });
  c.beam(V(3.2, -8.6, -0.55), V(3.2, 8.6, -0.55), 0.8, 0.5, 'wood', { up: V(0, 0, 1) });
  c.beam(V(7.6, -4.2, -0.55), V(7.6, 4.2, -0.55), 0.7, 0.5, 'wood', { up: V(0, 0, 1) });
  const edge = inset(ARROW, -0.12);
  edge.forEach((p, i) => { const q = edge[(i + 1) % edge.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3.2)); for (let k = 0; k < n; k++) { const at = (t) => V(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, 0.30); c.rope(at(k / n), at((k + 1) / n), 0.03, 0.13, 5); c.pole([at(k / n).add(V(0, 0, -0.75)), at(k / n).add(V(0, 0, 0.16))], 0.17, 'wood', { sides: 6 }); } });
  const { meshes: [timber] } = c.build();
  return {
    meshes: [{ kind: 'wayPlank', geometry: piece(planks, 0.5) }, { kind: 'wayTrim', geometry: piece(trim, 0.5) }, timber],
    geometry: hull(),
    light: { kind: 'wayPlain', geometry: plain({ paint: [plate(ARROW, null, 0.9, -0.5)], cream: chevrons(2.0, inset(ARROW, 1.5)).map((p) => face(p, 0.55)) }) },
  };
}

export function stand() {
  const c = new Carpenter(rng(52)), masts = [-5.4, 5.4];
  for (const x of masts) {
    c.pole(Array.from({ length: 15 }, (_, i) => V(x + Math.sin(i * 0.9 + x) * 0.22, TOP + 1.2 - (i / 14) * (BELOW + TOP), -2.1 + Math.cos(i * 0.7) * 0.18)), (t) => 0.62 + 0.55 * t, 'wood', { sides: 10, solid: true });
    // Rope wound round the mast where the beams cross it.
    for (const y of [-3.4, 3.4, -13]) for (let k = -3; k <= 3; k++) c.pole(Array.from({ length: 13 }, (_, i) => V(x + Math.cos((i / 12) * Math.PI * 2) * 0.86, y + k * 0.21 + i * 0.016, -2.1 + Math.sin((i / 12) * Math.PI * 2) * 0.86)), 0.12, 'rope', { sides: 5 });
  }
  for (const y of [-3.4, 3.4]) c.beam(V(-8.6, y, -1.15), V(8.6, y + 0.2, -1.15), 0.9, 0.55, 'wood', { up: V(0, 0, 1) });
  c.beam(V(-7.4, -13, -2.9), V(7.4, -12.7, -2.9), 0.8, 0.55, 'wood', { up: V(0, 0, 1) });
  c.pole([V(-5.4, -13, -2.6), V(5.4, -3.4, -2.6)], 0.24, 'bamboo'); c.pole([V(5.4, -13, -3.0), V(-5.4, -3.4, -3.0)], 0.24, 'bamboo');
  // A line of signal flags between the mastheads, and glass floats in their nets.
  const line = (t) => V(-5.4 + 10.8 * t, TOP + 0.6 - 7.2 * t * (1 - t), -2.1);
  c.rope(line(0), line(1), 0.165, 0.07, 14);
  for (let i = 0; i < 7; i++) { const p = line((i + 0.7) / 7.4), k = 0.25 * Math.sin(i * 2.1); c.sheet(4, 2, (u, v) => V(p.x + (u - 0.5) * 1.05 * (1 - 0.75 * v), p.y - v * 1.9, p.z + k * v + 0.18 * Math.sin(v * 5 + i)), { stuff: 'paint', board: [3, 1, 4, 2, 1, 3, 4][i] }); }
  for (const [x, y, l] of [[-7.8, -3.6, 3.2], [-6.9, -3.6, 4.6], [7.9, -3.4, 2.6], [7.0, -3.4, 4.2]]) { c.rope(V(x, y, -1.1), V(x, y - l, -1.1), 0, 0.05, 2); c.within(c.at(x, y - l - 0.6, -1.1), () => { c.lathe([[0.04, -0.66], [0.38, -0.54], [0.64, -0.2], [0.66, 0.12], [0.44, 0.5], [0.06, 0.66]], 14, 'glass'); for (let k = 0; k < 5; k++) c.pole(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI, b = (k / 5) * Math.PI * 2; return V(Math.sin(a) * Math.cos(b) * 0.70, Math.cos(a) * 0.70, Math.sin(a) * Math.sin(b) * 0.70); }), 0.035, 'rope', { sides: 3 }); }); }
  const { meshes, geometry } = c.build();
  return {
    meshes, geometry,
    light: { kind: 'wayPlain', geometry: plain({ wood: [...masts.map((x) => new THREE.CylinderGeometry(0.62, 1.15, BELOW + TOP, 6).translate(x, (TOP - BELOW) / 2 + 1, -2.1)), ...[-3.4, 3.4, -13].map((y) => move(new THREE.BoxGeometry(17, 0.9, 0.5), 0, y, -1.2))] }) },
  };
}

export default { biome: 'tide', arrow, stand, slim: 7, back: -2.1 };
