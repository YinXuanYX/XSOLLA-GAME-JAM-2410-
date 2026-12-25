import { BANNERS, cleanBanner } from '../net/banners.js';
import { SCENES, scene } from './banner-art.js';
import { dyes, helmet, tone } from './face.js';

// The picture of every banner in src/net/banners.js. Flat shapes in two tones like the medals and the helmets. The first one is
// here and has its sky in ranked.css. Those from the shop are in banner-art.js.

const fill = (color, d, more = '') => `<path fill="${color}" d="${d}"${more}/>`;
const mirror = (art) => `<g transform="matrix(-1 0 0 1 300 0)">${art}</g>`;

// ---- the pilot ----

// A courier hanging from both hooks, seen from the front, in a box of 300 by 460. The left half is drawn and mirrored, and the
// light comes from the left. `c` has the tones of a side, see dyes() in face.js.
const ARM = {
  sleeve: 'M113 219C98 211 82 206 69 196L52 178 31 188C37 208 52 226 74 238L104 262z',
  shade: 'M104 262L74 238C52 226 37 208 31 188L38 185C45 203 60 217 80 228L109 246z',
  cuff: 'M60 183L55 143 29 146 30 190C38 196 52 194 60 183z',
  cuffShade: 'M30 190L29 146 36 145 38 192C35 193 32 192 30 190z',
  launcher: 'M35 142L33 118 43 112 51 117 52 140z',
  hand: 'M32 143C25 136 24 124 30 117L36 106C39 101 45 101 47 106L54 118C59 126 58 137 53 143z',
};
const COAT = 'M107 219C122 212 137 209 150 209V326H116C113 309 103 292 97 266z';
const SKIRT = 'M115 336H149L143 392 88 412C92 384 104 362 115 336z';
const LEG = 'M120 350H147L146 460H112z';

function arm(c, line, glove) {
  const parts = [ARM.sleeve, ARM.hand, ARM.cuff, ARM.launcher].map((d) => `<path d="${d}"/>`).join('');
  return `<g fill="${line}" stroke="${line}" stroke-width="7" stroke-linejoin="round">${parts}</g>
    ${fill(glove, ARM.hand)}${fill(c.light, ARM.sleeve)}${fill(c.dark, ARM.shade)}
    ${fill(c.shade, 'M83 204L92 208 82 233 73 228z')}
    ${fill(c.tip, ARM.cuff)}${fill(c.shade, ARM.cuffShade)}${fill(c.metal, 'M55 143L56 151 29 154 29 146zM59 176L60 183C52 194 38 196 30 190L30 183C40 188 51 186 59 176z')}
    ${fill(c.metal, ARM.launcher)}${fill(c.tip, 'M38 137L37 121 43 117 47 120 48 136z')}`;
}

// The two ends of the scarf in the wind, behind everything. The blue one is on the left of the picture.
const TAILS = {
  low: 'M131 222C104 232 88 262 58 262 34 262 22 246-14 260-34 268-52 270-74 262L-74 300C-50 306-34 304-14 296 16 280 30 292 58 290 98 288 116 262 142 238z',
  high: 'M169 222C200 224 214 262 246 270 274 276 288 254 316 250 340 247 356 262 380 258L380 292C352 298 338 282 316 284 292 290 276 306 244 298 206 290 190 256 158 240z',
};
const BARS = { low: 'M22 253L16 283 26 283 33 254zM40 258L36 289 41 290 45 260z', high: 'M282 262L288 289 297 286 292 257zM266 270L269 300 274 299 271 269z' };

