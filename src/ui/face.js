import { ACCENT } from '../actors/paint.js';
import { swatches } from '../actors/skins.js';
import { cleanLook, outfitOf } from '../net/looks.js';
import { COLORS } from '../net/protocol.js';
import { HELMETS } from './helmets/index.js';

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
// Towards white above 0, towards black below.
export const tone = (hex, by) => {
  const to = by > 0 ? 255 : 0, k = Math.abs(by);
  return css([16, 8, 0].reduce((all, at) => { const c = (hex >> at) & 255; return all | (Math.round(c + (to - c) * k) << at); }, 0));
};
// What shines from within is brighter in flight than its paint.
const lit = (hex) => [16, 8, 0].reduce((all, at) => all | (Math.min(255, Math.round(((hex >> at) & 255) * 1.35)) << at), 0);
const mirror = (art) => `<g transform="matrix(-1 0 0 1 64 0)">${art}</g>`;
const fill = (color, d) => `<path fill="${color}" d="${d}"/>`;

// Carbon for the antlers and cut light for the crown, the same on every courier.
const BARK = '#4a5163', BARK_SHADE = '#2a2f3d', GLOW = '#fff4d0', GLOW_SHADE = '#f0cf86';

// Each crest is drawn for the right side of the picture and mirrored. `c` has the tones of that side: `light` and `dark` are
// the shell, `tip` and `shade` the accent, `metal` the fittings, `line` the outline. Seen from the front, the courier's left is on the right.
const CREST = {
  wings: (c) => fill(c.light, 'M49 37L52 26.5 60.5 14 57.5 29 53 40z') + fill(c.dark, 'M49 37L55.8 22.4 60.5 14 57.5 29 53 40z') + fill(c.tip, 'M55.8 20.9L60.5 14 58.6 23.5z') + fill(c.dark, 'M50 41L55 34 61.5 27 58.5 36.5 53 43.5z') + fill(c.shade, 'M58 30.8L61.5 27 59.8 32.4z'),
  horns: (c) => fill(c.light, 'M41 20C48 21 53.5 19 55 12.5L59.5 14.5C58.5 23.5 51 28.5 43.5 27z') + fill(c.dark, 'M43.5 27C51 28.5 58.5 23.5 59.5 14.5L57.6 13.6C56 21.5 50 25 42.3 23.6z') + fill(c.tip, 'M55.2 11.6C55.2 7.8 54 4.8 51 2 57 3.6 60.4 8 59.9 13.6z') + fill(c.metal, 'M54.4 11.2L60.4 13 59.8 15.6 53.8 13.6z'),
  plume: (c) => fill(c.tip, 'M32 0.8L35.6 3.4 38.6 1.8 39.8 5.4 43.4 5.4 42.6 9.2 46 11.4 42.8 14.4 44 19H32z') + fill(c.shade, 'M32 0.8L34.4 2.6 35.4 19H32zM37.6 9L40.4 19H38z'),
  fin: (c) => fill(c.light, 'M41 21L54.5 4.5 51.5 25z') + fill(c.dark, 'M46.5 23L54.5 4.5 51.5 25z') + fill(c.tip, 'M48.4 12L54.5 4.5 53.2 13.4z') + fill(c.dark, 'M32 1.5L37.5 20H32z'),
  halo: (c) => [[c.line, 7.4], [c.shade, 4.6], [c.tip, 2.4]].map(([color, width]) => `<path fill="none" stroke="${color}" stroke-width="${width}" d="M32 5.5A25 25 0 0 1 53.5 43.5"/>`).join('') + fill(c.metal, 'M32 2.5H35V8.6H32zM51 18.4L55.2 15.4 57 18.2 52.6 21z'),
  ears: (c) => fill(c.light, 'M38.5 17.5L51 3 54.5 27z') + fill(c.dark, 'M51 3L54.5 27 50.5 25z') + fill(c.shade, 'M43 18L49.6 9.4 51 23z') + fill(c.tip, 'M46.6 8.1L51 3 52.1 10.6z'),
  antlers: (c) => fill(BARK, 'M41 18.6C46.4 17.4 50.6 13.4 51.6 8.2L55 9.2C54.4 16 50.6 22 45.4 25z') + fill(BARK_SHADE, 'M45.4 25C50.6 22 54.4 16 55 9.2L53.4 8.7C52.4 15 48.6 20 43 21.6z') + fill(BARK, 'M44.6 18.4L43.4 10.6 46.4 10 48.6 15.4z') + fill(BARK_SHADE, 'M50.6 18.2L57.6 14.2 59.4 16.6 49 23z')
    + fill(c.tip, 'M51.6 8.2C52 5.6 51.4 3.6 50 1.8 54.4 2.8 56 5.6 55 9.2zM43.4 10.6C43.2 8.2 42.2 6.4 40.6 5 44.4 5 46.2 6.8 46.4 10zM57.6 14.2C59.6 12.8 60.6 11 60.8 8.4 63 11.4 62.4 14.4 59.4 16.6z') + fill(c.metal, 'M51.7 7.6L55.2 8.6 54.8 10.8 51.2 9.8zM43.3 10L46.5 9.4 46.9 11.4 43.6 12zM56.6 14.8L58.2 13.9 60 16.3 58.4 17.3z'),
  dragon: (c) => fill(c.light, 'M50.4 28C55 28.8 58 27.2 59.6 23.2L62.4 25.2C61.6 30.8 57 34.4 51 33.4z') + fill(c.dark, 'M51 33.4C57 34.4 61.6 30.8 62.4 25.2L61 24.2C59.4 29.4 55.6 31.6 50.7 30.8z') + fill(c.tip, 'M59.6 23.2C60.6 20.8 60.8 19 60.2 16.4 62.6 18.8 63.4 21.8 62.4 25.2z')
    + fill(c.light, 'M40.4 18C46.6 18 50.6 15 51 9.8L58.2 12C57.4 19.6 52 24.6 45.2 24.8z') + fill(c.dark, 'M45.2 24.8C52 24.6 57.4 19.6 58.2 12L55.2 11C54 17.8 49.6 21.6 43 22z') + fill(c.tip, 'M51 9.8C51 6.8 49.8 4.4 46.8 1.8 54 2.4 58.4 6 58.2 12z') + fill(c.shade, 'M58.2 12C58.4 6 54 2.4 46.8 1.8 52.4 3.6 55.6 6.8 55.2 11z')
    + fill(c.metal, 'M40.4 17.4C42.4 17.6 43.8 17.4 45.2 16.9L49 23.4C47.8 24.2 46.6 24.6 45 24.8z') + fill(c.tip, 'M32 4.4L36 15.4H32z') + fill(c.shade, 'M34.2 10.4L36 15.4H33.6z'),
  valkyrie: (c) => fill(c.dark, 'M50.6 38.8L56.4 32 62.6 27 59.4 34.2 53.6 41.4z') + fill(c.tip, 'M56.6 31.8L62.6 27 59.4 34.2 58 35.9z') + fill(c.light, 'M50 35.6L54.2 24.6 61.6 14.4 58.9 26.2 53.4 37.6z') + fill(c.dark, 'M52 36.6L61.6 14.4 58.9 26.2 53.4 37.6z') + fill(c.tip, 'M56 22L61.6 14.4 58.9 26.2 57 30z') + fill(c.shade, 'M58.2 22.4L61.6 14.4 58.9 26.2 57 30z')
    + fill(c.light, 'M47.4 31.4L49 16.8 55 2 55.4 16.6 51.4 33z') + fill(c.dark, 'M49.6 32.2L55 2 55.4 16.6 51.4 33z') + fill(c.tip, 'M50 14.4L55 2 55.4 16.6 54.2 21.4z') + fill(c.shade, 'M52.8 13.8L55 2 55.4 16.6 54.2 21.4z'),
  starlight: (c) => fill(GLOW, 'M41.6 19.6L48.4 9 48.8 23z') + fill(GLOW_SHADE, 'M48.4 9L48.8 23 46 21z') + fill(c.tip, 'M46.8 22L55.4 14.6 51.8 27z') + fill(c.shade, 'M55.4 14.6L51.8 27 49.6 24.2z'),
  none: () => '',
};
// What of a crest stands in front of the helmet, drawn the same way.
const BROW = {
  valkyrie: (c) => fill(c.light, 'M32 2.4L35.6 11 34.4 25H32z') + fill(c.dark, 'M32 2.4L35.6 11 34.4 25 33.4 12z') + fill(c.metal, 'M32 21C39 21 45 23 50.4 28L49.2 31C44.6 27.2 38.4 25.4 32 25.4z') + fill(c.tip, 'M32 20.4L34.6 23.4 32 26.4z'),
  starlight: (c) => fill(GLOW, 'M35.4 18.8L39.8 7.6 42.4 20.4z') + fill(GLOW_SHADE, 'M39.8 7.6L42.4 20.4 39.4 19.6z') + fill(GLOW, 'M32 12.8L34.6 19H32z') + fill(c.metal, 'M32 17.6C39 17.6 45 19.6 49 24L47.6 27C43.6 23 38.4 21.4 32 21.4z') + fill(c.tip, 'M32 1.4L33.3 5.1 37 6.4 33.3 7.7 32 11.4z') + fill(c.shade, 'M32 6.4H37L33.3 7.7 32 11.4z'),
};

