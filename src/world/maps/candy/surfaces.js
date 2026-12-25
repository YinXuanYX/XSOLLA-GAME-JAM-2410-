import * as THREE from 'three';
import { made } from '../../../core/made.js';
import { rng } from '../../../core/noise.js';
import { surface } from '../../../render/surfaces.js';
import { liteMaterial } from './lite.js';
import { M, SECOND } from './kit.js';
import { dome } from './sky.js';

const vec3 = (v) => `vec3(${v.map((x) => x.toFixed(3)).join(', ')})`;

// ---- what sweets look like up close: seven tiles in one texture, painted once ----

// Red and green say how steep a tile is, blue how high or which tone, and alpha is a mask of its own. The one with
// hundreds and thousands holds their colours instead.
export const TILE = { SPONGE: 0, BISCUIT: 1, ROPES: 2, SATIN: 3, GRAINS: 4, STICKS: 5, FACETS: 6 };
const N = 256, W = N - 1, STEEP = 1.5;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function paint() {
  const r = rng(11), out = new Uint8Array(N * N * 4 * 7), at = (x, y) => ((y & W) * N) + (x & W);
  // Smooth noise, 0 to 1, with `w` by `h` lumps on the tile.
  const field = (w, h = w) => {
    const g = Float32Array.from({ length: w * h }, () => r()), f = new Float32Array(N * N);
    for (let y = 0; y < N; y++) { const v = (y / N) * h, j = Math.floor(v), b = v - j, t = b * b * (3 - 2 * b), j0 = j * w, j1 = ((j + 1) % h) * w; for (let x = 0; x < N; x++) { const u = (x / N) * w, i = Math.floor(u), a = u - i, s = a * a * (3 - 2 * a), i1 = (i + 1) % w; f[y * N + x] = (g[j0 + i] * (1 - s) + g[j0 + i1] * s) * (1 - t) + (g[j1 + i] * (1 - s) + g[j1 + i1] * s) * t; } }
    return f;
  };
  const each = (fill) => { const f = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f[y * N + x] = fill(y * N + x, x, y); return f; };
  // Calls `mark(cell, away)` for every cell of a round spot, away 0 in its middle and 1 at its rim.
  const spot = (cx, cy, rx, ry, turn, mark) => { const c = Math.cos(turn), s = Math.sin(turn), m = Math.ceil(Math.max(rx, ry)) + 1; for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) { const d = Math.hypot((x * c + y * s) / rx, (y * c - x * s) / ry); if (d < 1) mark(at(Math.round(cx) + x, Math.round(cy) + y), d, y * c - x * s); } };
  // Heights are in steps of the tile, so a slope is the same at any size.
  const keep = (layer, high, tone, mask) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, o = (layer * N * N + i) * 4; out[o] = 127.5 + 127.5 * clamp((high[at(x + 1, y)] - high[at(x - 1, y)]) / 2 / STEEP, -1, 1); out[o + 1] = 127.5 + 127.5 * clamp((high[at(x, y + 1)] - high[at(x, y - 1)]) / 2 / STEEP, -1, 1); out[o + 2] = 255 * clamp(tone[i]); out[o + 3] = 255 * clamp(mask[i]); } };
  {
    // Sponge: bubbles of every size, some run into each other, in a crumb that is never flat.
    const pit = new Float32Array(N * N), deep = new Float32Array(N * N), a = field(9), b = field(34), c = field(90), tone = field(6);
    for (const [count, least, most] of [[13, 10, 17], [60, 5, 9], [330, 1.8, 4.2]]) for (let i = 0; i < count; i++) { const size = r.range(least, most); spot(r() * N, r() * N, size, size * r.range(0.6, 1), r() * 6, (k, d) => { const h = Math.sqrt(1 - d * d); deep[k] = Math.max(deep[k], h * size * 0.62); pit[k] = Math.max(pit[k], smooth(0, 0.75, h) * Math.min(1, 0.45 + size * 0.075)); }); }
    keep(TILE.SPONGE, each((i) => a[i] * 5 + b[i] * 2.4 + c[i] * 1.3 - deep[i]), each((i) => 0.18 + tone[i] * 0.34 + b[i] * 0.24 + c[i] * 0.24), pit);
  }
  {
    // Biscuit: lumps, pores and hairline cracks.
    const a = field(7), b = field(26), c = field(80), d = field(5, 6), e = field(9, 8), where = field(4), hole = new Float32Array(N * N);
    for (let i = 0; i < 190; i++) { const size = r.range(1.3, 3.6); spot(r() * N, r() * N, size, size * r.range(0.6, 1), r() * 6, (k, q) => { hole[k] = Math.max(hole[k], Math.sqrt(1 - q * q) * size * 0.3); }); }
    const crack = each((i) => Math.max(smooth(0.020, 0, Math.abs(d[i] + c[i] * 0.05 - 0.525)), smooth(0.016, 0, Math.abs(e[i] + c[i] * 0.06 - 0.53))) * smooth(0.45, 0.62, where[i]));
    keep(TILE.BISCUIT, each((i) => a[i] * 9 + b[i] * 3.0 + c[i] * 1.5 - hole[i] * 1.6 - crack[i] * 2.2), each((i) => a[i] * 0.42 + b[i] * 0.34 + c[i] * 0.24), each((i) => Math.max(crack[i], hole[i])));
  }
  {
    // What runs: thick ropes side by side that split and join on their way, thin ones on top. The middle of a rope runs
    // ahead of its sides, so the folds across it hang down like garlands.
    const bend = field(4, 3), sway = field(9, 5), swell = field(5, 7), fine = field(40, 9), where = field(6, 9);
    const rope = (k, x, i, by) => { const p = (x / N) * k + (bend[i] - 0.5) * by + (sway[i] - 0.5) * by * 0.5, q = p - Math.floor(p) - 0.5; return 1 - 4 * q * q; };
    const high = each((i, x, y) => { const thick = rope(8, x, i, 2.6), fold = Math.sin(Math.PI * 2 * ((y / N) * 13 - thick * 0.75 + bend[i] * 1.5)); return (thick * 0.60 + rope(19, x, i, 5.2) * 0.20) * (0.60 + 0.6 * swell[i]) + (0.5 + 0.5 * fold) * 0.20 * smooth(0.35, 0.7, where[i]) + fine[i] * 0.06; });
    keep(TILE.ROPES, each((i) => high[i] * 13), high, fine);
  }
  {
    // Satin: folds as soft as whipped cream, for everything smooth.
    const a = field(3), b = field(4), c = field(8), d = field(17), high = each((i, x, y) => { const k = at(Math.round(x + (a[i] - 0.5) * 70), Math.round(y + (b[i] - 0.5) * 70)); return c[k] * 0.68 + d[k] * 0.22 + a[i] * 0.10; });
    keep(TILE.SATIN, each((i) => high[i] * 32), each((i) => smooth(0.18, 0.82, high[i])), b);
  }
  // Crystals side by side, each tipped its own way. Blue tells them apart, alpha is 0 on the joints.
  const crystals = (layer, cells, tip, round) => {
    const px = [], py = [], tx = [], ty = [], id = [], w = N / cells;
    for (let i = 0; i < cells * cells; i++) { px.push(r()); py.push(r()); tx.push(r.range(-tip, tip)); ty.push(r.range(-tip, tip)); id.push(r()); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / w, v = y / w, i = Math.floor(u), j = Math.floor(v); let one = 9, two = 9, best = 0, bx = 0, by = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = ((j + b + cells) % cells) * cells + ((i + a + cells) % cells), dx = i + a + px[k] - u, dy = j + b + py[k] - v, d = dx * dx + dy * dy; if (d < one) { two = one; one = d; best = k; bx = dx; by = dy; } else if (d < two) two = d; }
      const o = (layer * N * N + y * N + x) * 4; out[o] = 127.5 + 127.5 * clamp(tx[best] + bx * round, -1, 1); out[o + 1] = 127.5 + 127.5 * clamp(ty[best] + by * round, -1, 1); out[o + 2] = 255 * id[best]; out[o + 3] = 255 * smooth(0, 0.22, Math.sqrt(two) - Math.sqrt(one));
    }
  };
  crystals(TILE.GRAINS, 42, 0.8, 0.5);
  crystals(TILE.FACETS, 9, 0.62, 0);
  {
    // Hundreds and thousands: round sticks that never lie on each other, lit from above. Colour times cover, and cover.
    const hues = [[0.95, 0.16, 0.38], [0.98, 0.72, 0.08], [0.12, 0.76, 0.56], [0.46, 0.26, 0.90], [0.98, 0.38, 0.05], [0.97, 0.94, 0.90], [0.22, 0.70, 0.92]], placed = [], o = TILE.STICKS * N * N * 4;
    for (let tries = 0; tries < 2600 && placed.length < 74; tries++) {
      const x = r() * N, y = r() * N, turn = r() * Math.PI;
      if (placed.some(([a, b]) => { const dx = Math.abs(a - x), dy = Math.abs(b - y); return Math.hypot(Math.min(dx, N - dx), Math.min(dy, N - dy)) < 25; })) continue;
      placed.push([x, y]);
      const c = Math.cos(turn), s = Math.sin(turn), hue = hues[Math.floor(r() * 6.999)];
      for (let j = -17; j <= 17; j++) for (let i = -17; i <= 17; i++) { const l = i * c + j * s, q = j * c - i * s, d = Math.hypot(Math.max(0, Math.abs(l) - 9), q) / 4.6; if (d > 1.12) continue; const cover = smooth(1.12, 0.88, d), up = Math.sqrt(Math.max(0, 1 - d * d)), lit = 0.62 + 0.38 * up + 0.30 * smooth(0.80, 1, up - (q * c) * 0.06), k = o + at(Math.round(x) + i, Math.round(y) + j) * 4; for (let h = 0; h < 3; h++) out[k + h] = 255 * clamp(hue[h] * lit) * cover; out[k + 3] = 255 * cover; }
    }
  }
  return out;
}

