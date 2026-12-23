import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { clamp, rng, smoothstep } from '../../../core/noise.js';
import { Glows, LightVolume } from '../skyline/glows.js';
import { CORE } from './hall.js';
import { HUES, M, flood, lampsOf } from './kit.js';
import { PIECES, build } from './pieces.js';
import { ROCKS, crystals, rock } from './rocks.js';
import { BOW, STERN, track } from './route.js';
import { SUN } from './sky.js';
import { made } from '../../../core/made.js';

// The whole map for phones and old laptops. Plates, windows, screens and stone are painted once into a stack of tiles,
// light is worked out once per corner, and each act of the course is a single mesh. A pixel costs one texture read, and
// nothing is sent to the graphics card while you fly.
const N = 512, PLATES = 0, PANES = 1, PANELS = 2, DECKS = 3, GREEBLE = 4, SCREENS = 5, STRIPES = 6, STONE = 7, TILES = 8, SOLID = 15;
// How many metres one tile covers.
const SPAN = [60, 0, 42, 24, 19, 26, 0, 46];
const TILE = { [M.PLATE]: PLATES, [M.WINDOW]: PANES, [M.PANEL]: PANELS, [M.DECK]: DECKS, [M.METAL]: GREEBLE, [M.SCREEN]: SCREENS, [M.HAZARD]: STRIPES, [M.VENT]: STRIPES };

// Plates in rows that wrap round, some cut in two: pixels to the nearest seam, a tone, and how far up the plate.
function courses(cols, rows, r) {
  const W = N / cols, H = N / rows, line = Array.from({ length: rows }, () => ({ shift: Math.floor(r() * N), plates: Array.from({ length: cols }, () => ({ cut: r() < 0.55 ? 0.28 + 0.44 * r() : 1, half: r() < 0.4, tone: [r(), r(), r(), r()] })) })), out = [0, 0, 0];
  return (x, y) => {
    const j = Math.min(rows - 1, Math.floor(y / H)), { shift, plates } = line[j], q = (x + shift) % N, i = Math.min(cols - 1, Math.floor(q / W)), { cut, half, tone } = plates[i];
    let u = q - i * W, v = y - j * H, w = W * cut, h = H, k = 0;
    if (u > w) { u -= w; w = W - w; k = 1; }
    if (half) { h = H / 2; if (v > h) { v -= h; k += 2; } }
    out[0] = Math.min(u, v, w - u, h - v); out[1] = tone[k]; out[2] = v;
    return out;
  };
}

