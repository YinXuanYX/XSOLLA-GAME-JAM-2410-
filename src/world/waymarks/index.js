import { Vector3 } from 'three';
import { registerPrefab } from '../prefabs.js';
import clock from './clock.js';
import candy from './candy.js';
import cosmos from './cosmos.js';
import dawn from './dawn.js';
import ember from './ember.js';
import gorge from './gorge.js';
import home from './home.js';
import neon from './neon.js';
import night from './night.js';
import spots from './spots.js';
import storm from './storm.js';
import tide from './tide.js';

// Signs that show the way, one set for each place. tools/waymarks.mjs decides where they stand.
export const SETS = Object.fromEntries([dawn, storm, night, neon, ember, tide, cosmos, gorge, candy, { ...dawn, biome: 'atlantis', ground: null, finish: false }, clock, home].map((set) => [set.biome, set]));

for (const { biome, arrow, stand } of Object.values(SETS)) {
  registerPrefab(`way_${biome}_arrow`, () => ({ ...arrow(), coarse: 0.42, lod: 170 }));
  registerPrefab(`way_${biome}_stand`, () => ({ ...stand(), coarse: 0.8, lod: 120 }));
}

// How much of a sign there is to see for somebody at `s`, 0 to 1. Signs are for the stretch you are on. Where a course
// crosses over itself you would else see those of the other stretches too, and they point somewhere else.
const BEHIND = 40, GROW = 60;   // metres past a sign until it is gone, and over which one far ahead grows to its full size
export function grownAt(level, sign, s) {
  if (level.sight === Infinity) return 1;
  return sign.s < s - BEHIND || level.hidden(sign.s, s) ? 0 : Math.min(1, Math.max(0, (s + level.sight - sign.s) / GROW));
}

// Shows somebody at `s` the signs of the stretch they are on. `part` is a sign as it is drawn, and `item` what you can bump
// into: one that is not shown is not there for that either.
export function showSigns(level, signs, s) {
  for (const { part, item, matrix, s: at } of signs) {
    const grown = grownAt(level, { s: at }, s);
    if (grown === part.grown) continue;
    part.grown = grown;
    part.off = !grown;
    if (item) item.off = part.off;
    const { elements } = grown < 1 ? matrix.clone().scale(_size.setScalar(grown)) : matrix;
    for (const drawn of [...part.items, part.light]) if (drawn) drawn.data = elements;
  }
}
const _size = new Vector3();

// The arrow turns to point the way, what holds it stays upright.
export function raiseWaymarks(level) {
  return (spots[level.course.id] ?? []).flatMap((spot) => {
    const [s, x, y, z, yaw, roll, scale] = spot, set = SETS[level.course.biome], at = level.track.at(0).clone().set(x, y, z);
    const pieces = [level.piece(`way_${set.biome}_arrow`, at, yaw, roll, scale)];
    // Where a set `floats` it is too far down to stand on anything.
    if (y < (set.floats ?? Infinity)) pieces.push(level.piece(`way_${set.biome}_stand`, at, yaw, 0, scale));
    if (set.ground) {
      const { name, y: down, z: back, scale: size } = set.ground;
      pieces.push(level.piece(name, at.clone().add({ x: Math.sin(yaw) * back * scale, y: down * scale, z: Math.cos(yaw) * back * scale }), yaw * 3, 0, size * scale));
    }
    return pieces.map((piece) => Object.assign(piece, { s, roll }));
  });
}
