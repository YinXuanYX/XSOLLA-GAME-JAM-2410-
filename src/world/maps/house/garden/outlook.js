import { Vector3 } from 'three';
import { OPEN, PARLOUR, WINDOWS } from '../plan.js';

// From indoors the garden is only seen through the garden door and two windows. Whatever the walls hide is not drawn.
const WALL = PARLOUR.min[2], HOLES = [...WINDOWS, ...OPEN].filter((w) => w.room === 'parlour' && w.at[2] === WALL).map(({ at: [x, y, z], w, h }) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new Vector3(x + (a * w) / 2, y + (b * h) / 2, z)));
const _a = new Vector3(), _b = new Vector3(), _m = new Vector3();

export class Outlook {
  constructor() { this.open = true; this.eye = new Vector3(); this.sides = HOLES.map((hole) => hole.map(() => new Vector3())); }

  // Four planes through the eye and the edges of every opening, each facing in.
  from(eye) {
    this.open = eye.z < WALL + 4; if (this.open) return;
    this.eye.copy(eye);
    HOLES.forEach((hole, k) => { _m.copy(hole[0]).add(hole[2]).multiplyScalar(0.5).sub(eye); hole.forEach((p, i) => { const n = this.sides[k][i].crossVectors(_a.subVectors(p, eye), _b.subVectors(hole[(i + 1) % 4], eye)).normalize(); if (n.dot(_m) < 0) n.negate(); }); });
  }

  // Whether something `r` round a place can be seen from there.
  sees(x, y, z, r) {
    if (this.open) return true; if (z - r > WALL) return false;
    const { x: ex, y: ey, z: ez } = this.eye, dx = x - ex, dy = y - ey, dz = z - ez;
    for (const side of this.sides) { let all = true; for (const n of side) if (n.x * dx + n.y * dy + n.z * dz < -r) { all = false; break; } if (all) return true; }
    return false;
  }
  far(eye) { return Math.max(0, eye.z - WALL); }
}
