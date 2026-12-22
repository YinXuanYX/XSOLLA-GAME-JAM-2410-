import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface } from '../../../render/surfaces.js';
import { noise3, rng } from '../../setpieces/util.js';
import { BARS, bed } from './bay.js';
import { Carpenter, V } from './carpentry.js';
import { SINK } from './karst.js';
import { locate, track } from './route.js';
import { clamp } from './sdf.js';
import { barrel, basket, crate } from './village.js';

const at = (x, z, r, size, sink = 0) => new THREE.Matrix4().compose(V(x, bed(x, z) - sink, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r() * 6.283), V(size, size * (0.9 + 0.2 * r()), size));

// Plants that root in sand and shingle. Nothing tall within reach of the racing line.
export function beachPlants() {
  const r = rng(301), out = [], p = V(), pick = (...list) => list[Math.floor(r() * list.length)];
  for (const [s0, s1, r0, r1, w] of BARS) for (let n = 0; n < (s1 - s0) * 0.55; n++) {
    const t = r() * 1.2 - 0.1, s = s0 + (s1 - s0) * t, off = r0 + (r1 - r0) * clamp(t) + 5 * Math.sin(s * 0.045) + (r() - 0.5) * 2 * w;
    track.place(s, off, 0, p);
    if (bed(p.x, p.z) < 1.15) continue;
    const far = Math.abs(locate(p.x, p.z).r);
    if (far > 15 && r() < 0.30) out.push([pick('palmA', 'palmB', 'palmC'), at(p.x, p.z, r, 0.62 + 0.3 * r(), 0.3)]);
    else if (far > 7 && r() < 0.55) out.push([pick('bushA', 'bushB', 'fern', 'banana'), at(p.x, p.z, r, 0.35 + 0.45 * r(), 0.25)]);
    else if (r() < 0.25) out.push(['fern', at(p.x, p.z, r, 0.3 + 0.3 * r(), 0.1)]);
  }
  // A grove round the temple, open at the front.
  for (let n = 0; n < 210; n++) {
    const a = r() * 6.283, d = 0.62 + 0.36 * r(), x = Math.sin(a) * 60 * d, z = -2985 + Math.cos(a) * 86 * d;
    if (bed(x, z) < 1.0 || (Math.abs(x) < 33 && Math.abs(z + 2962) < 39) || (Math.abs(x) < 15 && z > -2935)) continue;
    const back = z < -3000;
    out.push([r() < 0.5 ? pick('palmA', 'palmB', 'palmC') : back && r() < 0.6 ? pick('treeA', 'treeB', 'treeC') : pick('bushA', 'bushB', 'banana', 'fern'), at(x, z, r, (back ? 1.0 : 0.75) + 0.35 * r(), 0.3)]);
  }
  // Ferns and young palms on the shingle under the falls.
  for (let n = 0; n < 190; n++) {
    const a = r() * 6.283, d = 74 + 21 * r(), x = SINK.x + Math.cos(a) * d, z = SINK.z - Math.sin(a) * d;
    if (bed(x, z) < 1.2 || (z > -1130 && x > 10)) continue;
    out.push([r() < 0.12 ? pick('palmA', 'palmC') : pick('fern', 'banana', 'bushA', 'fern', 'bushB'), at(x, z, r, 0.55 + 0.6 * r(), 0.2)]);
  }
  return out;
}

// Crown of the fig over the temple gate, and leaves on its limbs.
export const figCrown = () => {
  const r = rng(17), out = [];
  for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 1.5 + 8.5 * Math.sqrt(i / 26); out.push([i % 3 ? 'bushA' : 'bushB', new THREE.Matrix4().compose(V(10.8 + Math.cos(a) * d, 38.5 - d * 0.55 + r() * 2.5, -2991 + Math.sin(a) * d * 0.9), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r() * 6), V(2.1, 1.7, 2.1).multiplyScalar(0.85 + 0.5 * r()))]); }
  for (let i = 0; i < 14; i++) out.push([i % 2 ? 'vine' : 'root', new THREE.Matrix4().compose(V(10.8 + (r() - 0.5) * 15, 33 + r() * 3, -2990 + (r() - 0.3) * 9), new THREE.Quaternion(), V(1.1, 1.3, 1.1))]);
  return out;
};

