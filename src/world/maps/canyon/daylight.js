import { Matrix3, Vector3 } from 'three';
import { clamp, lerp } from '../../../core/noise.js';
import { chunk, chunksOf, land } from './land.js';
import { mesaTop } from './mesa.js';
import { DAM_AT, MOUTH_AT, beside, gorge, wash } from './route.js';
import { made } from '../../../core/made.js';

// Late sun, low over the lake at the end of the run. Azimuth 0 is straight ahead at the start, positive to the right.
const AZIMUTH = 205, ELEVATION = 27;
const a = (AZIMUTH * Math.PI) / 180, e = (ELEVATION * Math.PI) / 180;
export const SUN = Float32Array.of(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));

// Works out once, when the map opens, how much sky and sun every point of the land gets and how much light the sunlit
// rock across from it throws back. The shadow map only reaches 150 m, and a canyon is lit mostly by its own walls.
const X0 = -720, Z0 = -1960, CELL = 4, NX = 380, NZ = 720;
const ROW = 6, COLUMN = 5;   // points in one patch of rock, for the light it throws
let tall = null;
export const lightLand = (placements) => (tall = made('canyon light', () => {
  tall = new Float32Array(NX * NZ).fill(-50);
  const mark = (x, y, z) => { const i = Math.floor((x - X0) / CELL), k = Math.floor((z - Z0) / CELL); if (i >= 0 && k >= 0 && i < NX && k < NZ && y > tall[k * NX + i]) tall[k * NX + i] = y; };
  for (const name of ['gorge', 'wash']) { const { pos, void1 } = land(name); for (let k = 0; k < void1.length; k++) if (!void1[k]) mark(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); }
  fill(mark);
  for (const name of ['gorge', 'wash']) light(land(name));
  for (const name of ['gorge', 'wash']) for (let i = 0; i < chunksOf(name); i++) for (const stride of [1, 2, 4]) paint(land(name), chunk(name, i, stride));
  // Stones that stand in one place only, and in the shade of the canyon for part of it.
  for (const { name, prefab, matrix } of placements) if (SINGLE.has(name)) for (const g of [prefab.meshes[0].geometry, prefab.far[0]]) if (name === 'portal') likeLand(g); else sunStone(g, matrix);
  return tall;
}));
const SINGLE = new Set(['jam0', 'jam1', 'jam2', 'portal', 'bridge1', 'bridge2', 'sunArch', 'overlook', 'delicate']);
function sunStone(g, matrix) {
  const p = new Vector3(), n = new Vector3(), turn = new Matrix3().getNormalMatrix(matrix), { position, normal, color } = g.attributes;
  for (let i = 0; i < position.count; i++) { p.fromBufferAttribute(position, i).applyMatrix4(matrix); n.fromBufferAttribute(normal, i).applyMatrix3(turn); color.array[i * 4 + 1] = byte(sunAt(p.x + n.x * 4, p.y + n.y * 4 + 0.5, p.z + n.z * 4)); }
  color.needsUpdate = true;
}

// The rock at the mouth of the slot takes its light from the closest points of the sheets it was cut from.
function likeLand(g) {
  const { position: { array: p, count: n }, color } = g.attributes;
  for (let i = 0; i < n; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], slot = color.array[i * 4 + 3] > 127, s = land(slot ? 'wash' : 'gorge'), { a, r } = beside(slot ? wash : gorge, x, z, slot ? MOUTH_AT - 200 : DAM_AT, slot ? MOUTH_AT + 30 : DAM_AT + 480);
    let c = 0, best = Infinity, at = 0;
    for (let hi = s.count - 1; c < hi - 1;) { const m = (c + hi) >> 1; if (s.along[m] <= a) c = m; else hi = m; }
    for (let j = r < 0 ? 0 : s.J; j <= (r < 0 ? s.J : s.wide - 1); j++) { const k = c * s.wide + j, d = (s.pos[k * 3] - x) ** 2 + (s.pos[k * 3 + 1] - y) ** 2 + (s.pos[k * 3 + 2] - z) ** 2; if (d < best) { best = d; at = k; } }
    color.array.set([byte(s.sky[at]), byte(s.sun[at]), byte(s.spill[at]), s.flow[at]], i * 4);
  }
  color.needsUpdate = true;
}

