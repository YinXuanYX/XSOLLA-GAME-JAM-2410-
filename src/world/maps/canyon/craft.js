import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise3 } from '../../../core/noise.js';

// Things people brought here: stunt planes and balloons. Colours are stored as square roots, so dark ones keep steps.
const V2 = (x, y) => new THREE.Vector2(x, y);
export const paint = (g, colour, gloss = 0) => {
  const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, c = new Uint8Array(p.count * 4);
  for (let i = 0; i < p.count; i++) { const [r, gr, b] = typeof colour === 'function' ? colour(p.getX(i), p.getY(i), p.getZ(i)) : colour; c.set([Math.sqrt(r) * 255, Math.sqrt(gr) * 255, Math.sqrt(b) * 255, gloss * 255], i * 4); }
  for (const key of Object.keys(q.attributes)) if (!['position', 'normal'].includes(key)) q.deleteAttribute(key);
  q.setAttribute('color', new THREE.BufferAttribute(c, 4, true));
  return q;
};
const RED = [0.62, 0.030, 0.022], CREAM = [0.80, 0.68, 0.47], BLACK = [0.02, 0.02, 0.022], STEEL = [0.28, 0.28, 0.30], WOOD = [0.30, 0.15, 0.06], LEATHER = [0.16, 0.07, 0.03];

