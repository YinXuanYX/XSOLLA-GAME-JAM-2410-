import * as THREE from 'three';
import { BODY, SKIN } from './body.js';
import { levels, reaches, solo } from './build.js';
import { Single } from './herd.js';
import { brass } from './mason.js';
import { own } from './masonry.js';
import { meridian, orrery, railPoints } from './orrery.js';
import { Planet, Sun } from './planets.js';
import { circles, track } from './route.js';

// Sun and planets, the brass round them and the rails that show where a swing takes you.
export class Heavens {
  constructor(level, light) {
    this.light = light;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.base = new Single(levels('orrery', orrery, light), reaches([180, 620], light));
    this.root.add(...this.base.meshes);
    this.sun = new Sun(BODY.sun, circles.sun.center);
    this.root.add(this.sun.root);
    this.fx.add(this.sun.corona);
    this.planets = Object.entries(SKIN).map(([name, skin], i) => {
      const planet = new Planet(skin, BODY[name], { spin: skin === 'jove' ? 0.10 : 0.035, tilt: skin === 'saturn' ? 0.42 : 0.25 + i * 0.05, light });
      planet.root.position.set(...circles[name].center);
      this.root.add(planet.root);
      return planet;
    });
    const place = (m, [x, y, z]) => { m.position.set(x, y, z); this.root.add(m); return m; };
    const ring = (r) => solo(`meridian ${r}`, (k, detail) => meridian(k, r, detail), light ? 1 : 2);
    for (const name of ['planet1', 'planet2', 'saturn']) place(ring(BODY[name]), circles[name].center).rotation.y = 0.6;
    // Free globes float in a nest of rings that never stop turning.
    this.nests = ['moon1', 'moon2'].map((name) => {
      const outer = place(new THREE.Group(), circles[name].center), inner = new THREE.Group(), a = ring(BODY[name]), b = solo('nest', (k) => { brass(k, [0.80, 0.54, 0.24]); k.hoop(BODY[name] * 1.42, 0.8, 1.9, { n: 80 }).hoop(BODY[name] * 1.46, 0.35, 2.5, { n: 80 }); });
      inner.add(a); outer.add(b, inner);
      return { outer, inner };
    });
    this.cage = place(new THREE.Group(), circles.sun.center);
    this.hoops = [[6.5, 0], [8.0, 1.2], [9.4, 2.3]].map(([gap, turn], i) => { const m = solo(`cage ${i}`, (k) => { brass(k, [0.92, 0.62, 0.27], i); k.hoop(BODY.sun + gap, 0.62, 1.7, { n: 110 }).hoop(BODY.sun + gap + 0.5, 0.25, 2.2, { n: 110 }); }); m.rotation.set(turn, turn * 1.7, 0); this.cage.add(m); return m; });
    const [sx, sy, sz] = circles.sun.center;
    own.uSol.value.set(sx, sy, sz, 1);
    this.rails = Object.entries(circles).map(([name, c]) => {
      const rail = railPoints(track, c, c.s + 6, c.to - 22), hot = railPoints(track, c, c.to - 22, c.to + c.end * 0.14, 1.5);
      this.root.add(solo(`rail ${name}`, (k) => { brass(k, [0.86, 0.58, 0.25]); k.tube(rail, 0.26, 7); for (let i = 4; i < rail.length; i += 5) k.at(...rail[i], 0, (q) => q.turned([[0.26, -0.5], [0.46, -0.3], [0.46, 0.3], [0.26, 0.5]], 8)); }));
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hot.map((p) => new THREE.Vector3(...p))), hot.length * 2, 0.34, 7);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uHeat: { value: 0 }, uDare: { value: 1 - 11 / (22 + c.end * 0.14) } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // Gold where letting go counts, white-hot where it counts most, right up to where the rope snaps.
        fragmentShader: 'varying vec2 vUv; uniform float uHeat, uDare; void main() { float late = smoothstep(uDare - 0.01, uDare + 0.01, vUv.x); vec3 c = mix(vec3(1.0, 0.50, 0.12) * 1.1, vec3(1.0, 0.88, 0.66) * 2.6, late); gl_FragColor = vec4(c * (0.75 + 0.9 * uHeat), 1.0); }' }));
      this.root.add(m);
      return { m, c };
    });
  }

  update({ run, time, eye, pipeline, q }) {
    this.base.update(eye, q.lod < Infinity ? 0.5 : 1);
    const size = this.light ? 512 : q.detail ? 4096 : q.lod < Infinity ? 1024 : 2048;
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