/**
 * What a courier's look is painted with when it is drawn flat. `look` may be null or come from a room, which leaves out
 * `duo`: then the accents are the racer's colour too. `left` and `right` are the courier's own, so left is on the right.
 */
export function dyes({ look = null, color = 0 } = {}, over = 0) {
  const { skin, crest, scarf } = cleanLook(look), dye = swatches(skin), own = COLORS[color]?.hex ?? COLORS[0].hex, duo = !look || look.duo === true;
  const shell = { light: tone(dye.shell, 0.12), dark: tone(dye.shell, -0.2) }, metal = tone(dye.metal, 0.1), line = tone(dye.suit, -0.55);
  // On a ground of their own colour the accents need more light and more shade to stand out.
  const side = (hex) => ({ ...shell, metal, line, tip: tone(hex, duo ? 0.1 : over || 0.45), shade: tone(hex, duo ? -0.3 : -0.4) });
  return { outfit: outfitOf(skin), crest, scarf, dye, own, metal, line, shell, rim: tone(dye.metal, -0.28), glass: css(lit(dye.visor)), left: side(duo ? ACCENT.L : own), right: side(duo ? ACCENT.R : own) };
}

// The head alone, in a box of 64 by 64, with nothing behind it.
export function helmet(paint) {
  const { outfit, crest, dye, metal, line, shell, rim, left, right } = paint, glass = lit(dye.visor), art = HELMETS[outfit];
  const cup = (c) => fill(line, 'M48.5 31H52.5A3 3 0 0 1 55.5 34V41A3 3 0 0 1 52.5 44H48.5z') + fill(metal, 'M49 32.5H51.6A2.4 2.4 0 0 1 54 34.9V40.1A2.4 2.4 0 0 1 51.6 42.5H49z') + fill(c.tip, 'M50.4 35H52.4V40H50.4z');
  const halves = (draw) => draw(left) + mirror(draw(right));
  const brow = BROW[crest], band = brow ? `<g stroke="${line}" stroke-width="2.4" stroke-linejoin="round">${halves(brow)}</g>${halves(brow)}` : '';
  if (art) {
    const pen = { fill, tone, both: halves }, own = crest === 'wings' && art.crest, top = own ? halves((side) => art.crest(paint, pen, side)) : halves(CREST[crest]);
    // What comes with an outfit stands before its head. The courier's crests grow out from behind it.
    const fitted = (piece) => art.fit && piece ? `<g transform="${art.fit}">${piece}</g>` : piece;
    const on = own ? top : fitted(top);
    return own ? { back: art.back(paint, pen), front: art.front(paint, pen), brow: `<g stroke="${line}" stroke-width="1.6" stroke-linejoin="round">${on}</g>${on}` }
      : { back: `<g stroke="${line}" stroke-width="3" stroke-linejoin="round">${on}</g>${on}${art.back(paint, pen)}`, front: art.front(paint, pen), brow: fitted(band) };
  }
  return { back: `<g stroke="${line}" stroke-width="3" stroke-linejoin="round">${halves(CREST[crest])}</g>
    ${halves(CREST[crest])}
    ${fill(line, 'M32 12.5C44 12.5 51 21 51 34 51 44 48 52 42.5 55.5H21.5C16 52 13 44 13 34 13 21 20 12.5 32 12.5z')}`,
  front: `${fill(tone(dye.suit, 0.06), 'M15 42H49C48 48 46 52 42 54H22C18 52 16 48 15 42z')}
    ${fill(tone(dye.suit, -0.25), 'M32 42H49C48 48 46 52 42 54H32z')}
    ${fill(shell.light, 'M32 14C43 14 49.5 22 49.5 34V44H14.5V34C14.5 22 21 14 32 14z')}
    ${fill(shell.dark, 'M32 14C43 14 49.5 22 49.5 34V44H32z')}
    ${fill(metal, 'M30 14H34V25H30z')}
    ${halves(cup)}
    ${fill(rim, 'M21 25H43C47 25 48.5 28 48.5 33 48.5 40 46 44.5 40 44.5H24C18 44.5 15.5 40 15.5 33 15.5 28 17 25 21 25z')}
    ${fill(metal, 'M21 25H43C47 25 48.5 28 48.5 33H15.5C15.5 28 17 25 21 25z')}
    ${fill(tone(glass, 0.06), 'M22 27.5H42C45 27.5 46 29.6 46 33 46 39 44 42 39.5 42H24.5C20 42 18 39 18 33 18 29.6 19 27.5 22 27.5z')}
    ${fill(tone(glass, -0.42), 'M22 27.5H42C45 27.5 46 29.6 46 33L18 35.5C17.9 34.7 18 33.9 18 33 18 29.6 19 27.5 22 27.5z')}
    ${fill(tone(glass, 0.62), 'M24 27.5H28.5L23.5 35H19z')}
    ${fill(tone(dye.boots, -0.2), 'M27 47.5H37V50.5H27z')}
    `, brow: band };
}

/** The helmet of a courier from the front, on the racer's colour. No ids inside, because many of these share a page. */
export function face(who) {
  const paint = dyes(who), { own, left, right } = paint, { back, front, brow } = helmet(paint);
  // Everything but the crest is in `face-rest`, for where the crest is what matters.
  return `<svg class="face" viewBox="0 0 64 64" aria-hidden="true">
    <g class="face-rest"><circle cx="32" cy="32" r="32" fill="${css(own)}"/>
    ${fill(tone(own, -0.24), 'M54.6 9.4A32 32 0 0 1 9.4 54.6z')}</g>
    ${back}
    <g class="face-rest">${fill(left.shade, 'M20 53.5H44L49 57.5A32 32 0 0 1 32 64 32 32 0 0 1 15 57.5z')}
    ${fill(right.tip, 'M20 53.5H36L23 62.7A32 32 0 0 1 15 57.5z')}
    ${front}</g>
    ${brow}
  </svg>`;
}
