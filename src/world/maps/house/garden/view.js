import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { noise3, rng, smoothstep } from '../../../../core/noise.js';
import { onBeat } from '../../../../race/Racer.js';
import { Joiner, M, TAU, pose } from '../kit.js';
import { SPANS_GLSL } from '../lite.js';
import { shared } from '../material.js';
import { MOST } from '../stuff.js';
import { HIGH, PARLOUR } from '../plan.js';
import { brass, wood } from '../things.js';
import { Flora, skins } from './flora.js';
import { Land } from './land.js';
import { Meadow } from './meadow.js';
import { drawLeaves, drawSkins, readyPaint } from './paint.js';
import { LAWN, OAK, SPRINKLER, WATER, landAt } from './plan.js';
import { FLYERS, castYard, lit, yard } from './shade.js';
import { THINGS } from './things.js';
import { Wings } from './wings.js';

// The garden as you see it. It owns the order in which things are drawn once: the pictures, then the shadows, then what
// the pond mirrors.

// ---- the house from outside ----

function outside(k) {
  const z = PARLOUR.min[2] - 16, y0 = 560, x0 = -1540, x1 = -260, SLATE = [0.20, 0.23, 0.27], r = rng(19);
  // A long roof of slates over the brick, with two chimneys and a row of windows under it.
  k.use(M.BRICK, { tint: [0.46, 0.22, 0.14], density: 8 }); k.face([x0, y0 - 2, z], [x1, y0 - 2, z], [x1, y0 - 2, z + 700], [x0, y0 - 2, z + 700]);
  for (let j = 0; j < 9; j++) for (let i = 0; i < 32; i++) { k.use(M.STONE, { tint: SLATE.map((c) => c * r.range(0.8, 1.2)), gloss: 0.3, seed: r(), density: 6 }); const w = (x1 - x0 + 60) / 32, a = j / 9, b = (j + 1.15) / 9, x = x0 - 30 + (i + (j % 2) * 0.5) * w; k.face([x + w - 1.5, y0 - 26 + 330 * a, z - 34 + 330 * a], [x, y0 - 26 + 330 * a, z - 34 + 330 * a], [x, y0 - 20 + 330 * b, z - 34 + 330 * b], [x + w - 1.5, y0 - 20 + 330 * b, z - 34 + 330 * b]); }
  k.use(M.PAINT, { tint: [0.80, 0.78, 0.72], gloss: 0.4 }); k.box((x0 + x1) / 2, y0 - 34, z - 30, x1 - x0 + 64, 12, 8, { bevel: 1.5 });
  for (const x of [-1320, -520]) { k.use(M.BRICK, { tint: [0.44, 0.21, 0.14] }); k.box(x, y0 + 60, z + 210, 120, 330, 70); k.use(M.STONE, { tint: [0.5, 0.46, 0.4] }); k.box(x, y0 + 390, z + 210, 136, 14, 86, { bevel: 2 }); for (const s of [-28, 28]) k.at(x + s, y0 + 404, z + 210, 0, () => { k.use(M.PAPER, { tint: [0.56, 0.27, 0.16] }); k.turned([[17, 0], [15, 40], [18, 44], [18, 50], [12, 50]], 16); }); }
  for (const x of [-1370, -1130, -890, -650, -410]) { k.use(M.GLOSS, { tint: [0.10, 0.13, 0.17], gloss: 1 }); k.face([x + 40, HIGH + 60, z - 1], [x - 40, HIGH + 60, z - 1], [x - 40, HIGH + 200, z - 1], [x + 40, HIGH + 200, z - 1]); k.use(M.PAINT, { tint: [0.82, 0.80, 0.74], gloss: 0.5 }); for (const s of [-40, 0, 40]) k.box(x + s, HIGH + 58, z - 4, 5, 146, 5); for (const h of [58, 130, 200]) k.box(x, HIGH + h, z - 4, 86, 5, 5); k.use(M.STONE, { tint: [0.6, 0.56, 0.49] }); k.box(x, HIGH + 48, z - 6, 104, 9, 14, { bevel: 1 }); }
  // Ivy climbs the corner that gets no sun.
  k.use(M.LEAF, { tint: [0.055, 0.13, 0.030] }); for (let i = 0; i < 900; i++) { const u = r(), h = r() ** 1.5 * 480, wide = 260 * (1 - h / 620), x = -1540 + u * wide + 20 * Math.sin(h * 0.03), s = r.range(8, 15), a = r() * TAU; k.within(pose(x, LAWN + h, z - 2 - r() * 5, Math.PI + r.range(-0.5, 0.5), r.range(-0.5, 0.2), a), () => k.face([-s / 2, -s / 2, 0], [s / 2, -s / 2, 0], [s * 0.35, s / 2, 0], [-s * 0.35, s / 2, 0], { twoSided: true })); }
}