export const rod = (a, b, r, sides = 5) => { const d = new THREE.Vector3().subVectors(b, a), l = d.length(); return new THREE.CylinderGeometry(r, r, l, sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
export const P = (x, y, z) => new THREE.Vector3(x, y, z);

// A tapering limb that wanders off its way.
export function limb(from, way, length, r0, r1, seed, colour, sides = 7, steps = 6, wander = 0.26) {
  const pos = [], idx = [], at = from.clone(), d = way.clone().normalize(), u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, r = r0 + (r1 - r0) * t;
    u.set(0.31, 0.9, 0.27).cross(d).normalize(); v.crossVectors(d, u);
    for (let k = 0; k < sides; k++) { const a = (k / sides) * Math.PI * 2, w = r * (0.86 + 0.32 * noise3(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4, t * 5)); pos.push(at.x + (u.x * Math.cos(a) + v.x * Math.sin(a)) * w, at.y + (u.y * Math.cos(a) + v.y * Math.sin(a)) * w, at.z + (u.z * Math.cos(a) + v.z * Math.sin(a)) * w); }
    at.addScaledVector(d, length / steps);
    d.x += wander * noise3(seed, i * 0.9, 1); d.y += wander * noise3(seed, i * 0.9, 5); d.z += (wander - 0.26) * noise3(seed, i * 0.9, 9); d.normalize();
  }
  for (let i = 0; i < steps; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + ((k + 1) % sides); idx.push(a, b, a + sides, b, b + sides, a + sides); }
  pos.push(at.x, at.y, at.z); for (let k = 0; k < sides; k++) idx.push(steps * sides + k, steps * sides + ((k + 1) % sides), pos.length / 3 - 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return paint(g, colour, 0.12);
}

// A biplane, 13 m across, nose toward -Z. The propeller is left off: it only shows as a disc.
export function biplane() {
  const parts = [];
  // Body: rings from the cowling to the tail.
  const rings = [[-3.75, 0.52, 0.52], [-3.70, 0.86, 0.86], [-3.0, 0.98, 0.98], [-2.5, 0.90, 0.94], [-1.2, 0.80, 0.98], [0.4, 0.74, 0.98], [2.2, 0.55, 0.78], [4.2, 0.26, 0.46], [5.0, 0.08, 0.30]], sides = 14, pos = [], idx = [];
  for (const [z, w, h] of rings) for (let k = 0; k < sides; k++) { const a = (k / sides) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); pos.push(Math.sign(s) * Math.abs(s) ** 0.8 * w, Math.sign(c) * Math.abs(c) ** 0.8 * h * (c > 0 ? 1 : 0.9) + z * 0.03, z); }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + ((k + 1) % sides); idx.push(a, b, a + sides, b, b + sides, a + sides); }
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setIndex(idx); body.computeVertexNormals();
  parts.push(paint(body, (x, y, z) => (z < -2.95 ? STEEL : Math.abs(y - 0.12) < 0.16 && z > -2.4 ? CREAM : RED), 0.85));
  parts.push(paint(new THREE.CircleGeometry(0.80, 14).rotateY(Math.PI).translate(0, -0.1, -3.60), BLACK, 0.1));
  for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; parts.push(paint(rod(P(Math.sin(a) * 0.15, Math.cos(a) * 0.15 - 0.1, -3.72), P(Math.sin(a) * 0.72, Math.cos(a) * 0.72 - 0.1, -3.66), 0.13, 6), STEEL, 0.5)); }
  parts.push(paint(new THREE.SphereGeometry(0.24, 8, 6).scale(1, 1, 1.7).translate(0, -0.1, -4.0), CREAM, 0.9));
  // Wings: a rounded plank with a little belly, striped toward the tips like a sunburst.
  const wing = (span, chord, y, z, sweep = 0) => {
    const s = new THREE.Shape(), w = span / 2, c = chord / 2, r = chord * 0.45;
    s.moveTo(-w + r, -c); s.lineTo(w - r, -c); s.quadraticCurveTo(w, -c, w, 0); s.quadraticCurveTo(w, c, w - r * 1.4, c); s.lineTo(-w + r * 1.4, c); s.quadraticCurveTo(-w, c, -w, 0); s.quadraticCurveTo(-w, -c, -w + r, -c);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.10, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 2, curveSegments: 6, steps: 1 }).rotateX(Math.PI / 2).translate(0, y, z);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.abs(p.getX(i)) * sweep);
    return paint(tile(g), (x, yy, zz) => (Math.abs(x) > w * 0.90 || (Math.abs(x) > w * 0.34 && Math.sin((zz - z + chord * 0.8) / (Math.abs(x) + 1.4) * 21) > 0) ? RED : CREAM), 0.55);
  };
  parts.push(wing(13, 1.75, 1.75, -1.55, 0.03), wing(11.6, 1.6, -0.55, -0.85, 0.055), wing(4.4, 1.15, 0.45, 4.5));
  const fin = new THREE.Shape([V2(0, 0), V2(1.5, 0), V2(1.75, 1.2), V2(1.25, 1.75), V2(0.75, 1.55)]);
  parts.push(paint(new THREE.ExtrudeGeometry(fin, { depth: 0.10, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.05, 0.35, 3.55), (x, y) => (Math.floor(y * 2.6) % 2 ? CREAM : RED), 0.7));
  for (const s of [-1, 1]) {
    for (const x of [2.2, 4.9]) { parts.push(paint(rod(P(s * x, -0.45, -1.3), P(s * x * 1.02, 1.85, -2.0), 0.065), WOOD, 0.5), paint(rod(P(s * x, -0.45, -0.4), P(s * x * 1.02, 1.85, -1.1), 0.065), WOOD, 0.5)); }
    parts.push(paint(rod(P(s * 2.2, -0.45, -1.3), P(s * 4.95, 1.85, -1.6), 0.02, 3), STEEL, 0.3), paint(rod(P(s * 2.2, 1.8, -1.6), P(s * 4.9, -0.4, -1.0), 0.02, 3), STEEL, 0.3));
    parts.push(paint(rod(P(s * 0.45, 0.75, -2.1), P(s * 0.7, 1.75, -2.1), 0.05), STEEL, 0.4), paint(rod(P(s * 0.45, 0.8, -1.0), P(s * 0.7, 1.75, -1.0), 0.05), STEEL, 0.4));
    parts.push(paint(rod(P(s * 0.45, -0.8, -2.2), P(s * 1.05, -1.9, -2.4), 0.07), RED, 0.6), paint(new THREE.CylinderGeometry(0.46, 0.46, 0.20, 14).rotateZ(Math.PI / 2).translate(s * 1.1, -1.95, -2.4), BLACK, 0.2), paint(new THREE.CylinderGeometry(0.24, 0.24, 0.23, 10).rotateZ(Math.PI / 2).translate(s * 1.1, -1.95, -2.4), CREAM, 0.7));
  }
  // Two cockpits, someone in the back one with a scarf.
  for (const z of [-0.9, 0.7]) parts.push(paint(new THREE.TorusGeometry(0.42, 0.09, 5, 12).rotateX(Math.PI / 2).scale(1, 1, 1.25).translate(0, 0.98, z), LEATHER, 0.3), paint(new THREE.BoxGeometry(0.6, 0.34, 0.04).rotateX(-0.5).translate(0, 1.2, z - 0.55), [0.35, 0.42, 0.45], 1));
  parts.push(paint(new THREE.SphereGeometry(0.27, 10, 8).translate(0, 1.32, 0.75), LEATHER, 0.3), paint(new THREE.BoxGeometry(0.40, 0.12, 0.14).translate(0, 1.36, 0.52), BLACK, 1), paint(new THREE.SphereGeometry(0.36, 8, 6).scale(1.1, 0.7, 0.8).translate(0, 0.98, 0.78), LEATHER, 0.2));
  return mergeGeometries(parts);
}
// Cuts long triangles along x, so stripes painted on corners have corners to sit on.
function tile(g) {
  let list = [], p = (g.index ? g.toNonIndexed() : g).attributes.position;
  for (let i = 0; i < p.count; i += 3) list.push([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k)));
  for (let pass = 0; pass < 6; pass++) {
    const next = [];
    for (const t of list) {
      const d = [0, 1, 2].map((k) => t[k].distanceTo(t[(k + 1) % 3])), k = d.indexOf(Math.max(...d));
      if (d[k] < 0.75) { next.push(t); continue; }
      const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], m = a.clone().lerp(b, 0.5);
      next.push([a, m, c], [m, b, c]);
    }
    list = next;
  }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(list.flat().flatMap((v) => v.toArray()), 3)); q.computeVertexNormals();
  return q;
}

