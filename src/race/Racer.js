import { Vector3 } from 'three';
import { BURST, FLIGHT, FLOW } from '../core/constants.js';
import { SIDES } from '../core/flight.js';
import { ADRIFT, ITEMS, JAM_SECONDS } from '../net/protocol.js';
import { Run } from '../game/run.js';
import { clamp, lerp, smoothstep } from '../core/noise.js';

const RIVAL_CONE = Math.cos((7 * Math.PI) / 180);
const RIVAL_RANGE = 95, TOW_SECONDS = 1.6, TOW_REST = 2;
// The longer you hang on to a rival, the harder you are slung when you let go.
const SLING = { least: 0.35, full: 1.4, boost: [12, 28], over: 18, flow: 0.25 };
const HIT = { keep: 0.75, floor: 45 };  // speed left after a strike
const DRAFT = { near: 7, far: 55, wide: 7, warm: 0.35, flow: 0.10 };
const RELIC_REACH = 8.5;
const GALE = { seconds: 2, extra: 2, per: 200, push: 42, over: 20 };
const TAILWIND = { most: 9, per: 22, push: 14 };  // for people far behind: a higher top speed and some help to reach it
const WARD_SECONDS = 12;
const RIDE = { range: 105, cone: Math.cos((10 * Math.PI) / 180), seconds: 2.6, boost: 20, over: 18 };
const PAD_REST = 1.6;
const SKIM = { speed: 45, flow: 0.35, over: 6 };
const TOSS = { over: 1.6, keep: 0.86, up: 27 };
const WAVE = { flow: 0.2, high: 30, warn: 150, crest: 13, lift: 62 };
// Slapped: the share of your own speed you keep, seconds without hooks, and how close a miss counts as dodged.
const SLAP = { keep: 0.15, daze: 0.7, flow: 0.5, dodge: 14, reward: 0.12 };

// Whether something that works on a beat is on at `time`: { every, on, phase }, all in seconds.
// `then: { from, every, on, phase }` is another beat it changes to later in the race.
export function onBeat(beat, time) {
  if (!beat) return true;
  const { every, on, phase = 0 } = beat.then && time >= beat.then.from ? beat.then : beat;
  return (((time + phase) % every) + every) % every < on;
}
const START = { early: -0.18, late: 0.22, boost: 26, over: 16 };
// How hard things fall on this map, 1 being usual, and what a lighter map gives back where no wind is worked out.
const gravityOf = (run) => run.level.course.gravity ?? 1;
const ease = (run) => { const g = gravityOf(run); return g === 1 ? null : run.field.set(0, FLIGHT.GRAVITY * (1 - g), 0); };

// A run flown against others. It adds the grid, rivals you can hook, slipstream and relics.
// Flight itself is untouched. The game and the server's bots both drive this class.
export class Racer extends Run {
  // rivals: [{ id, position: Vector3, velocity: Vector3, s, out }], kept up to date by the owner.
  // `solo` flies the map alone: no grid and no signal, the clock starts with the first hook like on any other course.
  constructor(level, { rivals = [], slot = 0, human = false, solo = false } = {}) {
    super(level);
    this.rivals = rivals;
    this.slot = slot;
    this.human = human;
    this.solo = solo;
    this.restart();
  }

  restart() {
    super.restart();
    if (this.slot === undefined) return;
    this.held = { left: false, right: false };
    this.grid = this.solo ? this.level.spawn : this.level.gridAt(this.slot);
    this.flight.reset(this.grid);
    this.state = this.solo ? 'ready' : 'grid';
    this.pressed = { left: null, right: null };
    this.sinceGo = 0;
    this.boon = 1;       // how much more Flow the field's order earns us
    this.place = 1;
    this.behind = 0;     // metres to the next racer ahead. The owner keeps these three up to date
    this.drafting = false;
    this.tailwind = false;
    this.item = null;
    this.launched = this.solo;   // a perfect start needs a signal
    this.primed = false;
    this.jam = this.gale = this.ward = this.draft = 0;
    this.tow = { left: null, right: null };
    this.rested = new Map();
    this.relics = new Uint8Array(this.level.relics.length);
    this.padAt = new Float32Array(this.level.pads.length).fill(-9);
    this.skim = 0;
    // Each racer keeps their own copy, because the server's rooms share one level.
    this.rides = this.level.rides.map((plan, i) => ({ id: `ride${i}`, plan, position: new Vector3(), velocity: new Vector3(), s: 0, out: true }));
    this.waves = this.level.waves.map((plan) => ({ plan, s: 0, out: true, on: 0, ahead: Infinity }));
    this.slaps = this.level.slaps.map((plan) => ({ plan, met: false, stage: null, hit: null, hitAt: -9, closest: Infinity }));
  }

