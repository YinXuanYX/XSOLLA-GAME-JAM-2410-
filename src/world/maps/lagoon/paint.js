import * as THREE from 'three';
import { ATMOS, LIGHT_AIR_GLSL } from '../../../render/atmosphere.js';
import { rng } from '../../setpieces/util.js';
import { FAR } from './karst.js';
import { clamp, mix, smooth } from './sdf.js';
import { made } from '../../../core/made.js';

// Low and Ultra Low draw all stone, sand and leaves of the bay from this one tile, 40 m wide and 80 m high:
// limestone with its light, cracks and rain streaks painted in, square-rooted, and leafy clumps in alpha.
const N = 512;

// Smooth noise 0 to 1 that repeats after `w` by `h` cells.
function noise(w, h, r) {
  const g = Float32Array.from({ length: w * h }, () => r());
  return (u, v) => {
    const x = u * w, y = v * h, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
    const i0 = ((i % w) + w) % w, i1 = (i0 + 1) % w, j0 = (((j % h) + h) % h) * w, j1 = (((j + 1) % h + h) % h) * w;
    return (g[j0 + i0] * (1 - s) + g[j0 + i1] * s) * (1 - t) + (g[j1 + i0] * (1 - s) + g[j1 + i1] * s) * t;
  };
}

export const rockTile = () => made('rock tile', () => {
  const r = rng(5), f = (w, h) => noise(w, h, r), high = new Float32Array(N * N), out = new Uint8Array(N * N * 4), M = N - 1;
  const flute = f(11, 3), thin = f(31, 9), chunk = f(9, 15), knob = f(24, 40), grit = f(150, 190), warp = f(6, 4), crackA = f(13, 3), crackB = f(8, 5), eaten = f(8, 7);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, bed = v * 7 + warp(u, v) * 2.2, q = bed - Math.floor(bed);
    const crack = Math.min(1, Math.abs(crackA(u + warp(v, u) * 0.05, v) - 0.5) * 22 + smooth(0.52, 0.40, crackB(u, v)));
    high[y * N + x] = flute(u, v) * 1.5 + thin(u, v) * 0.55 + chunk(u, v) * 1.3 + knob(u, v) * 0.75 + grit(u, v) * 0.34 + (q < 0.86 ? q / 0.86 : (1 - q) / 0.14) * 0.75 + crack * 0.6;
  }
  const at = (x, y) => high[(y & M) * N + (x & M)];
  const tone = f(5, 4), run = f(21, 3), hair = f(74, 7), where = f(5, 5), rustA = f(13, 4), rustB = f(5, 5), pocket = f(30, 52);
  // Tufts of leaves, each a small ball lit from above, with dark between them.
  const W = 34, H = 68, tufts = Array.from({ length: W * H }, () => [0.5 + (r() - 0.5) * 0.9, 0.5 + (r() - 0.5) * 0.9, 0.62 + 0.5 * r(), 0.55 + 0.45 * r()]), blade = f(128, 256);
  const c = [0, 0, 0];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, h = at(x, y);
    const across = at(x + 2, y) - at(x - 2, y), down = at(x, y + 2) - at(x, y - 2), hollow = h - (at(x + 9, y) + at(x - 9, y) + at(x, y + 5) + at(x, y - 5)) / 4;
    const lit = clamp(1 - across * 0.34 - down * 0.62, 0.40, 1.42) * clamp(1 + hollow * 0.50, 0.45, 1.15);
    const grey = smooth(0.42, 0.68, tone(u, v) * 0.6 + chunk(v, u) * 0.4), black = smooth(0.52, 0.74, run(u + warp(v, u) * 0.03, v) * 0.36 + hair(u, v) * 0.26 + where(u, v) * 0.40), rust = smooth(0.55, 0.78, rustA(u, v) * 0.55 + rustB(u, v) * 0.5) * (1 - black * 0.7);
    const hole = smooth(0.74, 0.92, pocket(u, v)) * smooth(0.50, 0.66, eaten(u, v));
    for (let k = 0; k < 3; k++) {
      let a = mix([0.86, 0.775, 0.625][k], [0.68, 0.675, 0.645][k], grey);
      a = mix(a, [0.66, 0.345, 0.135][k], rust * 0.62);
      a = mix(a, [0.125, 0.125, 0.135][k], black * 0.76);
      c[k] = a * lit * (1 - 0.45 * hole);
    }
    const gx = u * W, gy = v * H, i = Math.floor(gx), j = Math.floor(gy);
    let best = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const [ox, oy, size, bright] = tufts[(((j + b) % H + H) % H) * W + ((i + a) % W + W) % W], dx = (i + a + ox - gx) / size, dy = (j + b + oy - gy) / size, d = dx * dx + dy * dy;
      if (d < 1) best = Math.max(best, Math.sqrt(1 - d) * bright * clamp(0.62 - dy * 0.6 + dx * 0.15, 0.12, 1.1));
    }
    const leaf = clamp(best * (0.62 + 0.75 * blade(u, v)) + 0.04);
    for (let k = 0; k < 3; k++) out[(y * N + x) * 4 + k] = Math.sqrt(clamp(c[k])) * 255;
    out[(y * N + x) * 4 + 3] = leaf * 255;
  }
  const tile = new THREE.DataTexture(out, N, N, THREE.RGBAFormat);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.magFilter = THREE.LinearFilter;
  tile.generateMipmaps = true;
  tile.needsUpdate = true;
  return tile;
});

