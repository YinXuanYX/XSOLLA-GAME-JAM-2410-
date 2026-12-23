import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOS } from '../../../render/atmosphere.js';
import { lightTexture } from '../../../render/light.js';
import { noise3 } from '../../../core/noise.js';
import { AIR } from '../lagoon/paint.js';
import { crude } from '../lagoon/sdf.js';
import { paint } from './craft.js';
import { chunk } from './land.js';
import { rock } from './rock.js';
import { made } from '../../../core/made.js';

// Low and Ultra Low. Light, haze and the colours of the beds are worked out per corner, and the one texture read lays
// the bands of the stone over them. Land further off than NEAR comes from one merged, crude copy.
export const NEAR = 250;
export const PLUG = { uSince: { value: -1 }, uStrain: { value: 0 } };

// Each sets `dark` and `pale`, the two colours a texel lies between, from `p`, `n` and `color`.
const TINTS = {
  sandstone: /* glsl */ `
    float over = smoothstep(117.0, 121.0, p.y), beds = max(smoothstep(62.0, 44.0, high), over * smoothstep(176.0, 150.0, high)) * (1.0 - color.a), cap = max(smoothstep(101.0, 114.0, high) * (1.0 - over), smoothstep(226.0, 238.0, high) * 0.8) * (1.0 - color.a);
    dark = mix(mix(vec3(0.400, 0.135, 0.052), vec3(0.255, 0.076, 0.036), beds), vec3(0.500, 0.290, 0.170), cap * 0.75);
    pale = mix(mix(vec3(0.700, 0.350, 0.170), vec3(0.500, 0.215, 0.110), beds), vec3(0.800, 0.620, 0.440), cap * 0.75);
    // Varnish hangs down the walls in curtains.
    vec3 even = (dark + pale) * 0.5; dark = mix(dark, even, color.a * 0.5); pale = mix(pale, even, color.a * 0.5);
    float side = p.x * 0.71 + p.z * 0.70, hang = smoothstep(0.62, 0.95, 0.5 + 0.28 * sin(side * 0.17 + 2.6 * sin(side * 0.041)) + 0.30 * sin(side * 0.47)) * (1.0 - smoothstep(0.3, 0.7, abs(n.y))) * (1.0 - color.a) * (1.0 - beds * 0.5);
    dark = mix(dark, vec3(0.085, 0.045, 0.040), hang * 0.75); pale = mix(pale, vec3(0.185, 0.090, 0.066), hang * 0.68);
    float sand = smoothstep(0.80, 0.94, n.y); dark = mix(dark, vec3(0.520, 0.270, 0.140), sand); pale = mix(pale, vec3(0.700, 0.420, 0.240), sand);`,
  concrete: /* glsl */ `
    float stuff = color.a * 255.0, run = 0.5 + 0.5 * sin(p.x * 0.41 + 2.0 * sin(p.x * 0.093)); dark = mix(vec3(0.290, 0.265, 0.232), vec3(0.375, 0.350, 0.312), run); pale = vec3(0.445, 0.418, 0.372);
    if (stuff > 15.0) { dark = vec3(0.330, 0.298, 0.255); pale = vec3(0.390, 0.355, 0.305); } if (stuff > 45.0) { dark = vec3(0.10, 0.13, 0.12); pale = vec3(0.17, 0.17, 0.14); } if (stuff > 90.0) { dark = pale = vec3(0.03); } if (stuff > 150.0) { dark = pale = vec3(1.6, 1.0, 0.5); }`,
  paint: 'dark = color.rgb * color.rgb * 0.86; pale = color.rgb * color.rgb * 1.10;',
};
const FLY = /* glsl */ `
  attribute vec4 aHeart, aFly; uniform float uSince;
  vec3 spin(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }`;

