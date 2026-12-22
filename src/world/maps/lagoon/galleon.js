import { rng, noise3 } from '../../setpieces/util.js';
import { Carpenter, V } from './carpentry.js';
import { barrel, crate } from './village.js';

const LONG = 92, HALF = LONG / 2, GAP = 17;
const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Shape of the ship. x runs from stern (-46) to bow (46), y is up from the keel, z to either side.
const rail = (x) => 17.5 + 8.5 * ease(-16, -42, x) + 4.5 * ease(22, 40, x);
const keel = (x) => 3.2 * ease(26, 46, x) ** 1.5 * 2.4 + 1.6 * ease(-30, -46, x);
function side(x, v) { // half width at height share v
  const full = 11.6 * (1 - ease(20, 45, x) ** 1.5 * 0.96) * (1 - 0.30 * ease(-18, -46, x));
  const belly = Math.pow(Math.sin(Math.min(1, v * 1.75 + 0.03) * 1.5708), 0.62), tumble = 1 - 0.20 * ease(0.52, 1, v) - (x < -16 ? 0.10 * ease(0.6, 1, v) : 0);
  return full * (belly * (1 - ease(-24, -46, x) * 0.62 * (1 - ease(0.1, 0.55, v)))) * tumble;
}
const skin = (x, v, s, out = 0) => V(x + (x > 30 ? v * 5.2 * ease(30, 46, x) : 0) - (x < -34 ? v * 3.4 * ease(-34, -46, x) : 0), keel(x) + v * (rail(x) - keel(x)), s * (side(x, v) + out));
const deckAt = (y, x) => { const v = (y - keel(x)) / (rail(x) - keel(x)); return side(x, Math.max(0.02, Math.min(1, v))); };

