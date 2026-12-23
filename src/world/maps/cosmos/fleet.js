import * as THREE from 'three';
import { ATMOS } from '../../../render/atmosphere.js';
import { HUES, CYAN, MAGENTA, AMBER, V, Yard } from './kit.js';
import { cruiser, fighter, frigate } from './vessels.js';

// The fleet round the mothership. Capital ships hold their course far out, squadrons sweep across the lanes. Where
// anything is depends only on the clock, so a test can check that none of it ever comes near the way.

// ---- the big ones: where they start, which way they go, how fast, and how long until they start again ----

const heading = (yaw, climb = 0) => V(-Math.sin(yaw) * Math.cos(climb), Math.sin(climb), -Math.cos(yaw) * Math.cos(climb));
export const CAPITALS = [
  { kind: 'cruiser', from: [330, 96, -420], yaw: 0.10, speed: 9 }, { kind: 'frigate', from: [-330, 84, -150], yaw: -0.16, speed: 13 }, { kind: 'frigate', from: [250, -96, -760], yaw: 0.05, speed: 11 },
  // Over the stern, where the whole fleet comes into view at once.
  { kind: 'cruiser', from: [-20, 210, -2560], yaw: 0.36, speed: 10 }, { kind: 'cruiser', from: [340, 30, -2700], yaw: -0.10, speed: 8 }, { kind: 'frigate', from: [-330, 70, -2560], yaw: 0.05, speed: 12 },
  { kind: 'frigate', from: [205, 128, -2420], yaw: 0.16, speed: 14 }, { kind: 'frigate', from: [160, -120, -2820], yaw: 0.30, speed: 11 }, { kind: 'cruiser', from: [-420, -90, -3000], yaw: -0.25, speed: 7 },
].map((c) => ({ ...c, dir: heading(c.yaw), loop: 520 }));
// It sails there and back so slowly that nobody sees it turn: a long swing about its place.
export function capitalAt({ from, dir, speed, loop }, time, out = V()) { return out.fromArray(from).addScaledVector(dir, Math.sin((time * speed) / loop) * loop * 0.5); }

// ---- the small ones: closed tracks in the sky, five to a wing ----

const WINGS = [
  { points: [[-420, 60, -180], [-160, 118, -330], [120, 126, -430], [420, 90, -520], [520, 40, -300], [260, 150, -60], [-180, 160, 40]], speed: 118, slot: CYAN },
  { points: [[360, 130, -560], [120, 122, -700], [-170, 128, -860], [-420, 96, -980], [-460, 30, -760], [-200, 170, -480], [160, 180, -420]], speed: 126, slot: AMBER },
  { points: [[-300, 150, -960], [-40, 190, -1040], [260, 170, -1060], [460, 60, -940], [240, -110, -900], [-60, -128, -930], [-320, -40, -900]], speed: 122, slot: CYAN },
  { points: [[-380, 88, -2380], [-140, 128, -2500], [110, 118, -2600], [380, 84, -2720], [460, 20, -2500], [200, 156, -2340], [-160, 170, -2300]], speed: 124, slot: MAGENTA },
  { points: [[320, 110, -2660], [60, 104, -2780], [-210, 98, -2860], [-460, 60, -2920], [-420, -90, -2760], [-120, -100, -2700], [220, -80, -2640]], speed: 118, slot: CYAN },
  { points: [[-340, 120, -2900], [-90, 132, -3000], [130, 140, -3080], [380, 110, -3160], [420, 180, -2960], [80, 220, -2860], [-260, 200, -2820]], speed: 130, slot: AMBER },
];
const PLACE = [[0, 0, 0], [-15, -2, 13], [15, -2, 13], [-30, 1, 27], [30, 1, 27]], EACH = PLACE.length;
export const SQUADS = WINGS.map(({ points, ...o }) => { const curve = new THREE.CatmullRomCurve3(points.map((p) => V(...p)), true, 'centripetal'); curve.arcLengthDivisions = 400; return { curve, length: curve.getLength(), ...o }; });
const _t = V(), _r = V(), _u = V(), _y = V(0, 1, 0), _p = V(), _q = V(), _m = new THREE.Matrix4();
// Where one of a wing is. `out` gets its frame as well.
export function fighterAt({ curve, length, speed }, i, time, out) {
  const at = (((time * speed + 300) / length) % 1 + 1) % 1, [r, u, b] = PLACE[i], back = (at - b / length + 1) % 1;
  curve.getPointAt(back, _p); curve.getTangentAt(back, _t); curve.getTangentAt((back + 24 / length) % 1, _q);
  _r.crossVectors(_t, _y).normalize();
  // They lean into the bend together.
  const roll = THREE.MathUtils.clamp(_q.sub(_t).dot(_r) * 5.5, -1.1, 1.1);
  _u.crossVectors(_r, _t).addScaledVector(_r, roll).normalize(); _r.crossVectors(_t, _u).normalize();
  _p.addScaledVector(_r, r + Math.sin(time * 1.3 + i * 2) * 1.2).addScaledVector(_u, u + Math.sin(time * 1.7 + i) * 0.8);
  return out.makeBasis(_r, _u, _q.copy(_t).negate()).setPosition(_p);
}

