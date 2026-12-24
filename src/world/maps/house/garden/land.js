import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { skins } from './flora.js';
import { SKIN } from './paint.js';
import { LAWN, OAK, WATER, WILLOW, YARD, depthAt, landAt } from './plan.js';
import { lit } from './shade.js';

// The ground and the pond.
const TILE = 4;
// The ground in tiles. Beyond the garden it runs on, flat and coarse. `rough` is all of it in one sheet with every second
// corner left out, which is enough for Low.
const ground = () => made('garden ground', () => {
  const [x0, z0] = YARD.min, [x1, z1] = YARD.max, tiles = [], coarse = { at: [], up: [], index: [] }, sheet = (ax, az, bx, bz, w, h) => {
    const pos = [], index = []; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const x = ax + ((bx - ax) * i) / w, z = az + ((bz - az) * j) / h; pos.push(x, landAt(x, z), z); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i; index.push(a, a + w + 1, a + 1, a + 1, a + w + 1, a + w + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); g.computeBoundingSphere(); const base = coarse.at.length / 3, n = w / 2 + 1, { normal } = g.attributes;
    for (let j = 0; j <= h; j += 2) for (let i = 0; i <= w; i += 2) { const a = j * (w + 1) + i; coarse.at.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]); coarse.up.push(normal.getX(a), normal.getY(a), normal.getZ(a)); if (i < w && j < h) { const c = base + (j / 2) * n + i / 2; coarse.index.push(c, c + n, c + 1, c + 1, c + n, c + n + 1); } }
    return g;
  };
  for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const w = (x1 - x0) / TILE, h = (z1 - z0) / TILE; tiles.push(sheet(x0 + w * i, z0 + h * j, x0 + w * (i + 1), z0 + h * (j + 1), 40, 40)); }
  const far = 2600; for (const [ax, az, bx, bz] of [[x0 - far, z0 - far, x0, z1], [x1, z0 - far, x1 + far, z1], [x0, z0 - far, x1, z0], [x0 - far, z1, -1500, z1 + 900], [-300, z1, x1 + far, z1 + 326]]) tiles.push(sheet(ax, az, bx, bz, 14, 14));
  const rough = new THREE.BufferGeometry(); rough.setAttribute('position', new THREE.Float32BufferAttribute(coarse.at, 3)); rough.setAttribute('normal', new THREE.Float32BufferAttribute(coarse.up, 3)); rough.setIndex(coarse.index); rough.computeBoundingSphere();
  return { tiles, rough };
});

const EARTH = {
  vertex: 'varying vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
  fragment: /* glsl */ `
    precision mediump sampler2DArray; varying vec3 vP, vN; uniform sampler2DArray tSkin;
    vec4 skin(vec2 p, float layer) { return texture(tSkin, vec3(p, layer)); }
    void main() {
      vec3 n = normalize(vN); vec2 at = yardAt(vP.xz), inside = step(abs(at - 0.5), vec2(0.499)); float in_ = inside.x * inside.y; vec4 how = mix(vec4(${LAWN.toFixed(1)}, -500.0, 200.0, 1.0), texture2D(tLie, at), in_); vec2 lightAt = mix(vec2(0.86, 0.9), texture2D(tLand, at).rg, in_);
      float broad = texture2D(tDetail, vP.xz * 0.0019).r, patch_ = texture2D(tDetail, vP.xz * 0.0083 + 0.3).r, tree = min(length(vP.xz - vec2(${OAK.x.toFixed(1)}, ${OAK.z.toFixed(1)})) - 330.0, length(vP.xz - vec2(${WILLOW.x.toFixed(1)}, ${WILLOW.z.toFixed(1)})) - 170.0);
      // Leaves lie under the trees, mud by the water, and the trail is trodden bare here and there.
      float litter = smoothstep(120.0, -120.0, tree + (patch_ - 0.5) * 260.0), mud = smoothstep(-34.0, -4.0, how.g + (patch_ - 0.5) * 26.0), worn = smoothstep(30.0, 10.0, how.b + (patch_ - 0.5) * 40.0) * 0.75;
      vec4 a = skin(vP.xz / 58.0, ${SKIN.lawn}.0), b = skin(vP.xz / 74.0, ${SKIN.litter}.0), c = skin(vP.xz / 66.0, ${SKIN.mud}.0); float kb = smoothstep(0.0, 0.22, litter * 1.3 - 0.35 + (b.a - a.a) * 0.5), kc = smoothstep(0.0, 0.2, max(mud, worn * 0.8) * 1.3 - 0.35 + (c.a - 0.4) * 0.5);
      vec4 t = mix(mix(a, b, kb), c, kc); vec3 col = t.rgb * t.rgb; float high = t.a; col *= 0.72 + 0.62 * broad;
      #ifndef LIGHT
        float dist = length(vP - cameraPosition), e = 0.006, near = smoothstep(420.0, 40.0, dist); vec2 hx = mix(mix(vec2(skin(vP.xz / 58.0 + vec2(e, 0.0), 2.0).a, skin(vP.xz / 58.0 + vec2(0.0, e), 2.0).a) - a.a, vec2(skin(vP.xz / 74.0 + vec2(e, 0.0), 3.0).a, skin(vP.xz / 74.0 + vec2(0.0, e), 3.0).a) - b.a, kb), vec2(skin(vP.xz / 66.0 + vec2(e, 0.0), 4.0).a, skin(vP.xz / 66.0 + vec2(0.0, e), 4.0).a) - c.a, kc); n = normalize(n - vec3(hx.x, 0.0, hx.y) / e * 0.075 * near);
      #endif
      // Wet where the pond laps at it, and dimmer the deeper it lies.
      float wet = smoothstep(-16.0, -2.0, how.g); col *= 1.0 - 0.45 * wet; float under = max(0.0, ${WATER.toFixed(1)} - vP.y);
      vec3 light = SUN_E * max(dot(n, SUN_DIR), 0.0) * lightAt.r * flyShade(vP) + skyLight(n, lightAt.g) * (0.55 + 0.45 * high);
      vec3 c_ = col * light / PI; if (under > 0.0) { vec2 q = vP.xz * 0.020; float w = texture2D(tDetail, q + uTime * vec2(0.010, 0.006)).r, w2 = texture2D(tDetail, q * 1.3 - uTime * vec2(0.007, 0.011)).r, ca = pow(1.0 - abs(w - w2) * 3.2, 5.0); c_ += col * SUN_E * lightAt.r * max(ca, 0.0) * 0.55 * exp(-under * 0.05); c_ *= exp(-under * vec3(0.060, 0.030, 0.036)); }
      gl_FragColor = vec4(air(c_, vP), 1.0);
    }`,
};

