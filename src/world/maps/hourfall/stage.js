import { Matrix4, Vector3 } from 'three';
import { ngon } from '../skyline/kit.js';
import { LIME, M, Mason, PALE, SOOT, TAU, apexOf, brass, circle, gilt, iron, lamp, lancet, lead, stone, wood } from './mason.js';
import { GLASS, S, START, circles, track } from './route.js';
import * as T from './tower.js';

// What stands once on the way: the terrace you start from, the hourglass, the bell, the terrace you land on, and the
// towers on the horizon.

const facing = (s) => { const p = track.at(s).clone(), t = track.tangent(s).clone().setY(0).normalize(); return { p, t, yaw: Math.atan2(-t.x, -t.z) }; };
const place = (x, y, z, yaw = 0) => new Matrix4().makeRotationY(yaw).setPosition(x, y, z);

// A round balcony on a vaulted stalk, its floor a compass of brass let into marble. It opens to the way you leave by.
function terrace(k, R, high, detail, { open = 0.62, back = false } = {}) {
  const n = detail > 1 ? 72 : 32;
  k.use(M.MARBLE, { tint: [0.62, 0.57, 0.50], w: 1.6, h: 1.6 });
  k.cap(ngon(R, 48), 0, { solid: true });
  stone(k, PALE, { w: 1.6, h: 0.7 });
  k.turned([[R - 2.2, -3.4], [R - 0.6, -2.4], [R - 0.6, -1.5], [R + 0.5, -1.0], [R + 0.5, -0.1], [R, 0]], n, { solid: true });
  // Ribs gather under it into one shaft that goes down through the clouds.
  stone(k, LIME, { w: 2.2, h: 1.0 });
  k.turned([[6.2, -high], [5.2, -high * 0.6], [4.4, -26], [4.7, -20], [6.6, -13], [10, -7.6], [R - 2.2, -3.4]], detail > 1 ? 32 : 12, { solid: true });
  if (detail) for (let i = 0; i < 16; i++) k.at(0, 0, 0, (i / 16) * TAU, (q) => { stone(q, PALE); q.tube([[0, -24, 4.7], [0, -19, 5.4], [0, -13, 7.2], [0, -8, 10.4], [0, -4.6, R - 3.6], [0, -2.6, R - 0.7]], 0.36, detail > 1 ? 7 : 4); });
  if (detail) for (const y of [-26, -46, -70]) k.turned([[4.5, y - 0.9], [5.6, y], [4.5, y + 0.9]], detail > 1 ? 32 : 12);
  // Balusters and a rail. `open` is half the gap in front, in radians.
  const posts = detail > 1 ? 68 : 24;
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * TAU, off = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))), rear = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    if (off < open || (back && rear < open)) continue;
    k.at(Math.sin(a) * (R - 0.55), 0, Math.cos(a) * (R - 0.55), a, (q) => {
      stone(q, PALE);
      if (detail && i % 8 === 0) { q.brick(0, 0.75, 0, 0.8, 1.5, 0.8); q.brick(0, 1.58, 0, 1.0, 0.18, 1.0); q.at(0, 1.66, 0, 0, (p) => p.turned([[0.14, 0], [0.34, 0.3], [0.30, 0.55], [0.05, 0.75]], 10)); }
      else if (detail > 1) q.turned([[0.16, 0.14], [0.09, 0.3], [0.17, 0.6], [0.09, 1.0], [0.15, 1.16]], 8);
      q.brick(0, 0.08, 0, 2 * R * Math.sin(Math.PI / posts) + 0.04, 0.16, 0.46); q.brick(0, 1.24, 0, 2 * R * Math.sin(Math.PI / posts) + 0.04, 0.2, 0.5, { solid: false });
    });
  }
  if (!detail) return k;
  brass(k, [0.84, 0.58, 0.26]);
  for (const [r, w] of [[R - 2.4, 0.22], [R - 3.0, 0.1], [R * 0.46, 0.18]]) k.turned([[r - w, 0.005], [r - w, 0.02], [r + w, 0.02], [r + w, 0.005]], n, { smooth: false });
  for (let i = 0; i < 24; i++) k.at(0, 0.022, 0, (i / 24) * TAU, (q) => { const a = R * 0.48, b = R - 3.2, w = i % 6 ? (i % 2 ? 0.05 : 0.10) : 0.5; q.face([-w, 0, b], [0, 0, i % 6 ? b : b + 0.4], [0, 0, a], [-0.02, 0, a]).face([0, 0, i % 6 ? b : b + 0.4], [w, 0, b], [0.02, 0, a], [0, 0, a]); });
  gilt(k); for (let i = 0; i < 8; i++) k.at(0, 0.024, 0, (i / 8) * TAU, (q) => { const long = R * (i % 2 ? 0.26 : 0.42), w = R * 0.05; q.face([-w, 0, R * 0.09], [0, 0, 0], [0, 0, long], [-w, 0, R * 0.09]).face([0, 0, 0], [w, 0, R * 0.09], [0, 0, long], [0, 0, 0]); });
  return k;
}

