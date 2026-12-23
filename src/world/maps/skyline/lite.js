import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { clamp, rng, smoothstep } from '../../../core/noise.js';
import { K, TUBES } from './kit.js';
import { TOWERS } from './towers.js';
import { glyphTexture } from './textures.js';

// The city for phones and old laptops. Windows, rooms, signs and grime are painted once into a stack of
// tiles, light is worked out once per corner, and each stretch of the course is a single mesh. Every
// pixel then costs one texture read, and nothing is sent to the graphics card while you fly.
const N = 512, HOMES = 0, RIBBON = 1, OFFICE = 2, PODS = 3, WALL = 4, ROOF = 5, LETTERS = 6, SCREENS = 7, SOLID = 8, TILES = 9;
const tone = (b) => (b > 0.985 ? TUBES[1 + (((b * 4000) | 0) % 3)] : b > 0.93 ? [0.62, 0.82, 1.0] : [1.0, 0.44 + 0.26 * b, 0.13 + 0.30 * b]);

let tiles = null;
function paint() {
  if (tiles) return tiles;
  const data = new Uint8Array(N * N * 4 * TILES), grain = detailTexture().image.data, letters = glyphTexture().image.data, r = rng(99);
  // rgb is light the tile gives off, a is how much of the wall's own light it returns.
  const byte = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : v * 255);
  const put = (layer, x, y, c, a, k = 1) => { const i = ((layer * N + y) * N + x) * 4; data[i] = byte(c[0] * k); data[i + 1] = byte(c[1] * k); data[i + 2] = byte(c[2] * k); data[i + 3] = byte(a); };
  const noise = (x, y, k) => grain[((y & 511) << 11) + ((x & 511) << 2) + k] * 0.00392157;
  const OFF = [0, 0, 0], WET = [0.030, 0.036, 0.062], WHITE = [1, 1, 1], out = [0, 0, 0];
  for (const [layer, cols, rows, box] of [[HOMES, 16, 16, [0.20, 0.27, 0.80, 0.84]], [RIBBON, 16, 16, [0.07, 0.34, 0.93, 0.82]], [OFFICE, 24, 12, [0.07, 0.24, 0.94, 0.96]], [PODS, 8, 8, [0, 0, 1, 1]]]) {
    const cells = Array.from({ length: cols * rows }, () => null), office = layer === OFFICE;
    for (let y = 0; y < rows; y++) { const busy = office ? (r() < 0.10 ? 0.85 : 0.10) : 0; for (let x = 0; x < cols; x++) cells[y * cols + x] = office && x % 3 ? cells[y * cols + x - 1] : { lit: y !== rows - 1 && r() < (office ? busy : 0.17) ? 0.25 + 0.75 * r() ** 1.5 : 0, tone: tone(r()), blind: r() < 0.35 ? r() * 0.8 : 0, cloth: r() < 0.4 ? 0.1 + r() * 0.2 : 0, cooler: !office && r() < 0.18, desk: r() * 0.35, rail: !office && x % 5 === 2 }; }
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
      const u = (px / N) * cols, v = (py / N) * rows, cx = u | 0, cy = v | 0, f = u - cx, g = v - cy, c = cells[cy * cols + cx], w = (f - box[0]) / (box[2] - box[0]), h = (g - box[1]) / (box[3] - box[1]);
      let inside = w > 0 && w < 1 && h > 0 && h < 1;
      // One floor in every sheet is machinery behind louvres.
      if (cy === rows - 1 && layer !== PODS) { put(layer, px, py, OFF, g < 0.06 || g > 0.94 ? 1.15 : (g * 9) % 1 < 0.45 ? 0.55 : 0.16); continue; }
      if (layer === PODS) inside = (f - 0.5) ** 2 + (g - 0.5) ** 2 < 0.16;
      if (!inside) {
        const dirt = 0.48 + 0.42 * noise(px, py, 0) + 0.60 * smoothstep(0.52, 0.78, noise(px * 3, py >> 3, 3)) + 0.12 * noise(px * 2, py * 2, 2);
        let a = dirt * 0.72;
        if (layer === PODS) a *= f < 0.03 || g < 0.03 ? 0.25 : Math.hypot(f - 0.5, g - 0.5) < 0.44 ? 1.3 : 1;
        else if (office) a = g < 0.05 ? 0.9 : f < 0.07 ? 0.75 : 0.30;
        else {
          if (h < 0 && h > -0.10 && w > -0.05 && w < 1.05) a *= 1.5; // sill
          else if (h < -0.1 && w > 0 && w < 1) a *= 0.70 + 0.3 * noise(px * 4, 7, 0); // streaks under it
          if (g < 0.04) a *= 0.45;
          if (c.cooler && f > 0.3 && f < 0.72 && g < 0.21 && g > 0.02) a = Math.hypot(f - 0.46, g - 0.115) < 0.075 ? 0.10 : 1.0;
          if (c.rail && g < 0.24 && (g > 0.19 || (f * 14) % 1 < 0.28)) a = 0.95;
        }
        put(layer, px, py, c.tone, a, c.lit * (h > 0 && h < 1 ? 0.05 : 0.015));
        continue;
      }
      const ww = layer === PODS ? f : w, hh = layer === PODS ? g : h, frame = !office && layer !== PODS && (Math.abs(ww - 0.5) < 0.03 || ww < 0.05 || ww > 0.95 || hh < 0.05 || hh > 0.95);
      if (frame) { put(layer, px, py, OFF, 0.22); continue; }
      const sky = 0.004 + 0.012 * hh * hh, blind = hh > 1 - c.blind, side = ww < c.cloth || ww > 1 - c.cloth, desk = hh < c.desk * (0.5 + noise((cx * 40 + ww * 60) | 0, cy * 31, 0));
      const k = c.lit * (blind ? 0.42 + 0.10 * ((hh * 14) % 1 < 0.5 ? 1 : 0) : side && !office ? 0.36 : desk ? 0.10 : 0.34 + 0.62 * hh * hh + (hh > 0.86 && hh < 0.92 ? 0.35 : 0));
      for (let j = 0; j < 3; j++) out[j] = c.tone[j] * k + sky * (j === 2 ? 1.7 : 0.9);
      // A wet pane gives back some of the neon that falls on it, in streaks.
      put(layer, px, py, out, c.lit ? 0.05 : 0.14 + 0.46 * smoothstep(0.45, 0.75, noise(px * 2, py >> 3, 0)));
    }
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dirt = 0.30 + 0.40 * noise(x, y, 0) + 0.18 * noise(x * 2, y * 2, 2) + 0.75 * smoothstep(0.50, 0.78, noise(x * 2, y >> 3, 3)), seam = x % 128 < 2 || y % 85 < 2;
    put(WALL, x, y, OFF, seam ? 0.22 : dirt);
    const pool = smoothstep(0.50, 0.60, noise(x, y, 0) * 0.75 + noise(x * 2, y * 2, 0) * 0.25), shine = 0.4 + 0.6 * noise(x, y * 3, 3);
    put(ROOF, x, y, WET, (x % 128 < 2 || y % 128 < 2 ? 0.25 : 0.55) * (0.6 + 0.6 * noise(x * 2, y * 2, 2)) + pool * shine * 0.9, pool * shine * 0.5);
    const i = (y * N + x) * 4, core = smoothstep(116, 138, letters[i + 1]), glow = letters[i] / 255;
    put(LETTERS, x, y, WHITE, 0.03 + core * 1.0 + glow * glow * 0.34, core * 0.10);
    put(SOLID, x, y, OFF, 1);
    // Four pictures: a setting sun, an eye, rows of letters and one big mark.
    const q = (x >> 8) + (y >> 8) * 2, a = ((x & 255) + 0.5) / 256 - 0.5, b = ((y & 255) + 0.5) / 256 - 0.5, d = Math.hypot(a, b);
    let c;
    if (q === 0) c = Math.hypot(a, b - 0.08) < 0.27 && (b > 0.08 || (b * 13 + 9) % 1 > 0.34) ? [1, 0.45 + 0.6 * b, 0.20 + (0.1 - b) * 0.5] : [0.40 * noise(x, y, 0), 0.05 + 0.13 * noise(x + 90, y, 0), 0.28 * noise(x, y + 70, 0) + 0.08];
    else if (q === 1) { const lid = 0.26 * (1 - Math.abs(a / 0.46) ** 2.2); c = Math.abs(b) > lid ? [0.012, 0.034, 0.045] : d < 0.07 ? OFF : d < 0.19 ? [0.95 * noise(x * 3, y * 3, 0) + 0.2, 0.42 * noise(x * 3, y * 3, 0) + 0.1, 0.12] : [0.15, 0.17, 0.20]; } else if (q === 2) { const m = letters[((((y * 2) & 511) * 512) + ((x * 2) & 511)) * 4 + 1] > 128; c = m ? (((y >> 5) % 3) ? [0.08, 0.50, 0.62] : [0.90, 0.42, 0.10]) : [0.05, 0.015, 0.04]; } else { const m = letters[((((y & 255) >> 2) + 64) * 512 + ((x & 255) >> 2) + 128) * 4 + 1] > 128, ring = Math.abs(d - 0.40) < 0.012 || Math.abs(d - 0.46) < 0.006; c = m ? [1, 0.72, 0.38] : ring ? [0.05, 0.6, 0.65] : [0.05 * (1 - d), 0.05, 0.12 * (1 - d)]; }
    put(SCREENS, x, y, c, 0);
  }
  tiles = new THREE.DataArrayTexture(data, N, N, TILES);
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  tiles.minFilter = THREE.LinearMipmapLinearFilter;
  tiles.magFilter = THREE.LinearFilter;
  tiles.generateMipmaps = true;
  tiles.anisotropy = 2;
  tiles.needsUpdate = true;
  return tiles;
}

