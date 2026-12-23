import * as THREE from 'three';
import { registerPrefab } from '../../prefabs.js';
import { join } from '../../shapes.js';
import { rng } from '../../../core/noise.js';
import { FACE, GLASS, S, SHAFT, START, TOWER, circles, track } from './route.js';

// Blockout. Every shape here stands where the finished one will, at the size it will have, so the course can be flown
// and judged before any of it is made to look like something.
const TAU = Math.PI * 2;
export const BODY = { planet1: 15, planet2: 18, sun: 30, moon1: 17, moon2: 18 };
const box = (w, h, d, x, y, z, yaw = 0) => new THREE.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y, z);
const pipe = (r0, r1, h, x, y, z, n = 24) => new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z);
const hoop = (R, r, x, y, z, n = 72) => new THREE.TorusGeometry(R, r, 8, n).rotateX(Math.PI / 2).translate(x, y, z);

// A cog: teeth round a rim, spokes to a hub. Lies flat.
export function cog(R, teeth, thick) {
  const parts = [new THREE.TorusGeometry(R * 0.86, R * 0.07, 6, 64).rotateX(Math.PI / 2).scale(1, thick / (R * 0.14), 1), new THREE.CylinderGeometry(R * 0.2, R * 0.2, thick * 1.5, 20)];
  for (let i = 0; i < teeth; i++) parts.push(box(R * 0.14, thick, (TAU * R) / teeth * 0.5, R * 0.95, 0, 0).rotateY((i / teeth) * TAU));
  for (let i = 0; i < 5; i++) parts.push(box(R * 0.72, thick * 0.6, R * 0.09, R * 0.5, 0, 0).rotateY((i / 5) * TAU));
  return join(parts);
}

const layers = (list) => ({ meshes: list, geometry: join(list.map((l) => l.geometry.clone())) });
const piece = (name, build) => { registerPrefab(`hf_${name}`, build); return [`hf_${name}`, 0, 0, 0, { world: [0, 0, 0] }]; };

const start = () => {
  const [x, y, z] = START, top = y - 1.4;
  return layers([
    { kind: 'marble', geometry: join([pipe(17, 15, 3, x, top - 1.5, z, 48), pipe(5, 1.5, 26, x, top - 16, z, 12)]) },
    { kind: 'gold', geometry: join([hoop(17, 0.5, x, top - 0.6, z), ...Array.from({ length: 12 }, (_, i) => box(0.7, 0.5, 3, Math.sin((i / 12) * TAU) * 13.6 + x, top + 0.02, Math.cos((i / 12) * TAU) * 13.6 + z, (i / 12) * TAU))]) },
  ]);
};

// The planets on their arms, all reaching out from one mast under the sun.
const orrery = () => {
  const stone = [], brass = [], { sun } = circles;
  for (const [name, c] of Object.entries(circles)) {
    const [x, y, z] = c.center, r = BODY[name];
    if (name !== 'sun') stone.push(new THREE.IcosahedronGeometry(r, 4).translate(x, y, z));
    brass.push(new THREE.TorusGeometry(r * 1.35, 0.7, 8, 64).rotateX(Math.PI / 2 + 0.35).translate(x, y, z), pipe(1, 1, r * 3.2, x, y, z, 10));
    if (name.startsWith('planet')) {
      const dx = sun.center[0] - x, dz = sun.center[2] - z, long = Math.hypot(dx, dz), low = y - 34;
      brass.push(pipe(1.2, 1.2, 34, x, y - 17, z, 10), box(long, 2.4, 2.4, x + dx / 2, low, z + dz / 2, Math.atan2(-dz, dx)));
    } else if (name.startsWith('moon')) brass.push(pipe(1.1, 1.1, 90, x, y + 45, z, 10));
  }
  const [x, y, z] = sun.center;
  brass.push(new THREE.IcosahedronGeometry(BODY.sun, 4).translate(x, y, z), pipe(5, 9, y + 20, x, (y - 60) / 2 + 0, z, 20), hoop(BODY.sun + 7, 1.1, x, y, z), hoop(BODY.sun + 12, 0.7, x, y + 6, z));
  return layers([{ kind: 'marble', geometry: join(stone) }, { kind: 'brass', geometry: join(brass) }]);
};

