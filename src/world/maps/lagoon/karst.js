import { fbm3, noise3, rng } from '../../setpieces/util.js';
import { carve, clamp, crude, finish, mix, openness, smax, smin, smooth } from './sdf.js';

// Where nothing grows, because the player flies there.
export const BARE = {
  needle: (p) => Math.hypot(p.x, p.y - 30) < 27 && Math.abs(p.z) < 24,
  gateArch: (p) => Math.abs(p.x) < 38 && p.y < 57,
  span: (p) => Math.abs(p.x) < 36 && p.y < 26,
  throne: (p) => Math.hypot(p.x, p.z) < 24 && p.y > 29,
  startRock: (p) => Math.hypot(p.x, p.z + 3) < 22 && p.y < 26,
};

// Slow bulges belong to the rough shape. The rest is relief, metres in or out: a few deep chimneys, flutes that come
// and go, and beds that step back into ledges and hang over the one below.
const REACH = 4.6;
// On Low, rock further away than this is drawn from one merged copy.
export const FAR = 300;
const bulge = (x, y, z, o) => fbm3(x * 0.04 + o, y * 0.026, z * 0.04, 2) * 7;
function relief(x, y, z, o, strength = 1) {
  const seam = 1 - Math.abs(noise3(x * 0.074 + o, y * 0.013, z * 0.074 - o)), chimney = -3.4 * smooth(0.82, 1, seam);
  const mask = noise3(x * 0.03 - o, y * 0.05, z * 0.03);
  const flute = mask < -0.5 ? 0 : (Math.abs(noise3(x * 0.25, y * 0.03, z * 0.25 + o)) * 2.4 - 0.8) * clamp(0.5 + mask);
  const q = y / 14 + fbm3(x * 0.02, y * 0.02 + o, z * 0.02, 2) * 3.2, f = q - Math.floor(q);
  const ledge = ((f < 0.8 ? (f / 0.8) ** 1.6 : (1 - f) / 0.2) * 3.4 - 1.5) * clamp(0.75 - mask * 0.7, 0.2, 1);
  const chunk = fbm3(x * 0.15, y * 0.14 + o, z * 0.15, 2) * 3;
  return clamp((chimney + flute + ledge + chunk) * strength, -REACH, REACH);
}

// The sea eats a notch into every wall at the waterline and leaves a lip above it.
const notch = (y, depth = 3.4) => depth * Math.exp(-(((y - 0.9) / 1.7) ** 2)) - 1.1 * Math.exp(-(((y - 5.2) / 1.9) ** 2));

// Columns of rock melted together. Each is { x, z, r, h, lean: [x, z], waist }.
function columns(list) {
  return (x, y, z) => {
    let d = 1e9;
    for (const c of list) {
      const t = clamp(y / c.h, -0.4, 1.2);
      if (d < 60 && y - c.h > d + 6) continue;
      const lx = c.x + (c.lean?.[0] ?? 0) * t, lz = c.z + (c.lean?.[1] ?? 0) * t;
      const r = c.r * (1 - (c.waist ?? 0) * Math.sin(clamp(t) * Math.PI) - (c.tip ?? 0.5) * Math.max(0, t) ** 2.4 + (c.flare ?? 0.12) * Math.max(0, -t));
      const u = (x - lx) * (c.sx ?? 1), w = z - lz, side = Math.sqrt(u * u + w * w) - r;
      d = smin(d, smax(side, y - c.h, Math.min(c.r * 0.8, 12)), 4);
    }
    return d;
  };
}

function bounds(list, low) {
  const pad = 9, min = [1e9, low, 1e9], max = [-1e9, -1e9, -1e9];
  for (const c of list) {
    const r = c.r / (c.sx ?? 1) + pad + Math.hypot(...(c.lean ?? [0, 0]));
    min[0] = Math.min(min[0], c.x - r); max[0] = Math.max(max[0], c.x + r);
    min[2] = Math.min(min[2], c.z - c.r - pad - 6); max[2] = Math.max(max[2], c.z + c.r + pad + 6);
    max[1] = Math.max(max[1], c.h + 9);
  }
  return { min, max };
}

