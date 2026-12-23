import { COLORS, EMOTES, ITEMS } from '../../net/protocol.js';
import { escapeHtml } from '../format.js';

export const KINDS = Object.keys(ITEMS);

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
export const colourOf = (id) => css((COLORS[id] ?? COLORS[7]).hex);

// A racer everywhere: their colour, slanted like the course ticks, with their initial so colour is never the only sign.
export const initial = (name) => ([...String(name ?? '')][0] ?? '?').toUpperCase();
export const chip = ({ color, name }) => `<i class="chip" style="--c:${colourOf(color)}"><span>${escapeHtml(initial(name))}</span></i>`;

// Two tones per icon, light over shade, like the medals.
const ICONS = {
  gale: '<path class="i-line" d="M5 18H28a6 6 0 1 0-5.6-8.2"/><path class="i-line" d="M9 26H36.5a5.6 5.6 0 1 1-5.2 7.6"/><path class="i-line i-dim" d="M13 34H23.5a4.6 4.6 0 1 1-4.2 6.4"/>',
  bolt: '<path class="i-dim-fill" d="M31 4 24.5 20H37L16 45l5.5-18z"/><path class="i-fill" d="M31 4 11 27h10.5L16 45l9.5-18L24.5 20z"/>',
  pulse: '<path class="i-fill" d="M24 17l7 7-7 7-7-7z"/><path class="i-line" d="M15 12.5a14.6 14.6 0 0 0 0 23M33 12.5a14.6 14.6 0 0 1 0 23"/><path class="i-line i-dim" d="M9 6.5a23 23 0 0 0 0 35M39 6.5a23 23 0 0 1 0 35"/>',
  ward: '<path class="i-dim-fill" d="M24 4l16 6v13c0 10-6.5 17-16 21z"/><path class="i-fill" d="M24 4 8 10v13c0 10 6.5 17 16 21z"/><path class="i-cut" d="M16 23l6.5 6.5L33 18"/>',
  jam: '<path class="i-line" d="M8 40 20 28M28 20 40 8"/><path class="i-line i-dim" d="M15 17l8 3M17 11l5 6M33 31l-8-3M31 37l-5-6"/>',
  draft: '<path class="i-line" d="M10 8l14 16L10 40"/><path class="i-line i-dim" d="M24 8l14 16-14 16"/>',
};
const icon = (cls, box, inner) => `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${inner}</svg>`;
export const itemIcon = (kind) => icon(`i-icon i-${kind}`, '0 0 48 48', ICONS[kind]);

// The window items spin past. `data-item` is '', 'rolling' or a kind, and only a transform follows it.
export const itemSlot = () => `<div class="slot" data-item=""><div class="slot-window"><div class="slot-strip">${[...KINDS, KINDS[0]].map(itemIcon).join('')}</div></div></div>`;

export const tick = () => icon('mark mark-tick', '0 0 24 24', '<path d="M3 13l6 6L21 5"/>');
export const crown = () => icon('mark mark-crown', '0 0 48 32', '<path d="M3 5l10 10L24 1l11 14L45 5l-4 24H7z"/>');
export const speech = () => icon('mark mark-speech', '0 0 24 24', '<path d="M4 3h17l-2.6 13H11l-6 5 1-5H1.6z"/>');
export const arrow = (way) => icon(`mark mark-${way}`, '0 0 24 24', `<path d="${way === 'back' ? 'M16 3 6 12l10 9' : 'M8 3l10 9-10 9'}"/>`);

const EMOTE_NAMES = ['Wave', 'Fire', 'Laugh', 'Wow', 'Devil', 'Trophy'];
export const emoteRow = () => EMOTES.map((glyph, i) =>
  `<button data-act="race-emote" data-emote="${i}" aria-label="${EMOTE_NAMES[i]}"><span>${glyph}</span><small data-on="mouse">${i + 1}</small></button>`).join('');

// ---- map pictures ----

// Drawn places for a map whose picture is missing or still loading. The sky is a CSS gradient on `.pic`.
let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const n = (v) => v.toFixed(0);

