import { rng } from '../../setpieces/util.js';
import { Carpenter, V } from './carpentry.js';

const mixV = (a, b, t) => V().lerpVectors(a, b, t);

// Boards laid side by side across a rectangle, none quite straight, a few missing.
function deck(c, x0, z0, x1, z1, y, { along = 'z', width = 0.36, gone = 0.03, stuff = 'wood', thick = 0.09 } = {}) {
  const { r } = c, [a0, a1, b0, b1] = along === 'z' ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
  for (let a = a0; a < a1 - 0.05; a += width) {
    if (r() < gone) continue;
    const cut = r() < 0.35 ? b0 + (b1 - b0) * (0.3 + 0.4 * r()) : null, w = width * (0.86 + 0.09 * r());
    for (const [p, q] of cut ? [[b0, cut - 0.02], [cut + 0.02, b1]] : [[b0, b1]]) {
      const e0 = p - (p === b0 ? r() * 0.22 : 0), e1 = q + (q === b1 ? r() * 0.22 : 0), h = y + (r() - 0.5) * 0.03, m = a + width / 2 + (r() - 0.5) * 0.02;
      along === 'z' ? c.beam(V(m, h, e0), V(m, h + (r() - 0.5) * 0.03, e1), w, thick, stuff) : c.beam(V(e0, h, m), V(e1, h + (r() - 0.5) * 0.03, m), w, thick, stuff);
    }
  }
  c.solidBox(x0, y - 0.3, z0, x1, y + thick / 2, z1);
}

