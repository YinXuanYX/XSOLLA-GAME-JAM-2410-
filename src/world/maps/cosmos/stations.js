import { rng } from '../../../core/noise.js';
import { ngon, shift } from '../skyline/kit.js';
import { AMBER, BONE, COAL, CYAN, LIME, MAGENTA, OCHRE, RED, RUSTY, SLATE, STEEL, TAU, TEAL, VIOLET, WARM, deck, glow, hazard, metal, plate, pose, screen, vent, windows } from './kit.js';
import { fighter, shuttle } from './vessels.js';

// Everything people built out here. Each piece is in its own space: -z is the way you fly, y = 0 the drawn line.
const S = { solid: true };

// A parabolic dish on a post, looking along `yaw` and up by `lift`.
export function dish(k, x, y, z, r, yaw, lift = 0.7) {
  metal(k, STEEL).bar([x, y, z], [x, y + r * 0.9, z], r * 0.09);
  k.within(pose(x, y + r * 0.9, z, yaw, -lift), () => k.within(pose(0, 0, 0, 0, -Math.PI / 2), () => { metal(k, BONE, 0.3).turned([[0, -0.3], [r * 0.5, -0.1], [r, r * 0.32], [r * 0.97, r * 0.34], [r * 0.5, r * 0.06], [0, 0]], 18); metal(k, COAL).bar([0, 0, 0], [0, r * 0.75, 0], r * 0.03); }));
}
function mast(k, x, y, z, h, slot = WARM) {
  metal(k, STEEL); k.truss([x, y, z], [x, y + h * 0.7, z], h * 0.045 + 0.5); k.bar([x, y + h * 0.7, z], [x, y + h, z], 0.18);
  glow(k, slot, 3.4).brick(x, y + h, z, 0.9, 0.9, 0.9); k.lamp(x, y + h, z, 12, slot, 1.1, 1.4 + (h % 1.1));
}

