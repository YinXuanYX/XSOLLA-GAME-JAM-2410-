import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { rng, smoothstep } from '../../../../core/noise.js';
import { onBeat } from '../../../../race/Racer.js';
import { Joiner, M, TAU, pose } from '../kit.js';
import { SPANS_GLSL } from '../lite.js';
import { shared } from '../material.js';
import { allRound } from '../round.js';
import { MOST } from '../stuff.js';
import { cut } from '../parts.js';
import { DOORS, HIGH, PARLOUR, WINDOWS } from '../plan.js';
import { Bells } from './bells.js';
import { Flora, skins } from './flora.js';
import { Land } from './land.js';
import { Meadow } from './meadow.js';
import { Outlook } from './outlook.js';
import { brushes, drawLeaves, readyPaint, skinsOf, strokes } from './paint.js';
import { BRIDGE, LAWN, OAK, SPRINKLER, WATER, landAt } from './plan.js';
import { Rays } from './rays.js';
import { Shade, lit, yard } from './shade.js';
import { THINGS } from './things.js';
import { Wings } from './wings.js';

// The garden as you see it. It owns the order in which things are drawn once: the pictures, then the shadows, then what
// the pond mirrors.

// ---- the house from outside ----

function outside(k) {
  const z = PARLOUR.min[2] - 16, y0 = 560, x0 = -1540, x1 = -260, SLATE = [0.20, 0.23, 0.27], r = rng(19);
  // A long roof of slates over the brick, with two chimneys and a row of windows under it.
  k.use(M.BRICK, { tint: [0.46, 0.22, 0.14], density: 8 }); k.face([x0, y0 - 2, z], [x1, y0 - 2, z], [x1, y0 - 2, z + 700], [x0, y0 - 2, z + 700]);
  for (let j = 0; j < 9; j++) for (let i = 0; i < 32; i++) { const grey = r.range(0.84, 1.16); k.use(M.STONE, { tint: SLATE.map((c) => c * grey), gloss: 0.55, seed: r(), density: 6 }); const w = (x1 - x0 + 60) / 32, a = j / 9, b = (j + 1.15) / 9, x = x0 - 30 + (i + (j % 2) * 0.5) * w; k.face([x + w - 1.5, y0 - 26 + 330 * a, z - 34 + 330 * a], [x, y0 - 26 + 330 * a, z - 34 + 330 * a], [x, y0 - 20 + 330 * b, z - 34 + 330 * b], [x + w - 1.5, y0 - 20 + 330 * b, z - 34 + 330 * b]); }
  k.use(M.PAINT, { tint: [0.80, 0.78, 0.72], gloss: 0.4 }); k.box((x0 + x1) / 2, y0 - 34, z - 30, x1 - x0 + 64, 12, 8, { bevel: 1.5 });
  for (const x of [-1320, -520]) { k.use(M.BRICK, { tint: [0.44, 0.21, 0.14] }); k.box(x, y0 + 60, z + 210, 120, 330, 70); k.use(M.STONE, { tint: [0.5, 0.46, 0.4] }); k.box(x, y0 + 390, z + 210, 136, 14, 86, { bevel: 2 }); for (const s of [-28, 28]) k.at(x + s, y0 + 404, z + 210, 0, () => { k.use(M.PAPER, { tint: [0.56, 0.27, 0.16] }); k.turned([[17, 0], [15, 40], [18, 44], [18, 50], [12, 50]], 16); }); }
  for (const x of [-1370, -1130, -890, -650, -410]) { k.use(M.GLOSS, { tint: [0.10, 0.13, 0.17], gloss: 1 }); k.face([x + 40, HIGH + 60, z - 1], [x - 40, HIGH + 60, z - 1], [x - 40, HIGH + 200, z - 1], [x + 40, HIGH + 200, z - 1]); k.use(M.PAINT, { tint: [0.82, 0.80, 0.74], gloss: 0.5 }); for (const s of [-40, 0, 40]) k.box(x + s, HIGH + 58, z - 4, 5, 146, 5); for (const h of [58, 130, 200]) k.box(x, HIGH + h, z - 4, 86, 5, 5); k.use(M.STONE, { tint: [0.6, 0.56, 0.49] }); k.box(x, HIGH + 48, z - 6, 104, 9, 14, { bevel: 1 }); }
  // Ivy climbs the corner that gets no sun.
  k.use(M.LEAF, { tint: [0.055, 0.13, 0.030] }); for (let i = 0; i < 900; i++) { const u = r(), h = r() ** 1.5 * 480, wide = 260 * (1 - h / 620), x = -1540 + u * wide + 20 * Math.sin(h * 0.03), s = r.range(8, 15), a = r() * TAU; k.within(pose(x, LAWN + h, z - 2 - r() * 5, Math.PI + r.range(-0.5, 0.5), r.range(-0.5, 0.2), a), () => k.face([-s / 2, -s / 2, 0], [s / 2, -s / 2, 0], [s * 0.35, s / 2, 0], [-s * 0.35, s / 2, 0], { twoSided: true })); }
}

