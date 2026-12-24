import { Vector3 } from 'three';
import { clamp } from '../core/noise.js';

// Give the leader a head start before the weapons meet.
// In a room only the server makes this prediction, once for the whole field.
export function impactTime(plan, s, speed, time) {
  return time + plan.delay + Math.max(0.25, (plan.lead - s) / clamp(speed, 68, 91));
}

const away = new Vector3();

export class Clash {
  constructor(plan) {
    this.plan = plan;
    this.center = new Vector3(...plan.center);
    this.at = Infinity;
    this.charging = this.struck = this.hit = false;
  }

  step(run) {
    const { plan, center } = this;
    const { flight, s, time } = run;
    if (this.at === Infinity && !run.shared && s >= plan.trigger) {
      this.at = impactTime(plan, s, flight.velocity.dot(run.level.track.tangent(s)), time);
    }
    const age = time - this.at;
    if (age === -Infinity || age > plan.radius / plan.speed || this.hit) return;
    const distance = away.subVectors(flight.position, center).length();
    if (age < 0) {
      if (!this.charging && age >= -2.2 && distance < plan.radius * 1.4) {
        this.charging = true;
        run.emit('clashCharge', { duration: -age });
      }
      return;
    }
    if (!this.struck) {
      this.struck = true;
      if (age < 0.25) run.emit('clash', { strength: clamp(1 - distance / (plan.radius * 2), 0, 1), position: center });
    }
    if (distance > age * plan.speed) return;
    this.hit = true;
    // Add the same radial impulse to each racer's existing momentum.
    // Right at the origin there is no radial direction, so use world up.
    if (!distance) away.set(0, 1, 0);
    flight.velocity.addScaledVector(away.normalize(), plan.recoilSpeed);
    // Give the wave time to carry the racer before the winch can brake it.
    run.jam = Math.max(run.jam, 0.30);
    run.emit('shockwave', { strength: 1 });
  }
}