const paint = () => made('space tiles', () => {
  const data = new Uint8Array(N * N * 4 * TILES), grain = detailTexture().image.data, r = rng(77), noise = (x, y, k) => grain[((y & 511) << 11) + ((x & 511) << 2) + k] * 0.00392157, dice = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
  // rgb is light the tile gives off, a is how much of the light that falls on it comes back, up to twice.
  const put = (layer, x, y, a, red = 0, green = 0, blue = 0) => { const i = ((layer * N + y) * N + x) * 4; data[i] = clamp(red, 0, 1) * 255; data[i + 1] = clamp(green, 0, 1) * 255; data[i + 2] = clamp(blue, 0, 1) * 255; data[i + 3] = clamp(a * 0.5, 0, 1) * 255; };
  const hull = courses(4, 7, r), wall = courses(4, 6, r), parts = courses(4, 7, r), floor = Array.from({ length: 16 }, () => r());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // What is stretched has to be mirrored as well, or a seam shows where the tile starts again.
    const mx = x < 256 ? x : 511 - x, my = y < 256 ? y : 511 - y, n = noise(x, y, 0), worn = smoothstep(0.52, 0.78, n * 0.6 + noise(x * 2, my >> 2, 3) * 0.45), fine = 0.90 + 0.20 * noise(x * 3, y * 3, 2);
    // Armour, with a few little lights that tell you how big it is.
    let [e, tone, v] = hull(x, y);
    const cx = Math.floor(x / 26), cy = Math.floor(y / 18), on = dice(cx, cy) > 0.94 && dice(Math.floor(cx / 7), Math.floor(cy / 7) + 40) > 0.3 && x % 26 > 8 && x % 26 < 17 && y % 18 > 7 && y % 18 < 11, cold = dice(cy, cx) > 0.8;
    put(PLATES, x, y, on ? 0.1 : (0.90 + 0.20 * tone) * (1.08 - 0.38 * worn) * fine * (e < 1 ? 0.5 : e < 3 ? 1.14 : 1), on ? (cold ? 0.45 : 1) : 0, on ? (cold ? 0.85 : 0.72) : 0, on ? (cold ? 1 : 0.42) : 0);
    // Sixteen by sixteen windows.
    const px = x >> 5, py = y >> 5, f = (x & 31) / 32, g = (y & 31) / 32, hole = f > 0.16 && f < 0.84 && g > 0.28 && g < 0.76, d = dice(px + 3, py + 7), lit = dice(py, 5) > 0.14 && d < (dice(px >> 2, (py >> 1) + 9) > 0.45 ? 0.76 : 0.16) ? (0.45 + 0.75 * ((d * 13) % 1)) * (0.7 + 0.4 * g) : 0, blue = (d * 29) % 1 > 0.84;
    put(PANES, x, y, hole ? 0.06 : (1.02 - 0.3 * worn) * fine * (g < 0.09 ? 0.6 : 1), hole ? lit * (blue ? 0.42 : 1) : 0, hole ? lit * (blue ? 0.82 : 0.70) : 0, hole ? lit * (blue ? 1 : 0.40) : 0);
    [e, tone, v] = wall(x, y);
    put(PANELS, x, y, (0.92 + 0.16 * tone) * (1.06 - 0.24 * worn) * fine * (e < 1 ? 0.52 : e < 3 ? 1.12 : tone > 0.84 && e > 5 && v % 6 < 2.5 ? 0.42 : 1));
    [e, tone] = parts(x, y);
    put(GREEBLE, x, y, (0.68 + 0.56 * tone) * (1.08 - 0.42 * worn) * fine * (e < 1.5 ? 0.48 : e < 4 ? 1.2 : 1));
    const q = x & 127, w = y & 127, edge = Math.min(q, w, 127 - q, 127 - w), grip = Math.abs((x % 12) - 6) + Math.abs((y % 12) - 6) < 3;
    put(DECKS, x, y, (0.86 + 0.28 * floor[(x >> 7) + (y >> 7) * 4]) * (1.10 - 0.36 * worn) * fine * (edge < 1.5 ? 0.45 : grip ? 1.16 : 1));
    // Four pictures: signs in rows, and a trace between them.
    const quad = (x >> 8) + (y >> 8) * 2, gx = Math.floor(x / 11), gy = Math.floor(y / 12), word = dice(gx, gy) > 0.34 && (gx % 23) / 23 < 0.3 + 0.6 * dice(gy, 3) && x % 11 > 1 && y % 12 > 2 && y % 12 < 9, trace = Math.abs((y & 255) - 128 - 46 * Math.sin(x * 0.0491) * Math.sin(x * 0.1227 + quad)) < 4;
    put(SCREENS, x, y, quad === 1 || quad === 2 ? (trace ? 2 : y % 32 < 1 || x % 32 < 1 ? 0.34 : 0.14) : word ? 1.5 : 0.18);
    put(STRIPES, x, y, (x & 63) < 32 ? 1.05 - 0.3 * worn : 0.10);
    // Stone: pale over dark, pitted, and here and there a seam with something alight in it.
    const big = noise(x, y, 0) * 0.55 + noise(x * 2, y * 2, 0) * 0.45, split = smoothstep(0.46, 0.66, noise(x + 90, y + 40, 0)), pit = 1 - split * 0.55 * smoothstep(0.20, 0.02, noise(x * 2, y * 2, 1)), vein = smoothstep(0.060, 0.0, noise(x, y, 1)) * smoothstep(0.57, 0.66, noise(mx, my, 0)), warm = noise(mx >> 1, my >> 1, 0) > 0.5;
    put(STONE, x, y, (0.42 + 1.15 * smoothstep(0.30, 0.72, big)) * (0.40 + 0.60 * pit) * (0.72 + 0.56 * noise(x * 4, y * 4, 0)), vein * (warm ? 0.8 : 0.05), vein * (warm ? 0.16 : 0.70), vein * (warm ? 0.72 : 0.86));
  }
  const tiles = new THREE.DataArrayTexture(data, N, N, TILES);
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  tiles.minFilter = THREE.LinearMipmapLinearFilter;
  tiles.magFilter = THREE.LinearFilter;
  tiles.generateMipmaps = true;
  tiles.anisotropy = 2;
  tiles.needsUpdate = true;
  return tiles;
});

