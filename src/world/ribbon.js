import * as THREE from 'three';
import { damp } from '../core/noise.js';
import { ATMOS } from '../render/atmosphere.js';

// The way ahead as a band of light with chevrons that run along it, for places where lanterns and rings alone leave people
// guessing: a course that crosses over itself, or one that winds round something it hides behind. `course.ribbon` holds
// `spans`, where it shows, and two colours, its `ink` for the chevrons and the `band` they lie on.
const STEP = 5, AHEAD = 240;            // metres between two corners, and how far ahead it reaches
const LOW = 3.6, CALM = 20;             // metres it runs below the flown line, and over how many it is evened out
const _p = new THREE.Vector3();

// Its middle, corner by corner: the flown line without its bobbing, so that it still leads through every ring.
export function ribbonLine(level) {
  const { track } = level, ends = [0, ...track.leaps.flatMap((l) => [l.s, l.s + track.step]), track.length];
  return Array.from({ length: Math.floor(track.length / STEP) + 1 }, (_, i) => {
    const s = i * STEP, leg = ends.findLastIndex((e, k) => k % 2 === 0 && e <= s), from = ends[leg], to = ends[leg + 1], at = new THREE.Vector3();
    let n = 0, up = 0;
    for (let d = -CALM; d <= CALM; d += STEP) { const q = s + d; if (q < from || q > to) continue; at.add(level.flown(q, _p)); up += level.upAt(q); n++; }
    at.multiplyScalar(1 / n).y -= (LOW * up) / n;
    return { s, at, leg };
  });
}

export class Ribbon {
  constructor(level) {
    const { spans, ink, band } = level.course.ribbon, line = ribbonLine(level), n = line.length, at = new Float32Array(n * 6), way = new Float32Array(n * 6), own = new Float32Array(n * 6), index = [], t = new THREE.Vector3();
    line.forEach(({ s, at: p, leg }, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)];
      t.subVectors(b.leg === leg ? b.at : p, a.leg === leg ? a.at : p).normalize();
      // It runs out softly where a span ends, and to nothing on both sides of a leap, so that no light joins them.
      const seam = a.leg !== leg || b.leg !== leg ? 0 : 1, show = seam * Math.max(...spans.map(([from, to]) => THREE.MathUtils.clamp(Math.min(s - from, to - s) / 25 + (from <= 0 ? 1 : 0), 0, 1)));
      for (const k of [0, 1]) { p.toArray(at, (i * 2 + k) * 3); t.toArray(way, (i * 2 + k) * 3); own.set([k * 2 - 1, s, show], (i * 2 + k) * 3); }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
    });
    const g = new THREE.BufferGeometry();
    for (const [name, list] of [['position', at], ['aWay', way], ['aOwn', own]]) g.setAttribute(name, new THREE.BufferAttribute(list, 3));
    g.setIndex(index);
    this.level = level;
    this.power = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, uFrom: { value: 0 }, uTo: { value: 0 }, uPower: { value: 0 }, uInk: { value: new THREE.Vector3(...ink) }, uBand: { value: new THREE.Vector3(...band) } },
      vertexShader: /* glsl */ `
        attribute vec3 aWay, aOwn; varying vec3 vOwn;
        void main() {
          // It turns its face to you, whichever way it runs, and is a little wider far off so that it does not thin out.
          vec3 eye = cameraPosition - position, side = cross(aWay, eye); float far = length(eye);
          vOwn = aOwn;
          gl_Position = projectionMatrix * viewMatrix * vec4(position + side / max(length(side), 0.001 * far) * aOwn.x * (1.15 + 0.006 * far), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vOwn; uniform vec3 uClock, uInk, uBand; uniform float uFrom, uTo, uPower;
        void main() {
          float across = abs(vOwn.x), ahead = vOwn.y - uFrom, run = (vOwn.y + across * 6.5) / 13.0 - uClock.x * 1.7, w = fwidth(run);
          float mark = mix(clamp((0.23 - abs(fract(run) - 0.5)) / max(w, 0.0001) + 0.5, 0.0, 1.0), 0.46, smoothstep(0.35, 0.9, w));
          float show = vOwn.z * uPower * smoothstep(7.0, 32.0, ahead) * smoothstep(0.0, 90.0, uTo - vOwn.y) * (1.0 - smoothstep(0.78, 1.0, across));
          vec3 c = mix(uBand, uInk, mark);
          #ifdef LIGHT
            c /= max(1.0, max(c.r, max(c.g, c.b)));   // Low has no light to spare above white, and gold would turn pale
          #endif
          gl_FragColor = vec4(c, show * mix(0.66, 0.97, mark));
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = -1;
  }

  // `on`: somebody is flying who may want to know the way.
  update(dt, run, on) {
    const { mesh, level: { track } } = this, u = mesh.material.uniforms, show = Boolean(on) && run.state !== 'dead' && run.state !== 'finished';
    this.power += (Number(show) - this.power) * damp(show ? 3 : 9, dt);
    mesh.visible = this.power > 0.01;
    if (!mesh.visible) return;
    const leap = track.leaps.find((l) => l.s >= run.s), first = Math.max(0, Math.floor(run.s / STEP));
    u.uPower.value = this.power;
    u.uFrom.value = run.s;
    // The end fades over 90 m. Where the course leaps it goes right up to there instead.
    u.uTo.value = leap && leap.s < run.s + AHEAD ? leap.s + 90 : run.s + AHEAD;
    mesh.geometry.setDrawRange(first * 6, Math.ceil((Math.min(run.s + AHEAD, leap?.s ?? Infinity) - first * STEP) / STEP) * 6);
  }
}
