import { registerPrefab } from '../../prefabs.js';
import { ROOMS, join } from './rooms.js';

// The race server and the bots only need what can be touched. Everything you see is drawn by decor.js.
for (const name of Object.keys(ROOMS)) registerPrefab(`hs_${name}`, () => ({ meshes: [], geometry: join(name, false).collision() }));
