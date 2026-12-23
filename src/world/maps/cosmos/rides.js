import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { onBeat } from '../../../race/Racer.js';
import { Trails } from './fleet.js';
import { AMBER, CYAN, HUES, LIME, MAGENTA, V, Yard } from './kit.js';
import { RIDES, cage } from './vessels.js';

// Ships you can hook on to, and the rings that throw you. Both follow the race clock, so what you see is where the
// rules say it is.
const LEAD = 300, TAIL = 340, HORN = 8;
const JETS = { convoy: [[-4.6, 11.4, 11, 1.4, CYAN], [4.6, 11.4, 11, 1.4, CYAN], [-19.5, 15.1, 20.4, 0.9, AMBER], [-14.5, 15.1, 20.4, 0.9, AMBER], [14.5, 15.1, 20.4, 0.9, AMBER], [19.5, 15.1, 20.4, 0.9, AMBER]], interceptor: [[-3.2, 7.6, 12.2, 1.2, MAGENTA], [3.2, 7.6, 12.2, 1.2, MAGENTA], [-3.2, 10.4, 12.2, 1.2, MAGENTA], [3.2, 10.4, 12.2, 1.2, MAGENTA]], freighter: [[-5.8, 14.5, 14.6, 1.8, LIME], [5.8, 14.5, 14.6, 1.8, LIME]] };
const _p = V(), _t = V(), _r = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = V(1, 1, 1);
const additive = (o) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o });

