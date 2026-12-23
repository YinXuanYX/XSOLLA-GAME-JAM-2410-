import * as THREE from 'three';
import { built, levels, reaches, solo } from './build.js';
import { BELL } from './course.js';
import { Herd, Single } from './herd.js';
import { TAU, brass, iron } from './mason.js';
import { Rings, Tolls, dial, glass, sand, veil } from './portals.js';
import { GLASS, track } from './route.js';
import * as G from './stage.js';
import * as T from './tower.js';

// The terraces, the hourglass, the bell and everything that is made of light.
export class Stage {
  constructor(level, light) {
    this.light = light;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.singles = [['start', [170, 700]], ['finish', [200, 800]], ['hourglass', [260, 900]], ['belfry', [260, 800]]].map(([name, far]) => new Single(levels(name, G[name], light), reaches(far, light)));
    this.far = new Herd([built('distant', G.distant, 0)], G.DISTANT, [], { cast: false });
    for (const p of [...this.singles, this.far]) this.root.add(...p.meshes);
    this.sunken = G.SUNKEN.map(([x, y, z, R, teeth, lean, turn, speed], i) => {
      const holder = new THREE.Group(), wheel = solo(`sunken ${i}`, (k) => { brass(k, [0.55, 0.38, 0.19], i); k.cog(R, teeth, R * 0.09, { spokes: 8 }); });
      wheel.castShadow = false;
      holder.position.set(x, y, z);
      holder.rotation.set(lean, turn, 0, 'YXZ');
      holder.add(wheel);
      this.root.add(holder);
      return { wheel, speed };
    });
    // The bell swings, and its clapper a little later.
    const { p, yaw, high } = G.BELL_AT;
    this.swing = new THREE.Group();
    this.swing.position.set(p.x, p.y + high - 2.6, p.z);
    this.swing.rotation.y = yaw;
    this.bell = solo('bell', G.bell);
    this.clapper = solo('clapper', G.clapper);
    this.swing.add(this.bell, this.clapper);
    this.root.add(this.swing);

    // Dials: the floor of the hourglass, the middle of the clock face, and the small one off the line.
    const floor = dial(43.5);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(GLASS.x, GLASS.floor - 2.4, GLASS.z);
    const mouth = dial(13.4, { near: [0.10, 0.20, 0.34], high: [0.02, 0.05, 0.13], light: [0.55, 0.72, 1.0], gain: 0.9 });
    mouth.applyMatrix4(T.faceFrame());
    mouth.translateZ(-1.5);
    this.root.add(floor, mouth);
    for (const d of level.dials) {
      const g = new THREE.Group(), disc = dial(d.radius * 0.93);
      g.position.copy(d.position);
      g.lookAt(d.position.clone().add(d.normal));
      g.add(disc, solo('small dial', (k) => { k.within(new THREE.Matrix4().makeRotationX(Math.PI / 2), (q) => { brass(q); const r = d.radius; q.turned([[r - 0.8, -0.7], [r + 0.5, -0.9], [r + 1.5, 0], [r + 0.5, 0.9], [r - 0.8, 0.7], [r - 0.8, -0.7]], 64); }); iron(k); for (let i = 0; i < 12; i++) k.within(new THREE.Matrix4().makeRotationZ((i / 12) * TAU), (q) => { for (const z of [-0.95, 0.95]) q.brick(0, d.radius + 0.45, z, i % 3 ? 0.35 : 0.75, 1.5, 0.12); }); }));
      this.root.add(g);
    }
    this.turns = level.course.turnovers.flatMap(({ from, to }) => [from, to]).map((s) => {
      const g = new THREE.Group(), R = 24;
      g.position.copy(track.at(s));
      g.lookAt(g.position.clone().add(track.tangent(s)));
      const outer = solo('gimbal', (k) => { brass(k, [0.86, 0.58, 0.25]); k.hoop(R + 2.6, 1.0, 2.6, { n: 96 }).hoop(R + 3.3, 0.5, 3.4, { n: 96 }); for (let i = 0; i < 24; i++) k.within(new THREE.Matrix4().makeRotationZ((i / 24) * TAU), (q) => q.brick(0, R + 3.9, 0, 0.9, 0.9, 1.6)); });
      const inner = solo('gimbal inside', (k) => { brass(k, [0.92, 0.66, 0.32], 1); k.hoop(R + 0.8, 0.7, 1.4, { n: 96 }); for (const a of [0, Math.PI]) k.within(new THREE.Matrix4().makeRotationZ(a), (q) => q.at(0, R + 1.6, 0, 0, (u) => u.turned([[0.05, -1.2], [0.9, 0], [0.05, 1.6]], 12))); });
      const veiled = veil(R);
      veiled.position.copy(g.position);
      veiled.quaternion.copy(g.quaternion);
      this.fx.add(veiled);
      g.add(outer, inner);
      this.root.add(g);
      return { inner };
    });
    this.glass = glass();
    this.sand = sand();
    this.rings = new Rings(level.pads);
    this.tolls = level.course.waves.map((plan) => new Tolls(track, plan));
    this.root.add(this.rings.mesh);
    this.fx.add(this.sand.root, this.glass, ...this.tolls.map((t) => t.mesh));
  }

  update({ run, time, eye, frustum, q }) {
    const scale = q.lod < Infinity ? 0.5 : q.detail ? 1.5 : 1;
    for (const s of this.singles) s.update(eye, scale);
    this.far.update(eye, frustum, null, 1, Math.max(1600, q.distance * 2));
    for (const { wheel, speed } of this.sunken) wheel.rotation.y = time * speed;
    // The veil's inner ring tips over and over, as you are about to.
    this.turns.forEach(({ inner }, i) => { inner.rotation.x = time * (i % 2 ? -0.7 : 0.7); });
    this.rings.update(run, time);
    for (const toll of this.tolls) toll.update(run);
    const { at, every } = BELL, since = run.time - at + every * 2, beat = since > 0 ? ((since % every) / every) * TAU : 0, loud = since > 0 ? Math.min(1, since / every) : 0;
    this.bell.rotation.x = Math.sin(beat + 0.5) * 0.42 * loud;
    this.clapper.rotation.x = Math.sin(beat - 0.25) * 0.60 * loud;
    const near = Math.hypot(eye.x - GLASS.x, eye.z - GLASS.z) < 900;
    this.sand.root.visible = this.glass.visible = near;
    this.sand.grains.geometry.instanceCount = Math.round(5200 * Math.max(0.15, q.particles));
  }

  dispose() {
    for (const p of [...this.singles, this.far, this.rings, ...this.tolls]) p.dispose();
    for (const root of [this.root, this.fx]) root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.isShaderMaterial) o.material.dispose(); } });
  }
}