// Copies and single meshes need different programs, and one material would swap between them all frame long.
const materials = [];
export function liteMaterial(copies = false) {
  return materials[Number(copies)] ??= new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tCity: { value: paint() } },
    vertexShader: /* glsl */ `
      attribute vec4 aCol; uniform vec3 uFogParams, uHorizon;
      varying vec2 vUv; varying vec3 vCol, vAir; varying float vKeep, vTile, vGlow;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        p = modelMatrix * p;
        float a = floor(aCol.a * 255.0 + 0.5), low = exp(-max(p.y + 60.0, 0.0) / 42.0);
        vKeep = max(0.07, exp(-distance(cameraPosition, p.xyz) * uFogParams.x * (0.62 * exp(-max(p.y, 0.0) * 0.004) + 0.75 * low)));
        vUv = uv; vTile = mod(a, 16.0); vGlow = floor(a / 16.0) * 0.125 * vKeep; vCol = aCol.rgb * aCol.rgb * 2.0 * vKeep;
        vAir = (uHorizon + vec3(0.085, 0.040, 0.014) * low) * (1.0 - vKeep);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray tCity; varying vec2 vUv; varying vec3 vCol, vAir; varying float vTile, vGlow;
      void main() { vec4 t = texture(tCity, vec3(vUv, floor(vTile + 0.5))); gl_FragColor = vec4(t.rgb * vGlow + vCol * t.a + vAir, 1.0); }`,
  });
}

