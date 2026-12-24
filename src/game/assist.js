import { Vector3 } from 'three';
import { CAMERA } from '../core/constants.js';
import { clamp, damp, smoothstep } from '../core/noise.js';

const RATE = 3.2, TOP_SPEED = 1.8, EASE = 0.25;
const FULL = (30 * Math.PI) / 180, NONE = (65 * Math.PI) / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _to = new Vector3(), _lamp = new Vector3();

// The lantern a player would go for next: ahead, not on a hook, not just used.
function upcoming({ level, flight, used, clock, s }) {
  const { left, right } = flight.hooks;
  return level.lanterns.find((l) => l.until > s + 9 && !l.low && clock - (used.get(l) ?? -9) >= 1.4 && l !== left.lantern && l !== right.lantern);
}

// Turns `view` { yaw, pitch } a little toward the next lantern as seen from `eye`.
// `calm` { time, goal } holds the seconds since the thumb last moved. The caller sets time to 0 on every drag.
export function assist(view, run, eye, dt, strength, calm) {
  const goal = strength > 0 ? upcoming(run) : null;
  // A new lantern eases in like a resting thumb does, so the view never jerks from one to the next.
  if (goal !== calm.goal) Object.assign(calm, { goal, time: 0 });
  calm.time += dt;
  if (!goal) return;

  _to.subVectors(goal.swing ? run.level.lampOf(goal, run.flight.position, _lamp) : run.level.lanternAt(goal, run.clock), eye);
  const distance = _to.length();
  const pitch = clamp(Math.asin(_to.y / distance), -CAMERA.PITCH_LIMIT, CAMERA.PITCH_LIMIT) - view.pitch;
  const cp = Math.cos(view.pitch);
  const yaw = wrap(Math.atan2(-_to.x, -_to.z) - view.yaw);
  const off = Math.acos(clamp((-Math.sin(view.yaw) * cp * _to.x + Math.sin(view.pitch) * _to.y - Math.cos(view.yaw) * cp * _to.z) / distance, -1, 1));
  const pull = strength * smoothstep(0, EASE, calm.time) * (1 - smoothstep(FULL, NONE, off))
    * (1 - smoothstep(goal.reach, goal.reach * 1.5, distance));
  const share = Math.min(damp(RATE * pull, dt), (TOP_SPEED * pull * dt) / Math.max(off, 1e-6));
  view.yaw += yaw * share;
  view.pitch += pitch * share;
}