// The open mesa between the canyons, from its coarse mesh.
function fill(mark) {
  const p = mesaTop().attributes.position.array, idx = mesaTop().index.array;
  for (let t = 0; t < idx.length; t += 3) {
    const [i, j, k] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    if (Math.abs(p[i] - p[j]) + Math.abs(p[i + 2] - p[j + 2]) > 90) continue;
    for (let u = 0; u <= 1; u += 0.1) for (let v = 0; u + v <= 1; v += 0.1) { const w = 1 - u - v; mark(p[i] * w + p[j] * u + p[k] * v, p[i + 1] * w + p[j + 1] * u + p[k + 1] * v - 1.5, p[i + 2] * w + p[j + 2] * u + p[k + 2] * v); }
  }
}

const heightAt = (x, z) => {
  const u = clamp((x - X0) / CELL - 0.5, 0, NX - 1.001), v = clamp((z - Z0) / CELL - 0.5, 0, NZ - 1.001), i = Math.floor(u), k = Math.floor(v), c = k * NX + i;
  return lerp(lerp(tall[c], tall[c + 1], u - i), lerp(tall[c + NX], tall[c + NX + 1], u - i), v - k);
};
const flat = Math.hypot(SUN[0], SUN[2]);
export function sunAt(x, y, z) {
  let shine = 1;
  for (let t = 5; t < 420 && shine > 0; t += 4 + t * 0.06) {
    const high = y + (t * SUN[1]) / flat;
    if (high > 152) break;
    shine = Math.min(shine, clamp(0.5 + (high - heightAt(x + (SUN[0] / flat) * t, z + (SUN[2] / flat) * t)) / (2 + t * 0.05), 0, 1));
  }
  return shine;
}

function light(s) {
  const { pos, normal, count, wide } = s, n = count * wide, sky = new Float32Array(n), sun = new Float32Array(n), dist = new Float32Array(wide);
  for (let i = 0; i < count; i++) {
    const row = i * wide, mid = (row + s.J) * 3;
    // The canyon in cross-section: how high the rock stands to either hand.
    const ex = pos[(row + wide - 1) * 3] - pos[row * 3], ez = pos[(row + wide - 1) * 3 + 2] - pos[row * 3 + 2], l = Math.hypot(ex, ez) || 1;
    for (let j = 0; j < wide; j++) dist[j] = ((pos[(row + j) * 3] - pos[mid]) * ex + (pos[(row + j) * 3 + 2] - pos[mid + 2]) * ez) / l;
    for (let j = 0; j < wide; j++) {
      const k = (row + j) * 3, y = pos[k + 1];
      let left = -0.2, right = -0.2;
      for (let q = 0; q < wide; q += 2) {
        const dx = dist[q] - dist[j], dy = pos[(row + q) * 3 + 1] - y;
        if (dy <= 0 || Math.abs(q - j) < 3) continue;
        const rise = dy / (Math.abs(dx) + 0.6);
        if (dx < 0) left = Math.max(left, rise); else right = Math.max(right, rise);
      }
      const seen = 1 - (Math.atan(left) + Math.atan(right)) / Math.PI;
      // Hollows and cracks, from how far the points around stand out in front.
      let shut = 0;
      for (const [d, power] of [[1, 0.9], [3, 0.8], [7, 0.55]]) {
        const up = (row + Math.min(wide - 1, j + d)) * 3, down = (row + Math.max(0, j - d)) * 3, back = (Math.max(0, i - d) * wide + j) * 3, on = (Math.min(count - 1, i + d) * wide + j) * 3;
        let out = 0, span = 0;
        for (let x = 0; x < 3; x++) { out += ((pos[up + x] + pos[down + x] + pos[back + x] + pos[on + x]) / 4 - pos[k + x]) * normal[k + x]; span += Math.abs(pos[up + x] - pos[down + x]) + Math.abs(pos[on + x] - pos[back + x]); }
        shut += clamp((out / (span * 0.25 + 0.01)) * 2.2, -0.2, 1) * power;
      }
      sky[row + j] = clamp(seen * (0.62 + 0.38 * normal[k + 1]) * 1.25, 0.03, 1) * clamp(1 - shut * 0.62, 0.22, 1);
      sun[row + j] = sunAt(pos[k] + normal[k] * 3, y + normal[k + 1] * 3 + 0.5, pos[k + 2] + normal[k + 2] * 3);
    }
  }
  s.sky = sky; s.sun = sun; s.spill = spill(s);
}