// Icicles of stone wherever a surface hangs over open air.
function stalactites(g, { seed, count, long = 9, floor = 7, limit = -0.55, where = () => true }) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, uv = g.attributes.uv.array, r = rng(seed), spots = [];
  for (let i = 0; i < p.length; i += 3) if (n[i + 1] < limit && p[i + 1] > floor && where(p[i], p[i + 1], p[i + 2])) spots.push(i);
  if (!spots.length) return g;
  const pos = Array.from(p), idx = Array.from(g.index.array), shade = Array.from(uv);
  for (let k = 0; k < count; k++) {
    const i = spots[Math.floor(r() * spots.length)], drop = Math.min(long * (0.25 + 0.75 * r() ** 2.4), (p[i + 1] - floor) * 0.8 + 1), wide = 0.35 + drop * (0.09 + r() * 0.05), sides = 6, base = pos.length / 3, twist = r() * 6;
    for (const [t, w] of [[-0.12, 1.5], [0.12, 1], [0.45, 0.62], [0.8, 0.3]]) for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + twist, q = w * wide * (0.85 + 0.3 * r());
      pos.push(p[i] + Math.cos(a) * q, p[i + 1] - t * drop, p[i + 2] + Math.sin(a) * q);
      shade.push(uv[(i / 3) * 2] * 0.9 + t * 0.15, uv[(i / 3) * 2 + 1]);
    }
    pos.push(p[i] + (r() - 0.5) * 0.4, p[i + 1] - drop, p[i + 2] + (r() - 0.5) * 0.4);
    shade.push(uv[(i / 3) * 2] + 0.15, uv[(i / 3) * 2 + 1]);
    for (let ring = 0; ring < 3; ring++) for (let s = 0; s < sides; s++) {
      const a = base + ring * sides + s, b = base + ring * sides + ((s + 1) % sides);
      idx.push(a, b, a + sides, b, b + sides, a + sides);
    }
    for (let s = 0; s < sides; s++) idx.push(base + 3 * sides + s, base + 3 * sides + ((s + 1) % sides), base + 4 * sides);
  }
  let at = 0;
  return finish(pos, idx, () => [shade[at++], shade[at++]]);
}

export function tooth({ seed, list, cell = 1.8, cut = null, hang = 30, long = 9, strength = 1, low = -9 }) {
  const o = seed * 17.3, body = columns(list), plain = cut ? (x, y, z) => cut(x, y, z, body(x, y, z)) : body;
  const rough = (x, y, z) => { const d = plain(x, y, z); return d > 30 || d < -30 ? d : d - bulge(x, y, z, o) * strength; };
  const fine = (x, y, z, d) => d - relief(x, y, z, o, strength) + notch(y);
  const g = carve({ ...bounds(list, low), cell, rough, fine, reach: REACH, shade: shadeWith(plain) });
  return hang ? stalactites(g, { seed, count: hang, long }) : g;
}

const shadeWith = (rough, inside = () => 0, sizes) => {
  const open = openness(rough, sizes);
  return (x, y, z, nx, ny, nz) => [open(x, y, z, nx, ny, nz), inside(x, y, z)];
};