// The dock. Eight racers stand on a bare deck with two runway booms ahead of them.
const TOP = -1.42;
export function dock(k) {
  const r = rng(4), plan = [[-30, 34], [30, 34], [46, 14], [46, -16], [28, -34], [-28, -34], [-46, -16], [-46, 14]];
  deck(k, SLATE).cap(plan, TOP, S); plate(k, STEEL, 0.2).prism(plan, TOP - 4.6, TOP, S); metal(k, COAL, 0.3).cap(plan, TOP - 4.6, { up: false, solid: true });
  // Its keel: stages of tanks and trusses that taper into the dark.
  for (const [w, y0, y1] of [[30, -16, -6], [22, -34, -20], [12, -58, -38]]) { plate(k, SLATE, w * 0.01).prism(ngon(w, 8), y0, y1, { ...S, to: ngon(w * 1.18, 8) }); metal(k, COAL).cap(ngon(w, 8), y0, { up: false, solid: true }).cap(ngon(w * 1.18, 8), y1, S); glow(k, CYAN, 1.8); ngon(w * 1.19, 8).forEach(([a, b], i, all) => { const [c, d] = all[(i + 1) % 8]; k.bar([a, y1 - 0.6, b], [c, y1 - 0.6, d], 0.2); }); }
  metal(k, STEEL); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.truss([Math.cos(a) * 24, -20, Math.sin(a) * 24], [Math.cos(a) * 28, -5, Math.sin(a) * 28], 2.4); k.truss([Math.cos(a) * 13, -39, Math.sin(a) * 13], [Math.cos(a) * 18, -33, Math.sin(a) * 18], 1.8); }
  metal(k, TEAL, 0.4); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.4; k.within(pose(Math.cos(a) * 36, -13, Math.sin(a) * 26), () => k.turned([[0, -7], [3.4, -5], [3.4, 5], [0, 7]], 12)); }
  metal(k, STEEL); k.bar([0, -58, 0], [0, -92, 0], 0.7); glow(k, AMBER, 3).brick(0, -92, 0, 1.6, 1.6, 1.6); k.lamp(0, -92, 0, 14, AMBER, 1.2, 1.9); k.lamp(0, -44, 0, 26, CYAN, 0.5);
  // Start boxes, then arrows to the edge.
  glow(k, WARM, 1.5); for (const z of [0, 6]) for (const x of [-7.8, -2.6, 2.6, 7.8]) for (const e of [-1, 1]) k.brick(x + e * 1.9, TOP + 0.03, z - 0.6, 0.14, 0.05, 3.2).brick(x + e * 1.35, TOP + 0.03, z - 2.2, 1.2, 0.05, 0.14);
  glow(k, CYAN, 2.2); for (let i = 0; i < 5; i++) for (const e of [-1, 1]) k.bar([e * 6, TOP + 0.05, -8 - i * 4.6], [0, TOP + 0.05, -12 - i * 4.6], 0.2);
  // Booms with running lights, and a tower at the end of each.
  for (const e of [-1, 1]) {
    metal(k, STEEL, 0.5); k.truss([e * 27, TOP - 2.2, -30], [e * 27, TOP - 2.2, -92], 3.6, S); plate(k, SLATE, 0.6).brick(e * 27, TOP - 0.2, -61, 4.4, 0.5, 62, S); glow(k, CYAN, 3, 22); k.bar([e * 25.2, TOP + 0.16, -34], [e * 25.2, TOP + 0.16, -92], 0.16); glow(k, AMBER, 3, 22); k.bar([e * 28.8, TOP + 0.16, -34], [e * 28.8, TOP + 0.16, -92], 0.16);
    plate(k, BONE, 0.3).prism(shift(ngon(3.4, 8), e * 27, -92), TOP - 9, TOP + 6, S).prism(shift(ngon(3.4, 8), e * 27, -92), TOP + 6, TOP + 22, { ...S, to: shift(ngon(1.5, 8), e * 27, -92) }); glow(k, AMBER, 3.2); for (const h of [8, 13, 18]) k.within(pose(e * 27, TOP + h, -92), () => k.turned([[3.6 - h * 0.09, -0.4], [3.6 - h * 0.09, 0.4]], 14));
    k.within(pose(e * 27, TOP + 23, -92), () => { glow(k, WARM, 4).turned([[0, 0], [1.5, 0.8], [1.5, 2], [0, 2.8]], 12); }); k.lamp(e * 27, TOP + 24.4, -92, 34, WARM, 1.3); k.lamp(e * 27, TOP + 12, -92, 16, AMBER, 0.9);
    for (let z = -40; z > -90; z -= 12) k.lamp(e * 27, TOP + 1.2, z, 8, z % 24 ? CYAN : AMBER, 0.9);
    // Ships at their berths, one side the shuttle, the other a pair of fighters.
    metal(k, OCHRE, 0.2).brick(e * 36, TOP + 0.3, -2, 16, 0.6, 26); hazard(k).brick(e * 27.6, TOP + 0.35, -2, 0.7, 0.75, 26);
    if (e < 0) k.within(pose(-37, TOP + 4.5, -2, 0.35), () => shuttle(k, { skids: true })); else for (const z of [-11, 7]) k.within(pose(37, TOP + 3.8, z, -0.4), () => fighter(k, { skids: true }));
    metal(k, STEEL, 0.1); k.truss([e * 45, TOP, 18], [e * 45, TOP + 15, 18], 1.6); k.truss([e * 45, TOP + 15, 18], [e * 33, TOP + 17, 8], 1.4); glow(k, WARM, 3.4).brick(e * 32.4, TOP + 16.4, 7.6, 3, 0.5, 2.4); k.lamp(e * 31, TOP + 13, 6, 26, WARM, 1.1);
    mast(k, e * 41, TOP, -22, 13, CYAN);
    if (k.detail) for (let i = 0; i < 9; i++) { metal(k, [TEAL, OCHRE, SLATE, RUSTY][r.int(0, 3)], r()); const h = r.range(1.2, 2.6); k.brick(e * r.range(18, 26), TOP + h / 2, r.range(19, 29), r.range(1.6, 3.4), h, r.range(1.6, 4)); }
  }
  // The terminal behind the grid, with a lit front, a control disc and a crown of dishes.
  const front = [[-24, 33.9], [24, 33.9], [24, 22], [-24, 22]];
  windows(k, STEEL, 0.35, 2.6, 3.1).prism(front, TOP, TOP + 11, S); plate(k, SLATE, 0.2).cap(front, TOP + 11, S); glow(k, WARM, 1.7).brick(0, TOP + 2.2, 21.8, 40, 3.2, 0.2, { skip: 'f' }); metal(k, COAL); for (let x = -18; x <= 18; x += 4) k.brick(x, TOP + 2.2, 21.6, 0.5, 4.2, 0.6);
  screen(k, CYAN, 0.12); k.face([17, TOP + 12, 23], [-17, TOP + 12, 23], [-17, TOP + 20, 24.6], [17, TOP + 20, 24.6]); metal(k, STEEL).brick(0, TOP + 16, 25.4, 36, 9.4, 1.0); for (const x of [-12, 0, 12]) k.bar([x, TOP + 11, 27], [x, TOP + 19, 25.6], 0.3);
  plate(k, BONE, 0.6).prism(shift(ngon(5, 10), 0, 30), TOP + 11, TOP + 26, S); k.within(pose(0, TOP + 26, 30), () => { plate(k, STEEL, 0.4).turned([[5, 0], [13, 3.4], [13, 4.4], [0, 4.4]], 24, { smooth: false }); windows(k, COAL, 0.8, 2, 2.4).turned([[12.4, 4.4], [11.4, 7.2]], 24, { smooth: false }); plate(k, BONE, 0.1).turned([[12.2, 7.2], [12.2, 8.2], [4, 10], [0, 10]], 24, { smooth: false }); glow(k, AMBER, 2.4).turned([[13.1, 3.6], [13.1, 4.2]], 24); });
  mast(k, 0, TOP + 36, 30, 22, RED); dish(k, -17, TOP + 11, 29, 3.4, 0.5); dish(k, 18, TOP + 11, 29, 2.6, -0.8, 0.9); for (const x of [-22, -8, 8, 22]) k.lamp(x, TOP + 4, 20.5, 15, WARM, 0.75); k.lamp(0, TOP + 16, 21, 22, CYAN, 0.7); k.lamp(0, TOP + 30, 16, 18, AMBER, 0.7);
  if (k.detail) for (let i = 0; i < 7; i++) { vent(k).brick(-20 + i * 6.4, TOP + 11.6, 27.5, 3, 1.4, 3); }
}