export const START_AT = place(START[0], START[1] - 1.4, START[2], 0);
export function start(k, detail = 2) {
  k.within(START_AT, (q) => {
    terrace(q, 17, 130, detail);
    if (!detail) return;
    // Two lamps, and a telescope somebody left pointing at the tower.
    for (const s of [-1, 1]) q.at(s * 12.4, 0, 8.6, 0, (p) => { iron(p); p.turned([[0.4, 0], [0.4, 0.4], [0.2, 0.8], [0.12, 1.4], [0.09, 5.0], [0.2, 5.2]], 10); lamp(p, 3.2); p.at(0, 5.2, 0, 0, (u) => u.turned([[0.05, 0], [0.36, 0.3], [0.36, 0.7], [0.05, 1.0]], 12)); });
    q.at(-10.6, 0, -4.2, 0.3, (p) => { wood(p); for (const a of [0, 2.1, 4.2]) p.bar([0, 1.9, 0], [Math.sin(a) * 1.0, 0, Math.cos(a) * 1.0], 0.07); brass(p); p.within(new Matrix4().makeRotationX(0.55).setPosition(0, 2.0, 0), (u) => u.within(new Matrix4().makeRotationX(-Math.PI / 2), (w) => w.turned([[0.10, -1.1], [0.13, -1.0], [0.13, 0.1], [0.18, 0.12], [0.18, 1.4], [0.22, 1.42], [0.22, 1.7], [0.02, 1.7]], 14))); });
  });
  return k;
}

// Below the last ring, a wider one with room for the podium.
export const END = (() => { const { p, t, yaw } = facing(track.length); return { p, t, yaw, ahead: 64, u: -16 }; })();
export const END_AT = place(END.p.x + END.t.x * END.ahead, END.p.y + END.u, END.p.z + END.t.z * END.ahead, END.yaw + Math.PI);
export function finish(k, detail = 2) {
  k.within(END_AT, (q) => {
    terrace(q, 24, 260, detail, { open: 0.5 });
    // Behind the podium, half a ring of columns.
    const n = 9;
    for (let i = 0; i < n; i++) { const a = -1.15 + (2.3 * i) / (n - 1); q.at(Math.sin(a) * 20, 0, Math.cos(a) * 20, a, (p) => { stone(p, PALE, { w: 1.2, h: 1.2 }); p.brick(0, 0.4, 0, 2.2, 0.8, 2.2); p.turned([[0.95, 0.8], [0.82, 1.3], [0.70, 9.6], [0.95, 10], [1.1, 10.6]], detail > 1 ? 16 : 8, { solid: true }); p.brick(0, 11.0, 0, 2.4, 0.8, 2.4); }); if (i < n - 1) { const b = a + 2.3 / (n - 1), m = (a + b) / 2; q.at(Math.sin(m) * 19.8, 0, Math.cos(m) * 19.8, m, (p) => { stone(p, PALE, { w: 1.6, h: 0.8 }); p.brick(0, 12.3, 0, 2 * 20 * Math.sin((b - a) / 2) + 1.4, 1.8, 1.9, { solid: true }); p.brick(0, 13.4, 0, 2 * 20 * Math.sin((b - a) / 2) + 1.8, 0.4, 2.5); }); } }
  });
  return k;
}