// Low reads the same picture without the extra taps that keep it sharp at a slant.
let small = null;
export function tiles(light = false) {
  const full = made('candy tiles', () => Object.assign(new THREE.DataArrayTexture(paint(), N, N, 7), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 6, needsUpdate: true }));
  if (light && !small) { small = full.clone(); small.anisotropy = 1; small.needsUpdate = true; }
  return light ? small : full;
}

// ---- shared by the full material and the one for Low ----

export const PATTERNS = /* glsl */ `
vec3 second(float i) { ${SECOND.slice(0, -1).map((c, i) => `if (i < ${i}.5) return ${vec3(c)};`).join(' ')} return ${vec3(SECOND.at(-1))}; }
// Share of a pixel \`w\` wide that a band from 0 to \`k\` covers, repeating every unit.
float band(float x, float w, float k) { w = max(w, 1e-4); float a = x - 0.5 * w, b = x + 0.5 * w; return clamp((floor(b) * k + min(fract(b), k) - floor(a) * k - min(fract(a), k)) / w, 0.0, 1.0); }
float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Slow changes of tone, 0 to 1, for nothing.
float drift(vec3 p) { return 0.5 + 0.25 * (sin(p.x * 0.11 + 1.7 * sin(p.z * 0.07)) + sin(p.y * 0.13 + p.z * 0.09 + 1.3 * sin(p.x * 0.05))); }
// Light that has gone through \`far\` of something tinted: pale where it is thin, deep where it is thick.
vec3 through(vec3 tint, float far) { return pow(max(tint, vec3(0.004)), vec3(0.42 + far)); }`;

