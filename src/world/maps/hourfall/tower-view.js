import * as THREE from 'three';
import { built, levels, reaches, solo, stretch } from './build.js';
import { TAU, brass, iron } from './mason.js';
import * as T from './tower.js';

const INSIDE = 460;   // metres from which its works still show through the holes in its wall

// The clock tower and everything that turns inside it.
export class Tower {
  constructor() { Object.assign(this, { root: new THREE.Group(), herds: [], singles: [], wheels: [], hands: [], pointers: [] }); }

  // A small step at a time, see `Decor.building`.
  *build({ course }, see) {
    const { light } = see, { root } = this, keep = (list, thing) => { if (thing) { list.push(thing); root.add(...thing.meshes); } }, hubs = T.HANDS.map((h) => h.center[1]);
    this.far = see.far;
    for (const [name, shape, at] of [['bay', T.bay, T.bays], ['corner', T.corner, T.corners]]) { keep(this.herds, see.herd(levels(name, shape, light), at, reaches([95, 330], light))); yield; }
    for (const [shapes, until, options] of [
      [levels('feet', T.feet, light), reaches([260, 900], light)], [levels('crown', T.crown, light), reaches([200, 700], light)], [[() => built('torn', T.torn)], []],
      [[() => built('axle', (k) => T.axle(k, hubs))], []], [[() => built('works', T.works)], [], { far: INSIDE }], [levels('face', T.face, light), reaches([260, 800], light), { matrix: T.faceFrame() }],
    ]) { keep(this.singles, see.single(shapes, until, options)); yield; }
    for (const w of T.WHEELS) {
      if (!see.sees(w.at, w.R, INSIDE)) continue;
      const holder = new THREE.Group(), mesh = solo(`wheel ${w.R}`, (k) => { brass(k, [0.86, 0.58, 0.25], w.R); k.cog(w.R, w.teeth, w.thick, { spokes: w.R > 20 ? 8 : w.R > 12 ? 6 : 5 }); });
      holder.position.copy(w.at);
      holder.rotation.set(w.lie, w.yaw, 0, 'YXZ');
      holder.add(mesh);
      root.add(holder);
      this.wheels.push({ mesh, speed: w.speed });
      yield;
    }
    // The hands that sweep the shaft: long blued blades with a counterweight of brass.
    for (const h of course.hands) {
      const g = new THREE.Group(), mesh = solo(`hand ${h.arms}`, (k) => { for (let i = 0; i < h.arms; i++) k.at(0, 0, 0, (i / h.arms) * TAU, (q) => {
        iron(q, [0.020, 0.045, 0.115]);
        const L = h.length, w = h.width / 2, plan = [[4, 1.0], [L * 0.45, w * 0.7], [L * 0.62, w], [L * 0.74, w * 0.7], [L * 0.80, 0.7], [L, 0.12]], t = 0.75;
        for (let j = 0; j < plan.length - 1; j++) {
          const [a, p] = plan[j], [b, r] = plan[j + 1];
          for (const s of [-1, 1]) { q.face(...(s > 0 ? [[a, 0, p], [b, 0, r], [b, t, 0], [a, t, 0]] : [[b, 0, -r], [a, 0, -p], [a, t, 0], [b, t, 0]])); q.face(...(s > 0 ? [[b, 0, r], [a, 0, p], [a, -t, 0], [b, -t, 0]] : [[a, 0, -p], [b, 0, -r], [b, -t, 0], [a, -t, 0]])); }
        }
        brass(q); q.at(L * 0.62, 0, 0, 0, (p) => p.turned([[0, -1.1], [1.5, -0.7], [1.5, 0.7], [0, 1.1]], 20));
      }); });
      g.add(mesh);
      g.position.set(...h.center);
      root.add(g);
      this.hands.push({ g, h });
      yield;
    }
    const dial = new THREE.Group();
    dial.applyMatrix4(T.faceFrame());
    if (!see.sees(dial.position, T.DIAL)) return;
    this.pointers = [[24, 3.6, 0.9], [36, 2.6, 1.9]].map(([long, wide, z]) => { const mesh = solo(`pointer ${long}`, (k) => T.pointer(k, long, wide)); mesh.position.z = z; dial.add(mesh); return mesh; });
    root.add(dial);
    yield;
  }

  update({ run, eye, frustum, shadow, q }) {
    const scale = stretch(q);
    for (const h of this.herds) h.update(eye, frustum, shadow, scale, this.far);
    for (const s of this.singles) s.update(eye, scale, this.far);
    for (const { mesh, speed } of this.wheels) mesh.rotation.y = run.time * speed;
    for (const { g, h } of this.hands) g.rotation.y = h.phase + run.time * h.speed;
    // It is six when you start, and the hands go round once a race.
    const hour = 6 + run.time / 4;
    this.pointers.forEach((mesh, i) => { mesh.rotation.z = -(i ? hour % 1 : hour / 12) * TAU; });
  }

  dispose() { for (const p of [...this.herds, ...this.singles]) p.dispose(); this.root.traverse((o) => o.geometry?.dispose()); }
}
