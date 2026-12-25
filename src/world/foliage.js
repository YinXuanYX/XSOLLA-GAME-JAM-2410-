import * as THREE from 'three';
import { ATMOS } from '../render/atmosphere.js';
import { SURFACE_GLSL, surface, surfaceUniforms } from '../render/surfaces.js';
import { rng } from '../core/noise.js';
import { scatterPoints } from './prefabs.js';
import { tree, boulder } from './shapes.js';
import { made } from '../core/made.js';

// The soles of the courier, and 1 while they stand in the dressing room, where no blade may hide what they wear.
export const PLAYER_UNIFORM = { value: new Float32Array(4) };

function tuftGeometry(simple = false) {
  const pos = [], bend = [], idx = [], r = rng(5);
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + r() * 0.9, h = r.range(0.62, 1.15), w = r.range(0.035, 0.055), lean = r.range(0.15, 0.5);
    const ox = Math.cos(a) * 0.17 * r(), oz = Math.sin(a) * 0.17 * r(), cx = Math.cos(a), cz = Math.sin(a), base = pos.length / 3;
    for (const [t, width] of [[0, 1], [0.4, 0.85], [0.75, 0.5], [1, 0]]) {
      const y = h * t, out = lean * t * t;
      for (const s of width ? [-1, 1] : [0]) {
        pos.push(ox + cx * out - cz * w * s * width, y, oz + cz * out + cx * w * s * width);
        bend.push(t, b / 5);
      }
    }
    if (simple) idx.push(base, base + 1, base + 6);
    else idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4, base + 3, base + 5, base + 4, base + 4, base + 5, base + 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aBend', new THREE.Float32BufferAttribute(bend, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

const SWAY = /* glsl */ `
vec3 gust(vec3 p, float t) {
  vec2 q = p.xz * 0.011 + vec2(t * 0.05, t * 0.021);
  float g = texture2D(tDetail, q).r, f = texture2D(tDetail, p.xz * 0.06 + t * 0.09).r;
  return vec3(0.75, 0.0, 0.42) * ((g - 0.28) * 1.5 + (f - 0.5) * 0.55);
}`;

function grassMaterial() {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surfaceUniforms, ATMOS, { uPlayer: PLAYER_UNIFORM });
    s.vertexShader = `${SURFACE_GLSL.replace('varying vec3 vW, vWN;', '')}
      uniform vec3 uClock; uniform vec4 uPlayer; attribute vec2 aBend; varying vec3 vTone; varying float vTip;
      ${SWAY}
      ${s.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
        vec4 root = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float gap = distance(root.xyz, cameraPosition), fade = (1.0 - smoothstep(uBlades * 0.65, uBlades + 5.0, gap)) * smoothstep(1.2, 5.0, gap);
        fade *= 1.0 - uPlayer.w * 0.86 * (1.0 - smoothstep(2.0, 6.5, distance(root.xyz, uPlayer.xyz)));
        float id = fract(sin(dot(root.xz, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 transformed = position * (0.7 + 0.75 * id) * fade;
        vec4 tone = texture2D(tDetail, root.xz * 0.011 + 0.37);
        vTone = grassTone(tone, 0.35 + 0.65 * aBend.x) * (0.86 + 0.3 * id);
        vTip = aBend.x;
        float flower = step(0.965, id) * step(0.7, aBend.x) * step(aBend.y, 0.5) * (1.0 - uSnow);
        vTone = mix(vTone, mix(vec3(1.0, 0.86, 0.72), vec3(1.0, 0.36, 0.30), step(0.985, id)), flower);
        vTone = mix(vTone, vec3(0.75, 0.86, 1.0), uSnow * smoothstep(0.35, 1.0, aBend.x) * 0.75);
      `).replace('#include <project_vertex>', /* glsl */ `
        vec4 world = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        float k = aBend.x * aBend.x * fade;
        world.xyz += gust(root.xyz, uClock.x) * k;
        vec3 away = world.xyz - uPlayer.xyz; float push = smoothstep(4.5, 0.6, length(away)) * k;
        world.xyz += normalize(vec3(away.x, 0.05, away.z)) * push * 1.1; world.y -= push * 0.35;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
      `)}`;
    s.vertexShader = s.vertexShader.replace('#include <worldpos_vertex>', 'vec4 worldPosition = world;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTone; varying float vTip;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTone * mix(0.45, 1.12, vTip);')
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        {
          vec3 toEye = normalize(-vAirView * mat3(viewMatrix));
          float through = pow(max(dot(-toEye, uSunDir), 0.0), 3.0);
          reflectedLight.directDiffuse *= 1.0 + through * vTip * 2.6;
        }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'grass';
  return m;
}

export const leafTexture = (needle = false) => made(needle ? 'needles' : 'leaves', () => {
  const n = 128, data = new Uint8Array(n * n * 4), r = rng(needle ? 8 : 3);
  for (let i = 0; i < n * n; i++) { data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 205; }
  const leaves = needle ? 60 : 30;
  for (let i = 0; i < leaves; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (needle ? 0.30 : 0.33), cx = 0.5 + Math.cos(a) * d, cy = 0.5 + Math.sin(a) * d;
    const rot = a + r.range(-0.9, 0.9), len = needle ? r.range(0.13, 0.17) : r.range(0.09, 0.135), wide = needle ? 0.013 : len * r.range(0.42, 0.55), tone = r.range(0.72, 1);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const px = x / n - cx, py = y / n - cy, u = px * Math.cos(rot) + py * Math.sin(rot), v = -px * Math.sin(rot) + py * Math.cos(rot);
      const t = u / len;
      if (Math.abs(t) > 1) continue;
      const edge = wide * (1 - t * t) * (1 - 0.35 * t);
      if (Math.abs(v) < edge) {
        const k = (y * n + x) * 4, vein = Math.abs(v) < 0.006 ? 0.8 : 1;
        data[k] = data[k + 1] = data[k + 2] = 255 * tone * vein;
        data[k + 3] = 255;
      }
    }
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
});

function leafMaterial(needle) {
  const m = new THREE.MeshLambertMaterial({ map: leafTexture(needle), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surfaceUniforms, ATMOS);
    s.vertexShader = `uniform sampler2D tDetail; uniform vec3 uClock; varying float vSeed; ${SWAY}
      ${s.vertexShader.replace('#include <project_vertex>', /* glsl */ `
        vec4 rootW = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vSeed = fract(sin(dot(rootW.xz, vec2(12.9898, 78.233))) * 43758.5453);
        vec4 world = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        world.xyz += gust(world.xyz * 1.6, uClock.x * 1.3) * color.b * 0.55;
        world.xyz += sin(uClock.x * vec3(2.3, 2.9, 2.6) + color.g * 40.0) * 0.045;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = world;')}`;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLeafA, uLeafB; uniform float uSnow; varying float vSeed;')
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 leaf = mix(uLeafA, uLeafB, smoothstep(0.1, 0.95, vColor.g * 0.34 + vSeed * 0.62 + vColor.b * 0.12));
        leaf = mix(leaf, mix(vec3(0.95, 0.42, 0.52), vec3(1.0, 0.86, 0.80), vColor.g), step(0.72, fract(vSeed * 7.3)) * (1.0 - uSnow) * 0.85);
        diffuseColor.rgb *= leaf * vColor.r;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.90, 1.0), uSnow * smoothstep(0.62, 1.02, vColor.r) * 0.85);`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        {
          vec3 toEye = normalize(-vAirView * mat3(viewMatrix));
          float through = pow(max(dot(-toEye, uSunDir), 0.0), 2.5);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * (0.035 + through * 0.24) * vColor.r;
        }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'leaf';
  return m;
}

// The plants of every map, as shapes.
export const plants = () => made('plants', () => ({
  tuft: tuftGeometry(), simpleTuft: tuftGeometry(true),
  trees: { round: [1, 2, 3].map((seed) => tree({ seed, height: 9 + seed * 1.6 })), pine: [4, 5].map((seed) => tree({ seed, height: 12 + seed, style: 'pine' })) },
  small: { round: tree({ seed: 2, height: 12, simple: true }), pine: tree({ seed: 4, height: 16, style: 'pine', simple: true }) },
  rock: boulder({ seed: 5, size: 1 }),
}));

let kit = null;
function shared() {
  if (kit) return kit;
  const leaf = leafMaterial(false), needle = leafMaterial(true);
  const depth = (mat) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: 0.42, side: THREE.DoubleSide });
  kit = {
    ...plants(),
    grass: grassMaterial(), leaf, needle, leafDepth: depth(leaf), needleDepth: depth(needle),
    // three's stock shadow material flips programs between plain and instanced meshes on every draw.
    solidDepth: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }),
  };
  return kit;
}

// Instance matrices are computed once per prefab in local space and shared by every placement.
const instances = (p, name, make) => made(`growth ${p.name}:${name}`, () => {
  const list = make(), array = new Float32Array(list.length * 16);
  list.forEach((m, i) => m.toArray(array, i * 16));
  const buffer = new THREE.InstancedBufferAttribute(array, 16);
  buffer.full = list.full ?? list.length;
  return buffer;
});

// One geometry shell per instance buffer. The vertex data stays shared, but three can then keep
// a vertex array for each pair instead of rebinding every attribute on every draw.
const shells = new Map();
function shell(geometry, attribute) {
  if (!shells.has(attribute)) shells.set(attribute, new Map());
  const byGeometry = shells.get(attribute);
  if (!byGeometry.has(geometry)) {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
    g.setIndex(geometry.index);
    g.boundingSphere = geometry.boundingSphere;
    byGeometry.set(geometry, g);
  }
  return byGeometry.get(geometry);
}

function instanced(source, material, attribute, bounds) {
  const geometry = shell(source, attribute);
  const mesh = new THREE.InstancedMesh(geometry, material, 0);
  mesh.userData.source = source;
  mesh.instanceMatrix = attribute;
  mesh.count = attribute.count;
  mesh.boundingSphere = bounds;
  return mesh;
}

const UP = new THREE.Vector3(0, 1, 0);

// The trees themselves, for a map that plants them where it likes.
export const treeKit = shared;

export function dress(placement, palette) {
  const p = placement.prefab, k = shared(), group = new THREE.Group();
  const bounds = p.geometry.boundingSphere.clone();
  bounds.radius += 12;
  const q = new THREE.Quaternion(), spin = new THREE.Quaternion(), v = new THREE.Vector3();
  const place = (pt, scale, yaw, upright) => {
    q.setFromUnitVectors(UP, upright ? UP : pt.normal);
    q.multiply(spin.setFromAxisAngle(UP, yaw));
    return new THREE.Matrix4().compose(pt.position, q, v.set(scale, scale, scale));
  };

  const grassAttr = instances(p, 'grass', () => {
    const { area } = scatterPoints(p, 0, 1), n = Math.min(17000, Math.round(area * 3.4)), r = rng(21);
    return scatterPoints(p, Math.ceil(n * 1.4), 11, { minUp: 0.76 }).points.map((pt) => place(pt, r.range(0.75, 1.25), r() * 6.3));
  });
  const grass = instanced(k.tuft, k.grass, grassAttr, bounds);
  grass.receiveShadow = true;
  grass.userData.full = Math.round(Math.floor(grassAttr.count / 1.4) * palette.grass);
  grass.userData.simple = shell(k.simpleTuft, grassAttr);
  group.add(grass);

  const style = palette.foliage, variants = k.trees[style];
  variants.forEach((t, i) => {
    const attr = instances(p, `${style}${i}-${palette.treeDensity}`, () => {
      const { area } = scatterPoints(p, 0, 1), r = rng(40 + i), n = Math.round((area / 330) * palette.treeDensity);
      const inner = scatterPoints(p, Math.ceil(n * 1.4) * 3, 60 + i * 7, { minUp: 0.86 }).points;
      const kept = [];
      for (const pt of inner) {
        const edge = Math.hypot(pt.position.x, pt.position.z);
        if (p.name === 'plateau' && (edge < 15 || (pt.position.z < 0 && Math.abs(pt.position.x) < 13))) continue;
        if (kept.length < Math.ceil(n * 1.4) && kept.every((o) => o.position.distanceTo(pt.position) > 5.5)) kept.push(pt);
      }
      const list = kept.map((pt) => place(pt, r.range(0.62, 1.25), r() * 6.3, true));
      list.full = Math.min(n, list.length);
      return list;
    });
    if (!attr.count) return;
    const trunk = instanced(t.trunk, surface('bark', true), attr, bounds);
    const leaves = instanced(t.leaves, style === 'pine' ? k.needle : k.leaf, attr, bounds);
    leaves.customDepthMaterial = style === 'pine' ? k.needleDepth : k.leafDepth;
    trunk.customDepthMaterial = k.solidDepth;
    trunk.castShadow = leaves.castShadow = true;
    trunk.receiveShadow = leaves.receiveShadow = true;
    trunk.userData.simple = k.small[style].trunk;
    leaves.userData.simple = k.small[style].leaves;
    group.add(trunk, leaves);
  });

  const rocks = instances(p, 'rocks', () => {
    const r = rng(77), { area } = scatterPoints(p, 0, 1);
    return scatterPoints(p, Math.round(area / 75), 91, { minUp: 0.6 }).points.map((pt) => place(pt, r() < 0.2 ? r.range(0.9, 2.1) : r.range(0.2, 0.7), r() * 6.3));
  });
  if (rocks.count) {
    const mesh = instanced(k.rock, surface('rock', true), rocks, bounds);
    mesh.customDepthMaterial = k.solidDepth;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    group.userData.rocks = mesh;
  }
  group.userData.grass = grass;
  return group;
}
