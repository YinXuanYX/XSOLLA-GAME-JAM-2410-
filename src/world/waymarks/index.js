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
export const SPAN = 1800, BIOMES = ['dawn', 'storm', 'night'];
export const setAt = (course, s) => (course.endless ? BIOMES[Math.floor(s / SPAN) % 3] : course.biome);

for (const { biome, arrow, stand } of Object.values(SETS)) {
  registerPrefab(`way_${biome}_arrow`, () => ({ ...arrow(), coarse: 0.42, lod: 170 }));
  registerPrefab(`way_${biome}_stand`, () => ({ ...stand(), coarse: 0.8, lod: 120 }));
}

// The arrow turns to point the way, what holds it stays upright.
export function raiseWaymarks(level) {
  return (spots[level.course.id] ?? []).flatMap((spot) => {
    const [s, x, y, z, yaw, roll, scale] = spot, set = SETS[setAt(level.course, s)], at = level.track.at(0).clone().set(x, y, z);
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
