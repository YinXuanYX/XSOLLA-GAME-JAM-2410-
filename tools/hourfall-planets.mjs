// Regenerate Hourfall's planet textures with node tools/hourfall-planets.mjs.
// The crater and terrain shaders are expensive to compile, especially the three samples per normal.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { NOISE } from '../src/world/maps/hourfall/planet-noise.js';
import { SKIN } from '../src/world/maps/hourfall/body.js';

const CRATERS = /* glsl */ `
// Craters of one size: a bowl, a raised rim and a blanket thrown out round it.
vec2 craters(vec3 d, float k, float many) {
  vec3 p = d * k, i = floor(p); float h = 0.0, ray = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = i + vec3(x, y, z); float r = h3(c + 5.1); if (r > many) continue;
    vec3 o = c + vec3(h3(c), h3(c + 1.7), h3(c + 3.3)); float size = 0.16 + 0.34 * h3(c + 9.0), q = length(normalize(o) * k - p) / size; if (q > 2.4) continue;
    h += (q < 1.0 ? q * q * 1.25 - 1.0 + 0.10 * smoothstep(0.24, 0.0, q) * 3.0 : 0.25 * exp(-(q - 1.0) * 4.2)) * size; ray += (r < many * 0.10 ? 1.0 : 0.12) * exp(-q * 1.1) * (0.6 + 0.4 * vn(p * 9.0));
  }
  return vec2(h, ray);
}`;

