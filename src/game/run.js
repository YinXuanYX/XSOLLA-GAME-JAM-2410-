import { Vector3 } from 'three';
import { BURST, FLIGHT, FLOW } from '../core/constants.js';
import { Flight, SIDES } from '../core/flight.js';
import { clamp } from '../core/noise.js';

const COS = (deg) => Math.cos((deg * Math.PI) / 180);
const LANTERN_CONE = COS(11);
const BUFFER = 0.2;
const RESPAWN_DELAY = 0.7;
const AIM_EVERY = 4;
const MOTE_REACH = 6.5;

// A gate counts from its plane on, ring or no ring, once the route has come near it: some routes pass the same place twice.
// The server's referee asks the same, with some metres of `early` because it only sees 12 points a second.
export const reached = (gate, position, s, early = 0) => _past.subVectors(position, gate.position).dot(gate.normal) >= -early && s >= gate.s - 60 - early;

// One attempt at one course. No rendering, no DOM: the game, the bot and the tests all drive
// this class through the same step(dt, input).
export class Run {
  constructor(level) {
    this.level = level;
    this.flight = new Flight(level.solids, level.course.waterline);
    this.events = [];
    this.targets = { left: makeTarget(), right: makeTarget() };
    this.field = new Vector3();
    this.restart();
  }

