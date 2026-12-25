import * as THREE from 'three';
import { made } from '../../../core/made.js';
import { ATMOS } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../../core/noise.js';

// Azimuth 0 is straight ahead (-z), positive is to the right. Degrees.
export const toward = (azimuth, elevation) => { const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
export const SUN = toward(84, 30);
// The giant stands ahead and to the left the whole way, off the line: over the belt, in the great window, over the fleet.
const GIANT = { at: toward(-37, 15), size: 0.285, axis: unit([0.42, 0.86, 0.30]), ring: [1.30, 2.36] };
const MOONS = [{ at: toward(-9, 27), size: 0.034, tint: [0.62, 0.58, 0.55] }, { at: toward(-66, 33), size: 0.020, tint: [0.34, 0.60, 0.62] }, { at: toward(38, 13), size: 0.013, tint: [0.80, 0.56, 0.44] }];
// The brightest a phone's sky can get. Its cube holds eight bits.
const LIMIT = 1.4;
const vec = (v) => `vec3(${v.map((x) => x.toFixed(5)).join(', ')})`;

// ---- what hangs in front of it: the giant with its rings, moons and the sun ----

const BODIES = /* glsl */ `
uniform sampler2D tDetail; uniform vec3 uClock, uSunCol;
const vec3 S = ${vec(SUN)}, P = ${vec(GIANT.at)}, A = ${vec(GIANT.axis)}; const float R = ${Math.sin(GIANT.size).toFixed(5)}, IN = ${GIANT.ring[0].toFixed(3)}, OUT = ${GIANT.ring[1].toFixed(3)};
// How much of the ring there is at a distance from the middle of the giant, in its radii.
float ringAt(float r) {
  float k = smoothstep(IN, IN + 0.05, r) * smoothstep(OUT, OUT - 0.06, r);
  if (k <= 0.0) return 0.0;
  float a = texture2D(tDetail, vec2(r * 0.62, 0.31)).r, b = texture2D(tDetail, vec2(r * 2.9, 0.73)).r;
  k *= 0.30 + 0.95 * smoothstep(0.30, 0.68, a * 0.62 + b * 0.38);
  return k * (1.0 - 0.88 * smoothstep(0.050, 0.022, abs(r - 1.93))) * (1.0 - 0.6 * smoothstep(0.026, 0.010, abs(r - 1.56))) * mix(0.55, 1.0, smoothstep(IN, 1.6, r));
}
vec3 moon(vec3 c, vec3 d, vec3 at, float size, vec3 tint) {
  float b = dot(d, at), away = sqrt(max(0.0, 1.0 - b * b)); if (b < 0.0 || away > size * 1.04) return c;
  float w = fwidth(away), h = max(0.0, size * size - away * away); vec3 n = normalize(d * (b - sqrt(h)) - at), q = abs(n), t = texture2D(tDetail, (q.x > q.y && q.x > q.z ? n.yz : q.y > q.z ? n.xz : n.xy) * 0.42 + at.xy * 3.0).rgb;
  float day = max(0.0, dot(n, S)); vec3 m = tint * (0.35 + 0.9 * t.r) * mix(0.72, 1.0, smoothstep(0.0, 0.18, t.g)) * (day * 1.15 + 0.012);
  return mix(c, m, smoothstep(size + w, size - w, away));
}
vec3 giant(vec3 c, vec3 d) {
  float b = dot(d, P), away = sqrt(max(0.0, 1.0 - b * b));
  if (b < 0.2 || away > R * OUT * 1.05) return c;
  float w = max(fwidth(away), 1e-5), h = R * R - away * away, near = 9.0; vec4 ball = vec4(0.0);
  vec3 side = normalize(d - P * b); float sunward = dot(side, normalize(S - P * dot(S, P)));
  // Air round the lit edge.
  c += vec3(0.95, 0.62, 0.42) * exp(-max(0.0, away - R) / (R * 0.030)) * smoothstep(-0.35, 0.9, sunward) * 0.34 * step(R, away + w);
  if (h > -w * R * 2.0) {
    near = b - sqrt(max(h, 0.0)); vec3 n = normalize(d * near - P), e = normalize(cross(A, vec3(0.0, 0.0, 1.0))), f = cross(A, e);
    float up = dot(n, A), turn = atan(dot(n, e), dot(n, f)) * 0.15915 + uClock.x * 0.0006, flow = turn + 0.030 * sin(up * 21.0);
    vec4 big = texture2D(tDetail, vec2(flow * 2.0, up * 0.55)); float y = up + (big.r - 0.5) * 0.085; vec4 small = texture2D(tDetail, vec2(flow * 7.0 + big.r * 0.12, y * 2.6)); y += (small.r - 0.5) * 0.030;
    float belts = 0.5 + 0.5 * sin(y * 23.0 + 1.6 * sin(y * 9.0)), thin = 0.5 + 0.5 * sin(y * 71.0 + 3.0 * big.r);
    vec3 skin = mix(vec3(0.72, 0.52, 0.36), vec3(0.42, 0.20, 0.135), smoothstep(0.35, 0.85, belts)); skin = mix(skin, vec3(0.90, 0.76, 0.60), smoothstep(0.55, 0.95, thin) * 0.45);
    skin = mix(skin, vec3(0.30, 0.36, 0.42), smoothstep(0.55, 0.92, abs(up))); skin *= 0.80 + 0.42 * small.a;
    // A storm older than anybody.
    vec2 eye = vec2(fract(turn - 0.02 + 0.5) - 0.5, up + 0.36) * vec2(5.4, 6.6); float o = length(eye); skin = mix(skin, vec3(0.78, 0.33, 0.17) * (0.7 + 0.6 * small.r), smoothstep(1.0, 0.72, o)); skin *= 1.0 - 0.3 * smoothstep(0.2, 0.0, abs(o - 1.02));
    float l = dot(n, S), day = smoothstep(-0.10, 0.30, l) * (0.18 + 0.95 * max(l, 0.0)), look = clamp(-dot(n, d), 0.0, 1.0);
    // The rings throw their shadow on it.
    vec3 x = n * R; float t = -dot(x, A) / dot(S, A); if (t > 0.0) day *= 1.0 - 0.80 * ringAt(length(x + S * t) / R);
    vec3 m = skin * day * mix(0.55, 1.12, sqrt(look)) + vec3(0.95, 0.55, 0.34) * pow(1.0 - look, 3.5) * day * 0.85 + skin * vec3(0.020, 0.024, 0.050);
    ball = vec4(m, smoothstep(R + w, R - w, away));
  }
  float dip = dot(d, A), reach = dot(P, A) / (abs(dip) < 1e-5 ? 1e-5 : dip); vec4 ring = vec4(0.0);
  if (reach > 0.0) {
    vec3 x = d * reach - P; float r = length(x) / R, k = ringAt(r);
    if (k > 0.0) {
      float back = dot(x, S), off = length(x - S * back) / R, shade = back < 0.0 ? smoothstep(0.93, 1.05, off) : 1.0;
      vec3 ice = mix(vec3(0.62, 0.46, 0.34), vec3(0.86, 0.80, 0.74), smoothstep(IN, OUT, r)); ring = vec4(ice * (0.05 + 0.80 * shade), k * 0.92);
    }
  }
  if (reach < near) { c = mix(c, ball.rgb, ball.a); return mix(c, ring.rgb, ring.a); }
  c = mix(c, ring.rgb, ring.a); return mix(c, ball.rgb, ball.a);
}
vec3 bodies(vec3 c, vec3 d) {
  c = giant(c, d);
  ${MOONS.map(({ at, size, tint }) => `c = moon(c, d, ${vec(at)}, ${Math.sin(size).toFixed(5)}, ${vec(tint)});`).join('\n  ')}
  // The sun: small, white and too bright to look at.
  float mu = max(0.0, dot(d, S)); vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), S)), y = cross(S, x); vec2 q = vec2(dot(d, x), dot(d, y)); float r = length(q), a = atan(q.y, q.x);
  float rays = pow(abs(cos(a * 3.0 + 0.4)), 60.0) + 0.5 * pow(abs(cos(a * 3.0 - 0.9)), 90.0);
  if (mu > 0.5) c += uSunCol * (smoothstep(0.0125, 0.0100, r) * 7.0 + 0.55 * exp(-r * 42.0) + 0.050 * exp(-r * 7.0) + rays * exp(-r * 15.0) * 0.20);
  return c;
}`;

// ---- the nebula, painted once into a cube. Phones get everything else painted into it as well ----

const NEBULA = /* glsl */ `
varying vec3 vD;
#ifdef WHOLE
${BODIES}
#endif
float hash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float value(vec3 x) {
  vec3 i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
const mat3 TURN = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
float cloud(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < OCTAVES; i++) { s += a * value(p); p = TURN * p * 2.03; a *= 0.5; } return s; }
float threads(vec3 p) { float s = 0.0, a = 0.5, last = 1.0; for (int i = 0; i < 5; i++) { float r = 1.0 - abs(2.0 * value(p) - 1.0); r *= r; s += a * r * last; last = r; p = TURN * p * 2.1; a *= 0.55; } return s; }
void main() {
  vec3 d = normalize(vD);
  // One great band leans across the sky. Everything is bent by slow noise first, so nothing in it runs straight.
  vec3 bend = vec3(cloud(d * 1.7 + 3.1), cloud(d * 1.7 + 17.3), cloud(d * 1.7 + 41.9)) - 0.5, q = d + bend * 0.62;
  float across = dot(q, normalize(vec3(-0.34, 0.90, 0.10))) - 0.16, band = exp(-across * across * 7.5), wide = exp(-across * across * 2.0);
  float body = cloud(q * 2.6 + 9.0), fine = threads(q * 2.9 + 31.0), wisps = threads(q * 6.3 + bend * 2.0 + 5.0);
  float gas = smoothstep(0.34, 0.80, body + band * 0.22) * band, thin = smoothstep(0.30, 0.75, body) * wide;
  // Which colour burns where.
  float warm = smoothstep(0.40, 0.66, value(q * 1.35 + 2.0)), cool = smoothstep(0.38, 0.62, value(q * 1.6 + 23.0));
  vec3 teal = vec3(0.020, 0.260, 0.300), rose = vec3(0.330, 0.045, 0.235), amber = vec3(0.620, 0.255, 0.070), indigo = vec3(0.030, 0.036, 0.130);
  vec3 c = vec3(0.0042, 0.0056, 0.0165) + indigo * (0.10 + 0.55 * thin);
  c += mix(teal, rose, warm) * gas * (0.30 + 1.25 * fine);
  c += mix(rose, amber, cool) * pow(gas, 2.0) * (0.10 + 0.95 * wisps) * smoothstep(0.42, 0.80, body);
  // The heart of it, where new stars shine through, lies ahead of where the course ends.
  float heart = max(0.0, dot(d, ${vec(toward(13, 12))})); vec3 blaze = vec3(1.0, 0.62, 0.30) * pow(heart, 26.0) * 0.42 + vec3(0.70, 0.22, 0.42) * pow(heart, 7.0) * 0.16;
  c += blaze * (0.30 + 1.15 * body) * (0.6 + 0.8 * fine);
  // Lanes of dust in front of it all.
  float dust = smoothstep(0.50, 0.72, cloud(q * 3.7 + 57.0) + 0.10 * band) * smoothstep(0.05, 0.6, wide); c *= 1.0 - 0.80 * dust; c += vec3(0.012, 0.006, 0.010) * dust;
  // Edges of the dust catch the light.
  float rim = smoothstep(0.02, 0.0, abs(dust - 0.35) - 0.10) * gas; c += mix(teal, amber, warm) * rim * 0.20;
  // Star dust too fine to be drawn as points.
  vec3 g = d * 260.0, id = floor(g); float h = hash(id); vec3 o = g - id - 0.5; c += vec3(0.65, 0.75, 1.0) * step(0.985 - 0.02 * band, h) * smoothstep(0.42, 0.0, length(o)) * (0.06 + 0.16 * fract(h * 91.0)) * (1.0 - dust * 0.8);
  #ifdef WHOLE
    c = bodies(c, d);
  #endif
  gl_FragColor = vec4(ENCODE(c), 1.0);
}`;

// ---- what is drawn every frame ----

const DOME = /* glsl */ `
varying vec3 vRay; uniform samplerCube tNebula;
#ifdef LIGHT
  // All of it is in the cube. Phones draw into eight bits, and a grain too fine to see hides the steps between dark and
  // darker.
  void main() { vec3 c = textureCube(tNebula, vRay).rgb; gl_FragColor = vec4(c * c * ${LIMIT.toFixed(2)} + (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 1.0); }
#else
  ${BODIES}
  void main() { vec3 d = normalize(vRay); gl_FragColor = vec4(min(bodies(textureCube(tNebula, d).rgb, d), vec3(24.0)), 1.0); }
#endif`;
const FULL_SCREEN = /* glsl */ `uniform mat4 uUnproject; varying vec3 vRay;
void main() { vec4 p = uUnproject * vec4(position.xy, 1.0, 1.0); vRay = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 0.99999, 1.0); }`;

// Points thicker along the band, none in front of a planet.
function starField(count) {
  const r = rng(71), at = [], look = [], axis = unit([-0.34, 0.90, 0.10]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const hidden = (d) => {
    if ([GIANT, ...MOONS].some((m) => Math.acos(Math.min(1, dot(d, m.at))) < m.size * 1.03)) return true;
    const t = dot(GIANT.at, GIANT.axis) / dot(d, GIANT.axis), k = t > 0 ? Math.hypot(...d.map((v, i) => v * t - GIANT.at[i])) / Math.sin(GIANT.size) : 9;
    return k > GIANT.ring[0] && k < GIANT.ring[1];
  };
  while (at.length < count * 3) {
    const y = r.range(-1, 1), a = r() * Math.PI * 2, q = Math.sqrt(1 - y * y), d = [Math.cos(a) * q, y, Math.sin(a) * q], near = Math.exp(-((dot(d, axis) - 0.16) ** 2) * 9);
    if (r() > 0.42 + 0.58 * near || hidden(d)) continue;
    // Few are bright. Hot ones are blue, old ones amber.
    const bright = r() ** 16, heat = r();
    at.push(...d); look.push(bright, heat, r(), r());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aLook', new THREE.Float32BufferAttribute(look, 4));
  return g;
}

// How a preset paints the nebula: dots along each side, layers of noise, and whether it keeps the light itself.
const finesse = (q) => ({ wide: q.flat ? 512 : q.light ? 768 : q.lod < Infinity ? 768 : q.detail ? 1536 : 1024, octaves: q.light ? 5 : q.detail ? 8 : 7, half: !q.light });
const brush = ({ octaves, half }, uniforms) => new THREE.ShaderMaterial({
  uniforms, side: THREE.BackSide, depthTest: false, depthWrite: false,
  // Eight bits hold the square root. The bigger presets keep the light itself.
  defines: { OCTAVES: octaves, ...(half ? { 'ENCODE(c)': '(c)' } : { WHOLE: 1, 'ENCODE(c)': `sqrt(clamp((c) / ${LIMIT.toFixed(2)}, 0.0, 1.0))` }) },
  vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: NEBULA,
});

export class Heavens {
  // The shaders it paints with, for whoever wants those ready ahead.
  static brushes(q) { return [brush(finesse(q), { ...ATMOS, tNebula: { value: null }, tDetail: { value: null }, uUnproject: { value: new THREE.Matrix4() } })]; }

  constructor() {
    this.uniforms = { ...ATMOS, tNebula: { value: null }, tDetail: { value: detailTexture() }, uUnproject: { value: new THREE.Matrix4() } };
    this.dome = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: FULL_SCREEN, fragmentShader: DOME, defines: {}, depthTest: true, depthWrite: true, fog: false }));
    this.dome.frustumCulled = false;
    // Just in front of the plain sky, which is then never drawn.
    this.dome.renderOrder = 890;
    this.lines = { value: 720 };
    this.count = 5600;
    this.stars = new THREE.Points(made('cosmos stars', () => starField(this.count)), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, uLines: this.lines },
      vertexShader: /* glsl */ `attribute vec4 aLook; uniform vec3 uClock; uniform float uLines; varying vec3 vC; varying float vSharp;
        void main() {
          vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100.0, 1.0); gl_Position = vec4(p.xy, p.w * 0.99998, p.w);
          float beat = 0.82 + 0.18 * sin(uClock.x * (0.8 + aLook.z * 3.0) + aLook.w * 40.0), k = uLines / 720.0;
          vec3 tint = aLook.y < 0.30 ? vec3(1.0, 0.66, 0.42) : aLook.y < 0.62 ? vec3(1.0, 0.94, 0.86) : vec3(0.62, 0.78, 1.0);
          gl_PointSize = max(1.5, (1.55 + 7.0 * aLook.x) * k); vSharp = aLook.x; vC = tint * beat * (0.10 + 0.62 * aLook.z * aLook.z * aLook.z + 3.6 * aLook.x);
        }`,
      fragmentShader: 'varying vec3 vC; varying float vSharp; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float k = 1.0 - r, spikes = max(0.0, 1.0 - abs(q.x * q.y) * 30.0) * k * k * vSharp; gl_FragColor = vec4(vC * (k * k * k + spikes * 0.5), 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -30;
  }

  setQuality(q) {
    const { defines } = this.dome.material, light = Boolean(q.light);
    Object.assign(this, finesse(q));
    this.stars.geometry.setDrawRange(0, q.flat ? 900 : light ? 2200 : this.count);
    if (Boolean(defines.LIGHT) !== light) { if (light) defines.LIGHT = 1; else delete defines.LIGHT; this.dome.material.needsUpdate = true; }
  }

  // Paints the nebula when the size changes. It needs a renderer, so it waits for the first frame.
  bake(renderer) { for (const face of this.strokes(renderer)) void face; }

  // Paints it one face at a time, or in `fine` strips of a face for whoever plays on meanwhile. Like every painter it first
  // hands over the shaders it is about to use.
  *strokes(renderer, fine = 1) {
    const key = `${this.wide}/${this.half}`;
    if (this.baked === key) return;
    this.baked = key;
    this.target?.dispose();
    this.target = new THREE.WebGLCubeRenderTarget(this.wide, { type: this.half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const scene = new THREE.Scene(), ball = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), brush(this, this.uniforms));
    scene.add(ball);
    yield [ball.material];
    const eye = new THREE.CubeCamera(0.1, 50, this.target);
    eye.coordinateSystem = renderer.coordinateSystem;
    eye.updateCoordinateSystem();
    eye.updateMatrixWorld();
    this.target.scissorTest = true;
    for (const [face, look] of eye.children.entries()) for (let i = 0; i < fine; i++) {
      const was = renderer.getRenderTarget();
      this.target.scissor.set(0, (i * this.wide) / fine, this.wide, this.wide / fine);
      renderer.setRenderTarget(this.target, face);
      renderer.render(scene, look);
      renderer.setRenderTarget(was);
      yield;
    }
    this.target.scissorTest = false;
    ball.geometry.dispose();
    ball.material.dispose();
    this.uniforms.tNebula.value = this.target.texture;
  }

  update(camera, pipeline) {
    this.bake(pipeline.renderer);
    this.uniforms.uUnproject.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    this.lines.value = pipeline.h ?? 720;
  }

  dispose() {
    this.target?.dispose();
    for (const o of [this.dome, this.stars]) { o.geometry.dispose(); o.material.dispose(); }
  }
}
