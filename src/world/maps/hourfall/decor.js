import * as THREE from 'three';
import { surface } from '../../../render/surfaces.js';
import { BODY, cog, glassWall } from './blocks.js';
import { GLASS, S, TOWER, circles, track } from './route.js';

// Blockout of everything that moves or glows.
const TAU = Math.PI * 2;
const lit = (color, opacity = 1, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: THREE.DoubleSide, fog: false, ...extra });

export class Decor {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    const add = (geometry, material, to = this.root) => { const m = new THREE.Mesh(geometry, material); to.add(m); return m; };

    const [x, y, z] = circles.sun.center;
    add(new THREE.IcosahedronGeometry(BODY.sun + 1.2, 5).translate(x, y, z), lit(new THREE.Color(3.4, 1.9, 0.7)));
    this.halo = add(new THREE.SphereGeometry(BODY.sun * 1.6, 32, 20).translate(x, y, z), lit(0xffa040, 0.12, { blending: THREE.AdditiveBlending, side: THREE.BackSide }), this.fx);

    // The way each swing will take you, drawn in the air.
    for (const c of Object.values(circles)) {
      const points = [];
      for (let s = c.s; s <= c.to; s += 6) points.push(track.at(s).clone());
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 3, 0.16, 5), lit(new THREE.Color(1.0, 0.62, 0.22), 0.4, { blending: THREE.AdditiveBlending }), this.fx);
    }

    this.hands = level.course.hands.map((h) => {
      const g = new THREE.Group();
      g.position.set(...h.center);
      for (let i = 0; i < h.arms; i++) { const arm = add(new THREE.BoxGeometry(h.length, 2.4, h.width).translate(h.length / 2, 0, 0), surface('gold'), g); arm.rotation.y = (i / h.arms) * TAU; arm.castShadow = true; }
      this.root.add(g);
      return { g, h };
    });

    // Rings you turn over in, two a zone.
    const ring = new THREE.TorusGeometry(30, 1.5, 10, 80), thin = new THREE.TorusGeometry(34, 0.6, 8, 80);
    this.turns = level.course.turnovers.flatMap(({ from, to }) => [from, to]).map((s) => {
      const g = new THREE.Group();
      g.position.copy(track.at(s));
      g.lookAt(g.position.clone().add(track.tangent(s)));
      add(ring, lit(new THREE.Color(0.5, 2.2, 1.8)), g); add(thin, surface('gold'), g);
      this.root.add(g);
      return g;
    });

    add(glassWall(), lit(0x9fd8e0, 0.10, { blending: THREE.AdditiveBlending }), this.fx);
    this.dial = add(new THREE.CircleGeometry(74, 64).rotateX(-Math.PI / 2).translate(GLASS.x, GLASS.floor - 4, GLASS.z), lit(new THREE.Color(2.4, 1.5, 0.6)));
    const way = track.tangent(S.face + 6).clone(), at = track.at(S.face).clone();
    const mouth = add(new THREE.CircleGeometry(14, 48), lit(new THREE.Color(0.9, 0.62, 0.3)));
    mouth.position.copy(at).addScaledVector(way, -1.4);
    mouth.lookAt(at.add(way));

    // Works on the horizon, so there is always something to turn against.
    this.cogs = [[-620, 40, -900, 190, 28, 0.03, 1.2], [560, 120, -1300, 260, 36, -0.02, 1.0], [-900, 260, 200, 300, 40, 0.017, 0.9], [420, 60, 420, 150, 24, -0.04, 1.3], [1500, 420, -700, 340, 44, 0.014, 1.1]].map(([cx, cy, cz, R, teeth, speed, tilt]) => {
      const holder = new THREE.Group(), wheel = add(cog(R, teeth, R * 0.09), surface('brass'), holder);
      holder.position.set(cx, cy, cz);
      holder.rotation.set(tilt, cx, 0);
      this.root.add(holder);
      return { wheel, speed };
    });
  }

  setQuality() {}

  update(dt, time, run) {
    for (const { g, h } of this.hands) g.rotation.y = h.phase + run.time * h.speed;
    for (const { wheel, speed } of this.cogs) wheel.rotation.y = time * speed;
    for (const [i, g] of this.turns.entries()) g.children[1].rotation.z = time * (i % 2 ? -0.5 : 0.5);
  }

  dispose() { for (const root of [this.root, this.fx]) root.traverse((o) => { o.geometry?.dispose(); if (o.material?.isMeshBasicMaterial) o.material.dispose(); }); }
}
