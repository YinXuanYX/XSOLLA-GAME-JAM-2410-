import { BufferAttribute, BufferGeometry } from 'three';
import { clamp, fbm3, lerp, noise3, ridged3, smoothstep } from '../../../core/noise.js';
import { BUTTE, DAM_AT, DIVE_AT, FINISH_AT, MESA, MOUTH_AT, beside, gorge, wash } from './route.js';

// The ground of the whole map. Each canyon is one sheet of points: columns along its axis, rows from the bed up the
// wall and out over the mesa. That keeps cliffs sharp, lets walls hang over, and costs one evaluation per point.

const hash = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
// Straight between corners, the way a cliff breaks along its joints. -1 to 1.
const facets = (a, cell, k) => {
  const q = a / cell + 0.33 * Math.sin((a / cell) * 1.7 + k), i = Math.floor(q);
  return lerp(hash(i, k), hash(i + 1, k), q - i) * 2 - 1;
};
// A value that changes along an axis: [[metres, value], ...].
const keys = (list) => (a) => {
  if (a <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (a < list[i][0]) return lerp(list[i - 1][1], list[i][1], smoothstep(list[i - 1][0], list[i][0], a));
  return list.at(-1)[1];
};

// Top of the mesa: sand with domes of bare rock standing out of it.
export function mesaAt(x, z) {
  const dome = Math.max(0, fbm3(x * 0.011, 4.7, z * 0.011, 3) - 0.02);
  return MESA + fbm3(x * 0.0042, 1.3, z * 0.0042, 3) * 7 + dome * 17 + noise3(x * 0.05, 8.8, z * 0.05) * 0.7;
}

// ---- The gorge ----
// Half the width between the feet of the walls.
const gorgeWidth = keys([
  [0, 190], [DAM_AT - 60, 128], [DAM_AT, 116], [DAM_AT + 130, 128], [DAM_AT + 230, 112], [DAM_AT + 330, 70], [DAM_AT + 470, 58], [1180, 62], [1330, 70], [1560, 60],
  [1700, 54], [1880, 50], [2010, 46], [2130, 50], [2260, 62], [FINISH_AT, 74], [FINISH_AT + 90, 120], [FINISH_AT + 330, 460], [FINISH_AT + 700, 620],
]);
const riverWidth = keys([[0, 180], [DAM_AT - 5, 118], [DAM_AT + 6, 60], [DAM_AT + 150, 46], [DAM_AT + 330, 34], [1300, 40], [1700, 30], [2010, 29], [FINISH_AT, 44], [FINISH_AT + 90, 96], [FINISH_AT + 330, 440], [FINISH_AT + 700, 600]]);
// How high the walls stand, as a share of the mesa. Past the finish they sink into the lake.
const gorgeRise = keys([[0, 1], [FINISH_AT + 60, 1], [FINISH_AT + 420, 0.62], [FINISH_AT + 700, 0.3]]);
export const RIVER = { width: riverWidth, wall: gorgeWidth };

// Great arched hollows where the lower stone has fallen away: metres along, side, half width, floor, height, depth.
export const ALCOVES = [
  { a: DAM_AT + 262, side: -1, w: 34, y: 52, h: 40, d: 15 }, { a: 1010, side: 1, w: 26, y: 50, h: 44, d: 13 }, { a: 1205, side: -1, w: 30, y: 50, h: 38, d: 14 }, { a: 1455, side: -1, w: 38, y: 48, h: 44, d: 17 },
  { a: 1762, side: -1, w: 62, y: 34, h: 40, d: 30 }, { a: 1905, side: 1, w: 26, y: 54, h: 40, d: 13 }, { a: 2092, side: 1, w: 34, y: 50, h: 42, d: 16 }, { a: 2210, side: -1, w: 28, y: 52, h: 36, d: 13 },
];

function bend(axis, a) {
  const i = clamp(Math.round(a / axis.step), 14, axis.tangents.length - 15), p = axis.tangents[i - 14], q = axis.tangents[i + 14];
  return (p.x * q.z - p.z * q.x) / (28 * axis.step); // Positive when the axis turns right.
}
// Inside a bend the columns run together. They must never cross.
const inward = (out, k) => {
  if (k <= 0) return out;
  const r = 1 / k, free = r * 0.62;
  return out < free ? out : free + r * 0.33 * (1 - Math.exp(-(out - free) / (r * 0.33)));
};

// An even number of rows, so that every fourth one still meets in the middle and at both edges.
const GORGE_ROWS = [
  ...spread('bed', 5, 0), ...spread('bank', 7), ...spread('low', 14), ...spread('bench', 4), ...spread('high', 23), ...spread('rim', 4), ...spread('top', 7),
];
function spread(name, n, from = 1) { return Array.from({ length: n + (from ? 0 : 1) }, (_, i) => [name, (i + from) / n]); }

// Joints: the few deep clefts a cliff has split along. How far into one a place is, 0 to 1, and how wide it opens.
const joint = (a, cell, wide, k) => {
  const i = Math.round(a / cell), at = (i + (hash(i, k) - 0.5) * 0.7) * cell, u = (a - at) / (wide * (0.6 + 0.9 * hash(i, k + 3)));
  return hash(i, k + 7) < 0.25 ? 0 : Math.exp(-(u * u));
};

const section = { a: NaN, side: 0, foot: 0, low: 0, bench: 0, wall: 0, rim: 0 };
// What one side of the gorge is like at a place along it. Whole columns ask for the same one.
function gorgeSection(a, side) {
  if (section.a === a && section.side === side) return section;
  section.a = a; section.side = side; section.rim = NaN;
  const o = side * 7.3 + 20, wide = gorgeWidth(a), open = smoothstep(FINISH_AT + 40, FINISH_AT + 260, a), plan = (ridged3(a / 165 + o, 3.1, o, 2) - 0.46) * 46 + facets(a, 58, o) * 8;
  section.wall = wide + Math.max(plan, -13) * lerp(1, 2, open) * smoothstep(DAM_AT + 24, DAM_AT + 90, a);
  // Broken rock piles up in a fan below every cleft.
  section.foot = 8 + 5 * noise3(a / 62, o, 1.5) + 9 * Math.max(0, noise3(a / 120, o, 9.5)) + 13 * joint(a, 88, 20, o);
  section.low = 46 + 17 * noise3(a / 210, o, 4.4) + 6 * noise3(a / 70, o, 2.4);
  section.bench = 2 + 30 * Math.max(0, noise3(a / 105, o, 6.1) + 0.10);
  return section;
}

const point = { x: 0, y: 0, z: 0, flow: 0 };
const gorgeRow = (a, side, name, t, frame) => {
  const s = gorgeSection(a, side), o = side * 7.3 + 20, river = Math.min(riverWidth(a) + 5 * noise3(a / 44, o, 2.2), s.wall - 5), rise = gorgeRise(a), k = frame.bend * side;
  const place = (out, y) => { const r = inward(out, k) * side; point.x = frame.x + frame.rx * r; point.z = frame.z + frame.rz * r; point.y = y; point.flow = 0; };
  if (name === 'bed') { place(river * t, -5.5 * (1 - t ** 3) - 0.4); point.y += t > 0.99 ? 0 : noise3(point.x * 0.06, 2, point.z * 0.06); return point; }
  if (name === 'bank') {
    place(lerp(river, s.wall, t), 0);
    // Sand by the water, then a slope of broken rock leaning on the cliff.
    point.y = lerp(-0.4, 1.6, smoothstep(0, 0.2, t)) + (s.foot - 1.6) * smoothstep(0.32, 1, t) ** 1.25 + (noise3(point.x * 0.09, 5, point.z * 0.09) * 1.3 + noise3(point.x * 0.3, 7, point.z * 0.3) * 0.5) * smoothstep(0.1, 0.5, t);
    return point;
  }
  if (s.rim !== s.rim) { place(s.wall, 0); s.rim = lerp(8, mesaAt(point.x, point.z) - 5, rise); }
  const { rim } = s, low = Math.min(s.low, rim * 0.6);
  let out = 0, y = 0;
  if (name === 'low') {
    // Thin hard beds with soft ones between them: a stair of small ledges.
    y = lerp(s.foot, low, t);
    const q = y / 8.5 + 0.5 * noise3(a / 80, o, 3), i = Math.floor(q), f = q - i;
    out = s.wall + (t * 7) + (smoothstep(0.7, 1, f) + i) * 0.9 - s.foot / 9 + facets(a, 23, i + o * 3) * 1.9 + facets(a, 9, i * 3 + o) * 1.0 + joint(a, 88, 5, o) * 5 * t;
  } else {
    const back = s.wall + 7 + 4.2 + s.bench;
    if (name === 'bench') { y = low + 2.2 * t; out = lerp(s.wall + 11.2, back, t); }
    else if (name === 'high') {
      y = lerp(low + 2.2, rim, t);
      const tall = facets(a, 37, o) * 5.2, half = facets(a, 17, o + (y > low + 26 + 7 * facets(a, 41, o + 2) ? 5 : 9)) * 2.3, chip = facets(a, 7.5, o + Math.floor(y / 13 + noise3(a / 30, o, 0) * 0.8) * 3) * 0.9;
      const cleft = joint(a, 88, 3.6, o) * 11 + joint(a, 39, 1.9, o + 11) * 4.5;
      // A few hard beds stand out as brows, and what is under them has crumbled back.
      const q = y / 17 + noise3(a / 70, o, 7) * 0.7, f = q - Math.floor(q), brow = (f > 0.82 ? smoothstep(0.82, 0.88, f) * -1.7 : 0.9 * f) * (0.4 + 0.9 * hash(Math.floor(q), o));
      out = back + (y - low) * 0.055 + (tall + half + chip + brow + cleft) * smoothstep(-0.05, 0.12, t);
    } else {
      const edge = back + (rim - low) * 0.055 + (facets(a, 37, o) * 5.2 + facets(a, 17, o + 5) * 2.3 + joint(a, 88, 3.6, o) * 11) * (name === 'rim' ? 1 - 0.5 * t : 0.5 * (1 - t));
      if (name === 'rim') { out = edge + 9 * t; y = rim + 5 * Math.sin((t * Math.PI) / 2); }
      else { out = edge + 9 + 62 * t; place(out, 0); y = lerp(8, mesaAt(point.x, point.z), rise) * (1 - 0.6 * smoothstep(0.35, 1, 1 - rise)) - 7 * smoothstep(0.72, 1, t); }
    }
  }
  for (const h of ALCOVES) {
    if (h.side !== side || Math.abs(a - h.a) > h.w * 1.3 || (name !== 'high' && name !== 'low' && name !== 'bench')) continue;
    const u = (a - h.a) / h.w, v = y < h.y ? (y - h.y) / 5 : (y - h.y) / h.h, q = u * u * (0.9 + 0.1 * u * u) + v * v;
    // The roof comes back quickly, so it hangs over the floor.
    if (q < 1) out += h.d * smoothstep(1, 0.55, q);
  }
  place(out, y);
  if (name === 'high' || name === 'low') {
    const rough = fbm3(point.x * 0.075, y * 0.045, point.z * 0.075, 3) * 4.2 + noise3(point.x * 0.31, y * 0.2, point.z * 0.31) * 0.55;
    place(out + rough + 0.7 * noise3(3, y * 0.42 + a * 0.004, o), y);
  }
  return point;
};

// ---- The wash: open ground that sinks into a slot ----
const washDepth = keys([[0, 0], [DIVE_AT - 110, 1], [DIVE_AT - 20, 16], [DIVE_AT + 60, 42], [DIVE_AT + 130, 57], [MOUTH_AT, 60], [MOUTH_AT + 80, 60]]);
const slotAmount = (a) => smoothstep(DIVE_AT - 90, DIVE_AT + 70, a);
export const washFloor = (a) => MESA - washDepth(a);
const WASH_ROWS = [...spread('floor', 8, 0), ...spread('wall', 33), ...spread('rim', 4), ...spread('top', 13)];
const WASH_J = WASH_ROWS.length - 1;

// The water that cut the slot swung from side to side as it went down, so both walls lean the same way at any height.
const swing = (a, t) => (5.5 * Math.sin(a * 0.041 + t * 2.6) + 3.5 * Math.sin(a * 0.093 - t * 3.4 + 1)) * smoothstep(0.05, 0.4, t) * smoothstep(1.08, 0.8, t);
const slotWidth = (a, side, t) => {
  const mouth = smoothstep(MOUTH_AT - 90, MOUTH_AT, a), belly = 17.5 + 5 * smoothstep(0, 0.3, t) - 12 * smoothstep(0.52, 0.86, t) + 9 * smoothstep(0.9, 1, t) + 2.5 * Math.sin(a * 0.019 + side);
  // A little more room where the dive levels out and in the last bend, where everybody cuts in close.
  const room = 4.5 * Math.exp(-(((a - 815) / 48) ** 2)) + 4 * Math.exp(-(((a - 1238) / 42) ** 2));
  return belly + mouth * 9 * (1 - 0.4 * t) + room;
};
const brim = { a: NaN, side: 0, y: 0 };
const washRow = (a, side, j, name, t, frame) => {
  const slot = slotAmount(a), o = side * 5.1 + 60, k = frame.bend * side;
  const place = (out) => { const r = inward(out, k) * side; point.x = frame.x + frame.rx * r; point.z = frame.z + frame.rz * r; };
  // The open mesa spreads its rows evenly. Deep in the slot none of that is left.
  const open = 175 * (j / WASH_J) ** 1.25;
  if (slot < 1) place(open);
  const fx = point.x, fz = point.z, fy = slot < 1 ? mesaAt(fx, fz) - washDepth(a) * 0.5 * Math.exp(-((open / 40) ** 2)) - 7 * smoothstep(0.93, 1, j / WASH_J) : 0;
  point.flow = 0; point.y = fy;
  if (slot <= 0) return point;
  const floor = washFloor(a);
  if (brim.a !== a || brim.side !== side) { place(20); brim.a = a; brim.side = side; brim.y = mesaAt(point.x, point.z) - 2; }
  const rim = brim.y;
  let out, y;
  if (name === 'floor') { out = slotWidth(a, side, 0) * t; y = floor + 2.6 * t ** 3 + noise3(a * 0.03, side * t * 2, 4) * 0.8; }
  else if (name === 'wall') {
    y = lerp(floor + 2.6, rim, t);
    // Flutes: scoops the floods have turned out of the stone, long along the flow and tilted with it.
    const q = t * 4.4 + a * 0.011, scoop = noise3(a * 0.030, q, o) * 5.2 + (1 - Math.abs(noise3(a * 0.052 + 9, q * 1.7, o))) * 3.0 - 1.9 + noise3(a * 0.13, q * 3.1, o + 3) * 1.3;
    out = slotWidth(a, side, t) + swing(a, t) * side + scoop * smoothstep(0, 0.12, t) * smoothstep(1.02, 0.9, t);
  } else {
    const edge = slotWidth(a, side, 1);
    if (name === 'rim') { out = edge + 9 * t; y = rim + 3.4 * Math.sin((t * Math.PI) / 2); }
    else { out = edge + 9 + 76 * t; place(out); y = mesaAt(point.x, point.z) - 7 * smoothstep(0.8, 1, t); }
  }
  place(out);
  point.x = lerp(fx, point.x, slot); point.z = lerp(fz, point.z, slot); point.y = lerp(fy, y, slot);
  point.flow = name === 'wall' || name === 'floor' ? slot : name === 'rim' ? slot * (1 - t) : 0;
  return point;
};

// The corner where the slot comes out into the gorge is one carved rock, see `portal.js`: [x0, z0, x1, z1].
export const MOUTH_BOX = [-172, -1238, -22, -1062];
const inMouth = (x, z) => x > MOUTH_BOX[0] && x < MOUTH_BOX[2] && z > MOUTH_BOX[1] && z < MOUTH_BOX[3];

// ---- Sheets ----
function columns(from, to, stepAt) { const list = [from]; while (list.at(-1) < to) list.push(list.at(-1) + stepAt(list.at(-1))); return list; }
const PER = 32;   // columns in a chunk
// Further back than this the shore of the lake comes close to the start.
export const WASH_FROM = 118;
// The slot's share of the mesa ends where the gorge's begins.
const beyond = (x, z) => { if (x < -200 || z > -940) return false; const { a, r } = beside(gorge, x, z, DAM_AT - 60, DAM_AT + 560); return Math.abs(r) < gorgeWidth(a) + 40; };
const SHEETS = {
  gorge: {
    // It gives up its wall there, but not its floor.
    axis: gorge, rows: GORGE_ROWS, at: gorgeRow, hole: (x, y, z) => y > 26 && inMouth(x, z),
    columns: () => columns(0, gorge.length - 2, (a) => (a < DAM_AT - 50 ? 14 : a < FINISH_AT + 60 ? 2.35 : 7)),
  },
  wash: {
    axis: wash, rows: WASH_ROWS, at: (a, side, name, t, frame, j) => washRow(a, side, j, name, t, frame), hole: (x, y, z) => inMouth(x, z) || beyond(x, z),
    columns: () => columns(WASH_FROM, MOUTH_AT + 34, (a) => (a < DIVE_AT - 80 ? 4.6 : 2.2)),
  },
};

// Where the columns stand, in whole chunks.
const lines = new Map();
function alongOf(name) {
  if (lines.has(name)) return lines.get(name);
  const list = SHEETS[name].columns(), count = Math.ceil((list.length - 1) / PER) * PER + 1;
  while (list.length < count) list.push(list.at(-1) + (list.at(-1) - list.at(-2)));
  lines.set(name, list);
  return list;
}

function sheet({ axis, rows, at, hole }, along) {
  const J = rows.length - 1, wide = J * 2 + 1, count = along.length;
  const pos = new Float32Array(count * wide * 3), flow = new Uint8Array(count * wide), frame = { x: 0, z: 0, rx: 0, rz: 0, bend: 0 };
  for (let i = 0; i < count; i++) {
    const a = Math.min(along[i], axis.length), f = clamp(a / axis.step, 0, axis.points.length - 1.001), n = Math.floor(f), p = axis.points[n], q = axis.points[n + 1], r = axis.rights[n], r2 = axis.rights[n + 1], u = f - n;
    frame.x = lerp(p.x, q.x, u); frame.z = lerp(p.z, q.z, u); frame.rx = lerp(r.x, r2.x, u); frame.rz = lerp(r.z, r2.z, u); frame.bend = bend(axis, a);
    for (let j = -J; j <= J; j++) {
      const [name, t] = rows[Math.abs(j)], o = at(a, j < 0 ? -1 : 1, name, t, frame, Math.abs(j)), k = i * wide + j + J;
      pos[k * 3] = o.x; pos[k * 3 + 1] = o.y; pos[k * 3 + 2] = o.z; flow[k] = o.flow * 255;
    }
  }
  const void1 = new Uint8Array(count * wide);
  for (let k = 0; k < void1.length; k++) void1[k] = hole(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]) ? 1 : 0;
  return { pos, flow, void1, along, count, wide, J, normal: normals(pos, count, wide) };
}

