import { vapourOf } from '../net/looks.js';

// The two lines that somebody's wrists leave in the air, as a swatch like the scarves in cloth.js. The colours follow STYLES in
// actors/AirTrails.js. No ids inside, because many of these share a page.
const HIGH = 'M-6 24C8 26 20 12 46 7', LOW = 'M-6 38C12 38 24 26 46 20';
const line = (color, width, d, more = '') => `<path fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" d="${d}"${more}/>`;
const glow = (color, core, d, k = 1) => line(color, 7 * k, d, ' opacity=".22"') + line(color, 4 * k, d, ' opacity=".55"') + line(core, 1.5 * k, d);
const star = (x, y, r) => `M${x} ${y - r}l${r * 0.22} ${r * 0.78} ${r * 0.78} ${r * 0.22} ${-r * 0.78} ${r * 0.22} ${-r * 0.22} ${r * 0.78} ${-r * 0.22} ${-r * 0.78} ${-r * 0.78} ${-r * 0.22} ${r * 0.78} ${-r * 0.22}z`;
const grains = (color, list) => `<path fill="${color}" d="${list.map((s) => star(...s)).join('')}"/>`;

const LINES = {
  vapour: () => line('#ffffff', 4, HIGH, ' opacity=".2"') + line('#ffffff', 4, LOW, ' opacity=".2"') + line('#ffffff', 1.3, HIGH, ' opacity=".9"') + line('#ffffff', 1.3, LOW, ' opacity=".9"'),
  ember: () => glow('#ff5a1a', '#ffe29a', HIGH) + glow('#ff5a1a', '#ffe29a', LOW) + grains('#ffb04a', [[6, 19, 2.6], [13, 28, 2.2], [3, 31, 2], [20, 10, 1.9], [23, 33, 2.3], [31, 28, 1.6], [12, 15, 1.5]]),
  neon: () => glow('#ff3fc4', '#ffffff', HIGH, 0.95) + glow('#b6ff2e', '#ffffff', LOW, 0.95),
  aurora: () => [[HIGH, -9], [LOW, -9]].map(([d, up], k) => ['#8f5bff', '#5f8bff', '#38e8b8', '#4dffa4'].map((color, i) => `<g transform="translate(0 ${up * (1 - i / 3)})">${line(color, 4.4, d, ` opacity="${0.3 + i * 0.16}" stroke-dasharray="${5 + i + k} ${1.2 + (3 - i) * 0.5}" stroke-linecap="butt"`)}</g>`).join('') + line('#e6fff2', 1.2, d)).join(''),
  stardust: () => glow('#ffb43a', '#fff3c8', HIGH, 0.7) + glow('#ffb43a', '#fff3c8', LOW, 0.7) + grains('#fffbe6', [[5, 17, 4.2], [14, 30, 3.4], [22, 7, 2.6], [27, 26, 4.4], [36, 30, 2.4], [35, 4, 2.6], [9, 35, 2], [18, 19, 2.2]]) + grains('#ffc860', [[11, 11, 2], [30, 34, 2.4], [2, 29, 2.2], [22, 23, 1.6]]),
};

/** The trail of a look as a swatch. */
export const trail = ({ look = null } = {}) => `<svg class="cloth" viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true"><path fill="#1d2a66" d="M0 0h40v40H0z"/><path fill="#33418f" d="M0 40V22Q18 22 40 4V40z"/>${LINES[vapourOf(look)]()}</svg>`;
