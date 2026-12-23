import * as THREE from 'three';
import { surface } from '../../../render/surfaces.js';
import { BODY, glassWall } from './blocks.js';
import { Herd, Single } from './herd.js';
import { Mason, TAU, brass, iron } from './mason.js';
import { masonry, own } from './masonry.js';
import { GLASS, S, circles, track } from './route.js';
import * as T from './tower.js';
import { post } from './houses.js';
import { BUILD, POSTS, rock } from './town.js';

const lit = (color, opacity = 1, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: THREE.DoubleSide, fog: false, ...extra });
const built = (build, detail = 2) => { const k = new Mason(true, detail > 0); build(k, detail); return k.geometry(); };
const levels = (build) => [2, 1, 0].map((d) => built(build, d));
const vp = new THREE.Matrix4(), frustum = new THREE.Frustum(), _v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

// How dark it is along the way, for lamps and windows: day until dusk, full night in the hourglass, dawn after it.
const NIGHT = [[S.roof - 120, 0], [S.over + 60, 0.55], [S.over + 620, 0.75], [S.under, 1], [S.floor, 1], [S.face, 0.55], [S.flop, 0.12], [S.finish, 0]];
const nightAt = (s) => { let i = 0; while (i < NIGHT.length - 1 && s > NIGHT[i + 1][0]) i++; const [a, u] = NIGHT[i], [b, v] = NIGHT[Math.min(i + 1, NIGHT.length - 1)]; return s <= a ? u : u + (v - u) * Math.min(1, (s - a) / Math.max(1, b - a)); };

// The clock tower and everything that turns inside it.
class Tower {
  constructor(level) {
    this.root = new THREE.Group();
    this.herds = [new Herd(levels(T.bay), T.bays, [95, 330]), new Herd(levels(T.corner), T.corners, [95, 330])];
    const hubs = T.HANDS.map((h) => h.center[1]);
    this.singles = [
      new Single(levels(T.feet), [260, 900]), new Single(levels(T.crown), [200, 700]), new Single([built(T.torn)], []),
      new Single([built((k) => T.axle(k, hubs))], []), new Single([built(T.works)], []), new Single(levels(T.face), [260, 800], { matrix: T.faceFrame() }),
    ];
    for (const h of this.herds) this.root.add(...h.meshes);
    for (const s of this.singles) this.root.add(...s.meshes);
    this.wheels = T.WHEELS.map((w) => {
      const k = new Mason();
      brass(k, [0.86, 0.58, 0.25], w.R);
      k.cog(w.R, w.teeth, w.thick, { spokes: w.R > 20 ? 8 : w.R > 12 ? 6 : 5 });
      const holder = new THREE.Group(), mesh = new THREE.Mesh(k.geometry(), masonry());
      holder.position.copy(w.at);
      holder.rotation.set(w.lie, w.yaw, 0, 'YXZ');
      mesh.castShadow = mesh.receiveShadow = true;
      holder.add(mesh);
      this.root.add(holder);
      return { mesh, speed: w.speed };
    });
    // The hands that sweep the shaft: long blued blades with a counterweight of brass.
    this.hands = level.course.hands.map((h) => {
      const g = new THREE.Group(), k = new Mason();
      for (let i = 0; i < h.arms; i++) k.at(0, 0, 0, (i / h.arms) * TAU, (q) => {
        iron(q, [0.020, 0.045, 0.115]);
        const L = h.length, w = h.width / 2, plan = [[4, 1.0], [L * 0.45, w * 0.7], [L * 0.62, w], [L * 0.74, w * 0.7], [L * 0.80, 0.7], [L, 0.12]], t = 0.75;
        for (let j = 0; j < plan.length - 1; j++) {
          const [a, p] = plan[j], [b, r] = plan[j + 1];
          for (const s of [-1, 1]) { q.face(...(s > 0 ? [[a, 0, p], [b, 0, r], [b, t, 0], [a, t, 0]] : [[b, 0, -r], [a, 0, -p], [a, t, 0], [b, t, 0]])); q.face(...(s > 0 ? [[b, 0, r], [a, 0, p], [a, -t, 0], [b, -t, 0]] : [[a, 0, -p], [b, 0, -r], [b, -t, 0], [a, -t, 0]])); }
        }
        brass(q); q.at(L * 0.62, 0, 0, 0, (p) => p.turned([[0, -1.1], [1.5, -0.7], [1.5, 0.7], [0, 1.1]], 20));
      });
      const mesh = new THREE.Mesh(k.geometry(), masonry());
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      g.position.set(...h.center);
      this.root.add(g);
      return { g, h };
    });
    this.dial = new THREE.Group();
    this.dial.applyMatrix4(T.faceFrame());
    this.pointers = [[24, 3.6, 0.9], [36, 2.6, 1.9]].map(([long, wide, z]) => { const mesh = new THREE.Mesh(T.pointer(long, wide).geometry(), masonry()); mesh.position.z = z; mesh.castShadow = true; this.dial.add(mesh); return mesh; });
    this.root.add(this.dial);
  }

