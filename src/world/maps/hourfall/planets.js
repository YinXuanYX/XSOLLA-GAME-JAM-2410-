import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';

// The skins of the planets are painted once by the graphics card, from the direction out of the middle, and then used
// like any other picture: colour with roughness in alpha, and the slopes of the ground.
const NOISE = /* glsl */ `
float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fbm(vec3 p, int n) { float s = 0.0, a = 0.5; for (int i = 0; i < 9; i++) { if (i >= n) break; s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
float ridge(vec3 p, int n) { float s = 0.0, a = 0.5; for (int i = 0; i < 8; i++) { if (i >= n) break; float v = 1.0 - abs(vn(p) * 2.0 - 1.0); s += a * v * v; p = p * 2.07 + 9.7; a *= 0.5; } return s; }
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
precision highp float; varying vec2 vUv; ${NOISE}
const float PI = 3.14159265;
void at(vec3 d, out vec3 col, out float rough, out float high) { ${skin} }
vec3 way(vec2 uv) { float a = uv.x * 2.0 * PI, b = (uv.y - 0.5) * PI; return vec3(-cos(a) * cos(b), sin(b), sin(a) * cos(b)); }
void main() {
  vec3 c; float r, h; at(way(vUv), c, r, h);
  ${slopes ? `vec2 e = vec2(1.0 / 2048.0, 1.0 / 1024.0); vec3 k; float s, hx, hy; at(way(vUv + vec2(e.x, 0.0)), k, s, hx); at(way(vUv + vec2(0.0, e.y)), k, s, hy);
  float wide = max(0.08, cos((vUv.y - 0.5) * PI)); vec3 n = normalize(vec3(-(hx - h) * 0.01 / (e.x * 2.0 * PI * wide), -(hy - h) * 0.01 / (e.y * PI), 1.0)); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);` : 'gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), r);'}
}`;

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function paint(renderer, skin, slopes, size) {
  const target = new THREE.WebGLRenderTarget(size, size / 2, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, anisotropy: 8 });
  const material = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FRAG(skin, slopes), depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), scene = new THREE.Scene(), was = renderer.getRenderTarget();
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(was);
  quad.geometry.dispose();
  material.dispose();
  return target;
}

// How Low draws one: its picture, the sun on it and the light from all round.
const plain = () => new THREE.ShaderMaterial({
  uniforms: { ...ATMOS, map: { value: null } },
  vertexShader: 'varying vec2 vUv; varying vec3 vLit; uniform vec3 uSunDir, uSunCol, uFillSky, uFillGround; void main() { vUv = uv; vec3 n = normalize(mat3(modelMatrix) * normal); vLit = mix(uFillGround, uFillSky, n.y * 0.5 + 0.5) + max(0.0, dot(n, uSunDir)) * uSunCol * 0.31; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 vUv; varying vec3 vLit; uniform sampler2D map; void main() { vec3 c = texture2D(map, vUv).rgb; gl_FragColor = vec4(c * c * vLit, 1.0); }',
});

// A planet with its skin still blank. `bake` paints it, once there is a renderer to do it with.
export class Planet {
  constructor(name, radius, { spin = 0.03, tilt = 0.4, light = false } = {}) {
    this.name = name;
    this.spin = spin;
    this.root = new THREE.Group();
    this.root.rotation.z = tilt;
    const m = this.material = light ? plain() : new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.userData.planet = name;
    if (!light) m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_fragment>', '#ifdef USE_MAP\nvec4 skin = texture2D(map, vMapUv); diffuseColor.rgb = skin.rgb * skin.rgb;\n#endif')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;\n#ifdef USE_MAP\nroughnessFactor = skin.a;\n#endif')
        // A thin veil of air catches the light at the edge.
        .replace('#include <opaque_fragment>', `outgoingLight += vec3(${name === 'earth' ? '0.16, 0.36, 0.72' : '0.10, 0.09, 0.08'}) * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), ${name === 'earth' ? '3.0' : '4.0'}) * max(0.0, dot(normalize(vNormal), normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz)) * 0.75 + 0.35) * (uHorizon + 0.35);\n#include <opaque_fragment>`);
    };
    if (!light) m.customProgramCacheKey = () => `hf-planet-${name === 'earth' ? 1 : 0}`;
    this.ball = new THREE.Mesh(light ? new THREE.SphereGeometry(radius, 36, 24) : new THREE.SphereGeometry(radius, 96, 64), m);
    this.ball.castShadow = this.ball.receiveShadow = true;
    this.root.add(this.ball);
    this.light = light;
    if (name === 'earth' && !light) {
      this.clouds = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.012, 80, 48), new THREE.ShaderMaterial({
        uniforms: { ...ATMOS }, transparent: true, depthWrite: false,
        vertexShader: 'varying vec3 vD, vN; void main() { vD = normalize(position); vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vD, vN; uniform vec3 uSunDir, uSunCol, uMid, uClock; ${NOISE} void main() { vec3 d = normalize(vD); float w = fbm(d * 2.4 + 3.0, 4), c = fbm(d * vec3(3.6, 6.2, 3.6) + w * 2.2 + uClock.x * 0.006, 6); float a = smoothstep(0.50, 0.70, c); gl_FragColor = vec4((uSunCol * 0.26 * max(0.0, dot(normalize(vN), uSunDir)) + uMid * 0.8 + 0.05), a * 0.92); }`,
      }));
      this.root.add(this.clouds);
    }
    if (name === 'saturn') {
      const ring = new THREE.RingGeometry(radius * 1.24, radius * 1.86, 128, 6);
      this.rings = new THREE.Mesh(ring, new THREE.ShaderMaterial({
        uniforms: { ...ATMOS, uR: { value: radius } }, transparent: true, side: THREE.DoubleSide,
        vertexShader: 'varying vec3 vP, vW; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vP, vW; uniform float uR; uniform vec3 uSunCol, uMid, uSunDir; ${NOISE} void main() { float r = length(vP.xy) / uR, k = vn(vec3(r * 60.0, 1.0, 1.0)) * 0.5 + vn(vec3(r * 190.0, 4.0, 1.0)) * 0.35 + vn(vec3(r * 18.0, 9.0, 1.0)) * 0.3; float gap = smoothstep(0.010, 0.022, abs(r - 1.625)), a = (0.30 + 0.75 * k) * gap * smoothstep(1.24, 1.28, r) * smoothstep(1.86, 1.83, r) * mix(0.55, 1.0, smoothstep(1.30, 1.45, r)); vec3 c = mix(vec3(0.46, 0.36, 0.24), vec3(0.88, 0.78, 0.60), k); gl_FragColor = vec4(c * (uSunCol * 0.17 + uMid * 0.55 + 0.05), a); }`,
      }));
      this.rings.rotation.x = Math.PI / 2;
      this.root.add(this.rings);
    }
  }

  bake(renderer, size) {
    if (this.size === size) return;
    this.dropped();
    this.size = size;
    this.targets = (this.light ? [false] : [false, true]).map((slopes) => paint(renderer, SKINS[this.name], slopes, size));
    if (this.light) { this.material.uniforms.map.value = this.targets[0].texture; return; }
    this.material.map = this.targets[0].texture;
    this.material.normalMap = this.targets[1].texture;
    this.material.normalScale.set(0.9, 0.9);
    this.material.needsUpdate = true;
  }

  update(time) {
    this.ball.rotation.y = time * this.spin;
    if (this.clouds) this.clouds.rotation.y = time * this.spin * 1.25;
  }

  dropped() { for (const t of this.targets ?? []) t.dispose(); }
  dispose() { this.dropped(); this.root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}

