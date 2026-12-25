import * as THREE from 'three';
import { rng } from '../../../../core/noise.js';
import { readied } from '../stuff.js';

// What the garden is made of, drawn once on the graphics card when the map opens: a stack of tiling pictures for bark and
// ground, and a sheet of leaves. Colour is stored as square roots, and how high a surface stands in the last channel.
export const SKIN = { oak: 0, birch: 1, lawn: 2, litter: 3, mud: 4 };
const NAMES = Object.keys(SKIN);

const NOISE = /* glsl */ `
precision highp float; varying vec2 vUv;
float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 g2(vec2 p) { float a = h2(p) * 6.2831853; return vec2(cos(a), sin(a)); }
// Gradient noise that repeats after \`w\` cells.
float gn(vec2 p, vec2 w) { vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  #define G(o) dot(g2(mod(i + o, w)), f - o)
  return mix(mix(G(vec2(0.0)), G(vec2(1.0, 0.0)), u.x), mix(G(vec2(0.0, 1.0)), G(vec2(1.0)), u.x), u.y) * 1.5; }
float fbm(vec2 p, vec2 w, int n) { float s = 0.0, a = 0.5; for (int i = 0; i < n; i++) { s += a * gn(p, w); p *= 2.0; w *= 2.0; a *= 0.5; } return s; }
// Distance to the closest point, to the second closest, and a number of the closest one's own.
vec3 cells(vec2 p, vec2 w) { vec2 i = floor(p), f = p - i; float a = 9.0, b = 9.0, id = 0.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 o = vec2(x, y), c = mod(i + o, w), q = o + vec2(h2(c), h2(c + 71.3)) - f; float d = length(q); if (d < a) { b = a; a = d; id = h2(c + 13.7); } else b = min(b, d); } return vec3(a, b, id); }
vec4 pack(vec3 c, float high) { return vec4(sqrt(clamp(c, 0.0, 1.0)), clamp(high, 0.0, 1.0)); }`;

