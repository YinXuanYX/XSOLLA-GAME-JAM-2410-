import * as THREE from 'three';
import { ATMOS } from '../../render/atmosphere.js';
import { Pass, target } from '../../render/pass.js';
import { cloudVolume, detailTexture } from '../../render/textures.js';
import { SQUALL } from './plan.js';
import { BODY } from './storm.js';

// The storm and its squalls for phones. Low has no picture of depth to march through, so each is painted once, by the same
// noise as the real one, and then lies on a shape of its own: the storm on a wall that bulges where the painting does, the
// squall on the inside of its tube.
const WIDE = 2600, LOW = -170, TALL = 830, RELIEF = 220;
const ACROSS = `float across(float u) { float x = u * 2.0 - 1.0; return sign(x) * pow(abs(x), 1.5) * ${WIDE.toFixed(1)}; }`;

// Seen from ahead. R how open it lies, G how much sun it gets, B how far it bulges, A how thick it is.
const FRONT = /* glsl */ `
varying vec2 vUv;
uniform vec3 uClock;
${BODY}
${ACROSS}
void main() {
  vec2 p = vec2(across(vUv.x), ${LOW.toFixed(1)} + vUv.y * ${TALL.toFixed(1)}); vec3 sun = normalize(vec3(0.42, 0.62, 0.55));
  float top = front(p) + 80.0, trans = 1.0, open = 0.0, lit = 0.0, deep = 0.0, weight = 0.0;
  for (int i = 0; i < 44; i++) {
    vec3 q = vec3(p, top - float(i) * 6.5); float x, dn = cloud(q, 0.0, x);
    if (dn < 0.002) continue;
    float s = exp(-(cloud(q + sun * 16.0, 0.4, x) * 1.3 + cloud(q + sun * 46.0, 0.8, x) * 2.0 + dn * 0.6)), up = cloud(q + vec3(0.0, 24.0, 10.0), 0.6, x), a = 1.0 - exp(-dn * 0.95), w = trans * a;
    open += w * (1.0 - 0.55 * up - 0.30 * dn); lit += w * s; deep += w * float(i) * 6.5; weight += w; trans *= 1.0 - a;
    if (trans < 0.02) break;
  }
  weight = max(weight, 0.001);
  gl_FragColor = vec4(open / weight, lit / weight, 1.0 - min(1.0, deep / weight / ${RELIEF.toFixed(1)}), 1.0 - trans);
}`;