// Posts down through the water, wrapped with rope and leaning a little.
function stilts(c, xs, zs, y, low = -6) {
  const { r } = c;
  for (const x of xs) for (const z of zs) {
    const lean = V((r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35);
    c.pole([V(x + lean.x, low, z + lean.z), V(x, y + 0.25 * r(), z)], (t) => 0.17 - 0.035 * t, 'tar', { sides: 7, solid: true });
    if (r() < 0.6) for (let k = 0; k < 3; k++) c.pole([0, 1, 2, 3, 4, 5].map((i) => V(x + Math.cos(i * 1.257) * 0.19, y - 0.5 - k * 0.07, z + Math.sin(i * 1.257) * 0.19)), 0.03, 'rope', { sides: 3 });
  }
  for (const z of zs) for (let i = 1; i < xs.length; i++) if (r() < 0.8) c.pole([V(xs[i - 1], 0.7 + r(), z + 0.16), V(xs[i], y - 0.5 - r() * 0.4, z + 0.16)], 0.065, 'bamboo', { sides: 5 });
  for (const x of xs) for (let i = 1; i < zs.length; i++) if (r() < 0.7) c.pole([V(x + 0.16, y - 0.5 - r() * 0.4, zs[i - 1]), V(x + 0.16, 0.8 + r(), zs[i])], 0.065, 'bamboo', { sides: 5 });
}

// Thatch in overlapping courses, every bundle a different length, so the eaves are ragged.
function thatch(c, w, d, y, rise, over = 1.1, courses = 5) {
  const { r } = c, half = d / 2 + over, x0 = -w / 2 - over * 0.8, x1 = w / 2 + over * 0.8;
  for (const side of [-1, 1]) {
    for (let k = 0; k < courses; k++) {
      const t0 = Math.max(0, k / courses - 0.02), t1 = (k + 1.45) / courses, n = 13;
      for (let i = 0; i < n; i++) {
        const u0 = x0 + ((x1 - x0) * i) / n, u1 = x0 + ((x1 - x0) * (i + 1)) / n, end = Math.min(1.1, t1 + (r() - 0.5) * 0.10), lift = 0.16 + 0.05 * r(), sag = 0.12 * Math.sin(((i + 0.5) / n) * 3.14);
        const at = (u, t, up) => V(u, y + rise * (1 - t) + up - sag * (1 - t), side * half * t);
        const a = at(u0, t0, 0.10), b = at(u1, t0, 0.10), p = at(u0, end, lift + 0.03 * r()), q = at(u1, end, lift + 0.03 * r()), tag = c.tag('thatch');
        side > 0 ? c.quad(a, p, q, b, tag, false, 2) : c.quad(b, q, p, a, tag, false, 2);
        // The cut ends of the straw.
        const p2 = p.clone().add(V(0, -0.24, -side * 0.05)), q2 = q.clone().add(V(0, -0.24, -side * 0.05));
        side > 0 ? c.quad(p, p2, q2, q, tag, false, 0.24) : c.quad(q, q2, p2, p, tag, false, 0.24);
      }
    }
    // Dark underside.
    const a = V(x0, y + rise - 0.05, 0), b = V(x1, y + rise - 0.05, 0), p = V(x0, y + 0.02, side * half), q = V(x1, y + 0.02, side * half), tag = c.tag('thatch', 59);
    side > 0 ? c.quad(b, q, p, a, tag, true, 2) : c.quad(a, p, q, b, tag, true, 2);
    for (let i = 0; i <= 5; i++) { const x = x0 + 0.25 + ((x1 - x0 - 0.5) * i) / 5; c.pole([V(x, y + rise + 0.05, 0), V(x, y - 0.05, side * (half + 0.12))], 0.055, 'bamboo', { sides: 4 }); }
  }
  c.pole([V(x0 - 0.4, y + rise + 0.16, 0), V(x1 + 0.4, y + rise + 0.16, 0)], 0.13, 'thatch', { sides: 6 });
  for (const x of [x0 + 0.2, x1 - 0.2]) for (const s of [-1, 1]) c.beam(V(x, y + rise * 0.55, s * half * 0.45), V(x, y + rise + 0.95, -s * 0.72), 0.13, 0.07, 'wood', { up: V(1, 0, 0) });
}

// Walls of upright boards between posts, with openings left as [from, to, low, high].
function wall(c, a, b, y0, y1, holes = [], stuff = 'wood') {
  const { r } = c, dir = V().subVectors(b, a), long = dir.length(), out = V(dir.z, 0, -dir.x).normalize();
  dir.divideScalar(long);
  for (let t = 0.16; t < long - 0.1; t += 0.31) {
    const spans = holes.reduce((list, [h0, h1, low, high]) => (t > h0 && t < h1 ? list.flatMap(([p, q]) => [[p, Math.min(q, low)], [Math.max(p, high), q]]) : list), [[y0, y1]]);
    for (const [p, q] of spans) if (q - p > 0.12 && r() > 0.015) c.beam(V().copy(a).addScaledVector(dir, t).setY(p + r() * 0.05), V().copy(a).addScaledVector(dir, t + (r() - 0.5) * 0.02).setY(q), 0.285, 0.05, stuff, { up: out });
  }
  for (const [h0, h1, low, high] of holes) {
    for (const h of [low, high]) if (h > y0 + 0.1) c.beam(V().copy(a).addScaledVector(dir, h0 - 0.08).addScaledVector(out, 0.06).setY(h), V().copy(a).addScaledVector(dir, h1 + 0.08).addScaledVector(out, 0.06).setY(h), 0.10, 0.10, 'tar', { up: out });
    for (const h of [h0, h1]) c.beam(V().copy(a).addScaledVector(dir, h).addScaledVector(out, 0.06).setY(low), V().copy(a).addScaledVector(dir, h).addScaledVector(out, 0.06).setY(high), 0.10, 0.10, 'tar', { up: out });
  }
  c.beam(V().copy(a).setY(y1), V().copy(b).setY(y1), 0.16, 0.16, 'tar');
}

function laundry(c, a, b, count) {
  const { r } = c;
  c.rope(a, b, 0.05, 0.022, 6);
  let t = 0.06;
  for (let i = 0; i < count && t < 0.88; i++) {
    const w = 0.08 + 0.09 * r(), h = 0.8 + 0.9 * r(), sway = (r() - 0.3) * 0.5, side = V(b.z - a.z, 0, a.x - b.x).normalize(), sag = (k) => -4 * 0.05 * a.distanceTo(b) * k * (1 - k), from = t;
    c.sheet(3, 3, (u, v) => { const k = from + w * u; return mixV(a, b, k).add(V(0, sag(k) - h * v, 0)).addScaledVector(side, sway * v * v + 0.10 * Math.sin(u * 5 + i) * v); }, { stuff: 'paint', board: Math.floor(r() * 7) });
    t += w + 0.03 + r() * 0.05;
  }
}

function jar(c, x, y, z, s) { c.within(c.at(x, y, z, c.r() * 6, 0, 0, s), () => c.lathe([[0.26, 0], [0.42, 0.28], [0.44, 0.5], [0.28, 0.82], [0.24, 0.9], [0.30, 0.96], [0.2, 0.9]], 10, 'paint', { board: 8 })); }
function basket(c, x, y, z, s) { c.within(c.at(x, y, z, c.r() * 6, (c.r() - 0.5) * 0.4, 0, s), () => c.lathe([[0.3, 0], [0.42, 0.18], [0.46, 0.42], [0.42, 0.42], [0.3, 0.1], [0, 0.08]], 10, 'thatch')); }
function crate(c, x, y, z, s, yaw = c.r() * 6) {
  c.within(c.at(x, y, z, yaw, 0, 0, s), () => {
    for (const h of [0.1, 0.32, 0.54]) for (const k of [-1, 1]) { c.beam(V(-0.4, h, k * 0.38), V(0.4, h, k * 0.38), 0.19, 0.035, 'wood', { up: V(0, 0, 1) }); c.beam(V(k * 0.38, h, -0.4), V(k * 0.38, h, 0.4), 0.19, 0.035, 'wood', { up: V(1, 0, 0) }); }
    for (const x1 of [-0.38, 0.38]) for (const z1 of [-0.38, 0.38]) c.beam(V(x1, 0, z1), V(x1, 0.66, z1), 0.08, 0.08, 'wood');
    for (let k = -2; k <= 2; k++) c.beam(V(-0.4, 0.65, k * 0.16), V(0.4, 0.65, k * 0.16), 0.145, 0.03, 'wood');
  });
}
function barrel(c, x, y, z, s) { c.within(c.at(x, y, z, c.r() * 6, 0, 0, s), () => { c.lathe([[0, 0.02], [0.30, 0], [0.38, 0.28], [0.40, 0.5], [0.38, 0.72], [0.30, 1], [0.27, 0.95], [0, 0.95]], 12, 'wood'); for (const [h, w] of [[0.14, 0.352], [0.33, 0.396], [0.67, 0.396], [0.86, 0.352]]) c.lathe([[w, h - 0.035], [w + 0.014, h - 0.03], [w + 0.014, h + 0.03], [w, h + 0.035]], 12, 'iron'); }); }
export { barrel, crate, basket, jar, deck };

function net(c, a, b, drop) {
  const { r } = c, side = V(b.z - a.z, 0, a.x - b.x).normalize();
  c.pole([a, b], 0.05, 'bamboo', { sides: 5 });
  const n = 9;
  for (let i = 0; i <= n; i++) { const top = mixV(a, b, i / n), low = mixV(a, b, 0.12 + 0.76 * (i / n)).add(V(0, -drop * (0.8 + 0.25 * r()), 0)).addScaledVector(side, 0.35); c.pole([top, mixV(top, low, 0.5).addScaledVector(side, 0.18), low], 0.014, 'rope', { sides: 3 }); }
  for (let k = 1; k <= 5; k++) c.pole(Array.from({ length: 7 }, (_, i) => mixV(a, b, 0.02 * k + (1 - 0.04 * k) * (i / 6)).add(V(0, -drop * (k / 5) * 0.86 - 0.1 * Math.sin((i / 6) * 9 + k), 0)).addScaledVector(side, 0.07 * k)), 0.013, 'rope', { sides: 3 });
}

export function hut(kind) {
  const c = new Carpenter(rng(50 + kind * 7)), { r } = c, y = [3.7, 3.3, 4.2][kind], w = [7.4, 5.4, 9.2][kind], d = [5.4, 4.6, 6.0][kind], porch = [3.4, 2.2, 3.0][kind], h = [2.5, 2.3, 2.7][kind];
  const X = w / 2 + 0.7, Z0 = -d / 2 - 0.5, Z1 = d / 2 + porch;
  stilts(c, [-X + 0.3, -X * 0.33, X * 0.33, X - 0.3], [Z0 + 0.3, 0, d / 2 + 0.2, Z1 - 0.3], y - 0.15);
  for (const z of [Z0 + 0.3, 0, d / 2 + 0.2, Z1 - 0.3]) c.beam(V(-X - 0.3, y - 0.18, z), V(X + 0.3, y - 0.18, z), 0.2, 0.22, 'tar');
  deck(c, -X, Z0, X, Z1, y, { along: 'z' });
  const f = d / 2, b = -d / 2, L = -w / 2, R = w / 2, top = y + h;
  for (const [x, z] of [[L, f], [R, f], [L, b], [R, b], [0, b], [0, f]]) c.beam(V(x, y, z), V(x, top + 0.05, z), 0.20, 0.20, 'tar');
  wall(c, V(L, 0, f), V(R, 0, f), y, top, [[w * 0.36, w * 0.56, y, y + 2.0], [w * 0.68, w * 0.86, y + 0.9, y + 1.75]]);
  wall(c, V(R, 0, f), V(R, 0, b), y, top, [[d * 0.36, d * 0.64, y + 0.85, y + 1.8]]);
  wall(c, V(R, 0, b), V(L, 0, b), y, top, [[w * 0.2, w * 0.38, y + 0.9, y + 1.8]]);
  wall(c, V(L, 0, b), V(L, 0, f), y, top, [[d * 0.3, d * 0.55, y + 0.85, y + 1.8]]);
  c.solidBox(L, y, b, R, top, f);
  // Dark room behind the openings.
  c.beam(V(0, y + 0.3, b + 0.25), V(0, y + 0.3, f - 0.25), w - 0.5, 0.05, 'tar'); c.beam(V(L + 0.3, y + h / 2, 0), V(R - 0.3, y + h / 2, 0), 0.05, h - 0.1, 'tar', { board: 59 });
  // Propped shutter.
  c.beam(V(R + 0.1, y + 1.85, f * 0.05 + 0.75), V(R + 0.1, y + 1.85, f * 0.05 - 0.75), 0.9, 0.05, 'wood', { up: V(0.62, 0.78, 0) });
  for (const s of [-1, 1]) for (let k = 1; k < 5; k++) { const z = s * (d / 2) * (1 - k / 5), hh = (k / 5) * 2.2; c.beam(V(L, top, z), V(L, top + hh, z), 0.4, 0.05, 'wood', { up: V(1, 0, 0) }); c.beam(V(R, top, z), V(R, top + hh, z), 0.4, 0.05, 'wood', { up: V(1, 0, 0) }); }
  thatch(c, w, d, top, [2.5, 2.2, 3.0][kind], 1.15, 5);
  // Lean-to over the porch.
  for (const x of [L + 0.1, 0, R - 0.1]) c.pole([V(x, y, Z1 - 0.35), V(x, y + 1.95, Z1 - 0.35)], 0.075, 'bamboo', { sides: 6 });
  for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) { const u0 = L - 0.5 + ((w + 1) * i) / 9, u1 = L - 0.5 + ((w + 1) * (i + 1)) / 9, z0 = f + ((porch + 0.5) * k) / 3 - 0.1, z1 = f + ((porch + 0.5) * (k + 1.35)) / 3 + (r() - 0.5) * 0.25, hy = (z, l) => top + 0.10 - (z - f) * 0.30 + l, tag = c.tag('thatch'), p = V(u0, hy(z1, 0.10), z1), q = V(u1, hy(z1, 0.10), z1); c.quad(V(u0, hy(z0, 0.02), z0), p, q, V(u1, hy(z0, 0.02), z0), tag, false, 1.6); c.quad(p, V(u0, p.y - 0.2, z1), V(u1, q.y - 0.2, z1), q, tag, false, 0.2); c.quad(V(u1, hy(z0, -0.05), z0), V(u1, q.y - 0.2, z1), V(u0, p.y - 0.2, z1), V(u0, hy(z0, -0.05), z0), c.tag('thatch', 59), false, 1.6); }
  // Rail, ladder and the things people leave lying about.
  for (const s of [-1, 1]) { for (const k of [0.45, 0.95]) c.pole([V(s * (X - 0.05), y + k, Z0 + 0.1), V(s * (X - 0.05), y + k + 0.04, Z1 - 0.1)], 0.045, 'bamboo', { sides: 5 }); for (let k = 0; k <= 5; k++) { const z = Z0 + 0.15 + ((Z1 - Z0 - 0.3) * k) / 5; c.pole([V(s * (X - 0.05), y, z), V(s * (X - 0.05), y + 1.05, z)], 0.05, 'bamboo', { sides: 5 }); } }
  for (const s of [-0.28, 0.28]) c.pole([V(X * 0.5 + s, -1, Z1 + 0.95), V(X * 0.5 + s, y + 0.8, Z1 + 0.12)], 0.055, 'bamboo', { sides: 5 });
  for (let k = 0; k < 9; k++) { const t = k / 9; c.pole([V(X * 0.5 - 0.34, -0.7 + t * (y + 0.9), Z1 + 0.93 - 0.80 * t), V(X * 0.5 + 0.34, -0.7 + t * (y + 0.9), Z1 + 0.93 - 0.80 * t)], 0.035, 'bamboo', { sides: 4 }); }
  jar(c, L + 0.5, y + 0.05, f + 0.6, 1.0); jar(c, L + 1.2, y + 0.05, f + 0.5, 0.8); basket(c, R - 0.5, y + 0.05, f + 0.7, 1.1); crate(c, R - 0.7, y + 0.05, f + 1.5, 0.9); barrel(c, L + 0.4, y + 0.05, f + 1.5, 0.95);
  basket(c, 0.6, y + 0.05, Z1 - 0.7, 0.8); if (kind !== 1) crate(c, -1.0, y + 0.05, Z1 - 0.8, 0.8);
  laundry(c, V(-X, y + 2.1, Z1 - 0.2), V(-X - 5.2, y + 1.7, Z1 - 1.8), 5);
  c.pole([V(-X - 5.2, -5, Z1 - 1.8), V(-X - 5.2, y + 1.9, Z1 - 1.8)], 0.08, 'bamboo', { sides: 5 });
  net(c, V(X - 0.1, y + 1.7, f - 0.3), V(X - 0.1, y + 1.7, f + 2.6), 1.9);
  if (kind === 2) laundry(c, V(X, y + 2.4, f), V(X, y + 2.2, Z0), 4);
  // Lamp under the eaves.
  c.within(c.at(w * 0.46 + L, y + 2.0, f + 0.55, 0, 0, 0, 0.8), () => { c.rope(V(0, 0.55, 0), V(0, 0.2, 0), 0, 0.02, 1); c.lathe([[0.05, 0.22], [0.16, 0.16], [0.17, 0], [0.13, -0.16], [0.05, -0.2]], 8, 'glow'); });
  return c.build();
}

