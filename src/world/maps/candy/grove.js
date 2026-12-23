import { M, MILK, PINK } from './kit.js';

// The biscuit dock everyone starts from, and the lollipop grove behind it.
export const PIECES = {
  dock: { draw(k) { k.paint(M.COOKIE, PINK).lathe([[0, -9], [18, -7], [27, -2.4], [27, 0], [0, 0]], { solid: true, sides: 40 }); k.paint(M.CREAM, MILK).skirt(27, 0); } },
};
export const PROPS = [['cd_dock', 0, 0, -1.4, { fixed: true }]];