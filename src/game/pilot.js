import { Vector3 } from 'three';
import { CAMERA, FLIGHT } from '../core/constants.js';
import { clamp, rng } from '../core/noise.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function eyeFor(position, yaw, pitch, eye, aim, up = 1) {
  const cp = Math.cos(pitch);
  aim.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
  eye.copy(position).addScaledVector(aim, -CAMERA.DISTANCE);
  eye.x += Math.cos(yaw) * CAMERA.SHOULDER * up;
  eye.y += CAMERA.HEIGHT * up;
  eye.z -= Math.sin(yaw) * CAMERA.SHOULDER * up;
}

// Plays through the same inputs a person has. `skill` 1 is a clean expert, 0 a shaky beginner:
// slower reactions, slower wrist, worse aim, sloppier releases.
export class Pilot {
  constructor(run, { skill = 0.7, seed = 1 } = {}) {
    this.run = run;
    this.random = rng(seed);
    this.dives = Boolean(run.level.course.rapids && seed % 2);   // half of them take the low rings
    this.reaction = 0.30 - 0.22 * skill;
    this.turn = 4.5 + 7 * skill;
    this.error = 0.055 * (1 - skill);
    this.skill = skill;
    this.low = skill > 0.55 && seed % 3 === 0;   // a third of the good ones know the way through the second dial
    this.sloppy = (1 - skill) * 9;
    this.yaw = run.level.spawnYaw;
    this.pitch = 0.2;
    this.wait = 0.4;
    this.far = -Infinity;
    this.idle = 0;
    this.side = null;
    this.goal = null;
    this.wobble = [0, 0];
    this.wobbleTimer = 0;
    this.input = { yaw: this.yaw, pitch: this.pitch, moveX: 0, moveZ: 0, left: false, right: false, burst: false, eye: new Vector3(), aim: new Vector3() };
    this.aimPoint = new Vector3();
  }

