import { InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { surface } from '../../../render/surfaces.js';
import { prefab } from '../../prefabs.js';
import { MESA } from './route.js';

// Buttes too far away to reach: name, x, z, turn, size. None stand over the lake, where the sun goes down.
const FAR = [
  ['mitten', -1150, -900, 0.4, 2.0], ['table', -1500, -1700, 1.2, 2.4], ['sisters', -1250, 250, 2.1, 2.0], ['mitten', -2100, -300, 1.9, 2.8], ['sisters', -700, -2150, 0.3, 2.2], ['table', 300, -2700, 0.8, 2.6],
  ['mitten', 900, -2250, 2.6, 2.3], ['sisters', 1350, -1350, 1.0, 2.2], ['table', 1900, -700, 0.2, 2.5], ['mitten', 1500, 60, 2.9, 2.2], ['sisters', 1000, 420, 0.7, 1.7], ['mitten', -1700, 900, 0.9, 2.3], ['table', -950, 1150, 2.4, 2.0], ['mitten', 2400, -1900, 1.4, 3.0], ['sisters', -2300, -1300, 0.6, 2.8],
];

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