const PAINT = {
  // Old oak: ridges that run up the trunk, fork and join, with deep furrows between them. Grey on top, red-brown down in them.
  oak: /* glsl */ `
    vec2 q = vUv + vec2(fbm(vUv * vec2(3.0, 2.0), vec2(3.0, 2.0), 4) * 0.10, fbm(vUv * vec2(3.0) + 7.0, vec2(3.0), 3) * 0.05);
    float a = abs(gn(q * vec2(9.0, 2.0), vec2(9.0, 2.0))), b = abs(gn(q * vec2(15.0, 4.0) + 5.3, vec2(15.0, 4.0))), c = abs(gn(q * vec2(24.0, 9.0) + 2.1, vec2(24.0, 9.0))), across = abs(gn(q * vec2(8.0, 13.0) + 9.0, vec2(8.0, 13.0)));
    float furrow = min(min(a * 1.15, b * 1.5 + 0.05), c * 1.7 + 0.13), high = smoothstep(0.015, 0.26, furrow); high *= 0.80 + 0.20 * smoothstep(0.0, 0.06, across);
    float fine = fbm(vUv * vec2(70.0, 20.0), vec2(70.0, 20.0), 4), flake = fbm(vUv * vec2(26.0, 34.0), vec2(26.0, 34.0), 3), broad = fbm(vUv * 5.0, vec2(5.0), 4); high = clamp(high * (0.78 + 0.5 * flake) + 0.14 * fine * high + 0.06 * broad, 0.0, 1.0);
    vec3 deep = vec3(0.050, 0.028, 0.016), back = mix(vec3(0.200, 0.155, 0.112), vec3(0.330, 0.285, 0.230), smoothstep(-0.3, 0.4, broad + flake * 0.8));
    vec3 col = mix(deep, back, smoothstep(0.10, 0.80, high)) * (1.0 + 0.8 * fine);
    float crust = smoothstep(0.16, 0.36, fbm(vUv * 9.0 + 31.0, vec2(9.0), 5)) * smoothstep(0.4, 0.8, high); col = mix(col, vec3(0.36, 0.41, 0.30) * (0.8 + fine), crust * 0.6);
    gl_FragColor = pack(col, high);`,
  // Birch: white paper that peels in bands, black scars and fine dark lines across.
  birch: /* glsl */ `
    float broad = fbm(vUv * vec2(3.0, 5.0), vec2(3.0, 5.0), 4), lines = fbm(vUv * vec2(6.0, 90.0), vec2(6.0, 90.0), 3), dash = smoothstep(0.22, 0.40, gn(vUv * vec2(9.0, 70.0), vec2(9.0, 70.0))) * smoothstep(-0.1, 0.35, gn(vUv * vec2(5.0, 9.0) + 3.0, vec2(5.0, 9.0)));
    vec3 c = cells(vUv * vec2(2.0, 3.0) + vec2(broad * 0.25, broad * 0.10), vec2(2.0, 3.0)); float scar = smoothstep(0.30, 0.12, c.x * (1.0 + 0.5 * lines)) * step(0.35, c.z), peel = smoothstep(0.10, 0.30, broad);
    vec3 col = mix(vec3(0.74, 0.70, 0.62), vec3(0.62, 0.50, 0.38), peel * 0.55) * (0.94 + 0.35 * lines); col = mix(col, vec3(0.10, 0.075, 0.06), clamp(dash * 0.85 + scar, 0.0, 1.0));
    gl_FragColor = pack(col, 0.62 + 0.22 * lines + 0.12 * peel - 0.30 * dash - 0.35 * scar);`,
  // Lawn seen from above: moss, clover and the roots of the grass.
  lawn: /* glsl */ `
    float broad = fbm(vUv * 4.0, vec2(4.0), 5), fuzz = fbm(vUv * 90.0, vec2(90.0), 3); vec3 c = cells(vUv * 34.0, vec2(34.0)), m = cells(vUv * 70.0 + 5.0, vec2(70.0)); float cushion = 1.0 - smoothstep(0.0, 0.62, c.x), star = 1.0 - smoothstep(0.0, 0.5, m.x);
    vec3 moss = mix(vec3(0.050, 0.085, 0.018), vec3(0.155, 0.205, 0.040), cushion * 0.7 + star * 0.45), soil = vec3(0.095, 0.062, 0.036) * (0.7 + 0.8 * star); float bare = smoothstep(0.06, 0.30, broad + 0.25 * (c.z - 0.5));
    vec3 col = mix(moss, soil, bare * 0.75) * (1.0 + 0.9 * fuzz); float leaf = 0.0;
    // Clover, three round leaves to a stalk.
    vec2 k = vUv * 15.0, i = floor(k); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 o = i + vec2(x, y), id = mod(o, 15.0); if (h2(id + 3.3) > 0.55) continue; vec2 p = k - o - vec2(h2(id), h2(id + 9.1)); float a = atan(p.y, p.x) + h2(id + 5.0) * 6.28, r = length(p) / (0.30 + 0.16 * h2(id + 2.0)), lobe = 0.62 + 0.38 * abs(cos(a * 1.5)); float in_ = smoothstep(lobe, lobe - 0.10, r); if (in_ > 0.0) { float mark = smoothstep(0.08, 0.0, abs(r - 0.52)); col = mix(col, mix(vec3(0.075, 0.150, 0.032), vec3(0.34, 0.42, 0.19), mark * 0.6) * (0.75 + 0.5 * r) * (0.8 + 0.4 * h2(id + 7.0)), in_); leaf = max(leaf, in_); } }
    gl_FragColor = pack(col, 0.30 + 0.35 * cushion * (1.0 - bare) + 0.12 * fuzz + 0.35 * leaf);`,
  // Last year's oak leaves on dark earth, with twigs among them.
  litter: /* glsl */ `
    float fuzz = fbm(vUv * 80.0, vec2(80.0), 4); vec3 col = vec3(0.070, 0.044, 0.026) * (1.0 + 1.6 * fuzz); float high = 0.12 + 0.12 * fuzz;
    for (int n = 0; n < 4; n++) { float N = 5.0; vec2 k = vUv * N + vec2(float(n) * 0.37, float(n) * 0.71), i = floor(k); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 o = i + vec2(x, y), id = mod(o, N) + float(n) * 17.0; vec2 p = k - o - vec2(h2(id), h2(id + 9.1)); float a = h2(id + 5.0) * 6.28; p = vec2(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a)); float L = 0.72 + 0.25 * h2(id + 2.0), t = p.x / L + 0.5; if (t < 0.0 || t > 1.0) continue;
      float w = 0.20 * pow(sin(3.14159 * pow(t, 0.75)), 0.8) * (1.0 + 0.26 * cos(t * 23.0)), in_ = smoothstep(w, w - 0.02, abs(p.y)); if (in_ <= 0.0) continue; float rib = smoothstep(0.016, 0.004, abs(p.y)), side = smoothstep(0.35, 0.5, abs(fract(t * 4.8 - abs(p.y) * 2.4) - 0.5)); vec3 tone = mix(vec3(0.24, 0.125, 0.045), vec3(0.42, 0.27, 0.11), h2(id + 11.0)); tone = mix(tone, vec3(0.30, 0.10, 0.035), step(0.75, h2(id + 4.0))); col = mix(col, tone * (0.78 + 0.30 * side + 0.5 * fuzz) * (1.0 - 0.3 * rib), in_); high = mix(high, 0.30 + 0.14 * float(n) + 0.9 * abs(p.y) + 0.05 * side, in_); } }
    gl_FragColor = pack(col, high);`,
  // The bank and the bed of the pond.
  mud: /* glsl */ `
    float broad = fbm(vUv * 5.0, vec2(5.0), 5), fuzz = fbm(vUv * 70.0, vec2(70.0), 3); vec3 c = cells(vUv * 13.0 + broad * 0.6, vec2(13.0)), g = cells(vUv * 38.0, vec2(38.0)); float stone = smoothstep(0.46, 0.30, c.x) * step(0.45, c.z), grit = smoothstep(0.35, 0.18, g.x) * step(0.4, g.z);
    vec3 col = vec3(0.115, 0.082, 0.050) * (1.0 + 0.8 * broad + 0.7 * fuzz); col = mix(col, mix(vec3(0.24, 0.20, 0.16), vec3(0.36, 0.33, 0.28), h1(c.z * 91.0)) * (0.85 + 0.6 * fuzz), stone); col = mix(col, vec3(0.30, 0.25, 0.18) * (0.7 + 0.6 * g.z), grit * (1.0 - stone));
    gl_FragColor = pack(col, 0.25 + 0.55 * stone * (1.0 - c.x) + 0.16 * grit + 0.14 * fuzz);`,
};

