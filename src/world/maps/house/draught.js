import * as THREE from 'three';
import { rng } from '../../../core/noise.js';
import { detailTexture } from '../../../render/textures.js';
import { SUN_GLSL } from './daylight.js';

// The draught down the stairs, and what it carries: soap bubbles to fly through, small ones that go along, and scraps of
// paper that show which way it blows.
const SMALL = 46, SCRAPS = 44, BACK = 5;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();

const FILM = {
  vertexShader: /* glsl */ `
    attribute vec3 aSelf; varying vec3 vW, vN; varying vec3 vSelf; uniform float uTime;
    void main() {
      // It wobbles, more so just after it has come back.
      float t = uTime * 2.3 + aSelf.x * 40.0, w = 0.030 + 0.10 * aSelf.z; vec3 p = position; p *= 1.0 + w * (sin(t + p.y * 3.0) + sin(t * 1.31 + p.x * 3.7 + p.z * 2.0)) * 0.5; p *= 1.0 + aSelf.y * 0.35;
      vec4 q = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = q.xyz; vN = normalize(mat3(instanceMatrix) * position); vSelf = vec3(aSelf.xy, length(position.xz)); gl_Position = projectionMatrix * viewMatrix * q;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW, vN, vSelf; uniform float uTime, uCube; uniform samplerCube tRoom; uniform sampler2D tDetail; ${SUN_GLSL}
    vec3 about(vec3 d) {
      vec3 plain = mix(vec3(0.24, 0.15, 0.09), vec3(0.82, 0.72, 0.58), smoothstep(-0.4, 0.5, d.y)) + vec3(1.6, 1.1, 0.7) * smoothstep(0.86, 0.97, dot(d, normalize(vec3(0.0, 0.25, -1.0))));
      #ifdef LIGHT
        return plain;
      #else
        return mix(plain, textureCube(tRoom, d * vec3(-1.0, 1.0, 1.0)).rgb, uCube);
      #endif
    }
    void main() {
      vec3 v = normalize(vW - cameraPosition), n = normalize(vN); n = gl_FrontFacing ? n : -n; float facing = abs(dot(v, n)), rim = pow(1.0 - facing, 2.6);
      // A film of soap a few hundred nanometres thick, thinner at the top, that runs in slow swirls.
      vec2 q = vec2(atan(vN.z, vN.x) * 0.32, vN.y * 0.55); float swirl = texture2D(tDetail, q * 0.55 + vec2(uTime * 0.012 + vSelf.x, -uTime * 0.02)).r; swirl = texture2D(tDetail, q * 0.4 + swirl * 0.32 + vSelf.x * 3.0).r;
      float thick = mix(260.0, 760.0, smoothstep(1.0, -1.0, vN.y)) + (swirl - 0.5) * 520.0, path = 2.0 * 1.33 * thick * sqrt(1.0 - (1.0 - facing * facing) / 1.77);
      vec3 film = 0.5 - 0.5 * cos(6.2831853 * path / vec3(640.0, 540.0, 455.0)); film = mix(vec3(dot(film, vec3(0.33))), film, 0.85);
      vec3 r = reflect(v, n), seen = about(r); float bright = smoothstep(0.990, 0.998, dot(r, SUN_DIR)) * 5.0 + 1.6 * smoothstep(0.972, 0.990, dot(r, normalize(vec3(-0.35, 0.7, 0.6))));
      vec3 c = seen * film * (0.10 + 1.25 * rim) + film * vec3(1.0, 0.94, 0.86) * (0.025 + 0.42 * rim) + bright * vec3(1.0, 0.90, 0.76);
      // Popped: holes eat it from the top.
      float gone = vSelf.y; if (gone > 0.0 && texture2D(tDetail, q * 1.6 + vSelf.x).g * 0.9 + 0.10 < gone * 1.25 + vN.y * 0.12) discard;
      // Inside one, or close to it, it is thin air.
      float near = smoothstep(3.0, 22.0, distance(vW, cameraPosition)); gl_FragColor = vec4(c * (1.0 + gone * 1.5), min(0.9, 0.02 + 0.30 * rim)) * near;
    }`,
};

// What drifts: how far along it starts, how fast it goes, where across the draught it flies and how big it is.
const loose = (r, n, size) => Array.from({ length: n }, () => ({ at: r(), pace: r.range(0.75, 1.25), a: r() * 6.28, out: 8 + 24 * Math.sqrt(r()), size: r.range(...size), spin: r.range(1.5, 4) * (r() < 0.5 ? -1 : 1) }));
const windOf = (level) => level.currents.find((c) => c.carry);
// Where something that drifts is by now.
function drift({ track }, { from, to }, b, now, speed, out) {
  const long = to - from + 90, s = from - 50 + ((((b.at + (now * speed * b.pace) / long) % 1) + 1) % 1) * long, t = b.a + now * 0.5 * b.pace;
  track.place(s, Math.cos(t) * b.out, Math.sin(t * 1.3) * b.out * 0.6 + 3, out);
  // It fades in where the draught begins and out where it ends.
  return Math.min(1, (s - from + 50) / 40, (to + 40 - s) / 40);
}

