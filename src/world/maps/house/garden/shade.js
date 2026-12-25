import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { detailTexture } from '../../../../render/textures.js';
import { Pass, target } from '../../../../render/pass.js';
import { SUN_GLSL } from '../daylight.js';
import { SUN } from '../plan.js';
import { LAWN, LOG, OAK, WATER, YARD, depthAt, landAt, rugFar } from './plan.js';
import { clearance } from './trees.js';

// The light of the garden. The sun stands still, so its shadows are drawn once for the whole garden when the map opens,
// and everything out here reads them. `yard` goes into the uniforms of whatever wants that light.
const blank = (v) => { const t = new THREE.DataTexture(new Uint8Array(v), 1, 1); t.needsUpdate = true; return t; };
const [x0, z0] = YARD.min, [x1, z1] = YARD.max, SPAN = { x: x1 - x0, z: z1 - z0 };
export const FLYERS = 4;
export const yard = {
  tSun: { value: blank([255, 255, 255, 255]) }, uSunMat: { value: new THREE.Matrix4() }, uSoft: { value: 1 / 4096 }, tLand: { value: blank([255, 255, 0, 0]) }, tLie: { value: null },
  uYard: { value: new THREE.Vector4(x0, z0, 1 / SPAN.x, 1 / SPAN.z) }, tDetail: { value: null }, uTime: { value: 0 }, uEye: { value: 1 }, uGold: { value: 1 },
  uFly: { value: Array.from({ length: FLYERS }, () => new THREE.Vector4(0, 0, 0, 0)) },
};

// tLie is how the ground lies: height, metres into the pond, metres from the way through, and how close the wild grass stands.
// tLand is the light on it: how much sun and how much sky gets there.
// `yardLight(p, n, open)` is all the light on a face, to be multiplied with its colour. `yardSun` is the share of the sun
// that gets to a place. `through` is for leaves and petals: the sun behind them shines through. `air` comes last.
// The air between the trees. Where rays.js draws the light in it, `uGold` leaves that part out here.
export const GLOW_GLSL = 'uniform float uGold; vec3 glowOf(vec3 d) { float mu = max(dot(d, SUN_DIR), 0.0); return vec3(0.52, 0.72, 0.92) + (vec3(1.25, 0.74, 0.30) * mu * mu + vec3(1.9, 1.1, 0.42) * pow(mu, 14.0)) * uGold; }';
export const YARD_GLSL = /* glsl */ `
uniform sampler2D tSun, tLand, tLie, tDetail; uniform mat4 uSunMat; uniform vec4 uYard; uniform float uSoft, uTime, uEye; uniform vec4 uFly[${FLYERS}];
${SUN_GLSL}
const float PI = 3.14159265;
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 yardAt(vec2 xz) { return (xz - uYard.xy) * uYard.zw; }
float sunTap(vec2 uv, float z) { return step(z, texture2D(tSun, uv).r); }
float yardSun(vec3 p) {
  vec3 q = (uSunMat * vec4(p, 1.0)).xyz; if (min(q.x, q.y) < 0.002 || max(q.x, q.y) > 0.998) return 1.0;
  #ifdef LIGHT
    return sunTap(q.xy, q.z);
  #else
    // Four looks round the place, turned by where the pixel lies on the screen, blend into a soft edge.
    float a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec2 d = vec2(cos(a), sin(a)) * uSoft * 1.9, e = vec2(-d.y, d.x) * 0.55;
    return 0.25 * (sunTap(q.xy + d, q.z) + sunTap(q.xy - d, q.z) + sunTap(q.xy + e, q.z) + sunTap(q.xy - e, q.z));
  #endif
}
// The same for wide faces that you fly right past. Low blends the four nearest texels there, or you would see each of them.
float yardSunWide(vec3 p) {
  #ifdef LIGHT
    vec3 q = (uSunMat * vec4(p, 1.0)).xyz; if (min(q.x, q.y) < 0.002 || max(q.x, q.y) > 0.998) return 1.0;
    vec2 t = q.xy / uSoft - 0.5, f = fract(t), a = (t - f + 0.5) * uSoft, b = a + uSoft;
    return mix(mix(sunTap(a, q.z), sunTap(vec2(b.x, a.y), q.z), f.x), mix(sunTap(vec2(a.x, b.y), q.z), sunTap(b, q.z), f.x), f.y);
  #else
    return yardSun(p);
  #endif
}
// The shadows of those who fly past. They are as small as beans, so each is a dot that softens the higher they are.
float flyShade(vec3 p) { float s = 1.0; for (int i = 0; i < ${FLYERS}; i++) { vec3 o = uFly[i].xyz - p; float far = dot(o, SUN_DIR); if (uFly[i].w > 0.0 && far > 0.0) { float r = 0.85 + far * 0.010; s *= 1.0 - (0.85 / (1.0 + far * 0.012)) * smoothstep(r, r * 0.35, length(o - SUN_DIR * far)); } } return s; }
vec3 skyLight(vec3 n, float open) { float up = n.y * 0.5 + 0.5, to = max(dot(normalize(SUN_DIR.xz), n.xz), 0.0); return mix(vec3(0.86, 0.92, 0.40), vec3(2.55, 3.05, 3.75), up) * (0.16 + 0.84 * open) + vec3(1.5, 0.95, 0.52) * to * open; }
vec3 yardLight(vec3 p, vec3 n, float open) { return SUN_E * max(dot(n, SUN_DIR), 0.0) * yardSunWide(p) + skyLight(n, open); }
vec3 through(vec3 v, vec3 n, float sun) { float mu = max(dot(v, SUN_DIR), 0.0); return SUN_E * sun * (0.16 + 0.34 * mu * mu + 0.55 * pow(mu, 8.0)) * (0.45 + 0.55 * abs(dot(n, SUN_DIR))); }
// Late light hangs in the air: gold towards the sun and blue away from it. It makes the trees as far away as they look.
${GLOW_GLSL}
vec3 air(vec3 c, vec3 p) {
  vec3 ray = p - cameraPosition; float d = length(ray), low = exp(-max(0.0, 0.5 * (p.y + cameraPosition.y) - ${LAWN.toFixed(1)}) * 0.0022), k = 1.0 - exp(-max(0.0, d - 160.0) * 0.00023 * (0.30 + 0.70 * low));
  return mix(c, glowOf(ray / d), k) * uEye;
}`;

