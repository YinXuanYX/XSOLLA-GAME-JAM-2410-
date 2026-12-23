import { Group, Mesh } from 'three';
import { surface } from '../../../render/surfaces.js';
import { CloudDome } from '../lagoon/sky.js';
import { Burst } from './burst.js';
import { lightLand } from './daylight.js';
import { farButtes } from './distance.js';
import look from './look.js';
import { mesaTop } from './mesa.js';
import { River } from './river.js';

// Everything on the map that the player cannot touch.
export function createDecor(level) {
  const root = new Group(), fx = new Group(), sky = new CloudDome();
  lightLand();
  const mesa = new Mesh(mesaTop(), surface('sandstone')), river = new River(level), burst = new Burst(level), far = farButtes();
  mesa.matrixAutoUpdate = false;
  root.add(sky.root, mesa, burst.root, ...far);
  fx.add(river.root, burst.fx);
  return {
    root, fx,
    setQuality(q) { sky.setQuality(q); river.setQuality(q); burst.setQuality(q); },
    update(dt, time, run, camera, pipeline) {
      sky.bake(pipeline.renderer, look.mood);
      sky.update(camera);
      river.update(run, camera, pipeline, sky.texture);
      burst.update(run, camera, pipeline);
    },
    dispose() { sky.dispose(); river.dispose(); burst.dispose(); for (const mesh of far) mesh.dispose(); },
  };
}
