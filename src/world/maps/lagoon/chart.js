import * as THREE from 'three';
import { CAVE, SINK } from './karst.js';
import { bed } from './bay.js';
import { locate } from './route.js';
import { clamp, smooth } from './sdf.js';
import { made } from '../../../core/made.js';

// The bay seen from above, for the water: how deep, how far from rock, how much sun and how much sky.
const X0 = -416, Z0 = -3328, WIDE = 832, LONG = 3584, STEP = 3.5;
export const AREA = [X0, Z0, 1 / WIDE, 1 / LONG];

export function drawChart(level) {
  const nx = Math.round(WIDE / STEP), nz = Math.round(LONG / STEP), n = nx * nz;
  const shore = new Float32Array(n).fill(1e4), tall = new Float32Array(n).fill(-50), depth = new Float32Array(n);
  const cell = (x, z) => { const i = Math.floor((x - X0) / STEP), k = Math.floor((z - Z0) / STEP); return i < 0 || k < 0 || i >= nx || k >= nz ? -1 : k * nx + i; };
  const seedX = new Float32Array(n), seedZ = new Float32Array(n);
  for (const { prefab, matrix } of level.placements) {
    if (/^shoal/.test(prefab.name)) continue;
    const pos = prefab.geometry.attributes.position.array, idx = prefab.geometry.index, world = new Float32Array(pos.length), e = matrix.elements;
    for (let i = 0; i < pos.length; i += 3) {
      const a = pos[i], b = pos[i + 1], c = pos[i + 2], x = world[i] = e[0] * a + e[4] * b + e[8] * c + e[12], y = world[i + 1] = e[1] * a + e[5] * b + e[9] * c + e[13], z = world[i + 2] = e[2] * a + e[6] * b + e[10] * c + e[14], q = cell(x, z);
      if (q >= 0 && y > tall[q]) tall[q] = y;
    }
    // Where each triangle crosses the waterline.
    const total = idx ? idx.count : pos.length / 3;
    for (let t = 0; t < total; t += 3) for (let e = 0; e < 3; e++) {
      const a = (idx ? idx.getX(t + e) : t + e) * 3, b = (idx ? idx.getX(t + (e + 1) % 3) : t + (e + 1) % 3) * 3, ya = world[a + 1], yb = world[b + 1];
      if ((ya < 0) === (yb < 0)) continue;
      const k = ya / (ya - yb), x = world[a] + (world[b] - world[a]) * k, z = world[a + 2] + (world[b + 2] - world[a + 2]) * k, c = cell(x, z);
      if (c >= 0) { shore[c] = 0; seedX[c] = x; seedZ[c] = z; }
    }
  }
  // Spread the distance to the nearest crossing, one sweep each way.
  const relax = (c, from, x, z) => {
    if (shore[from] > 9e3) return;
    const d = Math.hypot(seedX[from] - x, seedZ[from] - z);
    if (d < shore[c]) { shore[c] = d; seedX[c] = seedX[from]; seedZ[c] = seedZ[from]; }
  };
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = k * nx + i, x = X0 + (i + 0.5) * STEP, z = Z0 + (k + 0.5) * STEP;
    if (shore[c] === 0) shore[c] = Math.hypot(seedX[c] - x, seedZ[c] - z);
    if (i) relax(c, c - 1, x, z);
    if (k) { relax(c, c - nx, x, z); if (i) relax(c, c - nx - 1, x, z); if (i < nx - 1) relax(c, c - nx + 1, x, z); }
  }
  for (let k = nz - 1; k >= 0; k--) for (let i = nx - 1; i >= 0; i--) {
    const c = k * nx + i, x = X0 + (i + 0.5) * STEP, z = Z0 + (k + 0.5) * STEP;
    if (i < nx - 1) relax(c, c + 1, x, z);
    if (k < nz - 1) { relax(c, c + nx, x, z); if (i) relax(c, c + nx - 1, x, z); if (i < nx - 1) relax(c, c + nx + 1, x, z); }
  }
  // Every other point is measured. The rest are measured too where racers pass, and averaged elsewhere.
  const measure = (i, k) => floorAt(X0 + (i + 0.5) * STEP, Z0 + (k + 0.5) * STEP, shore[k * nx + i]);
  for (let k = 0; k < nz; k += 2) for (let i = 0; i < nx; i += 2) depth[k * nx + i] = measure(i, k);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    if (!(i & 1) && !(k & 1)) continue;
    const c = k * nx + i, i0 = i & ~1, k0 = k & ~1, i1 = i & 1 && i + 1 < nx ? i + 1 : i0, k1 = k & 1 && k + 1 < nz ? k + 1 : k0;
    const a = depth[k0 * nx + i0], b = depth[k0 * nx + i1], d = depth[k1 * nx + i0], e = depth[k1 * nx + i1];
    depth[c] = Math.max(a, b, d, e) > -3 && Math.abs(locate(X0 + i * STEP, Z0 + k * STEP).r) < 70 ? measure(i, k) : (a + b + d + e) / 4;
  }
  return { nx, nz, shore, tall, depth };
}

