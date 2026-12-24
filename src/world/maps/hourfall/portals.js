import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { bulb } from './stage.js';
import { GLASS } from './route.js';

// Everything on this map that is made of light: the way through a dial, the veil you turn over in, glass and sand.
const TAU = Math.PI * 2, TALL = GLASS.top - GLASS.floor, MID = GLASS.floor + TALL / 2;
const shared = () => ({ ...ATMOS, tDetail: { value: detailTexture() } });
const PLACE = 'varying vec2 vQ; varying vec3 vW, vN; void main() { vQ = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';

// A dial you go in by or come out of. Behind it lies another hour of the day: `near` its horizon, `high` its sky.
export function dial(R, { near = [1.0, 0.56, 0.34], high = [0.30, 0.44, 0.62], light = [1.0, 0.80, 0.52], gain = 1 } = {}) {
  const v = (a) => ({ value: new THREE.Vector3(...a) });
  return new THREE.Mesh(new THREE.CircleGeometry(R, 72), new THREE.ShaderMaterial({
    uniforms: { ...shared(), uR: { value: R }, uNear: v(near), uHigh: v(high), uLight: v(light), uGain: { value: gain } }, side: THREE.DoubleSide,
    vertexShader: PLACE,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec3 vW, vN; uniform sampler2D tDetail; uniform vec3 uClock, uNear, uHigh, uLight; uniform float uR, uGain;
      void main() {
        vec2 q = vQ / uR; float r = length(q), a = atan(q.y, q.x), t = uClock.x; vec3 v = normalize(vW - cameraPosition);
        // The picture lies far behind the disc, so it slides as you come nearer, and it turns slowly like water going down.
        float turn = 0.55 * (1.0 - r) + t * 0.05, c = cos(turn), s = sin(turn); vec2 p = mat2(c, -s, s, c) * q + v.xz * 0.30;
        float w1 = texture2D(tDetail, p * 0.22 + vec2(t * 0.006, 0.0)).r, w2 = texture2D(tDetail, p * 0.55 + w1 * 0.25 - vec2(0.0, t * 0.011)).r, cloud = smoothstep(0.40, 0.72, w1 * 0.6 + w2 * 0.45);
        vec3 sky = mix(uNear, uHigh, smoothstep(-0.25, 0.75, p.y + 0.25 * w1)); vec3 col = mix(sky, uLight * 1.25, cloud * 0.75);
        float sun = length(p - vec2(0.12, -0.05)); col += uLight * (exp(-sun * 5.0) * 1.5 + smoothstep(0.13, 0.10, sun) * 1.4);
        float streak = texture2D(tDetail, vec2(a * 0.95 + r * 0.8, r * 0.35 - t * 0.12)).a; col += uLight * smoothstep(0.55, 1.0, r) * (0.25 + 1.1 * streak * streak);
        col += uLight * smoothstep(0.93, 1.0, r) * 1.6; gl_FragColor = vec4(col * uGain, 1.0);
      }`,
  }));
}

// The veil at both ends of a turnover: hardly there, like heat over a road.
export function veil(R) {
  return new THREE.Mesh(new THREE.CircleGeometry(R, 72), new THREE.ShaderMaterial({
    uniforms: shared(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: PLACE,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec3 vW, vN; uniform sampler2D tDetail; uniform vec3 uClock;
      void main() {
        float r = length(vQ) / ${R.toFixed(1)}, a = atan(vQ.y, vQ.x), t = uClock.x, d = distance(vW, cameraPosition);
        float n = texture2D(tDetail, vec2(a * 0.6366 + t * 0.018, r * 0.5 - t * 0.05)).r, m = texture2D(tDetail, vQ * 0.012 + vec2(t * 0.010, n * 0.2)).r;
        float ring = smoothstep(0.88, 1.0, sin((r * 7.0 + n * 2.2) * 6.283 - t * 1.6)) * smoothstep(0.2, 1.0, r), edge = pow(r, 9.0);
        vec3 c = mix(vec3(1.0, 0.68, 0.34), vec3(0.62, 0.78, 1.0), smoothstep(0.40, 0.62, m));
        gl_FragColor = vec4(c * (edge * (0.35 + 0.6 * n) + ring * 0.16 + smoothstep(0.50, 0.75, m) * 0.05) * smoothstep(4.0, 40.0, d), 1.0);
      }`,
  }));
}

