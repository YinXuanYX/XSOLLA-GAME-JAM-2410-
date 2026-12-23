import { Group } from 'three';
import look from './look.js';
import { chartTexture, drawChart, lightChart, sampleChart } from './chart.js';
import { Horizon } from './distance.js';
import { Jets, Spray } from './engine.js';
import { Falls } from './falls.js';
import { Jungle, sow } from './jungle.js';
import { Life } from './life.js';
import { Lite } from './lite.js';
import { Rides } from './rides.js';
import { seafloor } from './seafloor.js';
import { Flotsam, beachPlants, figCrown } from './shore.js';
import { CloudDome } from './sky.js';
import { Water } from './water.js';
import { made } from '../../../core/made.js';

// Everything the player cannot touch: sea, sky, plants, falls and animals.
// Low and the rest share almost nothing here, so each side is only built when it is first asked for.
export function createDecor(level) {
  const root = new Group(), fx = new Group(), chart = made('bay chart', () => drawChart(level)), lit = made('bay light', () => lightChart(chart, look.mood.sunDir));
  const sky = new CloudDome(), spray = new Spray(), jets = new Jets(level), rides = new Rides(level), falls = new Falls(level), life = new Life(), shared = [sky, spray, jets, rides, falls, life];
  root.add(sky.root, rides.root, life.root);
  fx.add(spray.root, jets.root, rides.fx, falls.root, life.fx);
  let full = null, lite = null, shadow = null, light = false;
  const planted = () => made('bay plants', () => sow(level.placements, [...beachPlants(), ...figCrown()]));

  const build = () => {
    const floor = seafloor(chart), water = new Water(chartTexture(chart, lit)), horizon = new Horizon(), jungle = new Jungle([...planted(), ...sow(horizon.planted)]), flotsam = new Flotsam(), near = new Group();
    near.add(floor, jungle.root, horizon.root, flotsam.root);
    root.add(near);
    fx.add(water.mesh);
    return { floor, water, jungle, horizon, flotsam, near };
  };

  return {
    root, fx,
    setQuality(q) {
      light = q.light;
      if (light && !lite) { lite = new Lite(level, chart, lit, planted); root.add(lite.root); fx.add(lite.fx); }
      if (!light && !full) full = build();
      if (lite) lite.root.visible = lite.fx.visible = light;
      if (full) full.near.visible = full.water.mesh.visible = !light;
      for (const part of shared) part.setQuality(q);
      if (light) lite.setQuality(q); else for (const part of [full.water, full.jungle]) part.setQuality(q);
    },
    update(dt, time, run, camera, pipeline) {
      const eye = camera.position;
      if (eye.y < 0.7) { eye.y = 0.7; camera.updateMatrixWorld(); }
      sky.bake(pipeline.renderer, look.mood);
      sky.update(camera);
      spray.update(dt, run, sampleChart(chart, chart.depth, run.flight.position.x, run.flight.position.z));
      jets.update(run, eye);
      rides.update(run, eye);
      falls.update(eye, pipeline);
      life.update(eye);
      if (light) return lite.update(eye);
      full.water.update(camera, pipeline, sky.texture, spray);
      if (pipeline.quality.shadow) { shadow ??= pipeline.sun.shadow.clone(); shadow.camera.copy(pipeline.sun.shadow.camera); shadow.updateMatrices(pipeline.sun); }
      full.horizon.update(full.jungle.update(camera, pipeline.quality.shadow ? shadow.getFrustum() : null));
    },
    dispose() {
      for (const part of shared) part.dispose();
      lite?.dispose();
      if (!full) return;
      for (const mesh of full.floor.children) mesh.geometry.dispose();
      for (const part of [full.water, full.jungle, full.horizon, full.flotsam]) part.dispose();
    },
  };
}
