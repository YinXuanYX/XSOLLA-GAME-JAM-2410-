import { Group, Mesh } from 'three';
import { surface } from '../../../render/surfaces.js';
import { Jungle } from '../lagoon/jungle.js';
import { CloudDome } from '../lagoon/sky.js';
import { Burst } from './burst.js';
import { lightLand } from './daylight.js';
import { farButtes } from './distance.js';
import look from './look.js';
import { mesaTop } from './mesa.js';
import { Planes } from './planes.js';
import { River } from './river.js';
import { Scree, TONE, dress, sow } from './scrub.js';
import { Slot } from './slot.js';

// Everything on the map that the player cannot touch.
export function createDecor(level) {
  lightLand();
  const root = new Group(), fx = new Group(), sky = new CloudDome(), mesa = new Mesh(mesaTop(), surface('sandstone')), far = farButtes();
  const river = new River(level), burst = new Burst(level), planes = new Planes(level), slot = new Slot(level), scree = new Scree(sow().stones), parts = [sky, river, burst, planes, slot, scree];
  let jungle = null, light = false, shadow = null;
  mesa.matrixAutoUpdate = false;
  root.add(sky.root, mesa, burst.root, planes.root, scree.root, ...far);
  fx.add(river.root, slot.fx, burst.fx, planes.fx);
  return {
    root, fx,
    setQuality(q) {
      light = q.light;
      if (!light && !jungle) { jungle = new Jungle(sow().plants, { tone: TONE, dress, rooms: false }); root.add(jungle.root); }
      if (jungle) { jungle.root.visible = !light; if (!light) jungle.setQuality(q); }
      for (const part of parts) part.setQuality(q);
    },
    update(dt, time, run, camera, pipeline) {
      sky.bake(pipeline.renderer, look.mood);
      sky.update(camera);
      river.update(run, camera, pipeline, sky.texture);
      burst.update(run, camera, pipeline);
      planes.update(run, camera, pipeline, time);
      slot.update(run, camera, pipeline, time);
      scree.update(camera);
      if (light) return;
      if (pipeline.quality.shadow) { shadow ??= pipeline.sun.shadow.clone(); shadow.camera.copy(pipeline.sun.shadow.camera); shadow.updateMatrices(pipeline.sun); }
      jungle.update(camera, pipeline.quality.shadow ? shadow.getFrustum() : null);
    },
    dispose() {
      for (const part of parts) part.dispose();
      jungle?.dispose();
      for (const mesh of far) mesh.dispose();
    },
  };
}