const built = new Map();
export function plain(tint, flat, { fly = false, hold = false, silk = false } = {}) {
  const key = [tint, flat, fly, hold, silk].join();
  if (built.has(key)) return built.get(key);
  const baked = tint !== 'paint';
  const m = new THREE.ShaderMaterial({
    side: silk ? THREE.DoubleSide : THREE.FrontSide, uniforms: { ...ATMOS, ...(fly ? PLUG : {}), tDetail: { get value() { return lightTexture(); } } },
    vertexShader: /* glsl */ `
      attribute vec4 color; ${hold ? 'attribute vec4 aHold;' : ''} uniform vec3 uSunCol, uFillSky, uFillGround; ${AIR} ${fly ? FLY : ''}
      varying vec3 vDark, vPale; varying vec4 vAir; varying vec2 vTex;
      void main() {
        ${hold ? `if (aHold.w > 0.0 && distance(cameraPosition, aHold.xyz) - aHold.w < ${NEAR.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }` : ''}
        vec4 p = vec4(position, 1.0); vec3 n = normal;
        ${fly ? 'float age = max(0.0, uSince - aHeart.w); vec3 axis = normalize(aFly.zxy + 0.01); p.xyz = aHeart.xyz + spin(position - aHeart.xyz, axis, aFly.w * age) + aFly.xyz * age + vec3(0.0, -11.0 * age * age, 0.0); n = spin(n, axis, aFly.w * age);' : ''}
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        p = modelMatrix * p; n = normalize(mat3(modelMatrix) * n);
        float high = p.y + p.x * 0.016 - p.z * 0.009 + 2.6 * sin(p.x * 0.019 + 1.7 * sin(p.z * 0.013)); vec3 dark, pale;
        ${TINTS[tint]}
        float face = max(0.0, dot(n, uSunDir)), open = ${baked ? 'color.r' : '0.9'}, lit = ${baked ? 'color.g' : '1.0'};
        vec3 light = mix(uFillGround, uFillSky, n.y * 0.5 + 0.5) * ${tint === 'sandstone' ? 'mix(vec3(1.0), vec3(1.25, 0.72, 0.50), color.a) * ' : ''}mix(0.16, 1.0, open) + uSunCol * 0.315 * face * lit${baked ? ` + uSunCol * vec3(1.0, 0.52, 0.28) * color.b * ${tint === 'sandstone' ? 'mix(0.85, 1.75, color.a)' : '0.5'}` : ''}${silk ? ' + uSunCol * 0.13 * max(0.0, -dot(n, uSunDir))' : ''};
        vDark = dark * light; vPale = pale * light; vAir = air(p.xyz);
        vTex = ${tint === 'concrete' ? 'vec2(p.y * 0.0075, p.x * 0.047 + p.z * 0.021)' : 'vec2((p.x * 0.71 + p.z * 0.70) * 0.0046, high * 0.051)'};
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDark, vPale; varying vec4 vAir; varying vec2 vTex; uniform sampler2D tDetail;
      void main() {
        ${flat || !baked ? 'vec3 c = (vDark + vPale) * 0.5;' : 'vec4 g = texture2D(tDetail, vTex); vec3 c = mix(vDark, vPale, smoothstep(0.30, 0.74, g.a * 0.72 + g.r * 0.32)) * (0.80 + 0.40 * g.b);'}
        gl_FragColor = vec4(c * vAir.a + vAir.rgb, 1.0);
      }`,
  });
  built.set(key, m);
  return m;
}

// The open lake: a dark mirror near by, the colour of the sky's edge far out.
let open = null;
export const openWater = () => (open ??= new THREE.ShaderMaterial({
  uniforms: { ...ATMOS },
  vertexShader: `${AIR} varying vec3 vP; varying vec4 vAir; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vAir = air(p.xyz); gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: /* glsl */ `
    varying vec3 vP; varying vec4 vAir; uniform vec3 uHorizon, uMid, uSunDir, uSunCol;
    void main() {
      vec3 d = normalize(vP - cameraPosition); float f = 0.04 + 0.66 * pow(1.0 - max(-d.y, 0.0), 6.0), g = pow(max(dot(vec3(d.x, -d.y, d.z), uSunDir), 0.0), 60.0);
      gl_FragColor = vec4((mix(vec3(0.020, 0.115, 0.108), mix(uHorizon, uMid, 0.55), f) + uSunCol * g * 0.10) * vAir.a + vAir.rgb, 1.0);
    }`,
}));

function landBlocks(level, far) {
  const groups = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), normal = new THREE.Matrix3();
  const put = (g, matrix, sphere) => {
    const [x, y, z] = sphere ? sphere.center.toArray() : v.setFromMatrixPosition(matrix).toArray(), key = sphere ? `${x < -30 ? 'a' : 'b'}${Math.floor(z / 700)}` : `far${Math.floor((Math.atan2(x, z) / Math.PI + 1) * 2)}`;
    if (!groups.has(key)) groups.set(key, { pos: [], nor: [], col: [], hold: [], idx: [] });
    const out = groups.get(key), base = out.pos.length / 3, { position: p, normal: q, color: c } = g.attributes, mark = sphere ? [x, y, z, sphere.radius] : [0, 0, 0, 0];
    normal.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(matrix); n.fromBufferAttribute(q, i).applyMatrix3(normal).normalize(); out.pos.push(v.x, v.y, v.z); out.nor.push(n.x * 127, n.y * 127, n.z * 127, 0); for (let k = 0; k < 4; k++) out.col.push(c.array[i * 4 + k]); out.hold.push(...mark); }
    for (let i = 0; i < g.index.count; i++) out.idx.push(base + g.index.getX(i));
  };
  for (const { prefab: p, matrix, item } of level.placements) {
    const land = /^(gorge|wash)(\d+)$/.exec(p.name);
    if (land) put(chunk(land[1], Number(land[2]), 4), matrix, item.sphere);
    else if (p.meshes[0]?.kind === 'sandstone') put(coarse(p, 9), matrix, item.sphere);
  }
  for (const { prefab: p, matrix } of far) put(coarse(p, 16), matrix, null);
  return [...groups.values()].map((g) => {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(g.nor), 4, true)); b.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(g.col), 4, true)); b.setAttribute('aHold', new THREE.Float32BufferAttribute(g.hold, 4)); b.setIndex(g.idx);
    b.computeBoundingSphere();
    return b;
  });
}

// Every place the player can see but not reach, in a few pieces.
export class LiteLand {
  constructor(level, far) {
    this.root = new THREE.Group();
    this.owned = made('canyon lite', () => landBlocks(level, far));
    this.meshes = this.owned.map((g) => { const mesh = new THREE.Mesh(g, plain('sandstone', false, { hold: true })); mesh.matrixAutoUpdate = false; this.root.add(mesh); return mesh; });
  }

  setQuality(q) { for (const mesh of this.meshes) mesh.material = plain('sandstone', q.flat, { hold: true }); }
  dispose() { for (const g of this.owned) g.dispose(); }
}

// A stone averaged over big boxes. The carver's tool wants two numbers per corner, which here are light and thrown light.
const simple = new Map();
function coarse(p, box) {
  const key = p.name + box;
  if (simple.has(key)) return simple.get(key);
  const g = p.geometry.clone(), c = g.attributes.color, uv = new Float32Array(c.count * 2);
  for (let i = 0; i < c.count; i++) { uv[i * 2] = c.getX(i); uv[i * 2 + 1] = c.getZ(i); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const out = crude(g, box), u = out.attributes.uv, colour = new Uint8Array(u.count * 4);
  for (let i = 0; i < u.count; i++) colour.set([u.getX(i) * 255, 255, u.getY(i) * 255, 0], i * 4);
  out.setAttribute('color', new THREE.BufferAttribute(colour, 4, true)); out.deleteAttribute('uv');
  simple.set(key, out);
  return out;
}

// Plants as solid lumps, light on top and dark below.
const lump = (seed, x, y, z, r, [a, b, c]) => {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = r * (0.92 + 0.35 * noise3(p.getX(i) * 2 + seed, p.getY(i) * 2, p.getZ(i) * 2)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.74, p.getZ(i) * k); }
  g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getY(i) + r * 0.3, p.getZ(i)); n.setXYZ(i, p.getX(i) / l, (p.getY(i) + r * 0.3) / l, p.getZ(i) / l); }
  return paint(g.translate(x, y, z), (px, py) => { const k = 0.62 + 0.55 * Math.max(0, Math.min(1, (py - y) / r + 0.5)); return [a * k, b * k, c * k]; });
};
const GOLD = [0.62, 0.38, 0.04], SAGE = [0.27, 0.27, 0.15], OLIVE = [0.17, 0.19, 0.07];
const tree = (seed) => mergeGeometries([paint(new THREE.CylinderGeometry(0.22, 0.42, 6.5, 5, 1, true).translate(0, 3.2, 0), [0.24, 0.17, 0.11]), lump(seed, 0, 8.2, 0, 3.6, GOLD), lump(seed + 3, 2.1, 7.2, 0.8, 2.4, GOLD), lump(seed + 5, -1.6, 7.0, -1.5, 2.5, GOLD)]);
// One shape for each sort of thing, so a whole canyon of them is three draws.
export const PLANTS = { tree: () => tree(1), bush: () => mergeGeometries([lump(3, 0, 0.5, 0, 1.35, SAGE), lump(8, 0.9, 0.3, 0.5, 0.9, OLIVE)]) }, ROCK = { rock: () => rock(3, 1) };
export const sorted = (list, name) => list.map(([kind, e]) => [name ?? (kind.startsWith('tree') ? 'tree' : 'bush'), e]);