// Copies and single meshes need different programs, and one material would swap between them all frame long.
const materials = [];
function liteMaterial(copies = false) {
  return materials[Number(copies)] ??= new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tShip: { value: paint() } },
    // aCol: colour with its light, square rooted. Its last number holds the tile, the light of the tile, and whether a
    // pulse runs over it.
    vertexShader: /* glsl */ `
      attribute vec4 aCol; uniform vec3 uClock; varying vec2 vUv; varying vec3 vCol; varying float vTile, vGlow, vSolid;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        p = modelMatrix * p; float a = floor(aCol.a * 255.0 + 0.5), high = floor(a / 16.0), pulse = step(7.5, high);
        vTile = mod(a, 16.0); vSolid = step(14.5, vTile); vTile = min(vTile, ${TILES - 1}.0); vGlow = mod(high, 8.0) * 0.25 * (1.0 - vSolid); vUv = uv;
        vCol = aCol.rgb * aCol.rgb * 2.0 * mix(1.0, 0.45 + 0.85 * pow(1.0 - fract(-p.z / 60.0 - uClock.x * 1.2), 4.0), pulse);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    // What it is drawn into holds eight bits, so a grain too fine to see hides the steps in the dark.
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray tShip; varying vec2 vUv; varying vec3 vCol; varying float vTile, vGlow, vSolid;
      void main() {
        vec4 t = texture(tShip, vec3(vUv, floor(vTile + 0.5))); vec3 c = t.rgb * vGlow + vCol * mix(t.a * 2.0, 1.0, vSolid);
        gl_FragColor = vec4(c + (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 1.0);
      }`,
  });
}

// Grows without copying on every push.
class Bin {
  constructor(size = 4096) { this.pos = new Float32Array(size * 3); this.uv = new Float32Array(size * 2); this.col = new Uint8Array(size * 4); this.index = []; this.n = 0; }

  put(x, y, z, u, v, r, g, b, code) {
    if (this.n * 2 + 2 > this.uv.length) for (const key of ['pos', 'uv', 'col']) { const old = this[key]; this[key] = new old.constructor(old.length * 2); this[key].set(old); }
    const { n } = this, byte = (c) => 255 * Math.sqrt(clamp(c / 2, 0, 1));
    this.pos[n * 3] = x; this.pos[n * 3 + 1] = y; this.pos[n * 3 + 2] = z; this.uv[n * 2] = u; this.uv[n * 2 + 1] = v;
    this.col[n * 4] = byte(r); this.col[n * 4 + 1] = byte(g); this.col[n * 4 + 2] = byte(b); this.col[n * 4 + 3] = code;
    return this.n++;
  }

  quad(a) { this.index.push(a, a + 1, a + 2, a, a + 2, a + 3); }

  geometry() {
    const { n } = this, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(this.index) : Uint16Array.from(this.index), 1));
    g.computeBoundingSphere();
    return g;
  }
}

// ---- light, the same as in surfaces.js, worked out per corner ----

const mix = (a, b, t) => a + (b - a) * t, _a = [0, 0, 0], _b = [0, 0, 0], _l = [0, 0, 0], KEY = [1.95, 1.82, 1.62];
function light(x, y, z, nx, ny, nz, indoor, lampAt) {
  _l[0] = _l[1] = _l[2] = 0;
  if (lampAt) {
    // A lamp lights the side that faces it and not the one behind.
    lampAt(x + nx * 5, y + ny * 5, z + nz * 5, _a); lampAt(x - nx * 9, y - ny * 9, z - nz * 9, _b);
    const front = _a[0] + _a[1] + _a[2], side = 1.55 * smoothstep(0.34, 0.70, front / (front + _b[0] + _b[1] + _b[2] + 0.02));
    for (let i = 0; i < 3; i++) _l[i] = _a[i] * side;
  }
  if (!indoor) {
    const key = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]), back = 0.45 + 0.55 * nz, low = Math.max(0, -ny);
    _l[0] += KEY[0] * key + 0.10 + 0.064 * back + 0.15 * low; _l[1] += KEY[1] * key + 0.12 + 0.132 * back + 0.04 * low; _l[2] += KEY[2] * key + 0.20 + 0.19 * back + 0.13 * low;
    return _l;
  }
  const a = smoothstep(BOW - 300, BOW - 345, z), b = smoothstep(CORE.z + 135, CORE.z + 100, z), k = 0.62 + 0.38 * ny * ny + 0.22 * ny;
  _l[0] += mix(mix(0.112, 0.066, a), 0.112, b) * k; _l[1] += mix(mix(0.120, 0.108, a), 0.070, b) * k; _l[2] += mix(mix(0.140, 0.150, a), 0.158, b) * k;
  const qx = CORE.x - x, qy = clamp(y, CORE.bottom, CORE.top) - y, qz = CORE.z - z, d = qx * qx + qy * qy + qz * qz;
  if (d < 26000) { const s = ((0.25 + 0.75 * Math.max(0, (nx * qx + ny * qy + nz * qz) / Math.sqrt(d + 1e-6))) * 2300 * (1 - d / 26000)) / (d + 600), t = clamp(y / 95, 0, 1); _l[0] += mix(0.62, 0.16, t) * s; _l[1] += mix(0.20, 0.72, t) * s; _l[2] += s; }
  return _l;
}

