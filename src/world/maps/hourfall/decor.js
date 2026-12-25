import * as THREE from 'three';
import { Sight } from './build.js';
import { Heavens } from './heavens.js';
import { own } from './masonry.js';
import { S } from './route.js';
import { Stage } from './stage-view.js';
import { Tower } from './tower-view.js';
import { Town } from './town-view.js';

// How dark it is along the way, for lamps and windows: day until dusk, full night in the hourglass, dawn after it.
const NIGHT = [[S.roof - 120, 0], [S.over + 60, 0.55], [S.over + 620, 0.75], [S.under, 1], [S.floor, 1], [S.face, 0.55], [S.flop, 0.12], [S.finish, 0]];
const nightAt = (s) => { let i = 0; while (i < NIGHT.length - 1 && s > NIGHT[i + 1][0]) i++; const [a, u] = NIGHT[i], [b, v] = NIGHT[Math.min(i + 1, NIGHT.length - 1)]; return s <= a ? u : u + (v - u) * Math.min(1, (s - a) / Math.max(1, b - a)); };
const vp = new THREE.Matrix4(), frustum = new THREE.Frustum();

// Everything you see on the map. Low gets plainer shapes of its own, built only when somebody asks for them.
export class Decor {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.made = {};
  }

  setQuality(q) {
    const kind = q.light ? 'light' : 'full';
    if (!this.made[kind]) for (const step of this.building(new Sight(Boolean(q.light)))) void step;
    this.parts = this.made[kind];
    this.root.clear();
    this.fx.clear();
    for (const p of this.parts) { this.root.add(p.root); if (p.fx) this.fx.add(p.fx); }
  }

  // Builds what `see` lets anybody see, see build.js, in small steps for those who fly meanwhile.
  *building(see) {
    const parts = this.made[see.light ? 'light' : 'full'] = [Tower, Town, Heavens, Stage].map((Part) => new Part());
    for (const part of parts) yield* part.build(this.level, see);
  }

  prepare() { return Promise.all(this.parts.map((part) => part.ready)); }

  update(dt, time, run, camera, pipeline) {
    const q = pipeline.quality;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let shadow = null;
    if (q.shadow) {
      this.shadow ??= pipeline.sun.shadow.clone();
      this.shadow.camera.copy(pipeline.sun.shadow.camera);
      this.shadow.updateMatrices(pipeline.sun);
      shadow = this.shadow.getFrustum();
    }
    own.uNight.value = nightAt(run.s);
    const now = { run, time, eye: camera.position, frustum, shadow, q, pipeline };
    for (const p of this.parts) p.update(now);
  }

  dispose() { for (const parts of Object.values(this.made)) for (const p of parts) p.dispose(); }
}