// Light that sunlit stone throws on the stone across from it, gathered patch by patch, twice over.
function spill({ pos, normal, count, wide, sun, sky }) {
  const nc = Math.ceil(count / COLUMN), nr = Math.ceil(wide / ROW), n = nc * nr, c = new Float32Array(n * 3), m = new Float32Array(n * 3), area = new Float32Array(n), lit = new Float32Array(n);
  for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) {
    const at = i * nr + j; let w = 0;
    for (let q = i * COLUMN; q < Math.min(count, (i + 1) * COLUMN); q++) for (let r = j * ROW; r < Math.min(wide, (j + 1) * ROW); r++) {
      const k = q * wide + r, face = Math.max(0, normal[k * 3] * SUN[0] + normal[k * 3 + 1] * SUN[1] + normal[k * 3 + 2] * SUN[2]);
      for (let x = 0; x < 3; x++) { c[at * 3 + x] += pos[k * 3 + x]; m[at * 3 + x] += normal[k * 3 + x]; }
      lit[at] += sun[k] * face + sky[k] * 0.10; w++;
    }
    const l = Math.hypot(m[at * 3], m[at * 3 + 1], m[at * 3 + 2]) || 1;
    for (let x = 0; x < 3; x++) { c[at * 3 + x] /= w; m[at * 3 + x] /= l; }
    lit[at] /= w;
    const a = Math.min(count - 1, i * COLUMN) * wide + Math.min(wide - 1, j * ROW), b = Math.min(count - 1, (i + 1) * COLUMN) * wide + Math.min(wide - 1, j * ROW), d = Math.min(count - 1, i * COLUMN) * wide + Math.min(wide - 1, (j + 1) * ROW);
    area[at] = Math.min(900, Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]) * Math.hypot(pos[a * 3] - pos[d * 3], pos[a * 3 + 1] - pos[d * 3 + 1], pos[a * 3 + 2] - pos[d * 3 + 2]));
  }
  let from = lit, sum = new Float32Array(n);
  for (let pass = 0; pass < 2; pass++) {
    const got = new Float32Array(n);
    for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) {
      const at = i * nr + j; let g = 0;
      for (let q = Math.max(0, i - 7); q <= Math.min(nc - 1, i + 7); q++) for (let r = 0; r < nr; r++) {
        const o = q * nr + r;
        if (o === at || from[o] < 0.004) continue;
        const dx = c[o * 3] - c[at * 3], dy = c[o * 3 + 1] - c[at * 3 + 1], dz = c[o * 3 + 2] - c[at * 3 + 2], d2 = dx * dx + dy * dy + dz * dz + 30, d = Math.sqrt(d2);
        // Loose at the edges, because a patch stands for many small faces.
        const here = (dx * m[at * 3] + dy * m[at * 3 + 1] + dz * m[at * 3 + 2]) / d + 0.12, there = 0.12 - (dx * m[o * 3] + dy * m[o * 3 + 1] + dz * m[o * 3 + 2]) / d;
        if (here > 0 && there > 0) g += (from[o] * here * there * area[o]) / (Math.PI * d2);
      }
      got[at] = Math.min(1, g);
    }
    for (let k = 0; k < n; k++) { sum[k] += got[k]; got[k] *= 0.45; }
    from = got;
  }
  const out = new Float32Array(count * wide);
  for (let i = 0; i < count; i++) for (let j = 0; j < wide; j++) {
    const u = clamp((i + 0.5) / COLUMN - 0.5, 0, nc - 1.001), v = clamp((j + 0.5) / ROW - 0.5, 0, nr - 1.001), i0 = Math.floor(u), j0 = Math.floor(v), k = i0 * nr + j0;
    out[i * wide + j] = lerp(lerp(sum[k], sum[k + nr], u - i0), lerp(sum[k + 1], sum[k + nr + 1], u - i0), v - j0);
  }
  return out;
}

const byte = (v) => Math.round(clamp(v, 0, 1) * 255);
function paint(s, g) {
  const { source } = g.userData, c = g.attributes.color;
  for (let i = 0; i < source.length; i++) { const k = source[i]; c.array[i * 4] = byte(s.sky[k]); c.array[i * 4 + 1] = byte(s.sun[k]); c.array[i * 4 + 2] = byte(s.spill[k]); }
  c.needsUpdate = true;
}
