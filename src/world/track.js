import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp, lerp } from '../core/noise.js';

const UP = new Vector3(0, 1, 0);

// The racing line, resampled every STEP metres so any distance is a table lookup.
export class Track {
  static STEP = 2;

  constructor(points) {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
    curve.arcLengthDivisions = points.length * 40;
    const count = Math.ceil(curve.getLength() / Track.STEP);
    this.points = curve.getSpacedPoints(count);
    this.step = curve.getLength() / count;
    this.length = curve.getLength();
    this.rights = [];
    this.tangents = [];
    const right = new Vector3(1, 0, 0);
    for (let i = 0; i <= count; i++) {
      const t = new Vector3().subVectors(this.points[Math.min(count, i + 1)], this.points[Math.max(0, i - 1)]).normalize();
      this.tangents.push(t);
      const r = new Vector3().crossVectors(t, UP);
      if (r.lengthSq() > 0.03) right.lerp(r.normalize(), 0.5).normalize();
      this.rights.push(right.clone());
    }
  }

  #sample(list, s, out) {
    const f = clamp(s / this.step, 0, list.length - 1.001);
    const i = Math.floor(f);
    return out.lerpVectors(list[i], list[i + 1], f - i);
  }

  at(s, out = new Vector3()) { return this.#sample(this.points, s, out); }
  tangent(s, out = new Vector3()) { return this.#sample(this.tangents, s, out).normalize(); }
  right(s, out = new Vector3()) { return this.#sample(this.rights, s, out).normalize(); }

  // Point beside the line: r metres to the right, u metres up (world up).
  place(s, r = 0, u = 0, out = new Vector3()) {
    const right = this.right(s, _r);
    this.at(s, out).addScaledVector(right, r);
    out.y += u;
    return out;
  }

  yaw(s) {
    const t = this.tangent(s, _t);
    return Math.atan2(-t.x, -t.z);
  }

  // Distance along the line nearest to p, searching around a previous answer.
  project(p, hint = 0, back = 80, ahead = 160) {
    const a = Math.max(0, Math.floor((hint - back) / this.step));
    const b = Math.min(this.points.length - 1, Math.ceil((hint + ahead) / this.step));
    let best = Infinity, bi = a;
    for (let i = a; i <= b; i++) {
      const d = this.points[i].distanceToSquared(p);
      if (d < best) { best = d; bi = i; }
    }
    const along = _t.subVectors(p, this.points[bi]).dot(this.tangents[bi]);
    return clamp(bi * this.step + clamp(along, -this.step, this.step), 0, this.length);
  }

  outline(every = 40) {
    const out = [];
    for (let s = 0; s <= this.length; s += every) out.push(this.at(s, new Vector3()).toArray());
    return out;
  }
}

const _r = new Vector3(), _t = new Vector3();
export { lerp };
