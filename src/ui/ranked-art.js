import { PLACEMENTS, TEAMS, TOP, divisionOf, rankName, tierOf } from '../net/ranked.js';

// ---- the crest of a rank ----

// Cut like a stone: both halves have the same shape, and each facet has a tone for the left, which has the light, and one for the
// right, which has not. The tones of a metal go from the brightest, 0, to the darkest, 5, and 6 is the line around everything.
const TONES = [
  ['#eef2f8', '#bcc5d2', '#8f9aab', '#667184', '#454d5d', '#292f3a', '#12151b'],
  ['#ffe9d2', '#f9bd92', '#de8c54', '#ad6035', '#77401f', '#482010', '#220e06'],
  ['#ffffff', '#e4edf8', '#bdcde0', '#8fa4c0', '#5f7595', '#394a66', '#151d2b'],
  ['#fffce6', '#ffe996', '#ffca45', '#e99b1d', '#ad630d', '#6d3a06', '#2e1602'],
  ['#f2fffc', '#b9fff2', '#5debd5', '#22b9ad', '#0f8081', '#084b53', '#02242a'],
  ['#fff4ff', '#f1c9ff', '#c98dff', '#9450f5', '#5e2bc2', '#351583', '#16063c'],
  ['#ffffff', '#cbf5ff', '#68d3ff', '#2d8fff', '#184fd8', '#0d2a8a', '#040d33'],
  ['#fffdee', '#ffeda8', '#ffcb4f', '#f59529', '#cb551d', '#8a2415', '#310710'],
];
const GILT = ['#fffae2', '#ffe493', '#f8bb42', '#c27f1e', '#814d10', '#4d2b08', '#1f1103'];
const RUBY = ['#fff3ef', '#ffabac', '#ff4d6b', '#da1d51', '#940d41', '#57062d', '#2b0218'];
// The light that the blades of the higher tiers carry in their tips, and the glow around the whole.
const LIGHT = { 4: ['#7dfcff', '#12d6c4'], 5: ['#ff7be0', '#b745ff'], 6: ['#9ff4ff', '#2a86ff'], 7: ['#e01f4f', '#ff6a2b'] };

/** The bright tone of a tier, for bars and words. White while there is none. */
export const rankTone = (rank) => (rank === null ? '#ffffff' : TONES[tierOf(rank)][2]);

const MID = 64, n = (v) => Math.round(v * 10) / 10;
const at = (side) => ([dx, y]) => `${n(MID + side * dx)} ${n(y)}`;
const fill = (color, d) => `<path fill="${color}" d="${d}"/>`;
const between = ([ax, ay], [bx, by], part) => [ax + (bx - ax) * part, ay + (by - ay) * part];
// A shape over the middle, told by its right half from the top down, and one that is only on one side.
const whole = (half) => `M${[...half.map(at(1)), ...half.filter(([dx]) => dx > 0).reverse().map(at(-1))].join('L')}z`;
const sided = (half, side) => `M${half.map(at(side)).join('L')}z`;
const tone = (t, which) => (typeof which === 'number' ? t[which] : which);
const facet = (t, lit, dark, ...half) => fill(tone(t, lit), sided(half, -1)) + fill(tone(t, dark), sided(half, 1));
// The line around a shape, which also hides the seams between its facets.
const rim = (t, half, width = 5) => `<path fill="${t[4]}" stroke="${t[6]}" stroke-width="${width}" stroke-linejoin="round" d="${whole(half)}"/>`;
// A crystal that stands on the middle: from its tip to its foot, `w` to each side.
const crystal = (t, tip, w, foot, line = 4) => {
  const y = tip + (foot - tip) * 0.44;
  return rim(t, [[0, tip], [w, y], [0, foot]], line) + facet(t, '#fff', 0, [0, tip], [w, y], [0, y]) + facet(t, 1, 3, [0, y], [w, y], [0, foot]);
};