// The air in front of a point, without the wall of fog the other courses need on Low: its colour, and how much of the
// point still shows through it.
export const AIR = /* glsl */ `
uniform vec3 uFogParams; ${LIGHT_AIR_GLSL}
vec4 air(vec3 w) {
  vec3 way = w - cameraPosition; float d = length(way), clear = exp(-uFogParams.x * d * 1.12 * exp(-max(w.y, 0.0) * 0.0022));
  return vec4(lightAir(normalize(vec3(way.x, max(way.y, 0.0) * 0.4, way.z))) * (1.0 - clear), clear);
}`;

const LIGHT = /* glsl */ `
uniform vec3 uSunCol;
vec3 daylight(vec3 n) {
  float sun = max(dot(n, uSunDir), 0.0);
  return mix(vec3(0.20, 0.26, 0.28), vec3(0.34, 0.45, 0.62), n.y * 0.5 + 0.5) + sun * uSunCol * 0.38;
}
vec3 leafTone(float seed, float hue) {
  vec3 c = mix(vec3(0.022, 0.066, 0.012), vec3(0.082, 0.160, 0.024), seed * 0.6 + hue * 0.4);
  return mix(c, vec3(0.18, 0.23, 0.04), smoothstep(0.86, 1.0, seed) * 0.6);
}`;

const FRAG = /* glsl */ `
uniform sampler2D tRock;
varying vec3 vP, vLit, vLeaf; varying vec2 vN, vMix; varying vec4 vAir;
void main() {
  // Walls take the picture from whichever side they face most, so one read is enough and streaks always run down.
  vec4 t = texture2D(tRock, (abs(vN.x) > abs(vN.y) ? vP.zy + vec2(17.0, 9.0) : vP.xy) * vec2(0.025, 0.0125));
  vec3 rock = t.rgb * t.rgb * vLit;
  rock *= 1.0 - 0.80 * smoothstep(3.0, 1.1, vP.y + t.a * 1.6);
  rock += vec3(0.0, 0.30, 0.33) * vMix.y * (0.25 + t.g);
  float green = smoothstep(0.30, 0.62, vMix.x + (t.a - 0.35) * 0.5);
  vec3 c = mix(rock, vLeaf * (0.30 + 2.0 * t.a), green);
  gl_FragColor = vec4(c * vAir.a + vAir.rgb, 1.0);
}`;

