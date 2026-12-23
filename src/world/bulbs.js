import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../render/atmosphere.js';
import { LIVE_GLSL, registerSurface, surfaceUniforms } from '../render/surfaces.js';
import { damp } from '../core/noise.js';
import { signArrow, signShapes } from './signs.js';
import { made } from '../core/made.js';

// uChase is the brightness of the four bulb groups. uLive says which signs are switched on.
const { uChase, uLive } = surfaceUniforms;
const RATE = 1.25, REST = 0.34, DEEP = 8;

// Two maps per arrow. `pools` holds how much light each bulb group throws on the enamel.
// `plan` holds the distance to the edge, to the closest bulb and to the painted field, which decide paint and wear.
const gapTo = (points, x, y) => {
  let best = DEEP, within = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[j], [bx, by] = points[i], ex = bx - ax, ey = by - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    best = Math.min(best, Math.hypot(x - ax - ex * t, y - ay - ey * t));
    if ((ay > y) !== (by > y) && x < (ex * (y - ay)) / ey + ax) within = !within;
  }
  return within ? best : -best;
};
function maps({ points, field, bulbs, box, size }) {
  const w = 384, h = Math.max(32, Math.round((w * size.y) / size.x)), pools = new Uint8Array(w * h * 4), plan = new Uint8Array(w * h * 4);
  const lift = 0.62, near = 5.5;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = box.min.x + ((i + 0.5) / w) * size.x, y = box.min.y + ((j + 0.5) / h) * size.y, k = (j * w + i) * 4;
    const sum = [0, 0, 0, 0];
    let close = 9;
    for (const [bx, by, group] of bulbs) {
      const d2 = (bx - x) ** 2 + (by - y) ** 2;
      close = Math.min(close, d2);
      if (d2 < near * near) sum[group] += (lift ** 3) / (d2 + lift * lift) ** 1.5;
    }
    for (let g = 0; g < 4; g++) pools[k + g] = Math.min(255, (sum[g] / 1.2) * 255);
    plan[k] = (Math.max(0, gapTo(points, x, y)) / DEEP) * 255;
    plan[k + 2] = Math.min(1, Math.max(0, 0.5 + gapTo(field, x, y))) * 255;
    plan[k + 1] = Math.min(1, Math.sqrt(close) / 2) * 255;
  }
  const texture = (data) => {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return { tPools: { value: texture(pools) }, tPlan: { value: texture(plan) }, uSize: { value: size } };
}

for (const name of signShapes) registerSurface(`sign_${name}`, {
  flat: 0,
  uniforms: () => made(`bulbs ${name}`, () => maps(signArrow(name))),
  pars: `uniform sampler2D tPools, tPlan; uniform vec4 uChase; uniform vec2 uSize; ${LIVE_GLSL}`,
  body: /* glsl */ `
    vec2 m = vS * uSize; vec4 plan = texture2D(tPlan, vS);
    float edge = plan.r * ${DEEP.toFixed(1)}, socket = plan.g * 2.0;
    vec4 b = tri(vW, n, 0.13), d = tri(vW, n, 0.55), f = tri(vW, n, 1.9);
    float side = abs(n.x) > abs(n.z) ? vW.z : vW.x;
    float run = texture2D(tDetail, vec2(side * 0.23, vW.y * 0.017)).r, thin = texture2D(tDetail, vec2(side * 0.9, vW.y * 0.03)).r;
    float border = smoothstep(0.56, 0.44, plan.b);
    vec3 paint = mix(vec3(0.88, 0.43, 0.045), vec3(0.016, 0.017, 0.024), border);
    paint *= 0.80 + 0.34 * b.r;
    float grime = smoothstep(0.44, 0.72, run * 0.62 + thin * 0.42);
    paint = mix(paint, vec3(0.070, 0.042, 0.026), grime * mix(0.52, 0.25, border));
    float wear = b.r * 0.46 + d.r * 0.36 + f.b * 0.24 + smoothstep(1.0, 0.5, edge) * 0.10 + smoothstep(0.62, 0.38, socket) * 0.10;
    float chip = smoothstep(0.645, 0.665, wear), halo = smoothstep(0.585, 0.66, wear);
    col = mix(paint, paint * vec3(0.62, 0.42, 0.34), halo * 0.7);
    col = mix(col, mix(vec3(0.17, 0.062, 0.026), vec3(0.33, 0.30, 0.28), smoothstep(0.5, 0.62, f.r)), chip);
    float seam = min(abs(fract(m.x / 4.5 + 0.21) - 0.5), abs(fract(m.y / 4.5 + 0.37) - 0.5)) * 4.5;
    float gap = smoothstep(0.055, 0.02, seam);
    col *= 1.0 - gap * 0.75;
    metal = chip * 0.45; rough = 0.24 + grime * 0.34 + chip * 0.3 + (f.b - 0.5) * 0.12;
    bump = -chip * 0.02 - gap * 0.05 + b.r * 0.05 + f.r * 0.004;
    float lit = dot(texture2D(tPools, vS), uChase) * livePower(vW);
    glow = (col + 0.012) * vec3(1.0, 0.66, 0.30) * lit * 5.2;`,
});

