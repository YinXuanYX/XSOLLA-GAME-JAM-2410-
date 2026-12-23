import { CylinderGeometry, LatheGeometry, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { registerPrefab } from '../../prefabs.js';

// These profiles describe both the hook surfaces and the masonry. City adds the
// goldwork, running lights, spectators and finials entirely on the client.
export const palace = [
  [24,-176], [18,-70], [19,-24], [14,-12], [14,3], [19,7], [19,10],
  [13,12], [12,24], [14,25], [14,27], [12,28], [10,34], [5,39], [2,40], [0,54],
];
export const stands = [[168,-64], [168,-27], [177,-27], [197,2], [203,2],
  [203,11], [230,43], [242,43], [242,59], [254,59], [258,-84]];
export const gap = 0.30;
export const lathe = (profile, sides, start, span) =>
  new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides, start, span);
export const tier = (profile, sides) => lathe(profile, sides, gap, Math.PI - 2 * gap);

const solid = (name, build) => registerPrefab(name, () => ({ geometry: build(), meshes: [] }));
solid('pearlPalace', () => lathe(palace, 12));
solid('tideWheel', () => new TorusGeometry(42, 4, 8, 48));
solid('pitTerrace', () => tier(stands, 48));
solid('pitFloor', () => new CylinderGeometry(169, 169, 40, 64).translate(0, -20, 0));
solid('pitSpear', () => mergeGeometries([
  new CylinderGeometry(2, 5, 103, 8).translate(0, 3.5, 0),
  new CylinderGeometry(0, 5, 29, 8).translate(0, 69.5, 0),
  ...[-12, 12].map(x => new CylinderGeometry(0, 4, 26, 8).translate(x, 52, 0)),
]));

const world = (name, x, y, z, yaw = 0) => [name, null, 0, 0, { world: [x, y, z], yaw, fixed: true }];
export const cityProps = [
  ...[76, 388, 727, 925, 1435].map((s, i) =>
    ['tideWheel', s, 0, 5, { fixed: true, frame: false, scale: i >= 3 ? 1.21 : 1 }]),
  ...[18, 123, 210, 309, 424, 521, 613, 689, 795].flatMap((s, i) =>
    [-1, 1].map(side => ['pearlPalace', s + side * (i % 3) * 12, side * (56 + (i % 3) * 8),
      -8 + side * (i % 2 ? 19 : -17), { fixed: true, scale: 0.84 + (i % 4) * 0.12 }])),
  world('pitFloor', 0, -264, -1120),
  world('pitTerrace', 0, -224, -1120),
  world('pitTerrace', 0, -224, -1120, Math.PI),
  ...[-1, 1].flatMap(side => [-148, 0, 148].map(z =>
    world('pitSpear', side * (z ? 59 : 94), -224, -1120 + z, -side * 0.41))),
];