// The visible sea floor climbs a little round the foot of every rock.
export const floorAt = (x, z, rock) => Math.max(bed(x, z), -3.6 - Math.max(0, rock - 3) * 0.42);

export function sampleChart(chart, list, x, z) {
  const u = clamp((x - X0) / STEP - 0.5, 0, chart.nx - 1.001), v = clamp((z - Z0) / STEP - 0.5, 0, chart.nz - 1.001), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, c = k * chart.nx + i;
  return (list[c] * (1 - a) + list[c + 1] * a) * (1 - b) + (list[c + chart.nx] * (1 - a) + list[c + chart.nx + 1] * a) * b;
}

// Sun and open sky at the water, 0 to 1 each.
export function lightChart({ nx, nz, tall }, sun) {
  const lit = new Float32Array(nx * nz), open = new Float32Array(nx * nz), flat = Math.hypot(sun[0], sun[2]), dx = sun[0] / flat, dz = sun[2] / flat, rise = sun[1] / flat;
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = k * nx + i, x = X0 + (i + 0.5) * STEP, z = Z0 + (k + 0.5) * STEP;
    let shine = 1;
    for (let t = 5; t < 150 / rise && shine > 0; t += 4 + t * 0.05) {
      const a = Math.floor(i + (dx * t) / STEP), b = Math.floor(k + (dz * t) / STEP);
      if (a < 0 || b < 0 || a >= nx || b >= nz) break;
      shine = Math.min(shine, clamp(0.5 + (t * rise - tall[b * nx + a]) / (3 + t * 0.06)));
    }
    let sky = 1;
    if (z < -800 && z > SINK.z) {
      let off = 1e9;
      for (let j = 1; j < CAVE.length; j++) {
        const [ax, az] = CAVE[j - 1], ex = CAVE[j][0] - ax, ez = CAVE[j][1] - az, q = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez));
        off = Math.min(off, Math.hypot(x - ax - ex * q, z - az - ez * q));
      }
      sky = 1 - smooth(-822, -858, z) * smooth(-1130, -1100, z) * smooth(62, 50, off) * (Math.hypot(x - SINK.x, z - SINK.z) < 80 ? 0 : 1);
    }
    open[c] = sky;
    lit[c] = Math.min(shine, sky > 0.98 ? 1 : 0);
  }
  return { sun: lit, sky: open };
}

// R depth / 40, G distance to rock / 32, B sun, A sky.
export function chartTexture({ nx, nz, shore, depth }, lit) {
  const data = made('bay chart picture', () => {
    const out = new Uint8Array(nx * nz * 4);
    for (let c = 0; c < nx * nz; c++) { out[c * 4] = clamp(-depth[c] / 40) * 255; out[c * 4 + 1] = clamp(shore[c] / 32) * 255; out[c * 4 + 2] = lit.sun[c] * 255; out[c * 4 + 3] = lit.sky[c] * 255; }
    return out;
  });
  const t = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
