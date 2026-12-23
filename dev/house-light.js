// Works out how light falls in the house of Small Wonder. Every texel of the light picture sends out rays and gathers
// what they meet, over and over, so light bounces from floor to wall to ceiling. tools/house-light.mjs runs this page.
import * as THREE from 'three';
import { BVHShaderGLSL, MeshBVH, MeshBVHUniformStruct, SAH } from 'three-mesh-bvh';
import { Pass, target } from '../src/render/pass.js';
import { M } from '../src/world/maps/house/kit.js';
import { house, stampOf } from '../src/world/maps/house/rooms.js';
import { RANGE, SKY_GAIN, SKY_GLSL, STAINED_GLSL, SUN_GLSL } from '../src/world/maps/house/daylight.js';

const info = document.getElementById('info'), said = [], say = (line) => { said.push(line); info.textContent = said.join(' | '); };
const params = new URLSearchParams(location.search), RAYS = Number(params.get('rays') ?? 256), BOUNCES = Number(params.get('bounces') ?? 4), EACH = 4;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }), gl = renderer.getContext();
renderer.debug.checkShaderErrors = true; renderer.autoClear = false;
for (const name of ['EXT_color_buffer_float', 'EXT_float_blend', 'OES_texture_float_linear']) if (!gl.getExtension(name)) say(`${name} is missing`);

const built = house(), { rooms, lamps, blind, wide, high } = built, list = Object.values(rooms), shown = list.reduce((n, g) => n + g.attributes.position.count, 0), count = shown + blind.length / 3;
say(`${wide}x${high}, ${count} corners`);

// Every room in one geometry, and what the tracer has to know about each corner as pictures.
const pos = new Float32Array(count * 3), side = 1024, rows = Math.ceil(count / side), nor = new Float32Array(side * rows * 4), seat = new Float32Array(side * rows * 4), tone = new Float32Array(side * rows * 4), index = [];
let base = 0;
for (const g of list) {
  const { position: p, normal: n, aLight: l, aCol: c, aMat: m } = g.attributes;
  pos.set(p.array, base * 3);
  for (let i = 0; i < p.count; i++) {
    const k = (base + i) * 4, glow = m.getX(i) === M.GLOW ? m.getW(i) / 10 : 0;
    nor.set([n.getX(i), n.getY(i), n.getZ(i), glow], k); seat.set([l.getX(i), l.getY(i)], k); tone.set([c.getX(i) ** 2, c.getY(i) ** 2, c.getZ(i) ** 2, 1], k);
  }
  for (let i = 0; i < g.index.count; i++) index.push(base + g.index.getX(i));
  base += p.count;
}
// The shell outside the walls only stands in the way of light.
pos.set(blind, base * 3); for (let i = 0; i < blind.length / 3; i++) { index.push(base + i); nor.set([0, 0, -1, 0], (base + i) * 4); }
const whole = new THREE.BufferGeometry();
whole.setAttribute('position', new THREE.BufferAttribute(pos, 3));
whole.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => nor[Math.floor(i / 3) * 4 + (i % 3)]), 3));
whole.setAttribute('aLight', new THREE.BufferAttribute(Float32Array.from({ length: count * 2 }, (_, i) => seat[Math.floor(i / 2) * 4 + (i % 2)]), 2));
whole.setIndex(index);
const flat = whole.clone(); flat.setIndex(index.slice(0, index.length - blind.length / 3));
const bvh = new MeshBVHUniformStruct();
bvh.updateFrom(new MeshBVH(whole, { strategy: SAH, maxLeafTris: 3 }));
const picture = (data) => { const t = new THREE.DataTexture(data, side, rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
const corners = { tNor: { value: picture(nor) }, tSeat: { value: picture(seat) }, tTone: { value: picture(tone) } };
const float = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, soft = { type: THREE.FloatType };

// Where each texel lies in the house. Drawn once shifted every way and once as it is, so that no edge is missed.
const where = new THREE.WebGLRenderTarget(wide, high, { ...float, count: 1, depthBuffer: false }), facing = where.clone();
const plot = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, depthTest: false, depthWrite: false, uniforms: { uShift: { value: new THREE.Vector2() }, uWhat: { value: 0 } },
  vertexShader: 'attribute vec2 aLight; uniform vec2 uShift; varying vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = vec4(aLight * 2.0 - 1.0 + uShift, 0.0, 1.0); }',
  fragmentShader: 'varying vec3 vP, vN; uniform float uWhat; void main() { gl_FragColor = vec4(uWhat < 0.5 ? vP : normalize(vN), 1.0); }',
});
const mesh = new THREE.Mesh(flat, plot), camera = new THREE.Camera(); mesh.frustumCulled = false;
for (const [i, t] of [where, facing].entries()) {
  renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); plot.uniforms.uWhat.value = i;
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]]) { plot.uniforms.uShift.value.set((x * 0.7) / wide, (y * 0.7) / high); renderer.render(mesh, camera); }
}