// The wall of the tube unrolled: once round from left to right, and a stretch that repeats from top to bottom. R light,
// G a net of fine veins, B big shapes.
const WALL = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv;
uniform sampler3D tVolume;
void main() {
  float a = vUv.x * 6.2831853, trans = 1.0, light = 0.0, vein = 0.0, shape = 0.0, weight = 0.0;
  for (int i = 0; i < 24; i++) {
    float rho = 14.0 + float(i) * 2.4; vec3 n = vec3(cos(a) * rho * 0.0105, sin(a) * rho * 0.0105, vUv.y);
    float big = textureLod(tVolume, n, 0.0).r, mid = textureLod(tVolume, n * vec3(2.9, 2.9, 3.0) + vec3(big * 0.25, big * 0.25, 0.0), 0.0).r, fine = textureLod(tVolume, n * vec3(7.7, 7.7, 8.0) + vec3(mid * 0.2, mid * 0.2, 0.0), 0.0).g;
    float deep = rho - 30.0 + ((big - 0.5) * 1.35 + (mid - 0.5) * 0.60 + (fine - 0.62) * 0.30) * 24.0, dn = clamp(deep / 5.0, 0.0, 1.0);
    if (dn < 0.004) continue;
    float hollow = clamp(1.0 - deep / 15.0, 0.0, 1.0), k = 1.0 - exp(-dn * 0.55), w = trans * k;
    light += w * hollow * (0.35 + 0.65 * fine) * (0.45 + 0.9 * big); vein += w * pow(clamp(1.0 - abs(mid - 0.52) * 11.0, 0.0, 1.0), 4.0); shape += w * big; weight += w; trans *= 1.0 - k;
  }
  weight = max(weight, 0.001);
  gl_FragColor = vec4(light / weight, vein / weight, shape / weight, 1.0);
}`;

const STORM_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vQ, vW; varying float vFar, vFace;
uniform vec3 uAt, uWay, uYou; uniform float uThreat; uniform sampler2D tFront; uniform vec3 uClock;
${ACROSS}
FRONT_OF
vec3 at(vec2 uv) {
  vec2 p = vec2(across(uv.x), ${LOW.toFixed(1)} + uv.y * ${TALL.toFixed(1)}), e = vec2(0.012, 0.03);
  float bulge = (texture2D(tFront, uv).b * 2.0 + texture2D(tFront, uv + e).b + texture2D(tFront, uv - e).b + texture2D(tFront, uv + vec2(e.x, -e.y)).b + texture2D(tFront, uv - vec2(e.x, -e.y)).b) / 6.0;
  // Room to fly, until it has you: round you the wall gives way and leaves a cave. A hole in it would show the sky behind.
  vec3 you = uYou - uAt; float z = front(p) + 40.0 - ${RELIEF.toFixed(1)} * 0.55 * (1.0 - bulge), cave = smoothstep(135.0, 50.0, distance(p, vec2(dot(you, vec3(-uWay.z, 0.0, uWay.x)), you.y)));
  return vec3(p, mix(z, min(z, max(dot(you, uWay) - 80.0, -30.0)), cave));
}
void main() {
  vUv = uv; vQ = at(uv);
  vec3 side = vec3(-uWay.z, 0.0, uWay.x), n = normalize(cross(at(uv + vec2(0.012, 0.0)) - at(uv - vec2(0.012, 0.0)), at(uv + vec2(0.0, 0.03)) - at(uv - vec2(0.0, 0.03))));
  vW = uAt + side * vQ.x + vec3(0.0, vQ.y, 0.0) + uWay * vQ.z; vFar = distance(vW, cameraPosition);
  // Cloud has no edge. Where the wall turns away from you it thins out.
  vFace = dot(side * n.x + vec3(0.0, n.y, 0.0) + uWay * n.z, normalize(cameraPosition - vW));
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const STORM_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vQ, vW; varying float vFar, vFace;
uniform sampler2D tFront; uniform vec3 uClock, uMid, uHorizon, uSunCol, uYou; uniform vec4 uBolt[3];
void main() {
  // It boils: two looks at the painting climb and fade into one another.
  float t = uClock.x * 0.11, a = fract(t), b = fract(t + 0.5); vec2 climb = vec2(0.004, 0.030);
  vec4 s = mix(texture2D(tFront, vUv - climb * (a - 0.5)), texture2D(tFront, vUv + vec2(0.017, 0.0) - climb * (b - 0.5)), abs(a * 2.0 - 1.0));
  float power = max(uSunCol.r, max(uSunCol.g, uSunCol.b)) + 0.001, high = smoothstep(-70.0, 380.0, vQ.y);
  vec3 sky = uMid * 0.55 + uHorizon * 0.45; float glare = max(sky.r, max(sky.g, sky.b)) + 0.02;
  vec3 deep = mix(vec3(0.010, 0.013, 0.026), sky * 0.05, 0.4), pale = mix(vec3(0.115, 0.125, 0.175), sky / glare * 0.20, 0.45) * (0.55 + 0.45 * min(1.0, glare * 1.6));
  vec3 c = mix(deep, pale, clamp(s.r * (0.30 + 0.70 * high), 0.0, 1.0)) * 1.15 + uSunCol / power * s.g * (0.05 + 0.055 * power) * (0.35 + 0.65 * high) + vec3(0.010, 0.034, 0.030) * smoothstep(70.0, -40.0, vQ.y) * s.r;
  for (int i = 0; i < 3; i++) { vec3 v = vQ - uBolt[i].xyz; float d = dot(v, v); c += vec3(0.62, 0.70, 1.25) * uBolt[i].w * (exp(-d / 11000.0) + 0.11 * exp(-d / 120000.0)) * (0.35 + 0.9 * s.r); }
  c = mix(c, uHorizon * 0.55, smoothstep(300.0, 1500.0, vFar) * 0.55);
  float near = distance(vW, uYou), gone = smoothstep(42.0, 18.0, near);
  float face = max(smoothstep(0.03, 0.42, abs(vFace) + (s.r - 0.5) * 0.16), smoothstep(210.0, 120.0, near));
  gl_FragColor = vec4(c, s.a * face * smoothstep(0.0, 0.05, min(vUv.x, 1.0 - vUv.x)) * (1.0 - gone) * smoothstep(5.0, 30.0, vFar));
}`;