// The citadel at the end of the line: a wide bare floor far below the ring, towers round it, and a crown behind.
const FLOOR = -16, FAR = -74, WIDE = 74;
export function citadel(k) {
  const floor = shift(ngon(WIDE, 24), 0, FAR), o = S;
  deck(k, SLATE).cap(floor, FLOOR, o); plate(k, STEEL, 0.4).prism(floor, FLOOR - 7, FLOOR, o); metal(k, COAL).cap(floor, FLOOR - 7, { up: false, solid: true });
  for (const [R, slot, g] of [[70, AMBER, 2.4], [48, CYAN, 2], [27, AMBER, 2.2]]) k.within(pose(0, FLOOR + 0.06, FAR), () => { glow(k, slot, g, 0).turned([[R - 0.35, 0], [R, 0.12], [R + 0.35, 0]], 48); });
  glow(k, WARM, 1.6); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; k.bar([Math.cos(a) * 30, FLOOR + 0.08, FAR + Math.sin(a) * 30], [Math.cos(a) * 45, FLOOR + 0.08, FAR + Math.sin(a) * 45], 0.14); }
  for (const [w, y0, y1] of [[52, -38, -24], [34, -66, -42], [15, -104, -70]]) { windows(k, SLATE, w * 0.02, 3.4, 4.4).prism(shift(ngon(w, 12), 0, FAR), y0, y1, { ...o, to: shift(ngon(w * 1.22, 12), 0, FAR) }); metal(k, COAL).cap(shift(ngon(w, 12), 0, FAR), y0, { up: false, solid: true }); plate(k, STEEL).cap(shift(ngon(w * 1.22, 12), 0, FAR), y1, o); k.within(pose(0, y1 - 1.4, FAR), () => { glow(k, w > 40 ? AMBER : CYAN, 2).turned([[w * 1.225, -0.4], [w * 1.225, 0.4]], 24); }); }
  k.lamp(0, -30, FAR, 60, AMBER, 0.3); k.lamp(0, -108, FAR, 18, CYAN, 1.2, 2.2);
  // Towers stand round the back and the sides. The way in stays open.
  for (let i = 0; i < 9; i++) {
    if (i === 4) continue; // straight on it is open, for those who sail through the ring
    const a = (i / 8) * Math.PI * 1.24 - Math.PI * 1.12, x = Math.cos(a) * 66, z = FAR + Math.sin(a) * 66, h = 34 + 26 * Math.sin((i / 8) * Math.PI) + (i % 2) * 8, base = shift(ngon(5.6, 6), x, z), tip = shift(ngon(2.6, 6), x * 1.12, FAR + (z - FAR) * 1.12);
    windows(k, i % 2 ? STEEL : SLATE, 0.1 * i, 2.4, 3.6).prism(base, FLOOR, FLOOR + h, { ...o, to: tip }); plate(k, BONE).cap(tip, FLOOR + h, o); glow(k, i % 2 ? CYAN : AMBER, 3); k.bar([x * 0.92, FLOOR + 1, FAR + (z - FAR) * 0.92], [x * 1.085, FLOOR + h - 1, FAR + (z - FAR) * 1.085], 0.34); mast(k, x * 1.12, FLOOR + h, FAR + (z - FAR) * 1.12, 12, i % 2 ? CYAN : AMBER); k.lamp(x, FLOOR + 8, z, 20, i % 2 ? CYAN : AMBER, 0.8);
    if (i < 8 && i !== 3) { const b = ((i + 0.5) / 8) * Math.PI * 1.24 - Math.PI * 1.12; k.within(pose(Math.cos(b) * 68, FLOOR, FAR + Math.sin(b) * 68, -b - Math.PI / 2), () => { plate(k, SLATE, 0.3).brick(0, 5, 0, 30, 10, 5, o); screen(k, [CYAN, MAGENTA, AMBER, LIME][i % 4], 0.1 + i * 0.13).face([-13, 1.6, 2.6], [13, 1.6, 2.6], [13, 9.2, 2.6], [-13, 9.2, 2.6]); k.lamp(0, 6, 5, 18, [CYAN, MAGENTA, AMBER, LIME][i % 4], 0.6); }); }
  }
  // The crown, a broken hoop of station standing behind it all.
  k.within(pose(0, 26, FAR - 92), () => { plate(k, STEEL, 0.2).hoop(96, 11, 16, { from: -0.45, to: Math.PI + 0.45, n: 40, solid: true, pick: (e) => { if (e === 1 || e === 3) windows(k, STEEL, 0.3, 3, 4); else plate(k, SLATE, e * 0.2); return true; } }); glow(k, AMBER, 2.8, 0).hoop(90, 0.5, 5, { from: -0.45, to: Math.PI + 0.45, n: 40 }); glow(k, CYAN, 2.4, 0).hoop(102.2, 0.5, 2, { from: -0.45, to: Math.PI + 0.45, n: 40 }); for (let i = 0; i <= 8; i++) { const a = -0.4 + ((Math.PI + 0.8) * i) / 8; k.lamp(Math.cos(a) * 88, Math.sin(a) * 88, 4, 34, i % 2 ? AMBER : CYAN, 0.5); } });
  for (const e of [-1, 1]) { k.within(pose(e * 52, FLOOR + 5.6, -34, e * 0.5), () => shuttle(k, { skids: true, slot: e > 0 ? CYAN : AMBER })); }
}

