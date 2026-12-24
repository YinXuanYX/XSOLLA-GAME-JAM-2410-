import { readFileSync, readdirSync } from 'node:fs';
import { RACE_LIST } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';

const WORLD = new URL('../src/world/', import.meta.url);
const read = (path) => { try { return JSON.parse(readFileSync(new URL(path, WORLD), 'utf8')); } catch { return null; } };

// The flown line of every course. The game's own table imports JSON the way Vite does, which Node refuses.
export async function readBakes() {
  const bakes = read('baked.json') ?? {};
  for (const dir of readdirSync(new URL('maps/', WORLD), { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const { default: course } = await import(new URL(`maps/${dir.name}/course.js`, WORLD));
    bakes[course.id] = read(`maps/${dir.name}/baked.json`);
  }
  return bakes;
}

const breathe = () => new Promise((resolve) => setTimeout(resolve, 60));

// The server's copy of every race map. Built once, one at a time, and shared by all rooms.
// A build blocks the process for up to a second or two, so it all happens before the first race can start.
export class Levels {
  #built = new Map();
  #broken = new Set();
  #work = null;

  constructor({ courses = RACE_LIST, log = console.log } = {}) {
    this.courses = courses;
    this.log = log;
  }

  get maps() { return this.courses.map((c) => c.id).filter((id) => !this.#broken.has(id)); }
  get(id) { return this.#built.get(id); }

  // Safe to call again and again. Resolves when every map is in.
  warm() { return this.#work ??= this.#build(); }

  async #build() {
    const start = performance.now(), bakes = await readBakes();
    for (const course of this.courses) {
      await breathe();
      try {
        this.#built.set(course.id, new Level(course, bakes[course.id]));
      } catch (error) {
        this.#broken.add(course.id);
        this.log(`race: map ${course.id} is off, ${error.message}`);
      }
    }
    for (const level of this.#built.values()) for (const { prefab } of [...level.placements, ...level.waymarks]) lighten(prefab);
    this.log(`race: ${this.#built.size} maps built in ${Math.round(performance.now() - start)} ms`);
  }
}

// Only the collision shape matters here. Dropping the rest saves memory and makes rays cheaper.
function lighten(prefab) {
  prefab.meshes = [];
  // Some maps build these on first use, so they are taken away and not written over.
  delete prefab.far;
  delete prefab.light;
  for (const name of Object.keys(prefab.geometry.attributes)) if (name !== 'position') prefab.geometry.deleteAttribute(name);
}