const TRACE = /* glsl */ `
precision highp float; precision highp isampler2D; precision highp usampler2D;
#define BVH_STACK_DEPTH 48
${BVHShaderGLSL.common_functions} ${BVHShaderGLSL.bvh_struct_definitions} ${BVHShaderGLSL.bvh_ray_functions}
uniform BVH bvh; uniform sampler2D tWhere, tFacing, tLight, tSun, tNor, tSeat, tTone; uniform float uFrame, uLamps; uniform vec4 uAt[16], uGlow[16];
${SUN_GLSL} ${SKY_GLSL} ${STAINED_GLSL}
const float PI = 3.14159265;
uint state; float rnd() { state = state * 747796405u + 2891336453u; uint w = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u; w = (w >> 22u) ^ w; return float(w) / 4294967295.0; }
void seed() { uvec2 p = uvec2(gl_FragCoord.xy); state = p.x * 1973u + p.y * 9277u + 26699u; rnd(); rnd(); }
mat3 basis(vec3 n) { float s = n.z >= 0.0 ? 1.0 : -1.0, a = -1.0 / (s + n.z), b = n.x * n.y * a; return mat3(vec3(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3(b, s + n.y * n.y * a, -n.y), n); }
// What comes back along one ray. The last number tells whether it met the back of something.
vec4 look(vec3 o, vec3 d) {
  uvec4 face = uvec4(0u); vec3 fn = vec3(0.0), bary = vec3(0.0); float turned = 1.0, dist = 0.0;
  if (!bvhIntersectFirstHit(bvh, o, d, face, fn, bary, turned, dist)) return vec4(heaven(d) * ${SKY_GAIN.toFixed(1)} * throughGlass(o, d, 0.4), 0.0);
  if (turned < 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
  vec4 n = textureSampleBarycoord(tNor, bary, face.xyz); vec2 uv = textureSampleBarycoord(tSeat, bary, face.xyz).xy; vec3 tint = textureSampleBarycoord(tTone, bary, face.xyz).rgb, p = o + d * dist;
  if (n.w > 0.0) return vec4(tint * n.w * 4.0, 0.0);
  float sun = texture2D(tSun, uv).r * max(dot(normalize(n.xyz), SUN_DIR), 0.0);
  return vec4(tint / PI * (texture2D(tLight, uv).rgb + (sun > 0.001 ? SUN_E * sun * throughGlass(p, SUN_DIR, 0.4) : vec3(0.0))), 0.0);
}
float blocked(vec3 o, vec3 d, float far) { uvec4 face = uvec4(0u); vec3 fn = vec3(0.0), bary = vec3(0.0); float turned = 1.0, dist = 0.0; return bvhIntersectFirstHit(bvh, o, d, face, fn, bary, turned, dist) && dist < far ? 1.0 : 0.0; }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 w = texelFetch(tWhere, at, 0); if (w.w < 0.5) { gl_FragColor = vec4(0.0); return; }
  vec3 n = normalize(texelFetch(tFacing, at, 0).xyz), o = w.xyz + n * 0.05; seed(); float a0 = rnd(), b0 = rnd(); mat3 m = basis(n); vec4 sum = vec4(0.0);
  for (int i = 0; i < ${EACH}; i++) {
    float k = uFrame * ${EACH.toFixed(1)} + float(i); vec2 q = fract(vec2(a0, b0) + k * vec2(0.7548776662, 0.5698402910));
    #ifdef SUN
      mat3 s = basis(SUN_DIR); float r = sqrt(q.x) * 0.0075, a = q.y * 2.0 * PI; vec3 d = normalize(s * vec3(cos(a) * r, sin(a) * r, 1.0)); sum.r += dot(n, SUN_DIR) > 0.0 ? 1.0 - blocked(o, d, 1e9) : 0.0; sum.a += 0.0;
    #else
      float r = sqrt(q.x), a = q.y * 2.0 * PI; vec3 d = normalize(m * vec3(cos(a) * r, sin(a) * r, sqrt(1.0 - q.x))); vec4 got = look(o, d); sum += vec4(min(got.rgb, vec3(24.0)) * PI, got.a);
      if (uLamps > 0.5) {
        int j = int(floor(fract(q.x * 7.31 + q.y * 3.17) * uLamps)); vec3 to = uAt[j].xyz + uAt[j].w * (normalize(vec3(rnd(), rnd(), rnd()) - 0.5)) - o; float l = length(to); vec3 v = to / l; float c = dot(n, v);
        if (c > 0.0) sum.rgb += uGlow[j].rgb * uGlow[j].w * uLamps * c / (l * l) * (1.0 - blocked(o, v, l - uAt[j].w * 1.2));
      }
    #endif
  }
  gl_FragColor = sum / ${EACH.toFixed(1)};
}`;
const VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
const seen = { tWhere: { value: where.texture }, tFacing: { value: facing.texture } };
const lampAt = Array.from({ length: 16 }, (_, i) => new THREE.Vector4(...(lamps[i]?.slice(0, 4) ?? [0, 0, 0, 0]))), lampGlow = Array.from({ length: 16 }, (_, i) => new THREE.Vector4(...(lamps[i]?.slice(4, 8) ?? [0, 0, 0, 0])));
const tracer = (defines) => new THREE.ShaderMaterial({ defines, vertexShader: VERT, fragmentShader: TRACE, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { bvh: { value: bvh }, ...seen, ...corners, tLight: { value: null }, tSun: { value: null }, uFrame: { value: 0 }, uLamps: { value: Math.min(16, lamps.length) }, uAt: { value: lampAt }, uGlow: { value: lampGlow } } });
const suns = tracer({ SUN: 1 }), lights = tracer({});

