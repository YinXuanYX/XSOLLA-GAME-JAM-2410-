import * as THREE from 'three';
import { CAVE, SINK } from './karst.js';
import { bed } from './bay.js';
import { clamp, smooth } from './sdf.js';

// The bay seen from above, for the water: how deep, how far from rock, how much sun and how much sky.
const X0 = -416, Z0 = -3328, WIDE = 832, LONG = 3584, STEP = 3.5;
export const AREA = [X0, Z0, 1 / WIDE, 1 / LONG];

export function drawChart(level) {
  const nx = Math.round(WIDE / STEP), nz = Math.round(LONG / STEP), n = nx * nz;
  const shore = new Float32Array(n).fill(1e4), tall = new Float32Array(n).fill(-50), depth = new Float32Array(n);
  const p = new THREE.Vector3(), cell = (x, z) => { const i = Math.floor((x - X0) / STEP), k = Math.floor((z - Z0) / STEP); return i < 0 || k < 0 || i >= nx || k >= nz ? -1 : k * nx + i; };
  const seedX = new Float32Array(n), seedZ = new Float32Array(n);
  for (const { prefab, matrix } of level.placements) {
    if (/^shoal/.test(prefab.name)) continue;
    const pos = prefab.geometry.attributes.position, idx = prefab.geometry.index, world = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(matrix).toArray(world, i * 3);
      const c = cell(p.x, p.z);
      if (c >= 0 && p.y > tall[c]) tall[c] = p.y;
    }
    // Where each triangle crosses the waterline.
    const total = idx ? idx.count : pos.count;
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
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = k * nx + i;
    depth[c] = floorAt(X0 + (i + 0.5) * STEP, Z0 + (k + 0.5) * STEP, shore[c]);
  }
  return { nx, nz, shore, tall, depth };
}

// The visible sea floor climbs a little round the foot of every rock.
export const floorAt = (x, z, rock) => Math.max(bed(x, z), -3.6 - Math.max(0, rock - 3) * 0.42);

export function sampleChart(chart, list, x, z) {
  const u = clamp((x - X0) / STEP - 0.5, 0, chart.nx - 1.001), v = clamp((z - Z0) / STEP - 0.5, 0, chart.nz - 1.001), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k, c = k * chart.nx + i;
  return (list[c] * (1 - a) + list[c + 1] * a) * (1 - b) + (list[c + chart.nx] * (1 - a) + list[c + chart.nx + 1] * a) * b;
}

// R depth / 40, G distance to rock / 32, B sun reaching the water, A sky above it.
export function chartTexture({ nx, nz, shore, tall, depth }, sun) {
  const data = new Uint8Array(nx * nz * 4), flat = Math.hypot(sun[0], sun[2]), dx = sun[0] / flat, dz = sun[2] / flat, rise = sun[1] / flat;
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = k * nx + i, x = X0 + (i + 0.5) * STEP, z = Z0 + (k + 0.5) * STEP;
    let lit = 1;
    for (let t = 5; t < 150 / rise && lit > 0; t += 3.2 + t * 0.03) {
      const a = Math.floor(i + (dx * t) / STEP), b = Math.floor(k + (dz * t) / STEP);
      if (a < 0 || b < 0 || a >= nx || b >= nz) break;
      lit = Math.min(lit, clamp(0.5 + (t * rise - tall[b * nx + a]) / (3 + t * 0.06)));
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
    const at = c * 4;
    data[at] = clamp(-depth[c] / 40) * 255;
    data[at + 1] = clamp(shore[c] / 32) * 255;
    data[at + 2] = Math.min(lit, sky > 0.98 ? 1 : 0) * 255;
    data[at + 3] = sky * 255;
  }
  const t = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