// ---- the hourglass ----
const TALL = GLASS.top - GLASS.floor, FRAME = 92;
export const bulb = (k) => { const u = Math.abs(k * 2 - 1); return 27 + 51 * Math.sin((Math.min(1, u * 1.10) * Math.PI) / 2) ** 1.55 - 7 * Math.max(0, u - 0.86) / 0.14; };
export function hourglass(k, detail = 2) {
  const n = detail > 1 ? 96 : 40;
  k.within(new Matrix4().makeTranslation(GLASS.x, 0, GLASS.z), (q) => {
    const plate = (y, up) => {
      // Carved oak between bands of brass, open in the middle.
      const d = up ? 1 : -1, flat = (list) => (up ? list : [...list].reverse()).map(([r, h]) => [r, y + h * d]);
      wood(q, [0.20, 0.105, 0.055], 0.2); q.turned(flat([[66, 0.2], [66, -0.4], [98, -0.4], [103, 1.6], [104, 4.2], [101, 6.6], [102, 9.2], [98, 11.6], [66, 11.6], [66, 0.2]]), n, { solid: true });
      brass(q); for (const [r, h, t] of [[103.6, 3.0, 0.7], [101.8, 7.9, 0.6], [98.6, 11.7, 0.9], [99.6, 0.2, 0.9]]) q.turned(flat([[r - t, h - t], [r + t * 0.7, h - t * 0.7], [r + t, h], [r + t * 0.7, h + t * 0.7], [r - t, h + t]]), n);
      gilt(q); q.turned(flat([[66.2, -0.6], [64.6, 0.4], [64.0, 5], [64.8, 11], [66.4, 12.2]]).reverse(), n);
      if (detail > 1) for (let i = 0; i < 12; i++) q.at(0, y + 5.4 * d, 0, (i / 12) * TAU, (p) => { gilt(p); p.at(0, 0, 103.0, 0, (u) => u.within(new Matrix4().makeRotationX(Math.PI / 2), (w) => w.turned([[2.2, 0.2], [2.0, 1.0], [1.0, 1.5], [0.01, 1.7]], 18))); });
    };
    plate(GLASS.top + 1, true); plate(GLASS.floor - 1, false);
    // Six columns, turned like balusters.
    for (let i = 0; i < 6; i++) q.at(Math.sin((i / 6) * TAU + 0.26) * FRAME, 0, Math.cos((i / 6) * TAU + 0.26) * FRAME, 0, (p) => {
      const y = (t) => GLASS.floor + 1 + t * (TALL - 1);
      wood(p, [0.215, 0.115, 0.060], i); p.turned([[5.2, y(0)], [5.2, y(0.012)], [3.0, y(0.03)], [4.4, y(0.055)], [2.6, y(0.08)], [2.2, y(0.12)], [3.7, y(0.27)], [2.6, y(0.40)], [2.0, y(0.44)], [3.4, y(0.47)], [3.4, y(0.53)], [2.0, y(0.56)], [2.6, y(0.60)], [3.7, y(0.73)], [2.2, y(0.88)], [2.6, y(0.92)], [4.4, y(0.945)], [3.0, y(0.97)], [5.2, y(0.988)], [5.2, y(1)]], detail > 1 ? 22 : 10, { solid: true });
      brass(p); if (detail) for (const t of [0.08, 0.44, 0.47, 0.53, 0.56, 0.92]) p.turned([[2.5, y(t) - 1.0], [3.3, y(t)], [2.5, y(t) + 1.0]], detail > 1 ? 22 : 10);
    });
    // A collar holds the neck.
    brass(q); q.turned([[29.2, GLASS.floor + TALL / 2 - 4], [31.4, GLASS.floor + TALL / 2 - 3], [30.2, GLASS.floor + TALL / 2], [31.4, GLASS.floor + TALL / 2 + 3], [29.2, GLASS.floor + TALL / 2 + 4]], n);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26; q.tube([[Math.sin(a) * 31, GLASS.floor + TALL / 2, Math.cos(a) * 31], [Math.sin(a) * 62, GLASS.floor + TALL / 2 + 6, Math.cos(a) * 62], [Math.sin(a) * (FRAME - 3), GLASS.floor + TALL / 2, Math.cos(a) * (FRAME - 3)]], 0.8, 8); }
    // Sand has heaped up against the glass and slides toward the dial.
    k.use(M.SAND, { tint: [0.74, 0.53, 0.28] }); q.turned([[46, GLASS.floor - 3], [52, GLASS.floor + 1], [60, GLASS.floor + 9], [68, GLASS.floor + 20], [74, GLASS.floor + 30], [77.5, GLASS.floor + 34]].reverse(), n);
    // The dial itself: a rim and twelve hours round the way out.
    q.at(0, GLASS.floor - 3, 0, 0, (p) => { gilt(p); p.turned([[43, 0], [44, 1.6], [46.4, 1.9], [47.4, 0.4]].reverse(), n); iron(p, [0.02, 0.02, 0.03]); });
  });
  return k;
}
// What the glass is to the touch.
export function glassSolid(k) { return k.within(new Matrix4().makeTranslation(GLASS.x, 0, GLASS.z), (q) => q.ghost((p) => p.turned(Array.from({ length: 25 }, (_, i) => [bulb(i / 24), GLASS.floor + TALL * (i / 24)]), 40, { solid: true }))); }

