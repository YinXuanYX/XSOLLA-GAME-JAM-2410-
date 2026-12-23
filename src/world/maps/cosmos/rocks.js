import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, fbm3, noise3, ridged3, rng, smoothstep } from '../../../core/noise.js';

// Asteroids, cut the way a stone breaks: a few great flat faces, then chips along the edges, then craters. Each is about
// one metre in radius times `size`, stretched by `form`.
export const ROCKS = {
  slab: { seed: 3, size: 24, form: [1.25, 0.62, 1.0], cuts: 11, craters: 5 },
  tusk: { seed: 9, size: 23, form: [0.72, 1.55, 0.78], cuts: 13, craters: 4, veins: 1 },
  heart: { seed: 14, size: 27, form: [1.0, 0.92, 1.1], cuts: 15, craters: 7 },
  shard: { seed: 21, size: 15, form: [0.8, 1.2, 0.62], cuts: 9, craters: 2, veins: 1 },
  boulder: { seed: 33, size: 12, form: [1.1, 0.85, 0.95], cuts: 12, craters: 3 },
  titan: { seed: 47, size: 52, form: [1.15, 0.8, 1.05], cuts: 19, craters: 12, veins: 1 },
};

const _d = new Vector3();
function cutter({ seed, form, cuts, craters }) {
  const r = rng(seed * 101), planes = [], pits = [], o = seed * 7.3;
  // Faces spread evenly over the sphere, then nudged, so that no side is left round.
  for (let i = 0; i < cuts; i++) {
    const y = 1 - ((i + 0.5) / cuts) * 2, a = i * 2.39996 + r() * 0.9, q = Math.sqrt(1 - y * y);
    planes.push({ n: new Vector3(Math.cos(a) * q + r.range(-0.2, 0.2), y + r.range(-0.2, 0.2), Math.sin(a) * q + r.range(-0.2, 0.2)).normalize(), h: r.range(0.72, 0.98) });
  }
  for (let i = 0; i < craters; i++) pits.push({ n: new Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), w: r.range(0.16, 0.42), deep: r.range(0.05, 0.13) });
  // How far out the stone reaches in direction d.
  return (d) => {
    let reach = 1.16, second = 1.3;
    for (const { n, h } of planes) { const c = d.dot(n); if (c < 0.12) continue; const t = h / c; if (t < reach) { second = reach; reach = t; } else if (t < second) second = t; }
    // Where two faces meet the edge is worn and chipped.
    const edge = smoothstep(0.10, 0.0, second - reach);
    let k = reach - edge * (0.020 + 0.075 * Math.max(0, noise3(d.x * 7 + o, d.y * 7, d.z * 7)));
    k += 0.085 * fbm3(d.x * 2.1 + o, d.y * 2.1, d.z * 2.1, 3) + 0.050 * (ridged3(d.x * 3.2 + o, d.y * 3.2, d.z * 3.2, 3) - 0.45);
    for (const { n, w, deep } of pits) {
      const a = Math.acos(clamp(d.dot(n), -1, 1)) / w;
      if (a < 1.5) k += a < 1 ? -deep * (1 - a * a) : deep * 0.42 * smoothstep(1.5, 1.0, a);
    }
    return _d.set(d.x * form[0], d.y * form[1], d.z * form[2]).multiplyScalar(k);
  };
}

// `fine` is how often each edge of the first twenty triangles is split.
export function rock(name, fine) {
  const o = ROCKS[name], reach = cutter(o), ball = new IcosahedronGeometry(1, fine);
  ball.deleteAttribute('uv');
  ball.deleteAttribute('normal');
  const g = mergeVertices(ball, 1e-4), p = g.attributes.position, d = new Vector3();
  for (let i = 0; i < p.count; i++) { const q = reach(d.fromBufferAttribute(p, i).normalize()); p.setXYZ(i, q.x * o.size, q.y * o.size, q.z * o.size); }
  g.computeVertexNormals();
  return g;
}

// Crystal that broke out of a rock: hexagonal points in a bunch, joined into one geometry.
export function crystals(name) {
  const o = ROCKS[name], reach = cutter(o), r = rng(o.seed * 13), pos = [], quat = new Quaternion(), up = new Vector3(0, 1, 0), m = new Matrix4(), v = new Vector3();
  for (let b = 0; b < 4; b++) {
    const dir = new Vector3(r.range(-1, 1), r.range(-0.4, 1), r.range(-1, 1)).normalize(), foot = reach(dir).clone().multiplyScalar(o.size * 0.94);
    for (let i = 0; i < 7; i++) {
      const lean = dir.clone().add(new Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).multiplyScalar(i ? 0.55 : 0.1)).normalize(), h = o.size * (i ? r.range(0.10, 0.26) : 0.38), w = h * r.range(0.11, 0.17);
      m.compose(foot.clone().add(new Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).multiplyScalar(i ? o.size * 0.10 : 0)), quat.setFromUnitVectors(up, lean), new Vector3(1, 1, 1));
      const hex = (y, k) => Array.from({ length: 6 }, (_, j) => { const a = (j / 6) * Math.PI * 2; return v.set(Math.cos(a) * w * k, y, Math.sin(a) * w * k).applyMatrix4(m).toArray(); }), low = hex(-h * 0.2, 0.75), top = hex(h * 0.76, 1), tip = v.set(w * 0.2, h, 0).applyMatrix4(m).toArray();
      for (let j = 0; j < 6; j++) { const n = (j + 1) % 6; pos.push(...low[j], ...top[j], ...low[n], ...low[n], ...top[j], ...top[n], ...top[j], ...tip, ...top[n]); }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}