// Fills texels nobody can see, or that lie inside something, from their neighbours. Else they would bleed into the rest.
const FILL = 'varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; void main() { vec4 c = texture2D(tMap, vUv); if (c.a > 0.5) { gl_FragColor = c; return; } vec4 s = vec4(0.0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec4 t = texture2D(tMap, vUv + vec2(x, y) * uTexel); if (t.a > 0.5) s += vec4(t.rgb, 1.0); } gl_FragColor = s.a > 0.0 ? vec4(s.rgb / s.a, 1.0) : vec4(0.0); }';
const RESOLVE = 'varying vec2 vUv; uniform sampler2D tMap, tWhere; uniform float uFrames; void main() { vec4 c = texture2D(tMap, vUv) / uFrames; float ok = texture2D(tWhere, vUv).w * step(c.a, 0.42); gl_FragColor = vec4(c.rgb * ok, ok); }';
// Smooths grain, but only between texels that lie side by side on the same surface.
const SMOOTH = /* glsl */ `varying vec2 vUv; uniform sampler2D tMap, tWhere, tFacing; uniform vec2 uTexel; uniform float uHop;
void main() {
  vec4 c = texture2D(tMap, vUv), w = texture2D(tWhere, vUv); if (c.a < 0.5 || w.w < 0.5) { gl_FragColor = c; return; } vec3 n = texture2D(tFacing, vUv).xyz, sum = vec3(0.0); float all = 0.0, own = dot(c.rgb, vec3(0.33));
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
    vec2 uv = vUv + vec2(x, y) * uTexel * uHop; vec4 t = texture2D(tMap, uv), p = texture2D(tWhere, uv); if (t.a < 0.5 || p.w < 0.5) continue; float far = distance(p.xyz, w.xyz);
    float k = exp(-float(x * x + y * y) * 0.28) * step(far, 6.5 * uHop) * smoothstep(0.80, 0.98, dot(texture2D(tFacing, uv).xyz, n)) * exp(-abs(dot(t.rgb, vec3(0.33)) - own) / (0.10 + own * 0.30)); sum += t.rgb * k; all += k;
  }
  gl_FragColor = vec4(all > 0.0 ? sum / all : c.rgb, c.a);
}`;
const texel = new THREE.Vector2(1 / wide, 1 / high), fill = new Pass(FILL, { tMap: null, uTexel: texel }), resolve = new Pass(RESOLVE, { tMap: null, tWhere: where.texture, uFrames: 1 }), smooth = new Pass(SMOOTH, { tMap: null, tWhere: where.texture, tFacing: facing.texture, uTexel: texel, uHop: 1 });
const sheet = (o = soft) => target(wide, high, o), sum = sheet(float), pool = [sheet(), sheet(), sheet(), sheet()];

