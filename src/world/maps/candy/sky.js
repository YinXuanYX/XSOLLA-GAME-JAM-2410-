import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { cloudVolume } from '../../../render/textures.js';

// The sky over the kingdom: painted once into a cube when the map opens, then only looked up. Every glossy sweet mirrors
// the same cube, see surfaces.js.
export const dome = { value: null };

// Azimuth 0 is straight ahead (-z) and positive is to the right. Degrees.
const toward = (azimuth, elevation) => { const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
const vec = (v) => `vec${v.length}(${v.map((x) => x.toFixed(5)).join(', ')})`;

// Towers of candyfloss: azimuth, kilometres away, radius and height. They leave a door open straight ahead, where the
// castle stands under the rainbow.
const TOWERS = [[-31, 15.5, 3.0, 5.6], [29, 17.5, 2.7, 5.0], [56, 14, 3.3, 6.3], [-64, 15, 3.6, 5.2], [-13, 27, 2.6, 3.0], [12, 29, 2.9, 2.7], [88, 18, 3.8, 5.4], [-98, 17, 3.5, 6.4], [122, 15, 3.1, 4.6], [-132, 19, 3.9, 5.6], [160, 16, 3.4, 6.0], [-166, 21, 3.3, 4.4]];
const MOONS = [{ at: toward(17, 32), size: 0.092, lean: 0.42, shell: [1.0, 0.46, 0.60], cream: [1.0, 0.93, 0.84] }, { at: toward(-23, 40), size: 0.040, lean: -0.62, shell: [0.46, 0.92, 0.76], cream: [1.0, 0.95, 0.88] }];
// The brightest a phone's sky can get. Its cube holds eight bits.
const LIMIT = 1.5;

const FACES = /* glsl */ `
varying vec2 vUv; uniform int uFace;
vec3 faceWay() {
  vec2 q = vUv * 2.0 - 1.0;
  return normalize(uFace == 0 ? vec3(1.0, -q.y, -q.x) : uFace == 1 ? vec3(-1.0, -q.y, q.x) : uFace == 2 ? vec3(q.x, 1.0, q.y) : uFace == 3 ? vec3(q.x, -1.0, -q.y) : uFace == 4 ? vec3(q.x, -q.y, 1.0) : vec3(-q.x, -q.y, -1.0));
}`;

// ---- first the clouds alone, marched through the volume of noise ----

const CLOUDS = /* glsl */ `
precision highp sampler3D; uniform sampler3D tVolume; uniform float uSteps; uniform vec3 uLit, uPink, uShade; ${FACES} ${SKY_GLSL}
const vec4 TOWER[${TOWERS.length}] = vec4[${TOWERS.length}](${TOWERS.map(([a, far, r, h]) => { const [x, , z] = toward(a, 0); return vec([x * far * 1000, z * far * 1000, r * 1000, h * 1000]); }).join(', ')});
int near[3]; int count = 0;
float density(vec3 p, float lod) {
  float best = -9.0; vec3 q = p;
  for (int i = 0; i < count; i++) {
    vec4 c = TOWER[near[i]]; vec2 o = p.xz - c.xy; float e = -9.0, h = p.y / c.w;
    // Four puffs, one on the other, each smaller and set a little to one side.
    for (int j = 0; j < 4; j++) { float k = float(j), turn = c.x + k * 2.4, r = c.z * (1.0 - 0.19 * k); e = max(e, 1.0 - length(vec3(o - vec2(sin(turn), cos(turn)) * c.z * 0.30, p.y - c.w * (0.10 + 0.235 * k))) / r); }
    // Wound round its middle, the way candyfloss is round a stick.
    if (e > best) { best = e; float a = h * 2.6 + c.y, s = sin(a), k = cos(a); q = vec3(o.x * k - o.y * s, p.y * 0.80, o.x * s + o.y * k) + c.xyx * 0.31; }
  }
  if (best < -0.55) return best;
  float bulk = textureLod(tVolume, q * 0.000235, lod).r, knots = textureLod(tVolume, q * 0.00071 + bulk * 0.06, lod).r;
  float d = best * 1.45 + (bulk - 0.56) * 1.20 + (knots - 0.55) * 1.05;
  if (d > -0.25) { vec2 strands = textureLod(tVolume, q * vec3(0.0021, 0.0032, 0.0021) + knots * 0.10, lod).rg; d += (strands.r - 0.55) * 0.42 - (1.0 - strands.g) * 0.26; }
  return d;
}
// Low banks all along the skyline, each row paler than the one before it.
vec4 banks(float a, float y) {
  vec4 sum = vec4(0.0); float u = a * 0.15915494;
  for (int i = 0; i < 4; i++) {
    float k = float(i), n = 5.0 + k * 3.0; vec3 q = vec3(u * n + k * 0.37, y * (5.5 + k * 3.0), k * 0.21 + 0.1);
    float swell = textureLod(tVolume, vec3(u * (2.0 + k) + k * 0.31, 0.21, k * 0.17), 0.0).r, puff = textureLod(tVolume, q, 0.0).r, fluff = textureLod(tVolume, q * 3.0, 0.0).r;
    float top = 0.026 + (0.165 - 0.026 * k) * smoothstep(0.40, 0.80, swell) * (0.40 + 0.60 * smoothstep(0.10, 0.60, abs(a))), d = (top - y) * 26.0 + (puff - 0.52) * 2.3 + (fluff - 0.52) * 0.8, cover = smoothstep(0.0, 0.42, d) * (1.0 - sum.a);
    // Lit from behind you and to the right.
    float lit = clamp(0.52 + (puff - textureLod(tVolume, q + vec3(0.05, 0.075, 0.0), 0.0).r) * 2.6 + (fluff - 0.5) * 0.55 + (y - top * 0.55) * 9.0, 0.0, 1.0);
    vec3 c = mix(mix(uShade, uPink, smoothstep(0.05, 0.50, lit)), uLit, smoothstep(0.42, 0.95, lit)); c = mix(c, uHorizon, max(0.24 + 0.13 * k, smoothstep(0.060, 0.004, y)));
    sum += vec4(c * cover, cover);
  }
  return sum;
}
void main() {
  vec3 d = faceWay(); float a = atan(d.x, -d.z); vec4 low = d.y < 0.24 ? banks(a, max(d.y, 0.0)) * smoothstep(-0.05, 0.0, d.y) : vec4(0.0);
  if (d.y < 0.004 || d.y > 0.52) { gl_FragColor = low; return; }
  float t0 = 1e9, t1 = 0.0; vec2 way = normalize(d.xz); float flat2 = length(d.xz);
  for (int i = 0; i < ${TOWERS.length}; i++) {
    vec4 c = TOWER[i]; float along = dot(c.xy, way), off = abs(c.x * way.y - c.y * way.x), wide = c.z * 1.7;
    if (along < 0.0 || off > wide || count > 2) continue;
    float half_ = sqrt(wide * wide - off * off); near[count++] = i; t0 = min(t0, (along - half_) / flat2); t1 = max(t1, (along + half_) / flat2);
  }
  if (count == 0) { gl_FragColor = low; return; }
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), t = t0, clear = 1.0, weight = 0.0, seen = 0.0, sun = 0.0, high = 0.0;
  for (int i = 0; i < 160; i++) {
    if (float(i) >= uSteps || clear < 0.012 || t > t1) break;
    vec3 p = d * t; float here = density(p, 0.0);
    // Long strides through clear air, short ones at the skin of a cloud.
    if (here <= 0.0) { t += max(70.0, -here * 900.0) * (0.75 + 0.35 * jitter); continue; }
    float fine = 58.0, shade = max(0.0, density(p + uSunDir * 90.0, 0.0)) * 90.0 + max(0.0, density(p + uSunDir * 260.0, 0.0)) * 190.0 + max(0.0, density(p + uSunDir * 640.0, 1.0)) * 420.0 + max(0.0, density(p + uSunDir * 1300.0, 1.0)) * 700.0;
    float body = 1.0 - exp(-min(here, 0.8) * fine * 0.030), w = clear * body;
    sun += w * (exp(-shade * 0.0042) * 0.78 + exp(-shade * 0.0009) * 0.22); high += w * p.y; seen += w * t; weight += w; clear *= 1.0 - body; t += fine * (0.8 + 0.4 * jitter);
  }
  if (weight < 0.004) { gl_FragColor = low; return; }
  sun /= weight; high /= weight; seen /= weight;
  float mu = max(0.0, dot(d, uSunDir));
  vec3 c = mix(uShade * (0.92 + 0.22 * smoothstep(0.0, 4500.0, high)), uPink, smoothstep(0.06, 0.40, sun)); c = mix(c, uLit, smoothstep(0.42, 0.92, sun)) + uSunCol * 0.10 * pow(mu, 5.0) * sun;
  // Miles of sweet air, thickest low down.
  float haze = 1.0 - exp(-max(0.0, seen - 7000.0) * 0.000032) * (1.0 - exp(-high * 0.00115)); c = mix(c, skyBase(normalize(vec3(d.x, d.y * 0.5, d.z))), haze);
  float cover = 1.0 - clear; gl_FragColor = vec4(c * cover, cover) * (1.0 - low.a) + low;
}`;

// ---- then the rest, with the clouds laid over it ----

const PAINT = /* glsl */ `
precision highp sampler3D; uniform sampler3D tVolume; uniform samplerCube tClouds; uniform float uTexel; uniform vec3 uLit, uPink, uShade; ${FACES} ${SKY_GLSL}
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// A macaron a long way up: two shells, their ruffled feet and the cream between them.
vec3 macaron(vec3 c, vec3 d, vec3 at, float size, float lean, vec3 shell, vec3 cream) {
  if (dot(d, at) < 1.0 - size * size) return c;
  vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), -at)), y = cross(-at, x); vec2 q = vec2(dot(d, x), dot(d, y)) / size; float s = sin(lean), k = cos(lean), w = uTexel / size * 1.6; q = vec2(q.x * k + q.y * s, q.y * k - q.x * s);
  float side = sign(q.y), h = abs(q.y), curl = 0.030 * sin(q.x * 46.0 + side) + 0.018 * sin(q.x * 91.0), foot = 0.16 + curl * 0.6, r = q.x * q.x;
  float dome1 = 0.62 * sqrt(max(0.0, 1.0 - r)), shells = smoothstep(w, -w, h - foot - dome1) * smoothstep(1.0, 1.0 - w * 2.0, abs(q.x)) * smoothstep(-w, w, h - foot), feet = smoothstep(w, -w, h - foot - 0.055) * smoothstep(-w, w, h - 0.105) * smoothstep(1.005, 1.005 - w * 2.0, abs(q.x) + curl * 0.5), fill = smoothstep(w, -w, h - 0.118) * smoothstep(0.93, 0.93 - w * 2.0, abs(q.x) + 0.02 * sin(q.y * 40.0));
  float hs = (h - foot) / 0.62; vec3 n = normalize(vec3(q.x, side * hs, sqrt(max(0.02, 1.0 - r - hs * hs)))); n = vec3(n.x * k - n.y * s, n.x * s + n.y * k, n.z);
  float lit = clamp(dot(n, normalize(vec3(0.62, 0.52, 0.60))), 0.0, 1.0); vec3 m = shell * (0.50 + 0.62 * lit) + vec3(0.30) * pow(lit, 14.0);
  m = mix(m, shell * (0.66 + 0.26 * lit), feet); m = mix(m, cream * 0.86, fill); float a = max(max(shells, feet), fill);
  // A day moon: the sky shines through it.
  return mix(c, mix(m, c, 0.22) + 0.02, a);
}
void main() {
  vec3 d = faceWay(); float up = max(d.y, 0.0), a = atan(d.x, -d.z); vec3 c = skyBase(d);
  // Faint beams that spread from the sun behind you and meet again ahead.
  vec3 sx = normalize(cross(vec3(0.0, 1.0, 0.0), uSunDir)), sy = cross(uSunDir, sx); float round_ = atan(dot(d, sy), dot(d, sx)) * 0.15915494, mu = dot(d, uSunDir);
  float beams = textureLod(tVolume, vec3(round_ * 5.0, 0.4, 0.2), 0.0).r * 0.6 + textureLod(tVolume, vec3(round_ * 13.0, 0.7, 0.6), 0.0).r * 0.4; c += uSunCol * (beams - 0.52) * (0.030 + 0.060 * pow(max(mu, 0.0), 2.0)) * smoothstep(0.02, 0.35, up);
  // Pulled sugar, very high.
  vec2 p = d.xz / (up + 0.16); float warp = textureLod(tVolume, vec3(p * 0.045, 0.3), 0.0).r, wisp = textureLod(tVolume, vec3(p.x * 0.11 + p.y * 0.05, p.y * 0.028 + warp * 0.22, 0.55), 0.0).r * 0.62 + textureLod(tVolume, vec3(p.x * 0.33 + p.y * 0.12, p.y * 0.075 + warp * 0.45, 0.15), 0.0).g * 0.40;
  c = mix(c, mix(uPink, uLit, 0.65), smoothstep(0.50, 0.92, wisp) * 0.55 * smoothstep(0.10, 0.42, up));
  // Sugar stars.
  if (up > 0.34) { vec2 g = vec2(a * 15.0, asin(up) * 24.0); vec2 id = floor(g); float r = h21(id + 3.0); vec2 o = fract(g) - 0.5 - (vec2(h21(id + 7.0), h21(id + 13.0)) - 0.5) * 0.6; o.x *= sqrt(1.0 - up * up) * 1.6; float l = length(o), spike = max(0.0, 1.0 - abs(o.x * o.y) * 900.0) * smoothstep(0.24, 0.0, l); c += mix(vec3(1.0, 0.86, 0.92), vec3(1.0, 0.95, 0.70), fract(r * 31.0)) * step(0.74, r) * (smoothstep(0.050, 0.012, l) * 0.55 + spike * 0.30) * smoothstep(0.34, 0.70, up) * (0.45 + fract(r * 17.0)); }
  // The rainbow stands over the castle, in the colours of fruit drops.
  float ring = acos(clamp(dot(d, ${vec(toward(0, -9))}), -1.0, 1.0)) * 57.29578, band = (ring - 28.0) / 6.6;
  vec3 bow = band < 0.2 ? mix(vec3(0.70, 0.46, 1.0), vec3(0.36, 0.72, 1.0), band * 5.0) : band < 0.4 ? mix(vec3(0.36, 0.72, 1.0), vec3(0.38, 1.0, 0.72), band * 5.0 - 1.0) : band < 0.6 ? mix(vec3(0.38, 1.0, 0.72), vec3(1.0, 0.94, 0.42), band * 5.0 - 2.0) : band < 0.8 ? mix(vec3(1.0, 0.94, 0.42), vec3(1.0, 0.62, 0.30), band * 5.0 - 3.0) : mix(vec3(1.0, 0.62, 0.30), vec3(1.0, 0.32, 0.52), band * 5.0 - 4.0);
  float arch = smoothstep(-0.10, 0.10, band) * smoothstep(1.12, 0.90, band) * smoothstep(-0.02, 0.16, d.y); c = mix(c, bow * 1.02, arch * 0.50) + bow * 0.05 * exp(-abs(band - 0.5) * 1.6) * smoothstep(0.0, 0.2, d.y); c *= 1.0 + 0.05 * smoothstep(0.0, -1.0, band) * smoothstep(-0.02, 0.2, d.y);
  ${MOONS.map(({ at, size, lean, shell, cream }) => `c = macaron(c, d, ${vec(at)}, ${size.toFixed(4)}, ${lean.toFixed(3)}, ${vec(shell)}, ${vec(cream)});`).join('\n  ')}
  // The sun itself, with a rim of caramel.
  c += uSunCol * smoothstep(0.99930, 0.99962, mu) * 4.0 + uAirGlow * pow(max(mu, 0.0), 260.0) * 1.4;
  // Four looks at the clouds turn the grain of the march back into fluff.
  vec3 e = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))) * uTexel, f = cross(d, e); vec4 k = textureCube(tClouds, d + e) + textureCube(tClouds, d - e) + textureCube(tClouds, d + f) + textureCube(tClouds, d - f); k *= 0.25;
  c = c * (1.0 - k.a) + k.rgb;
  // Below the skyline lies the sea of candyfloss. Only polished things ever show this part.
  if (d.y < -0.12) { vec2 g = d.xz / -d.y; float puff = textureLod(tVolume, vec3(g * 0.13, 0.5), 0.0).r; c = mix(c, mix(uShade, mix(uPink, uLit, 0.35), smoothstep(0.30, 0.78, puff)) * 0.86, smoothstep(-0.12, -0.45, d.y)); }
  gl_FragColor = vec4(ENCODE(c), 1.0);
}`;

const QUAD = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const triangle = () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

export class Sky {
  constructor() {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.uniforms = { ...ATMOS, tDome: dome, uUnproject: { value: new THREE.Matrix4() } };
    // One lookup. It lies a hair in front of the plain sky, which is then never drawn.
    this.mesh = new THREE.Mesh(triangle(), new THREE.ShaderMaterial({
      uniforms: this.uniforms, defines: {}, fog: false,
      vertexShader: 'uniform mat4 uUnproject; varying vec3 vRay; void main() { vec4 p = uUnproject * vec4(position.xy, 1.0, 1.0); vRay = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 0.9999995, 1.0); }',
      fragmentShader: /* glsl */ `varying vec3 vRay; uniform samplerCube tDome;
        #ifdef LIGHT
          void main() { vec3 c = textureCube(tDome, vRay).rgb; gl_FragColor = vec4(c * c * ${LIMIT.toFixed(2)} + (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 1.0); }
        #else
          void main() { gl_FragColor = vec4(textureCube(tDome, vRay).rgb, 1.0); }
        #endif`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 890;
    this.mesh.visible = false;
    this.root.add(this.mesh);
  }

  setQuality(q) {
    const { defines } = this.mesh.material, light = Boolean(q.light);
    this.want = { size: q.flat ? 512 : light ? 768 : q.detail ? 1536 : 1024, clouds: light ? 512 : q.samples ? 1024 : 768, steps: light ? 80 : q.samples ? 150 : 110, light };
    if (Boolean(defines.LIGHT) !== light) { if (light) defines.LIGHT = 1; else delete defines.LIGHT; this.mesh.material.needsUpdate = true; }
    this.#mix();
  }

  // The two shaders the sky is painted with. They are made ahead of the painting, so that the game can ready them behind
  // the cover with all the others. Each keeps its own `uFace`.
  #mix() {
    const { size, clouds, steps, light } = this.want, key = `${size}/${clouds}/${light}`;
    if (this.key === key) return;
    this.key = key;
    this.#wash();
    const colours = { uLit: { value: new THREE.Vector3(1.04, 0.86, 0.82) }, uPink: { value: new THREE.Vector3(1.0, 0.53, 0.67) }, uShade: { value: new THREE.Vector3(0.60, 0.36, 0.76) } }, common = { ...ATMOS, ...colours, tVolume: { value: cloudVolume() } };
    const brush = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms: { ...common, uFace: { value: 0 }, ...uniforms }, vertexShader: QUAD, fragmentShader, defines, depthTest: false, depthWrite: false, fog: false });
    // Eight bits hold the square root. The bigger presets keep the light itself.
    this.brushes = [brush({ uSteps: { value: steps } }, CLOUDS), brush({ tClouds: { value: null }, uTexel: { value: 1.6 / clouds } }, PAINT, { 'ENCODE(c)': light ? `sqrt(clamp((c) / ${LIMIT.toFixed(2)}, 0.0, 1.0))` : 'min(c, vec3(24.0))' })];
  }

  #wash() { for (const brush of this.brushes ?? []) brush.dispose(); this.brushes = null; }

  // Painting needs a renderer, so it waits for the first frame.
  paint(renderer) { for (const strip of this.strokes(renderer)) void strip; }

  // Paints it one strip at a time. `fine` strips are for whoever plays on meanwhile.
  *strokes(renderer, fine = 1) {
    if (!this.brushes) return;
    const { size, clouds, light } = this.want, [sky, icing] = this.brushes;
    const cube = (wide, o) => new THREE.WebGLCubeRenderTarget(wide, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    const raw = cube(clouds), next = cube(size, light ? { type: THREE.UnsignedByteType } : { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const scene = new THREE.Scene(), eye = new THREE.Camera(), quad = new THREE.Mesh(triangle());
    quad.frustumCulled = false;
    scene.add(quad);
    yield [sky, icing];
    const draw = function* (target, brush, strips) {
      const { texture } = target, mips = texture.generateMipmaps;
      quad.material = brush;
      texture.generateMipmaps = false;
      // In strips, so that a slow card never sits on one long draw.
      target.scissorTest = true;
      for (let face = 0; face < 6; face++) for (let i = 0; i < strips; i++) {
        brush.uniforms.uFace.value = face;
        target.scissor.set(0, (i * target.width) / strips, target.width, target.width / strips);
        texture.generateMipmaps = mips && face === 5 && i === strips - 1;
        const was = renderer.getRenderTarget();
        renderer.setRenderTarget(target, face);
        renderer.render(scene, eye);
        renderer.setRenderTarget(was);
        yield;
      }
      target.scissorTest = false;
      texture.generateMipmaps = mips;
    };
    yield* draw(raw, sky, 4 * fine);
    icing.uniforms.tClouds.value = raw.texture;
    yield* draw(next, icing, fine);
    this.#wash();
    raw.dispose();
    quad.geometry.dispose();
    this.target?.dispose();
    this.target = next;
    dome.value = next.texture;
    this.mesh.visible = true;
  }

  update(dt, time, run, camera, pipeline) {
    if (pipeline.renderer) this.paint(pipeline.renderer);
    this.uniforms.uUnproject.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
  }

  dispose() {
    this.#wash();
    this.target?.dispose();
    dome.value = null;
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