// Turns the quads of a kit into lit, tiled quads in world space.
const px = new Float64Array(4), py = new Float64Array(4), pz = new Float64Array(4), side = (i, j) => Math.hypot(px[i] - px[j], py[i] - py[j], pz[i] - pz[j]);
function bake(bin, kit, matrix, lampAt) {
  const e = matrix.elements, { pos, nor, uv, mat, col, count } = kit;
  for (let i = 0; i < count; i += 4) {
    const kind = mat[i * 4], seed = mat[i * 4 + 1], w = mat[i * 4 + 2], h = mat[i * 4 + 3], slot = Math.round(col[i * 4 + 3] / 31.875), shines = kind === M.GLOW || kind === M.HOT;
    for (let j = 0; j < 4; j++) { const x = pos[(i + j) * 3], y = pos[(i + j) * 3 + 1], z = pos[(i + j) * 3 + 2]; px[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; py[j] = e[1] * x + e[5] * y + e[9] * z + e[13]; pz[j] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
    // Nobody sees a rail as thin as this on a phone, it only flickers.
    const wide = Math.max(side(0, 1), side(2, 3)), tall = Math.max(side(1, 2), side(3, 0));
    if (Math.min(wide, tall) < (shines ? 0.17 : 0.30) || (!shines && wide * tall < 0.7)) continue;
    let r = col[i * 4] / 255, g = col[i * 4 + 1] / 255, b = col[i * 4 + 2] / 255, tile = TILE[kind] ?? SOLID, su = 1 / (SPAN[tile] || 1), sv = su, ou = seed * 3.7, ov = seed * 5.3, skew = 0, glow = 0, pulse = 0, own = shines;
    if (shines) {
      // Lights stay the colour they are instead of burning out to white.
      const c = slot ? HUES[slot] : [r, g, b], k = Math.min(kind === M.HOT ? w * 0.8 : w, 1.35 / Math.max(...c));
      [r, g, b] = c.map((v) => v * k + 0.05 * k); tile = SOLID; pulse = kind === M.GLOW && seed > 1 && Math.max(...pz) - Math.min(...pz) < 14 ? 8 : 0;
    } else if (kind === M.SCREEN) {
      if (seed < 0) { [r, g, b] = [0.030, 0.050, 0.17]; tile = GREEBLE; su = sv = 1 / SPAN[GREEBLE]; } else { [r, g, b] = HUES[slot]; own = true; }
    } else if (kind === M.WINDOW) { su = 1 / (w * 16); sv = 1 / (Math.abs(h) * 16); ou = Math.floor(seed * 16) / 16; ov = Math.floor(seed * 53) / 16; glow = 5; } else if (kind === M.PLATE) glow = h < 0 ? 0 : 6;
    else if (kind === M.HAZARD) { su = skew = 1 / 19.2; sv = 0; } else if (kind === M.VENT) { su = 0; skew = 1 / 4; sv = 0; }
    const code = tile + 16 * (glow + pulse), first = bin.n;
    for (let j = 0; j < 4; j++) {
      const v = (i + j) * 3, a = nor[v], c = nor[v + 1], d = nor[v + 2], nx = e[0] * a + e[4] * c + e[8] * d, ny = e[1] * a + e[5] * c + e[9] * d, nz = e[2] * a + e[6] * c + e[10] * d, len = Math.hypot(nx, ny, nz) || 1, U = uv[(i + j) * 2], W = uv[(i + j) * 2 + 1];
      const l = own ? null : light(px[j], py[j], pz[j], nx / len, ny / len, nz / len, h < 0, lampAt);
      bin.put(px[j], py[j], pz[j], U * su + W * skew + ou, W * sv + ov, l ? r * l[0] : r, l ? g * l[1] : g, l ? b * l[2] : b, code);
    }
    bin.quad(first);
    if (kind === M.DECK && w > -50) lane(bin, uv, i, w);
  }
}

// The guide lights of the hangar floor: a line either side and arrowheads between them that light up one after another.
function lane(bin, uv, i, mid) {
  const u0 = uv[i * 2], v0 = uv[i * 2 + 1], du = uv[(i + 2) * 2] - u0, dv = uv[(i + 2) * 2 + 1] - v0, along = Math.abs(uv[(i + 1) * 2] - u0) > Math.abs(uv[(i + 3) * 2] - u0) ? 1 : 3, over = 4 - along;
  // From the pattern back to the floor.
  const at = (u, m, c, code) => { const s = (u - u0) / du, t = (mid + m - v0) / dv; bin.put(px[0] + (px[along] - px[0]) * s + (px[over] - px[0]) * t, py[0] + (py[along] - py[0]) * s + (py[over] - py[0]) * t + 0.12, pz[0] + (pz[along] - pz[0]) * s + (pz[over] - pz[0]) * t, 0, 0, ...c, code); };
  const strip = (corners, c, code) => { const n = bin.n; for (const [u, m] of corners) at(u, m, c, code); bin.index.push(n, n + 1, n + 2, n, n + 2, n + 3, n, n + 2, n + 1, n, n + 3, n + 2); };
  for (const e of [-6, 6]) strip([[u0, e - 0.16], [u0 + du, e - 0.16], [u0 + du, e + 0.16], [u0, e + 0.16]], [0.05, 0.62, 0.84], SOLID);
  const lo = Math.min(u0, u0 + du), hi = Math.max(u0, u0 + du);
  for (let u = Math.ceil(lo / 15) * 15; u < hi; u += 15) for (const e of [-1, 1]) strip([[u, 0], [u - 4.4, e * 4.7], [u - 7.6, e * 4.7], [u - 3.2, 0]], [1.15, 0.58, 0.12], SOLID + 128);
}

const _m = new THREE.Vector3(), _n = new THREE.Vector3(), _p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], _q = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], _f = new THREE.Matrix3();
// Rocks are cut into their faces, which catch the light one by one. The pattern lies on whichever side a face looks to.
function bakeRock(bin, geometry, matrix, lampAt, crystal) {
  const { position: p, normal: q } = geometry.attributes, { index } = geometry, n = index?.count ?? p.count;
  _f.getNormalMatrix(matrix);
  for (let t = 0; t < n; t += 3) {
    for (let j = 0; j < 3; j++) { const i = index ? index.getX(t + j) : t + j; _p[j].fromBufferAttribute(p, i).applyMatrix4(matrix); _q[j].fromBufferAttribute(q, i).applyMatrix3(_f).normalize(); }
    _n.subVectors(_p[1], _p[0]).cross(_m.subVectors(_p[2], _p[0])).normalize();
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z), first = bin.n;
    for (let j = 0; j < 3; j++) {
      const { x, y, z } = _p[j];
      if (crystal) { const k = 0.40 + 0.75 * Math.max(0, _n.x * SUN[0] + _n.y * SUN[1] + _n.z * SUN[2]) + 0.35 * Math.abs(_n.y), c = crystal; bin.put(x, y, z, 0, 0, c[0] * k, c[1] * k, c[2] * k, SOLID); continue; }
      _m.copy(_n).multiplyScalar(0.62).addScaledVector(_q[j], 0.5).normalize();
      const l = light(x, y, z, _m.x, _m.y, _m.z, false, lampAt), [u, v] = ax > ay && ax > az ? [z, y] : ay > az ? [x, z] : [x, y];
      bin.put(x, y, z, u / SPAN[STONE], v / SPAN[STONE], 0.195 * l[0], 0.172 * l[1], 0.172 * l[2], STONE + 16 * 5);
    }
    bin.index.push(first, first + 1, first + 2);
  }
}