// Real glass: nearly nothing looked at straight on, a mirror at the edges, a little green where it is thick.
export function glass() {
  const n = 72, g = new THREE.LatheGeometry(Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(bulb(i / n), GLASS.floor + TALL * (i / n))), 96).translate(GLASS.x, 0, GLASS.z);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared(), transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: PLACE,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec3 vW, vN; uniform sampler2D tDetail; uniform vec3 uSunDir, uSunCol, uZenith, uMid, uHorizon, uClock;
      void main() {
        vec3 v = normalize(vW - cameraPosition), n = normalize(vN); if (dot(n, v) > 0.0) n = -n;
        // Old glass is never quite even.
        vec2 at = vec2(atan(vW.x - ${GLASS.x.toFixed(2)}, vW.z - ${GLASS.z.toFixed(2)}) * 1.9, vW.y * 0.010); vec2 w = texture2D(tDetail, at).rb - 0.5; n = normalize(n + vec3(w.x, w.y * 0.6, w.x * w.y) * 0.10);
        float face = clamp(-dot(v, n), 0.0, 1.0), fres = 0.035 + 0.965 * pow(1.0 - face, 5.0); vec3 r = reflect(v, n); float up = r.y;
        vec3 sky = mix(mix(uHorizon, uMid, smoothstep(0.0, 0.3, up)), uZenith, smoothstep(0.2, 0.9, up)); sky = mix(sky, uHorizon * 0.35, smoothstep(0.0, -0.4, up));
        // Lit from below by the dial.
        float low = exp(-max(0.0, vW.y - ${GLASS.floor.toFixed(1)}) / 70.0); sky += vec3(1.0, 0.62, 0.28) * low * smoothstep(0.1, -0.7, up) * 1.4;
        float shine = pow(max(dot(r, uSunDir), 0.0), 420.0) * 9.0 + pow(max(dot(r, uSunDir), 0.0), 26.0) * 0.18, dust = smoothstep(0.58, 0.85, texture2D(tDetail, at * vec2(3.0, 2.2)).r) * 0.05;
        float body = fres * 0.92 + 0.030 + dust + pow(1.0 - face, 2.5) * 0.12; vec3 c = sky * fres * 1.15 + uSunCol * shine + (uMid * 0.6 + 0.02) * vec3(0.62, 0.90, 0.80) * (0.05 + pow(1.0 - face, 2.5) * 0.22) + vec3(1.0, 0.62, 0.28) * low * (0.05 + dust);
        gl_FragColor = vec4(c, min(0.95, body));
      }`,
  }));
}

// Sand: a thread through the neck, grains that rain round it and sheets that slide down the funnel above.
export function sand(count = 5200) {
  const root = new THREE.Group(), seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = (Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed.map(Math.abs), 4));
  g.instanceCount = count;
  const grains = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: shared(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; varying vec2 vQ; varying float vK; uniform vec3 uClock;
      void main() {
        // Most fall in the thread, the rest wander out toward the glass.
        float stray = step(0.62, aSeed.w), fall = mix(58.0, 22.0 + 20.0 * aSeed.z, stray), h = fract(aSeed.x - uClock.x * fall / ${TALL.toFixed(1)}), y = ${GLASS.floor.toFixed(1)} + h * ${TALL.toFixed(1)};
        float u = abs(h * 2.0 - 1.0), wide = 24.0 + 44.0 * pow(sin(min(1.0, u * 1.1) * 1.5708), 1.55), r = mix((0.5 + 2.6 * (1.0 - h)) * sqrt(aSeed.z), wide * sqrt(aSeed.y), stray), a = aSeed.y * 6.283 + h * mix(9.0, 2.0, stray);
        vec4 c = viewMatrix * vec4(${GLASS.x.toFixed(2)} + sin(a) * r, y, ${GLASS.z.toFixed(2)} + cos(a) * r, 1.0), d = viewMatrix * vec4(0.0, 1.0, 0.0, 0.0);
        float size = mix(0.10, 0.075, stray); vec2 along = normalize(d.xy + 1e-4), side = vec2(-along.y, along.x); float dist = -c.z; size = max(size, dist * 0.0011);
        c.xy += side * position.x * size + along * position.y * size * mix(9.0, 2.6, stray) * (0.3 + length(d.xy)); vQ = position.xy;
        vK = mix(0.55, 0.50, stray) * smoothstep(2.0, 12.0, dist) * smoothstep(620.0, 260.0, dist) * (0.4 + 0.6 * aSeed.z) * smoothstep(0.0, 0.03, h) * smoothstep(1.0, 0.97, h); gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: 'varying vec2 vQ; varying float vK; void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.70, 0.34) * vK * (1.0 - r), 1.0); }',
  }));
  grains.frustumCulled = false;
  // The sheets: a skin just inside the glass, from the shoulder of the upper bulb to its neck, and below the neck.
  const line = Array.from({ length: 31 }, (_, i) => { const k = 0.52 + (i / 30) * 0.34; return new THREE.Vector2(bulb(k) - 0.9, GLASS.floor + TALL * k); });
  const sheet = new THREE.Mesh(new THREE.LatheGeometry(line, 80).translate(GLASS.x, 0, GLASS.z), new THREE.ShaderMaterial({
    uniforms: shared(), transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vW; uniform sampler2D tDetail; uniform vec3 uClock, uSunCol, uMid;
      void main() {
        float t = uClock.x, a = texture2D(tDetail, vec2(vUv.x * 7.0, vUv.y * 0.5 + t * 0.21)).a, b = texture2D(tDetail, vec2(vUv.x * 19.0 + 0.3, vUv.y * 1.3 + t * 0.46)).a, where = texture2D(tDetail, vec2(vUv.x * 2.0, 0.37)).r;
        float k = smoothstep(0.42, 0.70, where + (1.0 - vUv.y) * 0.22) * smoothstep(0.35, 0.72, a * 0.55 + b * 0.5) * smoothstep(1.0, 0.80, vUv.y) * smoothstep(0.0, 0.05, vUv.y);
        gl_FragColor = vec4(vec3(0.80, 0.56, 0.28) * (uSunCol * 0.16 + uMid * 0.7 + vec3(0.16, 0.10, 0.05)) * (0.7 + 0.6 * b), k * 0.72);
      }`,
  }));
  root.add(grains, sheet);
  return { root, grains };
}