function towers(count, base, low, high, tone, lit) {
  let blocks = '', lights = '';
  for (let i = 0; i < count; i++) {
    const w = 640 / count * (0.7 + rand() * 0.8), x = 640 * i / count - 10, h = low + rand() * (high - low);
    blocks += `M${n(x)} 360V${n(base - h)}h${n(w * 0.6)}l${n(w * 0.4)} ${n(8 + rand() * 14)}V360z`;
    if (lit) for (let k = 0; k < 7; k++) lights += `M${n(x + 5 + rand() * (w - 14))} ${n(base - h + 26 + rand() * h * 0.7)}h${n(4 + rand() * 9)}v2.5h-9z`;
  }
  return `<path fill="${tone}" d="${blocks}"/>${lit ? `<path fill="${lit}" d="${lights}"/>` : ''}`;
}
function teeth(count, base, low, high, tone) {
  let d = '';
  for (let i = 0; i < count; i++) {
    const w = 640 / count * (0.55 + rand() * 0.6), x = 640 * (i + 0.2 + rand() * 0.5) / count, h = low + rand() * (high - low);
    d += `M${n(x - w / 2)} 360C${n(x - w * 0.42)} ${n(base - h * 0.5)} ${n(x - w * 0.4)} ${n(base - h)} ${n(x)} ${n(base - h)}S${n(x + w * 0.36)} ${n(base - h * 0.6)} ${n(x + w * 0.55)} 360z`;
  }
  return `<path fill="${tone}" d="${d}"/>`;
}
function islands(list, top, rock) {
  return list.map(([x, y, r]) => `<path fill="${rock}" d="M${x - r} ${y}L${n(x - r * 0.3)} ${n(y + r * 0.9)} ${n(x + r * 0.1)} ${n(y + r * 1.5)} ${n(x + r * 0.5)} ${n(y + r * 0.7)} ${x + r} ${y}z"/>
    <path fill="${top}" d="M${x - r} ${y}Q${x} ${n(y - r * 0.5)} ${x + r} ${y}Q${x} ${n(y + r * 0.24)} ${x - r} ${y}z"/>`).join('');
}
function shards(count, base, high, light, dark) {
  let a = '', b = '';
  for (let i = 0; i < count; i++) {
    const x = 640 * (i + rand()) / count, h = high * (0.4 + rand() * 0.6), w = 14 + rand() * 26, lean = (rand() - 0.5) * 60;
    a += `M${n(x - w)} ${base}L${n(x + lean)} ${n(base - h)} ${n(x)} ${base}z`;
    b += `M${n(x)} ${base}L${n(x + lean)} ${n(base - h)} ${n(x + w)} ${base}z`;
  }
  return `<path fill="${light}" d="${a}"/><path fill="${dark}" d="${b}"/>`;
}
function stars(count, tone) {
  let d = '';
  for (let i = 0; i < count; i++) { const r = 0.7 + 1.7 * rand() ** 4, x = rand() * 640, y = rand() * 360; d += `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(r * 2).toFixed(1)} 0 ${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-r * 2).toFixed(1)} 0z`; }
  return `<path fill="${tone}" d="${d}"/>`;
}
const disc = (x, y, r, tone, halo) => `<circle cx="${x}" cy="${y}" r="${r * 1.7}" fill="${tone}" opacity="${halo}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${tone}"/>`;

function atlantis() {
  const spires = [[70, 105], [155, 166], [230, 125], [320, 56], [410, 125], [485, 166], [570, 105]];
  return `<path fill="#c4fff7" opacity=".24" d="M210 0h42L112 290H10zM275 0h12l-80 236h-37zM370 0h54l114 300H410zM438 0h18l156 266h-52z"/>`
    + teeth(10, 320, 50, 170, '#0c6281')
    + spires.map(([x, y]) => `<g transform="translate(${x} ${y})">
      <path fill="#073456" d="M-40 330l19-246-11-19 19-7L0 0l13 58 19 7-11 19 19 246z"/>
      <path fill="#ecb76b" d="M-32 65 0 47l32 18-32-7zM-22 81h44l-3 5h-38z"/>
      <path fill="#72fcf0" d="M0 95q14 4 0 65-14-61 0-65"/>${disc(0, 25, 5, '#fff3be', .3)}</g>`).join('')
    + `<path fill="#061d3e" d="M0 270Q205 252 320 140q115 112 320 130v90H382V254q0-42-62-73-62 31-62 73v106H0z"/>
      <path fill="none" stroke="#ffd78d" stroke-width="5" d="M0 270Q205 252 320 140q115 112 320 130M246 360V254q0-51 74-86 74 35 74 86v106"/>`
    + shards(14, 368, 90, '#40cbc9', '#177598') + stars(40, '#bbfff0');
}