// Twenty metres of walkway on posts.
export function jetty() {
  const c = new Carpenter(rng(91)), { r } = c, y = 2.7;
  stilts(c, [-1.1, 1.1], [-9.6, -5.8, -2, 2, 5.8, 9.6], y - 0.1);
  for (const x of [-0.9, 0.9]) c.beam(V(x, y - 0.2, -10.3), V(x, y - 0.2, 10.3), 0.18, 0.2, 'tar');
  deck(c, -1.25, -10.4, 1.25, 10.4, y, { along: 'x', width: 0.34, gone: 0.06 });
  c.rope(V(-1.15, y + 1.0, -9.6), V(-1.15, y + 1.0, -2), 0.05, 0.035); c.rope(V(-1.15, y + 1.0, -2), V(-1.15, y + 1.0, 5.8), 0.05, 0.035);
  for (const z of [-9.6, -2, 5.8]) c.pole([V(-1.15, y, z), V(-1.15, y + 1.1, z)], 0.07, 'bamboo', { sides: 5 });
  crate(c, 0.6, y + 0.05, 8.8, 1); crate(c, 0.75, y + 0.05, 7.8, 0.8); crate(c, 0.62, y + 0.72, 8.7, 0.7); barrel(c, 0.7, y + 0.05, -8.4, 1); barrel(c, 0.2, y + 0.05, -9.3, 0.95); basket(c, 0.6, y + 0.05, 2.2, 1); jar(c, -0.7, y + 0.05, 7.4, 0.9);
  net(c, V(1.2, y + 1.6, -6), V(1.2, y + 1.6, -2.6), 2.4);
  for (const z of [-6, -2.6]) c.pole([V(1.2, y - 0.4, z), V(1.2, y + 1.75, z)], 0.06, 'bamboo', { sides: 5 });
  c.pole([V(1.6, -5, 10), V(1.45, y + 2.4, 10)], 0.09, 'tar', { sides: 6 });
  c.within(c.at(1.2, y + 2.1, 10, 0, 0, 0, 0.9), () => c.lathe([[0.05, 0.22], [0.16, 0.16], [0.17, 0], [0.13, -0.16], [0.05, -0.2]], 8, 'glow'));
  return c.build();
}