// What hangs in the openings of the ground floor when the parlour behind them is not drawn: glass in the windows, and a dim
// room with sun on its floor in the door.
export const front = () => made('garden front', () => {
  const k = new Joiner(true), z = PARLOUR.min[2] - 6, sheet = (x, y, w, h, tint, gloss, d = 0) => { k.use(gloss ? M.GLOSS : M.PAINT, { tint, gloss }); k.face([x + w / 2, y, z - d], [x - w / 2, y, z - d], [x - w / 2, y + h, z - d], [x + w / 2, y + h, z - d]); };
  for (const { at: [x, y], w, h, x: across, y: up } of WINDOWS.filter((q) => q.room === 'parlour')) {
    sheet(x, y - h / 2, w, h, [0.10, 0.13, 0.17], 1); k.use(M.PAINT, { tint: [0.82, 0.80, 0.74], gloss: 0.5 });
    for (let i = 0; i <= across; i++) k.box(x - w / 2 + (w * i) / across, y - h / 2, z - 3, i % across ? 2.4 : 6, h, 4); for (let i = 0; i <= up; i++) k.box(x, y - h / 2 + (h * i) / up - 1.2, z - 3, w, i % up ? 2.4 : 6, 4);
  }
  const { x, w, h } = DOORS.garden; sheet(x, 0, w, h, [0.11, 0.08, 0.06], 0); sheet(x + 14, 0, w * 0.7, h * 0.13, [0.62, 0.42, 0.25], 0, 1);
  k.use(M.PAINT, { tint: [0.82, 0.80, 0.74], gloss: 0.5 }); for (const s of [-1, 1]) k.box(x + s * (w / 2 + 3), 0, z - 3, 7, h, 5); k.box(x, h, z - 3, w + 13, 7, 5);
  const g = k.geometry(k.charts.map(() => [0, 0]), 64, 64); g.deleteAttribute('aLight'); return g;
});