export class Rides {
  constructor(level) {
    const { rides, pads } = level;
    this.level = level;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.ships = rides.map((plan) => {
      const mesh = new THREE.InstancedMesh(undefined, undefined, 2);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.build = (full) => { const k = new Yard(true, full); RIDES[plan.kind](k); cage(k); return k; };
      this.root.add(mesh);
      return mesh;
    });
    this.trails = new Trails(rides.length * 2 * 6);
    const n = rides.length * 2;
    this.uniforms = { ...ATMOS, uRide: { value: Array.from({ length: n }, () => new THREE.Vector4()) }, uDir: { value: Array.from({ length: n }, () => V(0, 0, -1)) } };
    this.heat = { ...ATMOS, uHeat: { value: new Float32Array(pads.length) } };
    this.fx.add(this.trails.mesh, this.#beacons(n), ...this.#rings(level));
    this.clock = 0;
  }

  // A halo round each hook and a train of arrowheads ahead of it, so that you see it coming from behind.
  #beacons(n) {
    const g = new THREE.InstancedBufferGeometry(), each = HORN + 1, at = new Float32Array(n * each * 2);
    for (let i = 0; i < n * each; i++) { at[i * 2] = Math.floor(i / each); at[i * 2 + 1] = i % each; }
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 2));
    g.instanceCount = n * each;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial(additive({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `attribute vec2 aAt; uniform vec4 uRide[${n}]; uniform vec3 uDir[${n}], uClock; varying vec2 vQ; varying float vK, vP;
        void main() {
          vec4 ride = uRide[int(aAt.x)]; vec3 dir = uDir[int(aAt.x)]; vQ = position.xy; vK = aAt.y; vec4 mv;
          if (vK < 0.5) { mv = viewMatrix * vec4(ride.xyz, 1.0); mv.xyz += vec3(position.xy, 0.0) * max(8.0, -mv.z * 0.034) + normalize(-mv.xyz) * 2.0; vP = 1.0; }
          else {
            vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0))); float run = 7.0 + vK * 12.0;
            mv = viewMatrix * vec4(ride.xyz + dir * (run + position.y * 3.2) + side * position.x * 3.2, 1.0); vP = (1.0 - vK / ${each}.0) * (0.30 + 0.70 * smoothstep(0.5, 1.0, sin(uClock.x * 8.5 - vK * 0.95))) * smoothstep(12.0, 55.0, -mv.z);
          }
          vP *= ride.w; gl_Position = ride.w > 0.01 ? projectionMatrix * mv : vec4(0.0, 0.0, 9.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vK, vP;
        void main() {
          float k; if (vK < 0.5) { float r = length(vQ); if (r > 1.0) discard; k = pow(1.0 - r, 2.6) * 0.55 + smoothstep(0.045, 0.0, abs(r - 0.46)) * 0.45 + smoothstep(0.03, 0.0, abs(r - 0.60)) * 0.16 + exp(-r * r * 42.0); }
          else k = smoothstep(0.30, 0.14, abs(vQ.y - 0.38 + abs(vQ.x) * 0.95)) * step(abs(vQ.x), 0.95) * 1.25;
          gl_FragColor = vec4(vec3(1.0, 0.66, 0.18) * k * vP, 1.0);
        }`,
    })));
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    return mesh;
  }

  // Boost rings: two hoops of held light that turn against each other, with arrowheads flying through them.
  #rings({ pads, track }) {
    if (!pads.length) return [];
    const place = new THREE.Matrix4(), matrices = pads.map((p) => { track.tangent(p.s + 20, _t).multiplyScalar(p.kick); _t.setY(_t.y + p.lift * 0.6).normalize(); return place.lookAt(V(), _t, V(0, 1, 0)).scale(_s.setScalar(p.radius)).setPosition(p.position).clone(); });
    _s.set(1, 1, 1);
    const all = (geometry, material, order) => { const m = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial(additive({ uniforms: this.heat, ...material })), pads.length); matrices.forEach((x, i) => m.setMatrixAt(i, x)); geometry.setAttribute('aPad', new THREE.InstancedBufferAttribute(Float32Array.from(pads, (_, i) => i), 1)); m.frustumCulled = false; m.renderOrder = order; return m; };
    const head = `attribute float aPad; uniform float uHeat[${pads.length}]; uniform vec3 uClock; varying float vHeat, vFar; varying vec3 vP;`, hoops = new THREE.BufferGeometry(), pos = [], idx = [];
    // Two flat bands, told apart by z.
    [[1.0, 0.12, 0.14], [0.86, 0.06, -0.14]].forEach(([R, w, z]) => { const base = pos.length / 3; for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2; for (const r of [R - w, R]) pos.push(Math.cos(a) * r, Math.sin(a) * r, z); } for (let i = 0; i < 48; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    hoops.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hoops.setIndex(idx);
    return [
      all(hoops, {
        vertexShader: `${head} void main() { vP = position; vHeat = uHeat[int(aPad)]; vec4 mv = viewMatrix * instanceMatrix * vec4(position, 1.0); vFar = -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: 'uniform vec3 uClock; varying float vHeat, vFar; varying vec3 vP; void main() { float a = atan(vP.y, vP.x) * 0.95493, way = sign(vP.z), run = smoothstep(0.30, 0.95, fract(a * 1.0 + way * uClock.x * 1.1)); vec3 c = mix(vec3(0.62, 0.16, 1.0), vec3(1.0, 0.42, 0.92), run); gl_FragColor = vec4(c * (0.45 + 1.9 * run) * (0.15 + min(vHeat, 1.0) + max(vHeat - 1.0, 0.0) * 3.0), 1.0); }',
      }, 5),
      all(new THREE.CircleGeometry(0.86, 24), {
        vertexShader: `${head} void main() { vP = position; vHeat = uHeat[int(aPad)]; vec4 mv = viewMatrix * instanceMatrix * vec4(position, 1.0); vFar = -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: 'uniform vec3 uClock; varying float vHeat, vFar; varying vec3 vP; void main() { float r = length(vP.xy) / 0.86, v = fract(vP.y * 1.4 + abs(vP.x) * 1.2 - uClock.x * 1.7), k = smoothstep(0.0, 0.08, v) * smoothstep(0.34, 0.15, v) * smoothstep(0.92, 0.35, r); gl_FragColor = vec4(vec3(0.80, 0.34, 1.0) * (k * 0.80 + 0.05 + 0.16 * r * r * r) * min(vHeat, 1.0) * smoothstep(6.0, 40.0, vFar) + vec3(1.0, 0.7, 1.0) * max(vHeat - 1.0, 0.0) * 0.8, 1.0); }',
      }, 5),
    ];
  }

  setQuality(q, dress) {
    const light = Boolean(q.light);
    if (this.light === light) return;
    this.light = light;
    for (const mesh of this.ships) { mesh.geometry.dispose(); Object.assign(mesh, dress(mesh.build(!light))); }
  }

  update(dt, time, run, eye) {
    const { track, rides, pads } = this.level, { uRide, uDir } = this.uniforms, { trails } = this;
    // The menu flies a plain run without rides, and after the finish the traffic goes on.
    this.clock = !run.rides ? time : run.state === 'finished' ? this.clock + dt : run.time;
    trails.begin();
    rides.forEach(({ from, to, r, u, speed, every, phase = 0, kind }, i) => {
      const mesh = this.ships[i], near = track.at((from + to) / 2, _t).distanceTo(eye) < (this.light ? 760 : 1500), now = ((((this.clock + phase) % every) + every) % every) * speed;
      mesh.visible = near;
      for (let j = 0; j < 2; j++) {
        // The one flying in takes the place of the one that has flown off.
        const s = from + (j ? (now + every * speed > to - from + TAIL ? now - every * speed : now + every * speed) : now), on = near && s > from - LEAD && s < to + TAIL, slot = i * 2 + j, before = Math.max(0, from - s) / LEAD, after = Math.max(0, s - to) / TAIL, off = before + after;
        uRide.value[slot].w = 0;
        if (!on) { mesh.setMatrixAt(j, _m.makeScale(0, 0, 0)); continue; }
        const c = THREE.MathUtils.clamp(s, from, to), side = Math.sign(r) || 1;
        track.place(c, r, u, _p); track.tangent(c, _t); track.right(c, _r);
        // They come down from behind and above, and peel away to the side with a roll.
        if (s !== c) { _p.addScaledVector(_t, s - c); _p.addScaledVector(_r, side * (after * after * 190 + before * before * 70)); _p.y += before * before * 120 + after * after * 60; }
        const yaw = Math.atan2(-_t.x, -_t.z) - side * after * 0.9;
        _q.setFromEuler(_e.set(Math.asin(THREE.MathUtils.clamp(_t.y, -1, 1)) * 0.6 + after * 0.25 - before * 0.2, yaw, -side * after * 1.1 + Math.sin(this.clock * 1.4 + i) * 0.03, 'YXZ'));
        mesh.setMatrixAt(j, _m.compose(_p, _q, _s));
        uRide.value[slot].set(_p.x, _p.y, _p.z, THREE.MathUtils.smoothstep(1 - off, 0.7, 1)); uDir.value[slot].copy(_t);
        _r.set(_m.elements[8], _m.elements[9], _m.elements[10]);
        for (const [x, y, z, w, hue] of JETS[kind]) trails.put(_t.set(x, y, z).applyMatrix4(_m), _r, w, w * 15, HUES[hue], 1.3);
      }
      mesh.instanceMatrix.needsUpdate = near;
    });
    trails.end();
    const heat = this.heat.uHeat.value;
    for (let i = 0; i < pads.length; i++) { const since = run.padAt ? run.time - run.padAt[i] : 9; heat[i] = (onBeat(pads[i].beat, this.clock) ? 1 : 0.12) + (since >= 0 && since < 1 ? (1 - since) ** 2 : 0); }
  }

  dispose() {
    for (const m of this.ships) { m.geometry.dispose(); m.dispose(); }
    for (const m of this.fx.children) { m.geometry.dispose(); m.material.dispose(); }
  }
}
