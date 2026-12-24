import * as THREE from 'three';
import { surface } from '../../render/surfaces.js';
import { damp } from '../../core/noise.js';
import { prefab } from '../prefabs.js';

// The arrow of the map, held up over the player's head while the way on is out of sight or they are stuck.
const REACH = 2.7, HIGH = 0.80, SIZE = 0.0295;   // metres in front of the eye, up from its middle, scale of the sign
const EDGE = 0.86, SLOW = 0.30, STUCK = 3.5;

export class Pointer {
  constructor(level) {
    this.level = level;
    this.root = new THREE.Group();
    this.root.matrixAutoUpdate = false;
    this.root.visible = false;
    this.biomes = level.endless ? [...new Set(level.stretches.map((s) => level.biomeAt(s.from + 1)))] : [level.course.biome];
    this.sets = this.biomes.map((biome) => {
      const { meshes, light } = prefab(`way_${biome}_arrow`), full = new THREE.Group();
      full.add(...meshes.map(({ kind, geometry }) => new THREE.Mesh(geometry, surface(kind, 'held'))));
      const plain = new THREE.Mesh(light.geometry, surface(light.kind, 'held'));
      this.root.add(full, plain);
      return { full, plain };
    });
    this.root.traverse((o) => { o.frustumCulled = o.matrixAutoUpdate = false; });
    this.reset();
  }

  reset() { this.power = this.out = this.still = this.roll = this.side = 0; this.best = -Infinity; this.root.visible = false; }

  // `on`: somebody is flying, so there is somebody to help.
  update(dt, run, camera, quality, on) {
    const { level, root } = this, flying = on && (run.state === 'running' || run.state === 'ready');
    if (!flying) { this.power = this.out = this.still = 0; this.best = run.s; root.visible = false; return; }
    // Where the course goes from here: the next ring if it is close, else the line itself, but never past a leap.
    const gate = level.gates[run.nextGate], near = gate && gate.s > run.s && gate.s - run.s < 110 && !level.hidden(gate.s, run.s), leap = level.track.leaps.find((l) => l.s >= run.s && l.s < run.s + 85);
    if (near) _to.copy(gate.position); else if (leap) _to.copy(leap.from); else level.flown(Math.min(level.track.length, run.s + 85), _to);
    camera.updateMatrixWorld();
    _to.applyMatrix4(camera.matrixWorldInverse);
    const tall = Math.tan((camera.fov * Math.PI) / 360), wide = tall * camera.aspect, ahead = -_to.z;
    const seen = ahead > 1 && Math.abs(_to.x) < ahead * wide * EDGE && Math.abs(_to.y) < ahead * tall * EDGE;
    if (run.s > this.best + 4 || run.s < this.best - 60) { this.best = run.s; this.still = 0; } else if (run.state === 'running') this.still += dt;
    this.out = seen ? Math.max(0, this.out - dt * 2) : Math.min(1, this.out + dt);
    const show = this.out > SLOW || this.still > STUCK;
    this.power += (Number(show) - this.power) * damp(show ? 9 : 6, dt);
    root.visible = this.power > 0.02;
    if (!root.visible) return;
    // In front it points at the place itself. Behind, it says which way to turn: the shorter one, and once chosen it
    // stays with that side, because straight behind has none.
    if (Math.abs(_to.x) > _to.length() * 0.15 || !this.side) this.side = _to.x < 0 ? -1 : 1;
    const want = ahead > 0 ? Math.atan2(_to.y - ahead * tall * HIGH * 0.72, _to.x) : Math.atan2(_to.y, this.side * Math.max(Math.abs(_to.x), -ahead * 0.8));
    this.roll += Math.atan2(Math.sin(want - this.roll), Math.cos(want - this.roll)) * (this.power < 0.1 ? 1 : damp(12, dt));
    const which = level.endless ? this.biomes.indexOf(level.biomeAt(run.s)) : 0;
    this.sets.forEach(({ full, plain }, i) => { full.visible = i === which && !quality.light; plain.visible = i === which && quality.light; });
    const k = SIZE * (tall / 0.6745) * Math.min(1, camera.aspect * 0.9) * (0.4 + 0.6 * this.power) * (1 + 0.05 * Math.sin(run.clock * 6));
    // Leans away at the tip when the way is forward and toward you when it is behind.
    const lean = THREE.MathUtils.clamp(ahead / (_to.length() || 1), -0.8, 0.8) * 0.75;
    _q.setFromAxisAngle(_z, this.roll).multiply(_r.setFromAxisAngle(_y, lean));
    root.matrix.compose(_v.set(0, REACH * tall * HIGH * 0.72, -REACH), _q, _s.setScalar(k)).premultiply(camera.matrixWorld);
    root.updateMatrixWorld(true);
  }
}

const _to = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1);
