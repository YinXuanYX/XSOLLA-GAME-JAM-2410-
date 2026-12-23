import { CatmullRomCurve3, Vector3 } from 'three';
import { rng } from '../../../core/noise.js';
import { AMBER, CYAN, K, Kit, JADE, WARM, chamfer, ngon, rect, scale, shift } from './kit.js';
import { CONC, DARK, FLOOR, PALE, RUST, SAND, TEAL, blade, crane, dish, door, dress, dressWall, fan, fins, homes, ladder, ledge, lit, mast, metal, neon, offices, plain, railing, roof, rooftop, screen, slabs, solidOnly, tank, tubeRing, wideSign } from './parts.js';

const DEEP = -190;

// Where a piece sits: the line's position and heading at s. Inside it -z is forward and +x is right.
const frame = (track, s) => { const p = track.at(s); return [p.x, p.y, p.z, track.yaw(s)]; };
const spot = (track, s, r, u) => track.place(s, r, u).toArray();

// The maglev keeps pace beside the line, then swings over it and leaves on the other side. Between
// 1040 and 1490 its offset stays put, because its tow rig is a ride.
export const RAIL_SIDE = 31, RAIL_UP = 33;
const RAIL = [[880, 250, 36], [940, 160, 36], [990, 74, 35], [1030, 38, RAIL_UP], [1060, RAIL_SIDE, RAIL_UP], [1140, RAIL_SIDE, RAIL_UP], [1220, RAIL_SIDE, RAIL_UP], [1300, RAIL_SIDE, RAIL_UP], [1380, RAIL_SIDE, RAIL_UP], [1450, RAIL_SIDE, RAIL_UP], [1495, 25, 34], [1535, 0, 36], [1580, -44, 37], [1640, -130, 36], [1700, -260, 34]];
export const railCurve = (track) => new CatmullRomCurve3(RAIL.map(([s, r, u]) => new Vector3(...spot(track, s, r, u))), false, 'centripetal');

// The express comes out of the city, runs down the last straight over your right shoulder and leaves for the open sky.
export const EXPRESS_SIDE = 25, EXPRESS_UP = 31;
const NIGHT = [[2790, 330, 46], [2870, 190, 42], [2925, 98, 36], [2970, 46, 33], [3005, 28, EXPRESS_UP], [3040, EXPRESS_SIDE, EXPRESS_UP], [3120, EXPRESS_SIDE, EXPRESS_UP], [3200, EXPRESS_SIDE, EXPRESS_UP], [3270, EXPRESS_SIDE, EXPRESS_UP], [3345, EXPRESS_SIDE, EXPRESS_UP]];
const AWAY = [[90, 26, 32], [190, 32, 36], [330, 60, 46], [520, 130, 70]];
export const expressCurve = (track) => {
  const last = track.at(track.length).clone(), on = track.tangent(track.length).clone().setY(0).normalize(), side = track.right(track.length).clone();
  return new CatmullRomCurve3([...NIGHT.map(([s, r, u]) => new Vector3(...spot(track, s, r, u))), ...AWAY.map(([a, r, u]) => last.clone().addScaledVector(on, a).addScaledVector(side, r).setY(last.y + u))], false, 'centripetal');
};
const railRoom = (c, n, w = 13) => Array.from({ length: n }, (_, i) => { const p = c.getPointAt((i + 0.5) / n), d = c.getTangentAt((i + 0.5) / n); return [p.x, p.z, Math.atan2(-d.x, -d.z), w, 30]; });

// A beam with lit edges. `post` draws what carries it at a place, with +x to its right and -z ahead.
function beamway(k, c, n, post) {
  const up = new Vector3(0, 1, 0), ring = [];
  for (let i = 0; i <= n; i++) {
    const p = c.getPointAt(i / n), d = c.getTangentAt(i / n), s = new Vector3().crossVectors(d, up).normalize();
    ring.push([[-1.5, 0.9], [1.5, 0.9], [2.6, 0], [2.6, -1.1], [0.9, -2.6], [-0.9, -2.6], [-2.6, -1.1], [-2.6, 0]].map(([a, b]) => [p.x + s.x * a, p.y + b, p.z + s.z * a]));
  }
  const len = c.getLength() / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < 8; j++) {
    const e = (j + 1) % 8, a = ring[i], b = ring[i + 1];
    if (j === 0) metal(k, PALE); else if (j === 4) metal(k, DARK); else plain(k, PALE);
    k.quad([a[j], b[j], b[e], a[e]], [[i * len, 0], [i * len + len, 0], [i * len + len, 1.6], [i * len, 1.6]], { solid: true });
  }
  neon(k, CYAN, 1.8); for (let i = 0; i < n; i += 2) { const p = mid(ring[i][4], ring[i][5]), q = mid(ring[i + 1][4], ring[i + 1][5]); k.bar([p[0], p[1] - 0.08, p[2]], [q[0], q[1] - 0.08, q[2]], 0.13); }
  if (k.detail) { metal(k, PALE); for (let i = 0; i < n; i++) for (const j of [2, 7]) k.bar(ring[i][j], [ring[i][j][0], ring[i][j][1] + 1.1, ring[i][j][2]], 0.05).bar([ring[i][j][0], ring[i][j][1] + 1.1, ring[i][j][2]], [ring[i + 1][j][0], ring[i + 1][j][1] + 1.1, ring[i + 1][j][2]], 0.04); }
  neon(k, WARM, 1.0); for (let i = 0; i < n; i += 1) for (const j of [2, 7]) k.bar(ring[i][j], ring[i + 1][j], 0.09);
  const total = Math.round(c.getLength() / 58);
  for (let i = 0; i <= total; i++) { const u = (i + 0.35) / (total + 0.7), p = c.getPointAt(u), d = c.getTangentAt(u); post(p, Math.atan2(-d.x, -d.z)); }
}

export function car(k, x, y, z, yaw, tint) {
  k.at(x, y, z, yaw, () => {
    metal(k, tint); const low = rect(1.9, 4.6), high = rect(1.5, 2.4);
    k.prism(low, 0.25, 0.85, { solid: false, to: scale(low, 0.96) }).cap(scale(low, 0.96), 0.85, { solid: false });
    k.use(K.LIT, { tint: [0.05, 0.07, 0.09], w: 0.4, h: 4 }).prism(shift(high, 0, 0.3), 0.85, 1.45, { solid: false, to: shift(scale(high, 0.8), 0, 0.3) });
    metal(k, tint).cap(shift(scale(high, 0.8), 0, 0.3), 1.45, { solid: false });
    neon(k, AMBER, 1.1).box(0, 0.6, 2.31, 1.6, 0.12, 0.05); neon(k, WARM, 1.4).box(0, 0.55, -2.31, 1.6, 0.14, 0.05);
  });
}


