import { registerPrefab } from '../../prefabs.js';
import { chunk, chunksOf } from './land.js';
import { balloon, camp } from './craft.js';
import { damPrefab } from './dam.js';
import { NEAR } from './lite.js';
import { portal } from './portal.js';
import { STONES } from './stone.js';

// The land itself, a piece for every stretch of canyon.
export const LAND = ['gorge', 'wash'].flatMap((name) => Array.from({ length: chunksOf(name) }, (_, i) => ({ name: `${name}${i}`, sheet: name, i })));
for (const { name, sheet, i } of LAND) registerPrefab(name, () => {
  const geometry = chunk(sheet, i);
  return { meshes: [{ kind: 'sandstone', geometry }], geometry, lod: 230, near: NEAR, get far() { return [chunk(sheet, i, 2)]; } };
});

for (const [name, build] of Object.entries(STONES)) registerPrefab(name, () => Object.assign(build(), { near: NEAR }));
registerPrefab('dam', damPrefab);
registerPrefab('camp', camp);
registerPrefab('portal', () => Object.assign(portal(), { near: NEAR }));
for (const i of [0, 1, 2]) registerPrefab(`balloon${i}`, () => balloon(i));
