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
// A swing: how fast it speeds you up, how hard it can turn you and how far past the end the rope snaps. Letting go in
// time is worth more the longer you dare to wait: the last few metres before it snaps throw you hardest.
const SWING = { gain: 45, turn: 330, climb: 170, spill: 0.14, rest: 0.3, early: 22, late: 11, clean: COS(20) };
const FLING = {
  clean: { boost: 8, over: 10, flow: 0.10, hold: 0 },
  perfect: { boost: 26, over: 23, flow: 0.24, hold: 2, charge: 1 },
};
const LEAP = { least: 80, reach: 12 };
// A squall blows at one speed. For each metre you are off its middle, `SOON` metres a second of it go into bringing you
// there, `SIDEWAYS` at the most, and the rest into carrying you on. `FIRM` is how fast you give in to it.
const SQUALL_WIND = { SIDEWAYS: 88, SOON: 2.6, FIRM: 7 };
// The storm behind a chase, in metres a second. At first it gains quickly, then a little more every minute, and it ends up just
// short of a very good flight. It is never faster than that, so a chase lasts for as long as somebody flies well. It is never
// more than `behind` metres away, and a fall costs no more than `toll` of them, however far back the last ring was. You begin
// `head` metres ahead of it, and so does whoever falls before the first ring.
const STORM = { start: 36, gain: 0.26, soon: 56, later: 1 / 60, most: 72, behind: 330, toll: 180, head: 220 };
export const stormAt = (time) => Math.min(STORM.start + STORM.gain * time, STORM.soon + STORM.later * Math.max(0, time - (STORM.soon - STORM.start) / STORM.gain), STORM.most);
const restOf = (l) => (l.swing ? SWING.rest : 1.4);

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
    if (level.endless) level.enter(0);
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
    this.taken = level.endless ? [] : new Uint8Array(level.motes.length);   // an endless course sows more on the way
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
    this.wall = level.endless ? -STORM.head : -Infinity;
    this.lead = 0;     // metres the storm was behind you when you last fell
    this.farthest = 0;
    this.leapt = 0;
    this.slung = 0;    // seconds a perfect release still holds your speed
    this.turned = 0;   // how far a swing has turned you since the camera last asked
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

    flight.up = level.upAt(this.s);
    const field = this.#wind();
    this.#swing(dt);
    if (this.slung > 0) { this.slung -= dt; flight.overdrive = Math.max(flight.overdrive, FLING.perfect.over); }
    flight.step(dt, input, field);
    for (const side of SIDES) {
      const h = flight.hooks[side];
      if (h.lantern) h.anchor.copy(level.lanternAt(h.lantern, this.clock));
    }
    this.topSpeed = Math.max(this.topSpeed, flight.speed);
    this.s = level.track.project(flight.position, this.s);
    if (level.track.leaps.length) this.#leap();
    if (level.dials.length) this.#shortcut();
    this.farthest = Math.max(this.farthest, this.s);
    if (level.endless) level.enter(this.s, this.inCurrent?.squall !== undefined);

    if (flight.impact > 26) {
      this.emit('crash', { strength: flight.impact });
      this.#breakFlow(0.35);
    }
    if (this.#lost()) return this.#die('fall');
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
        const swing = h.lantern?.swing;
        const passed = swing ? this.s > h.lantern.to + swing.radius * SWING.spill : h.lantern && h.anchor.distanceTo(flight.position) < FLIGHT.LANTERN_PASS;
        if (!down || passed) this.#release(side, !passed);
      } else if (down && this.pressAge[side] < BUFFER) {
        const t = this.targets[side];
        if (!t.kind) continue;
        // One rope at a time while you whirl. A new hook lets go of the swing for you.
        for (const other of SIDES) if (flight.hooks[other].active && (flight.hooks[other].lantern?.swing || t.lantern?.swing)) this.#release(other, true);
        flight.attach(side, t.point, t.lantern);
        this.pressAge[side] = 9;
        const sync = Boolean(t.lantern && (t.lantern.swing || t.lantern.side === side));
        this.chain = sync ? this.chain + 1 : 0;
        this.gain(sync ? FLOW.SYNC : t.lantern ? FLOW.HOOK : FLOW.HOOK * 0.5);
        this.emit('hook', { side, sync, chain: this.chain, point: t.point.clone(), normal: t.normal.clone(), lantern: t.lantern });
      }
    }
  }

  #release(side, chosen) {
    const { flight } = this, l = flight.hooks[side].lantern;
    if (l) this.used.set(l, this.clock);
    flight.release(side);
    if (l?.swing) this.#fling(l, chosen);
    this.emit('release', { side, speed: flight.speed });
  }

  // Whirls you round what the rope holds. You fly the straight line that just touches its circle, then the circle, at the
  // height the course has there. Where you let go is where you fly.
  #swing(dt) {
    const { flight, level } = this, { position: p, velocity: v, hooks } = flight;
    const side = SIDES.find((k) => hooks[k].active && hooks[k].lantern?.swing);
    if (!side) return;
    const l = hooks[side].lantern, { turn, radius, end = radius, fast = l.swing.speed } = l.swing, k0 = clamp((this.s - l.s) / (l.to - l.s), 0, 1);
    const R = radius + (end - radius) * k0, speed = l.swing.speed + (fast - l.swing.speed) * k0;
    const x = p.x - l.home.x, z = p.z - l.home.z, far = Math.max(1, Math.hypot(x, z)), ox = x / far, oz = z / far, tx = turn * oz, tz = -turn * ox;
    // `out` is how much of your way leads off the rope: towards the circle from outside, back out to it from inside.
    const out = far > R ? -Math.sqrt(1 - (R / far) ** 2) : Math.min(0.8, ((R - far) / R) * 3), round = Math.sqrt(1 - out * out);
    const now = Math.hypot(v.x, v.z), pace = now < speed ? Math.min(speed, now + SWING.gain * dt * 3) : now;
    let wx = (tx * round + ox * out) * pace, wz = (tz * round + oz * out) * pace;
    const dx = wx - v.x, dz = wz - v.z, need = Math.hypot(dx, dz), most = SWING.turn * dt, k = need > most ? most / need : 1;
    const before = Math.atan2(-v.x, -v.z);
    v.x += dx * k;
    v.z += dz * k;
    this.turned += Math.atan2(Math.sin(Math.atan2(-v.x, -v.z) - before), Math.cos(Math.atan2(-v.x, -v.z) - before));
    const rise = clamp((level.track.at(this.s + 8, _to).y - p.y) * 2.5, -45, 45) - v.y;
    v.y += clamp(rise, -SWING.climb * dt, SWING.climb * dt);
    flight.overdrive = Math.max(flight.overdrive, Math.min(speed - FLIGHT.CAP, FLIGHT.HARD_CAP - FLIGHT.CAP));
  }

  // How near the rope of a swing is to snapping, 0 where a release starts to count and 1 where it snaps. Below 0 it is
  // too soon. `perfect` says from where it is worth the most.
  strain(l = this.whirl) {
    if (!l) return -1;
    const snap = l.to + l.swing.radius * SWING.spill, from = l.to - SWING.early;
    return this.s < from ? -1 : (this.s - from) / (snap - from);
  }
  daring(l) { return 1 - SWING.late / (SWING.early + l.swing.radius * SWING.spill); }

  get whirl() { const { left, right } = this.flight.hooks; return left.active && left.lantern?.swing ? left.lantern : right.active && right.lantern?.swing ? right.lantern : null; }

  #fling(l, chosen) {
    const { flight } = this, way = this.level.track.tangent(Math.min(l.to + 14, this.level.track.length), _dir).setY(0).normalize();
    const v = flight.velocity, along = (v.x * way.x + v.z * way.z) / Math.max(1, Math.hypot(v.x, v.z)), strain = this.strain(l);
    const kind = !chosen ? 'snapped' : strain < 0 || along < SWING.clean ? 'early' : strain < this.daring(l) ? 'clean' : 'perfect', gift = FLING[kind];
    if (gift) {
      flight.boost(_dir.copy(v).normalize(), gift.boost, gift.over);
      this.gain(gift.flow);
      this.slung = gift.hold;
      if (gift.charge && this.charges < BURST.MAX_CHARGES) { this.charges++; this.emit('charge'); }
    } else if (kind === 'snapped') this.#breakFlow(0.7);
    this.emit('fling', { kind });
  }

  // Comes out at distance `s` of the course, `a` to the right of the line and `b` above it, at the speed you went in with.
  #emerge(s, a, b) {
    const { flight, level: { track } } = this, p = flight.position, speed = Math.max(LEAP.least, flight.speed);
    const way = track.tangent(s, _dir), across = track.right(s, _u);
    track.at(s, p).addScaledVector(across, clamp(a, -LEAP.reach, LEAP.reach)).addScaledVector(_v.crossVectors(across, way), clamp(b, -LEAP.reach, LEAP.reach));
    flight.velocity.copy(way).multiplyScalar(speed);
    flight.previous.copy(p);
    for (const side of SIDES) if (flight.hooks[side].active) this.#release(side, false);
    this.s = s;
    this.yaw = track.yaw(s + 30);
    this.leapt++;
    this.emit('dial', { yaw: this.yaw });
  }

  // A dial hanging in the air off the line. Whoever flies through it comes out further along.
  #shortcut() {
    const { flight, level } = this;
    for (const d of level.dials) {
      if (Math.abs(this.s - d.s) > 90) continue;
      const before = _to.subVectors(flight.previous, d.position).dot(d.normal), now = _to.subVectors(flight.position, d.position).dot(d.normal);
      if (before >= 0 || now < 0 || _dir.lerpVectors(flight.previous, flight.position, before / (before - now)).distanceTo(d.position) > d.radius) continue;
      this.emit('shortcut');
      return this.#emerge(d.to, 0, 0);
    }
  }

  // Where the line leaps from one place to another, so do you.
  #leap() {
    const { flight, level: { track } } = this, p = flight.position;
    const leap = track.leaps.find((l) => this.s > l.s - 3 && this.s < l.s + track.step + 3);
    if (!leap || p.distanceToSquared(leap.from) > 150 * 150) return;
    track.tangent(leap.s, _dir);
    if (_to.subVectors(p, leap.from).dot(_dir) < 0) return;
    const right = track.right(leap.s, _u), top = _v.crossVectors(right, _dir);
    this.#emerge(leap.s + track.step, _to.dot(right), _to.dot(top));
  }

  // Too far below the line, or above it where the world is turned over. On a climb the last ring counts too, or you
  // would fall all the way back down along it.
  #lost() {
    const { level, flight: { position: p, up } } = this, ring = level.gates[this.checkpoint];
    if (level.endless) return level.lost(this.s, p, ring);
    if (level.fall === Infinity) return p.y < level.deathY;
    const line = level.flown(Math.max(this.s, ring && this.s > ring.s - 200 ? ring.s : 0), _to);
    return (line.y - p.y) * up > level.fall;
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
      if (this.clock - (this.used.get(l) ?? -9) < restOf(l) || flight.hooks.left.lantern === l || flight.hooks.right.lantern === l) continue;
      const pos = level.lanternAt(l, this.clock);
      const dist = pos.distanceTo(p);
      if (dist > l.reach || dist < FLIGHT.LANTERN_PASS + 2) continue;
      // A swing hangs inside something big, so it is as easy to point at as it looks. The lantern in front of it will do too.
      const body = l.swing?.body ?? 0, cone = body ? Math.min(LANTERN_CONE, Math.sqrt(1 - Math.min(0.75, (body + 4) / dist) ** 2)) : LANTERN_CONE, lamp = body ? level.lampOf(l, p, _v) : pos;
      let square = (_to.subVectors(pos, eye).normalize().dot(aim) - cone) / (1 - cone);
      if (body) square = Math.max(square, (_to.subVectors(lamp, eye).normalize().dot(aim) - LANTERN_CONE) / (1 - LANTERN_CONE));
      if (square < 0) continue;
      let open = null;
      for (const side of SIDES) {
        const t = this.targets[side];
        const score = square + (l.side === side || l.swing ? 0.30 : 0) - dist * 0.0022;
        if (score <= t.score) continue;
        open ??= !level.solids.blocked(p, lamp, 4);
        if (!open) break;
        t.score = score;
        t.kind = 'lantern';
        t.lantern = l;
        t.distance = dist;
        t.point.copy(lamp);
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
      flight.velocity.y = (Math.max(flight.velocity.y * flight.up, 0) + FLIGHT.LEAP_UP) * flight.up;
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
    const { level, flight } = this, g = level.endless ? level.gravityAt(this.s) : level.course.gravity ?? 1;
    this.inCurrent = null;
    // Only a `wild` wind carries you past the hard cap, and only while it has you.
    flight.overdrive = Math.min(flight.overdrive, FLIGHT.HARD_CAP - FLIGHT.CAP);
    for (const c of level.currents) {
      if (this.s < c.from || this.s > c.to) continue;
      // A long dive follows the `drawn` line. The flown one runs wide of it, and wider again with every bake.
      const off = (c.drawn ? level.track.at(this.s + 6, _to) : level.flown(this.s + 6, _to)).sub(flight.position);
      if (off.length() > c.radius) continue;
      this.inCurrent = c;
      if (c.squall) return this.#squall(c, off);
      level.track.tangent(this.s, _dir);
      const along = flight.velocity.dot(_dir);
      this.field.copy(_dir).multiplyScalar(clamp(c.speed - along, 0, 30) * 2.4).addScaledVector(off, c.hold ?? (c.wild ? 9 : 1.3));
      // It holds you in its middle, so you do not swing from wall to wall.
      if (c.wild) this.field.addScaledVector(flight.velocity, -5).addScaledVector(_dir, along * 5);
      this.field.y += (FLIGHT.GRAVITY * (1 - g) + FLIGHT.GRAVITY * g * 0.55) * flight.up;
      if (c.carry) this.#carry(c, along, g);
      flight.overdrive = Math.max(flight.overdrive, (c.wild ? c.speed : Math.min(c.speed, FLIGHT.HARD_CAP)) - FLIGHT.CAP);
      return this.field;
    }
    return g === 1 ? null : this.field.set(0, FLIGHT.GRAVITY * (1 - g) * flight.up, 0);
  }

  // A squall brings you to its middle, however you came in, and holds you there without letting you swing. `off` is how
  // far that is from you.
  #squall(c, off) {
    const { level, flight } = this, v = flight.velocity, way = level.track.tangent(this.s + 9, _dir), along = v.dot(way);
    off.addScaledVector(way, -off.dot(way));
    const { SIDEWAYS, SOON, FIRM } = SQUALL_WIND, far = Math.max(off.length(), 0.01), aside = Math.min(SOON * far, SIDEWAYS), on = Math.sqrt(c.speed ** 2 - aside ** 2);
    this.field.copy(off).multiplyScalar(aside / far).sub(v).addScaledVector(way, along).multiplyScalar(FIRM).addScaledVector(way, clamp(on - along, -30, 20) * 6);
    this.field.y += FLIGHT.GRAVITY * flight.up;
    flight.overdrive = Math.max(flight.overdrive, c.speed - FLIGHT.CAP);
    return this.field;
  }

  // A wind that `carry`s you takes you round its bends, and the picture with you, instead of blowing you into the wall
  // behind them. It takes hold gently and bears your weight. `_dir` is the way it blows here.
  #carry(c, along, g) {
    const { flight, level: { track }, field } = this, grip = clamp((this.s - c.from) / 70, 0, 1), hold = c.hold ?? 1.3;
    const bend = _u.subVectors(track.tangent(this.s + 9, _u), track.tangent(this.s - 3, _v)).multiplyScalar(1 / 12);
    field.multiplyScalar(grip).addScaledVector(bend, along * along).addScaledVector(_v.copy(flight.velocity).addScaledVector(_dir, -along), -1.5 * Math.sqrt(hold) * grip);
    field.y += FLIGHT.GRAVITY * g * 0.45 * grip * flight.up;
    this.turned += ((bend.x * _dir.z - bend.z * _dir.x) / Math.max(0.05, _dir.x ** 2 + _dir.z ** 2)) * along * FLIGHT.STEP;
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
      this.emit('gate', { index, total: level.endless ? 0 : level.gates.length, hit, gate: g, time: this.time });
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
    this.wall = Math.max(this.wall + stormAt(this.time) * this.level.paceAt(this.wall) * dt, this.s - STORM.behind);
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
    this.lead = this.s - this.wall;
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
      const up = level.upAt(s);
      _dir.y = Math.max(_dir.y * up, 11 * Math.sqrt(level.endless ? level.gravityAt(s) : level.course.gravity ?? 1)) * up;
      flight.reset(_to, _dir);
      this.s = s;
      this.yaw = level.track.yaw(s + 30);
    } else {
      flight.reset(level.spawn);
      this.s = 0;
      this.yaw = level.track.yaw(20);
    }
    if (level.endless) {
      level.enter(this.s);
      this.wall = Math.min(this.wall, g ? this.s - Math.max(0, this.lead - STORM.toll) : -STORM.head);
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
