import book from './legs.js';
import { Chase } from './Chase.js';
import { draw } from './plan.js';

// The chase of one seed, the same for whoever builds it.
export const chaseOf = (seed, bakes, options) => new Chase(draw(seed, book, bakes), book, bakes, { seed, ...options });