// A plank hull. `rows` strakes a side, with its keel at y = 0 and bow toward -Z.
function hull(c, { long, beam, deep, sheer, rows, segs, stuff = 'wood', trim = 'paint', board = 3, stern = 0.8 }) {
  const at = (side, t, v) => { // t along from bow 0 to stern 1, v up from keel 0 to rail 1
    const fine = Math.pow(Math.sin(Math.min(1, t * 1.9 + 0.02) * 1.5708), 0.8) * (t > 0.6 ? 1 - (1 - stern) * ((t - 0.6) / 0.4) ** 2 : 1), wide = beam / 2 * fine * Math.pow(v, 0.42) * (1 + 0.06 * v);
    const rise = sheer * (Math.max(0, 0.42 - t) / 0.42) ** 2 * 1.15 + sheer * (Math.max(0, t - 0.55) / 0.45) ** 2 * 1.4;
    return V(side * wide, v * (deep + rise) + rise * 0.35 * (1 - v), (t - 0.5) * long + (t < 0.2 ? -v * long * 0.075 * (1 - t / 0.2) : 0) + (t > 0.85 ? v * long * 0.05 * ((t - 0.85) / 0.15) : 0));
  };
  for (const side of [-1, 1]) for (let k = 0; k < rows; k++) {
    const v0 = k / rows, v1 = (k + 1) / rows - 0.004, kind = k === rows - 1 ? trim : stuff, tag = c.tag(kind, kind === 'paint' ? board : undefined);
    for (let i = 0; i < segs; i++) {
      const a = at(side, i / segs, v0), b = at(side, (i + 1) / segs, v0), p = at(side, i / segs, v1), q = at(side, (i + 1) / segs, v1);
      side > 0 ? c.quad(b, a, p, q, tag, true, long / segs) : c.quad(a, b, q, p, tag, true, long / segs);
      if (k > rows * 0.4) side > 0 ? c.quad(q, p, a, b, c.tag(stuff), false, long / segs) : c.quad(p, q, b, a, c.tag(stuff), false, long / segs);
    }
  }
  for (const side of [-1, 1]) c.pole(Array.from({ length: 13 }, (_, i) => at(side, i / 12, 1)), 0.10 * Math.sqrt(beam / 3), 'tar', { sides: 5 });
  const n = Math.round(rows * 0.7);
  for (let k = 0; k < n; k++) { const v0 = 0.05 + 0.95 * (k / n), v1 = 0.05 + 0.95 * ((k + 1) / n); c.quad(at(1, 1, v0), at(-1, 1, v0), at(-1, 1, v1), at(1, 1, v1), c.tag(stuff), true, beam); c.quad(at(-1, 1, v0), at(1, 1, v0), at(1, 1, v1), at(-1, 1, v1), c.tag(stuff), false, beam); }
  return at;
}