// Each gives `col`, `rough` and `high`, the height of the ground in units of about a hundredth of the radius.
const SKINS = {
  mars: /* glsl */ `
    float a = fbm(d * 1.7 + 3.0, 8), b = fbm(d * 5.0 + a * 1.4, 7), c = ridge(d * 3.1 + 5.0, 7); vec2 k = craters(d, 5.0, 0.55), k2 = craters(d, 13.0, 0.6), k3 = craters(d, 34.0, 0.5);
    float rift = smoothstep(0.050, 0.0, abs(d.y + 0.10 + 0.10 * (fbm(d * 4.0, 5) - 0.5))) * smoothstep(0.1, 0.55, d.x) * smoothstep(0.35, 0.6, fbm(d * 9.0, 4) + 0.15);
    high = a * 5.0 + b * 1.7 + c * 1.6 + k.x * 5.0 + k2.x * 2.3 + k3.x * 0.8 - rift * 3.4;
    float dark = smoothstep(0.50, 0.66, fbm(d * 2.2 + 11.0, 6)); col = mix(vec3(0.62, 0.285, 0.125), vec3(0.78, 0.46, 0.25), smoothstep(0.35, 0.65, b)); col = mix(col, vec3(0.215, 0.125, 0.090), dark * 0.75); col *= 0.78 + 0.5 * fbm(d * 42.0, 4); col = mix(col, vec3(0.30, 0.13, 0.07), rift * 0.5);
    float ice = smoothstep(0.86, 0.905, abs(d.y) + (b - 0.5) * 0.14); col = mix(col, vec3(0.86, 0.87, 0.88), ice); high += ice * 0.7; rough = mix(0.95, 0.55, ice);`,
  jove: /* glsl */ `
    float y = d.y; vec3 q = d; q.x += 0.0; float w = fbm(vec3(d.xz * 3.0, y * 16.0) + 2.0, 6) - 0.5, curl = fbm(d * vec3(7.0, 26.0, 7.0) + w * 3.0, 6) - 0.5, l = y + w * 0.075 + curl * 0.020;
    float band = 0.5 + 0.5 * sin(l * 26.0 + 1.3 * sin(l * 9.0)), fine = fbm(vec3(l * 70.0, 1.0, 1.0) + curl * 1.5, 4);
    col = mix(vec3(0.60, 0.47, 0.33), vec3(0.36, 0.185, 0.095), smoothstep(0.30, 0.72, band)); col = mix(col, vec3(0.74, 0.64, 0.49), smoothstep(0.50, 0.78, fine) * 0.62); col = mix(col, vec3(0.24, 0.135, 0.085), smoothstep(0.52, 0.76, 1.0 - fine) * 0.55); col *= 0.80 + 0.45 * fbm(d * vec3(9.0, 40.0, 9.0) + curl * 4.0, 5);
    vec2 e = vec2(atan(d.z, d.x) - 0.7, (y + 0.33) * 2.1); float r = length(e * vec2(1.0, 1.0)) / 0.34, sw = fbm(vec3(cos(atan(e.y, e.x) + r * 5.0), sin(atan(e.y, e.x) + r * 5.0), r * 3.0) * 1.5, 5); col = mix(col, mix(vec3(0.60, 0.22, 0.11), vec3(0.80, 0.50, 0.34), sw), smoothstep(1.0, 0.72, r)); col = mix(col, vec3(0.86, 0.79, 0.68), smoothstep(0.16, 0.0, abs(r - 1.08)) * 0.7);
    col = mix(col, vec3(0.40, 0.36, 0.34), smoothstep(0.72, 0.98, abs(y)) * 0.65); high = curl * 0.35; rough = 0.62;`,
  saturn: /* glsl */ `
    float y = d.y, w = fbm(vec3(d.xz * 2.0, y * 12.0) + 7.0, 5) - 0.5, l = y + w * 0.022, band = 0.5 + 0.5 * sin(l * 34.0 + 1.1 * sin(l * 13.0)), fine = fbm(vec3(l * 60.0, 3.0, 1.0), 4);
    col = mix(vec3(0.62, 0.49, 0.30), vec3(0.42, 0.285, 0.155), smoothstep(0.30, 0.80, band) * 0.8); col = mix(col, vec3(0.74, 0.62, 0.43), smoothstep(0.5, 0.8, fine) * 0.5); col = mix(col, vec3(0.40, 0.42, 0.40), smoothstep(0.80, 0.98, abs(y)) * 0.6);
    // The shadow its rings throw on it.
    col *= 1.0 - 0.55 * smoothstep(0.050, 0.030, abs(y - 0.13)); high = 0.0; rough = 0.55;`,
  earth: /* glsl */ `
    float c = fbm(d * 1.55 + 21.3, 9) + 0.16 * (fbm(d * 4.1, 6) - 0.5), land = smoothstep(0.505, 0.517, c), m = ridge(d * 5.2 + 3.0, 7), lat = abs(d.y), dry = fbm(d * 2.6 + 40.0, 6), wood = fbm(d * 7.0 + 8.0, 6);
    float shelf = smoothstep(0.44, 0.507, c); vec3 sea = mix(vec3(0.006, 0.030, 0.085), vec3(0.018, 0.150, 0.215), shelf * shelf);
    vec3 green = mix(vec3(0.050, 0.095, 0.028), vec3(0.155, 0.165, 0.065), wood), sand = mix(vec3(0.52, 0.40, 0.235), vec3(0.40, 0.255, 0.130), wood); float desert = smoothstep(0.46, 0.58, dry) * smoothstep(0.62, 0.30, abs(lat - 0.30) * 2.0);
    vec3 ground = mix(green, sand, desert); ground = mix(ground, vec3(0.30, 0.26, 0.22), smoothstep(0.45, 0.72, m) * 0.7); ground = mix(ground, vec3(0.88), smoothstep(0.66, 0.80, m + lat * 0.25)); ground *= 0.80 + 0.45 * fbm(d * 50.0, 4);
    float ice = smoothstep(0.84, 0.90, lat + (wood - 0.5) * 0.18); col = mix(mix(sea, ground, land), vec3(0.88, 0.92, 0.95), ice); high = land * (0.8 + m * 2.6 * smoothstep(0.51, 0.60, c)) + ice * 0.5; rough = mix(mix(0.16, 0.88, land), 0.60, ice);`,
  moon: /* glsl */ `
    float a = fbm(d * 2.0 + 5.0, 8), sea = smoothstep(0.52, 0.62, fbm(d * 1.35 + 31.0, 5)); vec2 k = craters(d, 3.4, 0.62), k2 = craters(d, 9.0, 0.75), k3 = craters(d, 24.0, 0.72), k4 = craters(d, 60.0, 0.6);
    high = a * 2.2 + (k.x * 6.5 + k2.x * 3.4) * (1.0 - sea * 0.65) + k3.x * 1.5 + k4.x * 0.55 - sea * 1.4;
    col = mix(vec3(0.300, 0.288, 0.270), vec3(0.098, 0.098, 0.106), sea * 0.88) * (0.62 + 0.75 * fbm(d * 14.0, 6)); col += vec3(0.17, 0.165, 0.155) * min(1.0, k.y + k2.y * 0.8 + k3.y * 0.5) * 0.6; rough = 0.96;`,
};

