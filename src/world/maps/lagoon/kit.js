import { registerPrefab } from '../../prefabs.js';
import { SHOALS, shoal } from './bay.js';
import { galleon } from './galleon.js';
import { crude } from './sdf.js';
import { startCourt, summit, temple } from './ruins.js';
import { bridge, hut, banner, jetty, junk, liftnet, market, sampan } from './village.js';
import { FAR, MOUNTAIN_PARTS, TEETH, arch, mountainLight, mountainParts, needle, ridge, span, startRock, throne, tooth } from './karst.js';

const BRIDGE = 54;
const rock = (build, extra) => () => {
  const geometry = build();
  let far = null;
  return { meshes: [{ kind: 'karst', geometry }], geometry, near: FAR, lod: 190, clearance: 16, get far() { return (far ??= [crude(geometry, 3.4)]); }, ...extra };
};

for (const [name, recipe] of Object.entries(TEETH)) registerPrefab(name, rock(() => tooth(recipe)));
registerPrefab('needle', rock(needle, { bare: (p) => Math.hypot(p.x, p.y - 30) < 27 && Math.abs(p.z) < 24 }));
registerPrefab('gateArch', rock(arch, { bare: (p) => Math.abs(p.x) < 38 && p.y < 57 }));
registerPrefab('ridge', rock(ridge));
registerPrefab('span', rock(span, { bare: (p) => Math.abs(p.x) < 36 && p.y < 26 }));
registerPrefab('throne', rock(throne, { bare: (p) => Math.hypot(p.x, p.z) < 24 && p.y > 29 }));
registerPrefab('startRock', rock(startRock, { bare: (p) => Math.hypot(p.x, p.z + 3) < 22 && p.y < 26 }));

for (let i = 0; i < MOUNTAIN_PARTS; i++) registerPrefab(`mountain${i}`, () => {
  const geometry = mountainParts()[i];
  // Racers are inside it for a third of the lap, so on Low even the near walls are coarse.
  return { meshes: [{ kind: 'karst', geometry }], geometry, near: FAR, lod: 150, clearance: 16, get far() { return [mountainLight()[i]]; }, get light() { return { kind: 'karst', geometry: mountainLight()[i] }; } };
});

SHOALS.forEach((box, i) => registerPrefab(`shoal${i}`, () => ({ meshes: [], geometry: shoal(...box) })));

for (const i of [0, 1, 2]) registerPrefab(`hut${i}`, () => hut(i));
for (const i of [0, 1]) registerPrefab(`sampan${i}`, () => sampan(i));
for (const i of [0, 1, 2]) registerPrefab(`market${i}`, () => market(i));
registerPrefab('jetty', jetty);
registerPrefab('liftnet', liftnet);
registerPrefab('banner', banner);
registerPrefab('junk', junk);
registerPrefab('bridge', () => bridge(BRIDGE));
registerPrefab('galleon', galleon);
registerPrefab('startCourt', startCourt);
registerPrefab('temple', temple);
registerPrefab('summit', summit);
