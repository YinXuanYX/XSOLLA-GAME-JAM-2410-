import * as THREE from 'three';
import { BODY, SKIN } from './body.js';
import { Herd, Single } from './herd.js';
import { Mason, TAU, brass, iron } from './mason.js';
import { masonry, own } from './masonry.js';
import { GLASS, S, circles, track } from './route.js';
import { meridian, orrery, railPoints } from './orrery.js';
import { Planet, Sun } from './planets.js';
import { Rings, Tolls, dial, glass, sand, veil } from './portals.js';
import * as G from './stage.js';
import * as T from './tower.js';
import { treeKit } from '../../foliage.js';
import { surface } from '../../../render/surfaces.js';
import { boat, post } from './houses.js';
import { BOATS, BUILD, POSTS, TREES, rock } from './town.js';

const built = (build, detail = 2) => { const k = new Mason(true, detail > 0); build(k, detail); return k.geometry(); };
const levels = (build) => [2, 1, 0].map((d) => built(build, d));
const vp = new THREE.Matrix4(), frustum = new THREE.Frustum();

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
    const turned = ({ x, z, ground, yaw, size = 1 }) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, ground, z).multiply(over).scale(new THREE.Vector3(size, size, size));
    this.small = [new Herd([built(boat)], BOATS.map(turned), [])];
    const trees = treeKit();
    trees.trees.round.forEach(({ trunk, leaves }, i) => {
      const at = TREES.filter((t) => t.kind === i).map(turned), { trunk: thin, leaves: few } = trees.small.round;
      for (const g of [trunk, leaves, thin, few]) g.boundingSphere ?? g.computeBoundingSphere();
      this.small.push(new Herd([trunk, thin], at, [120], { material: surface('bark', true), depth: trees.solidDepth, owned: false }), new Herd([leaves, few], at, [120], { material: trees.leaf, depth: trees.leafDepth, owned: false }));
    });
    for (const p of this.small) this.root.add(...p.meshes);
    this.singles = [0, 1].map((z) => new Single([built((k) => rock(k, z))], []));
    for (const p of [...this.herds, ...this.singles]) this.root.add(...p.meshes);
  }

  update(eye, shadow, q) {
    const scale = q.lod < Infinity ? 0.5 : q.detail ? 1.6 : 1;
    this.herds.forEach((h, i) => h.update(eye, frustum, shadow, scale, i === this.herds.length - 1 ? 420 * scale : Infinity));
    for (const h of this.small) h.update(eye, frustum, shadow, scale, 460 * Math.min(1.2, scale));
    for (const s of this.singles) s.update(eye, scale);
  }

  dispose() { for (const p of [...this.herds, ...this.small, ...this.singles]) p.dispose(); }
}