  update(run, time, eye, shadow, q) {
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

  dispose() {
    for (const p of [...this.herds, ...this.singles]) p.dispose();
    for (const { mesh } of this.wheels) mesh.geometry.dispose();
    for (const { g } of this.hands) g.children[0].geometry.dispose();
    for (const p of this.pointers) p.geometry.dispose();
  }
}

// The town: every kind of building once, with a matrix for each place it stands.
class Town {
  constructor(level) {
    this.root = new THREE.Group();
    this.herds = [];
    for (const [name, build] of Object.entries(BUILD)) {
      const at = level.placements.filter((p) => p.name === `hf_${name}`).map((p) => p.matrix);
      if (at.length) this.herds.push(new Herd(levels(build), at, name.startsWith('house') ? [80, 300] : [170, 560]));
    }
    const over = new THREE.Matrix4().makeRotationX(Math.PI);
    this.herds.push(new Herd([built(post)], POSTS.map(({ x, z, ground, yaw }) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, ground, z).multiply(over)), []));
    this.singles = [0, 1].map((z) => new Single([built((k) => rock(k, z))], []));
    for (const p of [...this.herds, ...this.singles]) this.root.add(...p.meshes);
  }

  update(eye, shadow, q) {
    const scale = q.lod < Infinity ? 0.5 : q.detail ? 1.6 : 1;
    this.herds.forEach((h, i) => h.update(eye, frustum, shadow, scale, i === this.herds.length - 1 ? 420 * scale : Infinity));
    for (const s of this.singles) s.update(eye, scale);
  }

  dispose() { for (const p of [...this.herds, ...this.singles]) p.dispose(); }
}

export class Decor {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.tower = new Tower(level);
    this.town = new Town(level);
    this.root.add(this.tower.root, this.town.root);
    const add = (geometry, material, to = this.root) => { const m = new THREE.Mesh(geometry, material); to.add(m); return m; };

    const [x, y, z] = circles.sun.center;
    add(new THREE.IcosahedronGeometry(BODY.sun + 1.2, 5).translate(x, y, z), lit(new THREE.Color(3.4, 1.9, 0.7)));
    for (const c of Object.values(circles)) {
      const points = [];
      for (let s = c.s; s <= c.to; s += 6) points.push(track.at(s).clone());
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 3, 0.16, 5), lit(new THREE.Color(1.0, 0.62, 0.22), 0.4, { blending: THREE.AdditiveBlending }), this.fx);
    }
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
  }

  setQuality(q) { this.quality = q; }

  update(dt, time, run, camera, pipeline) {
    const q = pipeline.quality;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let shadow = null;
    if (q.shadow) { this.shadow ??= pipeline.sun.shadow.clone(); this.shadow.camera.copy(pipeline.sun.shadow.camera); this.shadow.updateMatrices(pipeline.sun); shadow = this.shadow.getFrustum(); }
    this.tower.update(run, time, camera.position, shadow, q);
    this.town.update(camera.position, shadow, q);
    own.uNight.value = nightAt(run.s);
    for (const [i, g] of this.turns.entries()) g.children[1].rotation.z = time * (i % 2 ? -0.5 : 0.5);
  }

  dispose() {
    this.tower.dispose();
    this.town.dispose();
    for (const root of [this.root, this.fx]) root.traverse((o) => { if (o.material?.isMeshBasicMaterial) { o.geometry.dispose(); o.material.dispose(); } });
  }
}