export const TEETH = {
  // Slim fang
  tooth1: { seed: 1, list: [{ x: 0, z: 0, r: 12, h: 82, lean: [6, -3], tip: 0.66 }, { x: 9, z: 5, r: 9, h: 43, tip: 0.6 }, { x: -9, z: 5, r: 8, h: 25 }] },
  // Broad molar with shoulders
  tooth2: { seed: 2, cell: 2.05, list: [{ x: 0, z: 0, r: 21, h: 92, lean: [-8, 2], tip: 0.62 }, { x: 19, z: 7, r: 15, h: 60, lean: [3, 2], tip: 0.55 }, { x: -18, z: -9, r: 14, h: 38 }, { x: 5, z: -20, r: 11, h: 24 }] },
  // The big one
  tooth3: { seed: 3, cell: 2.35, list: [{ x: 0, z: 0, r: 29, h: 132, lean: [9, 4], tip: 0.7 }, { x: -28, z: 6, r: 21, h: 90, lean: [-3, 0], tip: 0.62 }, { x: 27, z: -9, r: 19, h: 64, tip: 0.5 }, { x: 6, z: 28, r: 17, h: 45 }, { x: -44, z: -6, r: 13, h: 34 }] },
  tooth4: { seed: 4, list: [{ x: 0, z: 0, r: 15, h: 104, lean: [-9, -5], waist: 0.08, tip: 0.6 }, { x: -13, z: 7, r: 11, h: 66, lean: [-4, 0], tip: 0.6 }, { x: 11, z: -8, r: 11, h: 31 }] },
  // Low islet, wide on a thin foot
  tooth5: { seed: 5, cell: 1.6, list: [{ x: 0, z: 0, r: 15, h: 23, waist: -0.1, tip: 0.35 }, { x: 14, z: 5, r: 10, h: 14, tip: 0.3 }, { x: -12, z: 8, r: 9, h: 11, tip: 0.3 }] },
  // The nail: narrow at the water, heavy at the top
  tooth6: { seed: 6, cell: 1.45, strength: 0.7, list: [{ x: 0, z: 0, r: 7, h: 42, waist: -0.6, lean: [3, 0], flare: 0.5, tip: 0.2 }] },
  // Long wall
  tooth7: { seed: 7, cell: 2.35, list: [{ x: -36, z: 0, r: 18, h: 66, lean: [-3, 2], tip: 0.55 }, { x: 0, z: 5, r: 23, h: 100, lean: [4, -5], tip: 0.64 }, { x: 35, z: -4, r: 17, h: 78, lean: [6, 0], tip: 0.6 }, { x: 58, z: 3, r: 13, h: 38 }] },
};

// A tall tooth with an eye right through it, 48 m wide and open down to the sea, that you fly through.
export const needle = () => tooth({
  seed: 11, cell: 2.1, hang: 80, long: 5,
  list: [{ x: 0, z: 0, r: 34, h: 112, lean: [4, 0], sx: 0.88, waist: 0.02 }, { x: 37, z: 5, r: 14, h: 60 }, { x: -38, z: -3, r: 13, h: 46 }],
  cut: (x, y, z, d) => smax(d, 24 + Math.abs(z) * 0.10 - Math.hypot(x, Math.max(0, y - 27) * 0.90) - Math.max(0, 6 - y) * 0.5, 4),
});

// The rock the great temple stands on.
export const throne = () => tooth({
  seed: 23, cell: 2.4, hang: 24, strength: 0.8, low: -5,
  list: [{ x: 0, z: 0, r: 30, h: 36, tip: 0.16, flare: 0.1 }, { x: -31, z: -6, r: 17, h: 27, tip: 0.4 }, { x: 32, z: -4, r: 16, h: 21, tip: 0.4 }, { x: 14, z: -27, r: 15, h: 44, tip: 0.6 }, { x: -18, z: -28, r: 16, h: 56, tip: 0.62 }],
});

// A low span over the reef run. The way through is wide and flat, so everyone comes down to the water for it.
export const span = () => {
  const o = 57, legs = columns([{ x: -47, z: 2, r: 15, h: 40, lean: [7, 0], tip: 0.35 }, { x: 48, z: -3, r: 17, h: 52, lean: [-6, 0], tip: 0.5 }, { x: -66, z: 5, r: 12, h: 26 }, { x: 68, z: 2, r: 12, h: 31 }]);
  const plain = (x, y, z) => {
    const under = 24 - (x * x) / 300, deck = smax(smax(under - y, y - 37 - 3 * Math.sin(x * 0.12), 5), Math.max(Math.abs(z + 2 * Math.sin(x * 0.08)) - 8 - Math.abs(x) * 0.05, Math.abs(x) - 46), 5);
    return smin(legs(x, y, z), deck, 9);
  }, rough = (x, y, z) => plain(x, y, z) - bulge(x, y, z, o) * 0.55;
  const g = carve({ min: [-88, -9, -30], max: [90, 66, 32], cell: 2.1, rough, reach: REACH, fine: (x, y, z, d) => d - relief(x, y, z, o, 0.7) + notch(y), shade: shadeWith(plain) });
  return stalactites(g, { seed: 57, count: 70, long: 4, floor: 17 });
};

