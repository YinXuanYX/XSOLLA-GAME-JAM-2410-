import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng, smoothstep } from '../../../core/noise.js';
import { TUBES } from './kit.js';
import { made } from '../../../core/made.js';

// The avenue a hundred metres under the race. It is a ribbon of strips along the course, and each strip shows
// its own column of one picture. The strips with cars slide along it, so traffic flows for one texture read.
const LONG = 96, COLUMNS = { roofs: [0, 120], shops: [120, 232], lanes: [232, 392], island: [392, 448], zebra: [448, 512] };
const SHOPS = [TUBES[3], TUBES[4], [1, 0.80, 0.55], TUBES[2], TUBES[3], TUBES[1], TUBES[4]];

const picture = (N) => made(`city street ${N}`, () => paint(N));
function paint(N) {
  const k = N / 512, sum = new Float32Array(N * N * 3), data = new Uint8Array(N * N * 4), grain = detailTexture().image.data, r = rng(1907);
  const noise = (x, y, c = 0) => grain[((y & 511) << 11) + ((x & 511) << 2) + c] / 255;
  // A soft blob of light, wrapped along the street and kept inside its own column. Sizes are for a picture 512 wide.
  const glow = ([from, to], x, y, rx, ry, c, power) => {
    for (let b = Math.floor((y - ry) * k); b <= (y + ry) * k; b++) for (let a = Math.max(from * k, Math.floor((x - rx) * k)); a < Math.min(to * k, (x + rx) * k); a++) {
      const d = ((a / k - x) / rx) ** 2 + ((b / k - y) / ry) ** 2;
      if (d >= 1) continue;
      const at = ((((b % N) + N) % N) * N + a) * 3, f = (1 - d) ** 2 * power;
      sum[at] += c[0] * f; sum[at + 1] += c[1] * f; sum[at + 2] += c[2] * f;
    }
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / k, v = y / k, n = noise(x, y), at = (y * N + x) * 3, wet = smoothstep(0.48, 0.62, noise(x * 2, y >> 1)), roof = u < 120;
    const base = roof ? 0.010 + 0.012 * n : 0.012 + 0.010 * wet, seam = roof && (v % 64 < 1.5 || Math.abs((u % 40) - 20) < 0.8) ? 0.3 : 1;
    sum[at] = base * 0.85 * seam; sum[at + 1] = base * seam; sum[at + 2] = base * 1.45 * seam;
    // White bars of the crossings, worn by tyres.
    if (u >= 448) { const bar = ((u - 448) / 64) * 14 % 1 < 0.55 && v % 512 < 24 ? 0.16 + 0.12 * n : 0; sum[at] += bar; sum[at + 1] += bar * 0.94; sum[at + 2] += bar * 0.86; }
  }
  // Skylights and plant on the low roofs at the edge.
  for (let i = 0; i < 26; i++) glow(COLUMNS.roofs, 8 + r() * 104, r() * 512, 3 + r() * 5, 4 + r() * 10, r() < 0.7 ? TUBES[4] : TUBES[2], 0.35 * r());
  // Shop fronts at the outer side of the pavement, the light they spill, and people as specks in it.
  for (let y = 0; y < 512; y += 13) {
    if (r() < 0.22) continue;
    const c = SHOPS[r.int(0, SHOPS.length - 1)], p = 0.5 + r() * 0.9;
    glow(COLUMNS.shops, 124, y + 6, 11, 7, c, p * 1.3); glow(COLUMNS.shops, 132, y + 6, 62, 15, c, p * 0.26);
  }
  for (let i = 0; i < 9; i++) { const y = i * 57 + 20; glow(COLUMNS.shops, 206, y, 26, 26, TUBES[4], 0.14); glow(COLUMNS.shops, 206, y, 4, 3, TUBES[4], 1.1); }
  for (let y = 0; y < N; y++) for (let x = Math.ceil(120 * k); x < 232 * k; x++) if (noise(x * 5, y * 5, 2) > 0.66 && noise(x, y, 1) > 0.42) for (let c = 0; c < 3; c++) sum[(y * N + x) * 3 + c] *= 0.45;
  // Headlights with their beams on the wet road, tail lights behind. Cars drive towards larger v.
  for (let lane = 0; lane < 4; lane++) for (let y = r() * 90; y < 512; y += (lane % 3 ? 60 : 110) + r() * 170) {
    const x = 232 + 20 + lane * 40;
    for (const s of [-7, 7]) { glow(COLUMNS.lanes, x + s, y + 11, 4.5, 5, [1, 0.88, 0.70], 1.9); glow(COLUMNS.lanes, x + s * 1.1, y + 25, 9, 20, [1, 0.80, 0.56], 0.42); glow(COLUMNS.lanes, x + s, y - 11, 4.5, 4, [1, 0.17, 0.03], 1.5); glow(COLUMNS.lanes, x + s, y - 24, 6, 18, [1, 0.15, 0.02], 0.30); }
  }
  for (let y = 0; y < 512; y += 64) { glow(COLUMNS.island, 420, y + 30, 26, 26, TUBES[4], 0.16); glow(COLUMNS.island, 420, y + 30, 5, 3.5, [1, 0.8, 0.55], 1.4); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, at = (y * N + x) * 3;
    for (let c = 0; c < 3; c++) data[i + c] = 255 * Math.sqrt(Math.min(1, sum[at + c] * 0.55));
    data[i + 3] = 255 * noise(x / k, y / k);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = N > 512 ? 8 : 2; t.needsUpdate = true;
  return t;
}

// from and to in metres across, the columns they show, and how fast they slide. uv v runs along the street.
const { roofs, shops, lanes, island, zebra } = COLUMNS, inset = ([a, b]) => [(a + 2) / 512, (b - 2) / 512], back = ([a, b]) => [b, a];
const STRIPS = [
  [-96, -58, roofs, 0], [-58, -26, back(roofs), 0], [-26, -16, shops, 0], [-16, -2.5, lanes, -1], [-2.5, 2.5, island, 0], [2.5, 16, lanes, 1], [16, 26, back(shops), 0], [26, 58, roofs, 0], [58, 96, back(roofs), 0],
];

export const ROAD = -124;
export class Street {
  constructor(track, light) {
    const pos = [], uv = [], slide = [], idx = [], STEP = 16, n = Math.ceil((track.length + 420) / STEP), p = new THREE.Vector3(), t = new THREE.Vector3();
    const rows = Array.from({ length: n + 1 }, (_, i) => {
      const s = -160 + i * STEP, c = Math.max(0, Math.min(track.length, s));
      track.at(c, p); track.tangent(c, t).setY(0).normalize(); p.addScaledVector(t, s - c);
      return { x: p.x, z: p.z, rx: -t.z, rz: t.x, s };
    });
    const strip = (a, b, [u0, u1], speed, y, list, v = (s) => s / LONG) => {
      const [p0, p1] = u0 < u1 ? inset([u0, u1]) : back(inset([u1, u0]));
      list.forEach((q, i) => {
        const at = pos.length / 3, flip = speed < 0 ? -1 : 1;
        for (const [x, u] of [[a, p0], [b, p1]]) { pos.push(q.x + q.rx * x, y, q.z + q.rz * x); uv.push(u, v(q.s) * flip); slide.push(speed ? 0.16 : 0, q.s); }
        if (i) idx.push(at - 2, at - 1, at + 1, at - 2, at + 1, at);
      });
    };
    for (const [a, b, col, speed] of STRIPS) strip(a, b, col, speed, ROAD, rows);
    for (let i = 4; i < n - 4; i += 9) {
      const q = rows[i], end = { ...q, x: q.x + q.rz * 4.4, z: q.z - q.rx * 4.4 };
      const v = [0.002, 0.046];
      for (const [a, b] of [[-16, -2.5], [2.5, 16]]) strip(a, b, zebra, 0, ROAD + 0.25, [{ ...q, s: 0 }, { ...end, s: 1 }], (s) => v[s]);
    }
    if (!light) {
      const at = pos.length / 3;
      for (const [x, z] of [[-3200, 2400], [3200, 2400], [3200, -5600], [-3200, -5600]]) { pos.push(x, ROAD - 1, z); uv.push(0.02, 0); slide.push(0, 0); }
      idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aSlide', new THREE.Float32BufferAttribute(slide, 2)); g.setIndex(idx);
    const uniforms = { ...ATMOS, tStreet: { value: picture(light ? 512 : 1024) }, tDetail: { value: detailTexture() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial(light ? {
      uniforms, side: THREE.DoubleSide,
      // Smog drifts over it in banks, thick or open once per corner and ragged by the picture's own noise.
      vertexShader: /* glsl */ `attribute vec2 aSlide; uniform sampler2D tDetail; uniform vec3 uClock, uHorizon; varying vec2 vUv; varying vec3 vSmog; varying float vOpen, vKeep;
        void main() { vUv = vec2(uv.x, uv.y - uClock.x * aSlide.x); float bank = textureLod(tDetail, position.xz * 0.0019 + uClock.x * 0.0006, 0.0).r, d = distance(cameraPosition, position);
          vKeep = exp(-d * 0.0030); vOpen = smoothstep(0.68, 0.46, bank); vSmog = mix(uHorizon, vec3(0.115, 0.060, 0.026), 0.62 * vKeep) * (0.65 + 0.7 * bank);
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vSmog; varying float vOpen, vKeep; uniform sampler2D tStreet;
        void main() { vec4 t = texture2D(tStreet, vUv); float open = clamp(vOpen * 1.7 - t.a * 0.7, 0.0, 1.0) * vKeep; gl_FragColor = vec4(mix(vSmog * (0.7 + 0.6 * t.a), t.rgb * t.rgb * 1.9, open), 1.0); }`,
    } : {
      uniforms, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 aSlide; uniform vec3 uClock; varying vec2 vUv; varying vec3 vW; void main() { vUv = vec2(uv.x, uv.y - uClock.x * aSlide.x); vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; uniform sampler2D tStreet, tDetail; ${SKY_GLSL}
        void main() { vec3 c = texture2D(tStreet, vUv).rgb; c *= c; vec3 v = vW - cameraPosition; float wet = texture2D(tDetail, vW.xz * 0.03).r;
          c = c * 3.4 + uHorizon * 0.5 * wet * pow(1.0 + normalize(v).y, 3.0); gl_FragColor = vec4(applyAir(c, cameraPosition, v), 1.0); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 780;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
