import { BufferAttribute, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3, noise3, rng } from '../../../core/noise.js';
import { P, limb } from './craft.js';
import { carve, clamp, crude, mix, openness, smax, smin, smooth } from '../lagoon/sdf.js';

// Standing stones, carved from distance fields. Each is one rock of the same beds as the canyon walls.
const REACH = 4.4;
const bulge = (x, y, z, o) => fbm3(x * 0.035 + o, y * 0.022, z * 0.035, 2) * 6;
// Metres in or out: a few deep joints, beds that step back into ledges, and broken faces.
function relief(x, y, z, o, k) {
  const seam = 1 - Math.abs(noise3(x * 0.066 + o, y * 0.010, z * 0.066 - o)), chimney = -4.2 * smooth(0.83, 1, seam);
  const q = y / 8.5 + noise3(x * 0.018, y * 0.01 + o, z * 0.018) * 1.5, f = q - Math.floor(q), ledge = (f < 0.84 ? (f / 0.84) ** 1.7 : (1 - f) / 0.16) * 2.1 - 1;
  return clamp((chimney + ledge + fbm3(x * 0.11, y * 0.085 + o, z * 0.11, 2) * 2.7) * k, -REACH, REACH);
}

// uv of the carver becomes the colours the stone shader reads: sky, sun, light thrown back, slot.
function stone(g, spill = 0.12) {
  const uv = g.attributes.uv.array, colour = new Uint8Array(uv.length * 2);
  for (let i = 0; i < uv.length / 2; i++) { colour[i * 4] = clamp(uv[i * 2] * 0.9 + 0.1) * 255; colour[i * 4 + 1] = 255; colour[i * 4 + 2] = spill * 255; }
  g.setAttribute('color', new BufferAttribute(colour, 4, true));
  return g.deleteAttribute('uv');
}
// A finished piece: what is drawn and hit, and a plainer copy for far away.
function piece({ min, max, cell, plain, seed, strength = 1, rough: bulging = 1, box = 3.6, spill, lod = 220, ...extra }) {
  const o = seed * 13.7, open = openness(plain);
  const g = carve({
    min, max, cell, reach: REACH, rough: (x, y, z) => { const d = plain(x, y, z); return d > 34 || d < -34 ? d : d - bulge(x, y, z, o) * bulging; },
    fine: (x, y, z, d) => d - relief(x, y, z, o, strength), shade: (x, y, z, nx, ny, nz) => [open(x, y, z, nx, ny, nz), 0],
  });
  let far = null;
  const whole = stone(g.clone(), spill);
  return { meshes: [{ kind: 'sandstone', geometry: whole }], geometry: whole, lod, clearance: 16, get far() { return (far ??= [stone(crude(g, box), spill)]); }, ...extra };
}

// Rounded blocks: wide `a`, deep `b`, up to `h`, a little narrower at the top.
const block = (x, y, z, { x: cx = 0, z: cz = 0, a, b, h, lean = 0.1 }) => {
  const k = 1 - lean * clamp(y / h, 0, 1.1), u = Math.abs(x - cx) / (a * k), w = Math.abs(z - cz) / (b * k);
  return smax((Math.cbrt(u * u * u + w * w * w) - 1) * Math.min(a, b) * k, y - h, 6);
};
// The slope of fallen rock every butte stands in.
const skirt = (x, y, z, wide, deep, high) => Math.max((Math.hypot(x / wide, z / deep) - (1 - clamp(y / high, -0.3, 1.2) * 0.72)) * Math.min(wide, deep) * 0.62, y - high * 1.2);

const butte = (seed, blocks, { wide, deep, high, cell = 3.3 }) => () => piece({
  seed, cell, strength: 1.2, box: 6, lod: 420, min: [-wide - 12, -9, -deep - 12], max: [wide + 12, Math.max(...blocks.map((b) => b.h)) + 10, deep + 12],
  plain: (x, y, z) => smin(blocks.reduce((d, b) => Math.min(d, block(x, y, z, b)), 1e3), skirt(x, y, z, wide, deep, high), 5),
});

