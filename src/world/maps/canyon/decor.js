import { Group, Mesh, PlaneGeometry } from 'three';
import { surface } from '../../../render/surfaces.js';
import { Jungle } from '../lagoon/jungle.js';
import { CloudDome } from '../lagoon/sky.js';
import { Burst } from './burst.js';
import { lightLand } from './daylight.js';
import { SKYLINE, farButtes, farPlaces } from './distance.js';
import { LiteLand, PLANTS, ROCK, sorted } from './lite.js';
import look from './look.js';
import { mesaTop } from './mesa.js';
import { Planes } from './planes.js';
import { River } from './river.js';
import { Pack, ROCKS, TONE, dress, sow } from './scrub.js';
import { Slot } from './slot.js';
import { Wrecks } from './wreck.js';

// Everything on the map that the player cannot touch.
export function createDecor(level) {
  lightLand(level.placements);
  const root = new Group(), fx = new Group(), sky = new CloudDome(SKYLINE), mesa = new Mesh(mesaTop(), surface('sandstone')), far = farButtes(), lake = new Mesh(new PlaneGeometry(7600, 4200, 12, 8).rotateX(-Math.PI / 2).translate(-400, -0.7, 2350), surface('lake'));
  const river = new River(level), burst = new Burst(level), planes = new Planes(level), wrecks = new Wrecks(level), slot = new Slot(level), scree = new Pack(sow().stones, ROCKS, 'sandstone', (q) => ({ reach: q.grass < 1 ? 190 : 300, share: 1 })), parts = [sky, river, burst, planes, wrecks, slot];
  let jungle = null, lite = null, low = [], light = false, shadow = null;
  mesa.matrixAutoUpdate = false;
  root.add(sky.root, mesa, lake, burst.root, planes.root, wrecks.root, scree.root, ...far);
  fx.add(river.root, slot.fx, burst.fx, planes.fx);
  return {
    root, fx,
    setQuality(q) {
      light = q.light;
      if (!light && !jungle) { jungle = new Jungle(sow().plants, { tone: TONE, dress, rooms: false }); root.add(jungle.root); }
      if (light && !lite) {
        lite = new LiteLand(level, farPlaces());
        low = [new Pack(sorted(sow().plants), PLANTS, 'enamel', (p) => ({ reach: p.flat ? 170 : 230, share: p.flat ? 0.10 : 0.22 })), new Pack(sorted(sow().stones, 'rock'), ROCK, 'sandstone', (p) => ({ reach: 110, share: p.flat ? 0.10 : 0.22 }))];
        root.add(lite.root, ...low.map((pack) => pack.root));
      }
      for (const part of lite ? [lite, ...low] : []) { part.root.visible = light; if (light) part.setQuality(q); }
      scree.root.visible = !light;
      if (!light) scree.setQuality(q);
      for (const mesh of far) mesh.visible = !light;
      if (jungle) { jungle.root.visible = !light; if (!light) jungle.setQuality(q); }
      for (const part of parts) part.setQuality(q);
    },
    update(dt, time, run, camera, pipeline) {
      sky.bake(pipeline.renderer, look.mood);
      sky.update(camera);
      river.update(run, camera, pipeline, sky.texture);
      burst.update(run, camera, pipeline);
      planes.update(run, camera, pipeline, time);
      wrecks.update(run, camera.position);
      slot.update(run, camera, pipeline, time);
      if (light) { for (const pack of low) pack.update(camera); return; }
      scree.update(camera);
      if (pipeline.quality.shadow) { shadow ??= pipeline.sun.shadow.clone(); shadow.camera.copy(pipeline.sun.shadow.camera); shadow.updateMatrices(pipeline.sun); }
      jungle.update(camera, pipeline.quality.shadow ? shadow.getFrustum() : null);
    },
    dispose() {
      for (const part of parts) part.dispose();
      lake.geometry.dispose();
      jungle?.dispose();
      lite?.dispose();
      for (const pack of [scree, ...low]) pack.dispose();
      for (const mesh of far) mesh.dispose();
    },
  };
}
