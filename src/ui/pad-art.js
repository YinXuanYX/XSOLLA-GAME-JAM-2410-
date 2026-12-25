// Controller button art as inline SVG, inked like touch-art.js so every glyph reads over sky and storm.
// Xbox letters show by default; PlayStation shapes show when .soar-ui has data-pad-style="ps".
export { padStyle } from '../game/pad.js';

const inked = (lines) => `<g class="p-shade">${lines}</g><g class="p-line">${lines}</g>`;
const split = (xbox, ps) => `<g class="p-xbox">${inked(xbox)}</g><g class="p-ps">${inked(ps)}</g>`;

// Vector glyphs (no <text>, so font metrics never drift and textContent stays clean).
const GLYPH = {
  // Xbox face letters
  A: '<path d="M-15 18 0-19 15 18M-9 5H9"/>',
  B: '<path d="M-12-18V18H4a10 9 0 0 0 0-18H-12M-12 0H2a9 9 0 0 0 0-18H-12"/>',
  X: '<path d="M-14-17 14 17M14-17-14 17"/>',
  Y: '<path d="M-15-17 0 0 15-17M0 0V18"/>',
  // PlayStation face shapes
  cross: '<path d="M-15-15 15 15M15-15-15 15"/>',
  circle: '<circle r="17"/>',
  square: '<rect x="-15" y="-15" width="30" height="30" rx="2"/>',
  triangle: '<path d="M0-18 18 14H-18z"/>',
  // Triggers & bumpers
  LT: '<path d="M-24-13V13H-6M2-13H24M13-13V13"/>',
  RT: '<path d="M-23 13V-13H-11a8 7.5 0 0 1 0 15H-23M-12 2-3 13M4-13H25M14.5-13V13"/>',
  L2: '<path d="M-23-13V13H-6M3-6a9 8 0 0 1 18 0c0 6-18 12-18 19H22"/>',
  R2: '<path d="M-24 13V-13H-12a8 7.5 0 0 1 0 15H-24M-13 2-4 13M4-6a9 8 0 0 1 18 0c0 6-18 12-18 19H23"/>',
  LB: '<path d="M-24-12V12H-8M3-12V12H16a7 6 0 0 0 0-12H3M3 0H14a6 6 0 0 0 0-12H3"/>',
  RB: '<path d="M-25 12V-12H-13a7 6.5 0 0 1 0 13H-25M-14 1-6 12M4-12V12H17a7 6 0 0 0 0-12H4M4 0H15a6 6 0 0 0 0-12H4"/>',
  L1: '<path d="M-20-12V12H-4M8-6 16-12V12M9 12H23"/>',
  R1: '<path d="M-23 12V-12H-11a7 6.5 0 0 1 0 13H-23M-12 1-4 12M7-6 15-12V12M8 12H22"/>',
  // Sticks
  L: '<path d="M-9-14V14H11"/>',
  R: '<path d="M-11 14V-14H2a9 8 0 0 1 0 16H-11M0 2 11 14"/>',
};

const round = (xbox, ps) => `<circle class="p-body" r="42"/>${split(xbox, ps)}`;
const trigger = (side, xbox, ps) => {
  const path = side === 'lt'
    ? 'M-38-20C-38-34-22-40 4-40H32A12 12 0 0 1 44-28V22A18 18 0 0 1 26 40H-22A16 16 0 0 1-38 24z'
    : 'M38-20C38-34 22-40-4-40H-32A12 12 0 0 0-44-28V22A18 18 0 0 0-26 40H22A16 16 0 0 0 38 24z';
  return `<path class="p-body p-trig" d="${path}"/>${split(xbox, ps)}`;
};
const bumper = (side, xbox, ps) => {
  const path = side === 'lb'
    ? 'M-48 16V2C-48-18-32-30-8-30H36A12 12 0 0 1 48-18V16A12 12 0 0 1 36 28H-36A12 12 0 0 1-48 16z'
    : 'M48 16V2C48-18 32-30 8-30H-36A12 12 0 0 0-48-18V16A12 12 0 0 0-36 28H36A12 12 0 0 0 48 16z';
  return `<path class="p-body" d="${path}"/>${split(xbox, ps)}`;
};
const stick = (letter) => `
  <circle class="p-body" r="42"/>
  <circle class="p-ring" r="29"/>
  ${inked(letter)}`;