// Light that streams from engines: a ribbon that always shows its broad side, bright at the nozzle.
export class Trails {
  constructor(count) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.way = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aAt', this.at); g.setAttribute('aWay', this.way); g.setAttribute('aTint', this.tint);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...ATMOS }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      // aAt: the nozzle and its width. aWay: which way it blows and how far.
      vertexShader: /* glsl */ `attribute vec4 aAt, aWay; attribute vec3 aTint; varying vec2 vQ; varying vec3 vC; varying float vFlare; uniform vec3 uClock;
        void main() {
          vQ = position.xy; vFlare = position.z; vec4 a = viewMatrix * vec4(aAt.xyz, 1.0); float d = max(1.0, -a.z), wide = max(aAt.w, d * 0.0016);
          if (vFlare > 0.5) { a.xy += (position.xy * vec2(1.0, 2.0) - vec2(0.0, 1.0)) * wide * 3.4; a.xyz += normalize(-a.xyz) * wide; vQ.y = vQ.y * 2.0 - 1.0; }
          else { vec4 b = viewMatrix * vec4(aAt.xyz + aWay.xyz * aWay.w, 1.0); vec2 side = normalize(vec2(-(b.y - a.y), b.x - a.x) + 1e-5); a = mix(a, b, position.y); a.xy += side * position.x * wide * (1.0 + 0.7 * position.y); }
          vC = aTint * (0.90 + 0.10 * sin(uClock.x * 41.0 + aAt.x)); gl_Position = projectionMatrix * a;
        }`,
      fragmentShader: 'varying vec2 vQ; varying vec3 vC; varying float vFlare; void main() { float k; if (vFlare > 0.5) { float r = dot(vQ, vQ); if (r > 1.0) discard; k = pow(1.0 - r, 4.0) * 0.55; } else { float e = 1.0 - vQ.x * vQ.x; k = e * e * pow(1.0 - vQ.y, 1.7); } gl_FragColor = vec4(mix(vC, vec3(dot(vC, vec3(0.34))), 0.0) * k + vec3(k * k * k) * 0.55 * max(vC.r, max(vC.g, vC.b)), 1.0); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.n = 0;
  }

  begin() { this.n = 0; }

  put(p, way, width, length, hue, power = 1) {
    const i = this.n++;
    this.at.setXYZW(i, p.x, p.y, p.z, width); this.way.setXYZW(i, way.x, way.y, way.z, length); this.tint.setXYZ(i, hue[0] * power, hue[1] * power, hue[2] * power);
  }

  end() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; this.at.needsUpdate = this.way.needsUpdate = this.tint.needsUpdate = true; }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

const NOZZLES = { cruiser: [[-21, -7, 206, 7.5], [-21, 8, 206, 7.5], [21, -7, 206, 7.5], [21, 8, 206, 7.5]], frigate: [[-7, -4, 88, 4.6], [7, -4, 88, 4.6], [0, 6, 88, 4.6]], fighter: [[-2.5, 0.1, 5.4, 0.85], [2.5, 0.1, 5.4, 0.85]] };
const draw = (ship) => (full) => { const k = new Yard(true, full); ship(k, {}); return k; };

export class Fleet {
  constructor() {
    this.root = new THREE.Group();
    const of = (kind) => CAPITALS.filter((c) => c.kind === kind);
    this.kinds = [['cruiser', of('cruiser'), draw(cruiser)], ['frigate', of('frigate'), draw(frigate)], ['fighter', SQUADS.flatMap((squad) => PLACE.map((_, i) => ({ squad, i }))), draw(fighter)]].map(([kind, list, build]) => {
      const mesh = new THREE.InstancedMesh(undefined, undefined, list.length);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.root.add(mesh);
      return { kind, list, build, mesh };
    });
    this.trails = new Trails(CAPITALS.length * 4 + SQUADS.length * EACH * 2);
    this.fx = this.trails.mesh;
  }

  // `dress(kit)` turns a kit into what the preset draws, with its material.
  setQuality(q, dress) {
    const light = Boolean(q.light);
    // On Low every wing flies three strong instead of five, and the weakest machines go without.
    this.wing = q.flat ? 0 : light ? 3 : EACH;
    if (this.light === light) return;
    this.light = light;
    for (const { mesh, build } of this.kinds) { mesh.geometry.dispose(); Object.assign(mesh, dress(build(!light))); }
  }

  update(time, eye, on) {
    this.root.visible = this.fx.visible = on;
    if (!on) return;
    const { trails, wing } = this, reach = this.light ? 1500 : 3600;
    trails.begin();
    for (const { kind, list, mesh } of this.kinds) {
      let n = 0;
      for (const item of list) {
        if (kind === 'fighter') { if (item.i >= wing) continue; fighterAt(item.squad, item.i, time, _m); } else { capitalAt(item, time, _p); _m.makeRotationY(item.yaw).setPosition(_p); }
        _q.setFromMatrixPosition(_m);
        if (_q.distanceTo(eye) > reach) continue;
        mesh.setMatrixAt(n++, _m);
        _t.set(_m.elements[8], _m.elements[9], _m.elements[10]);
        const hue = HUES[kind === 'fighter' ? item.squad.slot : CYAN];
        for (const [x, y, z, r] of NOZZLES[kind]) trails.put(_r.set(x, y, z).applyMatrix4(_m), _t, r * (kind === 'fighter' ? 0.8 : 0.9), kind === 'fighter' ? 74 : r * 17, hue, kind === 'fighter' ? 1.5 : 1.15);
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    trails.end();
  }

  dispose() { for (const { mesh } of this.kinds) { mesh.geometry.dispose(); mesh.dispose(); } this.trails.dispose(); }
}
