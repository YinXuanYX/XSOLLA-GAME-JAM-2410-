import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { AIR } from '../lagoon/paint.js';
import { Glows } from '../skyline/glows.js';
import { M } from './kit.js';
import { PIECES, build } from './pieces.js';
import { track } from './route.js';
import { PATTERNS, TILE, tiles } from './surfaces.js';
import { made } from '../../../core/made.js';

// Low and Ultra Low. Light and haze are worked out per corner, a pixel costs one look at the same tiles the big presets
// use, and the whole map is a handful of meshes, one for each stretch of the course. The mirror is a sky of four colours.
export const liteMaterial = ({ uniforms = {}, pars = '', more = '', parts = '', move = '', flat = false } = {}) => new THREE.ShaderMaterial({
  uniforms: { ...ATMOS, ...uniforms, tTiles: { get value() { return tiles(true); } } }, defines: flat ? { FLAT: 1 } : {},
  vertexShader: /* glsl */ `
    #include <common>
    #include <skinning_pars_vertex>
    attribute vec4 color; uniform vec3 uSunCol, uFillSky, uFillGround; ${AIR} ${parts}
    varying vec4 vPaint, vAir; varying vec3 vLit, vRest, vRestN, vN, vWay; varying vec2 vS;
    void main() {
      #include <beginnormal_vertex>
      vec3 moved = position; { ${move} }
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      vec3 transformed = moved;
      #include <skinning_vertex>
      vec4 p = vec4(transformed, 1.0); vec3 n = objectNormal, paint = color.rgb;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      #ifdef USE_INSTANCING_COLOR
        paint *= instanceColor;
      #endif
      p = modelMatrix * p; n = normalize(mat3(modelMatrix) * n);
      float code = floor(color.a * 255.0 + 0.5), kind = floor(code / 16.0); vPaint = vec4(paint * paint, code); vS = uv; vRest = position; vRestN = normal; vN = n; vWay = p.xyz - cameraPosition;
      // Soft sugar lets light round the corner. From below comes what the pink sea throws back.
      float soft = kind == ${M.JELLY}.0 || kind == ${M.SUGAR}.0 ? 0.55 : kind == ${M.CREAM}.0 || kind == ${M.FLOW}.0 ? 0.32 : 0.10;
      vLit = mix(uFillGround * 0.80 + uHorizon * 0.27 + uMid * 0.10, uFillSky * 0.38 + mix(uMid, uZenith, 0.35) * 0.45 + uHorizon * 0.15, n.y * 0.5 + 0.5) + max(0.0, (dot(n, uSunDir) + soft) / (1.0 + soft)) * uSunCol * 0.31 + uClock.y;
      vAir = air(p.xyz); gl_Position = projectionMatrix * viewMatrix * p;
    }`,
  fragmentShader: /* glsl */ `
    uniform highp sampler2DArray tTiles; uniform vec3 uClock, uSunCol, uSunDir, uHorizon, uMid, uZenith; varying vec4 vPaint, vAir; varying vec3 vLit, vRest, vRestN, vN, vWay; varying vec2 vS; ${PATTERNS} ${pars}
    void main() {
      float code = floor(vPaint.a + 0.5), kindAt = floor(code / 16.0), extra = code - kindAt * 16.0, rough = 0.5, layer = ${TILE.SATIN}.0, size = 0.050; int kind = int(kindAt + 0.5); vec3 tint = vPaint.rgb, col = tint, glow = vec3(0.0), lit = vLit, a = abs(vRestN); vec2 w = fwidth(vS);
      if (kind == ${M.CAKE}) { layer = ${TILE.SPONGE}.0; size = 0.135; } else if (kind == ${M.COOKIE} || kind == ${M.WAFER}) { layer = ${TILE.BISCUIT}.0; size = 0.170; } else if (kind == ${M.SUGAR}) { layer = ${TILE.GRAINS}.0; size = 0.240; } else if (kind == ${M.CRYSTAL} || kind == ${M.GOLD}) { layer = ${TILE.FACETS}.0; size = 0.170; }
      bool side = a.x > a.y && a.x > a.z, top = !side && a.y > a.z; vec2 at = (side ? vRest.zy : top ? vRest.xz : vRest.xy) * size;
      if (kind == ${M.FLOW}) { layer = ${TILE.ROPES}.0; at = vec2(vS.x * 0.0210, (vS.y - uClock.x * extra * 2.0) * 0.0092 / (1.0 + extra * 0.036)); } else if (kind == ${M.SPRINKLE}) { layer = ${TILE.STICKS}.0; at = vS * 0.20; }
      vec4 g = texture(tTiles, vec3(at, layer)); vec2 d = g.xy * 2.0 - 1.0; vec3 tilt = side ? vec3(0.0, d.y, d.x) : top ? vec3(d.x, 0.0, d.y) : vec3(d.x, d.y, 0.0), n = normalize(vN), v = normalize(-vWay);
      // How much a dent or bump turns toward the sun, how thick the thing is here, and how polished.
      float face = -dot(tilt, uSunDir), look = clamp(dot(n, v), 0.0, 1.0), rim = (1.0 - look) * (1.0 - look), polish = 0.0, metal = 0.0;
      if (kind == ${M.CAKE}) { col = mix(tint * mix(0.80, 1.18, g.b), tint * tint * 0.70, g.a * 0.80); lit *= 1.0 + face * 0.75; }
      else if (kind == ${M.CREAM}) { col = mix(tint * tint, tint, 0.55 + 0.45 * smoothstep(0.05, 0.70, g.b)) * mix(0.92, 1.03, g.b); lit *= 1.0 + face * 0.26; polish = 0.10; }
      else if (kind == ${M.GLAZE}) { col = mix(tint, tint * tint, 0.32) * mix(0.96, 1.04, g.b); polish = 1.0; }
      else if (kind == ${M.STRIPE}) { float x = vS.x + vS.y, one = w.x + (w.y > 0.5 ? 0.0 : w.y); col = mix(second(extra), tint, max(band(x, one, 0.46), max(band(x - 0.60, one, 0.07), band(x - 0.80, one, 0.07)))); polish = 1.0; }
      else if (kind == ${M.SWIRL}) { float r = length(vS); col = mix(second(extra), tint, band(atan(vS.y, vS.x) * 0.95493 + r * 2.4, min(1.0, (w.x + w.y) * (0.8 / max(r, 0.12) + 1.9)), 0.5)); polish = 1.0; }
      else if (kind == ${M.JELLY}) { vec3 deep = through(tint, 1.20 * look); col = deep * 0.62; glow = deep * mix(uHorizon, uMid, 0.4) * 0.30 + tint * rim * 0.16; polish = 1.0; }
      else if (kind == ${M.SUGAR}) { col = mix(through(tint, 0.75 * look) * 0.80, vec3(0.93, 0.90, 0.88), 0.17 + 0.20 * g.a); glow = tint * rim * 0.14 + uSunCol * smoothstep(0.93, 1.0, fract(g.b * 9.0 + dot(v, vec3(3.1, 5.3, 4.7)) * 1.6)) * g.a * 0.16; }
      else if (kind == ${M.WAFER}) { vec2 c = abs(fract(vS) - 0.5), k = smoothstep(vec2(0.40) + w * 0.5, vec2(0.27) - w * 0.5, c); float pit = k.x * k.y * (1.0 - smoothstep(0.35, 1.2, max(w.x, w.y))); col = tint * mix(1.12, 0.52, pit) * mix(0.84, 1.14, g.b); }
      else if (kind == ${M.COOKIE}) { col = tint * mix(0.80, 1.22, g.b) * (1.0 - 0.42 * g.a); col = mix(col, col * vec3(0.60, 0.42, 0.30), smoothstep(0.55, 0.95, drift(vRest)) * 0.40 + smoothstep(0.1, -0.8, n.y) * 0.45); lit *= 1.0 + face * 0.55; }
      else if (kind == ${M.CHOC}) { col = tint * mix(0.78, 1.24, g.b); glow = tint * vec3(1.3, 0.62, 0.42) * rim * 0.30; polish = 0.60; }
      else if (kind == ${M.FLOW}) { float crest = smoothstep(0.62, 0.92, g.b + (g.a - 0.5) * 0.16); col = mix(tint * tint * 0.85, tint, smoothstep(0.10, 0.52, g.b)); col = mix(col, mix(tint, vec3(1.0, 0.97, 0.93), 0.62), crest * min(0.65, 0.16 + extra * 0.016)); lit *= mix(0.72, 1.06, smoothstep(0.05, 0.6, g.b)) + d.y * 0.18 - d.x * 0.22; polish = 0.75; }
      else if (kind == ${M.CRYSTAL}) { vec3 deep = through(tint, 0.45 * look + 0.35 * g.b); col = deep * 0.50; glow = deep * mix(uMid, uHorizon, g.b) * (0.34 + 0.30 * g.b) + tint * rim * 0.25; n = normalize(n - (tilt - dot(tilt, n) * n) * 0.45); polish = 1.0; }
      else if (kind == ${M.GLOW}) { col = vec3(0.0); glow = mix(tint, vec3(1.0, 0.95, 0.86), 0.42 * look * look) * (0.62 + extra * 0.42); }
      else if (kind == ${M.TILE}) { vec2 c = floor(vS), e = min(fract(vS), 1.0 - fract(vS)); float far = smoothstep(0.35, 1.0, max(w.x, w.y)); col = mix(mix(second(extra), tint, mod(c.x + c.y, 2.0)), mix(second(extra), tint, 0.5), far) * (1.0 - 0.28 * (1.0 - smoothstep(0.01, 0.05, min(e.x, e.y))) * (1.0 - far)); polish = 0.7; }
      else if (kind == ${M.SPRINKLE}) { col = mix(tint, tint * tint, 0.20) * (1.0 - g.a) + g.rgb; polish = 0.8 - 0.3 * g.a; }
      else { col = tint * 0.30; metal = 1.0; polish = 1.0; n = normalize(n - (tilt - dot(tilt, n) * n) * 0.10); }
      ${more}
      vec3 c = col * lit + glow;
      #ifndef FLAT
        if (polish > 0.0) {
          vec3 r = reflect(-v, n); float f = 1.0 - clamp(dot(n, v), 0.0, 1.0); f *= f; f *= f;
          vec3 sky = mix(mix(vec3(0.90, 0.44, 0.60), uHorizon, smoothstep(-0.30, 0.0, r.y)), mix(uMid, uZenith, smoothstep(0.20, 0.80, r.y)), smoothstep(0.0, 0.26, r.y));
          c += (sky * mix(vec3(0.05 + 0.52 * f), tint, metal) + uSunCol * pow(max(0.0, dot(r, uSunDir)), 110.0) * 0.5) * polish;
        }
      #endif
      gl_FragColor = vec4(c * vAir.a + vAir.rgb, 1.0);
    }`,
});