const TUBE_VERT = /* glsl */ `
attribute vec3 aTube; varying vec3 vT; varying float vFar; uniform float uOff;
void main() {
  vT = aTube; vFar = distance(position, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  // On the way in it takes over from what stands there, the far things first: it is drawn as if it were nearer and nearer.
  float near = mix(1.0, 0.03, smoothstep(250.0, 120.0, abs(uOff))); vec4 close = projectionMatrix * viewMatrix * vec4(cameraPosition + (position - cameraPosition) * near, 1.0);
  gl_Position.z = close.z / max(close.w, 0.001) * gl_Position.w;
}`;
const TUBE_FRAG = /* glsl */ `
varying vec3 vT; varying float vFar;   // once round 0 to 1, metres along, metres from the middle
uniform sampler2D tWall; uniform vec3 uClock, uSunCol, uHorizon, uLit[2], uShade[2], uGlow[2]; uniform vec4 uLook; uniform vec2 uVein; uniform float uShow, uOff;
void main() {
  float z = vT.y, f = clamp((abs(z) - 108.0) / 128.0, 0.0, 1.0) * smoothstep(32.0, 33.0, vT.z), wide = smoothstep(0.0, 0.5, f);
  float spin = uLook.x * (uClock.x * 0.37 + z * 0.0068 - log(max(vT.z, 5.0) / 30.0)) * 0.15915494;
  vec2 q = vec2(vT.x + spin, z / 113.6 - uClock.x * 0.035);
  vec3 s = texture2D(tWall, q).rgb, d = texture2D(tWall, q * vec2(3.0, 2.0) + vec2(0.0, 0.37)).rgb; float light = s.r * mix(1.0, 0.45, wide) + d.r * mix(0.25, 0.75, wide), big = mix(s.b, d.b, wide);
  float side = smoothstep(-90.0, 90.0, z), near = smoothstep(20.0, 210.0, abs(z)), arm = cos((vT.x + spin) * 6.2831853);
  vec3 lit = mix(uLit[0], uLit[1], side), shade = mix(uShade[0], uShade[1], side), glow = mix(uGlow[0], uGlow[1], side);
  vec3 dark = mix(vec3(0.012, 0.015, 0.030), vec3(0.165, 0.185, 0.290), light * light) + shade * 0.10 + (lit * 0.12 + glow * 0.42) * light * (0.12 + 0.88 * near), pale = mix(shade * 0.42, lit * 0.74 + glow * 0.10, clamp(light * 1.15 + 0.10 * near, 0.0, 1.0));
  vec3 c = mix(dark, pale, uLook.y) + uSunCol * 0.016 * light * wide; float ribbon = max(0.0, arm * (4.0 * arm * arm - 3.0));
  c += (glow * 0.9 + vec3(0.16, 0.22, 0.42)) * uLook.z * (ribbon * ribbon * (0.35 + 1.0 * big) + 0.8 * s.g) * 0.8;
  c += vec3(0.50, 0.62, 1.25) * uVein.y * (0.08 * light + exp(-pow((z - uVein.x) / 46.0, 2.0)) * (0.55 * light + 1.5 * s.g)) * (0.5 + uLook.w);
  if (uLook.w > 0.6) { float h = z + (d.b - 0.5) * 40.0, hoop = (fract(h / 78.0 + uClock.x * 0.62) - 0.5) * 78.0; c += vec3(0.42, 0.60, 1.40) * (exp(-hoop * hoop / 5.0) * 1.7 + exp(-hoop * hoop / 160.0) * 0.16) * smoothstep(0.25, 0.6, d.r + s.r); }
  c = mix(c, uHorizon * 0.7, smoothstep(160.0, 700.0, vFar) * 0.45);
  float rim = f + ((big - 0.5) * 1.35 + (d.r - 0.4) * 0.5) * 0.62;
  // The end you cannot see out of yet is closed by mist, with the light of the world to come in it.
  float lid = smoothstep(33.0, 30.0, vT.z), ahead = uOff * z;
  vec3 dawn = lit * 0.42 + glow * 0.46;
  c = mix(c, mix(mix(vec3(0.075, 0.086, 0.140), lit * 0.10 + glow * 0.34, 0.45), lit * 0.62 + glow * 0.12, uLook.y) * (0.45 + 0.9 * light) + dawn / (1.0 + max(dawn.r, max(dawn.g, dawn.b))) * exp(-vT.z * vT.z / 330.0) * smoothstep(-190.0, -30.0, uOff), smoothstep(34.0, 14.0, vT.z));
  // The end you come out of tears open ahead of you.
  float torn = smoothstep(0.0, 8.0, uOff) * step(0.0, z) * smoothstep(-20.0, 8.0, z - uOff) * max(smoothstep(0.50, 1.05, (z - 60.0) / 56.0 + (big - 0.5) * 1.5 + (light - 0.45) * 0.9), smoothstep(90.0, 114.0, z));
  gl_FragColor = vec4(c, (1.0 - smoothstep(0.34, 0.92, rim)) * mix(1.0 - torn, step(ahead, 0.0), lid) * uShow);
}`;

