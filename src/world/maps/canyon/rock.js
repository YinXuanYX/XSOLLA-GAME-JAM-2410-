import * as THREE from 'three';
import { noise3, rng, smoothstep } from '../../../core/noise.js';

// A block that has come off a cliff: flat faces, corners knocked off.
export function rock(seed, detail = 2) {
  const r = rng(seed * 91), g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), cuts = Array.from({ length: 9 }, () => [new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.9, r() - 0.5).normalize(), 0.52 + 0.34 * r()]);
  const wide = 1.05 + 0.5 * r(), flat = 0.62 + 0.25 * r();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const [n, d] of cuts) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over * 0.92); }
    v.multiplyScalar(1 + 0.05 * noise3(v.x * 3 + seed, v.y * 3, v.z * 3));
    p.setXYZ(i, v.x * wide, v.y * flat, v.z);
  }
  g.computeVertexNormals(); g.deleteAttribute('uv');
  const c = new Uint8Array(p.count * 4); for (let i = 0; i < p.count; i++) c.set([150 + 100 * smoothstep(-0.6, 0.5, p.getY(i)), 255, 38, 0], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(c, 4, true));
  return g;
}