// People under umbrellas, some of them lit from inside. Nothing else says how big a place is.
function crowd(k, r, count, spot, far = false) {
  if (!k.detail && !far) return;
  for (let i = 0; i < count; i++) {
    const [x, y, z] = spot(r), h = r.range(1.75, 2.1), a = shift(ngon(0.72, 8, r()), x, z), glow = r();
    if (!k.detail) { lit(k, { slot: glow < 0.5 ? WARM : AMBER, w: 0.3 + glow * 0.9 }).box(x, y + 1, z, 0.8, 1, 0.6, { top: false }); continue; }
    metal(k, r() < 0.5 ? DARK : [0.05, 0.05, 0.07]).box(x, y, z, 0.42, 0.85, 0.28).box(x, y + 0.85, z, 0.5, 0.6, 0.3).box(x, y + 1.45, z, 0.22, 0.26, 0.22);
    if (glow < 0.4) lit(k, { slot: glow < 0.2 ? WARM : glow < 0.3 ? JADE : CYAN, w: 0.9 }); else metal(k, [[0.04, 0.05, 0.08], [0.16, 0.03, 0.05], [0.05, 0.10, 0.12]][i % 3]);
    k.prism(a, y + h, y + h + 0.32, { to: shift(ngon(0.05, 8), x, z), solid: false }).cap(a, y + h, { up: false, solid: false });
  }
}
const lampPost = (k, x, y, z, slot = WARM) => { metal(k, DARK).bar([x, y, z], [x, y + 5, z], 0.09).bar([x, y + 5, z], [x + 0.9, y + 5.2, z], 0.06); lit(k, { slot, w: 2.6 }).box(x + 0.8, y + 5, z, 0.7, 0.12, 0.3, { bottom: true }); k.lamp(x + 0.8, y + 4.4, z, 8, slot, 0.7); };
const planter = (k, r, x, y, z) => { plain(k, PALE).box(x, y, z, 3.4, 0.7, 3.4); metal(k, [0.035, 0.05, 0.035]); for (let i = 0; i < 7; i++) { const a = r() * 6.3, q = r.range(0.4, 1.3), h = r.range(1.4, 4.2); k.bar([x + Math.cos(a) * 0.3, y + 0.7, z + Math.sin(a) * 0.3], [x + Math.cos(a) * q, y + 0.7 + h, z + Math.sin(a) * q], 0.05); const p = shift(ngon(r.range(0.5, 1.1), 6, r()), x + Math.cos(a) * q, z + Math.sin(a) * q); k.prism(p, y + h, y + h + 1.1, { to: shift(scale(ngon(0.4, 6), 0.4), x + Math.cos(a) * q, z + Math.sin(a) * q), solid: false }).cap(p, y + h, { up: false, solid: false }); } };