// The rings in the fall and what tells you that you hit one.
export class Rings {
  constructor(pads) {
    this.pads = pads;
    this.mesh = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.040, 10, 72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial(), pads.length);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(pads.length * 3), 3);
    this.mesh.frustumCulled = false;
  }

  update(run, time) {
    this.pads.forEach((pad, i) => {
      const since = run.padAt ? run.time - run.padAt[i] : 99, hit = since >= 0 && since < 0.8 ? 1 - since / 0.8 : 0, ahead = pad.s - run.s, near = THREE.MathUtils.clamp(1 - ahead / 260, 0.25, 1);
      _m.makeScale(pad.radius * (1 + hit * 0.8), pad.radius * 0.9, pad.radius * (1 + hit * 0.8)).setPosition(pad.position);
      this.mesh.setMatrixAt(i, _m);
      const k = (0.9 + 0.35 * Math.sin(time * 5 - i)) * near * 1.5 + hit * 5;
      this.mesh.instanceColor.setXYZ(i, k, k * 0.62, k * 0.26);
    });
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

// A stroke of the bell runs down the last straight as a wall of sound you can see.
export class Tolls {
  constructor(track, plan) {
    Object.assign(this, { track, plan });
    this.mesh = new THREE.Mesh(new THREE.RingGeometry(0.05, 1, 96, 1), new THREE.ShaderMaterial({
      uniforms: { ...shared(), uAge: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: PLACE,
      fragmentShader: 'varying vec2 vQ; varying vec3 vW, vN; uniform sampler2D tDetail; uniform vec3 uClock; uniform float uAge; void main() { float r = length(vQ), a = atan(vQ.y, vQ.x), n = texture2D(tDetail, vec2(a * 0.95, r * 0.6 - uClock.x * 0.3)).r; float k = 0.0; for (int i = 0; i < 4; i++) { float c = 0.94 - float(i) * 0.13; k += exp(-pow((r - c) * 34.0, 2.0)) * (1.0 - float(i) * 0.22); } k = k * (0.55 + 0.9 * n) + smoothstep(0.35, 1.0, r) * smoothstep(1.0, 0.97, r) * 0.10; gl_FragColor = vec4(vec3(1.0, 0.70, 0.34) * k * uAge * smoothstep(3.0, 30.0, distance(vW, cameraPosition)), 1.0); }',
    }));
    this.mesh.frustumCulled = false;
  }

  update(run) {
    const { from, to, speed, at, every } = this.plan, since = run.time - at, s = from + (since % every) * speed;
    this.mesh.visible = since > 0 && s < to;
    if (!this.mesh.visible) return;
    this.track.at(Math.min(s, this.track.length), this.mesh.position);
    this.mesh.lookAt(_v.copy(this.mesh.position).add(this.track.tangent(Math.min(s, this.track.length), _w)));
    this.mesh.scale.setScalar(24 + 10 * Math.min(1, (s - from) / 120));
    this.mesh.material.uniforms.uAge.value = Math.min(1, (s - from) / 40) * (1 - 0.6 * ((s - from) / (to - from)));
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
export { MID };