// The low road: a ridge with the sea running straight through its foot. 46 m wide and 19 m high at the crown.
export const ridge = () => {
  const o = 131, body = columns([{ x: -58, z: 2, r: 27, h: 72, tip: 0.6, lean: [-4, 0] }, { x: 0, z: -4, r: 34, h: 58, tip: 0.35, sx: 0.8 }, { x: 47, z: 4, r: 21, h: 88, tip: 0.62, lean: [5, 3] }, { x: -30, z: 14, r: 18, h: 90, tip: 0.66 }, { x: -88, z: -4, r: 14, h: 36 }]);
  const plain = (x, y, z) => {
    const wide = 24 + 4 * Math.sin(z * 0.07) + 7 * smooth(18, 44, Math.abs(z)), tall = 18 + 3 * Math.sin(z * 0.11 + 2) + 6 * smooth(18, 44, Math.abs(z));
    return smax(body(x, y, z), -(Math.hypot((x - 2 - 5 * Math.sin(z * 0.045)) / wide, (y - 2) / tall) - 1) * tall, 4);
  }, rough = (x, y, z) => plain(x, y, z) - bulge(x, y, z, o) * 0.8;
  const g = carve({
    min: [-116, -9, -52], max: [84, 104, 52], cell: 2.4, rough, reach: REACH,
    fine: (x, y, z, d) => d - relief(x, y, z, o, 0.9) + notch(y), shade: shadeWith(plain, (x, y, z) => 0.55 * smooth(30, 8, Math.abs(z)) * smooth(30, 22, Math.abs(x - 2)) * smooth(26, 20, y)),
  });
  return stalactites(g, { seed: 15, count: 90, long: 5, floor: 17 });
};

// Natural arch for the last run. Two legs and a deck of rock, open 74 m wide.
export const arch = () => {
  const o = 71, legs = columns([{ x: -54, z: 0, r: 21, h: 70, lean: [14, 0] }, { x: 56, z: 4, r: 24, h: 84, lean: [-14, 0] }, { x: 82, z: -6, r: 13, h: 38 }, { x: -76, z: 6, r: 12, h: 30 }]);
  const plain = (x, y, z) => {
    const bend = 60 - (x * x) / 160 + x * 0.05, deck = Math.max(Math.hypot((y - bend) * 0.9, z * 0.72) - (10 + Math.abs(x) * 0.07), Math.abs(x) - 52);
    return smin(legs(x, y, z), deck, 14);
  }, rough = (x, y, z) => plain(x, y, z) - bulge(x, y, z, o) * 0.95;
  const g = carve({
    min: [-104, -9, -42], max: [112, 98, 42], cell: 2.4, rough, reach: REACH,
    fine: (x, y, z, d) => d - relief(x, y, z, o, 0.95) + notch(y), shade: shadeWith(plain),
  });
  return stalactites(g, { seed: 8, count: 100, long: 8, floor: 20 });
};

