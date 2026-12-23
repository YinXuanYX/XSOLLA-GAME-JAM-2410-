import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { free, layer } from './engine.js';

const POD = 7;

// One wet, sunlit material for everything that moves. Vertex colour, a sky sheen and the haze.
const SKIN = /* glsl */ `
varying vec3 vN, vW, vC; varying float vGloss; ${SKY_GLSL}
void main() {
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 eye = normalize(cameraPosition - vW); float sun = max(dot(n, uSunDir), 0.0);
  vec3 c = vC * (mix(uHorizon * 0.30 + vec3(0.02, 0.10, 0.11), uMid * 0.95, n.y * 0.5 + 0.5) + uSunCol * 0.33 * sun);
  #ifndef LIGHT
    float f = 0.04 + 0.96 * pow(1.0 - max(dot(n, eye), 0.0), 5.0);
    c = mix(c, skyBase(reflect(-eye, n)), f * vGloss * 0.7) + uSunCol * pow(max(dot(n, normalize(eye + uSunDir)), 0.0), 90.0) * vGloss * 0.7;
  #endif
  c += vC * uSunCol * 0.14 * max(0.0, -dot(n, uSunDir)) * (1.0 - vGloss);
  gl_FragColor = vec4(applyAir(c, cameraPosition, vW - cameraPosition), 1.0);
}`;

const tint = (g, color, gloss = 0) => {
  const n = g.attributes.position.count, c = new Float32Array(n * 4), t = typeof color === 'function' ? color : () => color, p = g.attributes.position;
  for (let i = 0; i < n; i++) c.set([...t(p.getX(i), p.getY(i), p.getZ(i)), gloss], i * 4);
  g.setAttribute('aPaint', new THREE.BufferAttribute(c, 4));
  for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'aPaint'].includes(key)) g.deleteAttribute(key);
  return g.index ? g.toNonIndexed() : g;
};

// 2.7 m dolphin, nose toward -Z.
function dolphin() {
  const rings = [[-1.40, 0.02, -0.07], [-1.30, 0.055, -0.07], [-1.13, 0.075, -0.055], [-1.04, 0.15, 0.0], [-0.80, 0.235, 0.01], [-0.38, 0.30, 0.0], [0.10, 0.29, 0.0], [0.55, 0.20, 0.01], [0.95, 0.10, 0.02], [1.22, 0.045, 0.02], [1.34, 0.01, 0.02]];
  const pos = [], idx = [], n = 12;
  for (const [z, r, y] of rings) for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; pos.push(Math.sin(a) * r * (z > 0.8 ? 0.7 : 1), y + Math.cos(a) * r * (z > 0.8 ? 1.25 : 1.06), z); }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + ((k + 1) % n), c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setIndex(idx); body.computeVertexNormals();
  const fin = (outline, place) => { const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 1 }); g.translate(0, 0, -0.0125); return place(g); };
  const fins = [
    fin([[-0.16, 0], [0.04, 0.17], [0.20, 0.30], [0.17, 0.12], [0.22, 0]], (g) => g.rotateY(-Math.PI / 2).translate(0, 0.26, 0.02)),
    ...[-1, 1].map((s) => fin([[-0.10, 0], [0.02, 0.24], [0.22, 0.44], [0.20, 0.20], [0.12, 0]], (g) => g.rotateY(-Math.PI / 2).rotateZ(-s * 2.1).translate(s * 0.22, -0.16, -0.55))),
    ...[-1, 1].map((s) => fin([[-0.10, 0], [0.02, 0.20], [0.24, 0.42], [0.16, 0.16], [0.13, 0]], (g) => g.rotateY(-Math.PI / 2).rotateZ(-s * Math.PI / 2).translate(0, 0.02, 1.24))),
  ];
  return mergeGeometries([body, ...fins].map((g) => tint(g, (x, y, z) => { const belly = Math.min(1, Math.max(0, (-y - 0.02 - 0.05 * z) * 9)); return [0.10 + 0.52 * belly, 0.135 + 0.50 * belly, 0.165 + 0.47 * belly]; }, 1)));
}

