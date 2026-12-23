import { rules as house } from './house/rules.js';

// Rules only one map has, by biome. `Racer` calls them: `restart(racer)`, `step(racer, dt)` after every step, and
// `move(ride, time, level)` for rides with a way of their own, which says true when it has put the ride in its place.
// Courses stay plain data. Safe to import in Node.
export const RULES = { home: house };