// ---- the bell ----
export const BELL_AT = (() => { const s = circles.moon2.to + 204, { p, yaw } = facing(s); return { s, p, yaw, high: 44 }; })();
// Two pylons out of the clouds and an arch between them that carries the bell over your head.
export function belfry(k, detail = 2) {
  const { p, yaw, high } = BELL_AT, gap = 58, H = high + 26;
  k.within(place(p.x, p.y, p.z, yaw), (q) => {
    for (const s of [-1, 1]) q.at(s * (gap / 2 + 7), 0, 0, 0, (u) => {
      for (const [y0, y1, w, d] of [[-p.y - 95, -110, 22, 20], [-110, -40, 18, 16.5], [-40, 8, 15, 14], [8, high + 2, 13, 12]]) {
        stone(u, LIME, { w: 2.8, h: 1.2 }); u.brick(0, (y0 + y1) / 2, 0, w, y1 - y0, d, { solid: true, skip: 'u' });
        if (!detail) continue;
        stone(u, PALE); u.brick(0, y1 - 0.8, 0, w + 1.6, 1.6, d + 1.6);
        if (detail > 1) for (const [a, half, reach] of [[0, w, d / 2], [Math.PI, w, d / 2], [Math.PI / 2, d, w / 2], [-Math.PI / 2, d, w / 2]]) u.at(0, 0, 0, a, (v) => { for (const x of [-half / 4, half / 4]) { const o = lancet(half * 0.3, Math.max(y0 + 4, y1 - 44), y1 - 8, { n: 4, x }); stone(v, SOOT); v.sheet(o, [], (a1, b1) => [a1, b1, reach + 0.02], { solid: false }); stone(v, PALE); v.bead(o, reach + 0.1, 0.28, { n: 5, closed: true }); } });
      }
      stone(u, PALE); u.at(0, high + 2, 0, 0, (v) => { for (let i = 0; i < 4; i++) v.at(0, 0, 0, (i * Math.PI) / 2, (o) => o.face([-6.6, 0, 6.2], [6.6, 0, 6.2], [0, 11, 6.2], [-6.6, 0, 6.2])); v.skin([[5.4, 2], [4.0, 9], [2.0, 20], [0.3, 34]].map(([r, y]) => ngon(r, 8).map(([x, z]) => [x, y, z]).reverse()), { solid: true }); gilt(v); v.at(0, 34, 0, 0, (o) => o.turned([[0.3, 0], [1.1, 1.1], [1.1, 2], [0.2, 3], [0.05, 8]], 12)); });
    });
    const arch = lancet(gap, high - 24, high - 8, { n: detail > 1 ? 9 : 5, sharp: 0.62 }), top = apexOf(gap, high - 8, 0.62);
    for (const [z, flip] of [[3.6, false], [-3.6, true]]) { stone(q, LIME, { w: 2.0, h: 1.0 }); q.sheet([[-gap / 2 - 3, high - 24], [-gap / 2, high - 24], ...arch.slice(2).reverse().map(([x, y]) => [x, y]), [gap / 2, high - 24], [gap / 2 + 3, high - 24], [gap / 2 + 3, H - 6], [0, H + 14], [-gap / 2 - 3, H - 6]], [], (x, y) => [x, y, z], { flip }); }
    stone(q, PALE); q.reveal(arch.slice(1), arch.slice(1), -3.6, 3.6, { solid: true });
    if (detail) { q.bead(arch.slice(2), 3.8, 0.5).bead(arch.slice(2), -3.8, 0.5); for (const s of [-1, 1]) q.bar([s * (gap / 2 + 3), H - 6, 0], [0, H + 14, 0], 2.0); const r = circle(3.6, 0, top + 6, 16); for (const [z, flip] of [[3.64, false], [-3.64, true]]) { lead(q, 0.5); q.sheet(r, [], (x, y) => [x, y, z], { flip, solid: false }); stone(q, PALE); q.bead(r, z, 0.45, { closed: true }); } }
    wood(q, [0.20, 0.12, 0.07]); q.brick(0, high - 1, 0, gap + 2, 2.4, 2.4, { solid: true });
  });
  return k;
}
// Hangs from y = 0 down, its mouth 21 m across.
export function bell(k) {
  k.use(M.BRASS, { tint: [0.52, 0.345, 0.17], seed: 3 });
  k.turned([[10.6, -19.0], [10.2, -17.6], [8.6, -14.6], [7.2, -10.6], [6.4, -6.4], [6.1, -3.2], [5.0, -1.4], [2.4, -0.6], [0.05, -0.5]], 56, { solid: true });
  k.turned([[0.05, -1.6], [4.4, -2.4], [5.4, -4], [5.8, -8], [6.8, -12], [8.4, -15.6], [9.8, -18.2], [10.6, -19.0]], 56);
  for (const [r, y] of [[10.35, -18.2], [9.35, -16], [8.9, -15.2], [6.35, -5.6], [6.28, -4.8]]) k.turned([[r - 0.1, y - 0.22], [r + 0.22, y], [r - 0.1, y + 0.22]], 56);
  k.bar([-1.6, 0.6, 0], [1.6, 0.6, 0], 0.7).bar([-1.4, -0.6, 0], [-1.4, 0.9, 0], 0.4).bar([1.4, -0.6, 0], [1.4, 0.9, 0], 0.4);
  return k;
}
export function clapper(k) { iron(k); k.turned([[0.3, -13], [0.26, 0]], 10).turned([[0.05, -19.4], [1.0, -18.6], [1.35, -17.4], [1.0, -16.2], [0.3, -13]], 18); return k; }

