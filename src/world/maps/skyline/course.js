import { beat } from '../beat.js';

// Placeholder route. The map's builder replaces this file.
export default {
  id: 5, name: 'Neon Meridian', biome: 'neon', endless: false, race: true, whale: false,
  tagline: 'Rooftop to rooftop, above the smog.',
  path: [[0, 3, 0], [0, 10, -95], [0, 14, -300], [0, 14, -600], [0, 20, -900]],
  lanterns: beat(62, 860, 71),
  gates: [{ s: 235 }, { s: 470 }, { s: 700 }, { s: -14, finish: true, radius: 21 }],
  props: [['plateau', 0, 0, -4.4], ['island7', 9999, 0, -34, { yaw: 0.2, scale: 1.15, ahead: 84 }]],
  medals: { author: 40, gold: 46, silver: 58, bronze: 80 },
};
