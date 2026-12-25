import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp, lerp } from '../core/noise.js';

const UP = new Vector3(0, 1, 0);

// A line sampled every `step` metres, so any distance is a table lookup. `start` is the number of its first sample: more than 0
// on a line that has let go of what lies behind.
export class Line {
  start = 0;
  points = [];
  rights = [];
  tangents = [];
  leaps = [];

  #sample(list, s, out) {
    const f = clamp(s / this.step - this.start, 0, list.length - 1.001);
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
    const a = Math.max(0, Math.floor((hint - back) / this.step) - this.start);
    const b = Math.min(this.points.length - 1, Math.ceil((hint + ahead) / this.step) - this.start);
    let best = Infinity, bi = a;
    for (let i = a; i <= b; i++) {
      const d = this.points[i].distanceToSquared(p);
      if (d < best) { best = d; bi = i; }
    }
    const along = _t.subVectors(p, this.points[bi]).dot(this.tangents[bi]);
    return clamp((bi + this.start) * this.step + clamp(along, -this.step, this.step), 0, this.length);
  }

  outline(every = 40) {
    const out = [];
    for (let s = this.start * this.step; s <= this.length; s += every) out.push(this.at(s, new Vector3()).toArray());
    return out;
  }
}

// The racing line of a map, resampled every STEP metres.
export class Track extends Line {
  static STEP = 2;

  // A `null` between two points is a leap: the line stops at one place and goes on at another, one step further. `fine` is
  // in how many parts the way between two points is measured.
  constructor(points, fine = 40) {
    super();
    const legs = [[]];
    for (const p of points) p ? legs.at(-1).push(new Vector3(...p)) : legs.push([]);
    const curves = legs.map((leg) => {
      const curve = new CatmullRomCurve3(leg, false, 'centripetal');
      curve.arcLengthDivisions = leg.length * fine;
      return { curve, long: curve.getLength(), count: Math.ceil(curve.getLength() / Track.STEP) };
    });
    const flown = curves.reduce((sum, c) => sum + c.long, 0), cells = curves.reduce((sum, c) => sum + c.count, 0);
    this.step = flown / cells;
    this.length = this.step * (cells + curves.length - 1);
    for (const { curve, count } of curves) {
      const spots = curve.getSpacedPoints(count), right = new Vector3(1, 0, 0);
      // After a leap the line may head anywhere, so its right is found afresh.
      if (this.points.length) right.crossVectors(new Vector3().subVectors(spots[1], spots[0]), UP).normalize();
      for (let i = 0; i <= count; i++) {
        const t = new Vector3().subVectors(spots[Math.min(count, i + 1)], spots[Math.max(0, i - 1)]).normalize();
        this.tangents.push(t);
        const r = new Vector3().crossVectors(t, UP);
        if (r.lengthSq() > 0.03) right.lerp(r.normalize(), 0.5).normalize();
        this.rights.push(right.clone());
      }
      this.points.push(...spots);
      this.leaps.push({ s: (this.points.length - 1) * this.step, from: spots[count] });
    }
    this.leaps.pop();
  }
}

const _r = new Vector3(), _t = new Vector3();
export { lerp };
