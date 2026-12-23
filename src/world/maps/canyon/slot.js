import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { clamp, rng } from '../../../core/noise.js';
import { onBeat } from '../../../race/Racer.js';
import { SUN } from './daylight.js';
import { mesaAt, washFloor } from './land.js';
import { DIVE_AT, MOUTH_AT, wash } from './route.js';
import { Puffs } from './spray.js';

// Light and sand in the slot, and the whirls of dust out on the mesa.
const VERT = /* glsl */ `
attribute vec3 aFrom, aTo; attribute vec4 aShape; varying vec2 vQ; varying vec4 vShape; varying vec3 vW;
void main() {
  vec3 p = mix(aFrom, aTo, uv.y), way = normalize(aTo - aFrom), side = normalize(cross(way, p - cameraPosition));
  p += side * (uv.x - 0.5) * aShape.x * mix(1.0, aShape.y, uv.y); vQ = uv; vShape = aShape; vW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

function ribbons(list) {
  const g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1, 1, 12).translate(0.5, 0.5, 0);
  g.setIndex(base.index); g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const of = (key, n) => new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap((b) => b[key])), n);
  g.setAttribute('aFrom', of('from', 3)); g.setAttribute('aTo', of('to', 3)); g.setAttribute('aShape', of('shape', 4));
  g.instanceCount = list.length;
  return g;
}

export class Slot {
  constructor(level) {
    this.fx = new THREE.Group();
    const r = rng(41), beams = [], falls = [], down = new THREE.Vector3(-SUN[0], -SUN[1], -SUN[2]), hit = { point: new THREE.Vector3(), normal: new THREE.Vector3() }, p = new THREE.Vector3(), side = new THREE.Vector3();
    // Beams come over the rim wherever the sun finds a way in, and end where they meet stone.
    for (let a = DIVE_AT + 90; a < MOUTH_AT - 10; a += 7 + 6 * r()) {
      wash.at(a, p); wash.right(a, side);
      p.addScaledVector(side, (r() - 0.5) * 9).setY(mesaAt(p.x, p.z) - 3);
      const found = level.solids.raycast(p, down, 170, hit), far = found ? hit.distance : 0;
      if (far < 26) continue;
      const end = p.clone().addScaledVector(down, far + 1.5), wide = 1.6 + 5.5 * r() ** 1.6;
      beams.push({ from: p.toArray(), to: end.toArray(), shape: [wide, 1.5, 0.45 + 0.75 * r(), r()] });
    }
    // Sand runs off the rim in thin curtains.
    for (const [at, way] of [[850, -1], [985, 1], [1130, -1], [1262, 1], [1390, -1]]) for (const shift of [0, 1.4]) {
      wash.at(at + shift, p); wash.right(at + shift, side);
      for (let d = 2; d < 22; d += 0.5) {
        const q = p.clone().addScaledVector(side, way * d).setY(mesaAt(p.x, p.z) - 9);
        if (level.solids.nearest(q, 1.1) < 1.1) { const top = q.addScaledVector(side, -way * 1.3); falls.push({ from: [top.x, top.y + 9, top.z], to: [top.x - side.x * way * 1.5, washFloor(at) + 1, top.z - side.z * way * 1.5], shape: [0.9 + 1.5 * r(), 2.1, 1, r()] }); break; }
      }
    }
    const make = (list, fragmentShader, extra) => { const mesh = new THREE.Mesh(ribbons(list), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...extra })); mesh.frustumCulled = false; return mesh; };
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, tLinear: { value: null }, uScreen: { value: new THREE.Vector2(1, 1) } };
    this.beams = make(beams, /* glsl */ `
      varying vec2 vQ; varying vec4 vShape; varying vec3 vW; uniform sampler2D tDetail, tLinear; uniform vec2 uScreen;
      ${SKY_GLSL}
      void main() {
        float d = distance(cameraPosition, vW), x = abs(vQ.x - 0.5) * 2.0, edge = exp(-x * x * 3.6) * smoothstep(1.0, 0.7, x);
        // Dust drifting through, thicker in some places than in others.
        float dust = 0.55 + 0.9 * texture2D(tDetail, vec2(vQ.x * 0.10 + vShape.w * 7.0 + uClock.x * 0.006, vQ.y * 0.55 - uClock.x * 0.011)).r * texture2D(tDetail, vec2(vQ.x * 0.05 - uClock.x * 0.004, vQ.y * 0.21 + vShape.w * 3.0)).r * 2.0;
        float a = edge * dust * vShape.z * smoothstep(0.0, 0.10, vQ.y) * mix(1.0, 0.45, vQ.y) * smoothstep(3.0, 22.0, d) * smoothstep(420.0, 160.0, d);
        #ifdef SOFT
          a *= smoothstep(0.0, 5.0, texture2D(tLinear, gl_FragCoord.xy / uScreen).r - d);
        #endif
        gl_FragColor = vec4(uSunCol * vec3(1.0, 0.72, 0.46) * a * 0.060, 1.0);
      }`, { blending: THREE.AdditiveBlending });
    this.falls = make(falls, /* glsl */ `
      varying vec2 vQ; varying vec4 vShape; varying vec3 vW; uniform sampler2D tDetail;
      ${SKY_GLSL}
      void main() {
        float t = uClock.x, fall = sqrt(vQ.y + 0.02), x = abs(vQ.x - 0.5) * 2.0;
        float a = texture2D(tDetail, vec2(vQ.x * 0.9 + vShape.w * 5.0, fall * 0.55 - t * 0.21)).r, b = texture2D(tDetail, vec2(fall * 0.9 - t * 0.34, vQ.x * 1.1 + vShape.w)).a, c1 = texture2D(tDetail, vec2(vQ.x * 3.1, fall * 5.0 - t * 1.9)).b;
        // A thin veil of grains that opens out as it falls.
        float body = smoothstep(0.20 + 0.50 * vQ.y, 0.95, a * 0.45 + b * 0.55 + c1 * 0.18) * smoothstep(1.0, 0.25, x + (a - 0.5) * 0.4);
        vec3 c = vec3(0.78, 0.42, 0.20) * (uSunCol * 0.17 + uMid * 0.5) * (0.7 + 0.6 * b);
        gl_FragColor = vec4(applyAir(c, cameraPosition, vW - cameraPosition), body * 0.66 * smoothstep(300.0, 160.0, distance(cameraPosition, vW)));
      }`);
    this.beams.renderOrder = 4;
    this.count = beams.length;
    this.dust = new Puffs(150, [1.0, 0.62, 0.36]);
    this.foot = falls.filter((_, i) => i % 2 === 0).map(({ to }) => to);
    this.devils = level.pads.filter((q) => q.kind === 'devil');
    this.fx.add(this.beams, this.falls, this.dust.mesh);
  }

  setQuality(q) {
    this.dust.setQuality(q);
    this.beams.geometry.instanceCount = Math.ceil(this.count * (q.flat ? 0.22 : q.light ? 0.4 : 1));
    for (const { material } of [this.beams]) if (Boolean(material.defines.SOFT) !== !q.light) { if (q.light) delete material.defines.SOFT; else material.defines.SOFT = 1; material.needsUpdate = true; }
  }

  update(run, camera, pipeline, time) {
    this.uniforms.tLinear.value = pipeline.linear?.texture ?? null;
    this.uniforms.uScreen.value.set(pipeline.w, pipeline.h);
    const eye = camera.position, inside = eye.z < -380 && eye.z > -1420 && eye.x < -20;
    this.beams.visible = this.falls.visible = inside;
    this.dust.update(pipeline, ([a, b, c, d], i) => {
      if (i % 5 === 4) {
        const f = this.foot[Math.floor(i / 5) % this.foot.length];
        if (!inside || Math.abs(f[0] - eye.x) + Math.abs(f[2] - eye.z) > 260) return null;
        const q = time / 2.6 + a, age = q - Math.floor(q);
        return { x: f[0] + (b - 0.5) * 5 * age, y: f[1] + age * 4 * c, z: f[2] + (d - 0.5) * 5 * age, size: 1.2 + 3.4 * age, age, alpha: 0.34 * Math.min(1, age * 5) * (1 - age), sun: 0.5 };
      }
      const pad = this.devils[i % this.devils.length];
      if (!pad || Math.abs(pad.position.z - eye.z) > 460) return null;
      // A whirl climbs, leans about and falls apart when its time is up.
      const life = 2.1, q = time / life + a, age = q - Math.floor(q), t = age * life;
      if (!onBeat(pad.beat, (run.time ?? time) - t * 0.5)) return null;
      const high = age * (pad.column + 6), turn = d * 6.283 + time * 5.2 + high * 0.10, wide = (2.2 + 6.4 * clamp(high / pad.column, 0, 1) ** 1.3) * (0.75 + 0.35 * c), lean = Math.sin(time * 0.7 + high * 0.05 + pad.s) * high * 0.07;
      return { x: pad.position.x + Math.cos(turn) * wide + lean, y: pad.position.y + high, z: pad.position.z + Math.sin(turn) * wide, size: 2.4 + 3.4 * age, age, alpha: 0.40 * Math.min(1, age * 8) * (1 - age) ** 0.7, sun: 1 };
    });
  }

  dispose() { for (const m of [this.beams, this.falls]) { m.geometry.dispose(); m.material.dispose(); } this.dust.dispose(); }
}
