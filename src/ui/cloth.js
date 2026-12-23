import { CLOTH } from '../actors/paint.js';
import { cleanLook } from '../net/looks.js';
import { COLORS } from '../net/protocol.js';
import { tone } from './face.js';

const PALE = '#eadfc8';
const draw = (color, d) => (d ? `<path fill="${color}" d="${d}"/>` : '');
const disc = (x, y, r = 3.1) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;
const squares = (odd, x0, x1) => {
  let d = '';
  for (let row = 0; row < 5; row++) for (let x = x0; x < x1; x += 5) if ((x / 5 + row) % 2 === odd) d += `M${x} ${8 + row * 6.4}h5v6.4h-5z`;
  return d;
};

// The free end of the scarf, hanging. Each half of the picture is drawn by itself, because the two halves can have two colours:
// `at` is 0 for the left one and 20 for the right one. The numbers follow WEAVES in actors/materials.js.
const WEAVE = {
  bands: (at) => draw(PALE, `M${at} 20.5h20v1.8h-20zM${at} 24.2h20v5.6h-20zM${at} 31.7h20v1.8h-20z`),
  plain: () => '',
  stripes: (at, c) => draw(c.deep, at ? 'M20 0h6.8v40H20z' : 'M13.2 0H20v40h-6.8z') + draw(PALE, at ? 'M20 0h3.6v40H20zM29 0h2v40h-2z' : 'M16.4 0H20v40h-3.6zM9 0h2v40H9z'),
  checks: (at, c) => draw(c.deep, squares(1, at, at + 20)) + draw(PALE, squares(0, at, at + 20)),
  dots: (at) => draw(PALE, [[5, 7], [15, 7], [10, 16], [5, 25], [15, 25], [10, 34]].map(([x, y]) => disc(at + x, y)).join('')),
  flame: (at, c) => draw(c.hot, `M${at} 40V20q3 3 3 8 3-8 1-17 7 6 6 15 3-4 2-9 5 6 4 13 3-3 4-8v18z`) + draw(c.heart, `M${at + 1} 40q1-5 3-7 0 3 1 4 2-6 2-10 5 5 4 11 2-1 2-3 3 2 3 5z`),
};

/** The scarf of a look as a slanted swatch, in the colours that it has on the courier. */
export function cloth({ look = null, color = 0 } = {}) {
  const { scarf, duo } = cleanLook(look), own = (COLORS[color] ?? COLORS[0]).hex;
  const dye = (hex, hot, heart) => ({ base: tone(hex, 0), deep: tone(hex, -0.5), hot: hot ?? tone(hex, 0.4), heart: heart ?? tone(hex, 0.75) });
  const halves = duo ? [dye(CLOTH.L, '#ff8433', '#ffd36e'), dye(CLOTH.R, '#5fb0ff', '#c4e6ff')] : [dye(own), dye(own)];
  return `<svg class="cloth" viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true">${halves.map((c, i) => draw(c.base, `M${i * 20} 0h20v40h-20z`) + WEAVE[scarf](i * 20, c)).join('')}</svg>`;
}
