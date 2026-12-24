import { BoxGeometry, CylinderGeometry, LatheGeometry, Shape, ShapeGeometry, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../../../core/noise.js';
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
export function terrace() {
  const end = new Shape(stands.map(([r, y]) => new Vector2(r, y)));
  return mergeGeometries([tier(stands, 100), ...[gap, Math.PI - gap].map(a =>
    new ShapeGeometry(end).rotateY(a - Math.PI / 2))]);
}

const solid = (name, build) => registerPrefab(name, () => ({ geometry: build(), meshes: [] }));
solid('pearlPalace', () => lathe(palace, 12));
solid('seaWall', () => new BoxGeometry(620, 300, 16));
function mesa() {
  const g = lathe([[36,-185],[31,-62],[24,-39],[27,-27],[19,-11],[20,-6],[14,-2],[10,1],[0,2]], 19);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(x, z), k = 1 + .13 * Math.cos(a * 5) + .07 * Math.sin(a * 8 + y * .16);
    p.setXYZ(i, x * k, y + 2.1 * Math.sin(x * .33 + z * .18), z * k);
  }
  g.computeVertexNormals();
  return g;
}
solid('reefMesa', mesa);
solid('reefRidge', () => {
  const rock = mesa(), random = rng(619), ridge = [];
  for (const side of [-1,1]) for (let i = 0; i < 20; i++) {
    const r = random.range(1.3,2.7);
    ridge.push(rock.clone().scale(r,random.range(.9,1.6),r)
      .translate(side * random.range(165,275), random.range(-152,-45), -570-i*17));
  }
  return mergeGeometries(ridge);
});
solid('tideRoad', () => new BoxGeometry(540,4,19).translate(0,-2,0));
solid('outerPalace', () => lathe(palace, 12));
solid('tideWheel', () => new TorusGeometry(42, 4, 8, 48));
solid('pitTerrace', terrace);
solid('pitFloor', () => new CylinderGeometry(169, 169, 40, 64).translate(0, -20, 0));
solid('pitSpear', () => mergeGeometries([
  new CylinderGeometry(2, 5, 103, 8).translate(0, 3.5, 0),
  new CylinderGeometry(0, 5, 29, 8).translate(0, 69.5, 0),
  ...[-12, 12].map(x => new CylinderGeometry(0, 4, 26, 8).translate(x, 52, 0)),
]));

const world = (name, x, y, z, yaw = 0) => [name, null, 0, 0, { world: [x, y, z], yaw, fixed: true }];
// Keep the distant city solid even when a blast launches a racer off the route.
export function outskirts(track) {
  const random = rng(23170), props = [world('reefRidge', 0, 0, 0)];
  for (let row = 0; row < 3; row++) for (const side of [-1, 1]) {
    for (let s = 0; s < 795; s += 55 + row * 23) {
      const p = track.at(s);
      p.x += side * (132 + row * 87 + random.range(-23,23));
      p.z += random.range(-21,21);
      const scale = random.range(.68,1.35) + .12 * row;
      p.y = Math.min(-61*scale, p.y + random.range(-67,87));
      props.push(['outerPalace', null, 0, 0, { world: p.toArray(), scale, fixed: true }]);
    }
  }
  for (const s of [65,168,264,467,570]) props.push(world('tideRoad', ...track.place(s,0,-38).toArray()));
  return props;
}
export const cityProps = [
  world('seaWall', 0, -155, 94),
  ...Array.from({ length: 9 }, (_, i) => [-1, 1].map(side => {
    const s = 550 + i * 43 + side * 9, inner = i % 3 === 1;
    return ['reefMesa', s, side * (inner ? 48 : 83 + 12 * Math.sin(i)), inner ? -32 : 12 + side * 31 * Math.sin(i * 2),
      { fixed: true, yaw: i * 1.8 + side, scale: inner ? .81 : 1.3 }];
  })).flat(),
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