// `size` and `y` make the pilot smaller and hang them lower. The lines and the scarf go on beyond the picture for that.
function pilot(who, { size = 1, y = 0 } = {}) {
  const paint = dyes(who, 0.12), { dye, metal, line, shell, left, right } = paint, { back, front, brow } = helmet(paint);
  const glove = tone(dye.boots, 0.08), suit = tone(dye.suit, 0.04), trim = tone(dye.trim, 0.1), pale = '#f6ead2';
  const rope = (c, d) => `<path fill="none" stroke="${line}" stroke-width="9" d="${d}"/><path fill="none" stroke="${c.tip}" stroke-width="5" d="${d}"/>`;
  const outline = [COAT, SKIRT, LEG].map((d) => `<path d="${d}"/>`).join('');
  return `<g class="flag-pilot"${size === 1 && !y ? '' : ` transform="translate(${150 - 150 * size} ${Math.round((230 - 230 * size + y) * 10) / 10}) scale(${size})"`}>
    ${rope(right, 'M43 116L-71-196')}${rope(left, 'M257 116L371-196')}
    <g stroke="${line}" stroke-width="7" stroke-linejoin="round">${fill(line, TAILS.low)}${fill(line, TAILS.high)}</g>
    ${fill(right.shade, TAILS.low)}${fill(right.tip, 'M131 222C104 232 88 262 58 262 34 262 22 246-14 260-34 268-52 270-74 262L-74 280C-50 286-34 284-14 276 20 262 32 278 58 276 96 274 112 246 137 230z')}
    ${fill(left.shade, TAILS.high)}${fill(left.tip, 'M169 222C200 224 214 262 246 270 274 276 288 254 316 250 340 247 356 262 380 258L380 274C352 280 338 264 316 266 290 272 276 290 246 284 208 276 196 242 163 231z')}
    ${paint.scarf === 'plain' ? '' : fill(pale, BARS.low + BARS.high)}
    <g fill="${line}" stroke="${line}" stroke-width="7" stroke-linejoin="round">${outline}${mirror(outline)}</g>
    ${fill(suit, LEG)}${mirror(fill(tone(dye.suit, -0.25), LEG))}${fill(trim, 'M118 384L146 384 146 392 117 392z')}${mirror(fill(trim, 'M118 384L146 384 146 392 117 392z'))}
    ${fill(shell.light, SKIRT)}${mirror(fill(shell.dark, SKIRT))}${fill(metal, 'M91 402L144 383 143 390 89 409z')}${mirror(fill(tone(dye.metal, -0.15), 'M91 402L144 383 143 390 89 409z'))}
    ${fill(shell.light, COAT)}${mirror(fill(shell.dark, COAT))}
    ${fill(trim, 'M121 214L131 211 137 326 126 326zM99 270L150 262 150 271 102 279z')}${mirror(fill(tone(dye.trim, -0.2), 'M121 214L131 211 137 326 126 326zM99 270L150 262 150 271 102 279z'))}
    ${fill(metal, 'M143 259H157V275H143zM126 256H137V265H127zM163 256H174L173 265H163z')}${fill(paint.dye.core ? tone(dye.core, 0.1) : metal, 'M146 262H154V272H146z')}
    ${fill(tone(dye.trim, -0.1), 'M114 324H186V338H114z')}${fill(metal, 'M140 321H160V341H140z')}${fill(tone(dye.trim, -0.35), 'M145 326H155V336H145z')}
    ${arm(right, line, glove)}${mirror(arm(left, line, tone(dye.boots, -0.1)))}
    <g transform="translate(83.2 92) scale(2.1)">${back}</g>
    <g stroke="${line}" stroke-width="7" stroke-linejoin="round">${fill(line, 'M112 212C116 200 184 200 188 212 192 228 174 240 150 240 126 240 108 228 112 212z')}</g>
    ${fill(right.tip, 'M112 212C116 200 150 202 164 206L150 240C126 240 108 228 112 212z')}${fill(left.shade, 'M188 212C184 200 160 200 146 207L136 239C164 243 192 230 188 212z')}
    ${fill(left.tip, 'M188 212C184 202 166 202 152 208L146 224C166 230 186 224 188 212z')}${fill(right.shade, 'M112 214C112 226 128 236 146 238L149 229C132 228 118 222 112 214z')}
    <g transform="translate(83.2 92) scale(2.1)">${front}${brow}</g>
  </g>`;
}

// ---- the banners ----

// A cloud as a row of puffs on a flat floor: [x, y, r] each.
const puffs = (color, list, floor) => `<g fill="${color}">${list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}<path d="M-20 ${floor}H320V480H-20z"/></g>`;
const shift = (list, dy) => list.map(([x, y, r]) => [x, y + dy, r]);