// The two halves of a broken galleon. You fly through the gap between them.
export function galleon() {
  const c = new Carpenter(rng(303)), { r } = c, strakes = 21;
  // How far each strake reaches into the gap: torn, never straight.
  const tear = (k, s, end) => GAP * (0.86 + 0.42 * noise3(k * 0.42, s * 3.1, end * 5.7)) + (k < 3 ? -GAP * 0.55 : 0) + r() * 1.6;

  const halves = [
    { end: -1, from: -HALF, m: c.at(-7, 0.5, 0, 0, 0, 0.055) }, // stern, settled a little
    { end: 1, from: HALF, m: c.at(8, 4.5, 1.5, -0.10, 0.05, 0.15) }, // bow, thrown up on the rocks
  ];
  for (const { end, m } of halves) c.within(m, () => {
    for (const s of [-1, 1]) for (let k = 0; k < strakes; k++) {
      const v0 = k / strakes, v1 = (k + 1) / strakes - 0.0025, stop = tear(k, s, end), wale = k === 11 || k === 14;
      for (let x = end * HALF; end * x > stop;) {
        const long = 4.2 + r() * 2.8, to = end * Math.max(stop, end * x - long), left = Math.min(x, to) + 0.02, right = Math.max(x, to) - 0.02;
        x = to;
        if (right - left < 0.3 || (r() < 0.045 && k > 4)) continue;
        const port = k === 12 && Math.abs(left) > 20 && r() < 0.0;
        if (port) continue;
        const steps = Math.max(1, Math.round((right - left) / 2.6)), out = (wale ? 0.24 : 0) + (r() - 0.4) * 0.05, stuff = k > 17 ? 'paint' : k < 7 ? 'tar' : 'wood', tag = c.tag(stuff, k > 17 ? (k === 19 ? 3 : 6) : undefined), inner = c.tag('wood');
        for (let i = 0; i < steps; i++) {
          const xa = left + ((right - left) * i) / steps, xb = left + ((right - left) * (i + 1)) / steps, sprung = i === steps - 1 && r() < 0.2 ? 0.25 : 0;
          const a = skin(xa, v0, s, out), b = skin(xb, v0, s, out + sprung), p = skin(xa, v1, s, out), q = skin(xb, v1, s, out + sprung);
          s > 0 ? c.quad(a, b, q, p, tag, true, xb - xa) : c.quad(b, a, p, q, tag, true, xb - xa);
          const ai = skin(xa, v0, s, -0.28), bi = skin(xb, v0, s, -0.28), pi = skin(xa, v1, s, -0.28), qi = skin(xb, v1, s, -0.28);
          s > 0 ? c.quad(bi, ai, pi, qi, inner, false, xb - xa) : c.quad(ai, bi, qi, pi, inner, false, xb - xa);
          if (s > 0) { c.quad(p, q, qi, pi, tag, false, xb - xa); c.quad(b, a, ai, bi, tag, false, xb - xa); } else { c.quad(q, p, pi, qi, tag, false, xb - xa); c.quad(a, b, bi, ai, tag, false, xb - xa); }
          if (i === (end < 0 ? steps - 1 : 0)) { const [w, wi, u, ui] = end < 0 ? [b, bi, q, qi] : [ai, a, pi, p]; s > 0 ? c.quad(w, wi, ui, u, tag, false, 0.3) : c.quad(wi, w, u, ui, tag, false, 0.3); }
        }
      }
    }
    // Ribs. Near the break they stand bare.
    for (let x = GAP * 0.62; x < HALF - 3; x += 2.7) for (const s of [-1, 1]) {
      const X = end * x, top = x < GAP ? 0.55 + 0.45 * r() : 0.99, n = 9;
      for (let i = 0; i < n; i++) { const v0 = (i / n) * top, v1 = ((i + 1) / n) * top; c.beam(skin(X, v0, s, -0.55), skin(X, v1, s, -0.55), 0.42, 0.5, 'tar', { up: V(0, 0.2, s), solid: x < GAP + 4, ends: i === n - 1 }); }
    }
    c.beam(V(end * (GAP * 0.4), 0.2, 0), V(end * 40, 0.2 + keel(end * 40) * 0.6, 0), 1.1, 1.3, 'tar', { solid: true });
    // Three decks, boards running fore and aft, broken off at the gap.
    for (const [y, back] of [[5.2, 3], [10.4, 0], [15.6, 2]]) {
      for (let z = -10.8; z < 10.8; z += 0.62) {
        for (let x = GAP + back + 4 * noise3(z * 0.5, y, end) + r() * 1.5; x < HALF - 4;) {
          const to = Math.min(HALF - 4, x + 4 + 5 * r()), a = end * x, b = end * (to - 0.03);
          x = to;
          if (Math.abs(z + 0.3) > Math.min(deckAt(y, a), deckAt(y, b)) - 0.4 || r() < 0.05) continue;
          c.beam(V(Math.min(a, b), y, z), V(Math.max(a, b), y + (r() - 0.5) * 0.05, z), 0.58, 0.14, 'wood');
        }
      }
      for (let x = GAP + back + 1; x < HALF - 5; x += 3.1) { const w = deckAt(y, end * x) - 0.35; c.beam(V(end * x, y - 0.32, -w), V(end * x, y - 0.32, w), 0.36, 0.46, 'tar', { solid: x < GAP + back + 5 }); }
      const w = Math.min(deckAt(y, end * (GAP + 4)), deckAt(y, end * 34)) - 0.8;
      c.solidBox(end < 0 ? -36 : GAP + back + 1, y - 0.3, -w, end < 0 ? -GAP - back - 1 : 34, y + 0.1, w);
    }
    // Gunports along the middle deck, some lids up, some guns still run out.
    for (let x = GAP + 5; x < 36; x += 5.6) for (const s of [-1, 1]) {
      const X = end * x, v = 0.60, p = skin(X, v, s, 0.32), tilt = r();
      c.within(c.at(p.x, p.y, p.z, s > 0 ? 0 : Math.PI), () => {
        c.beam(V(-0.95, 0, 0.03), V(0.95, 0, 0.03), 1.7, 0.12, 'tar', { up: V(0, 0, 1), board: 59 });
        for (const e of [-1, 1]) { c.beam(V(e * 1.0, -0.95, 0.08), V(e * 1.0, 0.95, 0.08), 0.22, 0.2, 'wood', { up: V(0, 0, 1) }); c.beam(V(-1.1, e * 0.95, 0.08), V(1.1, e * 0.95, 0.08), 0.22, 0.2, 'wood', { up: V(0, 0, 1) }); }
        if (tilt > 0.25) c.beam(V(-0.95, 1.05 + 0.75 * tilt, 0.9 * tilt), V(0.95, 1.05 + 0.75 * tilt, 0.9 * tilt), 1.65, 0.14, 'paint', { up: V(0, tilt, 1 - tilt), board: 2 });
        if (tilt > 0.4) c.within(c.at(0, -0.1, 0, 0, Math.PI / 2 + 0.06), () => c.lathe([[0.02, -1], [0.34, -1], [0.30, 0.6], [0.27, 1.2], [0.33, 1.28], [0.33, 1.42], [0.18, 1.44], [0.16, 1.2]], 10, 'iron'));
      });
    }
    // Rail with turned posts.
    for (const s of [-1, 1]) {
      const pts = []; for (let x = GAP + 3; x < HALF - 1; x += 3) pts.push(skin(end * x, 1, s, -0.1).add(V(0, 1.25, 0)));
      if (pts.length > 1) c.pole(pts, 0.17, 'wood', { sides: 5 });
      for (let x = GAP + 3; x < HALF - 1; x += 1.5) if (r() > 0.18) { const p = skin(end * x, 1, s, -0.1); c.beam(p, V(p.x, p.y + 1.25, p.z), 0.18, 0.18, 'wood'); }
    }
    for (let i = 0; i < 14; i++) { const x = end * (GAP + 5 + r() * 16), y = [5.3, 10.5, 15.7][i % 3], z = (r() - 0.5) * 12; r() < 0.5 ? barrel(c, x, y, z, 1.5) : crate(c, x, y, z, 1.7); }
    // Weed hanging from the torn edge.
    for (let i = 0; i < 26; i++) { const x = end * (GAP * 0.9 + r() * 5), s = r() < 0.5 ? -1 : 1, p = skin(x, 0.35 + r() * 0.6, s, 0); c.rope(p, V(p.x + (r() - 0.5), p.y - 1.5 - 4 * r(), p.z), 0, 0.05, 3); }
  });

  // Stern: gallery windows under gilded carving, and the lamp on the taffrail.
  c.within(halves[0].m, () => {
    const back = (y, z) => V(-HALF - 0.1 - Math.max(0, (y - keel(-46)) / (rail(-46) - keel(-46))) * 3.4, y, z), wide = (y) => side(-HALF, Math.min(1, (y - keel(-46)) / (rail(-46) - keel(-46))));
    for (let y = 3; y < 26; y += 0.62) { const w = wide(y) + 0.1; if (y > 13.6 && y < 16.9) continue; if (y > 19.4 && y < 22.3) continue; c.beam(back(y, -w), back(y, w), 0.60, 0.4, y > 23 ? 'paint' : 'wood', { up: V(1, 0, 0), solid: true, board: y > 23 ? 3 : undefined }); }
    for (const [y0, y1, n] of [[13.6, 17.1, 7], [19.4, 22.5, 6]]) {
      const w = wide((y0 + y1) / 2) - 0.1;
      for (let i = 0; i < n; i++) {
        const z0 = -w + (2 * w * i) / n + 0.16, z1 = -w + (2 * w * (i + 1)) / n - 0.16, p = (y, z) => back(y, z).add(V(0.18, 0, 0));
        c.quad(p(y0, z0), p(y0, z1), p(y1, z1), p(y1, z0), c.tag('glass'), true, 1);
        for (let k = 1; k < 4; k++) c.beam(back(y0 + ((y1 - y0) * k) / 4, z0), back(y0 + ((y1 - y0) * k) / 4, z1), 0.07, 0.1, 'gilt'); for (const q of [0.33, 0.67]) c.beam(back(y0, z0 + (z1 - z0) * q), back(y1, z0 + (z1 - z0) * q), 0.07, 0.1, 'gilt');
        for (const z of [z0 - 0.1, z1 + 0.1]) c.pole([0, 1, 2, 3, 4].map((k) => back(y0 + ((y1 - y0) * k) / 4, z).add(V(-0.14, 0, 0))), (t) => 0.13 + 0.07 * Math.sin(t * 3.14), 'gilt', { sides: 6 });
      }
      for (const y of [y0 - 0.15, y1 + 0.15]) c.beam(back(y, -w - 0.6).add(V(-0.35, 0, 0)), back(y, w + 0.6).add(V(-0.35, 0, 0)), 0.5, 0.42, 'gilt', { up: V(0, 1, 0) });
    }
    // Carved scrolls climbing to the crown of the transom.
    for (const s of [-1, 1]) for (let k = 0; k < 7; k++) { const y = 17.6 + k * 1.15, z = s * (wide(y) + 0.1); c.pole(Array.from({ length: 9 }, (_, i) => { const a = i * 0.72, q = 0.75 - i * 0.075; return back(y + Math.sin(a) * q, z - s * Math.cos(a) * q).add(V(-0.32, 0, 0)); }), (t) => 0.15 * (1 - 0.6 * t), 'gilt', { sides: 5 }); }
    for (const z of [-4.2, 0, 4.2]) { const p = back(26.4, z).add(V(-0.6, 0, 0)); c.pole([p, V(p.x - 0.8, p.y + 1.7, z)], 0.12, 'gilt', { sides: 5 }); c.within(c.at(p.x - 0.9, p.y + 2.4, z, 0, 0, 0, z ? 1 : 1.35), () => { c.lathe([[0.1, -0.6], [0.55, -0.45], [0.72, 0.5], [0.5, 0.72], [0.14, 1.1], [0.02, 1.4]], 8, 'glass'); for (let i = 0; i < 6; i++) { const a = i * 1.047; c.pole([V(Math.cos(a) * 0.57, -0.45, Math.sin(a) * 0.57), V(Math.cos(a) * 0.74, 0.5, Math.sin(a) * 0.74), V(Math.cos(a) * 0.15, 1.1, Math.sin(a) * 0.15)], 0.045, 'gilt', { sides: 4 }); } }); }
    // Rudder.
    c.beam(V(-HALF - 0.8, 0.2, 0), V(-HALF - 2.6, 12, 0), 0.6, 3.6, 'tar', { up: V(1, 0, 0), solid: true });
    // Mizzen, and a mainmast that snapped and hangs across the gap.
    mast(c, V(-34, 16, 0), V(-37, 47, 0), 0.62, [[0.42, 9.5, 0.35], [0.74, 6.6, 0.8]], 3);
    mast(c, V(-19.5, 6, 0), V(-6, 53, -2.5), 0.95, [[0.52, 15, 0.45], [0.80, 10.5, 0.7]], 1);
    shrouds(c, V(-10.5, 37, -1.5), -24, -15, rail, 1); shrouds(c, V(-35.7, 34, 0), -40, -33, rail, 1);
  });
  c.within(halves[1].m, () => {
    // Bowsprit, beakhead and the figure under it.
    c.pole([V(38, 19.5, 0), V(50, 25, 0), V(64, 30.5, 0)], (t) => 0.72 - 0.4 * t, 'wood', { sides: 9, solid: true });
    for (const s of [-1, 1]) for (const [y, k] of [[15.5, 1], [18.2, 0.7]]) c.pole([V(41, y, s * 3.2), V(47, y + 0.9, s * 1.9 * k), V(54, y + 3.4, s * 0.35)], 0.22, 'gilt', { sides: 5 });
    for (let k = 0; k < 6; k++) { const t = k / 6, x = 42 + 9 * t; c.beam(V(x, 15.8 + t * 2.4, -2.9 * (1 - t) - 0.3), V(x, 15.8 + t * 2.4, 2.9 * (1 - t) + 0.3), 0.5, 0.12, 'wood'); }
    c.pole([V(49.5, 14.6, 0), V(51.6, 16.6, 0), V(53.2, 19.2, 0), V(54.2, 21.4, 0), V(55.6, 22.4, 0)], (t) => [0.5, 0.95, 0.8, 0.45, 0.2][Math.round(t * 4)], 'gilt', { sides: 9 });
    for (const s of [-1, 1]) c.sheet(2, 5, (u, v) => V(52.4 - u * 6.5, 19 + u * 2.6 - v * (2.2 - u * 1.2), s * (0.5 + u * 1.7)), { stuff: 'gilt' });
    mast(c, V(25, 15, 0), V(27.5, 55, 1), 0.85, [[0.40, 14, 0.25], [0.70, 10, 0.55]], 2);
    shrouds(c, V(26.4, 38, 0.5), 20, 30, rail, 1);
    c.rope(V(27.3, 51, 1), V(62, 30, 0), 0.02, 0.07, 5); c.rope(V(26.6, 40, 0.6), V(52, 25.8, 0), 0.02, 0.07, 5);
    c.rope(V(46, 15, 5), V(49, -6, 9), 0.05, 0.16, 6);
  });
  // Rigging that still ties the halves together.
  c.rope(V(-20, 36, -3), V(32, 44, 2), 0.13, 0.08, 14); c.rope(V(-26, 27, 6), V(28, 30, 8), 0.10, 0.07, 14);
  const built = c.build();
  built.clearance = 6;
  return built;
}