const PARS = /* glsl */ `
varying vec3 vRest, vRestN; uniform highp sampler2DArray tTiles; uniform samplerCube tDome; ${PATTERNS}
// Left by the body for the moment the light is known: light that wanders about inside, how polished a thing is and how
// blurred its mirror, and how open a spot lies.
vec3 gInner = vec3(0.0); float gGloss = 0.0, gBlur = 0.0, gCave = 1.0;
vec3 gX, gY, gSide;
// A tile laid on from the sides a surface faces, at most two of them for most of it. \`s\` is tiles to the metre, and the
// slope is added to \`g\`. Steps are given by hand, so the branches cost nothing where they are not taken.
vec4 tile(int which, float s, inout vec3 g) {
  vec3 q = vRest * s, dx = gX * s, dy = gY * s; vec4 sum = vec4(0.0), t; float layer = float(which);
  if (gSide.x > 0.0) { t = textureGrad(tTiles, vec3(q.zy, layer), dx.zy, dy.zy); sum += t * gSide.x; g.zy += (t.xy * 2.0 - 1.0) * ${STEEP.toFixed(1)} * gSide.x; }
  if (gSide.y > 0.0) { t = textureGrad(tTiles, vec3(q.xz + 0.37, layer), dx.xz, dy.xz); sum += t * gSide.y; g.xz += (t.xy * 2.0 - 1.0) * ${STEEP.toFixed(1)} * gSide.y; }
  if (gSide.z > 0.0) { t = textureGrad(tTiles, vec3(q.xy + 0.71, layer), dx.xy, dy.xy); sum += t * gSide.z; g.xy += (t.xy * 2.0 - 1.0) * ${STEEP.toFixed(1)} * gSide.z; }
  return sum;
}`;

