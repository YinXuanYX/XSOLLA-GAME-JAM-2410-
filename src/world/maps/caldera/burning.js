import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { made } from '../../../core/made.js';
import { noise3, ridged3, rng } from '../../../core/noise.js';
import { FLIGHT } from '../../../core/constants.js';
import { PLAYER_UNIFORM } from '../../foliage.js';
import { billboards } from '../../markers.js';
import { racers } from './breath.js';
import { EMBER_GLSL, LAKE, LAVA } from './lava.js';

const quads = (count, seed) => {
  const g = new THREE.InstancedBufferGeometry(), r = rng(seed);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, () => r()), 4));
  g.setAttribute('aId', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i), 1));
  g.instanceCount = count;
  return g;
};
const OVER = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// ---- bombs ----

const TAIL = 34, REACH = 62;
export const HITS = 3;
const DROP = 1.25;  // seconds one of the loose ones takes from the sky into the lake
const GLOW = 'void main() { float r = length(vQ); if (r > 1.0) discard; gl_FragColor = vec4(vTint.rgb * (pow(1.0 - r, 2.6) * 0.55 + exp(-r * r * 26.0) * 0.6) * vTint.a, 1.0); }';

function boulder(detail) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 3.3 * (0.86 + 0.42 * (ridged3(x * 1.1 + 3, y * 1.1, z * 1.1, 3) - 0.4) + 0.10 * noise3(x * 4, y * 4, z * 4)); p.setXYZ(i, x * k * 1.12, y * k * 0.92, z * k); }
  g.computeVertexNormals();
  return g;
}