// A dial on a tower, a planet on its arm, and a town upside down along the top.
function clockwork() {
  const roofs = Array.from({ length: 15 }, (_, i) => { const x = i * 46 - 20, h = 26 + ((i * 37) % 23); return `M${x} 0v${h}l21 ${18 + (i % 3) * 6} 21-${18 + (i % 3) * 6}V0z`; }).join('');
  const hours = Array.from({ length: 12 }, (_, i) => `<path d="M0-58v-11" transform="rotate(${i * 30})"/>`).join('');
  return `<path fill="#6d3b38" d="${roofs}"/><path fill="#3c2b45" d="M0 0H640V24H0z"/><path fill="#8b7a72" d="M250 360V120l20-16V60h100v44l20 16v240h-30v-60q-40-70-80 0v60z"/><path fill="#5f5260" d="M250 360V120l20-16V60h12v300z"/>
    <g transform="translate(320 178)"><circle r="78" fill="#e8c27a"/><circle r="72" fill="#f4ecdc"/><circle r="48" fill="#1d2f5c"/><g stroke="#26222c" stroke-width="5">${hours}</g><path fill="#10204a" stroke="#e8c27a" stroke-width="1.5" d="M-4 0 0-60 4 0 30 34-2 6z"/><circle r="7" fill="#e8c27a"/></g>
    ${disc(118, 214, 34, '#c9794a', 0.16)}<path fill="none" stroke="#d9a24e" stroke-width="5" d="M118 172a42 42 0 1 1-1 0M118 256v34H250"/>${disc(520, 236, 26, '#ffcf6a', 0.4)}<path fill="#f1dcd6" d="M0 322Q80 292 170 318T360 312T520 318T640 306V360H0z"/>`;
}