const _one = new THREE.Matrix4();
// What moves is painted the same way and carried by its matrix.
export function lite(kit) {
  const bin = new Bin(1024);
  bake(bin, kit, _one, null);
  return { geometry: bin.geometry(), material: liteMaterial(true) };
}

// One mesh for each act: three for the way out, one for each half of the hull, three for its inside, two for the way home.
const act = (room, s, z) => (room === 'open' ? `open${s < 420 ? 0 : s < 900 ? 1 : s < 1700 ? 2 : s < 2960 ? 3 : 4}` : room === 'shell' ? `shell${z > -1690 ? 0 : 1}` : `hall${s < 1612 ? 0 : s < 1990 ? 1 : 2}`);
const middle = (kit) => { const c = new THREE.Vector3(); for (let i = 0; i < kit.count * 3; i += 3) { c.x += kit.pos[i]; c.y += kit.pos[i + 1]; c.z += kit.pos[i + 2]; } return c.divideScalar(kit.count); };

function paintActs(level) {
  const kits = new Map(), stones = new Map(), parts = [], lamps = [], halos = [], bins = new Map(), centre = new THREE.Vector3();
  const once = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };
  for (const { name: full, matrix, scale } of level.placements) {
    const name = full.slice(3), room = PIECES[name]?.room ?? 'open', far = track.at(track.project(centre.setFromMatrixPosition(matrix), 0, 0, track.length)).distanceTo(centre);
    if (ROCKS[name]) {
      // The ones that frame the way are finer than the ones behind them.
      const near = far < 80 * scale, s = track.project(centre, 0, 0, track.length);
      parts.push({ room, s, z: centre.z, draw: (bin, at) => { bakeRock(bin, once(stones, `${name}${near}`, () => rock(name, near ? 4 : 3)), matrix, at); if (ROCKS[name].veins && near) bakeRock(bin, once(stones, `${name}*`, () => crystals(name)), matrix, at, Math.sin(centre.x * 0.03 + s * 0.01) > 0 ? [0.08, 0.80, 1.05] : [0.95, 0.24, 0.98]); } });
      continue;
    }
    const kit = once(kits, name, () => build(name, true, false)), spot = middle(kit).applyMatrix4(matrix);
    parts.push({ room, s: track.project(spot, 0, 0, track.length), z: spot.z, draw: (bin, at) => bake(bin, kit, matrix, at) });
    for (const l of kit.lamps) { lamps.push([matrix, l]); if ((room !== 'hall' || l[6]) && !flood(l)) halos.push([matrix, l.map((v, i) => (i === 3 ? v * 0.72 : v))]); }
  }
  const { at } = new LightVolume(lampsOf(lamps), track.at(track.length / 2), 12);
  for (const { room, s, z, draw } of parts) draw(once(bins, act(room, s, z), () => new Bin(32768)), at);
  return { acts: [...bins].map(([name, bin]) => [name, bin.geometry()]), halos: lampsOf(halos) };
}

