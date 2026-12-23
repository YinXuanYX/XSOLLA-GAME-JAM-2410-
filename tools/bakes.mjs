// Reads and writes the flown line of each course. Every race map keeps its own file.
import { readFileSync, writeFileSync } from 'node:fs';

const SOLO = new URL('../src/world/baked.json', import.meta.url);
const MAPS = { 5: 'skyline', 6: 'caldera', 7: 'lagoon', 8: 'cosmos', 9: 'canyon', 10: 'atlantis', 11: 'candy', 12: 'hourfall', 13: 'house' };
const fileOf = (id) => new URL(`../src/world/maps/${MAPS[id]}/baked.json`, import.meta.url);
const read = (url) => { try { return JSON.parse(readFileSync(url, 'utf8')); } catch { return null; } };

export function readBakes() {
  return { ...read(SOLO), ...Object.fromEntries(Object.keys(MAPS).map((id) => [id, read(fileOf(id))])) };
}

export function writeBake(id, baked) {
  if (MAPS[id]) return writeFileSync(fileOf(id), JSON.stringify(baked));
  writeFileSync(SOLO, JSON.stringify({ ...read(SOLO), [id]: baked }));
}