// Everything built with the kit, in pieces that lie together. Their corners say what each face is made of.
const props = () => made('garden props', () => {
  const k = new Joiner(true); for (const draw of Object.values(THINGS)) draw(k); outside(k); k.use(M.PAINT);
  const g = k.geometry(k.charts.map(() => [0, 0]), 64, 64); g.deleteAttribute('aLight'); return cut(g, 32000);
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
        float broad = texture2D(tDetail, vP.xz * 0.013 + vP.y * 0.011).r; if (kind == ${M.WOOD} || kind == ${M.STONE} || kind == ${M.BRICK}) { col *= 0.72 + 0.56 * broad; float moss = smoothstep(0.58, 0.80, broad + n.y * 0.16 - gloss * 0.6 + 0.12 * smoothstep(${(LAWN + 40).toFixed(1)}, ${LAWN.toFixed(1)}, vP.y)); col = mix(col, vec3(0.085, 0.135, 0.028), moss * 0.7 * smoothstep(1100.0, 500.0, distance(vP, cameraPosition))); }
      #endif
      float sun = yardSunWide(vP + n * 1.2), open = 0.30 + 0.55 * smoothstep(-0.2, 0.9, n.y) ; vec3 c;
      vec3 h = normalize(SUN_DIR - v), r = reflect(v, n); float facing = max(-dot(v, n), 0.0), shine = pow(max(dot(n, h), 0.0), mix(12.0, 260.0, gloss * gloss)) * mix(0.02, 1.6, gloss * gloss), rim = 0.04 + 0.96 * pow(1.0 - facing, 5.0); vec3 round_ = skyLight(r, open) / PI;
      if (kind == ${M.METAL}) c = col * (round_ * 1.5 + SUN_E * sun * (shine * 1.4 + 0.10 * max(dot(n, SUN_DIR), 0.0))); else { c = col * (SUN_E * max(dot(n, SUN_DIR), 0.0) * sun + skyLight(n, open)) / PI + SUN_E * sun * shine * rim * 1.2 + round_ * rim * gloss; if (kind == ${M.LEAF} || kind == ${M.CLOTH} || kind == ${M.PAPER}) c += col * vec3(1.25, 1.15, 0.8) * through(v, n, sun) * (kind == ${M.LEAF} ? 0.8 : 0.42) / PI; }
      #ifndef LIGHT
        // The water throws light up at the bridge that stands over it.
        float under = smoothstep(0.35, -0.4, n.y) * smoothstep(${(WATER + 100).toFixed(1)}, ${WATER.toFixed(1)}, vP.y) * smoothstep(170.0, 90.0, distance(vP.xz, vec2(${BRIDGE.x.toFixed(1)}, ${BRIDGE.z.toFixed(1)})));
        if (under > 0.01) { vec2 q = vP.xz * 0.018 + vP.y * 0.006; float a = texture2D(tDetail, q + uTime * vec2(0.012, 0.008)).r, b = texture2D(tDetail, q * 1.35 - uTime * vec2(0.009, 0.013)).r; c += col * SUN_E * under * pow(max(0.0, 1.0 - abs(a - b) * 4.0), 6.0) * 0.16; }
      #endif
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

// Four jets that turn while the sprinkler is on, each a string of drops on the way they would fall. One in nine is a puff
// of mist instead.
const JETS = 1900;
function jets() {
  const n = JETS, g = new THREE.InstancedBufferGeometry(), own = new Float32Array(n * 4), r = rng(15); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < n; i++) own.set([(i % 4) / 4, r(), r.range(-1, 1) * r(), i % 9 ? r() * 0.98 : 1.2 + r()], i * 4);
  g.setAttribute('iOwn', new THREE.InstancedBufferAttribute(own, 4)); g.instanceCount = n; const y = landAt(SPRINKLER.x, SPRINKLER.z) + 19;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime: yard.uTime, uOn: { value: 0 }, uEye: yard.uEye }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 iOwn; uniform float uTime, uOn; varying vec2 vQ; varying float vA;
      vec3 drop(float t, float a) { float up = 74.0 + iOwn.z * 7.0, out_ = 34.0 + fract(iOwn.w * 3.0) * 12.0; return vec3(${SPRINKLER.x.toFixed(1)} + cos(a) * out_ * t, ${y.toFixed(1)} + up * t - 34.0 * t * t, ${SPRINKLER.z.toFixed(1)} + sin(a) * out_ * t) + vec3(iOwn.z, fract(iOwn.w * 7.0) - 0.5, -iOwn.z) * t * (3.0 + 2.0 * t); }
      void main() { float life = 2.3, t = fract(uTime / life + iOwn.y) * life, a = iOwn.x * 6.2831853 + (uTime - t) * 1.7; float mist = step(1.1, iOwn.w); vec3 p = drop(t, a), q = drop(t + 0.017, a), d = q - p, see = p - cameraPosition, side = normalize(cross(d, see)); vQ = position.xy; float far = length(see); vA = uOn * smoothstep(0.0, 0.1, t) * smoothstep(life, life * 0.7, t) * smoothstep(4.0, 16.0, far) * mix(1.0, 0.030, mist); float wide = mix(0.045 + 0.075 * iOwn.w, 2.2 + 3.4 * t, mist); wide = max(wide, far * 0.0011 * (1.0 - mist)); vec3 w = mix(mix(p, q, position.y * 0.5 + 0.5), p + normalize(cross(side, see)) * position.y * wide, mist) + side * position.x * wide; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: 'varying vec2 vQ; varying float vA; uniform float uEye; void main() { float k = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y); gl_FragColor = vec4(vec3(3.6, 3.2, 2.7) * k * vA * uEye, 1.0); }' }));
  mesh.frustumCulled = false; return mesh;
}