const FRAG = (skin, slopes) => /* glsl */ `
precision highp float; in vec2 vUv; out vec4 fragColor; ${NOISE} ${CRATERS}
const float PI = 3.14159265;
void at(vec3 d, out vec3 col, out float rough, out float high) { ${skin} }
vec3 way(vec2 uv) { float a = uv.x * 2.0 * PI, b = (uv.y - 0.5) * PI; return vec3(-cos(a) * cos(b), sin(b), sin(a) * cos(b)); }
void main() {
  vec3 c; float r, h; at(way(vUv), c, r, h);
  ${slopes ? `vec2 e = vec2(1.0 / 2048.0, 1.0 / 1024.0); vec3 k; float s, hx, hy; at(way(vUv + vec2(e.x, 0.0)), k, s, hx); at(way(vUv + vec2(0.0, e.y)), k, s, hy);
  float wide = max(0.08, cos((vUv.y - 0.5) * PI)); vec3 n = normalize(vec3(-(hx - h) * 0.01 / (e.x * 2.0 * PI * wide), -(hy - h) * 0.01 / (e.y * PI), 1.0)); fragColor = vec4(n * 0.5 + 0.5, 1.0);` : 'fragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), r);'}
}`;

const out = new URL('../src/world/maps/hourfall/skins/', import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync),
  headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'],
});

try {
  const page = await browser.newPage();
  for (const name of Object.values(SKIN)) {
    // Saturn's height is constant, so it needs no normal map.
    for (const slopes of name === 'saturn' ? [false] : [false, true]) {
      const start = Date.now();
      const files = await page.evaluate(({ fragment, slopes }) => {
        const w = 2048, h = w / 2, canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false });
        const program = gl.createProgram();
        function attach(type, source) {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, '#version 300 es\n' + source);
          gl.compileShader(shader);
          gl.attachShader(program, shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        }
        attach(gl.VERTEX_SHADER, 'out vec2 vUv; void main() { vUv = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0); gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0); }');
        attach(gl.FRAGMENT_SHADER, fragment);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const rgba = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        if (gl.isContextLost() || gl.getError() || !rgba.some(Boolean)) throw Error('Planet bake failed');
        gl.getExtension('WEBGL_lose_context')?.loseContext();

        // Store rows in texture order. The game uploads them without flipping.
        const image = document.createElement('canvas');
        image.width = w; image.height = h;
        image.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer), w, h), 0, 0);
        const encode = (c) => c.toDataURL('image/webp', 0.91).split(',')[1];
        if (slopes) return { normal: encode(image) };
        const low = document.createElement('canvas');
        low.width = 512; low.height = 256;
        const ctx = low.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, 0, 0, low.width, low.height);
        return { color: encode(image), low: encode(low) };
      }, { fragment: FRAG(SKINS[name], slopes), slopes });
      for (const [kind, data] of Object.entries(files)) {
        const file = name + '-' + kind + '.webp', bytes = Buffer.from(data, 'base64');
        if (bytes.toString('ascii', 8, 12) !== 'WEBP') throw Error('Expected WebP');
        writeFileSync(new URL(file, out), bytes);
        console.log(file, bytes.length, 'bytes,', Date.now() - start, 'ms');
      }
    }
  }
} finally { await browser.close(); }
