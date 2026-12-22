import { registerPrefab } from '../../prefabs.js';
import { SHOALS, shoal } from './bay.js';
import { TEETH, arch, mountainParts, needle, startRock, tooth } from './karst.js';

const rock = (build, extra) => () => {
  const geometry = build();
  return { meshes: [{ kind: 'karst', geometry }], geometry, coarse: 3.6, clearance: 16, ...extra };
};

for (const [name, recipe] of Object.entries(TEETH)) registerPrefab(name, rock(() => tooth(recipe)));
registerPrefab('needle', rock(needle));
registerPrefab('gateArch', rock(arch));
registerPrefab('startRock', rock(startRock, { bare: (p) => Math.hypot(p.x, p.z + 3) < 22 && p.y < 26 }));

export const MOUNTAIN_PARTS = 6;
for (let i = 0; i < MOUNTAIN_PARTS; i++) registerPrefab(`mountain${i}`, rock(() => mountainParts()[i], { coarse: 4.4 }));

SHOALS.forEach((box, i) => registerPrefab(`shoal${i}`, () => ({ meshes: [], geometry: shoal(...box) })));