// `vS` is the uv, whose meaning depends on the kind (see kit.js). Grain is looked up where a piece was built and not
// where it stands, so it sticks to things that move.
const BODY = /* glsl */ `
  float code = floor(vColor.a * 255.0 + 0.5), kindAt = floor(code / 16.0), extra = code - kindAt * 16.0; int kind = int(kindAt + 0.5);
  vec3 tint = vColor.rgb * vColor.rgb, rn = normalize(vRestN), v = normalize(cameraPosition - vW); float dist = distance(cameraPosition, vW), look = clamp(dot(v, n), 0.0, 1.0), rim = pow(1.0 - look, 3.0), close = 1.0 - smoothstep(55.0, 170.0, dist), t = uClock.x;
  float toSun = dot(n, uSunDir), wrap = smoothstep(-0.70, 0.90, toSun), behind = pow(clamp(dot(-v, uSunDir), 0.0, 1.0), 3.0), slow = drift(vRest);
  vec3 px = dFdx(vW), py = dFdy(vW); vec2 ux = dFdx(vS), uy = dFdy(vS), w = abs(ux) + abs(uy); gX = dFdx(vRest); gY = dFdy(vRest);
  float step_ = length(px) + length(py), bend = (length(dFdx(n)) + length(dFdy(n))) / max(step_, 1e-5), unit = step_ / max(length(ux) + length(uy), 1e-6);
  gSide = pow(abs(rn), vec3(6.0)); gSide = max(gSide / (gSide.x + gSide.y + gSide.z) - 0.12, 0.0); gSide /= gSide.x + gSide.y + gSide.z;
  // \`g\` is the slope where the piece was built, \`rise\` how much higher the next pixel to the right and above lies.
  vec3 g = vec3(0.0), h = vec3(0.0); vec2 rise = vec2(0.0);
  col = tint; rough = 0.5; metal = 0.0;
  if (kind == ${M.CAKE}) {
    vec4 a = tile(${TILE.SPONGE}, 0.125, g); float pit = a.a;
    if (close > 0.0) { vec4 b = tile(${TILE.SPONGE}, 0.47, h); pit = max(pit, b.a * 0.75 * close); g = g * 0.9 + h * 0.55 * close; a.b = mix(a.b, b.b, 0.5 * close); }
    // The deeper into a bubble, the richer the crumb.
    col = tint * mix(0.80, 1.18, a.b) * mix(0.92, 1.08, slow); col = mix(col, tint * tint * 0.70, pit * 0.80); rough = 0.92; gCave = 1.0 - 0.50 * pit; gInner = tint * vec3(1.0, 0.84, 0.60) * (0.010 + 0.040 * wrap) * (1.0 - 0.7 * pit);
  } else if (kind == ${M.CREAM}) {
    vec4 a = tile(${TILE.SATIN}, 0.046, g); g *= 0.30; if (close > 0.0) { tile(${TILE.SATIN}, 0.20, h); g += h * 0.085 * close; }
    // Folds are a shade richer than what stands up into the light.
    col = tint * mix(0.92, 1.03, a.b); col = mix(col * col, col, 0.55 + 0.45 * smoothstep(0.05, 0.70, a.b)); rough = 0.42; gCave = mix(0.78, 1.0, a.b); gInner = tint * (0.012 + 0.040 * wrap + 0.080 * behind * (1.0 - look)) + tint * rim * 0.015;
  } else if (kind == ${M.GLAZE}) {
    if (close > 0.0) { tile(${TILE.SATIN}, 0.10, g); g *= 0.055 * close; }
    col = mix(tint, tint * tint, 0.35) * mix(0.94, 1.06, slow); rough = 0.10; gGloss = 1.0; gInner = tint * (0.006 + 0.028 * wrap);
  } else if (kind == ${M.STRIPE}) {
    float x = vS.x + vS.y, one = w.x + (w.y > 0.5 ? 0.0 : w.y), wide = band(x, one, 0.46), thin = max(band(x - 0.60, one, 0.07), band(x - 0.80, one, 0.07));
    col = mix(second(extra), tint, max(wide, thin)); col = mix(col, col * col, 0.18); rough = 0.10; gGloss = 1.0; gInner = col * (0.006 + 0.026 * wrap);
  } else if (kind == ${M.SWIRL}) {
    float r = length(vS), a = atan(vS.y, vS.x) * 0.15915494, one = min(1.0, (w.x + w.y) * (1.0 / max(r, 0.12) + 2.4) * 0.8), k = band(a * 6.0 + r * 2.4, one, 0.5);
    col = mix(second(extra), tint, k); col = mix(col, col * col, 0.18); rough = 0.09; gGloss = 1.0; gInner = col * (0.008 + 0.030 * wrap + 0.060 * behind);
  } else if (kind == ${M.JELLY}) {
    // The sky shows through, bent and tinted. Light that goes in on the sunny side comes out all over, most where the
    // edge is thin, and the middle stays dark.
    vec3 deep = through(tint, 1.20 * look), back = textureLod(tDome, refract(-v, n, 0.74), 3.0).rgb;
    if (close > 0.0) { tile(${TILE.SATIN}, 0.085, g); g *= 0.080 * close; }
    col = deep * 0.42; rough = 0.08; gGloss = 1.0; gInner = deep * (0.030 + 0.050 * wrap) + sqrt(tint) * 0.115 * behind * (1.0 - look * look); glow = deep * back * 0.34 + tint * rim * 0.10;
  } else if (kind == ${M.SUGAR}) {
    // Grains keep their size on the screen from some way off, so the glitter never dies away.
    float z = max(0.0, ceil(log2(dist / 24.0))); vec4 a = tile(${TILE.GRAINS}, 0.60 * exp2(-z), g); vec3 deep = through(tint, 0.75 * look), f = normalize(rn - (g - dot(g, rn) * rn) * 0.9), half_ = normalize(v + uSunDir);
    vec3 r1 = cross(gY, rn), r2 = cross(rn, gX); vec3 way = normalize(n * dot(f, rn) + (px * dot(f, r1) + py * dot(f, r2)) / max(abs(dot(gX, r1)), 1e-6) * sign(dot(gX, r1)));
    float flash = pow(clamp(dot(way, half_), 0.0, 1.0), 70.0), star = smoothstep(0.945, 1.0, fract(a.b * 9.0 + dot(v, vec3(3.1, 5.3, 4.7)) * 1.6)) * smoothstep(-0.2, 0.5, toSun);
    col = mix(deep * 0.62, vec3(0.93, 0.90, 0.88), 0.17 + 0.20 * a.a); rough = 0.55; g *= 0.24 * close; gInner = deep * (0.030 + 0.045 * wrap) + sqrt(tint) * 0.070 * behind * (1.0 - look) + vec3(1.0) * (flash * 0.42 + star * 0.55) * a.a; glow = tint * rim * 0.08;
  } else if (kind == ${M.WAFER}) {
    vec2 c = fract(vS) - 0.5, e = abs(c), q = smoothstep(vec2(0.40) + w * 0.5, vec2(0.27) - w * 0.5, e), k = clamp((0.40 - e) / 0.13, 0.0, 1.0); float fine = 1.0 - smoothstep(0.35, 1.2, max(w.x, w.y)), pit = q.x * q.y * fine;
    vec2 wall = 46.0 * k * (1.0 - k) * sign(c) * q.yx * 0.11 * unit * fine; rise = vec2(dot(wall, ux), dot(wall, uy));
    vec4 a = tile(${TILE.BISCUIT}, 0.34, g); g *= 0.30 * close; col = tint * mix(1.12, 0.62, pit) * mix(0.84, 1.14, a.b); col = mix(col, tint * vec3(0.66, 0.48, 0.34), smoothstep(0.45, 0.95, slow + (a.b - 0.5) * 0.5) * 0.45); rough = 0.74; gCave = 1.0 - 0.55 * pit; gInner = tint * 0.022 * wrap;
  } else if (kind == ${M.COOKIE}) {
    vec4 a = tile(${TILE.BISCUIT}, 0.13, g); g *= 0.62; float mark = a.a;
    if (close > 0.0) { vec4 b = tile(${TILE.BISCUIT}, 0.52, h); g += h * 0.42 * close; mark = max(mark * 0.8, b.a * 0.8 * close); a.b = mix(a.b, b.b, 0.45 * close); }
    // Browner at every edge, where the oven got it first, and underneath.
    float baked = clamp(smoothstep(0.22, 1.0, bend) * close * 0.85 + smoothstep(0.55, 0.95, slow + (a.b - 0.5) * 0.4) * 0.40 + smoothstep(0.1, -0.8, n.y) * 0.45, 0.0, 1.0);
    col = tint * mix(0.80, 1.22, a.b) * (1.0 - 0.42 * mark); col = mix(col, col * vec3(0.60, 0.42, 0.30), baked); rough = 0.82; gCave = 1.0 - 0.35 * mark; gInner = tint * vec3(1.0, 0.75, 0.5) * 0.030 * wrap;
  } else if (kind == ${M.CHOC}) {
    vec4 a = tile(${TILE.SATIN}, 0.070, g); g *= 0.15; col = tint * mix(0.78, 1.24, a.b) * mix(0.92, 1.10, slow); rough = 0.25 + 0.12 * a.a; gGloss = 0.62; gBlur = 3.0; gInner = tint * vec3(1.0, 0.62, 0.45) * (0.012 + 0.045 * wrap); glow = tint * vec3(1.3, 0.62, 0.42) * rim * 0.30;
  } else if (kind == ${M.FLOW}) {
    // Ropes and folds that run down the stream, the thin ones quicker than the thick. Fast ones are drawn out.
    float speed = extra * 2.0, long_ = 1.0 / (1.0 + speed * 0.018); vec2 s1 = vec2(0.0135, 0.0060 * long_), s2 = vec2(0.042, 0.019 * long_), at = vec2(vS.x, vS.y - t * speed), by = vec2(vS.x, vS.y - t * speed * 1.12);
    vec4 a = textureGrad(tTiles, vec3(at * s1, ${TILE.ROPES}.0), ux * s1, uy * s1), b = textureGrad(tTiles, vec3(by * s2 + vec2(a.b * 0.05, 0.3), ${TILE.ROPES}.0), ux * s2, uy * s2);
    vec2 d = ((a.xy * 2.0 - 1.0) * vec2(1.0, s1.y / s1.x) * 1.05 + (b.xy * 2.0 - 1.0) * vec2(1.0, s2.y / s2.x) * 0.55) * ${STEEP.toFixed(1)}; rise = vec2(dot(d, ux), dot(d, uy));
    float high = a.b * 0.60 + b.b * 0.40;
    if (close > 0.0) { vec2 s3 = vec2(0.135, 0.056 * long_); vec4 f = textureGrad(tTiles, vec3(by * s3 + vec2(0.4, b.b * 0.04), ${TILE.ROPES}.0), ux * s3, uy * s3); vec2 k = (f.xy * 2.0 - 1.0) * vec2(1.0, s3.y / s3.x) * 0.42 * close; rise += vec2(dot(k, ux), dot(k, uy)); high += (f.b - 0.45) * 0.16 * close; }
    float crest = smoothstep(0.62, 0.92, high + (b.a - 0.5) * 0.16);
    col = mix(tint * tint * 0.85, tint, smoothstep(0.10, 0.52, high)) * mix(0.90, 1.08, smoothstep(0.35, 0.85, high)); col = mix(col, mix(tint, vec3(1.0, 0.97, 0.93), 0.62), crest * min(0.65, 0.16 + speed * 0.008)); rough = 0.13; gGloss = 0.85; gCave = mix(0.62, 1.0, smoothstep(0.05, 0.6, high)); gInner = tint * (0.010 + 0.040 * wrap + 0.060 * behind);
  } else if (kind == ${M.CRYSTAL}) {
    // Rock sugar: every facet bends the sky its own way.
    vec4 a = tile(${TILE.FACETS}, 0.17, g); vec3 f = normalize(rn - (g - dot(g, rn) * rn) * 0.55), back = textureLod(tDome, refract(-v, normalize(n + (f - rn) * 0.9), 0.66), 1.0).rgb, deep = through(tint, 0.45 * look + 0.35 * a.b);
    float spark = pow(clamp(dot(reflect(-v, normalize(n + (f - rn))), uSunDir), 0.0, 1.0), 160.0); g *= 0.42 * close;
    col = deep * 0.34; rough = 0.07; gGloss = 1.0; gInner = deep * (0.030 + 0.050 * wrap + 0.10 * behind) + vec3(1.0) * spark * 1.6; glow = deep * back * (0.40 + 0.35 * a.b) + tint * ((1.0 - a.a) * 0.05 * close + rim * 0.22);
  } else if (kind == ${M.GLOW}) {
    col = tint * 0.25; rough = 0.35; glow = mix(tint, vec3(1.0, 0.95, 0.86), 0.42 * look * look) * (0.50 + extra * 0.46) * (0.94 + 0.06 * sin(t * 2.3 + vRest.x * 0.7 + vRest.z));
  } else if (kind == ${M.TILE}) {
    vec2 c = floor(vS), f = fract(vS), e = min(f, 1.0 - f); float odd = mod(c.x + c.y, 2.0), far = smoothstep(0.35, 1.0, max(w.x, w.y));
    vec2 q = (1.0 - smoothstep(vec2(0.0), vec2(0.055), e)) * sign(0.5 - f) * (1.0 - far) * 0.55 * unit; rise = vec2(dot(q, ux), dot(q, uy)); float gap = 1.0 - smoothstep(0.004, 0.030, min(e.x, e.y) + max(w.x, w.y) * 0.3); gap *= 1.0 - far;
    col = mix(mix(second(extra), tint, odd), mix(second(extra), tint, 0.5), far) * mix(0.94, 1.05, slow); col = mix(col, col * col, 0.16 + 0.5 * gap); rough = 0.17; gGloss = 0.75; gBlur = 1.0; gCave = 1.0 - 0.4 * gap; gInner = col * (0.006 + 0.026 * wrap);
  } else if (kind == ${M.SPRINKLE}) {
    vec4 s = textureGrad(tTiles, vec3(vS * 0.20, ${TILE.STICKS}.0), ux * 0.20, uy * 0.20); col = mix(tint, tint * tint, 0.22) * mix(0.95, 1.05, slow) * (1.0 - s.a) + s.rgb; rough = 0.14 + 0.16 * s.a; gGloss = 0.85 - 0.35 * s.a; bump = s.a * 0.045 * close; gInner = col * (0.008 + 0.028 * wrap);
  } else {
    vec4 a = tile(${TILE.FACETS}, 0.50, g); g *= 0.085 * close; metal = 1.0; rough = 0.20 + 0.10 * a.b; col = tint * mix(0.88, 1.06, slow); gGloss = 0.55; gBlur = 1.5; glow = tint * 0.05;
  }
  // From slopes to a normal, whichever way the piece has been turned or bent since it was built.
  rise += vec2(dot(g, gX), dot(g, gY)); vec3 r1_ = cross(py, n), r2_ = cross(n, px); float det_ = dot(px, r1_); slope = (rise.x * r1_ + rise.y * r2_) / (abs(det_) < 1e-9 ? 1e-9 : det_); slope /= max(1.0, length(slope) / 1.5);
`;