// A piece of a great wheel that came apart. You fly through what is left of it.
export function brokenRing(k) {
  const R = 47, from = -0.62, to = 3.55, r = rng(11);
  k.hoop(R, 8, 13, { from, to, n: 30, solid: true, pick: (e, i) => { if (e === 1 || e === 3) windows(k, STEEL, 0.2 + (i % 5) * 0.1, 2.8, 3.8); else if (e === 0) plate(k, SLATE, i * 0.07); else metal(k, COAL, i * 0.1); return true; } });
  glow(k, AMBER, 2.2, 26).hoop(R - 4.2, 0.4, 1.2, { from: from + 0.2, to: to - 0.4, n: 30 }); glow(k, CYAN, 1.8).hoop(R + 4.2, 0.4, 2.4, { from: from + 0.9, to: to - 0.9, n: 30 });
  for (let i = 0; i < 12; i++) { const a = from + ((to - from) * (i + 0.5)) / 12; k.within(pose(Math.cos(a) * R, Math.sin(a) * R, 0, 0, 0, a), () => { plate(k, r() < 0.5 ? BONE : STEEL, r()).brick(4.4, 0, r.range(-3, 3), 1.6, 9, r.range(4, 9)); metal(k, STEEL, 0.6).brick(0, 0, 0, 9.4, 1.5, 14.4); if (k.detail) metal(k, [TEAL, OCHRE, COAL][r.int(0, 2)]).brick(-4.6, r.range(-3, 3), r.range(-4, 4), 1.4, r.range(2, 5), r.range(2, 5)); }); if (i % 2) k.lamp(Math.cos(a) * (R - 6), Math.sin(a) * (R - 6), 0, 17, AMBER, 0.8); }
  // Torn ends: girders, a few plates that still hang on, a cable.
  for (const [a, way] of [[from, -1], [to, 1]]) k.within(pose(Math.cos(a) * R, Math.sin(a) * R, 0, 0, 0, a + Math.PI / 2), () => { for (let i = 0; i < 7; i++) { metal(k, i % 2 ? RUSTY : STEEL, r()); const y = r.range(-3.4, 3.4), z = r.range(-5.5, 5.5); k.bar([0, y, z], [way * r.range(3, 11), y + r.range(-2, 2), z + r.range(-2, 2)], r.range(0.2, 0.5)); } plate(k, STEEL, 0.4).brick(way * 6, 1.6, 3, 5, 0.3, 4); glow(k, RED, 3).brick(way * 1.4, 0, 6.6, 0.8, 0.8, 0.8); k.lamp(way * 2, 0, 7, 11, RED, 1.3, 0.9); });
  for (const a of [0.5, 1.6, 2.7]) { metal(k, STEEL, 0.2); k.truss([Math.cos(a) * (R + 4), Math.sin(a) * (R + 4), 0], [Math.cos(a) * (R + 17), Math.sin(a) * (R + 17), 0], 2.4, S); plate(k, SLATE).within(pose(Math.cos(a) * (R + 20), Math.sin(a) * (R + 20), 0, 0, 0, a), () => k.brick(0, 0, 0, 6, 12, 9, S)); }
}