// Feathers of light on the right of the sun, longest first, each with its shaded half. The medals have the same wings.
const FEATHERS = [
  ['M222 176C262 168 306 144 346 106 306 134 262 152 224 160z', 'M224 192C264 186 310 164 346 106 306 144 262 168 222 176z'],
  ['M226 204C262 200 298 188 330 164 296 180 262 190 228 192z', 'M226 218C264 216 302 204 330 164 298 188 262 200 226 204z'],
  ['M222 232C250 232 280 226 306 208 278 218 250 222 226 220z', 'M218 244C250 248 284 242 306 208 280 226 250 232 222 232z'],
];
const isle = (x, y, r) => fill('#5b3a66', `M${x - r} ${y}L${x - r * 0.3} ${y + r * 0.9} ${x + r * 0.15} ${y + r * 1.5} ${x + r * 0.5} ${y + r * 0.7} ${x + r} ${y}z`) + fill('#c98a6b', `M${x - r} ${y}Q${x} ${y - r * 0.5} ${x + r} ${y}Q${x} ${y + r * 0.26} ${x - r} ${y}z`);

const FAR = [[-6, 330, 30], [34, 322, 26], [66, 336, 24], [236, 332, 26], [270, 318, 30], [306, 328, 30]];
const MID = [[-8, 372, 34], [38, 362, 32], [82, 380, 28], [118, 388, 22], [184, 390, 22], [218, 376, 30], [262, 360, 34], [308, 372, 34]];
const NEAR = [[-6, 420, 38], [44, 412, 34], [92, 424, 32], [140, 432, 28], [178, 430, 28], [216, 420, 34], [262, 410, 36], [308, 420, 36]];

// The hour everybody remembers their first flight by. The sun is the disc of the pilot's wings, and the pilot hangs in it.
const firstFlight = (who) => `
    <g opacity=".55">${FEATHERS.map(([up, down]) => fill('#ffe9bd', up) + fill('#ffb978', down)).join('')}${mirror(FEATHERS.map(([up, down]) => fill('#ffe9bd', up) + fill('#ffb978', down)).join(''))}</g>
    <g fill="none" stroke="#fff3d6"><circle cx="150" cy="202" r="104" stroke-width="1.5" opacity=".7"/><circle cx="150" cy="202" r="111" stroke-width="5" stroke-dasharray="2 9.62" opacity=".6"/></g>
    <circle cx="150" cy="202" r="92" fill="#ffd796"/><path fill="#fff0cb" d="M85 267A92 92 0 0 1 215 137z"/>
    <g fill="none" stroke-width="1.6" opacity=".8"><path stroke="#ff8d97" d="M-10 38L150 344 310 38"/><path stroke="#8cc8ff" d="M-10 52L142 344M158 344L310 52"/></g>
    ${isle(40, 292, 19)}${isle(262, 300, 13)}${isle(278, 252, 6)}
    ${puffs('#f0936f', FAR, 332)}${puffs('#ffc58a', shift(FAR, -5).map(([x, y, r]) => [x - 4, y, r * 0.86]), 480)}${puffs('#f0936f', shift(FAR, 8), 338)}
    ${pilot(who)}
    ${puffs('#ff9f7d', shift(MID, -4), 384)}${puffs('#a8507f', MID, 388)}
    ${puffs('#e37a8c', shift(NEAR, -4), 430)}${puffs('#4a2d6e', NEAR, 436)}`;

// Several banners share a page and a gradient needs an id, so every picture gets its own.
let drawn = 0;
/** The picture of a banner with its pilot on it. `who` is { look, color } as for face(). */
export function bannerArt(id, who) {
  const known = cleanBanner(id), behind = scene(known);
  const art = behind ? `${behind.back}${pilot(who, behind.pose)}${behind.front}`.replaceAll('§', `banner${++drawn}-`) : firstFlight(who);
  return `<svg class="flag-art" data-banner="${known}" viewBox="0 0 300 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${art}</svg>`;
}
/** The three tones under the name, from the picture down to the tip, or null for those of the first banner. */
export const bannerTones = (id) => scene(cleanBanner(id))?.low ?? null;

// Whoever adds a banner to the list and forgets its picture hears of it at once.
for (const { id } of BANNERS.slice(1)) if (!SCENES.includes(id)) throw new Error(`banner ${id} has no picture`);
