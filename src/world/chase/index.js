import book from './legs.js';
import { Chase } from './Chase.js';
import { draw } from './plan.js';

// The chase of one seed, the same for whoever builds it. `only` keeps it to some maps, `source` takes the legs from elsewhere.
export function chaseOf(seed, bakes, { only = null, source = null, ...options } = {}) {
  const here = (id) => !only || only.includes(id), starts = book.starts.filter((l) => here(l.map)), maps = book.maps.filter(here);
  return new Chase(source ?? draw(seed, { ...book, maps: maps.length ? maps : book.maps, starts: starts.length ? starts : book.starts }), book, bakes, { seed, ...options });
}