export const PIECES = {
  // Roof of an old block, wet and flat, with the street opening up in front of it.
  launch: {
    room: (t) => [[...at(t, 0, 0, -9), 50, 62]],
    draw(k, track) {
      const r = rng(5), y = -4.4;
      k.at(...frame(track, 0), () => {
        const base = shift(rect(44, 52), 0, 10);
        homes(k, CONC, 3).prism(base, DEEP, y); k.use(K.DECK, { tint: [0.16, 0.165, 0.18], w: 13 }).cap(shift(rect(44, 52), 0, 10), y);
        ledge(k, rect(44, 52).map(([a, b]) => [a, b + 10]), y - 3.4, 2.4, 0.6, PALE);
        plain(k, DARK);
        for (const s of [-1, 1]) k.box(s * 21.6, y, 14, 0.8, 1.2, 44, { solid: true });
        k.box(0, y, 35.6, 44, 1.2, 0.8, { solid: true });
        // Start boxes, two rows of four, then arrows of light off the edge.
        neon(k, WARM, 1.0);
        for (const z of [0, 6]) for (const x of [-7.8, -2.6, 2.6, 7.8]) for (const e of [-1, 1]) k.box(x + e * 1.9, y, z - 0.6, 0.12, 0.05, 3.2).box(x + e * 1.35, y, z - 2.2, 1.2, 0.05, 0.12);
        neon(k, JADE, 1.5);
        for (let i = 0; i < 3; i++) for (const e of [-1, 1]) k.bar([e * 5.4, y + 0.05, -6.5 - i * 2.6], [0, y + 0.05, -9.4 - i * 2.6], 0.13);
        neon(k, CYAN, 1.5).box(0, y + 0.02, -15.7, 43, 0.18, 0.3).box(0, y - 0.9, -16.1, 44.6, 0.25, 0.2);
        for (const s of [-1, 1]) { neon(k, CYAN, 1.3).box(s * 21.6, y + 1.2, 6, 0.24, 0.16, 58 - 14); for (let i = 0; i < 5; i++) k.lamp(s * 21.4, y + 1.3, -8 + i * 9, 5, CYAN, 0.5); }
        // Behind the grid: plant room, a screen on stilts, tanks and pipes.
        plain(k, CONC).prism(shift(rect(30, 9), 0, 29.5), y, y + 7); roof(k).cap(shift(rect(30, 9), 0, 29.5), y + 7);
        lit(k, { slot: WARM, w: 1.3 }).box(-9, y + 0.2, 24.95, 2.2, 3, 0.1); lit(k, { slot: WARM, w: 0.9, h: 3 }).box(4, y + 2.2, 24.95, 12, 2.6, 0.1);
        k.lamp(-9, y + 2, 24, 7, WARM, 0.6); k.lamp(4, y + 3, 24, 12, WARM, 0.35);
        k.at(0, y + 7, 29, Math.PI, () => { metal(k); for (const x of [-9, -3, 3, 9]) k.bar([x, 0, 0], [x, 5, 0], 0.3).bar([x, 0, -4], [x, 5, 0], 0.18); screen(k, 0, 5.4, 0, 0, 26, 13, 0.14); });
        if (k.detail) {
          for (const [x, z] of [[-17.5, 20], [17.5, 21]]) { metal(k, RUST).prism(shift(ngon(2.4, 12), x, z), y + 2.8, y + 8, { smooth: true, solid: false }).prism(shift(ngon(2.5, 12), x, z), y + 8, y + 9.6, { to: shift(ngon(0.2, 12), x, z), solid: false }); metal(k); for (const [a, b] of rect(3.2, 3.2)) k.bar([x + a, y, z + b], [x + a, y + 3, z + b], 0.15); }
          for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
            const z = -9 + i * 4.3 + s * 0.6, x = s * 18.9;
            if ((i + (s > 0 ? 1 : 0)) % 3) { fan(k, x, y, z, 1.35, i % 2 ? CONC : PALE); continue; }
            metal(k, TEAL).box(x, y, z, 1.6, 2.0, 2.6); metal(k, DARK).box(x - s * 0.82, y + 0.25, z, 0.05, 1.5, 1.0).box(x - s * 0.82, y + 0.25, z + 1.1, 0.05, 1.5, 0.12); lit(k, { tint: [0.3, 1, 0.5], w: 2 }).box(x - s * 0.84, y + 1.6, z - 0.9, 0.05, 0.08, 0.16);
          }
          for (let i = 0; i < 5; i++) dish(k, (i % 2 ? 1 : -1) * r.range(14.5, 16), y, 21.5 + i * 0.6, r.range(0.6, 1.1), 2 + i);
          metal(k, RUST).tube([[-16.5, y + 0.5, 24], [-16.5, y + 0.5, -12], [-20.8, y + 0.5, -12]], 0.3).tube([[16.8, y + 0.5, 24], [16.8, y + 0.5, 6]], 0.24);
          k.at(0, 0, 10, Math.PI, () => dressWall(k, r, 44, y - 70, y - 5, 26, { balconies: 3, coolers: 50, pipes: 3, signs: 0, stairs: 1 }));
        }
        crowd(k, r, 14, (q) => [q.range(-16, 16), y, q.range(21, 24.4)]); lampPost(k, -15.5, y, 17); lampPost(k, 15.5, y, 17);
        mast(k, -13, y + 7, 31, 26, 0.35); mast(k, 14, y + 7, 30, 17, 0.3);
        blade(k, 22, y - 34, -15.8, Math.PI, 26, 4, JADE, 0.31); blade(k, -22, y - 40, -15.8, Math.PI, 30, 4.4, AMBER, 0.55, 1.4);
      });
    },
  },

  // Two towers joined by bridges. You go under two and over one.
  twins: {
    room: (t) => [[...at(t, 330, -47, 0), 34, 40], [...at(t, 330, 47, 0), 34, 40]],
    draw(k, track) {
      k.at(...frame(track, 330), () => {
        for (const s of [-1, 1]) k.at(s * 47, 0, 0, (-s * Math.PI) / 2, () => {
          const p = chamfer(40, 32, 4), q = chamfer(30, 24, 4);
          offices(k, DARK, 21 + s, 1.7).prism(p, DEEP, 86); roof(k).cap(p, 86); offices(k, DARK, 24 + s, 1.7).prism(q, 86, 122); roof(k).cap(q, 122);
          for (const y of [-40, 20, 60]) ledge(k, p, y, 4, 0.4, DARK);
          tubeRing(k, p, 87, AMBER, 1.6, 0.24, 0.7); tubeRing(k, q, 123, AMBER, 1.6, 0.24, 0.7);
          neon(k, AMBER, 1.1); for (const x of [-20.2, 20.2]) k.bar([x, -80, 0], [x, 86, 0], 0.2);
          mast(k, 0, 122, 0, 40, 0.8); blade(k, 20, 26, 16, 0, 44, 5, AMBER, 0.13);
        });
        for (const [y, z, h, seed] of [[31, -6, 6, 1], [58, 7, 5, 2], [-31, 4, 6, 3]]) {
          const deck = [[-31.4, z + 3.4], [31.4, z + 3.4], [31.4, z - 3.4], [-31.4, z - 3.4]];
          k.use(K.GLASS, { w: 2, h, tint: DARK, seed: 0.4 + seed }).prism(deck, y, y + h, { skip: (i) => i % 2 }); metal(k, PALE);
          for (const e of [-1, 1]) { for (let x = -30; x < 30; x += 7.5) k.bar([x, y, z + e * 3.7], [x + 3.75, y + h, z + e * 3.7], 0.2).bar([x + 3.75, y + h, z + e * 3.7], [x + 7.5, y, z + e * 3.7], 0.2); k.bar([-31, y, z + e * 3.7], [31, y, z + e * 3.7], 0.42).bar([-31, y + h, z + e * 3.7], [31, y + h, z + e * 3.7], 0.42); }
          roof(k).cap(deck, y + h); plain(k, DARK).cap(deck, y, { up: false });
          lit(k, { slot: WARM, w: 1.1 }).box(0, y - 0.25, z, 58, 0.2, 0.5, { bottom: true }); k.lamp(-14, y - 1, z, 16, WARM, 0.3); k.lamp(14, y - 1, z, 16, WARM, 0.3);
        }
        wideSign(k, 0, 38, -2.2, 0, 30, 6, CYAN, 0.31);
      });
    },
  },

  // A block with its middle floors left open. The line goes straight through.
  hollow: {
    room: (t) => [[...at(t, 890, 0, 0), 136, 104]],
    draw(k, track) {
      const r = rng(8), W = 63, D = 47, IN = 37, y0 = -21, y1 = 28;
      k.at(...frame(track, 890), () => {
        const all = rect(W * 2, D * 2);
        homes(k, CONC, 7, 2.4).prism(all, DEEP, y0 - 6); homes(k, CONC, 9, 2.4).prism(all, y1 + 7, 150); roof(k).cap(all, 150);
        plain(k, PALE).prism(scale(all, 1.012), y0 - 6, y0); k.use(K.ROOF, { tint: [0.17, 0.175, 0.19] }).cap(scale(all, 1.012), y0);
        plain(k, PALE).prism(scale(all, 1.012), y1, y1 + 7); plain(k, [0.12, 0.125, 0.14]).cap(scale(all, 1.012), y1, { up: false });
        for (const s of [-1, 1]) {
          const wing = shift(rect(W - IN, D * 2 - 6), (s * (W + IN)) / 2, 0);
          k.use(K.GLASS, { w: 2.2, h: 4.1, tint: DARK, seed: 1.7 + s }).prism(wing, y0, y1);
          for (let z = -40; z <= 40; z += 16) {
            const p = shift(ngon(1.5, 12), s * 32, z);
            plain(k, PALE).prism(p, y0, y1, { smooth: true }); for (const y of [y0 + 3, y0 + 3.7, y1 - 6]) { neon(k, y > 0 ? AMBER : CYAN, 1.6); const q = shift(ngon(1.62, 10), s * 32, z); q.forEach(([a, b], i) => k.bar([a, y, b], [q[(i + 1) % 10][0], y, q[(i + 1) % 10][1]], 0.10)); }
            k.lamp(s * 32, y0 + 3.4, z, 7, CYAN, 0.55);
          }
          neon(k, CYAN, 1.5).box(s * 28.5, y0 + 0.02, 0, 0.22, 0.06, D * 2).box(s * 35.6, y1 - 1, 0, 0.25, 0.25, D * 2 - 8);
          metal(k, RUST).tube([[s * 20, y1 - 2.2, -D], [s * 20, y1 - 2.2, D]], 0.8, 8); metal(k, CONC).tube([[s * 13, y1 - 1.4, -D], [s * 13, y1 - 1.4, D]], 0.45);
        }
        for (const x of [-16.5, -5.5, 5.5, 16.5]) for (let z = -42; z < 44; z += 12) { lit(k, { tint: [1.0, 0.86, 0.68], w: 2.3 }).box(x, y1 - 0.5, z + 4, 0.55, 0.22, 8.4, { bottom: true }); if (Math.abs(x) < 6) k.lamp(x, y1 - 1.6, z + 4, 9, WARM, 0.30); }
        metal(k, DARK); for (let z = -40; z <= 40; z += 8) k.box(0, y1 - 1.6, z, 72, 1.5, 0.7, { bottom: true });
        // Lit frame round both mouths, with a sign over each.
        for (const e of [-1, 1]) k.at(0, 0, 0, e < 0 ? Math.PI : 0, () => {
          neon(k, AMBER, 1.9); k.bar([-IN, y0, D + 1], [-IN, y1, D + 1], 0.32).bar([IN, y0, D + 1], [IN, y1, D + 1], 0.32).bar([-IN, y1, D + 1], [IN, y1, D + 1], 0.32);
          neon(k, CYAN, 1.3); k.bar([-IN - 1.6, y0, D + 1], [-IN - 1.6, y1 + 1.6, D + 1], 0.16).bar([IN + 1.6, y0, D + 1], [IN + 1.6, y1 + 1.6, D + 1], 0.16).bar([-IN - 1.6, y1 + 1.6, D + 1], [IN + 1.6, y1 + 1.6, D + 1], 0.16);
          wideSign(k, 0, y1 + 10, D + 0.5, 0, 54, 10, WARM, 0.41);
          for (const s of [-1, 1]) { blade(k, s * 54, 44, D, 0, 60, 7, s > 0 ? JADE : CYAN, s > 0 ? 0.31 : 0.72); k.lamp(s * IN, 8, D + 2, 22, AMBER, 0.25); }
          screen(k, 40, y1 + 34, D + 0.2, 0, 26, 40, 0.02); screen(k, -40, -70, D + 0.2, 0, 26, 40, 0.09);
          if (k.detail) { plain(k, PALE); for (let y = -90; y < y0 - 8; y += FLOOR * 2) k.box(0, y, D + 0.7, 40, 0.35, 1.5, { bottom: true }); dressWall(k, r, 60, 48, 140, D, { cell: 2.4, balconies: 5, coolers: 60, pipes: 3, signs: 0 }); }
        });
        if (k.detail) {
          for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1; car(k, s * (30.6 + (i % 3) * 0.3) + s * 3.2, y0, -38 + i * 9.4, s * 1.45, [[0.30, 0.31, 0.34], [0.42, 0.08, 0.14], [0.10, 0.30, 0.34], [0.55, 0.40, 0.12]][i % 4]); }
          for (let i = 0; i < 14; i++) metal(k, r() < 0.5 ? RUST : TEAL).box(r.sign() * r.range(33.8, 34.8), y0, r.range(-42, 42), 1.6, r.range(1, 2.6), 2);
        }
        for (const s of [-1, 1]) mast(k, s * 40, 150, 10 * s, 46, 0.9);
        tubeRing(k, all, 151, AMBER, 1.6, 0.3, 0.6); k.at(0, 0, 0, 0, () => { plain(k, CONC).prism(rect(50, 40), 150, 168); roof(k).cap(rect(50, 40), 168); });
      });
    },
  },

  // Beam and pylons of the maglev.
  rail: {
    room: (t) => railRoom(railCurve(t), 26),
    draw(k, track) {
      beamway(k, railCurve(track), 90, (p, yaw) => {
        const q = track.at(track.project(p, 1250, 420, 420));
        if (Math.hypot(p.x - q.x, p.z - q.z) < 19) return;
        k.at(p.x, p.y, p.z, yaw, () => { plain(k, CONC).prism(rect(4.4, 3), -200, -9, { to: rect(3.2, 2.6) }).prism(rect(3.2, 2.6), -9, -2.2, { to: rect(6.4, 2.6) }); neon(k, AMBER, 1.3).box(0, -12, 1.9, 0.3, 5, 0.2, { bottom: true }).box(0, -12, -1.9, 0.3, 5, 0.2, { bottom: true }); k.lamp(0, -10, 0, 9, AMBER, 0.5); });
      });
    },
  },

  // The express line hangs from masts on its far side, so nothing stands in your air.
  express: {
    room: (t) => railRoom(expressCurve(t), 24, 32),
    draw(k, track) {
      const [ex, ez] = end(track, 84);
      beamway(k, expressCurve(track), 78, (p, yaw) => {
        if (Math.hypot(p.x - ex, p.z - ez) < 66) return;
        k.at(p.x, p.y, p.z, yaw, () => {
          plain(k, CONC).prism(shift(rect(3.4, 3.4), 13, 0), -220, 5, { to: shift(rect(2.2, 2.2), 13, 0) }); metal(k, DARK).box(6.4, -4, 0, 12, 1.3, 1.5, { bottom: true, solid: true }); metal(k, PALE).bar([12.4, 5, 0], [2, -2.8, 0], 0.16);
          neon(k, AMBER, 1.5).box(6.4, -4.15, 0, 11, 0.14, 0.3, { bottom: true }).box(13, 5.1, 0, 0.7, 0.7, 0.7); k.lamp(13, 5.6, 0, 9, AMBER, 0.6); k.lamp(6, -5, 0, 8, AMBER, 0.4);
        });
      });
    },
  },

  // Open square with rings of light on its floor and a projector mast to fly round on either side.
  plaza: {
    room: (t) => [[...at(t, 1735, 0, 0), 150, 150]],
    draw(k, track) {
      const [mx, , mz] = spot(track, 1774, 30, 0), [cx, cy, cz, cyaw] = frame(track, 1735), dx = mx - cx, dz = mz - cz;
      k.at(cx, cy, cz, cyaw, () => {
        const y = -40, disc = ngon(76, 36);
        k.use(K.ROOF, { tint: [0.15, 0.15, 0.17] }).cap(disc, y); plain(k, CONC).prism(disc, y - 5, y); homes(k, CONC, 14, 2.4).prism(ngon(68, 36), DEEP, y - 5);
        [[74, AMBER, 1.5], [58, WARM, 0.8], [42, CYAN, 1.4], [24, AMBER, 1.3]].forEach(([q, slot, g]) => tubeRing(k, ngon(q, 48), y + 0.15, slot, g, 0.22, 0));
        const r = rng(21);
        railing(k, ngon(75.4, 48), y, 1.2, 3.2); railing(k, ngon(25, 24), y, 1, 3);
        plain(k, PALE); for (const q of [34, 50, 66]) { const p = ngon(q, 48), e = ngon(q + 0.8, 48); if (k.detail) p.forEach((c, i) => { const j = (i + 1) % 48; k.quad([[c[0], y + 0.03, c[1]], [e[i][0], y + 0.03, e[i][1]], [e[j][0], y + 0.03, e[j][1]], [p[j][0], y + 0.03, p[j][1]]], [[0, 0], [1, 0], [1, 4], [0, 4]], { normals: [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]] }); }); }
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
          neon(k, i % 2 ? WARM : CYAN, 0.8).bar([c * 26, y + 0.1, s * 26], [c * 56, y + 0.1, s * 56], 0.07);
          if (i % 2) { planter(k, r, c * 58, y, s * 58); lampPost(k, c * 46, y, s * 46); continue; }
          // Noodle bars and tea stalls: a counter, a lit back wall, an awning, a sign and stools.
          k.at(c * 66, y, s * 66, -a - Math.PI / 2, () => {
            const slot = [WARM, AMBER, JADE, CYAN][(i / 2) % 4];
            metal(k, RUST).box(0, 0, -1.6, 8, 3.2, 1).box(-3.9, 0, 0, 0.3, 3.2, 3).box(3.9, 0, 0, 0.3, 3.2, 3); metal(k, SAND).box(0, 0, 1.3, 7.6, 1.05, 0.6).box(0, 3.2, 0.4, 8.6, 0.25, 5, { bottom: true });
            lit(k, { slot: WARM, w: 1.5 }).box(0, 1.1, -1.08, 7.2, 1.5, 0.06); lit(k, { slot, w: 1.7 }).box(0, 2.95, 2.8, 8.2, 0.14, 0.1, { bottom: true });
            k.use(K.SIGN, { slot, w: 1.3, seed: 0.3 + i * 0.07 }).panel(0, 3.6, 2.2, 7, 1.6, 5, 1); metal(k, [0.28, 0.05, 0.05]); for (let j = -3; j <= 3; j++) k.box(j * 1.1, 0, 2.6, 0.35, 0.75, 0.35);
            if (k.detail) { fan(k, -2, 3.45, -0.6, 0.8); metal(k, PALE).tube([[2.4, 3.4, -1], [2.4, 6, -1]], 0.18); }
            k.lamp(0, 2.2, 2, 13, WARM, 0.8); k.lamp(0, 4.4, 3, 9, slot, 0.5);
          });
        }
        crowd(k, r, 150, (q) => { const a = q() * 6.3, d = q() < 0.6 ? q.range(58, 63) : q.range(28, 56); return [Math.cos(a) * d, y, Math.sin(a) * d]; });
        k.at(dx * Math.cos(cyaw) - dz * Math.sin(cyaw), y, dx * Math.sin(cyaw) + dz * Math.cos(cyaw), 0, () => {
          solidOnly(k, () => k.prism(ngon(4.4, 14), 0, 112, { to: ngon(1.4, 14) }));
          plain(k, DARK).prism(ngon(9, 6), 0, 3, { to: ngon(7, 6) }); roof(k).cap(ngon(7, 6), 3);
          metal(k, PALE).prism(ngon(4.6, 6), 3, 62, { to: ngon(2.2, 6), solid: false }).prism(ngon(2.2, 6), 62, 112, { to: ngon(0.5, 6), solid: false });
          for (let i = 0; i < 3; i++) k.at(0, 0, 0, (i * Math.PI * 2) / 3, () => { metal(k, DARK); const fin = [[3, 3, 0.35], [9, 3, 0.35], [2.6, 84, 0.2], [1.6, 84, 0.2]]; k.quad([[3, 3, 0.35], [9, 3, 0.35], [2.6, 88, 0.2], [1.4, 88, 0.2]], [[0, 0], [6, 0], [1, 85], [0, 85]]); k.quad([[9, 3, -0.35], [3, 3, -0.35], [1.4, 88, -0.2], [2.6, 88, -0.2]], [[0, 0], [6, 0], [1, 85], [0, 85]]); neon(k, CYAN, 1.5).bar([fin[1][0], 3, 0], [2.6, 88, 0], 0.14); });
          for (const [h, q] of [[16, 9], [30, 7.4], [44, 5.8]]) tubeRing(k, ngon(q, 24), h, AMBER, 1.6, 0.24, 0);
          mast(k, 0, 112, 0, 16, 0.4); k.lamp(0, 52, 0, 30, CYAN, 0.16); k.lamp(0, 34, 0, 24, CYAN, 0.16);
        });
      });
    },
  },

  // The tallest tower. Its face starts flat, bends up and ends in the sky, and the line runs up it.
  meridian: {
    room: (t) => Array.from({ length: 10 }, (_, i) => [...at(t, 1965 + i * 45, 0, 0), 118, 50]),
    draw(k, track) {
      const from = 1948, to = 2372, n = 48, rows = [], up = new Vector3(), OFF = 22;
      let arc = 0;
      for (let i = 0; i <= n; i++) {
        const s = from + ((to - from) * i) / n, p = track.at(s).clone(), t = track.tangent(s).clone(), side = track.right(s).clone(), half = 50 - 24 * Math.min(1, i / n) ** 0.8;
        up.crossVectors(side, t).normalize();
        const m = p.addScaledVector(up, -OFF - 4 * Math.sin((i / n) * Math.PI));
        if (i) arc += m.distanceTo(rows[i - 1].m);
        rows.push({ m, side, up: up.toArray(), half, arc, l: m.clone().addScaledVector(side, -half).toArray(), r: m.clone().addScaledVector(side, half).toArray() });
      }
      for (let i = 0; i < n; i++) {
        const a = rows[i], b = rows[i + 1];
        k.use(K.RAMP, { slot: WARM, w: 2.0, h: 4.2, tint: DARK });
        k.quad([a.l, a.r, b.r, b.l], [[-a.half, a.arc], [a.half, a.arc], [b.half, b.arc], [-b.half, b.arc]], { solid: true, normals: [a.up, a.up, b.up, b.up] });
        // Flanks: walls down to the smog, a raised lip along the edge and its line of light.
        for (const [p, q, e] of [[a.l, b.l, -1], [b.r, a.r, 1]]) {
          offices(k, DARK, 31, 2.0); const d = Math.hypot(q[0] - p[0], q[2] - p[2]), z0 = e < 0 ? a.arc : -b.arc, w = 2.0;
          k.quad([[p[0], DEEP, p[2]], [q[0], DEEP, q[2]], q, p], [[z0, DEEP], [z0 + d, DEEP], [z0 + d, q[1]], [z0, p[1]]], { solid: true, w });
        }
        for (const [p, q, e] of [[a.l, b.l, -1], [a.r, b.r, 1]]) {
          const lift = (v, u, h) => [v[0] + u[0] * h, v[1] + u[1] * h, v[2] + u[2] * h], c = lift(p, a.up, 3.2), d = lift(q, b.up, 3.2);
          metal(k, PALE); const inner = [p, q, d, c], uv = [[a.arc, 0], [b.arc, 0], [b.arc, 3.2], [a.arc, 3.2]];
          k.quad(e < 0 ? inner : [q, p, c, d], uv, { solid: true }); k.quad(e < 0 ? [q, p, c, d] : inner, uv);
          neon(k, WARM, 1.8).bar(c, d, 0.24);
        }
      }
      const a = rows[0], b = rows[n], front = [a.l, a.r], back = [b.r, b.l];
      for (const [[p, q], seed] of [[front, 1], [back, 2]]) {
        offices(k, DARK, 30 + seed, 2.0); const w = Math.hypot(q[0] - p[0], q[2] - p[2]);
        k.quad([[p[0], DEEP, p[2]], [q[0], DEEP, q[2]], q, p], [[0, DEEP], [w, DEEP], [w, q[1]], [0, p[1]]], { solid: true });
        neon(k, seed > 1 ? JADE : WARM, 2).bar(p, q, 0.32);
        for (let y = 1; y < 5; y++) { ledge4(k, p, q, p[1] - y * 34, 4); }
      }
      // Two horns at the crest, a gate you can see from the start.
      const crest = rows[n - 4], yaw = track.yaw(2330);
      for (const e of [-1, 1]) k.at(crest.m.x + crest.side.x * e * (crest.half + 3), crest.m.y - 30, crest.m.z + crest.side.z * e * (crest.half + 3), yaw, () => {
        const p = chamfer(8, 15, 2), q = shift(chamfer(1.6, 3, 0.5), e * -5, -4);
        plain(k, DARK).prism(p, -60, 40); offices(k, DARK, 33, 1.6).prism(p, 40, 74, { to: shift(scale(p, 0.7), e * -1.2, -1) }); metal(k, PALE).prism(shift(scale(p, 0.7), e * -1.2, -1), 74, 142, { to: q });
        neon(k, WARM, 2).bar([-e * 4.3, 20, 0], [-e * 4.2, 74, -1], 0.35).bar([-e * 4.2, 74, -1], [e * -5.6, 142, -4], 0.32); mast(k, e * -5, 142, -4, 18, 0.4);
        k.lamp(-e * 4, 60, 0, 26, WARM, 0.4); k.lamp(-e * 5, 110, -3, 26, WARM, 0.4); k.lamp(-e * 5, 140, -4, 34, WARM, 0.5);
      });
    },
  },

  // Two cliffs of light on the way down.
  canyon: {
    room: (t) => [[...at(t, 2560, -52, 0), 34, 150], [...at(t, 2560, 52, 0), 34, 150]],
    draw(k, track) {
      const [x, , z, yaw] = frame(track, 2560), r = rng(43);
      k.at(x, 0, z, yaw, () => {
        for (const e of [-1, 1]) k.at(e * 52, 0, 0, (-e * Math.PI) / 2, () => {
          const tops = [[-52, 40, 150], [-12, 38, 188], [28, 40, 132], [60, 24, 96]];
          tops.forEach(([cx, w, h], i) => {
            const p = shift(rect(w, 30 - (i % 2) * 4), cx, 0), f = 15 - (i % 2) * 2 + 0.2;
            (i % 2 ? homes(k, CONC, i, 2.2) : offices(k, DARK, 40 + i, 1.8)).prism(p, DEEP, h); k.at(cx, 0, 0, 0, () => rooftop(k, r, w, 30 - (i % 2) * 4, h, { masts: 2, water: 1 })); fins(k, p, -60, h, 4.5, 0.6, i % 2 ? CONC : DARK);
            for (let y = h - 14; y > -70; y -= 17) { lit(k, { slot: WARM, w: 1.5 }).box(cx, y, f + 0.7, w - 3, 0.28, 0.2, { bottom: true }); if (k.detail && (y | 0) % 2) k.lamp(cx, y, f + 1, 14, WARM, 0.12); }
            if (k.detail) { plain(k, PALE); for (let y = -60; y < h - 6; y += FLOOR * 3) k.box(cx, y, f - 0.2, w - 6, 0.4, 1.8, { bottom: true }); k.at(cx, 0, f - 0.2, 0, () => dressWall(k, r, w, -40, h - 8, 0, { cell: 2.2, balconies: i % 2 ? 4 : 0, coolers: i % 2 ? 50 : 8, pipes: 2, signs: 2 })); }
          });
          blade(k, -31, 40 + e * 7, 15, 0, 74 + e * 6, 7, e > 0 ? AMBER : CYAN, 0.31 + e * 0.17); blade(k, 9, 10 - e * 9, 13, 0, 60 - e * 8, 6, e > 0 ? JADE : AMBER, 0.83 + e * 0.09); screen(k, 28, 40, 15.2, 0, 30, 52, e > 0 ? 0.02 : 0.2);
          mast(k, -12, 188, 0, 40, 0.8); mast(k, -52, 150, 0, 24, 0.6);
        });
      });
    },
  },

  // Pipe bridge over the low run, with a dead crane beside it.
  pipes: {
    room: (t) => [[...at(t, 3060, -57, 0), 30, 30], [...at(t, 3060, 57, 0), 30, 30]],
    draw(k, track) {
      k.at(...frame(track, 3060), () => {
        for (const e of [-1, 1]) {
          const p = shift(rect(24, 24), e * 57, 0);
          plain(k, CONC).prism(p, DEEP, 57, { to: shift(rect(20, 20), e * 57, 0) }); roof(k).cap(shift(rect(20, 20), e * 57, 0), 57);
          for (const [a, b] of [[-5, -5], [5, 4]]) { metal(k, RUST).prism(shift(ngon(2.6, 14), e * 57 + a, b), 57, 96, { smooth: true, to: shift(ngon(2.1, 14), e * 57 + a, b) }); neon(k, AMBER, 1.6); k.lamp(e * 57 + a, 97, b, 18, AMBER, 0.5); tubeRing(k, shift(ngon(2.1, 14), e * 57 + a, b), 95, AMBER, 1.5, 0.2, 0.05); }
          for (let y = 45; y > -60; y -= 15) { lit(k, { slot: AMBER, w: 1.1 }).box(e * 57, y, 11.4 + 0.02 * (57 - y), 9, 0.4, 0.3, { bottom: true }); }
        }
        for (const [y, z, q, tint] of [[50, -5, 1.9, RUST], [50, 0, 1.5, TEAL], [50, 5, 2.1, SAND], [55, -2.4, 1.2, PALE], [55, 2.6, 1.3, RUST]]) { metal(k, tint).tube([[-48, y, z], [48, y, z]], q, 12); metal(k, DARK); for (let x = -42; x <= 42; x += 12) k.tube([[x - 0.35, y, z], [x + 0.35, y, z]], q + 0.28, 12); }
        solidOnly(k, () => k.box(0, 47.8, 0, 96, 9, 14, { solid: true, bottom: true }));
        metal(k, PALE); for (let x = -48; x < 48; x += 8) for (const z of [-7.4, 7.4]) k.bar([x, 46.6, z], [x + 4, 58, z], 0.22).bar([x + 4, 58, z], [x + 8, 46.6, z], 0.22);
        for (const z of [-7.4, 7.4]) k.bar([-48, 46.6, z], [48, 46.6, z], 0.4).bar([-40, 58, z], [48, 58, z], 0.4);
        lit(k, { slot: AMBER, w: 1.5 }); for (let x = -30; x <= 30; x += 12) { k.box(x, 46, 7.4, 3, 0.35, 0.4, { bottom: true }); k.lamp(x, 45.6, 7.6, 9, AMBER, 0.6); }
        wideSign(k, 0, 59.5, 6, 0, 28, 6, JADE, 0.83);
      });
    },
  },

  // The Cut: a service alley straight through the block the line bends round. No lanterns, only walls.
  cut: {
    room: () => [[-8, -2752, 0, 150, 420]],
    draw(k) {
      const r = rng(77), isle = [[-24, -2682], [6, -2682], [35, -2724], [49, -2775], [51, -2815], [43, -2866], [25, -2906], [3, -2906]], yaw = Math.atan2(-(ALLEY[1][0] - ALLEY[0][0]), -(ALLEY[1][2] - ALLEY[0][2]));
      homes(k, CONC, 71, 2.3).prism(isle, DEEP, 96); roof(k).cap(isle, 96); ledge0(k, isle, 40, 5); ledge0(k, isle, 94, 3); slabs0(k, isle, -30, 92, FLOOR * 2);
      const flat = isle.map(([x, z]) => [x - 14, z + 2780]);
      k.at(14, 0, -2780, 0, () => { rooftop(k, r, 36, 110, 96.05, { water: 1, masts: 2 }); if (k.detail) flat.forEach(([x, z], i) => { const [a, b] = flat[(i + 1) % flat.length], w = Math.hypot(a - x, b - z); if (w > 24) k.at((x + a) / 2, 0, (z + b) / 2, Math.atan2(-(b - z), a - x), () => dressWall(k, r, w, -34, 90, 0, { balconies: i === 6 || i === 7 ? 5 : 3, coolers: Math.round(w * 2.4), pipes: 5, signs: i === 0 ? 0 : 3, stairs: i === 7 ? 1 : 0 })); }); });
      // The prow: big sign for the fork, lit arrows both ways.
      k.at(-9, 0, -2681.6, 0, () => {
        screen(k, 0, 30, 0, 0, 26, 40, 0.2, JADE); neon(k, AMBER, 1.9);
        for (let i = 0; i < 4; i++) k.bar([-4 + i * 5, 14, 1.2], [0 + i * 5, 18, 1.2], 0.32).bar([0 + i * 5, 18, 1.2], [-4 + i * 5, 22, 1.2], 0.32);
        k.lamp(4, 18, 4, 24, AMBER, 0.45);
      });
      // Across the alley, three old blocks shoulder to shoulder.
      k.at(...ALLEY[0], yaw, () => {
        [[-32, 34, 74, CONC, 30], [-150, 78, 118, SAND, 34], [-268, 46, 92, TEAL, 30]].forEach(([z, top, w, tint, d], i) => {
          const x = -11 - d / 2, pts = shift(rect(d, w), x, z);
          homes(k, tint, 73 + i, 2.2).prism(pts, DEEP, top + 20); k.at(x, 0, z, 0, () => rooftop(k, r, d, w, top + 20, { water: 1, masts: 1 }));
          k.at(-11, 0, z, Math.PI / 2, () => { dressWall(k, r, w, -40, top + 16, 0, { cell: 2.2, balconies: 6, coolers: 150, pipes: 8, signs: 5, stairs: 1, lights: 14 }); });
        });
        // Entrance: a frame of light, then catwalks and ducts to duck under.
        neon(k, JADE, 2.4).bar([-10.6, -30, 0], [-10.6, 26, 0], 0.4).bar([10.6, -30, -6], [10.6, 26, -6], 0.4).bar([-10.6, 26, 0], [10.6, 26, -6], 0.4);
        for (let i = 0; i < 3; i++) k.bar([-6, 30 + i * 4, 0.5], [0, 26.6 + i * 4, 0.5], 0.3).bar([0, 26.6 + i * 4, 0.5], [6, 30 + i * 4, 0.5], 0.3);
        k.lamp(0, 24, 3, 20, JADE, 0.35); k.lamp(-9, 0, 3, 14, JADE, 0.3); k.lamp(9, 0, 0, 14, JADE, 0.3);
        for (const [z, y] of [[-70, 24], [-128, 33], [-196, 34], [-250, 46]]) {
          metal(k, RUST).box(0, y, z, 22, 0.3, 2.4, { bottom: true, solid: true }); railing(k, [[-11, z + 1.2], [11, z + 1.2], [11, z - 1.2], [-11, z - 1.2]], y + 0.3, 1.1, 2.4); lit(k, { slot: WARM, w: 2 }).box(0, y - 0.2, z, 3, 0.15, 0.4, { bottom: true }); k.lamp(0, y - 1.5, z, 13, WARM, 0.5);
        }
        // Gold brackets on the bare walls, where a rope wants to go.
        for (const [e, z, y] of [[1, -40, 8], [-1, -135, 18], [1, -250, 30]]) k.at(e * 10.7, y, z, (-e * Math.PI) / 2, () => {
          metal(k, [0.45, 0.30, 0.10]).box(0, -2.6, 0.3, 5.2, 5.2, 0.7, { bottom: true, solid: true }); k.use(K.NEON, { tint: [1.0, 0.72, 0.22], w: 3 }).box(0, -0.9, 0.8, 1.8, 1.8, 0.6, { bottom: true });
          k.use(K.NEON, { tint: [1.0, 0.62, 0.16], w: 1.7 }); for (const a of [-3.4, 3.4]) k.bar([a, -3.4, 0.5], [a, 3.4, 0.5], 0.13).bar([-3.4, a, 0.5], [3.4, a, 0.5], 0.13);
          k.lamp(0, 0, 2.5, 15, AMBER, 0.8);
        });
        for (const [z, y] of [[-40, 30], [-100, 38], [-160, 41], [-222, 50]]) metal(k, TEAL).tube([[-11, y, z], [11, y, z]], 0.9, 8);
        for (let i = 0; i < 9; i++) { const z = -20 - i * 30, y = 4 + i * 4.4; neon(k, i % 2 ? JADE : CYAN, 1.5).box(-10.7, y - 14, z, 0.16, 9, 0.16, { bottom: true }); k.lamp(-9.4, y - 9, z, 12, i % 2 ? JADE : CYAN, 0.6); }
      });
    },
  },

  // A standing ring to fly through, the last thing before the crown.
  halo: {
    room: (t) => [[...at(t, 3294, 0, 0), 124, 26]],
    draw(k, track) {
      const n = 48, R = 44, [x, y, z, yaw] = frame(track, 3294);
      k.at(x, y + 8, z, yaw, () => {
        const ring = (r, d) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r, d]);
        const a = ring(R, 3), b = ring(R, -3), c = ring(R + 5.5, 4.2), d = ring(R + 5.5, -4.2);
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n, uv = [[0, i * 4.3], [6, i * 4.3], [6, i * 4.3 + 4.3], [0, i * 4.3 + 4.3]];
          if (i % 4 < 3) k.use(K.NEON, { slot: i % 8 < 4 ? CYAN : AMBER, w: 0.9 }); else metal(k, PALE);
          k.quad([a[j], a[i], b[i], b[j]], uv, { solid: true });
          metal(k, i % 4 === 3 ? PALE : DARK);
          k.quad([c[i], c[j], d[j], d[i]], uv, { solid: true }); k.quad([a[i], c[i], c[j], a[j]].reverse(), uv, { solid: true }); k.quad([b[i], b[j], d[j], d[i]].reverse(), uv, { solid: true });
          if (i % 4 === 3) { neon(k, WARM, 1.6); for (const [p, q] of [[a, c], [b, d]]) k.bar(mid(p[i], p[j]), mid(q[i], q[j]), 0.22); }
        }
        tubeZ(k, R + 0.2, 3.3, n, CYAN); tubeZ(k, R + 5.4, 4.4, n, AMBER); tubeZ(k, R + 0.2, -3.3, n, CYAN);
        for (let i = 0; i < 8; i++) { const p = ring(R, 3)[i * 6]; k.lamp(p[0], p[1], 4, 20, i % 2 ? AMBER : CYAN, 0.32); }
        for (const e of [-1, 1]) { plain(k, CONC).prism(shift(rect(9, 12), e * 53, 0), -250, 12, { to: shift(rect(6, 9), e * 51, 0) }); roof(k).cap(shift(rect(6, 9), e * 51, 0), 12); neon(k, CYAN, 1.4).bar([e * 55.6, -90, 6.2], [e * 53, 11, 4.8], 0.18); }
      });
    },
  },

  // The finish: a floodlit landing pad on the crown of the last tower.
  crown: {
    room: (t) => [[...end(t, 84), 130, 130], [...end(t, 176), 180, 40], [...end(t, 620), 210, 860]],
    draw(k, track) {
      const p = track.at(track.length).clone().addScaledVector(track.tangent(track.length).clone().setY(0).normalize(), 84), yaw = track.yaw(track.length);
      k.at(p.x, p.y - 34, p.z, yaw, () => {
        const pad = ngon(50, 16), body = ngon(40, 16);
        k.use(K.DECK, { tint: [0.17, 0.175, 0.19], w: 34 }).cap(pad, 0); metal(k, DARK).prism(pad, -2.6, 0); metal(k, DARK).prism(scale(body, 0.99), -22, -2.6, { to: pad });
        offices(k, DARK, 60, 1.8).prism(body, -250, -22); for (const y of [-60, -100]) { ledge(k, body, y, 5, 0.6, PALE); tubeRing(k, body, y + 5.2, AMBER, 1.5, 0.3, 0.8); }
        tubeRing(k, pad, 0.3, AMBER, 2.0, 0.28, 0.3); tubeRing(k, pad, -2.7, CYAN, 1.5, 0.28, 0.4); tubeRing(k, body, -22, WARM, 1.2, 0.3, 0.6);
        // Ribs under the pad, lights round its rim, floodlight masts at the corners.
        for (let i = 0; i < 16; i++) {
          const [a, b] = ngon(50, 16, 0)[i], [c, d] = ngon(40.4, 16, 0)[i];
          metal(k, PALE).bar([c, -34, d], [a, -2.8, b], 0.7); neon(k, WARM, 1.5).box(a * 0.96, 0, b * 0.96, 0.6, 0.45, 0.6); k.lamp(a * 0.96, 0.6, b * 0.96, 6, WARM, 0.55);
        }
        for (const [a, b] of [[-37, 26], [37, 26], [-40, -20], [40, -20]]) {
          const l = Math.hypot(a, b), x = a / l, z = b / l; metal(k, PALE).bar([a, 0, b], [a * 1.05, 24, b * 1.05], 0.45).bar([a * 1.12, 0, b * 1.12], [a * 1.05, 17, b * 1.05], 0.25);
          lit(k, { tint: [1, 0.93, 0.82], w: 5 }); for (const o of [-1.7, 0, 1.7]) for (const h of [22, 24]) k.box(a * 1.05 - x * 0.8 - z * o, h, b * 1.05 - z * 0.8 + x * o, 1.3, 1.3, 0.8, { bottom: true });
          k.lamp(a * 1.0, 22, b * 1.0, 15, WARM, 0.55);
        }
        // Lounge at the back, with the winner's wall over it.
        const back = shift(rect(44, 10), 0, -40);
        offices(k, DARK, 61, 1.6).prism(back, 0, 9); roof(k).cap(back, 9); lit(k, { slot: WARM, w: 0.9, h: 3 }).box(0, 1, -34.9, 40, 6.4, 0.1);
        screen(k, 0, 12, -40, 0, 40, 20, 0.14, CYAN); metal(k); for (const x of [-18, -6, 6, 18]) k.bar([x, 9, -41], [x, 33, -40.6], 0.35).bar([x, 9, -44], [x, 26, -41], 0.2);
        for (const s of [-1, 1]) { blade(k, s * 23, 2, -36, 0, 30, 5, s > 0 ? JADE : AMBER, 0.31); mast(k, s * 20, 9, -43, 48, 0.6); }
        // Chequered light across the pad where you land, and rows of seats down both sides under a wide screen each.
        for (let i = 0; i < 20; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) lit(k, { slot: WARM, w: 0.9, h: 4 }).cap(shift(rect(2.6, 2.6), -24.7 + i * 2.6, 17 + j * 2.6), 0.04, { solid: false });
        for (const [q, slot, g] of [[43, AMBER, 1.6], [30, WARM, 1.1], [15, AMBER, 1.6]]) tubeRing(k, ngon(q, 32), 0.12, slot, g, 0.2, 0);
        const r = rng(9);
        for (const s of [-1, 1]) k.at(s * 34, 0, -9, -s * 1.15, () => {
          for (let i = 0; i < 6; i++) { plain(k, CONC).box(0, 0, -i * 1.5, 34, 0.9 + i * 0.9, 1.5); lit(k, { slot: i % 2 ? AMBER : WARM, w: 0.9 }).box(0, 0.75 + i * 0.9, -i * 1.5 + 0.76, 33, 0.1, 0.05, { top: false }); }
          crowd(k, r, k.detail ? 80 : 60, (q) => { const row = q.int(0, 5); return [q.range(-16.4, 16.4), 0.9 + row * 0.9, -row * 1.5 + q.range(-0.3, 0.3)]; }, true);
          screen(k, 0, 9.5, -10, 0, 34, 13, s > 0 ? 0.02 : 0.2, AMBER); metal(k); for (const x of [-15, 0, 15]) k.bar([x, 0, -10.6], [x, 10, -10.4], 0.4);
          k.lamp(-9, 5, 3, 26, WARM, 0.7); k.lamp(9, 5, 3, 26, WARM, 0.7);
        });
        // Two horns stand wide of the pad and leave the sky between them open.
        const Z = -92;
        for (const s of [-1, 1]) {
          const legs = [[s * 74, -250], [s * 71, 0], [s * 66, 40], [s * 60, 78], [s * 52, 112], [s * 45, 134]], wide = [15, 13, 10, 7, 4.4, 1.6];
          for (let i = 0; i < 5; i++) { const p = shift(chamfer(wide[i], wide[i] * 1.5, wide[i] * 0.2), legs[i][0], Z), q = shift(chamfer(wide[i + 1], wide[i + 1] * 1.5, wide[i + 1] * 0.2), legs[i + 1][0], Z); (i ? metal(k, i % 2 ? PALE : DARK) : offices(k, DARK, 63, 1.6)).prism(p, legs[i][1], legs[i + 1][1], { to: q }); neon(k, WARM, 1.6).bar([legs[i][0] - s * wide[i] * 0.52, legs[i][1], Z + wide[i] * 0.5], [legs[i + 1][0] - s * wide[i + 1] * 0.52, legs[i + 1][1], Z + wide[i + 1] * 0.5], 0.24); }
          k.lamp(s * 60, 60, Z + 6, 26, WARM, 0.5); mast(k, s * 45, 134, Z, 22, 0.4);
        }
        crowd(k, r, 60, (q) => { const t = q() * 6.3, e = q.range(41, 47); return [Math.cos(t) * e, 0, Math.sin(t) * e]; });
      });
    },
  },
};

