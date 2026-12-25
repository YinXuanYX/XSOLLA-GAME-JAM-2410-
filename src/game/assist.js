import { Vector3 } from 'three';
import { CAMERA, FLIGHT } from '../core/constants.js';
import { clamp, damp, smoothstep } from '../core/noise.js';

const DEG = Math.PI / 180;
const RATE = 3.2, TOP_SPEED = 1.8, EASE = 0.25;
const FULL = 30 * DEG, NONE = 65 * DEG;
export const SLOW_INNER = 6 * DEG, SLOW_OUTER = 15 * DEG, MAX_SLOW = 0.4;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _to = new Vector3(), _lamp = new Vector3(), _aim = new Vector3();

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

// Slows controller look slightly while a hookable lantern sits near the aim ray, scaled by `strength`.
export function aimSlow(view, run, eye, strength) {
  const s = clamp(strength, 0, 1);
  if (s <= 0) return 1;
  const { level, flight, used, clock } = run, p = flight.position;
  const cp = Math.cos(view.pitch);
  _aim.set(-Math.sin(view.yaw) * cp, Math.sin(view.pitch), -Math.cos(view.yaw) * cp);
  let best = 0;
  for (const l of level.lanternsNear(run.s)) {
    if (l.until <= run.s + 9 || l.low) continue;
    if (clock - (used.get(l) ?? -9) < (l.swing ? 0.3 : 1.4)) continue;
    if (flight.hooks.left.lantern === l || flight.hooks.right.lantern === l) continue;
    const center = level.lanternAt(l, clock), dist = center.distanceTo(p);
    if (dist > l.reach * 1.35 || dist < FLIGHT.LANTERN_PASS + 2) continue;
    const pos = l.swing ? level.lampOf(l, p, _lamp) : center;
    _to.subVectors(pos, eye);
    const len = _to.length();
    if (len < 1e-6) continue;
    const off = Math.acos(clamp(_to.dot(_aim) / len, -1, 1));
    if (off >= SLOW_OUTER) continue;
    const close = (1 - smoothstep(SLOW_INNER, SLOW_OUTER, off)) * (1 - smoothstep(l.reach * 0.9, l.reach * 1.35, dist));
    if (close > best) best = close;
  }
  return 1 - MAX_SLOW * s * best;
}

// Whether a camera turn (dYaw, dPitch) moves toward the upcoming lantern rather than away from it.
export function turningToward(view, run, eye, dYaw, dPitch) {
  const goal = upcoming(run);
  if (!goal) return false;
  const pos = goal.swing ? run.level.lampOf(goal, run.flight.position, _lamp) : run.level.lanternAt(goal, run.clock);
  _to.subVectors(pos, eye);
  const len = _to.length();
  if (len < 1e-6) return false;
  const wantYaw = wrap(Math.atan2(-_to.x, -_to.z) - view.yaw);
  const wantPitch = clamp(Math.asin(_to.y / len), -CAMERA.PITCH_LIMIT, CAMERA.PITCH_LIMIT) - view.pitch;
  return dYaw * wantYaw + dPitch * wantPitch > 0;
}