const dpad = (arm = '') => {
  const cross = 'M-14-40H14V-14H40V14H14V40H-14V14H-40V-14H-14z';
  const lit = arm === 'left' ? '<path class="p-lit" d="M-36-10H-12V10H-36z"/>'
    : arm === 'right' ? '<path class="p-lit" d="M12-10H36V10H12z"/>'
      : arm === 'up' ? '<path class="p-lit" d="M-10-36H10V-12H-10z"/>'
        : arm === 'down' ? '<path class="p-lit" d="M-10 12H10V36H-10z"/>' : '';
  return `<path class="p-body" d="${cross}"/>${lit}`;
};

const SHAPES = {
  a: { box: '-50 -50 100 100', inner: round(GLYPH.A, GLYPH.cross) },
  b: { box: '-50 -50 100 100', inner: round(GLYPH.B, GLYPH.circle) },
  x: { box: '-50 -50 100 100', inner: round(GLYPH.X, GLYPH.square) },
  y: { box: '-50 -50 100 100', inner: round(GLYPH.Y, GLYPH.triangle) },
  lt: { box: '-48 -46 96 92', wide: true, inner: trigger('lt', GLYPH.LT, GLYPH.L2) },
  rt: { box: '-48 -46 96 92', wide: true, inner: trigger('rt', GLYPH.RT, GLYPH.R2) },
  lb: { box: '-54 -38 108 76', wide: true, inner: bumper('lb', GLYPH.LB, GLYPH.L1) },
  rb: { box: '-54 -38 108 76', wide: true, inner: bumper('rb', GLYPH.RB, GLYPH.R1) },
  view: {
    box: '-50 -38 100 76', wide: true,
    inner: `<rect class="p-body" x="-42" y="-28" width="84" height="56" rx="28"/>`
      + split(
        '<path d="M-18-10H2V6H-18zM-4 6V12H18V-4H2"/>',
        '<path d="M0 11V-13M-13-5-19-11M13-5 19-11"/>',
      ),
  },
  menu: {
    box: '-50 -38 100 76', wide: true,
    inner: `<rect class="p-body" x="-42" y="-28" width="84" height="56" rx="28"/>${inked('<path d="M-18-11H18M-18 0H18M-18 11H18"/>')}`,
  },
  ls: { box: '-50 -50 100 100', inner: stick(GLYPH.L) },
  rs: { box: '-50 -50 100 100', inner: stick(GLYPH.R) },
  dpad: { box: '-50 -50 100 100', inner: dpad() },
  'dpad-left': { box: '-50 -50 100 100', inner: dpad('left') },
  'dpad-right': { box: '-50 -50 100 100', inner: dpad('right') },
};

const ARIA = {
  a: 'A button', b: 'B button', x: 'X button', y: 'Y button',
  lt: 'Left trigger', rt: 'Right trigger', lb: 'Left bumper', rb: 'Right bumper',
  view: 'View button', menu: 'Menu button', ls: 'Left stick', rs: 'Right stick',
  dpad: 'D-pad', 'dpad-left': 'D-pad left', 'dpad-right': 'D-pad right',
};

export function padIcon(id) {
  const shape = SHAPES[id];
  if (!shape) return '';
  return `<svg class="p-icon p-${id}${shape.wide ? ' p-wide' : ''}" viewBox="${shape.box}" role="img" aria-label="${ARIA[id] ?? id}">${shape.inner}</svg>`;
}

export const onPad = (id) => (SHAPES[id] ? `<span class="pad-key" data-on="pad">${padIcon(id)}</span>` : '');