// Sun and planets, the brass round them and the rails that show where a swing takes you.
class Heavens {
  constructor() {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.base = new Single([2, 1, 0].map((d) => built(orrery, d)), [180, 620]);
    this.root.add(...this.base.meshes);
    this.sun = new Sun(BODY.sun, circles.sun.center);
    this.root.add(this.sun.root);
    this.fx.add(this.sun.corona);
    this.planets = Object.entries(SKIN).map(([name, skin], i) => {
      const planet = new Planet(skin, BODY[name], { spin: skin === 'jove' ? 0.10 : 0.035, tilt: skin === 'saturn' ? 0.42 : 0.25 + i * 0.05 });
      planet.root.position.set(...circles[name].center);
      this.root.add(planet.root);
      return planet;
    });
    const mesh = (k) => { const m = new THREE.Mesh(k.geometry(), masonry()); m.castShadow = m.receiveShadow = true; return m; };
    const place = (m, [x, y, z]) => { m.position.set(x, y, z); this.root.add(m); return m; };
    const ring = (r) => { const k = new Mason(); meridian(k, r); return k; };
    for (const name of ['planet1', 'planet2', 'saturn']) place(mesh(ring(BODY[name])), circles[name].center).rotation.y = 0.6;
    // Free globes float in a nest of rings that never stop turning.
    this.nests = ['moon1', 'moon2'].map((name) => {
      const outer = place(new THREE.Group(), circles[name].center), inner = new THREE.Group(), a = mesh(ring(BODY[name])), k = new Mason();
      brass(k, [0.80, 0.54, 0.24]); k.hoop(BODY[name] * 1.42, 0.8, 1.9, { n: 80 }).hoop(BODY[name] * 1.46, 0.35, 2.5, { n: 80 });
      const b = mesh(k);
      inner.add(a); outer.add(b, inner);
      return { outer, inner };
    });
    this.cage = place(new THREE.Group(), circles.sun.center);
    this.hoops = [[6.5, 0], [8.0, 1.2], [9.4, 2.3]].map(([gap, turn], i) => { const k = new Mason(); brass(k, [0.92, 0.62, 0.27], i); k.hoop(BODY.sun + gap, 0.62, 1.7, { n: 110 }).hoop(BODY.sun + gap + 0.5, 0.25, 2.2, { n: 110 }); const m = mesh(k); m.rotation.set(turn, turn * 1.7, 0); this.cage.add(m); return m; });
    const [sx, sy, sz] = circles.sun.center;
    own.uSol.value.set(sx, sy, sz, 1);
    this.rails = Object.entries(circles).map(([name, c]) => {
      const k = new Mason(), rail = railPoints(track, c, c.s + 6, c.to - 22), hot = railPoints(track, c, c.to - 22, c.to + c.end * 0.14, 1.5);
      brass(k, [0.86, 0.58, 0.25]); k.tube(rail, 0.26, 7); for (let i = 4; i < rail.length; i += 5) k.at(...rail[i], 0, (q) => q.turned([[0.26, -0.5], [0.46, -0.3], [0.46, 0.3], [0.26, 0.5]], 8));
      this.root.add(mesh(k));
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hot.map((p) => new THREE.Vector3(...p))), hot.length * 2, 0.34, 7);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uHeat: { value: 0 }, uDare: { value: 1 - 11 / (22 + c.end * 0.14) } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // Gold where letting go counts, white-hot where it counts most, right up to where the rope snaps.
        fragmentShader: 'varying vec2 vUv; uniform float uHeat, uDare; void main() { float late = smoothstep(uDare - 0.01, uDare + 0.01, vUv.x); vec3 c = mix(vec3(1.0, 0.50, 0.12) * 1.1, vec3(1.0, 0.88, 0.66) * 2.6, late); gl_FragColor = vec4(c * (0.75 + 0.9 * uHeat), 1.0); }' }));
      this.root.add(m);
      return { m, c };
    });
  }

  update(run, time, eye, pipeline, q, scale) {
    this.base.update(eye, scale);
    const size = q.detail ? 4096 : q.lod < Infinity ? 1024 : 2048;
    // One a frame, so that opening the map never stands still for all of them.
    const bare = this.planets.find((p) => p.size !== size);
    if (bare) bare.bake(pipeline.renderer, size);
    for (const p of this.planets) p.update(time);
    this.nests.forEach(({ outer, inner }, i) => { outer.rotation.set(0.5 + i, time * 0.10, 0.3); inner.rotation.set(0, 0.6 - time * 0.16, 0.2); });
    this.hoops.forEach((m, i) => { m.rotateY(0.0016 * (i % 2 ? -1 : 1)); });
    const held = run.whirl;
    for (const { m, c } of this.rails) m.material.uniforms.uHeat.value = held && held.s === c.s ? Math.max(0, run.strain(held)) + 0.25 : 0;
  }

  dispose() { this.base.dispose(); this.sun.dispose(); for (const p of this.planets) p.dispose(); this.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.isShaderMaterial) o.material.dispose(); } }); }
}