// A blade of the right wing: a lit back and a dark belly that meet in a ridge from its root to its tip, and a bright edge along
// the back. `light` is for the tones it has on the left.
const blade = (t, light, [top, bend, tip, heel, low], edges, glow) => {
  const [edge, back, belly] = light ? [0, 1, 3] : [1, 2, 4], ridge = between(bend, heel, 0.56), root = between(top, low, 0.62), all = sided([top, bend, tip, heel, low], 1);
  return `<path fill="${t[3]}" stroke="${t[6]}" stroke-width="4" stroke-linejoin="round" d="${all}"/>${fill(t[back], sided([top, bend, tip, ridge, root], 1))}${fill(t[belly], sided([root, ridge, tip, heel, low], 1))}${glow ? fill(`url(#${glow})`, all) : ''}${fill(edges[edge], sided([top, bend, tip, between(bend, ridge, 0.42), between(top, root, 0.34)], 1))}`;
};
// Both wings, the lowest blade behind the others. The left one is turned over as a whole, so that each blade opens the right way
// around when a pilot goes up.
const wings = (t, blades, edges = t, glow) => [true, false].map((light) => `<g${light ? ` transform="matrix(-1 0 0 1 ${2 * MID} 0)"` : ''}>${blades.map((each, i) => `<g class="crest-feather" style="--i:${i}">${blade(t, light, each, edges, glow)}</g>`).join('')}</g>`).join('');

// The division: one, two or three crystals at the foot.
const PIPS = [[[0, 112, 1.15]], [[-10.5, 109, 1.05], [10.5, 109, 1.05]], [[-19.5, 105, 1], [19.5, 105, 1], [0, 112, 1.2]]];
const pips = (count, t) => PIPS[count - 1].map(([x, y, size], i) => {
  const w = 7 * size, h = 11 * size, p = (dx, dy) => `${n(MID + x + dx * w)} ${n(y + dy * h)}`, top = p(0, -1), foot = p(0, 1), left = p(-1, -0.12), right = p(1, -0.12), middle = p(0, -0.12);
  return `<g class="crest-pip" style="--i:${i}"><path fill="${t[2]}" stroke="${t[6]}" stroke-width="4.4" stroke-linejoin="round" d="M${top}L${right}L${foot}L${left}z"/>${fill('#fff', `M${top}L${middle}L${left}z`)}${fill(t[0], `M${top}L${right}L${middle}z`)}${fill(t[1], `M${left}L${middle}L${foot}z`)}${fill(t[3], `M${right}L${foot}L${middle}z`)}</g>`;
}).join('');

// What a tier shows at a division, 1 to 3: { back, wings, edges, body }.
const BODIES = [
  // Iron: forged plates around a keystone, and nothing that shines.
  (d, t) => ({
    wings: [...(d > 2 ? [[[30, 62], [50, 60], [58, 66], [46, 84], [24, 92]]] : []), ...(d > 1 ? [[[42, 20], [55, 23], [62, 33], [58, 56], [42, 60]]] : [])],
    body: rim(t, [[0, 8], [12, 8], [18, 17], [40, 12], [47, 21], [47, 52], [37, 62], [37, 70], [0, 104]])
      + facet(t, 0, 1, [0, 8], [12, 8], [9, 20], [0, 20]) + facet(t, 1, 3, [12, 8], [18, 17], [13, 29], [9, 20]) + facet(t, 0, 1, [18, 17], [40, 12], [34, 24], [13, 29]) + facet(t, 1, 2, [40, 12], [47, 21], [36, 27], [34, 24])
      + facet(t, 3, 4, [0, 20], [9, 20], [13, 29], [0, 36])
      + facet(t, 2, 4, [47, 21], [47, 52], [36, 48], [36, 27]) + facet(t, 3, 5, [47, 52], [37, 62], [27, 58], [36, 48]) + facet(t, 2, 4, [37, 62], [37, 70], [27, 65], [27, 58]) + facet(t, 3, 5, [37, 70], [0, 104], [0, 90], [27, 65])
      + fill(t[6], whole([[0, 36], [13, 29], [34, 24], [36, 27], [36, 48], [27, 58], [27, 65], [0, 90]]))
      + facet(t, 4, 5, [0, 40], [14.6, 32], [32, 27.6], [33, 29], [33, 46.6], [24, 56.6], [24, 63.6], [0, 86])
      + facet(t, 1, 3, [0, 62], [33, 34], [33, 46.6], [30.4, 49.6], [0, 78]) + facet(t, 0, 2, [0, 62], [33, 34], [33, 38], [0, 66])
      + (d > 2 ? crystal(t, 1, 8, 27) : ''),
  }),
  // Bronze: a shield of three chevrons, one over the other.
  (d, t) => ({
    wings: [...(d > 2 ? [[[34, 52], [54, 46], [61, 37], [55, 66], [30, 84]]] : []), ...(d > 1 ? [[[38, 24], [54, 16], [61, 4], [59, 38], [38, 58]]] : [])],
    body: rim(t, [[0, 8], [13, 20], [40, 11], [48, 23], [44, 60], [0, 104]])
      + facet(t, 0, 1, [0, 8], [13, 20], [40, 11], [48, 23], [0, 54]) + facet(t, 1, 2, [0, 15], [13, 26.4], [38, 17], [43, 24], [0, 51])
      + facet(t, 2, 4, [0, 24], [13, 33], [33, 25.6], [0, 47])
      + facet(t, 5, 6, [0, 54], [48, 23], [47.4, 28], [0, 59])
      + facet(t, 0, 1, [0, 59], [47.4, 28], [46.8, 33], [0, 64.6]) + facet(t, 2, 4, [0, 64.6], [46.8, 33], [45.2, 48], [0, 79])
      + facet(t, 5, 6, [0, 79], [45.2, 48], [44.6, 53], [0, 84])
      + facet(t, 1, 2, [0, 84], [44.6, 53], [44, 58.4], [0, 89.6]) + facet(t, 3, 5, [0, 89.6], [44, 58.4], [44, 60], [0, 104])
      + (d > 2 ? crystal(t, 1, 9, 31) : ''),
  }),
  // Silver: a cold hexagon between straight wings.
  (d, t) => {
    const w = d > 1 ? 18 : 14;
    return {
      wings: [...(d > 2 ? [[[24, 70], [46, 64], [58, 52], [50, 78], [18, 98]]] : []), [[24, 44], [50, 34], [62, 18], [57, 52], [24, 78]], ...(d > 1 ? [[[22, 22], [42, 14], [54, 2], [52, 28], [24, 52]]] : [])],
      body: rim(t, [[0, 13], [36, 33], [36, 77], [0, 99]])
        + facet(t, 0, 1, [0, 13], [36, 33], [25, 40], [0, 26]) + facet(t, 1, 3, [36, 33], [36, 77], [25, 71], [25, 40]) + facet(t, 3, 4, [36, 77], [0, 99], [0, 86], [25, 71])
        + facet(t, 2, 3, [0, 26], [25, 40], [0, 56]) + facet(t, 3, 5, [25, 40], [25, 71], [0, 56]) + facet(t, 4, 5, [25, 71], [0, 86], [0, 56])
        + facet(t, '#fff', 0, [0, 31], [w, 56], [0, 56]) + facet(t, 1, 3, [0, 56], [w, 56], [0, 81]) + (d > 1 ? facet(t, '#fff', '#fff', [0, 44], [6.5, 56], [0, 56]) + facet(t, 0, 1, [0, 56], [6.5, 56], [0, 68]) : '')
        + (d > 2 ? crystal(t, 1, 7, 25) : ''),
    };
  },
  // Gold: a crowned shield with spurs, and a prism that throws rays.
  (d, t) => {
    const inner = [[0, 25], [10, 33], [24, 25], [34, 30], [35, 43], [34, 56], [18, 72], [0, 90]];
    return {
      wings: [...(d > 2 ? [[[30, 66], [50, 62], [61, 50], [54, 78], [18, 98]]] : []), ...(d > 1 ? [[[36, 40], [53, 34], [62, 20], [60, 50], [32, 74]]] : [])],
      body: rim(t, [[0, 6], [9, 21], [25, 8], [30, 21], [53, 14], [44, 37], [46, 60], [0, 106]])
        + facet(t, 0, 1, [0, 6], [9, 21], [10, 33], [0, 25]) + facet(t, 1, 2, [9, 21], [25, 8], [24, 25], [10, 33]) + facet(t, 0, 1, [25, 8], [30, 21], [34, 30], [24, 25]) + facet(t, 1, 2, [30, 21], [53, 14], [44, 37], [34, 30])
        + facet(t, 1, 3, [44, 37], [46, 60], [34, 56], [34, 30]) + facet(t, 3, 4, [46, 60], [0, 106], [0, 90], [34, 56])
        + fill(t[4], whole(inner)) + inner.slice(1).map((p, i) => facet(t, i % 2 ? 2 : 3, i % 2 ? 3 : 4, [0, 54], inner[i], p)).join('')
        + rim(t, [[0, 27], [19, 54], [0, 82]], 3.4) + facet(t, 0, 1, [0, 27], [19, 54], [0, 54]) + facet(t, 1, 3, [0, 54], [19, 54], [0, 82]) + facet(t, '#fff', '#fff', [0, 40], [9.5, 54], [0, 54]) + facet(t, 0, 2, [0, 54], [9.5, 54], [0, 69])
        + (d > 2 ? crystal(t, 0, 6.5, 19) : ''),
    };
  },
  // Platinum: a star cut out of one crystal, with fins swept back.
  (d, t) => ({
    wings: [...(d > 2 ? [[[24, 72], [44, 68], [56, 56], [48, 84], [14, 100]]] : []), ...(d > 1 ? [[[30, 50], [51, 42], [62, 27], [58, 62], [26, 82]]] : []), [[26, 28], [45, 19], [59, 3], [56, 40], [30, 60]]],
    body: rim(t, [[0, 17], [28, 15], [37, 33], [31, 73], [0, 102]])
      + facet(t, 2, 3, [0, 17], [28, 15], [37, 33], [0, 54]) + facet(t, 3, 5, [37, 33], [31, 73], [0, 54]) + facet(t, 4, 5, [31, 73], [0, 102], [0, 54])
      + facet(t, 1, 2, [0, 17], [28, 15], [30, 19], [0, 21.6]) + facet(t, 1, 3, [28, 15], [37, 33], [33.4, 34], [27, 20])
      + rim(t, [[0, 2], [12, 39], [47, 54], [14, 68], [0, 106]], 3.4)
      + facet(t, 0, 1, [0, 2], [12, 39], [0, 54]) + facet(t, 1, 2, [12, 39], [47, 54], [0, 54]) + facet(t, 2, 4, [47, 54], [14, 68], [0, 54]) + facet(t, 3, 5, [14, 68], [0, 106], [0, 54])
      + facet(t, '#fff', '#fff', [0, 36], [5, 49], [18, 54], [0, 54]) + facet(t, 1, 1, [0, 54], [18, 54], [5, 59], [0, 72]),
  }),
  // Diamond: a brilliant that holds its light, and blades that float around it.
  (d, t) => ({
    wings: [...(d > 2 ? [[[31, 86], [49, 78], [61, 63], [56, 89], [22, 106]]] : []), [[45, 46], [54, 37], [62, 20], [61, 58], [36, 82]], ...(d > 1 ? [[[31, 13], [44, 9], [54, 1], [54, 24], [45, 35]]] : [])],
    body: rim(t, [[0, 14], [24, 14], [40, 40], [0, 103]])
      + facet(t, 1, 2, [0, 14], [24, 14], [15, 26], [0, 26]) + facet(t, 0, 1, [24, 14], [40, 40], [23, 40], [15, 26]) + facet(t, 0, 2, [0, 26], [15, 26], [23, 40], [0, 40])
      + facet(t, 1, 3, [40, 40], [0, 103], [23, 40]) + facet(t, 2, 4, [23, 40], [0, 103], [10, 40]) + facet(t, 3, 5, [10, 40], [0, 103], [0, 40])
      + facet(t, '#ffd3f4', '#ff7bdc', [0, 55], [10, 40], [23, 40], [0, 71]) + facet(t, '#fff', '#ffc2f0', [0, 26], [10, 40], [0, 55])
      + (d > 2 ? crystal(t, 0, 6.5, 19) : ''),
  }),
  // Stratos: wings with a golden edge, and the zenith over them.
  (d, t) => {
    const arc = [[0, 5], [16, 9], [30, 20], [38, 34], [33, 35], [26, 23.6], [14, 14], [0, 10.6]], star = [[0, 0], [2.6, 6], [9, 8.6], [2.6, 11.2], [0, 19]];
    return {
      back: rim(GILT, arc, 4) + facet(GILT, 1, 2, ...arc.slice(0, 2), ...arc.slice(6)) + facet(GILT, 1, 2, arc[1], arc[2], arc[5], arc[6]) + facet(GILT, 2, 3, arc[2], arc[3], arc[4], arc[5]),
      wings: [...(d > 2 ? [[[18, 78], [37, 77], [51, 67], [44, 91], [17, 99]]] : []), ...(d > 1 ? [[[17, 62], [43, 59], [58, 47], [51, 77], [16, 89]]] : []), [[18, 48], [47, 41], [62, 25], [58, 60], [18, 80]], [[20, 34], [44, 23], [60, 3], [57, 41], [20, 62]]], edges: GILT,
      body: rim(t, [[0, 22], [22, 52], [0, 102]]) + facet(t, 0, 1, [0, 22], [22, 52], [0, 52]) + facet(t, 2, 4, [0, 52], [22, 52], [0, 102])
        + facet(t, '#fff', '#fff', [0, 35], [12, 52], [0, 52]) + facet(t, 1, 2, [0, 52], [12, 52], [0, 79])
        + rim(GILT, star, 3.4) + facet(GILT, '#fff', 0, ...star.slice(0, 3), [0, 8.6]) + facet(GILT, 1, 2, [0, 8.6], ...star.slice(2)),
    };
  },
  // Sovereign: a crown over a blazing stone, with the sun behind it.
  (d, t) => ({
    back: `<g class="crest-rays">${Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12, r = i % 2 ? 62 : 75, p = (q, by) => `${n(MID + Math.sin(a + by) * q)} ${n(60 - Math.cos(a + by) * q)}`; return fill(t[i % 2 ? 3 : 1], `M${p(40, -0.13)}L${p(r, 0)}L${p(40, 0)}z`) + fill(t[i % 2 ? 4 : 2], `M${p(40, 0.13)}L${p(r, 0)}L${p(40, 0)}z`); }).join('')}</g>`,
    wings: [[[14, 84], [35, 82], [48, 73], [41, 98], [8, 110]], [[16, 68], [42, 64], [56, 53], [50, 84], [14, 98]], [[18, 50], [46, 45], [61, 29], [57, 66], [18, 84]], [[18, 34], [44, 27], [59, 7], [57, 46], [22, 68]]], edges: GILT,
    body: rim(t, [[0, 1], [9, 22], [20, 7], [27, 24], [40, 13], [34, 43], [0, 50]])
      + facet(t, 0, 1, [0, 1], [9, 22], [0, 40]) + facet(t, 1, 2, [9, 22], [20, 7], [18, 38], [0, 40]) + facet(t, 0, 1, [20, 7], [27, 24], [18, 38]) + facet(t, 1, 2, [27, 24], [40, 13], [34, 43], [18, 38]) + facet(t, 3, 4, [0, 40], [18, 38], [34, 43], [0, 50])
      + rim(GILT, [[0, 38], [21, 48], [28, 68], [17, 90], [0, 118]]) + facet(GILT, 0, 1, [0, 38], [21, 48], [16, 53], [0, 45]) + facet(GILT, 1, 3, [21, 48], [28, 68], [21.4, 68], [16, 53]) + facet(GILT, 2, 4, [28, 68], [17, 90], [13, 84], [21.4, 68]) + facet(GILT, 1, 3, [17, 90], [0, 118], [0, 93], [13, 84])
      + facet(RUBY, 1, 2, [0, 45], [16, 53], [9.6, 60], [0, 55.6]) + facet(RUBY, 1, 3, [16, 53], [21.4, 68], [12, 68], [9.6, 60]) + facet(RUBY, 3, 5, [21.4, 68], [13, 84], [7.4, 77], [12, 68]) + facet(RUBY, 4, 5, [13, 84], [0, 93], [0, 81], [7.4, 77])
      + facet(RUBY, 0, 1, [0, 55.6], [9.6, 60], [12, 68], [0, 68]) + facet(RUBY, 2, 3, [0, 68], [12, 68], [7.4, 77], [0, 81]),
  }),
];

// Nobody has a rank yet: the empty frame of one, with a shard for each placement race.
const frame = (placed) => `<g fill="none" stroke="currentColor" stroke-linejoin="round"><path stroke-width="4.6" d="${whole([[0, 8], [32, 8], [47, 24], [47, 62], [0, 112]])}"/><path stroke-width="2" opacity=".5" d="${whole([[0, 19], [27.6, 19], [36.6, 28.6], [36.6, 58], [0, 97]])}M${at(-1)([32, 8])}L${at(-1)([27.6, 19])}M${at(1)([32, 8])}L${at(1)([27.6, 19])}M${at(-1)([47, 62])}L${at(-1)([36.6, 58])}M${at(1)([47, 62])}L${at(1)([36.6, 58])}M${at(1)([0, 112])}V97"/></g>
  ${Array.from({ length: PLACEMENTS }, (_, i) => { const x = MID + (i - (PLACEMENTS - 1) / 2) * 17, tall = i === 1 ? 5 : 0; return `<path class="crest-pip" style="--i:${i}" fill="currentColor"${i < placed ? '' : ' opacity=".28"'} d="M${x} ${33 - tall}L${x + 6} ${41 - tall}V${62 + tall}L${x} ${70 + tall}L${x - 6} ${62 + tall}V${41 - tall}z"/>`; }).join('')}`;

// Many crests are on one page, and a colour that runs is found by its name: each crest has names of its own.
let count = 0;

/**
 * The crest of a rank: a stone of the tier, with more blades around it and more crystals at its foot for each division. `rank` null
 * draws an empty frame with a shard for each placement race, of which `placed` are flown.
 */
export function crest(rank, { placed = 0 } = {}) {
  const name = `role="img" aria-label="${rankName(rank)}"`;
  if (rank === null) return `<svg class="crest crest-none" viewBox="0 0 128 128" ${name}>${frame(placed)}</svg>`;
  const tier = tierOf(rank), t = TONES[tier], d = rank === TOP ? 3 : divisionOf(rank), { back = '', wings: blades, edges, body } = BODIES[tier](d, t), light = LIGHT[tier], id = `crest-${++count}`;
  const colors = light ? `<defs><radialGradient id="${id}-tip" gradientUnits="userSpaceOnUse" cx="64" cy="70" r="76"><stop offset=".45" stop-color="${light[0]}" stop-opacity="0"/><stop offset="1" stop-color="${light[0]}" stop-opacity=".95"/></radialGradient>
    <radialGradient id="${id}-aura"><stop offset=".3" stop-color="${light[1]}" stop-opacity=".5"/><stop offset=".62" stop-color="${light[1]}" stop-opacity=".18"/><stop offset="1" stop-color="${light[1]}" stop-opacity="0"/></radialGradient></defs><circle class="crest-aura" cx="64" cy="60" r="96" fill="url(#${id}-aura)"/>` : '';
  return `<svg class="crest crest-${tier}" viewBox="0 0 128 128" ${name}>${colors}${back}${wings(t, blades, edges, light && `${id}-tip`)}<g class="crest-disc">${body}</g>${rank === TOP ? '' : pips(d, t)}</svg>`;
}

// The same crest for a list, where a hundred rows would be thousands of shapes: a picture that every row with that rank shares.
// It has no light around it, and more air for the rays of the last rank.
const pictures = new Map();
export function crestIcon(rank, options) {
  if (rank === null) return crest(rank, options);
  if (!pictures.has(rank)) pictures.set(rank, encodeURIComponent(crest(rank).replace(/<circle class="crest-aura".*?\/>/, '').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(...(rank === TOP ? ['0 0 128 128', '-12 -16 152 152'] : ['', '']))));
  return `<img class="crest crest-${tierOf(rank)}" src="data:image/svg+xml,${pictures.get(rank)}" alt="${rankName(rank)}" width="128" height="128" draggable="false">`;
}

// A sun and a moon, so that nobody has to tell the sides apart by colour.
const MARKS = [
  `<circle cx="16" cy="16" r="7.5"/><path d="${Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4, at = (r, off) => `${(16 + Math.cos(a + off) * r).toFixed(1)} ${(16 + Math.sin(a + off) * r).toFixed(1)}`; return `M${at(9.6, -0.2)}L${at(15.4, 0)} ${at(9.6, 0.2)}z`; }).join('')}"/>`,
  '<path d="M20.5 2.6A13.8 13.8 0 1 0 29.6 21.2 11.4 11.4 0 0 1 20.5 2.6z"/><path d="M25.5 6.2l1.1 3 3 1.1-3 1.1-1.1 3-1.1-3-3-1.1 3-1.1z"/>',
];
export const teamMark = (team) => `<svg class="team-mark" viewBox="0 0 32 32" role="img" aria-label="${TEAMS[team].name}">${MARKS[team]}</svg>`;