const COMMON = /* glsl */ `
  uniform vec4 uChase; ${LIVE_GLSL}
  float glowOf(float g) { return g > 3.5 ? dot(uChase, vec4(0.25)) : g > 2.5 ? uChase.w : g > 1.5 ? uChase.z : g > 0.5 ? uChase.y : uChase.x; }`;

const GLASS = {
  vertexShader: /* glsl */ `
    attribute vec4 aSpot; varying vec3 vN, vP, vLocal, vIn; varying float vE; varying float vUp; ${COMMON}
    void main() {
      vE = glowOf(aSpot.z) * livePower(modelMatrix[3].xyz); vUp = position.z;
      vec4 w = modelMatrix * vec4(position + vec3(aSpot.xy, 0.0), 1.0);
      vP = w.xyz; vN = mat3(modelMatrix) * normal; vLocal = position; vIn = (w.xyz - cameraPosition) * mat3(modelMatrix);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vN, vP, vLocal, vIn; varying float vE; varying float vUp; ${SKY_GLSL}
    void main() {
      vec3 N = normalize(vN), ray = vP - cameraPosition, view = normalize(ray);
      float f = clamp(-dot(N, view), 0.0, 1.0), fresnel = 0.04 + 0.96 * pow(1.0 - f, 5.0);
      // Four LED filaments stand round a post inside amber glass. The eye ray is followed into the
      // globe, so they shift against the shell as you fly past.
      vec3 dir = normalize(vIn), at = (vLocal - vec3(0.0, 0.0, 0.70)) / 0.435;
      float hot = 0.0, near = smoothstep(64.0, 24.0, length(ray));
      for (int i = 0; i < 4; i++) {
        float a = float(i) * 1.5708 + 0.6; vec3 foot = vec3(cos(a) * 0.34, sin(a) * 0.34, 0.0);
        vec3 w0 = at - foot; float along = dir.z, k = max(1.0 - along * along, 0.02);
        float s = (along * w0.z - dot(dir, w0)) / k, h = clamp(w0.z + s * along, -0.52, 0.50);
        vec3 gap = w0 + dir * max(0.0, dot(vec3(0.0, 0.0, h) - w0, dir)) - vec3(0.0, 0.0, h);
        float d2 = dot(gap, gap);
        hot += exp(-d2 * 170.0) * 4.2 + 0.030 / (0.045 + d2);
      }
      float depth = f * f;
      vec3 amber = mix(vec3(0.42, 0.070, 0.004), vec3(1.0, 0.40, 0.055), smoothstep(0.05, 0.85, f));
      vec3 c = amber * (0.035 + (0.30 + 0.75 * depth) * vE);
      c += vec3(1.0, 0.70, 0.34) * vE * mix(depth * depth * 5.2, hot * (0.35 + 0.65 * f) * 1.35, near);
      c *= mix(0.30, 1.0, smoothstep(0.27, 0.62, vUp));
      vec3 bounce = reflect(view, N);
      c += skyBase(normalize(vec3(bounce.x, abs(bounce.y), bounce.z))) * fresnel;
      c += uSunCol * pow(max(dot(bounce, uSunDir), 0.0), 220.0) * 2.5;
      gl_FragColor = vec4(applyAir(c, cameraPosition, ray), 1.0);
    }`,
};

const HALO = {
  vertexShader: /* glsl */ `
    attribute vec4 aSpot; varying vec2 vQ; varying float vE; ${COMMON} ${SKY_GLSL}
    void main() {
      vQ = position.xy;
      vec3 n = normalize(modelMatrix[2].xyz);
      vec4 w = modelMatrix * vec4(aSpot.xy, 0.72, 1.0);
      vec3 ray = w.xyz - cameraPosition; float d = length(ray), scale = length(modelMatrix[0].xyz);
      float size = max(aSpot.w * scale, 0.0042 * d), facing = smoothstep(0.02, 0.35, -dot(n, ray / d));
      vE = glowOf(aSpot.z) * livePower(modelMatrix[3].xyz) * facing * (1.0 - airAmount(cameraPosition, ray) * 0.75) * (aSpot.z > 3.5 ? 0.13 : mix(0.13, 0.36, smoothstep(25.0, 110.0, d)));
      vec4 mv = viewMatrix * w; mv.xy += position.xy * size; mv.xyz *= 1.0 - min(0.02, 1.2 / d);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vQ; varying float vE;
    void main() { float r = length(vQ); if (r > 1.0) discard; float k = 1.0 - r;
      gl_FragColor = vec4(vec3(1.0, 0.50, 0.13) * (k * k * k) * vE, 1.0); }`,
};