// The terraces, the hourglass, the bell and everything that is made of light.
class Stage {
  constructor(level) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.singles = [new Single(levels(G.start), [170, 700]), new Single(levels(G.finish), [200, 800]), new Single(levels(G.hourglass), [260, 900]), new Single(levels(G.belfry), [260, 800])];
    this.far = new Herd([built(G.distant, 0)], G.DISTANT, [], { cast: false });
    for (const p of [...this.singles, this.far]) this.root.add(...p.meshes);
    const mesh = (k) => { const m = new THREE.Mesh(k.geometry(), masonry()); m.castShadow = m.receiveShadow = true; return m; }, kit = (build) => { const k = new Mason(); build(k); return mesh(k); };
    this.sunken = G.SUNKEN.map(([x, y, z, R, teeth, lean, turn, speed], i) => {
      const holder = new THREE.Group(), wheel = kit((k) => { brass(k, [0.55, 0.38, 0.19], i); k.cog(R, teeth, R * 0.09, { spokes: 8 }); });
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
    this.bell = kit(G.bell);
    this.clapper = kit(G.clapper);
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
      g.add(disc, kit((k) => { k.within(new THREE.Matrix4().makeRotationX(Math.PI / 2), (q) => { brass(q); const r = d.radius; q.turned([[r - 0.8, -0.7], [r + 0.5, -0.9], [r + 1.5, 0], [r + 0.5, 0.9], [r - 0.8, 0.7], [r - 0.8, -0.7]], 64); }); iron(k); for (let i = 0; i < 12; i++) k.within(new THREE.Matrix4().makeRotationZ((i / 12) * TAU), (q) => { for (const z of [-0.95, 0.95]) q.brick(0, d.radius + 0.45, z, i % 3 ? 0.35 : 0.75, 1.5, 0.12); }); }));
      this.root.add(g);
    }
    this.turns = level.course.turnovers.flatMap(({ from, to }) => [from, to]).map((s) => {
      const g = new THREE.Group(), R = 24;
      g.position.copy(track.at(s));
      g.lookAt(g.position.clone().add(track.tangent(s)));
      const outer = kit((k) => { brass(k, [0.86, 0.58, 0.25]); k.hoop(R + 2.6, 1.0, 2.6, { n: 96 }).hoop(R + 3.3, 0.5, 3.4, { n: 96 }); for (let i = 0; i < 24; i++) k.within(new THREE.Matrix4().makeRotationZ((i / 24) * TAU), (q) => q.brick(0, R + 3.9, 0, 0.9, 0.9, 1.6)); });
      const inner = kit((k) => { brass(k, [0.92, 0.66, 0.32], 1); k.hoop(R + 0.8, 0.7, 1.4, { n: 96 }); for (const a of [0, Math.PI]) k.within(new THREE.Matrix4().makeRotationZ(a), (q) => q.at(0, R + 1.6, 0, 0, (u) => u.turned([[0.05, -1.2], [0.9, 0], [0.05, 1.6]], 12))); });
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
    this.tolls = new Tolls(track, level.course.waves[0]);
    this.root.add(this.rings.mesh);
    this.fx.add(this.sand.root, this.glass, this.tolls.mesh);
  }

  update(run, time, eye, shadow, q) {
    const scale = q.lod < Infinity ? 0.5 : q.detail ? 1.5 : 1;
    for (const s of this.singles) s.update(eye, scale);
    this.far.update(eye, frustum, null, 1, Math.max(1600, q.distance * 2));
    for (const { wheel, speed } of this.sunken) wheel.rotation.y = time * speed;
    // The veil's inner ring tips over and over, as you are about to.
    this.turns.forEach(({ inner }, i) => { inner.rotation.x = time * (i % 2 ? -0.7 : 0.7); });
    this.rings.update(run, time);
    this.tolls.update(run);
    const { at, every } = this.tolls.plan, since = run.time - at + every * 2, beat = since > 0 ? ((since % every) / every) * TAU : 0, loud = since > 0 ? Math.min(1, since / every) : 0;
    this.bell.rotation.x = Math.sin(beat + 0.5) * 0.42 * loud;
    this.clapper.rotation.x = Math.sin(beat - 0.25) * 0.60 * loud;
    const near = Math.hypot(eye.x - GLASS.x, eye.z - GLASS.z) < 900;
    this.sand.root.visible = this.glass.visible = near;
    this.sand.grains.geometry.instanceCount = Math.round(5200 * Math.max(0.15, q.particles));
  }

  dispose() {
    for (const p of [...this.singles, this.far, this.rings, this.tolls]) p.dispose();
    for (const root of [this.root, this.fx]) root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.isShaderMaterial) o.material.dispose(); } });
  }
}

export class Decor {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.parts = [this.tower = new Tower(level), this.town = new Town(level), this.heavens = new Heavens(), this.stage = new Stage(level)];
    for (const p of this.parts) { this.root.add(p.root); if (p.fx) this.fx.add(p.fx); }
  }

  setQuality(q) { this.quality = q; }

  update(dt, time, run, camera, pipeline) {
    const q = pipeline.quality, eye = camera.position;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let shadow = null;
    if (q.shadow) { this.shadow ??= pipeline.sun.shadow.clone(); this.shadow.camera.copy(pipeline.sun.shadow.camera); this.shadow.updateMatrices(pipeline.sun); shadow = this.shadow.getFrustum(); }
    own.uNight.value = nightAt(run.s);
    this.tower.update(run, time, eye, shadow, q);
    this.town.update(eye, shadow, q);
    this.heavens.update(run, time, eye, pipeline, q, q.lod < Infinity ? 0.5 : 1);
    this.stage.update(run, time, eye, shadow, q);
  }

  dispose() { for (const p of this.parts) p.dispose(); }
}