// A mast with yards and what is left of their sails. yards: [height share, half length, how torn].
function mast(c, foot, head, thick, yards, seed) {
  const { r } = c, P = (t) => V().lerpVectors(foot, head, t);
  c.pole([0, 0.25, 0.5, 0.75, 1].map(P), (t) => thick * (1 - 0.55 * t), 'wood', { sides: 10, solid: true });
  for (const t of [0.12, 0.2, 0.28, 0.36, 0.55, 0.65]) { const p = P(t); c.within(c.at(p.x, p.y, p.z), () => c.lathe([[thick * (1.03 - 0.5 * t), -0.22], [thick * (1.1 - 0.5 * t), -0.2], [thick * (1.1 - 0.5 * t), 0.2], [thick * (1.03 - 0.5 * t), 0.22]], 10, 'iron')); }
  const top = P(0.60);
  c.within(c.at(top.x, top.y, top.z), () => { c.lathe([[0.5, -1.6], [2.1, 0], [2.3, 0], [2.4, 1.1], [2.25, 1.1], [2.1, 0.12], [0, 0.12]], 14, 'wood', { solid: true }); });
  for (const [t, half, torn] of yards) {
    const p = P(t), yaw = (r() - 0.5) * 0.22, roll = (r() - 0.5) * 0.14, drop = half * 1.05;
    c.within(c.at(p.x + thick, p.y, p.z, yaw, 0, 0), () => c.within(c.at(0, 0, 0, 0, roll, 0), () => {
      c.pole([-1, -0.5, 0, 0.5, 1].map((k) => V(0, 0, k * half)), (q) => 0.32 * (1 - 0.6 * Math.abs(q * 2 - 1)), 'wood', { sides: 8, solid: true });
      c.pole(Array.from({ length: 25 }, (_, i) => V(Math.cos(i * 1.3) * 0.33, Math.sin(i * 1.3) * 0.33, (i / 24 - 0.5) * half * 1.8)), 0.045, 'rope', { sides: 3 });
      // Sail: bellied toward the bow, eaten away from the foot, with long tatters.
      const n = 26, len = Array.from({ length: n + 1 }, (_, i) => Math.max(0.10, 1 - torn * (0.35 + 1.25 * Math.abs(noise3(i * 0.33 + seed * 9, half, 2))) - 0.10 * r()));
      const cloth = (u, v) => { const i = u * n, a = len[Math.floor(i)], b = len[Math.min(n, Math.ceil(i))], l = a + (b - a) * (i % 1), d = v * l; return V(0.35 + 3.0 * Math.sin(d * 2.4) * Math.sin(0.25 + u * 2.65) + 0.28 * Math.sin(u * 23 + d * 4) * d, -d * drop, (u - 0.5) * half * 1.82 * (1 + 0.07 * d)); };
      c.sheet(9, n, cloth, { keep: (u, v) => noise3(u * 7 + seed * 4, v * 6, half) < 0.60 && noise3(u * 17, v * 13 + seed, 1) < 0.72 });
      for (const k of [-0.92, 0.92]) c.rope(V(0.2, 0, k * half), V(-2, 8, 0), 0.02, 0.05, 4);
      for (let i = 0; i < 6; i++) c.rope(V(0.4, -len[i * 4] * drop, (i / 6 - 0.42) * half * 1.8), V(0.8, -len[i * 4] * drop - 2 - 3 * r(), (i / 6 - 0.42) * half * 1.8 + r()), 0, 0.04, 2);
    }));
  }
}

// Rope ladders from the rail to a masthead.
function shrouds(c, head, x0, x1, rail, both) {
  for (const s of [-1, 1]) {
    const feet = [0, 1, 2, 3, 4].map((i) => { const x = x0 + ((x1 - x0) * i) / 4; return V(x, rail(x) + 0.6, s * (side(x, 1) + 0.2)); });
    for (const f of feet) c.pole([f, V().lerpVectors(f, head, 0.5).add(V(0, -0.2, 0)), V().copy(head).add(V(0, 0, s * 0.5))], 0.06, 'rope', { sides: 4 });
    for (let t = 0.05; t < 0.86; t += 0.055) c.pole(feet.map((f) => V().lerpVectors(f, head, t)), 0.032, 'rope', { sides: 3 });
  }
}
