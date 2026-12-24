import { MOODS } from '../../render/atmosphere.js';
import { PALETTES, registerSurface } from '../../render/surfaces.js';
import { registerLight } from '../../render/light.js';
import { Drift } from '../scenery.js';
import skyline from './skyline/look.js';
import caldera from './caldera/look.js';
import lagoon from './lagoon/look.js';
import cosmos from './cosmos/look.js';
import canyon from './canyon/look.js';
import hourfall from './hourfall/look.js';
import house from './house/look.js';
import atlantis from './atlantis/look.js';
import candy from './candy/look.js';

// How each race map looks, by biome. Importing this files its sky, colours, weather and surfaces with the renderer.
export const LOOKS = { neon: skyline, ember: caldera, tide: lagoon, cosmos, gorge: canyon, atlantis, candy, clock: hourfall, home: house };

for (const [biome, look] of Object.entries(LOOKS)) {
  MOODS[biome] = look.mood;
  PALETTES[biome] = look.palette;
  if (look.drift) Drift.KINDS[biome] = look.drift;
  for (const [kind, recipe] of Object.entries(look.surfaces ?? {})) {
    registerSurface(kind, recipe);
    if (recipe.light) registerLight(kind, recipe.light, recipe);
  }
}
