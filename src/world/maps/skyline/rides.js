import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { onBeat } from '../../../race/Racer.js';
import { AMBER, CYAN, K, Kit, WARM, ngon, rect, scale, shift } from './kit.js';
import { DARK, PALE, RUST, lit, metal, neon } from './parts.js';
import { EXPRESS_SIDE, EXPRESS_UP, RAIL_SIDE, RAIL_UP, expressCurve, railCurve } from './pieces.js';
import { EXPRESS } from './course.js';
import { liteGeometry, liteMaterial } from './lite.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
const additive = (a) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...a });
const smooth = THREE.MathUtils.smoothstep;

// One wagon of the maglev. The nose is the same wagon drawn to a point.
function wagon(nose) {
  const k = new Kit(), a = [[-1.7, 0.4], [1.7, 0.4], [2.0, 1.5], [1.75, 3.2], [1.0, 3.9], [-1.0, 3.9], [-1.75, 3.2], [-2.0, 1.5]];
  const cuts = nose ? [[10.5, 1, 0], [-3, 1, 0], [-7, 0.86, -0.1], [-9.6, 0.56, -0.2], [-11, 0.22, -0.2]] : [[10.3, 1, 0], [-10.3, 1, 0]];
  for (let i = 0; i < cuts.length - 1; i++) for (let j = 0; j < 8; j++) {
    const e = (j + 1) % 8, [z0, s0, d0] = cuts[i], [z1, s1, d1] = cuts[i + 1], at = (p, z, s, d) => [p[0] * s, 0.4 + (p[1] - 0.4) * s + d, z], len = z0 - z1, side = j === 2 || j === 6;
    if (side && i === 0) lit(k, { tint: [1.0, 0.86, 0.66], w: 1.9, h: 3 }); else metal(k, j === 0 ? DARK : j === 1 || j === 7 ? [0.50, 0.52, 0.55] : [0.42, 0.44, 0.47]);
    k.quad([at(a[j], z0, s0, d0), at(a[j], z1, s1, d1), at(a[e], z1, s1, d1), at(a[e], z0, s0, d0)], [[0, 0.2], [len, 0.2], [len, 2.2], [0, 2.2]]);
  }
  for (const s of [-1, 1]) { neon(k, CYAN, 1.7).bar([s * 2.02, 1.5, nose ? 10.3 : 10.2], [s * 2.02, 1.5, nose ? -3 : -10.2], 0.07); metal(k, DARK).box(s * 1.95, 1.6, nose ? 6 : 0, 0.12, 2.0, 1.3); }
  metal(k, DARK).box(0, 0.6, 10.4, 2.8, 2.9, 0.5); if (!nose) for (const z of [-6, 1, 6]) k.box(0, 3.9, z, 1.6, 0.4, 2.6);
  if (nose) neon(k, WARM, 3).box(0, 0.75, -10.9, 1.5, 0.22, 0.3);
  return k;
}

// The hook itself: a caged light on whatever carries it. The origin is where your rope lands.
function cage(k) {
  metal(k, [0.45, 0.30, 0.10]);
  for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]]) { const p = [[1.7, 0, 0], [0, 0, 1.7], [-1.7, 0, 0], [0, 0, -1.7]]; k.bar(p[a], p[b], 0.13).bar(p[a], [0, 1.9, 0], 0.11).bar(p[a], [0, -1.9, 0], 0.11); }
  k.use(K.NEON, { tint: [1.0, 0.72, 0.22], w: 3 }).box(0, -0.8, 0, 1.3, 1.6, 1.3, { bottom: true });
}