// Straight through the block, from the bottom of the drop to where the bend comes back.
export const ALLEY = [[-46, 0, -2556], [-3, 0, -2950]];
function ledge0(k, pts, y, h) { const c = pts.reduce((a, [x, z]) => [a[0] + x / pts.length, a[1] + z / pts.length], [0, 0]); k.at(c[0], 0, c[1], 0, () => ledge(k, pts.map(([x, z]) => [x - c[0], z - c[1]]), y, h, 0.7, PALE)); }
function slabs0(k, pts, y0, y1, step) { const c = pts.reduce((a, [x, z]) => [a[0] + x / pts.length, a[1] + z / pts.length], [0, 0]); k.at(c[0], 0, c[1], 0, () => slabs(k, pts.map(([x, z]) => [x - c[0], z - c[1]]), y0, y1, step, 0.4, 0.3, CONC)); }
function at(track, s, r, along) { const p = track.place(s, r, 0), t = track.tangent(s).clone().setY(0).normalize(); return [p.x + t.x * along, p.z + t.z * along, track.yaw(s)]; }
function end(track, ahead) { const p = track.at(track.length).clone().addScaledVector(track.tangent(track.length).clone().setY(0).normalize(), ahead); return [p.x, p.z, track.yaw(track.length)]; }
const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
function tubeZ(k, r, z, n, slot) { neon(k, slot, 2.0); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; k.bar([Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(b) * r, Math.sin(b) * r, z], 0.24); } }
function tubeAt(k, x, y, z, r, n, slot, t) { neon(k, slot, 1.9); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; k.bar([x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z], t); } }
function ledge4(k, p, q, y, h) {
  const n = new Vector3(-(q[2] - p[2]), 0, q[0] - p[0]).normalize().multiplyScalar(0.4);
  plain(k, DARK); k.quad([[p[0] + n.x, y, p[2] + n.z], [q[0] + n.x, y, q[2] + n.z], [q[0] + n.x, y + h, q[2] + n.z], [p[0] + n.x, y + h, p[2] + n.z]], [[0, 0], [60, 0], [60, h], [0, h]]);
}

export function buildPiece(name, track, full, detail = true) {
  const k = new Kit(full, detail);
  PIECES[name].draw(k, track);
  return k;
}
export const rooms = (track) => Object.values(PIECES).flatMap((p) => p.room(track));