// Small open boat for one family.
export function sampan(kind) {
  const c = new Carpenter(rng(130 + kind));
  boat(c, kind);
  return c.build();
}

function boat(c, kind) {
  const { r } = c, long = 6.8 + kind;
  c.within(c.at(0, -0.32, 0, 0, 0, 0.03), () => {
    const at = hull(c, { long, beam: 1.7, deep: 0.62, sheer: 0.55, rows: 5, segs: 10, board: 1 + kind * 2, stern: 0.55 });
    for (const t of [0.24, 0.42, 0.62, 0.8]) c.beam(at(-1, t, 0.78), at(1, t, 0.78), 0.3, 0.05, 'wood');
    deck(c, -0.6, -long * 0.22, 0.6, long * 0.28, 0.26, { along: 'z', width: 0.3 });
    if (kind) { // reed shelter
      for (let i = 0; i < 9; i++) { const a0 = (i / 9) * Math.PI, a1 = ((i + 1) / 9) * Math.PI, P = (a, z) => V(Math.cos(a) * 0.92, 0.55 + Math.sin(a) * 0.95, z), tag = c.tag('thatch'); c.quad(P(a1, -0.9), P(a0, -0.9), P(a0, 1.5), P(a1, 1.5), tag, false, 2.4); c.quad(P(a0, -0.9), P(a1, -0.9), P(a1, 1.5), P(a0, 1.5), c.tag('thatch', 59), false, 2.4); }
    }
    basket(c, 0.1, 0.3, -long * 0.2, 0.7); c.rope(V(0, 0.32, -long * 0.3), V(0.3, 0.32, -long * 0.2), -0.05, 0.04);
    c.pole([V(-0.5, 0.75, -long * 0.32), V(0.75, 0.86, long * 0.42)], 0.035, 'bamboo', { sides: 4 }); c.pole([V(0.55, 0.72, -long * 0.3), V(0.4, 0.8, long * 0.3)], 0.03, 'bamboo', { sides: 4 });
    if (r() > 0.2) jar(c, 0.2, 0.3, long * 0.31, 0.7);
  });
}

