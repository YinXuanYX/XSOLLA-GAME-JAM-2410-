import * as THREE from 'three';
import { ATMOS } from '../render/atmosphere.js';
import { registerSurface, surface, surfaceUniforms } from '../render/surfaces.js';
import { registerLight } from '../render/light.js';
import { damp } from '../core/noise.js';
import { join, crease, loft } from './shapes.js';
import { billboards, sideColor } from './markers.js';

const TAU = Math.PI * 2, { smoothstep, lerp, degToRad } = THREE.MathUtils;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _sway = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _p = new THREE.Vector3();

// The jewel is whatever is left between these planes: tilt in degrees, distance from the centre and where round it starts.
// The mesh and the light that bounces about inside both come from here.
const FOLDS = 6;
const CUT = [[37, 0.98, 0], [23, 1.01, 0.5], [0, 1.02, 0], [-20, 1.01, 0.5], [-31, 0.98, 0]];
const POLE = [CUT.at(-1), CUT[0]].map(([tilt, off]) => off / Math.sin(degToRad(tilt)));

// Polished gold, lit by the jewel it holds: `vColor` is how much of that light each corner gets.
registerSurface('gilt', { flat: 0, colors: true, body: `
  float rim = pow(1.0 - abs(dot(normalize(cameraPosition - vW), n)), 3.0);
  col = vec3(1.0, 0.65, 0.27); metal = 1.0; rough = 0.22;
  glow = vec3(1.0, 0.55, 0.18) * (0.055 + 0.22 * rim) + vColor;` });
registerLight('gilt', `vec3(1.0, 0.58, 0.17)
  #ifdef USE_INSTANCING_COLOR
    + instanceColor * 1.6 * max(0.0, -dot(normal, normalize(position)))
  #endif
`);

const BEAM = 110, JEWEL = 0, INLAY = 1, SHARD = 2;

// A lantern is red (0) or blue (1). One for either hand (2) is both, split down the middle as you see it.
const COLOURS = /* glsl */ `
#define TINT mix(vec3(1.0, 0.022, 0.050), vec3(0.008, 0.140, 1.0), side)
#define HOT mix(vec3(1.0, 0.46, 0.34), vec3(0.30, 0.68, 1.0), side)
float sideOf(float which, float across) { return which > 1.5 ? smoothstep(-0.05, 0.05, across) : which; }
`;