// Limestone. `aHold` is only there on the far copies: a centre and a radius. They fold away once the real rock is drawn.
export function rockMaterial(far = false) {
  return new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tRock: { value: rockTile() } }, defines: far ? { FAR: FAR.toFixed(1) } : {},
    vertexShader: /* glsl */ `
      varying vec3 vP, vLit, vLeaf; varying vec2 vN, vMix; varying vec4 vAir;
      ${AIR} ${LIGHT}
      #ifdef FAR
        attribute vec4 aHold; attribute float aGreen;
      #endif
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        p = modelMatrix * p; n = normalize(mat3(modelMatrix) * n);
        float open = min(uv.x, 1.0), cave = uv.y, slow = sin(p.x * 0.047 + sin(p.y * 0.05) * 1.7) * sin(p.z * 0.041 + p.y * 0.021 + 1.0);
        #ifdef FAR
          float green = aGreen;
        #else
          float green = smoothstep(0.26, 0.62, n.y + slow * 0.10) * smoothstep(3.5, 8.0, p.y) * (1.0 - cave) * smoothstep(0.1, 0.35, open);
        #endif
        green = max(green, step(1.5, uv.x) * 1.4);
        vP = p.xyz; vN = n.xz;
        vLit = daylight(n) * mix(0.30, 1.0, smoothstep(0.02, 0.80, open)) * (1.0 + 0.16 * slow) * mix(vec3(1.0), vec3(0.20, 0.30, 0.33), cave);
        vLeaf = leafTone(0.5 + 0.45 * slow, 0.5 + 0.5 * n.x) * daylight(normalize(n + vec3(0.0, 0.45, 0.0))) * mix(0.55, 1.0, open);
        vMix = vec2(green, cave * exp(-max(p.y, 0.0) * 0.06) * (0.6 + 0.4 * sin(p.x * 0.3 + p.y * 0.5) * sin(p.z * 0.27))); vAir = air(p.xyz);
        #ifdef FAR
          if (aHold.w > 0.0 && distance(cameraPosition, aHold.xyz) - aHold.w <= FAR) p.xyz = aHold.xyz;
        #endif
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: FRAG,
  });
}

// Bushes, tree crowns and palms: solid clumps, so nothing is cut out and nothing is drawn behind them.
// `position` is where the plant stands and `aOff` the way from there, so it can shrink into the rock when it is far off.
export function leafMaterial(reach) {
  return new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, tRock: { value: rockTile() } }, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aOff, aPaint; varying vec3 vP, vTint; varying vec2 vN; varying float vWood; varying vec4 vAir;
      ${AIR} ${LIGHT}
      void main() {
        vec3 off = aOff.xyz * 16.0, p = position + off * smoothstep(${reach.toFixed(1)}, ${(reach - 45).toFixed(1)}, distance(cameraPosition, position)), n = normalize(normal);
        vP = position + off; vN = n.xz;
        vTint = mix(leafTone(aPaint.z, aPaint.y), vec3(0.24, 0.20, 0.155), aPaint.w) * daylight(n) * mix(0.35, 1.12, aPaint.x);
        vWood = aPaint.w; vAir = air(p);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `uniform sampler2D tRock; varying vec3 vP, vTint; varying vec2 vN; varying float vWood; varying vec4 vAir;
      void main() {
        float leaf = texture2D(tRock, (abs(vN.x) > abs(vN.y) ? vP.zy + vec2(17.0, 9.0) : vP.xy) * vec2(0.025, 0.0125)).a;
        gl_FragColor = vec4(vTint * mix(0.26 + 2.05 * leaf, 0.9, vWood) * vAir.a + vAir.rgb, 1.0);
      }`,
  });
}

// Everything else solid: a colour per corner, and for sand a grain and a wet edge.
export function plainMaterial(colour, { sand = false, pars = '' } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...ATMOS, ...(sand ? { tRock: { value: rockTile() } } : {}) },
    vertexShader: /* glsl */ `
      varying vec3 vLit, vP; varying vec4 vAir; ${AIR} ${LIGHT} ${pars}
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        p = modelMatrix * p; n = normalize(mat3(modelMatrix) * n);
        float t = 0.48 + 0.29 * sin(dot(p.xyz, vec3(0.21, 0.38, 0.07))) + 0.18 * n.x;
        vec3 c = ${colour};
        vLit = ${sand ? 'c * (vec3(0.40, 0.46, 0.55) + max(dot(n, uSunDir), 0.0) * uSunCol * 0.36 * uv.x)' : 'c * daylight(n)'}; vP = p.xyz; vAir = air(p.xyz);
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `varying vec3 vLit, vP; varying vec4 vAir; ${sand ? 'uniform sampler2D tRock;' : ''}
      void main() {
        vec3 c = vLit;
        ${sand ? /* glsl */ `vec4 t = texture2D(tRock, vP.xz * vec2(0.055, 0.0275)); c *= 0.62 + 0.52 * t.g;
        c *= mix(vec3(0.50, 0.49, 0.47), vec3(1.0), smoothstep(0.10, 0.62, vP.y + t.a * 0.35));` : ''}
        gl_FragColor = vec4(c * vAir.a + vAir.rgb, 1.0);
      }`,
  });
}