// A corner of the floating market: boats tied to a raft, big umbrellas, heaps of fruit and strings of flags.
export function market(kind) {
  const c = new Carpenter(rng(610 + kind * 7)), { r } = c, ring = 6 + (kind % 2);
  deck(c, -4.6, -5.4, 4.6, 5.4, 0.62, { along: 'z', width: 0.5 });
  c.quad(V(-4.6, 0.66, 5.4), V(4.6, 0.66, 5.4), V(4.6, 0.66, -5.4), V(-4.6, 0.66, -5.4), c.tag('wood'), true, 9);
  for (const x of [-4.2, 0, 4.2]) c.pole([V(x, 0.2, -5.8), V(x, 0.2, 5.8)], 0.34, 'bamboo', { sides: 6 });
  const umbrella = (x, y, z, wide, tall, dye, other) => {
    const tip = V(x + (r() - 0.5) * 0.5, y + tall, z + (r() - 0.5) * 0.5), at = (k, drop, w) => V(tip.x + Math.cos((k / 10) * 6.283) * w, tip.y - drop, tip.z + Math.sin((k / 10) * 6.283) * w);
    c.pole([V(x, y, z), tip], 0.055, 'bamboo', { sides: 4 });
    for (let k = 0; k < 10; k++) for (const [d0, w0, d1, w1] of [[0, 0.02, 0.26, wide * 0.55], [0.26, wide * 0.55, 0.78, wide]]) c.quad(at(k, d0, w0), at(k + 1, d0, w0), at(k + 1, d1, w1), at(k, d1, w1), c.tag('paint', k % 2 ? dye : other), false, 1);
  };
  const heap = (x, y, z, n, dye) => { for (let i = 0; i < n; i++) { const a = i * 2.4, d = 0.42 * Math.sqrt(i / n); c.within(c.at(x + Math.cos(a) * d, y + 0.34 * (1 - (d / 0.42) ** 2), z + Math.sin(a) * d, a), () => c.beam(V(0, 0, 0), V(0, 0.2, 0), 0.2, 0.2, 'paint', { board: dye, taper: 0.7 })); } };
  const colours = [[2, 1], [4, 1], [3, 2], [5, 1], [0, 7]];
  for (let i = 0; i < 3; i++) { const x = -2.7 + i * 2.7, z = (i % 2 ? 2.6 : -2.4) + r(); umbrella(x, 0.64, z, 2.0 + 0.4 * r(), 2.9 + 0.5 * r(), ...colours[(i + kind) % 5]); basket(c, x + 0.7, 0.66, z + 0.4, 0.8); heap(x + 0.7, 1.05, z + 0.4, 12, [3, 2, 4][i]); crate(c, x - 0.6, 0.66, z - 0.6, 0.9); heap(x - 0.6, 1.4, z - 0.6, 10, [2, 3, 5][i]); }
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * 6.283 + 0.3 * r(), d = 8.4 + 2.2 * r();
    c.within(c.at(Math.sin(a) * d * 0.85, 0, Math.cos(a) * d, a + 1.35 + 0.5 * (r() - 0.5)), () => { boat(c, i % 2); if (i % 2 === 0) umbrella(0, -0.1, 0.6, 1.7 + 0.3 * r(), 2.6, ...colours[(i + kind * 2) % 5]); heap(0, 0.35, -1.1, 9, 2 + (i % 4)); });
  }
  // Flags on a line between two tall poles.
  const A = V(-4.2, 6.4, -4.8), B = V(4.2, 6.9, 4.8);
  c.pole([V(-4.2, 0.3, -4.8), A], 0.09, 'bamboo', { sides: 5 }); c.pole([V(4.2, 0.3, 4.8), B], 0.09, 'bamboo', { sides: 5 }); c.rope(A, B, 1.1, 0.03);
  for (let i = 1; i < 14; i++) { const t = i / 14, p = V().lerpVectors(A, B, t); p.y -= 1.1 * 4 * t * (1 - t); const q = V().lerpVectors(A, B, t + 0.045); q.y -= 1.1 * 4 * t * (1 - t); const tag = c.tag('paint', [2, 3, 4, 5, 1][i % 5]), low = V((p.x + q.x) / 2, p.y - 0.85, (p.z + q.z) / 2); c.quad(p, q, low, low, tag, false, 0.6); c.quad(q, p, low, low, tag, false, 0.6); }
  return c.build();
}

