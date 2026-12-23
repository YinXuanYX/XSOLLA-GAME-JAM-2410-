import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../setpieces/util.js';
import { FALLS, SINK, SKYLIGHTS, rimHeight } from './karst.js';
import { FOAM, free, layer, quads, swapLight } from './engine.js';

// Water over the rim of the sinkhole, its mist, and the light that falls into the cave.
export class Falls {
  constructor(level) {
    this.root = new THREE.Group();
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() }, tLinear: { value: null }, uScreen: { value: new THREE.Vector2(1, 1) } };
    const pos = [], uv = [], fall = [], idx = [], feet = [], lips = [], r = rng(61), hit = { point: new THREE.Vector3(), normal: new THREE.Vector3() }, down = new THREE.Vector3(0, -1, 0);
    for (const [n, f] of FALLS.entries()) {
      // Feel for the lip: the last high ground before the drop.
      const out = new THREE.Vector3(Math.cos(f.a), 0, -Math.sin(f.a)), side = new THREE.Vector3(-out.z, 0, out.x), probe = new THREE.Vector3();
      let lip = SINK.wall, top = rimHeight(f.a) - 6;
      for (let d = 112; d > 78; d -= 1) {
        probe.set(SINK.x, 170, SINK.z).addScaledVector(out, d);
        const h = level.solids.raycast(probe, down, 170, hit);
        if (!h || h.point.y < top - 14) break;
        lip = d; top = Math.max(h.point.y, top * 0.5);
      }
      // Onto the ledge, then on from its edge.
      let to = 0;
      if (f.shelf) { probe.set(SINK.x, f.shelf + 14, SINK.z).addScaledVector(out, lip - 4); to = level.solids.raycast(probe, down, 24, hit)?.point.y ?? 0; }
      if (to > 4) { lips.push([n, f, out, side, lip, top, to, 1]); lips.push([n + 0.4, f, out, side, 84, to + 0.4, 0, 1.25]); feet.push([SINK.x + out.x * (lip - 5), SINK.z + out.z * (lip - 5), f.w * 0.8, to], [SINK.x + out.x * 76, SINK.z + out.z * 76, f.w * 1.2, 0]); } else { lips.push([n, f, out, side, lip, top, 0, 1]); feet.push([SINK.x + out.x * (lip - 8), SINK.z + out.z * (lip - 8), f.w, 0]); }
    }
    // All the front sheets first, so Low can stop after them.
    const cols = 6, rows = 18;
    for (const l of [0, 1]) {
      if (l) this.front = idx.length;
      for (const [n, f, out, side, lip, top, foot, broad] of lips) {
        const base = pos.length / 3, wide = f.w * broad * (l ? 0.62 : 1), arc = Math.min(1, (top - foot) / 60);
        for (let i = 0; i <= rows; i++) {
          const t = i / rows, drop = t < 0.08 ? 0 : ((t - 0.08) / 0.92) ** 1.35, y = Math.max(foot - 0.2, top + 0.5 - drop * (top - foot + 1)), reach = t < 0.08 ? lip + 7 * arc * (1 - t / 0.08) : lip - 1.2 * arc - 5.2 * arc * Math.sqrt(drop) - l * 1.5 * drop;
          for (let j = 0; j <= cols; j++) {
            const x = (j / cols - 0.5) * wide * (1 + drop * 0.55) + Math.sin(j * 2.1 + n) * 0.5 * drop;
            pos.push(SINK.x + out.x * (reach - Math.cos(x * 0.25) * 0.7) + side.x * x, y, SINK.z + out.z * (reach - Math.cos(x * 0.25) * 0.7) + side.z * x);
            uv.push(j / cols, t); fall.push(top - y, wide, n * 0.37 + l * 0.5, l);
          }
        }
        for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = base + i * (cols + 1) + j; idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aFall', new THREE.Float32BufferAttribute(fall, 4)); g.setIndex(idx);
    this.feet = feet;
    this.sheets = layer(g, {
      uniforms: this.uniforms,
      vertexShader: `attribute vec4 aFall; varying vec2 vUv; varying vec4 vF; varying vec3 vW; void main() { vUv = uv; vF = aFall; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec4 vF; varying vec3 vW; uniform sampler2D tDetail; ${SKY_GLSL} ${FOAM}
        void main() {
          // Water speeds up as it drops, so the pattern is laid out by falling time, not by height.
          float t = uClock.x, secs = sqrt(vF.x * 0.0833 + 0.02), x = vUv.x * vF.y * 0.055 + vF.z, a = texture2D(tDetail, vec2(x, secs * 0.42 - t * 0.42)).r;
          #ifdef LIGHT
            float body = smoothstep(0.24, 0.62, a), b = a;
          #else
            float b = texture2D(tDetail, vec2(x * 2.9 + 0.3, secs * 0.95 - t * 0.95)).r, d = texture2D(tDetail, vec2(x * 7.0, secs * 1.9 - t * 1.9)).a;
            float body = smoothstep(0.24 + 0.16 * vUv.y, 0.66, a * 0.52 + b * 0.36 + d * 0.22);
          #endif
          float edge = smoothstep(0.0, 0.18, vUv.x + (a - 0.5) * 0.26) * smoothstep(1.0, 0.82, vUv.x + (b - 0.5) * 0.26);
          float alpha = edge * mix(0.45 + 0.55 * body, body, smoothstep(0.05, 0.5, vUv.y)) * mix(0.95, 0.72, vUv.y) * (1.0 - vF.w * 0.35);
          vec3 c = mix(vec3(0.16, 0.42, 0.46) * (uMid + 0.35), foamLight(), clamp(body * 0.85 + vUv.y * 0.35, 0.0, 1.0)) * (0.72 + 0.42 * b);
          gl_FragColor = vec4(applyAir(c, cameraPosition, vW - cameraPosition), alpha);
        }`,
    }, 2);

    // Mist rolls off the foot of each fall. Where the light is right it holds a rainbow.
    const per = 16, puffs = quads(feet.length * per, 71);
    puffs.setAttribute('aFoot', new THREE.InstancedBufferAttribute(new Float32Array(feet.flatMap((f) => Array.from({ length: per }, () => f)).flat()), 4));
    this.mist = layer(puffs, {
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `attribute vec4 aSeed, aFoot; uniform vec3 uClock; varying vec2 vQ; varying vec4 vS; varying float vA; varying vec3 vW;
        void main() {
          float life = 5.0 + 5.0 * aSeed.w, k = fract(uClock.x / life + aSeed.x), a = aSeed.y * 6.2832; vec2 in1 = normalize(vec2(${SINK.x.toFixed(1)}, ${SINK.z.toFixed(1)}) - aFoot.xy);
          vec3 p = vec3(aFoot.x, 1.0 + aFoot.w, aFoot.y) + vec3(in1.x, 0.0, in1.y) * (k * 17.0) + vec3(cos(a), 0.0, sin(a)) * aFoot.z * (0.3 + 0.5 * k); p.y += 2.0 + (5.0 + 16.0 * aSeed.z) * k;
          float size = (2.6 + 0.30 * aFoot.z) * (0.7 + 2.3 * k); vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * size;
          vQ = position.xy; vS = aSeed; vA = smoothstep(0.0, 0.15, k) * (1.0 - k) * smoothstep(3.0, 18.0, -mv.z); vW = p; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vS; varying float vA; varying vec3 vW; uniform sampler2D tDetail, tLinear; uniform vec2 uScreen; ${SKY_GLSL} ${FOAM}
        void main() {
          float r = dot(vQ, vQ); if (r > 1.0) discard;
          float n = texture2D(tDetail, vQ * 0.13 + vS.yz + uClock.x * 0.012).r; vec3 ray = vW - cameraPosition;
          float a = smoothstep(1.0, 0.0, r + (0.5 - n) * 1.3) * vA * 0.46 * smoothstep(0.0, 6.0, texture2D(tLinear, gl_FragCoord.xy / uScreen).r - length(ray));
          float bow = degrees(acos(clamp(dot(normalize(ray), -uSunDir), -1.0, 1.0))), q = (bow - 39.5) / 3.4; vec3 arc = clamp(vec3(1.0 - abs(q - 1.0) * 1.7, 1.0 - abs(q - 0.55) * 2.0, 1.0 - abs(q - 0.15) * 2.2), 0.0, 1.0);
          gl_FragColor = vec4(foamLight() * (0.75 + 0.35 * n) + arc * 0.28, a);
        }`,
    }, 5);

    // Shafts through the skylights: thin nested sheets along the sun's way in.
    const shafts = new THREE.InstancedBufferGeometry(), quad = [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], list = [];
    shafts.setAttribute('position', new THREE.Float32BufferAttribute(quad, 3)); shafts.setIndex([0, 1, 2, 0, 2, 3]);
    for (const s of SKYLIGHTS) for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * s.r * 0.8; list.push(s.x + Math.cos(a) * d, s.z + Math.sin(a) * d, s.r * (0.07 + 0.15 * r()), r()); }
    shafts.setAttribute('aShaft', new THREE.InstancedBufferAttribute(new Float32Array(list), 4)); shafts.instanceCount = list.length / 4;
    this.shafts = layer(shafts, {
      uniforms: this.uniforms, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec4 aShaft; uniform vec3 uSunDir, uClock; varying vec2 vQ; varying float vS; varying vec3 vW;
        void main() { vec3 top = vec3(aShaft.x, 58.0, aShaft.y), way = -normalize(uSunDir + vec3(0.0, 1.1, 0.0)), at = top + way * position.y * 66.0, side = normalize(cross(way, at - cameraPosition));
          vW = at + side * position.x * aShaft.z * (1.0 + position.y * 0.5); vQ = position.xy; vS = aShaft.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vQ; varying float vS; varying vec3 vW; uniform sampler2D tDetail; ${SKY_GLSL}
        void main() { float dust = texture2D(tDetail, vec2(vQ.x * 0.12 + vS * 7.0 + uClock.x * 0.006, vQ.y * 0.35 - uClock.x * 0.012)).r, core = pow(1.0 - vQ.x * vQ.x, 2.0);
          float fade = smoothstep(0.0, 0.25, vQ.y) * smoothstep(1.0, 0.55, vQ.y) * (0.72 + 0.28 * sin(uClock.x * 0.4 + vS * 20.0)) * smoothstep(8.0, 40.0, distance(vW, cameraPosition));
          gl_FragColor = vec4(uSunCol * vec3(0.92, 1.0, 0.92) * core * fade * (0.25 + 1.0 * dust) * 0.030, 1.0); }`,
    }, 3);

    // A rainbow stands in the spray, opposite the sun.
    const bow = [], band = [], bowIdx = [], steps = 40, mid = new THREE.Vector3(SINK.x - 52, 8, SINK.z - 20), axis = new THREE.Vector3(0.93, 0, 0.37), flat = new THREE.Vector3(-axis.z, 0, axis.x);
    for (let i = 0; i <= steps; i++) for (const v of [0, 1]) { const a = (i / steps) * Math.PI, d = 41 + v * 7.5; bow.push(mid.x + flat.x * Math.cos(a) * d, mid.y + Math.sin(a) * d, mid.z + flat.z * Math.cos(a) * d); band.push(i / steps, v); }
    for (let i = 0; i < steps; i++) bowIdx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const arc = new THREE.BufferGeometry();
    arc.setAttribute('position', new THREE.Float32BufferAttribute(bow, 3)); arc.setAttribute('uv', new THREE.Float32BufferAttribute(band, 2)); arc.setIndex(bowIdx);
    this.bow = layer(arc, {
      uniforms: this.uniforms, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vQ; varying vec3 vW; varying float vA; void main() { vQ = uv; vW = position; vA = smoothstep(18.0, 60.0, distance(cameraPosition, position)); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vW; varying float vA; uniform sampler2D tDetail; uniform vec3 uClock;
        void main() {
          float q = vQ.y, mist = texture2D(tDetail, vec2(vQ.x * 0.8 + uClock.x * 0.006, uClock.x * 0.011)).r;
          vec3 c = clamp(vec3(1.0 - abs(q - 0.74) * 3.6, 1.0 - abs(q - 0.50) * 3.8, 1.0 - abs(q - 0.27) * 3.8), 0.0, 1.0);
          c += vec3(0.35, 0.0, 0.45) * clamp(1.0 - abs(q - 0.13) * 7.0, 0.0, 1.0);
          gl_FragColor = vec4(c * smoothstep(0.02, 0.22, vQ.x) * smoothstep(0.98, 0.70, vQ.x) * (0.35 + 0.85 * mist) * vA * 0.30, 1.0);
        }`,
    }, 4);
    this.root.add(this.sheets, this.mist, this.shafts, this.bow);
  }

  setQuality(q) {
    swapLight(this.sheets, q.light);
    this.light = q.light;
    this.sheets.geometry.setDrawRange(0, q.light ? this.front : Infinity);
    this.shafts.geometry.instanceCount = q.light ? 7 : SKYLIGHTS.length * 9;
    this.mist.geometry.instanceCount = Math.round(this.feet.length * 16 * (q.particles < 1 ? 0.6 : 1));
  }

  update(eye, pipeline) {
    const d = Math.hypot(eye.x - SINK.x, eye.z - SINK.z);
    this.sheets.visible = d < 420;
    this.bow.visible = d < 210;
    this.mist.visible = !this.light && d < 320;
    this.shafts.visible = eye.z < -800 && eye.z > -1160;
    if (this.light) return;
    this.uniforms.tLinear.value = pipeline.linear.texture;
    this.uniforms.uScreen.value.set(pipeline.w, pipeline.h);
  }

  dispose() { free(this.root); }
}