// ---- how the ground lies ----

const LIE = 384;
export const logFar = (x, z) => { const [ax, az] = LOG.from, dx = LOG.to[0] - ax, dz = LOG.to[1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - t * dx, z - az - t * dz); };
const lie = () => made('garden lie', () => {
  const data = new Float32Array(LIE * LIE * 4), p = { x: 0, y: 0, z: 0 };
  for (let j = 0; j < LIE; j++) for (let i = 0; i < LIE; i++) {
    const x = x0 + ((i + 0.5) / LIE) * SPAN.x, z = z0 + ((j + 0.5) / LIE) * SPAN.z, k = (j * LIE + i) * 4, y = landAt(x, z), deep = depthAt(x, z);
    p.x = x; p.y = y + 34; p.z = z;
    const log = logFar(x, z), rug = rugFar(x, z), off = Math.min(clearance(p, 190), Math.max(0, rug * 1.4 + 3));
    // Wild grass stands away from the trail, the trunks, the log, the water, the terrace and the blanket.
    const s = (a, b, v) => { const q = Math.min(1, Math.max(0, (v - a) / (b - a))); return q * q * (3 - 2 * q); };
    data[k] = y; data[k + 1] = Math.max(-500, deep); data[k + 2] = off;
    data[k + 3] = s(30, 64, off) * s(LOG.r + 4, LOG.r + 26, log) * s(OAK.girth * 1.4, 280, Math.hypot(x - OAK.x, z - OAK.z)) * s(-4, -30, deep) * s(z1 - 16, z1 - 110, z);
  }
  const t = new THREE.DataTexture(Uint16Array.from(data, THREE.DataUtils.toHalfFloat), LIE, LIE, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
});

// ---- the sun's own picture of the garden ----

const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1), LIGHT_PASS = /* glsl */ `
varying vec2 vUv; uniform sampler2D tSun, tLie, tOver; uniform mat4 uSunMat, uOverMat; uniform vec4 uYard; uniform float uSoft;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 xz = uYard.xy + vUv / uYard.zw; float y = max(texture2D(tLie, vUv).r, ${WATER.toFixed(1)}) + 1.2; vec3 q = (uSunMat * vec4(xz.x, y, xz.y, 1.0)).xyz; float turn = h(gl_FragCoord.xy) * 6.2831853;
  // The higher up what stands in the way, the softer the edge of its shadow: the sun is no point.
  float far = 0.0, hits = 0.0; for (int i = 0; i < 24; i++) { float r = sqrt((float(i) + 0.5) / 24.0) * 7.0 * uSoft * 4096.0 / 4096.0, a = turn + float(i) * 2.3999632, d = texture2D(tSun, q.xy + vec2(cos(a), sin(a)) * r * 1.6).r; if (d < q.z) { far += q.z - d; hits += 1.0; } }
  float sun = 1.0; if (hits > 0.0) { float r = clamp(far / hits * 9.0, 1.0, 11.0) * uSoft, s = 0.0; for (int i = 0; i < 48; i++) { float k = sqrt((float(i) + 0.5) / 48.0) * r, a = turn + float(i) * 2.3999632; s += step(q.z, texture2D(tSun, q.xy + vec2(cos(a), sin(a)) * k).r); } sun = s / 48.0; }
  // How much sky there is: looks straight up in a wide round, less for what hangs low.
  vec3 o = (uOverMat * vec4(xz.x, y, xz.y, 1.0)).xyz; float shut = 0.0; for (int i = 0; i < 64; i++) { float t = (float(i) + 0.5) / 64.0, a = turn * 0.4 + float(i) * 2.3999632, d = o.z - texture2D(tOver, o.xy + vec2(cos(a), sin(a)) * sqrt(t) * 0.075).r; if (d > 0.004) shut += 1.0 - 0.45 * smoothstep(0.05, 0.6, d); }
  gl_FragColor = vec4(sun, 1.0 - shut / 64.0 * 0.92, 0.0, 1.0);
}`;
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