// Junk with ribbed sails, 24 m long.
export function junk() {
  const c = new Carpenter(rng(170)), { r } = c;
  c.within(c.at(0, -1.5, 0), () => {
    const long = 24, at = hull(c, { long, beam: 6.6, deep: 3.1, sheer: 2.1, rows: 11, segs: 18, stuff: 'tar', board: 2, stern: 0.86 });
    for (let k = 0; k < 15; k++) { const t0 = 0.10 + 0.8 * (k / 15), t1 = 0.10 + 0.8 * ((k + 1) / 15) - 0.004, y = 0.80; for (let j = 0; j < 8; j++) { const u0 = -1 + j / 4 + 0.01, u1 = -1 + (j + 1) / 4 - 0.01, p = (t, u) => { const a = at(1, t, y); return V(a.x * u * 0.97, a.y, a.z); }; c.quad(p(t0, u0), p(t1, u0), p(t1, u1), p(t0, u1), c.tag('wood'), true, 1.4); } }
    // Deck house with a curved roof, and a lifted stern cabin.
    c.within(c.at(0, 2.9, 3.3), () => {
      for (const s of [-1, 1]) { for (let k = 0; k < 13; k++) if (k % 4 !== 2) c.beam(V(s * 1.8, 0, -2.6 + k * 0.43), V(s * 1.8, 1.7, -2.6 + k * 0.43), 0.40, 0.06, 'wood', { up: V(1, 0, 0) }); }
      for (let k = 0; k < 9; k++) if (k !== 4) for (const z of [-2.8, 2.7]) c.beam(V(-1.7 + k * 0.425, 0, z), V(-1.7 + k * 0.425, 1.75, z), 0.4, 0.06, 'wood', { up: V(0, 0, 1) });
      c.solidBox(-1.85, 0, -2.85, 1.85, 1.9, 2.8);
      for (let i = 0; i < 10; i++) { const a0 = 0.12 + (i / 10) * 2.9, a1 = 0.12 + ((i + 1) / 10) * 2.9, P = (a, z) => V(Math.cos(a) * 2.35, 1.35 + Math.sin(a) * 1.15, z); c.quad(P(a1, -3.3), P(a0, -3.3), P(a0, 3.2), P(a1, 3.2), c.tag('thatch'), true, 6.5); c.quad(P(a0, -3.3), P(a1, -3.3), P(a1, 3.2), P(a0, 3.2), c.tag('thatch', 59), false, 6.5); }
    });
    c.within(c.at(0, 5.2, 9.6), () => { deck(c, -2.4, -1.8, 2.4, 1.6, 0, { along: 'x', width: 0.4, gone: 0 }); for (const s of [-1, 1]) { c.pole([V(s * 2.3, 0.95, -1.8), V(s * 2.3, 1.05, 1.9)], 0.06, 'paint', { board: 2, sides: 5 }); for (let k = 0; k < 6; k++) c.pole([V(s * 2.3, 0, -1.7 + k * 0.7), V(s * 2.3, 1, -1.7 + k * 0.7)], 0.05, 'paint', { board: 2, sides: 5 }); } });
    // Masts with batten sails: a fan of cloth between ribs, patched and frayed.
    for (const [z, tall, w, tone, yaw] of [[-6.4, 12.5, 5.2, 9, 0.30], [-0.6, 17.5, 8.4, 10, 0.24], [7.6, 10.5, 4.6, 9, 0.34]]) c.within(c.at(0, 2.7, z, yaw), () => {
      c.pole([V(0, -0.8, 0), V(0, tall, 0.2)], (t) => 0.24 * (1 - 0.5 * t), 'wood', { sides: 8, solid: true });
      const ribs = 7, edge = (t) => [-w * (0.26 + 0.03 * t), w * (0.74 - 0.10 * t ** 2.2)], tilt = (t) => 0.10 + 0.62 * t ** 1.6, P = (u, t) => { const [a, b] = edge(t), x = a + (b - a) * u; return V(0.28 + 0.75 * Math.sin(u * 2.9) * (0.55 + 0.45 * Math.sin(t * ribs * Math.PI) ** 2), 1.5 + t * (tall - 3.4) + (x + w * 0.26) * tilt(t) * 0.62, x); };
      const torn = Math.floor(r() * 5);
      for (let k = 0; k < ribs; k++) c.sheet(3, 9, (u, v) => { const t = (k + v) / ribs, scallop = u > 0.98 ? -0.25 * Math.sin(v * Math.PI) : 0; return P(u + scallop * 0.1, t); }, { board: tone + (r() < 0.2 ? 1 : 0), solid: true, keep: (u, v) => !(k === torn && u > 0.62 && u < 0.82 && v > 0.3) });
      for (let k = 0; k <= ribs; k++) c.pole([0, 0.25, 0.5, 0.75, 1].map((u) => P(u, k / ribs).add(V(0.06, 0, 0))), 0.055, 'bamboo', { sides: 5 });
      for (let k = 1; k <= ribs; k++) c.rope(P(1, k / ribs), V(0.6, 0.4, w * 0.9), 0.03, 0.02, 3);
      c.rope(V(0, tall, 0.2), V(2.5, 0.2, -2.4), 0.01, 0.03, 3); c.rope(V(0, tall, 0.2), V(-2.5, 0.2, 2.4), 0.01, 0.03, 3); c.rope(V(0, tall, 0.2), V(-2.5, 0.2, -2.4), 0.01, 0.03, 3);
      c.sheet(1, 4, (u, v) => V(0.15 * Math.sin(u * 6), tall + 0.55 - 0.5 * v * (1 - u * 0.7), 0.2 + u * 1.7), { stuff: 'paint', board: 3 });
    });
    c.rope(V(0, 5.5, -13), V(0, 0.5, -19), 0.06, 0.05, 8);
    for (const [x, z] of [[-1.6, -4], [1.4, -3.6], [1.7, 0.6]]) crate(c, x, 2.6, z, 1.1); barrel(c, -1.7, 2.6, -1.4, 1.1); basket(c, 0.8, 2.6, -8.2, 1.2);
  });
  return c.build();
}

// Rope bridge from (-half, 0, 0) to (half, 0, 0), sagging in the middle, boards missing.
export function bridge(half) {
  const c = new Carpenter(rng(210 + Math.round(half))), { r } = c, dip = half * 0.17, line = (x, z, up) => V(x, up - dip * (1 - (x / half) ** 2), z + 0.25 * Math.sin(x * 0.08));
  const n = Math.round(half * 2 / 0.42), segs = 26, run = (z, up, rad) => c.pole(Array.from({ length: segs + 1 }, (_, i) => line(-half + (i / segs) * half * 2, z, up)), rad, 'rope', { sides: 5 });
  for (const s of [-1, 1]) { run(s * 0.95, 0, 0.075); run(s * 1.05, 1.15, 0.065); run(s * 1.0, 0.58, 0.035); }
  for (let i = 1; i < n; i++) {
    if (r() < 0.12) continue;
    const x = -half + i * 0.42, a = line(x, -1.12, 0.09), b = line(x, 1.12, 0.09);
    if (r() < 0.04) b.y -= 0.9 * r();
    c.beam(a, b, 0.34, 0.055, 'wood', { up: V(0.05 * (r() - 0.5), 1, 0) });
  }
  for (let i = 0; i <= n; i += 4) { const x = -half + i * 0.42; for (const s of [-1, 1]) c.pole([line(x, s * 0.95, 0), line(x + (r() - 0.5) * 0.2, s * 1.05, 1.15)], 0.022, 'rope', { sides: 3 }); }
  for (const s of [-1, 1]) for (const z of [-1.1, 1.1]) c.pole([V(s * half, -1.6, z), V(s * (half + 0.15), 2.1, z)], 0.18, 'tar', { sides: 7, solid: true });
  for (let k = 0; k < 6; k++) { const x = (r() - 0.5) * half * 1.7, s = r() < 0.5 ? -1 : 1, p = line(x, s * 1.0, 0); c.rope(p, V(p.x + 0.3, p.y - 1.4 - 2.4 * r(), p.z), 0, 0.025, 2); }
  for (let i = 0; i < 12; i++) { const x0 = -half + (i / 12) * half * 2, x1 = x0 + half / 6, a = line(x0, -1, 0), b = line(x1, -1, 0), d = line(x1, 1, 0), e = line(x0, 1, 0); for (const [p, q, s] of [[a, b, d], [a, d, e]]) for (const v of [p, q, s]) c.hull.push(v.x, v.y, v.z); }
  return c.build();
}