// Hot-air balloons, 21 m wide. Origin at the basket's floor.
const SILKS = [
  (gore, y) => (y > 0.80 ? [0.70, 0.05, 0.03] : Math.floor(gore / 2) % 2 ? [0.80, 0.42, 0.05] : [0.70, 0.05, 0.03]),
  (gore, y) => { const band = Math.floor(y * 9 + (gore % 4 < 2 ? 0 : 0.5)); return [[0.03, 0.22, 0.30], [0.82, 0.72, 0.52], [0.78, 0.26, 0.05]][((band % 3) + 3) % 3]; },
  (gore, y) => (Math.abs(((gore * 0.25 + y * 7) % 2) - 1) < 0.5 ? [0.16, 0.05, 0.22] : [0.86, 0.62, 0.20]),
];
export function balloon(kind) {
  const gores = 24, per = 3, rows = 22, R = 10.5, top = 31, pos = [], col = [], silk = SILKS[kind];
  const at = (i, j) => {
    // A ball from the crown to a third of the way under its middle, and from there a cone down to the mouth.
    const t = j / rows, a = (i / (gores * per)) * Math.PI * 2, fold = 1 + 0.045 * Math.abs(Math.sin((a * gores) / 2)) - 0.03, turn = -0.62 + ((t - 0.3) / 0.7) * (Math.PI / 2 + 0.62), k = t / 0.3;
    const r = t > 0.3 ? R * Math.cos(turn) : 1.7 + (R * Math.cos(-0.62) - 1.7) * (k * 1.12 - 0.12 * k * k), y = t > 0.3 ? top - R + R * Math.sin(turn) : 6.4 + (top - R - R * Math.sin(0.62) - 6.4) * k;
    return new THREE.Vector3(Math.cos(a) * r * fold, y, Math.sin(a) * r * fold);
  };
  const tri = (...v) => v.forEach((q) => pos.push(q.x, q.y, q.z));
  for (let i = 0; i < gores * per; i++) for (let j = 0; j < rows; j++) { const c = silk(Math.floor(i / per), (j + 0.5) / rows), a = at(i, j), b = at(i + 1, j), d = at(i, j + 1), e = at(i + 1, j + 1); tri(a, d, b); tri(b, d, e); for (let k = 0; k < 6; k++) col.push(Math.sqrt(c[0]) * 255, Math.sqrt(c[1]) * 255, Math.sqrt(c[2]) * 255, 255); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(col), 4, true));
  // Smooth across each gore, sharp at the seams.
  g.computeVertexNormals(); const nr = g.attributes.normal, seen = new Map(), key = (i) => `${Math.round(pos[i * 3] * 20)},${Math.round(pos[i * 3 + 1] * 20)},${Math.round(pos[i * 3 + 2] * 20)}`;
  for (let i = 0; i < nr.count; i++) { const k = key(i), s = seen.get(k) ?? new THREE.Vector3(); s.x += nr.getX(i); s.y += nr.getY(i); s.z += nr.getZ(i); seen.set(k, s); }
  for (let i = 0; i < nr.count; i++) { const s = seen.get(key(i)); const l = s.length() || 1; nr.setXYZ(i, s.x / l, s.y / l, s.z / l); }
  const rig = [paint(new THREE.BoxGeometry(2.3, 1.5, 2.3, 1, 1, 1).translate(0, 0.75, 0), WOOD, 0.1), paint(new THREE.TorusGeometry(1.35, 0.13, 5, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4).scale(1.05, 1, 1.05).translate(0, 1.5, 0), LEATHER, 0.3), paint(new THREE.CylinderGeometry(0.28, 0.35, 0.8, 8).translate(0, 3.3, 0), STEEL, 0.7)];
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rig.push(paint(rod(P(x * 1.05, 1.5, z * 1.05), P(x * 0.9, 3.3, z * 0.9), 0.06), STEEL, 0.4), paint(rod(P(x * 0.9, 3.3, z * 0.9), P(x * 1.2, 6.6, z * 1.2), 0.03, 3), BLACK, 0.2), paint(rod(P(x * 0.9, 3.3, z * 0.9), P(0, 3.3, 0), 0.05, 4), STEEL, 0.4));
  // Sandbags over the side.
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2; rig.push(paint(new THREE.SphereGeometry(0.24, 6, 5).scale(1, 1.5, 1).translate(Math.cos(a) * 1.32, 0.8, Math.sin(a) * 1.32), CREAM, 0)); }
  const frame = mergeGeometries(rig), hull = mergeGeometries([new THREE.SphereGeometry(R, 14, 10).scale(1, 1.02, 1).translate(0, 20.4, 0), new THREE.CylinderGeometry(R * 0.86, 1.9, 8.5, 12, 1, true).translate(0, 10.6, 0), new THREE.BoxGeometry(2.6, 1.8, 2.6).translate(0, 0.9, 0)].map((q) => { const w = q.toNonIndexed(); w.deleteAttribute('uv'); return w; }));
  return { meshes: [{ kind: 'silk', geometry: g }, { kind: 'enamel', geometry: frame }], geometry: hull, clearance: 11 };
}

