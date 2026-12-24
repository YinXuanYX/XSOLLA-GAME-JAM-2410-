import { Mesh } from 'three';
import { made } from '../../../core/made.js';
import { Mason } from './mason.js';
import { masonry } from './masonry.js';

// Shapes for the decor, each worked out once under its own name. `detail` 2 is for close by, 1 for further off and all
// that Low gets, 0 for the horizon.
export const built = (name, build, detail = 2) => made(`hf ${name} ${detail}`, () => { const k = new Mason(true, detail > 0); build(k, detail); return k.geometry(); });
export const levels = (name, build, light) => (light ? [1, 0] : [2, 1, 0]).map((d) => built(name, build, d));
// The same distances without the first when the finest shape is left out.
export const reaches = (list, light) => (light ? list.slice(1) : list);

export function solo(name, build, detail = 2) {
  const mesh = new Mesh(built(name, build, detail), masonry());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
