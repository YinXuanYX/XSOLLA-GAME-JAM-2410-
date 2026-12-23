import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { Trails } from './fleet.js';
import { BAYS, CORE, WIDE, hall } from './hall.js';
import { ENGINES, NACELLES, POD_SIZE } from './hull.js';
import { CYAN, HUES, MAGENTA, TAU, V } from './kit.js';
import { BREECH, DOORS, MAW, STERN, beside, track } from './route.js';

// Everything on the map that is made of nothing but light: the heart of the reactor, the beam that shoots you out, the
// fire of the great engines, the arrows that lead into the maw, and the shine on the gallery glass.

const additive = (o) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o });
const HEART = [CORE.x, (CORE.bottom + CORE.top) / 2, CORE.z], TALL = CORE.top - CORE.bottom;
const RINGS = [[20.5, 0.55, 0.42, 0.9], [25.8, 0.42, -0.62, -0.7], [31.0, 0.62, 0.20, 0.5]];

export class Plasma {
  constructor(level) {
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    this.inside = new THREE.Group();
    this.uniforms = { ...ATMOS, tDetail: { value: detailTexture() } };
    const { uniforms } = this, add = (parent, geometry, material, order = 0) => { const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, ...material })); m.frustumCulled = false; m.renderOrder = order; parent.add(m); return m; };
    this.solid = new THREE.Group();
    this.root.add(this.solid);

    // The column: a white-hot thread in a skin of violet that never holds still.
    const column = `varying vec3 vN, vW, vP; uniform sampler2D tDetail; uniform vec3 uClock;`;
    add(this.solid, new THREE.CylinderGeometry(7.4, 7.4, TALL, 40, 24, true).translate(...HEART), {
      vertexShader: /* glsl */ `${column} void main() { vec3 p = position; float a = atan(p.x - ${CORE.x.toFixed(1)}, p.z - ${CORE.z.toFixed(1)}), y = (p.y - ${HEART[1].toFixed(1)}) / ${(TALL / 2).toFixed(1)}; vec2 q = (p.xz - vec2(${CORE.x.toFixed(1)}, ${CORE.z.toFixed(1)})); q *= 0.62 + 0.42 * y * y + 0.05 * sin(a * 3.0 + p.y * 0.4 - uClock.x * 5.0) + 0.05 * sin(p.y * 0.55 + uClock.x * 7.0); p.xz = q + vec2(${CORE.x.toFixed(1)}, ${CORE.z.toFixed(1)}); vP = vec3(a, position.y, y); vN = normalize(vec3(q.x, 0.0, q.y)); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */ `${column} void main() { vec3 v = normalize(cameraPosition - vW); float look = abs(dot(v, vN)), t = uClock.x; vec2 q = vec2(vP.x * 0.32 + vP.y * 0.013, vP.y * 0.020);
          float a = texture2D(tDetail, q + vec2(t * 0.11, -t * 0.34)).r, b = texture2D(tDetail, q * 2.7 + a * 0.2 - vec2(t * 0.17, t * 0.62)).r, k = smoothstep(0.30, 0.72, a * 0.6 + b * 0.45);
          vec3 c = mix(vec3(0.34, 0.05, 0.95), vec3(0.12, 0.72, 1.0), smoothstep(-0.8, 0.8, vP.z)); gl_FragColor = vec4(c * (0.55 + 1.9 * k) + vec3(1.0, 0.92, 1.0) * pow(look, 2.4) * (0.9 + 1.7 * k), 1.0); }`,
    });
    this.halo = add(this.inside, new THREE.CylinderGeometry(15, 15, TALL + 10, 32, 1, true).translate(...HEART), additive({
      vertexShader: `${column} void main() { vP = position; vN = normal; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `${column} void main() { vec3 v = normalize(cameraPosition - vW); float look = abs(dot(v, normalize(vN))), y = (vP.y - ${HEART[1].toFixed(1)}) / ${(TALL / 2).toFixed(1)}, n = texture2D(tDetail, vec2(atan(vN.x, vN.z) * 0.32, vP.y * 0.012 - uClock.x * 0.21)).r; gl_FragColor = vec4(mix(vec3(0.42, 0.10, 1.0), vec3(0.10, 0.60, 1.0), smoothstep(-0.8, 0.8, y)) * pow(look, 3.0) * smoothstep(1.2, 0.5, abs(y)) * (0.18 + 0.38 * n), 1.0); }`,
    }), 3);
    // Three hoops of energy turn round it, each with a bright front that chases its own tail.
    this.hoops = RINGS.map(([R, w]) => { const m = add(this.solid, new THREE.TorusGeometry(R, w, 6, 96), {
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; uniform vec3 uClock; void main() { float a = fract(atan(vP.y, vP.x) / ${TAU.toFixed(5)} * 2.0 - uClock.x * 0.55), k = pow(a, 3.0); gl_FragColor = vec4(mix(${R > 24 ? 'vec3(0.90, 0.16, 0.72)' : 'vec3(0.08, 0.74, 1.0)'}, vec3(1.0), k * 0.55) * (0.55 + 3.2 * k), 1.0); }`,
    }); m.position.set(...HEART); return m; });
    // Light on the floor of the pit.
    add(this.inside, new THREE.CircleGeometry(66, 48).rotateX(-Math.PI / 2).translate(CORE.x + 12, CORE.low + 0.4, CORE.z), additive({
      vertexShader: 'varying vec2 vQ; void main() { vQ = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vQ; uniform vec3 uClock; uniform sampler2D tDetail; void main() { vec2 q = vQ - vec2(${CORE.x.toFixed(1)}, ${CORE.z.toFixed(1)}); float r = length(q), a = atan(q.y, q.x), t = uClock.x, wave = pow(fract(r / 17.0 - t * 0.55), 6.0), spoke = smoothstep(0.93, 1.0, cos(a * 24.0)) * step(36.0, r), n = texture2D(tDetail, q * 0.012 + t * 0.01).r; gl_FragColor = vec4((mix(vec3(0.80, 0.14, 0.70), vec3(0.10, 0.60, 0.95), smoothstep(30.0, 62.0, r)) * (wave * 0.75 + 0.10 + 0.25 * n) + vec3(0.12, 0.50, 0.70) * spoke * 0.55) * smoothstep(70.0, 44.0, r) * smoothstep(30.0, 36.0, r), 1.0); }`,
    }), 2);

    // The beam: streaks that wind along the line, from behind the reactor to well past the doors.
    const way = Array.from({ length: 24 }, (_, i) => level.flown(BREECH - 46 + (i / 23) * (DOORS - BREECH + 116)).clone());
    this.beam = add(this.fx, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(way), 60, 17, 28, false), additive({
      vertexShader: 'varying vec2 vUv; varying float vD; void main() { vUv = uv; vec4 mv = viewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vD; uniform sampler2D tDetail; uniform vec3 uClock; void main() { float t = uClock.x, along = vUv.x * 2.4;
          #ifdef LIGHT
            float k = smoothstep(0.80, 1.0, fract(vUv.y * 13.0 + vUv.x * 4.0 - t * 1.5));
          #else
            float a = texture2D(tDetail, vec2(along * 0.30 - t * 0.62, vUv.y * 4.0 + along * 0.5)).r, b = texture2D(tDetail, vec2(along * 0.14 - t * 0.44, vUv.y * 9.0 - along * 0.9)).r, k = smoothstep(0.58, 0.80, a) * 0.6 + smoothstep(0.62, 0.82, b) * 0.9;
          #endif
          gl_FragColor = vec4(mix(vec3(0.10, 0.70, 1.0), vec3(0.92, 0.24, 0.90), 0.5 + 0.5 * sin(vUv.y * 18.85 + along * 2.0)) * k * smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.70, vUv.x) * smoothstep(1.0, 16.0, vD) * 0.85, 1.0); }`,
    }), 4);

    // Arrows of light down both sides of the way in.
    const arrows = [], g = new THREE.InstancedBufferGeometry();
    for (let i = 0; i < 9; i++) for (const e of [-1, 1]) { const s = MAW - 176 + i * 18, p = level.flown(s), at = track.place(s, e * (30 - i * 0.55), 0); arrows.push(at.x, p.y - 1, at.z, track.yaw(s), i, e); }
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 1, 0, -0.45, 1, 0, 0.55, 0, 0, 0, 0, 0, -0.45, -1, 0, -1, -1, 0], 3)); g.setIndex([0, 3, 1, 1, 3, 2, 3, 5, 4, 3, 4, 2]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(Float32Array.from({ length: (arrows.length / 6) * 4 }, (_, i) => arrows[Math.floor(i / 4) * 6 + (i % 4)]), 4)); g.setAttribute('aRow', new THREE.InstancedBufferAttribute(Float32Array.from({ length: (arrows.length / 6) * 2 }, (_, i) => arrows[Math.floor(i / 2) * 6 + 4 + (i % 2)]), 2)); g.instanceCount = arrows.length / 6;
    this.lane = add(this.fx, g, additive({
      // They stand like doors along the lane and point forward, turned a little toward whoever comes.
      vertexShader: /* glsl */ `attribute vec4 aAt; attribute vec2 aRow; uniform vec3 uClock; varying float vK, vX; varying float vRow; void main() { float a = aAt.w + aRow.y * 0.62, k = pow(fract(uClock.x * 0.9 - aRow.x / 9.0), 1.0); vK = 0.22 + 1.5 * exp(-k * 4.5); vRow = aRow.x; vX = position.x; vec3 f = vec3(-sin(a), 0.0, -cos(a)); vec3 p = aAt.xyz + f * position.x * 7.0 + vec3(0.0, position.y * 8.5, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'varying float vK, vX, vRow; void main() { gl_FragColor = vec4(mix(vec3(0.02, 0.56, 1.0), vec3(1.0, 0.47, 0.06), smoothstep(2.0, 7.0, vRow)) * vK * (0.75 + 0.4 * vX), 1.0); }',
    }), 4);

    // Fire of the stern and of the pods, always burning.
    this.fire = new Trails(ENGINES.length + NACELLES.length);
    this.fire.begin();
    for (const [x, y, R] of ENGINES) this.fire.put(V(x, y, STERN - 14), V(0, 0, -1), R * 0.80, R * 9.5, HUES[CYAN], 1.7);
    for (const [x, y, z] of NACELLES) this.fire.put(V(x, y, z - 184 * POD_SIZE), V(0, 0, -1), 19 * POD_SIZE, 300, HUES[MAGENTA].map((v, i) => v * 0.35 + HUES[CYAN][i] * 0.75), 1.4);
    this.fire.end();
    this.fx.add(this.fire.mesh, this.inside);

    // Panes of the galleries and the great window: nearly nothing, but for a long glint that slides as you pass.
    const pos = [], uv = [], idx = [], pane = (a, b, y0, y1, u) => { const n = pos.length / 3; pos.push(a[0], y0[0], a[2], b[0], y0[1], b[2], b[0], y1[1], b[2], a[0], y1[0], a[2]); uv.push(u, 0, u + 1, 0, u + 1, 1, u, 1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    for (const b of Object.values(BAYS)) if (b.glass) { const list = [b.from, ...Array.from({ length: 11 }, (_, i) => b.from + 6 + ((b.to - b.from - 12) * i) / 10), b.to], r = (s) => (s === b.from || s === b.to ? WIDE : WIDE - b.deep), y = (s) => hall(s).f + b.up; for (let i = 0; i < list.length - 1; i++) { const [s, e] = [list[i], list[i + 1]]; pane(beside(s, b.side * r(s), 0), beside(e, b.side * r(e), 0), [y(s), y(e)], [y(s) + b.glass, y(e) + b.glass], i); } }
    const glass = new THREE.BufferGeometry(); glass.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); glass.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); glass.setIndex(idx); glass.computeVertexNormals();
    add(this.inside, glass, additive({
      vertexShader: 'varying vec2 vUv; varying vec3 vW, vN; void main() { vUv = uv; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vW, vN; void main() { vec3 v = normalize(vW - cameraPosition); float edge = pow(1.0 - abs(dot(v, normalize(vN))), 3.0), slide = fract(vUv.x * 0.5 + vUv.y * 0.35 + dot(v, vec3(1.7, 0.6, 1.3))), glint = smoothstep(0.0, 0.10, slide) * smoothstep(0.22, 0.12, slide); gl_FragColor = vec4(vec3(0.34, 0.62, 0.80) * (0.030 + edge * 0.10 + glint * 0.085), 1.0); }`,
    }), 8);
  }

  setQuality(q) {
    const { material: m } = this.beam, light = Boolean(q.light);
    this.halo.visible = !light;
    if (Boolean(m.defines.LIGHT) !== light) { if (light) m.defines.LIGHT = 1; else delete m.defines.LIGHT; m.needsUpdate = true; }
  }

  update(time, eye, inside) {
    const near = eye.z < CORE.z + 190 && eye.z > STERN - 30;
    this.solid.visible = near && inside;
    this.inside.visible = inside;
    this.beam.visible = eye.z < CORE.z + 60 && eye.z > STERN - 220;
    this.lane.visible = !inside && eye.z > -1240 && eye.z < -560;
    this.fire.mesh.visible = !inside || eye.z < STERN + 120;
    this.hoops.forEach((m, i) => { const [, , tilt, speed] = RINGS[i]; m.rotation.set(Math.PI / 2 + tilt * Math.cos(time * 0.31 + i), time * speed * 0.35, tilt * Math.sin(time * 0.43 + i * 2), 'YXZ'); });
  }

  dispose() { for (const parent of [this.root, this.fx]) parent.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
