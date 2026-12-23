import { registerPrefab } from '../../prefabs.js';
import { BODY } from './body.js';
import { Mason } from './mason.js';
import { meridian, orrery } from './orrery.js';
import { circles } from './route.js';
import { BELL_AT, bell, belfry, finish, glassSolid, hourglass, start } from './stage.js';
import { HANDS, solid } from './tower.js';
import { rockProps, townProps } from './town.js';

// What you can touch, as plain as it can be. The decor draws all of it in full, so the race server never has to.
const touch = (build) => () => { const k = new Mason(false); build(k); return { meshes: [], geometry: k.collision() }; };
const once = {
  hf_tower: () => ({ meshes: [], geometry: solid(HANDS.map((h) => h.center[1])) }),
  // The globes and the brass that holds them.
  hf_orrery: touch((k) => {
    orrery(k, 1);
    for (const [name, { center: [x, y, z] }] of Object.entries(circles)) k.at(x, y, z, 0, (q) => {
      const r = BODY[name];
      if (name !== 'sun') meridian(q, r, 1);
      q.turned(Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r]; }), 24, { solid: true });
    });
  }),
  hf_start: touch((k) => start(k, 1)),
  hf_finish: touch((k) => finish(k, 1)),
  hf_glass: touch((k) => { hourglass(k, 1); glassSolid(k); }),
  hf_belfry: touch((k) => { belfry(k, 1); k.at(BELL_AT.p.x, BELL_AT.p.y + BELL_AT.high, BELL_AT.p.z, BELL_AT.yaw, (q) => bell(q)); }),
};
for (const [name, build] of Object.entries(once)) registerPrefab(name, build);

export const props = () => [...Object.keys(once).map((name) => [name, 0, 0, 0, { world: [0, 0, 0], fixed: true, frame: false }]), ...townProps(), ...rockProps];