function normals(pos, count, wide) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < count; i++) for (let j = 0; j < wide; j++) {
    const k = (i * wide + j) * 3, a = (Math.max(0, i - 1) * wide + j) * 3, b = (Math.min(count - 1, i + 1) * wide + j) * 3, c = (i * wide + Math.max(0, j - 1)) * 3, d = (i * wide + Math.min(wide - 1, j + 1)) * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[d] - pos[c], vy = pos[d + 1] - pos[c + 1], vz = pos[d + 2] - pos[c + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1;
    out[k] = -x / l; out[k + 1] = -y / l; out[k + 2] = -z / l;
  }
  return out;
}

// One stretch of a sheet, whole or with every other row and column left out. Coarse ones get a hem tucked into the
// rock at both ends, so no light shows where they meet a fine neighbour.
function cut(s, from, stride) {
  const { pos, normal, flow, void1, wide } = s, cols = PER / stride + 1, rows = (wide - 1) / stride + 1, hem = stride > 1 ? 1 : 0, n = (cols + hem * 2) * rows;
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), colour = new Uint8Array(n * 4).fill(255), index = [], source = new Uint32Array(n);
  for (let c = 0; c < cols + hem * 2; c++) for (let j = 0; j < rows; j++) {
    const i = clamp(c - hem, 0, cols - 1) * stride + from, k = i * wide + j * stride, at = c * rows + j, tuck = c < hem || c >= cols + hem ? 2.2 : 0;
    source[at] = k;
    for (let x = 0; x < 3; x++) { p[at * 3 + x] = pos[k * 3 + x] - normal[k * 3 + x] * tuck; q[at * 3 + x] = normal[k * 3 + x]; }
    colour[at * 4 + 3] = flow[k];
  }
  for (let c = 0; c < cols - 1 + hem * 2; c++) for (let j = 0; j < rows - 1; j++) {
    const a = c * rows + j, b = a + rows;
    if (void1[source[a]] && void1[source[b]] && void1[source[a + 1]] && void1[source[b + 1]]) continue;
    // Split along the shorter diagonal, so ledges stay straight.
    const d1 = (p[a * 3] - p[b * 3 + 3]) ** 2 + (p[a * 3 + 1] - p[b * 3 + 4]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 5]) ** 2, d2 = (p[b * 3] - p[a * 3 + 3]) ** 2 + (p[b * 3 + 1] - p[a * 3 + 4]) ** 2 + (p[b * 3 + 2] - p[a * 3 + 5]) ** 2;
    if (d1 < d2) index.push(a, b + 1, b, a, a + 1, b + 1); else index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(p, 3));
  g.setAttribute('normal', new BufferAttribute(q, 3));
  g.setAttribute('color', new BufferAttribute(colour, 4, true));
  g.setIndex(new BufferAttribute(n > 65535 ? Uint32Array.from(index) : Uint16Array.from(index), 1));
  g.userData.source = source;
  return g;
}

const made = new Map();
export function land(name) {
  if (!made.has(name)) made.set(name, sheet(SHEETS[name], alongOf(name)));
  return made.get(name);
}
export const chunksOf = (name) => (alongOf(name).length - 1) / PER;
const pieces = new Map();
export function chunk(name, i, stride = 1) {
  const key = `${name}${i}/${stride}`;
  if (!pieces.has(key)) pieces.set(key, cut(land(name), i * PER, stride));
  return pieces.get(key);
}
export const chunkMiddle = (name, i) => alongOf(name)[i * PER + PER / 2];
export { BUTTE };