// An outrigger from a wagon with the hook on its cable. The rail runs `side` and `up` of the course.
const outrigger = (side, up) => (k, plan) => {
    const x = side - plan.r, y = up - plan.u + 3;
    metal(k, PALE).bar([0, y + 1.5, 0], [x - 1.5, y, 3], 0.28).bar([0, y + 1.5, 0], [x - 1.5, y, -3], 0.28).bar([0, y + 1.5, 0], [x - 1.2, y + 3, 0], 0.16).bar([0, 1.9, 0], [0, y + 1.5, 0], 0.08);
    for (let i = 1; i < 5; i++) { const t = i / 5; k.bar([x * t, y + 1.5 * (1 - t), 3 * t], [x * t, y + 1.5 * (1 - t), -3 * t], 0.12); }
    neon(k, AMBER, 2).bar([0.5, y + 1.1, 0], [x - 2, y - 0.4, 0], 0.09); metal(k, RUST).box(0, y + 0.9, 0, 1.6, 1.2, 1.6, { bottom: true });
};

const RIGS = {
  maglev: outrigger(RAIL_SIDE, RAIL_UP),
  express: outrigger(EXPRESS_SIDE, EXPRESS_UP),
  // Three courier drones in a wedge, the leader with a parcel and the hook under it.
  convoy(k) {
    for (const [x, y, z] of [[0, 7, 0], [-9, 9.5, 9], [9, 9.5, 9]]) k.at(x, y, z, 0, () => {
      metal(k, [0.30, 0.31, 0.34]).prism(scale(rect(2.6, 6), 0.7, 0.8), -0.7, 0, { to: rect(2.6, 6), solid: false }).prism(rect(2.6, 6), 0, 1.1, { to: scale(rect(2.6, 6), 0.6, 0.75), solid: false }).cap(scale(rect(2.6, 6), 0.6, 0.75), 1.1, { solid: false }).cap(scale(rect(2.6, 6), 0.7, 0.8), -0.7, { up: false, solid: false });
      for (const [a, b] of rect(7.4, 6.4)) { metal(k, DARK).bar([0, 0.2, b * 0.4], [a, 0.5, b], 0.16); const p = shift(ngon(1.9, 12), a, b); metal(k, PALE).prism(p, 0.3, 0.8, { solid: false, smooth: true }).prism([...p].reverse(), 0.3, 0.8, { solid: false }); metal(k, [0.02, 0.02, 0.025]).cap(p, 0.45, { solid: false }).cap(p, 0.42, { up: false, solid: false }); neon(k, CYAN, 1.6).box(a, 0.15, b, 0.4, 0.12, 0.4, { bottom: true }); }
      lit(k, { slot: WARM, w: 2 }).box(0, 0.1, -3.05, 1.6, 0.25, 0.1); neon(k, AMBER, 1.8).box(0, 0.15, 3.05, 1.6, 0.2, 0.1); neon(k, CYAN, 1.2).box(0, -0.75, 0, 0.3, 0.08, 4, { bottom: true });
      if (!x) metal(k, RUST).box(0, -3, 0, 2.4, 2.2, 3.4, { bottom: true });
    });
    metal(k, PALE).bar([0, 1.9, 0], [0, 4, 0], 0.09);
  },
  // An advertising ship low over the square, trailing its mooring line.
  blimp(k) {
    const n = 18, m = 16, L = 74, R = 13, at = (i, j) => { const t = i / n, a = (j / m) * Math.PI * 2, r = Math.sin(Math.PI * (0.02 + 0.96 * t)) ** 0.55 * (1 - 0.22 * t) * R; return [Math.cos(a) * r, Math.sin(a) * r, (t - 0.5) * L]; };
    k.at(-13, 64, 10, 0, () => {
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { metal(k, i % 4 === 0 ? [0.13, 0.135, 0.15] : [0.21, 0.215, 0.235]); const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]; k.quad(q, [[j * 5, i * 4], [j * 5 + 5, i * 4], [j * 5 + 5, i * 4 + 4], [j * 5, i * 4 + 4]], { normals: q.map(([x, y, z]) => new THREE.Vector3(x, y, z * 0.12).normalize().toArray()) }); }
      for (const a of [0.25, 0.75, 1.25, 1.75]) { const c = Math.cos(a * Math.PI), s = Math.sin(a * Math.PI), p = [[c * 5, s * 5, 26], [c * 16, s * 16, 33], [c * 16, s * 16, 40], [c * 3, s * 3, 38]], uv = [[0, 0], [9, 0], [9, 9], [0, 9]]; metal(k, PALE).quad(p, uv).quad([...p].reverse(), uv); }
      metal(k, DARK).box(0, -16.4, -4, 5, 3.6, 22, { bottom: true }); lit(k, { slot: WARM, w: 1.2, h: 3 }).box(0, -15.2, -4, 5.1, 1.3, 21, { top: false });
      for (const s of [-1, 1]) k.at(s * 12.6, 0, -1, (s * Math.PI) / 2, () => { metal(k, DARK).box(0, -8, 0, 42, 16, 0.8, { bottom: true }); k.use(K.SCREEN, { w: 40, h: 14.4, seed: s > 0 ? 0.02 : 0.14 }).panel(0, -7.2, 0.6, 40, 14.4, 40, 14.4, false); });
      for (let i = 1; i < n; i += 4) neon(k, WARM, 2).box(...at(i, m * 0.75), 0.8, 0.5, 0.8);
    });
    metal(k, PALE).bar([0, 1.9, 0], [-13, 48, 6], 0.12); for (let y = 6; y < 46; y += 6) { const t = (y - 1.9) / 46; k.use(K.NEON, { tint: [1, 0.72, 0.22], w: 2 }).box(-13 * t, y, 6 * t, 0.5, 0.5, 0.5, { bottom: true }); }
  },
};

