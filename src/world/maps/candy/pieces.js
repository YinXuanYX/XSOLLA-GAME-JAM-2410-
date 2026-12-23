import { registerPrefab } from '../../prefabs.js';
import * as cake from './cake.js';
import * as castle from './castle.js';
import * as court from './court.js';
import * as grove from './grove.js';
import { Kit } from './kit.js';
import * as springs from './springs.js';
import * as village from './village.js';

// Everything solid on the map. Each stretch of the course has a file with its PIECES by name, `{ draw(k), clear }`, and
// its PROPS, where they stand. `clear` is how many metres the flown line keeps from a piece.
export const DISTANT = [court, springs, castle];
const STRETCHES = [grove, village, cake, ...DISTANT];
export const PIECES = Object.assign({}, ...STRETCHES.map((s) => s.PIECES));
export const PROPS = STRETCHES.flatMap((s) => s.PROPS);

export function build(name, options) {
  const k = new Kit(options);
  PIECES[name].draw(k);
  return k;
}

// The race server and the bots only need what can be touched. Everything you see is drawn by decor.js.
for (const name of Object.keys(PIECES)) registerPrefab(`cd_${name}`, () => ({ meshes: [], geometry: build(name, { full: false }).collision(), clearance: PIECES[name].clear }));
