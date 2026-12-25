import * as THREE from 'three';
import { built, levels, reaches, solo, stretch } from './build.js';
import { BELL } from './course.js';
import { TAU, brass, iron } from './mason.js';
import { Rings, Tolls, dial, glass, sand, veil } from './portals.js';
import { GLASS, track } from './route.js';
import * as G from './stage.js';
import * as T from './tower.js';

const AIRY = 900;   // metres from which glass and sand show

// The terraces, the hourglass, the bell and everything that is made of light.
export class Stage {
  constructor() { Object.assign(this, { root: new THREE.Group(), fx: new THREE.Group(), singles: [], horizon: [], sunken: [], turns: [], airy: [], tolls: [] }); }

  // A small step at a time, see `Decor.building`.
  *build(level, see) {
    const { light } = see, { root, fx } = this, keep = (list, thing) => { if (thing) { list.push(thing); root.add(...thing.meshes); } };
    this.far = see.far;
    for (const [name, far] of [['start', [170, 700]], ['finish', [200, 800]], ['hourglass', [260, 900]], ['belfry', [260, 800]]]) { keep(this.singles, see.single(levels(name, G[name], light), reaches(far, light))); yield; }
    keep(this.horizon, see.herd([() => built('distant', G.distant, 0)], G.DISTANT, [], { cast: false }));
    yield;
    for (const [i, [x, y, z, R, teeth, lean, turn, speed]] of G.SUNKEN.entries()) {
      if (!see.sees([x, y, z], R)) continue;
      const holder = new THREE.Group(), wheel = solo(`sunken ${i}`, (k) => { brass(k, [0.55, 0.38, 0.19], i); k.cog(R, teeth, R * 0.09, { spokes: 8 }); });
      wheel.castShadow = false;
      holder.position.set(x, y, z);
      holder.rotation.set(lean, turn, 0, 'YXZ');
      holder.add(wheel);
      root.add(holder);
      this.sunken.push({ wheel, speed });
      yield;
    }
    // The bell swings, and its clapper a little later.
    const { p, yaw, high } = G.BELL_AT;
    if (see.sees(p, high)) {
      const swing = new THREE.Group();
      swing.position.set(p.x, p.y + high - 2.6, p.z);
      swing.rotation.y = yaw;
      this.bell = [solo('bell', G.bell), solo('clapper', G.clapper)];
      swing.add(...this.bell);
      root.add(swing);
      yield;
    }

    // Dials: the floor of the hourglass, the middle of the clock face, and the small one off the line.
    const floor = dial(43.5), mouth = dial(13.4, { near: [0.10, 0.20, 0.34], high: [0.02, 0.05, 0.13], light: [0.55, 0.72, 1.0], gain: 0.9 });
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(GLASS.x, GLASS.floor - 2.4, GLASS.z);
    mouth.applyMatrix4(T.faceFrame());
    mouth.translateZ(-1.5);
    root.add(floor, mouth);
    yield;
    for (const d of level.dials) {
      const g = new THREE.Group(), disc = dial(d.radius * 0.93);
      g.position.copy(d.position);
      g.lookAt(d.position.clone().add(d.normal));
      g.add(disc, solo('small dial', (k) => { k.within(new THREE.Matrix4().makeRotationX(Math.PI / 2), (q) => { brass(q); const r = d.radius; q.turned([[r - 0.8, -0.7], [r + 0.5, -0.9], [r + 1.5, 0], [r + 0.5, 0.9], [r - 0.8, 0.7], [r - 0.8, -0.7]], 64); }); iron(k); for (let i = 0; i < 12; i++) k.within(new THREE.Matrix4().makeRotationZ((i / 12) * TAU), (q) => { for (const z of [-0.95, 0.95]) q.brick(0, d.radius + 0.45, z, i % 3 ? 0.35 : 0.75, 1.5, 0.12); }); }));
      root.add(g);
    }
    for (const [i, s] of level.course.turnovers.flatMap(({ from, to }) => [from, to]).entries()) {
      const g = new THREE.Group(), R = 24;
      if (!see.sees(track.at(s, g.position), R)) continue;
      g.lookAt(g.position.clone().add(track.tangent(s)));
      const outer = solo('gimbal', (k) => { brass(k, [0.86, 0.58, 0.25]); k.hoop(R + 2.6, 1.0, 2.6, { n: 96 }).hoop(R + 3.3, 0.5, 3.4, { n: 96 }); for (let i = 0; i < 24; i++) k.within(new THREE.Matrix4().makeRotationZ((i / 24) * TAU), (q) => q.brick(0, R + 3.9, 0, 0.9, 0.9, 1.6)); });
      const inner = solo('gimbal inside', (k) => { brass(k, [0.92, 0.66, 0.32], 1); k.hoop(R + 0.8, 0.7, 1.4, { n: 96 }); for (const a of [0, Math.PI]) k.within(new THREE.Matrix4().makeRotationZ(a), (q) => q.at(0, R + 1.6, 0, 0, (u) => u.turned([[0.05, -1.2], [0.9, 0], [0.05, 1.6]], 12))); });
      const veiled = veil(R);
      veiled.position.copy(g.position);
      veiled.quaternion.copy(g.quaternion);
      fx.add(veiled);
      g.add(outer, inner);
      root.add(g);
      this.turns.push({ i, inner });
      yield;
    }
    if (see.sees([GLASS.x, (GLASS.top + GLASS.floor) / 2, GLASS.z], 80, AIRY)) {
      this.sand = sand();
      yield;
      this.airy.push(this.sand.root, glass());
      fx.add(...this.airy);
      yield;
    }
    if (level.pads.length) { this.rings = new Rings(level.pads); root.add(this.rings.mesh); }
    for (const plan of level.course.waves) { const toll = new Tolls(track, plan); this.tolls.push(toll); fx.add(toll.mesh); }
  }

  update({ run, time, eye, frustum, q }) {
    const scale = stretch(q);
    for (const s of this.singles) s.update(eye, scale, this.far);
    for (const h of this.horizon) h.update(eye, frustum, null, 1, Math.max(1600, q.distance * 2));
    for (const { wheel, speed } of this.sunken) wheel.rotation.y = time * speed;
    // The veil's inner ring tips over and over, as you are about to.
    for (const { i, inner } of this.turns) inner.rotation.x = time * (i % 2 ? -0.7 : 0.7);
    this.rings?.update(run, time);
    for (const toll of this.tolls) toll.update(run);
    if (this.bell) {
      const { at, every } = BELL, [bell, clapper] = this.bell, since = run.time - at + every * 2, beat = since > 0 ? ((since % every) / every) * TAU : 0, loud = since > 0 ? Math.min(1, since / every) : 0;
      bell.rotation.x = Math.sin(beat + 0.5) * 0.42 * loud;
      clapper.rotation.x = Math.sin(beat - 0.25) * 0.60 * loud;
    }
    if (!this.sand) return;
    const near = Math.hypot(eye.x - GLASS.x, eye.z - GLASS.z) < AIRY;
    for (const o of this.airy) o.visible = near;
    this.sand.grains.geometry.instanceCount = Math.round(5200 * Math.max(0.15, q.particles));
  }

  dispose() {
    for (const p of [...this.singles, ...this.horizon, ...(this.rings ? [this.rings] : []), ...this.tolls]) p.dispose();
    for (const root of [this.root, this.fx, ...this.airy]) root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.isShaderMaterial) o.material.dispose(); } });
  }
}
