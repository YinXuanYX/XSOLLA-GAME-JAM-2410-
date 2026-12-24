import { PLACEMENTS, TEAMS, TOP, divisionOf, rankName, tierOf } from '../net/ranked.js';

// Light over shade, like the medals. `deep` is for what is drawn on the disc.
const TONES = [
  { light: '#cdd3de', mid: '#98a1b2', dark: '#5f697c', deep: '#2c323f' },
  { light: '#f0b48b', mid: '#cf8252', dark: '#96552f', deep: '#5d3018' },
  { light: '#ffffff', mid: '#cfd9e6', dark: '#8fa0b6', deep: '#465569' },
  { light: '#ffe7b0', mid: '#ffc66b', dark: '#cf8a2e', deep: '#73450d' },
  { light: '#e2fff7', mid: '#86ead2', dark: '#35a596', deep: '#0f5450' },
  { light: '#f1ecff', mid: '#b9a9ff', dark: '#7a62ea', deep: '#33238f' },
  { light: '#f2fbff', mid: '#8fd8ff', dark: '#3a93ee', deep: '#123f86' },
  { light: '#fffaf0', mid: '#ffd98c', dark: '#ff7d52', deep: '#7c1230' },
];
/** The bright tone of a tier, for bars and words. White while there is none. */
export const rankTone = (rank) => (rank === null ? '#ffffff' : TONES[tierOf(rank)].mid);

// Upper and lower half of each feather on the right side, from the lowest up. A tier shows as many as it has earned.
const FEATHERS = [
  ['M121 79C137 78 152 74 166 64 152 71 138 74 120 72z', 'M117 87C138 88 158 82 166 64 152 74 137 78 121 79z'],
  ['M124 68C144 66 166 59 183 45 164 55 144 60 125 60z', 'M121 79C144 76 172 68 183 45 166 59 144 66 124 68z'],
  ['M124 55C146 51 172 41 194 22 169 36 146 44 122 47z', 'M125 66C150 62 182 50 194 22 172 41 146 51 124 55z'],
  ['M118 42C138 34 160 21 178 2 156 16 136 26 113 34z', 'M122 52C146 44 172 28 178 2 160 21 138 34 118 42z'],
];
const COUNT = [0, 1, 2, 3, 3, 3, 4, 4];
const path = (color, d) => `<path fill="${color}" d="${d}"/>`;
const both = (art) => `${art}<g transform="matrix(-1 0 0 1 200 0)">${art}</g>`;

// What sits over or under the disc and tells the tiers with three feathers apart.
const EXTRA = {
  0: (t) => both(path(t.dark, 'M122 66L142 60 136 74 122 78z') + path(t.light, 'M122 66L142 60 138 66 122 71z')),
  4: (t) => path(t.dark, 'M100 12L109 28 100 34 91 28z') + path(t.light, 'M100 12L100 34 91 28z'),
  5: (t) => path(t.dark, 'M100 4L113 18 100 36 87 18z') + path(t.light, 'M100 4L100 36 87 18z') + path(t.mid, 'M87 18H113L100 24z'),
  6: (t) => `<path fill="none" stroke="${t.light}" stroke-width="3.5" d="M66 30A44 44 0 0 1 134 30"/>` + path(t.mid, 'M100 6L106 17 100 22 94 17z') + path(t.light, 'M100 6V22L94 17z'),
  7: (t) => path(t.dark, 'M72 22L84 32 100 6 116 32 128 22 122 44H78z') + path(t.mid, 'M72 22L84 32 100 6V44H78z') + path(t.light, 'M100 6L84 32 88 36 100 18z'),
};

// The division in the way the rest of the game counts: slanted bars.
const bars = (count, color, on = count) => Array.from({ length: count }, (_, i) => { const x = 100 + (i - (count - 1) / 2) * 11; return `<path fill="${color}"${i < on ? '' : ' opacity=".28"'} d="M${x - 1.2} 51H${x + 6.4}L${x + 1.2} 77H${x - 6.4}z"/>`; }).join('');
const star = (color) => { const at = (i, r) => { const a = (i * Math.PI) / 5 - Math.PI / 2; return `${(100 + Math.cos(a) * r).toFixed(1)} ${(65 + Math.sin(a) * r).toFixed(1)}`; }; return `<path fill="${color}" d="M${Array.from({ length: 10 }, (_, i) => at(i, i % 2 ? 7.4 : 17)).join('L')}z"/>`; };

/**
 * The crest of a rank: a disc on wings that grow with the tier, and a bar for each division. `rank` null draws an empty one
 * with a bar for each placement race, of which `placed` are flown.
 */
export function crest(rank, { placed = 0 } = {}) {
  const name = `role="img" aria-label="${rankName(rank)}"`;
  if (rank === null) {
    return `<svg class="crest crest-none" viewBox="0 0 200 104" ${name}><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" opacity=".75"><circle cx="100" cy="64" r="28"/>
      ${both('<path d="M127 56C150 52 174 42 194 24 184 52 158 68 127 71"/>')}</g>${bars(PLACEMENTS, 'currentColor', placed)}</svg>`;
  }
  const tier = tierOf(rank), t = TONES[tier], wings = FEATHERS.slice(0, COUNT[tier]).map(([up, down], i) => `<g class="crest-feather" style="--i:${i}">${path(t.light, up)}${path(t.dark, down)}</g>`).join('');
  return `<svg class="crest crest-${tier}" viewBox="0 0 200 104" ${name}>
    ${both(wings)}${EXTRA[tier]?.(t) ?? ''}
    <g class="crest-disc"><circle cx="100" cy="64" r="31" fill="${t.dark}"/>${path(t.light, 'M78.1 85.9A31 31 0 0 1 121.9 42.1z')}<circle cx="100" cy="64" r="27.5" fill="${t.mid}"/>
      <circle cx="100" cy="64" r="22.5" fill="${t.light}"/>${path(t.mid, 'M115.9 48.1A22.5 22.5 0 0 1 84.1 79.9z')}${rank === TOP ? star(t.deep) : bars(divisionOf(rank), t.deep)}</g></svg>`;
}

// A sun and a moon, so that nobody has to tell the sides apart by colour.
const MARKS = [
  `<circle cx="16" cy="16" r="7.5"/><path d="${Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4, at = (r, off) => `${(16 + Math.cos(a + off) * r).toFixed(1)} ${(16 + Math.sin(a + off) * r).toFixed(1)}`; return `M${at(9.6, -0.2)}L${at(15.4, 0)} ${at(9.6, 0.2)}z`; }).join('')}"/>`,
  '<path d="M20.5 2.6A13.8 13.8 0 1 0 29.6 21.2 11.4 11.4 0 0 1 20.5 2.6z"/><path d="M25.5 6.2l1.1 3 3 1.1-3 1.1-1.1 3-1.1-3-3-1.1 3-1.1z"/>',
];
export const teamMark = (team) => `<svg class="team-mark" viewBox="0 0 32 32" role="img" aria-label="${TEAMS[team].name}">${MARKS[team]}</svg>`;