// Lift net on a platform: four bent poles hold a square net over the water, a hut and a counterweight behind.
export function liftnet() {
  const c = new Carpenter(rng(260)), { r } = c, y = 2.6;
  stilts(c, [-1.7, 1.7], [0.6, 3.4, 6.2], y - 0.1);
  deck(c, -2.1, 0.2, 2.1, 6.6, y, { along: 'z', width: 0.32, gone: 0.05 });
  for (const s of [-1, 1]) { c.pole([V(s * 1.8, y, 6.4), V(s * 1.8, y + 1, 6.4)], 0.06, 'bamboo', { sides: 5 }); c.pole([V(s * 1.8, y + 0.95, 0.3), V(s * 1.8, y + 0.98, 6.4)], 0.045, 'bamboo', { sides: 5 }); }
  // The big arm, pivoting at the edge of the deck.
  const tip = V(0, 13.4, -7.4);
  for (const s of [-1, 1]) c.pole([V(s * 1.5, y, 0.5), V(s * 0.8, 8, -3.6), tip], (t) => 0.17 - 0.07 * t, 'bamboo', { sides: 7, solid: true });
  c.pole([V(0, y + 0.3, 1.2), V(0, 10.6, 3.6)], 0.15, 'bamboo', { sides: 6, solid: true });
  c.rope(V(0, 10.6, 3.6), tip, 0.02, 0.05, 6); c.rope(V(0, 10.6, 3.6), V(0, y + 0.4, 6.3), 0.03, 0.05, 6);
  for (const s of [-0.5, 0.5]) c.rope(V(s, 9.8, 3.4), V(s, 5.2, 4.8), 0.02, 0.035, 3);
  for (let i = 0; i < 5; i++) c.within(c.at((i - 2) * 0.42, 4.8 - 0.25 * (i % 2), 4.9, r() * 6), () => c.lathe([[0, -0.3], [0.24, -0.2], [0.27, 0.05], [0.15, 0.25], [0, 0.3]], 7, 'iron'));
  // Four long poles spring from the tip and hold the corners.
  const low = (u, v) => V(u * 6.4, 4.6 + 1.5 * (u * u + v * v) - 1.1, -7.4 + v * 6.4), corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [u, v] of corner) { const p = low(u, v); c.pole([0, 0.25, 0.5, 0.75, 1].map((t) => V().lerpVectors(tip, p, t).add(V(u * 1.5 * Math.sin(t * 3.14), 1.9 * Math.sin(t * 3.14), v * 1.5 * Math.sin(t * 3.14)))), (t) => 0.085 * (1 - 0.6 * t), 'bamboo', { sides: 5 }); }
  const n = 13;
  for (let i = 0; i <= n; i++) { const k = (i / n) * 2 - 1, edge = i === 0 || i === n ? 0.03 : 0.012; for (const flip of [0, 1]) c.pole([-1, -0.6, -0.2, 0.2, 0.6, 1].map((q) => (flip ? low(k, q) : low(q, k))), edge, 'rope', { sides: 3 }); }
  thatchCap(c, 0, y + 2.3, 5.2);
  for (const x of [-1.3, 1.3]) for (const z of [4.1, 6.2]) c.pole([V(x, y, z), V(x, y + 2.35, z)], 0.07, 'bamboo', { sides: 5 });
  basket(c, 1.2, y + 0.05, 2.2, 1); basket(c, -1.3, y + 0.05, 3.0, 0.8); jar(c, 1.3, y + 0.05, 3.3, 0.8); crate(c, -1.2, y + 0.05, 5.6, 0.8);
  return c.build();
}

function thatchCap(c, x, y, z) { c.within(c.at(x, y, z), () => thatch(c, 2.6, 2.1, 0, 1.0, 0.55, 3)); }

// A tall race flag on a bamboo pole that stands in the shallows.
export function banner() {
  const c = new Carpenter(rng(720)), top = V(0.5, 23, 0);
  c.pole([V(0, -4, 0), V(0.05, 10, 0), top], (t) => 0.22 - 0.12 * t, 'bamboo', { sides: 6, solid: true });
  c.beam(V(0.4, 21.6, 0), V(3.4, 21.9, 0), 0.12, 0.12, 'bamboo');
  const edge = (t, k) => V(0.45 + k * (2.7 - 0.5 * t) + 0.35 * Math.sin(t * 7) * t, 21.5 - 15 * t - 1.6 * k * (t > 0.99 ? 1 : 0), 0.55 * Math.sin(t * 6 + k * 1.4) * (0.2 + t));
  for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) { const t0 = i / 9, t1 = (i + 1) / 9, q = [edge(t0, k / 3), edge(t0, (k + 1) / 3), edge(t1, (k + 1) / 3), edge(t1, k / 3)], tag = c.tag('paint', i === 0 || i === 8 ? 3 : 2); c.quad(...q, tag, false, 1); c.quad(q[1], q[0], q[3], q[2], tag, false, 1); }
  return c.build();
}
