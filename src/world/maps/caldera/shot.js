import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { clamp, lerp, rng, smoothstep } from '../../../core/noise.js';
import { racers } from './breath.js';
import { EMBER_GLSL, LAKE, LAVA } from './lava.js';
import { HEART, MOUTH } from './route.js';

const RISE = 128, PUFFS = 46;

// What happens under the shaft. The lava in the chamber heaves up as you come in, bursts, and the fire follows you all the
// way to the top, where it blows out of the mountain behind you.
export class Shot {
  constructor(level) {
    this.pad = level.pads.findIndex((p) => p.kind === 'heart');
    this.last = -99;
    this.swell = 0;
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, tLava: LAVA.tLava, uShot: { value: new THREE.Vector4(99, LAKE, 0, 0) }, uRider: { value: 0 } }; // since, top of the fire, swell, since it blew out

    const dome = new THREE.SphereGeometry(1, 56, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    this.dome = new THREE.Mesh(dome, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform vec3 uClock; uniform vec4 uShot; varying vec3 vP, vN; varying float vSwell;
        void main() {
          float k = uShot.z, t = uClock.x; vec3 p = position;
          float lump = sin(p.x * 5.0 + t * 1.9) * sin(p.z * 4.3 - t * 1.6) + 0.6 * sin(p.x * 9.0 - p.z * 7.0 + t * 3.1);
          p.xz *= 58.0 * (1.0 + 0.03 * lump); p.y *= mix(1.5, 30.0, k * k) * (1.0 + 0.10 * lump * k);
          p.y += k * k * sin(t * 57.0) * 0.5;
          vP = position * 58.0; vN = normalize(position); vSwell = k; p += vec3(${HEART.x.toFixed(1)}, ${(LAKE - 0.6).toFixed(1)}, ${(HEART.z - 2).toFixed(1)});
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN; varying float vSwell; uniform sampler2D tLava; uniform vec3 uClock; ${EMBER_GLSL}
        void main() {
          vec4 a = texture2D(tLava, vP.xz * 0.0085 + uClock.x * 0.002), b = texture2D(tLava, vP.zx * 0.031 - uClock.x * 0.004);
          float crack = max(smoothstep(mix(0.05, 0.20, vSwell), 0.0, a.r), smoothstep(mix(0.06, 0.16, vSwell), 0.0, b.r) * 0.86), open = smoothstep(0.72, 0.40, a.b + (b.b - 0.5) * 0.6 - vSwell * 0.22);
          vec3 c = vec3(0.020, 0.017, 0.018) * (0.5 + b.b) + ember(max(max(crack, open * (0.62 + 0.4 * b.b)) * mix(0.74, 0.94, vSwell), mix(0.16, 0.34, vSwell)));
          #ifdef LIGHT
            c = min(c * 0.55, vec3(1.7, 1.0, 0.4));
          #endif
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));

    // The fire in the shaft: two walls of flame, one inside the other, closed by a ragged cap.
    const shells = [1, 0.62].map((r, k) => {
      const g = new THREE.CylinderGeometry(1, 1, 1, 30, 26, true).translate(0, 0.5, 0);
      g.deleteAttribute('uv');
      return g.setAttribute('aShell', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, i) => (i % 2 ? k : r)), 2));
    });
    this.fire = new THREE.Mesh(mergeGeometries(shells), new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec2 aShell; uniform sampler2D tDetail; uniform vec3 uClock; uniform vec4 uShot; uniform float uRider; varying vec3 vN, vW; varying vec4 vJ; varying float vAhead;
        void main() {
          float up = position.y, base = ${(LAKE + 2).toFixed(1)}, h = mix(base, uShot.y, up), a = atan(position.z, position.x);
          float n = texture2D(tDetail, vec2(a * 0.159 + aShell.y * 0.3, h * 0.006 - uClock.x * 1.3)).r, n2 = texture2D(tDetail, vec2(a * 0.318, h * 0.021 - uClock.x * 2.6)).r;
          float wide = mix(52.0, 27.0, smoothstep(20.0, 110.0, h)) * aShell.x * (0.80 + 0.5 * (n - 0.45) + 0.4 * (n2 - 0.45)) * (1.0 - 0.75 * smoothstep(0.86, 1.0, up));
          h += (n - 0.4) * 34.0 * smoothstep(0.6, 1.0, up);
          vW = vec3(${HEART.x.toFixed(1)} + position.x * wide, h, mix(${HEART.z.toFixed(1)}, ${MOUTH.z.toFixed(1)}, clamp((h - 60.0) / 262.0, 0.0, 1.0)) + position.z * wide);
          vN = normalize(vec3(position.x, 0.1, position.z)); vJ = vec4(up, n * 0.55 + n2 * 0.55, aShell.y, (1.0 - smoothstep(0.0, 1.4, uShot.w)) * mix(1.0, smoothstep(6.0, -34.0, h - uRider), step(0.5, aShell.y)));
          vAhead = smoothstep(-20.0, 40.0, h - uRider);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN, vW; varying vec4 vJ; varying float vAhead; uniform sampler2D tDetail; ${SKY_GLSL}${EMBER_GLSL}
        void main() {
          float a = atan(vN.z, vN.x), n = texture2D(tDetail, vec2(a * 0.477, vW.y * 0.012 - uClock.x * 2.1)).r;
          #ifdef LIGHT
            float n2 = n;
          #else
            float n2 = texture2D(tDetail, vec2(a * 0.955 + vJ.y * 0.3, vW.y * 0.036 - uClock.x * 3.6)).r;
          #endif
          float tongue = n * 0.55 + n2 * 0.45 + vJ.y * 0.25, edge = mix(0.42, 0.80, vAhead);
          float body = smoothstep(edge, edge + 0.18, tongue) * vJ.w * smoothstep(5.0, 24.0, distance(cameraPosition, vW));
          vec3 c = ember(max(mix(0.72, 0.98, vJ.z) - vJ.x * 0.20 + (n - 0.5) * 0.6 + (n2 - 0.5) * 0.5, 0.2));
          #ifdef LIGHT
            c *= vec3(0.55, 0.40, 0.28);
          #endif
          gl_FragColor = vec4(c * body * 0.9, body * mix(0.75, 0.4, vJ.z));
        }`,
    }));
    this.fire.renderOrder = 3;

    // Out of the top: a ball of fire that turns to ash as it opens.
    const g = new THREE.InstancedBufferGeometry(), r = rng(404);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: PUFFS * 4 }, () => r()), 4));
    g.instanceCount = PUFFS;
    this.ball = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform vec4 uShot; varying vec2 vQ; varying vec4 vK; varying vec3 vW;
        void main() {
          float born = aSeed.x * 0.45, age = uShot.w - born, life = 2.6 + aSeed.w * 2.4; vQ = position.xy; vK = vec4(aSeed.yz, 0.0, 0.0); vW = vec3(0.0); gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
          if (uShot.w <= 0.0 || age < 0.0 || age > life) return;
          float k = age / life, turn = aSeed.y * 25.13, go = 1.0 - exp(-age * 1.9);
          vec3 p = vec3(${MOUTH.x.toFixed(1)} + cos(turn) * go * mix(18.0, 92.0, aSeed.z), ${(MOUTH.y - 14).toFixed(1)} + go * mix(30.0, 120.0, aSeed.w), ${MOUTH.z.toFixed(1)} + sin(turn) * go * mix(18.0, 92.0, aSeed.z));
          vK.z = smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.45, 1.0, k)); vK.w = exp(-age * 1.5);
          vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * mix(16.0, 60.0, go) * (0.7 + 0.6 * aSeed.x); vW = p;
          vK.z *= smoothstep(10.0, 70.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vK; varying vec3 vW; uniform sampler2D tDetail; ${SKY_GLSL}${EMBER_GLSL}
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          float n = texture2D(tDetail, vQ * 0.15 + vK.xy).r, n2 = texture2D(tDetail, vQ * 0.44 + vK.yx + uClock.x * 0.01).r, body = n * 0.65 + n2 * 0.35;
          float a = smoothstep(0.36, 0.70, body + (1.0 - r) * 0.6 - 0.18) * smoothstep(1.0, 0.5, r) * vK.z * 0.92;
          vec3 ash = mix(vec3(0.045, 0.040, 0.042), (uMid + uHorizon) * 0.42 + uSunCol * 0.045, clamp(0.35 + vQ.y * 0.5 + (body - 0.5) * 1.4, 0.0, 1.0));
          vec3 c = applyAir(ash, cameraPosition, vW - cameraPosition) + ember(clamp(vK.w * 1.3 - r * 0.35 + (body - 0.5) * 1.1 - vQ.y * 0.18, 0.0, 1.05));
          gl_FragColor = vec4(c * a, a);
        }`,
    }));
    this.ball.renderOrder = 4;
    for (const mesh of [this.dome, this.fire, this.ball]) mesh.frustumCulled = false;
    this.light = { x: HEART.x, y0: LAKE, y1: LAKE + 20, z: HEART.z, power: 0, d: 0 };
  }

  // `since` runs from the last time the mountain fired anybody. The fire stays a little below whoever we follow.
  update(time, run) {
    const all = racers(run), mine = run.padAt?.[this.pad] ?? -9;
    let near = Infinity;
    all.forEach(({ position: p }, k) => {
      const d = Math.hypot(p.x - HEART.x, p.z - HEART.z);
      if (p.y < 70) near = Math.min(near, d);
      if (k && d < 46 && p.y > LAKE + 10 && p.y < 110 && time - this.last > 1) this.last = time;
    });
    if (mine >= 0 && run.time >= mine && run.time - mine < 8) this.last = time - (run.time - mine);
    const since = time - this.last, own = run.flight.position, inside = Math.hypot(own.x - HEART.x, own.z - (own.y > 60 ? MOUTH.z : HEART.z)) < 60;
    let top = LAKE + 26 * since + RISE * Math.max(0, since - 0.12);
    if (inside && since < 6) top = Math.min(top, own.y + 58);
    const out = MOUTH.y + 26;
    this.uniforms.uRider.value = own.y;
    this.swell += (smoothstep(330, 60, near) * Number(since > 3.5) - this.swell) * 0.18;
    const shot = this.uniforms.uShot.value;
    shot.set(since, Math.min(top, out), this.swell, Math.max(0, since - 2.55));
    this.fire.visible = since > 0 && since < 4.2;
    this.ball.visible = since > 2.5 && since < 9;
    Object.assign(this.light, { y1: Math.min(top, own.y + 20, out), power: this.fire.visible ? 9000 * clamp(since * 4, 0, 1) * (1 - smoothstep(2.6, 4.2, since)) : 900 + 2600 * this.swell ** 2, z: lerp(HEART.z, MOUTH.z, clamp(top / 300, 0, 1)) });
  }

  setQuality(q) {
    this.ball.geometry.instanceCount = q.light ? 14 : PUFFS;
    for (const { material } of [this.dome, this.fire]) {
      if (!!material.defines.LIGHT === !!q.light) continue;
      if (q.light) material.defines.LIGHT = 1;
      else delete material.defines.LIGHT;
      material.needsUpdate = true;
    }
  }

  dispose() { for (const mesh of [this.dome, this.fire, this.ball]) { mesh.geometry.dispose(); mesh.material.dispose(); } }
}
