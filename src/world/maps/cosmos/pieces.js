import { BufferGeometry } from 'three';
import { registerPrefab } from '../../prefabs.js';
import { HALL } from './hall.js';
import { SHELL, nacelle } from './hull.js';
import { Yard } from './kit.js';
import { ROCKS, rock } from './rocks.js';
import { brokenRing, citadel, clamp, depot, dock, raft, relay, sprintRing } from './stations.js';
import { fighter, shuttle } from './vessels.js';

// Everything solid on the map by name. `room` says from where it can be seen: out in the open, only from outside the
// mothership, or only from inside it. Names with `arch` in them are centred on the flown line by the level.
const of = (room, set) => Object.fromEntries(Object.entries(set).map(([name, draw]) => [name, { room, draw }]));
export const PIECES = {
  ...of('open', { dock, citadel, arch: brokenRing, archSprint: sprintRing, relay, depot, raft, clamp }),
  ...of('shell', { ...SHELL, nacelle }),
  ...of('hall', { ...HALL, parked: (k) => fighter(k, { skids: true }), landed: (k) => shuttle(k, { skids: true }) }),
};
export function build(name, full, detail) {
  const k = new Yard(full, detail), { room, draw } = PIECES[name];
  if (room === 'hall') k.inside(draw); else draw(k);
  return k;
}

// The race server and the bots only need what can be touched. Everything else is drawn by decor.js.
const CLEAR = { relay: 14, depot: 14, raft: 14, clamp: 15 };
for (const name of Object.keys(PIECES)) registerPrefab(`cs_${name}`, () => ({ meshes: [], geometry: build(name, false).collision(), clearance: CLEAR[name] }));
for (const name of Object.keys(ROCKS)) registerPrefab(`cs_${name}`, () => ({ meshes: [], geometry: plainRock(name), clearance: 14 }));
function plainRock(name) {
  const g = rock(name, 7), out = new BufferGeometry();
  return out.setAttribute('position', g.attributes.position).setIndex(g.index);
}