const PIERS = 12, WALL = SHAFT.radius + 5;
const tower = () => {
  const door = track.at(S.door).y, roof = door + SHAFT.rise, base = door + 62, crown = roof - 34, h = crown - base, mid = (crown + base) / 2, stone = [], brass = [];
  for (let i = 0; i < PIERS; i++) { const a = ((i + 0.5) / PIERS) * TAU; stone.push(box(7, h, 9, TOWER.x + Math.sin(a) * WALL, mid, TOWER.z + Math.cos(a) * WALL, a)); }
  for (let y = base, k = 0; y <= crown + 1; y += h / 12, k++) (k % 3 ? brass : stone).push(hoop(WALL, k % 3 ? 1.5 : 4.2, TOWER.x, y, TOWER.z));
  // Four legs stand out of the way of the door, on the side the course does not come in by.
  for (const a of [0.5, 1.6, 2.8, 4.1]) stone.push(box(12, door + 136, 12, TOWER.x + Math.sin(a) * (WALL + 16), (door + 62 - 74) / 2, TOWER.z + Math.cos(a) * (WALL + 16), a));
  brass.push(pipe(4.2, 4.2, h + 60, TOWER.x, mid - 8, TOWER.z, 16));
  return layers([{ kind: 'marble', geometry: join(stone) }, { kind: 'brass', geometry: join(brass) }]);
};

const face = () => {
  const a = (20 * Math.PI) / 180, set = (g) => g.rotateX(Math.PI / 2).rotateY(a).translate(TOWER.x + Math.sin(a) * (FACE.out - 5), FACE.y, TOWER.z + Math.cos(a) * (FACE.out - 5));
  const ticks = Array.from({ length: 12 }, (_, i) => box(i % 3 ? 2.4 : 4.6, 2.4, 11, 0, 1.6, -50).rotateY((i / 12) * TAU));
  return layers([
    { kind: 'marble', geometry: set(new THREE.CylinderGeometry(64, 64, 3, 72)) },
    { kind: 'gold', geometry: set(join([new THREE.TorusGeometry(64, 2.2, 8, 96).rotateX(Math.PI / 2), new THREE.TorusGeometry(15, 1.3, 8, 64).rotateX(Math.PI / 2).translate(0, 1.6, 0), ...ticks])) },
  ]);
};

// A city that hangs from the sky. With the world turned over you fly along its street.
const city = () => {
  const r = rng(12), stone = [], brass = [], dark = [];
  for (const [from, to, near] of [[S.over + 34, S.under - 6, 33], [S.flip + 16, S.flop - 16, 30]]) for (let s = from, k = 0; s < to; s += 31, k++) {
    const p = track.at(s).clone(), right = track.right(s).clone(), yaw = track.yaw(s), roof = p.y + 62;
    if (k % 5 !== 4) dark.push(box(near * 2.1, 3, 29, p.x, roof, p.z, yaw));
    for (const side of [-1, 1]) for (const row of [0, 1]) {
      const w = r.range(19, 27), off = side * (near + w / 2 + row * 31 + r.range(0, 5)), low = p.y + (row ? r.range(-52, 6) : r.range(-20, 34)), x = p.x + right.x * off, z = p.z + right.z * off;
      (r() < 0.24 ? brass : stone).push(box(w, roof + 2 - low, w, x, (roof + 2 + low) / 2, z, yaw));
      if (r() < 0.6) brass.push(box(w * 0.5, 9, w * 0.5, x, low - 4.5, z, yaw));
    }
  }
  return layers([{ kind: 'marble', geometry: join(stone) }, { kind: 'copper', geometry: join(dark) }, { kind: 'brass', geometry: join(brass) }]);
};

// Two bulbs and a neck. You see the ribs, the glass between them is solid too.
const { x: gx, z: gz, top, floor } = GLASS, tall = top - floor;
export const bulb = (k) => { const u = Math.abs(k * 2 - 1); return 27 + 50 * Math.sin(Math.min(1, u * 1.18) * Math.PI / 2) ** 1.7; };
export const glassWall = () => new THREE.LatheGeometry(Array.from({ length: 41 }, (_, i) => new THREE.Vector2(bulb(i / 40), floor + tall * (i / 40))), 40).translate(gx, 0, gz);
const hourglass = () => {
  const brass = [hoop(78, 3, gx, top, gz), hoop(28.5, 2, gx, floor + tall / 2, gz), hoop(78, 3, gx, floor, gz)], stone = [pipe(86, 86, 8, gx, floor - 9, gz, 64)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, line = new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, k) => new THREE.Vector3(gx + Math.sin(a) * (bulb(k / 20) + 1.6), floor + tall * (k / 20), gz + Math.cos(a) * (bulb(k / 20) + 1.6))));
    brass.push(new THREE.TubeGeometry(line, 60, 1.5, 6));
    stone.push(pipe(3.2, 3.2, tall + 14, gx + Math.sin(a + 0.39) * 93, floor + tall / 2, gz + Math.cos(a + 0.39) * 93, 10));
  }
  const meshes = [{ kind: 'marble', geometry: join(stone) }, { kind: 'gold', geometry: join(brass) }];
  return { meshes, geometry: join([...meshes.map((m) => m.geometry.clone()), glassWall()]) };
};

export const props = [piece('start', start), piece('orrery', orrery), piece('tower', tower), piece('face', face), piece('city', city), piece('hourglass', hourglass)];