function spots(source, list) {
  const g = new THREE.InstancedBufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) if (name !== 'uv') g.setAttribute(name, attribute);
  g.setIndex(source.index);
  g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(Float32Array.from(list.flat()), 4));
  g.instanceCount = list.length;
  return g;
}

function globe(detail) {
  const profile = [[0.17, 0.25], [0.20, 0.36], [0.35, 0.50], [0.435, 0.70], [0.40, 0.90], [0.27, 1.05], [0.11, 1.12], [0, 1.135]];
  const g = new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), detail);
  return g.rotateX(Math.PI / 2);
}

// Every bulb of every sign on a course. One draw of glass and one of glow for each sign in view.
export class SignLights {
  constructor(level) {
    this.group = new THREE.Group();
    this.glow = new THREE.Group();
    this.items = [];
    const quad = new THREE.PlaneGeometry(2, 2), full = globe(22), few = globe(8);
    const glass = new THREE.ShaderMaterial({ ...GLASS, uniforms: { ...ATMOS, uChase, uLive } });
    const halo = new THREE.ShaderMaterial({ ...HALO, uniforms: { ...ATMOS, uChase, uLive }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const kits = new Map();
    for (const sign of level.signs) {
      if (!kits.has(sign.shape)) {
        const { bulbs, size } = signArrow(sign.shape), list = bulbs.map(([x, y, g]) => [x, y, g, 1.7]);
        const kit = { full: spots(full, list), few: spots(few, list), halo: spots(quad, [[0, 0, 4, size.x * 0.95], ...list]) };
        for (const g of Object.values(kit)) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), size.length() * 0.95);
        kits.set(sign.shape, kit);
      }
      const kit = kits.get(sign.shape), bulbs = new THREE.Mesh(kit.full, glass), glow = new THREE.Mesh(kit.halo, halo);
      for (const mesh of [bulbs, glow]) {
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(sign.placement.matrix);
      }
      this.group.add(bulbs);
      this.glow.add(glow);
      this.items.push({ sign, kit, bulbs, glow, power: 0, ahead: 0 });
    }
    this.kits = kits;
  }

  // Only the signs you need next are on. The rest stay dark, so a later lap never points you the wrong way.
  #power(dt, time, run) {
    for (const item of this.items) {
      const { sign } = item;
      item.ahead = sign.s + (sign.ahead ?? 0) - run.s;
      const on = item.ahead > -20 && item.ahead < (sign.lit ?? 330);
      item.power += (Number(on) - item.power) * damp(on ? 5 : 3, dt);
      item.shown = on && item.power < 0.6 && Math.sin(time * 67 + sign.s) + Math.sin(time * 41) < -0.35 ? item.power * 0.3 : item.power;
    }
    const live = this.items.filter((i) => i.power > 0.01).sort((a, b) => Math.abs(a.ahead) - Math.abs(b.ahead));
    uLive.value.forEach((v, i) => (live[i] ? v.set(...live[i].sign.position, live[i].shown) : v.set(0, 0, 0, 0)));
  }

  update(dt, time, run, camera, quality) {
    this.#power(dt, time, run);
    const beat = (g) => { const x = (((time * RATE - g / 4) % 1) + 1) % 1; return REST + (1 - REST) * Math.min(1, x * 14) * Math.exp(-x * 2.6); };
    uChase.value.set(beat(0), beat(1), beat(2), beat(3));
    for (const { sign, kit, bulbs, glow, power } of this.items) {
      const d = sign.position.distanceTo(camera.position) / sign.scale;
      glow.visible = power > 0.01 && d < Math.min(quality.distance, 1100);
      bulbs.visible = d < (quality.light ? 170 : 380);
      bulbs.geometry = d < (quality.light ? 0 : 130) ? kit.full : kit.few;
    }
  }

  dispose() {
    for (const kit of this.kits.values()) for (const g of Object.values(kit)) g.dispose();
    for (const { bulbs, glow } of this.items) { bulbs.material.dispose(); glow.material.dispose(); }
  }
}