  // `first` and `last` bound the race time at which one may set out, for things that come by once.
  // Rides are a pure function of race time, so every screen and every bot sees the same one in the same place.
  carry() {
    const { track } = this.level;
    for (const ride of this.rides) {
      const { from, to, r = 0, u = 0, speed, every, phase = 0, first = -Infinity, last = Infinity } = ride.plan, since = (((this.time + phase) % every) + every) % every, entered = this.time - since;
      ride.s = from + since * speed;
      ride.out = ride.s > to || entered < first - 0.01 || entered > last + 0.01;
      track.place(Math.min(ride.s, to), r, u, ride.position);
      if (ride.plan.y !== undefined) ride.position.y = ride.plan.y;   // what floats keeps its height, whatever the line does
      track.tangent(Math.min(ride.s, to), ride.velocity).multiplyScalar(speed);
    }
    for (const wave of this.waves) {
      const { from, to, speed, at, every = Infinity } = wave.plan, since = this.time - at;
      wave.s = from + (every === Infinity ? since : since % every) * speed;
      wave.out = since < 0 || wave.s > to;
    }
  }

  // A wave with a `depth` leaves the water that much higher behind its crest, which may run `lead` metres ahead of the
  // part that carries you. How high the water stands here, or -Infinity.
  get water() {
    let y = -Infinity;
    for (const { plan } of this.waves) if (plan.depth && this.s > plan.from && this.time > plan.at && this.s < Math.min(plan.to, plan.from + (this.time - plan.at) * plan.speed + (plan.lead ?? 0))) y = Math.max(y, (plan.y ?? 0) + plan.depth);
    return y;
  }

  // The start signal. A hook pressed right on it is a perfect start.
  begin() {
    if (this.state !== 'grid') return;
    this.state = 'running';
    this.emit('start');
    const best = Math.max(...SIDES.map((side) => this.pressed[side] ?? -Infinity));
    this.primed = best > START.early;
  }

  gain(amount) { super.gain(amount * (this.boon ?? 1)); }

  step(dt, input) {
    if (this.state === 'grid') return this.#wait(dt, input);
    if (this.state === 'finished') return this.solo ? undefined : this.#glide(dt);
    this.sinceGo += dt;
    this.carry();
    this.jam = Math.max(0, this.jam - dt);
    this.ward = Math.max(0, this.ward - dt);
    if (input.item && this.item) this.#use();
    for (const side of SIDES) {
      const tow = this.tow[side], h = this.flight.hooks[side];
      if (!tow) continue;
      if (h.active) h.anchor.copy(tow.rival.position);
      const low = tow.rival.plan?.floor !== undefined && this.flight.position.y < tow.rival.plan.floor && this.flight.velocity.y < 0;
      if (!h.active || low || tow.rival.out || h.time > (tow.rival.plan ? tow.rival.plan.seconds ?? RIDE.seconds : TOW_SECONDS) || h.anchor.distanceTo(this.flight.position) < FLIGHT.LANTERN_PASS) this.#letGo(side, h.active);
    }
    const jammed = this.jam > 0, { chain } = this;
    super.step(dt, jammed ? Object.assign(_jammed, input, { left: false, right: false, burst: false }) : input);
    this.#claim(chain);
    this.#surge();
    if (this.state !== 'running') return;
    this.#blow(dt);
    this.#help(dt);
    this.#draft(dt);
    this.#collect();
    this.#throw();
    this.#skimmed(dt);
    this.#surf(dt);
    this.#toss();
    this.#swat();
    const { turn } = this.level.course;
    if (turn && this.time >= turn.at && this.time - dt < turn.at) this.emit('turn', turn);
  }