// Soft stone under a hard lid wears into goblins: necks, bellies and a cap.
const goblin = (seed, towers, cell = 1.5) => () => {
  const reach = Math.max(...towers.map((t) => Math.hypot(t.x, t.z) + t.r * 1.7)) + 6, tall = Math.max(...towers.map((t) => t.h)) + 6;
  return piece({
    seed, cell, strength: 0.42, rough: 0.35, box: 2.6, lod: 150, clearance: 12, min: [-reach, -8, -reach], max: [reach, tall, reach],
    plain: (x, y, z) => {
      let d = 1e3;
      for (const t of towers) {
        const k = y / t.h, far = Math.hypot(x - t.x - (t.lean ?? 0) * k, z - t.z);
        if (far > t.r * 2 + 16) { d = Math.min(d, far - t.r * 1.7); continue; }
        const rings = 0.20 * Math.sin(k * 17 + t.x) + 0.13 * Math.sin(k * 31 + t.z), neck = 1.25 - 0.62 * smooth(0, 0.80, k) + rings * (1 - smooth(0.8, 0.86, k)), lid = smooth(0.78, 0.84, k) * 0.62;
        d = smin(d, smax(far - t.r * Math.max(0.3, neck + lid), y - t.h, t.r * 0.55), 3);
      }
      return smin(d, smax(Math.hypot(x, z) - reach * 0.8, y - 2.5 + Math.hypot(x, z) * 0.10, 4), 6);
    },
  });
};

// A free-standing arch on the open mesa, one leg thinner than the other. 44 m wide and 46 m high inside.
const delicate = () => piece({
  seed: 5, cell: 1.9, strength: 0.62, rough: 0.5, box: 3, lod: 260, min: [-52, -10, -26], max: [54, 74, 26],
  plain: (x, y, z) => {
    const bend = Math.hypot(x / 29, Math.max(0, y - 22) / 34) - 1, thick = 5.6 + 2.4 * smooth(-10, 30, x) + 2.2 * smooth(16, 0, y);
    const ring = Math.hypot(y > 22 ? bend * 30 : Math.abs(x) - 29, z * (1.05 - 0.1 * smooth(30, 60, y))) - thick;
    return smin(ring, smax(Math.hypot(x * 0.8, z * 1.5) - 42, y + 1.5 + Math.hypot(x, z) * 0.02, 5), 7);
  },
});

// Stone over the river from wall to wall. `wide` is half the opening, `high` its crown, `thick` the rock over that.
const span = (seed, { wide, high, thick, deep, out, top, cell, bow = 0, strength = 1.05 }) => () => piece({
  seed, cell, strength, rough: strength * 0.76, box: 4.6, lod: 300, spill: 0.2, clearance: 0, min: [-out, -9, -deep - 16], max: [out, high + thick + top + 10, deep + 16],
  plain: (x, y, z) => {
    const hole = (Math.hypot(x / wide, Math.max(0, y) / high) - 1) * Math.min(wide, high) - Math.abs(z) * 0.16;
    const back = high + thick + top * smooth(wide * 0.5, out, Math.abs(x)) + 3 * Math.sin(x * 0.07 + seed), body = deep * (0.72 + 0.75 * smooth(wide * 0.4, out, Math.abs(x)));
    return smax(-hole, smax(y - back, Math.abs(z - bow * Math.cos(x / wide)) - body, 8), 5);
  },
});

// Where everyone waits for the start: a tongue of rock with a flat top, high above the mesa.
export const PAD_Y = 30.6;
const overlook = () => {
  const p = piece({
    seed: 9, cell: 2.3, strength: 0.9, rough: 0.7, box: 4, min: [-62, -10, -34], max: [62, 68, 82],
    plain: (x, y, z) => {
      const tongue = smax((Math.hypot(x / 25, (z - 8) / 31) - 1) * 25 - (PAD_Y - y) * 0.16, y - PAD_Y, 2.5), behind = block(x, y, z, { x: 6, z: 56, a: 36, b: 15, h: 47, lean: 0.2 }), shoulder = block(x, y, z, { x: -34, z: 34, a: 17, b: 14, h: 21 });
      return smin(smin(tongue, behind, 5), smin(shoulder, skirt(x, y, z - 24, 56, 50, 16), 5), 5);
    },
  });
  // Worn flat where people stand.
  const q = p.geometry.attributes.position.array, n = p.geometry.attributes.normal.array;
  for (let i = 0; i < q.length; i += 3) {
    const k = 1 - smooth(18, 24, Math.hypot(q[i], (q[i + 2] + 2) * 0.92));
    if (k > 0 && q[i + 1] > PAD_Y - 9 && n[i + 1] > 0.2) q[i + 1] = mix(q[i + 1], PAD_Y, k);
  }
  p.geometry.computeVertexNormals();
  return p;
};