// ---- the pond ----

function sheetOfWater() {
  const pos = [], index = [], step = 22, x0 = -1640, z0 = -4960, w = Math.ceil(860 / step), h = Math.ceil(700 / step); for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) pos.push(x0 + i * step, WATER, z0 + j * step);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if ([0, 1].every((a) => [0, 1].every((b) => depthAt(x0 + (i + a) * step, z0 + (j + b) * step) < -14))) continue; const a = j * (w + 1) + i; index.push(a, a + w + 1, a + 1, a + 1, a + w + 1, a + w + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeBoundingSphere(); return g;
}
const POND = {
  vertex: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
  fragment: /* glsl */ `
    varying vec3 vP; uniform samplerCube tRound; uniform float uRound; uniform vec4 uWake[8];
    float swell(vec2 p) { return texture2D(tDetail, p * 0.0042 + uTime * vec2(0.0040, 0.0022)).r * 0.66 + texture2D(tDetail, p * 0.013 - uTime * vec2(0.0085, 0.0046)).r * 0.26 + texture2D(tDetail, p * 0.041 + uTime * vec2(0.014, -0.017)).r * 0.08; }
    void main() {
      vec4 how = texture2D(tLie, yardAt(vP.xz)); float deep = ${WATER.toFixed(1)} - how.r; if (deep < -0.4) discard; vec2 light = texture2D(tLand, yardAt(vP.xz)).rg; vec3 ray = vP - cameraPosition; float dist = length(ray); vec3 v = ray / dist;
      float e = 1.2 + dist * 0.012, h0 = swell(vP.xz); vec2 g = vec2(swell(vP.xz + vec2(e, 0.0)) - h0, swell(vP.xz + vec2(0.0, e)) - h0) / e * 4.4 / (1.0 + dist * 0.006); float foam = 0.0;
      // A breath of wind roughens the pond in patches. Between them it lies as still as glass.
      g *= mix(0.16, 1.0, smoothstep(0.44, 0.66, texture2D(tDetail, vP.xz * 0.0016 + uTime * vec2(0.0042, 0.0018)).r));
      // Rings run out from where somebody has just skimmed the water.
      for (int i = 0; i < 8; i++) { float age = uTime - uWake[i].z; if (uWake[i].w <= 0.0 || age < 0.0 || age > 2.6) continue; vec2 d = vP.xz - uWake[i].xy; float r = length(d), front = age * 26.0, k = exp(-pow((r - front) * 0.22, 2.0)) * exp(-age * 1.5) * uWake[i].w; g += d / max(r, 0.5) * sin((r - front) * 0.9) * k * 0.55; foam += k * smoothstep(0.6, 0.0, age) * 0.7; }
      vec3 n = normalize(vec3(-g.x, 1.0, -g.y)); float facing = max(-dot(v, n), 0.0), fresnel = 0.035 + 0.965 * pow(1.0 - facing, 3.2); vec3 r = reflect(v, n); r.y = abs(r.y);
      #ifdef LIGHT
        vec3 seen = mix(vec3(0.20, 0.25, 0.10), vec3(0.95, 1.05, 1.15), smoothstep(0.05, 0.55, r.y)) + vec3(1.6, 0.95, 0.40) * pow(max(dot(r, SUN_DIR), 0.0), 6.0);
      #else
        // The picture was taken in the middle of the pond, so near things are looked up where they stand.
        vec3 far = r * 520.0 + (vP - vec3(-1290.0, 0.0, -4600.0)) * 0.55; vec3 seen = mix(vec3(0.5, 0.6, 0.6), textureCube(tRound, far * vec3(-1.0, 1.0, 1.0)).rgb, uRound);
      #endif
      float shade = yardSun(vP), spark = pow(max(dot(r, SUN_DIR), 0.0), 420.0) * 26.0 + pow(max(dot(r, SUN_DIR), 0.0), 60.0) * 0.8; vec3 c = seen * fresnel + SUN_E * spark * shade * fresnel * 1.6;
      // The water itself is green with what lives in it. More of it hides more of the bed.
      float murk = 1.0 - exp(-max(deep, 0.0) * 0.055 / max(0.25, facing)); vec3 body = vec3(0.050, 0.092, 0.050) * (SUN_E * light.r * 0.45 + skyLight(vec3(0.0, 1.0, 0.0), light.g)) / PI * 1.6; float a = max(murk * 0.93, fresnel); c += body * murk * (1.0 - fresnel);
      float rim = smoothstep(2.2, 0.0, deep + (h0 - 0.5) * 2.0) * 0.35 + foam; c = mix(c, vec3(0.75, 0.80, 0.78) * (SUN_E * light.r * 0.5 + 2.4) / PI, clamp(rim, 0.0, 0.8)); a = max(a, rim * 0.7) * smoothstep(-0.4, 0.6, deep);
      gl_FragColor = vec4(air(c, vP), a);
    }`,
};