function stone(r) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, o = r() * 90, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.72 + 0.42 * noise3(v.x * 1.4 + o, v.y * 1.4, v.z * 1.4) + 0.16 * noise3(v.x * 4 + o, v.y * 4, v.z * 4)); v.y *= 0.72; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [0.45 + 0.5 * clamp(p.getY(i) + 0.5), 0]).flat(), 2));
  g.setIndex(Array.from({ length: p.count }, (_, i) => i));
  return g;
}

// Driftwood, lost cargo and boulders along the sand. Only for looking at.
export class Flotsam {
  constructor() {
    const r = rng(77), c = new Carpenter(r), stones = Array.from({ length: 5 }, () => stone(r)), rocks = [], p = V();
    const spot = () => { const b = BARS[Math.floor(r() * BARS.length)], t = r(); track.place(b[0] + (b[1] - b[0]) * t, b[2] + (b[3] - b[2]) * t + 5 * Math.sin((b[0] + (b[1] - b[0]) * t) * 0.045) + (r() - 0.5) * 2.1 * b[4], 0, p); return bed(p.x, p.z); };
    for (let i = 0; i < 95; i++) {
      const y = spot();
      if (y < 0.1) continue;
      c.within(c.at(p.x, y + 0.1, p.z, r() * 6.28), () => {
        const kind = r();
        if (kind < 0.62) {
          const long = 2 + 6 * r() ** 2, trunk = Array.from({ length: 6 }, (_, k) => V((k / 5 - 0.5) * long, 0.12 + 0.25 * Math.sin(k * 1.3 + i) * (k / 5), 0.5 * Math.sin(k * 0.9 + i)));
          c.pole(trunk, (t) => 0.20 * (1 - 0.65 * t) * (0.6 + long * 0.09), 'wood', { sides: 7 });
          for (let k = 1; k < 5; k++) if (r() < 0.7) c.pole([trunk[k], V(trunk[k].x + 0.5 + r(), trunk[k].y + 0.5 * r() + 0.2, trunk[k].z + (r() - 0.5) * 2.2)], (t) => 0.07 * (1 - 0.8 * t), 'wood', { sides: 4 });
        } else if (kind < 0.76) crate(c, 0, -0.15, 0, 1); else if (kind < 0.88) c.within(c.at(0, 0.3, 0, 0, 1.45), () => barrel(c, 0, -0.4, 0, 1)); else basket(c, 0, -0.1, 0, 1);
      });
    }
    const put = (x, z, s, sink) => rocks.push(stones[Math.floor(r() * 5)].clone().applyMatrix4(at(x, z, r, s, sink)));
    for (let i = 0; i < 130; i++) { const y = spot(); if (y > -1.6) put(p.x, p.z, 0.25 + 1.3 * r() ** 3, 0.1); }
    for (let i = 0; i < 150; i++) { const a = r() * 6.283, d = 70 + 24 * r(); put(SINK.x + Math.cos(a) * d, SINK.z - Math.sin(a) * d, 0.5 + 2.6 * r() ** 3, 0.3); }
    this.root = new THREE.Group();
    this.root.add(new THREE.Mesh(c.build().meshes[0].geometry, surface('timber')), new THREE.Mesh(mergeGeometries(rocks), surface('karst')));
    for (const mesh of this.root.children) { mesh.receiveShadow = mesh.castShadow = true; mesh.matrixAutoUpdate = false; }
    for (const g of stones) g.dispose();
  }

  dispose() { for (const mesh of this.root.children) mesh.geometry.dispose(); }
}
