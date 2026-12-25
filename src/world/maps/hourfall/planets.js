import * as THREE from 'three';
import { made } from '../../../core/made.js';
import { ATMOS } from '../../../render/atmosphere.js';
import { NOISE } from './planet-noise.js';
import { SKIN } from './body.js';

const skinUrl = (name, kind) => new URL(`./skins/${name}-${kind}.webp`, import.meta.url).href;
export function preload({ light }, request) {
  for (const name of Object.values(SKIN)) {
    request(skinUrl(name, light ? 'low' : 'color'), 'image');
    if (!light && name !== 'saturn') request(skinUrl(name, 'normal'), 'image');
  }
}

// Keep the material's shader the same while its picture loads. A missing file leaves a tinted globe.
const COLORS = { mars: '#c58a6b', jove: '#c6a787', saturn: '#cbb590', earth: '#4172ad', moon: '#858480' };
function skin(name, kind, aside) {
  const pixel = document.createElement('canvas');
  pixel.width = pixel.height = 1;
  const ctx = pixel.getContext('2d');
  ctx.fillStyle = kind === 'normal' ? '#8080ff' : COLORS[name];
  ctx.fillRect(0, 0, 1, 1);
  const texture = new THREE.Texture(pixel);
  Object.assign(texture, { wrapS: THREE.RepeatWrapping, anisotropy: 8, flipY: false, needsUpdate: true });
  const url = skinUrl(name, kind);
  const image = () => new THREE.ImageLoader().loadAsync(url), ready = (aside ? unpack(url).catch(image) : image()).then((image) => {
    if (texture.userData.gone) return image.close?.();
    // The placeholder may already have immutable 1x1 storage on the GPU.
    texture.dispose();
    texture.image = image;
    texture.needsUpdate = true;
  }).catch(() => console.warn('Hourfall could not load', url));
  return { texture, ready };
}

// Unpacks a picture aside from the page. A plain image is unpacked by the upload, which would stop whoever is flying.
// Alpha is the roughness here. A browser that does not ask how to treat it would darken the colours with it.
async function unpack(url) {
  let asked = false;
  const image = await createImageBitmap(await (await fetch(url)).blob(), { get premultiplyAlpha() { asked = true; return 'none'; }, colorSpaceConversion: 'none' });
  if (!asked) throw new Error('unknown alpha');
  return image;
}

// Sends a picture to the graphics card, a big one in strips. All of it at once would hold the page up for 8 ms.
const STRIP = 256;
export function* send(renderer, texture) {
  const { image } = texture, { width, height } = image, gl = renderer.getContext();
  if (height <= STRIP || !(image instanceof ImageBitmap)) { renderer.initTexture(texture); yield; return; }
  // Three only makes room for a texture of this kind and leaves it to us to fill it.
  texture.isFramebufferTexture = true;
  renderer.initTexture(texture);
  delete texture.isFramebufferTexture;
  const bind = () => renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(texture).__webglTexture);
  for (let y = 0; y < height; y += STRIP) {
    yield;
    bind();
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, width, Math.min(STRIP, height - y), gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  }
  bind();
  gl.generateMipmap(gl.TEXTURE_2D);
  yield;
}

const globe = (radius, fine) => made(`hf globe ${radius} ${fine}`, () => new THREE.SphereGeometry(radius, ...(fine ? [96, 64] : [36, 24])));

// How Low draws one: its picture, the sun on it and the light from all round.
export const plain = () => new THREE.ShaderMaterial({
  uniforms: { ...ATMOS, map: { value: null } },
  vertexShader: 'varying vec2 vUv; varying vec3 vLit; uniform vec3 uSunDir, uSunCol, uFillSky, uFillGround; void main() { vUv = uv; vec3 n = normalize(mat3(modelMatrix) * normal); vLit = mix(uFillGround, uFillSky, n.y * 0.5 + 0.5) + max(0.0, dot(n, uSunDir)) * uSunCol * 0.31; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 vUv; varying vec3 vLit; uniform sampler2D map; void main() { vec3 c = texture2D(map, vUv).rgb; gl_FragColor = vec4(c * c * vLit, 1.0); }',
});

// Baked by tools/hourfall-planets.mjs. Only the clouds and the sun change during flight. A `small` one is only ever seen
// from afar, where the picture that Low has will do. `aside`: somebody is flying while it is made.
export class Planet {
  constructor(name, radius, { spin = 0.03, tilt = 0.4, light = false, small = false, aside = false } = {}) {
    this.spin = spin;
    this.root = new THREE.Group();
    this.root.rotation.z = tilt;
    const rough = light || small, m = light ? plain() : new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.userData.planet = name;
    if (!light) m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_fragment>', '#ifdef USE_MAP\nvec4 skin = texture2D(map, vMapUv); diffuseColor.rgb = skin.rgb * skin.rgb;\n#endif')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;\n#ifdef USE_MAP\nroughnessFactor = skin.a;\n#endif')
        // A thin veil of air catches the light at the edge.
        .replace('#include <opaque_fragment>', `outgoingLight += vec3(${name === 'earth' ? '0.16, 0.36, 0.72' : '0.10, 0.09, 0.08'}) * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), ${name === 'earth' ? '3.0' : '4.0'}) * max(0.0, dot(normalize(vNormal), normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz)) * 0.75 + 0.35) * (uHorizon + 0.35);\n#include <opaque_fragment>`);
    };
    if (!light) m.customProgramCacheKey = () => `hf-planet-${name === 'earth' ? 1 : 0}`;
    this.ball = new THREE.Mesh(globe(radius, !rough), m);
    this.ball.castShadow = this.ball.receiveShadow = true;
    this.root.add(this.ball);
    // The geometry worker never draws. Start the image requests only on the page.
    this.skins = [];
    if (typeof document !== 'undefined') {
      const color = skin(name, rough ? 'low' : 'color', aside);
      this.skins.push(color.texture);
      this.ready = color.ready;
      if (light) m.uniforms.map.value = color.texture;
      else {
        m.map = color.texture;
        if (name !== 'saturn' && !small) {
          const normal = skin(name, 'normal', aside);
          this.skins.push(normal.texture);
          if (aside) this.ready = Promise.all([color.ready, normal.ready]);
          m.normalMap = normal.texture;
          m.normalScale.set(0.9, 0.9);
        }
      }
    }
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

  update(time) {
    this.ball.rotation.y = time * this.spin;
    if (this.clouds) this.clouds.rotation.y = time * this.spin * 1.25;
  }

  dispose() {
    for (const texture of this.skins) { texture.userData.gone = true; texture.dispose(); texture.image.close?.(); }
    this.root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
}

// The captive sun: cells of hot gas that boil up and sink, darker lanes between them, brightest in the middle.
export class Sun {
  constructor(radius, [x, y, z]) {
    this.root = new THREE.Group();
    this.root.position.set(x, y, z);
    this.ball = new THREE.Mesh(globe(radius, true), new THREE.ShaderMaterial({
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
