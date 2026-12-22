import { registerPrefab } from './prefabs.js';
import { createAirship, createColossus } from './setpieces.js';

// Set pieces with a collider join the prefab library so the player can hook and land on them.
export function mergeSetpieces() {
  registerPrefab('colossus', () => {
    const { geometry, collider } = createColossus();
    return { meshes: [{ kind: 'statue', geometry }], geometry: collider };
  });
  registerPrefab('airship', () => ({ meshes: [], geometry: createAirship().collider, build: createAirship }));
}