  // On the grid only gravity acts. Presses are remembered so an early one counts from the signal.
  #wait(dt, input) {
    this.clock += dt;
    this.carry();
    for (const side of SIDES) this.pressed[side] = input[side] ? (this.pressed[side] ?? 0) - dt : null;
    this.flight.step(dt, _still, ease(this));
  }

  // The last ring before the line fills the Burst of everyone but the leader, so it is never over early.
  #surge() {
    const last = this.level.gates.length - 2;
    if (last < 1 || this.place < 2 || !this.events.some((e) => e.type === 'gate' && e.index === last && !e.seen && (e.seen = true))) return;
    this.charges = BURST.MAX_CHARGES;
    this.emit('surge');
  }

  // Past the line you sail on and slow down.
  #glide(dt) {
    const { flight } = this;
    this.clock += dt;
    flight.velocity.multiplyScalar(Math.exp(-0.7 * dt)).y += FLIGHT.GRAVITY * gravityOf(this) * 0.85 * dt;
    flight.step(dt, _still, ease(this));
  }

  // Reads the hooks fired in this step: tows, and the perfect start.
  #claim(chain) {
    for (const e of this.events) {
      if (e.type !== 'hook' || e.seen) continue;
      e.seen = true;
      const t = this.targets[e.side];
      if (t.kind === 'rival') {
        this.tow[e.side] = { rival: t.rival };
        e.rival = t.rival.id;
        this.chain = chain; // hooking a rival keeps the rhythm going
        this.gain(FLOW.SYNC);
        this.emit('tow', { rival: t.rival.id });
      }
      if (!this.launched) {
        this.launched = true;
        if (this.primed || this.sinceGo < START.late) {
          this.flight.boost(_dir.subVectors(e.point, this.flight.position).normalize(), START.boost, START.over);
          this.emit('launch');
        }
      }
    }
  }

  #letGo(side, active) {
    const { rival } = this.tow[side], { flight } = this, held = flight.hooks[side].time;
    this.tow[side] = null;
    // With both hooks on the same rival only the first one slings.
    const spent = this.clock - (this.rested.get(rival.id) ?? -9) < TOW_REST;
    this.rested.set(rival.id, this.clock);
    if (active) flight.release(side);
    const power = clamp((held - SLING.least) / (SLING.full - SLING.least), 0, 1), paid = !spent && !(rival.out && !rival.plan) && held >= SLING.least;
    if (paid && rival.plan) flight.boost(_dir.copy(rival.velocity).normalize(), RIDE.boost, RIDE.over);
    else if (paid) flight.boost(_dir.copy(flight.velocity).normalize(), lerp(...SLING.boost, power), SLING.over);
    if (active) this.emit('release', { side, speed: flight.speed });
    if (!paid) return;
    this.gain(SLING.flow);
    this.emit('slingshot', { rival: rival.id, power });
  }

  aimAt(eye, aim) {
    super.aimAt(eye, aim);
    if (this.state !== 'running') return;
    const p = this.flight.position;
    let best = null, top = 0;
    for (const rival of [...this.rides, ...this.rivals]) {
      if (rival.out || this.clock - (this.rested.get(rival.id) ?? -9) < TOW_REST) continue;
      const far = rival.position.distanceTo(p);
      if (far > (rival.plan ? RIDE.range : RIVAL_RANGE) || far < FLIGHT.LANTERN_PASS + 6) continue;
      // How squarely you point at it, 0 at the edge of its cone.
      const cone = rival.plan ? RIDE.cone : RIVAL_CONE;
      const cos = (_dir.subVectors(rival.position, eye).normalize().dot(aim) - cone) / (1 - cone);
      if (cos <= top || this.level.solids.blocked(p, rival.position, 4)) continue;
      top = cos;
      best = rival;
    }
    if (!best) return;
    // Lanterns win unless you point more squarely at the rival.
    for (const side of SIDES) {
      const t = this.targets[side];
      if (this.tow[side] || (t.kind === 'lantern' && t.score > top)) continue;
      Object.assign(t, { kind: 'rival', rival: best, lantern: null, score: top, distance: best.position.distanceTo(p) });
      t.point.copy(best.position);
      t.normal.set(0, 1, 0);
    }
  }

  #blow(dt) {
    if (!(this.gale > 0)) return;
    this.gale -= dt;
    const { flight, level } = this;
    level.track.tangent(this.s + 10, _dir).lerp(_to.copy(flight.velocity).normalize(), 0.25).normalize();
    flight.velocity.addScaledVector(_dir, GALE.push * dt);
    flight.velocity.y += FLIGHT.GRAVITY * gravityOf(this) * 0.6 * dt;
    flight.overdrive = Math.max(flight.overdrive, GALE.over);
  }

  // People who have lost touch with the field get a tailwind until they are back in it. Bots do without.
  #help(dt) {
    const { flight } = this, was = this.tailwind;
    this.tailwind = this.human && this.behind > ADRIFT * (was ? 0.7 : 1);
    if (!this.tailwind) return;
    if (!was) this.emit('tailwind');
    const over = Math.min(TAILWIND.most, 2 + (this.behind - ADRIFT * 0.7) / TAILWIND.per), speed = flight.speed;
    flight.overdrive = Math.max(flight.overdrive, over);
    if (speed > 30) flight.velocity.multiplyScalar(1 + (TAILWIND.push * dt) / speed);
  }

  // Flying in someone's wake fills Flow. It never changes your speed by itself.
  #draft(dt) {
    const { flight } = this, v = flight.velocity, speed = v.length();
    let inWake = false;
    if (speed > 40) {
      _dir.copy(v).multiplyScalar(1 / speed);
      for (const rival of this.rivals) {
        if (rival.out) continue;
        const ahead = _to.subVectors(rival.position, flight.position).dot(_dir);
        if (ahead < DRAFT.near || ahead > DRAFT.far) continue;
        if (_to.addScaledVector(_dir, -ahead).length() < DRAFT.wide * smoothstep(0, 1, 1.2 - ahead / DRAFT.far)) { inWake = true; break; }
      }
    }
    const before = this.draft;
    this.draft = inWake ? Math.min(1, before + dt / DRAFT.warm) : Math.max(0, before - dt * 2);
    if (this.draft < 0.3) this.drafting = false;
    if (this.draft < 1) return;
    this.gain(DRAFT.flow * dt);
    if (!this.drafting) this.emit('draft');
    this.drafting = true;
  }

  #collect() {
    if (this.item) return;
    this.level.relics.forEach((r, i) => {
      if (this.relics[i] || Math.abs(r.s - this.s) > 30) return;
      if (r.position.distanceToSquared(this.flight.position) > RELIC_REACH * RELIC_REACH) return;
      this.relics[i] = 1;
      this.item = 'rolling';
      this.emit('relic', { index: i, position: r.position });
    });
  }

  // Rings, geysers and the like. `kick` goes along the course, or along `way` if the pad has one. `lift` goes up.
  #throw() {
    const { flight, level } = this;
    level.pads.forEach((pad, i) => {
      if (Math.abs(pad.s - this.s) > 60 || this.time - this.padAt[i] < PAD_REST || !onBeat(pad.beat, this.time)) return;
      _to.subVectors(flight.position, pad.position);
      if (pad.column) { if (_to.y < 0 || _to.y > pad.column) return; _to.y = 0; }
      if (_to.length() > pad.radius) return;
      this.padAt[i] = this.time;
      (pad.way ? _dir.fromArray(pad.way) : level.track.tangent(pad.s + 20, _dir)).multiplyScalar(pad.kick).setY(_dir.y + pad.lift);
      if (pad.lift) flight.velocity.y = Math.max(flight.velocity.y, 0);
      flight.boost(_dir, 1, Math.min(20, pad.kick));
      this.gain(FLOW.SYNC);
      this.emit('pad', { index: i, pad });
    });
  }

  // Flying low and fast over the floor of a map that rewards it.
  #skimmed(dt) {
    const { skim: zone } = this.level, { flight } = this;
    const low = zone && flight.position.y - zone.y < zone.high && flight.speed > SKIM.speed;
    const before = this.skim;
    this.skim = low ? Math.min(1, before + dt * 3) : Math.max(0, before - dt * 3);
    if (!low) return;
    this.gain(SKIM.flow * dt);
    flight.overdrive = Math.max(flight.overdrive, SKIM.over * this.skim);
    if (before < 1 && this.skim === 1) this.emit('skim');
  }

  // A wave runs down the course on the race clock. On its face you are carried, above or behind it you are not.
  #surf(dt) {
    const { flight, level } = this;
    for (const wave of this.waves) {
      const { length = 60, high = WAVE.high, push = 20, over = 14 } = wave.plan, ahead = this.s - wave.s;
      // You hear it before it has you.
      if (!wave.out && ahead < WAVE.warn && wave.ahead >= WAVE.warn && ahead > 0) this.emit('swell');
      wave.ahead = wave.out ? Infinity : ahead;
      const on = !wave.out && ahead > -8 && ahead < length && flight.position.y - (wave.plan.y ?? 0) < high;
      const before = wave.on;
      wave.on = on ? Math.min(1, before + dt * 4) : Math.max(0, before - dt * 2);
      if (!on) continue;
      flight.overdrive = Math.max(flight.overdrive, over);
      flight.velocity.addScaledVector(level.track.tangent(this.s, _dir), push * dt);
      // The face holds you up, so nobody who has caught it falls in.
      const deep = (wave.plan.y ?? 0) + (wave.plan.depth ?? 0) + WAVE.crest - flight.position.y;
      if (deep > 0 && flight.velocity.y < 14) flight.velocity.y += WAVE.lift * Math.min(1, deep / 6) * dt;
      this.gain(WAVE.flow * dt);
      if (before < 1 && wave.on === 1) this.emit('surf');
    }
  }

  // Water that a wave has stirred up does not swallow anyone. It throws them back out, slower and out of rhythm.
  #toss() {
    const { flight } = this, { position: p, velocity: v } = flight, top = this.water + TOSS.over;
    if (p.y > top || v.y > 0) return;
    p.y = top;
    v.multiplyScalar(TOSS.keep).setY(TOSS.up);
    this.flow *= 0.5;
    this.chain = 0;
    this.emit('toss');
  }

  // Something huge that swings across the way on the race clock. The map's own pure functions say when it winds up and
  // whom it meets, and its picture is drawn from the same ones. One swing meets each racer once.
  #swat() {
    const { flight } = this;
    for (const slap of this.slaps) {
      const { plan } = slap, { index, back, stage } = plan.at(this.time), near = clamp(1 - (plan.from - this.s) / plan.warn, 0, 1);
      const within = near > 0 && this.s < plan.to;
      if (within && !slap.met) { slap.met = true; this.emit('giant', { title: plan.title, line: plan.line }); }
      if (stage !== slap.stage) {
        // It is past, and all you felt was the wind of it.
        if (slap.stage === 'swing' && slap.closest < SLAP.dodge) { this.gain(SLAP.reward); this.emit('dodge', { strength: 1 - slap.closest / SLAP.dodge }); }
        slap.stage = stage;
        slap.closest = Infinity;
        if (within && stage !== 'rest') this.emit(stage === 'wind' ? 'windup' : 'swing', { back, near });
      }
      if (stage !== 'swing' || this.s < plan.from || this.s > plan.to || slap.hit === index) continue;
      _blow.far = Infinity;
      const blow = plan.blow(this.time, flight.position, _blow);
      if (!blow) { slap.closest = Math.min(slap.closest, _blow.far); continue; }
      slap.hit = index;
      slap.closest = Infinity;
      if (this.ward > 0) { this.ward = 0; this.emit('braced'); continue; }
      const { velocity: v } = flight;
      v.multiplyScalar(SLAP.keep);
      v.y = Math.max(v.y, 0);
      v.add(blow.velocity);
      slap.hitAt = this.time;
      this.jam = Math.max(this.jam, SLAP.daze);
      this.gale = 0;
      this.flow *= SLAP.flow;
      this.chain = 0;
      this.emit('slap', { back, way: blow.velocity.clone(), position: flight.position.clone() });
    }
  }

  // The server decides what a relic held.
  give(kind) {
    if (this.item !== 'rolling' || !ITEMS[kind]) return;
    this.item = kind;
    this.emit('item', { kind });
  }

  #use() {
    const kind = this.item;
    if (!ITEMS[kind] || this.state !== 'running') return;
    this.item = null;
    if (kind === 'gale') this.gale = GALE.seconds + clamp(this.behind / GALE.per, 0, GALE.extra);
    if (kind === 'ward') this.ward = WARD_SECONDS;
    this.emit('use', { kind });
  }

  // Another racer's bolt or pulse arrives. Returns whether it landed.
  strike(kind, from) {
    if (this.state !== 'running') return false;
    if (this.ward > 0) {
      this.ward = 0;
      this.emit('blocked', { kind, from });
      return false;
    }
    this.jam = JAM_SECONDS;
    const { velocity: v } = this.flight, speed = v.length();
    if (speed > HIT.floor) v.multiplyScalar(Math.max(HIT.floor, speed * HIT.keep) / speed);
    this.gale = 0;
    this.flow *= 0.5;
    this.chain = 0;
    this.emit('struck', { kind, from });
    return true;
  }

  // Takes up a race again after `gates` gates.
  resume(gates) {
    this.nextGate = gates;
    this.checkpoint = gates - 1;
    this.launched = true;
    this.respawn();
  }

  respawn() {
    super.respawn();
    if (this.checkpoint < 0) this.flight.reset(this.grid);
  }
}

const _dir = new Vector3(), _to = new Vector3(), _blow = { far: Infinity, velocity: new Vector3() };
const _still = { yaw: 0, moveX: 0, moveZ: 0 };
const _jammed = {};