// Everything built with the kit, in one shape. Its corners say what each face is made of.
const props = () => made('garden props', () => {
  const k = new Joiner(true); for (const draw of Object.values(THINGS)) draw(k); outside(k); k.use(M.PAINT);
  const g = k.geometry(k.charts.map(() => [0, 0]), 64, 64); g.deleteAttribute('aLight'); return g;
});
const PROP = {
  vertex: /* glsl */ `
    attribute vec4 aMat, aCol; varying vec3 vP, vN, vTint, vUvw; varying vec2 vS; flat varying vec4 vKind;
    void main() { ${SPANS_GLSL} vUvw = vec3(s / q.yz, q.x); vS = uv; vTint = aCol.rgb * aCol.rgb; vKind = vec4(aMat.x, size, aMat.z / 255.0, seed); vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  fragment: /* glsl */ `
    precision mediump sampler2DArray; varying vec3 vP, vN, vTint, vUvw; varying vec2 vS; flat varying vec4 vKind; uniform sampler2DArray tStuff;
    void main() {
      int kind = int(vKind.x + 0.5); float gloss = vKind.z; vec3 v = normalize(vP - cameraPosition), n = normalize(vN); if (dot(n, v) > 0.0) n = -n; vec4 t = texture(tStuff, vUvw); vec3 col = vTint * t.rgb * t.rgb * ${MOST.toFixed(1)};
      if (kind == ${M.GLOW}) { gl_FragColor = vec4(air(vTint * vKind.y * 0.9, vP), 1.0); return; }
      #ifndef LIGHT
        vec3 px = dFdx(vP), py = dFdy(vP), ry = cross(py, n), rx = cross(n, px); vec2 sx = dFdx(vUvw.xy), sy = dFdy(vUvw.xy); float det = dot(px, ry);
        if (abs(det) > 1e-9) { vec3 du = (ry * sx.x + rx * sy.x) / det, dv = (ry * sx.y + rx * sy.y) / det; float e = max(0.002, 0.7 * max(length(sx), length(sy))); vec2 h = vec2(texture(tStuff, vUvw + vec3(e, 0.0, 0.0)).a, texture(tStuff, vUvw + vec3(0.0, e, 0.0)).a) - t.a; n = normalize(n - (du * h.x + dv * h.y) / e * (kind == ${M.PAPER} ? 0.10 : 0.55) * smoothstep(2.0, 0.2, length(px))); }
        // Out here everything has stood in the rain. Grime sits low and moss where water stays.
        float broad = texture2D(tDetail, vP.xz * 0.013 + vP.y * 0.011).r; if (kind == ${M.WOOD} || kind == ${M.STONE} || kind == ${M.BRICK}) { col *= 0.72 + 0.56 * broad; float moss = smoothstep(0.58, 0.80, broad + n.y * 0.16 - gloss * 0.6 + 0.12 * smoothstep(${(LAWN + 40).toFixed(1)}, ${LAWN.toFixed(1)}, vP.y)); col = mix(col, vec3(0.085, 0.135, 0.028), moss * 0.7); }
      #endif
      float sun = yardSun(vP + n * 1.2), open = 0.30 + 0.55 * smoothstep(-0.2, 0.9, n.y) ; vec3 c;
      vec3 h = normalize(SUN_DIR - v), r = reflect(v, n); float facing = max(-dot(v, n), 0.0), shine = pow(max(dot(n, h), 0.0), mix(12.0, 260.0, gloss * gloss)) * mix(0.02, 1.6, gloss * gloss), rim = 0.04 + 0.96 * pow(1.0 - facing, 5.0); vec3 round_ = skyLight(r, open) / PI;
      if (kind == ${M.METAL}) c = col * (round_ * 1.5 + SUN_E * sun * (shine * 1.4 + 0.10 * max(dot(n, SUN_DIR), 0.0))); else { c = col * (SUN_E * max(dot(n, SUN_DIR), 0.0) * sun + skyLight(n, open)) / PI + SUN_E * sun * shine * rim * 1.2 + round_ * rim * gloss; if (kind == ${M.LEAF} || kind == ${M.CLOTH} || kind == ${M.PAPER}) c += col * vec3(1.25, 1.15, 0.8) * through(v, n, sun) * (kind == ${M.LEAF} ? 0.8 : 0.42) / PI; }
      gl_FragColor = vec4(air(c, vP), 1.0);
    }`,
};

// ---- small lights and water ----

// Fireflies along the way round the oak. They turn white where letting go is worth the most.
function fireflies(level) {
  const swing = level.lanterns.find((l) => l.swing), { track } = level, spill = swing.swing.radius * 0.14, n = 210, at = new Float32Array(n * 3), own = new Float32Array(n * 2), r = rng(6), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const t = i / (n - 1), s = swing.s + 40 + t * (swing.to + spill - swing.s - 40), a = r() * TAU, wide = 1.5 + 9 * r() ** 2; track.place(s, 22 + Math.cos(a) * wide, 6 + Math.sin(a) * wide * 0.7, p); at.set(p.toArray(), i * 3); own.set([smoothstep(swing.to - 30, swing.to - 2, s), r()], i * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('aOwn', new THREE.BufferAttribute(own, 2)); g.computeBoundingSphere();
  return new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uTime: yard.uTime, uScale: { value: 600 }, uEye: yard.uEye }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec2 aOwn; uniform float uTime, uScale; varying vec3 vC; void main() { float t = uTime * (0.5 + aOwn.y), k = 0.55 + 0.45 * sin(t * 3.0 + aOwn.y * 50.0); vec3 p = position + vec3(sin(t + aOwn.y * 30.0), sin(t * 1.3 + aOwn.y * 70.0), cos(t * 0.9 + aOwn.y * 11.0)) * 2.4; vC = mix(vec3(2.6, 1.7, 0.35), vec3(5.0, 4.6, 4.0), aOwn.x) * k; vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = clamp(uScale * mix(2.0, 3.6, aOwn.x) / -q.z, 1.5, 60.0); }',
    fragmentShader: 'varying vec3 vC; uniform float uEye; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * (exp(-d * d * 14.0) * 2.0 + exp(-d * d * 3.0) * 0.4) * smoothstep(1.0, 0.7, d) * uEye, 1.0); }' }));
}

// Four jets that turn while the sprinkler is on, each a string of drops on the way they would fall.
function jets() {
  const n = 900, g = new THREE.InstancedBufferGeometry(), own = new Float32Array(n * 4), r = rng(15); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < n; i++) own.set([(i % 4) / 4, r(), r.range(-1, 1), r()], i * 4);
  g.setAttribute('iOwn', new THREE.InstancedBufferAttribute(own, 4)); g.instanceCount = n; const y = landAt(SPRINKLER.x, SPRINKLER.z) + 19;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime: yard.uTime, uOn: { value: 0 }, uEye: yard.uEye }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 iOwn; uniform float uTime, uOn; varying vec2 vQ; varying float vA;
      vec3 drop(float t, float a) { float up = 74.0 + iOwn.z * 6.0, out_ = 34.0 + iOwn.w * 12.0; return vec3(${SPRINKLER.x.toFixed(1)} + cos(a) * out_ * t, ${y.toFixed(1)} + up * t - 34.0 * t * t, ${SPRINKLER.z.toFixed(1)} + sin(a) * out_ * t) + vec3(iOwn.z, iOwn.w - 0.5, -iOwn.z) * t * 2.2; }
      void main() { float life = 2.3, t = fract(uTime / life + iOwn.y) * life, a = iOwn.x * 6.2831853 + (uTime - t) * 1.7; vec3 p = drop(t, a), q = drop(t + 0.026, a), d = q - p, side = normalize(cross(d, p - cameraPosition)); vQ = position.xy; vA = uOn * smoothstep(0.0, 0.1, t) * smoothstep(life, life * 0.7, t); vec3 w = mix(p, q, position.y * 0.5 + 0.5) + side * position.x * (0.09 + 0.15 * iOwn.w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: 'varying vec2 vQ; varying float vA; uniform float uEye; void main() { float k = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y); gl_FragColor = vec4(vec3(3.6, 3.2, 2.7) * k * vA * uEye, 1.0); }' }));
  mesh.frustumCulled = false; return mesh;
}

// ---- all of it ----

const _p = new THREE.Vector3(), MIRROR = new THREE.Vector3(-1290, WATER + 26, -4600);
export const readyYard = (renderer) => readyPaint(renderer);

export class Yard {
  constructor(level) {
    this.level = level; this.root = new THREE.Group(); this.fx = new THREE.Group();
    this.land = new Land(); this.flora = new Flora(); this.meadow = new Meadow(); this.prop = new THREE.Mesh(props(), lit({ ...PROP, uniforms: { tStuff: shared.tStuff }, side: THREE.DoubleSide })); this.prop.matrixAutoUpdate = false;
    this.flies = fireflies(level); this.jets = jets(); this.root.add(this.land.root, this.flora.root, this.meadow.root, this.prop); this.wings = new Wings(level); this.root.add(this.wings.root); this.fx.add(this.land.fx, this.flies, this.jets, this.wings.fx); this.parts = [this.land, this.flora, this.meadow, this.wings];
  }

  setQuality(q) { this.quality = q; for (const p of this.parts) p.setQuality(q); const m = this.prop.material; if (Boolean(m.defines.LIGHT) !== Boolean(q.light)) { if (q.light) m.defines.LIGHT = 1; else delete m.defines.LIGHT; m.needsUpdate = true; } this.jets.geometry.instanceCount = Math.round(900 * Math.max(0.25, Math.min(1, q.particles * 1.4))); this.drawn = false; }

  // Pictures and shadows, once for each quality.
  draw(renderer) {
    const { quality: q, flora } = this; this.dropped(); const side = q.light ? 512 : 1024;
    this.skin = drawSkins(renderer, side); skins.tSkin.value = this.skin.texture; this.sheet = drawLeaves(renderer, side); skins.tLeaves.value = this.sheet.texture;
    const scene = new THREE.Scene(), plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), made = [plain], add = (mesh, material) => { const m = new THREE.Mesh(mesh.geometry, material); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); };
    flora.update(null, _p.set(0, -999, 0), true); for (const m of [...flora.wood, flora.farWood, this.prop]) add(m, plain);
    for (const m of [...flora.crowns, flora.curtain, flora.far]) { const cut = m.material.clone(); cut.uniforms = m.material.uniforms; cut.defines = { ...cut.defines, CUT: 1, LIGHT: 1 }; cut.alphaToCoverage = false; cut.fragmentShader = `uniform sampler2D tLeaves; ${m === flora.curtain ? 'varying vec4 vU; void main() { if (texture2D(tLeaves, vec2(mix(0.75, 0.875, vU.x), fract(1.0 - vU.y))).a < 0.4) discard; gl_FragColor = vec4(1.0); }' : 'varying vec2 vU; void main() { if (texture2D(tLeaves, vU).a < 0.45) discard; gl_FragColor = vec4(1.0); }'}`; made.push(cut); add(m, cut); }
    this.shade = castYard(renderer, scene, q.light ? 2048 : 4096); for (const m of made) m.dispose(); this.drawn = true; this.seen = false;
  }

  // What the pond mirrors: one picture all round from its middle.
  mirror(renderer, scene) {
    this.seen = true; if (this.quality.light) return this.land.mirror(null);
    const was = renderer.getRenderTarget(), cube = this.round = new THREE.WebGLCubeRenderTarget(384, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), camera = new THREE.CubeCamera(2, 6000, cube), { meadow, wings } = this;
    meadow.root.visible = wings.root.visible = false; camera.position.copy(MIRROR); camera.updateMatrixWorld(true); camera.update(renderer, scene); meadow.root.visible = wings.root.visible = true; renderer.setRenderTarget(was); this.land.mirror(cube.texture);
  }

  update(dt, time, run, camera) {
    const now = run.time ?? time, you = run.flight.position; yard.uTime.value = time;
    // Those who fly near cast a shadow and part the grass. You come first.
    yard.uFly.value.forEach((v, i) => { const who = i ? run.rivals?.[i - 1] : run.flight; if (who && !who.out) v.set(who.position.x, who.position.y, who.position.z, 1); else v.w = 0; });
    this.flora.update(camera, you); this.meadow.update(camera, you); this.land.update(now, time, yard.uFly.value); this.wings.update(now, dt, run, camera);
    const on = onBeat(SPRINKLER.beat, now) ? 1 : 0; const u = this.jets.material.uniforms.uOn; u.value += (on - u.value) * Math.min(1, (dt || 0.02) * 7); this.jets.visible = u.value > 0.02 && camera.position.distanceTo(_p.set(SPRINKLER.x, 0, SPRINKLER.z)) < 900;
    this.flies.visible = camera.position.distanceTo(_p.set(OAK.x, 100, OAK.z)) < 1100;
  }

  dropped() { this.skin?.dispose(); this.sheet?.dispose(); this.shade?.dispose(); this.round?.dispose(); this.round = null; }
  dispose() { this.dropped(); for (const p of this.parts) p.dispose(); for (const m of [this.prop, this.flies, this.jets]) { m.geometry.dispose(); m.material.dispose(); } }
}
export { FLYERS, brass, noise3, wood };
