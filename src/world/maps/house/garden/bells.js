import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { BELLS, landAt } from './plan.js';
import { lit } from './shade.js';
import { mouth } from './things.js';

// The bellflowers along the border. Each hangs from the tip of its stem and swings when somebody flies through it, and the
// small ones on the same stem tremble with it.
const TAU = Math.PI * 2, CUP = 0, CROWN = 1, HEART = 2;
export const TIPS = BELLS.map(([x, z], i) => [x, mouth(i)[1] + 25.6, z]);

function shape(full) {
  const pos = [], nor = [], own = [], index = [], n = full ? 30 : 15, some = (list) => (full ? list : list.filter((_, i) => i % 2 === 0 || i === list.length - 1)), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3();
  const grid = (rows, what) => { const base = pos.length / 3, h = rows.length - 1, w = rows[0].length - 1; rows.forEach((row, j) => row.forEach((p, i) => { a.fromArray(row[i < w ? i + 1 : 1]).sub(q.fromArray(row[i ? i - 1 : w - 1])); b.fromArray(rows[Math.min(h, j + 1)][i]).sub(q.fromArray(rows[Math.max(0, j - 1)][i])); a.cross(b).normalize(); pos.push(...p); nor.push(a.x, a.y, a.z); own.push(what, i / w, j / h); })); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = base + j * (w + 1) + i; index.push(c, c + 1, c + w + 2, c, c + w + 2, c + w + 1); } };
  const ring = (r, y, wave, sides = n) => Array.from({ length: sides + 1 }, (_, i) => { const t = (i / sides) * TAU, f = 1 + wave * Math.cos(t * 5); return [Math.cos(t) * r * f, y - wave * 0.8 * Math.cos(t * 5), Math.sin(t) * r * f]; });
  // From its crown down to five lobes that curl outwards.
  grid(some([[0.08, 0, 0], [0.40, -0.07, 0.01], [0.64, -0.26, 0.02], [0.76, -0.60, 0.03], [0.79, -0.98, 0.04], [0.86, -1.36, 0.06], [1.02, -1.70, 0.10], [1.30, -1.88, 0.17]]).map((r) => ring(...r)), CUP);
  if (full) grid([[0.02, 0.10, 0], [0.17, 0.06, 0.05], [0.30, -0.06, 0.40], [0.40, -0.24, 0.70]].map((r) => ring(...r, 20)), CROWN);
  grid([[0.055, -0.2], [0.05, -1.35], [0.13, -1.46], [0.15, -1.60], [0.02, -1.72]].map(([r, y]) => ring(r, y, 0, 6)), HEART);
  return { position: Float32Array.from(pos), normal: Float32Array.from(nor), aOwn: Float32Array.from(own), index: Uint16Array.from(index) };
}

const LOOK = {
  vertex: /* glsl */ `
    attribute vec3 aOwn; attribute vec4 iAt, iHow; uniform float uTime, uHit[${BELLS.length}]; varying vec3 vP, vN, vOwn; varying vec2 vHow;
    void main() {
      // It swings along the way you came, slower the bigger it is, and dies down.
      float age = uTime - uHit[int(iHow.y + 0.5)], big = iHow.w, ring = age > 0.0 && age < 6.0 ? exp(-age * 0.95) * sin(age * mix(12.0, 7.2, big)) * mix(0.30, 0.95, big) : 0.0, a = ring + 0.055 * sin(uTime * 1.25 + iHow.z * 9.0), e = 0.045 * sin(uTime * 0.93 + iHow.z * 23.0) + iHow.z * 0.5 * (1.0 - big) + ring * 0.2;
      vec3 p = position * iAt.w, n = normal; float c = cos(a), s = sin(a); p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y); c = cos(e); s = sin(e); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z);
      vP = iAt.xyz + p; vN = n; vOwn = aOwn; vHow = vec2(iHow.x, max(0.0, ring * ring * 1.6)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
    }`,
  fragment: /* glsl */ `
    varying vec3 vP, vN, vOwn; varying vec2 vHow;
    void main() {
      float far = distance(vP, cameraPosition); if (far < 13.0 && hash12(gl_FragCoord.xy) > (far - 5.0) / 8.0) discard;
      vec3 v = normalize(vP - cameraPosition), n = normalize(vN); float inside = step(0.0, dot(n, v)); if (inside > 0.5) n = -n; float down = vOwn.z, thin = 0.9; vec3 col;
      if (vOwn.x < 0.5) {
        col = vHow.x < 0.5 ? vec3(0.17, 0.10, 0.56) : vHow.x < 1.5 ? vec3(0.42, 0.13, 0.52) : vec3(0.12, 0.20, 0.66); col = mix(col, col * 1.5 + 0.06, smoothstep(0.25, 1.0, down));
        #ifndef LIGHT
          // Veins run from the crown to the rim, three to a lobe, with finer ones between, and it is freckled within.
          float lobe = abs(fract(vOwn.y * 15.0) - 0.5), rib = smoothstep(0.14, 0.03, lobe), fine = texture2D(tDetail, vec2(down * 0.12, vOwn.y * 0.9)).a; col *= (0.70 + 0.52 * fine) * (1.0 - 0.34 * rib); thin -= 0.4 * rib; n = normalize(n + (fine - 0.5) * 0.3);
          vec2 g = vec2(vOwn.y * 40.0, down * 12.0); col = mix(col, vec3(0.10, 0.02, 0.16), inside * smoothstep(0.30, 0.16, length(fract(g) - 0.5)) * step(0.55, hash12(floor(g))) * smoothstep(0.3, 0.6, down) * 0.7);
        #endif
      } else if (vOwn.x < 1.5) { col = vec3(0.13, 0.27, 0.06); thin = 0.5; } else { col = mix(vec3(0.62, 0.60, 0.34), vec3(0.92, 0.72, 0.16), smoothstep(0.3, 0.7, down)); thin = 0.2; }
      float sun = yardSun(vP + n * 0.6), open = mix(0.75, 0.30, inside); vec3 c = col * (SUN_E * max(dot(n, SUN_DIR), 0.0) * sun + skyLight(n, open)) / PI + col * vec3(1.2, 1.05, 1.1) * through(v, n, sun) * thin * 1.25 / PI;
      #ifndef LIGHT
        vec3 h = normalize(SUN_DIR - v); float facing = 1.0 - abs(dot(n, v)); c += SUN_E * sun * 0.02 * pow(max(dot(n, h), 0.0), 24.0) + skyLight(reflect(v, n), open) * 0.03 * facing * facing * (1.0 - inside);
      #endif
      // It glows for a moment when it rings.
      c += col * vec3(3.0, 2.4, 2.6) * vHow.y; gl_FragColor = vec4(air(c, vP), 1.0);
    }`,
};