// Pads of water lilies, with a flower on some of them.
function lilies() {
  const out = { pads: [], blooms: [] }; let k = 0;
  for (const [x, z, n, wide] of [[-1470, -4440, 16, 70], [-1290, -4470, 12, 52], [-1420, -4640, 13, 60], [-1190, -4640, 11, 44], [-1160, -4800, 12, 46], [-1330, -4760, 10, 48], [-1255, -4570, 6, 30]]) for (let i = 0; i < n; i++, k++) { const a = i * 2.4 + k, r = wide * Math.sqrt((i + 0.4) / n), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, s = 7 + ((k * 7.3) % 7); if (depthAt(px, pz) < 6) continue; (k % 5 === 2 ? out.blooms : out.pads).push([px, pz, s, a]); if (k % 5 === 2) out.pads.push([px + s * 0.9, pz, s * 0.9, a + 1]); }
  return out;
}

export class Land {
  constructor() {
    this.root = new THREE.Group(); this.fx = new THREE.Group(); this.earth = lit({ ...EARTH, uniforms: skins });
    const { tiles, rough } = ground(), add = (g) => { const mesh = new THREE.Mesh(g, this.earth); mesh.matrixAutoUpdate = false; this.root.add(mesh); return mesh; }; this.tiles = tiles.map(add); this.rough = add(rough);
    this.wakes = Array.from({ length: 8 }, () => new THREE.Vector4()); this.next = 0; this.last = 0;
    this.water = new THREE.Mesh(made('garden water', sheetOfWater), lit({ ...POND, uniforms: { tRound: { value: null }, uRound: { value: 0 }, uWake: { value: this.wakes } }, transparent: true, depthWrite: false })); this.water.matrixAutoUpdate = false; this.water.renderOrder = -3; this.fx.add(this.water);
  }

  setQuality(q) { for (const m of [this.earth, this.water.material]) if (Boolean(m.defines.LIGHT) !== Boolean(q.light)) { if (q.light) m.defines.LIGHT = 1; else delete m.defines.LIGHT; m.needsUpdate = true; } }
  mirror(cube) { this.water.material.uniforms.tRound.value = cube; this.water.material.uniforms.uRound.value = cube ? 1 : 0; }

  // Whoever flies low draws rings on the water.
  update(now, time, flyers) {
    for (const p of flyers) if (p.w > 0 && p.y < WATER + 15 && depthAt(p.x, p.z) > 4 && time - this.last > 0.09) { this.last = time; this.wakes[this.next++ % 8].set(p.x, p.z, time, Math.min(1, (WATER + 16 - p.y) / 9)); }
    if (time < this.last) this.last = time;
  }

  dispose() { for (const t of [...this.tiles, this.rough]) t.geometry.dispose(); this.water.geometry.dispose(); this.water.material.dispose(); this.earth.dispose(); }
}
export { lilies };