const HORN = 9, WAGON = 21.4;
// A rail, and where along it you are for a distance along the course.
const line = (track, curve, side, up, near) => ({ curve, side, up, length: curve.getLength(), table: Array.from({ length: 121 }, (_, i) => track.project(curve.getPointAt(i / 120, _p), near, 460, 460)) });

// Rides, their hooks, the light that runs ahead of them, and the overclock rings.
export class Rides {
  constructor(level) {
    const { track } = level;
    this.level = level;
    this.lines = { maglev: line(track, railCurve(track), RAIL_SIDE, RAIL_UP, 1270), express: line(track, expressCurve(track), EXPRESS_SIDE, EXPRESS_UP, 3080) };
    // The express is as long as the wait for its last hook.
    this.length = Math.ceil(((EXPRESS.hooks - 1) * EXPRESS.gap) / WAGON) + 3;
    this.cars = 8;
    const inst = (n) => new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => [0.31, 1.3, 0.1, 0][i % 4]), 4);
    const mesh = (kit, n) => {
      const m = new THREE.InstancedMesh(undefined, undefined, n);
      m.build = { full: () => kit().geometry().setAttribute('aInst', inst(n)), lite: () => liteGeometry(kit()) };
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return m;
    };
    this.wagons = [mesh(() => wagon(true), 4), mesh(() => wagon(false), 2 * (this.cars - 2))];
    this.night = [mesh(() => wagon(true), 2), mesh(() => wagon(false), this.length)];
    this.rigs = level.rides.map((plan) => mesh(() => { const k = new Kit(); RIGS[plan.kind]?.(k, plan); cage(k); return k; }, 2));
    this.solid = [...this.wagons, ...this.night, ...this.rigs];
    this.uniforms = { ...ATMOS, uRide: { value: Array.from({ length: Math.max(1, level.rides.length * 2) }, () => new THREE.Vector4()) }, uDir: { value: Array.from({ length: Math.max(1, level.rides.length * 2) }, () => new THREE.Vector3(0, 0, -1)) } };
    this.pads = { ...ATMOS, uHeat: { value: new Float32Array(Math.max(1, level.pads.length)) } };
    this.clear = [this.#lights(level.rides.length * 2)];
    this.#rings(level);
    this.clock = 0;
  }

  // Per hook one halo and a train of arrowheads running ahead of it, so you see it coming.
  #lights(n) {
    const g = new THREE.InstancedBufferGeometry(), each = HORN + 1, at = new Float32Array(n * each * 2);
    for (let i = 0; i < n * each; i++) { at[i * 2] = Math.floor(i / each); at[i * 2 + 1] = i % each; }
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 2));
    g.instanceCount = n * each;
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial(additive({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `attribute vec2 aAt; uniform vec4 uRide[${n}]; uniform vec3 uDir[${n}], uClock; varying vec2 vQ; varying float vK, vP;
        void main() { vec4 ride = uRide[int(aAt.x)]; vec3 dir = uDir[int(aAt.x)]; vQ = position.xy; vK = aAt.y; vec4 mv;
          if (vK < 0.5) { mv = viewMatrix * vec4(ride.xyz, 1.0); mv.xyz += vec3(position.xy, 0.0) * max(9.0, -mv.z * 0.034) + normalize(-mv.xyz) * 2.0; vP = 1.0; }
          else { float run = 8.0 + vK * 13.0; vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0))); vP = (1.0 - vK / ${HORN + 1}.0) * (0.35 + 0.65 * smoothstep(0.55, 1.0, sin(uClock.x * 9.0 - vK * 0.9)));
            mv = viewMatrix * vec4(ride.xyz + dir * (run + position.y * 3.0) + side * position.x * 3.4, 1.0); vP *= smoothstep(14.0, 60.0, -mv.z); }
          gl_Position = ride.w > 0.01 ? projectionMatrix * mv : vec4(0.0, 0.0, 9.0, 1.0); vP *= ride.w; }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vK, vP; void main() { vec3 c = vec3(1.0, 0.62, 0.16); float k;
          if (vK < 0.5) { float r = length(vQ); if (r > 1.0) discard; k = pow(1.0 - r, 2.4) * 0.55 + smoothstep(0.05, 0.0, abs(r - 0.42)) * 0.35 + exp(-r * r * 40.0); }
          else k = smoothstep(0.34, 0.16, abs(vQ.y - 0.35 + abs(vQ.x) * 0.9)) * step(abs(vQ.x), 0.96) * 1.3;
          gl_FragColor = vec4(c * k * vP, 1.0); }`,
      side: THREE.DoubleSide,
    })));
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    return mesh;
  }

  #rings(level) {
    const n = level.pads.length, tilt = new THREE.Matrix4(), side = 6, pos = [], kind = [], idx = [];
    // A six sided frame of light with arrowheads inside that fly the way it throws you.
    const band = (r0, r1, z0, z1, id) => { for (let i = 0; i < side; i++) { const a = (i / side) * Math.PI * 2, b = ((i + 1) / side) * Math.PI * 2, base = pos.length / 3; for (const [q, r, z] of [[a, r0, z0], [b, r0, z0], [b, r1, z1], [a, r1, z1]]) { pos.push(Math.cos(q) * r, Math.sin(q) * r, z); kind.push(id, r); } idx.push(base, base + 1, base + 2, base, base + 2, base + 3); } };
    band(0.90, 1.0, 0.10, 0.10, 0); band(1.0, 1.0, 0.10, -0.10, 0); band(1.0, 0.90, -0.10, -0.10, 0); band(0.90, 0.90, -0.10, 0.10, 0);
    band(1.10, 1.13, 0.0, 0.0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 2)); g.setIndex(idx);
    const glass = new THREE.CircleGeometry(0.9, 6), matrices = level.pads.map((p) => {
      (p.way ? _t.fromArray(p.way) : level.track.tangent(p.s + 20, _t)).multiplyScalar(p.kick);
      _t.setY(_t.y + p.lift * 0.6).normalize();
      return tilt.lookAt(new THREE.Vector3(), _t, new THREE.Vector3(0, 1, 0)).scale(new THREE.Vector3(p.radius, p.radius, p.radius)).setPosition(p.position).clone();
    });
    const place = (m) => { matrices.forEach((x, i) => m.setMatrixAt(i, x)); m.geometry.setAttribute('aPad', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); m.frustumCulled = false; return m; };
    const head = `attribute float aPad; uniform float uHeat[${Math.max(1, n)}]; varying float vHeat; varying vec2 vP;`;
    this.solid.push(place(new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: this.pads, side: THREE.DoubleSide,
      vertexShader: `${head} attribute vec2 aKind; varying vec2 vKind; void main() { vKind = aKind; vP = position.xy; vHeat = uHeat[int(aPad)]; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uClock; varying float vHeat; varying vec2 vKind, vP; void main() { float a = atan(vP.y, vP.x), run = 0.55 + 0.45 * smoothstep(0.2, 1.0, sin(a * 6.0 - uClock.x * 8.0)); vec3 c = mix(vec3(0.62, 0.10, 1.0), vec3(1.0, 0.35, 0.95), run); gl_FragColor = vec4((vKind.x > 0.5 ? vec3(1.0, 0.8, 1.0) * 1.2 : c * (0.5 + 1.5 * run)) * (0.18 + 0.95 * min(vHeat, 1.0) + max(vHeat - 1.0, 0.0) * 3.0), 1.0); }`,
    }), n)));
    const film = place(new THREE.InstancedMesh(glass, new THREE.ShaderMaterial(additive({
      uniforms: this.pads, side: THREE.DoubleSide,
      vertexShader: `${head} varying float vD; void main() { vP = position.xy; vHeat = uHeat[int(aPad)]; vec4 mv = viewMatrix * instanceMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'uniform vec3 uClock; varying float vHeat, vD; varying vec2 vP; void main() { float v = fract(vP.y * 1.3 + abs(vP.x) * 1.1 - uClock.x * 1.6), k = smoothstep(0.0, 0.08, v) * smoothstep(0.34, 0.16, v) * smoothstep(0.80, 0.30, length(vP)); gl_FragColor = vec4(vec3(0.85, 0.30, 1.0) * (k * 0.75 + 0.05) * min(vHeat, 1.0) * smoothstep(6.0, 40.0, vD) + vec3(1.0, 0.6, 1.0) * max(vHeat - 1.0, 0.0) * 0.8, 1.0); }',
    })), n));
    film.renderOrder = 5;
    this.clear.push(film);
  }

  setQuality(q) {
    if (this.light === q.light) return;
    this.light = q.light;
    for (const m of [...this.wagons, ...this.night, ...this.rigs]) {
      m.geometry.dispose();
      m.geometry = q.light ? m.build.lite() : m.build.full();
      m.material = q.light ? liteMaterial(true) : this.material;
    }
  }

  // Where a rail is at a distance along the course, as a share of its own length.
  #along({ table: t, length }, s) {
    let lo = 0, hi = t.length - 1;
    if (s <= t[0]) return (s - t[0]) / length;
    if (s >= t[hi]) return 1 + (s - t[hi]) / length;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= s) lo = m; else hi = m; }
    return (lo + (s - t[lo]) / Math.max(0.01, t[hi] - t[lo])) / (t.length - 1);
  }

  // Puts a wagon on its rail, or away when it is off either end. `back` turns the tail nose round.
  #wagon(mesh, i, { curve }, u, back) {
    const inside = u > 0 && u < 1;
    if (inside) { curve.getPointAt(u, _p); curve.getTangentAt(u, _t); _p.y += 0.6; _q.setFromEuler(_e.set(Math.asin(_t.y) * (back ? -1 : 1), Math.atan2(-_t.x, -_t.z) + (back ? Math.PI : 0), 0, 'YXZ')); }
    mesh.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(inside ? 1 : 0)));
  }

  #train(head, base, on) {
    for (let c = 0; c < this.cars; c++) {
      const nose = c === 0 || c === this.cars - 1;
      this.#wagon(this.wagons[nose ? 0 : 1], nose ? base * 2 + (c ? 1 : 0) : base * (this.cars - 2) + c - 1, this.lines.maglev, on ? head - (c * WAGON) / this.lines.maglev.length : -1, c && nose);
    }
  }

  // The whole night express, nose to tail, by the race clock.
  #express(eye) {
    const { express } = this.lines, { from, speed, first, hooks, gap } = EXPRESS, [noses, cars] = this.night, s = from + (this.clock - first) * speed + 10, n = this.length;
    const on = s > express.table[0] - 40 && this.clock < first + ((hooks + 9) * gap) / speed && this.level.track.at(from, _t).distanceTo(eye) < (this.light ? 700 : 1300);
    noses.visible = cars.visible = on;
    if (!on) return;
    const head = this.#along(express, s);
    for (let c = 0; c <= n; c++) this.#wagon(c === 0 || c === n ? noses : cars, c === 0 ? 0 : c === n ? 1 : c - 1, express, head - (c * WAGON) / express.length, c === n);
    noses.instanceMatrix.needsUpdate = cars.instanceMatrix.needsUpdate = true;
  }

  update(dt, time, run, eye) {
    const { track, rides, pads } = this.level;
    // Race time, so what you see is where the rules say it is. After the finish the city goes on.
    this.clock = !run.rides ? time : run.state === 'finished' ? this.clock + dt : run.time;
    rides.forEach((plan, i) => {
      const { from, to, r, u, speed, every, phase = 0, kind, first = -Infinity, last = Infinity } = plan, rail = this.lines[kind], mesh = this.rigs[i], mid = track.at((from + to) / 2, _t).distanceTo(eye) < (this.light ? 560 : 900);
      mesh.visible = mid;
      if (kind === 'maglev') this.wagons[0].visible = this.wagons[1].visible = mid;
      const now = ((((this.clock + phase) % every) + every) % every) * speed;
      for (let j = 0; j < 2; j++) {
        // The one on its way in shares the slot of the one that left.
        const lead = 190, tail = 180, s = from + (j ? (now + every * speed > to - from + tail ? now - every * speed : now + every * speed) : now), entered = this.clock - (s - from) / speed;
        const on = mid && s > from - lead && s < to + tail && entered > first - 0.01 && entered < last + 0.01, slot = i * 2 + j, live = s >= from && s <= to;
        const drift = Math.max(0, from - s) / lead + Math.max(0, s - to) / tail, at = this.uniforms.uRide.value[slot];
        if (kind === 'maglev') this.#train(this.#along(rail, s + 9), j, on);
        const c = THREE.MathUtils.clamp(s, 0, track.length);
        track.place(c, r, u, _p); track.tangent(c, _t);
        if (s > track.length) _p.addScaledVector(_t, s - track.length);
        if (!rail) _p.y += drift * drift * 90;
        else if (!live) { const a = this.#along(rail, s); if (a > 0 && a < 1) { rail.curve.getPointAt(a, _p); _p.y += u - rail.up; _p.addScaledVector(track.right(c, _s), r - rail.side); } }
        this.uniforms.uDir.value[slot].copy(_t);
        at.set(_p.x, _p.y, _p.z, on ? smooth(1 - drift, 0, 0.5) : 0);
        _q.setFromEuler(_e.set(0, Math.atan2(-_t.x, -_t.z), 0));
        mesh.setMatrixAt(j, _m.compose(_p, _q, _s.setScalar(on ? 1 : 0)));
      }
      mesh.instanceMatrix.needsUpdate = mid;
      if (kind === 'maglev' && mid) for (const m of this.wagons) m.instanceMatrix.needsUpdate = true;
    });
    this.#express(eye);
    const heat = this.pads.uHeat.value;
    for (let i = 0; i < pads.length; i++) {
      const since = run.padAt ? run.time - run.padAt[i] : 9;
      heat[i] = onBeat(pads[i].beat, this.clock) ? 1 : 0.12;
      if (since >= 0 && since < 1) heat[i] += (1 - since) ** 2;
    }
  }

  dispose() {
    for (const m of this.solid) { m.geometry.dispose(); m.dispose(); if (m.material.isShaderMaterial && m.material !== liteMaterial(true)) m.material.dispose(); }
  }
}
