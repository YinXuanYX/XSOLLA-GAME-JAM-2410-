import { HINT_ACTIONS, defaultBinds, keyLabel, primaryCode } from '../game/binds.js';
import { onPad } from './pad-art.js';
import { touchIcon } from './touch-art.js';

// The logotype: the bars of S and A are the hook lines themselves.
// Red slings in from off screen, becomes the spine of the S and catches the O.
// Blue leaves the O, becomes the bar of the A and catches the R.
export const logo = () => `
<svg class="logo-art" viewBox="-12 -8 316 116" role="img" aria-label="Soar">
  <defs>
    <clipPath id="soar-slice"><path d="M-40-20H400V47.5H-40zM-40 62.5H400V120H-40z"/></clipPath>
  </defs>
  <g transform="translate(11.7) skewX(-12)">
    <g class="logo-line logo-red">
      <path d="M-2400 51.5H81v7H-2400z"/>
    </g>
    <g class="logo-line logo-blue">
      <path d="M130 51.5H237v7H130z"/>
    </g>
    <g class="logo-type" fill-rule="evenodd">
      <g clip-path="url(#soar-slice)">
        <path d="M62 31V27A27 27 0 0 0 35 0H27A27 27 0 0 0 0 27V37.5A25 25 0 0 0 25 62.5H34A10 10 0 0 1 44 72.5V73A10 10 0 0 1 34 83H28A10 10 0 0 1 18 73V69H0V73A27 27 0 0 0 27 100H35A27 27 0 0 0 62 73V72.5A25 25 0 0 0 37 47.5H28A10 10 0 0 1 18 37.5V27A10 10 0 0 1 28 17H34A10 10 0 0 1 44 27V31z"/>
        <path d="M146 100 173 0h22l27 100h-19L184 28 165 100z"/>
      </g>
      <path d="M103 0h8a27 27 0 0 1 27 27v46a27 27 0 0 1-27 27h-8a27 27 0 0 1-27-27V27a27 27 0 0 1 27-27zM104 17a10 10 0 0 0-10 10v46a10 10 0 0 0 10 10h6a10 10 0 0 0 10-10V27a10 10 0 0 0-10-10z"/>
      <path d="M232 0h33a24 24 0 0 1 24 24v12a24 24 0 0 1-12 20.8L293 100h-19.5L259 60h-9v40h-18zM250 17v26h13a8 8 0 0 0 8-8V25a8 8 0 0 0-8-8z"/>
    </g>
    <circle class="logo-pin logo-pin-red" cx="85" cy="55" r="5.5"/>
    <circle class="logo-pin logo-pin-blue" cx="129" cy="55" r="5.5"/>
    <circle class="logo-pin logo-pin-blue logo-pin-end" cx="241" cy="55" r="5.5"/>
  </g>
</svg>`;

const TONES = {
  bronze: { light: '#f0b48b', mid: '#cf8252', dark: '#96552f', deep: '#5d3018' },
  silver: { light: '#ffffff', mid: '#cfd9e6', dark: '#8fa0b6', deep: '#465569' },
  gold: { light: '#ffe7b0', mid: '#ffc66b', dark: '#cf8a2e', deep: '#73450d' },
  author: { light: '#ffffff', mid: '#fff0cf', dark: '#f0b04a', deep: '#4b3413' },
};

// Upper and lower half of each feather, longest first.
const FEATHERS = [
  ['M115 35C141 34 173 26 197 10C171 32 144 41 118 43z', 'M118 43C144 41 171 32 197 10C188 33 161 48 121 51z'],
  ['M122 54C143 52 165 47 183 36C162 53 143 58 123 60.5z', 'M123 60.5C143 58 162 53 183 36C175 56 153 66 122 68z'],
  ['M121 71C137 69.5 151 66 166 56C150 71 137 75 118 77.5z', 'M118 77.5C137 75 150 71 166 56C160 75 142 83 112 85z'],
];
const FEATHER_COUNT = { bronze: 1, silver: 2, gold: 3, author: 3 };