const quad = new THREE.PlaneGeometry(2, 2), VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
let easel = null;
const painters = () => (easel ??= new THREE.Scene().add(...NAMES.map((name) => new THREE.Mesh(quad, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `${NOISE}\nvoid main() { ${PAINT[name]} }`, depthTest: false, depthWrite: false })))));

export function skinsOf(renderer, side) {
  const stack = new THREE.WebGLArrayRenderTarget(side, side, NAMES.length, { depthBuffer: false });
  Object.assign(stack.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) });
  return stack;
}
// One of them a step, for whoever cannot wait.
export function* strokes(renderer, stack) {
  const { texture } = stack, gl = renderer.getContext(), quads = painters().children;
  for (let i = 0; i < NAMES.length; i++) {
    const was = renderer.getRenderTarget(); quads.forEach((q, k) => { q.visible = k === i; }); renderer.setRenderTarget(stack, i); renderer.render(easel, flat); for (const q of quads) q.visible = true;
    renderer.setRenderTarget(was); yield;
  }
  renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); renderer.state.unbindTexture();
}
export const brushes = () => [...painters().children.map((q) => q.material), LEAVES];

// ---- leaves ----

// The sheet: sprays of oak and birch side by side, then a strand of willow and a pad for the pond, from corner to corner.
export const CELL = { oak: [0, 0, 0.375, 1], birch: [0.375, 0, 0.75, 1], willow: [0.75, 0, 0.875, 1], bare: [0.875, 0, 1, 1] };
const WIDE = 2.6667;   // the sheet is this much wider than high

