import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { lightTexture } from '../../../render/light.js';
import { AIR } from '../lagoon/paint.js';
import { M } from './kit.js';
import { PIECES, build } from './pieces.js';
import { track } from './route.js';
import { PATTERNS } from './surfaces.js';

// Low and Ultra Low. Light and haze are worked out per corner, a pixel costs one texture read, and the whole map is a
// handful of meshes, one for each stretch of the course.
export const liteMaterial = ({ uniforms = {}, pars = '', more = '' } = {}) => new THREE.ShaderMaterial({
  uniforms: { ...ATMOS, ...uniforms, tDetail: { get value() { return lightTexture(); } } },
  vertexShader: /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    attribute vec4 color; uniform vec3 uSunCol, uFillSky, uFillGround; ${AIR}
    varying vec3 vTint, vLit, vShine; varying vec4 vAir; varying vec2 vS; varying float vCode; varying vec2 vGrain;
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 p = vec4(transformed, 1.0); vec3 n = objectNormal;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      p = modelMatrix * p; n = normalize(mat3(modelMatrix) * n);
      vCode = floor(color.a * 255.0 + 0.5); float kind = floor(vCode / 16.0); vTint = color.rgb * color.rgb; vS = uv;
      vec3 v = normalize(cameraPosition - p.xyz); float sun = dot(n, uSunDir), rim = pow(1.0 - abs(dot(v, n)), 2.0);
      // Soft sugar lets light round the corner.
      float soft = kind == ${M.JELLY}.0 || kind == ${M.SUGAR}.0 ? 0.55 : kind == ${M.CREAM}.0 || kind == ${M.FLOW}.0 ? 0.35 : 0.12;
      vLit = mix(uFillGround, uFillSky, n.y * 0.5 + 0.5) + max(0.0, (sun + soft) / (1.0 + soft)) * uSunCol * 0.30 + uClock.y;
      float glossy = kind == ${M.CAKE}.0 || kind == ${M.COOKIE}.0 || kind == ${M.WAFER}.0 ? 0.0 : kind == ${M.CREAM}.0 ? 0.25 : 1.0;
      vec3 h = normalize(v + uSunDir); vShine = uSunCol * pow(max(0.0, dot(n, h)), 42.0) * 0.16 * glossy + mix(uHorizon, uMid, 0.5) * rim * 0.26 * glossy;
      if (kind == ${M.GLOW}.0) { vLit = vec3(0.9 + 0.3 * mod(vCode, 16.0)); vShine = vec3(0.0); }
      vGrain = vec2(position.x * 0.62 + position.z * 0.78, position.y + (position.x - position.z) * 0.31) * 0.05; vAir = air(p.xyz);
      gl_Position = projectionMatrix * viewMatrix * p;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDetail; uniform vec3 uClock, uSunCol; varying vec3 vTint, vLit, vShine; varying vec4 vAir; varying vec2 vS, vGrain; varying float vCode; ${PATTERNS} ${pars}
    void main() {
      float code = floor(vCode + 0.5), kindAt = floor(code / 16.0), extra = code - kindAt * 16.0; int kind = int(kindAt + 0.5); vec3 tint = vTint, col = tint, glow = vec3(0.0); vec2 w = fwidth(vS), q = vGrain;
      if (kind == ${M.FLOW}) q = vec2(vS.x * 0.10, (vS.y - uClock.x * extra * 2.0) * 0.022);
      vec4 g = texture2D(tDetail, q);
      if (kind == ${M.STRIPE}) { float x = vS.x + vS.y; col = mix(second(extra), tint, band(x, w.x + (w.y > 0.5 ? 0.0 : w.y), 0.52)); }
      else if (kind == ${M.SWIRL}) { float r = length(vS); col = mix(second(extra), tint, band(atan(vS.y, vS.x) * 0.95493 + r * 2.4, min(1.0, (w.x + w.y) * (0.8 / max(r, 0.12) + 1.9)), 0.5)); }
      else if (kind == ${M.TILE}) { vec2 c = floor(vS); col = mix(mix(second(extra), tint, mod(c.x + c.y, 2.0)), mix(second(extra), tint, 0.5), smoothstep(0.35, 1.0, max(w.x, w.y))); }
      else if (kind == ${M.WAFER}) { vec2 c = abs(fract(vS) - 0.5), k = smoothstep(vec2(0.36) + w, vec2(0.30) - w, c); col *= mix(1.08, 0.66, k.x * k.y * (1.0 - smoothstep(0.5, 1.4, max(w.x, w.y)))); }
      else if (kind == ${M.FLOW}) col = mix(col * 0.74, mix(col, vec3(1.0), 0.28), smoothstep(0.32, 0.68, g.r * 0.6 + g.a * 0.4));
      else if (kind == ${M.SPRINKLE}) { vec2 c = floor(vS * 1.5); float r = dice(c), here = step(r, 0.55) * (1.0 - smoothstep(0.4, 1.0, max(w.x, w.y) * 1.5)) * step(length(fract(vS * 1.5) - 0.5), 0.33); col = mix(col, r < 0.14 ? vec3(0.95, 0.20, 0.42) : r < 0.28 ? vec3(0.98, 0.76, 0.12) : r < 0.42 ? vec3(0.16, 0.78, 0.60) : vec3(0.50, 0.30, 0.90), here); }
      else if (kind == ${M.CAKE} || kind == ${M.COOKIE}) col *= 0.72 + 0.50 * g.r + 0.10 * g.b; else col *= 0.90 + 0.18 * g.r;
      ${more}
      gl_FragColor = vec4((col * vLit + vShine + glow) * vAir.a + vAir.rgb, 1.0);
    }`,
});

// How finely pieces are cut here, and how many metres of the course share one mesh.
const CUT = 0.3, STRETCH = 430;

export class Lite {
  constructor(level) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.material = liteMaterial();
    const made = new Map(), acts = new Map(), centre = new THREE.Vector3(), normal = new THREE.Matrix3(), n = new THREE.Vector3(), p = new THREE.Vector3();
    for (const { name: full, matrix } of level.placements) {
      const name = full.slice(3);
      if (!PIECES[name]) continue;
      if (!made.has(name)) made.set(name, build(name, { q: CUT }).geometry());
      const g = made.get(name), key = Math.floor(track.project(centre.copy(g.boundingSphere.center).applyMatrix4(matrix), 0, 0, track.length) / STRETCH), { position, normal: nor, uv, color } = g.attributes;
      if (!acts.has(key)) acts.set(key, { pos: [], nor: [], uv: [], col: [], idx: [] });
      const out = acts.get(key), base = out.pos.length / 3, flip = matrix.determinant() < 0, ix = g.index.array;
      normal.getNormalMatrix(matrix);
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(matrix); n.fromBufferAttribute(nor, i).applyMatrix3(normal).normalize();
        out.pos.push(p.x, p.y, p.z); out.nor.push(n.x * 127, n.y * 127, n.z * 127, 0); out.uv.push(uv.array[i * 2], uv.array[i * 2 + 1]);
        for (let k = 0; k < 4; k++) out.col.push(color.array[i * 4 + k]);
      }
      for (let i = 0; i < ix.length; i += 3) out.idx.push(base + ix[i], base + ix[i + (flip ? 2 : 1)], base + ix[i + (flip ? 1 : 2)]);
    }
    for (const g of made.values()) g.dispose();
    this.meshes = [...acts.values()].map((a) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(a.nor), 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(a.col), 4, true));
      g.setIndex(a.idx);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.material);
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
      return mesh;
    });
  }

  setQuality() {}
  // Near ones first, so that the depth test spares the ones behind them.
  update({ position: eye }) { for (const mesh of this.meshes) { const { center, radius } = mesh.geometry.boundingSphere; mesh.renderOrder = Math.max(0, Math.min(700, (center.distanceTo(eye) - radius * 0.5) * 0.5)); } }
  dispose() { for (const mesh of this.meshes) mesh.geometry.dispose(); this.material.dispose(); }
}