  #next(from) {
    const { run } = this, { level, flight } = run;
    for (const l of level.lanterns) {
      // Lanterns of the low road are for those who take it, and they pass up what hangs over the dial it leads to.
      if (l.low ? !this.low : this.low && level.dials.some((d) => l.s > d.s - 170 && l.s < d.to)) continue;
      if (l.until < from || run.clock - (run.used.get(l) ?? -9) < 1.4 || run.rules?.skips?.(l, this)) continue;
      if (l.swing && (flight.hooks.left.lantern === l || flight.hooks.right.lantern === l)) continue;
      const d = level.lanternAt(l, run.clock).distanceTo(flight.position);
      return { l, d };
    }
    return null;
  }

  step(dt) {
    const { run, input } = this, { level, flight } = run, p = flight.position, { up } = flight;
    input.burst = false;
    // A leap puts you somewhere else, facing the way out.
    if (run.leapt !== this.leapt) { this.leapt = run.leapt; if (run.leapt) { this.yaw = run.yaw; this.pitch = 0.05; } }
    if (run.state === 'dead') {
      this.side = null;
      input.left = input.right = false;
      this.wait = 0.3 + this.reaction;
    }
    this.stuck = flight.speed < 9 && run.state === 'running' ? (this.stuck ?? 0) + dt : 0;
    // Swinging about behind a cliff is fast but gets nowhere, so progress counts too.
    if (run.state !== 'running') this.far = -Infinity;
    else if (run.s > this.far + 3) { this.far = run.s; this.idle = 0; } else this.idle += dt;
    if (this.stuck > 3 || this.idle > 6) { this.stuck = this.idle = 0; run.reset(); }
    // They let go once the split ring is the next one, and hook again just before it.
    const gate = level.gates[run.nextGate], low = this.dives && gate?.also.length && gate.s > run.s && Number.isFinite(run.water) ? gate : null;
    const dive = low && low.s - run.s > 50 && flight.speed > 44;
    const next = this.#next(low ? low.s : run.s + 9);
    const cur = this.side && flight.hooks[this.side];

    this.wobbleTimer -= dt;
    if (this.wobbleTimer <= 0) {
      this.wobbleTimer = 0.25;
      this.wobble = [(this.random() - 0.5) * 2 * this.error, (this.random() - 0.5) * 2 * this.error];
      this.slack = this.random() * this.sloppy;
    }

    const inWind = Boolean(run.inCurrent);
    if (dive && !run.rapid) this.aimPoint.copy(low.also[0].position);
    else if (next && !(inWind && next.l.s - run.s > 130)) this.aimPoint.copy(next.l.position);
    else level.track.at(run.s + 50, this.aimPoint);
    eyeFor(p, this.yaw, this.pitch, input.eye, input.aim, up);
    const d = _d.subVectors(this.aimPoint, input.eye);
    const wantYaw = Math.atan2(-d.x, -d.z) + this.wobble[0];
    const wantPitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)) + this.wobble[1], -1.35, 1.35);
    const k = 1 - Math.exp(-this.turn * dt);
    this.yaw = wrap(this.yaw + clamp(wrap(wantYaw - this.yaw) * k, -9 * dt, 9 * dt));
    this.pitch += clamp((wantPitch - this.pitch) * k, -9 * dt, 9 * dt);
    input.yaw = this.yaw;
    input.pitch = this.pitch;
    eyeFor(p, this.yaw, this.pitch, input.eye, input.aim, up);

    if (dive) {
      input.left = input.right = false;
      this.side = null;
      this.wait = 0;
    } else if (this.side) {
      const l = this.goal;
      const gone = !cur.active && this.held > 0.3;
      this.held += dt;
      const near = l.swing ? run.s > l.to + this.nerve
        : !run.rules?.grips?.(l, this) && (l.position.distanceTo(p) < 15 + this.slack + flight.speed * 0.05 || run.s > l.s - 7);
      if (gone || near) {
        input[this.side] = false;
        this.side = null;
        this.wait = this.reaction * (0.6 + this.random() * 0.5);
      }
    } else if ((this.wait -= dt) <= 0 && next && next.d < FLIGHT.LANTERN_RANGE - 1) {
      const angle = d.subVectors(next.l.position, input.eye).normalize().angleTo(input.aim);
      if (angle < 0.13) {
        this.side = next.l.swing ? (this.random() < 0.5 ? 'left' : 'right') : next.l.side;
        this.goal = next.l;
        // How long they dare to hold on to a swing, in metres past the way out.
        if (next.l.swing) this.nerve = 1.5 - (1 - this.skill) * (8 + (this.random() - 0.5) * 32);
        this.held = 0;
        input[this.side] = true;
      }
    }

    // Steer back toward the line with the strafe keys.
    const ahead = level.track.at(Math.min(run.s + 26, level.track.length), _a).sub(p);
    const lateral = ahead.x * Math.cos(this.yaw) - ahead.z * Math.sin(this.yaw);
    const drift = flight.velocity.x * Math.cos(this.yaw) - flight.velocity.z * Math.sin(this.yaw);
    const err = lateral - drift * 0.35;
    input.moveX = Math.abs(err) > 2 ? Math.sign(err) : 0;
    input.moveZ = dive ? 0 : 1;   // strafing only bites at this speed when you are not also flying forward
    // Falling through rings, they steer from one to the next.
    const ring = inWind && this.skill > 0.3 ? level.pads.find((q) => q.dive && q.s > run.s + 3) : null;
    if (ring) {
      if (ring !== this.ring) { this.ring = ring; this.miss = [(this.random() - 0.5) * (1 - this.skill) * 22, (this.random() - 0.5) * (1 - this.skill) * 22]; }
      const ex = ring.position.x + this.miss[0] - p.x - flight.velocity.x * 0.35, ez = ring.position.z + this.miss[1] - p.z - flight.velocity.z * 0.35, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      const x = ex * c - ez * s, z = -ex * s - ez * c, far = Math.hypot(x, z);
      input.moveX = far > 1.5 ? x / far : 0;
      input.moveZ = far > 1.5 ? z / far : 0;
    }

    const sinking = (level.track.at(run.s, _a).y - p.y) * up > 24 && flight.velocity.y * up < -8 && !inWind && !dive;
    if ((sinking && !this.side && run.charges > 0) || (flight.grounded && !this.side && run.state === 'running')) {
      if (input.aim.y * up > 0.05 || flight.grounded) input.burst = true;
    }
    return input;
  }
}

const _d = new Vector3(), _a = new Vector3();
