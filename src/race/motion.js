import { Vector3 } from 'three';
import { clamp } from '../core/noise.js';
import { FLAG } from '../net/protocol.js';

const KEEP = 24;                          // snapshots, a little over a second
const DELAY = { min: 70, max: 260 };      // milliseconds of buffer
const GUESS = 450;                        // how far past the newest snapshot to keep moving
const JUMP = 24;                          // metres off course that can only be a respawn

// One rival's motion as it arrives, turned into where they are now. The buffer is read a moment
// in the past, where the path is known, and then carried forward by the speed it had there.
export class Motion {
  constructor() {
    this.snaps = [];
    this.delay = 110;
    this.late = 60;
  }

  // `now` is the race clock in milliseconds when the snapshot arrived.
  push(snap, now) {
    const { snaps } = this, last = snaps.at(-1);
    if (last && snap.t <= last.t) return;
    if (last) {
      const dt = (snap.t - last.t) / 1000;
      const off = ['x', 'y', 'z'].reduce((sum, k) => sum + (snap.position[k] - last.position[k] - ((snap.velocity[k] + last.velocity[k]) / 2) * dt) ** 2, 0);
      if (off > JUMP * JUMP) snaps.length = 0;
      const wait = Math.max(0, now - snap.t) + dt * 1000;
      // Learn a slow line at once and trust a fast one slowly, so one late packet does not cause a stutter twice.
      this.late += (wait - this.late) * (wait > this.late ? 0.5 : 0.02);
    }
    snaps.push(snap);
    if (snaps.length > KEEP) snaps.shift();
  }

  // Fills `out` { position, velocity, yaw, s, flow, flags, left, right } for the race clock `now`. False when nothing is known yet.
  sample(now, out, dt = 0) {
    const { snaps } = this;
    if (!snaps.length) return false;
    this.delay += (clamp(this.late + 12, DELAY.min, DELAY.max) - this.delay) * Math.min(1, dt * 2);
    const at = now - this.delay;
    let i = snaps.length - 1;
    while (i > 0 && snaps[i].t > at) i--;
    const a = snaps[i], b = snaps[i + 1];
    let lead;
    if (b && at >= a.t) {
      hermite(a, b, (at - a.t) / (b.t - a.t), out);
      lead = this.delay;
    } else {
      out.position.copy(a.position);
      out.velocity.copy(a.velocity);
      out.yaw = a.yaw;
      out.s = a.s;
      lead = clamp(now - a.t, 0, GUESS);
    }
    const seconds = a.flags & FLAG.dead ? 0 : lead / 1000;
    out.position.addScaledVector(out.velocity, seconds);
    out.s += out.velocity.length() * seconds * 0.9;
    out.flags = a.flags;
    out.flow = a.flow;
    out.left.copy(a.left);
    out.right.copy(a.right);
    return true;
  }
}

function hermite(a, b, t, out) {
  const h = (b.t - a.t) / 1000, t2 = t * t, t3 = t2 * t;
  const pa = 2 * t3 - 3 * t2 + 1, va = (t3 - 2 * t2 + t) * h, pb = 3 * t2 - 2 * t3, vb = (t3 - t2) * h;
  for (const k of ['x', 'y', 'z']) {
    out.position[k] = a.position[k] * pa + a.velocity[k] * va + b.position[k] * pb + b.velocity[k] * vb;
    out.velocity[k] = a.velocity[k] + (b.velocity[k] - a.velocity[k]) * t;
  }
  out.yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * t;
  out.s = a.s + (b.s - a.s) * t;
}

export const blankSample = () => ({ position: new Vector3(), velocity: new Vector3(), yaw: 0, s: 0, flow: 0, flags: 0, left: new Vector3(), right: new Vector3() });