// Grows without copying on every push.
class Bin {
  constructor(size = 4096) { this.pos = new Float32Array(size * 3); this.uv = new Float32Array(size * 2); this.col = new Uint8Array(size * 4); this.n = 0; }

  grow() { for (const key of ['pos', 'uv', 'col']) { const old = this[key]; this[key] = new old.constructor(old.length * 2); this[key].set(old); } }

  put(x, y, z, u, v, r, g, b, tile) {
    if (this.n * 2 + 2 > this.uv.length) this.grow();
    const { n } = this;
    this.pos[n * 3] = x; this.pos[n * 3 + 1] = y; this.pos[n * 3 + 2] = z;
    this.uv[n * 2] = u; this.uv[n * 2 + 1] = v;
    this.col[n * 4] = 255 * Math.sqrt(Math.min(1, r / 2)); this.col[n * 4 + 1] = 255 * Math.sqrt(Math.min(1, g / 2)); this.col[n * 4 + 2] = 255 * Math.sqrt(Math.min(1, b / 2)); this.col[n * 4 + 3] = tile;
    this.n++;
  }

  geometry() {
    const { n } = this, quads = n / 4, index = n > 65535 ? new Uint32Array(quads * 6) : new Uint16Array(quads * 6), g = new THREE.BufferGeometry();
    for (let i = 0; i < quads; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeBoundingSphere();
    return g;
  }
}

const street = (x, z) => {
  const grain = detailTexture().image.data, at = (u, v) => grain[((((v * 512) & 511) * 512) + ((u * 512) & 511)) * 4] / 255;
  const a = smoothstep(0.52, 0.64, at(x * 0.00037 + 0.13, z * 0.00037 + 0.13)), b = smoothstep(0.56, 0.68, at(x * 0.00053 + 0.61, z * 0.00053 + 0.61)) * 0.85, c = [1.0, 0.47 - 0.15 * a, 0.17 - 0.06 * a];
  return [c[0] + (0.16 - c[0]) * b, c[1] + (0.42 - c[1]) * b, c[2] + (0.56 - c[2]) * b];
};
const FLAT = [[0, 1]], FALL = [[0, 0.62], [15, 0.34], [32, 0.20]], BOTTOM = -104, _light = [0, 0, 0], _back = [0, 0, 0];
const dice = (v) => { const s = Math.sin(v * 91.7) * 43758.5; return s - Math.floor(s); };

// Turns the quads of a kit into lit, tiled quads in world space.
export function bake(bin, kit, matrix, inst, lampAt, facing = null) {
  const e = matrix.elements, { pos, nor, uv, mat, col, count } = kit, seed = inst[0], turn = Math.floor(inst[2] * 2.99), hue = (seed * 7.3) % 1;
  const shine = Math.min(1, inst[1]), px = new Float64Array(4), py = new Float64Array(4), pz = new Float64Array(4), shift = Math.floor(seed * 16) / 16, ground = street(e[12] || pos[0], e[14] || pos[2]);
  for (let i = 0; i < count; i += 4) {
    const kind = mat[i * 4], w = mat[i * 4 + 2], h = mat[i * 4 + 3], slot = Math.round(col[i * 4 + 3] / 31.875);
    for (let j = 0; j < 4; j++) { const x = pos[(i + j) * 3], y = pos[(i + j) * 3 + 1], z = pos[(i + j) * 3 + 2]; px[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; py[j] = e[1] * x + e[5] * y + e[9] * z + e[13]; pz[j] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
    const tall = Math.max(py[2], py[3]) - Math.min(py[0], py[1]);
    if (Math.max(py[0], py[1], py[2], py[3]) < BOTTOM + 6) continue;
    const a = nor[i * 3] / 127, b = nor[i * 3 + 1] / 127, c = nor[i * 3 + 2] / 127, nx = e[0] * a + e[8] * c, ny = b, nz = e[2] * a + e[10] * c;
    // From the street you never see the back of a block in the second row, nor its smallest parts.
    if (facing) {
      if (nx * facing.x + nz * facing.z < -0.35) continue;
      const wide = Math.hypot(px[1] - px[0], py[1] - py[0], pz[1] - pz[0]) * Math.hypot(px[3] - px[0], py[3] - py[0], pz[3] - pz[0]);
      if (wide < facing.y) continue;
    }
    if (!facing && kind !== K.NEON && kind !== K.SIGN && kind !== K.LIT && Math.hypot(px[1] - px[0], py[1] - py[0], pz[1] - pz[0]) * Math.hypot(px[3] - px[0], py[3] - py[0], pz[3] - pz[0]) < 1.6) continue;
    let tile = WALL, su = 1 / 19.2, sv = 1 / 19.2, ou = shift, ov = shift, gain = 0, cols = 0, rows = 0;
    let tr = col[i * 4] / 255, tg = col[i * 4 + 1] / 255, tb = col[i * 4 + 2] / 255;
    if (kind === K.WINDOW) { tile = (seed * 3.7 + mat[i * 4 + 1] * 0.61) % 1 < 0.55 ? HOMES : RIBBON; cols = rows = 16; }
    else if (kind === K.GLASS || kind === K.RAMP) { tile = OFFICE; cols = 24; rows = 12; ou = Math.floor(seed * 8) / 8; }
    else if (kind === K.PORT) { tile = PODS; cols = rows = 8; }
    else if (kind === K.ROOF || kind === K.DECK) { tile = ROOF; su = sv = 1 / 24; }
    else if (kind === K.SIGN) { tile = LETTERS; su = sv = 1 / 8; ou = Math.floor(seed * 8) / 8; ov = Math.floor((seed * 50) % 8) / 8; gain = w; }
    else if (kind === K.SCREEN) { const q = [1, 0, 2, 3, 0, 2][Math.floor(((seed * 5.3 + mat[i * 4 + 1] * 7.1) % 1) * 6)]; tile = SCREENS; su = 0.5 / w; sv = 0.5 / h; ou = (q & 1) * 0.5; ov = (q >> 1) * 0.5; }
    else if (kind === K.NEON || kind === K.LIT) { tile = SOLID; gain = Math.min(1.5, w) * (kind === K.LIT ? 0.8 : 1); }
    if (cols) { su = 1 / (w * cols); sv = 1 / (h * rows); }
    if (gain) gain *= shine;
    if (gain) { const c = slot === 0 ? [tr, tg, tb] : slot > 3 ? TUBES[4] : TUBES[1 + ((slot - 1 + turn) % 3)]; tr = c[0] * gain; tg = c[1] * gain; tb = c[2] * gain; }
    else { const k = 1.15 + hue * 0.35; tr *= k * (0.78 + 0.40 * hue); tg *= k * (0.86 + 0.16 * hue); tb *= k * (1.05 - 0.20 * hue); }
    const steps = !gain && tall > 34 ? Math.min(facing ? 4 : 12, Math.ceil(tall / (facing ? 70 : 30))) : 1;
    const corner = (j, k, t, up, glow) => {
      const x = px[j] + (px[k] - px[j]) * t, y = py[j] + (py[k] - py[j]) * t, z = pz[j] + (pz[k] - pz[j]) * t, u = (uv[(i + j) * 2] + (uv[(i + k) * 2] - uv[(i + j) * 2]) * t) * su + ou, v = (uv[(i + j) * 2 + 1] + (uv[(i + k) * 2 + 1] - uv[(i + j) * 2 + 1]) * t) * sv + ov + up;
      if (gain || tile === SCREENS) return bin.put(x, y, z, u, v, tr, tg, tb, tile + 16 * Math.round(8 * shine));
      const sky = ny * 0.5 + 0.5, low = Math.exp(-Math.max(y + 74, 0) / 34) * (0.95 - 0.6 * ny), key = Math.max(0, nx * 0.32 + ny * 0.62 - nz * 0.72);
      let L0 = 0, L1 = 0, L2 = 0;
      if (lampAt) {
        // Only the side that faces a sign is lit by it, and rain carries its colour down the wall.
        for (const [rise, k] of ny > 0.5 ? FLAT : FALL) {
          lampAt(x + nx * 7, y + ny * 7 + rise, z + nz * 7, _light); lampAt(x - nx * 9, y - ny * 9 + rise, z - nz * 9, _back);
          const a = _light[0] + _light[1] + _light[2], b = _back[0] + _back[1] + _back[2], side = k * smoothstep(0.42, 0.72, a / (a + b + 0.02));
          L0 += _light[0] * side; L1 += _light[1] * side; L2 += _light[2] * side;
        }
      }
      bin.put(x, y, z, u, v, tr * (0.040 + 0.02 * sky + 0.07 * key + ground[0] * low * 1.9 + L0 * 2.3), tg * (0.050 + 0.04 * sky + 0.10 * key + ground[1] * low * 1.9 + L1 * 2.3), tb * (0.078 + 0.055 * sky + 0.15 * key + ground[2] * low * 1.9 + L2 * 2.3), tile + 16 * glow);
    };
    // Nothing under the smog is ever seen, so walls start there. Windows break on whole floors, and every
    // stretch of a wall has its own share of people still awake.
    const cut = tall > 34 && py[0] < BOTTOM && Math.abs(py[0] - py[1]) < 1 && Math.abs(py[2] - py[3]) < 1 ? (BOTTOM - py[0]) / (py[3] - py[0]) : 0, v0 = uv[i * 2 + 1] * sv, span = uv[(i + 3) * 2 + 1] * sv - v0;
    let from = cut;
    for (let s = 1; s <= steps; s++) {
      let to = s === steps ? 1 : cut + ((1 - cut) * s) / steps;
      if (cols && s < steps && span > 0) to = Math.max(from, (Math.round((v0 + span * to) * rows) / rows - v0) / span);
      const h = dice(seed * 17 + mat[i * 4 + 1] + s * 3.1), glow = cols ? Math.round(8 * inst[1] * (tall < 14 ? 0.8 : h < 0.24 ? 0.12 : 0.35 + 0.95 * h)) : 8, up = cols ? Math.floor(h * 997) % rows / rows : 0;
      corner(0, 3, from, up, glow); corner(1, 2, from, up, glow); corner(1, 2, to, up, glow); corner(0, 3, to, up, glow);
      from = to;
    }
  }
}

const STRETCH = 170;
// What stands beyond the reach of the painted city: two boxes a tower, slim enough to hide inside the real one.
const CORE = { slab: [0.92, 0.9, 0.99, 0.5], glass: [0.9, 0.9, 0.62, 0.5], octo: [0.66, 0.66, 0.8, 0.5], terrace: [0.5, 0.45, 0.9, 0.4], brace: [0.86, 0.86, 0.9, 0.5], capsule: [0.78, 0.78, 0.97, 0.4], drum: [0.64, 0.64, 0.85, 0.7], screen: [0.92, 0.9, 0.98, 0.5], frame: [0.86, 0.84, 0.76, 0.3], arco: [0.6, 0.6, 0.6, 0.45], pagoda: [0.68, 0.68, 0.92, 0.5] };
export function skyline(towers, instOf) {
  const bin = new Bin(65536), index = [0, 1, 2, 3];
  for (const t of towers) {
    const core = CORE[t.name.replace(/\d$/, '')], { w, d, h } = TOWERS[t.name], inst = instOf(t), c = Math.cos(t.yaw), s = Math.sin(t.yaw);
    if (!core) continue;
    const office = /glass|octo|brace|drum|screen/.test(t.name), tile = office ? OFFICE : HOMES, su = office ? 1 / 40 : 1 / 36, sv = 1 / 51, top = t.y + h * t.scale, tint = 0.10 + 0.08 * inst[0];
    for (const [kw, kd, y0, y1] of [[core[0], core[1], -96, t.y + h * t.scale * core[2]], [core[0] * core[3], core[1] * core[3], t.y + h * t.scale * core[2], top - 2]]) {
      if (y1 <= y0) continue;
      const x = (w * t.scale * kw) / 2, z = (d * t.scale * kd) / 2, pts = [[-x, z], [x, z], [x, -z], [-x, -z]].map(([a, b]) => [t.x + a * c + b * s, t.z - a * s + b * c]);
      for (const i of index) {
        const a = pts[i], b = pts[(i + 1) % 4], len = i % 2 ? z * 2 : x * 2, u = Math.floor(inst[0] * 16 + i * 5) / 16, v = Math.floor(inst[2] * 12) / 12, glow = Math.round(8 * inst[1] * (0.5 + dice(inst[0] * 9 + i))), key = 0.55 + 0.45 * dice(i + 0.3);
        for (const [p, y, q] of [[a, y0, 0], [b, y0, len], [b, y1, len], [a, y1, 0]]) { const low = Math.exp(-(y + 96) / 40); bin.put(p[0], y, p[1], u + q * su, v + y * sv, tint * (0.05 + 0.5 * low), tint * (0.065 + 0.26 * low), tint * (0.12 + 0.10 * low) * key, tile + 16 * glow); }
      }
      pts.reverse().forEach(([px, pz], i) => bin.put(px, y1, pz, i & 1, i >> 1, 0.006, 0.008, 0.014, WALL + 16 * 8));
    }
  }
  const mesh = new THREE.Mesh(bin.geometry(), liteMaterial());
  mesh.frustumCulled = false;
  mesh.renderOrder = 720;
  return mesh;
}

export class LiteCity {
  // items: { kit, matrix, inst, s, facing }. facing points at the line, and its y is the smallest part worth drawing.
  constructor(items, lampAt) {
    this.root = new THREE.Group();
    this.meshes = [];
    const bins = new Map();
    for (const { kit, matrix, inst, s, facing } of items) {
      const key = Math.floor(s / STRETCH);
      if (!bins.has(key)) bins.set(key, new Bin());
      bake(bins.get(key), kit, matrix, inst, lampAt, facing);
    }
    for (const bin of bins.values()) {
      const mesh = new THREE.Mesh(bin.geometry(), liteMaterial());
      mesh.matrixAutoUpdate = false;
      this.meshes.push(mesh);
    }
    this.root.add(...this.meshes);
  }

  update(eye, reach) {
    for (const mesh of this.meshes) {
      const { center, radius } = mesh.geometry.boundingSphere, d = center.distanceTo(eye) - radius;
      mesh.visible = d < reach;
      mesh.renderOrder = Math.max(0, Math.min(700, d + radius * 0.5));
    }
  }

  dispose() { for (const mesh of this.meshes) mesh.geometry.dispose(); }
}

const _one = new THREE.Matrix4();
export function liteGeometry(kit, inst = [0.3, 1, 0, 0]) {
  const bin = new Bin(1024);
  bake(bin, kit, _one, inst, null);
  return bin.geometry();
}
