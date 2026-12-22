import { Group } from 'three';
import look from './look.js';
import { chartTexture, drawChart } from './chart.js';
import { seafloor } from './seafloor.js';
import { CloudDome } from './sky.js';
import { Water } from './water.js';
import { Jungle } from './jungle.js';
import { Jets, Spray } from './engine.js';
import { Falls } from './falls.js';
import { Rides } from './rides.js';
import { Horizon } from './distance.js';

// Everything the player cannot touch: sea, sky, plants, falls and animals.
export function createDecor(level) {
  const root = new Group(), fx = new Group(), chart = drawChart(level);
  const floor = seafloor(chart), sky = new CloudDome(), water = new Water(chartTexture(chart, look.mood.sunDir)), jungle = new Jungle(level, []);
  const spray = new Spray(), jets = new Jets(level), rides = new Rides(level), falls = new Falls(level), horizon = new Horizon();
  let shadow = null;
  root.add(floor, sky.root, jungle.root, rides.root, horizon.root);
  fx.add(water.mesh, spray.root, jets.root, rides.fx, falls.root);
  return {
    root, fx,
    setQuality(q) {
      sky.setQuality(q);
      water.setQuality(q);
      for (const part of [jungle, spray, jets, rides, falls, horizon]) part.setQuality(q);
      floor.visible = !q.light;
    },
    update(dt, time, run, camera, pipeline) {
      if (camera.position.y < 0.7) { camera.position.y = 0.7; camera.updateMatrixWorld(); }
      sky.bake(pipeline.renderer, look.mood);
      sky.update(camera);
      water.update(camera, pipeline, sky.texture);
      if (pipeline.quality.shadow) { shadow ??= pipeline.sun.shadow.clone(); shadow.camera.copy(pipeline.sun.shadow.camera); shadow.updateMatrices(pipeline.sun); }
      spray.update(dt, run);
      jets.update(run, camera.position);
      rides.update(run, camera.position);
      falls.update(camera.position, pipeline);
      jungle.update(camera, pipeline.quality.shadow ? shadow.getFrustum() : null);
    },
    dispose() {
      for (const mesh of floor.children) mesh.geometry.dispose();
      sky.dispose();
      water.dispose();
      for (const part of [jungle, spray, jets, rides, falls, horizon]) part.dispose();
    },
  };
}