const MOVE = /* glsl */ `
attribute vec4 aPaint; varying vec3 vN, vW, vC; varying float vGloss; uniform vec3 uClock;
uniform vec4 uRide[3]; uniform vec4 uWay[3];`;

// The animals and boats you can hook. `run.rides` says where they are, the rest is drawn round that point.
export class Rides {
  constructor(level) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.plans = level.rides;
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, uRide: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uWay: { value: [0, 1, 2].map(() => new THREE.Vector4()) } };
    const pods = this.plans.map((p, i) => [p, i]).filter(([p]) => p.kind === 'pod').map(([, i]) => i), kites = this.plans.map((p, i) => [p, i]).filter(([p]) => p.kind === 'kite').map(([, i]) => i);
    const solid = (g, vertexShader) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader: SKIN, side: THREE.DoubleSide })); m.frustumCulled = false; return m; };
    const spread = (source, list) => { // list of [ride, x, z, phase]
      const g = new THREE.InstancedBufferGeometry();
      for (const [k, a] of Object.entries(source.attributes)) g.setAttribute(k, a);
      if (source.index) g.setIndex(source.index);
      g.setAttribute('aWho', new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), 4));
      g.instanceCount = list.length;
      return g;
    };

    // Dolphins leap in turn: out of the water, over, and back in, each on its own arc round the tow ring.
    const LEAP = /* glsl */ `
      attribute vec4 aWho;
      void leap(out vec3 at, out vec3 face, out vec3 side, out float cycle, out float shown) {
        int k = int(aWho.x); vec4 ride = uRide[k], way = uWay[k]; vec3 go = way.xyz; side = vec3(-go.z, 0.0, go.x); shown = ride.w;
        cycle = fract(uClock.x * 0.56 + aWho.w); float air = 0.52, h = cycle < air ? sin(cycle / air * 3.14159) : -sin((cycle - air) / (1.0 - air) * 3.14159) * 0.45, slope = cycle < air ? cos(cycle / air * 3.14159) : -cos((cycle - air) / (1.0 - air) * 3.14159) * 0.5;
        at = vec3(ride.x, -0.25, ride.z) + side * aWho.y + go * (aWho.z + sin(uClock.x * 0.7 + aWho.w * 9.0) * 0.8) + vec3(0.0, h * 2.9, 0.0);
        face = normalize(go + vec3(0.0, slope * 0.62, 0.0));
      }`;
    const places = [[-2.6, 5.5], [2.4, 6.6], [-5.6, 1.5], [5.2, 2.6], [0.6, 11.0], [-3.8, -4.0], [4.2, -3.2]];
    this.pod = solid(spread(dolphin(), pods.flatMap((i) => places.map(([x, z], k) => [i, x, z, (k * 0.382) % 1]))), /* glsl */ `${MOVE} ${LEAP}
      void main() {
        vec3 at, face, side; float cycle, shown; leap(at, face, side, cycle, shown);
        vec3 up = cross(side, face), q = position * 1.25; float bend = sin(uClock.x * 10.0 + aWho.w * 20.0 + position.z * 1.6) * 0.10 * smoothstep(-0.6, 1.3, position.z) - 0.10 * position.z * position.z * (0.6 - cycle);
        q.y += bend; vec3 p = at + side * q.x + up * q.y - face * q.z; p = mix(vec3(0.0, -50.0, 0.0), p, step(0.5, shown));
        vN = side * normal.x + up * normal.y - face * normal.z; vC = aPaint.rgb; vGloss = aPaint.a; vW = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`);
    // Splashes where they leave and enter.
    const splash = new THREE.BufferGeometry();
    splash.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); splash.setIndex([0, 1, 2, 0, 2, 3]);
    this.splash = layer(spread(splash, pods.flatMap((i) => places.map(([x, z], k) => [i, x, z, (k * 0.382) % 1]))), {
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `uniform vec3 uClock; uniform vec4 uRide[3], uWay[3]; varying vec2 vQ; varying float vA; varying vec3 vW; ${LEAP}
        void main() {
          vec3 at, face, side; float cycle, shown; leap(at, face, side, cycle, shown);
          float a = abs(cycle), b = abs(cycle - 0.52), age = min(cycle < 0.3 ? a : 9.0, cycle > 0.5 ? cycle - 0.52 : 9.0), k = clamp(age * 5.0, 0.0, 1.0);
          vec3 p = vec3(at.x, 0.0, at.z) - uWay[int(aWho.x)].xyz * k * 6.0 + vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) * position.x * (0.9 + 2.0 * k) + vec3(0.0, position.y * (0.5 + 3.0 * sin(k * 3.14159)), 0.0);
          vQ = position.xy; vA = shown * step(age, 0.2) * step(-0.02, age) * (1.0 - k); vW = p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vA; varying vec3 vW; uniform sampler2D tDetail; ${SKY_GLSL}
        void main() { float n = texture2D(tDetail, vQ * vec2(0.20, 0.14) + vW.xz * 0.07).r, a = smoothstep(0.30 + vQ.y * 0.35, 0.65 + vQ.y * 0.3, n + 0.10) * smoothstep(1.0, 0.5, abs(vQ.x)) * vA; gl_FragColor = vec4(uSunCol * 0.17 + uMid * 0.6, a); }`,
    });

    // The tow ring, the same for every ride: gold, with a pennant that says which way it goes.
    const ring = mergeGeometries([
      tint(new THREE.TorusGeometry(1.55, 0.13, 8, 30), [1.9, 1.15, 0.36], 1), tint(new THREE.TorusGeometry(1.95, 0.05, 6, 30), [1.9, 1.15, 0.36], 1),
      ...[0, 1, 2, 3, 4, 5].map((i) => tint(new THREE.BoxGeometry(0.10, 0.44, 0.10).translate(0, 1.75, 0).rotateZ((i * Math.PI) / 3), [1.9, 1.15, 0.36], 1)),
      ...[-1, 1].map((s) => tint(new THREE.PlaneGeometry(0.5, 4.6, 1, 8).rotateX(Math.PI / 2).translate(s * 1.75, 0, 2.6), [1.5, 1.35, 1.0], 0)),
    ]);
    const all = this.plans.map((_, i) => [i, 0, 0, i * 0.3]);
    this.ring = solid(spread(ring, all), /* glsl */ `${MOVE} attribute vec4 aWho;
      void main() {
        int k = int(aWho.x); vec3 go = uWay[k].xyz, side = vec3(-go.z, 0.0, go.x); float roll = uClock.x * 1.1, c = cos(roll), s = sin(roll), tail = smoothstep(0.3, 5.0, position.z);
        vec3 q = tail > 0.0 ? position : vec3(position.x * c - position.y * s, position.x * s + position.y * c, position.z);
        q.y += tail * 0.55 * sin(position.z * 1.5 - uClock.x * 11.0 + position.x); vec3 p = uRide[k].xyz + side * q.x + vec3(0.0, q.y, 0.0) - go * q.z;
        p = mix(vec3(0.0, -50.0, 0.0), p, step(0.5, uRide[k].w));
        vN = side * normal.x + vec3(0.0, normal.y, 0.0) - go * normal.z; vC = aPaint.rgb; vGloss = aPaint.a; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`);
    this.root.add(this.pod, this.ring);
    this.fx.add(this.splash);

    if (kites.length) {
      this.kite = solid(spread(kiteBoat(), kites.map((i) => [i, 0, 0, 0])), /* glsl */ `${MOVE} attribute vec4 aWho;
        void main() {
          int k = int(aWho.x); vec3 go = uWay[k].xyz, side = vec3(-go.z, 0.0, go.x), q = position; float t = uClock.x, high = smoothstep(14.0, 27.0, q.y);
          q.y += high * (uRide[k].y - 26.0);
          q.y += 0.12 * sin(t * 3.1); q += high * vec3(sin(t * 0.9) * 1.6, sin(t * 1.7) * 0.5, 0.0) + high * vec3(0.0, sin(q.x * 1.3 + t * 9.0) * 0.10, 0.0);
          vec3 p = vec3(uRide[k].x, 0.0, uRide[k].z) + side * q.x + vec3(0.0, q.y, 0.0) - go * q.z;
          p = mix(vec3(0.0, -50.0, 0.0), p, step(0.5, uRide[k].w));
          vN = side * normal.x + vec3(0.0, normal.y, 0.0) - go * normal.z; vC = aPaint.rgb; vGloss = aPaint.a; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`);
      this.root.add(this.kite);
    }
  }

  setQuality(q) {
    for (const m of [this.pod, this.ring, this.kite]) if (m) { const light = Boolean(m.material.defines.LIGHT); if (light !== q.light) { if (q.light) m.material.defines.LIGHT = 1; else delete m.material.defines.LIGHT; m.material.needsUpdate = true; } }
  }

  update(run, eye) {
    let any = false;
    const { uRide, uWay } = this.uniforms;
    run.rides?.forEach((ride, i) => {
      const near = !ride.out && ride.position.distanceTo(eye) < 620, p = ride.position, v = ride.velocity, l = Math.hypot(v.x, v.z) || 1;
      uRide.value[i].set(p.x, p.y, p.z, near ? 1 : 0);
      uWay.value[i].set(v.x / l, 0, v.z / l, 0);
      any ||= near;
    });
    this.root.visible = this.fx.visible = any;
  }

  dispose() { free(this.root); free(this.fx); }
}