  restart() {
    const { level, flight } = this;
    flight.reset(level.spawn);
    this.state = 'ready';
    this.time = 0;
    this.clock = 0;
    this.tick = 0;
    this.s = 0;
    this.nextGate = 0;
    this.checkpoint = -1;
    this.flow = 0;
    this.bestFlow = 0;
    this.charges = BURST.START_CHARGES;
    this.charge = 0;
    this.chain = 0;
    this.moteChain = 0;
    this.moteTimer = 0;
    this.motes = 0;
    this.taken = new Uint8Array(level.motes.length);
    this.moteCursor = 0;
    this.used = new Map();
    this.held = { left: false, right: false };
    this.pressAge = { left: 9, right: 9 };
    this.burstCooldown = 0;
    this.nearCooldown = 0;
    this.deadTimer = 0;
    this.falls = 0;
    this.topSpeed = 0;
    this.splits = [];
    this.wall = level.endless ? -220 : -Infinity;
    this.farthest = 0;
    this.events.length = 0;
    this.emit('restart');
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  // input: { yaw, moveX, moveZ, left, right, burst, eye: Vector3, aim: Vector3 }
  step(dt, input) {
    this.clock += dt;
    this.tick++;
    if (this.state === 'finished' || this.state === 'over') return;
    if (this.state === 'dead') return this.#dead(dt);

    const { flight, level } = this;
    this.#hooks(dt, input);
    if (input.burst) this.#burst(input);
    this.burstCooldown -= dt;

    if (this.state === 'ready' && (this.#hooked() || flight.position.distanceTo(level.spawn) > 9)) {
      this.state = 'running';
      this.emit('start');
    }
    if (this.state === 'running') this.time += dt;

    flight.step(dt, input, this.#wind());
    for (const side of SIDES) {
      const h = flight.hooks[side];
      if (h.lantern) h.anchor.copy(level.lanternAt(h.lantern, this.clock));
    }
    this.topSpeed = Math.max(this.topSpeed, flight.speed);
    this.s = level.track.project(flight.position, this.s);
    this.farthest = Math.max(this.farthest, this.s);

    if (flight.impact > 26) {
      this.emit('crash', { strength: flight.impact });
      this.#breakFlow(0.35);
    }
    if (flight.position.y < level.deathY) return this.#die('fall');
    if (level.solids.touched?.lethal) return this.#die('thorn');

    if (this.state === 'running') {
      this.#gates();
      this.#motes(dt);
      this.#near(dt);
      this.#threat(dt);
      this.flow = Math.max(0, this.flow - FLOW.DECAY * dt * (flight.grounded ? 8 : 1));
      this.bestFlow = Math.max(this.bestFlow, this.flow);
    }
  }

  #hooked() { return this.flight.hooks.left.active || this.flight.hooks.right.active; }

  #hooks(dt, input) {
    const { flight } = this;
    // Aim rays are the costly part of a step. Refresh them a few times a frame at most,
    // but always on the exact step a hook is asked for.
    const wanted = SIDES.some((side) => input[side] && !flight.hooks[side].active && (!this.held[side] || this.pressAge[side] < BUFFER));
    if (wanted || this.tick % AIM_EVERY === 0) this.aimAt(input.eye, input.aim);
    for (const side of SIDES) {
      const h = flight.hooks[side];
      const down = input[side];
      this.pressAge[side] = down && !this.held[side] ? 0 : this.pressAge[side] + dt;
      if (down && !this.held[side]) this.emit('fire', { side });
      this.held[side] = down;

      if (h.active) {
        const passed = h.lantern && h.anchor.distanceTo(flight.position) < FLIGHT.LANTERN_PASS;
        if (!down || passed) {
          if (h.lantern) this.used.set(h.lantern, this.clock);
          flight.release(side);
          this.emit('release', { side, speed: flight.speed });
        }
      } else if (down && this.pressAge[side] < BUFFER) {
        const t = this.targets[side];
        if (!t.kind) continue;
        flight.attach(side, t.point, t.lantern);
        this.pressAge[side] = 9;
        const sync = Boolean(t.lantern && t.lantern.side === side);
        this.chain = sync ? this.chain + 1 : 0;
        this.gain(sync ? FLOW.SYNC : t.lantern ? FLOW.HOOK : FLOW.HOOK * 0.5);
        this.emit('hook', { side, sync, chain: this.chain, point: t.point.clone(), normal: t.normal.clone(), lantern: t.lantern });
      }
    }
  }

  // Fills targets.left and targets.right with the best thing each hook would grab.
  aimAt(eye, aim) {
    const { level, flight } = this;
    const p = flight.position;
    for (const side of SIDES) {
      const t = this.targets[side];
      t.kind = null;
      t.lantern = null;
      t.score = -Infinity;
    }
    for (const l of level.lanternsNear(this.s)) {
      if (this.clock - (this.used.get(l) ?? -9) < 1.4 || flight.hooks.left.lantern === l || flight.hooks.right.lantern === l) continue;
      const pos = level.lanternAt(l, this.clock);
      const dist = pos.distanceTo(p);
      if (dist > FLIGHT.LANTERN_RANGE || dist < FLIGHT.LANTERN_PASS + 2) continue;
      _to.subVectors(pos, eye).normalize();
      const cos = _to.dot(aim);
      if (cos < LANTERN_CONE) continue;
      let open = null;
      for (const side of SIDES) {
        const t = this.targets[side];
        const score = (cos - LANTERN_CONE) / (1 - LANTERN_CONE) + (l.side === side ? 0.30 : 0) - dist * 0.0022;
        if (score <= t.score) continue;
        open ??= !level.solids.blocked(p, pos, 4);
        if (!open) break;
        t.score = score;
        t.kind = 'lantern';
        t.lantern = l;
        t.distance = dist;
        t.point.copy(pos);
        t.normal.set(0, 1, 0);
      }
    }
    if (this.targets.left.kind && this.targets.right.kind) return;
    const hit = this.#surface(eye, aim);
    if (!hit) return;
    for (const side of SIDES) {
      const t = this.targets[side];
      if (t.kind) continue;
      t.kind = 'surface';
      t.distance = hit.distance;
      t.point.copy(hit.point);
      t.normal.copy(hit.normal);
    }
  }

  #surface(eye, aim) {
    const { level, flight } = this;
    const reach = FLIGHT.SURFACE_RANGE + eye.distanceTo(flight.position);
    const test = (dir) => {
      const hit = level.solids.raycast(eye, dir, reach, _hit);
      if (!hit || hit.item.lethal || !hit.item.hookable) return null;
      const d = hit.point.distanceTo(flight.position);
      if (d > FLIGHT.SURFACE_RANGE || d < 5) return null;
      hit.distance = d;
      return hit;
    };
    const direct = test(aim);
    if (direct) return direct;
    _u.crossVectors(aim, Math.abs(aim.y) > 0.99 ? _z : _y).normalize();
    _v.crossVectors(_u, aim);
    for (const spread of [0.028, 0.055]) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        _dir.copy(aim).addScaledVector(_u, Math.cos(a) * spread).addScaledVector(_v, Math.sin(a) * spread).normalize();
        const hit = test(_dir);
        if (hit) return hit;
      }
    }
    return null;
  }

  #burst(input) {
    const { flight } = this;
    if (this.burstCooldown > 0) return;
    if (flight.grounded) {
      this.burstCooldown = BURST.COOLDOWN;
      flight.velocity.y = Math.max(flight.velocity.y, 0) + FLIGHT.LEAP_UP;
      flight.velocity.x -= Math.sin(input.yaw) * FLIGHT.LEAP_FORWARD;
      flight.velocity.z -= Math.cos(input.yaw) * FLIGHT.LEAP_FORWARD;
      flight.grounded = false;
      return this.emit('leap');
    }
    if (this.charges < 1) return this.emit('empty');
    this.charges--;
    this.burstCooldown = BURST.COOLDOWN;
    const v = flight.velocity;
    const along = Math.max(BURST.MIN_SPEED, v.length() + BURST.SPEED);
    v.copy(input.aim).multiplyScalar(Math.min(along, FLIGHT.HARD_CAP));
    flight.overdrive = Math.max(flight.overdrive, BURST.OVERDRIVE);
    this.emit('burst');
  }

  // Extra pull for this step. Flight always falls at the usual rate, so a course with its own `gravity` (1 is usual)
  // gets the difference back here, on every fixed step like the wind.
  #wind() {
    const { level, flight } = this, g = level.course.gravity ?? 1;
    this.inCurrent = null;
    // Only a `wild` wind carries you past the hard cap, and only while it has you.
    flight.overdrive = Math.min(flight.overdrive, FLIGHT.HARD_CAP - FLIGHT.CAP);
    for (const c of level.currents) {
      if (this.s < c.from || this.s > c.to) continue;
      const off = level.flown(this.s + 6, _to).sub(flight.position);
      if (off.length() > c.radius) continue;
      this.inCurrent = c;
      level.track.tangent(this.s, _dir);
      const along = flight.velocity.dot(_dir);
      this.field.copy(_dir).multiplyScalar(clamp(c.speed - along, 0, 30) * 2.4).addScaledVector(off, c.wild ? 9 : 1.3);
      // It holds you in its middle, so you do not swing from wall to wall.
      if (c.wild) this.field.addScaledVector(flight.velocity, -5).addScaledVector(_dir, along * 5);
      this.field.y += FLIGHT.GRAVITY * (1 - g) + FLIGHT.GRAVITY * g * 0.55;
      flight.overdrive = Math.max(flight.overdrive, (c.wild ? c.speed : Math.min(c.speed, FLIGHT.HARD_CAP)) - FLIGHT.CAP);
      return this.field;
    }
    return g === 1 ? null : this.field.set(0, FLIGHT.GRAVITY * (1 - g), 0);
  }

  gain(amount) {
    this.flow = clamp(this.flow + amount, 0, 1);
    this.charge += amount * (0.55 + this.flow * 0.45);
    while (this.charge >= FLOW.CHARGE_COST) {
      this.charge -= FLOW.CHARGE_COST;
      if (this.charges < BURST.MAX_CHARGES) {
        this.charges++;
        this.emit('charge');
      }
    }
  }

  #breakFlow(keep) {
    this.flow *= keep;
    this.chain = 0;
  }

  #gates() {
    const { level, flight } = this;
    while (this.nextGate < level.gates.length) {
      const g = level.gates[this.nextGate];
      if (!reached(g, flight.position, this.s)) return;
      if (g.finish && level.course.waterline != null && flight.position.y <= level.course.waterline) return this.#die('fall');
      const now = _to.subVectors(flight.position, g.position).dot(g.normal), before = _dir.subVectors(flight.previous, g.position).dot(g.normal);
      const t = before < 0 ? before / (before - now) : 1;
      _dir.lerpVectors(flight.previous, flight.position, t);
      const hit = before < 0 && (_dir.distanceTo(g.position) < g.radius || g.also.some((o) => _dir.distanceTo(o.position) < o.radius));
      const index = this.nextGate++;
      this.checkpoint = index;
      this.splits.push(this.time);
      if (hit) {
        this.gain(FLOW.GATE);
        flight.boost(_dir.copy(flight.velocity).normalize(), 9, 8);
      } else this.#breakFlow(0.6);
      const total = level.gates.length;
      this.emit('gate', { index, total, hit, gate: g, time: this.time });
      if (g.finish) {
        this.state = 'finished';
        flight.release('left');
        flight.release('right');
        this.emit('finish', { time: this.time });
        return;
      }
    }
  }

  #motes(dt) {
    const { level, flight } = this;
    this.moteTimer += dt;
    if (this.moteTimer > 1.6) this.moteChain = 0;
    const list = level.motes;
    while (this.moteCursor < list.length && list[this.moteCursor].s < this.s - 60) this.moteCursor++;
    for (let i = this.moteCursor; i < list.length && list[i].s < this.s + 30; i++) {
      if (this.taken[i] || list[i].position.distanceToSquared(flight.position) > MOTE_REACH * MOTE_REACH) continue;
      this.taken[i] = 1;
      this.motes++;
      this.moteChain++;
      this.moteTimer = 0;
      this.gain(FLOW.MOTE);
      this.emit('mote', { index: i, chain: this.moteChain });
    }
  }

  #near(dt) {
    this.nearCooldown -= dt;
    const { flight } = this;
    if (this.tick % AIM_EVERY || this.nearCooldown > 0 || this.s < 70 || flight.speed < 45 || flight.impact > 0) return;
    const d = this.level.solids.nearest(flight.position, 6);
    if (d === Infinity || d < FLIGHT.RADIUS * 1.02) return;
    this.nearCooldown = 0.9;
    this.gain(FLOW.NEAR);
    this.emit('near', { strength: 1 - d / 6 });
  }

  #threat(dt) {
    if (!this.level.endless) return;
    const pace = Math.min(66, 34 + this.time * 0.32);
    this.wall = Math.max(this.wall + pace * dt, this.s - 330);
    if (this.wall > this.s - 4) {
      this.state = 'over';
      this.emit('caught', { distance: this.farthest });
    }
  }

  get threat() {
    return this.level.endless ? clamp(1 - (this.s - this.wall) / 260, 0, 1) : 0;
  }

  #die(cause) {
    this.state = 'dead';
    this.deadTimer = 0;
    this.falls++;
    this.flight.release('left');
    this.flight.release('right');
    this.#breakFlow(0);
    this.emit('die', { cause, position: this.flight.position.clone(), velocity: this.flight.velocity.clone() });
  }

  #dead(dt) {
    this.time += dt;
    this.deadTimer += dt;
    this.#threat(dt);
    if (this.deadTimer >= RESPAWN_DELAY && this.state === 'dead') this.respawn();
  }

  // Player-requested return to the last gate.
  reset() {
    if (this.state !== 'running') return;
    this.#die('reset');
    this.deadTimer = RESPAWN_DELAY * 0.6;
  }

  respawn() {
    const { level, flight } = this;
    const g = level.gates[this.checkpoint];
    if (g) {
      const s = g.s + 4;
      level.flown(s, _to);
      _dir.subVectors(level.flown(s + 24, _u), _to).normalize().multiplyScalar(46);
      // The hop back into the air is as high under any gravity.
      _dir.y = Math.max(_dir.y, 11 * Math.sqrt(level.course.gravity ?? 1));
      flight.reset(_to, _dir);
      this.s = s;
      this.yaw = level.track.yaw(s + 30);
    } else {
      flight.reset(level.spawn);
      this.s = 0;
      this.yaw = level.track.yaw(20);
    }
    this.used.clear();
    this.charges = Math.max(this.charges, 1);
    this.state = 'running';
    this.emit('respawn', { yaw: this.yaw });
  }

  drain() {
    const list = this.events;
    this.events = [];
    return list;
  }
}

function makeTarget() {
  return { kind: null, lantern: null, distance: 0, score: 0, point: new Vector3(), normal: new Vector3() };
}

const _to = new Vector3(), _dir = new Vector3(), _u = new Vector3(), _v = new Vector3(), _past = new Vector3();
const _y = new Vector3(0, 1, 0), _z = new Vector3(0, 0, 1);
const _hit = { point: new Vector3(), normal: new Vector3(), distance: 0, item: null };