// The drowned mountain: a sea cave that opens into a sinkhole, in world coordinates.
export const SINK = { x: 0, z: -1200, r: 56, wall: 95 };
export const CAVE = [[-14, -745], [-2, -790], [10, -838], [24, -885], [40, -945], [51, -1005], [56, -1062], [57, -1112], [54, -1150]];
export const SKYLIGHTS = [{ x: 63, z: -986, r: 15 }, { x: 47, z: -1068, r: 9 }];
// Streams that cut the rim. Angles run the way the course climbs, from due east through north.
// `shelf` is a ledge that breaks the fall, at that height.
export const FALLS = [{ a: 2.0, w: 17, shelf: 34 }, { a: 2.5, w: 6 }, { a: 2.95, w: 8, shelf: 52 }, { a: 3.6, w: 12, shelf: 27 }, { a: 4.1, w: 6 }, { a: 4.75, w: 9, shelf: 44 }, { a: 5.5, w: 7, shelf: 36 }];
const SHELVES = FALLS.filter((f) => f.shelf).map((f) => ({ x: Math.cos(f.a), z: -Math.sin(f.a), y: f.shelf, w: f.w * 0.62 + 5 }));
// Hollows in the wall: angle, height, size.
const HOLLOWS = [[1.55, 17, 15], [2.24, 58, 10], [2.72, 22, 14], [3.25, 62, 12], [3.95, 14, 17], [4.42, 50, 11], [5.12, 20, 13], [5.85, 47, 9]].map(([a, y, r]) => ({ x: SINK.x + Math.cos(a) * (SINK.wall + 5), z: SINK.z - Math.sin(a) * (SINK.wall + 5), y, r }));
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function rim(a) {
  // Low on the east and north-east, where the racers come up and leave.
  const exit = Math.exp(-((turn(a - 0.25) / 1.15) ** 4));
  // Elsewhere it stands in broken teeth with gaps you see the sky through.
  const teeth = 100 + 13 * Math.sin(a * 3 + 1) + 9 * Math.sin(a * 7 + 2) + 6 * Math.sin(a * 17) - 24 * Math.exp(-((turn(a - 3.22) / 0.13) ** 4)) - 20 * Math.exp(-((turn(a - 4.4) / 0.10) ** 4));
  let h = mix(teeth, 79 + 4 * Math.sin(a * 5), exit);
  for (const f of FALLS) h -= 9 * Math.exp(-(((turn(a - f.a) * SINK.wall) / (f.w * 0.62)) ** 4));
  return h;
}

const RIM = Float32Array.from({ length: 1024 }, (_, i) => rim((i / 1024) * Math.PI * 2));
export const rimHeight = (a) => RIM[Math.floor((a / (Math.PI * 2) + 2) * 1024) & 1023];

// Metres in from the mouth, from about 0 at the cliff to 320 at the pool.
const LEGS = [];
for (let i = 1, along = -95; i < CAVE.length; i++) {
  const [ax, az] = CAVE[i - 1], ex = CAVE[i][0] - ax, ez = CAVE[i][1] - az, long = Math.hypot(ex, ez);
  LEGS.push([ax, az, ex, ez, 1 / (long * long), along, long]);
  along += long;
}
const bore = { d: 0, m: 0, off: 0, spine: 0 };
function tube(x, y, z) {
  let best = 1e18, m = 0, spine = 1e18;
  for (let i = 0; i < LEGS.length; i++) {
    const [ax, az, ex, ez, inv, along, long] = LEGS[i], k = clamp(((x - ax) * ex + (z - az) * ez) * inv);
    const u = x - ax - ex * k, w = z - az - ez * k, d = u * u + w * w;
    if (d < best) { best = d; m = along + k * long; }
    if (i > 2 && d < spine) spine = d;
  }
  const off = (bore.off = Math.sqrt(best)), hall = Math.exp(-(((m - 175) / 62) ** 2)), mouth = clamp((40 - m) / 60);
  const wide = 31 + hall * 13 + mouth * 9, tall = 27 + hall * 9 + mouth * 8, u = off / wide, v = (y - 7) / tall;
  bore.m = m;
  bore.spine = Math.sqrt(spine);
  return (bore.d = (Math.sqrt(u * u + v * v) - 1) * tall);
}

