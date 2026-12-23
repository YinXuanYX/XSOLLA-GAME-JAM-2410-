import { InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { surface } from '../../../render/surfaces.js';
import { prefab } from '../../prefabs.js';
import { MESA } from './route.js';

// Buttes too far away to reach: name, x, z, turn, size. None stand over the lake, where the sun goes down.
const FAR = [
  ['mitten', -1150, -900, 0.4, 2.0], ['table', -1500, -1700, 1.2, 2.4], ['sisters', -1250, 250, 2.1, 2.0], ['mitten', -2100, -300, 1.9, 2.8], ['sisters', -700, -2150, 0.3, 2.2], ['table', 300, -2700, 0.8, 2.6],
  ['mitten', 900, -2250, 2.6, 2.3], ['sisters', 1350, -1350, 1.0, 2.2], ['table', 1900, -700, 0.2, 2.5], ['mitten', 1500, 60, 2.9, 2.2], ['sisters', 1000, 420, 0.7, 1.7], ['mitten', -1700, 900, 0.9, 2.3], ['table', -950, 1150, 2.4, 2.0], ['mitten', 2400, -1900, 1.4, 3.0], ['sisters', -2300, -1300, 0.6, 2.8],
];

// Painted on the sky: rows of flat tops on aprons of rubble, each paler than the one before.
export const SKYLINE = /* glsl */ `
float h11(float x) { return fract(sin(x * 127.1 + 11.3) * 43758.5453); }
vec4 teeth(float a, float y) {
  vec4 sum = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    float n = float(k), cells = 17.0 + n * 11.0, u = a * 0.15915494 * cells + n * 7.3, top = 0.0, side = 0.0;
    for (int i = -1; i <= 1; i++) {
      float id = floor(u) + float(i), wrap = mod(id, cells), r1 = h11(wrap + n * 40.0), r2 = h11(wrap * 1.7 + n * 13.0), x = abs(u - id - 0.5 - (r1 - 0.5) * 0.5) / (0.10 + 0.30 * r2 * r2);
      float ragged = 1.0 + 0.05 * sin(u * 47.0 + r1 * 30.0) + 0.03 * sin(u * 131.0), wall = (1.0 - smoothstep(0.90, 1.02, x)) * (x < 0.45 ? 1.0 : 0.82 + 0.18 * step(0.5, r1)), rubble = 0.40 * (1.0 - smoothstep(0.95, 1.9, x));
      float h = step(0.25, h11(wrap * 2.3 + n)) * (0.40 + 0.60 * h11(wrap * 3.1 + n)) * max(wall * ragged, rubble);
      if (h > top) { top = h; side = u - id - 0.5; }
    }
    top = max(top * (0.050 - n * 0.008), 0.0045 + 0.0012 * sin(u * 2.1));
    float cover = smoothstep(0.0012, -0.0012, y - top) * (1.0 - sum.a), sunward = smoothstep(-0.35, 0.35, side * sign(sin(a - atan(uSunDir.x, -uSunDir.z)) * -1.0));
    vec3 c = mix(mix(vec3(0.235, 0.105, 0.075), vec3(0.560, 0.285, 0.165), sunward), uHorizon * 0.92 + uMid * 0.10, 0.52 + n * 0.115 + 0.20 * smoothstep(0.020, 0.0, y));
    sum += vec4(c * cover, cover);
  }
  return sum;
}`;

export const farPlaces = () => FAR.map(([name, x, z, yaw, scale]) => ({ prefab: prefab(name), matrix: new Matrix4().compose(new Vector3(x, MESA - 14, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw), new Vector3(scale, scale, scale)) }));

export function farButtes() {
  const places = farPlaces();
  return ['mitten', 'table', 'sisters'].map((name) => {
    const list = places.filter((p) => p.prefab === prefab(name)), mesh = new InstancedMesh(prefab(name).far[0], surface('sandstone', true), list.length);
    list.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix));
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    return mesh;
  });
}
