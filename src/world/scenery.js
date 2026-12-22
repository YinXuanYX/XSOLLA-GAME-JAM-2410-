import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../render/atmosphere.js';
import { detailTexture } from '../render/textures.js';
import { rng } from '../core/noise.js';

// Water pours off an island rim and turns to mist before it reaches the clouds.
export function waterfall({ width = 9, height = 120, seed = 1 }) {
  const g = new THREE.PlaneGeometry(1, 1, 10, 40), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), t = 0.5 - p.getY(i);
    const spread = 1 + t * 0.9, out = 5.5 * Math.sqrt(t) + t * 5 + Math.cos(x * 3) * 1.1 - 1.5;
    p.setXYZ(i, x * width * spread, t < 0.02 ? 0.4 : -t * height, out);
  }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tDetail: { value: detailTexture() }, uSeed: { value: seed * 0.37 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vW; uniform sampler2D tDetail; uniform float uSeed;
      ${SKY_GLSL}
      void main() {
        float t = 1.0 - vUv.y, time = uClock.x, drop = sqrt(t + 0.02);
        float a = texture2D(tDetail, vec2(vUv.x * 0.8 + uSeed, drop * 1.3 - time * 0.42)).r;
        float b = texture2D(tDetail, vec2(vUv.x * 2.3 + uSeed, drop * 2.6 - time * 0.75)).a;
        float edge = smoothstep(0.0, 0.16, vUv.x + (a - 0.5) * 0.2) * smoothstep(1.0, 0.84, vUv.x + (b - 0.5) * 0.2);
        float body = smoothstep(0.18 + t * 0.42, 0.62 + t * 0.3, a * 0.6 + b * 0.55);
        float alpha = edge * body * smoothstep(1.0, 0.35, t) * 0.92;
        vec3 col = (uHorizon * 0.55 + uMid * 0.45) * (0.75 + 0.5 * b) + uSunCol * 0.10 * smoothstep(0.5, 0.8, b);
        gl_FragColor = vec4(applyAir(col, cameraPosition, vW - cameraPosition), alpha);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  return mesh;
}

const WRAP = /* glsl */ `
vec3 wrapAround(vec3 p, vec3 box) { return mod(p - cameraPosition + box * 0.5, box) - box * 0.5 + cameraPosition; }`;

// Soft cloud puffs hanging around the course. They give speed something to slide past.
export class Mist {
  constructor(count = 90) {
    const g = new THREE.InstancedBufferGeometry(), r = rng(12), n = count;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, () => r()), 4));
    g.instanceCount = n;
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, tDepth: { value: null }, uScreen: { value: new THREE.Vector2(1, 1) }, uAmount: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; varying vec2 vQ; varying vec3 vW; varying vec4 vS; varying float vFade; uniform vec3 uClock; ${WRAP}
        void main() {
          vS = aSeed; vQ = position.xy;
          vec3 box = vec3(520.0, 150.0, 640.0);
          vec3 c = wrapAround(aSeed.xyz * box + vec3(uClock.x * 2.5, 0.0, uClock.x * 1.2), box);
          float size = mix(16.0, 46.0, aSeed.w);
          vec4 mv = viewMatrix * vec4(c, 1.0);
          mv.xy += position.xy * size * vec2(1.0, 0.55);
          vW = c; float d = -mv.z;
          vFade = smoothstep(10.0, 60.0, d) * smoothstep(320.0, 220.0, d);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vW; varying vec4 vS; varying float vFade;
        uniform sampler2D tDetail, tDepth; uniform vec2 uScreen; uniform float uAmount;
        ${SKY_GLSL}
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          float n = texture2D(tDetail, vQ * 0.16 + vS.xy + uClock.x * 0.004).r * 0.65 + texture2D(tDetail, vQ * 0.4 + vS.zw - uClock.x * 0.007).r * 0.45;
          float a = smoothstep(0.42, 0.95, n + (1.0 - r) * 0.55 - 0.28) * smoothstep(1.0, 0.35, r);
          vec3 ray = vW - cameraPosition;
          float scene = texture2D(tDepth, gl_FragCoord.xy / uScreen).r;
          a *= smoothstep(0.0, 14.0, scene - length(ray)) * vFade * 0.34 * uAmount;
          float mu = max(dot(normalize(ray), uSunDir), 0.0);
          vec3 col = mix(uHorizon, uMid, 0.35) * 1.05 + uSunCol * (0.05 + 0.22 * pow(mu, 6.0)) + uClock.y * 0.5;
          gl_FragColor = vec4(applyAir(col, cameraPosition, ray), a);
        }`,
      transparent: true, depthWrite: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
}

// Things carried on the air: petals at dawn, rain in the storm, snow by moonlight.
export class Drift {
  static KINDS = {
    dawn: { count: 900, box: [90, 46, 90], size: [0.085, 0.055], fall: [-1.6, -1.0, 1.4], tint: [1.35, 0.72, 0.52], streak: 0.15, spin: 1, alpha: 0.95 },
    storm: { count: 4200, box: [64, 44, 64], size: [0.013, 0.62], fall: [-11, -52, 6], tint: [1.5, 1.6, 2.1], streak: 1, spin: 0, alpha: 0.42 },
    night: { count: 1600, box: [80, 46, 80], size: [0.05, 0.05], fall: [-1.4, -1.9, 1.2], tint: [0.95, 1.15, 1.5], streak: 0.35, spin: 0.4, alpha: 0.85 },
  };

  constructor(kind) {
    const k = Drift.KINDS[kind], g = new THREE.InstancedBufferGeometry(), r = rng(4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: k.count * 4 }, () => r()), 4));
    g.instanceCount = k.count;
    this.uniforms = {
      ...ATMOS, uBox: { value: new THREE.Vector3(...k.box) }, uSize: { value: new THREE.Vector2(...k.size) }, uFall: { value: new THREE.Vector3(...k.fall) },
      uTint: { value: new THREE.Vector3(...k.tint) }, uVel: { value: new THREE.Vector3() }, uK: { value: new THREE.Vector3(k.streak, k.spin, k.alpha) },
    };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform vec3 uBox, uFall, uVel, uK, uClock; uniform vec2 uSize; varying vec2 vQ; varying float vA; ${WRAP}
        void main() {
          vQ = position.xy; float t = uClock.x;
          vec3 c = aSeed.xyz * uBox + uFall * t * (0.7 + 0.6 * aSeed.w) + uK.y * vec3(sin(t * 1.3 + aSeed.w * 40.0), sin(t * 1.9 + aSeed.x * 30.0) * 0.5, cos(t * 1.1 + aSeed.y * 50.0)) * 1.2;
          c = wrapAround(c, uBox);
          vec3 rel = (uFall - uVel) * uK.x; float sp = length(rel);
          vec3 axis = normalize(mix(vec3(sin(t * 2.0 * uK.y + aSeed.w * 60.0), cos(t * 1.7 * uK.y + aSeed.x * 60.0), sin(aSeed.y * 60.0)), rel / max(sp, 0.001), clamp(sp * 0.12, 0.0, 1.0)) + 1e-4);
          vec3 eye = normalize(cameraPosition - c), side = normalize(cross(axis, eye));
          float len = uSize.y * (1.0 + sp * 0.034);
          vec3 w = c + side * position.x * uSize.x * (0.6 + 0.8 * aSeed.w) + axis * position.y * len;
          float d = distance(c, cameraPosition);
          vA = uK.z * smoothstep(1.5, 6.0, d) * smoothstep(uBox.x * 0.5, uBox.x * 0.3, d) / (1.0 + sp * 0.02);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: 'varying vec2 vQ; varying float vA; uniform vec3 uTint, uSunCol, uHorizon; void main(){ float a = smoothstep(1.0, 0.45, length(vQ)) * vA; gl_FragColor = vec4(uTint * (uHorizon * 0.55 + uSunCol * 0.16 + 0.08), a); }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
  }
}

// A forked lightning bolt that stands in the distance for a few frames.
export class Lightning {
  constructor() {
    const g = new THREE.BufferGeometry();
    this.max = 420;
    this.position = new THREE.BufferAttribute(new Float32Array(this.max * 12), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.position);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: this.max }, () => [0, 0, 0, 1, 1, 0, 1, 1]).flat(), 2));
    g.setIndex(Array.from({ length: this.max }, (_, i) => [0, 1, 2, 1, 3, 2].map((k) => k + i * 4)).flat());
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uPower: { value: 0 } },
      vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vY; uniform float uPower; void main(){ float y = abs(vY * 2.0 - 1.0); gl_FragColor = vec4((vec3(0.55, 0.60, 1.0) * pow(1.0 - y, 2.0) + vec3(1.4, 1.45, 1.8) * smoothstep(0.35, 0.1, y)) * uPower, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.life = 0;
  }

  strike(eye, heading, distance) {
    const at = new THREE.Vector3(eye.x + Math.sin(heading) * distance, 0, eye.z - Math.cos(heading) * distance);
    const side = new THREE.Vector3(Math.cos(heading), 0, Math.sin(heading)), width = distance * 0.0042;
    let n = 0;
    const fork = (x, y, reach, thick, depth) => {
      let lean = (Math.random() - 0.5) * 0.7;
      while (reach > 0 && y > -70 && n < this.max) {
        const step = distance * (0.012 + Math.random() * 0.022), nx = x + step * (lean + (Math.random() - 0.5) * 1.5), ny = y - step, w = width * thick;
        const v = n++ * 4;
        for (const [k, px, py, s] of [[0, x, y, -1], [1, x, y, 1], [2, nx, ny, -1], [3, nx, ny, 1]]) {
          this.position.setXYZ(v + k, at.x + side.x * (px + s * w), py + s * w * 0.4, at.z + side.z * (px + s * w));
        }
        if (depth < 3 && Math.random() < 0.13) fork(nx, ny, reach * 0.45, thick * 0.45, depth + 1);
        x = nx; y = ny; reach -= step;
        lean *= 0.92;
      }
    };
    fork(0, 170 + distance * 0.30, 1e4, 1, 0);
    this.position.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n * 6);
    this.life = 0.42;
  }

  update(dt) {
    this.life = Math.max(0, this.life - dt);
    this.mesh.visible = this.life > 0;
    this.mesh.material.uniforms.uPower.value = this.life > 0 ? (0.35 + 0.65 * Math.abs(Math.sin(this.life * 46))) * Math.min(1, this.life * 5) * 3.2 : 0;
  }
}

// The front of the storm in the endless course: a churning wall that fills the sky behind you.
export class StormWall {
  constructor() {
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, uNear: { value: 0 } };
    const g = new THREE.CylinderGeometry(620, 700, 720, 64, 20, true, Math.PI * 0.66, Math.PI * 0.68);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; uniform sampler2D tDetail; uniform vec3 uClock;
        void main() { vUv = uv; float n = texture2D(tDetail, uv * vec2(3.0, 1.0) + vec2(uClock.x * 0.01, -uClock.x * 0.02)).r;
          vec3 p = position + normal * (n - 0.5) * 190.0; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; uniform sampler2D tDetail; uniform float uNear;
        ${SKY_GLSL}
        void main() {
          #ifdef LIGHT
            float v = texture2D(tDetail, vUv * vec2(3.5,1.8) + uClock.x*0.01).r;
            float fade = smoothstep(0.0,0.2,min(vUv.x,1.0-vUv.x)) * smoothstep(1.0,0.6,vUv.y);
            gl_FragColor = vec4(mix(vec3(0.12,0.04,0.13), vec3(0.02,0.01,0.04),v) + uNear*vec3(0.13,0.01,0.02),fade);
          #else
          float t = uClock.x; vec2 q = vUv * vec2(5.0, 1.6);
          float a = texture2D(tDetail, q + vec2(t * 0.012, -t * 0.03)).r, b = texture2D(tDetail, q * 2.7 + a * 0.35 - vec2(t * 0.02, t * 0.05)).r;
          float body = a * 0.62 + b * 0.42;
          float edge = smoothstep(0.02, 0.30, vUv.x + (body - 0.5) * 0.12) * smoothstep(0.98, 0.70, vUv.x + (body - 0.5) * 0.12) * smoothstep(1.02, 0.50, vUv.y + (body - 0.5) * 0.42);
          float bolt = pow(max(0.0, sin(t * 1.7 + a * 9.0) * sin(t * 2.9 + 1.3)), 22.0);
          vec3 col = mix(vec3(0.012, 0.012, 0.030), vec3(0.13, 0.10, 0.20), smoothstep(0.35, 0.72, body));
          col += vec3(0.9, 0.18, 0.30) * smoothstep(0.55, 0.30, body) * 0.10 * (0.4 + uNear) + vec3(0.7, 0.72, 1.3) * bolt * smoothstep(0.4, 0.7, b) * 1.6;
          gl_FragColor = vec4(col, edge * 0.98);
          #endif
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -5;
  }

  update(track, s, threat) {
    track.at(Math.max(0, s), this.mesh.position);
    this.mesh.position.y = 120;
    const over = Math.min(0, s);
    this.mesh.position.addScaledVector(track.tangent(Math.max(0, s), _w), over);
    // Its hollow side faces the player: the arc wraps round from behind.
    this.mesh.position.addScaledVector(_w.setY(0).normalize(), 640);
    this.mesh.rotation.y = Math.atan2(_w.x, _w.z);
    this.uniforms.uNear.value = threat;
  }
}
const _w = new THREE.Vector3();
