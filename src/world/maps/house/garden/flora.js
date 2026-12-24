import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { noise3, rng } from '../../../../core/noise.js';
import { CELL, SKIN } from './paint.js';
import { LAWN, OAK, YARD, landAt } from './plan.js';
import { lit } from './shade.js';
import { trees } from './trees.js';

// Trunks, limbs and leaves.
const TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const skins = { tSkin: { value: null }, tLeaves: { value: null } };

// ---- bark ----

// Skin over every limb of a tree. aBark: round the limb and along it in widths of the picture, which picture, and how
// mossy it is. Thick wood swells and folds, thin wood only has the picture. Nobody gets close to a tree that is `far`.
function barkOf(tree, { fine = 1, least = 0 } = {}) {
  const far = tree.kind === 'far';
  const pos = [], nor = [], own = [], index = [], birch = tree.kind === 'birch', skin = birch ? SKIN.birch : SKIN.oak; let trunks = 0; const q = V(), t = V(), x = V(), y = V(), n = V();
  for (const [k, l] of tree.limbs.entries()) {
    const top = Math.max(...l.radii); if (top < least) continue;
    const thick = top > 24 && !birch && !far, sides = far ? Math.round(5 + top * 0.08) : Math.max(4, Math.round((thick ? Math.min(64, 12 + top * 0.6) : top > 8 ? 18 : top > 3 ? 9 : 5) * fine)), step = far ? 90 : thick ? (top > 60 ? 9 : 13) / fine : top > 8 ? 16 : 26, curve = new THREE.CatmullRomCurve3(l.points, false, 'centripetal'); curve.arcLengthDivisions = l.points.length * 12;
    const long = curve.getLength(), rows = Math.max(2, Math.ceil(long / step)), wide = birch ? 60 : 74, turns = Math.max(1, Math.round((TAU * top * 0.8) / wide)), base = pos.length / 3; let side = null;
    for (let j = 0; j <= rows; j++) {
      const f = j / rows, g = Math.min(l.radii.length - 1.001, curve.getUtoTmapping(f) * (l.radii.length - 1)), i = Math.floor(g), r0 = l.radii[i] + (l.radii[i + 1] - l.radii[i]) * (g - i);
      curve.getPointAt(f, q); curve.getTangentAt(f, t);
      side ??= Math.abs(t.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0); x.copy(side).addScaledVector(t, -side.dot(t)).normalize(); side.copy(x); y.crossVectors(t, x);
      const low = Math.max(0, 1 - (q.y - LAWN) / 150);
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * TAU, c = Math.cos(a), e = Math.sin(a); n.set(0, 0, 0).addScaledVector(x, c).addScaledVector(y, e);
        // Old wood is never round: it swells and folds, most of all where the roots begin.
        const big = thick ? 1 + 0.055 * noise3(c * 1.7 + k * 9, e * 1.7, f * long * 0.012) + (l.level === 0 ? low ** 1.6 * 0.24 * Math.cos(a * 7 + 1.3 * Math.sin(a * 2)) : 0) : 1, r = r0 * big + (thick ? 1.5 * noise3(c * 6 + k, e * 6, f * long * 0.03) : 0);
        pos.push(q.x + n.x * r, q.y + n.y * r, q.z + n.z * r); nor.push(n.x, n.y, n.z);
        own.push((s / sides) * turns, (f * long) / (wide * 1.5) + k * 0.37, skin, birch ? 0 : THREE.MathUtils.clamp(0.25 + 0.75 * n.y + low * 0.7 + (l.root ? 0.35 : 0), 0, 1) * (top > 6 ? 1 : 0));
      }
    }
    if (l.trunk) trunks = index.length + rows * sides * 6;
    const w = sides + 1; for (let j = 0; j < rows; j++) for (let s = 0; s < sides; s++) { const a = base + j * w + s; index.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aBark', new THREE.Float32BufferAttribute(own, 4)); g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
  if (!far) g.computeVertexNormals();
  // The seam of each limb has to look the same from both sides, so its normals are shared.
  g.computeBoundingSphere(); g.userData.trunks = trunks;
  return g;
}

const BARK = {
  vertex: 'attribute vec4 aBark; varying vec3 vP, vN; varying vec4 vBark; void main() { vP = position; vN = normal; vBark = aBark; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
  fragment: /* glsl */ `
    precision mediump sampler2DArray; varying vec3 vP, vN; varying vec4 vBark; uniform sampler2DArray tSkin;
    void main() {
      vec3 v = normalize(vP - cameraPosition), n = normalize(vN); vec2 uv = vBark.xy; float layer = floor(vBark.z + 0.5); vec4 t = texture(tSkin, vec3(uv, layer)); vec3 col = t.rgb * t.rgb; float high = t.a;
      #ifndef LIGHT
        // Which way the picture runs over the wood, and how steep its furrows are there.
        vec3 px = dFdx(vP), py = dFdy(vP), ry = cross(py, n), rx = cross(n, px); vec2 sx = dFdx(uv), sy = dFdy(uv); float det = dot(px, ry), spot = length(px);
        if (abs(det) > 1e-9) { vec3 du = (ry * sx.x + rx * sy.x) / det, dv = (ry * sx.y + rx * sy.y) / det; float e = max(0.0022, 0.7 * max(length(sx), length(sy))); vec2 h = vec2(texture(tSkin, vec3(uv + vec2(e, 0.0), layer)).a, texture(tSkin, vec3(uv + vec2(0.0, e), layer)).a) - high; n = normalize(n - (du * h.x + dv * h.y) / e * (layer < 0.5 ? 7.0 : 1.6) * smoothstep(3.0, 0.4, spot)); }
        float broad = texture2D(tDetail, vP.xz * 0.004 + vP.y * 0.0023).r, fuzz = texture2D(tDetail, vec2(vP.x + vP.z, vP.y) * 0.11).b;
        float moss = smoothstep(0.42, 0.80, vBark.w * 0.75 + (broad - 0.5) * 0.9 + (high - 0.5) * 0.35 + n.y * 0.18); col = mix(col, mix(vec3(0.045, 0.085, 0.014), vec3(0.17, 0.23, 0.042), fuzz) * (0.7 + 0.6 * high), moss * 0.88);
      #else
        col = mix(col, vec3(0.085, 0.135, 0.028), smoothstep(0.55, 0.95, vBark.w) * 0.75);
      #endif
      float low = smoothstep(${(LAWN + 110).toFixed(1)}, ${LAWN.toFixed(1)}, vP.y), open = mix(0.62, 0.42, low) * (0.35 + 0.65 * smoothstep(0.05, 0.7, high));
      vec3 light = yardLight(vP + normalize(vN) * 1.5, n, open); vec3 c = col * light / PI;
      // Light that grazes the edge of a trunk against the sun.
      float mu = max(dot(v, SUN_DIR), 0.0), rim = pow(1.0 - abs(dot(v, n)), 3.0); c += SUN_E * col * rim * mu * mu * 0.30;
      gl_FragColor = vec4(air(c, vP), 1.0);
    }`,
};

// ---- leaves ----

// A spray is a sheet bent along both ways, so that light runs over it.
function card(n = 2) {
  const pos = [], index = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i / n - 0.5, y = j / n - 0.5; pos.push(x, y, -0.55 * (x * x + y * y)); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; index.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  return { pos, index };
}
function sheets(leaves, cells, n) {
  const g = new THREE.InstancedBufferGeometry(), { pos, index } = card(n), m = leaves.length, at = new Float32Array(m * 4), way = new Int8Array(m * 4), own = new Uint8Array(m * 4);
  leaves.forEach((l, i) => { at.set([l.x, l.y, l.z, l.size], i * 4); way.set([l.out.x * 127, l.out.y * 127, l.out.z * 127, ((l.turn / TAU) * 2 - 1) * 127], i * 4); own.set([l.tone * 255, l.open * 255, cells.indexOf(l.kind ?? 'oak'), (l.tone * 7919) % 255], i * 4); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.setAttribute('iAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('iWay', new THREE.InstancedBufferAttribute(way, 4, true)); g.setAttribute('iOwn', new THREE.InstancedBufferAttribute(own, 4, true)); g.instanceCount = m;
  const box = new THREE.Box3(), p = V(); for (const l of leaves) box.expandByPoint(p.set(l.x, l.y, l.z)); g.boundingSphere = box.expandByScalar(50).getBoundingSphere(new THREE.Sphere()); g.userData.all = m;
  return g;
}
const mixed = (list, seed) => { const r = rng(seed); for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const KINDS = ['oak', 'birch'], corner = (c) => `vec4(${CELL[c].map((x) => x.toFixed(4)).join(', ')})`;

const SWAY = /* glsl */ `vec3 breeze(vec3 p, float k) { float t = uTime; vec2 q = p.xz * 0.0011 + vec2(t * 0.021, t * 0.009); float g = texture2D(tDetail, q).r - 0.42; return vec3(1.0, 0.0, 0.45) * g * k + vec3(sin(t * 2.1 + p.x * 0.09 + p.y * 0.05), sin(t * 2.7 + p.z * 0.11), sin(t * 1.9 + p.y * 0.08)) * k * 0.055; }`;
const LEAF = {
  vertex: /* glsl */ `
    attribute vec4 iAt, iWay, iOwn; varying vec3 vP, vN, vOut; varying vec2 vU; varying vec3 vOwn; uniform float uTime, uGrow; uniform sampler2D tDetail; ${SWAY}
    void main() {
      vec3 out_ = normalize(iWay.xyz), side = normalize(cross(out_, abs(out_.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), up = cross(side, out_); float a = iWay.w * 3.14159, c = cos(a), s = sin(a); vec3 x = side * c + up * s, y = up * c - side * s;
      float size = iAt.w * uGrow; vec3 p = position; vec4 cell = iOwn.z * 255.0 < 0.5 ? ${corner('oak')} : ${corner('birch')}; vU = mix(cell.xy, cell.zw, p.xy + 0.5);
      vP = iAt.xyz + (x * p.x + y * p.y + out_ * p.z) * size; vP += breeze(vP, 5.5) * (0.6 + 0.8 * iOwn.w); vN = normalize(out_ + (x * p.x + y * p.y) * 1.1); vOut = out_; vOwn = vec3(iOwn.x, iOwn.y, iOwn.z * 255.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
    }`,
  fragment: /* glsl */ `
    varying vec3 vP, vN, vOut; varying vec2 vU; varying vec3 vOwn; uniform sampler2D tLeaves;
    void main() {
      vec4 s = texture2D(tLeaves, vU); float a = s.a * (1.0 + 0.35 * clamp(log2(max(length(dFdx(vU)), length(dFdy(vU))) * 1024.0), 0.0, 4.0));
      #ifdef CUT
        if (a < 0.5) discard;
      #else
        a = clamp((a - 0.5) / max(fwidth(a), 0.001) + 0.5, 0.0, 1.0); if (a < 0.03) discard;
      #endif
      vec3 v = normalize(vP - cameraPosition), n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 round_ = normalize(mix(n, normalize(vOut), 0.45));
      vec3 dark = vOwn.z < 0.5 ? vec3(0.050, 0.105, 0.020) : vec3(0.095, 0.165, 0.030), pale = vOwn.z < 0.5 ? vec3(0.150, 0.215, 0.040) : vec3(0.215, 0.275, 0.055); vec3 col = mix(dark, pale, clamp(s.g * 0.7 + (vOwn.x - 0.3) * 0.7, 0.0, 1.0)) * s.r * 1.25; col = mix(col, vec3(0.34, 0.24, 0.05) * s.r, step(0.965, vOwn.x) * 0.7);
      float sun = yardSun(vP + SUN_DIR * 2.0), open = 0.18 + 0.72 * vOwn.y; vec3 c = col * (SUN_E * max(dot(round_, SUN_DIR), 0.0) * sun + skyLight(round_, open)) / PI;
      c += (col * vec3(1.55, 1.55, 0.55) + vec3(0.035, 0.040, 0.0)) * through(v, n, sun) * s.b * 1.15 / PI;
      #ifndef LIGHT
        vec3 h = normalize(SUN_DIR - v); c += SUN_E * sun * 0.018 * pow(max(dot(n, h), 0.0), 26.0) * s.a; c += skyLight(reflect(v, n), open) * 0.010 * pow(1.0 - abs(dot(v, n)), 2.0);
      #endif
      gl_FragColor = vec4(air(c, vP), a);
    }`,
};

// Strands of the willow. Each is a ribbon that arches over from its twig, hangs and swings, more at its end than at its start.
function ribbons(strands) {
  const N = 9, pos = [], index = [], m = strands.length, at = new Float32Array(m * 4), own = new Float32Array(m * 4), g = new THREE.InstancedBufferGeometry(); for (let j = 0; j <= N; j++) for (const x of [-0.5, 0.5]) pos.push(x, (j / N) ** 1.5, 0); for (let j = 0; j < N; j++) { const a = j * 2; index.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  strands.forEach((s, i) => { at.set([s.x, s.y, s.z, s.long], i * 4); own.set([s.wide, s.turn, s.tone, s.out], i * 4); });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.setAttribute('iAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('iOwn', new THREE.InstancedBufferAttribute(own, 4)); g.instanceCount = g.userData.all = m;
  const box = new THREE.Box3(), p = V(); for (const s of strands) { box.expandByPoint(p.set(s.x, s.y, s.z)); box.expandByPoint(p.set(s.x, s.y - s.long, s.z)); } g.boundingSphere = box.expandByScalar(30).getBoundingSphere(new THREE.Sphere());
  return g;
}
const STRAND = {
  vertex: /* glsl */ `
    attribute vec4 iAt, iOwn; varying vec3 vP, vN; varying vec4 vU; uniform float uTime, uGrow; uniform sampler2D tDetail; uniform vec3 uYou; ${SWAY}
    void main() {
      float t = position.y, own = fract(iOwn.z * 17.3), c = cos(iOwn.y), s = sin(iOwn.y), wide = iOwn.x * uGrow * (1.0 - 0.72 * smoothstep(0.82, 1.0, t)) * (0.55 + 0.45 * smoothstep(0.0, 0.12, t)), arch = clamp(t * iAt.w / (iOwn.w * 2.2), 0.0, 1.0); vec3 across = normalize(vec3(-s, 0.0, c) + vec3(c, 0.0, s) * (own - 0.5) * 1.5);
      vP = iAt.xyz + vec3(c, 0.0, s) * iOwn.w * arch * (2.0 - arch) + vec3(0.0, iOwn.w * 0.95 * arch * (2.0 - arch) - iAt.w * t, 0.0);
      vP += breeze(iAt.xyz + vec3(own * 60.0), 34.0) * t * t + vec3(sin(uTime * 0.9 + own * 40.0 - t * 3.0), 0.0, cos(uTime * 0.7 + own * 40.0 - t * 2.4)) * 3.4 * t * t;
      // It parts for whoever flies through.
      vec3 off = vP - uYou; off.y *= 0.35; float near = smoothstep(26.0, 3.0, length(off)); vP.xz += normalize(off.xz + 0.001) * near * 15.0;
      vP += across * position.x * wide; vN = normalize(vec3(c, 0.25 + 1.6 * (1.0 - arch), s)); vU = vec4(position.x + 0.5, t * iAt.w / 92.0, iOwn.z, t); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
    }`,
  fragment: /* glsl */ `
    varying vec3 vP, vN; varying vec4 vU; uniform sampler2D tLeaves;
    void main() {
      vec4 cell = ${corner('willow')}; vec2 u = vec2(mix(cell.x, cell.z, vU.x), 1.0 - vU.y), dx = dFdx(u), dy = dFdy(u); vec4 s = textureGrad(tLeaves, vec2(u.x, fract(u.y)), dx, dy); float a = s.a * (1.0 + 0.4 * clamp(log2(max(length(dx), length(dy)) * 1024.0), 0.0, 4.0));
      #ifdef CUT
        if (a < 0.45) discard;
      #else
        a = clamp((a - 0.45) / max(fwidth(a), 0.001) + 0.5, 0.0, 1.0); if (a < 0.03) discard;
      #endif
      vec3 v = normalize(vP - cameraPosition), n = normalize(vN); if (dot(n, v) > 0.0) n = -n; vec3 col = mix(vec3(0.115, 0.185, 0.045), vec3(0.235, 0.300, 0.075), clamp(s.g * 0.6 + vU.z * 0.5, 0.0, 1.0)) * s.r * 1.2; float sun = yardSun(vP + SUN_DIR * 3.0), open = 0.40 + 0.4 * vU.w;
      vec3 c = col * (SUN_E * max(dot(n, SUN_DIR), 0.0) * sun * 0.8 + skyLight(n, open)) / PI + (col * vec3(1.5, 1.5, 0.6) + vec3(0.03, 0.035, 0.0)) * through(v, n, sun) * s.b * 1.2 / PI; gl_FragColor = vec4(air(c, vP), a);
    }`,
};

// ---- the wood behind the garden ----

// Trees that nobody gets to. Their leaves come in bigger sprays, all of them in one go.
function woods() {
  const r = rng(1201), [ax, az] = YARD.min, [bx, bz] = YARD.max, spots = [], quarters = Array.from({ length: 4 }, () => ({ leaves: [], limbs: [] }));
  const ring = [[ax - 260, bz - 260, ax - 260, az - 150, 9], [ax - 100, az - 260, bx + 100, az - 260, 11], [bx + 330, az - 120, bx + 330, bz - 160, 9], [ax - 900, az - 900, bx + 900, az - 1000, 12], [bx + 1000, az - 700, bx + 900, bz - 500, 7], [ax - 1000, bz - 700, ax - 900, az - 700, 6]];
  for (const [x0, z0, x1, z1, n] of ring) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; spots.push([x0 + (x1 - x0) * t + r.range(-90, 90), z0 + (z1 - z0) * t + r.range(-90, 90), r.range(620, 1180)]); }
  // Two old friends of the oak stand inside the garden, well away from the way.
  spots.push([-1760, -3300, 980], [-60, -3350, 1020], [-2020, -3980, 1080], [130, -3880, 900], [-1880, -2780, 760], [-640, -5130, 900], [-1720, -5180, 960]);
  for (const [x, z, high] of spots) {
    const { leaves, limbs } = quarters[(x > (ax + bx) / 2 ? 1 : 0) + (z > (az + bz) / 2 ? 2 : 0)], y = landAt(Math.min(bx, Math.max(ax, x)), Math.min(bz, Math.max(az, z))) - 6, wide = high * r.range(0.30, 0.42), girth = high * 0.042, tone = r();
    limbs.push({ trunk: true, points: [V(x, y, z), V(x + r.range(-8, 8), y + high * 0.2, z), V(x + r.range(-20, 20), y + high * 0.5, z + r.range(-20, 20)), V(x, y + high * 0.85, z)], radii: [girth * 1.5, girth, girth * 0.7, girth * 0.2], level: 1 });
    for (let i = 0; i < 5; i++) { const a = i * 2.4 + tone * 6, h = high * (0.28 + 0.09 * i); limbs.push({ points: [V(x, y + h, z), V(x + Math.cos(a) * wide * 0.45, y + h + high * 0.10, z + Math.sin(a) * wide * 0.45), V(x + Math.cos(a) * wide * 0.85, y + h + high * 0.16, z + Math.sin(a) * wide * 0.85)], radii: [girth * 0.5, girth * 0.32, girth * 0.1], level: 1 }); }
    // Leaves sit on a handful of big rounds, which is what a crown looks like from afar.
    const heads = Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, t = i / 11; return [x + Math.cos(a) * wide * 0.62 * Math.sqrt(1 - (t * 1.6 - 0.75) ** 2 * 0.7), y + high * (0.36 + 0.52 * t), z + Math.sin(a) * wide * 0.62 * Math.sqrt(1 - (t * 1.6 - 0.75) ** 2 * 0.7), wide * r.range(0.40, 0.58)]; });
    const n = Math.round(300 * (high / 900) ** 1.2);
    for (let i = 0; i < n; i++) { const [hx, hy, hz, hr] = heads[i % 11], u = r.range(-1, 1), a = r() * TAU, s = Math.sqrt(1 - u * u), out = V(Math.cos(a) * s, u * 0.85 + 0.12, Math.sin(a) * s).normalize(), k = hr * r.range(0.72, 1.05); leaves.push({ x: hx + out.x * k, y: hy + out.y * k, z: hz + out.z * k, out, size: r.range(88, 132) * (high / 900), turn: r() * TAU, tone: (tone * 0.6 + r() * 0.4) % 0.96, open: 0.45 + 0.5 * (out.y * 0.5 + 0.5) }); }
  }
  // Trunks go first, which is all that Low draws of them.
  return quarters.map(({ leaves, limbs }) => ({ leaves, tree: { kind: 'far', limbs: limbs.sort((a, b) => Boolean(b.trunk) - Boolean(a.trunk)) } }));
}

// ---- all of it ----

const PARTS = {
  bark: () => trees().map((t) => barkOf(t)), plain: () => trees().map((t) => barkOf(t, { fine: 0.3, least: 2.4 })),
  leaves: () => trees().filter((t) => t.leaves.length).map((t, i) => sheets(mixed(t.leaves.map((l) => ({ ...l, kind: t.kind })), 5 + i), KINDS, 2)),
  strands: () => ribbons(mixed(trees()[1].strands, 9)), far: () => woods().filter(({ leaves }) => leaves.length).map(({ leaves, tree }) => ({ leaves: sheets(mixed(leaves, 3), KINDS, 1), bark: barkOf(tree) })),
};
const part = (name) => made(`garden ${name}`, PARTS[name]);

export class Flora {
  constructor() {
    this.root = new THREE.Group(); this.you = { value: V(0, -999, 0) };
    const grow = () => ({ uGrow: { value: 1 } }), both = { side: THREE.DoubleSide, alphaToCoverage: true };
    this.bark = lit({ ...BARK, uniforms: skins }); this.strand = lit({ ...STRAND, uniforms: { ...skins, ...grow(), uYou: this.you }, ...both }); this.farLeaf = lit({ ...LEAF, uniforms: { ...skins, ...grow() }, ...both });
    const add = (geometry, material) => { const mesh = new THREE.Mesh(geometry, material); mesh.matrixAutoUpdate = false; this.root.add(mesh); return mesh; }, far = part('far');
    this.wood = part('plain').map((g) => Object.assign(add(g, this.bark), { userData: { plain: g, full: null } })); this.farWood = far.map((f) => add(f.bark, this.bark));
    this.crowns = part('leaves').map((g) => add(g, lit({ ...LEAF, uniforms: { ...skins, ...grow() }, ...both }))); this.curtain = add(part('strands'), this.strand); this.far = far.map((f) => add(f.leaves, this.farLeaf));
  }

  get materials() { return [this.bark, this.strand, this.farLeaf, ...this.crowns.map((c) => c.material)]; }

  setQuality(q) {
    this.share = q.light ? (q.flat ? 0.12 : 0.22) : Math.min(1, 0.35 + 0.65 * q.groves);
    this.fine = !q.light; if (this.fine) part('bark').forEach((g, i) => { this.wood[i].userData.full = g; });
    for (const m of this.materials) { const cut = !q.samples; if (Boolean(m.defines.LIGHT) !== Boolean(q.light) || Boolean(m.defines.CUT) !== cut) { for (const [key, on] of [['LIGHT', q.light], ['CUT', cut]]) if (on) m.defines[key] = 1; else delete m.defines[key]; m.needsUpdate = true; } m.alphaToCoverage = !cut && m !== this.bark; }
    for (const m of this.far) this.#thin(m, this.share);
    for (const { geometry: g } of this.farWood) g.setDrawRange(0, q.light ? g.userData.trunks : Infinity);
  }

  // Fewer sprays, each that much bigger. They are in no order, so the first ones make up a whole crown.
  #thin(mesh, share) { const { geometry: g, material: m } = mesh; g.instanceCount = Math.max(1, Math.round(g.userData.all * share)); m.uniforms.uGrow.value = Math.min(1.9, share ** -0.42); }

  // With `still`, all of it, the way the sun sees it.
  update(camera, you, still = false) {
    this.you.value.copy(you);
    // Furrows only show from close by.
    for (const m of this.wood) { const { center, radius } = m.userData.plain.boundingSphere; m.geometry = this.fine && !still && camera.position.distanceTo(center) < radius + 260 ? m.userData.full : m.userData.plain; }
    for (const mesh of [...this.crowns, this.curtain]) { const { center, radius } = mesh.geometry.boundingSphere, far = Math.max(0, camera ? camera.position.distanceTo(center) - radius : 0); this.#thin(mesh, still ? Math.min(1, this.share * 1.5) : this.share * THREE.MathUtils.clamp(1.15 - far / 2300, 0.34, 1)); }
  }

  dispose() { for (const m of this.materials) m.dispose(); for (const o of this.root.children) o.geometry.dispose(); for (const m of this.wood) { m.userData.full?.dispose(); m.userData.plain.dispose(); } }
}
export { OAK };
