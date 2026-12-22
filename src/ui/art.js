import { touchIcon } from './touch-art.js';

// The logotype: the crossbars of A, E, R and H are the hook lines themselves.
// Red slings in from off screen and catches the first O. Blue leaves that O,
// becomes the hyphen and the H, and catches the next one.
const ring = (x) =>
  `M${x + 27} 0h8a27 27 0 0 1 27 27v46a27 27 0 0 1-27 27h-8a27 27 0 0 1-27-27V27a27 27 0 0 1 27-27z` +
  `M${x + 28} 17a10 10 0 0 0-10 10v46a10 10 0 0 0 10 10h6a10 10 0 0 0 10-10V27a10 10 0 0 0-10-10z`;

export const logo = () => `
<svg class="logo-art" viewBox="-12 -8 616 116" role="img" aria-label="AERO-HOOK">
  <defs>
    <clipPath id="ah-slice"><path d="M-40-20H700V47.5H-40zM-40 62.5H700V120H-40z"/></clipPath>
  </defs>
  <g transform="translate(11.7) skewX(-12)">
    <g class="logo-line logo-red">
      <path d="M-2400 51.5H217v7H-2400z"/>
    </g>
    <g class="logo-line logo-blue">
      <path d="M266 51.5H386v7H266z"/>
    </g>
    <g class="logo-type" fill-rule="evenodd">
      <g clip-path="url(#ah-slice)">
        <path d="M0 100 27 0h22l27 100H57L38 28 19 100z"/>
        <path d="M86 0h49v17h-31v66h31v17H86z"/>
        <path d="M145 0h33a24 24 0 0 1 24 24v6a24 24 0 0 1-10 19.5V60l14 40h-19.5L173 60v-9h-10v49h-18zM163 17v19h13a8 8 0 0 0 8-8v-3a8 8 0 0 0-8-8z"/>
        <path d="M312 0h18v100h-18zM356 0h18v100h-18z"/>
      </g>
      <path d="${ring(212)}"/>
      <path d="${ring(384)}"/>
      <path d="${ring(455)}"/>
      <path d="M527 0h18v43L567 0h21l-24 47 26 53h-20.5L553 66l-8 15v19h-18z"/>
    </g>
    <circle class="logo-pin logo-pin-red" cx="221" cy="55" r="5.5"/>
    <circle class="logo-pin logo-pin-blue" cx="265" cy="55" r="5.5"/>
    <circle class="logo-pin logo-pin-blue logo-pin-end" cx="393" cy="55" r="5.5"/>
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

// The key for a mouse player and the button for a touch player. CSS shows the one in use.
export function keycap(label) {
  const name = label.trim();
  const button = /^(lmb|rmb|(left|right)[ -]?(click|mouse|button).*)$/i.exec(name);
  if (button) {
    const side = /^(r|right)/i.test(name) ? 'right' : 'left';
    return mouse(side) + onTouch(side);
  }
  return `<kbd data-on="mouse"${name.length > 2 ? ' class="wide"' : ''}>${name}</kbd>${/^space$/i.test(name) ? onTouch('burst') : ''}`;
}

export const slidersIcon = () => `
<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M3 8h9M18 8h3M3 16h3M12 16h9"/><circle cx="15" cy="8" r="3"/><circle cx="9" cy="16" r="3"/>
</svg>`;

const arc = (side, r) => {
  const s = side === 'left' ? -1 : 1;
  const a = (56 * Math.PI) / 180;
  const x = (s * Math.cos(a) * r).toFixed(2);
  const y = (Math.sin(a) * r).toFixed(2);
  return `M${x} ${-y}A${r} ${r} 0 0 ${side === 'left' ? 0 : 1} ${x} ${y}`;
};

export const reticle = () => `
<svg class="reticle-art" viewBox="-60 -60 120 120" aria-hidden="true">
  ${['left', 'right'].map((side) => `
  <g class="arc arc-${side}">
    <path class="arc-shade" d="${arc(side, 30)}"/>
    <path class="arc-open" d="${arc(side, 30)}"/>
    <path class="arc-shut" d="${arc(side, 30)}"/>
  </g>`).join('')}
  <circle class="dot-shade" r="4"/><circle class="dot" r="2.4"/>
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
