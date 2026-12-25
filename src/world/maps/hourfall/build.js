import { Mesh, Sphere } from 'three';
import { made } from '../../../core/made.js';
import { Herd, Single } from './herd.js';
import { Mason } from './mason.js';
import { masonry } from './masonry.js';

// Shapes for the decor, each worked out once under its own name. `detail` 2 is for close by, 1 for further off and all
// that Low gets, 0 for the horizon.
export const built = (name, build, detail = 2) => made(`hf ${name} ${detail}`, () => { const k = new Mason(true, detail > 0); build(k, detail); return k.geometry(); });
// The same from the finest to the plainest, worked out when somebody asks for one.
export const levels = (name, build, light) => (light ? [1, 0] : [2, 1, 0]).map((d) => () => built(name, build, d));
// The same distances without the first when the finest shape is left out.
export const reaches = (list, light) => (light ? list.slice(1) : list);

export function solo(name, build, detail = 2) {
  const mesh = new Mesh(built(name, build, detail), masonry());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// How far a preset stretches the distances at which shapes get plainer.
export const stretch = (q) => (q.lod < Infinity ? 0.5 : q.detail ? 1.5 : 1);

// How much of the map there is to look at. For the map itself that is all of it. A chase flies one stretch of the line and
// says from how near and from how far that sees a ball, its `span`. What never comes within `far` metres is left out, and
// so is every shape that is finer or plainer than anybody gets to see from there, with distances stretched by `scale`.
// `aside`: somebody is flying meanwhile, so the page must not stand still.
export class Sight {
  constructor(light, { span = () => [0, Infinity], far = Infinity, scale = 1, aside = false } = {}) { Object.assign(this, { light, span, far, scale, aside }); }

  sees([x, y, z], radius, far = Infinity) { return this.span(_ball.center.set(x, y, z), radius)[0] <= Math.min(far, this.far); }

  // `shapes` and `until` as in herd.js.
  #needed(shapes, until, [near, far]) {
    const at = (d) => { let i = 0; while (i < until.length && d > until[i] * this.scale) i++; return i; }, first = at(near), last = at(Math.min(far, this.far));
    return [shapes.slice(first, last + 1).map((shape) => shape()), until.slice(first, last)];
  }

  // Null when there is nothing of it to see.
  herd(shapes, matrices, until, { far = Infinity, ...options } = {}) {
    const ball = shapes.at(-1)().boundingSphere, all = [Infinity, 0], at = matrices.filter((m) => {
      const { center, radius } = _ball.copy(ball).applyMatrix4(m), [near, most] = this.span(center, radius);
      if (near > Math.min(far, this.far)) return false;
      all[0] = Math.min(all[0], near);
      all[1] = Math.max(all[1], most);
      return true;
    });
    if (!at.length) return null;
    const [geometries, list] = this.#needed(shapes, until, all);
    return new Herd(geometries, at, list, options);
  }

  single(shapes, until, { far = Infinity, ...options } = {}) {
    const { center, radius } = _ball.copy(shapes.at(-1)().boundingSphere), span = this.span(options.matrix ? center.applyMatrix4(options.matrix) : center, radius);
    return span[0] <= Math.min(far, this.far) ? new Single(...this.#needed(shapes, until, span), options) : null;
  }
}
const _ball = new Sphere();
