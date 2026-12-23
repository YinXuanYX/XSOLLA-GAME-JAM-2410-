import { BufferAttribute } from 'three';
import { clamp, noise3 } from '../../../core/noise.js';
import { carve, crude, smax } from '../lagoon/sdf.js';
import { MOUTH_BOX, land, mesaAt } from './land.js';
import { DAM_AT, MOUTH_AT, beside, gorge, wash } from './route.js';
import { made } from '../../../core/made.js';

// The way out of the slot, where one canyon breaks through the wall of the other. Two sheets cannot meet there without
// torn edges, so this corner is carved as one rock, out of the very walls the sheets have. They leave the space free.
const EDGE = 7;   // metres it reaches past the hole in the sheets

// A profile with boxes round every eight steps of it, so most of it need not be looked at.
function bundle(rows) {
  const boxes = [];
  for (let from = 0; from < rows.length - 1; from += 8) {
    const to = Math.min(rows.length - 1, from + 8), part = rows.slice(from, to + 1), r = part.map((p) => p[0]), y = part.map((p) => p[1]);
    boxes.push([from, to, Math.min(...r), Math.max(...r), Math.min(...y), Math.max(...y)]);
  }
  return { rows, boxes };
}

// How deep a place is in the air of a canyon: metres to its nearest wall or floor, less than zero inside the rock.
// Judged in cross-section from the sheet's own rows, in the two columns either side.
function air(name, axis, from, to) {
  const { pos, wide, J, along } = land(name), first = along.findIndex((a) => a >= from), last = along.findIndex((a) => a >= to), table = [];
  for (let i = first; i <= last; i++) {
    const mid = (i * wide + J) * 3;
    table.push([-1, 1].map((side) => {
      // Without the hem that dips under the mesa, and closed off at the end.
      const rows = Array.from({ length: J - 1 }, (_, j) => { const k = (i * wide + J + side * j) * 3; return [Math.hypot(pos[k] - pos[mid], pos[k + 2] - pos[mid + 2]), pos[k + 1]]; });
      return bundle([...rows, [rows.at(-1)[0], 190]]);
    }));
  }
  const signed = ({ rows, boxes }, r, y) => {
    let near = Infinity, out = -1;
    for (const [from, to, r0, r1, y0, y1] of boxes) {
      const cross = out < 0 && y0 <= y && y1 > y, dx = Math.max(r0 - r, r - r1, 0), dy = Math.max(y0 - y, y - y1, 0);
      if (!cross && dx * dx + dy * dy >= near) continue;
      for (let j = from; j < to; j++) {
        const [ra, ya] = rows[j], [rb, yb] = rows[j + 1], ex = rb - ra, ey = yb - ya, t = clamp(((r - ra) * ex + (y - ya) * ey) / (ex * ex + ey * ey + 1e-9), 0, 1);
        near = Math.min(near, (r - ra - ex * t) ** 2 + (y - ya - ey * t) ** 2);
        if (out < 0 && ya <= y && yb > y) out = ra + (ex * (y - ya)) / ey;
      }
    }
    // Under the bed it is rock all the way. Otherwise the wall is where it first climbs past this height.
    return Math.sqrt(near) * (y > rows[0][1] && r < out ? 1 : -1);
  };
  return (x, y, z) => {
    const { a, r } = beside(axis, x, z, from, to), f = clamp(a, from, to), side = r < 0 ? 0 : 1, away = Math.abs(r);
    let i = Math.min(table.length - 2, Math.max(0, Math.floor(((f - from) / (to - from)) * (table.length - 1))));
    while (i < table.length - 2 && along[first + i + 1] < f) i++;
    while (i > 0 && along[first + i] > f) i--;
    const u = clamp((f - along[first + i]) / (along[first + i + 1] - along[first + i]), 0, 1);
    // Past the end of the slot there is no slot.
    return signed(table[i][side], away, y) * (1 - u) + signed(table[i + 1][side], away, y) * u - Math.max(0, a - to) * 1.5;
  };
}

export const portal = () => made('portal', () => {
  const inGorge = air('gorge', gorge, DAM_AT + 60, DAM_AT + 420), inSlot = air('wash', wash, MOUTH_AT - 170, MOUTH_AT + 30);
  // Above zero is air: the slot, the gorge, or the sky over the mesa.
  // A little less than the real distance, because the carver skips what it thinks is far from any wall.
  const plain = (x, y, z) => 0.8 * smax(smax(inSlot(x, y, z), inGorge(x, y, z), 3), y - mesaAt(x, z), 2.5);
  const [x0, z0, x1, z1] = MOUTH_BOX;
  const g = carve({ min: [x0 - EDGE, 24, z0 - EDGE], max: [x1 + EDGE, 138, z1 + EDGE], cell: 2.5, reach: 0.8, rough: plain, fine: (x, y, z, d) => d - 0.5 * noise3(x * 0.35, y * 0.3, z * 0.35), shade: (x, y, z) => [1, inSlot(x, y, z) > inGorge(x, y, z) ? 1 : 0] });
  // Which of the two canyons a corner belongs to goes in the last channel. `daylight.js` copies its light from there.
  const finish = (q) => {
    const uv = q.attributes.uv.array, colour = new Uint8Array(uv.length * 2);
    for (let i = 0; i < uv.length / 2; i++) colour.set([255, 255, 40, clamp(uv[i * 2 + 1], 0, 1) * 255], i * 4);
    q.setAttribute('color', new BufferAttribute(colour, 4, true));
    return q.deleteAttribute('uv');
  };
  let far = null;
  const whole = finish(g.clone());
  return { meshes: [{ kind: 'sandstone', geometry: whole }], geometry: whole, lod: 260, get far() { return (far ??= [finish(crude(g, 4.6))]); } };
});