// The camp on the start rock, round the middle of its floor: a plane at rest, banners, a windsock and what a stunt team
// leaves lying about. Racers stand within eight metres of the middle and set off toward -Z, so that side stays free.
export function camp() {
  const parts = [], solid = [], hold = (g) => { const q = g.index ? g.toNonIndexed() : g.clone(); for (const key of Object.keys(q.attributes)) if (key !== 'position') q.deleteAttribute(key); q.computeVertexNormals(); solid.push(q); };
  const put = (g, colour, gloss) => parts.push(paint(g, colour, gloss));
  const turn = new THREE.Matrix4().compose(P(15.5, 2.42, 9), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.10, 0.72, 0)), P(1, 1, 1));
  parts.push(biplane().applyMatrix4(turn));
  hold(new THREE.BoxGeometry(1.9, 2.0, 8.6).translate(0, 0, 0.6).applyMatrix4(turn)); hold(new THREE.BoxGeometry(12.6, 2.7, 1.8).translate(0, 0.6, -1.3).applyMatrix4(turn));
  put(rod(P(0, -0.1, -3.9), P(0, 2.2, -3.9), 0.10, 5).rotateZ(0.5).translate(0.4, 0, -0.2).applyMatrix4(turn), WOOD, 0.6);
  const teal = [0.02, 0.24, 0.25], cloth = (x, z, colour, k) => {
    // A long banner blown toward the drop, stiff with paint.
    const g = new THREE.PlaneGeometry(2.0, 6.4, 6, 14), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 1, v = 3.2 - p.getY(i); p.setXYZ(i, u * 0.97, 8.6 - v, 0.16 * u * Math.sin(v * 1.1 + u * 1.6 + k)); }
    g.computeVertexNormals();
    const back = g.clone().toNonIndexed(), q = back.attributes.position.array; for (let i = 0; i < q.length; i += 9) for (let a = 0; a < 3; a++) [q[i + a], q[i + 3 + a]] = [q[i + 3 + a], q[i + a]]; back.computeVertexNormals();
    for (const s of [g.toNonIndexed(), back]) {
      // Bands sit on whole rows of the weave, so their edges are straight.
      const y = s.attributes.position.array, row = (i) => Math.round((8.6 - (y[i * 9 + 1] + y[i * 9 + 4] + y[i * 9 + 7]) / 3) / (6.4 / 14) - 0.5);
      let at = 0;
      put(s.translate(x + 0.12, 0, z), () => { const r = row(Math.floor(at++ / 3)); return r === 2 || r === 3 || r === 5 || r === 11 ? CREAM : colour; }, 0.1);
    }
    put(rod(P(x, -0.4, z), P(x, 9.3, z), 0.11, 7), WOOD, 0.3); put(new THREE.SphereGeometry(0.22, 8, 6).translate(x, 9.4, z), [0.8, 0.5, 0.14], 0.9); put(rod(P(x, 8.7, z), P(x + 2.1, 8.7, z), 0.05, 5), WOOD, 0.3);
    hold(new THREE.CylinderGeometry(0.2, 0.2, 9.6, 6).translate(x, 4.6, z));
  };
  cloth(-13.5, -8, RED, 0); cloth(-16.5, 1, teal, 2); cloth(-15.5, 10, RED, 4); cloth(12.6, -9, teal, 1);
  // Windsock.
  const sock = new THREE.CylinderGeometry(0.62, 0.28, 3.6, 12, 6, true).rotateZ(Math.PI / 2 - 0.16).translate(-19 + 1.95, 11.1, 6), rings = (x) => (Math.floor((x + 19) * 1.4) % 2 ? CREAM : [0.82, 0.22, 0.03]);
  put(sock, (x) => rings(x), 0.05); put(rod(P(-19, -0.6, 6), P(-19, 11.9, 6), 0.12, 7), STEEL, 0.4); put(new THREE.TorusGeometry(0.62, 0.05, 5, 14).rotateY(Math.PI / 2).translate(-18.9, 11.4, 6), STEEL, 0.5); hold(new THREE.CylinderGeometry(0.2, 0.2, 12.5, 6).translate(-19, 5.6, 6));
  // Crates, drums, a pile of tyres, and rope from post to post along the edge.
  const crate = (x, z, s, a, y = 0) => { const g = () => new THREE.BoxGeometry(s, s * 0.82, s).rotateY(a).translate(x, y + s * 0.41, z); put(g(), [0.42, 0.26, 0.12], 0.05); hold(g()); for (const e of [-1, 1]) for (const f of [-1, 1]) put(new THREE.BoxGeometry(s * 0.12, s * 0.86, s * 0.12).translate(e * s * 0.47, s * 0.41, f * s * 0.47).rotateY(a).translate(x, y, z), WOOD, 0.1); };
  crate(-10.8, 12.5, 1.7, 0.3); crate(-12.9, 13.2, 1.5, 1.1); crate(-11.6, 12.9, 1.2, 0.7, 1.4); crate(6.4, 14.5, 1.6, 0.2);
  for (const [x, z, c] of [[8.4, 15.0, teal], [9.4, 14.2, teal], [8.6, 13.7, RED], [-8.6, 14.0, RED]]) { put(new THREE.CylinderGeometry(0.46, 0.46, 1.35, 14).translate(x, 0.68, z), (px, py) => (Math.abs(py - 0.45) < 0.05 || Math.abs(py - 0.92) < 0.05 ? STEEL : c), 0.5); hold(new THREE.CylinderGeometry(0.46, 0.46, 1.35, 8).translate(x, 0.68, z)); }
  for (let k = 0; k < 3; k++) put(new THREE.TorusGeometry(0.46, 0.17, 7, 16).rotateX(Math.PI / 2).translate(4.6 + 0.06 * k, 0.17 + k * 0.33, 15.2), BLACK, 0.15);
  const enamel = mergeGeometries(parts);
  return { meshes: [{ kind: 'enamel', geometry: enamel }], geometry: mergeGeometries(solid), clearance: 0 };
}
