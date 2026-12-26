import { inkAt, stopsOf } from '../actors/inks.js';
import { ACCENT } from '../actors/palettes.js';
import { REACHES } from '../net/looks.js';
import { COLORS } from '../net/protocol.js';
import { tone as shade } from './face.js';

const css = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const n = (v) => Number(v.toFixed(1));
const { sin, cos, abs, max } = Math;

// The stops of the left and of the right half of a trail, as somebody wears it when flying alone.
function halves(tint, { look, color }) {
  const own = COLORS[color]?.hex ?? COLORS[0].hex;
  return (look.duo ? [ACCENT.L, ACCENT.R] : [own, own]).map((hex) => stopsOf(tint, hex));
}

// All of it is drawn in a box of 80 by 40. The courier is just past its right edge, and `t` runs from there to the far end.
const X = (t) => 76 - 72 * t;
const fill = (color, d, more = '') => `<path fill="${color}" d="${d}"${more}/>`;
const see = (opacity) => ` opacity="${opacity}"`;

// A ribbon in a few steps of colour: `y` is its middle, `w` half its width. The steps overlap, or seams would show.
function band(tone, y, w, { steps = 9, more = '' } = {}) {
  let out = '';
  for (let i = 0; i < steps; i++) {
    const a = i / steps, b = Math.min(1, (i + 1.2) / steps);
    out += fill(tone(a, i), `M${n(X(a))} ${n(y(a) - w(a))}L${n(X(b))} ${n(y(b) - w(b))}V${n(y(b) + w(b))}L${n(X(a))} ${n(y(a) + w(a))}z`, more);
  }
  return out;
}
const turned = (d) => `<g transform="matrix(.93 0 0 -1 5.3 40)">${d}</g>`;
const star = (x, y, r) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y} ${x} ${y} ${x} ${y + r} ${x} ${y} ${x - r} ${y} ${x} ${y} ${x} ${y - r}z`;
const bolt = (points, from, to) => points.slice(from, to).map(([t, y], i) => `${i ? 'L' : 'M'}${n(X(t))} ${y}`).join('');
const JAGS = [[[0, 17], [0.1, 9], [0.16, 15], [0.33, 5], [0.38, 13], [0.56, 8], [0.63, 17], [0.8, 10], [0.86, 15], [1, 11]], [[0, 23], [0.12, 31], [0.2, 25], [0.31, 35], [0.42, 26], [0.6, 33], [0.66, 25], [0.84, 32], [1, 28]]];
const FLAME = ['M78 20C78 9 68 7 57 9 49 10 45 3 33 4 39 8 37 11 31 12 23 13 16 8 5 10 15 14 18 17 11 20z', 'M78 20C78 13 69 11 60 13 51 14 47 9 38 10 43 13 41 16 35 16 29 17 25 16 19 18 25 18 27 19 25 20z', 'M78 20C78 16 71 15 64 16 57 17 54 15 47 16 51 18 50 19 46 20z'];

// `l` and `r` give the colour of each half at `t`.
const ART = {
  streaks: (l, r) => [[l, 1], [r, -1]].map(([tone, k]) => band(tone, (t) => 20 - k * (5 + 3.5 * t), (t) => 2.7 * (1 - t) ** 0.7 + 0.2) + band(tone, (t) => 20 - k * (12.5 + 2 * t), (t) => 1.1 * (1 - t), { more: see(0.7) }) + band(tone, (t) => 20 - k * (1.6 + t), (t) => 0.8 * (1 - t), { more: see(0.7) })).join(''),
  // Two ribbons around each other. Where one shows its back it lies in the shade.
  silk: (l, r) => [[l, 0], [r, Math.PI]].map(([tone, k]) => band((t) => tone(t + (cos(t * 7 + k) < 0 ? 0.3 : 0)), (t) => 20 + (6 + 4 * t) * sin(t * 7 + k + 0.4), (t) => (0.7 + 4.6 * abs(cos(t * 5.2 + k * 0.7 + 0.2))) * (1 - t ** 3), { steps: 16 })).join(''),
  comet: (l, r) => [[l, 1, 'M66 20a6 6 0 0 1 12 0z'], [r, -1, 'M66 20a6 6 0 0 0 12 0z']].map(([tone, k, head]) => band(tone, (t) => 20 - k * 4.5 * (1 - t) ** 1.1, (t) => 4.6 * (1 - t) ** 1.1, { more: see(0.45) })
    + band(tone, (t) => 20 - k * 2.2 * (1 - t) ** 1.2, (t) => 2.3 * (1 - t) ** 1.2 + 0.1) + fill(tone(0.1), head)).join('') + fill('#fff', 'M69 20a3 3 0 1 0 6 0 3 3 0 1 0-6 0z') + [[54, 8, 1.3, l], [40, 31, 1.6, r], [30, 11, 1.1, l], [20, 27, 1, r], [58, 33, 1, r]].map(([x, y, s, tone]) => fill(tone(0.2), `M${x - s} ${y}a${s} ${s} 0 1 0 ${s * 2} 0a${s} ${s} 0 1 0 ${-s * 2} 0z`)).join(''),
  blaze: (l, r) => [l, r].map((tone, i) => { const half = FLAME.map((d, k) => fill(tone([0.85, 0.5, 0.05][k]), d)).join(''); return i ? turned(half) : half; }).join(''),
  volt: (l, r) => [l, r].map((tone, i) => [0, 3, 6].map((at) => { const d = bolt(JAGS[i], at, at + 4); return `<path fill="none" stroke="${tone(at / 8 + 0.12)}" stroke-width="${3.4 - at * 0.3}" d="${d}"/><path fill="none" stroke="#fff" stroke-width="${n(1.2 - at * 0.12)}" d="${d}"/>`; }).join('')).join(''),
  // Two curtains with a wavy hem. Their rays lean back and get paler towards the top.
  aurora: (l, r) => [[r, 28, 0.9, 2.2], [l, 35, 1, 0]].map(([tone, hem, size, turn]) => Array.from({ length: 24 }, (_, i) => {
    const t = i / 24, x = X(t) - 3, foot = (at) => hem - 3.2 * sin((i + at) * 0.55 + turn) - 3 * t, tall = (12 + 11 * abs(sin(i * 1.7 + turn))) * size * (1 - 0.4 * t);
    const ray = (share, opacity, later) => fill(tone(t + later), `M${n(x)} ${n(foot(1))}L${n(x + 3.1)} ${n(foot(0))}L${n(x + 3.1 - tall * share * 0.3)} ${n(foot(0) - tall * share)}H${n(x - tall * share * 0.3)}z`, see(opacity));
    return ray(1, 0.35, 0.4) + ray(0.62, 0.45, 0.2) + ray(0.28, 0.9, 0);
  }).join('')).join(''),
  stardust: (l, r) => [[70, 14, 7, l], [58, 28, 6, r], [47, 11, 5, l], [39, 24, 6.5, r], [28, 13, 4, l], [22, 30, 4.5, r], [12, 19, 4, l], [64, 33, 2.4, r], [55, 6, 2.6, l], [35, 34, 2.6, r], [18, 7, 2.2, l], [48, 20, 2, r], [6, 29, 2.2, r]].map(([x, y, s, tone]) => fill(tone((76 - x) / 72), star(x, y, s))).join(''),
  petals: (l, r) => [[69, 13, 30, 1.2, l], [59, 29, -50, 1.1, r], [47, 14, 100, 1.05, l], [38, 30, 10, 0.95, r], [29, 12, -30, 0.9, l], [20, 26, 70, 0.8, r], [10, 14, 150, 0.7, l]].map(([x, y, turn, size, tone]) => {
    const t = (76 - x) / 72;
    return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${fill(tone(t), 'M0 7C-6.5 4-7-4-2.2-7L0-4.8 2.2-7C7-4 6.5 4 0 7z')}${fill(tone(t + 0.4), 'M0 7C-1.2 3-1-1 0-3.5 1-1 1.2 3 0 7z')}</g>`;
  }).join(''),
  bubbles: (l, r) => [[68, 15, 7, l], [56, 29, 5, r], [44, 13, 5.5, l], [36, 28, 6.5, r], [24, 14, 4, l], [15, 27, 4.5, r], [7, 13, 2.6, l], [55, 8, 2.2, l], [27, 34, 2.2, r]].map(([x, y, s, tone]) => {
    const color = tone((76 - x) / 72);
    return `<circle cx="${x}" cy="${y}" r="${s}" fill="${color}" fill-opacity=".28" stroke="${color}" stroke-width="${n(0.8 + s * 0.1)}"/><circle cx="${n(x - s * 0.36)}" cy="${n(y - s * 0.38)}" r="${n(max(0.6, s * 0.2))}" fill="#fff"/>`;
  }).join(''),
  none: () => '<path fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-dasharray="0 9" opacity=".55" d="M14 20H70"/>',
};

/** A trail drawn flat, in the colours that it has on this courier. There are no ids inside, because many of these share a page. */
export function trailArt(id, who) {
  const [l, r] = halves(who.look.tint, who).map((stops) => (t) => css(inkAt(stops, t)));
  return `<svg class="wisp" viewBox="0 0 80 40" aria-hidden="true">${ART[id](l, r)}</svg>`;
}

// From the far end on the left to the boots on the right. Red and blue lie above each other.
const runs = (tint, who) => {
  const [l, r] = halves(tint, who).map((stops) => `linear-gradient(270deg,${stops.map((hex) => shade(hex, 0)).join()})`);
  return l === r ? l : `${l} top/100% 50% no-repeat,${r} bottom/100% 50% no-repeat`;
};
export const inkArt = (id, who) => `<i class="ink" style="background:${runs(id, who)}"></i>`;

const LONGEST = Math.max(...REACHES.map((r) => r.seconds));
export const reachArt = (id, who) => `<i class="ink" style="width:${Math.round(REACHES.find((r) => r.id === id).seconds / LONGEST * 100)}%;background:${runs(who.look.tint, who)}"></i>`;