// Rocks the mountain has thrown out, each dragging fire and smoke down the way it came. Those that fall beside the line
// are rides for you to hook. A few loose ones go over your head on the way home and hit the lake in front of you.
export class HookBombs {
  constructor(level) {
    this.track = level.track;
    this.plans = level.rides;
    this.home = level.course.mountain.shore - 240;
    this.loose = Array.from({ length: HITS }, (_, i) => ({ born: -99, wait: 0.6 + i * 0.5, from: new THREE.Vector3(), to: new THREE.Vector3(), hit: -99 }));
    this.random = rng(9);
    const n = this.plans.length + HITS;
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, tLava: LAVA.tLava, uAt: { value: Array.from({ length: n * 3 }, () => new THREE.Vector4()) } };
    this.full = made('caldera bomb', () => boulder(12)); this.simple = made('caldera plain bomb', () => boulder(2));
    this.rocks = new THREE.InstancedMesh(this.full, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: 'varying vec3 vP, vN, vW; void main() { vP = position; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vN = mat3(instanceMatrix) * normal; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN, vW; uniform sampler2D tLava, tDetail; ${SKY_GLSL}${EMBER_GLSL}
        void main() {
          vec3 n = normalize(vN), w = abs(normalize(vP)); w /= w.x + w.y + w.z;
          vec4 a = texture2D(tLava, vP.zy * 0.050) * w.x + texture2D(tLava, vP.xz * 0.050 + 0.3) * w.y + texture2D(tLava, vP.xy * 0.050 + 0.7) * w.z;
          float crack = smoothstep(0.40, 0.06, a.r), up = 0.5 + 0.5 * n.y;
          vec3 c = vec3(0.030, 0.026, 0.026) * (0.5 + a.b) * (uMid * 5.0 * up + uSunCol * max(dot(n, uSunDir), 0.0) * 0.8 + 0.5) + ember(max(crack * 1.02, 0.26 + 0.18 * a.b));
          #ifdef LIGHT
            gl_FragColor = vec4(min(c, vec3(1.6, 1.0, 0.4)), 1.0);
          #else
            gl_FragColor = vec4(applyAir(c, cameraPosition, vW - cameraPosition), 1.0);
          #endif
        }`,
    }), n);
    this.rocks.frustumCulled = false;
    // The tail is a bent line through three points, because the way it came is bent.
    this.tail = new THREE.Mesh(quads(n * TAIL, 77), new THREE.ShaderMaterial({
      ...OVER, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute float aId; uniform vec4 uAt[${n * 3}]; uniform vec3 uClock; varying vec2 vQ; varying vec4 vK; varying vec3 vW;
        void main() {
          int i = int(aId / ${TAIL.toFixed(1)}); vec4 a = uAt[i * 3], b = uAt[i * 3 + 1], c = uAt[i * 3 + 2]; vQ = position.xy; vK = vec4(aSeed.xy, 0.0, 0.0); vW = vec3(0.0); gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          if (a.w <= 0.0) return;
          float k = fract(aSeed.z + uClock.x * 1.15); k = k * k * 0.75 + k * 0.25;
          vec3 p = mix(mix(a.xyz, b.xyz, k), mix(b.xyz, c.xyz, k), k) + (aSeed.xyw - 0.5) * vec3(1.6, 1.6, 1.6) * (1.0 + k * 5.0);
          vK.z = (1.0 - k) * smoothstep(0.0, 0.05, k) * a.w * smoothstep(6.0, 26.0, distance(p, cameraPosition)); vK.w = k;
          vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * mix(3.0, 8.5, sqrt(k)) * (0.75 + 0.5 * aSeed.x); vW = p;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vK; varying vec3 vW; uniform sampler2D tDetail; ${SKY_GLSL}${EMBER_GLSL}
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          float n = texture2D(tDetail, vQ * 0.16 + vK.xy).r, hot = exp(-vK.w * 6.5), a = smoothstep(0.34, 0.74, n + (1.0 - r) * 0.62 - 0.16) * smoothstep(1.0, 0.45, r) * vK.z;
          vec3 smoke = mix(vec3(0.04, 0.036, 0.040), (uMid + uHorizon) * 0.4 + uSunCol * 0.03, clamp(0.4 + vQ.y * 0.6, 0.0, 1.0));
          gl_FragColor = vec4((smoke * (1.0 - hot) + ember(0.34 + hot * 0.75 - r * 0.34 + (n - 0.5) * 0.7) * hot) * a, a * mix(0.85, 0.35, hot));
        }`,
    }));
    this.tail.frustumCulled = false;
    this.tail.renderOrder = 3;
    this.glow = billboards(n, GLOW);
  }

  // `tail` says where it was: called with 1 and 2 for halfway down the tail and its end.
  #show(i, time, p, tail) {
    const { aPos, aTint, aSize } = this.glow.geometry.attributes, at = this.uniforms.uAt.value;
    at[i * 3].w = Number(Boolean(p));
    aTint.setXYZW(i, 1.0, 0.62, 0.22, Number(Boolean(p)));
    if (!p) return void this.rocks.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.any = true;
    this.rocks.setMatrixAt(i, _m.makeRotationFromEuler(_e.set(time * 2.1 + i, time * 1.3 + i * 2, 0)).setPosition(p));
    at[i * 3].set(p.x, p.y, p.z, 1);
    for (const k of [1, 2]) { tail(k, _p); at[i * 3 + k].set(_p.x, _p.y, _p.z, 1); }
    aPos.setXYZ(i, p.x, p.y, p.z);
    aSize.setXY(i, 11, 0.018);
  }

  update(time, run) {
    const { aPos, aTint, aSize } = this.glow.geometry.attributes;
    this.any = false;
    this.plans.forEach((plan, i) => {
      const ride = run.rides?.[i], shown = Boolean(ride) && !ride.out && ride.s > plan.from, back = shown ? Math.min(REACH, ride.s - plan.from) : 0;
      this.#show(i, time, shown ? ride.position : null, (k, out) => this.track.place(ride.s - (back * k) / 2, plan.r, plan.u + k * 0.8, out));
    });
    const r = this.random, home = run.state === 'running' && run.s > this.home;
    this.loose.forEach((rock, i) => {
      if (home && time > rock.born + DROP + rock.wait) {
        this.track.place(Math.min(this.track.length + 60, run.s + r.range(170, 330)), r.sign() * r.range(40, 105), 0, rock.to).setY(LAKE);
        rock.from.copy(rock.to).add(_p.set(r.range(-70, 70), r.range(250, 330), r.range(170, 260)));
        Object.assign(rock, { born: time, wait: r.range(0.15, 0.9), hit: time + DROP, told: false });
      }
      const k = (time - rock.born) / DROP, on = k >= 0 && k < 1;
      this.#show(this.plans.length + i, time, on ? _q.lerpVectors(rock.from, rock.to, k * (0.75 + 0.25 * k)) : null, (j, out) => { const b = Math.max(0, k - j * 0.10); out.lerpVectors(rock.from, rock.to, b * (0.75 + 0.25 * b)); });
      if (k < 1 || rock.told || !(time - rock.hit < 1)) return;
      rock.told = true;
      run.emit('impact', { distance: rock.to.distanceTo(run.flight.position) });
    });
    this.rocks.visible = this.tail.visible = this.glow.visible = this.any;
    if (this.any) this.rocks.instanceMatrix.needsUpdate = aPos.needsUpdate = aTint.needsUpdate = aSize.needsUpdate = true;
  }

  setQuality(q) {
    this.rocks.geometry = q.light ? this.simple : this.full;
    this.tail.geometry.instanceCount = (this.plans.length + HITS) * TAIL * (q.flat ? 0 : 1);
    const { material } = this.rocks;
    if (!!material.defines.LIGHT === !!q.light) return;
    if (q.light) material.defines.LIGHT = 1;
    else delete material.defines.LIGHT;
    material.needsUpdate = true;
  }

  dispose() { this.full.dispose(); this.simple.dispose(); this.rocks.material.dispose(); this.rocks.dispose(); }
}