// A sheet of mist in front of you, but behind yourself, where the places change.
const MIST_VERT = 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * vec4(position.x * 13.0 / projectionMatrix[0][0], position.y * 13.0 / projectionMatrix[1][1], -12.5, 1.0); }';
const MIST_FRAG = /* glsl */ `
varying vec2 vQ; uniform sampler2D tDetail; uniform vec3 uClock, uLit[2], uGlow[2]; uniform vec4 uLook; uniform vec2 uVein; uniform float uOff, uShow;
void main() {
  float t = uClock.x, r = length(vQ), a = atan(vQ.y, vQ.x) * 0.15915494, w = texture2D(tDetail, vec2(a * 2.0 + r * 0.2, log(r + 0.05) * 0.35 - t * 0.55)).r, w2 = texture2D(tDetail, vQ * 0.22 + t * vec2(0.05, -0.09)).r;
  float side = smoothstep(-30.0, 30.0, uOff); vec3 lit = mix(uLit[0], uLit[1], side), glow = mix(uGlow[0], uGlow[1], side), dim = mix(vec3(0.075, 0.086, 0.140), lit * 0.10 + glow * 0.34, 0.45);
  vec3 c = mix(dim, lit * 0.62 + glow * 0.12, uLook.y) * (0.55 + 0.45 * w + 0.35 * w2) + glow * uLook.z * 0.4 * w + vec3(0.50, 0.62, 1.25) * uVein.y * 0.22;
  // The light of the world to come breaks through from ahead.
  vec3 dawn = uLit[1] * 0.42 + uGlow[1] * 0.46;
  c += dawn / (1.0 + max(dawn.r, max(dawn.g, dawn.b))) * exp(-r * r * 1.6) * smoothstep(-46.0, 6.0, uOff) * (0.55 + 0.6 * w);
  // Ahead of the middle you see it coming, past it you are out at once.
  float k = uOff < 0.0 ? smoothstep(-70.0, -14.0, uOff) : smoothstep(38.0, 6.0, uOff);
  gl_FragColor = vec4(c, clamp(k * (1.15 + 0.5 * (w - 0.5)), 0.0, 0.985) * uShow);
}`;

// The lids that close the tube reach from its wall to its middle.
const ROUND = 40, RINGS = 44, LID = [33, 28, 21, 13, 6, 0.4], LID_AT = 104;
export class LiteStorm {
  // The shaders it is painted with, for whoever wants them ready ahead.
  static brushes() { return [new Pass(FRONT), new Pass(WALL)].map(({ material }) => material); }

