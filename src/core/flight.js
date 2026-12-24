import { Vector3 } from 'three';
import { FLIGHT as F } from './constants.js';
import { clamp, lerp, smoothstep } from './noise.js';

const _d = new Vector3(), _acc = new Vector3(), _wish = new Vector3();

// The player as a point mass with two winches. Everything here runs at a fixed step,
// so it feels the same on a 60 Hz and a 165 Hz screen.
export class Flight {
  constructor(solids, waterline = -Infinity) {
    this.solids = solids;
    this.up = 1;   // -1 where the world is turned over and everything falls up
    this.waterline = waterline;
    this.position = new Vector3();
    this.previous = new Vector3();
    this.velocity = new Vector3();
    this.hooks = {
      left: { active: false, anchor: new Vector3(), lantern: null, time: 0 },
      right: { active: false, anchor: new Vector3(), lantern: null, time: 0 },
    };
    this.reset(this.position);
  }

  reset(position, velocity) {
    this.position.copy(position);
    this.previous.copy(position);
    if (velocity) this.velocity.copy(velocity);
    else this.velocity.set(0, 0, 0);
    this.overdrive = 0;
    this.grounded = false;
    this.impact = 0;
    this.release('left');
    this.release('right');
  }

  attach(side, point, lantern = null) {
    const h = this.hooks[side];
    h.active = true;
    h.lantern = lantern;
    h.time = 0;
    h.anchor.copy(point);
  }

  release(side) {
    this.hooks[side].active = false;
    this.hooks[side].lantern = null;
  }

  get speed() { return this.velocity.length(); }

  boost(direction, amount, overdrive) {
    this.overdrive = clamp(this.overdrive + overdrive, 0, F.HARD_CAP - F.CAP);
    this.velocity.addScaledVector(direction, amount);
  }

  // input: { yaw, moveX, moveZ }, field: optional extra acceleration (wind)
  step(dt, input, field) {
    const { position: p, velocity: v, hooks } = this;
    this.previous.copy(p);
    this.impact = 0;
    _acc.set(0, -F.GRAVITY * this.up, 0);
    if (field) _acc.add(field);

    const both = hooks.left.active && hooks.right.active;
    const pull = both ? F.PULL_DUAL : F.PULL_SINGLE;
    for (const side of SIDES) {
      const h = hooks[side];
      if (!h.active) continue;
      h.time += dt;
      if (h.lantern?.swing) continue;   // this rope whirls you round, see Run
      _d.subVectors(h.anchor, p);
      const len = _d.length();
      if (len < 1e-4) continue;
      _d.multiplyScalar(1 / len);
      const radial = v.dot(_d);
      _acc.addScaledVector(_d, pull * Math.min(1, len / F.SOFTEN_DIST) + (radial < 0 ? -radial * F.SLACK : 0));
    }

    if (input.moveX || input.moveZ) {
      const s = Math.sin(input.yaw), c = Math.cos(input.yaw);
      _wish.set(-s * input.moveZ + c * input.moveX, 0, -c * input.moveZ - s * input.moveX).normalize();
      if (v.x * _wish.x + v.z * _wish.z < F.STRAFE_MAX) _acc.addScaledVector(_wish, F.STRAFE);
    } else if (this.grounded && !hooks.left.active && !hooks.right.active) {
      const k = Math.exp(-F.GROUND_DRAG * dt);
      v.x *= k;
      v.z *= k;
    }

    // Ease back to air drag over the last metre of a breach, keeping momentum on exit.
    const depth = this.waterline - p.y;
    const drag = depth > 0 ? lerp(F.DRAG, F.WATER_DRAG, smoothstep(0, F.RADIUS, depth)) : F.DRAG;
    v.addScaledVector(_acc, dt).multiplyScalar(Math.pow(1 - drag, dt));

    const cap = F.CAP + this.overdrive;
    const speed = v.length();
    if (speed > cap) v.multiplyScalar(Math.max(cap, speed - 160 * dt) / speed);
    this.overdrive = Math.max(0, this.overdrive - F.OVERDRIVE_DECAY * dt);

    this.grounded = false;
    // A blast can carry us several metres in one tick. Resolve each short
    // move on the incoming side of a surface, then use the deflected velocity.
    const steps = this.solids ? Math.max(1, Math.ceil(speed * dt / F.RADIUS)) : 1;
    for (let i = 0; i < steps; i++) {
      p.addScaledVector(v, dt / steps);
      this.solids?.collide(p, F.RADIUS, this.#onContact, i > 0);
    }
  }

  #onContact = (normal) => {
    const into = this.velocity.dot(normal);
    if (into < 0) {
      this.velocity.addScaledVector(normal, -into * (1 + (into < -6 ? F.BOUNCE : 0)));
      this.impact = Math.max(this.impact, -into);
    }
    if (normal.y * this.up > 0.6) this.grounded = true;
  };
}

export const SIDES = ['left', 'right'];