// ---- people on fire ----

const SEATS = 9, EACH = 44, FAST = FLIGHT.CAP + 8;

// Everyone who burns, drawn as a comet. Your own fire comes from the race rules. Rivals only send where they are and how
// fast, so up here whoever is faster than hooks alone can make them is on fire.
export class Blaze {
  constructor() {
    this.at = Array.from({ length: SEATS }, () => new THREE.Vector4());
    this.way = Array.from({ length: SEATS }, () => new THREE.Vector4(0, 0, 1, 0));
    this.heat = new Float32Array(SEATS);
    this.mesh = new THREE.Mesh(quads(SEATS * EACH, 21), new THREE.ShaderMaterial({
      ...OVER, uniforms: { ...ATMOS, tDetail: { value: detailTexture() }, uAt: { value: this.at }, uWay: { value: this.way } },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute float aId; uniform vec4 uAt[${SEATS}], uWay[${SEATS}]; uniform vec3 uClock; varying vec2 vQ; varying vec4 vK;
        void main() {
          int i = int(aId / ${EACH.toFixed(1)}); vec4 a = uAt[i], w = uWay[i]; vQ = position.xy; vK = vec4(aSeed.xy, 0.0, 0.0); gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          if (a.w <= 0.01) return;
          bool mine = i == 0;
          float k = fract(aSeed.z + uClock.x * mix(3.1, 4.6, aSeed.w)), turn = aSeed.x * 25.13, wide = mix(0.25, 0.62, aSeed.y);
          vec3 back = -w.xyz, side = normalize(cross(back, vec3(0.02, 1.0, 0.01))), up = cross(side, back);
          vec3 p = a.xyz + (side * cos(turn) + up * sin(turn) * 1.5) * wide * (1.0 - 0.4 * k) + back * (0.35 + k) * (mine ? 2.6 : 9.5) * (0.6 + 0.7 * a.w) + vec3(0.0, 0.5 * k, 0.0);
          float size = mix(0.30, 0.09, k) * (0.7 + 0.6 * aSeed.y) * (0.70 + 0.45 * a.w) * (mine ? 1.0 : 2.4);
          size = max(size, distance(p, cameraPosition) * 0.0022);
          vK.z = smoothstep(0.0, 0.12, k) * (1.0 - k) * min(1.0, a.w * 1.6) * smoothstep(1.6, 4.2, distance(p, cameraPosition)); vK.w = k;
          vec3 axis = normalize(back + vec3(0.0, 0.25, 0.0)), wideAxis = normalize(cross(axis, normalize(cameraPosition - p)));
          gl_Position = projectionMatrix * viewMatrix * vec4(p + wideAxis * position.x * size + axis * position.y * size * 1.9, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vK; uniform sampler2D tDetail; uniform vec3 uClock; ${EMBER_GLSL}
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          float n = texture2D(tDetail, vQ * 0.12 + vK.xy + vec2(0.0, uClock.x * 0.35)).r, a = smoothstep(0.30, 0.72, n + (1.0 - r) * 0.7 - 0.22) * vK.z;
          gl_FragColor = vec4(ember(0.86 - vK.w * 0.40 - r * 0.24 + (n - 0.5) * 0.5) * a * 0.62, a * 0.28);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }

  update(dt, run) {
    const all = racers(run), [x, y, z] = PLAYER_UNIFORM.value;
    let any = false;
    for (let i = 0; i < SEATS; i++) {
      const who = all[i], v = who?.velocity, speed = v?.length() ?? 0, on = !who ? 0 : i ? Number(speed > FAST) * THREE.MathUtils.clamp((speed - FAST) / 12 + 0.35, 0, 1) : run.burn > 0 ? 0.35 + 0.1625 * run.heat : 0;
      this.heat[i] += (on - this.heat[i]) * Math.min(1, dt * (on > this.heat[i] ? 12 : 4));
      if (this.heat[i] < 0.01 || !who) { this.at[i].w = 0; continue; }
      any = true;
      // Yours follows the picture, which runs a hair behind the physics.
      i ? this.at[i].set(who.position.x, who.position.y, who.position.z, this.heat[i]) : this.at[i].set(x, y + 1, z, this.heat[i]);
      if (speed > 1) this.way[i].set(v.x / speed, v.y / speed, v.z / speed, 0);
    }
    this.mesh.visible = any;
  }

  get own() { return this.heat[0]; }
  setQuality(q) { this.mesh.geometry.instanceCount = SEATS * EACH; this.mesh.visible = !q.flat; }
}

const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