function star(cx, cy, r, tone) {
  const at = (i, radius) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    return `${(cx + Math.cos(a) * radius).toFixed(1)} ${(cy + Math.sin(a) * radius).toFixed(1)}`;
  };
  let light = '';
  let dark = '';
  for (let i = 0; i < 10; i += 2) {
    light += `M${cx} ${cy}L${at(i - 1, r * 0.42)}L${at(i, r)}z`;
    dark += `M${cx} ${cy}L${at(i, r)}L${at(i + 1, r * 0.42)}z`;
  }
  return `<g class="medal-star"><path fill="${tone.light}" d="${light}"/><path fill="${tone.dark}" d="${dark}"/></g>`;
}

// Pilot's wings: one feather a side for bronze, two for silver, three for gold,
// and a star over the author's. The silhouette reads without the colour.
export function medal(tier) {
  const tone = TONES[tier];
  if (!tone) {
    return `<svg class="medal medal-none" viewBox="0 0 200 100" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round">
        <circle cx="100" cy="58" r="25"/>
        <path d="M117.7 40.3C142 37 173 28 196 11C187 34 161 49 124.5 52.8M82.3 40.3C58 37 27 28 4 11C13 34 39 49 75.5 52.8"/>
      </g></svg>`;
  }
  const feathers = FEATHERS.slice(0, FEATHER_COUNT[tier])
    .map(([up, down], i) =>
      `<g class="medal-feather" style="--i:${i}"><path fill="${tone.light}" d="${up}"/><path fill="${tone.dark}" d="${down}"/></g>`)
    .join('');
  const hooks = tier === 'author' ? ['#ff3b4e', '#2f9bff'] : [tone.deep, tone.deep];
  let notches = '';
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18;
    const c = Math.cos(a);
    const s = Math.sin(a);
    notches += `M${(100 + c * 24.5).toFixed(2)} ${(58 + s * 24.5).toFixed(2)}L${(100 + c * 27).toFixed(2)} ${(58 + s * 27).toFixed(2)}`;
  }
  return `<svg class="medal medal-${tier}" viewBox="0 0 200 100" aria-hidden="true">
    <g class="medal-wing">${feathers}</g>
    <g transform="matrix(-1 0 0 1 200 0)"><g class="medal-wing">${feathers}</g></g>
    <g class="medal-disc">
      <circle cx="100" cy="58" r="30" fill="${tone.dark}"/>
      <path fill="${tone.light}" d="M78.8 79.2A30 30 0 0 1 121.2 36.8z"/>
      <circle cx="100" cy="58" r="27.5" fill="${tone.mid}"/>
      <path class="medal-notches" stroke="${tone.dark}" stroke-width="1" d="${notches}"/>
      <circle cx="100" cy="58" r="22" fill="${tone.light}"/>
      <path fill="${tone.mid}" d="M115.6 42.4A22 22 0 0 1 84.4 73.6z"/>
      <g fill="none" stroke-width="4.5">
        <path stroke="${hooks[0]}" d="M94 45.5A14 14 0 0 0 94 70.5"/>
        <path stroke="${hooks[1]}" d="M106 45.5A14 14 0 0 1 106 70.5"/>
      </g>
      <circle cx="100" cy="58" r="3.6" fill="${tone.deep}"/>
    </g>
    ${tier === 'author' ? star(100, 13, 13, tone) : ''}
  </svg>`;
}

const mouse = (side) => `
<svg class="mouse" data-on="mouse" viewBox="0 0 26 36" role="img" aria-label="${side} mouse button">
  <path class="mouse-body" d="M3 13a10 10 0 0 1 20 0v10a10 10 0 0 1-20 0z"/>
  <path class="mouse-${side}" d="${side === 'left' ? 'M13 3A10 10 0 0 0 3 13v2.5h10z' : 'M13 3A10 10 0 0 1 23 13v2.5H13z'}"/>
  <path class="mouse-line" d="M3 13a10 10 0 0 1 20 0v10a10 10 0 0 1-20 0zM3 15.5h20M13 3v12.5"/>
</svg>`;