// Whole, slim and lit: the last straight goes through a row of these.
export function sprintRing(k) {
  const R = 47;
  k.hoop(R, 3.4, 4.6, { n: 36, solid: true, pick: (e, i) => { plate(k, (i >> 1) % 3 ? STEEL : BONE, (i % 7) * 0.1); return true; } }); glow(k, AMBER, 3.2, 38).hoop(R - 1.85, 0.4, 2.2, { n: 36 }); glow(k, CYAN, 2.4).hoop(R + 1.8, 0.3, 1.0, { n: 36 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26; k.within(pose(Math.cos(a) * R, Math.sin(a) * R, 0, 0, 0, a), () => { plate(k, SLATE, 0.3).brick(2.6, 0, 0, 4.6, 6, 7, S); metal(k, COAL).brick(5.6, 0, 0, 2, 2.4, 9); glow(k, i % 2 ? CYAN : AMBER, 3).brick(5.2, 3.4, 0, 1.6, 0.4, 4); }); k.lamp(Math.cos(a) * (R - 3), Math.sin(a) * (R - 3), 0, 14, i % 2 ? CYAN : AMBER, 0.8); }
}

// Relay with sails of solar cells, something to hook where there is no rock.
export function relay(k) {
  plate(k, BONE, 0.2).prism(ngon(4.4, 8), -7, 7, S).cap(ngon(4.4, 8), 7, S).cap(ngon(4.4, 8), -7, { up: false, solid: true }); metal(k, OCHRE, 0.4).prism(ngon(5.0, 8), -2, 1.6, { solid: false }); glow(k, CYAN, 2.4); ngon(4.6, 8).forEach(([a, b], i, all) => { const [c, d] = all[(i + 1) % 8]; k.bar([a, 4.6, b], [c, 4.6, d], 0.16); });
  for (const e of [-1, 1]) { metal(k, STEEL); k.bar([e * 4, 0, 0], [e * 12, 0, 0], 0.5, S); for (let i = 0; i < 3; i++) k.within(pose(e * (15.5 + i * 8.6), 0, 0, 0, 0.5), () => { screen(k, VIOLET, -1); k.leaf([-4, 0, 7], [4, 0, 7], [4, 0, -7], [-4, 0, -7]); metal(k, STEEL); k.bar([-4, 0, 7], [4, 0, 7], 0.16).bar([-4, 0, -7], [4, 0, -7], 0.16).bar([e * 4, 0, -7], [e * 4, 0, 7], 0.16); }); k.ghost(() => k.within(pose(e * 24, 0, 0, 0, 0.5), () => k.brick(0, 0, 0, 25, 0.8, 14, S))); }
  dish(k, 0, 7, 0, 5.4, 0.6, 0.5); metal(k, STEEL).bar([0, -7, 0], [0, -19, 0], 0.3); glow(k, AMBER, 3).brick(0, -19, 0, 1, 1, 1); k.lamp(0, -19, 0, 11, AMBER, 1.2, 1.7); k.lamp(0, 5, 5, 12, CYAN, 0.8);
}

// Fuel for the fleet: six spheres in a cage.
export function depot(k) {
  metal(k, STEEL, 0.2); k.truss([0, -26, 0], [0, 26, 0], 3.6, S);
  for (let i = 0; i < 6; i++) { const y = -17 + Math.floor(i / 2) * 17, e = i % 2 ? 1 : -1; k.within(pose(e * 10.4, y, 0), () => { plate(k, i % 3 === 0 ? BONE : i % 3 === 1 ? [0.36, 0.40, 0.44] : OCHRE, i * 0.13).turned([[0, -7.4], [4.2, -6.1], [6.7, -3.2], [7.4, 0], [6.7, 3.2], [4.2, 6.1], [0, 7.4]], 18); k.ghost(() => k.turned([[0, -7.4], [6.2, -4.4], [6.2, 4.4], [0, 7.4]], 8, { solid: true, smooth: false })); metal(k, COAL).turned([[7.5, -0.7], [7.8, 0], [7.5, 0.7]], 18); glow(k, AMBER, 2).brick(0, 0, 7.8, 1.8, 0.4, 0.2); }); metal(k, STEEL).bar([0, y, 0], [e * 4, y, 0], 0.6); }
  hazard(k).brick(0, -26.6, 0, 6, 1.2, 6, S).brick(0, 26.6, 0, 6, 1.2, 6, S); mast(k, 0, 27, 0, 11, RED); for (const y of [-17, 0, 17]) k.lamp(0, y, 9, 15, WARM, 0.7);
}

// Cargo rafted together, waiting for a tug.
export function raft(k) {
  const r = rng(27), tones = [TEAL, OCHRE, [0.42, 0.17, 0.12], SLATE, [0.30, 0.34, 0.30]];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = 0; z < 2; z++) { if (r() < 0.2) continue; const p = [x * 9.4 + r.range(-0.4, 0.4), y * 9 + r.range(-0.3, 0.3), z * 20 - 10 + r.range(-2, 2)]; metal(k, tones[r.int(0, 4)], r()).brick(...p, 8.6, 8.2, 18.4, S); if (r() < 0.5) { glow(k, r() < 0.5 ? CYAN : AMBER, 2).brick(p[0], p[1] + 4.2, p[2], 6, 0.2, 0.5); } if (k.detail) { hazard(k).brick(p[0], p[1], p[2] + 9.3, 7, 0.9, 0.2); metal(k, COAL).brick(p[0] + 4.4, p[1], p[2], 0.3, 7, 16); } }
  metal(k, STEEL); for (const e of [-1, 1]) k.bar([e * 15, -14.6, -20], [e * 15, 14.6, 20], 0.35); k.lamp(0, 16, 0, 14, AMBER, 1.0, 1.5); k.lamp(0, 0, 21, 12, CYAN, 0.7);
}