// ---- far off ----
// The same tower again, whole and plain, for the horizon. Its foot is y = 0.
export function distant(k) {
  k.within(new Matrix4().makeTranslation(-T.towerAt.x, 95, -T.towerAt.z), (q) => {
    T.feet(q, 0);
    for (const m of T.everyBay) q.within(m, (p) => T.bay(p, 0));
    for (const m of T.corners) q.within(m, (p) => T.corner(p, 0));
    // Floors behind its windows, or it reads as a cage against the sky.
    q.within(new Matrix4().makeTranslation(T.towerAt.x, 0, T.towerAt.z), (p) => { stone(p, [0.085, 0.080, 0.078]); p.turned([[2, T.FOOT + 8], [62, T.FOOT + 8], [62, T.TOP]], 24, { solid: false }); });
    q.within(new Matrix4().makeTranslation(T.towerAt.x, T.TOP, T.towerAt.z), (p) => { p.use(M.SLATE, { tint: [0.14, 0.15, 0.18], w: 2, h: 1.6 }); p.skin([[66, 0], [48, 30], [20, 95], [1, 190]].map(([r, y]) => ngon(r, 12).map(([x, z]) => [x, y, z]).reverse()), { solid: false }); });
    q.within(T.faceFrame(), (p) => T.face(p, 0));
  });
  return k;
}
export const DISTANT = [[-1500, 700, 0.9, 1.1], [1750, -300, 0.4, 0.8], [-900, -2100, 2.1, 1.25], [1500, 1500, 3.4, 0.95], [2300, -1900, 1.2, 1.4], [-2500, -900, 0.2, 1.0]].map(([x, z, yaw, size]) => new Matrix4().makeRotationY(yaw).scale(new Vector3(size, size, size)).setPosition(x, -190 * size, z));
// Wheels of the great works, sunk in the clouds: x, y, z, radius, teeth, lean, turn, speed.
export const SUNKEN = [[-900, -40, -150, 230, 44, 1.45, 0.5, 0.012], [980, -60, 420, 260, 50, 1.50, -0.6, -0.010], [860, -30, -760, 180, 36, 1.36, 0.9, 0.016], [-560, -70, 760, 210, 40, 1.52, 2.6, -0.013], [-820, -60, -1250, 280, 54, 1.42, 1.8, 0.009], [1300, -50, -1750, 240, 46, 1.48, 0.3, 0.011]];
export { Mason, S };
