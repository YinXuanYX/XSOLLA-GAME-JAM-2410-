import { CylinderGeometry, TorusGeometry, OctahedronGeometry } from 'three';
import { registerPrefab } from '../../prefabs.js';
import { join } from '../../shapes.js';
import { Track } from '../../track.js';
import { beat } from '../beat.js';
import { path } from './path.js';
import { cityProps, outskirts } from './architecture.js';
import { caveProps } from './cavern.js';
import { guardians } from './guardians.js';

const track = new Track(path);
registerPrefab('tideGuardians', guardians);
function inlaid(stone, trim) {
  return { geometry: stone, meshes: [{ kind: 'marble', geometry: stone }, { kind: 'gold', geometry: join(trim) }] };
}
const band = (r, y, width) => new TorusGeometry(r, width, 6, 48).rotateX(Math.PI / 2).translate(0, y, 0);
registerPrefab('pearlQuay', () => inlaid(
  new CylinderGeometry(20, 12, 18, 48).translate(0, -9, 0),
  [band(19.7, 0, 0.28), band(16, 0, 0.12), band(14, 0, 0.08), band(18, -5, 0.6)],
));
registerPrefab('sunNeedle', () => inlaid(
  new CylinderGeometry(4, 18, 410, 12).translate(0, -205, 0),
  [band(4, 0, 0.6), band(4.6, -9, 0.35), band(5.5, -24, 0.85),
    new OctahedronGeometry(4).scale(1, 4, 1).translate(0, 12, 0)],
));

export default {
  id: 10, slot: '10b', name: 'Atlantis', biome: 'atlantis', race: true, endless: false,
  tagline: 'Dive through the fighting pits. Race the tide to daylight.',
  waterline: 0, deathY: -311, path, birds: 0, whale: false, mist: false,
  cityEntry: 76, waymarksUntil: 1180,
  clash: { center: [0, -207, -1120], trigger: 995, lead: 1144, delay: 1, speed: 205, radius: 560, recoilSpeed: 520 },
  rides: Array.from({ length: 6 }, (_, i) => i === 5 ? {
    name: 'Manta ray', from: 1500, to: 2520, r: 12, u: 12,
    speed: 36, every: 30, phase: 13.5, seconds: 1.35, hookBoost: 40,
  } : ({
    name: 'Manta ray', from: 8, to: 760, r: i % 2 ? 20 : -20, u: 15 + (i % 3) * 4,
    speed: 48, every: 17, phase: 1.4 + i * 17 / 6, seconds: 1.35, hookBoost: 40,
  })),
  lanterns: beat(60, 3520, 59, { r: 9 }),
  gates: [205, 424, 642, 884, 1230, 1390, 1580, 1790, 2024, 2210, 2440, 2640, 2860, 3088, 3250]
    .map((s) => ({ s, radius: 20 })).concat({ s: -14, radius: 22, finish: true }),
  currents: [
    { from: 638, to: 1090, speed: 64, radius: 36, show: 0 },
    { from: 1510, to: 1720, speed: 94, radius: 32, show: 22 },
    { from: 1860, to: 2060, speed: 94, radius: 32, show: 22 },
    { from: 2240, to: 2460, speed: 94, radius: 32, show: 22 },
    { from: 2520, to: 3100, speed: 84, radius: 42, show: 0 },
  ],
  relics: [320, 560, 850, 1300, 1540, 1910, 2270, 2550, 2840, 3180],
  hints: [
    { s: 0, text: 'Hook a <b>glowing manta ray</b> for a speed boost.' },
    { s: 720, text: 'Pass the <b>gladiators</b> before they clash to ride the blast.' },
    { s: 1320, text: 'Ride the <b>glowing currents</b> for extra speed in the caves.' },
    { s: 2530, text: 'Ride the rising current. <b>Aim high</b> to break the surface.' },
  ],
  props: [
    ['pearlQuay', 0, 0, -1.6, { fixed: true }],
    ...cityProps, ...outskirts(track), ...caveProps(track),
    ...[2650, 2790, 2930, 3070, 3210, 3350].flatMap((s, i) => [-1, 1].map((side) =>
      ['sunNeedle', s, side * (46 + 8 * (i % 2)), 28 + 10 * side, { fixed: true }])),
    ...Array.from({ length: 15 }, (_, i) => {
      const side = i % 2 ? -1 : 1;
      return ['stack' + (1 + i % 3), null, 0, 0, {
        world: [side * (165 + 58 * Math.sin(i * 1.9)), 18 + 56 * Math.sin(i * 2.4), -2670 - 56 * i],
        scale: 2.6 + Math.cos(i * 2), yaw: i, fixed: true,
      }];
    }),
    ['tideGuardians', 3453, 0, -59, { fixed: true }],
    ['greatArch', track.length - 14, 0, -18, { fixed: true, frame: true }],
  ],
  medals: { author: 45, gold: 51, silver: 64, bronze: 90 },
};