// How finely pieces are cut here, how many metres of the course share one mesh, and how deep the clouds hide everything.
const CUT = 0.3, STRETCH = 430, SUNK = -53;

function paint(level) {
  const pieces = new Map(), acts = new Map(), lamps = [], at = new THREE.Vector3(), normal = new THREE.Matrix3();
  for (const { name: full, matrix, scale } of level.placements) {
    const name = full.slice(3);
    if (!PIECES[name]) continue;
    if (!pieces.has(name)) { const k = build(name, { q: CUT }); pieces.set(name, { g: k.geometry(), lamps: k.lamps }); }
    const { g, lamps: own } = pieces.get(name), key = Math.floor(track.project(at.copy(g.boundingSphere.center).applyMatrix4(matrix), 0, 0, track.length) / STRETCH);
    if (!acts.has(key)) acts.set(key, { parts: [], points: 0, corners: 0 });
    const act = acts.get(key);
    act.parts.push([g, matrix]); act.points += g.attributes.position.count; act.corners += g.index.count;
    for (const [x, y, z, size, ...look] of own) lamps.push(...at.set(x, y, z).applyMatrix4(matrix).toArray(), size * scale, ...look);
  }
  const stretches = [...acts.values()].map(({ parts, points, corners }) => {
    const pos = new Float32Array(points * 3), nor = new Int8Array(points * 4), uv = new Float32Array(points * 2), col = new Uint8Array(points * 4), idx = new Uint32Array(corners);
    let base = 0, used = 0;
    for (const [{ attributes: a, index }, matrix] of parts) {
      const e = matrix.elements, m = normal.getNormalMatrix(matrix).elements, p = a.position.array, n = a.normal.array, count = a.position.count, flip = matrix.determinant() < 0;
      for (let i = 0; i < count; i++) {
        const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], u = n[i * 4], v = n[i * 4 + 1], w = n[i * 4 + 2], o = (base + i) * 3, q = (base + i) * 4;
        pos[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const r = m[0] * u + m[3] * v + m[6] * w, s = m[1] * u + m[4] * v + m[7] * w, t = m[2] * u + m[5] * v + m[8] * w, l = 127 / (Math.hypot(r, s, t) || 1);
        nor[q] = r * l; nor[q + 1] = s * l; nor[q + 2] = t * l;
      }
      uv.set(a.uv.array, base * 2); col.set(a.color.array, base * 4);
      // Left out: what the clouds cover for good, and slivers without a face.
      const ix = index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const j = base + ix[i], k = base + ix[i + (flip ? 2 : 1)], o = base + ix[i + (flip ? 1 : 2)];
        if (pos[j * 3 + 1] < SUNK && pos[k * 3 + 1] < SUNK && pos[o * 3 + 1] < SUNK) continue;
        const x1 = pos[k * 3] - pos[j * 3], y1 = pos[k * 3 + 1] - pos[j * 3 + 1], z1 = pos[k * 3 + 2] - pos[j * 3 + 2], x2 = pos[o * 3] - pos[j * 3], y2 = pos[o * 3 + 1] - pos[j * 3 + 1], z2 = pos[o * 3 + 2] - pos[j * 3 + 2];
        if (Math.abs(y1 * z2 - z1 * y2) + Math.abs(z1 * x2 - x1 * z2) + Math.abs(x1 * y2 - y1 * x2) < 0.004) continue;
        idx[used++] = j; idx[used++] = k; idx[used++] = o;
      }
      base += count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    g.setIndex(new THREE.BufferAttribute(idx.slice(0, used), 1));
    g.computeBoundingSphere();
    return g;
  });
  return { stretches, lamps: Float32Array.from(lamps) };
}

export class Lite {
  constructor(level) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.material = liteMaterial();
    const { stretches, lamps } = made('candy lite', () => paint(level));
    this.meshes = stretches.map((g) => {
      const mesh = new THREE.Mesh(g, this.material);
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
      return mesh;
    });
    this.glows = new Glows(lamps);
    this.fx.add(this.glows.mesh);
  }

  setQuality(q) {
    const { defines } = this.material;
    if (Boolean(defines.FLAT) !== Boolean(q.flat)) { if (q.flat) defines.FLAT = 1; else delete defines.FLAT; this.material.needsUpdate = true; }
    this.glows.setQuality(q);
    this.glows.mesh.visible = !q.flat;
  }

  // Near ones first, so that the depth test spares the ones behind them.
  update({ position: eye }) { for (const mesh of this.meshes) { const { center, radius } = mesh.geometry.boundingSphere; mesh.renderOrder = Math.max(0, Math.min(700, (center.distanceTo(eye) - radius * 0.5) * 0.5)); } }

  dispose() { for (const mesh of this.meshes) mesh.geometry.dispose(); this.material.dispose(); this.glows.dispose(); }
}