const PLACES = {
  atlantis,
  clock: clockwork,
  dawn: () => disc(440, 170, 34, '#fff3cf', 0.35) + islands([[130, 150, 62], [330, 120, 30], [560, 210, 74]], '#79a86a', '#7a5a63') + islands([[240, 262, 96], [470, 330, 120]], '#5b8f5a', '#53405a'),
  storm: () => `<path fill="#4a3a74" d="M0 250Q160 190 320 230T640 200V360H0z"/><path fill="#241b45" d="M292 360l16-250 14-34 14 34 18 250z"/><path fill="#171030" d="M270 220h100l-12 16h-76zM278 150h84l-10 13h-64z"/><path fill="none" stroke="#efe4ff" stroke-width="4" d="M470 0l-26 74 30 6-44 92"/><path fill="#171030" d="M0 320Q180 270 330 316T640 290V360H0z"/>`,
  night: () => disc(470, 96, 40, '#e8f4ff', 0.18) + shards(9, 330, 200, '#4d86b8', '#24507f') + shards(7, 372, 170, '#9fd0ec', '#3b76a6'),
  neon: () => disc(330, 210, 70, '#ff5fae', 0.2) + towers(15, 330, 60, 170, '#33296a') + towers(10, 350, 90, 230, '#1b1645', '#ff7ac0') + towers(6, 372, 60, 170, '#0d0b28', '#5fe3ff'),
  ember: () => `<path fill="#7b2f2c" d="M0 260 150 190 250 96q70 26 140 0l110 104 140 50V360H0z"/><path fill="#ffb347" d="M250 96q70 26 140 0l-24 22-14 60-18-44-16 96-22-104-20 22z"/><path fill="#3a1722" d="M0 300l120-46 90 40 120-30 130 36 180-50V360H0z"/><path fill="#ff6a2b" d="M0 344l170-12 130 10 150-14 190 10v22H0z"/>`,
  gorge: () => disc(330, 118, 40, '#fff0c4', 0.3) + `<path fill="#d98a55" d="M0 214h70l10-74h62l12 74h330l14-96h40l8 40h36l10 56h50V360H0z"/><path fill="#1f8a7c" d="M262 214h120l70 146H170z"/><path fill="#fff0c4" opacity=".5" d="M312 226h40l16 134h-76z"/><path fill="#b4472a" d="M0 130l120 12 46 40 40 6 26 60-22 34-50 78H0zM640 96l-136 22-30 50-50 14-20 60 30 30 60 88h146z"/><path fill="#7d2a1c" d="M0 236l90 10 50 44 20 70H0zM640 220l-100 22-46 50-10 68h156z"/>`,
  tide: () => teeth(9, 260, 40, 110, '#7cc4c0') + teeth(6, 300, 80, 190, '#3f8f86') + `<path fill="#25b3b0" d="M0 292H640V360H0z"/><path fill="#8ff0dc" opacity=".6" d="M40 312h180l-30 5H20zM330 330h210l-30 5H310z"/>` + teeth(3, 350, 90, 230, '#1c5b58'),
  cosmos: () => stars(90, '#e9efff') + `<g transform="rotate(-14 176 128)"><ellipse cx="176" cy="128" rx="190" ry="34" fill="none" stroke="#e6cfae" stroke-width="16" opacity=".75"/><circle cx="176" cy="128" r="92" fill="#d79f73"/><path fill="#9c5a41" d="M88 104q88 22 176 0l5 14q-93 24-186 0zM84 146q92 22 184 0l-8 18q-84 18-168 0z"/><path fill="none" stroke="#f3e2c8" stroke-width="16" d="M-14 128A190 34 0 0 0 366 128"/></g>`
    + `<path fill="#10132f" d="M276 214l70-26 40-44 12 40 118 0 12-40 38 44 60 26-22 74-60 30H366l-62-30z"/><path fill="#1d2450" d="M236 210h64v44h-64zM610 210h64v44h-64z"/><path fill="#ffb94f" d="M396 214h112l26 22v44l-26 20H396l-26-20v-44z"/><path fill="#5b2a18" d="M406 226h92l22 18v30l-22 16h-92l-22-16v-30z"/><path fill="#ffdf9c" d="M446 290l6-34 6 34zM430 290l10-26 4 26zM460 290l4-26 10 26z"/><path stroke="#52e0ff" stroke-width="3" d="M386 146l12 38M528 146l-12 38M276 216l70-26M638 216l-70-26" fill="none"/>`
    + '<path fill="#2b2536" d="M38 300l40-34 58 8 26 34-34 36-66-6zM566 78l22-20 34 8 10 24-26 18-34-8z"/><path fill="#463d4c" d="M38 300l40-34 58 8-44 30zM566 78l22-20 34 8-24 18z"/>',
  random: () => `<path fill="#1b6d80" d="M-40 0h190L74 360H-116z"/><path fill="#3b206e" d="M150 0h165L239 360H74z"/><path fill="#8e3534" d="M315 0h165L404 360H239z"/><path fill="#173868" d="M480 0h220L624 360H404z"/>`
    + `<path fill="#5fe3ff" opacity=".2" d="M126 0h24L74 360H50zM530 0h18L472 360h-18z"/><path fill="#ff7ac0" opacity=".24" d="M292 0h23L239 360h-23z"/><path fill="#ffc36b" opacity=".24" d="M458 0h22L404 360h-22z"/>`
    + `<path fill="#fff" opacity=".16" d="M148 0h4L76 360h-4zM313 0h4L241 360h-4zM478 0h4L406 360h-4z"/>`
    + `<g transform="translate(365 180) skewX(-12)">`
    + `<path fill="none" stroke="#0e1030" stroke-width="17" stroke-linecap="square" opacity=".45" d="M-15-16c0-11 7-17 17-17 10 0 17 6 17 15 0 8-5 12-11 16-5 3-8 6-8 12v3"/>`
    + `<rect x="-8" y="21" width="16" height="16" fill="#0e1030" opacity=".45"/>`
    + `<path fill="none" stroke="#fff" stroke-width="11" stroke-linecap="square" opacity=".92" d="M-15-16c0-11 7-17 17-17 10 0 17 6 17 15 0 8-5 12-11 16-5 3-8 6-8 12v3"/>`
    + `<rect x="-6" y="23" width="12" height="12" fill="#ffc66b"/>`
    + `</g>`,
};
const drawn = new Map();
function place(biome) {
  if (!drawn.has(biome)) {
    seed = 41;
    drawn.set(biome, `<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${(PLACES[biome] ?? PLACES.dawn)()}</svg>`);
  }
  return drawn.get(biome);
}

const FILES = import.meta.env?.BASE_URL ?? './';
export const mapPicture = (course) => `<span class="pic" data-biome="${escapeHtml(course?.biome ?? 'dawn')}">${place(course?.biome)}${course ? `<img alt="" decoding="async" src="${FILES}maps/${Number(course.id)}.webp">` : ''}</span>`;
export const randomPicture = () => `<span class="pic" data-biome="random">${place('random')}</span>`;

// The picture shows once it has loaded and leaves for good when there is none.
export function watchPictures(root) {
  root.addEventListener('load', ({ target }) => { if (target.matches('.pic img')) target.classList.add('on'); }, true);
  root.addEventListener('error', ({ target }) => { if (target.matches?.('.pic img')) target.remove(); }, true);
}