const onTouch = (id) => `<span class="touch-key" data-on="touch">${touchIcon(id)}</span>`;

let currentBinds = defaultBinds();
let currentLayout = null;

export function setKeyDisplay(binds, layoutMap = currentLayout) {
  if (binds) currentBinds = binds;
  if (layoutMap !== undefined) currentLayout = layoutMap;
}

const PAD_LABEL = {
  lmb: 'lt', rmb: 'rt', space: 'a', f: 'y', c: 'x',
  enter: 'a', esc: 'b', r: 'x', l: 'y', q: 'lb', e: 'rb', n: 'lt', y: 'rt',
  '\u2190': 'dpad-left', '\u2192': 'dpad-right',
};
const TOUCH_ACTION = { left: 'left', right: 'right', burst: 'burst', gate: 'gate' };
const PAD_ACTION = { left: 'lt', right: 'rt', burst: 'a', gate: 'y', item: 'x', restart: 'view', pause: 'menu' };

export function codeCap(code) {
  if (!code) return '<kbd data-on="mouse">\u2014</kbd>';
  if (code === 'Mouse0') return mouse('left');
  if (code === 'Mouse2') return mouse('right');
  const text = keyLabel(code, currentLayout);
  return `<kbd data-on="mouse"${text.length > 2 ? ' class="wide"' : ''}>${text}</kbd>`;
}

export function slotMarkup(code) {
  if (!code) return '\u2014';
  if (code === 'Mouse0') return mouse('left');
  if (code === 'Mouse2') return mouse('right');
  return keyLabel(code, currentLayout);
}

export function bindKeycap(actionId) {
  const code = primaryCode(currentBinds, actionId);
  const touch = TOUCH_ACTION[actionId] ? onTouch(TOUCH_ACTION[actionId]) : '';
  const pad = PAD_ACTION[actionId] ? onPad(PAD_ACTION[actionId]) : '';
  return codeCap(code) + touch + pad;
}

// The key for a mouse player, the button for a touch or controller player. CSS shows the one in use.
// When `fromHint` is true, LMB/RMB/Space/F translate through the player's rebound keys.
export function keycap(label, fromHint = false) {
  const name = label.trim(), low = name.toLowerCase();
  if (fromHint && HINT_ACTIONS[low]) return bindKeycap(HINT_ACTIONS[low]);
  const button = /^(lmb|rmb|(left|right)[ -]?(click|mouse|button).*)$/i.exec(name);
  if (button) {
    const side = /^(r|right)/i.test(name) ? 'right' : 'left';
    return mouse(side) + onTouch(side) + onPad(side === 'left' ? 'lt' : 'rt');
  }
  const touch = /^space$/i.test(name) ? onTouch('burst') : /^f$/i.test(name) ? onTouch('gate') : '';
  const pad = PAD_LABEL[low] ? onPad(PAD_LABEL[low]) : '';
  return `<kbd data-on="mouse"${name.length > 2 ? ' class="wide"' : ''}>${name}</kbd>${touch}${pad}`;
}

export const slidersIcon = () => `
<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M3 8h9M18 8h3M3 16h3M12 16h9"/><circle cx="15" cy="8" r="3"/><circle cx="9" cy="16" r="3"/>
</svg>`;

// Two pilots, one behind the other.
export const crewIcon = () => `
<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M2.2 20.5L4.4 14.6H12.8L15 20.5M15.6 3.9L18.6 5.4V8.6L15.6 10.6M17.6 14.6H19.6L21.8 20.5"/><path d="M8.6 3.4L12.4 5.5V9L8.6 11.4 4.8 9V5.5z"/>
</svg>`;

// Google's button as their rules want it: white, their mark in its own colours, their words.
export const googleButton = () => `
<button class="google" data-act="sign-in"><svg viewBox="0 0 18 18" aria-hidden="true">
  <path fill="#4285F4" d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/>
  <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
  <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042z"/>
  <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
</svg><span>Sign in with Google</span></button>`;