  constructor(storm) {
    const u = storm.uniforms, clear = { transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }, mesh = (geometry, vertexShader, fragmentShader, uniforms, order) => {
      const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...clear, vertexShader, fragmentShader, uniforms: { ...ATMOS, ...uniforms } }));
      m.frustumCulled = false;
      m.renderOrder = order;
      return m;
    };
    this.storm = storm;
    this.root = new THREE.Group();
    // The wall and the tube come after the place and before you. So does the sea of cloud, which the storm stands in front of.
    this.front = new THREE.Scene();
    this.off = { value: 0 };
    this.pictures = { tFront: { value: null }, tWall: { value: null } };
    const share = (...names) => Object.fromEntries(names.map((name) => [name, u[name]])), frontOf = BODY.slice(BODY.indexOf('float front(vec2 p)'), BODY.indexOf('float cloud('));
    this.wall = mesh(new THREE.PlaneGeometry(1, 1, 112, 40), STORM_VERT.replace('FRONT_OF', frontOf), STORM_FRAG, { tFront: this.pictures.tFront, ...share('uAt', 'uWay', 'uThreat', 'uBolt', 'uYou') }, 2);
    this.tube = mesh(tube(), TUBE_VERT, TUBE_FRAG, { tWall: this.pictures.tWall, uOff: this.off, ...share('uLit', 'uShade', 'uGlow', 'uLook', 'uVein', 'uShow') }, 3);
    this.mist = mesh(new THREE.PlaneGeometry(2, 2), MIST_VERT, MIST_FRAG, { tDetail: { value: detailTexture() }, uOff: this.off, ...share('uLit', 'uGlow', 'uLook', 'uVein', 'uShow') }, -6);
    this.root.add(this.mist);
    this.front.add(this.wall, this.tube);
    this.seam = undefined;
  }

  // Paints both pictures, in steps.
  *paint(renderer) {
    const still = { uAt: new THREE.Vector3(), uWay: new THREE.Vector3(0, 0, 1), uYou: new THREE.Vector3(0, -1e5, 0), uThreat: 0.5, uClock: { value: new Float32Array(3) } }, tVolume = cloudVolume();
    const front = new Pass(FRONT, { tVolume, ...still }), wall = new Pass(WALL, { tVolume });
    yield [front.material, wall.material];
    const wide = 1024, high = 384, strips = 12;
    this.maps = [target(wide, high, { type: THREE.UnsignedByteType }), target(512, 256, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })];
    this.maps[0].scissorTest = true;
    for (let i = 0; i < strips; i++) {
      this.maps[0].scissor.set(0, (i * high) / strips, wide, high / strips);
      const was = renderer.getRenderTarget();
      front.render(renderer, this.maps[0]);
      renderer.setRenderTarget(was);
      yield;
    }
    const was = renderer.getRenderTarget();
    wall.render(renderer, this.maps[1]);
    renderer.setRenderTarget(was);
    this.pictures.tFront.value = this.maps[0].texture;
    this.pictures.tWall.value = this.maps[1].texture;
    for (const pass of [front, wall]) pass.material.dispose();
    yield;
  }

  // `off` is how far you are past the middle of the squall.
  update(track, off, pipeline) {
    const { storm, front } = this;
    if (pipeline.sea && pipeline.sea.parent !== front) front.add(pipeline.sea);
    this.pipeline = pipeline;
    this.off.value = off;
    this.tube.visible = storm.uniforms.uShow.value > 0.01;
    this.mist.visible = this.tube.visible && off > -72 && off < 40;
    if (storm.seam !== this.seam) { this.seam = storm.seam; if (this.seam !== null) this.#bend(track, this.seam); }
  }

  // Lays the tube along the course.
  #bend(track, seam) {
    const { position, aTube } = this.tube.geometry.attributes;
    let k = 0;
    const ring = (z, rho, along = z) => {
      track.at(seam + z, _c);
      track.tangent(seam + z, _t);
      _r.set(-_t.z, 0, _t.x).normalize();
      _u.crossVectors(_r, _t);
      for (let j = 0; j <= ROUND; j++, k++) {
        // Never quite round.
        const a = (j / ROUND) * Math.PI * 2, wide = rho * (1 + 0.055 * Math.sin(a * 3 + z * 0.045) + 0.04 * Math.sin(a * 5 - z * 0.083 + 2)), x = Math.cos(a) * wide, y = Math.sin(a) * wide;
        position.setXYZ(k, _c.x + _r.x * x + _u.x * y, _c.y + _r.y * x + _u.y * y, _c.z + _r.z * x + _u.z * y);
        aTube.setXYZ(k, j / ROUND, along, rho);
      }
    };
    for (const end of [-1, 1]) for (const rho of LID) ring(end * LID_AT, rho, end * (LID_AT + (LID[0] - rho) * 2));
    for (let i = 0; i <= RINGS; i++) { const z = (i / RINGS - 0.5) * 2 * (SQUALL.half + 86), f = Math.min(1, Math.max(0, (Math.abs(z) - 108) / 128)); ring(z, 33 + 200 * f * f); }
    position.needsUpdate = aTube.needsUpdate = true;
  }

  dispose() {
    if (this.pipeline?.sea) this.pipeline.scene.add(this.pipeline.sea);
    for (const { geometry, material } of [this.wall, this.tube, this.mist]) { geometry.dispose(); material.dispose(); }
    for (const map of this.maps ?? []) map.dispose();
    this.root.removeFromParent();
  }
}
const _c = new THREE.Vector3(), _t = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();

function tube() {
  const n = (ROUND + 1) * (RINGS + 1 + 2 * LID.length), index = [], g = new THREE.BufferGeometry(), first = 2 * LID.length, open = Math.round((LID_AT / (SQUALL.half + 86) / 2 + 0.5) * RINGS);
  const band = (i) => { for (let j = 0; j < ROUND; j++) { const a = i * (ROUND + 1) + j, b = a + ROUND + 1; index.push(a, b, a + 1, b, b + 1, a + 1); } }, lid = (k) => { for (let i = 0; i < LID.length - 1; i++) band(k * LID.length + i); };
  // It has no depth, so what lies further along comes first and the rest is painted over it.
  lid(0);
  for (let i = RINGS - 1; i >= open; i--) band(first + i);
  lid(1);
  for (let i = open - 1; i >= 0; i--) band(first + i);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aTube', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setIndex(index);
  return g;
}
