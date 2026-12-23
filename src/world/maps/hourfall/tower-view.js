import * as THREE from 'three';
import { built, levels, reaches, solo } from './build.js';
import { Herd, Single } from './herd.js';
import { TAU, brass, iron } from './mason.js';
import * as T from './tower.js';

// The clock tower and everything that turns inside it.
export class Tower {
  constructor(level, light) {
    this.root = new THREE.Group();
    this.herds = [new Herd(levels('bay', T.bay, light), T.bays, reaches([95, 330], light)), new Herd(levels('corner', T.corner, light), T.corners, reaches([95, 330], light))];
    const hubs = T.HANDS.map((h) => h.center[1]);
    this.singles = [
      new Single(levels('feet', T.feet, light), reaches([260, 900], light)), new Single(levels('crown', T.crown, light), reaches([200, 700], light)), new Single([built('torn', T.torn)], []),
      new Single([built('axle', (k) => T.axle(k, hubs))], []), new Single([built('works', T.works)], []), new Single(levels('face', T.face, light), reaches([260, 800], light), { matrix: T.faceFrame() }),
    ];
    for (const h of this.herds) this.root.add(...h.meshes);
    for (const s of this.singles) this.root.add(...s.meshes);
    this.wheels = T.WHEELS.map((w) => {
      const holder = new THREE.Group(), mesh = solo(`wheel ${w.R}`, (k) => { brass(k, [0.86, 0.58, 0.25], w.R); k.cog(w.R, w.teeth, w.thick, { spokes: w.R > 20 ? 8 : w.R > 12 ? 6 : 5 }); });
      holder.position.copy(w.at);
      holder.rotation.set(w.lie, w.yaw, 0, 'YXZ');
      holder.add(mesh);
      this.root.add(holder);
      return { mesh, speed: w.speed };
    });
    // The hands that sweep the shaft: long blued blades with a counterweight of brass.
    this.hands = level.course.hands.map((h) => {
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
      this.root.add(g);
      return { g, h };
    });
    this.dial = new THREE.Group();
    this.dial.applyMatrix4(T.faceFrame());
    this.pointers = [[24, 3.6, 0.9], [36, 2.6, 1.9]].map(([long, wide, z]) => { const mesh = solo(`pointer ${long}`, (k) => T.pointer(k, long, wide)); mesh.position.z = z; this.dial.add(mesh); return mesh; });
    this.root.add(this.dial);
  }

  update({ run, eye, frustum, shadow, q }) {
    const scale = q.lod < Infinity ? 0.5 : q.detail ? 1.5 : 1;
    for (const h of this.herds) h.update(eye, frustum, shadow, scale);
    for (const s of this.singles) s.update(eye, scale);
    for (const { mesh, speed } of this.wheels) mesh.rotation.y = run.time * speed;
    for (const { g, h } of this.hands) g.rotation.y = h.phase + run.time * h.speed;
    // It is six when you start, and the hands go round once a race.
    const hour = 6 + run.time / 4;
    this.pointers[0].rotation.z = -(hour / 12) * TAU;
    this.pointers[1].rotation.z = -(hour % 1) * TAU;
  }

  dispose() { for (const p of [...this.herds, ...this.singles]) p.dispose(); this.root.traverse((o) => o.geometry?.dispose()); }
}
