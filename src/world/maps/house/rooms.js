import { Joiner, pack } from './kit.js';
import * as shell from './shell.js';
import { KITCHEN_THINGS } from './kitchen.js';
import { GARDEN_THINGS, PARLOUR_THINGS } from './parlour.js';
import { HALL_THINGS, STAIR_THINGS } from './passage.js';
import { gardenString, kitchenString, loftString } from './strings.js';
import { LOFT_THINGS } from './toys.js';

// What stands in which room. The race server, the light baker and the game all build from this one list.
export const ROOMS = {
  loft: [shell.loft, shell.chest, ...LOFT_THINGS, loftString],
  stairs: [shell.stairs, ...STAIR_THINGS],
  hall: [shell.hall, ...HALL_THINGS],
  kitchen: [shell.kitchen, ...KITCHEN_THINGS, kitchenString],
  parlour: [shell.parlour, ...PARLOUR_THINGS, gardenString],
  garden: [shell.garden, ...GARDEN_THINGS],
};

export function join(name, full) {
  const k = new Joiner(full);
  for (const draw of ROOMS[name]) draw(k);
  return k;
}

// The whole house, ready to draw: one geometry a room, all on one light picture.
const WIDE = 2048;
export function house() {
  const kits = Object.keys(ROOMS).map((name) => [name, join(name, true)]), { seats, high } = pack(kits.flatMap(([, k]) => k.charts), WIDE), rooms = {}, lamps = [], blind = [];
  let at = 0;
  for (const [name, k] of kits) { rooms[name] = k.geometry(seats.slice(at, at + k.charts.length), WIDE, high); at += k.charts.length; lamps.push(...k.lamps); for (const v of k.blind) blind.push(v); }
  return { rooms, lamps, blind: Float32Array.from(blind), wide: WIDE, high };
}