export class Scraps {
  constructor(level, r = rng(71)) {
    this.level = level; this.wind = windOf(level); this.bits = loose(r, SCRAPS, [0.7, 1.5]);
    // A scrap is a small sheet with a curl in it.
    const sheet = new THREE.PlaneGeometry(1.5, 2.1, 1, 5), { position: p } = sheet.attributes;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 1.7) * 0.32);
    sheet.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(sheet, new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), SCRAPS);
    const paper = [[0.86, 0.83, 0.74], [0.80, 0.22, 0.14], [0.92, 0.70, 0.28], [0.26, 0.46, 0.64], [0.86, 0.83, 0.74], [0.55, 0.68, 0.46]].map((c) => new THREE.Color(...c));
    for (let i = 0; i < SCRAPS; i++) this.mesh.setColorAt(i, paper[i % paper.length]);
    this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.material = this.mesh.material;
  }

  setQuality(q) { this.mesh.count = Math.round(SCRAPS * Math.max(0.35, Math.min(1, q.particles * 1.6))); }
  update(now, camera) {
    const { mesh, level, wind } = this;
    for (let i = 0; i < mesh.count; i++) { const b = this.bits[i], shown = drift(level, wind, b, now, 52, _p), size = b.size * Math.max(0.0001, Math.min(shown, (_p.distanceTo(camera.position) - 9) / 8)); mesh.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e.set(now * b.spin, now * b.spin * 0.7 + b.a, b.a)), _s.setScalar(size))); }
    mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); this.mesh.dispose(); }
}

export class Draught {
  constructor(level) {
    this.level = level;
    this.wind = windOf(level);
    this.pads = level.pads.map((pad, i) => ({ ...pad, i })).filter((p) => p.kind === 'bubble');
    const r = rng(71), all = this.pads.length + SMALL, g = new THREE.SphereGeometry(1, 40, 28);
    this.self = new THREE.InstancedBufferAttribute(new Float32Array(all * 3), 3).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < all; i++) this.self.setX(i, r());
    g.setAttribute('aSelf', this.self);
    const uniforms = this.uniforms = { uTime: { value: 0 }, uCube: { value: 0 }, tRoom: { value: null }, tDetail: { value: detailTexture() } };
    this.bubbles = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ ...FILM, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), all);
    this.bubbles.frustumCulled = false;
    this.small = loose(r, SMALL, [0.5, 2.1]);
    this.scraps = new Scraps(level, r);
  }

  setQuality(q) {
    const { material: m } = this.bubbles;
    if (Boolean(m.defines.LIGHT) !== Boolean(q.light)) { if (q.light) m.defines.LIGHT = 1; else delete m.defines.LIGHT; m.needsUpdate = true; }
    this.bubbles.count = this.pads.length + Math.round(SMALL * Math.min(1, q.particles * 1.6));
    this.scraps.setQuality(q);
  }

  mirror(cube) { this.uniforms.tRoom.value = cube; this.uniforms.uCube.value = cube ? 1 : 0; }

  update(now, run, camera) {
    const { wind, level: { track }, bubbles, scraps, self } = this, s = track.project(camera.position, run.s, 200, 200), on = s > wind.from - 420 && s < wind.to + 60;
    bubbles.visible = scraps.mesh.visible = on;
    if (!on) return;
    this.uniforms.uTime.value = now;
    this.pads.forEach((pad, k) => {
      const since = now - (run.padAt?.[pad.i] ?? -99), popped = since >= 0 && since < BACK, burst = popped ? Math.min(1, since / 0.22) : 0, grown = since < 0 ? 1 : Math.min(1, Math.max(0, (since - BACK) / 0.9));
      const size = burst >= 1 ? 0.0001 : pad.radius * 0.94 * (popped ? 1 : grown * (2 - grown));
      _p.copy(pad.position); _p.y += Math.sin(now * 1.1 + k * 2) * 0.7; _p.x += Math.sin(now * 0.8 + k) * 0.5;
      bubbles.setMatrixAt(k, _m.makeScale(size, size, size).setPosition(_p)); self.setY(k, burst); self.setZ(k, popped ? 0 : 1 - grown);
    });
    for (let i = 0; i < bubbles.count - this.pads.length; i++) { const b = this.small[i], k = i + this.pads.length, size = b.size * Math.max(0.0001, drift(this.level, wind, b, now, 15, _p)); bubbles.setMatrixAt(k, _m.makeScale(size, size, size).setPosition(_p)); }
    scraps.update(now, camera);
    bubbles.instanceMatrix.needsUpdate = self.needsUpdate = true;
  }

  dispose() { this.scraps.dispose(); this.bubbles.geometry.dispose(); this.bubbles.material.dispose(); this.bubbles.dispose(); }
}