function mountain(x, y, z) {
  const dx = x - SINK.x, dz = z - SINK.z, far = Math.sqrt(dx * dx + dz * dz), pipe = tube(x, y, z), { m, off, spine } = bore;
  let d = 1e3;
  if (far < 185) {
    const a = Math.atan2(-dz, dx);
    d = smax(far - 133 - 9 * Math.sin(a * 4 + 0.7) - 6 * Math.sin(a * 9), y - rimHeight(a) + Math.max(0, far - 100) * 0.55, 14);
  } else if (far < 260) d = far - 150;
  if (spine < 130) {
    // The ridge over the cave.
    const hall = Math.exp(-(((m - 160) / 90) ** 2)), crest = 60 + 16 * hall + 8 * smooth(170, 320, m) + 9 * Math.sin(x * 0.055 + z * 0.021) + 6 * Math.sin(z * 0.09);
    d = smin(d, smax(spine - 58 - 8 * hall - 5 * Math.sin(z * 0.06), y - crest + spine * 0.28, 16), 16);
  }
  for (const [px, pz, r, h] of PEAKS) {
    const u = x - px, w = z - pz, q = u * u + w * w;
    if (q < (r + 32) * (r + 32)) d = smin(d, smax(Math.sqrt(q) - r * (1 - 0.2 * clamp(y / h)), y - h, r * 0.8), 10);
  }
  if (far < 140) {
    // Two broken galleries: the wall leans out over each and steps back above it.
    const a = Math.atan2(-dz, dx), q = y / 31 + 0.16 * Math.sin(a * 3 + 1) + 0.10 * Math.sin(a * 8), f = q - Math.floor(q), step = (f < 0.82 ? f / 0.82 : (1 - f) / 0.18) * 7.5 * (0.55 + 0.45 * Math.sin(a * 5 + 2)) * smooth(4, 14, y);
    d = smax(d, -smax(far - SINK.wall - 5 * smooth(40, 0, y) + 3 * smooth(50, 90, y) - 5 + step, -40 - y, 4), 5);
    if (far > 74) {
      for (const h of HOLLOWS) { const u = x - h.x, w = z - h.z, v = (y - h.y) * 1.25, l = u * u + v * v + w * w; if (l < (h.r + 12) ** 2) d = smax(d, h.r - Math.sqrt(l), 4); }
      for (const s of SHELVES) {
        const out = dx * s.x + dz * s.z, side = dz * s.x - dx * s.z;
        if (out < 70 || Math.abs(side) > s.w + 14 || Math.abs(y - s.y) > 26) continue;
        d = smin(d, smax(smax(Math.abs(side) - s.w, 82.5 - out + Math.max(0, s.y - y) * 0.75, 4), Math.max(y - s.y, s.y - 22 - y), 3), 3);
      }
    }
  }
  if (off < 70) {
    d = smax(d, -pipe, 5);
    for (const s of SKYLIGHTS) d = smax(d, -Math.max(Math.hypot(x - s.x, z - s.z) - s.r - Math.max(0, y - 45) * 0.22, 14 - y), 4);
  }
  // The pillar in the middle of the pool. Hook it and it swings you round on the short way up.
  if (far > 60) return d;
  const px = dx - 1 - 3 * Math.sin(y * 0.045), pz = dz + 2 - 2.5 * Math.cos(y * 0.06), thick = 7.5 + 7 * smooth(14, 0, y) + 2.2 * Math.sin(y * 0.11 + 1) + 4 * smooth(58, 74, y);
  return smin(d, smax(Math.sqrt(px * px + pz * pz) - thick, y - 80, 7), 4);
}
// Spires on the skyline: x, z, radius, height.
const PEAKS = [[-104, -1150, 26, 134], [-92, -1272, 22, 122], [36, -1092, 20, 88], [-32, -1082, 24, 128], [96, -1010, 25, 92], [6, -960, 24, 84], [92, -920, 20, 70], [-14, -872, 17, 58], [112, -1256, 18, 80]];