const rest = () => new Promise((r) => setTimeout(r, 0));
async function gather(material, frames) {
  renderer.setRenderTarget(sum); renderer.setClearColor(0, 0); renderer.clear(); quad.material = material;
  // In strips, so that no single draw keeps the graphics card busy for long.
  const strips = Math.max(1, Math.round(high / 256));
  for (let f = 0; f < frames; f++) {
    material.uniforms.uFrame.value = f;
    for (let i = 0; i < strips; i++) { sum.scissorTest = true; const from = Math.floor((high * i) / strips); sum.scissor.set(0, from, wide, Math.floor((high * (i + 1)) / strips) - from); renderer.setRenderTarget(sum); renderer.render(quad, camera); }
    if (f % 4 === 3) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)); await rest(); }
  }
  sum.scissorTest = false;
}
// Averages what was gathered into `out`, with grain and gaps taken care of.
function settle(frames, out, passes, fills = 10) {
  let [a, b] = [pool[2], pool[3]]; const swap = () => { [a, b] = [b, a]; };
  resolve.uniforms.tMap.value = sum.texture; resolve.uniforms.uFrames.value = frames; resolve.render(renderer, a);
  for (const hop of passes) { smooth.uniforms.tMap.value = a.texture; smooth.uniforms.uHop.value = hop; smooth.render(renderer, b); swap(); }
  for (let i = 0; i < fills; i++) { fill.uniforms.tMap.value = a.texture; fill.render(renderer, i === fills - 1 ? out : b); swap(); }
}
const read = (t) => { const out = new Float32Array(wide * high * 4); renderer.readRenderTargetPixels(t, 0, 0, wide, high, out); return out; };

async function bake() {
  const start = performance.now(), sun = sheet(); let light = pool[0], next = pool[1];
  await gather(suns, 16); settle(16, sun, []);
  lights.uniforms.tSun.value = sun.texture; renderer.setRenderTarget(light); renderer.setClearColor(0, 0); renderer.clear();
  for (let b = 0; b < BOUNCES; b++) {
    const frames = Math.ceil((b === BOUNCES - 1 ? RAYS : Math.max(32, RAYS / 4)) / EACH);
    lights.uniforms.tLight.value = light.texture; await gather(lights, frames); settle(frames, next, b === BOUNCES - 1 ? [1, 2] : [1, 2, 3]); [light, next] = [next, light];
    say(`bounce ${b + 1}: ${((performance.now() - start) / 1000).toFixed(1)} s`);
  }
  const l = read(light), s = read(sun), n = wide * high; let peak = 0, all = 0, used = 0;
  const paint = (pick) => { const c = document.createElement('canvas'); c.width = wide; c.height = high; const g = c.getContext('2d'), d = g.createImageData(wide, high); for (let i = 0; i < n; i++) { const [r, gr, b] = pick(i); d.data[i * 4] = r; d.data[i * 4 + 1] = gr; d.data[i * 4 + 2] = b; d.data[i * 4 + 3] = 255; } g.putImageData(d, 0, 0); return c; };
  const code = (v) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v) / RANGE)));
  const a = paint((i) => { const p = i * 4, lum = (l[p] + l[p + 1] + l[p + 2]) / 3; peak = Math.max(peak, lum); if (lum > 0) { all += lum; used++; } return [code(l[p]), code(l[p + 1]), code(l[p + 2])]; }), b = paint((i) => { const v = Math.round(255 * Math.min(1, s[i * 4])); return [v, v, v]; });
  document.body.append(a, b); say(`done in ${((performance.now() - start) / 1000).toFixed(1)} s, brightest ${peak.toFixed(1)}, average ${(all / used).toFixed(2)}, ${Math.round((used / n) * 100)}% used`);
  return { light: a.toDataURL('image/webp', 0.92), sun: b.toDataURL('image/webp', 0.9), wide, high, said, stamp: stampOf(built) };
}
window.baked = bake();