const CORE = {
  vertexShader: /* glsl */ `
    attribute vec2 aPart; attribute vec4 aLamp;
    varying vec3 vP, vN, vEye; varying vec4 vLamp; varying vec3 vPart; varying mat3 vTurn; varying float vAcross;
    void main() {
      float heat = aLamp.y, spin = aLamp.z;
      mat4 at = modelMatrix * instanceMatrix;
      float size = length(at[0].xyz);
      // Far away the cuts are finer than a pixel, so they melt into one clean glow and the jewel swells to fill its setting.
      float fine = smoothstep(0.012, 0.030, size / distance(cameraPosition, at[3].xyz));
      vec3 swell = aPart.x == ${JEWEL}.0 ? mix(vec3(1.42, 1.06, 1.42), vec3(1.0), fine) : vec3(1.0), p = position * swell;
      mat3 turn = mat3(1.0);
      if (aPart.x != ${INLAY}.0) {
        // Shards circle the other way and are thrown outward by a hook.
        bool shard = aPart.x == ${SHARD}.0;
        float a = shard ? aPart.y - spin * 1.7 : spin, c = cos(a), s = sin(a);
        turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
        if (shard) p = p * fine * (1.0 + heat * 0.8) + vec3(1.52 + heat * 2.1, 0.34 * sin(aPart.y * 2.0 + spin), 0.0);
        p = turn * p;
      }
      vec4 world = at * vec4(p, 1.0);
      vTurn = mat3(at) / size * turn;
      vP = position; vN = normal; vLamp = aLamp;
      vEye = (cameraPosition - at[3].xyz) * vTurn / size / swell;
      vPart = vec3(aPart, fine);
      vAcross = dot(world.xyz - at[3].xyz, vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])) / size;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vP, vN, vEye; varying vec4 vLamp; varying vec3 vPart; varying mat3 vTurn; varying float vAcross;
    uniform vec3 uSunDir, uSunCol, uZenith, uHorizon, uClock;
    ${COLOURS}
    float daylight(vec3 d) {
      float up = dot(mix(uHorizon, uZenith, smoothstep(0.0, 0.7, d.y)), vec3(0.33));
      return min(up, 0.8) * smoothstep(-0.5, 0.25, d.y) + 1.3 * pow(max(dot(d, uSunDir), 0.0), 40.0) * min(1.0, dot(uSunCol, vec3(0.33)));
    }
    // How far a ray inside the jewel gets, and the facet it meets.
    float across(vec3 p, vec3 d, out vec3 facet) {
      float best = 9.0;
      vec2 a = vec2(1.0, 0.0);
      for (int i = 0; i < ${FOLDS}; i++) {
        vec2 b = mat2(${[1, 1, -1, 1].map((k, i) => (k * (i % 3 ? Math.sin(TAU / FOLDS / 2) : Math.cos(TAU / FOLDS / 2))).toFixed(6)).join(', ')}) * a;
        vec3 n; float k, t;
        ${CUT.map(([tilt, off, turn]) => `
        n = vec3(${turn ? 'b' : 'a'}.x * ${Math.cos(degToRad(tilt)).toFixed(6)}, ${Math.sin(degToRad(tilt)).toFixed(6)}, ${turn ? 'b' : 'a'}.y * ${Math.cos(degToRad(tilt)).toFixed(6)});
        k = dot(n, d); t = (${off.toFixed(4)} - dot(n, p)) / max(k, 1e-4);
        if (k > 1e-4 && t < best) { best = t; facet = n; }`).join('')}
        a = mat2(${[1, 1, -1, 1].map((k, i) => (k * (i % 3 ? Math.sin(TAU / FOLDS) : Math.cos(TAU / FOLDS))).toFixed(6)).join(', ')}) * a;
      }
      return max(best, 0.0);
    }
    float heart(vec3 p, vec3 d, float reach) {
      vec3 c = p + d * clamp(-dot(p, d), 0.0, reach);
      return dot(c, c * vec3(1.0, 0.42, 1.0));
    }
    void main() {
      float heat = vLamp.y, power = vLamp.w + heat * 1.1, side = sideOf(vLamp.x, vAcross);
      vec3 d = normalize(vP - vEye), n = normalize(vN), c;
      if (vPart.x > 0.5) {
        float run = vPart.x < 1.5 ? pow(0.5 + 0.5 * sin(vPart.y * 9.0 - uClock.x * 2.6), 6.0) : 0.35 + 0.65 * abs(n.x);
        c = (TINT * 1.15 + HOT * (0.10 + 0.75 * run)) * (0.45 + 0.55 * power);
      } else {
        float mid = heart(vP, d, 9.0);
        vec3 bead = TINT * (0.035 + 1.25 * exp(-mid * 2.6)) + HOT * 1.15 * exp(-mid * 8.0);
        float lit = daylight(normalize(vTurn * n));
        vec3 ray = refract(d, n, 0.62), p = vP, facet;
        vec3 gem = TINT * (0.03 + 0.26 * lit);
        float through = 1.0;
        for (int i = 0; i < BOUNCES; i++) {
          float t = across(p, ray, facet), h = heart(p, ray, t);
          gem += through * (TINT * 0.95 * exp(-h * 3.4) + HOT * 1.5 * exp(-h * 30.0));
          p += ray * t;
          vec3 away = refract(ray, -facet, 1.61);
          if (dot(away, away) > 0.0) {
            gem += through * TINT * 0.55 * daylight(vTurn * away);
            through *= 0.45;
          }
          through *= 0.80;
          ray = reflect(ray, facet);
        }
        float skim = pow(1.0 - clamp(-dot(d, n), 0.0, 1.0), 4.0);
        gem += (0.06 + 0.45 * skim) * daylight(vTurn * reflect(d, n)) * mix(HOT, vec3(1.0), 0.5);
        // A thin line of light along every cut.
        gem += HOT * (0.10 + 0.45 * lit) * (1.0 - smoothstep(0.0, 0.035 + fwidth(vPart.y), vPart.y));
        c = mix(bead, gem, vPart.z) * power;
      }
      #ifdef LIGHT
        c = c / max(1.0, max(c.r, max(c.g, c.b)) * 0.92);
      #endif
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const HALO = {
  // Set back behind the lantern, so it never lies over the metal.
  vertexShader: /* glsl */ `
    attribute vec3 aPos; attribute vec4 aTint; attribute vec2 aSize; varying vec2 vQ; varying vec4 vTint; varying float vFill, vFar;
    uniform vec3 uSunDir;
    void main() {
      vQ = position.xy; vTint = aTint;
      // In front of the sun, and from far off, the glow fills the whole setting. The jewel would drown in a bright sky without it.
      vec3 way = aPos - cameraPosition;
      vFar = 1.0 - smoothstep(0.012, 0.030, aSize.y / length(way));
      vFill = max(smoothstep(0.955, 0.992, dot(normalize(way), uSunDir)), 0.95 * vFar);
      vec4 mv = viewMatrix * vec4(aPos, 1.0);
      mv.xy += position.xy * aSize.x;
      mv.xyz *= 1.0 + aSize.y * 1.6 / max(1.0, -mv.z);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    ${COLOURS}
    varying float vFill, vFar;
    void main() {
      float r = length(vQ), heat = vTint.y, side = sideOf(vTint.x, vQ.x);
      if (r > 1.0) discard;
      float edge = 1.0 - smoothstep(0.55, 1.0, r), mist = exp(-r * r * 6.5) * edge * vTint.w;
      // It covers what is behind it as well as shining.
      float cover = max(mist * 0.92, vFill * min(1.0, vTint.w * 1.7) * 0.985 * (1.0 - smoothstep(0.36, mix(0.60, 0.47, vFar), r)));
      float wave = 1.0 - smoothstep(0.0, 0.035 + 0.10 * (1.0 - heat), abs(r - 0.22 - 0.74 * (1.0 - heat * heat)));
      wave *= heat * edge * step(0.004, heat);
      gl_FragColor = vec4(TINT * (mist * (0.38 + 0.12 * vTint.z + heat) * (1.0 - 0.65 * vFar) + cover * vFill * 0.10) + mix(TINT, HOT, 0.6) * wave * 1.1, clamp(cover + wave * 0.3, 0.0, 1.0));
    }`,
};

function jewel() {
  const planes = CUT.flatMap(([tilt, off, turn]) => Array.from({ length: FOLDS }, (_, i) => {
    const a = ((i + turn) / FOLDS) * TAU, e = degToRad(tilt);
    return new THREE.Plane(new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), -off);
  }));
  const corners = [];
  planes.forEach((a, i) => planes.slice(i + 1).forEach((b, j) => planes.slice(i + j + 2).forEach((c) => {
    const det = a.normal.dot(_v.crossVectors(b.normal, c.normal));
    if (Math.abs(det) < 1e-6) return;
    const p = _v.clone().multiplyScalar(-a.constant)
      .addScaledVector(_s.crossVectors(c.normal, a.normal), -b.constant)
      .addScaledVector(_s.crossVectors(a.normal, b.normal), -c.constant).divideScalar(det);
    if (planes.every((q) => q.distanceToPoint(p) < 1e-5) && corners.every((q) => q.distanceToSquared(p) > 1e-8)) corners.push(p);
  })));
  const position = [], normal = [], inset = [];
  for (const { normal: n, constant } of planes) {
    const face = corners.filter((p) => Math.abs(n.dot(p) + constant) < 1e-4);
    if (face.length < 3) continue;
    const mid = face.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(face.length);
    const u = face[0].clone().sub(mid).normalize(), v = new THREE.Vector3().crossVectors(n, u);
    const angle = (p) => Math.atan2(_v.subVectors(p, mid).dot(v), _v.dot(u));
    face.sort((p, q) => angle(p) - angle(q));
    face.forEach((p, i) => [mid, p, face[(i + 1) % face.length]].forEach((q, corner) => { position.push(...q); normal.push(...n); inset.push(JEWEL, corner ? 0 : 1); }));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(inset, 2));
  return g;
}

// A bar bent round the centre that swells in the middle and runs out to a point at both ends.
// `t` runs from -0.5 to 0.5 along it and gives the angle, radius, half width and half depth there.
function bend({ radius, middle, sweep, width, depth, flare = 0 }, t) {
  const k = Math.cos(Math.PI * t) ** 0.7;
  return [degToRad(middle + t * sweep), radius + flare * Math.abs(2 * t) ** 3, width * k, depth * (0.35 + 0.65 * k) * Math.min(1, k * 3)];
}

// It has a flat face to the front and back with a bevel on either side.
function crescent(bar, steps) {
  const at = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
  const rings = Array.from({ length: steps - 1 }, (_, i) => {
    const [a, r, w, z] = bend(bar, (i + 1) / steps - 0.5);
    return [[-0.42, 1], [0.42, 1], [1, 0], [0.42, -1], [-0.42, -1], [-0.85, 0]].map(([out, front]) => at(a, r + out * w, front * z));
  });
  const tip = (t) => { const [a, r] = bend(bar, t); return at(a, r, 0); };
  return loft(rings, { capStart: tip(-0.5), capEnd: tip(0.5) });
}

// A line of light laid along the flat face of a bar.
function inlay(bar, face, steps) {
  const g = new THREE.PlaneGeometry(0.9, 1, steps, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [a, r, w, z] = bend(bar, -face * p.getX(i)), out = r + p.getY(i) * w * 0.38;
    p.setXYZ(i, Math.cos(a) * out, Math.sin(a) * out, face * (z + 0.012));
  }
  return g;
}

const RING = { radius: 2.02, middle: 180, sweep: 262, width: 0.30, depth: 0.17, flare: 0.16 };

// A long and a short cone, base to base, with four sharp sides.
const spike = (width, out, back, turn) => [
  new THREE.ConeGeometry(width, out, 4).rotateY(Math.PI / 4).translate(0, out / 2, 0),
  new THREE.ConeGeometry(width, back, 4).rotateY(Math.PI / 4).rotateX(Math.PI).translate(0, -back / 2, 0),
].map((g) => g.rotateZ(turn));

// The gold swells on one side. It hangs with that side to the left for red and to the right for blue.
function setting(simple) {
  const steps = simple ? 20 : 40, sides = simple ? 5 : 10, parts = [crescent(RING, steps)];
  parts.push(crescent({ radius: 1.72, middle: 0, sweep: 168, width: 0.13, depth: 0.10 }, simple ? 12 : 32).rotateY(0.62));
  parts.push(...spike(0.17, 1.05, 0.34, 0).map((g) => g.translate(0, 2.04, 0)));
  parts.push(...spike(0.19, 1.75, 0.38, Math.PI).map((g) => g.translate(0, -2.04, 0)));
  parts.push(...spike(0.20, 0.82, 0.46, Math.PI / 2).map((g) => g.translate(-2.16, 0, 0)));
  // The axle the jewel turns on: a cup over each end and a pin out to the ring.
  POLE.forEach((y, end) => {
    const s = end ? 1 : -1, cup = 0.30, reach = 2.02 - Math.abs(y) + 0.1;
    parts.push(new THREE.CylinderGeometry(s > 0 ? 0.075 : cup, s > 0 ? cup : 0.075, 0.30, sides).translate(0, y - s * 0.10, 0));
    if (reach > 0.05) parts.push(new THREE.CylinderGeometry(0.06, 0.06, reach, sides).translate(0, y + s * reach / 2, 0));
  });
  const g = crease(join(parts), 0.5), p = g.attributes.position, n = g.attributes.normal;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => {
    _v.fromBufferAttribute(p, i);
    const near = Math.exp(-0.5 * Math.max(0, _v.length() - 1.6)), faces = Math.max(0, -_v.normalize().dot(_s.fromBufferAttribute(n, i)));
    return Array(3).fill(near * faces * 0.6);
  }).flat(), 3));
  return g;
}

// Everything that shines, in one mesh: the jewel, the line of light set into the gold and the shards about it.
function core() {
  const position = [], normal = [], part = [];
  const add = (g, kind, phase) => {
    const flat = g.index ? g.toNonIndexed() : g, p = flat.attributes.position;
    position.push(...p.array);
    normal.push(...flat.attributes.normal.array);
    for (let i = 0; i < p.count; i++) part.push(...(phase ? [kind, phase(p.getX(i), p.getY(i))] : [flat.attributes.aPart.getX(i), flat.attributes.aPart.getY(i)]));
  };
  add(jewel());
  const along = (x, y) => Math.atan2(y, -x);
  for (const face of [-1, 1]) add(inlay(RING, face, 40), INLAY, along);
  for (let i = 0; i < 5; i++) add(new THREE.OctahedronGeometry(1, 0).scale(0.045, 0.16, 0.045), SHARD, () => (i / 5) * TAU);
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['aPart', part, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  return g;
}

const ROOM = 64;   // on a course without an end they take turns. No more than a dozen are ever in sight there

export class Lanterns {
  constructor(level) {
    this.level = level;
    const n = this.room = level.endless ? ROOM : level.lanterns.length;
    this.group = new THREE.Group();
    this.full = setting(false);
    this.simple = setting(true);
    this.frames = new THREE.InstancedMesh(this.full, surface('gilt', true), n);
    this.frames.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.frames.castShadow = true;
    this.cores = new THREE.InstancedMesh(core(), new THREE.ShaderMaterial({ uniforms: { ...ATMOS }, ...CORE, defines: { BOUNCES: 3 }, fog: false }), n);
    this.lamps = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.cores.geometry.setAttribute('aLamp', this.lamps);
    this.halos = billboards(n, HALO.fragmentShader, { vertexShader: HALO.vertexShader, blending: THREE.NormalBlending, premultipliedAlpha: true });
    // Two shafts of light leave the tips of the next lantern. They stay clear of the jewel, or they would pale it.
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, true), new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, uColor: { value: new THREE.Color() }, uPower: { value: 0 }, uGap: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec3 nn = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(nn, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec2 vUv; varying float vF; uniform vec3 uColor, uClock; uniform float uPower, uGap; void main(){ float up = abs(vUv.y - 0.5) * 2.0, fall = pow(1.0 - up, 2.0) * smoothstep(uGap, uGap * 1.9, up); float run = 0.75 + 0.25 * sin(vUv.y * 60.0 - uClock.x * 7.0); gl_FragColor = vec4(uColor * fall * run * pow(vF, 2.0) * uPower, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.beam.scale.set(1.5, BEAM, 1.5);
    for (const m of [this.frames, this.cores]) m.frustumCulled = false;
    this.group.add(this.frames, this.cores);
    this.heat = new Float32Array(n);
    this.grip = new Float32Array(n);
    this.lead = new Float32Array(n);
    this.turn = new Float32Array(n).fill(NaN);
    this.spin = Float32Array.from({ length: n }, (_, i) => i);
    this.whose = [];
  }

  // Where a lantern keeps its numbers. One that comes after another starts afresh.
  #seat(l) {
    const k = l.index % this.room;
    if (this.whose[k] !== l) { this.whose[k] = l; this.heat[k] = this.grip[k] = this.lead[k] = 0; this.turn[k] = NaN; }
    return k;
  }

  flare(lantern) { this.heat[this.#seat(lantern)] = 1; }

  setQuality(q) {
    const { material } = this.cores;
    if (!!material.defines.LIGHT === !!q.light) return;
    material.defines = q.light ? { BOUNCES: 1, LIGHT: 1 } : { BOUNCES: 3 };
    material.needsUpdate = true;
  }

  update(dt, time, run, camera, quality) {
    const { level, heat, grip, lead, turn, spin } = this, { aPos, aTint, aSize } = this.halos.geometry.attributes, { left, right } = run.flight.hooks;
    let next = null, nextSize = 1, count = 0, lamp = 0;
    const { position: you } = run.flight;
    const lamps = surfaceUniforms.uLamps.value;
    if (quality.detail) lamps.fill(0);
    const reachLimit = Math.min(900, quality.distance, level.sight), fade = reachLimit > 350 ? Math.min(400, reachLimit - 350) : 70;
    for (const l of level.lanterns) {
      const { swing } = l, held = left.lantern === l || right.lantern === l;
      // A swing is worth hooking until shortly before you leave it, not just where it begins.
      const ahead = swing ? Math.max(l.s - run.s, Math.min(20, l.until - run.s)) : l.s - run.s;
      if (Math.abs(ahead) > level.sight || level.hidden(l.s, run.s) || (swing && !held && run.s > l.to)) continue;
      if (Math.abs(ahead) > reachLimit && l.home.distanceToSquared(camera.position) > 380 ** 2) continue;
      const i = count++, k = this.#seat(l), p = swing ? level.lampOf(l, you, _p) : run.zip?.lantern === l ? run.flight.hooks[run.zip.side].anchor : level.lanternAt(l, run.clock);
      const used = run.clock - (run.used.get(l) ?? -99) < 1.4;
      if (!next && !used && ahead > 6 && !l.low) next = l;
      const isNext = next === l, distance = p.distanceTo(camera.position);
      heat[k] *= Math.exp(-dt * 3.2);
      grip[k] += (Number(held) - grip[k]) * damp(9, dt);
      lead[k] += (Number(isNext) - lead[k]) * damp(6, dt);
      const flare = heat[k], hold = grip[k], first = lead[k];
      spin[k] = (spin[k] + dt * (0.7 + first * 0.6 + hold * 2 + flare * 9)) % (TAU * 10);
      // A signed intensity carries the hook colour without adding lights to the scene.
      if (quality.detail && lamp < lamps.length && distance < 120 && !swing) {
        p.toArray(lamps, lamp);
        const near = 1 - smoothstep(distance, 78, 120);
        lamps[lamp + 3] = (l.side === 'left' ? -1 : 1) * near * (1 + flare);
        lamp += 4;
      }
      const reach = Math.min(1, Math.max(0, (reachLimit - Math.abs(ahead)) / fade)), which = swing ? 2 : Number(l.side !== 'left');
      // A lantern far ahead is drawn larger than it is, so it can be read from where the last one lets go.
      const far = distance * lerp(0.0138 + first * 0.0027, 0.0112 + first * 0.0024, smoothstep(distance, 95, 240)) * (quality.light ? 1.2 : 1);
      const near = 1.12 * (1 + first * (0.06 + 0.03 * Math.sin(time * 3.4)));
      const size = Math.max(near, lerp(far, near, smoothstep(distance, 190, 330))) * (1 + flare * 0.16) * (level.sight < Infinity ? reach : 1) * (swing ? 1.5 : l.low ? 0.7 : 1);
      // It turns its face to the player and sways. A hook whips the setting once round the jewel.
      const facing = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
      if (Number.isNaN(turn[k])) turn[k] = facing;
      turn[k] += Math.atan2(Math.sin(facing - turn[k]), Math.cos(facing - turn[k])) * damp(8, dt);
      _q.setFromAxisAngle(_v.set(0, 1, 0), turn[k] + (which === 1 ? Math.PI : 0));
      _q.multiply(_sway.setFromEuler(_e.set(Math.sin(time * 0.9 + k) * 0.10, Math.sin(time * 0.6 + k * 1.7) * 0.34, Math.cos(time * 0.7 + k) * 0.08 + flare ** 1.8 * TAU)));
      if (isNext) { nextSize = size; this.beam.position.copy(p); }
      _m.compose(_v.set(p.x, p.y + Math.sin(time * 1.1 + k) * 0.25, p.z), _q, _s.setScalar(size));
      this.frames.setMatrixAt(i, _m);
      this.cores.setMatrixAt(i, _m);
      const power = (ahead < 0 && !held ? 0.5 : 0.9 + first * 0.25) + hold * 0.3, color = sideColor(l.side), shed = power + flare * 2;
      this.lamps.setXYZW(i, which, flare, spin[k], power);
      this.frames.instanceColor.setXYZ(i, color.r * shed, color.g * shed, color.b * shed);
      const show = reach * smoothstep(ahead, -18, 6) * smoothstep(distance, 7, 20) * (1 - smoothstep(distance, 190, 330));
      aPos.setXYZ(i, _v.x, _v.y, _v.z);
      aTint.setXYZW(i, which, flare, first, Math.max(show * (0.8 + first * 0.2), hold * 0.6));
      aSize.setXY(i, show || flare > 0.01 || hold > 0.01 ? size * 5.2 : 0, size);
    }
    this.frames.geometry = quality.lod < Infinity ? this.simple : this.full;
    this.frames.count = this.cores.count = this.halos.geometry.instanceCount = count;
    this.frames.castShadow = quality.shadow > 1024;
    this.frames.instanceMatrix.needsUpdate = this.frames.instanceColor.needsUpdate = this.cores.instanceMatrix.needsUpdate = this.lamps.needsUpdate = true;
    aPos.needsUpdate = aTint.needsUpdate = aSize.needsUpdate = true;
    this.beam.visible = Boolean(next);
    if (next) {
      const u = this.beam.material.uniforms;
      u.uColor.value.copy(sideColor(next.side));
      u.uGap.value = nextSize * 2.4 / (BEAM / 2);
      u.uPower.value += (0.55 - u.uPower.value) * damp(4, dt);
      if (this.last !== next) u.uPower.value = 0;
      this.last = next;
    }
  }
}