// Outrigger pulled by a kite. Bow toward -Z. The tow ring hangs from the kite lines, 26 m up.
function kiteBoat() {
  const parts = [], box = (w, h, d, x, y, z, c, rx = 0, rz = 0) => parts.push(tint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateZ(rz).translate(x, y, z), c, 0));
  const hull = (long, wide, x, c) => { const g = new THREE.SphereGeometry(1, 12, 8).scale(wide, 0.55, long); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) / long; if (p.getY(i) > 0.12) p.setY(i, 0.12); p.setY(i, p.getY(i) + 0.55 * z * z); } g.computeVertexNormals(); parts.push(tint(g.translate(x, 0.45, 0), c, 0.5)); };
  const wood = [0.30, 0.20, 0.12], white = [0.80, 0.77, 0.68], teal = [0.05, 0.36, 0.36], ochre = [0.72, 0.42, 0.10];
  hull(4.6, 0.55, -1.0, teal); hull(3.4, 0.3, 2.3, white);
  for (const z of [-1.4, 1.2]) box(3.8, 0.14, 0.18, 0.6, 0.95, z, wood, 0, 0.03);
  for (let i = 0; i < 7; i++) box(1.7, 0.06, 0.34, 0.5, 1.03, -1.0 + i * 0.38, wood);
  box(0.16, 2.0, 0.16, -1.0, 1.7, -0.6, wood); box(1.1, 0.1, 0.1, -1.0, 2.6, -0.6, wood);
  // Somebody at the back, leaning against the pull.
  parts.push(tint(new THREE.CapsuleGeometry(0.22, 0.62, 3, 8).rotateX(0.5).translate(-0.2, 1.65, 1.3), [0.62, 0.55, 0.42], 0), tint(new THREE.SphereGeometry(0.17, 8, 6).translate(-0.2, 2.2, 1.55), [0.36, 0.22, 0.14], 0), tint(new THREE.ConeGeometry(0.42, 0.24, 10).translate(-0.2, 2.42, 1.57), [0.66, 0.52, 0.28], 0));
  // Kite: an arched wing with ribs, in ochre and cream so it never reads as a lantern.
  const wing = new THREE.PlaneGeometry(11, 3.0, 22, 4).rotateX(-Math.PI / 2 + 0.55), p = wing.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 5.5; p.setXYZ(i, 5.5 * Math.sin(x * 1.25) / 0.95, p.getY(i) + 32.0 - 3.6 * x * x, p.getZ(i) * (1 - 0.55 * x * x) - 8.5); }
  wing.computeVertexNormals();
  parts.push(tint(wing, (x) => (Math.floor((x + 12) * 0.62) % 2 ? ochre : white), 0));
  for (const x of [-4.3, -1.6, 1.6, 4.3]) { const a = new THREE.Vector3(x, 31.5 - 0.12 * x * x, -8.2), b = new THREE.Vector3(-1.0, 2.6, -0.6), l = a.distanceTo(b); parts.push(tint(new THREE.CylinderGeometry(0.03, 0.03, l, 4, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), [0.7, 0.66, 0.55], 0)); }
  return mergeGeometries(parts);
}
export { POD };
