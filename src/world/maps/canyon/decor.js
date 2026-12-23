import { Group, Mesh } from 'three';
import { surface } from '../../../render/surfaces.js';
import { CloudDome } from '../lagoon/sky.js';
import { lightLand } from './daylight.js';
import look from './look.js';
import { mesaTop } from './mesa.js';

// Everything on the map that the player cannot touch.
export function createDecor() {
  const root = new Group(), fx = new Group(), sky = new CloudDome();
  lightLand();
  const mesa = new Mesh(mesaTop(), surface('sandstone'));
  mesa.matrixAutoUpdate = false;
  root.add(sky.root, mesa);
  return {
    root, fx,
    setQuality(q) { sky.setQuality(q); },
    update(dt, time, run, camera, pipeline) {
      sky.bake(pipeline.renderer, look.mood);
      sky.update(camera);
    },
    dispose() { sky.dispose(); },
  };
}