// One leaf is a sheet of a few faces, folded along its rib and bent down at the tip. aLeaf: across -1 to 1, along 0 to 1,
// kind, and a number of its own.
function sprays() {
  const r = rng(52), pos = [], own = [], index = [], at = (cell, x, y) => { const [a, , b] = CELL[cell]; return [(a + (b - a) * x) * 2 - 1, y * 2 - 1]; };
  const leaf = (cell, x, y, angle, long, wide, kind, deep, roll = 0) => {
    const [px, py] = at(cell, x, y), [a, , b] = CELL[cell], sx = cell === 'willow' ? 1 / WIDE : (b - a), base = pos.length / 3, seed = r(), c = Math.cos(angle), s = Math.sin(angle), n = 6;
    for (let j = 0; j <= n; j++) for (let i = -1; i <= 1; i++) { const t = j / n, u = i * wide * Math.cos(roll), v = t * long, droop = 1 - 0.10 * t * t; pos.push(px + (c * v * droop - s * u) * 2 * sx, py + (s * v * droop + c * u) * 2, deep + Math.abs(i) * 0.012 * Math.cos(roll) - t * t * 0.02); own.push(i, t, kind, seed); }
    for (let j = 0; j < n; j++) for (let i = 0; i < 2; i++) { const q = base + j * 3 + i; index.push(q, q + 1, q + 4, q, q + 4, q + 3); }
  };
  const twig = (cell, points, w) => { const base = pos.length / 3; points.forEach(([x, y], i) => { const [px, py] = at(cell, x, y), t = i / (points.length - 1); for (const s of [-1, 1]) { pos.push(px + s * w * (1 - 0.7 * t), py, -0.12); own.push(s, t, 9, 0.5); } }); for (let i = 0; i < points.length - 1; i++) { const q = base + i * 2; index.push(q, q + 1, q + 3, q, q + 3, q + 2); } };
  // Oak leaves crowd at the ends of their twigs.
  twig('oak', [[0.5, 0.04], [0.49, 0.3], [0.51, 0.55], [0.5, 0.7]], 0.008); for (const [x0, y0, a] of [[0.49, 0.28, 2.5], [0.5, 0.38, 0.6], [0.505, 0.52, 2.2]]) twig('oak', [[x0, y0], [x0 + Math.cos(a) * 0.16, y0 + Math.sin(a) * 0.12]], 0.005);
  for (const [cx, cy, n, spread] of [[0.50, 0.66, 11, 1.55], [0.33, 0.40, 8, 1.3], [0.66, 0.46, 8, 1.3], [0.34, 0.60, 6, 1.4], [0.52, 0.30, 5, 2.2], [0.68, 0.68, 6, 1.2], [0.30, 0.78, 4, 1.2]]) for (let i = 0; i < n; i++) { const a = Math.PI / 2 + (cx - 0.5) * -2.4 + ((i + 0.5) / n - 0.5) * 2 * spread + r.range(-0.2, 0.2), l = r.range(0.20, 0.30); leaf('oak', cx + r.range(-0.03, 0.03), cy + r.range(-0.03, 0.03), a, Math.min(l, 0.28), l * r.range(0.27, 0.34), 0, r.range(-0.5, 0.3), r.range(-0.9, 0.9)); }
  // Birch leaves hang loose along thin twigs.
  for (const x0 of [0.28, 0.5, 0.72]) { twig('birch', [[0.5, 0.98], [x0 * 0.6 + 0.2, 0.6], [x0, 0.08]], 0.005); for (let i = 0; i < 17; i++) { const t = (i + 0.5) / 17, x = 0.5 + (x0 - 0.5) * t ** 0.8, y = 0.96 - 0.86 * t; leaf('birch', x + r.range(-0.05, 0.05), y, -Math.PI / 2 + (i % 2 ? 1 : -1) * r.range(0.4, 1.3), r.range(0.10, 0.145), r.range(0.040, 0.056), 1, r.range(-0.5, 0.3), r.range(-1.0, 1.0)); } }
  // A strand of willow: narrow leaves down both sides of a string.
  twig('willow', [[0.5, 1], [0.47, 0.6], [0.52, 0.3], [0.5, 0.02]], 0.004); for (let i = 0; i < 62; i++) { const t = (i + 0.5) / 62; leaf('willow', 0.5 + 0.03 * Math.sin(t * 9), 1 - t * 0.98, -Math.PI / 2 + (i % 2 ? 1 : -1) * r.range(0.25, 0.75), Math.min(r.range(0.075, 0.11), Math.max(0.03, 0.99 - t)), r.range(0.010, 0.015), 2, r.range(-0.4, 0.3), r.range(-0.8, 0.8)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(own, 4)); g.setIndex(index);
  return g;
}

// R brightness, G how yellow, B how thin it is there, A its outline.
const LEAVES = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: 'attribute vec4 aLeaf; varying vec4 vLeaf; varying float vDeep; void main() { vLeaf = aLeaf; vDeep = position.z; gl_Position = vec4(position.xy, -position.z * 0.5, 1.0); }',
  fragmentShader: /* glsl */ `
    varying vec4 vLeaf; varying float vDeep; float h1(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
    void main() {
      float u = vLeaf.x, t = vLeaf.y, kind = vLeaf.z, seed = fract(vLeaf.w * 7.31), w;
      if (kind > 8.5) { gl_FragColor = vec4(0.22 + 0.10 * u, 0.9, 0.0, 1.0); return; }
      if (kind < 0.5) w = (0.16 + 0.84 * pow(sin(3.14159 * pow(t, 0.80) * 0.98), 0.85)) * (0.80 + 0.20 * cos(t * 28.0 + seed * 2.0)) * smoothstep(0.0, 0.10, t); else if (kind < 1.5) w = pow(sin(3.14159 * pow(t * 0.97, 0.62)), 0.9) * (0.94 + 0.06 * sin(t * 90.0)) * smoothstep(0.04, 0.16, t); else w = pow(sin(3.14159 * pow(t, 0.7)), 0.8);
      float stalk = step(t, kind < 0.5 ? 0.10 : 0.16) * step(abs(u), 0.05); if (abs(u) > w && stalk < 0.5) discard;
      float rib = smoothstep(0.07, 0.02, abs(u)), ways = kind < 0.5 ? 4.6 : 7.0, side = smoothstep(0.40, 0.49, abs(fract(t * ways - abs(u) * 0.75) - 0.5)) * step(abs(u), w * 0.95), rim = smoothstep(0.16, 0.0, w - abs(u)), fold = u > 0.0 ? 1.08 : 0.88;
      float bright = (0.62 + 0.30 * seed) * fold * (1.0 - 0.16 * rim) + 0.16 * rib + 0.08 * side; bright *= 0.74 + 0.36 * smoothstep(-0.5, 0.3, vDeep);
      gl_FragColor = vec4(bright, 0.30 + 0.5 * h1(seed * 77.0) + 0.25 * rib, 0.85 - 0.55 * rib - 0.28 * side, 1.0);
    }`,
});
let sheetScene = null;
const leafScene = () => (sheetScene ??= new THREE.Scene().add(Object.assign(new THREE.Mesh(sprays(), LEAVES), { frustumCulled: false })));

export function drawLeaves(renderer, high) {
  const wide = Math.round(high * WIDE), was = renderer.getRenderTarget(), t = new THREE.WebGLRenderTarget(wide, high, { depthBuffer: true, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }), colour = new THREE.Color(), alpha = renderer.getClearAlpha(); renderer.getClearColor(colour);
  // Between the leaves the sheet is leaf coloured too, so that nothing pale bleeds in from the edges.
  renderer.setRenderTarget(t); renderer.setClearColor(new THREE.Color().setRGB(0.55, 0.5, 0.5, THREE.LinearSRGBColorSpace), 0); renderer.clear(); renderer.render(leafScene(), flat); renderer.setClearColor(colour, alpha); renderer.setRenderTarget(was);
  return t;
}

export const readyPaint = (renderer) => Promise.all([readied(renderer, painters(), flat), readied(renderer, leafScene(), flat)]);
