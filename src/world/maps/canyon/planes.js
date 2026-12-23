import * as THREE from 'three';
import { surface } from '../../../render/surfaces.js';
import { biplane } from './craft.js';
import { Puffs } from './spray.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// The stunt team. Each plane is one of the course's rides and leaves a trail of smoke along the way it came.
export class Planes {
  constructor(level) {
    this.track = level.track;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    const geometry = this.geometry = biplane(), disc = this.disc = new THREE.CircleGeometry(1.75, 28);
    this.blur = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uClock: { value: null } },
      vertexShader: 'varying vec2 q; void main() { q = position.xy / 1.75; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 q; uniform vec3 uClock; void main() { float r = length(q), a = atan(q.y, q.x) * 2.0 - uClock.x * 31.0, blade = pow(0.5 + 0.5 * cos(a), 5.0); gl_FragColor = vec4(mix(vec3(0.05), vec3(0.95, 0.62, 0.16), smoothstep(0.86, 0.90, r)), (0.10 + 0.34 * blade) * smoothstep(1.0, 0.96, r) * smoothstep(0.10, 0.2, r)); }',
    });
    this.crew = level.rides.map((plan, i) => ({ plan, i })).filter(({ plan }) => plan.kind === 'plane').map(({ plan, i }) => {
      const body = new THREE.Mesh(geometry, surface('enamel')), prop = new THREE.Mesh(disc, this.blur), smoke = new Puffs(46, i % 2 ? [1.0, 0.98, 0.95] : [1.0, 0.42, 0.34]);
      body.castShadow = true;
      body.matrixAutoUpdate = prop.matrixAutoUpdate = false;
      this.root.add(body); this.fx.add(prop, smoke.mesh);
      return { plan, i, body, prop, smoke };
    });
  }

  setQuality(q) { for (const { smoke } of this.crew) smoke.setQuality(q); }

  // Where the plane is `s` metres along, with the turn leaned into the way a pilot would.
  #pose({ r, u, from, to }, s, time, out) {
    const { track } = this, at = (d, v) => track.place(Math.max(0, Math.min(track.length, d)), r, u, v);
    at(s, _p); at(s + 14, _a); at(s - 14, _b);
    const go = _c.subVectors(_a, _b).normalize(), bend = _a.add(_b).multiplyScalar(0.5).sub(_p), side = _b.crossVectors(go, UP).normalize();
    const lean = Math.max(-0.8, Math.min(0.8, bend.dot(side) * 1.1)) + 0.09 * Math.sin(time * 1.9 + from), up = _a.copy(UP).multiplyScalar(Math.cos(lean)).addScaledVector(side, Math.sin(lean));
    const right = side.crossVectors(go, up).normalize(); up.crossVectors(right, go);
    out.makeBasis(right, up, go.negate()).setPosition(_p.x, _p.y + 0.5 * Math.sin(time * 1.3 + from), _p.z);
    return out;
  }

  update(run, camera, pipeline, time) {
    for (const { plan, i, body, prop, smoke } of this.crew) {
      const ride = run.rides?.[i], shown = Boolean(ride && !ride.out) && ride.position.distanceTo(camera.position) < 1100;
      body.visible = prop.visible = shown;
      if (shown) {
        this.#pose(plan, ride.s, time, body.matrix);
        body.matrixWorldNeedsUpdate = true;
        prop.matrix.copy(body.matrix).multiply(_m.makeTranslation(0, -0.1, -4.12));
        prop.matrixWorldNeedsUpdate = true;
      }
      smoke.update(pipeline, ([a, b, c], k, n) => {
        if (!shown) return null;
        const age = (k + (time * 9 % 1)) / n, s = ride.s - 6 - age * 150;
        if (s < plan.from) return null;
        this.track.place(s, plan.r + (b - 0.5) * 2.6 * age, plan.u - 0.4 + (c - 0.35) * 3.4 * age, _p);
        return { x: _p.x, y: _p.y, z: _p.z, size: 0.7 + 3.3 * age ** 0.7, age, alpha: 0.62 * Math.min(1, age * 16) * (1 - age) ** 1.3, sun: 1 };
      });
    }
  }

  dispose() { this.geometry.dispose(); this.disc.dispose(); this.blur.dispose(); for (const { smoke } of this.crew) smoke.dispose(); }
}