// ---- all of it ----

const _p = new THREE.Vector3(), MIRROR = new THREE.Vector3(-1290, WATER + 26, -4600);
export const readyYard = (renderer) => readyPaint(renderer);

export class Yard {
  // A `slow` one is only there once somebody has gone through `raising`. For `scenery` see wings.js.
  constructor(level, { slow = false, scenery = false } = {}) {
    this.level = level; this.root = new THREE.Group(); this.fx = new THREE.Group(); this.raising = this.#raise(level, scenery); if (!slow) for (const step of this.raising) void step;
  }

  *#raise(level, scenery) {
    this.land = new Land(); yield; this.flora = new Flora(); yield; this.meadow = new Meadow(); yield; const built = lit({ ...PROP, uniforms: { tStuff: shared.tStuff }, side: THREE.DoubleSide }); this.props = props().map((g) => { const mesh = new THREE.Mesh(g, built); mesh.matrixAutoUpdate = false; return mesh; });
    this.flies = fireflies(level); this.jets = jets(); yield; this.front = new THREE.Mesh(front(), built); this.front.matrixAutoUpdate = this.front.visible = false; this.root.add(this.land.root, this.flora.root, this.meadow.root, this.front, ...this.props); yield; this.wings = new Wings(level, { scenery, slow: true }); yield* this.wings.raising; yield; this.bells = new Bells(level); this.rays = new Rays(); this.root.add(this.wings.root, this.bells.mesh); this.fx.add(this.land.fx, this.rays.mesh, this.flies, this.jets, this.wings.fx); this.parts = [this.land, this.flora, this.meadow, this.wings, this.bells, this.rays];
    // What stands still, and may be hidden by the walls of the house.
    const { land, flora } = this; this.outlook = new Outlook(); this.still = [...land.tiles, land.water, ...flora.wood, ...flora.farWood, ...flora.crowns, flora.curtain, ...flora.far, ...this.props, this.bells.mesh]; for (const m of this.still) m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere();
  }

  setQuality(q) { this.quality = q; yard.uGold.value = q.light ? 1 : 0.5; for (const p of this.parts) p.setQuality(q); const [{ material: m }] = this.props; for (const { geometry: g } of this.props) g.setDrawRange(g.userData.start, q.light ? g.userData.main : g.userData.all); if (Boolean(m.defines.LIGHT) !== Boolean(q.light)) { if (q.light) m.defines.LIGHT = 1; else delete m.defines.LIGHT; m.needsUpdate = true; } this.jets.geometry.instanceCount = Math.round(JETS * Math.max(0.2, Math.min(1, q.particles * 1.4))); this.drawn = false; }

  // Shows what can be seen from a place, or everything when there is none.
  #reveal(eye) {
    const { outlook } = this; if (eye) outlook.from(eye); else outlook.open = true;
    for (const m of this.still) { const { center: c, radius } = m.geometry.boundingSphere; m.visible = outlook.sees(c.x, c.y, c.z, radius); }
  }
  whole(eye = null) { this.#reveal(eye); }
  // Draws what stands still, for a picture that is taken once: no grass, no flowers and nobody who flies.
  calmly(draw, eye = null) { const { meadow, wings, root } = this, was = root.visible; this.whole(eye); root.visible = true; meadow.root.visible = wings.root.visible = false; draw(); meadow.root.visible = wings.root.visible = true; root.visible = was; }

  // Pictures and shadows, once for each quality.
  draw(renderer) { for (const step of this.drawing(renderer)) void step; this.drawn = true; this.seen = false; }
  // The same for whoever cannot wait. Before new materials are used a step hands them out, so that their shaders can be built.
  *drawing(renderer, slim = false) {
    const { quality: q, flora } = this; this.dropped(); const side = q.light ? 512 : 1024;
    yield brushes(); this.skin = skinsOf(renderer, side); yield* strokes(renderer, this.skin); skins.tSkin.value = this.skin.texture; yield;
    this.sheet = drawLeaves(renderer, side); skins.tLeaves.value = this.sheet.texture; yield;
    const scene = new THREE.Scene(), plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), made = this.casters = [plain], add = (mesh, material) => { const m = new THREE.Mesh(mesh.geometry, material); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); };
    flora.update(null, _p.set(0, -999, 0), true); for (const m of [...flora.wood, ...flora.farWood, ...this.props]) add(m, plain);
    for (const m of [...flora.crowns, flora.curtain, ...flora.far]) { const { uniforms, vertexShader } = m.material, cut = new THREE.ShaderMaterial({ uniforms, vertexShader, side: THREE.DoubleSide }); cut.fragmentShader = `uniform sampler2D tLeaves; ${m === flora.curtain ? 'varying vec4 vU; void main() { if (texture2D(tLeaves, vec2(mix(0.75, 0.875, vU.x), fract(1.0 - vU.y))).a < 0.4) discard; gl_FragColor = vec4(1.0); }' : 'varying vec2 vU; void main() { if (texture2D(tLeaves, vU).a < 0.45) discard; gl_FragColor = vec4(1.0); }'}`; made.push(cut); add(m, cut); }
    const shade = this.shade = new Shade(q.light ? 2048 : 4096, slim); yield [...made, shade.light.material];
    yield* shade.cast(renderer, scene); shade.wear(); for (const m of made) m.dispose(); yield* this.rays.soften(renderer, shade);
  }

  // What the pond mirrors: one picture all round from its middle.
  mirror(renderer, scene) { for (const step of this.mirroring(renderer, scene)) void step; }
  *mirroring(renderer, scene, within = (draw) => draw()) {
    this.seen = true; if (this.quality.light) return void this.land.mirror(null);
    const cube = this.round = new THREE.WebGLCubeRenderTarget(384, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    yield* allRound(renderer, scene, cube, MIRROR, 2, 6000, (draw) => within(() => this.calmly(draw))); this.land.mirror(cube.texture);
  }

  update(dt, time, run, camera, pipeline) {
    const now = run.time ?? time, you = run.flight.position; yard.uTime.value = time;
    // Those who fly near cast a shadow and part the grass. You come first.
    yard.uFly.value.forEach((v, i) => { const who = i ? run.rivals?.[i - 1] : run.flight; if (who && !who.out) v.set(who.position.x, who.position.y, who.position.z, 1); else v.w = 0; });
    this.#reveal(camera.position); this.flora.update(camera, you); this.meadow.update(camera, you, this.outlook); this.land.update(now, time, yard.uFly.value); this.wings.update(now, dt, run, camera); this.bells.update(now, run); this.rays.update(pipeline, true);
    const on = onBeat(SPRINKLER.beat, now) ? 1 : 0; const u = this.jets.material.uniforms.uOn; u.value += (on - u.value) * Math.min(1, (dt || 0.02) * 7); this.jets.visible = u.value > 0.02 && camera.position.distanceTo(_p.set(SPRINKLER.x, 0, SPRINKLER.z)) < 900;
    this.flies.visible = camera.position.distanceTo(_p.set(OAK.x, 100, OAK.z)) < 1100;
  }

  dropped() { for (const picture of [this.skin, this.sheet, this.shade, this.round, ...(this.casters ?? [])]) picture?.dispose(); this.round = null; }
  dispose() { this.dropped(); for (const p of this.parts) p.dispose(); for (const m of [...this.props, this.front, this.flies, this.jets]) { m.geometry.dispose(); m.material.dispose(); } }
}
