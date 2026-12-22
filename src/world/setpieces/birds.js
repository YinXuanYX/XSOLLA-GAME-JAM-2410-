import * as THREE from 'three';
import { MeshBuilder, TAU, clamp, lerp, rng, smoothstep } from './util.js';

// One crane-like bird, nose toward -Z, wings out along X. aWing is the span position, signed by side.
function birdGeometry() {
  const b = new MeshBuilder({ color: 3, aWing: 1 }, { color: [0.64, 0.625, 0.59] });
  const WHITE = [0.64, 0.625, 0.59], SHADE = [0.40, 0.40, 0.42], INK = [0.025, 0.028, 0.035], BEAK = [0.75, 0.30, 0.05];
  // Body, neck and head in one loft.
  const rings = [[-1.42, 0.0, 0.10], [-1.18, 0.035, 0.10], [-1.05, 0.085, 0.10], [-0.9, 0.055, 0.06], [-0.55, 0.11, 0.0], [-0.15, 0.2, -0.02], [0.25, 0.17, 0.0], [0.62, 0.07, 0.04], [0.78, 0.0, 0.05]];
  b.grid(rings.length - 1, 6, (u, v) => {
    const [z, r, y] = rings[Math.round(u * (rings.length - 1))], a = v * TAU;
    const p = { x: Math.sin(a) * r, y: y + Math.cos(a) * r * 0.9, z };
    p.color = z < -1.1 ? BEAK : Math.cos(a) < -0.4 ? SHADE : WHITE;
    return p;
  }, { closed: true });
  // Tail fan.
  b.grid(1, 2, (u, v) => ({ x: (v - 0.5) * lerp(0.12, 0.62, u), y: 0.05, z: lerp(0.5, 1.12 - 0.1 * Math.abs(v - 0.5) * 2, u), color: u ? SHADE : WHITE }), { toward: { x: 0, y: 1, z: 0 } });
  // Wings: broad arm, tapering hand, separated dark fingers at the tip.
  for (const side of [1, -1]) {
    const stations = [0, 0.22, 0.45, 0.64, 0.8, 1];
    b.grid(stations.length - 1, 2, (u, v, i) => {
      const s = stations[i];
      const lead = -0.36 - 0.24 * Math.sin(clamp(s / 0.6) * Math.PI * 0.5) + 0.62 * smoothstep(0.45, 1, s) * s;
      const chord = lerp(0.62, 0.5, clamp(s / 0.5)) * (1 - 0.62 * smoothstep(0.55, 1, s));
      return {
        x: side * (0.08 + s * 1.62), y: 0.06 + (v === 0.5 ? 0.05 * (1 - s) : 0), z: lead + v * chord,
        aWing: side * Math.max(s, 0.001),
        color: s > 0.75 ? INK : v === 1 && s > 0.3 ? SHADE : WHITE,
      };
    }, { toward: { x: 0, y: 1, z: 0 } });
    for (let f = 0; f < 3; f++) {
      const x = 1.56 + f * 0.03, z = -0.005 + f * 0.062, base = b.count;
      for (const [dx, dz] of [[0, 0], [0.30 - f * 0.05, 0.10 + f * 0.07], [0, 0.10]]) {
        b.vertex({ x: side * (x + dx), y: 0.06, z: z + dz }, { x: 0, y: 1, z: 0 }, 0, 0, { color: INK, aWing: side * lerp(0.92, 1.12, dx / 0.3) });
      }
      if (side > 0) b.index.push(base, base + 2, base + 1);
      else b.index.push(base, base + 1, base + 2);
    }
  }
  return b.build();
}

