import { registerPrefab } from '../../prefabs.js';
import { SHOALS, shoal } from './bay.js';
import { galleon } from './galleon.js';
import { crude } from './sdf.js';
import { startCourt, temple } from './ruins.js';
import { bridge, hut, jetty, junk, liftnet, sampan } from './village.js';
import { FAR, MOUNTAIN_PARTS, TEETH, arch, mountainLight, mountainParts, needle, ridge, startRock, tooth } from './karst.js';

const BRIDGE = 54;
const rock = (build, extra) => () => {
  const geometry = build();
  let far = null;
  return { meshes: [{ kind: 'karst', geometry }], geometry, near: FAR, lod: 190, clearance: 16, get far() { return (far ??= [crude(geometry, 3.4)]); }, ...extra };
};

for (const [name, recipe] of Object.entries(TEETH)) registerPrefab(name, rock(() => tooth(recipe)));
registerPrefab('needle', rock(needle));
registerPrefab('gateArch', rock(arch));
registerPrefab('ridge', rock(ridge));
registerPrefab('startRock', rock(startRock, { bare: (p) => Math.hypot(p.x, p.z + 3) < 22 && p.y < 26 }));

for (let i = 0; i < MOUNTAIN_PARTS; i++) registerPrefab(`mountain${i}`, () => {
  const geometry = mountainParts()[i];
  // Racers are inside it for a third of the lap, so on Low even the near walls are coarse.
  return { meshes: [{ kind: 'karst', geometry }], geometry, near: FAR, lod: 150, clearance: 16, get far() { return [mountainLight()[i]]; }, get light() { return { kind: 'karst', geometry: mountainLight()[i] }; } };
});

SHOALS.forEach((box, i) => registerPrefab(`shoal${i}`, () => ({ meshes: [], geometry: shoal(...box) })));

for (const i of [0, 1, 2]) registerPrefab(`hut${i}`, () => hut(i));
for (const i of [0, 1]) registerPrefab(`sampan${i}`, () => sampan(i));
registerPrefab('jetty', jetty);
registerPrefab('liftnet', liftnet);
registerPrefab('junk', junk);
registerPrefab('bridge', () => bridge(BRIDGE));
registerPrefab('galleon', galleon);
registerPrefab('startCourt', startCourt);
registerPrefab('temple', temple);
