import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { surface } from '../../../render/surfaces.js';
import { detailTexture } from '../../../render/textures.js';
import { onBeat } from '../../../race/Racer.js';
import { tiles } from '../lagoon/tiles.js';
import { HUB, plug } from './dam.js';
import { RIVER } from './land.js';
import { gorgeOf } from './river.js';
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
    this.at = this.waves[0]?.at ?? Infinity;
    this.root = new THREE.Group();
    this.fx = new THREE.Group();
    const own = this.own = { uSince: { value: -1 }, uStrain: { value: 0 } };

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

    this.torrent = new THREE.Mesh(sheet(40, 46), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, uniforms: { ...ATMOS, ...own, uHead: { value: 0 }, tDetail: { value: detailTexture() }, tLight: { value: tiles().light } },
      vertexShader: /* glsl */ `
        uniform float uHead, uSince; uniform vec3 uClock; varying vec2 vQ; varying vec3 vW, vN; varying float vFall, vAge;
        vec3 at(vec2 q) {
          float u = q.x, t = min(q.y * 3.6 - 0.35, uSince), lump = 1.0 + 0.10 * sin(u * 9.0 + uClock.x * 5.0 + q.y * 14.0) + 0.07 * sin(u * 23.0 - uClock.x * 9.0 + q.y * 31.0), lip = 35.0 + uHead * (1.0 - pow(abs(u), 2.6)) * lump, fall = max(t, 0.0), go = 23.0 + 9.0 * (1.0 - u * u) + uHead * 0.08;
          return vec3(${HUB.x.toFixed(1)} + 3.0 + u * (25.0 + 11.0 * fall), max(lip - 11.0 * fall * fall, 1.0), ${(HUB.z - 152).toFixed(1)} + go * t);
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
          float a = texture2D(tDetail, q * vec2(0.7, 0.42)).r, b = texture2D(tDetail, q * vec2(2.3, 0.9) + a * 0.12 - vec2(0.0, t * 0.35)).a, c = texture2D(tLight, q * vec2(3.1, 1.3) + b * 0.1).b;
          float froth = clamp(0.30 + vFall * 0.75 + (a - 0.5) * 1.6 + (b - 0.5) * 0.8 + c * 0.35, 0.0, 1.0);
          vec3 n = normalize(vN); if (dot(n, cameraPosition - vW) < 0.0) n = -n;
          vec3 water = mix(vec3(0.055, 0.165, 0.130), vec3(0.330, 0.160, 0.085), smoothstep(0.0, 0.5, vFall + a * 0.3)), foam = mix(vec3(0.86, 0.88, 0.86), vec3(0.76, 0.60, 0.46), 0.35 + 0.5 * vFall);
          vec3 light = uSunCol * 0.26 * max(dot(n, uSunDir) * 0.7 + 0.3, 0.0) + uMid * 0.6;
          vec3 col = mix(water, foam, froth) * light * (0.62 + 0.75 * b * a * 2.0);
          float edge = smoothstep(0.0, 0.10 + 0.14 * a, 1.0 - abs(vQ.x)), alpha = edge * smoothstep(0.0, 0.25, vAge) * smoothstep(1.0, 0.86, vFall);
          gl_FragColor = vec4(applyAir(col, cameraPosition, vW - cameraPosition), alpha);
        }`,
    }));
    this.torrent.frustumCulled = false;
    this.torrent.visible = false;
    this.spray = new Puffs(210, [0.98, 0.86, 0.74]);
    this.mist = new Puffs(130, [0.98, 0.95, 0.90]);
    this.fx.add(this.torrent, this.mist.mesh, this.spray.mesh);
    this.valves = level.pads.filter((p) => p.kind === 'valve');
  }

  setQuality(q) { this.spray.setQuality(q); this.mist.setQuality(q); }

  update(run, camera, pipeline) {
    const time = run.time, since = time - this.at, eye = camera.position;
    this.own.uSince.value = since;
    this.own.uStrain.value = Math.min(1, Math.max(0, 1 + since / STRAIN));
    const near = Math.hypot(eye.x - HUB.x, eye.z - HUB.z) < 900;
    this.plug.visible = near && since < 6;
    this.plug.castShadow = since < 0;
    // Every surge is a bigger piece of the lake coming through.
    let head = 9;
    for (const { at } of this.waves) if (time >= at) head += 50 * Math.exp(-(time - at) / 3.2) * Math.min(1, (time - at) * 3);
    this.torrent.visible = near && since > 0;
    this.torrent.material.uniforms.uHead.value = head;

    this.spray.update(pipeline, ([a, b, c, d], i) => {
      const wave = this.waves[i % 3 === 0 ? (time > (this.waves[1]?.at ?? Infinity) ? 1 : 0) : this.#nearest(run, time)];
      if (!wave || time < wave.at) return null;
      const life = 1.1 + 1.7 * b, q = time / life + a, age = q - Math.floor(q), born = wave.from + (time - age * life - wave.at) * wave.speed;
      if (born < wave.from || born > wave.to) return null;
      const g = gorgeOf(born + 4 + 14 * d), wide = RIVER.wall(g) * 0.92, side = (c * 2 - 1) * wide, t = age * life;
      gorge.at(g, _p); gorge.right(g, _r); gorge.tangent(g, _t);
      if (Math.abs(_p.x - eye.x) + Math.abs(_p.z - eye.z) > 1300) return null;
      const on = t * (46 + 44 * b), up = 5 + 6 * a + (6 + 17 * d) * t - 7.5 * t * t;
      return { x: _p.x + _r.x * side + _t.x * on, y: Math.max(4 + 5 * a, up), z: _p.z + _r.z * side + _t.z * on, size: 5 + 9 * age + 5 * b, age, alpha: 0.62 * Math.min(1, age * 7) * (1 - age) ** 1.1, sun: 1 };
    });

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
      const an = (c - 0.5) * 2.6, out = 58 + 26 * d + t * 9;
      return { x: HUB.x + 3 + Math.sin(an) * 44 * (0.4 + d), y: 3 + t * (6 + 9 * a), z: HUB.z - 152 + out, size: 11 + 13 * age, age, alpha: 0.42 * Math.min(1, age * 4) * (1 - age) * Math.min(1, head / 26), sun: 1 };
    });
  }

  // The front closest to the racer gets most of the spray.
  #nearest(run, time) {
    let best = 0, gap = Infinity;
    this.waves.forEach((w, i) => { if (time < w.at) return; const d = Math.abs(w.from + (time - w.at) * w.speed - run.s); if (d < gap) { gap = d; best = i; } });
    return best;
  }

  dispose() {
    for (const mesh of [this.plug, this.torrent]) { mesh.geometry.dispose(); mesh.material.dispose(); }
    this.spray.dispose(); this.mist.dispose();
  }
}

function sheet(nx, ny) {
  const g = new THREE.PlaneGeometry(1, 1, nx, ny), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 2 - 1);
  return g;
}