// Boulders that came down with some old flood and stuck fast between the walls of the slot, with driftwood round them.
// Wide along X. [x, y, z, half width, half height, half depth, how far it leans]
const jam = (seed, stones, logs) => () => {
  const reach = Math.max(...stones.map(([x, , , a]) => Math.abs(x) + a)) + 5, r = rng(seed), p = new Vector3();
  // Each is broken flat on a dozen sides, with its corners worn round.
  const cuts = stones.map(() => Array.from({ length: 15 }, (_, i) => new Vector3(...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][i] ?? [r() - 0.5, r() - 0.5, r() - 0.5]).normalize().multiplyScalar(1 / (i < 6 ? 0.94 : 0.80 + 0.22 * r()))));
  const { far, ...rest } = piece({
    seed, cell: 0.95, strength: 0.30, rough: 0.10, box: 2.2, lod: 170, min: [-reach, -12, -12], max: [reach, 13, 12],
    plain: (x, y, z) => stones.reduce((d, [cx, cy, cz, a, b, c, lean], n) => {
      const s = Math.sin(lean), k = Math.cos(lean); p.set(((x - cx) * k + (y - cy) * s) / a, ((y - cy) * k - (x - cx) * s) / b, (z - cz) / c);
      let side = -9; for (const cut of cuts[n]) side = smax(side, p.dot(cut) - 1, 0.12);
      return Math.min(d, side * Math.min(a, b, c));
    }, 1e3),
  });
  // The same wine-red and gold as the walls that hold them.
  for (const g of [rest.geometry, ...far]) { const c = g.attributes.color; for (let i = 0; i < c.count; i++) c.array[i * 4 + 3] = 120; }
  const wood = mergeGeometries(logs.map(([from, to, thick], i) => limb(P(...from), P(...to).sub(P(...from)), P(...from).distanceTo(P(...to)), thick, thick * 0.55, seed + i * 5, (x, y, z) => (noise3(x * 0.8, y * 2, z * 2) > 0.05 ? [0.36, 0.26, 0.18] : [0.22, 0.145, 0.095]), 9, 9)));
  return { ...rest, meshes: [...rest.meshes, { kind: 'enamel', geometry: wood }], far: [...far, wood] };
};

export const STONES = {
  jam0: jam(21, [[1, 0, 0, 13, 5.4, 6.4, 0.20], [-8, 5.4, 3, 5.4, 4, 4.4, -0.3]], [[[-17, -3, 5.5], [15, 4.4, 7], 0.62], [[17, -1, -5], [-14, -6.4, -6.5], 0.50], [[-13, 8, -1], [8, 6, -7], 0.34]]),
  jam1: jam(33, [[-4.4, 1, 0, 9.4, 6.6, 7, -0.16], [8, 2.4, 1, 7.8, 4.8, 5.6, 0.34]], [[[-18, 4.5, -6.4], [17, -2.4, -5.6], 0.70], [[8, 8.6, 2], [-15, -5.6, 7], 0.42]]),
  jam2: jam(47, [[2, 0.4, 0, 12.6, 6, 5.8, -0.24], [-9, 1.8, -2, 5.8, 5, 5.2, 0.2]], [[[-16, 1.6, 6], [17, -5, 5], 0.56], [[-13, -4.8, -4], [12, 7.4, -6], 0.40]]),
  mitten: butte(1, [{ a: 40, b: 21, h: 138 }, { x: 57, z: 4, a: 9, b: 11, h: 98 }, { x: -44, a: 12, b: 16, h: 104 }], { wide: 122, deep: 92, high: 62 }),
  table: butte(2, [{ a: 74, b: 44, h: 92 }, { x: -20, z: 6, a: 40, b: 30, h: 112 }], { wide: 142, deep: 104, high: 44 }),
  sisters: butte(3, [{ x: -34, a: 13, b: 15, h: 112 }, { x: 2, z: 3, a: 10, b: 12, h: 132 }, { x: 33, z: -4, a: 12, b: 11, h: 96 }, { x: 58, z: 2, a: 7, b: 9, h: 66 }], { wide: 104, deep: 62, high: 50, cell: 2.9 }),
  goblin1: goblin(4, [{ x: 0, z: 0, r: 8, h: 44, lean: 2 }, { x: 15, z: 6, r: 6, h: 28 }, { x: -13, z: 7, r: 5.5, h: 21 }]),
  goblin2: goblin(6, [{ x: 0, z: 0, r: 6.5, h: 33 }, { x: -11, z: -8, r: 7.5, h: 39, lean: -2 }, { x: 10, z: 9, r: 5, h: 17 }]),
  goblin3: goblin(7, [{ x: 0, z: 0, r: 9.5, h: 24 }, { x: 13, z: -5, r: 4.6, h: 13 }]),
  delicate, overlook,
  bridge1: span(8, { wide: 46, high: 47, thick: 11, deep: 13, out: 98, top: 12, cell: 2.7, bow: 6 }),
  bridge2: span(28, { wide: 52, high: 43, thick: 12, deep: 13, out: 98, top: 14, cell: 2.6, bow: -4, strength: 0.72 }),
  sunArch: span(10, { wide: 62, high: 93, thick: 13, deep: 15, out: 118, top: 14, cell: 3.2, bow: -5 }),
};