const FLIGHT = /* glsl */ `
uniform float uTime;
attribute float aWing;
attribute vec4 aSeed;   // time lag on the path, flap phase, size, flock
attribute vec3 aOffset; // place in the flock
// Every flock wanders a closed loop that stays inside 44 m of the centre.
vec3 lead(float t, float k) {
  t *= .16;
  return .95 * vec3(
    30. * sin(t * 1.0 + k * 2.1) + 10. * sin(t * 2.3 + k),
    9. * sin(t * .83 + k * 1.7) + 4. * sin(t * 1.9 + k * 3.),
    28. * cos(t * 1.0 + k * 2.1) + 11. * sin(t * 1.7 + k * 2.6));
}
vec3 birdPath(float t) {
  vec3 p = lead(t - aSeed.x, aSeed.w);
  float open = .8 + .35 * sin(t * .21 + aSeed.w * 2.);
  vec3 drift = vec3(sin(t * .53 + aSeed.y * 3.), sin(t * .71 + aSeed.y * 5.), cos(t * .47 + aSeed.y * 2.));
  return p + aOffset * open + drift * 1.3;
}
`;
const FLY = /* glsl */ `
vec3 here = birdPath(uTime), ahead = birdPath(uTime + .15), behind = birdPath(uTime - .15);
vec3 fwd = normalize(ahead - behind);
vec3 turn = (ahead - 2. * here + behind) / .0225;
vec3 flatRight = normalize(cross(fwd, vec3(0., 1., 0.)));
float bank = clamp(dot(turn, flatRight) * .22, -.9, .9);
vec3 up = normalize(cross(flatRight, fwd));
vec3 right = flatRight * cos(bank) - up * sin(bank);
up = normalize(cross(right, fwd));
// Bursts of wing beats, then a glide. Climbing birds beat longer.
float effort = smoothstep(-.25, .45, sin(uTime * .55 + aSeed.y * 4.) + fwd.y * 1.6 + .1);
float beat = uTime * (6.6 - aSeed.z * 1.1) + aSeed.y * 6.2831853;
float span = abs(aWing), side = sign(aWing);
float arm = mix(.16, .62 * sin(beat) + .12, effort);
float hand = mix(-.10, .85 * sin(beat - 1.05), effort);
float lift = arm * min(span, .45) + (arm + hand) * max(span - .45, 0.);
float slope = span > .45 ? arm + hand : arm;
vec3 q = position;
if (span > 0.) {
  float fold = 1. - .10 * slope * slope;
  q.x = position.x * fold;
  q.y += lift * 1.7;
  q.z += .10 * span * cos(beat) * effort;
}
q.y -= .07 * sin(beat) * effort * step(span, .3);
vec3 nLocal = normalize(vec3(normal.x - side * slope * normal.y, normal.y, normal.z));
mat3 frame = mat3(right, up, -fwd);
`;

export function createBirds(count = 40) {
  const R = rng(1887);
  const source = birdGeometry();
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = source.index;
  for (const [name, attribute] of Object.entries(source.attributes)) if (name !== 'uv') geometry.setAttribute(name, attribute);
  geometry.instanceCount = count;
  const flocks = Math.max(1, Math.round(count / 22));
  const seed = new Float32Array(count * 4), offset = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const flock = i % flocks, rank = Math.floor(i / flocks);
    // Loose chevrons: alternate sides, each bird a little behind the last, with plenty of slack.
    const side = rank % 2 ? 1 : -1, row = Math.ceil(rank / 2);
    seed.set([Math.min(row * 0.16, 1.6) + R() * 0.25, R() * TAU, 0.75 + R() * 0.5, flock * 1.3], i * 4);
    const spread = Math.min(row * 1.9, 13);
    offset.set([side * spread * 0.75 + (R() - 0.5) * 3.5, (R() - 0.5) * 5.5 + row * 0.12, side * spread * 0.5 + (R() - 0.5) * 3.5], i * 3);
  }
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offset, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);

  const uTime = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${FLIGHT}`)
      .replace('#include <beginnormal_vertex>', `${FLY}\nvec3 objectNormal = frame * nLocal;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = here + frame * (q * aSeed.z * 1.15);');
    // Thin wings let the sky through from above.
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * saturate(-dot(normal, directionalLights[0].direction)) * .10;
#endif`);
  };
  material.customProgramCacheKey = () => 'setpiece-birds';

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'birds';
  const object3D = new THREE.Group();
  object3D.add(mesh);
  return {
    object3D,
    update(dt, time) {
      uTime.value = time;
    },
  };
}
