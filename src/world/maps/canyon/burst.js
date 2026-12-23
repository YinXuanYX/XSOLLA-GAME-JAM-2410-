import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { surface } from '../../../render/surfaces.js';
import { detailTexture } from '../../../render/textures.js';
import { onBeat } from '../../../race/Racer.js';
import { tiles } from '../lagoon/tiles.js';
import { HUB, plug } from './dam.js';
import { RIVER } from './land.js';
import { PLUG } from './lite.js';
import { BREAK, frontOf, gorgeOf } from './river.js';
import { gorge } from './route.js';
import { Puffs } from './spray.js';

const STRAIN = 7;   // seconds in which the dam cracks before it goes
const _p = new THREE.Vector3(), _r = new THREE.Vector3(), _t = new THREE.Vector3();

// Everything about the dam that moves: the plug that cracks and flies, the torrent through the gap, the spray that
// rides on the flood, and the plumes at the outlets.
export class Burst {
  constructor(level) {
    this.level = level;
    this.waves = level.waves;
    this.at = (this.waves[0]?.at ?? Infinity) - BREAK;   // when the dam goes
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    const own = this.own = PLUG;

    const stone = surface('damPlug').clone(), base = surface('damPlug').onBeforeCompile;
    stone.onBeforeCompile = (shader, renderer) => {
      base.call(stone, shader, renderer);
      Object.assign(shader.uniforms, own);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aHeart, aFly; uniform float uSince;
        mat3 spin(vec3 v, float a) { vec3 k = normalize(v); float s = sin(a), c = cos(a); return mat3(c + k.x * k.x * (1.0 - c), k.y * k.x * (1.0 - c) + k.z * s, k.z * k.x * (1.0 - c) - k.y * s, k.x * k.y * (1.0 - c) - k.z * s, c + k.y * k.y * (1.0 - c), k.z * k.y * (1.0 - c) + k.x * s, k.x * k.z * (1.0 - c) + k.y * s, k.y * k.z * (1.0 - c) - k.x * s, c + k.z * k.z * (1.0 - c)); }`)
        .replace('#include <beginnormal_vertex>', 'float age = max(0.0, uSince - aHeart.w); mat3 turned = spin(aFly.zxy + 0.01, aFly.w * age);\n#include <beginnormal_vertex>\nobjectNormal = turned * objectNormal;')
        .replace('#include <begin_vertex>', 'vec3 transformed = aHeart.xyz + turned * (position - aHeart.xyz) + aFly.xyz * age + vec3(0.0, -11.0 * age * age, 0.0);');
    };
    stone.customProgramCacheKey = () => 'canyon-plug';
    this.plug = new THREE.Mesh(plug(), stone);
    this.plug.receiveShadow = true;
    this.plug.frustumCulled = false;
    this.root.add(this.plug);

    this.torrent = new THREE.Mesh(sheet(48, 46), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, uniforms: { ...ATMOS, ...own, uHead: { value: 0 }, tDetail: { value: detailTexture() }, tLight: { value: tiles().light } },
      vertexShader: /* glsl */ `
        uniform float uHead, uSince; uniform vec3 uClock; varying vec2 vQ; varying vec3 vW, vN; varying float vFall, vAge;
        vec3 at(vec2 q) {
          float u = q.x, t = min(q.y * 3.6 - 0.35, uSince), rib = sin(u * 13.0 + 2.0 * sin(u * 5.0 + uClock.x * 1.3) + 1.6 * sin(q.y * 9.0 - uClock.x * 4.0)), lump = 1.0 + 0.07 * sin(u * 9.0 + uClock.x * 5.0 + q.y * 14.0) + 0.05 * rib, lip = 35.0 + uHead * (1.0 - pow(abs(u), 5.0)) * lump, fall = max(t, 0.0), go = 21.0 + 8.0 * (1.0 - u * u) + uHead * 0.08 + 1.9 * rib * min(fall, 1.6);
          return vec3(${HUB.x.toFixed(1)} + 3.0 + u * (31.0 + 0.10 * uHead + 9.0 * fall), max(lip - 11.0 * fall * fall, 1.0), ${(HUB.z - 152).toFixed(1)} + go * t);
        }
        void main() {
          vec3 p = at(uv), a = at(uv + vec2(0.02, 0.0)) - p, b = at(uv + vec2(0.0, 0.015)) - p;
          vN = normalize(cross(b, a) + vec3(0.0, 1e-4, 0.0)); vW = p; vQ = uv; vFall = uv.y; vAge = uSince - (uv.y * 3.6 - 0.35);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDetail, tLight; varying vec2 vQ; varying vec3 vW, vN; varying float vFall, vAge;
        ${SKY_GLSL}
        void main() {
          float t = uClock.x; vec2 q = vec2(vQ.x * 1.1, sqrt(vQ.y + 0.02) * 2.2 - t * 0.62);
          // Falling water is all long threads, and the threads tear into clots further down.
          float a = texture2D(tDetail, vec2(q.x * 1.35 + 0.05 * sin(q.y * 5.0), q.y * 0.16)).r, b = texture2D(tDetail, vec2(q.x * 3.7 + a * 0.10, q.y * 0.33 - t * 0.30)).r, c = texture2D(tLight, vec2(q.x * 4.6 + b * 0.16, q.y * 1.05 - t * 0.5)).b;
          float thread = a * 0.52 + b * 0.48, froth = clamp(0.10 + vFall * 0.62 + (thread - 0.5) * 3.0 + (c - 0.4) * mix(0.25, 0.9, vFall), 0.0, 1.0);
          vec3 n = normalize(vN); if (dot(n, cameraPosition - vW) < 0.0) n = -n;
          vec3 water = mix(vec3(0.055, 0.165, 0.130), vec3(0.330, 0.160, 0.085), smoothstep(0.0, 0.5, vFall + a * 0.3)), foam = mix(vec3(0.86, 0.88, 0.86), vec3(0.76, 0.60, 0.46), 0.35 + 0.5 * vFall);
          vec3 light = uSunCol * 0.26 * max(dot(n, uSunDir) * 0.7 + 0.3, 0.0) + uMid * 0.6;
          vec3 col = mix(water, foam, froth) * light * mix(0.55, 1.35, smoothstep(0.32, 0.70, thread));
          float edge = smoothstep(0.0, 0.05 + 0.16 * vFall, 1.0 - abs(vQ.x) - (0.62 - thread) * mix(0.05, 0.45, vFall)), alpha = edge * smoothstep(0.0, 0.25, vAge) * smoothstep(1.0, 0.86, vFall);
          gl_FragColor = vec4(applyAir(col, cameraPosition, vW - cameraPosition), alpha);
        }`,
    }));
    this.torrent.frustumCulled = false;
    this.torrent.visible = false;
    this.spray = new Puffs(210, [0.98, 0.86, 0.74]);
    this.mist = new Puffs(130, [0.98, 0.95, 0.90]);
    this.dust = new Puffs(84, [0.86, 0.72, 0.58]);
    this.fx.add(this.torrent, this.mist.mesh, this.dust.mesh, this.spray.mesh);
    this.wrecks = level.rides.map((plan, i) => (plan.kind === 'wreck' ? i : -1)).filter((i) => i >= 0);
    this.valves = level.pads.filter((p) => p.kind === 'valve');
  }

  setQuality(q) { for (const cloud of [this.spray, this.mist, this.dust]) cloud.setQuality(q); }

  update(run, camera, pipeline) {
    const time = run.time, since = time - this.at, eye = camera.position;
    this.own.uSince.value = since;
    this.own.uStrain.value = Math.min(1, Math.max(0, 1 + since / STRAIN));
    const near = Math.hypot(eye.x - HUB.x, eye.z - HUB.z) < 900;
    this.plug.visible = near && since < 6;
    this.plug.castShadow = since < 0;
    // Every surge is a bigger piece of the lake coming through.
    let head = 9;
    for (const at of [this.at, ...this.waves.map((w) => w.at)]) if (time >= at) head += 50 * Math.exp(-(time - at) / 3.2) * Math.min(1, (time - at) * 3);
    this.torrent.visible = near && since > 0;
    this.torrent.material.uniforms.uHead.value = head;

    this.spray.update(pipeline, ([a, b, c, d], i) => {
      const wave = this.waves[i % 3 === 0 ? (time > (this.waves[1]?.at ?? Infinity) ? 1 : 0) : this.#nearest(run, time)];
      const life = 1.1 + 1.7 * b, q = time / life + a, age = q - Math.floor(q), t = age * life, first = wave === this.waves[0];
      if (i % 5 === 2) {
        // What floats throws up a bow wave of its own.
        const ride = run.rides?.[this.wrecks[Math.floor(i / 5) % this.wrecks.length]];
        if (!ride || ride.out || ride.position.distanceToSquared(eye) > 500 * 500) return null;
        const k = t * 0.8, { x, z } = ride.velocity, l = Math.hypot(x, z) || 1, way = (c * 2 - 1) * (3 + 13 * k), back = 6 - 30 * k + 8 * d;
        return { x: ride.position.x + (x / l) * back - (z / l) * way, y: ride.position.y - 4 + (9 + 6 * d) * k - 9 * k * k, z: ride.position.z + (z / l) * back + (x / l) * way, size: 1.8 + 5.5 * age, age, alpha: 0.6 * Math.min(1, age * 9) * (1 - age), sun: 1 };
      }
      const born = wave ? frontOf(wave, first, time - t) : -1;
      if (born < 1575 || born > wave.to + 40) return null;
      // Half of it stands along both banks, where the water runs up the rock.
      const g = gorgeOf(born + 4 + 14 * d), wide = RIVER.wall(g) * 0.92, side = (i % 2 ? c * 2 - 1 : (c < 0.5 ? -1 : 1) * (0.72 + 0.28 * a)) * wide;
      gorge.at(g, _p); gorge.right(g, _r); gorge.tangent(g, _t);
      if (Math.abs(_p.x - eye.x) + Math.abs(_p.z - eye.z) > 1300) return null;
      const on = t * (46 + 44 * b), up = 4 + 5 * a + (5 + 12 * d) * t - 7.5 * t * t;
      return { x: _p.x + _r.x * side + _t.x * on, y: Math.max(4 + 5 * a, up), z: _p.z + _r.z * side + _t.z * on, size: 4.5 + 7.5 * age + 4 * b, age, alpha: 0.55 * Math.min(1, age * 7) * (1 - age) ** 1.1, sun: 1 };
    });

    this.dust.update(pipeline, near && since > 0 && since < 7 ? this.#dust(time) : () => null);
    this.mist.update(pipeline, ([a, b, c, d], i, n) => {
      if (!near) return null;
      const which = i % 4, life = 1.6 + 1.6 * b, q = time / life + a, age = q - Math.floor(q), t = age * life;
      if (which < this.valves.length) {
        // An outlet throws a column of spray for as long as it is open, and what was thrown still has to fall.
        const pad = this.valves[which], open = onBeat(pad.beat, time - t * 0.75);
        if (!open) return null;
        const up = 46 * t - 15 * t * t, w = 1.5 + 5.5 * age, an = d * 6.283;
        return { x: pad.position.x + Math.cos(an) * w * c, y: Math.max(1, up * (0.75 + 0.35 * c)), z: pad.position.z + Math.sin(an) * w * c, size: 2.6 + 7 * age, age, alpha: 0.55 * Math.min(1, age * 9) * (1 - age), sun: 1 };
      }
      if (since < 1.2) return null;
      const an = (c - 0.5) * 2.6, out = 44 + 34 * d + t * 11;
      return { x: HUB.x + 3 + Math.sin(an) * 44 * (0.4 + d), y: 3 + t * (6 + 9 * a), z: HUB.z - 152 + out, size: 13 + 17 * age, age, alpha: 0.55 * Math.min(1, age * 4) * (1 - age) * Math.min(1, head / 26), sun: 1 };
    });
  }

  #dust(time) {
    const since = time - this.at;
    return ([a, b, c, d]) => {
      // Eighty years of concrete going to powder. It bursts out of the gap and hangs there.
      const born = 1.1 * a * a, t = since - born, life = 2.6 + 2.6 * b, age = t / life;
      if (t < 0 || age >= 1) return null;
      const an = (c - 0.5) * 0.62, y0 = 32 + 72 * d, out = 5 + 34 * (1 - Math.exp(-t * 1.5)) * (0.5 + 0.7 * b), r = 150 - out;
      return { x: HUB.x + 3 + Math.sin(an) * r, y: y0 + 7 * t * (0.4 + a) - 1.2 * t * t, z: HUB.z - Math.cos(an) * r, size: 5 + 17 * Math.sqrt(age) * (0.7 + 0.6 * b), age, alpha: 0.72 * Math.min(1, age * 14) * (1 - age) ** 1.3, sun: 1 };
    };
  }

  // The front closest to the racer gets most of the spray.
  #nearest(run, time) {
    let best = 0, gap = Infinity;
    this.waves.forEach((w, i) => { const d = Math.abs(frontOf(w, i === 0, time) - run.s); if (d < gap) { gap = d; best = i; } });
    return best;
  }

  dispose() {
    for (const mesh of [this.plug, this.torrent]) { mesh.geometry.dispose(); mesh.material.dispose(); }
    for (const cloud of [this.spray, this.mist, this.dust]) cloud.dispose();
  }
}

function sheet(nx, ny) {
  const g = new THREE.PlaneGeometry(1, 1, nx, ny), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 2 - 1);
  return g;
}