const arc = (side, r) => {
  const s = side === 'left' ? -1 : 1;
  const a = (56 * Math.PI) / 180;
  const x = (s * Math.cos(a) * r).toFixed(2);
  const y = (Math.sin(a) * r).toFixed(2);
  return `M${x} ${-y}A${r} ${r} 0 0 ${side === 'left' ? 0 : 1} ${x} ${y}`;
};

// The styles of the crosshair, each with one part for either hook. A dark rim shows on bright skies, a light core on dark ones.
export const CROSSHAIRS = {
  arcs: { left: arc('left', 30), right: arc('right', 30) },
  cross: { left: 'M-36 0H-15', right: 'M36 0H15', still: 'M0-27V-15M0 27V15' },
  dot: { left: 'M-18-5V5', right: 'M18-5V5' },
};
const strokes = (d) => ['rim', 'tone', 'core'].map((part) => `<path class="arc-${part}" d="${d}"/>`).join('');
export const reticle = () => `
<svg class="reticle-art" viewBox="-60 -60 120 120" aria-hidden="true">
  ${Object.entries(CROSSHAIRS).map(([style, { left, right, still }]) => `<g class="style-${style}">
    ${still ? `<g class="arc-still">${strokes(still)}</g>` : ''}<g class="arc arc-left">${strokes(left)}</g><g class="arc arc-right">${strokes(right)}</g></g>`).join('')}
  <circle class="dot-shade" r="5.6"/><circle class="dot" r="3.1"/>
</svg>`;

export const lockMarker = () => `
<svg class="lock-art" viewBox="-60 -60 120 120" aria-hidden="true">
  <rect class="lock-pulse" x="-27" y="-27" width="54" height="54"/>
  <g class="lock-frame">
    <path class="lock-shade" d="M-32-13V-32H-13M13-32H32V-13M32 13V32H13M-13 32H-32V13"/>
    <path class="lock-line" d="M-32-13V-32H-13M13-32H32V-13M32 13V32H13M-13 32H-32V13"/>
  </g>
</svg>`;

// Tapered sweep. The last fifth breaks into blades: that is overdrive.
export const speedSweep = (cls) => {
  let blades = '';
  for (let x = 354; x < 436; x += 12) {
    const top = 50 - ((x / 440) ** 2.2) * 38;
    blades += `M${x} ${(top + 15).toFixed(1)}l4.5-${(15 + (x - 340) * 0.05).toFixed(1)}h6l-4.5 ${(15 + (x - 340) * 0.05).toFixed(1)}z`;
  }
  return `<svg class="${cls}" viewBox="0 0 440 60" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 52C140 50 250 43 346 27.5L342 41C250 50 140 53.5 0 53.5z"/><path d="${blades}"/></svg>`;
};

export const flowSweep = (cls) => `<svg class="${cls}" viewBox="0 0 440 60" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 52C140 50 290 41 436 12L431 29C290 49 140 53.5 0 53.5z"/></svg>`;

// Cloud bank for the respawn wipe: three depths of puffs on each side of a solid middle.
export function cloudBank() {
  const layers = [
    { x: 320, spread: 150, r: [70, 80], tone: 0.55 },
    { x: 390, spread: 90, r: [70, 60], tone: 0.75 },
    { x: 455, spread: 60, r: [60, 50], tone: 1 },
  ];
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const puffs = layers.map(({ x, spread, r, tone }) => {
    let row = '';
    for (let i = 0; i < 20; i++) {
      for (const flip of [false, true]) {
        const cx = x + (rand() - 0.5) * spread;
        row += `<circle cx="${(flip ? 2000 - cx : cx).toFixed(0)}" cy="${((i + rand() * 0.6) * 53).toFixed(0)}" r="${(r[0] + rand() * r[1]).toFixed(0)}"/>`;
      }
    }
    return `<g opacity="${tone}">${row}</g>`;
  }).join('');
  return `<svg viewBox="0 0 2000 1000" preserveAspectRatio="none" fill="currentColor" aria-hidden="true">${puffs}<path d="M430-60H1570V1060H430z"/></svg>`;
}
