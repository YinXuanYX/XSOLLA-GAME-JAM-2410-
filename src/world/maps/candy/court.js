import { M, SPONGE } from './kit.js';
import { COURT } from './route.js';

// King Crumble's court: a cake as wide as a stadium. Whoever he swats off the line lands here.
export const PIECES = {
  court: { draw(k) { k.paint(M.CAKE, SPONGE).lathe([[0, -46], [COURT.radius - 20, -40], [COURT.radius, -8], [COURT.radius, 0], [0, 0]], { solid: true, sides: 64 }); } },
};
export const PROPS = [['cd_court', 2000, 0, 0, { world: [COURT.x, COURT.y, COURT.z] }]];