import { CLOTH } from '../actors/palettes.js';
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
  chevrons: (at, c) => [6, 17, 28].map((y, i) => draw(i === 1 ? c.heart : PALE, `M${at} ${y}l10 6.5 10-6.5v5.4l-10 6.5-10-6.5z`)).join(''),
  lightning: (at, c) => draw(c.deep, `M${at + 13} 0L${at + 2} 19H${at + 8.4}L${at + 3} 40H${at + 8.6}L${at + 18.6} 14.6H${at + 12.6}L${at + 19} 0z`) + draw(c.hot, `M${at + 14} 0L${at + 4} 17.6H${at + 10}L${at + 4.6} 40H${at + 7.4}L${at + 17} 15.8H${at + 10.8}L${at + 18} 0z`) + draw('#fffbe6', `M${at + 14.6} 0L${at + 6.6} 16.4H${at + 11.4}L${at + 6.2} 38 ${at + 15} 17H${at + 9.2}L${at + 16.4} 0z`),
  starfield: (at, c) => draw(tone(0x140f3a, 0), `M${at} 9l20 6v25h-20z`) + draw(c.deep, `M${at} 9l20 6v5l-20-6z`)
    + draw('#fffbe6', (at ? [[27, 25, 4.6], [35, 33, 2.8]] : [[12, 22, 3.4], [6, 33, 4.4]]).map(([x, y, r]) => `M${x} ${y - r}l${r * 0.24} ${r * 0.76} ${r * 0.76} ${r * 0.24} ${-r * 0.76} ${r * 0.24} ${-r * 0.24} ${r * 0.76} ${-r * 0.24} ${-r * 0.76} ${-r * 0.76} ${-r * 0.24} ${r * 0.76} ${-r * 0.24}z`).join(''))
    + draw(c.heart, (at ? [[23, 34], [33, 21], [37, 26], [30, 38]] : [[4, 20], [16, 30], [12, 37], [18, 24]]).map(([x, y]) => disc(x, y, 0.8)).join('')),
  // White goes into the glass, every colour comes out.
  prism: (at) => draw('#fffbe6', `M${at + 9} 0h2v11h-2z`) + ['#ff4b5c', '#ff9a3d', '#ffe14a', '#52dd7a', '#3cc4ff', '#9b6bff'].map((color, i) => draw(color, `M${at + 7 + i} 18h1.1L${at + (i + 1) * (20 / 6)} 40h${-20 / 6}z`)).join('') + draw('#fffbe6', `M${at + 10} 7.6l6.2 11.4h-12.4z`) + draw('#bcd6ff', `M${at + 10} 7.6l6.2 11.4h-6.2z`),
};

/** The scarf of a look as a slanted swatch, in the colours that it has on the courier. */
export function cloth({ look = null, color = 0 } = {}) {
  const { scarf, duo } = cleanLook(look), own = (COLORS[color] ?? COLORS[0]).hex;
  const dye = (hex, hot, heart) => ({ base: tone(hex, 0), deep: tone(hex, -0.5), hot: hot ?? tone(hex, 0.4), heart: heart ?? tone(hex, 0.75) });
  const halves = duo ? [dye(CLOTH.L, '#ff8433', '#ffd36e'), dye(CLOTH.R, '#5fb0ff', '#c4e6ff')] : [dye(own), dye(own)];
  return `<svg class="cloth" viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true">${halves.map((c, i) => draw(c.base, `M${i * 20} 0h20v40h-20z`) + WEAVE[scarf](i * 20, c)).join('')}</svg>`;
}