// A mining rig clamped round a rock of its own.
export function clamp(k) {
  for (let i = 0; i < 3; i++) k.within(pose(0, 0, 0, (i / 3) * TAU), () => { metal(k, OCHRE, 0.3); const p = [[9, 23, 0], [22, 17, 0], [26, 3, 0], [20, -10, 0]]; for (let j = 0; j < 3; j++) k.truss(p[j], p[j + 1], 3.2, S); metal(k, STEEL).brick(17.6, -12, 0, 5, 4, 5, S); glow(k, AMBER, 3).brick(26.4, 8, 0, 1.4, 5, 1.4); k.lamp(28, 8, 0, 15, AMBER, 1.0); });
  plate(k, BONE, 0.4).prism(ngon(10.5, 9), 20, 28, S).cap(ngon(10.5, 9), 28, S); windows(k, STEEL, 0.6, 2, 2.6).prism(ngon(7, 9), 28, 35, S); plate(k, SLATE).cap(ngon(7, 9), 35, S); mast(k, 0, 35, 0, 15, RED); dish(k, 4, 35, 3, 2.6, 1.2); k.lamp(0, 31, 9, 17, WARM, 0.9); if (k.detail) { metal(k, TEAL); for (let i = 0; i < 5; i++) k.brick(Math.cos(i * 1.3) * 8.6, 29, Math.sin(i * 1.3) * 8.6, 2, 2, 2); }
}