// Four slices of the cave, then eight round the sinkhole.
export const MOUNTAIN_PARTS = 12;
let massif = null, whole = null, light = null;
export function mountainParts() {
  if (massif) return massif;
  const min = [-150, -11, -1352], max = [172, 150, -806], cell = 3.15;
  const cave = (x, y, z) => {
    tube(x, y, z);
    const wall = smooth(9, 4, Math.abs(bore.d)) * smooth(6, 75, bore.m) * smooth(322, 275, bore.m);
    let light = 0;
    for (const s of SKYLIGHTS) light = Math.max(light, smooth(46, 12, Math.hypot(x - s.x, z - s.z)) * s.r / 15);
    return wall * (1 - 0.55 * light);
  };
  const g = carve({
    min, max, cell, rough: (x, y, z) => mountain(x, y, z) - bulge(x, y, z, 91) * 0.95, reach: REACH, shade: shadeWith(mountain, cave, [4, 14]),
    fine: (x, y, z, d) => d - relief(x, y, z, 91, 0.95) + notch(y, 3.8),
  });
  whole = stalactites(g, { seed: 21, count: 220, long: 14, floor: 14, where: (x, y, z) => { tube(x, y, z); return Math.abs(bore.d) < 9 && bore.m > 0 && bore.m < 318; } });
  // Cut into pieces so each can be skipped or drawn simply on its own.
  massif = split(whole);
  return massif;
}
// The same pieces for Low. Made coarse as a whole first, so they still meet without gaps.
export function mountainLight() {
  if (light) return light;
  mountainParts();
  return (light = split(crude(whole, 4.6)));
}

const pieceAt = (x, z) => {
  if (z > -1085 && Math.hypot(x, z + 1200) > 118) return z > -895 ? 0 : z > -960 ? 1 : z > -1022 ? 2 : 3;
  return 4 + Math.floor(((Math.atan2(SINK.z - z, x) / (Math.PI * 2) + 1) % 1) * 8);
};

function split(g) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, uv = g.attributes.uv.array, idx = g.index.array;
  const parts = Array.from({ length: MOUNTAIN_PARTS }, () => ({ pos: [], nor: [], uv: [], idx: [], map: new Map() }));
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, part = parts[pieceAt(p[a], p[a + 2])];
    for (let k = 0; k < 3; k++) {
      const v = idx[i + k];
      let at = part.map.get(v);
      if (at === undefined) {
        part.map.set(v, (at = part.pos.length / 3));
        part.pos.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
        part.nor.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]);
        part.uv.push(uv[v * 2], uv[v * 2 + 1]);
      }
      part.idx.push(at);
    }
  }
  return parts.filter((q) => q.idx.length).map((q) => {
    let at = 0;
    const out = finish(q.pos, q.idx, () => [q.uv[at++], q.uv[at++]]);
    out.attributes.normal.array.set(q.nor);
    return out;
  });
}

// Where everyone stands before the race: a shelf cut into the foot of a cliff.
export const PAD_Y = 18.6;
export const startRock = () => {
  const wall = columns([{ x: -22, z: 50, r: 21, h: 70, lean: [3, 4] }, { x: 17, z: 55, r: 23, h: 92, lean: [-4, 6] }, { x: -52, z: 36, r: 14, h: 44 }, { x: 51, z: 38, r: 15, h: 52 }, { x: -36, z: 8, r: 9, h: 27 }]);
  const plain = (x, y, z) => smin(wall(x, y, z), smax(Math.hypot(x * 0.92, z - 8) - 29 - y * 0.12, y - PAD_Y, 3), 5);
  const level = (x, y, z) => 1 - smooth(27, 20, Math.hypot(x, z + 2)) * smooth(9, 15, y), rough = (x, y, z) => plain(x, y, z) - bulge(x, y, z, 47) * level(x, y, z);
  const g = carve({
    min: [-78, -9, -36], max: [80, 104, 92], cell: 2.5, rough, reach: REACH, shade: shadeWith(plain),
    fine: (x, y, z, d) => {
      const rock = d - relief(x, y, z, 47, level(x, y, z)) + notch(y);
      // Nothing above the paving, whatever the cliffs do.
      return smax(rock, -Math.max(Math.hypot(x, (z + 3) * 0.95) - 20.5, PAD_Y - 0.25 - y), 1.2);
    },
  });
  return stalactites(g, { seed: 47, count: 40 });
};