// Once the light is known: the sun as it arrives here after its shadow also wanders about inside, hollows lie darker, and
// polished things mirror the painted sky, more and more toward the edge.
const LIGHTS = /* glsl */ `{
  reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * gCave * 0.86 + gInner * (uSunCol * 0.34 + directLight.color * 0.66); reflectedLight.directDiffuse *= 0.35 + 0.65 * gCave;
  if (gGloss > 0.0) {
    vec3 nw = inverseTransformDirection(normal, viewMatrix), vv = normalize(cameraPosition - vW); float f = pow(1.0 - clamp(dot(nw, vv), 0.0, 1.0), 4.0);
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, textureLod(tDome, reflect(-vv, nw), gBlur).rgb * mix(vec3(0.045 + 0.60 * f), diffuseColor.rgb, metalnessFactor), gGloss);
  }
}`;

// A material of its own for something that moves or lights up: `more` runs after BODY and may change col, rough and glow.
// `move` is GLSL for the corners, which may change `moved` and `objectNormal` before a piece is put in its place, and
// `parts` declares what it needs. All of it works the same on Low.
export const recipe = ({ uniforms = {}, pars = '', more = '', parts = '', move = '' } = {}) => ({
  flat: 0, colors: true, parts, move,
  uniforms: () => ({ tTiles: { get value() { return tiles(); } }, tDome: dome, ...uniforms }),
  pars: PARS + pars, body: BODY + more, light: 'vec3(0.8, 0.5, 0.5)', make: () => liteMaterial({ uniforms, pars, more, parts, move }),
});

export const surfaces = { candy: recipe() };

// Every full material needs to know where a corner was built, so ask for them here and not at `surface`.
const ready = new Set();
export function candy(kind = 'candy', instanced = false) {
  const m = surface(kind, instanced);
  if (ready.has(m)) return m;
  ready.add(m);
  const before = m.onBeforeCompile, { parts = '', move = '' } = surfaces[kind] ?? {};
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.vertexShader = `varying vec3 vRest, vRestN;\n${shader.vertexShader.replace('vS = uv;', 'vS = uv; vRest = position; vRestN = normal;')}`;
    if (move) shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${parts}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nvec3 moved = position;\n{ ${move} }`).replace('#include <begin_vertex>', 'vec3 transformed = moved;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', LIGHTS);
  };
  return m;
}