export class Lite {
  constructor(level) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    const { acts, halos } = made('space lite', () => paintActs(level));
    this.meshes = acts.map(([name, geometry]) => {
      const mesh = new THREE.Mesh(geometry, liteMaterial());
      mesh.name = name;
      mesh.matrixAutoUpdate = false;
      return mesh;
    });
    this.root.add(...this.meshes);
    this.glows = new Glows(halos);
    this.fx.add(this.glows.mesh);
  }

  setQuality(q) { this.glows.mesh.visible = !q.flat; this.glows.uniforms.uReach.value = 480; }

  // Far things do not fade in a vacuum, so there is no reach to hide. What the walls hide is not drawn.
  update({ position: eye }, inside) {
    for (const mesh of this.meshes) {
      const { center, radius } = mesh.geometry.boundingSphere, room = mesh.name.slice(0, -1);
      mesh.visible = room === 'hall' ? inside || (eye.z > BOW - 10 && eye.z < BOW + 620 && mesh.name === 'hall0') || (eye.z < STERN + 10 && eye.z > STERN - 160) : !inside || eye.z > BOW - 70 || eye.z < STERN + (room === 'open' ? 330 : 170);
      // Near ones first, so that the depth test spares the ones behind them.
      mesh.renderOrder = Math.max(0, Math.min(700, (center.distanceTo(eye) - radius + radius * 0.5) * 0.5));
    }
  }

  dispose() { for (const mesh of this.meshes) mesh.geometry.dispose(); this.glows.dispose(); }
}