// Everything in the garden that casts a shadow, as the sun sees it, and the light on the ground worked out from that. `side`
// is how many texels the picture has along each side. What casts here has to be something that never moves.
const GROUND_LIGHT = 1536, ROWS = 12;
export class Shade {
  // A `slim` one takes a third of the memory, for whoever has to share it.
  constructor(side, slim = false) {
    const shot = (size, type) => { const depthTexture = new THREE.DepthTexture(size, size, type); Object.assign(depthTexture, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); return new THREE.WebGLRenderTarget(size, size, { depthTexture, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, format: THREE.RedFormat }); };
    this.side = side; this.top = shot(1024, THREE.UnsignedIntType); this.sun = shot(side, slim ? THREE.UnsignedShortType : THREE.UnsignedIntType);
    this.land = target(GROUND_LIGHT, GROUND_LIGHT, { type: THREE.UnsignedByteType, format: THREE.RGFormat }); this.sunMat = new THREE.Matrix4(); yard.tLie.value ??= lie();
    this.light = new Pass(LIGHT_PASS, { tSun: this.sun.depthTexture, tLie: yard.tLie, tOver: this.top.depthTexture, uSunMat: { value: this.sunMat }, uOverMat: { value: new THREE.Matrix4() }, uYard: yard.uYard, uSoft: 1 / side });
  }

  // In small steps: `most` triangles each, and the light on the ground a few rows at a time.
  *cast(renderer, scene, most = 260000) {
    const look = (from, up) => {
      eye.up.copy(up); eye.position.copy(from); eye.lookAt(new THREE.Vector3((x0 + x1) / 2, 200, (z0 + z1) / 2)); eye.updateMatrixWorld();
      const box = new THREE.Box3(), p = new THREE.Vector3(); for (const x of [x0, x1]) for (const y of [-90, 1080]) for (const z of [z0, z1 + 60]) box.expandByPoint(p.set(x, y, z).applyMatrix4(eye.matrixWorldInverse));
      Object.assign(eye, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: -box.max.z - 10, far: -box.min.z + 10 }); eye.updateProjectionMatrix();
      return new THREE.Matrix4().multiplyMatrices(BIAS, eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    };
    const into = (t, work) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(t); work(); renderer.setRenderTarget(was); }, heft = ({ geometry: g }) => (Math.min(g.index.count, g.drawRange.count) / 3) * (g.isInstancedBufferGeometry ? g.instanceCount : 1);
    const loads = []; let load = null, sum = Infinity; for (const m of scene.children) { if (sum + heft(m) > most) { loads.push(load = []); sum = 0; } load.push(m); sum += heft(m); }
    const shot = function* (t) { into(t, () => renderer.clear()); yield; for (const some of loads) { for (const m of scene.children) m.visible = some.includes(m); into(t, () => renderer.render(scene, eye)); yield; } };
    const mid = new THREE.Vector3((x0 + x1) / 2, 200, (z0 + z1) / 2); this.light.uniforms.uOverMat.value.copy(look(mid.clone().add(new THREE.Vector3(0, 3000, 0)), new THREE.Vector3(0, 0, -1))); yield* shot(this.top);
    const sunMat = look(mid.clone().addScaledVector(new THREE.Vector3(...SUN), 4000), new THREE.Vector3(0, 1, 0));
    // A hair of slack, so that nothing stands in its own light. It grows with the size of a texel.
    const wide = Math.max(eye.right - eye.left, eye.top - eye.bottom), slack = new THREE.Matrix4().makeTranslation(0, 0, (-2.2 * (wide / this.side) - 0.6) / (eye.far - eye.near)); this.sunMat.copy(slack.multiply(sunMat)); yield* shot(this.sun);
    const { land } = this, rows = GROUND_LIGHT / ROWS; land.scissorTest = true; for (let i = 0; i < ROWS; i++) { land.scissor.set(0, i * rows, GROUND_LIGHT, rows); into(land, () => this.light.render(renderer, land)); yield; } land.scissorTest = false;
    this.top.dispose();
  }

  wear() { yard.uSunMat.value.copy(this.sunMat); yard.uSoft.value = 1 / this.side; yard.tSun.value = this.sun.depthTexture; yard.tLand.value = this.land.texture; }
  dispose() { this.light.material.dispose(); for (const t of [this.top, this.sun, this.land]) t.dispose(); }
}

// A material that stands in this light. `cast` is what of it the sun sees: nothing, or the lines that cut holes into it.
export function lit({ uniforms = {}, vertex, fragment, ...rest }) {
  yard.tDetail.value ??= detailTexture(); yard.tLie.value ??= lie();
  return new THREE.ShaderMaterial({ uniforms: { ...yard, ...uniforms }, vertexShader: vertex, fragmentShader: YARD_GLSL + fragment, ...rest });
}