// The captive sun: cells of hot gas that boil up and sink, darker lanes between them, brightest in the middle.
export class Sun {
  constructor(radius, [x, y, z]) {
    this.root = new THREE.Group();
    this.root.position.set(x, y, z);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS },
      vertexShader: 'varying vec3 vD, vN, vV; void main() { vD = normalize(position); vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vD, vN, vV; uniform vec3 uClock; ${NOISE}
        float cells(vec3 p) { vec3 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), c = i + o; vec3 q = o + vec3(h3(c), h3(c + 1.7), h3(c + 3.1)) - f; float d = dot(q, q); if (d < a) { b = a; a = d; } else b = min(b, d); } return sqrt(b) - sqrt(a); }
        void main() {
          vec3 d = normalize(vD), n = normalize(vN), v = normalize(vV); float t = uClock.x, face = max(0.0, dot(n, v)); vec3 w = vec3(fbm(d * 3.0 + t * 0.05, 4), fbm(d * 3.0 + 7.0 - t * 0.04, 4), fbm(d * 3.0 + 13.0, 4)) - 0.5;
          float grain = smoothstep(0.02, 0.32, cells(d * 15.0 + w * 3.2 + t * 0.06)), big = fbm(d * 2.6 + w * 1.6 + t * 0.03, 5), spot = smoothstep(0.66, 0.76, fbm(d * 3.4 + 20.0 + t * 0.012, 5)), fila = ridge(d * 5.0 + w * 2.0 - t * 0.05, 5);
          float heat = 0.35 + 0.42 * grain + 0.55 * (big - 0.35) + 0.40 * fila - 0.75 * spot; heat *= mix(0.62, 1.0, pow(face, 0.45));
          vec3 c = mix(vec3(0.75, 0.10, 0.008), vec3(1.0, 0.36, 0.045), smoothstep(0.12, 0.50, heat)); c = mix(c, vec3(1.0, 0.72, 0.28), smoothstep(0.45, 0.85, heat)); c = mix(c, vec3(1.0, 0.93, 0.70), smoothstep(0.85, 1.25, heat));
          gl_FragColor = vec4(c * (0.42 + 1.15 * max(0.0, heat)), 1.0);
        }`,
    }));
    this.root.add(this.ball);
    this.corona = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, uR: { value: radius } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vQ; uniform float uR; void main() { vQ = position.xy * 2.0; vec4 m = viewMatrix * vec4(modelMatrix[3].xyz, 1.0); m.xy += position.xy * uR * 5.6; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vQ; uniform vec3 uClock; ${NOISE} void main() { float r = length(vQ) * 2.8, a = atan(vQ.y, vQ.x); if (r > 2.8) discard; float k = fbm(vec3(cos(a) * 2.6, sin(a) * 2.6, r * 0.7 - uClock.x * 0.10), 5), s = fbm(vec3(cos(a) * 9.0, sin(a) * 9.0, r * 0.3 - uClock.x * 0.05), 4); float glow = exp(-max(0.0, r - 0.92) * 2.6) * (0.30 + 0.95 * k) + exp(-max(0.0, r - 0.95) * 1.2) * s * s * 0.42; glow *= smoothstep(2.8, 1.5, r) * smoothstep(0.90, 1.0, r); gl_FragColor = vec4(mix(vec3(1.0, 0.30, 0.05), vec3(1.0, 0.68, 0.30), exp(-(r - 1.0) * 3.0)) * glow * 0.85, 1.0); }`,
    }));
    this.corona.frustumCulled = false;
    this.corona.position.copy(this.root.position);
  }

  dispose() { for (const m of [this.ball, this.corona]) { m.geometry.dispose(); m.material.dispose(); } }
}