export class Bells {
  constructor(level) {
    const at = [], how = [], shapes = this.shapes = [true, false].map((full) => { const g = new THREE.InstancedBufferGeometry(), s = made(`garden bell ${full}`, () => shape(full)); for (const [k, size] of [['position', 3], ['normal', 3], ['aOwn', 3]]) g.setAttribute(k, new THREE.BufferAttribute(s[k], size)); g.setIndex(new THREE.BufferAttribute(s.index, 1)); return g; });
    BELLS.forEach(([x, z, side], i) => {
      const y = landAt(x, z), [, tip] = TIPS[i], foot = side * 44; at.push(x, tip, z, 8.8); how.push(i % 3, i, (i * 0.37) % 1, 1);
      // The small ones stand along the stem.
      for (let j = 0; j < 7; j++) { const t = 0.28 + j * 0.095, a = j * 2.4 + i; at.push(x + Math.sin(a) * 6.4, y + (tip - 6 - y) * t, z + foot * (1.02 - 0.1 * t) + Math.cos(a) * 6.4, 4.7 - j * 0.34); how.push(i % 3, i, (a * 0.159) % 1, 0); }
    });
    const iAt = new THREE.InstancedBufferAttribute(Float32Array.from(at), 4), iHow = new THREE.InstancedBufferAttribute(Float32Array.from(how), 4), box = new THREE.Box3(), p = new THREE.Vector3(); for (let i = 0; i < at.length; i += 4) box.expandByPoint(p.set(at[i], at[i + 1], at[i + 2]));
    box.expandByScalar(16); for (const g of shapes) { g.setAttribute('iAt', iAt); g.setAttribute('iHow', iHow); g.instanceCount = at.length / 4; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); }
    this.hits = new Array(BELLS.length).fill(-99); this.mesh = new THREE.Mesh(shapes[0], lit({ ...LOOK, uniforms: { uHit: { value: this.hits }, uTime: { value: 0 } }, side: THREE.DoubleSide })); this.mesh.matrixAutoUpdate = false;
    this.pads = level.pads.map((pad, i) => ({ pad, i })).filter(({ pad }) => pad.kind === 'bell');
  }

  get material() { return this.mesh.material; }
  setQuality(q) { this.mesh.geometry = this.shapes[q.light ? 1 : 0]; const { material: m } = this; if (Boolean(m.defines.LIGHT) !== Boolean(q.light)) { if (q.light) m.defines.LIGHT = 1; else delete m.defines.LIGHT; m.needsUpdate = true; } }
  update(now, run) { this.material.uniforms.uTime.value = now; for (const { pad, i } of this.pads) this.hits[pad.note] = run.padAt?.[i] ?? -99; }
  dispose() { for (const g of this.shapes) g.dispose(); this.material.dispose(); }
}
